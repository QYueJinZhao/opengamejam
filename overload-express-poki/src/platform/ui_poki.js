// Poki Polished Tactile UI — Clean Vector Craftsmanship + Ultra-Short Universal Hints (1-3 Words)
import { LEVELS, WORLDS, PASSENGER_META, RARITY_META, SYNERGY_DEFS, RUN_CONTRACTS, getAvailableContracts, pickRunTitle, UPGRADES, TRAIN_SKINS, TRAIN_TIERS, STATION_CARD_REWARDS, stationReward, SYNERGY_DISCOVERY_REWARD, SQUAD_CARDS, SQUAD_CARD_LIST, cardStarFareBonus, DECK_MIN, DECK_MAX, SHOP_AD_BANK_COINS, todayDateKey } from '../core/levels.js';
import { LAYER_POINTS, layerPoints } from '../core/physics.js';
import { COIN_TYPES } from '../core/coins.js';
import { VW, VH, FONT, MONO, rrect, drawCollectibleCoin, drawPortrait } from '../core/render.js';
import { drawIcon } from '../core/icons.js';
import {
  isZh, L, trRole, trRarity, trCardName, trCardBadge, trCardDesc,
  trTierName, trTierDesc, trTierShort, trUpgrade, trSkinName, trSkinDesc,
  trSynName, trSynDesc, trPerkName, trPerkBadge, trPerkDesc, trBiome,
  trWorldName, trStationTitle, trStationHazard,
} from '../core/i18n.js';
const _X6='rgba(15, 23, 42, 0.86)',_X7='rgba(15, 23, 42, 0.88)',_X8='rgba(15, 23, 42, 0.90)',_X9='rgba(255,255,255,0.24)',_X10='rgba(255, 255, 255, 0.22)',_X11='rgba(255,255,255,0.16)';
const _X0='rgba(15, 23, 42, 0.22)',_X1='rgba(255, 255, 255, 0.24)',_X2='rgba(255, 255, 255, 0.26)',_X3='rgba(15, 23, 42, 0.56)',_X4='rgba(255, 255, 255, 0.12)',_X5='rgba(255,255,255,0.22)';
const _S0='running',_S1='loading';
const _R0='rgba(15, 23, 42, 0.78)';
const _AC='center',_AL='left',_AR='right',_RD='round';
const _C0='#0F172A',_C1='#FACC15',_C2='#38BDF8',_C3='#22C55E',_C4='#FEF08A',_C5='#F59E0B',_C6='#EF4444',_C7='#E2E8F0',_C8='#A855F7',_C9='#CBD5E1',_C10='#64748B',_C11='#475569',_C12='#334155',_C13='#94A3B8',_C14='#0EA5E9',_C15='#FEF3C7',_C16='#E0F2FE',_C17='#DCFCE7',_C18='#15803D';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, hypot: _hy, sqrt: _sq } = Math;

function drawCoinGlyph(ctx, cx, cy, r = 6) {
  _sv(ctx);
  ctx.fillStyle = _C1;
  ctx.strokeStyle = _C0;
  ctx.lineWidth = 1.6;
  _bp(ctx); ctx.arc(cx, cy, r, 0, _PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#B45309';
  ctx.lineWidth = 1.2;
  _bp(ctx); ctx.arc(cx, cy, r * 0.56, 0, _PI * 2); ctx.stroke();
  _r(ctx);
}

const F = (n, m) => `900 ${n}px ${m ? MONO : FONT}`;
function _tx(c, s, x, y, fill, f, al) {
  if (fill) c.fillStyle = fill;
  if (f) c.font = f;
  if (al) c.textAlign = al;
  c.fillText(s, x, y);
}
function _fi(c,f){c.fillStyle=f;c.fill();}
function _r(c){c.restore();}
function _bp(c){c.beginPath();}
function _sv(c){c.save();}
function _fs(c,v){c.fillStyle=v;}
function _ss(c,v){c.strokeStyle=v;}
function _lw(c,v){c.lineWidth=v;}
function _tr(c,x,y){c.translate(x,y);}
function _ga(c,v){c.globalAlpha=v;}
function _fr(c,x,y,w,h){c.fillRect(x,y,w,h);}
function _ft(c,t,x,y){c.fillText(t,x,y);}
function _ar(c,x,y,r,a,b){c.arc(x,y,r,a,b);}
function _mt(c,x,y){c.moveTo(x,y);}
function _lt(c,x,y){c.lineTo(x,y);}
function _ta(c,v){c.textAlign=v;}
function _fn(c,v){c.font=v;}
function _s0(c){c.stroke();}
function _di(c,i,x,y,r,k){drawIcon(c,i,x,y,r,k);}
const _ce=Math.ceil;
function _cl(c){c.clip();}
function _stx(c,t,x,y){c.strokeText(t,x,y);}
function _ac(g,o,v){g.addColorStop(o,v);}
function _cp(c){c.closePath();}
function _sc(c,x,y){c.scale(x,y);}
function _f0(c){c.fill();}
function _mt2(c,t){return c.measureText(t);}
function _rt(c,a){c.rotate(a);}
function _lg(c,a,b,d,e){return c.createLinearGradient(a,b,d,e);}
const _C19="#D97706",_C20="#92400E",_C21="#0284C7",_C22="#B45309",_C23="#FEF9C3",_C24="#F1F5F9",_C25="#FEE2E2",_C26="#EEF2FF";
function _st(c,s,w){c.strokeStyle=s;if(w)c.lineWidth=w;c.stroke();}
function _bx(c, x, y, w, h, r, fill, st, lw) {
  rrect(c, x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (st) { c.strokeStyle = st; if (lw) c.lineWidth = lw; c.stroke(); }
}

const INK = '#192b38';
const PAPER = '#fff1d5';
const PETROL = '#174f52';
const AMBER = '#ffbb42';
const WHITE = '#ffffff';
const SLATE = '#e6e4d6';
const MUTED = _C10;

const UPGRADE_LABELS = {
  springs: { title: 'BUDGET SPRINGS', sub: '+1 Start Budget & -5% Bumps', fmt: (lv, zh) => `+${lv} ${zh ? '预算' : 'BUDGET'}` },
  gripPaint: { title: 'ROOF GRIP', sub: '+4% Anti-Slip Roof Treads', fmt: (lv) => `+${lv * 4}%` },
  staminaCup: { title: 'DUCK STAMINA', sub: '+8% Longer Duck Hold', fmt: (lv) => `+${lv * 8}%` },
};

const BIOME_BADGE = {
  sun: { label: 'MEADOW', bg: _C17, fg: _C18 },
  viaduct: { label: 'VIADUCT', bg: _C7, fg: _C12 },
  city: { label: 'SKYWALK', bg: _C16, fg: '#0369A1' },
  canyon: { label: 'CANYON', bg: '#FFEDD5', fg: '#C2410C' },
  snow: { label: 'ICY SNOW', bg: _C16, fg: '#0284C7' },
  sunset: { label: 'ROYAL', bg: _C15, fg: '#B45309' },
  lava: { label: 'VOLCANO', bg: '#FEE2E2', fg: '#B91C1C' },
  storm: { label: 'STORM', bg: _C7, fg: '#1E293B' },
  cyber: { label: 'CYBER', bg: '#F3E8FF', fg: '#7C3AED' },
};

function drawCrewGlyph(ctx, x, y, r, color = _C12) {
  _sv(ctx);
  ctx.translate(x, y);
  ctx.fillStyle = color;
  _bp(ctx);
  ctx.arc(0, -r * 0.36, r * 0.34, 0, _PI * 2);
  ctx.fill();
  _bp(ctx);
  ctx.arc(0, r * 0.55, r * 0.58, _PI, 0);
  ctx.fill();
  _r(ctx);
}

export class PokiUI {
  constructor(stage = null) {
    this.stage = stage;
    this.hitboxes = [];
    this.toast = null;
    this.polaroid = null;
    this.garageTab = 'train'; // 'train' | 'chars' | 'skins'
    this.stationWorld = 0; // 0=World 1, 1=World 2, 2=World 3
    this.resultPage = 'summary';
    this.resultAge = Infinity;
    this.gradeAt = 0;
    this.layerPage = null;
    this.resultFocus = -1;
  }

  setPolaroid(img, caption) {
    this.polaroid = img ? { img, caption: caption || '' } : null;
  }

  showToast(text, dur = 1.9) {
    this.toast = { text, life: dur, maxLife: dur };
  }

  beginResult(sheet, meta = {}) {
    this.setResultPage('summary');
    this.layerPage = null;
    const activeLayers = sheet.layers.filter(c => c > 0).length || 1;
    const extraRows = (sheet.roleBonus || sheet.mail || sheet.hitchhiker || sheet.skill || sheet.combo) ? 1 : 0;
    this.gradeAt = 0.16 + (Math.min(activeLayers, 6) + 1 + extraRows) * 0.10 + 0.36;
    this.resultAge = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? Infinity : 0;
    this.stampPending = true;
  }

  update(dt) {
    if (this.resultAge < this.gradeAt + 0.2) this.resultAge += dt;
    if (this.toast) {
      this.toast.life -= dt;
      if (this.toast.life <= 0) this.toast = null;
    }
  }

  _gp(c,x,y,w,h,o){return this.drawGlassPill(c,x,y,w,h,o);}
  _ab(id,x,y,w,h,d){return this.addBox(id,x,y,w,h,d);}
  _tb(c,x,y,w,h,o){return this.drawToyBtn(c,x,y,w,h,o);}
  _tc(c,x,y,w,h,o){return this.drawToyCard(c,x,y,w,h,o);}
  addBox(id, x, y, w, h, extra = {}) {
    this.hitboxes.push({ id, x, y, w, h, ...extra });
  }

  hitTest(vx, vy) {
    if (this.panelScale > 1) {
      vx = VW / 2 + (vx - VW / 2) / this.panelScale;
      vy = VH / 2 + (vy - VH / 2) / this.panelScale;
    }
    for (let i = this.hitboxes.length - 1; i >= 0; i--) {
      const b = this.hitboxes[i];
      if (b.disabled) continue;
      if (vx >= b.x && vx <= b.x + b.w && vy >= b.y && vy <= b.y + b.h) return b;
    }
    return null;
  }

  acceptsInput(world, uiMode, modal) {
    return this.drawnWorld === world && this.drawnMode === uiMode && this.drawnModal === modal &&
      this.drawnPhase === world.phase;
  }

  isInPlayArea(vx, vy) {
    return vy > 82 && vy < VH - 130;
  }

  drawToyBtn(ctx, x, y, w, h, { fill = _C3, top = null, border = INK, radius = 18, shadow = 5 } = {}) {
    _sv(ctx);
    _bx(ctx, x + 1, y + shadow + 2, w, h, radius, _X0);
    _bx(ctx, x, y + shadow, w, h, radius, border);
    _bx(ctx, x, y, w, h, radius, fill);
    // Tactile top specular rim + subtle bottom bevel depth
    _sv(ctx);
    rrect(ctx, x + 1, y + 1, w - 2, h - 2, _mx(2, radius - 1));
    _cl(ctx);
    _bx(ctx, x + 5, y + 2.5, w - 10, 3.5, 2, top || 'rgba(255,255,255,0.34)');
    _fs(ctx, 'rgba(15,23,42,0.14)');
    _fr(ctx, x, y + h - 5, w, 5);
    _r(ctx);
    _ss(ctx,border); _lw(ctx,2.4);
    rrect(ctx, x, y, w, h, radius); _s0(ctx);
    _r(ctx);
  }

  drawToyCard(ctx, x, y, w, h, { fill = PAPER, border = INK, radius = 22, shadow = 6 } = {}) {
    _sv(ctx);
    _bx(ctx, x + 2, y + shadow + 2, w, h, radius, _X0);
    _bx(ctx, x, y + shadow, w, h, radius, border);
    _bx(ctx, x, y, w, h, radius, fill);
    _bx(ctx, x + 8, y + 2.5, w - 16, 2.5, 2, 'rgba(255,255,255,0.52)');
    _ss(ctx,border); _lw(ctx,2.4);
    rrect(ctx, x, y, w, h, radius); _s0(ctx);
    _r(ctx);
  }

  /** Modern dark translucent frosted-glass HUD container (harmonizes across sunny, snow, lava & cyber biomes) */
  drawGlassPill(ctx, x, y, w, h, {
    radius = 20, fill = _R0, border = _X10, borderW = 1.8,
  } = {}) {
    _sv(ctx);
    _bx(ctx, x + 1, y + 3, w, h, radius, 'rgba(2, 6, 23, 0.28)');
    _bx(ctx, x, y, w, h, radius, fill);
    _bx(ctx, x + 8, y + 2, w - 16, 2, 1, 'rgba(255,255,255,0.20)');
    _ss(ctx,border); _lw(ctx,borderW);
    rrect(ctx, x, y, w, h, radius); _s0(ctx);
    _r(ctx);
  }

  drawCircleBtn(ctx, id, cx, cy, r, icon, {
    fill = WHITE, iconColor = INK, label = '', sub = '', glass = false, border = null,
  } = {}) {
    _sv(ctx);
    if (glass) {
      _fs(ctx,'rgba(2, 6, 23, 0.30)');
      _bp(ctx); _ar(ctx,cx, cy + 3, r, 0, _PI * 2); _f0(ctx);
      _fs(ctx,fill === WHITE ? _R0 : fill);
      _bp(ctx); _ar(ctx,cx, cy, r, 0, _PI * 2); _f0(ctx);
      _fs(ctx,_X11);
      _bp(ctx); ctx.ellipse(cx, cy - r * 0.44, r * 0.54, r * 0.20, 0, 0, _PI * 2); _f0(ctx);
      _ss(ctx,border || _X2); _lw(ctx,2);
      _bp(ctx); _ar(ctx,cx, cy, r, 0, _PI * 2); _s0(ctx);
      const fg = fill === WHITE ? WHITE : iconColor;
      if (label) {
        _tx(ctx,label,cx,cy + r * 0.30,fg,`900 ${_rd(r * 0.82)}px ${FONT}`,'center');
      } else if (icon) {
        _di(ctx, icon, cx, cy, r * 0.88, fg);
      }
    } else {
      _fs(ctx,'rgba(15, 23, 42, 0.18)');
      _bp(ctx); _ar(ctx,cx + 1, cy + 5, r, 0, _PI * 2); _f0(ctx);
      _fs(ctx,INK);
      _bp(ctx); _ar(ctx,cx, cy + 3.5, r, 0, _PI * 2); _f0(ctx);
      _fs(ctx,fill);
      _bp(ctx); _ar(ctx,cx, cy, r, 0, _PI * 2); _f0(ctx);
      _fs(ctx,_X9);
      _bp(ctx); ctx.ellipse(cx, cy - r * 0.42, r * 0.56, r * 0.22, 0, 0, _PI * 2); _f0(ctx);
      _ss(ctx,INK); _lw(ctx,2.4);
      _bp(ctx); _ar(ctx,cx, cy, r, 0, _PI * 2); _s0(ctx);

      if (label) {
        _tx(ctx,label,cx,cy + r * 0.30,iconColor,`900 ${_rd(r * 0.82)}px ${FONT}`,'center');
      } else if (icon) {
        _di(ctx, icon, cx, cy, r * 0.88, iconColor);
      }
      if (sub) {
        _fn(ctx,F(9.5,1));
        const sw = _mx(40, _ce(_mt2(ctx,sub).width + 12));
        _bx(ctx, cx - sw / 2, cy + r - 5, sw, 16, 7, INK);
        _tx(ctx, sub, cx, cy + r + 6.5, WHITE, 0, _AC);
      }
    }
    _r(ctx);
    this._ab(id, cx - r - 4, cy - r - 4, (r + 4) * 2, (r + 4) * 2);
  }

  drawTicket(ctx, x, y, w, h, label, key = '', enabled = true, building = false) {
    ctx.save();
    const radius = 7;
    function outline(dy) {
      const top = y + dy;
      const mid = top + h / 2;
      ctx.beginPath();
      ctx.moveTo(x + radius, top);
      ctx.lineTo(x + w - radius, top);
      ctx.lineTo(x + w, top + radius);
      ctx.arc(x + w, mid, radius, -Math.PI / 2, Math.PI / 2, true);
      ctx.lineTo(x + w, top + h - radius);
      ctx.lineTo(x + w - radius, top + h);
      ctx.lineTo(x + radius, top + h);
      ctx.lineTo(x, top + h - radius);
      ctx.arc(x, mid, radius, Math.PI / 2, -Math.PI / 2, true);
      ctx.lineTo(x, top + radius);
      ctx.closePath();
    }
    outline(5);
    ctx.fillStyle = INK;
    ctx.fill();
    outline(0);
    ctx.fillStyle = enabled ? (building ? PAPER : AMBER) : '#c9c7b6';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = enabled ? '#96641f' : '#77786c';
    ctx.lineWidth = 1.5;
    for (const inset of [13, w - 13]) {
      ctx.beginPath();
      ctx.moveTo(x + inset, y + 8);
      ctx.lineTo(x + inset, y + h - 8);
      ctx.stroke();
    }
    let labelSize = h > 65 ? 33 : 23;
    ctx.font = F(labelSize);
    while (ctx.measureText(label).width > w - 42 && labelSize > 14) ctx.font = F(--labelSize);
    _tx(ctx, label, x + w / 2, y + h / 2 + (key ? 2 : 10), INK, ctx.font, _AC);
    if (key) _tx(ctx, key, x + w / 2, y + h - 12, INK, F(building ? 17 : 14, 1), _AC);
    ctx.restore();
  }

  drawTool(ctx, id, right, y, w, h, label, icon) {
    const x = right - w;
    this.drawToyBtn(ctx, x, y, w, h, { fill: PAPER, radius: 9, shadow: 3 });
    if (icon) drawIcon(ctx, icon, x + 19, y + h / 2, 22, PETROL);
    _tx(ctx, label, x + (w + (icon ? 21 : 0)) / 2, y + h / 2 + 6, INK, F(17), _AC);
    this.addBox(id, x, y, w, h);
    return x - 9;
  }

  drawBackdrop(ctx, leftV, rightV) {
    _fs(ctx,_X3);
    _fr(ctx, leftV - 40, this.visibleTop - 20, rightV - leftV + 80, this.visibleBottom - this.visibleTop + 40);
  }

  draw(ctx, state) {
    this.hitboxes.length = 0;
    const {
      world, uiMode, modal, muted, bgmMuted = false, progress,
      leftV = 0, rightV = VW, isTouch = false,
      duckHeld = false, perkChoices = [], perkRerolled = false,
      resultMeta = {},
    } = state;

    this.visibleTop = state.topV ?? 0;
    this.visibleBottom = state.bottomV ?? VH;
    const maxPanelScale = modal === 'result' ? 1.25 : 1.30;
    this.panelScale = modal ? Math.max(1, Math.min(maxPanelScale, 0.85 / (state.viewScale || 1), (rightV - leftV - 24) / 716)) : 1;
    this.drawnWorld = world;
    this.drawnMode = uiMode;
    this.drawnModal = modal;
    this.drawnPhase = world.phase;
    if (!modal && uiMode === 'title') {
      this.drawTitle(ctx, world, progress, muted, leftV, rightV, isTouch);
    } else if (!modal) {
      this.drawPlayHUD(ctx, world, progress, muted, bgmMuted, leftV, rightV, isTouch, duckHeld);
    }

    if (this.panelScale > 1) {
      ctx.save();
      ctx.translate(VW / 2, VH / 2);
      ctx.scale(this.panelScale, this.panelScale);
      ctx.translate(-VW / 2, -VH / 2);
    }
    if (modal === 'stations') this.drawStationsModal(ctx, world, progress, leftV, rightV);
    else if (modal === 'score_guide') this.drawScoreGuide(ctx, world, progress, leftV, rightV);
    else if (modal === 'garage') this.drawGarageModal(ctx, progress, leftV, rightV);
    else if (modal === 'synergies' && world.level.isEndless) this.drawSynergiesModal(ctx, progress, leftV, rightV);
    else if (modal === 'result') this.drawResultModal(ctx, world, progress, resultMeta, leftV, rightV);
    else if (modal === 'perks') this.drawPerksModal(ctx, world, perkChoices, perkRerolled, leftV, rightV);
    else if (modal === 'pause') this.drawPauseModal(ctx, muted, bgmMuted, leftV, rightV, world);
    if (this.panelScale > 1) ctx.restore();

    if (this.toast && !(modal === 'result' && this.resultPage === 'summary') && (modal || world.phase !== 'running' || !(world.tunnelAlert || world.terminalBrakeActive || world.passingAlert || world.activeWind))) {
      const a = _mn(1, this.toast.life / 0.25);
      _sv(ctx);
      _ga(ctx,a);
      _fn(ctx,F(14));
      const tw = _mx(150, _mt2(ctx,this.toast.text).width + 36);
      const tx = (VW - tw) / 2;
      const ty = 98;
      this._gp(ctx, tx, ty, tw, 36, { fill: _X8, border: _C1, radius: 18, borderW: 2 });
      _tx(ctx, this.toast.text, VW / 2, ty + 22.5, _C4, 0, _AC);
      _r(ctx);
    }
  }

  drawTitle(ctx, world, progress, muted, leftV, rightV, isTouch) {
    const left = leftV + 20;
    let right = rightV - 20;
    this.drawToyCard(ctx, left, 16, 106, 48, { fill: PAPER, radius: 9, shadow: 3 });
    drawCoinGlyph(ctx, left + 24, 40, 12);
    _tx(ctx, String(progress.data.tickets), left + 47, 47, INK, F(23, 1), _AL);
    right = this.drawTool(ctx, 'mute', right, 16, 66, 52, muted ? '×' : '♪');
    right = this.drawTool(ctx, 'open_garage', right, 16, 126, 52, L('GARAGE', '车库'), 'wrench');
    right = this.drawTool(ctx, 'open_stations', right, 16, 94, 52, L('MAP', '站点'), 'train');
    this.drawTool(ctx, 'toggle_lang', right, 16, 66, 52, isZh() ? '中' : 'EN');

    const x = VW / 2;
    this.drawToyCard(ctx, x - 173, 79, 346, 119, { fill: PETROL, radius: 12, shadow: 5 });
    _bx(ctx, x - 165, 87, 330, 103, 8, null, '#d3af70', 2);
    _tx(ctx, 'OVERLOAD', x, 137, PAPER, F(51), _AC);
    _tx(ctx, isZh() ? '满载特快' : 'EXPRESS', x, 178, AMBER, F(37), _AC);
    const y = VH - 148;
    this.drawTicket(ctx, x - 145, y, 290, 86, L('▶  PLAY', '▶  出发'), isTouch ? '' : L('SPACE', '空格'));
    this.addBox('play_now', x - 145, y, 290, 86);
  }

  // Keep the roof clear between the station instruments and the boarding dock.
  drawPlayHUD(ctx, world, progress, muted, bgmMuted, leftV, rightV, isTouch, duckHeld) {
    const lv = world.level;
    const lx = leftV + 16;
    const rx = rightV - 16;

    const compact = rx - lx < 900;
    const headerY = compact ? Math.min(0, this.visibleTop + 8) : 0;
    ctx.save();
    ctx.translate(0, headerY);
    const inTransit = world.phase === _S0 || world.phase === 'arrived';
    const alive = world.onBoardCount();
    const count = inTransit ? alive + '/' + (world.departCount || alive) : String(world.remainingBudget());
    const scored = world.stationScore();
    const score = world.phase === 'arrived' ? world.finalScore : scored.total;
    const targets = lv.targets || [];
    const next = targets.findIndex(goal => score < goal);
    const goal = next < 0 ? 'SS' : ['B', 'A', 'S', 'SS'][next] + ' ' + targets[next];
    const w = 158, gap = 8;
    this.drawToyCard(ctx, lx, 14, w, 58, { fill: PAPER, radius: 9, shadow: 3 });
    if (inTransit) drawCrewGlyph(ctx, lx + 20, 42, 14, PETROL);
    else drawIcon(ctx, 'ticket', lx + 20, 42, 21, PETROL);
    _tx(ctx, inTransit ? L('CREW', '乘客') : L('BUDGET', '预算'), lx + 41, 37, PETROL, F(19), _AL);
    _tx(ctx, count, lx + 41, 60, INK, F(24, 1), _AL);
    const statX = lx + w + gap;
    this.drawToyCard(ctx, statX, 14, w, 58, { fill: PAPER, radius: 9, shadow: 3 });
    drawIcon(ctx, 'star', statX + 20, 42, 24, '#a15c0f');
    _tx(ctx, L('SCORE', '得分'), statX + 41, 37, PETROL, F(19), _AL);
    _tx(ctx, String(score), statX + 41, 60, INK, F(24, 1), _AL);
    _tx(ctx, goal, statX + w - 10, 57, PETROL, F(16, 1), _AR);

    if (world.phase === _S0) {
      const held = world.carriedTowerCoins();
      const banked = world.bankedTowerCoins();
      _bx(ctx, lx, 81, 218, 28, 6, INK);
      _tx(ctx, L('BANKED ' + banked + '   HELD ' + held, '已存 ' + banked + '  随身 ' + held), lx + 109, 102, held ? AMBER : PAPER, F(18), _AC);
    } else if (world.isBoardingPhase() && world.people.some(p => !p.fallen && p.grips.some(g => g.kind === 'shoulder'))) {
      _bx(ctx, lx, 81, 309, 28, 6, '#633d2d');
      _tx(ctx, L('ROW 3+ · HITS SPILL GOLD', '第 3 排起 · 撞桥会掉金币'), lx + 154, 102, PAPER, F(18), _AC);
    }

    // 2) Top-center: Frosted Route Progress Strip
    const midW = compact ? 244 : 294;
    const midX = (VW - midW) / 2;
    ctx.save();
    if (compact) ctx.translate(0, 73);
    this._gp(ctx, midX, 18, midW, 43, { radius: 15, fill: INK, border: '#a99b7f' });
    const trX0 = midX + 22;
    const trX1 = midX + midW - 22;
    const trY = 40;
    const trW = trX1 - trX0;
    const prog = world.phase === _S1 ? 0 : _mx(0, _mn(1, world.trainX / lv.distance));

    _ss(ctx,'#c5bca6'); _lw(ctx,5); ctx.lineCap = _RD;
    _bp(ctx); _mt(ctx,trX0, trY); _lt(ctx,trX1, trY); _s0(ctx);
    if (prog > 0) {
      _ss(ctx,AMBER);
      _bp(ctx); _mt(ctx,trX0, trY); _lt(ctx,trX0 + trW * prog, trY); _s0(ctx);
    }
    for (const tun of (lv.tunnels || [])) {
      const tx = trX0 + trW * _mn(0.94, tun.x / lv.distance);
      _bx(ctx, tx - 5.5, trY - 9, 11, 18, 4, tun.walkableDeck ? _C1 : _C0, WHITE, 1.4);
    }
    for (const wd of (lv.winds || [])) {
      const wx = trX0 + trW * _mn(0.92, (wd.x + wd.len * 0.5) / lv.distance);
      _fs(ctx,_C2);
      _bp(ctx); _ar(ctx,wx, trY, 5.5, 0, _PI * 2); _f0(ctx);
      _st(ctx, WHITE, 1.4);
    }
    for (const rp of (lv.ramps || [])) {
      const rpx = trX0 + trW * _mn(0.94, rp.x / lv.distance);
      _fs(ctx,'#4ADE80');
      _bp(ctx); _mt(ctx,rpx, trY - 7); _lt(ctx,rpx - 5.5, trY + 4); _lt(ctx,rpx + 5.5, trY + 4); _cp(ctx); _f0(ctx);
    }
    for (const ms of (lv.midStops || [])) {
      const mx = trX0 + trW * _mn(0.92, ms.x / lv.distance);
      _fs(ctx,ms.boarding ? _C14 : _C6);
      _ss(ctx,ms.boarding ? _C4 : WHITE);
      _lw(ctx,1.5);
      _bp(ctx);
      _mt(ctx,mx, trY - 7); _lt(ctx,mx + 6, trY); _lt(ctx,mx, trY + 7); _lt(ctx,mx - 6, trY);
      _cp(ctx); _f0(ctx); _s0(ctx);
    }
    for (const r of (world.skyRings || [])) {
      if (r.collected) continue;
      const rxDot = trX0 + trW * _mn(0.94, r.x / lv.distance);
      _fs(ctx,_C1);
      _bp(ctx); _ar(ctx,rxDot, trY - 9, 3, 0, _PI * 2); _f0(ctx);
    }
    _fs(ctx,_C6);
    _bp(ctx); _ar(ctx,trX1, trY, 6.5, 0, _PI * 2); _f0(ctx);
    _st(ctx, WHITE, 1.6);
    const curX = trX0 + trW * prog;
    _fs(ctx,_C1); _ss(ctx,INK); _lw(ctx,2);
    rrect(ctx, curX - 8.5, trY - 5.5, 17, 11, 5); _f0(ctx); _s0(ctx);

    if (world.isBoardingPhase()) {
      const high = lv.referenceScore ?? (alive ? world.lineupHighEstimate() : 0);
      const forecast = lv.referenceScore ? L('HIGH ≈', '高分参考 ≈') : L('LINEUP ≈', '阵容预估 ≈');
      _tx(ctx, 'SS ' + lv.targets[3] + '   ' + (high ? forecast + high : L('Board to estimate', '上客后预估')) + '  ·  ' + scored.routeMax + L(' COINS ⓘ', ' 枚币 ⓘ'), VW / 2, 85, INK, F(17), _AC);
      this.addBox('score_guide', midX - 8, (compact ? 73 : 0) + 62, midW + 16, 38);
    }
    ctx.restore();

    let right = rx;
    if (world.phase !== 'arrived') {
      const h = isTouch ? 82 : 54;
      right = this.drawTool(ctx, 'pause', right, 14, isTouch ? 86 : 58, h, 'Ⅱ');
      if (!inTransit) {
        if (!compact) right = this.drawTool(ctx, 'open_garage', right, 14, isTouch ? 134 : 116, h, L('GARAGE', '车库'), 'wrench');
        if (!isTouch && !compact) {
          right = this.drawTool(ctx, 'open_stations', right, 14, 96, h, L('MAP', '地图'), 'train');
        }
        if (world.level.isEndless) this.drawTool(ctx, 'open_synergies', right, 14, 145, h, L('COMBO BOOK', '羁绊图鉴'));
        else if (compact) this.drawTool(ctx, 'open_garage', right, 14, 140, h, L('GARAGE', '车库'), 'wrench');
        else this.drawTool(ctx, 'toggle_lang', right, 14, isTouch ? 86 : 58, h, isZh() ? '中' : 'EN');
      }
    }

    // 4) Running Action Warning Cue + golden timing bar (teaches players WHEN to Duck / Jump!)
    if (world.phase === _S0) {
      let cue = null;
      if (typeof world.hasCliffhanger === 'function' && world.hasCliffhanger()) {
        cue = { text: isTouch ? L('▲ TAP JUMP — PULL UP!', '▲ 点起跳极限拉回!') : L('▲ PRESS [W] — SAVE CREW!', '▲ 按 [W] 极限拉回队友!'), fill: '#DC2626', fg: WHITE };
      } else if (world.tunnelAlert && world.tunnelAlert.dist < 420 && world.tunnelAlert.dist > -60) {
        const prox = _mx(0, _mn(1, 1 - world.tunnelAlert.dist / 420));
        const actNow = world.tunnelAlert.dist <= 185;
        cue = world.tunnelAlert.walkableDeck
          ? {
              text: actNow ? L('▲ JUMP NOW!', '▲ 立刻起跳!') : (isTouch ? L('▲ TAP JUMP!', '▲ 点击起跳!') : L('▲ PRESS [W] TO JUMP!', '▲ 按 [W] 跳上天桥!')),
              fill: PETROL, fg: PAPER, prox,
            }
          : {
              text: actNow ? L('▼ DUCK NOW!', '▼ 立刻缩头!') : (isTouch ? L('▼ HOLD DUCK!', '▼ 按住缩头!') : L('▼ HOLD [S] TO DUCK!', '▼ 按住 [S] 缩头避障!')),
              fill: '#a6392a', fg: PAPER, prox,
            };
      } else if (world.tunnelAlert?.dist <= -60 && !world.tunnelAlert.walkableDeck) {
        cue = { text: L('▼ STAY LOW!', '▼ 继续缩头！'), fill: '#a6392a', fg: PAPER };
      } else if (world.mail?.state === 'waiting' && world.level.mailX - world.trainX < 500 && world.level.mailX - world.trainX > -95) {
        cue = { text: world.crouching ? L('RELEASE DUCK FOR MAIL', '松开缩头，接邮袋') : L('STAND TALL FOR MAIL', '站高接邮袋'), fill: '#a6392a', fg: PAPER };
      } else if (world.passingAlert) {
        cue = { text: isTouch ? L('⚡ EXPRESS PASSING · DUCK!', '⚡ 对向高铁会车 · 缩头!') : L('⚡ EXPRESS PASSING · HOLD [S]!', '⚡ 对向高铁会车 · 按住 [S]!'), fill: '#DC2626', fg: WHITE };
      } else if (world.terminalBrakeActive || (world.braking && world.speed > 140)) {
        cue = { text: isTouch ? L('▼ HOLD DUCK — BRAKE!', '▼ 急刹·按住缩头!') : L('▼ HOLD [S] — BRAKE!', '▼ 终点急刹·按住 [S]!'), fill: _C5, fg: INK };
      } else if (world.activeWind) {
        cue = { text: isTouch ? L('▼ HOLD DUCK — WIND!', '▼ 强风·按住缩头!') : L('▼ HOLD [S] — WIND!', '▼ 迎面狂风·按住 [S]!'), fill: _C14, fg: WHITE };
      }
      if (cue) {
        const pulse = 1 + 0.04 * _sn((world.time || 0) * 14);
        _sv(ctx);
        _tr(ctx,VW / 2, compact ? 168 : 99);
        _sc(ctx,pulse, pulse);
        _fn(ctx,F(22));
        const cw = _mt2(ctx,cue.text).width + 44;
        const ch = cue.prox !== undefined ? 46 : 40;
        this._tc(ctx, -cw / 2, -20, cw, ch, { fill: cue.fill, radius: 20, shadow: 4 });
        _tx(ctx, cue.text, 0, 5, cue.fg, 0, _AC);
        if (cue.prox !== undefined) {
          const bw = cw - 34;
          _bx(ctx, -bw / 2, 13, bw, 6, 3, 'rgba(15, 23, 42, 0.38)');
          _fs(ctx,_C1);
          rrect(ctx, -bw / 2, 13, _mx(8, _rd(bw * cue.prox)), 6, 3); _f0(ctx);
        }
        _r(ctx);
      }
    }

    ctx.restore();
    if (headerY) for (const box of this.hitboxes) box.y += headerY;

    if (world.isBoardingPhase()) {
      if (world.phase === 'waystation') {
        const n = _mx(5, (world.activeWaystation?.resupplyBudget || 4) + 1);
        _bx(ctx, VW / 2 - 160, 101, 320, 34, 9, PETROL);
        _tx(ctx, L('STOP  +' + n + ' BUDGET · BOARD OR GO', '补给 +' + n + ' 预算 · 可补员或发车'), VW / 2, 124, PAPER, F(17), _AC);
      }
      if (world.phase === 'loading') this.drawPlatformUpgrade(ctx, world, progress, rx);
      this.drawLoadingDock(ctx, world, lx, rx, isTouch, score);
    } else if (world.phase === _S0) {
      this.drawRunningControls(ctx, world, lx, rx, isTouch, duckHeld);
    }
  }

  drawPlatformUpgrade(ctx, world, progress, right) {
    const offer = progress.getNextGoalSummary();
    if (!offer || world.grabbedPerson) return;
    const { cost: price, canAfford: ready, missingStation } = offer;
    const stretch = offer.kind === 'stretch', next = progress.getNextTrainTier();
    const w = 214, h = 92, x = Math.min(right - w, 660 + (world.trainTierObj?.effectiveHalfW || 160)), y = 367;
    _bx(ctx, x + 32, y + h - 4, 9, 29, 2, '#66553f');
    _bx(ctx, x + w - 41, y + h - 4, 9, 29, 2, '#66553f');
    this.drawToyCard(ctx, x, y, w, h, { fill: ready ? AMBER : PAPER, border: INK, radius: 9, shadow: 4 });
    _di(ctx, 'wrench', x + 22, y + 24, 18, INK);
    _tx(ctx, stretch ? L('LONGER ROOF', '加长车顶') : trTierName(next), x + 40, y + 30, INK, F(20), _AL);
    _tx(ctx, stretch ? L('+36 px · +1 budget', '+36 像素 · +1 预算') : L(next.deckSlots + ' card slots', next.deckSlots + ' 个卡槽'), x + 15, y + 53, PETROL, F(17), _AL);
    drawCoinGlyph(ctx, x + 23, y + 75, 10);
    _tx(ctx, missingStation ? L(price + ' · S at ' + missingStation, price + ' 金币 · 第' + missingStation + '站 S') : ready ? L(price + ' · Upgrade', price + ' 金币 · 升级') : L(price + ' · Need ' + offer.missing, price + ' 金币 · 差 ' + offer.missing), x + 40, y + 81, PETROL, F(18), _AL);
    this.addBox(ready ? (stretch ? 'buy_train_stretch' : 'buy_train_tier') : 'upgrade_savings', x, y, w, h, { price, missingStation, through: offer.through });
  }

  drawLoadingDock(ctx, world, lx, rx, isTouch, score) {
    const cards = world.runCards?.length ? world.runCards : (world.level.unlockedTypes || ['thin']).map(typeId => ({
      cardId: typeId, typeId, cost: world.unitCost(typeId), stock: world.getStock(typeId),
    }));
    const compact = rx - lx < 900;
    const h = 98;
    const gap = 10;
    const cols = compact ? (cards.length > 4 ? 3 : 2) : cards.length;
    const rows = Math.ceil(cards.length / cols);
    const goW = compact ? 250 : 178;
    const undoW = compact ? 128 : 90;
    const goX = rx - goW;
    const undoX = goX - gap - undoW;
    const cardArea = (compact ? rx : undoX - gap * 2) - lx;
    const spacePerCard = (cardArea - (cols - 1) * gap) / cols;
    const cardW = !compact && cards.length <= 2 ? Math.min(246, spacePerCard) : spacePerCard;
    const actionH = compact ? 82 : h;
    const y = compact ? Math.max(VH - 114, this.visibleBottom - 14 - actionH - rows * (h + gap)) : VH - 114;
    const actionY = compact ? y + rows * (h + gap) : y;
    const budget = world.remainingBudget();
    const canLeave = !world.grabbedPerson && (world.onBoardCount() > 0 || world.phase === 'waystation');

    _bx(ctx, lx - 16, y - 11, rx - lx + 32, actionY + actionH - y + 30, 2, INK);
    _bx(ctx, lx - 16, y - 11, rx - lx + 32, 4, 1, '#bb9f6c');
    for (let i = 0; i < cards.length; i++) {
      const slot = cards[i];
      const card = SQUAD_CARDS[slot.cardId];
      const available = slot.stock > 0 && budget >= slot.cost;
      const selected = available && world.activeSlotIdx === i;
      const x = lx + (i % cols) * (cardW + gap);
      const top = y + Math.floor(i / cols) * (h + gap);
      const fill = selected ? PAPER : available ? PETROL : '#35434b';
      const fg = selected ? INK : available ? PAPER : '#c4c5bb';
      this.drawToyCard(ctx, x, top, cardW, h, { fill, border: selected ? AMBER : '#648582', radius: 11, shadow: 3 });
      const portraitX = x + cardW * 0.36;
      drawPortrait(ctx, slot.typeId, portraitX, top + 42, 1.65);
      const valueX = x + cardW * 0.66;
      drawIcon(ctx, 'ticket', valueX, top + 22, 16, fg);
      _tx(ctx, String(slot.cost), valueX + 13, top + 29, fg, F(20, 1), _AL);
      _tx(ctx, '×' + slot.stock, valueX - 6, top + 56, fg, F(21, 1), _AL);
      if (!isTouch) {
        _bx(ctx, x + 6, top + 6, 20, 21, 5, selected ? AMBER : PAPER);
        _tx(ctx, String(i + 1), x + 16, top + 22, INK, F(16, 1), _AC);
      }
      // Scene-aware role specialty badge (highlights characters that counter this station's hazards!)
      const lv = world.level || {};
      let roleTag = null;
      if (slot.typeId === 'fat') {
        if ((lv.winds || []).length) roleTag = { txt: L('★ WIND +5', '★ 挡风+5'), hot: true };
        else if (lv.icyRoof) roleTag = { txt: L('★ ICE +5', '★ 防滑+5'), hot: true };
        else roleTag = { txt: L('BASE +5', '稳座+5'), hot: false };
      } else if (slot.typeId === 'thin') {
        const hasSky = Boolean((lv.tunnels || []).some(t => t.walkableDeck) || (lv.ramps || []).length);
        roleTag = hasSky ? { txt: L('★ JUMP +5', '★ 天桥+5'), hot: true } : { txt: L('STACK', '叠塔'), hot: false };
      } else if (slot.typeId === 'acrobat') {
        const hasRoad = (world.hitchhikers || []).some(h => h.roadside);
        roleTag = hasRoad ? { txt: L('★ SCOOP +6', '★ 捞客+6'), hot: true } : { txt: L('SAVE', '捞人'), hot: false };
      } else if (slot.typeId === 'vip') {
        roleTag = lv.royalBonus ? { txt: L('★ ×1.5 +5', '★ 皇室×1.5'), hot: true } : { txt: L('×1.5 PTS', '1.5倍分'), hot: Boolean((lv.maxWeight || 0) >= 17) };
      }
      if (roleTag && cardW >= 120) {
        _fn(ctx, F(11));
        const tw = _mn(cardW - 36, _ce(_mt2(ctx, roleTag.txt).width + 10));
        _bx(ctx, x + cardW - tw - 6, top + 5, tw, 17, 5, roleTag.hot ? '#15803d' : (selected ? '#192b38' : '#113738'));
        _tx(ctx, roleTag.txt, x + cardW - tw / 2 - 6, top + 17, roleTag.hot ? '#fef08a' : PAPER, F(11), _AC);
      }
      if ((slot.cardLv || 1) > 1) _tx(ctx, '★' + slot.cardLv, x + 7, top + 59, selected ? INK : AMBER, F(14), _AL);
      _bx(ctx, x + 4, top + 67, cardW - 8, 27, 7, selected ? AMBER : '#113738');
      ctx.font = F(19);
      ctx.textAlign = _AC;
      ctx.fillStyle = selected ? INK : fg;
      ctx.fillText(card ? trCardName(card) : trRole(slot.typeId), x + cardW / 2, top + 87, cardW - 16);
      this.addBox('pick_loadout_slot', x, top, cardW, h, {
        slotIdx: i, cardId: slot.cardId, typeId: slot.typeId, unitCost: slot.cost,
        unaffordable: !available, outOfStock: slot.stock <= 0,
      });
    }

    const goalX = lx + cards.length * (cardW + gap);
    const goalW = lx + cardArea - goalX;
    if (goalW > 220) {
      const target = world.level.targets[0];
      const ready = score >= target;
      const lineW = Math.min(320, goalW - 40);
      _tx(ctx, world.mail ? L('RANK B · ' + target + ' PTS    MAIL +10', 'B 级 · ' + target + ' 分    邮袋 +10') : L('RANK B', 'B 级目标'), goalX + 16, y + 25, '#dcc9a0', F(17), _AL);
      const instruction = ready ? L('Ready to roll!', '达标，可以发车！') : world.mail ? L('Stack for mail +10', '叠高接邮袋 +10分') : L('Arrive with ' + target + '+ points', '到站时达到 ' + target + ' 分');
      _tx(ctx, instruction, goalX + 16, y + 58, PAPER, F(25), _AL);
      _bx(ctx, goalX + 16, y + 73, lineW, 7, 3, '#52656b');
      if (score > 0) _bx(ctx, goalX + 16, y + 73, Math.max(7, lineW * Math.min(1, score / target)), 7, 3, AMBER);
    }

    const canUndo = !world.grabbedPerson && world.undoStack.length > 0;
    this.drawToyBtn(ctx, undoX, actionY, undoW, actionH, { fill: canUndo ? PAPER : '#b7bab2', radius: 10, shadow: 4 });
    drawIcon(ctx, 'undo', undoX + undoW / 2, actionY + actionH / 2 - 10, 18, INK);
    _tx(ctx, L('UNDO', '撤回'), undoX + undoW / 2, actionY + actionH / 2 + 25, INK, F(17), _AC);
    this.addBox('undo', undoX, actionY, undoW, actionH, { disabled: !canUndo });
    const target = world.level.targets[0];
    const building = world.level.id === 's1' && canLeave && score < target && world.phase === 'loading';
    const waiting = world.stationLine.length;
    const departHint = canLeave && waiting ? L('REFUND ' + waiting + ' WAITING', '站台 ' + waiting + ' 人退费')
      : building ? L('ADD CREW · ' + score + '/' + target + ' PTS', '再上客 · ' + score + '/' + target + ' 分')
      : isTouch ? '' : L('SPACE', '空格');
    this.drawTicket(ctx, goX, actionY, goW, actionH, L('▶ GO!', '▶ 发车'), departHint, canLeave, building);
    this.addBox('depart', goX, actionY, goW, actionH, { disabled: !canLeave });

    const needsBank = !world.adBankUsed && cards.some(slot => slot.stock > 0) && !cards.some(slot => slot.stock > 0 && budget >= slot.cost);
    if (needsBank) {
      const w = 158, by = compact ? actionY : y - 58;
      const bh = compact ? actionH : 43;
      this.drawTool(ctx, 'ad_shop_bank', lx + w, by, w, bh, L('AD  +', '广告  +') + SHOP_AD_BANK_COINS, 'videoAd');
    } else if (compact) {
      this.drawTool(ctx, 'open_garage_cards', lx + 146, actionY, 146, actionH, L('DECK', '卡组'), 'wrench');
    }
  }

  drawRunningControls(ctx, world, lx, rx, isTouch, duckHeld) {
    if (world.supplyOffer()) {
      const x = VW / 2 - 103, y = Math.max(VH, this.visibleBottom) - 111;
      this.drawToyBtn(ctx, x, y, 206, 72, { fill: PAPER, radius: 12, shadow: 4 });
      _tx(ctx, L('STOP TO STACK', '停靠补员'), VW / 2, y + 32, INK, F(22), _AC);
      _tx(ctx, isTouch ? L('TAP TO STOP', '点此停车') : L('PRESS E', '按 E 停车'), VW / 2, y + 57, PETROL, F(16), _AC);
      this._ab('request_stop', x, y, 206, 72);
    }
    const lv = world.level || {};
    const hasSkyOrRamp = Boolean((lv.tunnels || []).some((t) => t.walkableDeck) || (lv.ramps || []).length);
    const hasCliff = typeof world.hasCliffhanger === 'function' && world.hasCliffhanger();
    const showJump = Boolean(lv.showJump || hasSkyOrRamp || hasCliff || lv.isEndless || lv.isDaily);
    const showDuck = Boolean(lv.showCrouch !== false);
    const stamina = _mx(0, _mn(1, world.stamina ?? 1));
    const cd = world.jumpCooldown || 0;
    const needJump = Boolean(hasCliff || (world.tunnelAlert && world.tunnelAlert.walkableDeck && world.tunnelAlert.dist < 460));
    const needDuck = Boolean((world.tunnelAlert && !world.tunnelAlert.walkableDeck && world.tunnelAlert.dist < 480) || world.activeWind || world.terminalBrakeActive);

    if (showJump) {
      const cx = lx + 68; const cy = Math.max(VH, this.visibleBottom) - 86; const r = 46;
      const pScale = (needJump && cd <= 0.02) ? 1 + 0.08 * _sn((world.time || 0) * 14) : 1;
      _sv(ctx);
      _tr(ctx,cx, cy); _sc(ctx,pScale, pScale); _tr(ctx,-cx, -cy);
      const coilReady = (world.duckCharge || 0) >= 0.95 || (world.coilWindow || 0) > 0;
      if (coilReady && cd <= 0.02) {
        _ss(ctx,_C1);
        _lw(ctx,5);
        _bp(ctx); _ar(ctx,cx, cy, r + 9, 0, _PI * 2); _s0(ctx);
      } else if (needJump && cd <= 0.02) {
        _ss(ctx,'rgba(186, 230, 253, 0.85)');
        _lw(ctx,4);
        _bp(ctx); _ar(ctx,cx, cy, r + 9, 0, _PI * 2); _s0(ctx);
      }
      if (cd > 0.02) _ga(ctx,0.68);
      this.drawCircleBtn(ctx, 'jump', cx, cy, r, null, { fill: coilReady ? PETROL : '#24686e', iconColor: WHITE, sub: coilReady ? L('COIL!', '蓄力跳!') : (isTouch ? L('TAP', '点按') : L('W / ↑', 'W / ↑')) });
      // Crisp arrow + JUMP word always visible!
      _fs(ctx,WHITE); _ss(ctx,INK); _lw(ctx,3);
      _fn(ctx,F(22)); _ta(ctx,_AC);
      _stx(ctx,'▲', cx, cy - 6); _ft(ctx,'▲', cx, cy - 6);
      _fn(ctx,F(16));
      _stx(ctx,L('JUMP', '起跳'), cx, cy + 18); _ft(ctx,L('JUMP', '起跳'), cx, cy + 18);
      _r(ctx);
    }
    if (showDuck) {
      const cx = rx - 68; const cy = Math.max(VH, this.visibleBottom) - 86; const r = 46;
      const pScale = needDuck && !duckHeld ? 1 + 0.08 * _sn((world.time || 0) * 14) : 1;
      _sv(ctx);
      _tr(ctx,cx, cy); _sc(ctx,pScale, pScale); _tr(ctx,-cx, -cy);
      if (needDuck && !duckHeld) {
        _ss(ctx,'rgba(254, 240, 138, 0.90)');
        _lw(ctx,4);
        _bp(ctx); _ar(ctx,cx, cy, r + 13, 0, _PI * 2); _s0(ctx);
      }
      // Draw radial stamina ring first so the HOLD S badge sits cleanly on top
      _ss(ctx,stamina > 0.3 ? _C3 : _C6);
      _lw(ctx,6); ctx.lineCap = _RD;
      _bp(ctx);
      _ar(ctx,cx, cy, r + 7, -_PI / 2, -_PI / 2 + _PI * 2 * stamina);
      _s0(ctx);
      this.drawCircleBtn(ctx, 'crouch', cx, cy, r, null, { fill: duckHeld ? '#e38d29' : AMBER, iconColor: INK, sub: isTouch ? L('HOLD', '按住') : L('HOLD S', '按住 S') });
      const box = this.hitboxes[this.hitboxes.length - 1];
      if (box) box.hold = true;
      // Crisp arrow + DUCK word always visible!
      _tx(ctx, '▼', cx, cy - 6, INK, F(22), _AC);
      _fn(ctx,F(16));
      _ft(ctx, duckHeld ? L('DUCKING', '已缩头') : L('DUCK', '缩头'), cx, cy + 18);
      _r(ctx);
    }
  }

  setResultPage(page) {
    this.resultPage = page;
    this.resultFocus = -1;
    this.hitboxes.length = 0;
  }

  moveResultFocus(direction) {
    if (!this.hitboxes.length) return;
    const current = this.resultFocus < 0 ? this.hitboxes.findIndex(box => box.primary) : this.resultFocus;
    this.resultFocus = (current + direction + this.hitboxes.length) % this.hitboxes.length;
  }

  resultAction(ctx, id, label, x, y, w, h, style = 'link', extra = {}) {
    if (style === 'ticket') {
      this.drawTicket(ctx, x, y, w, h, label);
    } else {
      if (style === 'outline') _bx(ctx, x + 2, y + 5, w - 4, h - 10, 9, '#fbf5e6', '#a2afa2', 1.5);
      const maxWidth = w - 16;
      let size = style === 'outline' ? 19 : 21;
      ctx.font = F(size);
      while (ctx.measureText(label).width > maxWidth && size > 15) ctx.font = F(--size);
      _tx(ctx, label, x + w / 2, y + h / 2 + size * .32, style === 'back' ? PAPER : PETROL, ctx.font, _AC);
    }
    this.addBox(id, x, y, w, h, extra);
  }


  resultPaper(ctx, x, y, w, h, band, seam, color = PETROL) {
    const outline = (dy) => {
      const top = y + dy, bottom = top + h, left = x, right = x + w;
      const corner = 15, notch = 9;
      ctx.beginPath();
      ctx.moveTo(left + corner, top);
      ctx.arcTo(right, top, right, top + corner, corner);
      ctx.lineTo(right, top + seam - notch);
      ctx.arc(right, top + seam, notch, -Math.PI / 2, Math.PI / 2, true);
      ctx.arcTo(right, bottom, right - corner, bottom, corner);
      ctx.arcTo(left, bottom, left, bottom - corner, corner);
      ctx.lineTo(left, top + seam + notch);
      ctx.arc(left, top + seam, notch, Math.PI / 2, -Math.PI / 2, true);
      ctx.arcTo(left, top, left + corner, top, corner);
      ctx.closePath();
    };
    ctx.save();
    outline(5); _fi(ctx, INK);
    outline(0); _fi(ctx, PAPER);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, band);
    ctx.fillStyle = '#dab879';
    ctx.fillRect(x, y + band - 2, w, 2);
    ctx.restore();
    _st(ctx, INK, 2.5);
    ctx.restore();
  }

  resultSeam(ctx, x, y, width) {
    ctx.save();
    ctx.strokeStyle = '#a9aa94';
    ctx.lineWidth = 1.7;
    ctx.setLineDash([5, 7]);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + width, y); ctx.stroke();
    ctx.restore();
  }

  drawResultModal(ctx, world, progress, meta, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const rank = world.rankOf(world.finalScore);
    const passed = rank.idx >= 1;

    const level = world.level;
    let next = { id: 'next_level', label: L('NEXT STATION', '下一站') };
    if (!passed) next = { id: level.isEndless ? 'start_endless' : 'retry', label: L('RETRY', '重试') };
    else if (level.isDaily) next = { id: 'open_stations', label: L('STATION MAP', '返回地图') };
    else if (level.isEndless) next = { id: 'endless_next_wave', label: L('NEXT WAVE', '下一波') };
    else if (level.id === LEVELS[LEVELS.length - 1].id) next = { id: 'start_endless', label: L('PLAY ENDLESS', '挑战无尽') };

    if (this.resultPage === 'details') this.drawResultDetails(ctx, world, progress, meta, passed);

    else this.drawArrivalTicket(ctx, world, progress, meta, rank, passed, next);

    const focus = this.hitboxes[this.resultFocus];
    if (focus) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      _bx(ctx, focus.x + 3, focus.y + 3, focus.w - 6, focus.h - 6, 9, null, '#a4591c', 4);
      ctx.restore();
    }
  }

  drawArrivalTicket(ctx, world, progress, meta, rank, passed, next) {
    const sheet = world.scoreReceipt || world.stationScore();
    const activeLayers = sheet.layers
      .map((count, i) => ({ n: i + 1, count }))
      .filter(row => row.count > 0);
    const displayRows = activeLayers.length ? activeLayers : [{ n: 1, count: 0 }];
    const pages = Math.ceil(displayRows.length / 6);
    const autoPage = Math.floor(Math.max(0, this.resultAge - 0.16) / 0.72);
    const page = this.layerPage == null ? Math.min(pages - 1, autoPage) : this.layerPage % pages;
    const counts = displayRows.slice(page * 6, page * 6 + 6);
    const extra = (sheet.roleBonus || 0) + sheet.mail + (sheet.hitchhiker || 0) + (sheet.skill || 0) + sheet.combo;
    const coinY = 104 + Math.min(displayRows.length, 6) * 25;
    const totalY = coinY + (extra ? 60 : 36);
    const gradeY = totalY + 42, awardY = gradeY + 18, mainY = awardY + 42;
    const w = 704, h = mainY + 120, x = (VW - w) / 2;
    const y = (VH - h) / 2 + 18 * Math.max(0, 1 - this.resultAge / 0.18) ** 2;
    const left = x + 31, right = x + w - 34;
    this.resultPaper(ctx, x, y, w, h, 49, totalY - 22, passed ? PETROL : '#784335');
    const station = world.level.isDaily ? L('DAILY EXPRESS', '每日快车') : world.level.isEndless
      ? L('ENDLESS ', '无尽 ') + world.level.wave : String(world.level.index).padStart(2, '0') + ' / ' + trStationTitle(world.level);
    _tx(ctx, passed ? station : L('TRY AGAIN!', '再试一次'), left, y + 34, PAPER, F(25), _AL);
    const earned = meta.earnedTickets || 0;
    _tx(ctx, L('GOLD +', '金币 +') + earned, right, y + 33, '#ffdc86', F(21), _AR);
    _tx(ctx, L('BOARDING LAYER', '发车层数'), left, y + 78, PETROL, F(17), _AL);
    _tx(ctx, L('RIDERS HOME × UNIT', '到站人数 × 单人分'), x + 332, y + 78, PETROL, F(17), _AC);
    _tx(ctx, L('POINTS', '得分'), right, y + 78, PETROL, F(17), _AR);
    const reveal = (at, draw) => {
      const k = Math.min(1, (this.resultAge - at) / 0.14);
      if (k <= 0) return;
      ctx.save();
      ctx.globalAlpha = (ctx.globalAlpha ?? 1) * k;
      ctx.translate(0, 7 * (1 - k) * (1 - k));
      draw(k);
      ctx.restore();
    };
    counts.forEach(({ n, count }, i) => {
      const rowY = y + 104 + i * 25, ink = count ? INK : '#63716c';
      reveal(0.16 + i * 0.10, () => {
        if (i % 2 === 0) _bx(ctx, x + 22, rowY - 19, w - 44, 24, 3, '#e9eadc');
        _tx(ctx, L('Layer ' + n, '第 ' + n + ' 层'), left, rowY, ink, F(20), _AL);
        _tx(ctx, count + ' × ' + layerPoints(n), x + 332, rowY, ink, F(20), _AC);
        _tx(ctx, '+' + count * layerPoints(n), right, rowY, ink, F(21), _AR);
      });
    });
    const coinsAt = 0.16 + counts.length * 0.10;
    reveal(coinsAt, () => {
      const coins = sheet.routeCoins + ' / ' + sheet.routeMax + (sheet.bonusCoins ? L('  +' + sheet.bonusCoins + ' bonus', '  额外 +' + sheet.bonusCoins) : '');
      _tx(ctx, L('COINS COLLECTED', '带回金币'), left, y + coinY, PETROL, F(18), _AL);
      _tx(ctx, coins, x + 332, y + coinY, INK, F(22), _AC);
      if (sheet.gold < sheet.rawGold) _tx(ctx, L('40% cap', '40% 上限'), right - 77, y + coinY, PETROL, F(15), _AR);
      _tx(ctx, '+' + sheet.gold, right, y + coinY, INK, F(21), _AR);
    });
    if (extra) reveal(coinsAt + 0.10, () => {
      const parts = [
        sheet.roleBonus ? L('Role perks', '角色特技') : '',
        sheet.mail ? L('Mail +10', '邮袋+10') : '',
        sheet.hitchhiker ? L('Scoop', '捞客') : '',
        sheet.skill ? L('Driving', '驾驶技巧') : '',
        sheet.combo ? L('Combo', '羁绊') : '',
      ].filter(Boolean);
      _tx(ctx, parts.join(' + '), left, y + coinY + 25, PETROL, F(18), _AL);
      _tx(ctx, '+' + extra, right, y + coinY + 25, INK, F(20), _AR);
    });
    reveal(this.gradeAt - 0.36, () => {
      _tx(ctx, L('TOTAL SCORE', '总分'), left, y + totalY + 2, INK, F(25), _AL);
      _tx(ctx, String(world.finalScore), right, y + totalY + 3, INK, F(32), _AR);
    });
    reveal(this.gradeAt, k => {
      _bx(ctx, x + 22, y + gradeY - 24, w - 44, 36, 8, PETROL);
      _tx(ctx, L('GRADE', '本站评级'), left + 5, y + gradeY, PAPER, F(20), _AL);
      const gap = world.nextRankGap(world.finalScore);
      const goal = !passed && gap ? L(gap.need + ' MORE POINTS TO PASS', '还差 ' + gap.need + ' 分过关') : gap ? L(gap.need + ' PTS TO ' + gap.label, '距 ' + gap.label + ' 还差 ' + gap.need + ' 分') : L('SS TARGET ' + world.level.targets[3], 'SS 目标 ' + world.level.targets[3] + ' 分');
      _tx(ctx, goal, x + w / 2, y + gradeY, '#cce4d7', F(17), _AC);
      const scale = 1 + (1 - k) * 0.35;
      ctx.translate(right - 4, y + gradeY - 9); ctx.scale(scale, scale);
      _tx(ctx, rank.name, 0, 11, AMBER, F(28), _AR);
    });
    const card = SQUAD_CARDS[meta.unlockedCard];
    const lost = world.fareReceipt?.towerCoinsLost || 0;
    const spill = L(lost + ' GOLD SPILT', '散落 ' + lost + ' 枚金币');
    const note = card ? L('Unlocked · ', '首通解锁 · ') + trCardName(card) : lost ? spill : L('Wallet ' + progress.data.tickets + ' gold', '车库余额 ' + progress.data.tickets + ' 金币');
    if (card && lost) _tx(ctx, spill, right, y + awardY + 23, '#87462f', F(17), _AR);
    _tx(ctx, note, left, y + awardY + 23, PETROL, F(19), _AL);
    this.resultAction(ctx, next.id, next.label + (passed ? '  ▶' : ''), x + 24, y + mainY, w - 48, 56, 'ticket', { primary: true });
    this.resultAction(ctx, 'result_details', L('Trip details', '行程明细'), x + 24, y + mainY + 61, 194, 50);
    if (passed && !world.level.isEndless && world.departSnapshot) this.resultAction(ctx, 'retry', L('Re-stack', '重摆阵型'), x + 227, y + mainY + 61, 181, 50, 'outline');
    this.resultAction(ctx, 'open_garage', progress.canStretchTrain() || progress.canEvolveTrain() ? L('Garage ↑', '车库可升级') : L('Garage', '车库'), right - 240, y + mainY + 61, 246, 50, 'outline');
    if (pages > 1 && this.resultAge >= this.gradeAt) this.resultAction(ctx, 'layer_page', (page + 1) + '/' + pages + ' ›', x + 169, y + 50, 81, 38, 'link', { nextPage: (page + 1) % pages });
  }

  drawScoreGuide(ctx, world, progress, left, right) {
    this.drawBackdrop(ctx, left, right);
    const w = 658, h = 416, x = (VW - w) / 2, y = (VH - h) / 2;
    this.resultPaper(ctx, x, y, w, h, 72, 290);
    _tx(ctx, L('HOW TO SCORE', '本站怎么得分'), x + 25, y + 47, PAPER, F(30), _AL);
    this.drawCircleBtn(ctx, 'close_modal', x + w - 35, y + 35, 20, null, { fill: PAPER, label: '✕' });
    _tx(ctx, L('Riders score their boarding layer', '到站乘客按发车层数得分'), x + 25, y + 112, PETROL, F(20), _AL);
    _tx(ctx, L('Coins ', '本关金币 ') + world.stationScore().routeMax, x + w - 25, y + 112, INK, F(19), _AR);
    LAYER_POINTS.forEach((points, i) => {
      const cx = x + 72 + i * 118;
      const label = i === LAYER_POINTS.length - 1 ? L('LAYER 5+', '5 层及以上') : L('LAYER ' + (i + 1), '第 ' + (i + 1) + ' 层');
      _tx(ctx, label, cx, y + 151, PETROL, F(17), _AC);
      _tx(ctx, '+' + points, cx, y + 187, INK, F(34), _AC);
    });
    _tx(ctx, L('Coin points · up to 40% of your total', '金币加分 · 最多占总分 40%'), x + 25, y + 224, PETROL, F(22), _AL);
    Object.entries(COIN_TYPES).forEach(([type, coin], i) => {
      const cx = x + 46 + i * 191;
      drawCollectibleCoin(ctx, type, cx, y + 257, 13);
      _tx(ctx, L(coin.en, coin.zh) + ' +' + coin.points, cx + 22, y + 265, INK, F(21), _AL);
    });
    this.resultSeam(ctx, x + 20, y + 290, w - 40);
    const prior = progress.data.bestRewardByLevel?.[world.level.id] || 0;
    const s = world.level.targets[2];
    const campaign = !world.level.isEndless && !world.level.isDaily;
    _tx(ctx, campaign ? L('Clear +' + Math.ceil(s / 2) + ' gold · 2 per point to S, then 1', '通关底金 ' + Math.ceil(s / 2) + ' · S 线内每分 2 金，以上每分 1 金') : L('1 gold per point + first clear', '每分 1 金，另有首通奖励'), x + w / 2, y + 371, PETROL, F(18), _AC);
    _tx(ctx, L('S reward ', 'S 级奖励 ') + stationReward(world.level, s) + L(' gold · Previous best ', ' 金币 · 历史最高奖励 ') + prior, x + w / 2, y + 398, PETROL, F(18), _AC);
    world.level.targets.forEach((value, i) => _tx(ctx, ['B', 'A', 'S', 'SS'][i] + '  ' + value, x + 74 + 154 * i, y + 343, PETROL, F(24), _AC));
  }

  drawResultDetails(ctx, world, progress, meta, passed) {
    const w = 704, h = 546, x = (VW - w) / 2, y = (VH - h) / 2;
    const receipt = meta.fareReceipt || world.fareReceipt;
    const earned = meta.earnedTickets || 0;
    const rank = world.rankOf(world.finalScore);
    this.resultPaper(ctx, x, y, w, h, 73, 220);
    _tx(ctx, L('TRIP DETAILS', '行程明细'), x + 28, y + 48, PAPER, F(32), _AL);
    this.resultAction(ctx, 'result_summary', L('‹ Back', '‹ 返回'), x + w - 139, y + 3, 123, 65, 'back', { primary: true });

    _tx(ctx, L('SCORE', '得分'), x + 30, y + 120, PETROL, F(21), _AL);
    _tx(ctx, String(world.finalScore), x + 157, y + 124, INK, F(32), _AL);
    const sum = world.scoreReceipt || world.stationScore();
    const formula = L('Riders ', '乘客 ') + sum.crew + (sum.roleBonus ? L(' +' + sum.roleBonus + ' role', ' +' + sum.roleBonus + ' 角色') : '') + L(' + gold ', ' + 金币 ') + sum.gold + (sum.hitchhiker ? L(' +' + sum.hitchhiker + ' scoop', ' +' + sum.hitchhiker + ' 捞客') : '') + (sum.mail ? L(' +10 mail', ' +10 邮袋') : '') + (sum.skill ? L(' +' + sum.skill + ' skill', ' +' + sum.skill + ' 技巧') : '') + (sum.combo ? L(' +' + sum.combo + ' combo', ' +' + sum.combo + ' 羁绊') : '');
    ctx.fillStyle = INK; ctx.font = F(18); ctx.textAlign = _AL;
    ctx.fillText(formula, x + 252, y + 120, 326);

    _tx(ctx, rank.name, x + w - 32, y + 124, PETROL, F(30), _AR);
    const banked = receipt?.towerCoinsBanked || 0, lost = receipt?.towerCoinsLost || 0;
    const bankLine = L('STAIR GOLD ' + banked + ' · SPILT ' + lost, '阶梯金币 ' + banked + ' 枚 · 散落 ' + lost + ' 枚');
    _tx(ctx, bankLine, x + 30, y + 163, lost ? '#92462f' : PETROL, F(20), _AL);
    _tx(ctx, L('COINS ', '金币 ') + sum.routeCoins + '/' + sum.routeMax, x + 314, y + 163, PETROL, F(18), _AL);
    _tx(ctx, L('SAVED ' + world.finalCount, '到站 ' + world.finalCount + ' 人'), x + w - 30, y + 163, INK, F(22), _AR);
    const gap = world.nextRankGap(world.finalScore);
    let note = meta.isNewBest ? L('New personal best', '刷新个人纪录') : '';
    if (world.mail) {
      const state = world.mail.state;
      note = state === 'delivered' ? L('MAIL DELIVERED  +10 PTS', '邮袋送达  +10分')
        : state === 'snagged' ? L('MAIL HIT THE BRIDGE · HOLD DUCK', '邮袋撞桥了 · 过桥时按住缩头')
        : state === 'ducked' ? L('MISSED MAIL · STAND TO CATCH', '邮袋掠过了 · 接袋时先站起')
        : state === 'lost' ? L('CARRIER FELL · TRY A LOWER STACK', '邮差跌落了 · 试试更低的人塔')
        : L('MAIL TOO HIGH · STACK A SPRINTER', '邮袋太高了 · 把跑者叠到队友肩上');
    } else if (gap) note = L(gap.need + ' pts to rank ' + gap.label, '还差 ' + gap.need + ' 分达到 ' + gap.label + ' 级');
    if (note) {
      ctx.fillStyle = PETROL; ctx.font = F(19); ctx.textAlign = _AL;
      ctx.fillText(note, x + 30, y + 202, 392);
    }
    const title = passed && pickRunTitle(world);
    if (title) {
      ctx.fillStyle = INK; ctx.font = F(16); ctx.textAlign = _AR;
      ctx.fillText(isZh() ? title.zh : title.en, x + w - 30, y + 202, 240);
    }
    this.resultSeam(ctx, x + 26, y + 220, w - 52);
    _tx(ctx, L('GOLD EARNED', '本趟获得金币'), x + 30, y + 257, INK, F(22), _AL);
    _tx(ctx, '+' + earned, x + w - 30, y + 259, INK, F(31), _AR);
    if (meta.hasHistory) {
      _tx(ctx, L('Previous best ', '历史最高奖励 ') + meta.previousReward, x + 270, y + 257, PETROL, F(18), _AL);
    }
    const ref = world.level.referenceScore ?? world.departureEstimate ?? world.lineupHighEstimate();
    const forecast = world.level.referenceScore ? L('Reference ≈', '高分参考 ≈') : L('Lineup ≈', '阵容预估 ≈');
    _tx(ctx, 'SS ' + world.level.targets[3] + '  ·  ' + forecast + ref, x + 30, y + 293, INK, F(21), _AL);
    _tx(ctx, world.level.targets.map((n, i) => ['B', 'A', 'S', 'SS'][i] + ' ' + n).join('     '), x + 30, y + 321, PETROL, F(19), _AL);

    const actions = [];
    if (passed) actions.push(world.level.isEndless ? ['open_stations', L('Station map', '站点地图')] : ['retry', L('Retry', '重试本关')]);

    if (this.polaroid?.img) actions.push(['save_polaroid', L('Save photo', '保存纪念照')]);
    if (passed && (progress.canEvolveTrain() || progress.canStretchTrain())) {
      actions.push(['open_garage_evolve', progress.canEvolveTrain() ? L('Evolve train', '进化列车') : L('Stretch train', '加长列车')]);
    }
    if (world.departSnapshot && !passed) actions.push(['ad_retry_tweak', L('Ad · Retry with supplies', '广告 · 补员重试')]);
    const cell = (w - 66) / 2;
    actions.forEach(([id, text], i) => this.resultAction(ctx, id, text, x + 28 + i % 2 * (cell + 10), y + 339 + Math.floor(i / 2) * 64, cell, 64, 'outline'));
  }

  /** Balatro Roof Build Hands Guide (Compact) */
  drawSynergiesModal(ctx, progress, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 620; const ch = 360;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
    this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, radius: 26, shadow: 8 });
    _tx(ctx, L('ENDLESS COMBO BOOK', '无尽羁绊图鉴'), cx + 28, cy + 42, INK, F(27), _AL);
    this.drawCircleBtn(ctx, 'close_modal', cx + cw - 34, cy + 36, 18, null, { fill: SLATE, iconColor: INK, label: '✕' });
    const hands = [
      [L('ROYAL COURT · ×1.3 MULT', '皇家卫队 · ×1.3 倍率'), L('King + Sumo + 4+ crew on roof', '国王 + 胖叔 + 车顶满 4 人'), _C1],
      [L('PYRAMID · ×1.25 MULT', '三层金字塔 · ×1.25 倍率'), L('Stack crew across L1 + L2 + L3', '车顶叠满 1/2/3 三层高塔'), '#F97316'],
      [L('ALL-STAR · +0.4× MULT', '全明星 · +0.4× 倍率'), L('4+ distinct roles on train', '车上集齐 4 种以上不同角色'), _C8],
      [L('TRIO · +0.25× MULT', '三连阵 · +0.25× 倍率'), L('3+ matching crew side by side', '3 名以上同类乘员相邻连放'), _C2],
      [L('DOOR SQUAD · +0.25× MULT', '外挂小队 · +0.25× 倍率'), L('2+ Geckos hanging on doors', '2 名以上壁虎挂在车门上'), _C3],
    ];
    hands.forEach(([t, d, col], i) => {
      const y = cy + 68 + i * 54;
      _bx(ctx, cx + 26, y, cw - 52, 44, 12, SLATE, col, 2);
      _tx(ctx, t, cx + 42, y + 20, INK, F(18, 1), _AL);
      _tx(ctx, d, cx + 42, y + 36, _C11, F(16), _AL);
    });
  }

  /** 3-World × 6-Station Map (18 Stations) + Daily Express + Endless Mode! */
  drawStationsModal(ctx, world, progress, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 716; const ch = 516;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
    this._tc(ctx, cx, cy, cw, ch, { fill: PAPER, radius: 16, shadow: 8 });

    _di(ctx, 'train', cx + 36, cy + 34, 20, INK);
    _tx(ctx, L('MAP', '路线站点'), cx + 54, cy + 40, INK, F(20), _AL);
    this.drawCircleBtn(ctx, 'close_modal', cx + cw - 34, cy + 34, 18, null, { fill: SLATE, iconColor: INK, label: '✕' });

    // 3 Crisp World Tabs (W1: SUNNY | W2: MOUNTAIN | W3: CYBER)
    const wIdx = _mx(0, _mn(WORLDS.length - 1, this.stationWorld || 0));
    WORLDS.forEach((wObj, idx) => {
      const tw = 152;
      const tx = cx + 124 + idx * (tw + 10);
      const active = wIdx === idx;
      this._tb(ctx, tx, cy + 14, tw, 38, {
        fill: active ? PETROL : SLATE,
        radius: 13, shadow: 3,
      });
      _tx(ctx, trWorldName(idx, wObj.name), tx + tw / 2, cy + 38, active ? WHITE : INK, F(12.5), _AC);
      this._ab('station_world_tab', tx, cy + 14, tw, 38, { worldIdx: idx });
    });

    const [startIdx, endIdx] = WORLDS[wIdx].range;
    const cols = 3; const gap = 14;
    const cardW = _fl((cw - 56 - gap * 2) / cols);
    const cardH = 148;
    const railY = cy + 68 + cardH / 2;
    const railLeft = cx + 28 + cardW / 2;
    const railRight = railLeft + 2 * (cardW + gap);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(railLeft, railY);
    ctx.lineTo(railRight, railY);
    ctx.lineTo(railRight, railY + cardH + gap);
    ctx.lineTo(railLeft, railY + cardH + gap);
    ctx.lineJoin = 'round';
    _st(ctx, PETROL, 9);
    ctx.setLineDash([4, 5]);
    _st(ctx, '#dfc793', 2);
    ctx.restore();
    for (let k = 0; k < endIdx - startIdx; k++) {
      const i = startIdx + k;
      const lv = LEVELS[i];
      if (!lv) continue;
      const row = _fl(k / cols);
      const col = row % 2 ? cols - 1 - (k % cols) : k % cols;
      const x = cx + 28 + col * (cardW + gap);
      const y = cy + 68 + row * (cardH + gap);
      const unlocked = progress.isLevelUnlocked(i);
      const rank = progress.data.rankByLevel[lv.id] || '';
      const isCur = world.level.id === lv.id;
      const bdg = BIOME_BADGE[lv.biome] || BIOME_BADGE.sun;
      const sInfo = { title: lv.title || `STATION ${lv.index}`, hazard: lv.hazardText || '' };

      this._tc(ctx, x, y, cardW, cardH, {
        fill: isCur ? _C23 : (unlocked ? WHITE : SLATE),
        border: isCur ? _C5 : INK,
        radius: 18, shadow: 4,
      });

      // Top row: Station # + Biome tag pill
      _tx(ctx, `#${lv.index}`, x + 12, y + 25, unlocked ? INK : MUTED, F(15.5,1), _AL);

      _bx(ctx, x + 46, y + 10, 74, 19, 8, bdg.bg);
      _tx(ctx, trBiome(lv.biome, bdg.label), x + 83, y + 23, bdg.fg, F(9.5), _AC);

      // Station Title
      ctx.fillStyle = unlocked ? INK : _C11;
      ctx.font = F(17);
      ctx.textAlign = _AL;
      ctx.fillText(trStationTitle(lv) || sInfo.title, x + 12, y + 49, cardW - 24);

      // Hazard / Biome rule line
      ctx.font = F(12);
      const rewardCard = SQUAD_CARDS[STATION_CARD_REWARDS[lv.id]];
      ctx.fillText(rewardCard ? L('Unlock · ', '首通解锁 · ') + trCardName(rewardCard) : trStationHazard(lv.id, sInfo.hazard), x + 12, y + 69, cardW - 24);

      _tx(ctx, L('HIGH ≈' + lv.referenceScore + '  ·  SS ' + lv.targets[3], '高分参考 ≈' + lv.referenceScore + '  ·  SS ' + lv.targets[3]), x + 12, y + 94, PETROL, F(15), _AL);

      if (unlocked) {
        const rkStyle = rank === 'SS'
          ? { bg: '#F3E8FF', bd: '#9333EA', fg: '#6B21A8' }
          : rank === 'S'
            ? { bg: _C15, bd: _C19, fg: _C20 }
            : rank === 'A'
              ? { bg: _C16, bd: _C21, fg: '#0369A1' }
              : rank === 'B'
                ? { bg: _C17, bd: '#16A34A', fg: _C18 }
                : { bg: _C15, bd: _C5, fg: INK };
        _bx(ctx, x + 10, y + cardH - 36, cardW - 20, 26, 9, rkStyle.bg, rkStyle.bd, 1.4);
        _fs(ctx,rkStyle.fg); _fn(ctx,F(10.5,1)); _ta(ctx,_AC);
        const prior = progress.data.bestRewardByLevel[lv.id];
        _ft(ctx, prior !== undefined ? L('BEST REWARD ', '历史最高奖励 ') + prior + ' · ' + (rank || 'C')
          : lv.maxWeight + L(' BUDGET · GOAL ', ' 预算 · 达标 ') + lv.targets[0],
          x + cardW / 2, y + cardH - 19
        );
        this._ab('pick_level', x, y, cardW, cardH, { idx: i });
      } else {
        _bx(ctx, x + 10, y + cardH - 36, cardW - 20, 26, 9, _C16, _C21, 1.4);
        _di(ctx, 'lock', x + 22, y + cardH - 23, 12, '#0369A1');
        _tx(ctx, L('▶ AD TRY NOW', '▶ 观看试玩'), x + 36, y + cardH - 19, '#0369A1', F(10.5), _AL);
        this._ab('ad_try_level', x, y, cardW, cardH, { idx: i });
      }
    }

    // Extra routes below the campaign map.
    const ey = cy + ch - 76;
    const halfBW = _fl((cw - 56 - 14) / 2);
    const todayKey = todayDateKey();
    const dailyDone = typeof progress.isDailyCompleted === 'function' && progress.isDailyCompleted(todayKey);

    this._tb(ctx, cx + 28, ey, halfBW, 54, { fill: dailyDone ? _C14 : _C5, radius: 16, shadow: 4 });
    _fs(ctx,dailyDone ? WHITE : INK);
    _fn(ctx,F(15.5)); _ta(ctx,_AC);
    _ft(ctx,
      dailyDone ? L('✓ DAILY EXPRESS (REPLAY)', '✓ 每日特快 (可重玩)') : L('★ DAILY EXPRESS', '★ 每日特快专列'),
      cx + 28 + halfBW / 2, ey + 24
    );
    _fn(ctx,F(10.5,1));
    _ft(ctx,
      dailyDone
        ? L(`TODAY ${todayKey.slice(4, 6)}/${todayKey.slice(6, 8)} CLEARED!`, `今日 ${todayKey.slice(4, 6)}/${todayKey.slice(6, 8)} 已通关！`)
        : L('+60 GOLD', '+60 金币'),
      cx + 28 + halfBW / 2, ey + 42
    );
    this._ab('start_daily', cx + 28, ey, halfBW, 54);

    const ex2 = cx + 28 + halfBW + 14;
    const endlessOpen = progress.isEndlessUnlocked();
    this._tb(ctx, ex2, ey, halfBW, 54, { fill: endlessOpen ? _C8 : _C9, radius: 16, shadow: 4 });
    _tx(ctx, L('∞  ENDLESS MODE', '∞  无尽挑战模式'), ex2 + halfBW / 2, ey + 24, endlessOpen ? WHITE : _C11, F(15.5), _AC);
    _fn(ctx,F(10.5,1));
    _ft(ctx,
      endlessOpen
        ? L(`BEST WAVE ${progress.data.bestEndlessWave || 0}`, `最高波次 ${progress.data.bestEndlessWave || 0}`)
        : L('CLEAR #6 TO UNLOCK', '通关第 6 站解锁'),
      ex2 + halfBW / 2, ey + 42
    );
    if (endlessOpen) this._ab('start_endless', ex2, ey, halfBW, 54);
  }

  /** 3-Tab Polished Garage: TRAIN / CREW / SKINS — Full Stats, Before→After & Clear Descriptions */
  drawGaragePreview(ctx, progress, skin, x, y, w, h) {
    if (!this.stage) return;
    const tier = progress.getTrainTier();
    const image = this.stage.trainPreview(tier, progress.getTrainStretchLv(tier.tier), skin);
    const scale = Math.min(w / image.width, h / image.height);
    ctx.drawImage(image, x + (w - image.width * scale) / 2, y + h - image.height * scale, image.width * scale, image.height * scale);
  }

  drawGarageModal(ctx, progress, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 690; const ch = 504;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2 - 14;
    this._tc(ctx, cx, cy, cw, ch, { fill: PAPER, radius: 16, shadow: 8 });

    // Tickets balance + Voluntary Rewarded +35 TIX Pill
    this._tc(ctx, cx + 24, cy + 16, 122, 40, { fill: _C23, radius: 12, shadow: 3 });
    drawCoinGlyph(ctx, cx + 44, cy + 36, 10);
    _tx(ctx, L('GOLD', '金币'), cx + 60, cy + 31, PETROL, F(13), _AL);
    _tx(ctx, String(progress.data.tickets), cx + 60, cy + 52, INK, F(23), _AL);

    const adClaimsLeft = typeof progress.getRemainingGarageAdClaims === 'function' ? progress.getRemainingGarageAdClaims() : 0;
    if (adClaimsLeft > 0) {
      this._tb(ctx, cx + 154, cy + 18, 108, 36, { fill: _C3, radius: 14, shadow: 3 });
      _di(ctx, 'videoAd', cx + 170, cy + 36, 12, WHITE);
      _tx(ctx, `+35 (${adClaimsLeft})`, cx + 182, cy + 40, WHITE, F(11.5,1), _AL);
      this._ab('ad_garage_tickets', cx + 154, cy + 18, 108, 36);
    }
    this.drawCircleBtn(ctx, 'close_modal', cx + cw - 34, cy + 36, 18, null, { fill: SLATE, iconColor: INK, label: '✕' });

    // 3 Crisp Labeled Tabs (with green notification dot on CARDS when an upgrade is ready or unequipped card can slot in!)
    const tabs = [['train', L('TRAIN', '列车')], ['chars', L('CARDS', '卡组')], ['skins', L('SKINS', '涂装')]];
    const deckIdsTop = (progress.data && progress.data.activeDeck) || [];
    const ownedCntTop = Object.keys((progress.data && progress.data.ownedSquadCards) || {}).length;
    const cardUpReady = (typeof progress.hasAnySquadCardUpgradeReady === 'function' && progress.hasAnySquadCardUpgradeReady())
      || (ownedCntTop > deckIdsTop.length && deckIdsTop.length < DECK_MAX);
    tabs.forEach(([id, label], idx) => {
      const tx = cx + 276 + idx * 116;
      const active = this.garageTab === id;
      this._tb(ctx, tx, cy + 16, 108, 40, { fill: active ? PETROL : SLATE, radius: 14, shadow: 3 });
      _tx(ctx, label, tx + 54, cy + 42, active ? WHITE : INK, F(14.5), _AC);
      if (id === 'chars' && cardUpReady) {
        _fs(ctx,_C3); _ss(ctx,WHITE); _lw(ctx,2);
        _bp(ctx); _ar(ctx,tx + 98, cy + 20, 6.5, 0, _PI * 2); _f0(ctx); _s0(ctx);
      }
      this._ab('garage_tab', tx, cy + 16, 108, 40, { tab: id });
    });

    const bodyY = cy + 70;
    if (this.garageTab === 'train') {
      const cur = progress.getTrainTier(), next = progress.getNextTrainTier();
      const stretch = progress.getTrainStretchLv(), cost = progress.getStretchCost();
      const gold = progress.data.tickets;
      const x = cx + 24, y = bodyY + 4, w = cw - 48;
      const roof = (cur.halfW + stretch * (cur.stretchHalfW || 18)) * 2;
      const step = (cur.stretchHalfW || 18) * 2;
      const budget = cur.stretchWeight || 1;
      const offer = (id, title, price, gate, bx, by, bw) => {
        const ready = !gate.missing && gold >= price;
        if (gate.missing) title = L('S at ' + gate.missing + ' ·', '第' + gate.missing + '站 S ·');
        this.drawToyBtn(ctx, bx, by, bw, 60, { fill: ready ? AMBER : SLATE, radius: 10, shadow: 3 });
        _tx(ctx, title + '  ' + price, bx + bw / 2, by + 38, INK, F(21), _AC);
        this.addBox(ready ? id : 'upgrade_savings', bx, by, bw, 60, { price, missingStation: gate.missing, through: gate.through });
      };

      this.drawToyCard(ctx, x, y, w, 196, { fill: '#e7ebe1', border: PETROL, radius: 12, shadow: 4 });
      _tx(ctx, trTierName(cur), x + 19, y + 37, PETROL, F(25), _AL);
      this.drawGaragePreview(ctx, progress, progress.getActiveSkin(), x + 12, y + 48, 288, 94);
      _tx(ctx, roof + L(' px roof', ' 像素车顶') + '  ·  ' + cur.deckSlots + L(' slots', ' 个卡槽'), x + 18, y + 174, INK, F(18), _AL);
      const tx = x + 324;
      _tx(ctx, cost === null ? L('XL ROOF', '超长车厢') : L('LONGER ROOF', '加长车顶'), tx, y + 36, PETROL, F(27), _AL);
      _tx(ctx, cost === null ? L('Both extensions fitted', '两段加长均已安装') : L('More room to stack', '留出更多叠人空间'), tx, y + 68, INK, F(20), _AL);
      if (cost !== null) {
        _tx(ctx, '+' + step + L(' px  ·  +', ' 像素  ·  +') + budget + L(' starting budget', ' 开局预算'), tx, y + 94, PETROL, F(17), _AL);
        offer('buy_train_stretch', L('STRETCH', '加长'), cost, progress.getStretchMastery(), tx, y + 107, w - 346);
        _tx(ctx, L('S on stations 1–', '前置全 S · 第 1–') + progress.getStretchMastery().through + L('', ' 站'), tx, y + 188, PETROL, F(16), _AL);
      }
      const by = y + 210;
      this.drawToyCard(ctx, x, by, w, 121, { fill: PAPER, radius: 10, shadow: 3 });
      _tx(ctx, next ? trTierName(next) : L('FLEET COMPLETE', '车队已集齐'), x + 18, by + 32, INK, F(22), _AL);
      const td = next || cur;
      _tx(ctx, (td.coinBonus ?? td.weightBonus) + L(' bonus budget  ·  ', ' 额外预算  ·  ') + td.deckSlots + L(' slots', ' 个卡槽'), x + 18, by + 62, PETROL, F(17), _AL);
      if (next) {
        offer('buy_train_tier', L('UNLOCK', '解锁'), next.cost, progress.masteryThrough(next.through), tx, by + 16, w - 346);
        this.resultAction(ctx, 'ad_test_drive', L('Ad · Test drive', '广告 · 试驾一次'), tx, by + 76, w - 346, 40);
      }
      ctx.font = F(16); ctx.textAlign = 'left'; ctx.fillStyle = PETROL;
      ctx.fillText(isZh() ? td.powerZh : td.powerEn, x + 18, by + 96, 290);
      const fleetY = y + 348, cell = (w - 32) / 5;
      for (const tier of TRAIN_TIERS) {
        const bx = x + tier.tier * (cell + 8), enabled = tier.tier <= progress.getMaxTrainTierIdx();
        const active = tier.tier === cur.tier;
        this.drawToyBtn(ctx, bx, fleetY, cell, 56, { fill: active ? PETROL : enabled ? PAPER : SLATE, radius: 8, shadow: 2 });
        _tx(ctx, trTierShort(tier.tier, ['WOOD','STEAM','METRO','BULLET','MAGLEV'][tier.tier]), bx + cell / 2, fleetY + 34, active ? PAPER : INK, F(16), _AC);
        if (enabled && !active) this.addBox('select_train_tier', bx, fleetY, cell, 56, { tier: tier.tier });
      }
    } else if (this.garageTab === 'chars') {
      // === SLAY-THE-SPIRE STYLE 8-CARD ACTIVE DECK BUILDER & COLLECTION ===
      const deckIds = (progress.data && progress.data.activeDeck) || [];
      const deckN = deckIds.length;
      const deckCap = typeof progress.getDeckCapacity === 'function' ? progress.getDeckCapacity() : DECK_MAX;
      const ownedCount = Object.keys((progress.data && progress.data.ownedSquadCards) || {}).length;


      this._tc(ctx, cx + 28, bodyY, cw - 56, 44, { fill: _C26, border: '#6366F1', radius: 14, shadow: 3 });
      _fs(ctx,INK); _fn(ctx,F(12.5)); _ta(ctx,_AL);
      _ft(ctx,
        L(`LOADOUT: ${deckN}/${deckCap}  ·  OWNED ${ownedCount}/${SQUAD_CARD_LIST.length}`, `出战卡组: ${deckN}/${deckCap}  ·  已收集 ${ownedCount}/${SQUAD_CARD_LIST.length}`),
        cx + 44, bodyY + 19
      );
      _fs(ctx,'#4F46E5'); _fn(ctx,`800 10px ${MONO}`);
      _ft(ctx,
        deckCap < DECK_MAX
          ? L(`EVOLVE TRAIN TO UNLOCK ${deckCap + 1} SLOTS`, `进化列车解锁第 ${deckCap + 1} 出战槽`)
          : L('CLEAR STATIONS FOR NEW CARDS', '通关指定站点，解锁新卡'),
        cx + 44, bodyY + 35
      );

      const cols = 4; const gap = 12;
      const cardW = _fl((cw - 56 - gap * (cols - 1)) / cols);
      const cardH = 152;
      const gridY = bodyY + 56;
      SQUAD_CARD_LIST.forEach((card, i) => {
        const st = progress.getSquadCardState(card.id);
        const rm = RARITY_META[card.rarity] || RARITY_META.common;
        const col = i % cols; const row = _fl(i / cols);
        const x = cx + 28 + col * (cardW + gap);
        const y = gridY + row * (cardH + gap);
        const splitUpgrade = Boolean(st.owned && !st.maxed);

        _sv(ctx);
        if (!st.owned) _ga(ctx,0.76);
        const cardGrad = _lg(ctx,x, y, x, y + cardH);
        _ac(cardGrad,0, st.owned ? rm.bg : (st.worldUnlocked ? '#FFFBEB' : _C24));
        _ac(cardGrad,1, st.owned ? (rm.bg2 || WHITE) : (st.worldUnlocked ? _C15 : _C7));
        this._tc(ctx, x, y, cardW, cardH, {
          fill: cardGrad,
          border: st.lv >= 5 ? _C5 : (st.lv >= 4 ? _C8 : (st.lv >= 3 ? _C1 : (st.inDeck ? _C3 : (st.owned ? rm.border : _C13)))),
          radius: 14, shadow: 3,
        });

        // Top-left Level / Shard Discount Progress / Rarity + Top-right Weight
        const lvPillCol = !st.owned ? (st.worldUnlocked ? _C19 : _C10) : (st.lv >= 5 ? _C5 : (st.lv >= 4 ? _C8 : (st.lv >= 3 ? _C19 : (st.lv >= 2 ? _C21 : rm.border))));
        _bx(ctx, x + 7, y + 6, 66, 15, 5, lvPillCol);
        _fs(ctx,WHITE); _fn(ctx,F(8.5,1)); _ta(ctx,_AC);
        const rShort = isZh() ? trRarity(card.rarity, rm.label) : (card.rarity === 'legendary' ? 'LEGEND' : rm.label);
        const lvCopyLabel = !st.owned
          ? rShort
          : (st.maxed ? L('★5 MAX', '★5 满') : `★${st.lv}`);
        _ft(ctx,lvCopyLabel, x + 40, y + 16.5);

        const uCost = card.cost ?? PASSENGER_META[card.typeId]?.cost ?? 1;
        _bx(ctx, x + cardW - 35, y + 6, 28, 15, 5, INK);
        drawIcon(ctx, 'ticket', x + cardW - 26.5, y + 13.5, 9, PAPER);
        _tx(ctx, String(uCost), x + cardW - 19, y + 16.5, _C4, F(9,1), _AL);
        _ta(ctx,_AC);

        // Spacious 4×2 Superstar Card Portrait + Name + Role + Star Power / Next-Star Preview!
        drawPortrait(ctx, card.typeId, x + cardW / 2, y + 48, 0.90);
        _tx(ctx, trCardName(card).toUpperCase(), x + cardW / 2, y + 86, INK, F(12), _AC);
        const bMult = st.lv >= 5 ? '+0.25×' : (st.lv >= 4 ? '+0.15×' : (st.lv >= 3 ? '+0.1×' : ''));
        const starStat = st.owned && st.lv >= 3 ? L('Endless ', '无尽 ') + bMult
          : st.owned && st.lv === 2 ? L('+1 stock', '库存 +1') : trCardBadge(card);
        _tx(ctx, starStat, x + cardW / 2, y + 101, (st.owned && st.lv >= 2) ? _C22 : (st.owned ? _C12 : MUTED), `900 9px ${MONO}`);
        if (st.owned && !st.maxed && st.nextPerkEn) {
          _tx(ctx, L(`NEXT: ${st.nextPerkEn}`, `升星: ${st.nextPerkZh}`), x + cardW / 2, y + 115, '#4F46E5', `800 8px ${MONO}`);
        }

        if (!st.owned) {
          const station = st.clearStation?.slice(1) || '';
          _bx(ctx, x + 7, y + cardH - 25, cardW - 14, 19, 6, SLATE);
          _tx(ctx, L('CLEAR STATION ' + station, '第 ' + station + ' 站首通解锁'), x + cardW / 2, y + cardH - 12, INK, F(13), _AC);
          _r(ctx);
        } else if (splitUpgrade) {
          const eqW = 62;
          rrect(ctx, x + 7, y + cardH - 25, eqW, 19, 6);
          _fi(ctx,st.inDeck ? _C3 : _C2);
          _tx(ctx, st.inDeck ? L('✓ ON', '✓上阵') : L('+ USE', '+携带'), x + 7 + eqW / 2, y + cardH - 12, WHITE, F(8.5), _AC);

          const upX = x + 7 + eqW + 4;
          const upW = cardW - 14 - eqW - 4;
          rrect(ctx, upX, y + cardH - 25, upW, 19, 6);
          _fi(ctx,st.canUpgrade ? (st.hasEnoughCopies ? _C1 : _C5) : _C7);
          _st(ctx,st.canUpgrade ? _C22 : _C13,1.3);
          _tx(ctx, st.gate?.missing ? L('S at ' + st.gate.missing, '第' + st.gate.missing + '站 S') : L(`▲★${st.lv + 1} ${st.effectiveTicketCost}G`, `▲★${st.lv + 1} ${st.effectiveTicketCost}金`), upX + upW / 2, y + cardH - 12, st.canUpgrade ? INK : _C10, F(8.3,1), _AC);
          _r(ctx);

          this._ab('toggle_deck_card', x, y, cardW, cardH - 27, { cardId: card.id });
          this._ab('toggle_deck_card', x + 7, y + cardH - 25, eqW, 19, { cardId: card.id });
          this._ab('upgrade_squad_card', upX, y + cardH - 25, upW, 19, { cardId: card.id });
        } else {
          rrect(ctx, x + 8, y + cardH - 24, cardW - 16, 18, 6);
          _fi(ctx,st.inDeck ? _C3 : _C2);
          _tx(ctx, st.inDeck ? L('✓ EQUIPPED', '✓ 已携带') : L('+ EQUIP', '+ 携带'), x + cardW / 2, y + cardH - 11.5, WHITE, F(9), _AC);
          _r(ctx);
          this._ab('toggle_deck_card', x, y, cardW, cardH, { cardId: card.id });
        }
      });
    } else {
      const activeId = progress.getActiveSkin().id;
      TRAIN_SKINS.forEach((sk, i) => {
        const y = bodyY + i * 76;
        const owned = progress.isSkinUnlocked(sk.id);
        const equipped = activeId === sk.id;
        this._tc(ctx, cx + 28, y, cw - 56, 66, { fill: equipped ? _C23 : SLATE, radius: 16, shadow: 3 });
        _bx(ctx, cx + 38, y + 6, 114, 53, 7, '#dfe5d9');
        this.drawGaragePreview(ctx, progress, sk, cx + 41, y + 4, 108, 47);
        const paint = sk.id === 'classic' ? progress.getTrainTier() : sk;
        _bx(ctx, cx + 46, y + 51, 80, 6, 2, paint.bodyTop);
        _bx(ctx, cx + 128, y + 51, 17, 6, 2, paint.stripe);
        _tx(ctx, trSkinName(sk), cx + 163, y + 28, INK, F(16), _AL);
        _fs(ctx, _C11); _fn(ctx, F(11));
        const desc = trSkinDesc(sk) || L('Unlocked paint finish', '专属车身涂装');
        const detail = owned ? desc : L(desc + ' · Free at ' + sk.unlockTotal + ' delivered', desc + ' · 护送 ' + sk.unlockTotal + ' 人免费');
        ctx.fillText(detail, cx + 163, y + 48, cw - 420);

        const bx = cx + cw - 144;
        if (owned) {
          this._tb(ctx, bx, y + 13, 104, 40, { fill: equipped ? _C3 : WHITE, radius: 14, shadow: 3 });
          _tx(ctx, equipped ? L('EQUIPPED', '使用中') : L('EQUIP', '装备'), bx + 52, y + 38, equipped ? WHITE : INK, F(13.5), _AC);
          this._ab('equip_skin', bx, y + 13, 104, 40, { skinId: sk.id, disabled: equipped });
        } else {
          this._tb(ctx, bx - 98, y + 13, 90, 40, { fill: _C2, radius: 14, shadow: 3 });
          _tx(ctx, L('▶ AD TRY', '▶ 试驾'), bx - 53, y + 38, WHITE, F(12), _AC);
          this._ab('ad_trial_skin', bx - 98, y + 13, 90, 40, { skinId: sk.id });

          this._tb(ctx, bx, y + 13, 104, 40, { fill: _C1, radius: 14, shadow: 3 });
          _tx(ctx, `${sk.ticketCost} ${L('GOLD', '金币')}`, bx + 52, y + 38, INK, F(13.5,1));
          this._ab('buy_skin_tickets', bx, y + 13, 104, 40, { skinId: sk.id });
        }
      });
    }
  }

  /** Unified Single-Screen Endless Waystation (Perk / Variant Card / Trim +2W in 1 Choice!) */
  drawPerksModal(ctx, world, choices, perkRerolled, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 696; const ch = 432;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
    this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, border: _C14, radius: 28, shadow: 8 });
    const deckN = (world.endlessDeck || world.deckPool || []).length;
    _tx(ctx, L(`WAYSTATION · WAVE ${(world.level.wave || 1) + 1}`, `补给驿站 · 第 ${(world.level.wave || 1) + 1} 波`), cx + cw / 2, cy + 42, INK, F(23), _AC);
    _fs(ctx,MUTED); _fn(ctx,`800 12px ${FONT}`);
    _ft(ctx,
      L(`DECK: ${deckN} CARDS · PICK 1 UPGRADE OR DECK CARD TO ROLL ON!`, `当前牌库: ${deckN} 张 · 3 选 1 强化或增删卡牌继续前进！`),
      cx + cw / 2, cy + 62
    );

    const gap = 16;
    const pw = _fl((cw - 56 - gap * 2) / 3);
    const ph = 258;
    (choices || []).slice(0, 3).forEach((chItem, i) => {
      const px = cx + 28 + i * (pw + gap);
      const py = cy + 80;
      const choice = chItem && chItem.kind ? chItem : { kind: 'perk', perk: chItem };

      if (choice.kind === 'addCard' && choice.cardId && SQUAD_CARDS[choice.cardId]) {
        const card = SQUAD_CARDS[choice.cardId];
        const rm = RARITY_META[card.rarity] || RARITY_META.common;
        const pGrad = _lg(ctx,px, py, px, py + ph);
        _ac(pGrad,0, rm.bg);
        _ac(pGrad,1, rm.bg2 || WHITE);
        this._tc(ctx, px, py, pw, ph, { fill: pGrad, border: rm.border, radius: 20, shadow: 5 });

        _bx(ctx, px + 12, py + 12, pw - 24, 24, 8, rm.border);
        _tx(ctx, `+ ${L('ADD CARD', '添加卡牌')} · ${trRarity(card.rarity, rm.label)}`, px + pw / 2, py + 28, WHITE, F(10,1), _AC);

        drawPortrait(ctx, card.typeId, px + pw / 2, py + 82, 1.0);
        _tx(ctx, trCardName(card).toUpperCase(), px + pw / 2, py + 136, INK, F(15.5));
        _tx(ctx, trCardDesc(card) || '', px + pw / 2, py + 154, _C12, `800 11px ${FONT}`);

        const cCost = card.cost ?? PASSENGER_META[card.typeId]?.cost ?? 1;
        _bx(ctx, px + 24, py + 166, pw - 48, 24, 9, INK);
        _tx(ctx, L(`${cCost}B · ${trCardBadge(card)}`, `${cCost}预 · ${trCardBadge(card)}`), px + pw / 2, py + 182, _C4, F(11,1));

        this._tb(ctx, px + 16, py + ph - 54, pw - 32, 42, { fill: _C3, radius: 14, shadow: 4 });
        _tx(ctx, L('+ ADD TO LOADOUT', '+ 加入出战'), px + pw / 2, py + ph - 28, WHITE, F(14));
        this._ab('pick_waystation', px, py, pw, ph, { choice });
      } else if (choice.kind === 'trimCard' && choice.cardId && SQUAD_CARDS[choice.cardId]) {
        const card = SQUAD_CARDS[choice.cardId];
        this._tc(ctx, px, py, pw, ph, { fill: '#FFF7ED', border: '#F97316', radius: 20, shadow: 5 });
        _bx(ctx, px + 12, py + 12, pw - 24, 24, 8, '#F97316');
        _tx(ctx, L('✂ TRIM +3 BUDGET', '✂ 删卡 +3 预算'), px + pw / 2, py + 28, WHITE, F(10,1), _AC);

        drawPortrait(ctx, card.typeId, px + pw / 2, py + 82, 0.96);
        _tx(ctx, L(`REMOVE ${trCardName(card).toUpperCase()}`, `移除 ${trCardName(card)}`), px + pw / 2, py + 136, INK, F(15));
        _tx(ctx, L('Swap slot & gain permanent', '腾出卡位并永久获得'), px + pw / 2, py + 154, '#7C2D12', `800 11px ${FONT}`);

        _bx(ctx, px + 24, py + 166, pw - 48, 24, 9, INK);
        _tx(ctx, L('+3 BUDGET', '+3 局内预算'), px + pw / 2, py + 182, '#FDBA74', F(11.5,1));

        this._tb(ctx, px + 16, py + ph - 54, pw - 32, 42, { fill: '#FB923C', radius: 14, shadow: 4 });
        _tx(ctx, L('✂ TRIM & BOOST', '✂ 删牌扩容'), px + pw / 2, py + ph - 28, INK, F(14));
        this._ab('pick_waystation', px, py, pw, ph, { choice });
      } else {
        const p = choice.perk || chItem;
        if (!p) return;
        this._tc(ctx, px, py, pw, ph, { fill: SLATE, border: p.color, radius: 20, shadow: 5 });
        _bx(ctx, px + 14, py + 14, pw - 28, 66, 14, p.color, INK, 2.2);
        _tx(ctx, trPerkBadge(p), px + pw / 2, py + 54, INK, F(19,1), _AC);

        _tx(ctx, trPerkName(p), px + pw / 2, py + 106, INK, F(16));

        const desc = trPerkDesc(p) || '';
        _fs(ctx,_C11); _fn(ctx,`800 12px ${FONT}`);
        const tokens = desc.includes(' ') ? desc.split(' ') : [...desc];
        const joiner = desc.includes(' ') ? ' ' : '';
        let line1 = ''; let line2 = '';
        for (const w of tokens) {
          if (_mt2(ctx,(line1 ? line1 + joiner : '') + w).width < pw - 28) line1 = line1 ? `${line1}${joiner}${w}` : w;
          else line2 = line2 ? `${line2}${joiner}${w}` : w;
        }
        _ft(ctx,line1, px + pw / 2, py + 132);
        if (line2) _ft(ctx,line2, px + pw / 2, py + 150);

        this._tb(ctx, px + 16, py + ph - 54, pw - 32, 42, { fill: _C3, radius: 14, shadow: 4 });
        _tx(ctx, L('CHOOSE PERK', '选择强化'), px + pw / 2, py + ph - 28, WHITE, F(14));
        this._ab('pick_waystation', px, py, pw, ph, { choice: { kind: 'perk', perkId: p.id, perk: p } });
      }
    });

    // Voluntary AD Reroll Waystation button (1x per wave!)
    const rrW = 246; const rrX = cx + (cw - rrW) / 2; const rrY = cy + ch - 58;
    this._tb(ctx, rrX, rrY, rrW, 42, { fill: perkRerolled ? _C9 : _C2, radius: 14, shadow: 3 });
    if (!perkRerolled) _di(ctx, 'videoAd', rrX + 26, rrY + 21, 13, WHITE);
    _fs(ctx,perkRerolled ? _C10 : WHITE);
    _fn(ctx,F(13.5)); _ta(ctx,_AC);
    _ft(ctx,
      perkRerolled ? L('REROLLED THIS WAVE', '本波已刷新') : L('↻ REROLL 3 (AD)', '↻ 广告重随 3 选 1'),
      rrX + rrW / 2 + (perkRerolled ? 0 : 10), rrY + 26
    );
    this._ab('ad_reroll_perks', rrX, rrY, rrW, 42, { disabled: perkRerolled });
    this.drawTool(ctx, 'open_synergies', cx + cw - 20, rrY, 175, 45, L('COMBO BOOK', '羁绊图鉴'));
  }

  drawPauseModal(ctx, muted, bgmMuted, leftV, rightV, world) {
    this.drawBackdrop(ctx, leftV, rightV);
    const w = 504, h = 494;
    const x = (VW - w) / 2, y = (VH - h) / 2;
    this.drawToyCard(ctx, x, y, w, h, { fill: PAPER, radius: 16, shadow: 6 });
    _tx(ctx, L('PAUSED', '已暂停'), VW / 2, y + 49, PETROL, F(33), _AC);
    this.drawTicket(ctx, x + 24, y + 68, w - 48, 72, L('▶  RESUME', '▶  继续'));
    this.addBox('close_modal', x + 24, y + 68, w - 48, 72);
    const options = [
      ['open_stations', L('ROUTE MAP', '站点地图'), 'train'],
      ['open_garage', L('GARAGE', '车库'), 'wrench'],
      ['toggle_bgm', bgmMuted ? L('MUSIC OFF', '音乐关') : L('MUSIC ON', '音乐开')],
      ['mute', muted ? L('SFX OFF', '音效关') : L('SFX ON', '音效开'), muted ? 'mute' : 'sound'],
      ['toggle_lang', isZh() ? '简体中文' : 'ENGLISH'],

    ];
    const half = (w - 60) / 2;
    options.forEach(([id, label, icon], i) => {
      const bx = x + 24 + (i % 2) * (half + 12);
      this.drawTool(ctx, id, bx + half, y + 157 + Math.floor(i / 2) * 80, half, 66, label, icon);
    });
    const replay = world?.phase === 'running' && !world.level.isEndless && world.departSnapshot;
    this.drawTool(ctx, 'reset', x + w - 24, y + 399, w - 48, 69, replay ? L('REPLAY THIS CREW', '用原阵型重跑') : L('RESTART STATION', '重新开始本站'), 'reset');
  }
}
