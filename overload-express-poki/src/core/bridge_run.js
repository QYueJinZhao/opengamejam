// 跑桥时用地面坐标保存位置。车厢的倾斜、颠簸只影响乘客离车和回车的交接。
export const BRIDGE_DEPTH = 78;
const STEP_UP = 20;
const HOP_TIME = 0.18;

export function tryBridgeRun(world, p, deck, cos, sin) {
  if (world.crouching || p.fallen || p.onSideWall || p.onUnderCarriage || p.returning) return;
  // 胖叔作为底盘压舱石、VIP老板金贵不跑天桥（除非处于主动起跳助推窗口且已在顶层）
  const jumpActive = (world.jumpBoostTimer || 0) > 0;
  if (p.typeId === 'fat') return;
  const x = world.trainX + p.p0.x * cos - p.p0.y * sin;
  const lead = deck.x - x;
  const maxLead = jumpActive
    ? Math.min(82, world.speed * HOP_TIME * 1.05)
    : Math.min(54, world.speed * HOP_TIME * 0.72);
  // 在桥头前一步起跳，错过入口后不会从梁中穿上去。
  if (lead < 0 || lead > maxLead) return;
  const y = world.bumpY + p.p0.x * sin + p.p0.y * cos;
  const top = deck.clearY - BRIDGE_DEPTH;
  const soles = y + p.spec.r0;
  const stepAllowance = STEP_UP + (jumpActive ? (p.typeId === 'thin' ? 48 : 34) : 0);
  if (soles > top + stepAllowance || (!jumpActive && p.p1.y > p.p0.y)) return;

  p.grips.length = 0;
  p.airTime = p.airSpin = 0;
  p.lastAng = null;
  p.mood = 'happy';
  p.bridgeRun = { phase: 'hop', x, y, startY: y, top, end: deck.x + deck.len,
    vx: world.speed, minVx: world.speed * 0.55, t: 0, vy: 0,
    hopTime: Math.max(HOP_TIME, Math.sqrt(2 * Math.max(0, top - soles) / 760)) };
  world.bridgeRunCount = (world.bridgeRunCount || 0) + 1;
  if (world.events) {
    world.events.push({ type: 'bridgeRun', x: p.p0.x, y: p.p0.y, typeId: p.typeId, count: world.bridgeRunCount });
  }
}

export function advanceBridgeRun(world, p, dt, cos, sin, train) {
  const run = p.bridgeRun;
  const baseY = run.top - p.spec.r0;
  run.t += dt;
  run.x += run.vx * dt;
  if (run.phase === 'hop') {
    const u = Math.min(1, run.t / run.hopTime);
    run.y = run.startY + (baseY - run.startY) * u * u - 4 * 23 * u * (1 - u);
    if (u === 1) run.phase = 'run';
  } else if (run.phase === 'run') {
    run.vx = Math.max(world.speed * 0.94, run.vx - 45 * dt);
    run.y = baseY;
    if (run.x >= run.end - p.spec.r0) {
      // 预测短暂腾空后的车顶位置，给足跑酷蹬跃动量，精准跳回列车车顶！
      const flight = Math.sqrt(2 * Math.max(0, train.roofY - run.top) / 760) + 0.14;
      const reachX = run.x - world.trainX + (run.vx + 90 - world.speed) * flight;
      const roofInReach = Math.abs(reachX) <= train.halfW + p.spec.r0 + 28;
      run.phase = 'exit';
      run.vy = roofInReach ? -155 : -40;
      if (roofInReach) run.vx = Math.max(run.vx + 90, world.speed + 55);
      p.mood = roofInReach ? 'happy' : 'panic';
    }
  } else {
    run.vy += 760 * dt;
    run.y += run.vy * dt;
  }

  const x = run.x - world.trainX, y = run.y - world.bumpY;
  const foot = p.p0, head = p.p1;
  foot.ox = foot.x; foot.oy = foot.y;
  head.ox = head.x; head.oy = head.y;
  foot.x = x * cos + y * sin;
  foot.y = y * cos - x * sin;
  head.x = foot.x - p.spec.bone * sin;
  head.y = foot.y - p.spec.bone * cos;
  // 两粒子均已越过桥尾，再把当前速度交还原有的碰撞、抓握和掉落解算。
  if (run.x > run.end + Math.max(p.spec.r0, p.spec.r1) + 4) {
    p.bridgeRun = null;
    p.returning = true;
  }
}
