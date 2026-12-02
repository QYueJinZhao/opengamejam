// 有效车宽/车高包络计算 + 分级碰撞（追尾/侧刮/限高/颠簸/神牛/可撞碎）
// 纯逻辑，零 Three.js 依赖。

import { DUCK_WIDTH_FACTOR } from './overload_sim.js';
import { riderHeadForward, riderStance } from './rider_pose.js';

/** 依据当前载客与 S 缩身，计算左右半宽与有效车高 */
export function computeEnvelope(vehicle, sim) {
  const { left, right } = sim.sideWidths();
  let halfWidthLeft = left;
  let halfWidthRight = right;
  const height = sim.effectiveHeight();
  let pickupReach = sim.pickupReach();
  if (sim.ducking) {
    halfWidthLeft = Math.max(vehicle.baseHalfWidth, halfWidthLeft * DUCK_WIDTH_FACTOR);
    halfWidthRight = Math.max(vehicle.baseHalfWidth, halfWidthRight * DUCK_WIDTH_FACTOR);
    pickupReach *= 0.85;
  }
  return {
    halfWidthLeft,
    halfWidthRight,
    height,
    bodyHeight: vehicle.baseHeight,
    ducking: sim.ducking,
    pickupReach,
  };
}

export function zOverlaps(aZ, aLen, bZ, bLen) {
  return Math.abs(aZ - bZ) <= (aLen + bLen) / 2;
}

export function xOverlap(aX, aHalf, bX, bHalf) {
  const min = Math.max(aX - aHalf, bX - bHalf);
  const max = Math.min(aX + aHalf, bX + bHalf);
  return Math.max(0, max - min);
}

const HEIGHT_TYPES = new Set(['height_bar', 'clothesline']);
const VEHICLE_TYPES = new Set(['car_slow', 'bus', 'car_lane_change', 'crosser']);
const BREAKABLE_TYPES = new Set(['fruit_stall', 'cardboard']);

export function isHeightBarrier(entity) {
  return HEIGHT_TYPES.has(entity.type);
}

function chassisPoint(v, sim, x, y, z) {
  const rollSin = Math.sin(sim.roll);
  const rollCos = Math.cos(sim.roll);
  const pitch = -sim.wheelie * 0.24;
  const pitchedY = x * rollSin + y * rollCos;
  return {
    x: v.x + x * rollCos - y * rollSin,
    y: v.y - sim.suspension + pitchedY * Math.cos(pitch) - z * Math.sin(pitch),
    z: v.z + pitchedY * Math.sin(pitch) + z * Math.cos(pitch),
  };
}

/** 用头部随车移动的线段接触横杆，逐个处理先后经过的乘客。 */
export function ridersTouchingBar(v, previousZ, sim, entity, ducking = sim.ducking) {
  const contacts = [];
  const clearance = entity.clearance ?? 2.25;
  for (const slot of sim.occupiedSlots()) {
    const m = sim.slotMetrics(slot);
    const [x, y, z] = sim.slotLocalPos(slot.id);
    const forward = riderHeadForward(riderStance(m.pose, slot.zone, ducking));
    const head = chassisPoint(v, sim, x + m.fv.x * forward,
      ducking ? m.duckHeight : m.height, z + m.fv.z * forward);
    const feet = chassisPoint(v, sim, x, y - 0.24, z);
    if (head.y <= clearance + 0.008 || feet.y > clearance + 0.2) continue;
    const previousHeadZ = head.z - (v.z - previousZ);
    if (entity.z >= Math.min(previousHeadZ, head.z) - 0.25 && entity.z <= Math.max(previousHeadZ, head.z) + 0.25) {
      contacts.push(slot.id);
    }
  }
  return contacts;
}

/** 碰到车侧只结算障碍实际接触到的外挂区段。 */
export function ridersTouchingSide(v, sim, entity, side) {
  const contacts = [];
  for (const slot of sim.occupiedSlots()) {
    if (slot.zone !== side) continue;
    const m = sim.slotMetrics(slot);
    const [x, y, z] = sim.slotLocalPos(slot.id);
    const center = chassisPoint(v, sim, x, y + (sim.ducking ? 0.2 : 0.44), z);
    const reach = (0.24 + m.widthExpand * 0.26) * (sim.ducking ? 0.82 : 1);
    if (center.y - 0.46 > (entity.h ?? Infinity)) continue;
    if (xOverlap(center.x, reach, entity.x, entity.w / 2) <= 0.025) continue;
    if (!zOverlaps(center.z, 0.64, entity.z, entity.l)) continue;
    contacts.push(slot.id);
  }
  return contacts;
}

/**
 * 判定载具与单个赛道实体的碰撞。
 * @param {Object} v {x, z, speed, length, y, vy}
 * @param {Object} env computeEnvelope 结果
 * @param {Object} entity
 * @returns {null | {kind: string, severity: number, side?: 'left'|'right', breakable?: boolean}}
 */
export function collideEntity(v, env, entity) {
  if (!entity || entity.hitOnce) return null;
  const vz = v.z;
  const vLen = v.length;

  if (HEIGHT_TYPES.has(entity.type)) {
    // 限高横杆：横向铺满路面，按 z 平面穿越判定
    const crossing = Math.abs(vz - entity.z) <= vLen / 2 + 0.35;
    if (!crossing) return null;
    const clearance = entity.clearance ?? 2.25;
    if (env.height + (v.y ?? 0) > clearance + 0.001) {
      return { kind: 'height', severity: 1, barBottom: clearance };
    }
    return null;
  }

  if (Number.isFinite(entity.h) && v.y > entity.h + 0.08) return null;
  if (!zOverlaps(vz, vLen, entity.z, entity.l)) return null;

  const vLeft = v.x - env.halfWidthLeft;
  const vRight = v.x + env.halfWidthRight;
  const eLeft = entity.x - entity.w / 2;
  const eRight = entity.x + entity.w / 2;
  const overlap = Math.max(0, Math.min(vRight, eRight) - Math.max(vLeft, eLeft));
  if (overlap <= 0.02) return null;

  if (entity.type === 'cow') {
    return { kind: 'cow', severity: 1, blocked: true };
  }
  if (BREAKABLE_TYPES.has(entity.type)) {
    return { kind: 'smash', severity: entity.type === 'cardboard' ? 0.3 : 0.55, breakable: true };
  }
  if (entity.type === 'pedestrian') {
    return { kind: 'pedestrian', severity: 0.5, side: entity.x < v.x ? 'left' : 'right' };
  }
  if (VEHICLE_TYPES.has(entity.type)) {
    const entityCenter = entity.x;
    const vehicleCenter = v.x;
    // 重叠率：完全压进对方车宽 => 追尾；只擦到边 => 侧刮
    const narrower = Math.min(env.halfWidthLeft + env.halfWidthRight, entity.w);
    const ratio = overlap / Math.max(0.2, narrower);
    if (ratio >= 0.62) {
      return {
        kind: 'rear',
        severity: entity.type === 'bus' ? 2 : 1,
        entitySpeed: entity.speed ?? 0,
        relative: Math.max(0, (v.speed ?? 0) - (entity.speed ?? 0)),
        centerDelta: vehicleCenter - entityCenter,
      };
    }
    return {
      kind: 'side',
      severity: entity.type === 'bus' ? 2 : 1,
      side: entityCenter > vehicleCenter ? 'right' : 'left',
      overlap,
      relative: Math.abs((v.speed ?? 0) - (entity.speed ?? 0)),
    };
  }
  if (entity.type === 'speed_bump') {
    // 减速带：贴地压过才触发；跳跃可免
    if (v.y <= 0.25 && Math.abs(vz - entity.z) <= 0.9) {
      return { kind: 'bump', severity: 0.6 };
    }
    return null;
  }
  if (entity.type === 'ramp') {
    if (v.y <= 0.25 && Math.abs(vz - entity.z) <= 1.1) {
      return { kind: 'ramp', severity: 1 };
    }
    return null;
  }
  if (entity.type === 'boost_pad') {
    if (v.y <= 0.35 && Math.abs(vz - entity.z) <= entity.l / 2 + 0.6) {
      return { kind: 'boost_pad', severity: 0 };
    }
    return null;
  }
  if (entity.type === 'banana_slick') {
    if (v.y <= 0.25 && Math.abs(vz - entity.z) <= entity.l / 2 + 0.4) {
      return { kind: 'slip', severity: 0.4, side: entity.x < v.x ? 1 : -1 };
    }
    return null;
  }
  return null;
}

/** 拾取物判定（金币/大钞/涡轮/减秒时钟/顺风客/功能道具，支持磁铁吸附加宽） */
export function collectEntity(v, env, entity, magnetRadius = 0) {
  if (entity.active === false) return false;
  const zPad = magnetRadius > 0 ? Math.max(1.8, magnetRadius * 0.6) : 0.8;
  if (!zOverlaps(v.z, v.length, entity.z, Math.max(zPad, entity.l))) return false;
  const magnetEligible =
    magnetRadius > 0 && (entity.type === 'coin' || entity.type === 'bill' || entity.type === 'time_bonus');
  const reach = (magnetEligible ? Math.max(env.pickupReach ?? 0.9, magnetRadius) : (env.pickupReach ?? 0.9)) + entity.w / 2;
  if (Math.abs(v.x - entity.x) > reach) return false;
  if (magnetEligible) return true;
  const heightNeed = entity.y ?? 0.8;
  if (heightNeed > 2.1) {
    // 高空减秒时钟：2 层骑肩或站立姿态直接够到，或跳起
    if (env.height < 2.2 && (v.y ?? 0) + 0.6 < heightNeed) return false;
  } else if (heightNeed > 1.25 && (v.y ?? 0) + 0.4 < heightNeed) {
    return false;
  }
  return true;
}

/** 擦肩（Near Miss）判定：未碰撞、横向净距小、实体刚被超过 */
export function nearMissCheck(v, env, entity) {
  if (entity.active === false || entity.hitOnce || entity.nearMissDone) return false;
  if (!VEHICLE_TYPES.has(entity.type) && entity.type !== 'pedestrian' && entity.type !== 'cow') return false;
  const passed = entity.z + entity.l / 2 < v.z - v.length / 2 && entity.z > v.z - v.length / 2 - 6;
  if (!passed) return false;
  const vLeft = v.x - env.halfWidthLeft;
  const vRight = v.x + env.halfWidthRight;
  const eLeft = entity.x - entity.w / 2;
  const eRight = entity.x + entity.w / 2;
  const gap = eLeft >= vRight ? eLeft - vRight : vLeft >= eRight ? vLeft - eRight : 0;
  if (gap <= 0) return false; // 重叠中，不算擦肩
  return gap <= 1.05;
}
