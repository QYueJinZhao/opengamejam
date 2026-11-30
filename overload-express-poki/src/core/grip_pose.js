import { RIDER_SCALE } from './physics.js';

// 渲染侧两只手独立于物理约束的两个粒子。一名乘客可以有超过两条约束。
export function cheerOffset(person, time) {
  return person.mood === 'cheer' && !person.fallen
    ? -Math.abs(Math.sin(time * 11 + (person.id || 0) * 1.3)) * 13 : 0;
}

export function shoulderSpan(spec) {
  return spec.id === 'fat' ? 18.5 * RIDER_SCALE : spec.id === 'thin' ? 6.8 * RIDER_SCALE : spec.r1 * 0.78;
}

export function armReach(spec) {
  return (spec.id === 'fat' ? 18 : 15) * RIDER_SCALE;
}

function solveArm(hand, link, pose, side) {
  const braced = link.grip.kind === 'tie' || hand.owner.geckoMode === 'span';
  const reach = braced ? pose.reach * (1.45 + Math.min(1.15, link.grip.strain || 0) * .58) : pose.reach;
  const { sx, sy } = hand;
  let dx = link.tx - sx, dy = link.ty - sy;
  let distance = Math.hypot(dx, dy);
  if (link.grip.kind === 'person') {
    // 物理约束指向粒子中心，手指接触朝向抓取者的那一侧轮廓。
    const inset = link.grip.targetPart === 0 ? link.target.spec.r0 : link.target.spec.r1;
    const ux = distance ? -dx / distance : -side * pose.rightX;
    const uy = distance ? -dy / distance : -side * pose.rightY;
    link.tx += ux * inset * 0.85;
    link.ty += uy * inset * 0.85;
    dx = link.tx - sx; dy = link.ty - sy; distance = Math.hypot(dx, dy);
  }
  const ux = distance ? dx / distance : pose.rightX * side;
  const uy = distance ? dy / distance : pose.rightY * side;
  const length = Math.min(distance, reach);
  const bend = Math.sqrt(Math.max(0, reach * reach - length * length)) * 0.5;
  hand.x = distance <= reach ? link.tx : sx + ux * reach;
  hand.y = distance <= reach ? link.ty : sy + uy * reach;
  hand.ex = (sx + hand.x) * 0.5 + side * uy * bend;
  hand.ey = (sy + hand.y) * 0.5 - side * ux * bend;
  hand.grip = link.grip;
  link.x = hand.x; link.y = hand.y;
  link.contact = distance <= reach;
}

// 一个抓手在松开之前沿用原来那只手，目标越过身体中心时不会左右跳换。
function assignHands(pose) {
  const hands = pose.hands;
  const count = Math.min(pose.linkCount, pose.supporting ? 1 : 2);
  const a = count > 0 ? pose.links[0] : null;
  const b = count > 1 ? pose.links[1] : null;
  const left = hands[0], right = hands[1];
  let aOnLeft = false;
  if (a) {
    if (a.grip === left.grip || (b && b.grip === right.grip)) aOnLeft = true;
    else if (a.grip !== right.grip && (!b || b.grip !== left.grip)) {
      const bx = b ? b.tx : pose.cx, by = b ? b.ty : pose.cy;
      aOnLeft = (a.tx - bx) * pose.rightX + (a.ty - by) * pose.rightY <= 0;
    }
  }
  left.grip = null; right.grip = null;
  if (a) solveArm(aOnLeft ? left : right, a, pose, aOnLeft ? -1 : 1);
  if (b) solveArm(aOnLeft ? right : left, b, pose, aOnLeft ? 1 : -1);
}

export class GripPoses {
  constructor() {
    this.byPerson = new WeakMap();
    this.byId = new Map();
  }

  prepare(world) {
    this.byId.clear();
    for (let i = 0; i < world.people.length; i++) {
      const p = world.people[i];
      this.byId.set(p.id, p);
      let pose = this.byPerson.get(p);
      if (!pose) {
        pose = { links: [], hands: [{ owner: p }, { owner: p }], palms: [] };

        this.byPerson.set(p, pose);
      }
      pose.index = i; pose.supporting = false; pose.carriesKing = false; pose.linkCount = 0; pose.palms.length = 0;
      const dx = p.p1.x - p.p0.x, dy = p.p1.y - p.p0.y;
      const bone = Math.hypot(dx, dy);
      pose.rightX = bone ? -dy / bone : 1;
      pose.rightY = bone ? dx / bone : 0;
      pose.jump = cheerOffset(p, world.time);
      const drop = p.typeId === 'fat' ? 5 : 4;
      pose.cx = p.p1.x - pose.rightY * drop;
      pose.cy = p.p1.y + pose.jump + pose.rightX * drop;
      const span = shoulderSpan(p.spec);
      pose.reach = armReach(p.spec);
      pose.p0 = p.p0; pose.p1 = p.p1;
      for (let h = 0; h < 2; h++) {
        const offset = h === 0 ? -span : span;
        pose.hands[h].sx = pose.cx + offset * pose.rightX;
        pose.hands[h].sy = pose.cy + offset * pose.rightY;
      }
    }

    for (const p of world.people) {
      if (p.fallen || p.flying || p.grabbed) continue;
      const pose = this.byPerson.get(p);
      for (const grip of p.grips) {
        const target = grip.kind === 'anchor' ? null : this.byId.get(grip.targetId);
        if (grip.kind !== 'anchor' && (!target || target.fallen || target.flying || target.grabbed)) continue;
        const receiver = target && this.byPerson.get(target);
        const end = receiver ? (grip.targetPart === 0 ? receiver.p0 : receiver.p1) : grip.anchor;
        const start = grip.myPart === 0 ? pose.p0 : pose.p1;
        const n = pose.linkCount++;
        const line = pose.links[n] || (pose.links[n] = {});
        line.grip = grip; line.target = target; line.contact = false;
        line.x = start.x; line.y = start.y + pose.jump;
        line.tx = grip.targetPart === 2 ? (receiver.p0.x + receiver.p1.x) / 2 : end.x;
        line.ty = grip.targetPart === 2 ? (receiver.p0.y + receiver.p1.y) / 2 : end.y;
        if (receiver) {
          line.ty += receiver.jump;
          if (target.typeId === 'fat') receiver.supporting = true;
          if (p.typeId === 'vip' && grip.targetPart === 2) receiver.carriesKing = true;
        }
      }
    }

    for (const p of world.people) {
      const pose = this.byPerson.get(p);
      assignHands(pose);
      for (const hand of pose.hands) {
        if (!hand.grip) continue;
        const line = pose.links[0].grip === hand.grip ? pose.links[0] : pose.links[1];
        const receiver = line.contact && line.target ? this.byPerson.get(line.target) : null;
        // 手盖在自己和接触目标的表面，后经过的无关乘客仍能自然遮住手。
        const layer = receiver && receiver.index > pose.index ? receiver : pose;
        layer.palms.push(hand);
      }
    }
  }
}

