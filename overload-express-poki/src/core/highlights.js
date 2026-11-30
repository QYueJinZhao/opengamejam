export const SCENE_STAMPS = [
  { id: 'royal_rivals', name: ['ROYAL REFEREE', '劝架大师'], detail: ['Carry two rival Kings home.', '两位互推的国王双双到站。'], icon: 'crown', color: '#be7835' },
  { id: 'needle_tower', name: ['SKYLINE OUTLAW', '违章建筑师'], detail: ['Deliver a rider from layer six or higher.', '六层以上针塔的顶层到站。'], icon: 'passenger', color: '#3086a2' },
  { id: 'royal_circus', name: ['ROYAL CIRCUS', '皇家马戏团'], detail: ['Deliver a King on a high cable.', '双跑酷塔搭高空软轿，国王到站。'], icon: 'gap', color: '#35826b' },
  { id: 'sumo_mountain', name: ['SUMO MOUNTAIN', '肉山大魔王'], detail: ['Run with five Sumos and deliver their pyramid.', '上阵五位胖叔，完整保住品字三角。'], icon: 'passenger', color: '#b9623b' },
  { id: 'cannonball', name: ['HUMAN CANNONBALL', '人体炮弹'], detail: ['Catch a rare coin at the peak of a belly launch.', '肚皮弹射到最高点时摘到星币或宝石。'], icon: 'star', color: '#de8e2e' },
  { id: 'steady_recovery', name: ['LAST-SECOND SAVE', '悬崖勒马'], detail: ['Duck through a wobble and bring the rider home.', '单胖或单人顶王摇晃时缩头救回，到站。'], icon: 'crouch', color: '#bb6455' },
  { id: 'fallen_king', name: ['FAREWELL, MAJESTY', '陛下走好！'], detail: ['Earn S or SS after losing a King.', '国王摔飞，其余乘客拿到 S 或 SS。'], icon: 'crown', color: '#765686' },
  { id: 'hairline_triple', name: ['HAIRLINE HAT TRICK', '贴脸死神'], detail: ['Duck under three black bridges by a hair.', '同一趟三次贴脸缩头过黑桥。'], icon: 'crouch', color: '#76514c' },
  { id: 'double_skywalk', name: ['SKYWALK REGULAR', '无桥不欢'], detail: ['Deliver a Sprinter who ran two yellow bridges.', '同一位跑酷仔跑过两座黄桥并到站。'], icon: 'skywalk', color: '#2b7d9a' },
  { id: 'perfect_express', name: ['PERFECT EXPRESS', '零损特快'], detail: ['Clear a chapter 2 or 3 station with SS and zero losses.', '二区或三区零掉人拿到 SS。'], icon: 'train', color: '#3e8060' },
];

export const STAMP_GOLD = 20;
export const SCENE_STAMP_BY_ID = Object.fromEntries(SCENE_STAMPS.map(stamp => [stamp.id, stamp]));

export function sceneStampsAtArrival(world) {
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
    sumo_mountain: world.departSnapshot?.people.filter(p => p.typeId === 'fat').length >= 5 && crew.some(pyramid),
    cannonball: world.cannonCoin,
    steady_recovery: crew.some(p => p.savedWobble && p.grips.length),
    fallen_king: Boolean(world.kingLoss) && score >= 3,
    hairline_triple: world.hairlineCount >= 3,
    double_skywalk: crew.some(p => p.skywalks?.size >= 2),
    perfect_express: world.level.world >= 2 && !world.level.isDaily && !world.level.isEndless && score === 4 &&
      world.fallenTotal === 0 && world.finalCount === world.departCount,
  };
  return SCENE_STAMPS.filter(stamp => facts[stamp.id]).map(stamp => stamp.id);
}

const SHUTTER = {
  regular: { duration: 0.15, factor: 0.28, frames: 2 },
  unlock: { duration: 0.26, factor: 0.18, frames: 3 },
};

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
      const free = this.shots < 2 && this.clock - this.lastShot >= 3.5;
      if (free && !reduceMotion) {
        const timing = shot.first ? SHUTTER.unlock : SHUTTER.regular;
        this.shots++;
        this.lastShot = this.clock;
        this.active = { ...timing, elapsed: 0 };
        animated = true;
      }
    }
    const active = this.active;
    if (!active) return { shot, scale: 1 };
    const { factor, duration } = active;
    const scale = active.frames > 0 ? 0 : active.elapsed < duration ? factor :
      factor + (1 - factor) * Math.min(1, (active.elapsed - duration) / 0.08);
    if (active.frames > 0) active.frames--;
    active.elapsed += dt;
    if (active.elapsed >= duration + 0.08) this.active = null;
    return { shot, scale, animated, flash: Math.max(0, 1 - active.elapsed / 0.17) };
  }
}
