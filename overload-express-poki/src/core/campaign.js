// Ramp, uphill, downhill, wave, black bridge, yellow skywalk, passing express and final descent.
const TRACKS = [
  'rudburdu', 'rburbydu', 'rudwdrud', 'ruwdrudu', 'rbuybdrw', 'rbudbrdb',
  'rwudrrdu', 'rbudrbdu', 'ruwddrdu', 'rudwrrdu', 'ryubydrw', 'rdurdurD',
  'rdyupyrb', 'rwurdrwu', 'rudwprdu', 'ryubdyrw', 'rudryrdu', 'rbudbwdb',
];

export function campaignTrack(level) {
  const { index, maxSpeed, terminalBrake } = level;
  const world = Math.ceil(index / 6);
  const starts = Math.round(maxSpeed * 1.28);
  const spacing = Math.round(maxSpeed * 0.75 * 2.42);
  const decisions = [];
  const slopes = [], ramps = [], tunnels = [];
  let passingExpress;

  const distance = Math.round(maxSpeed * 16.4);
  const route = TRACKS[index - 1];
  const hill = (center, len, grade) => slopes.push({ x: Math.round(center - len / 2), len: Math.round(len), grade });
  for (const [slot, beat] of [...route].entries()) {
    const center = starts + slot * spacing;
    decisions.push(center);
    const grade = 0.16 + world * 0.022 + (slot % 3) * 0.014;
    if (beat === 'u') hill(center, spacing * 0.69, grade);
    if (beat === 'd') hill(center, spacing * 0.71, index === 3 ? -0.28 : -grade - 0.02);
    if (beat === 'D') {
      const start = Math.round(center - spacing * 0.35);
      const end = Math.round(distance - terminalBrake.dist - spacing * 0.30);
      slopes.push({ x: start, len: end - start, grade: -0.255 });
    }
    if (beat === 'w') {
      hill(center - spacing * 0.165, spacing * 0.33, grade);
      hill(center + spacing * 0.165, spacing * 0.33, -grade);
    }
    if (beat === 'r') ramps.push({ x: center, amp: 18 + world + (slot > 0 ? 2 : 0), highCoins: slot > 0 || index === 1 });
    if (beat === 'b') tunnels.push({
      x: center - 40, len: 158 + world * 14, clearY: -230 - (world - 1) * 17,
    });
    if (beat === 'y') tunnels.push({
      x: center - 40, len: 290 + (world - 1) * 18, depth: 22, clearY: -241 - (world - 1) * 9,
      walkableDeck: true, sideDeck: true, jumpAt: 248,
    });
    if (beat === 'p') passingExpress = { x: center, ...level.passingExpress };
  }
  decisions.push(distance - terminalBrake.dist);

  const mailStops = [Math.round(starts + spacing * 1.48)];
  if (index > 1) mailStops.push(Math.round(starts + spacing * (index % 2 ? 5.54 : 6.46)));
  return {
    world, distance, slopes, ramps, tunnels, passingExpress, mailStops,
    trackDecisions: decisions,
    coinStairsX: Math.round(starts + spacing * 1.4),
    coinRuns: [2.6, 4.7, 6.6].map(beat => Math.round(starts + spacing * beat)),
    onTimeTarget: 20.5 + (route.match(/b/g)?.length ?? 0) * 0.65,
  };
}
