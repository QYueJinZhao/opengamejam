import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const AXES = {
  x: { direction: new THREE.Vector3(1, 0, 0), color: '#FF6958' },
  y: { direction: UP, color: '#43DF99' },
  z: { direction: new THREE.Vector3(0, 0, 1), color: '#58AFFF' },
};
const YAW_RADIUS = 0.71;
const SELECTION_RADIUS = 0.39;
const ORDER = 320;

function overlay(color) {
  return new THREE.MeshBasicMaterial({
    color, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false,
  });
}

function mesh(parent, geometry, material, order = ORDER) {
  const part = new THREE.Mesh(geometry, material);
  part.renderOrder = order;
  part.frustumCulled = false;
  parent.add(part);
  return part;
}

function horizontalRing(radius, tube, arc = Math.PI * 2) {
  return new THREE.TorusGeometry(radius, tube, 8, Math.ceil(48 * arc / (Math.PI * 2)), arc)
    .rotateX(-Math.PI / 2);
}

function arrowGeometry(start, shaft, shoulder, head, tip) {
  const profile = [[0, start], [shaft, start], [shaft, shoulder], [head, shoulder], [0, tip]];
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 12);
}

export class StationManipulator {
  constructor(scene) {
    // 车身换模时会释放其所有子网格，编辑器自己持有几何体并跟随车身的世界矩阵。
    this.root = new THREE.Group();
    this.root.name = 'station_manipulator';
    this.root.matrixAutoUpdate = false;
    this.root.visible = false;
    scene.add(this.root);

    this.controls = new THREE.Group();
    this.selection = new THREE.Group();
    this.translation = new THREE.Group();
    this.rotation = new THREE.Group();
    this.root.add(this.controls);
    this.controls.add(this.selection, this.translation, this.rotation);

    this.matrix = new THREE.Matrix4();
    this.localRay = new THREE.Ray();
    this.axisStart = new THREE.Vector3();
    this.closestOnAxis = new THREE.Vector3();
    this.closestOnRay = new THREE.Vector3();
    this.cameraPoint = new THREE.Vector3();
    this.viewport = new THREE.Vector2();
    this.hits = [];

    const ink = overlay('#163B3C');
    const cream = overlay('#FFF5DD');
    const mint = overlay('#7EF4CF');
    const gold = overlay('#FFC75A');
    const yGreen = overlay(AXES.y.color);
    const invisible = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });

    const pivot = mesh(this.controls, new THREE.SphereGeometry(0.087, 12, 8), ink);
    // 在最先绘制的标记上取得实际相机和 CSS 视口，后续可见部件和拾取体共用同一尺寸。
    pivot.onBeforeRender = (renderer, _scene, camera) => this.fitToView(renderer, camera);
    mesh(this.controls, new THREE.SphereGeometry(0.053, 12, 8), cream, ORDER + 5);

    mesh(this.selection, horizontalRing(SELECTION_RADIUS, 0.046), ink, ORDER + 1);
    const arc = horizontalRing(SELECTION_RADIUS, 0.025, Math.PI * 0.42);
    for (let i = 0; i < 4; i++) {
      mesh(this.selection, arc, mint, ORDER + 2).rotation.y = (i + 0.08) * Math.PI / 2;
    }
    const pointer = mesh(this.selection, new THREE.ConeGeometry(0.083, 0.2, 4), cream, ORDER + 3);
    pointer.rotation.x = Math.PI / 2;
    pointer.position.z = SELECTION_RADIUS + 0.035;

    const shaftEdge = arrowGeometry(0.08, 0.044, 0.71, 0.119, 1);
    const shaftFill = arrowGeometry(0.095, 0.027, 0.735, 0.084, 0.963);
    for (const [name, axis] of Object.entries(AXES)) {
      const arrow = new THREE.Group();
      arrow.name = `station_axis_${name}`;
      arrow.quaternion.setFromUnitVectors(UP, axis.direction);
      this.translation.add(arrow);
      mesh(arrow, shaftEdge, ink, ORDER + 1);
      mesh(arrow, shaftFill, name === 'y' ? yGreen : overlay(axis.color), ORDER + 2);
    }

    mesh(this.rotation, horizontalRing(YAW_RADIUS, 0.048), ink, ORDER + 1);
    mesh(this.rotation, horizontalRing(YAW_RADIUS, 0.027), yGreen, ORDER + 2);
    const turnArrow = new THREE.ConeGeometry(0.076, 0.19, 8);
    for (const side of [-1, 1]) {
      const tip = mesh(this.rotation, turnArrow, yGreen, ORDER + 3);
      tip.position.x = side * YAW_RADIUS;
      tip.rotation.x = -side * Math.PI / 2;
    }
    this.grip = mesh(this.rotation, new THREE.OctahedronGeometry(0.155), ink, ORDER + 3);
    this.grip.position.z = YAW_RADIUS;
    mesh(this.grip, new THREE.OctahedronGeometry(0.118), gold, ORDER + 4);
    const rimHit = mesh(this.rotation, horizontalRing(YAW_RADIUS, 0.16), invisible);
    const gripHit = mesh(this.grip, new THREE.SphereGeometry(0.24, 12, 8), invisible);
    this.rotationTargets = [rimHit, gripHit];
  }

  update(vehicleView, sim, selectedSlotId, mode, visible) {
    const slot = visible && sim?.isOccupied(selectedSlotId) ? sim.slotMap.get(selectedSlotId) : null;
    const chassis = slot && vehicleView?.getChassisMatrix();
    this.root.visible = Boolean(chassis);
    if (!chassis) return;

    const anchor = vehicleView.getSlotAnchor(slot);
    const placement = sim.getPlacement(selectedSlotId);
    const [x, y, z] = anchor.localPos;
    const offset = placement.offset;
    this.root.parent.updateWorldMatrix(true, false);
    this.root.matrix.copy(this.root.parent.matrixWorld).invert().multiply(chassis).multiply(
      this.matrix.makeTranslation(x + (offset?.[0] ?? 0), y + (offset?.[1] ?? 0), z + (offset?.[2] ?? 0)),
    );
    this.translation.visible = mode === 'translate';
    this.rotation.visible = mode === 'rotate';
    this.selection.visible = !this.translation.visible && !this.rotation.visible;
    this.selection.rotation.y = this.rotation.rotation.y = placement.yaw ?? anchor.faceYaw ?? 0;
    this.root.updateWorldMatrix(false, true);
  }

  fitToView(renderer, camera) {
    renderer.getSize(this.viewport);
    if (this.viewport.y <= 0) return;
    this.cameraPoint.setFromMatrixPosition(this.root.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = camera.isPerspectiveCamera ? -this.cameraPoint.z : 1;
    if (depth <= 0) return;
    const viewHeight = 2 * depth / camera.projectionMatrix.elements[5];
    const pixels = THREE.MathUtils.clamp(Math.min(this.viewport.x, this.viewport.y) * 0.24, 80, 104);
    const scale = THREE.MathUtils.clamp(
      pixels * viewHeight / (this.viewport.y * this.root.matrixWorld.getMaxScaleOnAxis()), 0.3, 1.8,
    );
    if (Math.abs(scale - this.controls.scale.x) < 0.0001) return;
    this.controls.scale.setScalar(scale);
    this.controls.updateWorldMatrix(false, true);
  }

  getAxisWorld(axis) {
    if (!this.root.visible || (axis !== 'yaw' && !Object.hasOwn(AXES, axis))) return null;
    if (axis === 'yaw' ? !this.rotation.visible : !this.translation.visible) return null;
    const origin = this.controls.localToWorld(new THREE.Vector3());
    const end = axis === 'yaw'
      ? this.grip.getWorldPosition(new THREE.Vector3())
      : this.controls.localToWorld(AXES[axis].direction.clone());
    return { origin, end };
  }

  pickHandle(raycaster) {
    if (!this.root.visible) return null;
    if (this.rotation.visible) {
      this.hits.length = 0;
      raycaster.intersectObjects(this.rotationTargets, false, this.hits);
      return this.hits.length ? 'yaw' : null;
    }
    if (!this.translation.visible) return null;

    // 在控件局部空间测量射线到每段箭杆的距离。交叠热区中取距离可见轴最近的一根。
    this.localRay.copy(raycaster.ray).applyMatrix4(this.matrix.copy(this.controls.matrixWorld).invert());
    let nearest = Infinity;
    let handle = null;
    for (const name of Object.keys(AXES)) {
      const direction = AXES[name].direction;
      this.axisStart.copy(direction).multiplyScalar(0.17);
      const distanceSq = this.localRay.distanceSqToSegment(this.axisStart, direction, this.closestOnRay, this.closestOnAxis);
      const along = this.closestOnAxis.dot(direction);
      const radius = THREE.MathUtils.lerp(0.085, 0.235, THREE.MathUtils.smoothstep(along, 0.22, 0.75));
      if (distanceSq > radius * radius || distanceSq >= nearest) continue;
      const depth = this.closestOnRay.applyMatrix4(this.controls.matrixWorld).distanceTo(raycaster.ray.origin);
      if (depth < raycaster.near || depth > raycaster.far) continue;
      nearest = distanceSq;
      handle = name;
    }
    return handle;
  }

  dispose() {
    this.root.visible = false;
    this.root.removeFromParent();
    const geometries = new Set();
    const materials = new Set();
    this.root.traverse(part => {
      if (!part.isMesh) return;
      geometries.add(part.geometry);
      materials.add(part.material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
  }
}
