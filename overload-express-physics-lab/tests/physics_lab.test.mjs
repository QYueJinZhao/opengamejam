import assert from 'node:assert/strict';
import { initRapier, RapierPhysicsLab } from '../src/physics/rapier_lab.js';
import { SCENARIO_MAP } from '../src/physics/scenarios.js';

await initRapier();

function runCase(name, fn) {
  try {
    fn();
    console.log(`PASS  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

runCase('P1 重力落位零悬空 (all 5 poses settle flush with Fn > 0 & gap <= 20mm)', () => {
  const lab = new RapierPhysicsLab();
  for (const poseId of ['sit', 'prone', 'cling', 'stand', 'side_sit']) {
    SCENARIO_MAP.P1.setup(lab, { poseId });
    lab.step(1.2);
    const tel = lab.getTelemetry();
    const r = tel.riders[0];
    assert.equal(r.inContact, true, `pose=${poseId} should be in physical contact`);
    assert.ok(r.contactNormalN > 300, `pose=${poseId} Fn=${r.contactNormalN}`);
    assert.ok(r.supportGapMm <= 20, `pose=${poseId} gap=${r.supportGapMm}mm should be <= 20mm`);
  }
});

runCase('P4 阶梯离心甩飞排序 (stand breaks significantly earlier than prone)', () => {
  const lab = new RapierPhysicsLab();
  const measureBreakTime = (poseId) => {
    SCENARIO_MAP.P4.setup(lab, { poseId, autoTrigger: true });
    let breakT = null;
    for (let i = 0; i < 45; i++) {
      lab.step(0.1);
      const r = lab.getTelemetry().riders[0];
      if (r.detached && breakT === null) {
        breakT = lab.time;
        break;
      }
    }
    return { breakT, peakTension: lab.getTelemetry().riders[0].peakTensionN };
  };
  const standRes = measureBreakTime('stand');
  const sitRes = measureBreakTime('sit');
  const proneRes = measureBreakTime('prone');
  console.log('   P4 break times:', { stand: standRes, sit: sitRes, prone: proneRes });
  assert.ok(standRes.breakT !== null, 'stand should detach under 26 m/s^2 centrifugal ramp');
  assert.ok(
    proneRes.breakT === null || proneRes.breakT > standRes.breakT + 0.4,
    `prone (${proneRes.breakT}) must survive longer than stand (${standRes.breakT})`,
  );
});

runCase('P5 跳台重砸弹跳 (airborne zero-contact then landing compression)', () => {
  const lab = new RapierPhysicsLab();
  SCENARIO_MAP.P5.setup(lab, { poseId: 'sit', autoTrigger: true });
  let sawAirborne = false;
  let maxSuspDrop = -999;
  for (let i = 0; i < 20; i++) {
    lab.step(0.08);
    const tel = lab.getTelemetry();
    if (!tel.riders[0].inContact) sawAirborne = true;
    if (tel.suspDropMm > maxSuspDrop) maxSuspDrop = tel.suspDropMm;
  }
  console.log('   P5 jump telemetry:', { sawAirborne, maxSuspDrop });
  assert.equal(sawAirborne, true, 'rider must physically go airborne during bump jump');
  assert.ok(maxSuspDrop > 15, `landing must compress suspension (${maxSuspDrop}mm)`);
});

runCase('P6 限高横杆真实刚体撞击 (stand gets knocked off, prone passes cleanly)', () => {
  const lab = new RapierPhysicsLab();
  SCENARIO_MAP.P6.setup(lab, { poseId: 'stand', autoTrigger: true });
  lab.step(1.2);
  const standEnd = lab.getTelemetry().riders[0];

  SCENARIO_MAP.P6.setup(lab, { poseId: 'prone', autoTrigger: true });
  lab.step(1.2);
  const proneEnd = lab.getTelemetry().riders[0];

  console.log('   P6 height-bar result:', {
    stand: { detached: standEnd.detached, headTopY: standEnd.headTopY, tilt: standEnd.torsoTiltDeg },
    prone: { detached: proneEnd.detached, headTopY: proneEnd.headTopY, tilt: proneEnd.torsoTiltDeg },
  });
  assert.equal(standEnd.detached, true, 'stand must collide with 1.96m height bar and detach');
  assert.equal(proneEnd.detached, false, 'prone must duck under 1.96m height bar cleanly');
});

runCase('M1 前后抱腰零穿透与双向传力', () => {
  const lab = new RapierPhysicsLab();
  SCENARIO_MAP.M1.setup(lab);
  lab.step(0.6);
  const steady = lab.getTelemetry();
  lab.triggerExcitation('brake', { initialSpeed: 16, decel: 12, duration: 1.0 });
  lab.step(0.5);
  const braking = lab.getTelemetry();
  console.log('   M1 clearance & tensions:', {
    steadyClearMm: steady.minPairClearanceMm,
    brakingClearMm: braking.minPairClearanceMm,
    rearPeakN: braking.riders[1].peakTensionN,
  });
  assert.ok(steady.minPairClearanceMm >= -25, `steady torso overlap too deep: ${steady.minPairClearanceMm}mm`);
  assert.ok(braking.minPairClearanceMm >= -35, `braking torso overlap too deep: ${braking.minPairClearanceMm}mm`);
  assert.ok(braking.riders[1].peakTensionN > 30, 'waist_hug should register real physical tension');
});

runCase('M2 并排勾肩配平与单侧剪断失衡', () => {
  const lab = new RapierPhysicsLab();
  SCENARIO_MAP.M2.setup(lab);
  lab.step(0.8);
  const balancedRoll = lab.getTelemetry().rollDeg;
  lab.cutGrip('right_cling', { x: 160, y: 40, z: 0 });
  lab.step(1.0);
  const tippedRoll = lab.getTelemetry().rollDeg;
  console.log('   M2 roll deg:', { balancedRoll, tippedRoll });
  assert.ok(Math.abs(balancedRoll) < 6, `symmetric double cling should balance (got ${balancedRoll}°)`);
  assert.ok(Math.abs(tippedRoll) > Math.abs(balancedRoll) + 3, `cutting right cling should tip bike (${balancedRoll}° -> ${tippedRoll}°)`);
});

runCase('M3 叠罗汉骑肩承重与下层抽离自然坠落', () => {
  const lab = new RapierPhysicsLab();
  SCENARIO_MAP.M3.setup(lab);
  lab.step(0.7);
  const stacked = lab.getTelemetry();
  const upperYBefore = lab.getRider('upper').pelvis.translation().y;
  lab.cutGrip('lower', { x: 260, y: 20, z: -80 });
  lab.step(1.0);
  const upperYAfter = lab.getRider('upper').pelvis.translation().y;
  console.log('   M3 piggyback:', { suspDropMm: stacked.suspDropMm, upperYBefore: +upperYBefore.toFixed(2), upperYAfter: +upperYAfter.toFixed(2) });
  assert.ok(upperYBefore > 1.45, `upper rider should sit high on lower shoulders (${upperYBefore.toFixed(2)}m)`);
  assert.ok(upperYAfter < upperYBefore - 0.35, `removing lower rider must make upper fall naturally (${upperYBefore.toFixed(2)} -> ${upperYAfter.toFixed(2)})`);
});

runCase('M4 三人串联人链受离心力级联拉扯', () => {
  const lab = new RapierPhysicsLab();
  SCENARIO_MAP.M4.setup(lab);
  lab.step(0.6);
  lab.triggerExcitation('turn_right', { strength: 17, duration: 1.5 });
  lab.step(1.0);
  const tel = lab.getTelemetry();
  const peaks = tel.riders.map((r) => `${r.id}:${r.peakTensionN}N`).join(', ');
  console.log('   M4 chain peaks:', peaks);
  assert.ok(tel.riders[3].peakTensionN > 120, 'tail rider C must feel strong chain tension');
  assert.ok(tel.riders[1].peakTensionN > 80, 'rider A must carry coupled tension');
});

runCase('M5 110kg 壮汉 vs 55kg 瘦子真实偏重倾覆', () => {
  const lab = new RapierPhysicsLab();
  SCENARIO_MAP.M5.setup(lab);
  lab.step(1.2);
  const tel = lab.getTelemetry();
  console.log('   M5 asymmetric rollDeg:', tel.rollDeg, 'suspDropMm:', tel.suspDropMm);
  assert.ok(Math.abs(tel.rollDeg) >= 4.5, `110kg vs 55kg must cause real asymmetric lean (${tel.rollDeg}°)`);
});

runCase('M6 自由刚体动作主角移动并按 E 建立真实抱人约束', () => {
  const lab = new RapierPhysicsLab();
  SCENARIO_MAP.M6.setup(lab);
  lab.step(0.4);
  const startX = lab.getRider('hero').pelvis.translation().x;
  lab.manualInput.right = -1;
  lab.step(0.5);
  lab.manualInput.right = 0;
  const movedX = lab.getRider('hero').pelvis.translation().x;
  const hugRes = lab.tryPlayerHugNearest();
  console.log('   M6 hero move & hug:', { startX: +startX.toFixed(2), movedX: +movedX.toFixed(2), hugRes });
  assert.ok(movedX < startX - 0.35, 'hero must move physically towards bike');
  assert.equal(hugRes.ok, true, 'hero should attach real grip constraint near bike/rider');
});

if (process.exitCode) {
  console.error('\nSome Rapier3D physics tests failed.');
} else {
  console.log('\nALL 10 RAPIER3D PHYSICS LAB SUITES PASSED!');
}
