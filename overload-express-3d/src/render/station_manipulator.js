import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const AXES = {
  x: { direction: new THREE.Vector3(1, 0, 0), color: '#FF5A52' },
  y: { direction: UP, color: '#3FE08E' },
  z: { direction: new THREE.Vector3(0, 0, 1), color: '#4DA6FF' },
};
const PLANES = {
  xy: { u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 1, 0), normal: new THREE.Vector3(0, 0, 1), color: '#4DA6FF' },
  xz: { u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(0, 1, 0), color: '#3FE08E' },
  yz: { u: new THREE.Vector3(0, 1, 0), v: new THREE.Vector3(0, 0, 1), normal: new THREE.Vector3(1, 0, 0), color: '#FF5A52' },
};
const HIGHLIGHT_COLOR = '#FFE45E';
const YAW_RADIUS = 0.72;
const SELECTION_RADIUS = 0.39;
const PLANE_OFFSET = 0.21;
const PLANE_SIZE = 0.18;
const ORDER = 320;
const MAX_LINK_SEGMENTS = 64;

function overlay(color, opacity = 1, side = THREE.FrontSide) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    fog: false,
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
  return new THREE.TorusGeometry(radius, tube, 8, Math.ceil((48 * arc) / (Math.PI * 2)), arc).rotateX(-Math.PI / 2);
}

function arrowGeometry(start, shaft, shoulder, head, tip) {
  const profile = [
    [0, start],
    [shaft, start],
    [shaft, shoulder],
    [head, shoulder],
    [0, tip],
  ];
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    12,
  );
}

export class StationManipulator {
  constructor(scene) {
    // 车身换模时会释放其所有子网格，编辑器自己持有几何体并跟随车身的世界矩阵。
    this.root = new THREE.Group();
    this.root.name = 'station_manipulator';
    this.root.matrixAutoUpdate = false;
    this.root.visible = false;
    scene.add(this.root);

    // 独立物理可视化层（3D 重心球 + 地面支持带 + 角色连接线），只要在站台有乘客就显示，不依赖是否选中某人
    this.physicsRoot = new THREE.Group();
    this.physicsRoot.name = 'station_physics_overlay';
    this.physicsRoot.matrixAutoUpdate = false;
    this.physicsRoot.visible = false;
    scene.add(this.physicsRoot);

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
    this.highlighted = null;
    this.dragging = false;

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
      mesh(this.selection, arc, mint, ORDER + 2).rotation.y = ((i + 0.08) * Math.PI) / 2;
    }
    const pointer = mesh(this.selection, new THREE.ConeGeometry(0.083, 0.2, 4), cream, ORDER + 3);
    pointer.rotation.x = Math.PI / 2;
    pointer.position.z = SELECTION_RADIUS + 0.035;

    // UE 风格三轴平移箭头（支持悬停亮黄高亮与拖拽聚焦）
    this.axisVisuals = {};
    const shaftEdge = arrowGeometry(0.08, 0.044, 0.71, 0.119, 1);
    const shaftFill = arrowGeometry(0.095, 0.027, 0.735, 0.084, 0.963);
    for (const [name, axis] of Object.entries(AXES)) {
      const arrow = new THREE.Group();
      arrow.name = `station_axis_${name}`;
      arrow.quaternion.setFromUnitVectors(UP, axis.direction);
      this.translation.add(arrow);
      const edgeMat = overlay('#163B3C');
      const fillMat = overlay(axis.color);
      mesh(arrow, shaftEdge, edgeMat, ORDER + 1);
      mesh(arrow, shaftFill, fillMat, ORDER + 2);
      this.axisVisuals[name] = { group: arrow, fillMat, edgeMat, baseColor: axis.color, baseOpacity: 1 };
    }

    // UE 标志性双轴平面拖拽手柄（XY / XZ / YZ 半透明内角方块）
    this.planeTargets = [];
    const planeGeo = new THREE.PlaneGeometry(PLANE_SIZE, PLANE_SIZE);
    const planeBorderGeo = new THREE.EdgesGeometry(planeGeo);
    for (const [name, p] of Object.entries(PLANES)) {
      const holder = new THREE.Group();
      holder.name = `station_plane_${name}`;
      const center = p.u.clone().add(p.v).multiplyScalar(PLANE_OFFSET);
      holder.position.copy(center);
      const basis = new THREE.Matrix4().makeBasis(p.u, p.v, p.normal);
      holder.quaternion.setFromRotationMatrix(basis);

      const fillMat = overlay(p.color, 0.34, THREE.DoubleSide);
      const quad = mesh(holder, planeGeo, fillMat, ORDER + 2);
      quad.userData.handle = name;
      const borderMat = new THREE.LineBasicMaterial({
        color: p.color,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      });
      const border = new THREE.LineSegments(planeBorderGeo, borderMat);
      border.renderOrder = ORDER + 3;
      border.frustumCulled = false;
      holder.add(border);

      const hit = mesh(holder, new THREE.PlaneGeometry(PLANE_SIZE * 1.08, PLANE_SIZE * 1.08), invisible);
      hit.userData.handle = name;
      this.planeTargets.push(hit);
      this.translation.add(holder);
      this.axisVisuals[name] = { group: holder, fillMat, borderMat, baseColor: p.color, baseOpacity: 0.34 };
    }

    // UE 风格旋转环（悬停变亮黄 + 角度刻度点）
    const yawRimEdge = overlay('#163B3C');
    const yawRimFill = overlay(AXES.y.color);
    mesh(this.rotation, horizontalRing(YAW_RADIUS, 0.048), yawRimEdge, ORDER + 1);
    mesh(this.rotation, horizontalRing(YAW_RADIUS, 0.027), yawRimFill, ORDER + 2);
    // 8 向角度刻度豆，旋转时直观感知 45°/90° 吸附
    const tickGeo = new THREE.SphereGeometry(0.026, 6, 5);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const tick = mesh(this.rotation, tickGeo, i % 2 === 0 ? cream : yGreen, ORDER + 3);
      tick.position.set(Math.sin(a) * YAW_RADIUS, 0, Math.cos(a) * YAW_RADIUS);
    }
    const turnArrow = new THREE.ConeGeometry(0.076, 0.19, 8);
    for (const side of [-1, 1]) {
      const tip = mesh(this.rotation, turnArrow, yawRimFill, ORDER + 3);
      tip.position.x = side * YAW_RADIUS;
      tip.rotation.x = -side * Math.PI / 2;
    }
    this.grip = mesh(this.rotation, new THREE.OctahedronGeometry(0.155), ink, ORDER + 3);
    this.grip.position.z = YAW_RADIUS;
    const gripFillMat = overlay('#FFC75A');
    mesh(this.grip, new THREE.OctahedronGeometry(0.118), gripFillMat, ORDER + 4);
    const rimHit = mesh(this.rotation, horizontalRing(YAW_RADIUS, 0.17), invisible);
    const gripHit = mesh(this.grip, new THREE.SphereGeometry(0.25, 12, 8), invisible);
    this.rotationTargets = [rimHit, gripHit];
    this.axisVisuals.yaw = { group: this.rotation, fillMat: yawRimFill, gripFillMat, baseColor: AXES.y.color, baseOpacity: 1 };

    this._buildPhysicsOverlay();
  }

  _buildPhysicsOverlay() {
    // 1. 地面稳定支撑带（2轮窄带 vs 3轮梯形支撑区）
    this.supportZoneMat = new THREE.LineBasicMaterial({
      color: '#43DF99',
      transparent: true,
      opacity: 0.78,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    const zoneGeo = new THREE.BufferGeometry();
    zoneGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
    this.supportZone = new THREE.LineSegments(zoneGeo, this.supportZoneMat);
    this.supportZone.renderOrder = ORDER - 20;
    this.supportZone.frustumCulled = false;
    this.physicsRoot.add(this.supportZone);

    // 2. 3D 重心球（CoM）+ 垂直投影线 + 地面投影点
    this.comMat = overlay('#43DF99', 0.94);
    this.comSphere = mesh(this.physicsRoot, new THREE.SphereGeometry(0.095, 12, 8), this.comMat, ORDER - 14);
    this.comOutline = mesh(this.physicsRoot, new THREE.SphereGeometry(0.118, 12, 8), overlay('#163B3C', 0.9), ORDER - 15);
    this.comGroundRing = mesh(this.physicsRoot, horizontalRing(0.14, 0.022), this.comMat, ORDER - 15);

    const plumbGeo = new THREE.BufferGeometry();
    plumbGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.plumbMat = new THREE.LineBasicMaterial({
      color: '#43DF99',
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    });
    this.comPlumb = new THREE.Line(plumbGeo, this.plumbMat);
    this.comPlumb.renderOrder = ORDER - 16;
    this.comPlumb.frustumCulled = false;
    this.physicsRoot.add(this.comPlumb);

    // 3. 对象相互连接线（橙色=踩肩叠罗汉支撑，金色=扶司机/搭乘客肩人链互锁，青色=抓车架）
    const linkGeo = new THREE.BufferGeometry();
    linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_LINK_SEGMENTS * 2 * 3), 3));
    linkGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_LINK_SEGMENTS * 2 * 3), 3));
    linkGeo.setDrawRange(0, 0);
    this.linkLines = new THREE.LineSegments(
      linkGeo,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    );
    this.linkLines.renderOrder = ORDER - 12;
    this.linkLines.frustumCulled = false;
    this.physicsRoot.add(this.linkLines);
  }

  setHighlight(handleName, dragging = false) {
    if (this.highlighted === handleName && this.dragging === dragging) return;
    this.highlighted = handleName;
    this.dragging = dragging;
    for (const [name, vis] of Object.entries(this.axisVisuals)) {
      const active = name === handleName;
      const dimmed = dragging && handleName && !active;
      if (vis.fillMat) {
        vis.fillMat.color.set(active ? HIGHLIGHT_COLOR : vis.baseColor);
        vis.fillMat.opacity = active ? Math.min(1, vis.baseOpacity + 0.36) : dimmed ? vis.baseOpacity * 0.35 : vis.baseOpacity;
      }
      if (vis.borderMat) {
        vis.borderMat.color.set(active ? HIGHLIGHT_COLOR : vis.baseColor);
        vis.borderMat.opacity = active ? 1 : dimmed ? 0.3 : 0.92;
      }
      if (vis.edgeMat) {
        vis.edgeMat.opacity = dimmed ? 0.35 : 1;
      }
      if (vis.gripFillMat) {
        vis.gripFillMat.color.set(active ? '#FFFFFF' : '#FFC75A');
      }
      if (name in AXES) {
        vis.group.scale.setScalar(active ? 1.12 : 1);
      }
    }
  }

  update(vehicleView, sim, selectedSlotId, mode, visible) {
    const slot = visible && sim?.isOccupied(selectedSlotId) ? sim.slotMap.get(selectedSlotId) : null;
    const chassis = slot && vehicleView?.getChassisMatrix();
    this.root.visible = Boolean(chassis);
    if (chassis) {
      const anchor = vehicleView.getSlotAnchor(slot);
      const placement = sim.getPlacement(selectedSlotId);
      const [x, y, z] = anchor.localPos;
      const offset = placement.offset;
      this.root.parent.updateWorldMatrix(true, false);
      this.root.matrix
        .copy(this.root.parent.matrixWorld)
        .invert()
        .multiply(chassis)
        .multiply(
          this.matrix.makeTranslation(x + (offset?.[0] ?? 0), y + (offset?.[1] ?? 0), z + (offset?.[2] ?? 0)),
        );
      this.translation.visible = mode === 'translate';
      this.rotation.visible = mode === 'rotate';
      this.selection.visible = !this.translation.visible && !this.rotation.visible;
      this.selection.rotation.y = this.rotation.rotation.y = placement.yaw ?? anchor.faceYaw ?? 0;
      this.root.updateWorldMatrix(false, true);
    }
    this.updatePhysicsOverlay(vehicleView, sim, visible);
  }

  updatePhysicsOverlay(vehicleView, sim, visible) {
    const chassis = visible && sim && sim.count > 0 ? vehicleView?.getChassisMatrix() : null;
    this.physicsRoot.visible = Boolean(chassis);
    if (!chassis) return;

    this.physicsRoot.parent.updateWorldMatrix(true, false);
    this.physicsRoot.matrix.copy(this.physicsRoot.parent.matrixWorld).invert().multiply(chassis);
    this.physicsRoot.updateWorldMatrix(false, true);

    const report = sim.getStabilityReport();
    const { systemCom, supportHalfWidth, wheelCount, risk, links } = report;
    const riskColor = risk === 'danger' ? '#FF4D4F' : risk === 'warn' ? '#FFB703' : '#43DF99';
    this.comMat.color.set(riskColor);
    this.plumbMat.color.set(riskColor);
    this.supportZoneMat.color.set(risk === 'danger' ? '#FF6958' : '#43DF99');

    // 更新 3D 重心球 + 铅垂线 + 地面投影圈
    this.comSphere.position.set(systemCom.x, systemCom.y, systemCom.z);
    this.comOutline.position.set(systemCom.x, systemCom.y, systemCom.z);
    this.comGroundRing.position.set(systemCom.x, 0.045, systemCom.z);
    const plumbArr = this.comPlumb.geometry.attributes.position.array;
    plumbArr[0] = systemCom.x;
    plumbArr[1] = systemCom.y;
    plumbArr[2] = systemCom.z;
    plumbArr[3] = systemCom.x;
    plumbArr[4] = 0.045;
    plumbArr[5] = systemCom.z;
    this.comPlumb.geometry.attributes.position.needsUpdate = true;

    // 更新地面支持区（两轮窄支撑条 vs 三轮前尖后宽梯形）
    const hl = (sim.vehicle.length ?? 2.2) * 0.42;
    const fw = wheelCount === 3 ? 0.14 : supportHalfWidth;
    const rw = supportHalfWidth;
    const y = 0.04;
    const pts = [
      [-fw, y, hl], [fw, y, hl],
      [fw, y, hl], [rw, y, -hl],
      [rw, y, -hl], [-rw, y, -hl],
      [-rw, y, -hl], [-fw, y, hl],
    ];
    const zArr = this.supportZone.geometry.attributes.position.array;
    for (let i = 0; i < pts.length; i++) {
      zArr[i * 3] = pts[i][0];
      zArr[i * 3 + 1] = pts[i][1];
      zArr[i * 3 + 2] = pts[i][2];
    }
    this.supportZone.geometry.attributes.position.needsUpdate = true;

    // 更新对象相互连接线
    const posArr = this.linkLines.geometry.attributes.position.array;
    const colArr = this.linkLines.geometry.attributes.color.array;
    const cTmp = new THREE.Color();
    let count = 0;
    for (const l of links) {
      if (count >= MAX_LINK_SEGMENTS || !l.fromPos || !l.toPos) break;
      const hex = l.type === 'hug'
        ? '#FF75A0'
        : l.type === 'support'
          ? '#FF8A3D'
          : l.toKind === 'driver' || l.toKind === 'rider'
            ? '#FFE066'
            : '#5CE1E6';
      cTmp.set(hex);
      const base = count * 6;
      posArr[base] = l.fromPos[0];
      posArr[base + 1] = l.fromPos[1];
      posArr[base + 2] = l.fromPos[2];
      posArr[base + 3] = l.toPos[0];
      posArr[base + 4] = l.toPos[1];
      posArr[base + 5] = l.toPos[2];
      colArr[base] = cTmp.r;
      colArr[base + 1] = cTmp.g;
      colArr[base + 2] = cTmp.b;
      colArr[base + 3] = cTmp.r;
      colArr[base + 4] = cTmp.g;
      colArr[base + 5] = cTmp.b;
      count += 1;
    }
    this.linkLines.geometry.setDrawRange(0, count * 2);
    this.linkLines.geometry.attributes.position.needsUpdate = true;
    this.linkLines.geometry.attributes.color.needsUpdate = true;
  }

  fitToView(renderer, camera) {
    renderer.getSize(this.viewport);
    if (this.viewport.y <= 0) return;
    this.cameraPoint.setFromMatrixPosition(this.root.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
    const depth = camera.isPerspectiveCamera ? -this.cameraPoint.z : 1;
    if (depth <= 0) return;
    const viewHeight = (2 * depth) / camera.projectionMatrix.elements[5];
    const pixels = THREE.MathUtils.clamp(Math.min(this.viewport.x, this.viewport.y) * 0.25, 84, 110);
    const scale = THREE.MathUtils.clamp(
      (pixels * viewHeight) / (this.viewport.y * this.root.matrixWorld.getMaxScaleOnAxis()),
      0.3,
      1.8,
    );
    if (Math.abs(scale - this.controls.scale.x) < 0.0001) return;
    this.controls.scale.setScalar(scale);
    this.controls.updateWorldMatrix(false, true);
  }

  getAxisWorld(axis) {
    if (!this.root.visible) return null;
    if (axis === 'yaw') {
      if (!this.rotation.visible) return null;
      return {
        origin: this.controls.localToWorld(new THREE.Vector3()),
        end: this.grip.getWorldPosition(new THREE.Vector3()),
      };
    }
    if (axis in PLANES) {
      if (!this.translation.visible) return null;
      const origin = this.controls.localToWorld(new THREE.Vector3());
      const normalEnd = this.controls.localToWorld(PLANES[axis].normal.clone());
      const center = this.controls.localToWorld(
        PLANES[axis].u.clone().add(PLANES[axis].v).multiplyScalar(PLANE_OFFSET),
      );
      return { origin, center, normal: normalEnd.sub(origin).normalize() };
    }
    if (!(axis in AXES) || !this.translation.visible) return null;
    const origin = this.controls.localToWorld(new THREE.Vector3());
    const end = this.controls.localToWorld(AXES[axis].direction.clone());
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

    // 1. 先在控件局部空间测量射线到三根轴箭杆的距离
    this.localRay.copy(raycaster.ray).applyMatrix4(this.matrix.copy(this.controls.matrixWorld).invert());
    let nearest = Infinity;
    let axisHandle = null;
    let axisAlong = 0;
    for (const name of Object.keys(AXES)) {
      const direction = AXES[name].direction;
      this.axisStart.copy(direction).multiplyScalar(0.17);
      const distanceSq = this.localRay.distanceSqToSegment(this.axisStart, direction, this.closestOnRay, this.closestOnAxis);
      const along = this.closestOnAxis.dot(direction);
      const radius = THREE.MathUtils.lerp(0.09, 0.24, THREE.MathUtils.smoothstep(along, 0.22, 0.75));
      if (distanceSq > radius * radius || distanceSq >= nearest) continue;
      const depth = this.closestOnRay.applyMatrix4(this.controls.matrixWorld).distanceTo(raycaster.ray.origin);
      if (depth < raycaster.near || depth > raycaster.far) continue;
      nearest = distanceSq;
      axisHandle = name;
      axisAlong = along;
    }
    // 外段箭杆与箭头（along >= 0.40）永远优先归单轴，避免透视下被内角平面片截胡
    if (axisHandle && axisAlong >= 0.4) return axisHandle;

    // 2. 内角区域检测 UE 双轴平面手柄（XY / XZ / YZ）
    this.hits.length = 0;
    raycaster.intersectObjects(this.planeTargets, false, this.hits);
    if (this.hits.length) {
      return this.hits[0].object.userData.handle;
    }

    return axisHandle;
  }

  dispose() {
    for (const g of [this.root, this.physicsRoot]) {
      g.visible = false;
      g.removeFromParent();
      const geometries = new Set();
      const materials = new Set();
      g.traverse((part) => {
        if (!part.isMesh && !part.isLine && !part.isLineSegments) return;
        geometries.add(part.geometry);
        materials.add(part.material);
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    }
  }
}
