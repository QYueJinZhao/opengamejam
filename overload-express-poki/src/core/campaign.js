import { stationVehicle } from './vehicles.js';
// Campaign beats are visible terrain and structures along the running track.
const TRACKS = [
  'rudburdu', 'rgurbydu', 'rudwdkud', 'ruwdfudu', 'rbuyhdrw', 'ryudbkdb',
  'rwudjrdu', 'rbudkbdu', 'ruwddldu', 'rudwrrdu', 'ryusydrw', 'rdurdurH',
  'rdyfwyrb', 'rwuldrwu', 'rudwskdu', 'ryusdyrw', 'rujryjdu', 'rgyfkhsL',
];

const CRATE_BEATS = {
  1: [1.63, 4.58, 6.55], 4: [1.74, 3.52, 6.52], 6: [2.7, 3.55, 5.7, 6.55],
  7: [1.73, 2.62, 5.62, 6.5], 8: [2.24, 2.65, 3.14, 3.53, 6.65],
  12: [2.6, 3.6, 4.65, 5.65], 13: [1.63, 2.65, 3.42, 6.57],
  17: [1.52, 2.58, 3.48, 6.57], 18: [2.58, 3.55, 4.57, 5.65, 6.5],
};

// Leave wheel-contact recovery time between a crest or impact and a low overhead gate.
const LOW_GATE_OFFSETS = {
  2: { 1: 276, 4: 300 },
  5: { 1: 421 },
  8: { 1: 398, 5: 469 },
  12: { 7: 540 },
  13: { 7: 420 },
  18: { 1: 432, 5: 470 },
};

const BEAT_OFFSETS = {
  2: { 0: -90, 3: -90 },
  5: { 0: -95 },
  // Limit the grade at the relocated bridge's exit.
  8: { 0: -115, 4: -100, 6: 32 },
  18: { 0: -125, 4: -155 },
};

const BACKGROUND_TRAINS = {
  13: { slot: 4, duration: 0.83 },
  15: { slot: 4, duration: 0.80 },
  18: { slot: 3, duration: 0.78 },
};

export function campaignTrack(level) {
  const { index, maxSpeed, terminalBrake } = level;
  const world = Math.ceil(index / 6);
  const raceTime = [15, 18, 22][world - 1];
  const deckLift = stationVehicle(index).roofY + 158;
  const starts = Math.round(maxSpeed * 1.28);
  const spacing = Math.round(maxSpeed * [1.62, 1.87, 2.09][world - 1]);
  const decisions = [];
  const slopes = [], ramps = [], tunnels = [], terrain = [];
  const express = BACKGROUND_TRAINS[index];
  const backgroundExpress = express && { x: starts + express.slot * spacing, duration: express.duration };

  const route = TRACKS[index - 1];
  let distance = starts + (route.length - 1) * spacing + Math.round(maxSpeed * 2.1);
  const hill = (center, len, grade) => slopes.push({ x: Math.round(center - len / 2), len: Math.round(len), grade });
  for (const [slot, beat] of [...route].entries()) {
    const center = starts + slot * spacing + (BEAT_OFFSETS[index]?.[slot] || 0);
    const gateShift = LOW_GATE_OFFSETS[index]?.[slot] || 0;
    decisions.push(center + gateShift);
    const grade = 0.16 + world * 0.022 + (slot % 3) * 0.014;
    if (beat === 'u') hill(center, spacing * 0.69, grade);
    if (beat === 'd') {
      const afterFlight = index === 14 && route[slot - 1] === 'l';
      hill(center + (afterFlight ? spacing * 0.23 : 0), spacing * (afterFlight ? 0.35 : 0.71), index === 3 ? -0.28 : -grade - 0.02);
    }
    if (beat === 'w') {
      hill(center - spacing * 0.165, spacing * 0.33, grade);
      hill(center + spacing * 0.165, spacing * 0.33, -grade);
    }
    if ('rkjlL'.includes(beat)) ramps.push({ x: center, amp: 18 + world + (slot > 0 ? 2 : 0), highCoins: true });
    if (beat === 'k') terrain.push({ kind: 'rock', x: center + 148, len: 65, height: 16 });
    if ('jL'.includes(beat)) terrain.push({ kind: 'gap', x: center + 102, len: beat === 'L' ? 180 : 150 });
    if (beat === 'j') {
      const x = center + 252, len = 230;
      slopes.push({ x, len, grade: -0.12 });
      terrain.push({ kind: 'landing', x, len });
    }
    if ('lL'.includes(beat)) {
      const longFlight = index === 14 && beat === 'l';
      const glacierGap = index === 9;
      const x = center + (longFlight ? 770 : glacierGap ? 234 : beat === 'L' ? 282 : 147);
      const len = longFlight ? 148 : 248;
      if (longFlight) terrain.push({ kind: 'gap', x: center + 20, len: 750, drop: 400 });
      if (glacierGap) terrain.push({ kind: 'gap', x: x - 146, len: 146 });
      slopes.push({ x, len, grade: -0.18 });
      terrain.push({ kind: 'landing', x, len });
    }
    if (beat === 's') terrain.push({ kind: 'seesaw', x: center - 176, len: 352 });
    if (beat === 'f') terrain.push({ kind: 'wash', x: center - 260, count: 3, spacing: 236, width: 60, height: 11 });
    if ('hH'.includes(beat)) {
      const span = spacing * (beat === 'H' ? 0.50 : 0.24);
      hill(center + gateShift - 222 - span * 0.5, span, -0.255);
      terrain.push({ kind: 'counter', x: center + gateShift - 175, len: 130, height: 25 });
    }
    if ('bghH'.includes(beat)) tunnels.push({
      x: center + gateShift - 40, len: 158 + world * 14,
      clearY: deckLift + (index === 1 ? -245 : beat === 'H' ? -287 : -230 - (world - 1) * 17),
      lift: beat === 'g' ? { travel: 58, period: 2.9 } : undefined,
    });
    if (beat === 'y') tunnels.push({
      x: center - 40, len: 290 + (world - 1) * 18, depth: 22, clearY: deckLift - 241 - (world - 1) * 9,
      walkableDeck: true, sideDeck: true, jumpAt: 248,
    });
  }
  if (index === 8) terrain.push({ kind: 'wash', x: Math.round(starts + spacing * 3.3), count: 2, spacing: 110, width: 60, height: 10 });
  for (const gate of tunnels.filter(tunnel => !tunnel.walkableDeck)) {
    const end = gate.x + gate.len + 12;
    for (const slope of slopes) {
      const slopeEnd = slope.x + slope.len;
      if (slope.x >= end || slopeEnd <= gate.x - 12) continue;
      if (slope.x < gate.x) slope.len = Math.max(0, gate.x - 12 - slope.x);
      else { slope.x = end; slope.len = Math.max(0, slopeEnd - end); }
    }
  }
  distance = Math.max(distance,
    ...slopes.map(slope => Math.ceil(slope.x + slope.len + terminalBrake.dist + 18)),
    ...tunnels.map(tunnel => Math.ceil(tunnel.x + tunnel.len + terminalBrake.dist + 130)));
  for (const beat of [...(CRATE_BEATS[index] || [2.62, 5.58]), 7.35]) {
    const x = Math.round(starts + spacing * beat);
    if (!tunnels.some(t => x > t.x - 140 && x < t.x + t.len + 140) &&
        !terrain.some(t => t.kind === 'gap' && x > t.x - 75 && x < t.x + t.len + 75)) {
      terrain.push({ kind: 'crate', x, len: 32, height: 46 });
    }
  }
  decisions.push(distance - terminalBrake.dist);

  const lowBridges = tunnels.filter(tunnel => !tunnel.walkableDeck);
  const safeMail = beat => {
    const anchor = Math.round(starts + spacing * beat);
    const buffer = maxSpeed * 0.72;
    for (const shift of [0, 180, -180, 360, -360, 540, -540]) {
      const x = anchor + shift;
      if (x > 200 && x < distance - terminalBrake.dist &&
          !lowBridges.some(tunnel => x >= tunnel.x - buffer && x <= tunnel.x + tunnel.len + buffer) &&
          !terrain.some(feature => feature.kind === 'gap' && x >= feature.x - 65 && x <= feature.x + feature.len + 65)) return x;
    }
    return null;
  };
  const mailStops = [safeMail(index === 2 ? 1.71 : 1.48), index > 1 ? safeMail(index % 2 ? 5.54 : 6.46) : null]
    .filter(x => x !== null);
  return {
    world, distance, slopes, ramps, tunnels, terrain, backgroundExpress, mailStops,
    trackDecisions: decisions,
    coinStairsX: Math.round(starts + spacing * 1.4),
    coinRuns: [2.6, 4.7, 6.6].map(beat => Math.round(starts + spacing * beat)),
    onTimeTarget: raceTime + 5 + tunnels.filter(tunnel => !tunnel.walkableDeck).length * 0.65,
  };
}
