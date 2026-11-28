// Poki Edition — Progress Store: Train Upgrades (+Max Weight!), Character Upgrades (Lv.0-3),
// Synergy Discovery Book (+40 tickets each), First-Time Rank Milestones (+10/+20/+35/+60), Skins
import {
  LEVELS, PASSENGER_META, RARITY_META, UPGRADES, TRAIN_SKINS, TRAIN_TIERS,
  SYNERGY_DISCOVERY_REWARD, RANK_MILESTONE_REWARDS,
  SQUAD_CARDS, CARD_UNLOCK_SHARDS, STARTER_DECK_IDS, CARD_STAR_COSTS, cardStarFareBonus, DECK_MIN, DECK_MAX, rollLootCards,
} from './levels.js';
const { max: _mx, min: _mn, floor: _fl, round: _rd } = Math;

const SAVE_KEY = 'overload_express_poki_v2';

function defaultOwnedSquadCards() {
  const out = {};
  for (const id of STARTER_DECK_IDS) out[id] = { lv: 1, copies: 0 };
  return out;
}

function defaultSave() {
  return {
    unlockedIdx: 0,
    totalDelivered: 0,
    tickets: 15, // Start with 15 TIX -> Beat Station 1 -> Stretch Wood Cart (35 TIX) or save for Iron Steam (120 TIX)!
    trainTier: 0, // Currently equipped train class (0..4)
    maxTrainTier: 0, // Highest unlocked train class (0..4)
    trainStretch: [0, 0, 0, 0, 0], // Per-class Car Length level (0=Standard, 1=Long +36px, 2=XL +72px)
    bestByLevel: {},
    rankByLevel: {},
    milestonesClaimed: {}, // { s1_B: true, s1_A: true, ... }
    firstClearLootClaimed: {}, // { s1: true, ... }
    upgrades: { gripPaint: 0, springs: 0, staminaCup: 0 },
    charUpgrades: { thin: 0, fat: 0, acrobat: 0, tall: 0, auntie: 0, vip: 0 },
    charCards: { thin: 2, fat: 0, acrobat: 0, tall: 0, auntie: 0, vip: 0 }, // Starter Sprinter cards ready to showcase Card Upgrade!
    ownedSquadCards: defaultOwnedSquadCards(),
    activeDeck: STARTER_DECK_IDS.slice(0, 4), // Wood Cart starts with 4 slots -> Steam 5 -> Metro+ 6!
    packProgress: 0,
    totalPacksOpened: 0,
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
    this.sessionAdPackClaims = 0;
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
    return {
      ...base,
      unlockedIdx,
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
      packProgress: _mx(0, _fl(Number(raw.packProgress) || 0)),
      totalPacksOpened: _mx(0, _fl(Number(raw.totalPacksOpened) || 0)),
      discoveredSynergies,
      purchasedSkins,
      equippedSkin,
      bestByLevel: (raw.bestByLevel && typeof raw.bestByLevel === 'object') ? { ...raw.bestByLevel } : {},
      rankByLevel: (raw.rankByLevel && typeof raw.rankByLevel === 'object') ? { ...raw.rankByLevel } : {},
      milestonesClaimed: (raw.milestonesClaimed && typeof raw.milestonesClaimed === 'object') ? { ...raw.milestonesClaimed } : {},
      firstClearLootClaimed: (raw.firstClearLootClaimed && typeof raw.firstClearLootClaimed === 'object') ? { ...raw.firstClearLootClaimed } : {},
      bestEndlessWave: _mx(0, _fl(Number(raw.bestEndlessWave) || 0)),
      lastPlayDate: typeof raw.lastPlayDate === 'string' ? raw.lastPlayDate : '',
      streakDays: _mx(0, _fl(Number(raw.streakDays) || 0)),
      dailyCompletedDate: typeof raw.dailyCompletedDate === 'string' ? raw.dailyCompletedDate : '',
    };
  }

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
    this.save();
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
    this.save();
    return { ok: true, amount, remaining: this.getRemainingGarageAdClaims() };
  }

  getDeckCapacity() {
    const t = this.getActiveTrainTier ? this.getActiveTrainTier() : this.getTrainTier();
    return _mx(DECK_MIN, _mn(DECK_MAX, (t && t.deckSlots) || 4));
  }

  /** Computes player's closest exciting upgrade goal for Result Card progress bar & 2x Ad CTA! */
  getNextGoalSummary() {
    const curT = this.getTrainTier();
    const sLv = this.getTrainStretchLv(curT.tier);
    const sCost = this.getStretchCost(curT.tier);
    const nextT = this.getNextTrainTier();
    const have = this.data.tickets || 0;
    // Stage 1 focus: Stretch Wood Cart first (35 TIX -> instant +36px roof!)
    if (curT.tier === 0 && sLv === 0 && sCost !== null) {
      return {
        kind: 'stretch',
        label: `LONG ${curT.name}`,
        cost: sCost,
        have,
        missing: _mx(0, sCost - have),
        canAfford: have >= sCost,
      };
    }
    // Stage 2 focus: First W1 variant card (Spring Sprinter 55T) before saving 120T for Steam!
    if (curT.tier === 0 && nextT && (!this.data.ownedSquadCards || !this.data.ownedSquadCards.spring_sprinters)) {
      const sp = SQUAD_CARDS.spring_sprinters;
      if (sp && sp.buyPrice > 0) {
        return {
          kind: 'card',
          cardId: sp.id,
          label: sp.short || sp.name.toUpperCase(),
          cost: sp.buyPrice,
          have,
          missing: _mx(0, sp.buyPrice - have),
          canAfford: have >= sp.buyPrice,
        };
      }
    }
    if (sCost !== null && (!nextT || sCost < nextT.cost)) {
      const tag = sLv === 0 ? 'LONG' : 'XL';
      return {
        kind: 'stretch',
        label: `${tag} ${curT.name}`,
        cost: sCost,
        have,
        missing: _mx(0, sCost - have),
        canAfford: have >= sCost,
      };
    }
    if (nextT) {
      return {
        kind: 'evolve',
        label: nextT.name,
        cost: nextT.cost,
        have,
        missing: _mx(0, nextT.cost - have),
        canAfford: have >= nextT.cost,
      };
    }
    return null;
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
    return cost !== null && this.data.tickets >= cost;
  }

  buyTrainStretch() {
    const idx = _mx(0, _mn(TRAIN_TIERS.length - 1, this.data.trainTier || 0));
    const cost = this.getStretchCost(idx);
    if (cost === null || this.data.tickets < cost) return { ok: false };
    this.data.tickets -= cost;
    if (!Array.isArray(this.data.trainStretch)) this.data.trainStretch = [0, 0, 0, 0, 0];
    this.data.trainStretch[idx] = _mn(2, (this.data.trainStretch[idx] || 0) + 1);
    this.save();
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
    this.save();
    return true;
  }

  canEvolveTrain() {
    const next = this.getNextTrainTier();
    return Boolean(next && this.data.tickets >= next.cost);
  }

  hasAffordableUpgrade() {
    if (this.canEvolveTrain() || this.canStretchTrain()) return true;
    for (const up of UPGRADES) {
      const lv = this.data.upgrades[up.id] || 0;
      if (lv < up.maxLv && this.data.tickets >= up.costs[lv]) return true;
    }
    return false;
  }

  buyNextTrainTier() {
    const next = this.getNextTrainTier();
    if (!next) return { ok: false };
    if (this.data.tickets < next.cost) return { ok: false };
    const prevCap = this.getDeckCapacity();
    this.data.tickets -= next.cost;
    this.data.maxTrainTier = next.tier;
    this.data.trainTier = next.tier;
    this._syncDeckToCapacity({ autoFill: true });
    this.save();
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
    const ticketCost = step ? step.tickets : 0;
    const directTicketCost = step ? (step.directTickets || step.tickets) : 0;
    const hasEnoughCopies = Boolean(owned && step && copies >= step.copies);
    const effectiveTicketCost = step ? (hasEnoughCopies ? ticketCost : directTicketCost) : 0;
    const baseFare = card.fare ?? PASSENGER_META[card.typeId]?.fare ?? 2;
    const starFare = owned ? cardStarFareBonus(lv) : 0;
    const fare = baseFare + starFare;
    const powerPct = owned ? (lv >= 5 ? 30 : (lv >= 4 ? 22 : (lv >= 3 ? 18 : (lv >= 2 ? 8 : 0)))) : 0;
    const buyPrice = card.buyPrice || 0;
    const worldMin = card.worldMin || 1;
    const worldUnlocked = worldMin <= this.getUnlockedWorld();
    const tickets = this.data.tickets || 0;
    const canBuy = Boolean(!owned && worldUnlocked && tickets >= buyPrice);
    const canUpgrade = Boolean(owned && step && tickets >= effectiveTicketCost);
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
      canUpgrade,
      baseFare,
      starFare,
      fare,
      powerPct,
      buyPrice,
      worldMin,
      worldUnlocked,
      canBuy,
      nextPerkEn: step ? step.perkEn : '',
      nextPerkZh: step ? step.perkZh : '',
      inDeck,
      maxed: lv >= 5,
    };
  }

  buySquadCard(cardId) {
    const st = this.getSquadCardState(cardId);
    if (!st) return { ok: false, reason: 'UNKNOWN CARD' };
    if (st.owned) return { ok: false, reason: 'ALREADY OWNED' };
    if (!st.worldUnlocked) {
      return { ok: false, reason: `REACH STATION #${st.worldMin === 3 ? 13 : 7}!` };
    }
    if ((this.data.tickets || 0) < st.buyPrice) {
      return { ok: false, reason: `NEED ${st.buyPrice} TIX!` };
    }
    this.data.tickets -= st.buyPrice;
    if (!this.data.ownedSquadCards) this.data.ownedSquadCards = defaultOwnedSquadCards();
    this.data.ownedSquadCards[cardId] = { lv: 1, copies: 0 };
    if (this.data.cardUnlockShards) delete this.data.cardUnlockShards[cardId];
    if (!Array.isArray(this.data.activeDeck)) this.data.activeDeck = STARTER_DECK_IDS.slice(0, this.getDeckCapacity());
    let autoEquipped = false;
    if (this.data.activeDeck.length < this.getDeckCapacity() && !this.data.activeDeck.includes(cardId)) {
      this.data.activeDeck.push(cardId);
      autoEquipped = true;
    }
    this.save();
    return { ok: true, cardId, price: st.buyPrice, autoEquipped };
  }

  upgradeSquadCard(cardId) {
    const st = this.getSquadCardState(cardId);
    if (!st || !st.owned) return { ok: false, reason: 'CARD LOCKED!' };
    if (st.maxed) return { ok: false, reason: 'MAX ★5!' };
    const useShards = st.hasEnoughCopies;
    const cost = st.effectiveTicketCost;
    if ((this.data.tickets || 0) < cost) {
      return { ok: false, reason: `NEED ${cost} TIX!` };
    }
    const entry = this.data.ownedSquadCards[cardId];
    if (useShards) entry.copies -= st.needCopies;
    this.data.tickets -= cost;
    entry.lv = _mn(5, (entry.lv || 1) + 1);
    const starBonus = this._checkStarMastery();
    this.save();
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
      if (st && (st.canBuy || st.canUpgrade)) return true;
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
      return { ok: false, reason: 'LOCKED — LOOT IN RUNS!' };
    }
    const cap = this.getDeckCapacity();
    if (!Array.isArray(this.data.activeDeck)) this.data.activeDeck = STARTER_DECK_IDS.slice(0, cap);
    const idx = this.data.activeDeck.indexOf(cardId);
    if (idx >= 0) {
      if (this.data.activeDeck.length <= DECK_MIN) {
        return { ok: false, reason: `MIN ${DECK_MIN} CARD IN LOADOUT!` };
      }
      this.data.activeDeck.splice(idx, 1);
      this.save();
      return { ok: true, inDeck: false, count: this.data.activeDeck.length };
    }
    if (this.data.activeDeck.length >= cap) {
      return { ok: false, reason: cap < DECK_MAX ? `MAX ${cap} SLOTS — EVOLVE TRAIN OR UNEQUIP 1!` : `MAX ${DECK_MAX} CARDS — UNEQUIP 1 FIRST!` };
    }
    this.data.activeDeck.push(cardId);
    this.save();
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

  grantLootCard(cardId) {
    const card = SQUAD_CARDS[cardId];
    if (!card) return null;
    if (!this.data.ownedSquadCards) this.data.ownedSquadCards = defaultOwnedSquadCards();
    const cap = this.getDeckCapacity();
    if (!Array.isArray(this.data.activeDeck)) this.data.activeDeck = STARTER_DECK_IDS.slice(0, cap);

    const primaryType = card.units[0]?.typeId || 'thin';
    if (!this.data.charCards) this.data.charCards = {};
    this.data.charCards[primaryType] = (this.data.charCards[primaryType] || 0) + 1;

    const existing = this.data.ownedSquadCards[cardId];
    if (!existing) {
      const needUnlock = card.starter ? 1 : (CARD_UNLOCK_SHARDS[card.rarity] || 3);
      if (needUnlock > 1) {
        if (!this.data.cardUnlockShards) this.data.cardUnlockShards = {};
        const nextS = (this.data.cardUnlockShards[cardId] || 0) + 1;
        if (nextS < needUnlock) {
          this.data.cardUnlockShards[cardId] = nextS;
          this.save();
          return { cardId, isNew: false, unlockProgress: true, leveledUp: false, readyToUpgrade: false, canUpgradeNow: false, lv: 0, copies: nextS, needCopies: needUnlock, ticketCost: 0, autoEquipped: false };
        }
        delete this.data.cardUnlockShards[cardId];
      }
      this.data.ownedSquadCards[cardId] = { lv: 1, copies: 0 };
    if (this.data.cardUnlockShards) delete this.data.cardUnlockShards[cardId];
      let autoEquipped = false;
      if (this.data.activeDeck.length < cap && !this.data.activeDeck.includes(cardId)) {
        this.data.activeDeck.push(cardId);
        autoEquipped = true;
      }
      this.save();
      const firstStep = CARD_STAR_COSTS[1];
      return {
        cardId,
        isNew: true,
        leveledUp: false,
        readyToUpgrade: false,
        canUpgradeNow: false,
        lv: 1,
        copies: 0,
        needCopies: firstStep.copies,
        ticketCost: firstStep.tickets,
        autoEquipped,
      };
    }
    // Accumulate shards ONLY — players actively spend Shards + Tickets in Garage to upgrade stars!
    existing.copies = (existing.copies || 0) + 1;
    this.save();
    const st = this.getSquadCardState(cardId);
    return {
      cardId,
      isNew: false,
      leveledUp: false,
      readyToUpgrade: st.hasEnoughCopies,
      canUpgradeNow: st.canUpgrade,
      lv: st.lv,
      copies: st.copies,
      needCopies: st.needCopies,
      ticketCost: st.ticketCost,
      autoEquipped: false,
    };
  }

  createResultLootDraft(rankIdx, level, rng = Math.random) {
    if (!rankIdx || rankIdx < 2) return null;
    const isAllRoles = Boolean(level && (level.isEndless || level.isDaily));
    const maxUnlockedIdx = _mn(LEVELS.length - 1, _mx(this.data.unlockedIdx || 0, ((level && level.index) || 1) - 1));
    const unlockedTypes = isAllRoles
      ? ['thin', 'fat', 'acrobat', 'tall', 'auntie', 'vip']
      : (LEVELS[maxUnlockedIdx]?.unlockedTypes || ['thin']);
    const levelWorld = level && (level.world || (level.index > 12 ? 3 : level.index > 6 ? 2 : 1));
    const maxWorld = isAllRoles ? 3 : _mx(this.getUnlockedWorld(), levelWorld || 1);
    const rolled = rollLootCards(rankIdx, level, { unlockedTypes, maxWorld, rng });
    const hiddenIdx = rolled.rankIdx >= 4 ? _fl(rng() * rolled.cards.length) : -1;
    const cards = rolled.cards.map((cid, idx) => {
      const st = this.getSquadCardState(cid);
      const autoShow = rolled.rankIdx >= 4 && idx !== hiddenIdx;
      return {
        cardId: cid,
        isNew: !st.owned,
        lv: st.owned ? st.lv : 1,
        copies: st.owned ? st.copies : 0,
        needCopies: st.owned ? st.needCopies : CARD_STAR_COSTS[1].copies,
        flipped: autoShow,
        flipT: 0,
        claimed: false,
      };
    });
    return {
      rankIdx: rolled.rankIdx,
      picksAllowed: 1,
      picksLeft: 1,
      flipsAllowed: 1,
      flipsLeft: 1,
      cards,
      allClaimed: false,
      bonusPickUnlocked: false,
      adTakenAll: false,
      t: 0,
    };
  }

  buyUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return { ok: false };
    const lv = this.data.upgrades[id] || 0;
    if (lv >= def.maxLv) return { ok: false };
    const cost = def.costs[lv];
    if (this.data.tickets < cost) return { ok: false };
    this.data.tickets -= cost;
    this.data.upgrades[id] = lv + 1;
    this.save();
    return { ok: true, lv: lv + 1 };
  }

  getRemainingFreePackClaims() {
    return _mx(0, 1 - (this.sessionAdPackClaims || 0));
  }

  /** Opens a unified 3-Card Booster Pack ('commuter' or 'gold') granting 3 distinct Squad Cards! */
  openBoosterPack(packType = 'commuter', { fromAd = false, rng = Math.random } = {}) {
    if (fromAd) {
      if (this.getRemainingFreePackClaims() <= 0) return null;
      this.sessionAdPackClaims++;
    }
    const isGold = packType === 'gold';
    const maxUnlockedIdx = _mn(LEVELS.length - 1, this.data.unlockedIdx || 0);
    const unlockedTypes = LEVELS[maxUnlockedIdx]?.unlockedTypes || ['thin', 'fat', 'acrobat', 'tall', 'auntie', 'vip'];
    const loot = rollLootCards(isGold ? 3 : 2, LEVELS[maxUnlockedIdx], {
      unlockedTypes,
      maxWorld: this.getUnlockedWorld(),
      rng,
    });

    const drops = [];
    for (const cid of loot.cards) {
      const card = SQUAD_CARDS[cid];
      if (!card) continue;
      const g = this.grantLootCard(cid);
      const rm = RARITY_META[card.rarity] || RARITY_META.common;
      const st = this.getSquadCardState(cid);
      drops.push({
        cardId: cid,
        typeId: card.typeId,
        count: 1,
        rarity: rm,
        isNew: Boolean(g?.isNew),
        leveledUp: false,
        lv: st.lv,
        copies: st.copies,
        needCopies: st.needCopies,
        cardsNow: st.copies,
        needCards: st.needCopies,
        readyToUpgrade: Boolean(st.hasEnoughCopies),
      });
    }
    this.data.totalPacksOpened = (this.data.totalPacksOpened || 0) + 1;
    this.save();
    return { packType: isGold ? 'gold' : 'commuter', drops };
  }

  /** Doubles all 3 Squad Card drops from a freshly opened pack (Rewarded Ad 2× CARDS!) */
  doublePackDrops(pack) {
    if (!pack || !Array.isArray(pack.drops)) return pack;
    for (const d of pack.drops) {
      if (d.cardId && SQUAD_CARDS[d.cardId]) {
        this.grantLootCard(d.cardId);
        const st = this.getSquadCardState(d.cardId);
        d.count *= 2;
        d.lv = st.lv;
        d.copies = st.copies;
        d.needCopies = st.needCopies;
        d.cardsNow = st.copies;
        d.needCards = st.needCopies;
        d.leveledUp = false;
        d.readyToUpgrade = Boolean(st.hasEnoughCopies);
      }
    }
    this.save();
    return pack;
  }

  recordSynergyDiscovery(synergyId) {
    if (!synergyId || this.data.discoveredSynergies.includes(synergyId)) return { isNew: false, reward: 0 };
    this.data.discoveredSynergies.push(synergyId);
    this.data.tickets += SYNERGY_DISCOVERY_REWARD;
    this.save();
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
    this.save();
    return { ok: true, skin: sk };
  }

  equipSkin(id) {
    if (!this.isSkinUnlocked(id)) return false;
    this.data.equippedSkin = id;
    this.save();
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
    this.save();
    return true;
  }

  grantExtraTickets(n) {
    if (n <= 0) return;
    this.data.tickets += _rd(n);
    this.save();
  }

  recordRunResult(level, score, rankName, aliveCount, { prevEarnedTickets = 0, prevAlive = 0, comboCount = 0, fareReceipt = null } = {}) {
    const order = { C: 0, B: 1, A: 2, S: 3, SS: 4 };
    const rIdx = order[rankName] || 0;
    const passed = rIdx >= 1;
    const comboTickets = _mn(10, comboCount * 2);
    const tierBonus = [6, 14, 22, 32, 45][rIdx] || 6;

    // First-time rank milestone bonuses (B +10, A +18, S +28, SS +45)!
    let milestoneBonus = 0;
    const rankList = ['B', 'A', 'S', 'SS'];
    for (let i = 0; i < rIdx; i++) {
      const rKey = `${level.id}_${rankList[i]}`;
      if (!this.data.milestonesClaimed[rKey]) {
        this.data.milestonesClaimed[rKey] = true;
        milestoneBonus += RANK_MILESTONE_REWARDS[rankList[i]] || 0;
      }
    }

    const baseRunTickets = (fareReceipt && typeof fareReceipt.baseTotal === 'number')
      ? fareReceipt.baseTotal
      : _mx(6, _fl(score * 0.25) + tierBonus + comboTickets);
    const grossTickets = baseRunTickets + milestoneBonus;
    const earnedTickets = _mx(0, grossTickets - prevEarnedTickets);
    const deltaAlive = _mx(0, aliveCount - prevAlive);

    this.data.tickets += earnedTickets;
    this.data.totalDelivered += deltaAlive;

    const prevBest = this.data.bestByLevel[level.id] || 0;
    const isNewBest = score > prevBest;
    if (isNewBest) this.data.bestByLevel[level.id] = score;

    const prevRank = this.data.rankByLevel[level.id] || 'C';
    if ((order[rankName] || 0) > (order[prevRank] || 0)) {
      this.data.rankByLevel[level.id] = rankName;
    }

    let unlockedNext = false;
    let worldPromoBonus = 0;
    if (!level.isEndless && passed) {
      const idx = LEVELS.findIndex((l) => l.id === level.id);
      if (idx >= 0 && idx + 1 > this.data.unlockedIdx && idx + 1 < LEVELS.length) {
        const prevW = this.getUnlockedWorld();
        this.data.unlockedIdx = idx + 1;
        unlockedNext = true;
        if (this.getUnlockedWorld() > prevW) {
          worldPromoBonus = this.getUnlockedWorld() >= 3 ? 120 : 80;
          this.data.tickets += worldPromoBonus;
        }
      }
    }
    let endlessRecordBonus = 0;
    if (level.isEndless && passed && (level.wave || 1) > this.data.bestEndlessWave) {
      this.data.bestEndlessWave = level.wave || 1;
      endlessRecordBonus = 25;
      this.data.tickets += endlessRecordBonus;
    }

    if (!this.data.firstClearLootClaimed) this.data.firstClearLootClaimed = {};
    const isFirstClearLoot = Boolean(rIdx >= 2 && !level.isEndless && !level.isDaily && !this.data.firstClearLootClaimed[level.id]);
    if (isFirstClearLoot) this.data.firstClearLootClaimed[level.id] = true;
    const grantLootDraft = Boolean(rIdx >= 2 && (isFirstClearLoot || level.isDaily || level.isEndless || rIdx >= 3));

    // 3-Run Pack Meter + Daily Express Jackpot (+60 TIX & Gold Pack)
    let earnedPack = null;
    let dailyFirstClearBonus = 0;
    if (level.isDaily && passed && level.dailyKey && !this.isDailyCompleted(level.dailyKey)) {
      this.data.dailyCompletedDate = level.dailyKey;
      dailyFirstClearBonus = 60;
      this.data.tickets += dailyFirstClearBonus;
      earnedPack = 'gold';
    } else if (prevEarnedTickets === 0 && passed) {
      const gain = rIdx >= 3 ? 2 : 1;
      this.data.packProgress = (this.data.packProgress || 0) + gain;
      if (this.data.packProgress >= 3) {
        this.data.packProgress -= 3;
        earnedPack = rIdx >= 3 ? 'gold' : 'commuter';
      }
    }

    this.save();
    return {
      earnedTickets: earnedTickets + dailyFirstClearBonus + worldPromoBonus + endlessRecordBonus,
      dailyFirstClearBonus,
      worldPromoBonus,
      endlessRecordBonus,
      milestoneBonus,
      grossTickets: grossTickets + dailyFirstClearBonus + worldPromoBonus + endlessRecordBonus,
      maxAlive: _mx(prevAlive, aliveCount),
      best: this.data.bestByLevel[level.id] || score,
      isNewBest,
      bestDelta: isNewBest && prevBest > 0 ? (score - prevBest) : 0,
      unlockedNext,
      earnedPack,
      grantLootDraft,
      packProgress: this.data.packProgress || 0,
      fareReceipt: fareReceipt || null,
    };
  }
}
