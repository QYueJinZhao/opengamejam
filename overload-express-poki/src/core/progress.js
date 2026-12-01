import { vehicleById } from './vehicles.js';
// Persistent progression for station records, the workshop, and the passenger collection.
import {
  LEVELS, TRAIN_SKINS, RIDER_SKINS, CHAPTER_GATES, stationReward, ENDLESS_UNLOCK_STATION,
  SQUAD_CARDS, SQUAD_CARD_LIST,
  buildDailyLevel, buildEndlessLevel,
} from './levels.js';
const { max: _mx, min: _mn, floor: _fl, round: _rd } = Math;

const SAVE_KEY = 'overload_express_poki_v2';
const SCORE_VERSION = 19;
const CAMPAIGN_REPLAY_GOLD = [0, 1, 2, 3, 4];
const RETIRED_ROLE_PRICES = {
  sprinter_trio: [90, 280], sumo_anchor: [145, 310], gecko_pair: [130, 290],
  stretchy_pair: [145, 315], king_vip: [160, 335],
};
const OLD_CAMPAIGN_TARGETS = {
  18: [[35,58,80,91],[38,63,73,87],[49,82,101,106],[47,80,82,126],[44,74,109,115],[51,65,127,151],
    [46,77,123,129],[55,82,122,141],[54,92,120,143],[43,73,148,165],[46,78,133,159],[55,80,174,190],
    [59,89,144,182],[51,87,157,172],[47,80,142,206],[49,83,144,159],[53,90,164,199],[56,95,151,170]],
  17: [[15,38,68,82],[27,38,62,76],[32,49,79,104],[30,52,83,108],[32,43,74,91],[34,45,83,106],
    [36,60,92,111],[50,55,96,116],[60,72,101,122],[62,71,113,133],[58,64,117,140],[59,65,122,145],
    [48,66,126,150],[66,76,137,160],[78,86,140,162],[90,110,143,168],[77,96,154,173],[58,72,165,178]],
  16: [[26,38,68,82],[27,38,62,76],[32,49,79,104],[30,52,83,108],[32,43,74,91],[34,45,83,106],
    [36,60,92,111],[50,55,96,116],[60,72,101,122],[62,71,113,133],[58,64,117,140],[59,65,122,145],
    [48,66,126,150],[66,76,137,160],[78,86,140,162],[90,110,143,168],[77,96,154,173],[58,72,165,178]],
  15: [[26,38,68,82],[27,38,62,76],[32,49,79,104],[30,52,83,108],[32,43,74,91],[34,45,83,106],
    [36,60,92,111],[47,55,96,116],[45,58,101,122],[62,71,113,133],[49,64,117,140],[59,65,122,145],
    [48,66,126,150],[62,76,137,160],[78,86,140,162],[58,72,143,168],[69,73,154,173],[58,72,165,178]],
  14: [[26,38,68,82],[27,38,62,76],[28,49,79,104],[30,52,83,108],[32,43,74,91],[34,45,83,106],
    [36,60,92,111],[42,55,96,116],[44,58,101,122],[58,71,113,133],[49,64,117,140],[46,65,122,145],
    [48,66,126,150],[62,76,137,160],[73,86,140,162],[58,72,143,168],[59,73,154,173],[58,72,165,178]],
  13: [[15,38,68,82],[13,38,62,76],[16,49,79,104],[16,52,83,108],[16,43,74,91],[17,45,83,106],
    [17,60,92,111],[18,55,96,116],[18,58,101,122],[18,64,113,133],[19,64,117,140],[19,65,122,145],
    [20,66,126,150],[20,66,137,160],[21,67,140,162],[21,68,143,168],[22,70,154,173],[23,72,165,178]],
  12: [[4,15,28,36],[5,19,46,56],[5,19,49,70],[5,20,50,72],[6,21,59,78],[6,22,52,60],
    [6,22,59,80],[7,23,56,88],[7,24,57,88],[7,25,63,97],[8,26,72,108],[8,28,68,96],
    [7,25,72,88],[8,28,70,110],[8,28,57,98],[8,29,79,106],[9,30,76,122],[9,31,63,115]],
  11: [
    [15,35,72,87], [19,48,96,120], [17,45,96,125], [18,49,102,128], [24,59,110,147], [25,55,116,150],
    [20,56,126,155], [25,57,137,174], [20,59,132,168], [22,65,140,166], [24,60,161,216], [24,68,154,183],
    [27,65,150,196], [25,67,170,211], [28,67,163,197], [29,66,175,221], [39,96,188,242], [30,78,188,259],
  ],
  10: [
    [15,35,72,87], [19,48,96,120], [20,45,96,129], [20,49,102,134], [24,59,110,147], [25,55,116,150],
    [24,56,126,162], [25,57,137,174], [20,59,132,173], [24,68,140,173], [24,60,161,216], [30,68,154,193],
    [27,65,150,196], [30,68,170,224], [28,67,163,208], [29,66,175,221], [39,96,188,242], [30,78,188,259],
  ],
  9: [[5,32,64,83],[16,50,85,121],[16,47,98,136],[18,56,99,140],[22,56,106,160],[18,47,120,163],[12,50,113,166],[23,57,120,187],[14,64,121,164],[26,63,135,198],[16,56,146,234],[20,52,122,192],[23,63,145,194],[36,70,162,233],[26,64,142,203],[24,54,147,228],[50,104,172,251],[38,80,176,268]],
  8: [[5,32,67,87],[18,52,99,132],[16,47,98,134],[18,48,106,138],[23,56,111,174],[20,57,125,175],[12,48,131,187],[24,63,119,191],[20,52,135,170],[26,74,144,185],[40,90,173,233],[35,82,155,221],[36,82,157,220],[38,87,171,244],[35,80,153,210],[30,73,153,237],[50,117,184,248],[42,105,190,279]],
  7: [[5,40,75,144],[6,50,108,176],[8,42,103,188],[12,50,112,216],[12,35,138,240],[15,51,150,250],[14,65,163,255],[11,69,170,253],[14,48,180,250],[18,72,172,280],[18,94,228,350],[20,78,190,315],[16,67,226,344],[20,82,236,388],[22,77,220,318],[22,94,272,388],[22,74,253,330],[24,101,276,394]],
  6: [[5,44,96,137],[6,54,112,158],[10,44,97,140],[13,59,123,177],[13,60,128,182],[14,34,138,190],[18,76,174,247],[15,67,141,199],[14,65,134,186],[19,85,182,262],[18,83,171,241],[19,90,186,263],[16,42,158,222],[18,86,181,252],[21,98,203,288],[18,84,174,240],[22,102,211,299],[21,76,196,278]],
  5: [[5, 18, 35, 104], [6, 17, 35, 105], [6, 18, 43, 108], [6, 18, 46, 114], [6, 18, 36, 98], [6, 20, 46, 119], [6, 18, 38, 107], [6, 18, 43, 113], [6, 15, 43, 113], [6, 17, 33, 96], [6, 17, 42, 115], [6, 18, 47, 122], [6, 19, 47, 120], [6, 18, 43, 111], [6, 16, 36, 99], [6, 17, 56, 112], [6, 18, 56, 122], [6, 19, 56, 122]],
  4: [[5,18,33,82],[6,15,32,76],[6,12,32,90],[6,16,30,88],[6,15,29,88],[6,15,32,105],[6,16,32,86],[6,16,32,90],[6,16,32,88],[6,15,28,92],[6,12,32,86],[6,16,33,96],[6,16,32,84],[6,15,32,76],[6,12,29,90],[6,15,32,72],[6,18,37,100],[6,16,32,108]],
  2: [[5, 24, 70, 220], [6, 27, 78, 240], [6, 27, 76, 245], [7, 27, 75, 245], [7, 28, 76, 245], [7, 26, 77, 245], [8, 32, 80, 255], [8, 31, 78, 250], [7, 28, 75, 250], [8, 34, 78, 250], [8, 31, 78, 250], [8, 32, 78, 255], [9, 30, 78, 255], [9, 29, 78, 230], [7, 30, 75, 255], [9, 30, 78, 190], [9, 33, 78, 210], [9, 29, 78, 230]],
  3: [[5, 24, 70, 190], [6, 25, 70, 195], [6, 25, 65, 200], [7, 25, 65, 200], [7, 26, 65, 200], [7, 24, 65, 205], [8, 30, 70, 210], [8, 29, 65, 205], [7, 26, 65, 205], [8, 34, 65, 205], [8, 31, 65, 205], [8, 32, 65, 210], [9, 29, 65, 210], [9, 27, 65, 185], [7, 29, 65, 210], [9, 28, 65, 150], [9, 32, 65, 175], [9, 27, 65, 185]],
};

function historicLevel(id) {
  if (id.startsWith('daily_')) return buildDailyLevel(id.slice(6));
  if (/^endless_[1-9]\d*$/.test(id)) return buildEndlessLevel(Number(id.slice(8)));
  return LEVELS.find(level => level.id === id);
}

function historicTargets(level, version) {
  if (version >= 4 && (level.isDaily || level.isEndless)) return level.targets;
  if (level.isDaily) return [9, 32, 78, 175];
  if (level.isEndless) {
    const w = level.wave;
    return [6 + Math.min(4, w), 28 + Math.min(6, w), 70 + Math.min(20, 2 * w), 170 + Math.min(30, 3 * w)];
  }
  return OLD_CAMPAIGN_TARGETS[version][level.index - 1];
}

// Older saves contain the total, without rider layers. Keep the same position within its grade.
function migrateScore(score, oldTargets, targets) {
  const before = [0, ...oldTargets], after = [0, ...targets];
  const top = before.findIndex(value => value > score);
  if (top < 0) return after[4] + Math.floor((score - before[4]) * after[4] / before[4]);
  const low = top - 1;
  return after[low] + Math.floor((score - before[low]) * (after[top] - after[low]) / (before[top] - before[low]));
}

// Archived scores can leave a paid reward with no active score. Recover its old score without granting mastery.
function oldReward(level, points) {
  if (level.isDaily || level.isEndless) return stationReward(level, points);
  return points + Math.min(points, level.targets[2]) + (points >= level.targets[0] ? Math.ceil(level.targets[2] / 2) : 0);
}
function scoreForPaidReward(level, reward) {
  let lo = 0, hi = reward;
  while (lo < hi) {
    const middle = lo + Math.ceil((hi - lo) / 2);
    if (oldReward(level, middle) <= reward) lo = middle;
    else hi = middle - 1;
  }
  return lo;
}

const integer = value => Math.max(0, Math.floor(Number(value) || 0));
const clearedStation = (save, id) => Boolean(save.milestonesClaimed?.[id + '_B'] ||
  ['B', 'A', 'S', 'SS'].includes(save.rankByLevel?.[id] || save.earlierScoreRecords?.ranks?.[id]));
const hasSMedal = (save, id) => ['S', 'SS'].includes(save.rankByLevel[id]) || save.milestonesClaimed[id + '_S'];
const isEndlessPaint = skin => Boolean(skin.wave || skin.mode === 'endless');
const earnedPaint = (skin, save) => skin.id === 'classic' ||
  (skin.station && clearedStation(save, 's' + skin.station)) ||
  (skin.wave && integer(save.bestEndlessWave) >= skin.wave);

function retiredPurchaseRefund(raw) {
  if (raw.scoreVersion === 7) {
    return Array.isArray(raw.ownedRiderSkins) && raw.ownedRiderSkins.includes('conductor_gloves') ? 250 : 0;
  }
  if (raw.scoreVersion === 6) {
    return Object.entries(RETIRED_ROLE_PRICES).reduce((total, [id, prices]) => {
      const lv = integer(raw.ownedSquadCards?.[id]?.lv);
      return total + prices.slice(0, Math.min(2, Math.max(0, lv - 1))).reduce((a, b) => a + b, 0);
    }, 0);
  }
  if (raw.scoreVersion !== 4) return 0;
  const sum = (prices, count) => prices.slice(0, integer(count)).reduce((a, b) => a + b, 0);
  // These are the actual v4 prices, including the optional skipped stretches.
  let refund = sum([80, 160, 163, 153], raw.maxTrainTier ?? raw.trainTier);
  const roofs = [[83,80],[75,73],[80,150],[80,80],[93,80]];
  roofs.forEach((prices, i) => { refund += sum(prices, raw.trainStretch?.[i]); });
  for (const id of ['springs', 'gripPaint', 'staminaCup']) refund += sum([21,59,79,79,79], raw.upgrades?.[id]);
  const paint = { mint: 100, sky: 180, gold: 300, cyber: 420 };
  for (const id of new Set(raw.purchasedSkins || [])) refund += paint[id] || 0;
  return refund;
}

function defaultSave() {
  return { scoreVersion: SCORE_VERSION, unlockedIdx: 0, hasPlayed: false, totalDelivered: 0, tickets: 0,
    bestRewardByLevel: {}, bestByLevel: {}, rankByLevel: {}, milestonesClaimed: {},
    equippedSkin: 'classic', ownedSkins: ['classic'], ownedRiderSkins: [], equippedRiderSkins: {},
    openedGates: [], endlessGold: 0, ownedEndlessSkins: ['classic'], equippedEndlessSkin: 'classic',
    campaignVehicle: 'auto', endlessVehicle: 'auto',
    bestEndlessWave: 0, lastPlayDate: '', streakDays: 0, dailyCompletedDate: '' };
}

const DAILY_STREAK_REWARDS = [15, 25, 35, 50, 70];

export class ProgressStore {
  constructor(storage = null) {
    this.storage = storage;

    this.data = this.load();
  }

  _readRaw() {
    try {
      if (this.storage && typeof this.storage.get === 'function') return this.storage.get(SAVE_KEY);
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(SAVE_KEY);
        return raw ? JSON.parse(raw) : null;
      }
    } catch { /* ignore */ }
    return null;
  }

  _writeRaw(data) {
    try {
      if (this.storage && typeof this.storage.set === 'function') { this.storage.set(SAVE_KEY, data); return; }
      if (typeof localStorage !== 'undefined') localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch { /* ignore */ }
  }

  load() {
    const base = defaultSave();
    const raw = this._readRaw();
    if (!raw || typeof raw !== 'object') return base;
    const unlockedIdx = _mx(0, _mn(LEVELS.length - 1, _fl(Number(raw.unlockedIdx) || 0)));
    const tickets = _mx(0, _fl(Number(raw.tickets) || 0));
    const totalDelivered = _mx(0, _fl(Number(raw.totalDelivered) || 0));
    const current = raw.scoreVersion === SCORE_VERSION;
    const bestEndlessWave = integer(raw.bestEndlessWave);
    // Preserve paint a player already owned or equipped in an older save.
    const savedSkins = raw.ownedSkins ?? raw.purchasedSkins;
    const ownedPaint = (skin, previous, equipped) => earnedPaint(skin, raw) ||
      (Array.isArray(previous) && previous.includes(skin.id)) || equipped === skin.id;
    const ownedSkins = TRAIN_SKINS.filter(skin => skin.id === 'classic' ||
      (!isEndlessPaint(skin) && ownedPaint(skin, savedSkins, raw.equippedSkin))).map(skin => skin.id);
    const ownedEndlessSkins = TRAIN_SKINS.filter(skin => skin.id === 'classic' ||
      (isEndlessPaint(skin) && ownedPaint(skin, raw.ownedEndlessSkins ?? savedSkins,
        raw.equippedEndlessSkin ?? raw.equippedSkin))).map(skin => skin.id);
    const equippedSkin = ownedSkins.includes(raw.equippedSkin) ? raw.equippedSkin : 'classic';
    const lastEndlessSkin = raw.equippedEndlessSkin ?? raw.equippedSkin;
    const equippedEndlessSkin = ownedEndlessSkins.includes(lastEndlessSkin) ? lastEndlessSkin : 'classic';
    const ownedRiderSkins = RIDER_SKINS.filter(skin => Array.isArray(raw.ownedRiderSkins) && raw.ownedRiderSkins.includes(skin.id)).map(skin => skin.id);
    const equippedRiderSkins = Object.fromEntries(RIDER_SKINS.filter(skin =>
      ownedRiderSkins.includes(skin.id) && raw.equippedRiderSkins?.[skin.typeId] === skin.id).map(skin => [skin.typeId, skin.id]));
    const oldCurve = Object.hasOwn(OLD_CAMPAIGN_TARGETS, raw.scoreVersion);
    const hasScoreScale = raw.scoreVersion === SCORE_VERSION || oldCurve;
    const bestByLevel = hasScoreScale ? { ...raw.bestByLevel } : {};
    const bestRewardByLevel = {};
    const recordIds = new Set([...Object.keys(raw.bestByLevel || {}), ...Object.keys(raw.bestRewardByLevel || {})]);
    if (raw.scoreVersion === 5) for (const key of Object.keys(raw.roadsidePaid || {})) recordIds.add(key.split('_')[0]);
    for (const id of recordIds) {
      const value = raw.bestRewardByLevel?.[id];
      const paid = Number.isFinite(value) ? _mx(0, _fl(value)) : 0;
      if (current && Number.isFinite(value)) {
        bestRewardByLevel[id] = paid;
        continue;
      }
      const level = historicLevel(id);
      const score = Number.isFinite(raw.bestByLevel?.[id]) ? _mx(0, _fl(raw.bestByLevel[id])) : 0;
      if (oldCurve && level) {
        const oldTargets = historicTargets(level, raw.scoreVersion);
        const convert = points => migrateScore(points, oldTargets, level.targets);
        if (Object.hasOwn(bestByLevel, id)) bestByLevel[id] = convert(score);
        if (raw.scoreVersion >= 6) {
          bestRewardByLevel[id] = Number.isFinite(value) ? paid : stationReward(level, convert(score));
          continue;
        }
        if (raw.scoreVersion === 5) {
          const oldRoad = Object.entries(raw.roadsidePaid || {}).reduce((sum, [key, amount]) =>
            sum + (key.startsWith(id + '_') ? integer(amount) : 0), 0);
          bestRewardByLevel[id] = paid + oldRoad;
          continue;
        }
        let earnedAt = score;
        if (raw.scoreVersion >= 3 && paid > 0) {
          const previousLevel = { ...level, targets: oldTargets };
          if (paid > oldReward(previousLevel, score)) earnedAt = scoreForPaidReward(previousLevel, paid);
        }
        bestRewardByLevel[id] = stationReward(level, convert(earnedAt));
      } else {
        bestRewardByLevel[id] = raw.scoreVersion === 16 && Number.isFinite(value)
          ? paid : _mx(paid, level ? stationReward(level, score) : score);
      }
    }
    return {
      ...base,
      bestRewardByLevel,

      unlockedIdx,
      hasPlayed: Boolean(raw.hasPlayed || raw.lastPlayDate || unlockedIdx || Object.keys(bestRewardByLevel).length),
      tickets: tickets + retiredPurchaseRefund(raw), totalDelivered,
      ownedSkins, equippedSkin, ownedRiderSkins, equippedRiderSkins,
      ownedEndlessSkins, equippedEndlessSkin, endlessGold: integer(raw.endlessGold),
      campaignVehicle: (vehicleById(raw.campaignVehicle)?.station ?? Infinity) <= unlockedIdx + 1 ? raw.campaignVehicle : 'auto',
      endlessVehicle: (vehicleById(raw.endlessVehicle)?.station ?? Infinity) <= unlockedIdx + 1 ? raw.endlessVehicle : 'auto',
      openedGates: CHAPTER_GATES.filter(gate => Array.isArray(raw.openedGates) && raw.openedGates.includes(gate.station)).map(gate => gate.station),
      earlierScoreRecords: raw.earlierScoreRecords || (hasScoreScale ? null : { scores: raw.bestByLevel || {}, ranks: raw.rankByLevel || {} }),
      bestByLevel,
      rankByLevel: hasScoreScale ? { ...raw.rankByLevel } : {},
      milestonesClaimed: (raw.milestonesClaimed && typeof raw.milestonesClaimed === 'object') ? { ...raw.milestonesClaimed } : {},

      bestEndlessWave,
      lastPlayDate: typeof raw.lastPlayDate === 'string' ? raw.lastPlayDate : '',
      streakDays: _mx(0, _fl(Number(raw.streakDays) || 0)),
      dailyCompletedDate: typeof raw.dailyCompletedDate === 'string' ? raw.dailyCompletedDate : '',
    };
  }

  _sv(){this.save();}
  save() { this._writeRaw(this.data); }

  isLevelUnlocked(idx) { return idx <= this.data.unlockedIdx; }
  isEndlessUnlocked() { return this.data.unlockedIdx >= ENDLESS_UNLOCK_STATION || clearedStation(this.data, 's' + ENDLESS_UNLOCK_STATION); }
  isDailyCompleted(dateKey) { return Boolean(dateKey && this.data.dailyCompletedDate === dateKey); }

  /** Daily check-in streak reward (+25/+40/+60/+80/+100 TIX) for D1/D7 Poki retention */
  claimDailyBonus(dateStr = null) {
    const today = dateStr || new Date().toISOString().slice(0, 10);
    if (this.data.lastPlayDate === today) return { claimed: false, streak: this.data.streakDays, reward: 0 };
    let nextStreak = 1;
    if (this.data.lastPlayDate) {
      const prevMs = Date.parse(`${this.data.lastPlayDate}T00:00:00Z`);
      const curMs = Date.parse(`${today}T00:00:00Z`);
      const diffDays = _rd((curMs - prevMs) / 86400000);
      if (diffDays === 1) nextStreak = (this.data.streakDays || 0) + 1;
    }
    const reward = DAILY_STREAK_REWARDS[_mn(DAILY_STREAK_REWARDS.length - 1, nextStreak - 1)];
    this.data.lastPlayDate = today;
    this.data.streakDays = nextStreak;
    this.data.tickets += reward;
    this._sv();
    return { claimed: true, streak: nextStreak, reward };
  }

  getActiveDeckForLevel(level) {
    return SQUAD_CARD_LIST.filter(card => level.unlockedTypes.includes(card.typeId) &&
      (!(level.isDaily || level.isEndless) || this.isRoleUnlocked(card.id))).map(card => card.id);
  }

  isRoleUnlocked(id) { return (SQUAD_CARDS[id]?.station ?? Infinity) <= this.data.unlockedIdx + 1; }

  medalCount(beforeStation = LEVELS.length + 1) {
    return LEVELS.slice(0, beforeStation - 1).filter(level => hasSMedal(this.data, level.id)).length;
  }

  masteryCount() {
    return LEVELS.filter(level => this.data.rankByLevel[level.id] === 'SS' || this.data.milestonesClaimed[level.id + '_SS']).length;
  }

  chapterGate(station = this.data.unlockedIdx + 2) {
    const gate = CHAPTER_GATES.find(entry => entry.station === station);
    if (!gate || station <= this.data.unlockedIdx + 1 || this.data.openedGates.includes(station)) return null;
    const medals = this.medalCount(station);
    return medals < gate.required ? { ...gate, medals, missing: gate.required - medals } : null;
  }

  easiestMissingS(station) {
    if (!CHAPTER_GATES.some(gate => gate.station === station)) return null;
    let candidate = null;
    let smallestShortfall = Infinity;
    let candidatePlayed = false;
    for (const level of LEVELS.slice(0, station - 1)) {
      const index = level.index - 1;
      if (!this.isLevelUnlocked(index) || hasSMedal(this.data, level.id)) continue;
      const best = this.data.bestByLevel[level.id];
      const played = Number.isFinite(best) || Object.hasOwn(this.data.bestRewardByLevel, level.id);
      const shortfall = Math.max(0, level.targets[2] - integer(best));
      if (shortfall > smallestShortfall || (shortfall === smallestShortfall && (candidatePlayed || !played))) continue;
      candidate = index;
      smallestShortfall = shortfall;
      candidatePlayed = played;
    }
    return candidate;
  }

  advanceCampaign() {
    const index = this.data.unlockedIdx;
    if (index + 1 >= LEVELS.length || !clearedStation(this.data, LEVELS[index].id) || this.chapterGate()) return false;
    this.data.unlockedIdx++;
    return true;
  }

  openChapterWithAd(station) {
    if (station !== this.data.unlockedIdx + 2 || !this.chapterGate(station) ||
      !clearedStation(this.data, LEVELS[station - 2].id)) return false;
    this.data.openedGates.push(station);
    this.advanceCampaign();
    this.save();
    return true;
  }

  isVehicleUnlocked(id) {
    const vehicle = vehicleById(id);
    return Boolean(vehicle && this.isLevelUnlocked(vehicle.station - 1));
  }

  selectedVehicle(isEndless = false) {
    const id = isEndless ? this.data.endlessVehicle : this.data.campaignVehicle;
    return this.isVehicleUnlocked(id) ? id : 'auto';
  }

  getVehicleId(level) {
    const selection = this.selectedVehicle(level.isEndless);
    return selection !== 'auto' ? selection : level.vehicleId || 'scooter';
  }

  selectVehicle(id, isEndless = false) {
    if (id !== 'auto' && !this.isVehicleUnlocked(id)) return false;
    this.data[isEndless ? 'endlessVehicle' : 'campaignVehicle'] = id;
    this.save();
    return true;
  }

  wallet(isEndless = false) { return isEndless ? this.data.endlessGold : this.data.tickets; }

  isSkinUnlocked(id, isEndless = false) {
    return (isEndless ? this.data.ownedEndlessSkins : this.data.ownedSkins).includes(id);
  }

  getActiveSkin(isEndless = false) {
    const id = isEndless ? this.data.equippedEndlessSkin : this.data.equippedSkin;
    return TRAIN_SKINS.find(skin => skin.id === id) || TRAIN_SKINS[0];
  }

  cosmeticRequirements(skin, endless) {
    return endless ? { wave: _mx(0, (skin.minWave || 0) - this.data.bestEndlessWave), medals: 0, mastery: 0 }
      : { wave: 0, medals: skin.medals ? _mx(0, skin.medals - this.medalCount()) : 0,
        mastery: skin.mastery ? _mx(0, skin.mastery - this.masteryCount()) : 0 };
  }

  nextPaintGoal(endless = false) {
    const options = TRAIN_SKINS.filter(skin => skin.price > 0 && isEndlessPaint(skin) === endless &&
      !this.isSkinUnlocked(skin.id, endless)).sort((a, b) => a.price - b.price).map(skin => ({
        skin, gold: _mx(0, skin.price - this.wallet(endless)), ...this.cosmeticRequirements(skin, endless),
      }));
    return options.find(goal => !goal.medals && !goal.mastery && !goal.wave) || options[0];
  }

  cosmeticState(id, isEndless = false) {
    const paint = TRAIN_SKINS.find(skin => skin.id === id);
    const rider = RIDER_SKINS.find(skin => skin.id === id);
    const skin = paint || rider;
    if (!skin || (isEndless && rider) || (paint && id !== 'classic' && isEndlessPaint(paint) !== isEndless)) return null;
    const owned = paint ? this.isSkinUnlocked(id, isEndless) : this.data.ownedRiderSkins.includes(id);
    const equipped = paint ? this.getActiveSkin(isEndless).id === id : this.data.equippedRiderSkins[rider.typeId] === id;
    const unlockedRole = !rider || this.isRoleUnlocked(SQUAD_CARD_LIST.find(card => card.typeId === rider.typeId).id);
    const { wave, medals, mastery } = this.cosmeticRequirements(skin, isEndless);
    const eligible = !wave && !medals && !mastery;
    const canBuy = !owned && skin.price > 0 && eligible && unlockedRole && this.wallet(isEndless) >= skin.price;
    return { owned, equipped, canBuy, unlockedRole };
  }

  equipCosmetic(id, isEndless = false) {
    const state = this.cosmeticState(id, isEndless);
    if (!state || (!state.owned && !state.canBuy)) return false;
    const rider = RIDER_SKINS.find(skin => skin.id === id);
    if (!state.owned) {
      const skin = rider || TRAIN_SKINS.find(paint => paint.id === id);
      if (isEndless) {
        this.data.endlessGold -= skin.price;
        this.data.ownedEndlessSkins.push(id);
      } else {
        this.data.tickets -= skin.price;
        (rider ? this.data.ownedRiderSkins : this.data.ownedSkins).push(id);
      }
    }
    if (rider) this.data.equippedRiderSkins[rider.typeId] = state.equipped ? undefined : id;
    else if (isEndless) this.data.equippedEndlessSkin = id;
    else this.data.equippedSkin = id;
    this.save();
    return true;
  }

  getRiderSkins() {
    return Object.fromEntries(RIDER_SKINS.filter(skin => this.data.equippedRiderSkins[skin.typeId] === skin.id).map(skin => [skin.typeId, skin]));
  }

  async transaction(operation) {
    const commit = () => {
      if (this._readRaw()) this.data = this.load();
      return operation();
    };
    const locks = globalThis.navigator?.locks;
    return locks ? locks.request(SAVE_KEY, commit) : commit();
  }

  settleArrival(level, score, rank, count, details) {
    return this.transaction(() => this.recordRunResult(level, score, rank, count, details));
  }

  recordRunResult(level, score, _rankName, aliveCount, { prevAlive = 0 } = {}) {
    const order = { C: 0, B: 1, A: 2, S: 3, SS: 4 };
    const grade = level.targets.filter(target => score >= target).length;
    const rankName = ['C', 'B', 'A', 'S', 'SS'][grade];
    const passed = grade > 0;
    const campaign = !level.isDaily && !level.isEndless;
    const endlessOpened = campaign && passed && level.index === ENDLESS_UNLOCK_STATION && !this.isEndlessUnlocked();
    const hasHistory = Object.hasOwn(this.data.bestRewardByLevel, level.id);
    const previousReward = this.data.bestRewardByLevel[level.id] || 0;
    const runReward = stationReward(level, score);
    const prevBest = this.data.bestByLevel[level.id] || 0;
    const isNewBest = score > prevBest;
    const earnsDifference = !campaign || isNewBest;
    const recordGold = earnsDifference ? Math.max(0, runReward - previousReward) : 0;
    const replayGold = campaign && hasHistory && !isNewBest ? CAMPAIGN_REPLAY_GOLD[grade] : 0;
    const earnedGold = recordGold + replayGold;
    this.data.bestRewardByLevel[level.id] = previousReward + recordGold;
    const walletBefore = this.wallet(level.isEndless);
    if (level.isEndless) this.data.endlessGold += earnedGold;
    else {
      this.data.tickets += earnedGold;
      this.data.totalDelivered += _mx(0, aliveCount - prevAlive);
    }
    for (const threshold of ['B', 'A', 'S', 'SS'].slice(0, order[rankName])) this.data.milestonesClaimed[level.id + '_' + threshold] = true;

    if (isNewBest) this.data.bestByLevel[level.id] = score;

    const prevRank = this.data.rankByLevel[level.id] || 'C';
    if ((order[rankName] || 0) > (order[prevRank] || 0)) {
      this.data.rankByLevel[level.id] = rankName;
    }

    const unlockedNext = campaign && passed && this.advanceCampaign();
    const unlockedCard = unlockedNext ? SQUAD_CARD_LIST.find(card => card.station === this.data.unlockedIdx + 1)?.id : null;
    const gate = campaign && passed && clearedStation(this.data, 's' + (this.data.unlockedIdx + 1)) ? this.chapterGate() : null;
    const wave = level.isEndless ? (level.wave || 1) : 0;
    const newEndlessRecord = passed && wave > this.data.bestEndlessWave;
    const endlessRecordBonus = newEndlessRecord ? 25 : 0;
    if (newEndlessRecord) this.data.bestEndlessWave = wave;
    const unlockedSkin = passed && (campaign || level.isEndless)
      ? TRAIN_SKINS.find(skin => isEndlessPaint(skin) === Boolean(level.isEndless) &&
        earnedPaint(skin, this.data) && !this.isSkinUnlocked(skin.id, level.isEndless)) || null : null;
    if (unlockedSkin) (level.isEndless ? this.data.ownedEndlessSkins : this.data.ownedSkins).push(unlockedSkin.id);
    let dailyFirstClearBonus = 0;
    if (level.isDaily && passed && level.dailyKey && !this.isDailyCompleted(level.dailyKey)) {
      this.data.dailyCompletedDate = level.dailyKey;
      dailyFirstClearBonus = 60;
    }
    this.save();
    return {
      unlockedCard, unlockedSkin, endlessOpened, gate, hasHistory, previousReward, runReward,
      earnedGold, recordGold, replayGold, walletBefore, walletAfter: this.wallet(level.isEndless),
      dailyFirstClearBonus, endlessRecordBonus,
      grossGold: runReward,
      maxAlive: _mx(prevAlive, aliveCount),
      best: this.data.bestByLevel[level.id] || score,
      isNewBest,
      bestDelta: isNewBest && prevBest > 0 ? (score - prevBest) : 0,

      unlockedNext,
      unlockedStation: unlockedNext ? this.data.unlockedIdx + 1 : null,
    };
  }
}
