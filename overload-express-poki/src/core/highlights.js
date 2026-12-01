import { RUN_MOMENTS, SHUTTER } from '../config/feedback.js';
export { RUN_MOMENTS } from '../config/feedback.js';
export const RUN_MOMENT_BY_ID = Object.fromEntries(RUN_MOMENTS.map(moment => [moment.id, moment]));

export function runMomentsAtArrival(world) {
  const crew = world.people.filter(p => !p.fallen && !p.returning && !p.bridgeRun && !p.grabbed && !p.flying);
  const riders = new Map(crew.map(p => [p.id, p]));
  const score = world.rankOf(world.finalScore).idx;
  const pyramid = p => p.typeId === 'fat' && p.grips.filter(g => g.triangle && riders.get(g.targetId)?.typeId === 'fat').length === 2;
  const highCable = p => {
    if (p.typeId !== 'vip' || p.boardingLayer < 5) return false;
    const seat = p.grips.find(g => g.kind === 'shoulder' && g.targetPart === 2);
    const brace = seat && riders.get(seat.targetId);
    if (!brace || !world.isRoofTie(brace, riders)) return false;
    const ends = brace.grips.filter(g => g.kind === 'tie').map(g => riders.get(g.targetId));
    return ends.length === 2 && ends.every(end => end?.typeId === 'thin' && end.boardingLayer >= 3) &&
      ends[0].boardingColumn !== ends[1].boardingColumn;
  };
  const facts = {
    royal_rivals: [...world.rivalSeconds.values()].some(pair => pair.seconds >= 0.8 && riders.has(pair.a) && riders.has(pair.b)),
    needle_tower: crew.some(p => p.boardingLayer >= 6),
    royal_circus: crew.some(highCable),
    sumo_mountain: world.departSumoCount >= 5 && crew.some(pyramid),
    steady_recovery: crew.some(p => p.savedWobble && p.grips.length),
    fallen_king: Boolean(world.kingLoss) && score >= 3,
    hairline_triple: world.hairlineCount >= 3,
    double_skywalk: crew.some(p => p.skywalks?.size >= 2),
    perfect_express: world.level.world >= 2 && !world.level.isDaily && !world.level.isEndless && score === 4 &&
      world.fallenTotal === 0 && world.finalCount === world.departCount,
  };
  return RUN_MOMENTS.filter(moment => facts[moment.id]).map(moment => moment.id);
}


export class SceneCamera {
  constructor() { this.reset(); }

  reset() {
    this.clock = 0;
    this.lastShot = -Infinity;
    this.shots = 0;
    this.pending = null;
    this.active = null;
  }

  request(shot) {
    if (this.pending && !shot.arrival && (this.pending.first || this.pending.priority > shot.priority)) return false;
    this.pending = shot;
    return true;
  }

  advance(dt, danger, reduceMotion = false) {
    this.clock += dt;
    if (danger) {
      this.active = null;
      if (!this.pending?.arrival) return { scale: 1 };
      const shot = this.pending;
      this.pending = null;
      return { shot, scale: 1 };
    }
    const shot = this.pending;
    let animated = false;
    if (shot) {
      this.pending = null;
      const free = this.shots < SHUTTER.budget && this.clock - this.lastShot >= SHUTTER.cooldown;
      if (free && !reduceMotion) {
        this.shots++;
        this.lastShot = this.clock;
        this.active = { ...SHUTTER, elapsed: 0 };
        animated = true;
      }
    }
    const active = this.active;
    if (!active) return { shot, scale: 1 };
    const { factor, duration } = active;
    const scale = active.frames > 0 ? 0 : active.elapsed < duration ? factor :
      factor + (1 - factor) * Math.min(1, (active.elapsed - duration) / SHUTTER.recovery);
    if (active.frames > 0) active.frames--;
    active.elapsed += dt;
    if (active.elapsed >= duration + SHUTTER.recovery) this.active = null;
    return { shot, scale, animated, flash: Math.max(0, 1 - active.elapsed / SHUTTER.flash) };
  }
}
