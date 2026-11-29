// Persistent progression for station records, the workshop, and the passenger collection.
import {
  LEVELS, PASSENGER_META, UPGRADES, TRAIN_SKINS, TRAIN_TIERS,
  SYNERGY_DISCOVERY_REWARD, specialistUpgrade, stationReward,
  SQUAD_CARDS, CARD_UNLOCK_SHARDS, STARTER_DECK_IDS, CARD_STAR_COSTS, cardStarFareBonus, DECK_MIN, DECK_MAX, STATION_CARD_REWARDS,
  buildDailyLevel, buildEndlessLevel,
} from './levels.js';
const { max: _mx, min: _mn, floor: _fl, round: _rd } = Math;

const SAVE_KEY = 'overload_express_poki_v2';
const SCORE_VERSION = 4;
const OLD_CAMPAIGN_TARGETS = {
  2: [[5, 24, 70, 220], [6, 27, 78, 240], [6, 27, 76, 245], [7, 27, 75, 245], [7, 28, 76, 245], [7, 26, 77, 245], [8, 32, 80, 255], [8, 31, 78, 250], [7, 28, 75, 250], [8, 34, 78, 250], [8, 31, 78, 250], [8, 32, 78, 255], [9, 30, 78, 255], [9, 29, 78, 230], [7, 30, 75, 255], [9, 30, 78, 190], [9, 33, 78, 210], [9, 29, 78, 230]],
  3: [[5, 24, 70, 190], [6, 25, 70, 195], [6, 25, 65, 200], [7, 25, 65, 200], [7, 26, 65, 200], [7, 24, 65, 205], [8, 30, 70, 210], [8, 29, 65, 205], [7, 26, 65, 205], [8, 34, 65, 205], [8, 31, 65, 205], [8, 32, 65, 210], [9, 29, 65, 210], [9, 27, 65, 185], [7, 29, 65, 210], [9, 28, 65, 150], [9, 32, 65, 175], [9, 27, 65, 185]],
};

function historicLevel(id) {
  if (id.startsWith('daily_')) return buildDailyLevel(id.slice(6));
  if (/^endless_[1-9]\d*$/.test(id)) return buildEndlessLevel(Number(id.slice(8)));
  return LEVELS.find(level => level.id === id);
}

function historicTargets(level, version) {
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
function scoreForPaidReward(level, reward) {
  let lo = 0, hi = reward;
  while (lo < hi) {
    const middle = lo + Math.ceil((hi - lo) / 2);
    if (stationReward(level, middle) <= reward) lo = middle;
    else hi = middle - 1;
  }
  return lo;
}

function defaultOwnedSquadCards() {
  const out = {};
  for (const id of STARTER_DECK_IDS) out[id] = { lv: 1, copies: 0 };
  return out;
}

function defaultSave() {
  return {
    unlockedIdx: 0,
    hasPlayed: false,
    totalDelivered: 0,
    tickets: 0,
    bestRewardByLevel: {},
    trainTier: 0, // Currently equipped train class (0..4)
    maxTrainTier: 0, // Highest unlocked train class (0..4)
    trainStretch: [0, 0, 0, 0, 0], // Per-class Car Length level (0=Standard, 1=Long +36px, 2=XL +72px)
    scoreVersion: SCORE_VERSION,
    bestByLevel: {},
    rankByLevel: {},
    milestonesClaimed: {},
    upgrades: { gripPaint: 0, springs: 0, staminaCup: 0 },
    charUpgrades: { thin: 0, fat: 0, acrobat: 0, tall: 0, auntie: 0, vip: 0 },
    charCards: { thin: 2, fat: 0, acrobat: 0, tall: 0, auntie: 0, vip: 0 }, // Starter Sprinter cards ready to showcase Card Upgrade!
    ownedSquadCards: defaultOwnedSquadCards(),
    activeDeck: STARTER_DECK_IDS.slice(),
    discoveredSynergies: [],
    equippedSkin: 'classic',
    purchasedSkins: ['classic'],
    bestEndlessWave: 0,
    lastPlayDate: '',
    streakDays: 0,
    dailyCompletedDate: '',
  };
}

const DAILY_STREAK_REWARDS = [15, 25, 35, 50, 70];

export class ProgressStore {
  constructor(storage = null) {
    this.storage = storage;
    this.trialSkinId = null;
    this.trialTrainTier = null;
    this.sessionAdTicketClaims = 0;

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
    const upgrades = { ...base.upgrades };
    for (const up of UPGRADES) {
      const lv = _fl(Number(raw.upgrades && raw.upgrades[up.id]) || 0);
      upgrades[up.id] = _mx(0, _mn(up.maxLv, lv));
    }
    const charUpgrades = { ...base.charUpgrades };
    const charCards = { ...base.charCards };
    for (const tid of Object.keys(PASSENGER_META)) {
      const lv = _fl(Number(raw.charUpgrades && raw.charUpgrades[tid]) || 0);
      charUpgrades[tid] = _mx(0, _mn(4, lv));
      const c = raw.charCards && raw.charCards[tid] !== undefined
        ? _fl(Number(raw.charCards[tid]) || 0)
        : base.charCards[tid];
      charCards[tid] = _mx(0, c);
    }
    const validSkins = new Set(TRAIN_SKINS.map((s) => s.id));
    const purchasedSkins = Array.isArray(raw.purchasedSkins)
      ? raw.purchasedSkins.filter((id) => validSkins.has(id))
      : ['classic'];
    if (!purchasedSkins.includes('classic')) purchasedSkins.unshift('classic');
    const equippedSkin = validSkins.has(raw.equippedSkin) ? raw.equippedSkin : 'classic';
    const discoveredSynergies = Array.isArray(raw.discoveredSynergies) ? [...new Set(raw.discoveredSynergies)] : [];
    const trainTier = _mx(0, _mn(TRAIN_TIERS.length - 1, _fl(Number(raw.trainTier) || 0)));
    const maxTrainTier = _mx(trainTier, _mn(TRAIN_TIERS.length - 1, _fl(Number(raw.maxTrainTier) || 0)));
    const trainStretch = TRAIN_TIERS.map((_, i) => {
      const v = Array.isArray(raw.trainStretch) ? _fl(Number(raw.trainStretch[i]) || 0) : 0;
      return _mx(0, _mn(2, v));
    });
    const ownedSquadCards = defaultOwnedSquadCards();
    if (raw.ownedSquadCards && typeof raw.ownedSquadCards === 'object') {
      for (const [cid, entry] of Object.entries(raw.ownedSquadCards)) {
        if (!SQUAD_CARDS[cid] || !entry || typeof entry !== 'object') continue;
        ownedSquadCards[cid] = {
          lv: _mx(1, _mn(5, _fl(Number(entry.lv) || 1))),
          copies: _mx(0, _fl(Number(entry.copies) || 0)),
        };
      }
    }
    // Preserve old decks and grant any fixed rewards proved by previous clears.
    for (const [id, card] of Object.entries(STATION_CARD_REWARDS)) {
      const rank = raw.rankByLevel?.[id] || raw.earlierScoreRecords?.ranks?.[id];
      if (!ownedSquadCards[card] && (raw.milestonesClaimed?.[id + '_B'] || ['B', 'A', 'S', 'SS'].includes(rank))) {
        ownedSquadCards[card] = { lv: 1, copies: 0 };
      }
    }
    const initCap = _mn(DECK_MAX, (TRAIN_TIERS[trainTier]?.deckSlots || 4));
    let activeDeck = Array.isArray(raw.activeDeck)
      ? [...new Set(raw.activeDeck.filter((id) => SQUAD_CARDS[id] && ownedSquadCards[id]))].slice(0, initCap)
      : STARTER_DECK_IDS.slice(0, initCap);
    if (activeDeck.length < DECK_MIN) {
      for (const sid of STARTER_DECK_IDS) {
        if (!activeDeck.includes(sid)) activeDeck.push(sid);
        if (activeDeck.length >= DECK_MIN) break;
      }
    }
    const oldCurve = Object.hasOwn(OLD_CAMPAIGN_TARGETS, raw.scoreVersion);
    const hasScoreScale = raw.scoreVersion === SCORE_VERSION || oldCurve;
    const bestByLevel = hasScoreScale ? { ...raw.bestByLevel } : {};
    const bestRewardByLevel = {};
    const recordIds = new Set([...Object.keys(raw.bestByLevel || {}), ...Object.keys(raw.bestRewardByLevel || {})]);
    for (const id of recordIds) {
      const value = raw.bestRewardByLevel?.[id];
      const paid = Number.isFinite(value) ? _mx(0, _fl(value)) : 0;
      if (raw.scoreVersion === SCORE_VERSION && Number.isFinite(value)) {
        bestRewardByLevel[id] = paid;
        continue;
      }
      const level = historicLevel(id);
      const score = Number.isFinite(raw.bestByLevel?.[id]) ? _mx(0, _fl(raw.bestByLevel[id])) : 0;
      if (oldCurve && level) {
        const oldTargets = historicTargets(level, raw.scoreVersion);
        const convert = points => migrateScore(points, oldTargets, level.targets);
        if (Object.hasOwn(bestByLevel, id)) bestByLevel[id] = convert(score);
        let earnedAt = score;
        if (raw.scoreVersion === 3 && paid > 0) {
          const previousLevel = { ...level, targets: oldTargets };
          if (paid > stationReward(previousLevel, score)) earnedAt = scoreForPaidReward(previousLevel, paid);
        }
        bestRewardByLevel[id] = stationReward(level, convert(earnedAt));
      } else {
        bestRewardByLevel[id] = _mx(paid, level ? stationReward(level, score) : score);
      }
    }
    return {
      ...base,
      bestRewardByLevel,

      unlockedIdx,
      hasPlayed: Boolean(raw.hasPlayed || raw.lastPlayDate || unlockedIdx || Object.keys(bestRewardByLevel).length),
      tickets,
      trainTier,
      maxTrainTier,
      trainStretch,
      totalDelivered,
      upgrades,
      charUpgrades,
      charCards,
      ownedSquadCards,
      cardUnlockShards: (raw.cardUnlockShards && typeof raw.cardUnlockShards === 'object') ? { ...raw.cardUnlockShards } : {},
      starMilestonesClaimed: (raw.starMilestonesClaimed && typeof raw.starMilestonesClaimed === 'object') ? { ...raw.starMilestonesClaimed } : {},
      activeDeck,

      discoveredSynergies,
      purchasedSkins,
      equippedSkin,
      earlierScoreRecords: raw.earlierScoreRecords || (hasScoreScale ? null : { scores: raw.bestByLevel || {}, ranks: raw.rankByLevel || {} }),
      bestByLevel,
      rankByLevel: hasScoreScale ? { ...raw.rankByLevel } : {},
      milestonesClaimed: (raw.milestonesClaimed && typeof raw.milestonesClaimed === 'object') ? { ...raw.milestonesClaimed } : {},

      bestEndlessWave: _mx(0, _fl(Number(raw.bestEndlessWave) || 0)),
      lastPlayDate: typeof raw.lastPlayDate === 'string' ? raw.lastPlayDate : '',
      streakDays: _mx(0, _fl(Number(raw.streakDays) || 0)),
      dailyCompletedDate: typeof raw.dailyCompletedDate === 'string' ? raw.dailyCompletedDate : '',
    };
  }

  _sv(){this.save();}
  save() { this._writeRaw(this.data); }

  isLevelUnlocked(idx) { return idx <= this.data.unlockedIdx; }
  // Endless Mode unlocks as soon as World 1 (#6) is cleared!
  isEndlessUnlocked() { return this.data.unlockedIdx >= 5; }
  isDailyCompleted(dateKey) { return Boolean(dateKey && this.data.dailyCompletedDate === dateKey); }

  getTrainTier() {
    const idx = _mx(0, _mn(TRAIN_TIERS.length - 1, this.data.trainTier || 0));
    return TRAIN_TIERS[idx];
  }

  getActiveTrainTier() {
    const idx = this.trialTrainTier !== null
      ? _mx(0, _mn(TRAIN_TIERS.length - 1, this.trialTrainTier))
      : _mx(0, _mn(TRAIN_TIERS.length - 1, this.data.trainTier || 0));
    return TRAIN_TIERS[idx];
  }

  setTrialTrainTier(tierIdx) {
    this.trialTrainTier = _mx(0, _mn(TRAIN_TIERS.length - 1, _fl(Number(tierIdx) || 0)));
  }

  clearTrialTrainTier() {
    this.trialTrainTier = null;
  }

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

  /** Garage voluntary Rewarded Ad (+35 TIX, capped at 2 per session to preserve economy balance) */
  getRemainingGarageAdClaims() {
    return _mx(0, 2 - (this.sessionAdTicketClaims || 0));
  }

  claimGarageAdTickets(amount = 35) {
    if (this.getRemainingGarageAdClaims() <= 0) return { ok: false, remaining: 0 };
    this.sessionAdTicketClaims++;
    this.data.tickets += amount;
    this._sv();
    return { ok: true, amount, remaining: this.getRemainingGarageAdClaims() };
  }

  getDeckCapacity() {
    const t = this.getActiveTrainTier ? this.getActiveTrainTier() : this.getTrainTier();
    return _mx(DECK_MIN, _mn(DECK_MAX, (t && t.deckSlots) || 4));
  }

  masteryThrough(through) {
    const missing = LEVELS.slice(0, through).find(level => (this.data.bestByLevel[level.id] || 0) < level.targets[2]);
    return { through, missing: missing?.index || 0 };
  }

  getStretchMastery(tier = this.data.trainTier) {
    const through = TRAIN_TIERS[tier]?.stretchThrough[this.getTrainStretchLv(tier)];
    return through ? this.masteryThrough(through) : null;
  }

  getNextGoalSummary() {
    const tier = this.getTrainTier(), next = this.getNextTrainTier();
    const roof = this.getStretchMastery();
    const useRoof = roof && (!next || roof.through <= next.through);
    if (!useRoof && !next) return null;
    const gate = useRoof ? roof : this.masteryThrough(next.through);
    const cost = useRoof ? this.getStretchCost() : next.cost;
    const have = this.data.tickets;
    return { kind: useRoof ? 'stretch' : 'evolve', label: useRoof ? 'LONG ' + tier.name : next.name,
      cost, have, through: gate.through, missingStation: gate.missing, missing: _mx(0, cost - have), canAfford: !gate.missing && have >= cost };
  }

  getMaxTrainTierIdx() {
    return _mx(this.data.trainTier || 0, _mn(TRAIN_TIERS.length - 1, this.data.maxTrainTier || 0));
  }

  getNextTrainTier() {
    const nextIdx = this.getMaxTrainTierIdx() + 1;
    return nextIdx < TRAIN_TIERS.length ? TRAIN_TIERS[nextIdx] : null;
  }

  getTrainStretchLv(tierIdx = this.data.trainTier || 0) {
    const idx = _mx(0, _mn(TRAIN_TIERS.length - 1, tierIdx));
    const arr = this.data.trainStretch || [0, 0, 0, 0, 0];
    return _mx(0, _mn(2, arr[idx] || 0));
  }

  getStretchCost(tierIdx = this.data.trainTier || 0) {
    const t = TRAIN_TIERS[_mx(0, _mn(TRAIN_TIERS.length - 1, tierIdx))];
    const lv = this.getTrainStretchLv(tierIdx);
    if (!t || !t.stretchCosts || lv >= t.stretchCosts.length) return null;
    return t.stretchCosts[lv];
  }

  canStretchTrain() {
    const cost = this.getStretchCost();
    return cost !== null && !this.getStretchMastery().missing && this.data.tickets >= cost;
  }

  buyTrainStretch() {
    const idx = _mx(0, _mn(TRAIN_TIERS.length - 1, this.data.trainTier || 0));
    const cost = this.getStretchCost(idx);
    if (!this.canStretchTrain()) return { ok: false };
    this.data.tickets -= cost;
    if (!Array.isArray(this.data.trainStretch)) this.data.trainStretch = [0, 0, 0, 0, 0];
    this.data.trainStretch[idx] = _mn(2, (this.data.trainStretch[idx] || 0) + 1);
    this._sv();
    return { ok: true, tier: TRAIN_TIERS[idx], stretchLv: this.data.trainStretch[idx] };
  }

  _syncDeckToCapacity({ autoFill = false } = {}) {
    const cap = this.getDeckCapacity();
    if (!Array.isArray(this.data.activeDeck)) this.data.activeDeck = STARTER_DECK_IDS.slice(0, cap);
    if (this.data.activeDeck.length > cap) {
      this.data.activeDeck = this.data.activeDeck.slice(0, cap);
    } else if (autoFill && this.data.activeDeck.length < cap) {
      for (const cid of STARTER_DECK_IDS) {
        if (this.data.ownedSquadCards && this.data.ownedSquadCards[cid] && !this.data.activeDeck.includes(cid)) {
          this.data.activeDeck.push(cid);
          if (this.data.activeDeck.length >= cap) break;
        }
      }
    }
  }

  selectTrainTier(tierIdx) {
    const maxIdx = this.getMaxTrainTierIdx();
    const clamped = _mx(0, _mn(maxIdx, _fl(Number(tierIdx) || 0)));
    if (clamped === this.data.trainTier) return false;
    this.data.trainTier = clamped;
    this._syncDeckToCapacity({ autoFill: false });
    this._sv();
    return true;
  }

  canEvolveTrain() {
    const next = this.getNextTrainTier();
    return Boolean(next && !this.masteryThrough(next.through).missing && this.data.tickets >= next.cost);
  }

  hasAffordableUpgrade() {
    if (this.canEvolveTrain() || this.canStretchTrain()) return true;
    for (const up of UPGRADES) {
      const lv = this.data.upgrades[up.id] || 0;
      if (lv < up.maxLv && !this.masteryThrough(specialistUpgrade(lv).through).missing && this.data.tickets >= up.costs[lv]) return true;
    }
    return false;
  }

  buyNextTrainTier() {
    const next = this.getNextTrainTier();
    if (!this.canEvolveTrain()) return { ok: false };
    const prevCap = this.getDeckCapacity();
    this.data.tickets -= next.cost;
    this.data.maxTrainTier = next.tier;
    this.data.trainTier = next.tier;
    this._syncDeckToCapacity({ autoFill: true });
    this._sv();
    return { ok: true, tier: next, newSlot: this.getDeckCapacity() > prevCap, deckCap: this.getDeckCapacity() };
  }

  getUnlockedWorld() {
    const idx = this.data.unlockedIdx || 0;
    if (idx >= 12) return 3;
    if (idx >= 6) return 2;
    return 1;
  }

  getUpgradeBonus() {
    const u = this.data.upgrades;
    const tierObj = this.getActiveTrainTier();
    const isTrial = this.trialTrainTier !== null && this.trialTrainTier !== this.data.trainTier;
    const stretchLv = isTrial ? 0 : this.getTrainStretchLv(tierObj.tier);
    const budgetBonus = (u.springs || 0) * 1 + (tierObj.coinBonus ?? tierObj.weightBonus ?? 0) + stretchLv * (tierObj.stretchWeight || 1);
    return {
      fricBonus: (u.gripPaint || 0) * 0.04,
      bumpMult: 1 - (u.springs || 0) * 0.05,
      budgetBonus,
      coinBonus: budgetBonus,
      seatBonus: 0,
      weightBonus: budgetBonus,
      staminaMult: 1 + (u.staminaCup || 0) * 0.08,
      trainTier: tierObj.tier,
      trainStretch: stretchLv,
      isTrialTrain: isTrial,
      levels: { ...u },
    };
  }

  getCharUpgrades() {
    return { ...this.data.charUpgrades };
  }

  getSquadCardState(cardId) {
    const card = SQUAD_CARDS[cardId];
    if (!card) return null;
    const entry = this.data.ownedSquadCards && this.data.ownedSquadCards[cardId];
    const owned = Boolean(entry);
    const lv = owned ? _mx(1, _mn(5, entry.lv || 1)) : 0;
    const unlockShards = (!owned && this.data.cardUnlockShards) ? (this.data.cardUnlockShards[cardId] || 0) : 0;
    const copies = owned ? _mx(0, entry.copies || 0) : unlockShards;
    const step = owned && lv < 5 ? CARD_STAR_COSTS[lv] : null;
    const needCopies = !owned ? (card.starter ? 1 : (CARD_UNLOCK_SHARDS[card.rarity] || 3)) : (step ? step.copies : 0);
    const specialist = step ? specialistUpgrade(lv - 1) : null;
    const gate = specialist ? this.masteryThrough(specialist.through) : null;
    const ticketCost = specialist?.cost || 0;
    const directTicketCost = ticketCost;
    const hasEnoughCopies = true;
    const effectiveTicketCost = ticketCost;
    const baseFare = card.fare ?? PASSENGER_META[card.typeId]?.fare ?? 2;
    const starFare = owned ? cardStarFareBonus(lv) : 0;
    const fare = baseFare + starFare;
    const powerPct = owned ? (lv >= 5 ? 30 : (lv >= 4 ? 22 : (lv >= 3 ? 18 : (lv >= 2 ? 8 : 0)))) : 0;
    const buyPrice = card.buyPrice || 0;
    const worldMin = card.worldMin || 1;
    const worldUnlocked = worldMin <= this.getUnlockedWorld();
    const tickets = this.data.tickets || 0;
    const clearStation = Object.keys(STATION_CARD_REWARDS).find(id => STATION_CARD_REWARDS[id] === cardId);
    const canUpgrade = Boolean(owned && step && !gate.missing && tickets >= effectiveTicketCost);
    const inDeck = Array.isArray(this.data.activeDeck) && this.data.activeDeck.includes(cardId);
    return {
      cardId,
      owned,
      lv,
      copies,
      needCopies,
      ticketCost,
      directTicketCost,
      effectiveTicketCost,
      hasEnoughCopies,
      canUpgrade, gate,
      baseFare,
      starFare,
      fare,
      powerPct,
      buyPrice,
      worldMin,
      worldUnlocked,
      clearStation,
      nextPerkEn: step ? step.perkEn : '',
      nextPerkZh: step ? step.perkZh : '',
      inDeck,
      maxed: lv >= 5,
    };
  }


  upgradeSquadCard(cardId) {
    const st = this.getSquadCardState(cardId);
    if (!st || !st.owned) return { ok: false, reason: 'CARD LOCKED!' };
    if (st.maxed) return { ok: false, reason: 'MAX ★5!' };
    if (st.gate?.missing) return { ok: false, missingStation: st.gate.missing };
    const useShards = st.hasEnoughCopies;
    const cost = st.effectiveTicketCost;
    if ((this.data.tickets || 0) < cost) {
      return { ok: false, reason: `NEED ${cost} GOLD!` };
    }
    const entry = this.data.ownedSquadCards[cardId];
    this.data.tickets -= cost;
    entry.lv = _mn(5, (entry.lv || 1) + 1);
    const starBonus = this._checkStarMastery();
    this._sv();
    return {
      ok: true,
      cardId,
      lv: entry.lv,
      perkEn: st.nextPerkEn,
      perkZh: st.nextPerkZh,
      ticketCost: cost,
      usedShards: useShards,
      starBonus,
    };
  }

  getTotalCardStars() {
    let total = 0;
    for (const e of Object.values(this.data.ownedSquadCards || {})) total += _mx(1, _mn(5, e?.lv || 1));
    return total;
  }

  _checkStarMastery() {
    if (!this.data.starMilestonesClaimed) this.data.starMilestonesClaimed = {};
    const stars = this.getTotalCardStars();
    let bonus = 0;
    for (const [need, reward] of [[15, 40], [25, 70], [40, 120]]) {
      if (stars >= need && !this.data.starMilestonesClaimed[need]) {
        this.data.starMilestonesClaimed[need] = true;
        this.data.tickets += reward;
        bonus += reward;
      }
    }
    return bonus;
  }

  hasAnySquadCardUpgradeReady() {
    for (const card of Object.values(SQUAD_CARDS)) {
      const st = this.getSquadCardState(card.id);
      if (st?.canUpgrade) return true;
    }
    return false;
  }

  getSquadCardLevels() {
    const out = {};
    for (const [cid, entry] of Object.entries(this.data.ownedSquadCards || {})) {
      out[cid] = _mx(1, _mn(5, entry.lv || 1));
    }
    return out;
  }

  toggleDeckCard(cardId) {
    if (!SQUAD_CARDS[cardId]) return { ok: false, reason: 'UNKNOWN CARD' };
    if (!this.data.ownedSquadCards || !this.data.ownedSquadCards[cardId]) {
      return { ok: false, reason: 'CARD LOCKED' };
    }
    const cap = this.getDeckCapacity();
    if (!Array.isArray(this.data.activeDeck)) this.data.activeDeck = STARTER_DECK_IDS.slice(0, cap);
    const idx = this.data.activeDeck.indexOf(cardId);
    if (idx >= 0) {
      if (this.data.activeDeck.length <= DECK_MIN) {
        return { ok: false, reason: `MIN ${DECK_MIN} CARD IN LOADOUT!` };
      }
      this.data.activeDeck.splice(idx, 1);
      this._sv();
      return { ok: true, inDeck: false, count: this.data.activeDeck.length };
    }
    if (this.data.activeDeck.length >= cap) {
      return { ok: false, reason: cap < DECK_MAX ? `MAX ${cap} SLOTS — EVOLVE TRAIN OR UNEQUIP 1!` : `MAX ${DECK_MAX} CARDS — UNEQUIP 1 FIRST!` };
    }
    this.data.activeDeck.push(cardId);
    this._sv();
    return { ok: true, inDeck: true, count: this.data.activeDeck.length };
  }

  getActiveDeckForLevel(level) {
    const unlocked = new Set((level && level.unlockedTypes) || ['thin']);
    const cap = this.getDeckCapacity();
    const deck = Array.isArray(this.data.activeDeck) && this.data.activeDeck.length
      ? this.data.activeDeck.slice(0, cap)
      : STARTER_DECK_IDS.slice(0, cap);
    const filtered = deck.filter((cid) => {
      const card = SQUAD_CARDS[cid];
      return card && card.reqTypes.every((t) => unlocked.has(t));
    });
    if (filtered.length > 0) return filtered;
    const fallback = STARTER_DECK_IDS.filter((cid) => {
      const card = SQUAD_CARDS[cid];
      return card && card.reqTypes.every((t) => unlocked.has(t));
    });
    return fallback.length ? fallback.slice(0, cap) : ['sprinter_trio'];
  }

  unlockStationCard(level) {
    const card = STATION_CARD_REWARDS[level.id];
    if (!card || this.data.ownedSquadCards[card]) return null;
    this.data.ownedSquadCards[card] = { lv: 1, copies: 0 };
    if (this.data.activeDeck.length < this.getDeckCapacity()) this.data.activeDeck.push(card);
    return card;
  }

  buyUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return { ok: false };
    const lv = this.data.upgrades[id] || 0;
    if (lv >= def.maxLv) return { ok: false };
    const cost = def.costs[lv];
    if (this.masteryThrough(specialistUpgrade(lv).through).missing || this.data.tickets < cost) return { ok: false };
    this.data.tickets -= cost;
    this.data.upgrades[id] = lv + 1;
    this._sv();
    return { ok: true, lv: lv + 1 };
  }


  recordSynergyDiscovery(synergyId) {
    if (!synergyId || this.data.discoveredSynergies.includes(synergyId)) return { isNew: false, reward: 0 };
    this.data.discoveredSynergies.push(synergyId);
    this.data.tickets += SYNERGY_DISCOVERY_REWARD;
    this._sv();
    return { isNew: true, reward: SYNERGY_DISCOVERY_REWARD };
  }

  isSkinUnlocked(id) {
    const sk = TRAIN_SKINS.find((s) => s.id === id);
    if (!sk) return false;
    return sk.unlockTotal <= this.data.totalDelivered || this.data.purchasedSkins.includes(id);
  }

  buySkinWithTickets(id) {
    const sk = TRAIN_SKINS.find((s) => s.id === id);
    if (!sk) return { ok: false };
    if (this.isSkinUnlocked(id)) { this.equipSkin(id); return { ok: true, skin: sk }; }
    const cost = sk.ticketCost || 100;
    if (this.data.tickets < cost) return { ok: false };
    this.data.tickets -= cost;
    this.data.purchasedSkins.push(id);
    this.data.equippedSkin = id;
    this._sv();
    return { ok: true, skin: sk };
  }

  equipSkin(id) {
    if (!this.isSkinUnlocked(id)) return false;
    this.data.equippedSkin = id;
    this._sv();
    return true;
  }

  setTrialSkin(id) { this.trialSkinId = id; }
  clearTrialSkin() { this.trialSkinId = null; }

  getActiveSkin() {
    const id = this.trialSkinId || this.data.equippedSkin;
    return TRAIN_SKINS.find((s) => s.id === id) || TRAIN_SKINS[0];
  }

  spendTickets(n) {
    if (n <= 0 || this.data.tickets < n) return false;
    this.data.tickets -= n;
    this._sv();
    return true;
  }

  grantExtraTickets(n) {
    if (n <= 0) return;
    this.data.tickets += _rd(n);
    this._sv();
  }

  async settleArrival(level, score, rank, count, details) {
    const commit = () => {
      if (this._readRaw()) this.data = this.load();
      return this.recordRunResult(level, score, rank, count, details);
    };
    const locks = globalThis.navigator?.locks;
    return locks ? locks.request(SAVE_KEY, commit) : commit();
  }

  recordRunResult(level, score, rankName, aliveCount, { prevAlive = 0, fareReceipt = null } = {}) {
    const order = { C: 0, B: 1, A: 2, S: 3, SS: 4 };
    const passed = score >= level.targets[0];
    const campaign = !level.isDaily && !level.isEndless;
    const hasHistory = Object.hasOwn(this.data.bestRewardByLevel, level.id);
    const previousReward = this.data.bestRewardByLevel[level.id] || 0;
    const runReward = stationReward(level, score);
    const baseGain = _mx(0, runReward - previousReward);
    this.data.bestRewardByLevel[level.id] = _mx(previousReward, runReward);
    this.data.tickets += baseGain;
    this.data.totalDelivered += _mx(0, aliveCount - prevAlive);
    rankName = ['C', 'B', 'A', 'S', 'SS'][level.targets.filter(target => score >= target).length];
    for (const threshold of ['B', 'A', 'S', 'SS'].slice(0, order[rankName])) this.data.milestonesClaimed[level.id + '_' + threshold] = true;

    const prevBest = this.data.bestByLevel[level.id] || 0;
    const isNewBest = score > prevBest;
    if (isNewBest) this.data.bestByLevel[level.id] = score;

    const prevRank = this.data.rankByLevel[level.id] || 'C';
    if ((order[rankName] || 0) > (order[prevRank] || 0)) {
      this.data.rankByLevel[level.id] = rankName;
    }

    let unlockedNext = false;
    if (campaign && passed) {
      const idx = LEVELS.findIndex((l) => l.id === level.id);
      if (idx >= 0 && idx + 1 > this.data.unlockedIdx && idx + 1 < LEVELS.length) {
        this.data.unlockedIdx = idx + 1;
        unlockedNext = true;
      }
    }
    const endlessRecordBonus = level.isEndless && passed && (level.wave || 1) > this.data.bestEndlessWave ? 25 : 0;
    if (level.isEndless && passed && (level.wave || 1) > this.data.bestEndlessWave) {
      this.data.bestEndlessWave = level.wave || 1;
    }

    const unlockedCard = passed && campaign ? this.unlockStationCard(level) : null;
    let dailyFirstClearBonus = 0;
    if (level.isDaily && passed && level.dailyKey && !this.isDailyCompleted(level.dailyKey)) {
      this.data.dailyCompletedDate = level.dailyKey;
      dailyFirstClearBonus = 60;
    }
    this.save();
    return {
      unlockedCard, hasHistory, previousReward, runReward,
      earnedTickets: baseGain,
      dailyFirstClearBonus, endlessRecordBonus,
      grossTickets: runReward,
      maxAlive: _mx(prevAlive, aliveCount),
      best: this.data.bestByLevel[level.id] || score,
      isNewBest,
      bestDelta: isNewBest && prevBest > 0 ? (score - prevBest) : 0,

      unlockedNext,
      fareReceipt: fareReceipt || null,
    };
  }
}
