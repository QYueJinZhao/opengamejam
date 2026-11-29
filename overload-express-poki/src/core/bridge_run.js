// 跑桥时用地面坐标保存位置。车厢的倾斜、颠簸只影响乘客离车和回车的交接。
export const BRIDGE_DEPTH = 78;
const STEP_UP = 20;
const HOP_TIME = 0.18;

export function tryBridgeRun(world, p, deck, cos, sin) {
  if (world.crouching || p.fallen || p.onSideWall || p.onUnderCarriage || p.returning) return;
  if (p.typeId !== 'thin') return;
  const jumpActive = (world.jumpBoostTimer || 0) > 0;
  if (world.level.fixedBudget && !jumpActive) return;
  const x = world.trainX + p.p0.x * cos - p.p0.y * sin;
  const lead = deck.x - x;
  const maxLead = jumpActive
    ? Math.min(82, world.speed * HOP_TIME * 1.05)
    : Math.min(54, world.speed * HOP_TIME * 0.72);
  // 在桥头前一步起跳，错过入口后不会从梁中穿上去。
  if (lead < 0 || lead > maxLead) return;
  const y = world.trackY(world.trainX) + world.bumpY + p.p0.x * sin + p.p0.y * cos;
  const top = world.trackY(deck.x) + deck.clearY - (deck.depth ?? BRIDGE_DEPTH);
  const soles = y + p.spec.r0;
  const stepAllowance = STEP_UP + (jumpActive ? (p.typeId === 'thin' ? 48 : 34) : 0);
  if (soles > top + stepAllowance || (!jumpActive && p.p1.y > p.p0.y)) return;

  const hasRider = world.people.some(rider => !rider.fallen && !rider.bridgeRun && !rider.flying &&
    rider.grips.some(grip => grip.kind === 'shoulder' && grip.targetId === p.id));
  // The top runner leaves once. Lower riders keep their shoulder chain on the train.
  if (hasRider || !world.beginSkywalk(p, deck.x)) return;

  const shoulder = p.grips.find(grip => grip.kind === 'shoulder');
  p.grips.length = 0;
  p.airTime = p.airSpin = 0;
  p.lastAng = null;
  p.mood = 'happy';
  p.bridgeRun = { phase: 'hop', bridgeX: deck.x, x, y, startY: y, top, end: deck.x + deck.len,
    vx: world.speed, t: 0, vy: 0, timedJump: jumpActive, shoulder,
    hopTime: Math.max(HOP_TIME, Math.sqrt(2 * Math.max(0, top - soles) / 760)) };
  world.bridgeRunCount = (world.bridgeRunCount || 0) + 1;
  if (world.events) {
    world.events.push({ type: 'bridgeRun', x: p.p0.x, y: p.p0.y, typeId: p.typeId, count: world.bridgeRunCount });
  }
}

export function advanceBridgeRun(world, p, dt, cos, sin, train) {
  const run = p.bridgeRun;
  const baseY = run.top - p.spec.r0;
  const support = run.shoulder && world.syncPeopleIndex().get(run.shoulder.targetId);
  const canRejoin = support && !support.fallen && !support.bridgeRun && !support.returning;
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
      const gravity = world.level.lowGravity ? 560 : 760;
      const roofY = world.trackY(world.trainX) + train.roofY;
      const flight = Math.sqrt(2 * Math.max(0, roofY - run.top) / gravity) + 0.16;
      const localX = run.x - world.trainX;
      run.landX = canRejoin ? support.p1.x : Math.max(-train.halfW + 38, Math.min(train.halfW - 38, localX));
      run.exitT = 0;
      const safeX = run.landX;
      const delta = run.timedJump ? (safeX - localX) / flight : 45;
      const canReach = Math.abs(delta) < 210;
      run.phase = 'exit';
      run.vy = canReach ? -105 : -40;
      run.vx = Math.max(world.speed * 0.58, world.speed + delta);
      p.mood = canReach ? 'happy' : 'panic';
    }
  } else {
    const gravity = world.level.lowGravity ? 560 : 760;
    run.exitT += dt;
    run.vy += gravity * dt;
    run.y += run.vy * dt;
    if (run.timedJump && run.x > run.end + p.spec.r0) {
      const dx = (canRejoin ? support.p1.x : run.landX) - (run.x - world.trainX);
      const approach = Math.max(-160, Math.min(160, dx * 4));
      run.vx += (world.speed + approach - run.vx) * Math.min(1, dt * 12);
    }
  }

  const x = run.x - world.trainX;
  const y = run.y - world.trackY(world.trainX) - world.bumpY;
  const foot = p.p0, head = p.p1;
  foot.ox = foot.x; foot.oy = foot.y;
  head.ox = head.x; head.oy = head.y;
  foot.x = x * cos + y * sin;
  foot.y = y * cos - x * sin;
  head.x = foot.x - p.spec.bone * sin;
  head.y = foot.y - p.spec.bone * cos;
  if (run.x > run.end + Math.max(p.spec.r0, p.spec.r1) + 4) {
    if (p.typeId === 'thin' && world.skywalkAwards) {
      const score = 6;
      const previous = world.skywalkAwards.get(run.bridgeX) || 0;
      if (score > previous) {
        world.skywalkAwards.set(run.bridgeX, score);
        world.bumpCombo(1);
        world.events?.push({ type: 'skywalkScore', x: p.p0.x, y: p.p0.y, points: score - previous });
      }
    }
    if (run.timedJump && run.phase === 'exit' && run.vy > 0 && run.exitT < 1.5) {
      if (canRejoin && Math.abs(foot.x - support.p1.x) <= 32 &&
        Math.abs(foot.y - support.p1.y + 26) <= 22) {
        // Catch the same shoulder the Sprinter jumped from if it is in reach.
        foot.x = foot.ox = support.p1.x;
        foot.y = foot.oy = support.p1.y - 26;
        head.x = head.ox = foot.x;
        head.y = head.oy = foot.y - p.spec.bone;
        p.grips.push({ ...run.shoulder, strain: 0, breakT: 0 });
        p.bridgeRun = null;
        return;
      }
      let touchY = train.roofY - p.spec.r0;
      for (const rider of world.people) {
        if (rider === p || rider.fallen || rider.flying || rider.bridgeRun || rider.returning || rider.onSideWall) continue;
        if (Math.abs(rider.p1.x - foot.x) < p.spec.r0 + rider.spec.r1 + 5) {
          touchY = Math.min(touchY, rider.p1.y - rider.spec.r1 - p.spec.r0);
        }
      }
      if (foot.y < touchY - 4) return;
      // Bend the knees on contact, then return the rider to the ordinary grip solver.
      for (const part of [foot, head]) {
        part.ox += (part.x - part.ox) * 0.72;
        part.oy += (part.y - part.oy) * 0.72;
      }
    } else if (run.timedJump && run.phase === 'exit' && run.vy <= 0) {
      return;
    }
    p.bridgeRun = null;
    p.returning = true;
  }
}
