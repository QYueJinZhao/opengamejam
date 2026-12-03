// 方案 A 站台「乘客动作上车」控制器：以待上车乘客越肩视角跑跳爬车、物理防穿模推挤并按 E 零重叠抱紧落位。
import * as THREE from 'three';
import { BODY_SEP_XZ, BODY_SEP_Y } from '../core/overload_sim.js';
import { POSE_IDS, allowedPosesForSlot, normalizeYaw } from '../core/vehicles.js';

const clamp = THREE.MathUtils.clamp;
const MOVE_SPEED = 3.1;
const JUMP_VEL = 4.65;
const GRAVITY = 13.8;
const CORE_PUSH_R = BODY_SEP_XZ + 0.03;

export class ActionBoarder {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.pos = new THREE.Vector3(1.35, 0, -0.2);
    this.vel = new THREE.Vector3();
    this.yaw = -Math.PI / 2;
    this.pose = 'sit';
    this.moving = false;
    this.grounded = true;
    this.onVehicle = false;
    this.joltCompress = 0;
    this.joltRoll = 0;
    this.joltAge = 1;
    this.nearSlotId = null;
    this.nearHugLabel = '';
    this.previewIdentity = null;

    // 脚底高亮圆环，清楚标示当前玩家操控的待上车乘客
    const ringGeo = new THREE.RingGeometry(0.24, 0.34, 24).rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#3CE6C2',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.ring = new THREE.Mesh(ringGeo, ringMat);
    this.ring.visible = false;
    this.ring.renderOrder = 220;
    app.scene.add(this.ring);
  }

  canBoardMore() {
    const s = this.app.session;
    return Boolean(s && s.state === 'station' && s.sim.count < s.capacity && s.sim.count < s.passengersRemaining);
  }

  toggle(force = null) {
    const next = force === null ? !this.active : Boolean(force);
    if (next) return this.enter();
    return this.exit();
  }

  enter() {
    const s = this.app.session;
    if (!s || s.state !== 'station') return false;
    if (!this.canBoardMore()) {
      this.app.hud.toast('车上已坐满，可以直接发车或点「上帝摆阵」微调！');
      return false;
    }
    this.active = true;
    document.activeElement?.blur?.();
    this.app.stationEditor.cancel();
    this.app.selectedSlotId = null;
    this.app.stationEditor.updateManipulator(this.app.vehicleView, s.sim, null, false);
    this.spawnNext();
    if (this.app.hud.refs?.stationDrawer && !this.app.hud.refs.stationDrawer.hidden) {
      this.app.hud._setStationTools?.(false);
    }
    this.app.refreshStation();
    this.app.hud.toast('🧍 动作挤车：WASD 跑、Space 蹦上车、E 抱紧落位、1-4 切姿势！');
    return true;
  }

  exit() {
    if (!this.active) return false;
    this.active = false;
    this.ring.visible = false;
    this.joltCompress = 0;
    this.joltRoll = 0;
    this.app.refreshStation();
    return true;
  }

  spawnNext() {
    const s = this.app.session;
    if (!s) return;
    const v = s.vehicle;
    const preview = s.getNextQueuePreview(1)[0];
    this.previewIdentity = {
      id: 700 + s.sim.count,
      outfit: (s.sim.count + 2) % 6,
      skin: (s.sim.count + 1) % 4,
      accessory: null,
      archetype: preview?.archetype?.id ?? 'normal',
    };
    const side = s.sim.count % 2 === 0 ? 1 : -1;
    this.pos.set(side * (v.baseHalfWidth + 0.92), 0, -0.35 + (s.sim.count % 3) * 0.25);
    this.vel.set(0, 0, 0);
    this.yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    this.pose = 'sit';
    this.grounded = true;
    this.onVehicle = false;
    this._scanTarget();
  }

  setPose(poseId) {
    if (!POSE_IDS.includes(poseId)) return;
    this.pose = poseId;
    this.app.sound.poseClick();
    this.app.refreshStation();
  }

  rotateFacing(step = 1) {
    this.yaw = normalizeYaw(this.yaw + step * (Math.PI / 4));
    this.app.sound.poseClick();
  }

  jump() {
    if (!this.active) return;
    if (this.grounded || this.pos.y <= 0.06) {
      this.vel.y = JUMP_VEL;
      this.grounded = false;
      this.app.sound.jump?.();
    }
  }

  /** 将当前动作乘客零重叠抱紧落位到最近的空挂点 */
  commitBoard() {
    const s = this.app.session;
    if (!this.active || !s || s.state !== 'station') return false;
    this._scanTarget();
    const slotId = this.nearSlotId;
    if (!slotId) {
      this.app.hud.toast('没有空位啦，直接按发车狂飙！');
      this.exit();
      return false;
    }
    const slot = s.sim.slotMap.get(slotId);
    const allowed = allowedPosesForSlot(slot);
    const chosenPose = allowed.includes(this.pose) ? this.pose : allowed[0] ?? 'sit';
    const rawOff = [
      this.pos.x - slot.localPos[0],
      Math.max(-0.14, Math.min(0.32, this.pos.y - slot.localPos[1])),
      this.pos.z - slot.localPos[2],
    ];
    const placed = s.placeSlot(slotId, {
      pose: chosenPose,
      yaw: normalizeYaw(Math.round(this.yaw / (Math.PI / 4)) * (Math.PI / 4)),
      offset: rawOff,
    });
    if (!placed) return false;

    // 若落位时靠近司机或前排乘客，自动零重叠磁吸贴身环抱
    const linkBefore = s.sim.linkInfoOf(slotId);
    if (!linkBefore?.hug && this.nearHugLabel) {
      s.snapSlotToHug(slotId);
    }
    const finalLink = s.sim.linkInfoOf(slotId);
    this.app.slotPop.set(slotId, 0.24);
    this.app.sound.poseClick?.();
    this.joltCompress = 0.055;
    this.joltRoll = clamp(-this.pos.x * 0.065, -0.09, 0.09);
    this.joltAge = 0;

    if (finalLink?.hug?.label) {
      this.app.hud.toast(`${finalLink.hug.label}！零重叠锁稳`);
    } else if (finalLink?.label) {
      this.app.hud.toast(`上车成功 · ${finalLink.label}`);
    }

    if (this.canBoardMore()) {
      this.spawnNext();
    } else {
      this.exit();
      this.app.hud.toast('全员挤满！点「发车」狂飙！');
    }
    this.app.refreshStation();
    return true;
  }

  _deckHeightAt(x, z, curY) {
    const s = this.app.session;
    const v = s?.vehicle;
    if (!v) return 0;
    let bestY = 0;
    // 1. 精准匹配车体实体支撑面（座椅/油箱/货架/金属侧脚踏/顶棚），踩出边界立即自然落回柏油路面，绝不悬空
    for (const sf of v.supportSurfaces ?? []) {
      if (x >= sf.minX - 0.03 && x <= sf.maxX + 0.03 && z >= sf.minZ - 0.03 && z <= sf.maxZ + 0.03) {
        if (curY >= sf.topY - 0.24 && sf.topY > bestY) {
          bestY = sf.topY;
        }
      }
    }
    // 2. 允许踩到已上车乘客的真实肩顶
    for (const id of s.sim.occupied) {
      const p = s.sim.slotLocalPos(id);
      if (Math.hypot(x - p[0], z - p[2]) < 0.34) {
        const shY = p[1] + 0.56;
        if (curY >= shY - 0.22 && shY > bestY) bestY = shY;
      }
    }
    return bestY;
  }

  _scanTarget() {
    const s = this.app.session;
    if (!s) return;
    let bestId = null;
    let bestD = Infinity;
    for (const slot of s.vehicle.slots) {
      if (!s.sim.canLoad(slot.id)) continue;
      const d = Math.hypot(
        slot.localPos[0] - this.pos.x,
        (slot.localPos[1] - this.pos.y) * 1.15,
        slot.localPos[2] - this.pos.z,
      );
      if (d < bestD) {
        bestD = d;
        bestId = slot.id;
      }
    }
    this.nearSlotId = bestId;

    // 检测附近是否可零重叠环抱司机或车上乘客
    let hugLabel = '';
    const dSeat = s.vehicle.driver?.seat;
    if (dSeat && Math.hypot(dSeat[0] - this.pos.x, dSeat[2] - this.pos.z) <= 0.72 && Math.abs(dSeat[1] - this.pos.y) <= 0.46) {
      hugLabel = '抱紧司机腰';
    }
    if (!hugLabel) {
      for (const id of s.sim.occupied) {
        const p = s.sim.slotLocalPos(id);
        const hd = Math.hypot(p[0] - this.pos.x, p[2] - this.pos.z);
        if (hd <= 0.72 && Math.abs(p[1] - this.pos.y) <= 0.46) {
          hugLabel = p[2] - this.pos.z >= 0.12 ? '前后抱腰' : '并排抱团';
          break;
        }
      }
    }
    this.nearHugLabel = hugLabel;
  }

  update(dt) {
    const s = this.app.session;
    if (!this.active || !s || s.state !== 'station' || this.app.paused) {
      this.ring.visible = false;
      return;
    }
    this.joltAge = Math.min(1, this.joltAge + dt * 3.4);
    const decay = Math.exp(-this.joltAge * 5) * Math.cos(this.joltAge * 10);
    this.joltCompress *= Math.max(0, 1 - dt * 5);
    this.joltRoll *= Math.max(0, 1 - dt * 4.5);
    void decay;

    const keys = this.app.input.keys;
    let fwd = 0;
    let right = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) right += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) right -= 1;

    // 相对相机的直观前后左右奔跑方向
    const camFwd = new THREE.Vector3();
    this.app.camera.getWorldDirection(camFwd);
    camFwd.y = 0;
    if (camFwd.lengthSq() < 1e-4) camFwd.set(0, 0, 1);
    camFwd.normalize();
    const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();

    const moveX = camFwd.x * fwd + camRight.x * right;
    const moveZ = camFwd.z * fwd + camRight.z * right;
    const len = Math.hypot(moveX, moveZ);
    this.moving = len > 0.05;
    if (this.moving) {
      const nx = moveX / len;
      const nz = moveZ / len;
      this.pos.x = clamp(this.pos.x + nx * MOVE_SPEED * dt, -2.6, 2.6);
      this.pos.z = clamp(this.pos.z + nz * MOVE_SPEED * dt, -2.5, 2.5);
      const targetYaw = Math.atan2(nx, nz);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw = normalizeYaw(this.yaw + diff * Math.min(1, dt * 12));
    }

    // 垂直跳跃与踩上车体甲板（触发避震真实下沉微倾）
    const deckY = this._deckHeightAt(this.pos.x, this.pos.z, this.pos.y);
    const wasOnVehicle = this.onVehicle;
    this.vel.y -= GRAVITY * dt;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= deckY) {
      if (!this.grounded && this.vel.y < -1.5 && deckY > 0.1) {
        this.joltCompress = Math.min(0.065, Math.abs(this.vel.y) * 0.014);
        this.joltRoll = clamp(-this.pos.x * 0.07, -0.1, 0.1);
        this.joltAge = 0;
      }
      this.pos.y = deckY;
      this.vel.y = 0;
      this.grounded = true;
      this.onVehicle = deckY > 0.1;
    } else {
      this.grounded = false;
      this.onVehicle = false;
    }
    if (!wasOnVehicle && this.onVehicle) {
      this.joltCompress = Math.max(this.joltCompress, 0.04);
      this.joltRoll = clamp(-this.pos.x * 0.055, -0.08, 0.08);
    }

    // 严格核心硬壳推开：跑跳贴近司机或已上车乘客时顺着身体外缘滑开，绝对零穿模
    const hulls = [];
    if (s.vehicle.driver?.seat) hulls.push(s.vehicle.driver.seat);
    for (const id of s.sim.occupied) hulls.push(s.sim.slotLocalPos(id));
    for (const h of hulls) {
      if (Math.abs(this.pos.y - h[1]) >= BODY_SEP_Y) continue;
      const dx = this.pos.x - h[0];
      const dz = this.pos.z - h[2];
      const d = Math.hypot(dx, dz);
      if (d < CORE_PUSH_R) {
        const push = CORE_PUSH_R - d + 0.004;
        const ux = d > 1e-4 ? dx / d : 1;
        const uz = d > 1e-4 ? dz / d : 0;
        this.pos.x += ux * push;
        this.pos.z += uz * push;
      }
    }

    this._scanTarget();
    const chassis = this.app.vehicleView.getChassisMatrix();
    if (chassis) {
      const worldP = this.pos.clone().applyMatrix4(chassis);
      this.ring.position.set(worldP.x, worldP.y + 0.03, worldP.z);
      this.ring.material.color.set(this.nearHugLabel ? '#FF75A0' : '#3CE6C2');
      this.ring.visible = true;
    }
  }

  /** 为 CrowdRenderer 构造可操控的 3D 待上车乘客实例 */
  appendToCrowd(items, chassis, poolItemFn) {
    if (!this.active || !chassis || !this.previewIdentity) return;
    const item = poolItemFn();
    const m = new THREE.Matrix4().compose(
      this.pos.clone(),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.yaw, 0)),
      new THREE.Vector3(1, 1, 1),
    );
    item.matrix.copy(chassis).multiply(m);
    item.pose = !this.grounded ? 'cheer' : this.moving ? 'run' : this.onVehicle ? this.pose : 'idle';
    item.identity = this.previewIdentity;
    item.yaw = this.yaw;
    item.scale = 1.04;
    item.groundShadow = !this.onVehicle;
    void items;
  }

  /** 越肩乘客动作视角（紧跟玩家可控小人，看向车辆与目标抱团对象） */
  cameraPose(vehPose) {
    const yaw = this.yaw;
    const backX = -Math.sin(yaw) * 2.75;
    const backZ = -Math.cos(yaw) * 2.75;
    const lookX = this.pos.x * 0.35;
    const lookY = Math.max(0.82, this.pos.y + 0.62);
    const lookZ = this.pos.z * 0.35;
    return {
      ...vehPose,
      actionPov: {
        pos: [vehPose.x + this.pos.x + backX, this.pos.y + 2.08, vehPose.z + this.pos.z + backZ],
        look: [vehPose.x + lookX, lookY, vehPose.z + lookZ],
      },
    };
  }

  hudCue() {
    if (!this.active) return null;
    const poseNames = { sit: '坐姿', prone: '趴伏', cling: '抱挂', stand: '站立' };
    const hugTip = this.nearHugLabel ? ` · 按 E ${this.nearHugLabel}（零重叠）` : ' · 走近按 E 抱紧落位';
    return `🧍 动作挤车 [${poseNames[this.pose] ?? '坐姿'}] · WASD 跑 / Space 跳 / 1-4 切姿${hugTip}`;
  }

  dispose() {
    this.ring.removeFromParent();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }
}
