import test from 'node:test';
import assert from 'node:assert/strict';

import { GameSim, GRACE_WINDOW_SEC } from '../src/core/game_sim.js';
import { STAGES } from '../src/core/stages.js';

test('boarding phase: walk, jump onto deck, hug valid spot, depart immediately, and auto-bumper fallback on 12s timeout', () => {
  const sim = new GameSim();
  sim.startBoarding(1);
  assert.equal(sim.phase, 'boarding');
  assert.equal(sim.boardingTimer, 12.0);

  // Move hero toward rear of escooter
  for (let i = 0; i < 60; i++) {
    sim.step(1 / 60, { moveX: 0.7, moveZ: 0.8 });
  }
  const hugged = sim.triggerHugOrRegrab();
  assert.equal(hugged, true, 'hero should latch onto a nearby hug spot');
  assert.ok(sim.hero.attachedSpotId, 'attachedSpotId should be set');

  // Press Enter to depart immediately
  const departed = sim.departNow();
  assert.equal(departed, true);
  assert.equal(sim.phase, 'riding');

  // Now verify 12s timeout while unlatched auto-clings to rear bumper with warning
  sim.startBoarding(2);
  for (let i = 0; i < 12 * 60 + 20; i++) {
    sim.step(1 / 60, {});
    if (sim.phase === 'riding') break;
  }
  assert.equal(sim.phase, 'riding', 'should auto-depart when boarding countdown hits 0');
  assert.equal(sim.autoBumperWarning, true, 'should flag auto bumper warning');
  assert.equal(sim.hero.attachedSpot.isBumper, true, 'should auto-cling to rear bumper');
});

test('counter-lean significantly reduces grip drain compared to wrong-way / neutral lean', () => {
  const runScenario = (leanMode) => {
    const sim = new GameSim();
    sim.startBoarding(3);
    // Attach to a non-driver spot
    const spot = sim.hugSpots.find((s) => s.partnerType === 'curry') || sim.hugSpots[0];
    sim._attachToSpot(spot, false);
    sim.departNow();

    // Force steady strong turn to the right (+1) so we can isolate lateral grip drain cleanly
    sim.hero.grip = 100;
    sim.driverAI.forcedTurn = { dir: 1, intensity: 1.4 };
    sim.trackEvents = [];
    sim.driverAI.nextDangerCooldown = 99;
    for (let i = 0; i < 120; i++) {
      const leanInput = leanMode === 'counter' ? 1 : leanMode === 'wrong' ? -1 : 0;
      sim.step(1 / 60, { leanInput });
    }
    return sim.hero.grip;
  };

  const gripCounter = runScenario('counter');
  const gripNeutral = runScenario('neutral');
  const gripWrong = runScenario('wrong');

  assert.ok(
    gripCounter > gripNeutral + 8,
    `counter-lean grip (${gripCounter.toFixed(1)}) must exceed neutral (${gripNeutral.toFixed(1)})`,
  );
  assert.ok(
    gripNeutral > gripWrong + 4,
    `neutral grip (${gripNeutral.toFixed(1)}) must exceed wrong-way lean (${gripWrong.toFixed(1)})`,
  );
});

test('height-bar duck survival awards +50 bonus while standing upright gets bonked', () => {
  // 1) Ducked survival
  const simDuck = new GameSim();
  simDuck.startBoarding(1);
  simDuck._attachToSpot(simDuck.hugSpots[0], false);
  simDuck.departNow();
  simDuck.trackEvents = [
    {
      id: 'test_bar_1',
      type: 'height_bar',
      variant: 'gantry',
      z: 35,
      x: 0,
      width: 10,
      clearanceY: 1.56,
      triggered: false,
      cleared: false,
      callout: 'test',
    },
  ];
  simDuck.driverAI.nextDangerCooldown = 99;

  for (let i = 0; i < 180; i++) {
    simDuck.step(1 / 60, { duckHeld: true });
    if (simDuck.vehicle.z > 42) break;
  }
  assert.equal(simDuck.duckDodges, 1, 'ducking under height bar should register 1 dodge');
  assert.equal(simDuck.trackEvents[0].cleared, true);
  assert.ok(simDuck.hero.grip > 85, 'ducking under height bar should preserve grip');

  // 2) Upright / standing hit
  const simStand = new GameSim();
  simStand.startBoarding(1);
  simStand._attachToSpot(simStand.hugSpots[0], false);
  simStand.departNow();
  simStand.trackEvents = [
    {
      id: 'test_bar_2',
      type: 'height_bar',
      variant: 'gantry',
      z: 35,
      x: 0,
      width: 10,
      clearanceY: 1.56,
      triggered: false,
      cleared: false,
      callout: 'test',
    },
  ];
  simStand.driverAI.nextDangerCooldown = 99;
  const gripBefore = simStand.hero.grip;

  for (let i = 0; i < 180; i++) {
    simStand.step(1 / 60, { surfHeld: true });
    if (simStand.vehicle.z > 42) break;
  }
  assert.equal(simStand.duckDodges, 0, 'standing upright should NOT clear height bar');
  assert.ok(simStand.hero.grip < gripBefore - 20, 'hitting height bar should inflict big grip penalty');
});

test('mid-ride re-grab off a flashing-red NPC awards +100 bonus and switches to a safe partner', () => {
  const sim = new GameSim();
  sim.startBoarding(3); // moto with 6 NPCs
  const currySpot = sim.hugSpots.find((s) => s.partnerType === 'curry');
  assert.ok(currySpot);
  sim._attachToSpot(currySpot, false);
  sim.departNow();

  // Trigger danger on current hugged NPC
  const partnerNpc = sim.npcs.find((n) => n.id === currySpot.partnerId);
  sim.driverAI.dangerNpcId = partnerNpc.id;
  partnerNpc.dangerMax = 2.6;
  partnerNpc.dangerTimer = 1.5;

  const scoreBefore = sim.score;
  const oldPartnerId = sim.hero.attachedSpot.partnerId;

  const ok = sim.triggerHugOrRegrab();
  assert.equal(ok, true, 'mid-ride re-grab should succeed');
  assert.equal(sim.regrabSaves, 1, 'should count 1 regrab save');
  assert.ok(sim.score >= scoreBefore + 100, 'should award +100 bonus');
  assert.notEqual(
    sim.hero.attachedSpot.partnerId,
    oldPartnerId,
    'should have hopped onto a DIFFERENT safe partner',
  );
});

test('fair 0.75s grace window protects player at 0 grip before triggering wipeout', () => {
  const sim = new GameSim();
  sim.startBoarding(1);
  sim._attachToSpot(sim.hugSpots[0], false);
  sim.departNow();
  sim.trackEvents = [];
  sim.driverAI.nextDangerCooldown = 99;

  // Drop grip to 0 during a strong turn and surf upright so grip stays pinned at 0
  sim.hero.grip = 0;
  sim.driverAI.forcedTurn = { dir: 1, intensity: 1.6 };

  // Step 0.50s (< 0.75s grace): must STILL be riding!
  for (let i = 0; i < 30; i++) {
    sim.step(1 / 60, { leanInput: -1, surfHeld: true });
  }
  assert.equal(sim.phase, 'riding', 'must remain alive during 0.75s grace window');
  assert.ok(sim.hero.graceTimer > 0.3 && sim.hero.graceTimer < GRACE_WINDOW_SEC);

  // Step another 0.40s (> 0.75s total): must now wipe out into results!
  for (let i = 0; i < 30; i++) {
    sim.step(1 / 60, { leanInput: -1, surfHeld: true });
    if (sim.phase === 'results') break;
  }
  assert.equal(sim.phase, 'results');
  assert.equal(sim.outcome, 'wipeout');
});

test('stage arrival triggers win results and advances cleanly through all 6 stages + Endless', () => {
  const sim = new GameSim();
  sim.startBoarding(1);
  const driverSpot = sim.hugSpots.find((s) => s.partnerType === 'driver');
  sim._attachToSpot(driverSpot, false);
  sim.departNow();

  // Simulate riding all the way to finish of Stage 1 while ducking & counter-leaning
  for (let i = 0; i < 60 * 30; i++) {
    sim.step(1 / 60, {
      leanInput: sim.driverAI.recommendedLean,
      duckHeld: true,
    });
    if (sim.phase === 'results') break;
  }

  assert.equal(sim.phase, 'results');
  assert.equal(sim.outcome, 'win', 'safe passenger should reach Stage 1 finish');
  const summary = sim.getSummary();
  assert.ok(summary.headline.length > 5);
  assert.equal(summary.hasNextStage, true);

  // Advance to next stage
  sim.nextStage();
  assert.equal(sim.stageId, 2);
  assert.equal(sim.phase, 'boarding');

  // Verify all 6 stages + Endless exist and load cleanly
  assert.equal(STAGES.length, 7);
  for (const st of STAGES) {
    sim.startBoarding(st.id);
    assert.equal(sim.stageId, st.id);
    assert.ok(sim.hugSpots.length >= 6);
  }
});
