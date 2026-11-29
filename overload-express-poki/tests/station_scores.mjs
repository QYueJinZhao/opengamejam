// Compare paid placements with the same physics and two driving controls as the player.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { DT, World, TRAIN, LEVELS } from '../src/core/physics.js';
import { SQUAD_CARD_LIST } from '../src/core/levels.js';
import { COIN_TYPES } from '../src/core/coins.js';
import { runFormation } from './formation_balance.mjs';
import { STATION_TRIALS } from './station_formations.mjs';

const ids = Object.fromEntries(SQUAD_CARD_LIST.map(card => [card.typeId, card.id]));
const foundationXs = [-110, 95, -55, 130, 54, 0, -138];
const themes = { 12: ['vip','thin','fat','tall'], 13: ['thin','fat','acrobat','vip'],
  14: ['vip','thin','fat','acrobat'], 15: ['vip','thin','fat','acrobat'],
  16: ['vip','thin','acrobat','tall'], 17: ['tall','thin','fat','vip'], 18: ['vip','thin','fat','acrobat'] };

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
  if (crew && level.roofGap && has('tall')) board('tall',0,TRAIN.roofY-48);
  if (crew && level.roadsideStops && has('acrobat')) board('acrobat',-122,-96);
  if (crew && x < 0 && has('fat') && (level.passingExpress || level.slopes.some(slope => slope.grade < -0.16))) board('fat',105,TRAIN.roofY-15);
  let turn = 0;
  while (w.remainingBudget() > 0 && w.people.length < size && turn < size + 8) {
    const px = turn === 0 ? x : foundationXs[(turn - 1) % foundationXs.length];
    const baseType = turn === 0 && crew && has('fat') ? 'fat' : 'thin';
    let top = board(baseType,px,TRAIN.roofY-10);
    for (let i = 1; top && i < height && w.people.length < size; i++) {
      const type = crew && has('vip') && i === height - 1 && w.remainingBudget() >= 3 ? 'vip' : 'thin';
      top = board(type,top.p1.x,top.p1.y-48);
    }
    turn++;
  }
  assert.ok(w.depart(),level.id + ' must have a legal formation');
  const spent = level.maxWeight - w.remainingBudget();
  const timing = seed === 31 ? 18 : seed === 97 ? -16 : 0;
  for (let t = 0; t < 8000 && w.phase !== 'arrived'; t++) {
    if (drive) {
      const bridge = w.tunnelAlert;
      const duck = Boolean(bridge && !bridge.walkableDeck && bridge.dist <= 175 + timing) || Boolean(w.passingAlert || w.terminalBrakeActive);
      if (w.crouching && !duck) w.releaseBridgeBank();
      w.crouching = duck;
      if (bridge?.walkableDeck && bridge.dist > 36 && bridge.dist < (bridge.jumpAt ?? 125) + timing && !w.jumpCooldown) w.triggerJump();
    }
    w.step(DT);
    w.drainEvents();
  }
  assert.equal(w.phase,'arrived',level.id);
  const r = w.scoreReceipt;
  const coinsHome = w.skyRings.filter(coin => coin.collected && !coin.carrier && !coin.lost);
  assert.equal(r.gold, coinsHome.reduce((sum, coin) => sum + COIN_TYPES[coin.coinType || 'regular'].points, 0), level.id + ' coins brought home');
  return {score:r.total,rank:w.rankOf(r.total).name,spent,boarded:w.departCount,saved:w.finalCount,layers:r.layers,
    coinCount:r.routeCoins,available:r.routeMax,coinPoints:r.gold,crewPoints:r.crew,rolePoints:r.roleBonus,
    skywalk:r.skywalkBonus,span:r.gapBonus,king:r.kingBonus,escort:r.sumoBonus,road:r.hitchhiker,
    deck,roadside:w.hitchhikers.filter(h=>h.picked).map(h=>({x:h.x}))};
}

export function compare(level, seed = 0) {
  const run = opt => ride(level,{...opt,seed});
  const flat=run({drive:false}), two=run({height:2,x:level.roofGap ? 110 : -88}), three=run({height:3}), five=run({height:5});
  const crowded=run({drive:false,size:level.maxWeight});
  const samples=[];
  for(const x of [-98, 82]) for(const crew of [false,true]) for(const height of [3,5,7]) {
    const setup={height,x,size:level.maxWeight,crew};
    samples.push({setup,...run(setup)});
  }
  const features = {
    11: [{height:7,x:48}],     // use the right-hand lip of the rope bridge
    13: [{height:7,x:112}],    // keep the tower ahead of the passing express
    16: [{height:7,x:-16}],
    18: [{height:6,x:-64},{height:7,x:-60}],
  };
  for (const formation of features[level.index] || []) {
    const setup={...formation,size:level.maxWeight,crew:true};
    samples.push({setup,...run(setup)});
  }
  const fixture = STATION_TRIALS[level.index - 1].fit;
  const timing = seed === 31 ? 18 : seed === 97 ? -16 : 0;
  const guided = runFormation(level,fixture,timing,true,true);
  const planned = result => ({
    score: result.score, rank: result.grade, spent: result.spent, boarded: result.sent, saved: result.arrived,
    layers: result.layers, coinCount: result.coins[0], available: result.coins[1], coinPoints: result.coinPoints,
    crewPoints: result.crew, rolePoints: result.rolePoints, skywalk: result.skywalk, span: result.span,
    king: result.king, escort: result.wind, road: result.road,
    deck: [...new Set([...result.deck, ...level.unlockedTypes])].map(role => ids[role]),
    roadside: result.roadside,
  });
  samples.push({ setup: { recommended: true }, ...planned(guided) });
  const best=samples.reduce((a,b)=> a.score>b.score ? a:b);
  const passiveTwin = best.setup.recommended ? planned(runFormation(level,fixture,timing,false,true)) : run({...best.setup,drive:false});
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
    assert.ok(['B', 'C'].includes(r.flat.rank), 'Sparse five-rider layout cannot earn A at ' + r.station);
    if (r.station <= 2) assert.equal(r.flat.rank, 'B', 'Five flat riders pass the tutorial');
    assert.ok(['A', 'B', 'C'].includes(r.two.rank), 'Sparse two-layer layout cannot earn S at ' + r.station);
    assert.ok(r.crowded.score<r.thresholds[3],'passive crowd reaches SS '+r.station);
    assert.ok(r.best.score>=r.thresholds[3],'unreachable SS '+r.station);
  }
  if (verify) for (const level of LEVELS) {
    const profiles = rows.filter(r => r.station === level.index);
    assert.ok(profiles.some(r=>r.samples.some(s=>s.rank==='SS' && s.coinCount>=s.available*.6)),'coin-rich SS '+level.id);
  }
}
