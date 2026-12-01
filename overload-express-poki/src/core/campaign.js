import { stationVehicle } from './vehicles.js';
// Campaign beats are visible terrain and structures along the running track.
import { TRACKS, CRATE_BEATS, LOW_GATE_OFFSETS, BEAT_OFFSETS, BACKGROUND_TRAINS, FINISH_RUNOUT, CAMPAIGN_PACING } from '../config/campaign.js';

export function campaignTrack(level) {
  const { index, maxSpeed, terminalBrake } = level;
  const world = Math.ceil(index / 6);
  const raceTime = CAMPAIGN_PACING.onTimeSeconds[world - 1];
  const deckLift = stationVehicle(index).roofY + 158;
  const starts = Math.round(maxSpeed * CAMPAIGN_PACING.openingSeconds);
  const spacing = Math.round(maxSpeed * CAMPAIGN_PACING.spacingSeconds[world - 1]);
  const decisions = [];
  const slopes = [], ramps = [], tunnels = [], terrain = [];
  const express = BACKGROUND_TRAINS[index];
  const backgroundExpress = express && { x: starts + express.slot * spacing, duration: express.duration };

  const route = TRACKS[index - 1];
  let distance = starts + (route.length - 1) * spacing + Math.round(maxSpeed * CAMPAIGN_PACING.finishSeconds);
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
  const runout = FINISH_RUNOUT[index] || 0;
  if (runout >= 800) {
    const rise = distance + runout * 0.23, fall = distance + runout * 0.52;
    hill(rise, runout * 0.28, 0.115);
    hill(fall, runout * 0.30, -0.115);
    decisions.push(rise, fall);
  }
  distance += runout;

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
    onTimeTarget: raceTime + CAMPAIGN_PACING.onTimeGrace + tunnels.filter(tunnel => !tunnel.walkableDeck).length * CAMPAIGN_PACING.bridgeGrace,
  };
}
