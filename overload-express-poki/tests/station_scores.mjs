// Compare paid placements with the same physics and two driving controls as the player.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { DT, World, TRAIN, LEVELS } from '../src/core/physics.js';
import { SQUAD_CARD_LIST } from '../src/core/levels.js';
import { COIN_TYPES } from '../src/core/coins.js';
import { driveRoute, runExpert, runFormation } from './formation_balance.mjs';
import { FORMATION_GUIDES } from '../src/core/formations.js';

const ids = Object.fromEntries(SQUAD_CARD_LIST.map(card => [card.typeId, card.id]));
const foundationXs = [-110, 95, -55, 130, 54, 0, -138];
const themes = { 12: ['vip','thin','fat','acrobat'], 13: ['thin','fat','acrobat','vip'],
  14: ['vip','thin','fat','acrobat'], 15: ['vip','thin','fat','acrobat'],
  16: ['vip','thin','acrobat','acrobat'], 17: ['acrobat','thin','fat','vip'], 18: ['vip','thin','fat','acrobat'] };

export function ride(level, { height = 1, size = 5, x = -88, drive = true, crew = false, seed = 0 } = {}) {
  const roles = crew && themes[level.index] || level.unlockedTypes;
  const deck = roles.map(type => ids[type]);
  const w = new World(level, 1000 + level.index * 97 + seed, {deck});
  function board(type, px, py) {
    const index = w.runCards.findIndex(card => card.typeId === type);
    if (!w.canDeploySlot(index)) return null;
    w.selectLoadoutSlot(index);
    if (!w.launchAt(px,py)) return null;
    const rider = w.people.at(-1);
    for (let i = 0; i < 32; i++) w.step(DT);
    return rider;
  }
  const has = t => deck.includes(ids[t]);
  if (crew && level.roofGap && has('acrobat')) board('acrobat',0,TRAIN.roofY-42);
  if (crew && x < 0 && has('fat') && (level.passingExpress || level.slopes.some(slope => slope.grade < -0.16))) board('fat',105,TRAIN.roofY-15);
  let turn = 0;
  while (w.remainingPopulation() > 0 && w.people.length < size && turn < size + 8) {
    const px = turn === 0 ? x : foundationXs[(turn - 1) % foundationXs.length];
    const baseType = turn === 0 && crew && has('fat') ? 'fat' : 'thin';
    let top = board(baseType,px,TRAIN.roofY-10);
    for (let i = 1; top && i < height && w.people.length < size; i++) {
      const type = crew && has('vip') && i === height - 1 && w.remainingPopulation() > 0 ? 'vip' : 'thin';
      top = board(type,top.p1.x,top.p1.y-48);
    }
    turn++;
  }
  assert.ok(w.depart(),level.id + ' must have a legal formation');
  const spent = level.maxPop - w.remainingPopulation();
  const timing = seed === 31 ? 18 : seed === 97 ? -16 : 0;
  for (let t = 0; t < 8000 && w.phase !== 'arrived'; t++) {
    if (drive) driveRoute(w, timing);
    w.step(DT);
    w.drainEvents();
  }
  assert.equal(w.phase,'arrived',level.id);
  const r = w.scoreReceipt;
  const coinsHome = w.skyRings.filter(coin => coin.collected && !coin.carrier && !coin.lost);
  assert.equal(r.gold, coinsHome.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType || 'regular'].points, 0), level.id + ' coins brought home');
  return {score:r.total,rank:w.rankOf(r.total).name,spent,boarded:w.departCount,saved:w.finalCount,layers:r.layers,
    coinCount:r.routeCoins,available:r.routeMax,coinPoints:r.gold,crewPoints:r.crew,loot:r.loot,schedule:r.onTimeBonus,
    skywalk:w.skywalkClears.size,span:w.people.filter(rider=>w.isGapSpan(rider)).length,king:r.kingBonus,
    deck};
}

export function compare(level, seed = 0) {
  const run = opt => ride(level,{...opt,seed});
  const flat=run({drive:false}), two=run({height:2,x:level.roofGap ? 110 : -88}), three=run({height:3}), five=run({height:5});
  const crowded=run({drive:false,size:level.maxPop});
  const samples=[];
  for(const x of [-98, 82]) for(const crew of [false,true]) for(const height of [3,5,7]) {
    const setup={height,x,size:level.maxPop,crew};
    samples.push({setup,...run(setup)});
  }
  const features = {
    11: [{height:7,x:48}],     // use the right-hand lip of the rope bridge
    13: [{height:7,x:112}],    // keep the tower ahead of the passing express
    16: [{height:7,x:-16}],
    18: [{height:6,x:-64},{height:7,x:-60}],
  };
  for (const formation of features[level.index] || []) {
    const setup={...formation,size:level.maxPop,crew:true};
    samples.push({setup,...run(setup)});
  }
  const fixture = FORMATION_GUIDES[level.id].recipe;
  const timing = seed === 31 ? 18 : seed === 97 ? -16 : 0;
  const guided = runFormation(level,fixture,timing,true,true);
  const planned = result => ({
    score: result.score, rank: result.grade, spent: result.spent, boarded: result.sent, saved: result.arrived,
    layers: result.layers, coinCount: result.coins[0], available: result.coins[1], coinPoints: result.coinPoints,
    crewPoints: result.crew, loot: result.loot, schedule: result.schedule,
    skywalk: result.skywalk, span: result.span, king: result.king,
    deck: [...new Set([...result.deck, ...level.unlockedTypes])].map(role => ids[role]),
  });
  samples.push({ setup: { recommended: true }, ...planned(guided) });
  samples.push({ setup: { recommended: true, rush: true }, ...planned(runFormation(level,fixture,timing,'rush',true)) });
  samples.push({ setup: { expert: true }, ...planned(runExpert(level,timing,32)) });
  const best=samples.reduce((a,b)=> a.score>b.score ? a:b);
  const passiveTwin = best.setup.expert ? planned(runExpert(level,timing,32,false))
    : best.setup.recommended ? planned(runFormation(level,fixture,timing,false,true)) : run({...best.setup,drive:false});
  return {station:level.index,seed,thresholds:level.targets,flat,two,three,five,crowded,best,passiveTwin,samples};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const verify = process.argv.includes('--verify');
  const rows=[];
  for (const level of LEVELS) for (const seed of (verify || process.argv.includes('--calibrate') ? [0,31,97] : [0])) {
    const r=compare(level,seed);
    rows.push(r);
    console.error([level.id,seed,...['flat','two','three','five','crowded','best'].map(k=>r[k].score)].join(' '));
  }
  console.log(JSON.stringify(rows));
  if (verify) for (const r of rows) {
    const cruiseGrades = ['C','B','A'];
    assert.ok([r.flat,r.crowded,r.passiveTwin].every(ride=>cruiseGrades.includes(ride.rank)), 'Cruising remains below S at ' + r.station);
    if (r.station <= 2) assert.ok(r.flat.score >= r.thresholds[0], 'Five flat riders pass the tutorial');
    assert.ok(r.two.score < r.best.score, 'A short tower has room to improve at ' + r.station);
  }
  if (verify) for (const level of LEVELS) {
    const profiles = rows.filter(r => r.station === level.index);
    assert.ok(profiles.some(r=>r.samples.some(s=>s.rank==='SS' && s.score>=level.referenceScore)), 'reachable expert reference '+level.id);
  }
}
