// 渲染侧两只手独立于物理约束的两个粒子。一名乘客可以有超过两条约束。
export function cheerOffset(person, time) {
  return person.mood === 'cheer' && !person.fallen
    ? -Math.abs(Math.sin(time * 11 + (person.id || 0) * 1.3)) * 13 : 0;
}

export function shoulderSpan(spec) {
  return spec.id === 'fat' ? 18.5 : spec.id === 'thin' ? 6.8 : spec.r1 * 0.78;
}

export function armReach(spec) {
  return spec.id === 'tall' ? 36 : spec.id === 'fat' ? 18 : 15;
}

// 挂壁娃用一个连续拉伸量同时驱动侧摆角和臂长。以下坐标仅用于绘制。
function poseDoorHang(p, pose, span, time) {
  const d = pose.door;
  let grip = null;
  if (!p.fallen && !p.flying) {
    if (d.grip && p.grips.includes(d.grip)) grip = d.grip;
    else {
      let nearest = Infinity;
      for (const g of p.grips) {
        if (g.kind !== 'anchor' || g.anchor.kind !== 'door') continue;
        const distance = Math.hypot(g.anchor.x - p.p1.x, g.anchor.y - p.p1.y);
        if (distance < nearest) { grip = g; nearest = distance; }
      }
    }
  }
  const dt = Math.max(0, time - d.time);
  d.time = time;
  if (grip) {
    const a = grip.anchor;
    if (grip !== d.grip) {
      if (pose.hands[0].grip === grip) d.side = -1;
      else if (pose.hands[1].grip === grip) d.side = 1;
      else d.side = (a.x - pose.cx) * pose.rightX + (a.y - pose.cy) * pose.rightY < 0 ? -1 : 1;
    }
    const sx = pose.cx + d.side * span * pose.rightX, sy = pose.cy + d.side * span * pose.rightY;
    const gap = Math.hypot(a.x - sx, a.y - sy) - pose.reach;
    const t = Math.max(0, Math.min(1, gap / (2 * pose.reach)));
    const pull = t * t * (3 - 2 * t);
    const ax = a.x - p.p0.x, ay = a.y - p.p0.y - pose.jump;
    const along = ax * pose.rightY - ay * pose.rightX;
    const across = ax * pose.rightX + ay * pose.rightY;
    d.turn = Math.max(-0.75, Math.min(0.75, Math.atan2(across, along))) * pull;
    d.reach = pose.reach * (1 + 0.6 * pull);
  } else {
    const decay = Math.exp(-24 * dt);
    d.turn *= decay; d.shiftX *= decay; d.shiftY *= decay;
    d.reach = pose.reach;
  }
  d.grip = grip;
  if (!grip && Math.abs(d.turn) + Math.abs(d.shiftX) + Math.abs(d.shiftY) < 0.001) return;
  const cos = Math.cos(d.turn), sin = Math.sin(d.turn);
  const x = pose.rightX, y = pose.rightY;
  pose.rightX = cos * x - sin * y;
  pose.rightY = sin * x + cos * y;
  const dx = p.p1.x - p.p0.x, dy = p.p1.y - p.p0.y;
  const headX = p.p0.x + dx * cos - dy * sin, headY = p.p0.y + dx * sin + dy * cos;
  pose.cx = headX - 4 * pose.rightY;
  pose.cy = headY + pose.jump + 4 * pose.rightX;
  if (grip) {
    // 超出整条手臂的行程时，让悬挂身体绕手掌收拢；圆手始终留在承重抓点。
    const mx = grip.anchor.x - (pose.cx + d.side * span * pose.rightX);
    const my = grip.anchor.y - (pose.cy + d.side * span * pose.rightY);
    const dist = Math.hypot(mx, my);
    const correction = dist ? Math.max(0, 1 - d.reach * 0.985 / dist) : 0;
    d.shiftX = mx * correction; d.shiftY = my * correction;
  }
  d.p0.x = p.p0.x + d.shiftX; d.p0.y = p.p0.y + d.shiftY;
  d.p1.x = headX + d.shiftX; d.p1.y = headY + d.shiftY;
  pose.cx += d.shiftX; pose.cy += d.shiftY;
  pose.p0 = d.p0; pose.p1 = d.p1;
}

function solveArm(hand, link, pose, side) {
  const reach = link.grip === pose.door?.grip ? pose.door.reach : pose.reach;
  const { sx, sy } = hand;
  let dx = link.tx - sx, dy = link.ty - sy;
  let distance = Math.hypot(dx, dy);
  // 同时存在上下两处车门约束时，副手够不到另一抓点便自由摆动。
  if (link.grip.anchor?.kind === 'door' && distance > reach && link.grip !== pose.door?.grip) return;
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
    if (pose.door?.grip === a.grip) aOnLeft = pose.door.side < 0;
    else if (a.grip === left.grip || (b && b.grip === right.grip)) aOnLeft = true;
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
        if (p.typeId === 'acrobat') pose.door = { grip: null, turn: 0, shiftX: 0, shiftY: 0, time: world.time, p0: {}, p1: {} };
        this.byPerson.set(p, pose);
      }
      pose.index = i; pose.supporting = false; pose.linkCount = 0; pose.palms.length = 0;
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
      if (pose.door) poseDoorHang(p, pose, span, world.time);
      for (let h = 0; h < 2; h++) {
        const offset = h === 0 ? -span : span;
        pose.hands[h].sx = pose.cx + offset * pose.rightX;
        pose.hands[h].sy = pose.cy + offset * pose.rightY;
      }
    }

    for (const p of world.people) {
      if (p.fallen || p.flying) continue;
      const pose = this.byPerson.get(p);
      for (const grip of p.grips) {
        const target = grip.kind === 'anchor' ? null : this.byId.get(grip.targetId);
        if (grip.kind !== 'anchor' && (!target || target.fallen || target.flying)) continue;
        const receiver = target && this.byPerson.get(target);
        const end = receiver ? (grip.targetPart === 0 ? receiver.p0 : receiver.p1) : grip.anchor;
        const start = grip.myPart === 0 ? pose.p0 : pose.p1;
        const n = pose.linkCount++;
        const line = pose.links[n] || (pose.links[n] = {});
        line.grip = grip; line.target = target; line.contact = false;
        line.x = start.x; line.y = start.y + pose.jump;
        line.tx = end.x; line.ty = end.y;
        if (receiver) {
          line.ty += receiver.jump;
          if (grip.kind === 'basket') {
            line.tx += (grip.side || 1) * 23; line.ty -= 6;
          } else if (target.typeId === 'fat') receiver.supporting = true;
        }
        if (n && grip === pose.door?.grip) {
          pose.links[n] = pose.links[0]; pose.links[0] = line;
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

