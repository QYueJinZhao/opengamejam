import { defaultPoseForSlot, VEHICLES } from './vehicles.js';

export const ARCHETYPES = {
  normal: {
    id: 'normal', name: '通勤打工人', mass: 65, gripMult: 1.0, cfMult: 1.0,
    verticalResist: 1.0, styleBonus: 1.0, icon: '🙂', tag: '标准',
    quirk: '稳健通勤，不添乱',
  },
  gymbro: {
    id: 'gymbro', name: '健身壮汉', mass: 130, gripMult: 1.45, cfMult: 0.65,
    verticalResist: 1.35, styleBonus: 1.25, icon: '🏋️', tag: '130kg铁臂',
    quirk: '双倍体重死抓不放，放车尾易翘头、放单侧秒倾斜',
  },
  acrobat: {
    id: 'acrobat', name: '杂技瑜伽哥', mass: 48, gripMult: 1.05, standGripMult: 1.65,
    cfMult: 0.85, verticalResist: 0.72, styleBonus: 1.55, icon: '🧘', tag: '车顶舞王',
    quirk: '轻盈48kg且站立超稳，天生属于车顶最高处',
  },
  curry: {
    id: 'curry', name: '咖喱外卖员', mass: 68, gripMult: 0.95, cfMult: 1.08,
    verticalResist: 0.95, styleBonus: 1.3, icon: '🍛', tag: '香辣喷射',
    quirk: '侧倾颠簸晃洒咖喱触发香辣冲刺；一滴不洒送达+60小费',
  },
  rich: {
    id: 'rich', name: '赶飞机暴发户', mass: 62, gripMult: 0.82, cfMult: 1.22,
    verticalResist: 0.85, styleBonus: 1.4, icon: '💸', tag: '沿途撒钱',
    quirk: '每2.5秒焦急撒金币、送达双倍车费；摔飞则漫天撒币',
  },
  disco: {
    id: 'disco', name: '街头迪斯科王', mass: 64, gripMult: 1.1, cfMult: 0.95,
    verticalResist: 1.0, styleBonus: 1.35, icon: '🕺', tag: '狂欢光环',
    quirk: '全车抓握恢复+30%，自带+1.8m吸金光环与节奏摇摆',
  },
};

export const ARCHETYPE_IDS = Object.keys(ARCHETYPES);

export function getArchetype(id) {
  return typeof id === 'string' && Object.hasOwn(ARCHETYPES, id)
    ? ARCHETYPES[id]
    : ARCHETYPES.normal;
}

// 每轮 16 人有 6 名标准乘客。S1 从开场组合开始，后续关卡错开队首。
const QUEUE_ORDER = [
  'gymbro', 'curry', 'acrobat', 'rich', 'normal', 'disco', 'normal', 'gymbro',
  'normal', 'acrobat', 'normal', 'curry', 'disco', 'normal', 'rich', 'normal',
];

/** 返回零基队列索引对应的词条 ID。 */
export function assignQueueArchetype(levelId, index) {
  const numericId = Number(typeof levelId === 'string' ? levelId.replace(/^S/i, '') : levelId);
  const level = Number.isSafeInteger(numericId) && numericId > 0 ? numericId : 1;
  const queueIndex = Number.isSafeInteger(index) && index >= 0 ? index : 0;
  const length = QUEUE_ORDER.length;
  const offset = ((level - 1) % length) * 5;
  return QUEUE_ORDER[(queueIndex % length + offset) % length];
}

const DEFAULT_PERKS = {
  speedMult: 1,
  gripRegenMult: 1,
  coinMult: 1,
  jumpMult: 1,
  styleBonus: 0,
  stuntMult: 1,
};

const FORMATIONS = {
  acrobat_parade: {
    name: '印度阅兵杂技团', icon: '🤸', perkText: '风格 +0.25，金币 +15%',
    perks: { styleBonus: 0.25, coinMult: 1.15 },
  },
  stealth_missile: {
    name: '贴地导弹流', icon: '⚡', perkText: '速度 +6%',
    perks: { speedMult: 1.06 },
  },
  tilt_daredevil: {
    name: '偏心单轮侠', icon: '🛞', perkText: '特技 +50%，风格 +0.20',
    perks: { stuntMult: 1.5, styleBonus: 0.2 },
  },
  wheelie_rocket: {
    name: '翘头火箭队', icon: '🚀', perkText: '跳跃 +12%，特技 +35%',
    perks: { jumpMult: 1.12, stuntMult: 1.35 },
  },
  rainbow_circus: {
    name: '满汉全席大杂烩', icon: '🎪', perkText: '金币 +25%，抓握恢复 +15%',
    perks: { coinMult: 1.25, gripRegenMult: 1.15 },
  },
  backward_philosopher: {
    name: '倒看世界哲学家', icon: '🙃', perkText: '风格 +0.22，金币 +12%',
    perks: { styleBonus: 0.22, coinMult: 1.12 },
  },
  mirror_squad: {
    name: '对称强迫症', icon: '🪞', perkText: '抓握恢复 +22%',
    perks: { gripRegenMult: 1.22 },
  },
  street_express: {
    name: '街头满载特快', icon: '🛵', perkText: '基础收益',
    perks: {},
  },
};

function formation(id) {
  const entry = FORMATIONS[id];
  return { id, ...entry, perks: { ...DEFAULT_PERKS, ...entry.perks } };
}

function riderArchetypeId(rider) {
  return getArchetype(rider?.archetypeId ?? rider?.archetype?.id ?? rider?.archetype ?? rider?.id ?? rider).id;
}

// riders 可以按挂点 ID 索引，也可以是带 slotId 的乘客数组。
function occupiedRiders(sim, riders) {
  return (sim?.occupiedSlots?.() ?? []).map((slot) => {
    const id = typeof slot === 'string' ? slot : slot.id;
    const placement = sim.getPlacement(id);
    const riderId = placement?.riderId ?? slot.riderId ?? id;
    let rider;
    if (Array.isArray(riders)) {
      rider = riders.find((entry) => entry?.slotId === id || entry?.id === riderId);
    } else if (riders instanceof Map) {
      rider = riders.get(id) ?? riders.get(riderId);
    } else {
      rider = riders?.[id] ?? riders?.[riderId];
    }
    const pose = placement?.poseId ?? placement?.pose?.id ?? placement?.pose;
    return {
      id,
      slot,
      pose: pose ?? defaultPoseForSlot(slot),
      yaw: placement?.yaw ?? slot.faceYaw ?? 0,
      archetypeId: riderArchetypeId(rider),
    };
  });
}

export function evaluateFormation(sim, riders) {
  const occupied = occupiedRiders(sim, riders);
  const count = occupied.length;
  if (count === 0) return null;

  if (occupied.filter(({ pose }) => pose === 'stand').length >= 2) return formation('acrobat_parade');
  if (count >= 3 && (occupied.every(({ pose }) => pose === 'prone') || sim.topHeight <= 1.85)) {
    return formation('stealth_missile');
  }
  const lateralOffset = Math.abs(sim.com?.x);
  if (count >= 2 && lateralOffset >= 0.26) return formation('tilt_daredevil');
  if (count >= 2 && sim.com?.z <= -0.32) return formation('wheelie_rocket');

  const specialArchetypes = new Set(occupied.map(({ archetypeId }) => archetypeId));
  specialArchetypes.delete('normal');
  if (specialArchetypes.size >= 3) return formation('rainbow_circus');

  const backward = occupied.filter(({ yaw }) => Math.abs(Math.abs(yaw) - Math.PI) < 0.3).length;
  if (count >= 2 && backward > count / 2) return formation('backward_philosopher');
  if (count >= 3 && lateralOffset < 0.08) return formation('mirror_squad');
  return formation('street_express');
}

const SYNERGIES = {
  human_tower: {
    name: '铁塔底座', icon: '🗼', desc: '健身壮汉扛人，2层稳如铁塔', bonusText: '骑肩稳度 +40%',
  },
  spice_party: {
    name: '咖喱迪斯科', icon: '🔥', desc: '咖喱紧挨迪斯科王，香辣热得快', bonusText: '咖喱加热 ×1.5',
  },
  vip_bodyguard: {
    name: '贴身保镖', icon: '🛡️', desc: '壮汉贴身护送暴发户，抗甩加倍', bonusText: '暴发户抗甩 +45%',
  },
  curry_sponsor: {
    name: '土豪买单', icon: '💸', desc: '暴发户蹭上热咖喱，撒币更大方', bonusText: '撒币 +10 / 次',
  },
};

function riderPosition(sim, id, slot) {
  const worldPos = sim.getRiderWorldPos?.(id);
  if (worldPos != null) return worldPos;
  const slotPos = slot.pos ?? sim.slotLocalPos?.(id) ?? slot.localPos;
  if (!slotPos) return null;
  const [x, y, z] = slotPos;
  return { x, y, z };
}

function distance3D(a, b) {
  if (!a || !b) return Infinity;
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function evaluateSynergies(sim, riders) {
  const occupied = occupiedRiders(sim, riders).map(({ id, slot, archetypeId }) => ({
    id,
    archetypeId,
    parentSlotId: slot.parentSlotId,
    pos: riderPosition(sim, id, slot),
  }));
  const synergies = [];

  function addSynergy(id, archetypeId, matchesPair) {
    for (const first of occupied) {
      if (first.archetypeId !== archetypeId) continue;
      const second = occupied.find((other) => other.id !== first.id && matchesPair(first, other));
      if (second) {
        synergies.push({ id, ...SYNERGIES[id], slots: [first.id, second.id] });
        return;
      }
    }
  }

  addSynergy('human_tower', 'gymbro', (base, upper) => upper.parentSlotId === base.id || (
    base.pos && upper.pos
    && Math.hypot(base.pos.x - upper.pos.x, base.pos.z - upper.pos.z) < 0.65
    && upper.pos.y - base.pos.y > 0.45
  ));
  addSynergy('spice_party', 'curry', (a, b) => b.archetypeId === 'disco' && distance3D(a.pos, b.pos) <= 1.25);
  addSynergy('vip_bodyguard', 'gymbro', (a, b) => b.archetypeId === 'rich' && distance3D(a.pos, b.pos) <= 1.15);
  addSynergy('curry_sponsor', 'curry', (a, b) => b.archetypeId === 'rich' && distance3D(a.pos, b.pos) <= 1.25);
  return synergies;
}

function synergyLabel(synergy) {
  const name = typeof synergy === 'string' ? synergy : synergy?.name;
  if (!name) return '';
  const icon = synergy?.icon ?? Object.values(SYNERGIES).find((entry) => entry.name === name)?.icon;
  return icon ? `${icon} ${name}` : name;
}

const DARE_CONTRACTS = {
  cow_bullfighter: { title: '神牛斗牛士', desc: '贴脸擦肩神牛 1 次' },
  close_duck_dare: { title: '限高杆下见', desc: '按 S 惊险钻杆 1 次' },
  stand_finish: { title: '站着冲线', desc: '至少 1 人站立安全冲线' },
  stunt_show: { title: '街头特技秀', desc: '完成 1 次翘头、侧倾或香辣特技' },
  clean_full: { title: '全员到站', desc: '零掉落送达至少 3 人' },
};

const ROTATING_DARES = ['stand_finish', 'stunt_show', 'clean_full'];

function hasLevelFeature(level, id) {
  const names = id === 'cows' ? ['cows', 'cow'] : [id];
  return [level, level?.features, level?.hazards, level?.obstacles].some((features) => {
    if (Array.isArray(features)) {
      return features.some((feature) => names.includes(feature?.type ?? feature?.kind ?? feature?.id ?? feature));
    }
    return names.some((name) => {
      const value = features?.[name];
      return Array.isArray(value) ? value.length > 0 : Boolean(value);
    });
  });
}

export function pickDareContract(level) {
  const rotation = (Number(level?.id) || 1) % ROTATING_DARES.length;
  let id = ROTATING_DARES[rotation] ?? 'stunt_show';
  if (hasLevelFeature(level, 'cows')) id = 'cow_bullfighter';
  else if (hasLevelFeature(level, 'height')) id = 'close_duck_dare';
  return { id, ...DARE_CONTRACTS[id], reward: 100 };
}

/** actionInfo 可提供 type、alignMode、slotId、archetypeId、capacity 和 synergy。 */
export function stationQuip(sim, riders, level, actionInfo = {}) {
  const synergy = actionInfo?.synergy;
  if (synergy?.name) {
    const bonus = synergy.bonusText ? `${synergy.bonusText}！` : '';
    return `组合技「${synergy.name}」亮了！${bonus}`;
  }

  const type = actionInfo?.type ?? actionInfo?.kind;
  const alignMode = actionInfo?.alignMode ?? (type === 'align' ? actionInfo?.mode : undefined);
  if (alignMode === 'symmetry') return '左右排匀了，我的眼睛终于舒坦。';
  if (alignMode === 'compact') return '贴紧点，今天坐的是压缩包！';

  if (sim?.topHeight > 2.25) {
    return hasLevelFeature(level, 'height')
      ? '限高两米二五，脑袋都收一收！'
      : '这高度，得给车顶单买机票了！';
  }

  const occupied = occupiedRiders(sim, riders);
  const actedOn = occupied.find(({ id }) => id === actionInfo?.slotId);
  const archetypeId = riderArchetypeId(actionInfo?.rider ?? actionInfo?.archetypeId ?? actedOn?.archetypeId);
  const slot = actionInfo?.slot ?? actedOn?.slot;
  if (archetypeId === 'gymbro' && Math.abs(sim?.com?.x) >= 0.26) return '我就坐了一下，车怎么歪了？';
  if (archetypeId === 'gymbro' && sim?.com?.z <= -0.32) return '我坐后排，车头怎么先起飞了？';
  if (archetypeId === 'curry') return '咖喱扶稳了，别给街坊加菜！';
  if (archetypeId === 'rich' && (slot?.tier === 3 || actedOn?.id.startsWith('slot_t3_'))) {
    return '我赶飞机，怎么先挂上机翼了？';
  }
  if (archetypeId === 'disco') return '抓稳了，下一站是舞池！';

  if (occupied.length > 0 && occupied.every(({ pose }) => pose === 'prone')) {
    return '全体趴平，咱们演一车烙饼！';
  }
  const capacity = actionInfo?.capacity ?? sim?.vehicle?.slots?.length;
  if (occupied.length > 0 && (actionInfo?.fullLoad === true || occupied.length === capacity)) {
    return '人齐了，车轱辘准备离地！';
  }
  return '师傅，这趟也算通勤打卡吧？';
}

function eventCount(events, ...types) {
  return events.filter((event) => types.includes(event?.type ?? event)).length;
}

function nonNegative(value, fallback = 0) {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * summary 提供 delivered、lost、boarded、capacity 和 styleMult。
 * tripLog 可提供 events、stuntCount、archetypeIds、formationId、dareCompleted、hornEvents 和 synergies。
 * 事件 type 采用 spicy_turbo、cow_near_miss、dare_complete、formation、stunt 或 drop。
 */
export function composeTabloidReport(summary = {}, tripLog = {}) {
  const events = Array.isArray(tripLog) ? tripLog : (tripLog?.events ?? []);
  const delivered = nonNegative(summary?.delivered);
  const lost = Math.max(nonNegative(summary?.lost), eventCount(events, 'drop'));
  const stunts = Math.max(
    nonNegative(summary?.stuntCount),
    nonNegative(tripLog?.stuntCount ?? tripLog?.stunts),
    eventCount(events, 'stunt', 'wheelie', 'tilt', 'spicy_turbo', 'spicyTurbo'),
  );
  const style = nonNegative(summary?.styleMult ?? summary?.styleMultiplier ?? summary?.style, 1);
  const archetypes = new Set(tripLog?.archetypeIds ?? tripLog?.archetypes ?? []);
  for (const event of events) {
    if (event?.archetypeId) archetypes.add(event.archetypeId);
  }
  const variety = ARCHETYPE_IDS.filter((id) => archetypes.has(id)).length;

  const spicy = tripLog?.spicyTurboCount > 0 || tripLog?.spicyTurbo === true
    || eventCount(events, 'spicy_turbo', 'spicyTurbo') > 0;
  const cow = tripLog?.cowNearMisses > 0 || eventCount(events, 'cow_near_miss', 'cowNearMiss') > 0;
  const dare = tripLog?.dareCompleted === true || eventCount(events, 'dare_complete', 'dareComplete') > 0;
  const parade = (tripLog?.formationId ?? tripLog?.formation?.id ?? tripLog?.formation) === 'acrobat_parade'
    || events.some((event) => event?.type === 'formation' && event.formationId === 'acrobat_parade');
  const capacity = summary?.capacity;
  const allSafe = lost === 0 && (summary?.lost === 0 || summary?.boarded === delivered);
  const full = summary?.fullLoad === true || (capacity > 0 && delivered >= capacity);
  const cleanFull = delivered > 0 && allSafe && full;
  const synergies = Array.isArray(tripLog?.synergies) ? tripLog.synergies : [];

  const highlights = [];
  if (spicy) highlights.push(['🌶️ 香辣喷射', '车屁股一冒烟，全街闻见咖喱味！']);
  if (cow) highlights.push(['🐄 神牛贴脸', '神牛贴脸查票，司机擦着牛角溜了！']);
  if (dare) highlights.push(['🏆 悬赏达成', '这活不白整，街坊悬赏当场兑现！']);
  if (parade) highlights.push(['🤸 阅兵杂技团', '路人以为在阅兵，凑近一看是通勤车！']);
  if (cleanFull) highlights.push(['🛵 零伤满载', '满车挤成沙丁鱼，到站居然一个不少！']);
  if (delivered === 0 && lost > 0) highlights.push(['🪂 全员跳伞', '全员半路跳伞！司机一个人寂寞冲线！']);
  if (delivered > 0 && lost >= 3) highlights.push(['🥟 一路下饺子', '一路掉人像下饺子，居然还有幸存者！']);
  if (lost > 0) highlights.push(['💨 半路掉人', '本报向半路飞走的乘客致意，下回争取开稳！']);
  if (stunts > 0) highlights.push([`✨ 特技 ×${stunts}`, '车轮忙赶路，乘客忙给街坊露一手！']);
  if (tripLog?.hornEvents > 0) highlights.push(['📣 喇叭整活', '喇叭一响，神牛让路全街起舞！']);
  const firstSynergy = synergyLabel(synergies[0]);
  if (firstSynergy) highlights.push([firstSynergy, '车上刚亮组合技，街坊已经在抄座位表了！']);

  const heatScore = Number((
    delivered * 1.4 + stunts * 2.2 + Math.max(0, style - 1) * 3 + variety * 0.8 + (dare ? 4 : 0)
    + synergies.length * 1.2
  ).toFixed(1));
  return {
    headline: highlights[0]?.[1] ?? (delivered > 0
      ? `${delivered} 位乘客到站，司机收工先喘口气！`
      : '本报蹲了一趟车，今天先发通勤简讯。'),
    subhead: `送达 ${delivered} 人 · 掉落 ${lost} 人 · 特技 ${stunts} 次 · 风格 ×${style.toFixed(2)} · ${variety} 种词条`,
    heatScore,
    heatLabel: `🔥 ${heatScore.toFixed(1)}万围观`,
    badges: highlights.map(([badge]) => badge),
    verdict: heatScore >= 15 ? '全城都在转发' : heatScore >= 5 ? '街坊已经传开了' : '街角小报头版',
  };
}

const CHALLENGE_GRADES = new Set(['C', 'B', 'A', 'S', 'SS']);

function challengeFormationName(value) {
  if (typeof value !== 'string') return '';
  const clean = value.replace(/[<>\u0000-\u001f\u007f-\u009f]/g, '').trim();
  return Array.from(clean).slice(0, 16).join('');
}

function challengeCount(value) {
  const count = Math.floor(nonNegative(Number(value)));
  return Number.isSafeInteger(count) ? count : 0;
}

export function encodeChallengeQuery(info = {}) {
  const params = new URLSearchParams({
    ch: '1',
    lv: info?.levelId ?? 1,
    vh: info?.vehicleId ?? 'escooter',
    gr: info?.grade ?? '',
    tm: info?.elapsed ?? 0,
    dl: info?.delivered ?? 0,
    dr: info?.dropped ?? 0,
    ht: info?.heatScore ?? 0,
  });
  const formationName = challengeFormationName(info?.formationName);
  if (formationName) params.set('fm', formationName);
  return `?${params}`;
}

export function parseChallengeQuery(search = '') {
  const params = new URLSearchParams(search);
  const level = params.get('lv')?.trim() ?? '';
  const levelId = Number(level);
  if (params.get('ch') !== '1' || !/^\d+$/.test(level) || levelId < 1 || levelId > 18) return null;

  const vehicleId = params.get('vh')?.trim().toLowerCase() ?? '';
  const grade = params.get('gr')?.trim().toUpperCase() ?? '';
  return {
    levelId,
    vehicleId: Object.hasOwn(VEHICLES, vehicleId) ? vehicleId : 'escooter',
    grade: CHALLENGE_GRADES.has(grade) ? grade : '',
    elapsed: nonNegative(Number(params.get('tm'))),
    delivered: challengeCount(params.get('dl')),
    dropped: challengeCount(params.get('dr')),
    formationName: challengeFormationName(params.get('fm')),
    heatScore: nonNegative(Number(params.get('ht'))),
  };
}

export function buildChallengeShareText(report = {}, shareUrl = '') {
  const formation = report?.formation;
  const formationName = report?.formationName || (typeof formation === 'string' ? formation : formation?.name);
  const synergies = Array.isArray(report?.synergies) ? report.synergies.map(synergyLabel).filter(Boolean) : [];
  const elapsed = nonNegative(report?.elapsed).toFixed(1);
  const heatLabel = report?.heatLabel || `🔥 ${nonNegative(report?.heatScore).toFixed(1)}万围观`;
  return [
    '【满载狂飙3D 热搜战书】',
    report?.headline || '这一车把导航吓得改口了！',
    `评级 ${report?.grade || '—'} · 用时 ${elapsed} 秒 · 送达 ${nonNegative(report?.delivered)} 人 · 掉落 ${nonNegative(report?.dropped)} 人`,
    `${heatLabel} · 阵型 ${formationName || '街头临时拼班'}`,
    `组合技 ${synergies.join('、') || '全靠司机硬撑'}`,
    `敢接战书？同关飙一趟，冲线记得清点乘客！${shareUrl ? ` ${shareUrl}` : ''}`,
  ].join('\n');
}
