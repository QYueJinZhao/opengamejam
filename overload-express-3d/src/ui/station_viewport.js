import * as THREE from 'three';
import { normalizeYaw, zoneLabel } from '../core/vehicles.js';
import { getArchetype } from '../core/comedy_systems.js';
import { StationManipulator } from '../render/station_manipulator.js';

const clamp = THREE.MathUtils.clamp;
const AXES = { x: 0, y: 1, z: 2 };
const FLIGHT = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'];
const TOOLS = { KeyQ: 'select', KeyW: 'translate', KeyE: 'rotate' };

export class StationViewport {
  constructor(app) {
    this.app = app;
    this.canvas = app.canvas;
    this.gizmo = null;
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.pivot = new THREE.Vector3();
    this.pointers = new Map();
    this.reset();
    for (const [name, fn] of [
      ['pointerdown', this.down],
      ['pointermove', this.move],
      ['pointerup', this.up],
      ['pointercancel', this.cancelPointer],
      ['lostpointercapture', this.cancelPointer],
    ])
      this.canvas.addEventListener(name, (e) => fn.call(this, e));
    this.canvas.addEventListener('pointerleave', () => this.hidePreview());
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active()) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.canvas.clientHeight : 1;
        this.setZoom(this.zoom * Math.exp(-clamp(e.deltaY * unit, -500, 500) * 0.0016));
      },
      { passive: false },
    );
    window.addEventListener('blur', () => this.cancel());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.cancel();
    });
  }

  active() {
    return this.app.session?.state === 'station' && !this.app.paused;
  }

  reset() {
    this.cancel();
    if (this.app.camera.view?.enabled) this.app.camera.clearViewOffset();
    this.mode = 'select';
    this.current = null;
    this.previous = null;
    this.comparing = false;
    this.resetCamera();
    this.gizmo?.update(null, null, null, 'select', false);
  }

  updateManipulator(vehicleView, sim, slotId, visible) {
    if (!this.gizmo && visible && slotId) this.gizmo = new StationManipulator(this.app.scene);
    this.gizmo?.update(vehicleView, sim, slotId, this.mode, visible);
  }

  frameInspector() {
    const { camera, hud } = this.app;
    const drawer = hud.refs.stationDrawer;
    if (!this.active() || drawer.hidden) {
      if (camera.view?.enabled) camera.clearViewOffset();
      return;
    }
    const { width, height } = this.canvas.getBoundingClientRect();
    const rect = drawer.getBoundingClientRect();
    const bottomSheet = rect.width > width * 0.72;
    const dx = bottomSheet ? 0 : (width - rect.left) / 2;
    const dy = bottomSheet ? Math.max(0, (height - rect.top - 96) / 2) : 12;
    camera.setViewOffset(width, height, dx, dy, width, height);
  }

  resetCamera() {
    this.orbit = -2;
    this.pitchDelta = 0;
    this.zoom = 1;
    this.pivot.set(0, 0, 0);
  }

  cancel() {
    if (this.groupStart && this.active()) this.app.refreshStation();
    this.drag = null;
    this.groupStart = null;
    this.pinch = null;
    this.rightDown = false;
    for (const id of this.pointers.keys()) {
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    }
    this.pointers.clear();
    this.app.input.keys.clear();
    this.canvas.style.cursor = '';
    this.hidePreview();
  }

  hidePreview() {
    this.app.vehicleView.setPlacementPreview(null, 0, false);
  }

  observe(session, hud) {
    const riders = session.getRiders();
    const signature = JSON.stringify(
      riders.map(({ slot, placement, identity }) => [
        slot.id,
        identity?.id,
        placement.pose,
        placement.yaw,
        placement.offset,
        placement.archetype,
      ]),
    );
    if (signature === this.current?.signature) return;
    // 一次连续拖动只保存按下时的画面。只读快照不会消耗队列或改写物理状态。
    this.previous = this.groupStart ?? this.current;
    this.current = {
      signature,
      hud,
      queue: session.getNextQueuePreview(Math.min(10, Math.max(0, hud.passengersRemaining - hud.load))),
      riders: riders.map(({ slot, placement, identity }) => ({
        slot,
        placement: { ...placement, offset: [...placement.offset] },
        identity: { ...identity },
      })),
    };
  }

  view() {
    const shown = this.comparing ? this.previous : this.current;
    return {
      mode: this.mode,
      zoom: this.zoom,
      comparing: this.comparing,
      canCompare: !!this.previous,
      riders: (shown?.riders ?? []).map(({ slot, placement, identity }) => ({
        id: slot.id,
        label: `${String(identity.id ?? '').padStart(2, '0')} · ${getArchetype(placement.archetype).name} · ${zoneLabel(slot.zone)}`,
      })),
    };
  }

  compare() {
    if (!this.active() || !this.previous) return;
    this.cancel();
    this.comparing = !this.comparing;
    this.app.moveMode = false;
    this.app.refreshStation();
  }

  tool(mode) {
    if (!this.active() || this.comparing || !Object.values(TOOLS).includes(mode)) return;
    if (this.drag) this.cancel();
    this.mode = mode;
    this.app.moveMode = false;
    this.hidePreview();
    this.app.refreshStation();
  }

  setZoom(value) {
    const next = clamp(value, 0.55, 3);
    if (Math.abs(next - this.zoom) < 0.0001) return;
    this.zoom = next;
    this.app.hud.setEditorZoom(next);
  }

  cameraAction(action) {
    if (!this.active()) return;
    if (action === 'closer' || action === 'farther') {
      this.setZoom(this.zoom * (action === 'closer' ? 1.22 : 1 / 1.22));
      return;
    }
    if (action === 'reset') this.resetCamera();
    else if (action === 'focus') {
      const { session, vehicleView, selectedSlotId } = this.app;
      const state = this.comparing ? this.previous : this.current;
      const rider = state?.riders.find((r) => r.slot.id === selectedSlotId);
      if (rider) {
        const local = new THREE.Vector3(...vehicleView.getSlotAnchor(rider.slot).localPos);
        local.add(new THREE.Vector3(...rider.placement.offset));
        local.y += 0.33;
        const { x, y, z } = session.getVehiclePose();
        const centerY = 0.85 + Math.max(0, session.envelope.height - 2) * 0.18;
        this.pivot
          .copy(local)
          .applyMatrix4(vehicleView.getChassisMatrix())
          .sub(new THREE.Vector3(x, y + centerY, z + 0.1));
        this.zoom = 1.75;
      } else this.resetCamera();
    } else if (action === 'up' || action === 'down') this.pivot.y += action === 'up' ? 0.32 : -0.32;
    this.boundPivot();
    this.app.refreshStation();
  }

  boundPivot() {
    this.pivot.x = clamp(this.pivot.x, -4, 4);
    this.pivot.y = clamp(this.pivot.y, -0.65, 4.2);
    this.pivot.z = clamp(this.pivot.z, -5, 5);
  }

  key(e) {
    if (
      !this.active() ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target?.matches?.('input,textarea,select,[contenteditable="true"]')
    )
      return false;
    if (this.rightDown && FLIGHT.includes(e.code)) return true;
    if (e.code === 'KeyF') this.cameraAction('focus');
    else if (e.code === 'Escape' && this.comparing) this.compare();
    else if (TOOLS[e.code]) this.tool(TOOLS[e.code]);
    else if (
      this.comparing &&
      [
        'KeyR',
        'KeyZ',
        'KeyA',
        'KeyD',
        'KeyS',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Space',
        'Enter',
        'Delete',
        'Backspace',
        'Equal',
        'Minus',
        'NumpadAdd',
        'NumpadSubtract',
      ].includes(e.code)
    )
      return true;
    else return false;
    return true;
  }

  fly(dt) {
    if (!this.rightDown || !this.active()) return;
    const keys = this.app.input.keys;
    const axis = (positive, negative) => Number(keys.has(positive)) - Number(keys.has(negative));
    const forward = axis('KeyW', 'KeyS'),
      right = axis('KeyD', 'KeyA'),
      up = axis('KeyE', 'KeyQ');
    if (!forward && !right && !up) return;
    const speed = (dt * 2.7) / Math.sqrt(forward * forward + right * right + up * up);
    const sin = Math.sin(this.orbit),
      cos = Math.cos(this.orbit);
    this.pivot.x += (-forward * sin - right * cos) * speed;
    this.pivot.z += (forward * cos - right * sin) * speed;
    this.pivot.y += up * speed;
    this.boundPivot();
  }

  setRay(x, y) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
    this.ray.setFromCamera(this.ndc, this.app.camera);
  }

  hit() {
    const { crowd, vehicleView, session } = this.app;
    const person = crowd.pickStationPerson(this.ray);
    if (person) {
      const body = vehicleView.model.chassis.getObjectByName('body_chassis');
      const shell = body && this.ray.intersectObject(body, true)[0];
      if (!shell || person.distance <= shell.distance + 0.04) return person;
    }
    return vehicleView.pickStationTarget(this.ray, session.sim);
  }

  hover(x, y) {
    if (this.comparing) return;
    this.setRay(x, y);
    if (this.gizmo?.pickHandle(this.ray)) {
      this.canvas.style.cursor = 'grab';
      this.hidePreview();
      return;
    }
    const target = this.hit();
    this.canvas.style.cursor = target?.kind === 'driver' ? 'default' : target ? 'pointer' : 'grab';
    if (target?.kind !== 'surface' && target?.kind !== 'slot') {
      this.hidePreview();
      return;
    }
    const { vehicleView, session, placeBrush } = this.app;
    const pos =
      target.kind === 'slot'
        ? vehicleView.getSlotAnchor(session.sim.slotMap.get(target.slotId)).localPos
        : target.localPos;
    vehicleView.setPlacementPreview(pos, Number(placeBrush.yaw) || 0, true);
  }

  down(e) {
    if (!this.active() || e.button > 2) return;
    e.preventDefault();
    this.app.sound.ensure();
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.hidePreview();
    if (this.pointers.size > 1) {
      if (this.groupStart) this.app.refreshStation();
      this.groupStart = null;
      this.drag = null;
      this.pinch = this.touchPair();
      return;
    }
    this.rightDown = e.button === 2;
    let action = 'click';
    if (e.button === 1) action = 'pan';
    else if (this.rightDown) action = e.altKey ? 'dolly' : 'look';
    else if (e.altKey || this.comparing) action = 'orbit';
    this.setRay(e.clientX, e.clientY);
    const handle = action === 'click' && !this.app.moveMode && this.gizmo?.pickHandle(this.ray);
    const target = !handle && action === 'click' ? this.hit() : null;
    const direct = target?.kind === 'occupied' && this.mode === 'translate' && !this.app.moveMode;
    if (direct && target.slotId !== this.app.selectedSlotId) this.app.selectSlotById(target.slotId);
    if (handle || direct) action = handle || 'plane';
    const drag = {
      action,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      target,
    };
    this.drag = drag;
    if (handle || direct) this.beginTransform(drag);
    this.canvas.style.cursor = 'grabbing';
  }

  beginTransform(drag) {
    const { session, selectedSlotId, camera, vehicleView } = this.app;
    const placement = session.sim.getPlacement(selectedSlotId);
    drag.offset = [...placement.offset];
    drag.yaw = placement.yaw;
    this.groupStart = this.current;
    const segment = this.gizmo.getAxisWorld(drag.action);
    if (drag.action in AXES && segment) {
      const a = segment.origin.clone().project(camera),
        b = segment.end.clone().project(camera);
      drag.sx = ((b.x - a.x) * this.canvas.clientWidth) / 2;
      drag.sy = ((a.y - b.y) * this.canvas.clientHeight) / 2;
      drag.length = segment.origin.distanceTo(segment.end);
    } else {
      const origin =
        segment?.origin ??
        new THREE.Vector3(...session.sim.slotLocalPos(selectedSlotId)).applyMatrix4(
          vehicleView.getChassisMatrix(),
        );
      drag.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -origin.y);
      drag.origin = origin;
      drag.startPoint = this.ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
    }
  }

  transform(drag, x, y) {
    const { session, selectedSlotId } = this.app;
    if (!session.sim.isOccupied(selectedSlotId)) return;
    const dx = x - drag.x,
      dy = y - drag.y;
    const desired = [...drag.offset];
    const current = session.sim.getPlacement(selectedSlotId);
    if (drag.action in AXES) {
      const squared = drag.sx ** 2 + drag.sy ** 2;
      if (!(squared > 9)) return;
      desired[AXES[drag.action]] += ((dx * drag.sx + dy * drag.sy) / squared) * drag.length;
    } else {
      this.setRay(x, y);
      const hit = this.ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
      if (!hit || !drag.startPoint) return;
      if (drag.action === 'yaw') {
        const angle = (p) => Math.atan2(p.x - drag.origin.x, p.z - drag.origin.z);
        const yaw = normalizeYaw(drag.yaw + angle(hit) - angle(drag.startPoint));
        if (yaw !== current.yaw) session.setSlotConfig(selectedSlotId, { yaw });
        return;
      }
      desired[0] += hit.x - drag.startPoint.x;
      desired[2] += hit.z - drag.startPoint.z;
    }
    const delta = desired.map((v, i) => v - current.offset[i]);
    if (delta.some((v) => Math.abs(v) >= 0.005)) session.nudgeSlotOffset(selectedSlotId, ...delta);
  }

  touchPair() {
    const [a, b] = this.pointers.values();
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }

  pan(dx, dy) {
    const { camera, rig } = this.app;
    const units =
      (2 * rig.pos.distanceTo(rig.look) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) /
      this.canvas.clientHeight;
    this.pivot.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), -dx * units);
    this.pivot.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), dy * units);
    this.boundPivot();
  }

  move(e) {
    if (!this.active()) return;
    const pointer = this.pointers.get(e.pointerId);
    if (!pointer) {
      if (!this.pointers.size && e.pointerType !== 'touch') this.hover(e.clientX, e.clientY);
      return;
    }
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (this.pinch && this.pointers.size > 1) {
      const pair = this.touchPair();
      this.pan(pair.x - this.pinch.x, pair.y - this.pinch.y);
      this.setZoom((this.zoom * pair.distance) / this.pinch.distance);
      this.pinch = pair;
      return;
    }
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(pointer.x - d.x, pointer.y - d.y) < (e.pointerType === 'touch' ? 7 : 4))
      return;
    d.moved = true;
    const dx = pointer.x - d.lastX,
      dy = pointer.y - d.lastY;
    if (d.action === 'pan') this.pan(dx, dy);
    else if (d.action === 'dolly') this.setZoom(this.zoom * Math.exp(-dy * 0.009));
    else if (d.action === 'look') {
      const { rig, session } = this.app;
      const pose = this.app._cameraPose(session.getVehiclePose());
      const before = rig.desired(pose);
      this.orbit = (this.orbit + dx * 0.006) % (2 * Math.PI);
      this.pitchDelta = clamp(this.pitchDelta + dy * 0.004, -0.24, 1.02);
      const after = rig.desired(pose);
      this.pivot.x += before.x - after.x;
      this.pivot.y += before.y - after.y;
      this.pivot.z += before.z - after.z;
      this.boundPivot();
    } else if (d.action === 'orbit' || d.action === 'click') {
      this.orbit = (this.orbit - dx * 0.009) % (Math.PI * 2);
      this.pitchDelta = clamp(this.pitchDelta + dy * 0.006, -0.24, 1.02);
    } else this.transform(d, pointer.x, pointer.y);
    d.lastX = pointer.x;
    d.lastY = pointer.y;
  }

  up(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const d = this.drag;
    if (this.active() && d?.id === e.pointerId && !d.moved && d.action === 'click' && !this.comparing) {
      this.app.stationClick(d.target);
    }
    this.cancelPointer(e);
  }

  cancelPointer(e) {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    if (this.drag?.id === e.pointerId) {
      this.drag = null;
      this.rightDown = false;
    }
    if (this.groupStart && this.active()) this.app.refreshStation();
    this.groupStart = null;
    this.pinch = this.pointers.size > 1 ? this.touchPair() : null;
    this.canvas.style.cursor = '';
  }
}
