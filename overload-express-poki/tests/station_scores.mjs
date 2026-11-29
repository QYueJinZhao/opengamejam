// Replay stock-train formations using paid boarding and normal driving controls.
import { World, LEVELS, TRAIN, DT } from '../src/core/physics.js';

function ride(level, seed, layers, drive, full, towerX, scatter = false) {
  const w = new World(level, seed);
  const board = (type, x, y) => {
    const slot = w.runCards.findIndex(s => s.typeId === type);
    if (!w.canDeploySlot(slot)) return null;
    w.selectLoadoutSlot(slot);
    if (!w.launchAt(x, y)) return null;
    const p = w.people.at(-1);
    for (let i = 0; i < 30; i++) w.step(DT);
    return p;
  };
  let top = board('thin', towerX, TRAIN.roofY - 9);
  for (let i = 1; i < layers && top; i++) top = board('thin', top.p1.x, top.p1.y - 48);
  let state = seed;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const xs = [-125, 5, 70, 125, -32, 43, -98];
  const roles = full ? ['vip', 'fat', 'thin', 'acrobat', 'vip', 'thin', 'thin'] : ['thin'];
  for (let i = 0; i < (full ? 25 : 5 - layers); i++) {
    const type = roles[i % roles.length];
    const x = scatter ? Math.round((random() - 0.5) * 260) : xs[i % xs.length];
    if (!board(type, x, TRAIN.roofY - 10)) {
      for (const alternative of ['thin', 'acrobat', 'fat', 'vip']) {
        if (board(alternative, x, TRAIN.roofY - 10)) break;
      }
    }
  }
  w.depart();
  for (let frame = 0; frame < 16000 && w.phase !== 'arrived'; frame++) {
    if (drive) {
      const bridge = w.tunnelAlert;
      w.crouching = Boolean(bridge && !bridge.walkableDeck && bridge.dist <= 180) || w.terminalBrakeActive;
      if (w.bridgeBank) w.releaseBridgeBank();
      if (bridge?.walkableDeck && bridge.dist > 30 && bridge.dist < 120 && !w.jumpCooldown) w.triggerJump();
    }
    w.step(DT);
    w.drainEvents();
  }
  if (w.phase !== 'arrived') throw new Error('Unfinished route ' + level.id);
  return { score: w.finalScore, rank: w.rankOf(w.finalScore).name, saved: w.finalCount, boarded: w.departCount,
    layers: w.scoreReceipt.layers, crewPoints: w.scoreReceipt.crew, goldPoints: w.scoreReceipt.gold, rawGold: w.scoreReceipt.rawGold,
    coins: w.bankedTowerCoins(), possible: w.skyRings.filter(r => r.tier).length,
    highGold: w.skyRings.filter(r => r.tier >= 3 && r.collected && !r.carrier && !r.lost).length };
}

const profiles = [
  ['first', 1, false, false, -65], ['flat', 1, false, true, -65],
  ['two', 2, true, false, -65], ['twofull', 2, true, true, -65], ['timed', 3, true, false, -65],
  ['tower', 4, true, true, -65], ['high', 5, true, true, -65], ['front', 5, true, true, 64],
  ['center', 5, true, true, -8], ['lean', 5, true, false, 35],
  ['scatter', 1, false, false, 15, true], ['mixed', 1, false, true, -15, true],
];
const challenge = [[-24, true], [86, true], [-24, true], [-100, false], [-100, true], [-24, true], [-100, true], [-24, true], [40, true], [-100, true], [106, true], [-100, true], [40, true], [16, false], [-100, true], [-44, false], [-44, true], [-44, false]];
const routes = LEVELS.map(level => {
  const runs = [];
  for (const offset of [0, 31, 97]) {
    const seed = 1000 + level.index * 97 + offset;
    if (process.argv.includes('--sweep')) {
      if (offset) continue;
      for (const x of [-100, -44, -24, 16, 40, 86, 106]) {
        for (const full of [true, false]) runs.push({ profile: 'search', seed, x, full, ...ride(level, seed, 5, true, full, x) });
      }
    } else {
      for (const [profile, ...inputs] of profiles) runs.push({ profile, seed, ...ride(level, seed, ...inputs) });
      const [x, full] = challenge[level.index - 1];
      runs.push({ profile: 'challenge', seed, ...ride(level, seed, 5, true, full, x) });
    }
  }
  return { id: level.id, targets: level.targets, reference: level.referenceScore, runs };
});
if (process.argv.includes('--verify')) {
  for (const route of routes) {
    const max = Math.max(...route.runs.map(r => r.score));
    if (max < route.reference - 3 || route.reference <= route.targets[3]) throw Error('Invalid reference ' + route.id);
    if (route.runs.some(r => r.goldPoints * 5 > r.score * 2)) throw Error('Coin share over 40% ' + route.id);
    if (route.runs.some(r => ['first', 'scatter'].includes(r.profile) && r.rank !== 'B')) throw Error('Five casually placed riders should earn B ' + route.id);
    if (route.runs.some(r => ['first', 'flat', 'scatter', 'mixed'].includes(r.profile) && ['S', 'SS'].includes(r.rank))) throw Error('Passive score above A ' + route.id);
    if (!route.runs.some(r => r.rank === 'SS' && r.coins >= r.possible * 0.6)) throw Error('Unreachable SS ' + route.id);
  }
  for (const [profile, grade] of [['two', 'A'], ['timed', 'S']]) {
    const runs = routes.flatMap(route => route.runs.filter(run => run.profile === profile));
    if (runs.filter(run => run.rank === grade).length < 0.8 * runs.length) {
      throw Error('Expected at least 80% of five-rider ' + profile + ' runs to earn ' + grade);
    }
  }
}
console.log(JSON.stringify(routes));
