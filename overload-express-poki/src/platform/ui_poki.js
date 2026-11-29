// Poki Polished Tactile UI — Clean Vector Craftsmanship + Ultra-Short Universal Hints (1-3 Words)
import { LEVELS, WORLDS, PASSENGER_META, RARITY_META, pickRunTitle, TRAIN_SKINS, RIDER_SKINS, STATION_CARD_REWARDS, ENDLESS_UNLOCK_STATION, SQUAD_CARDS, SQUAD_CARD_LIST, DECK_MAX, SHOP_AD_BANK_COINS, todayDateKey } from '../core/levels.js';
import { LAYER_POINTS, layerPoints } from '../core/physics.js';
import { COIN_TYPES } from '../core/coins.js';
import { FORMATION_GUIDES, PLACEMENT_NAMES, stationMechanics, counterForRole } from '../core/formations.js';
import { VW, VH, FONT, MONO, rrect, drawCollectibleCoin, drawPortrait } from '../core/render.js';
import { drawIcon } from '../core/icons.js';
import {
  isZh, L, trRole, trRarity, trCardName, trCardBadge, trCardDesc,
  trSkinName,
  trPerkName, trPerkBadge, trPerkDesc, trBiome,
  trWorldName, trStationTitle,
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

const routeCoinCount = world => world.skyRings.filter(coin => coin.kind !== 'gold').length;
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

function arrivalTipText(reason) {
  switch (reason) {
    case 'slope': return L('A tower shifted on the hill. Anchor it with Sumo.', '坡道甩散了人塔 · 用胖叔压住塔底');
    case 'express': return L('The express shook the crew. Duck as it passes.', '会车甩落了乘客 · 两车交错时缩头');
    case 'brake': return L('Grip broke under braking. Duck into the stop.', '急刹时松手了 · 进站前按住缩头');
    case 'bridge': return L('Hit a low bridge. Duck as it comes in.', '撞到限高桥 · 桥到车头前按住缩头');
    case 'stamina': return L('Out of stamina. Release duck after each bridge.', '体力见底 · 每次过桥后松开缩头');
    case 'fall': return L('A rider fell. Try a wider base.', '有人跌落 · 把底层摆稳些');
    case 'board': return L('No riders arrived. Start with riders on the roof.', '没人到站 · 先把乘客放到车顶');
    case 'mail_ducked': return L('Passed under the mail. Stand up to catch it.', '缩头错过邮袋 · 接袋时先站起');
    case 'coins': return L('Coins stayed out of reach. Stack higher and release duck after bridges.', '错过了高处金币 · 再叠高一点，过桥后松开缩头');
    case 'stack_two': return L('Stack a rider on another rider’s shoulders.', '把一名乘客放到另一名乘客肩上');
    case 'stack_three': return L('Try a third layer for more points.', '试着把乘客叠到第三层');
    default: return L('Keep a taller stack intact to the station.', '试着把更高的塔完整送到站');
  }
}

export class PokiUI {
  constructor(stage = null) {
    this.stage = stage;
    this.hitboxes = [];
    this.toast = null;
    this.polaroid = null;
    this.garageTab = 'chars';
    this.crewFocus = 'sprinter_trio';
    this.skinFocus = null;
    this.ticketCounter = null;
    this.stationWorld = 0; // 0=World 1, 1=World 2, 2=World 3
    this.resultPage = 'summary';
    this.resultAge = Infinity;
    this.reduceResultMotion = false;
    this.gradeAt = 0;
    this.awardAt = 0;
    this.awardDuration = 0.7;
    this.resultDoneAt = 0;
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
    const extraRows = (sheet.roleBonus || sheet.mail || sheet.hitchhiker || sheet.skill) ? 1 : 0;
    const lastPage = Math.floor((activeLayers - 1) / 6);
    this.coinAt = 0.16 + lastPage * 0.82 + (activeLayers - lastPage * 6) * 0.10;
    this.gradeAt = this.coinAt + (1 + extraRows) * 0.10 + 0.36;
    this.resultAge = 0;
    this.reduceResultMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    this.awardAt = this.gradeAt + 0.45;
    this.awardDuration = meta.earnedTickets > 0 ? 0.74 : 0.2;
    this.resultDoneAt = this.awardAt + this.awardDuration + 0.14;
    this.stampPending = true;
    this.awardPending = meta.earnedTickets > 0;
  }

  resultReady() { return this.resultAge >= this.resultDoneAt; }

  update(dt) {
    if (!this.resultReady()) this.resultAge += dt;
    if (this.ticketCounter) this.ticketCounter.life = _mx(0, this.ticketCounter.life - dt);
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
    else if (modal === 'score_guide') this.drawScoreGuide(ctx, leftV, rightV);
    else if (modal === 'garage') this.drawGarageModal(ctx, progress, leftV, rightV, world.level);
    else if (modal === 'result') this.drawResultModal(ctx, world, progress, resultMeta, leftV, rightV);
    else if (modal === 'perks') this.drawPerksModal(ctx, world, perkChoices, perkRerolled, leftV, rightV);
    else if (modal === 'pause') this.drawPauseModal(ctx, muted, bgmMuted, leftV, rightV, world);
    if (this.panelScale > 1) ctx.restore();

    if (this.toast && !(modal === 'result' && this.resultPage === 'summary') && (modal || world.phase !== 'running' || !(world.tunnelAlert || world.terminalBrakeActive || world.passingAlert))) {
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
    _tx(ctx, L('CABINS FULL · BOARD ON THE ROOF', '车厢已满 · 请从车顶上车'), x, 224, PETROL, F(21), _AC);
    const y = VH - 148;
    this.drawTicket(ctx, x - 145, y, 290, 86, L('▶  PLAY', '▶  出发'), isTouch ? '' : L('SPACE', '空格'));
    this.addBox('play_now', x - 145, y, 290, 86);
  }

  // Keep the roof clear between the station instruments and the boarding dock.
  drawPlayHUD(ctx, world, progress, muted, bgmMuted, leftV, rightV, isTouch, duckHeld) {
    const lv = world.level;
    const mechanics = world.isBoardingPhase() ? stationMechanics(lv) : [];
    const lx = leftV + 16;
    const rx = rightV - 16;

    const compact = rx - lx < 900;
    const headerY = compact ? Math.min(0, this.visibleTop + 8) : 0;
    ctx.save();
    ctx.translate(0, headerY);
    const inTransit = world.phase === _S0 || world.phase === 'arrived';
    if (inTransit) {
      this.ticketCounter = null;
      const alive = world.onBoardCount();
      const score = world.phase === 'arrived' ? world.finalScore : world.stationScore().total;
      const gap = world.nextRankGap(score);
      const goal = gap ? gap.label + ' ' + (score + gap.need) : 'SS';
      this.drawToyCard(ctx, lx, 14, 158, 58, { fill: PAPER, radius: 9, shadow: 3 });
      drawCrewGlyph(ctx, lx + 20, 42, 14, PETROL);
      _tx(ctx, L('CREW', '乘客'), lx + 41, 37, PETROL, F(19), _AL);
      _tx(ctx, alive + '/' + (world.departCount || alive), lx + 41, 60, INK, F(24, 1), _AL);
      const statX = lx + 166;
      this.drawToyCard(ctx, statX, 14, 158, 58, { fill: PAPER, radius: 9, shadow: 3 });
      drawIcon(ctx, 'star', statX + 20, 42, 24, '#a15c0f');
      _tx(ctx, L('SCORE', '得分'), statX + 41, 37, PETROL, F(19), _AL);
      _tx(ctx, String(score), statX + 41, 60, INK, F(24, 1), _AL);
      _tx(ctx, goal, statX + 148, 57, PETROL, F(16, 1), _AR);
    } else {
      this.drawTicketCounter(ctx, world, lx);
    }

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
    for (const slope of lv.slopes || []) {
      const x = trX0 + trW * (slope.x + slope.len / 2) / lv.distance;
      const dir = Math.sign(slope.grade);
      _ss(ctx, '#f2b277'); _lw(ctx, 2.8);
      _bp(ctx); _mt(ctx, x - 7, trY + 9 + dir * 3); _lt(ctx, x + 7, trY + 9 - dir * 3); _s0(ctx);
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
    for (const pickup of lv.roadsideStops || []) {
      const x = trX0 + trW * pickup / lv.distance;
      _bx(ctx, x - 3, trY + 7, 6, 6, 2, '#a3e6b1');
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
      const reference = lv.referenceScore ? L('  ·  REF ', '  ·  高分参考 ') + lv.referenceScore : '';
      _bx(ctx, midX - 22, 66, midW + 44, 30, 7, INK);
      const info = 'SS ' + lv.targets[3] + reference + '  ·  ' + routeCoinCount(world) + L(' COINS ⓘ', ' 枚币 ⓘ');
      _tx(ctx, info, VW / 2, 87, PAPER, F(17), _AC);
      this.addBox('score_guide', midX - 22, (compact ? 73 : 0) + 64, midW + 44, 34);
      this.drawRouteMechanics(ctx, mechanics, 101);
    }
    ctx.restore();

    let right = rx;
    if (world.phase !== 'arrived') {
      const h = isTouch ? 82 : 54;
      right = this.drawTool(ctx, 'pause', right, 14, isTouch ? 86 : 58, h, 'Ⅱ');
      if (!inTransit) {
        if (!compact) right = this.drawTool(ctx, 'open_garage', right, 14, isTouch ? 134 : 116, h, L('GARAGE', '车库'), 'wrench');
        if (!isTouch && !compact) right = this.drawTool(ctx, 'open_stations', right, 14, 96, h, L('MAP', '地图'), 'train');
        if (compact) this.drawTool(ctx, 'open_garage', right, 14, 140, h, L('GARAGE', '车库'), 'wrench');
        else this.drawTool(ctx, 'toggle_lang', right, 14, isTouch ? 86 : 58, h, isZh() ? '中' : 'EN');
      }
    }

    // 4) Running Action Warning Cue + golden timing bar (teaches players WHEN to Duck / Jump!)
    if (world.phase === _S0) {
      const ramp = lv.fixedBudget && lv.ramps?.find(r => r.x - world.trainX >= -22 && r.x - world.trainX <= 340);
      const bridge = world.tunnelAlert;
      const underBridge = bridge && !bridge.walkableDeck && bridge.dist <= 175;
      const mustDuck = underBridge || world.passingAlert || world.terminalBrakeActive;
      let cue = null;
      if (!mustDuck && world.hasCliffhanger()) {
        cue = { text: isTouch ? L('▲ TAP JUMP — PULL UP!', '▲ 点起跳极限拉回!') : L('▲ PRESS [W] — SAVE CREW!', '▲ 按 [W] 极限拉回队友!'), fill: '#DC2626', fg: WHITE };
      } else if (bridge && bridge.dist < 420 && bridge.dist > -60 && (!bridge.walkableDeck || !mustDuck)) {
        const prox = _mx(0, _mn(1, 1 - world.tunnelAlert.dist / 420));
        const actNow = world.tunnelAlert.dist <= (world.tunnelAlert.walkableDeck ? (world.tunnelAlert.jumpAt ?? 125) : 175);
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
      }
      if (!cue && ramp) {
        const distance = ramp.x - world.trainX;
        const text = distance <= 125 ? L('▲ JUMP NOW! · RAMP', '▲ 跳台 · 现在跳')
          : isTouch ? L('▲ RAMP AHEAD · GET READY', '▲ 前方跳台 · 准备起跳') : L('▲ RAMP AHEAD · W TO JUMP', '▲ 前方跳台 · 按 W 起跳');
        cue = { text, fill: PETROL, fg: PAPER, prox: Math.min(1, 1 - distance / 340) };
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
        _tx(ctx, L('STOP  +' + n + ' TICKETS · BOARD OR GO', '补给 +' + n + ' 张乘车券 · 可补员或发车'), VW / 2, 124, PAPER, F(17), _AC);
      }
      if (world.phase === 'loading') {
        this.drawFormationSign(ctx, world, lx, rx);
      }
      this.drawLoadingDock(ctx, world, lx, rx, isTouch, mechanics);
    } else if (world.phase === _S0) {
      this.drawRunningControls(ctx, world, lx, rx, isTouch, duckHeld);
    }
  }

  drawRouteMechanics(ctx, mechanics, y) {
    const font = F(14);
    ctx.font = font;
    const chips = mechanics.map(item => {
      const label = L(...item.title);
      return { label, icon: item.icon, width: ctx.measureText(label).width + 35 };
    });
    const gap = 5;
    const total = chips.reduce((sum, chip) => sum + chip.width + gap, -gap);
    let x = (VW - total) / 2;
    for (const chip of chips) {
      _bx(ctx, x, y, chip.width, 23, 6, '#e2f2e5', PETROL, 1.2);
      drawIcon(ctx, chip.icon, x + 13, y + 11, 16, PETROL);
      _tx(ctx, chip.label, x + 25, y + 16, PETROL, font, _AL);
      x += chip.width + gap;
    }
  }

  drawCounterBadge(ctx, counter, right, y) {
    const label = L(...counter.badge);
    const font = F(14);
    ctx.font = font;
    const width = ctx.measureText(label).width + 23;
    const x = right - width;
    _bx(ctx, x, y, width, 23, 5, '#c8edce');
    drawIcon(ctx, 'star', x + 10, y + 11.5, 13, '#215333');
    _tx(ctx, label, x + 19, y + 16, '#215333', font, _AL);
    return width;
  }

  drawTicketCounter(ctx, world, x) {
    const left = world.remainingBudget();
    if (this.ticketCounter?.world !== world) this.ticketCounter = { world, left, change: 0, life: 0 };
    const counter = this.ticketCounter;
    if (counter.left !== left) {
      counter.change = left - counter.left;
      counter.left = left;
      counter.life = 0.75;
    }
    this.drawToyCard(ctx, x, 14, 226, 62, { fill: PAPER, radius: 9, shadow: 3 });
    drawIcon(ctx, 'ticket', x + 23, 45, 29, PETROL);
    _tx(ctx, L('BOARDING TICKETS', '乘车券'), x + 48, 37, PETROL, F(16), _AL);
    _tx(ctx, String(left), x + 48, 63, INK, F(27, 1), _AL);
    _tx(ctx, '/ ' + world.maxBudget(), x + 117, 61, MUTED, F(18), _AR);
    if (counter.life > 0) {
      const gain = counter.change > 0;
      const mark = (gain ? '+' : '−') + _ab(counter.change);
      _bx(ctx, x + 146, 43, 67, 25, 7, gain ? '#cbead8' : AMBER);
      _tx(ctx, mark, x + 179, 62, INK, F(19, 1), _AC);
    }
  }

  drawFormationSign(ctx, world, left, right) {
    const plan = FORMATION_GUIDES[world.level.id];
    if (!world.level.fixedBudget || !plan) return;
    const width = Math.min(724, right - left - 12);
    const x = (VW - width) / 2;
    const y = VH - 172;
    const buttonWidth = Math.min(180, width / 3);
    const label = world.formationGuideOpen ? L('Hide marks', '收起站位') : L('Formation', '查看阵型');
    _bx(ctx, x, y, width, 45, 9, PETROL, INK, 3);
    _bx(ctx, x + 3, y + 3, buttonWidth - 4, 39, 7, world.formationGuideOpen ? PAPER : AMBER);
    _tx(ctx, world.formationGuideOpen ? '▾' : '▸', x + 22, y + 29, INK, F(19), _AC);
    _tx(ctx, label, x + 36, y + 29, INK, F(20), _AL);
    ctx.font = F(20);
    ctx.textAlign = _AL;
    ctx.fillStyle = PAPER;
    const hint = world.formationGuideOpen ? L(...plan.hint) : world.formationGuideSuggested
      ? L('See where each rider fits', '看看乘客适合放哪里') : '';
    if (hint) ctx.fillText(hint, x + buttonWidth + 14, y + 29, width - buttonWidth - 26);
    this.addBox('formation_guide', x, y, buttonWidth, 45);
  }

  drawLoadingDock(ctx, world, lx, rx, isTouch, mechanics) {
    const cards = world.runCards?.length ? world.runCards : (world.level.unlockedTypes || ['thin']).map(typeId => ({
      cardId: typeId, typeId, cost: world.unitCost(typeId), stock: world.getStock(typeId),
    }));
    const compact = rx - lx < 900;
    const h = 90;
    const gap = 10;
    const cols = compact ? Math.min(3, cards.length) : cards.length;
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
    const plan = world.level.fixedBudget && FORMATION_GUIDES[world.level.id];
    const canLeave = !world.grabbedPerson && (world.onBoardCount() > 0 || world.phase === 'waystation');

    _bx(ctx, lx - 16, y - 11, rx - lx + 32, actionY + actionH - y + 30, 2, INK);
    _bx(ctx, lx - 16, y - 11, rx - lx + 32, 4, 1, '#bb9f6c');
    for (let i = 0; i < cards.length; i++) {
      const slot = cards[i];
      const card = SQUAD_CARDS[slot.cardId];
      const available = (world.level.fixedBudget || slot.stock > 0) && budget >= slot.cost;
      const selected = available && world.activeSlotIdx === i;
      const x = lx + (i % cols) * (cardW + gap);
      const top = y + Math.floor(i / cols) * (h + gap);
      const match = plan && plan.marks.find(mark => mark[0] === slot.typeId);
      const fill = selected ? PAPER : available ? PETROL : '#35434b';
      const fg = selected ? INK : available ? PAPER : '#c4c5bb';
      this.drawToyCard(ctx, x, top, cardW, h, { fill, border: selected || (match && world.formationGuideOpen) ? AMBER : '#648582', radius: 11, shadow: 3 });
      const baseX = x + cardW * 0.60;
      drawPortrait(ctx, slot.typeId, x + cardW * 0.27, top + 40, 1.58);
      drawIcon(ctx, 'ticket', baseX - 20, top + 25, 18, fg);
      _tx(ctx, L(slot.cost + ' tix', slot.cost + ' 券'), baseX - 8, top + 31, fg, F(17, 1), _AL);
      if (!isTouch) {
        _bx(ctx, x + 6, top + 6, 20, 21, 5, selected ? AMBER : PAPER);
        _tx(ctx, String(i + 1), x + 16, top + 22, INK, F(16, 1), _AC);
      }
      _bx(ctx, x + 4, top + 59, cardW - 8, 27, 7, selected ? AMBER : '#113738');
      const showStock = !world.level.fixedBudget;
      const counter = counterForRole(mechanics, slot.typeId);
      const badgeW = counter ? this.drawCounterBadge(ctx, counter, x + cardW - (showStock ? 36 : 7), top + 61) + 5 : 0;
      const nameW = cardW - badgeW - (showStock ? 38 : 0);
      ctx.font = F(19);
      ctx.textAlign = _AC;
      ctx.fillStyle = selected ? INK : fg;
      ctx.fillText(card ? trCardName(card) : trRole(slot.typeId), x + nameW / 2, top + 79, nameW - 13);
      if (showStock) _tx(ctx, '×' + slot.stock, x + cardW - 11, top + 79, fg, F(16), _AR);
      this.addBox('pick_loadout_slot', x, top, cardW, h, {
        slotIdx: i, cardId: slot.cardId, typeId: slot.typeId, unitCost: slot.cost,
        unaffordable: !available, outOfStock: showStock && slot.stock <= 0,
      });
    }

    const goalX = lx + cards.length * (cardW + gap);
    if (world.level.id === 's1' && lx + cardArea - goalX > 220) {
      _tx(ctx, L('1 TICKET PER SPRINTER', '每名瘦猴消耗 1 张乘车券'), goalX + 16, y + 31, '#dcc9a0', F(18), _AL);
      const hint = world.onBoardCount() >= 3 ? L('Ready to roll!', '可以发车了')
        : L('Stack to reach the mail', '把乘客叠高，接住邮袋');
      _tx(ctx, hint, goalX + 16, y + 65, PAPER, F(24), _AL);
    }

    const canUndo = !world.grabbedPerson && world.undoStack.length > 0;
    this.drawToyBtn(ctx, undoX, actionY, undoW, actionH, { fill: canUndo ? PAPER : '#b7bab2', radius: 10, shadow: 4 });
    drawIcon(ctx, 'undo', undoX + undoW / 2, actionY + actionH / 2 - 10, 18, INK);
    _tx(ctx, L('UNDO', '撤回'), undoX + undoW / 2, actionY + actionH / 2 + 25, INK, F(17), _AC);
    this.addBox('undo', undoX, actionY, undoW, actionH, { disabled: !canUndo });
    const waiting = world.stationLine.length;
    const departHint = canLeave && waiting ? L('REFUND ' + waiting + ' WAITING', '站台 ' + waiting + ' 人退券')
      : isTouch ? '' : L('SPACE', '空格');
    this.drawTicket(ctx, goX, actionY, goW, actionH, L('▶ GO!', '▶ 发车'), departHint, canLeave);
    this.addBox('depart', goX, actionY, goW, actionH, { disabled: !canLeave });

    const needsBank = !world.level.fixedBudget && !world.adBankUsed && cards.some(slot => slot.stock > 0) && !cards.some(slot => slot.stock > 0 && budget >= slot.cost);
    if (needsBank) {
      const w = 158, by = compact ? actionY : y - 58;
      const bh = compact ? actionH : 43;
      this.drawTool(ctx, 'ad_shop_bank', lx + w, by, w, bh, L('AD  +', '广告  +') + SHOP_AD_BANK_COINS, 'videoAd');
    } else if (compact) {
      this.drawTool(ctx, 'open_garage', lx + 146, actionY, 146, actionH, L('LOOKS', '外观'), 'wrench');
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
    const lv = world.level;
    const hasCliff = world.hasCliffhanger();
    const showJump = world.canJump();
    const showDuck = lv.showCrouch !== false;
    const stamina = _mx(0, _mn(1, world.stamina ?? 1));
    const cd = world.jumpCooldown || 0;
    const needJump = Boolean(hasCliff || (world.tunnelAlert && world.tunnelAlert.walkableDeck && world.tunnelAlert.dist < 460));
    const needDuck = Boolean((world.tunnelAlert && !world.tunnelAlert.walkableDeck && world.tunnelAlert.dist < 480) || world.terminalBrakeActive);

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
      // Keep the control readable while a jump can be buffered.
      _ga(ctx,1);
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
    if (!passed) next = {
      id: level.isEndless ? 'start_endless' : 'retry',
      label: !level.isEndless && world.departSnapshot?.people.length ? L('RETRY WITH CREW', '保留阵型重试') : L('RETRY', '重试'),
    };
    else if (level.isDaily) next = { id: 'open_stations', label: L('STATION MAP', '返回地图') };
    else if (level.isEndless) next = { id: 'endless_next_wave', label: L('NEXT WAVE', '下一波') };
    else if (meta.gate) next = { id: 'open_gate_map', label: L('FIND S MEDALS', '回站点冲 S') };
    else if (meta.unlockedStation > level.index + 1) next = {
      id: 'next_level', label: L('NEW CHAPTER', '进入新区'), idx: meta.unlockedStation - 1,
    };
    else if (level.id === LEVELS[LEVELS.length - 1].id) next = { id: 'open_stations', label: L('CAMPAIGN RECORD', '查看主线战绩') };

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
    const tip = rank.idx < 3 ? arrivalTipText(world.arrivalTip()) : '';
    const level = world.level;
    const sheet = world.scoreReceipt || world.stationScore();
    const activeLayers = sheet.layers
      .map((count, i) => ({ n: i + 1, count }))
      .filter(row => row.count > 0);
    const displayRows = activeLayers.length ? activeLayers : [{ n: 1, count: 0 }];
    const pages = Math.ceil(displayRows.length / 6);
    const autoPage = Math.floor(Math.max(0, this.resultAge - 0.16) / 0.82);
    const page = this.layerPage == null ? Math.min(pages - 1, autoPage) : this.layerPage % pages;
    const counts = displayRows.slice(page * 6, page * 6 + 6);
    const extra = (sheet.roleBonus || 0) + sheet.mail + (sheet.hitchhiker || 0) + (sheet.skill || 0);
    const coinY = 104 + Math.min(displayRows.length, 6) * 25;
    const totalY = coinY + (extra ? 60 : 36);
    const gradeY = totalY + 42, awardY = gradeY + 24, mainY = awardY + 66;
    const w = 704, h = mainY + 120, x = (VW - w) / 2;
    const offset = this.reduceResultMotion ? 0 : 18 * Math.max(0, 1 - this.resultAge / 0.18) ** 2;
    const y = (VH - h) / 2 + offset;
    const left = x + 31, right = x + w - 34;
    this.resultPaper(ctx, x, y, w, h, 49, totalY - 22, passed ? PETROL : '#784335');
    const station = world.level.isDaily ? L('DAILY EXPRESS', '每日快车') : world.level.isEndless
      ? L('ENDLESS ', '无尽 ') + world.level.wave : String(world.level.index).padStart(2, '0') + ' / ' + trStationTitle(world.level);
    const chapter = passed && !world.level.isDaily && !world.level.isEndless && world.level.index % 6 === 0
      ? (world.level.index === 18 ? L('MAIN LINE COMPLETE · 18/18', '主线完成 · 18/18') : L('CHAPTER COMPLETE · 6/6', '本章完成 · 6/6')) : '';
    const headline = passed ? (chapter || station) : tip;
    ctx.fillStyle = PAPER; ctx.font = F(passed ? 25 : 21); ctx.textAlign = _AL;
    ctx.fillText(headline, left, y + 34, right - left);
    _tx(ctx, L('BOARDING LAYER', '发车层数'), left, y + 78, PETROL, F(17), _AL);
    _tx(ctx, L('RIDERS HOME × UNIT', '到站人数 × 单人分'), x + 332, y + 78, PETROL, F(17), _AC);
    _tx(ctx, L('POINTS', '得分'), right, y + 78, PETROL, F(17), _AR);
    const reveal = (at, draw) => {
      if (this.resultAge <= at) return;
      const k = this.reduceResultMotion ? 1 : Math.min(1, (this.resultAge - at) / 0.14);
      ctx.save();
      ctx.globalAlpha = (ctx.globalAlpha ?? 1) * k;
      ctx.translate(0, 7 * (1 - k) * (1 - k));
      draw(k);
      ctx.restore();
    };
    counts.forEach(({ n, count }, i) => {
      const rowY = y + 104 + i * 25, ink = count ? INK : '#63716c';
      reveal(0.16 + page * 0.82 + i * 0.10, () => {
        if (i % 2 === 0) _bx(ctx, x + 22, rowY - 19, w - 44, 24, 3, '#e9eadc');
        _tx(ctx, L('Layer ' + n, '第 ' + n + ' 层'), left, rowY, ink, F(20), _AL);
        _tx(ctx, count + ' × ' + layerPoints(n), x + 332, rowY, ink, F(20), _AC);
        _tx(ctx, '+' + count * layerPoints(n), right, rowY, ink, F(21), _AR);
      });
    });
    const coinsAt = this.coinAt ?? 0;
    reveal(coinsAt, () => {
      const coins = sheet.routeCoins + ' / ' + sheet.routeMax + (sheet.bonusCoins ? L('  +' + sheet.bonusCoins + ' bonus', '  额外 +' + sheet.bonusCoins) : '');
      _tx(ctx, L('COINS COLLECTED', '带回金币'), left, y + coinY, PETROL, F(18), _AL);
      _tx(ctx, coins, x + 332, y + coinY, INK, F(22), _AC);
      _tx(ctx, '+' + sheet.gold, right, y + coinY, INK, F(21), _AR);
    });
    if (extra) reveal(coinsAt + 0.10, () => {
      const parts = [
        sheet.roleBonus ? L('Role perks', '角色特技') : '',
        sheet.mail ? L('Mail +10', '邮袋+10') : '',
        sheet.hitchhiker ? L('Scoop', '捞客') : '',
        sheet.skill ? L('Driving', '驾驶技巧') : '',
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
      ctx.fillStyle = '#cce4d7'; ctx.font = F(17); ctx.textAlign = _AC;
      ctx.fillText((passed && tip) || goal, x + w / 2 + 19, y + gradeY, 425);
      const scale = 1 + (1 - k) * 0.35;
      ctx.translate(right - 4, y + gradeY - 9); ctx.scale(scale, scale);
      _tx(ctx, rank.name, 0, 11, AMBER, F(28), _AR);
    });
    const earned = meta.earnedTickets || 0;
    const walletAfter = meta.walletAfter ?? progress.wallet(level.isEndless);
    const walletBefore = meta.walletBefore ?? Math.max(0, walletAfter - earned);
    reveal(this.awardAt, () => {
      const p = _mn(1, _mx(0, (this.resultAge - this.awardAt) / this.awardDuration));
      const paid = Math.floor(earned * (1 - (1 - p) ** 2));
      const balance = p >= 1 ? walletAfter : walletBefore + paid;
      const by = y + awardY;
      _bx(ctx, x + 23, by, w - 46, 36, 7, '#ffe3a6');
      drawCoinGlyph(ctx, left + 11, by + 18, 10);
      _tx(ctx, L('GOLD +', '金币到账 +') + paid, left + 29, by + 25, INK, F(23), _AL);
      _tx(ctx, (level.isEndless ? L('Endless wallet ', '无尽金币 ') : L('Campaign wallet ', '主线金币 ')) + balance, right - 4, by + 24, PETROL, F(19), _AR);
      if (earned > 0 && p < 1 && !this.reduceResultMotion) {
        for (let i = 0; i < 4; i++) {
          const travel = p * 1.42 - i * 0.14;
          if (travel <= 0 || travel >= 1) continue;
          drawCoinGlyph(ctx, x + 255 + travel * 222, by + 23 - _sn(travel * _PI) * 15, 7);
        }
      }
    });
    if (!passed || this.resultReady()) {
      this.resultAction(ctx, next.id, next.label + (passed ? '  ▶' : ''), x + 24, y + mainY, w - 48, 56, 'ticket', { primary: true, idx: next.idx });
    }
    if (!this.resultReady()) return;
    const card = SQUAD_CARDS[meta.unlockedCard];
    const newItems = [
      meta.unlockedSkin ? L('Paint unlocked · ', '获得涂装 · ') + trSkinName(meta.unlockedSkin) : '',
      meta.endlessOpened ? L('Endless mode unlocked', '无尽模式已开放') : '',
      card ? L('Unlocked · ', '首通解锁 · ') + trCardName(card) : '',
    ].filter(Boolean).join('  ·  ');
    const gate = meta.gate;
    const gateText = gate ? L('Chapter gate · ' + gate.medals + '/' + gate.required + ' S medals',
      '新区门禁 · 已获 S 级 ' + gate.medals + '/' + gate.required + ' 关') : '';
    const note = gateText || newItems ||
      (meta.hasHistory ? L('Previous best reward ' + meta.previousReward + ' gold', '本站历史最高奖励 ' + meta.previousReward + ' 金币') : '');
    if (note) _tx(ctx, note, left, y + awardY + 55, PETROL, F(19), _AL);
    this.resultAction(ctx, 'result_details', L('Trip details', '行程明细'), x + 24, y + mainY + 61, 194, 50);
    if (meta.endlessOpened) {
      this.resultAction(ctx, 'start_endless', L('Try Endless', '试试无尽'), x + 227, y + mainY + 61, 181, 50, 'outline');
    } else if (passed && !level.isEndless && world.departSnapshot) {
      this.resultAction(ctx, 'retry', L('Tweak crew', '保留阵型'), x + 227, y + mainY + 61, 181, 50, 'outline');
    }
    if (meta.gateAdAvailable) {
      this.resultAction(ctx, 'ad_chapter_gate', L('Ad · Open chapter', '广告 · 开放新区'), right - 240, y + mainY + 61, 246, 50, 'outline', { station: gate.station });
    } else if (meta.unlockedSkin) {
      this.resultAction(ctx, 'open_paint', L('View paint', '查看涂装'), right - 240, y + mainY + 61, 246, 50, 'outline', { skinId: meta.unlockedSkin.id });
    } else {
      this.resultAction(ctx, 'open_garage', L('Collection', '外观收藏'), right - 240, y + mainY + 61, 246, 50, 'outline');
    }
    if (pages > 1 && this.resultAge >= this.gradeAt) this.resultAction(ctx, 'layer_page', (page + 1) + '/' + pages + ' ›', x + 169, y + 50, 81, 38, 'link', { nextPage: (page + 1) % pages });
  }

  drawScoreGuide(ctx, left, right) {
    this.drawBackdrop(ctx, left, right);
    const w = 658, h = 296, x = (VW - w) / 2, y = (VH - h) / 2;
    this.resultPaper(ctx, x, y, w, h, 72, 280);
    _tx(ctx, L('HOW TO SCORE', '本站怎么得分'), x + 25, y + 47, PAPER, F(30), _AL);
    this.drawCircleBtn(ctx, 'close_modal', x + w - 35, y + 35, 20, null, { fill: PAPER, label: '✕' });
    _tx(ctx, L('Riders score their boarding layer', '到站乘客按发车层数得分'), x + 25, y + 112, PETROL, F(20), _AL);
    LAYER_POINTS.forEach((points, i) => {
      const cx = x + 72 + i * 118;
      const label = i === LAYER_POINTS.length - 1 ? L('LAYER 5+', '5 层及以上') : L('LAYER ' + (i + 1), '第 ' + (i + 1) + ' 层');
      _tx(ctx, label, cx, y + 151, PETROL, F(17), _AC);
      _tx(ctx, '+' + points, cx, y + 187, INK, F(34), _AC);
    });
    _tx(ctx, L('Coins score when brought home', '带回的金币按种类加分'), x + 25, y + 224, PETROL, F(22), _AL);
    Object.entries(COIN_TYPES).forEach(([type, coin], i) => {
      const cx = x + 46 + i * 191;
      drawCollectibleCoin(ctx, type, cx, y + 257, 13);
      _tx(ctx, L(coin.en, coin.zh) + ' +' + coin.points, cx + 22, y + 265, INK, F(21), _AL);
    });
  }

  drawResultDetails(ctx, world, progress, meta, passed) {
    const w = 704, h = 546, x = (VW - w) / 2, y = (VH - h) / 2;
    const earned = meta.earnedTickets || 0;
    const rank = world.rankOf(world.finalScore);
    this.resultPaper(ctx, x, y, w, h, 73, 220);
    _tx(ctx, L('TRIP DETAILS', '行程明细'), x + 28, y + 48, PAPER, F(32), _AL);
    this.resultAction(ctx, 'result_summary', L('‹ Back', '‹ 返回'), x + w - 139, y + 3, 123, 65, 'back', { primary: true });

    _tx(ctx, L('SCORE', '得分'), x + 30, y + 120, PETROL, F(21), _AL);
    _tx(ctx, String(world.finalScore), x + 157, y + 124, INK, F(32), _AL);
    const sum = world.scoreReceipt || world.stationScore();
    const formula = L('Riders ', '乘客 ') + sum.crew + (sum.roleBonus ? L(' +' + sum.roleBonus + ' role', ' +' + sum.roleBonus + ' 角色') : '') + L(' + gold ', ' + 金币 ') + sum.gold + (sum.hitchhiker ? L(' +' + sum.hitchhiker + ' scoop', ' +' + sum.hitchhiker + ' 捞客') : '') + (sum.mail ? L(' +10 mail', ' +10 邮袋') : '') + (sum.skill ? L(' +' + sum.skill + ' skill', ' +' + sum.skill + ' 技巧') : '');
    ctx.fillStyle = INK; ctx.font = F(18); ctx.textAlign = _AL;
    ctx.fillText(formula, x + 252, y + 120, 326);

    _tx(ctx, rank.name, x + w - 32, y + 124, PETROL, F(30), _AR);
    const banked = world.bankedTowerCoins();
    const lost = world.skyRings.filter(coin => coin.lost).length;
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
    const ref = world.level.referenceScore ? L('  ·  Reference ', '  ·  高分参考 ') + world.level.referenceScore : '';
    _tx(ctx, 'SS ' + world.level.targets[3] + ref, x + 30, y + 293, INK, F(21), _AL);
    _tx(ctx, world.level.targets.map((n, i) => ['B', 'A', 'S', 'SS'][i] + ' ' + n).join('     '), x + 30, y + 321, PETROL, F(19), _AL);

    const wallet = progress.wallet(world.level.isEndless);
    _tx(ctx, L('Trip reward ', '本次奖励 ') + (meta.runReward || 0), x + 30, y + 354, PETROL, F(18), _AL);
    _tx(ctx, L('Record gain +', '纪录差额 +') + earned + L('  ·  Balance ', '  ·  余额 ') + wallet, x + 30, y + 383, PETROL, F(18), _AL);
    const actions = [];
    if (passed) actions.push(world.level.isEndless ? ['open_stations', L('Station map', '站点地图')] : ['retry', L('Retry', '重试本关')]);

    if (this.polaroid?.img) actions.push(['save_polaroid', L('Save photo', '保存纪念照')]);
    if (world.departSnapshot && !passed && !world.level.fixedBudget) actions.push(['ad_retry_tweak', L('Ad · Retry with supplies', '广告 · 补员重试')]);
    const cell = (w - 66) / 2;
    actions.forEach(([id, text], i) => this.resultAction(ctx, id, text, x + 28 + i % 2 * (cell + 10), y + 394 + Math.floor(i / 2) * 64, cell, 64, 'outline'));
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
      const guide = FORMATION_GUIDES[lv.id];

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
      ctx.fillText(trStationTitle(lv), x + 12, y + 49, cardW - 24);

      // Hazard / Biome rule line
      ctx.font = F(12);
      const rewardCard = SQUAD_CARDS[STATION_CARD_REWARDS[lv.id]];
      const paint = TRAIN_SKINS.find(item => item.station === lv.index);
      const unlock = rewardCard ? trCardName(rewardCard) : paint ? trSkinName(paint) : '';
      ctx.fillText(unlock ? L('Clear unlocks · ', '首通解锁 · ') + unlock : L(...guide.hint), x + 12, y + 69, cardW - 24);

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
          : lv.maxWeight + L(' TICKETS · GOAL ', ' 张乘车券 · 达标 ') + lv.targets[0],
          x + cardW / 2, y + cardH - 19
        );
        this._ab('pick_level', x, y, cardW, cardH, { idx: i });
      } else {
        _bx(ctx, x + 10, y + cardH - 36, cardW - 20, 26, 9, _C16, _C21, 1.4);
        _di(ctx, 'lock', x + 22, y + cardH - 23, 12, '#0369A1');
        const gate = progress.chapterGate(lv.index);
        _tx(ctx, gate ? L(gate.medals + '/' + gate.required + ' S MEDALS', 'S 级 ' + gate.medals + '/' + gate.required + ' 关')
          : L('Clear #' + i, '通关第 ' + i + ' 站'), x + 36, y + cardH - 19, '#0369A1', F(10.5), _AL);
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
        : L('CLEAR #' + ENDLESS_UNLOCK_STATION + ' TO UNLOCK', '通关第 ' + ENDLESS_UNLOCK_STATION + ' 站解锁'),
      ex2 + halfBW / 2, ey + 42
    );
    if (endlessOpen) this._ab('start_endless', ex2, ey, halfBW, 54);
  }

  drawGarageModal(ctx, progress, leftV, rightV, level) {
    this.drawBackdrop(ctx, leftV, rightV);
    const w = 704, h = 540, x = (VW - w) / 2, y = (VH - h) / 2;
    this.resultPaper(ctx, x, y, w, h, 70, 326);
    const endless = this.garageTab === 'endless';
    _tx(ctx, endless ? L('ENDLESS COLLECTION', '无尽外观') : L('CAMPAIGN COLLECTION', '主线外观'), x + 25, y + 45, PAPER, F(29), _AL);
    drawCoinGlyph(ctx, x + 474, y + 34, 10);
    _tx(ctx, String(progress.wallet(endless)), x + 492, y + 43, AMBER, F(24), _AL);
    const progressLabel = endless ? L('Best wave ', '最高波次 ') + progress.data.bestEndlessWave
      : progress.medalCount() + ' S  ·  ' + progress.masteryCount() + ' SS';
    _tx(ctx, progressLabel, x + w - 98, y + 42, PAPER, F(17), _AR);
    this.drawCircleBtn(ctx, 'close_modal', x + w - 33, y + 34, 21, null, { fill: PAPER, label: '✕' });
    const tabs = [
      ['chars', L('Crew looks', '角色外观')],
      ['paint', L('Train paint', '主线涂装')],
    ];
    if (progress.isEndlessUnlocked()) tabs.push(['endless', L('Endless paint', '无尽涂装')]);
    const tabW = (w - 48) / tabs.length;
    tabs.forEach(([tab, text], i) =>
      this.resultAction(ctx, 'garage_tab', text, x + 24 + i * tabW, y + 86, tabW - 7, 47,
        tab === this.garageTab ? 'ticket' : 'outline', { tab }));
    if (this.garageTab === 'chars') this.drawRiderCollection(ctx, progress, x, y, w, level);
    else this.drawPaintCollection(ctx, progress, x, y, w, endless);
  }

  drawRiderCollection(ctx, progress, x, y, w, level) {
    const focus = SQUAD_CARDS[this.crewFocus] || SQUAD_CARD_LIST[0];
    const mechanics = level ? stationMechanics(level) : [];
    const cw = (w - 48) / SQUAD_CARD_LIST.length;
    SQUAD_CARD_LIST.forEach((card, i) => {
      const available = progress.isRoleUnlocked(card.id);
      const bx = x + 24 + i * cw;
      _bx(ctx, bx, y + 153, cw - 8, 104, 10, card.id === focus.id ? AMBER : available ? WHITE : SLATE, INK, 2);
      drawPortrait(ctx, card.typeId, bx + (cw - 8) / 2, y + 191, 1.62);
      _tx(ctx, trCardName(card), bx + (cw - 8) / 2, y + 238, INK, F(18), _AC);
      this.addBox('focus_crew', bx, y + 153, cw - 8, 104, { cardId: card.id });
    });
    const skin = RIDER_SKINS.find(item => item.typeId === focus.typeId);
    const state = progress.cosmeticState(skin.id);
    const counter = counterForRole(mechanics, focus.typeId);
    _tx(ctx, trCardName(focus) + '  ·  ' + focus.cost + L(' boarding tickets', ' 张乘车券'), x + 26, y + 302, INK, F(25), _AL);
    if (counter) this.drawCounterBadge(ctx, counter, x + w - 28, y + 274);
    _tx(ctx, L(...focus.specialty), x + 26, y + 337, PETROL, F(21), _AL);
    _bx(ctx, x + 24, y + 365, w - 48, 138, 11, '#f8eacb', '#b3976a', 2);
    drawPortrait(ctx, focus.typeId, x + 74, y + 428, 2.35);
    _bx(ctx, x + 106, y + 384, 20, 20, 6, skin.color, INK, 1.5);
    _tx(ctx, L(...skin.name), x + 139, y + 405, INK, F(25), _AL);
    const need = !state.unlockedRole ? L('Joins at station ', '角色登场站 ') + focus.station
      : this.collectionPrice(skin, false);
    _tx(ctx, state.owned ? L('Collected', '已收藏') : need, x + 139, y + 441, PETROL, F(19), _AL);
    this.drawCosmeticAction(ctx, state, skin, x + w - 238, y + 448);
  }

  drawPaintCollection(ctx, progress, x, y, w, endless) {
    const equipped = progress.getActiveSkin(endless);
    const options = TRAIN_SKINS.filter(skin => progress.cosmeticState(skin.id, endless));
    const skin = options.find(paint => paint.id === this.skinFocus) || equipped;
    const state = progress.cosmeticState(skin.id, endless);
    _tx(ctx, trSkinName(skin), x + 26, y + 177, INK, F(29), _AL);
    if (this.stage) {
      const img = this.stage.trainPreview(skin);
      const scale = Math.min((w - 88) / img.width, 137 / img.height);
      ctx.drawImage(img, x + (w - img.width * scale) / 2, y + 181, img.width * scale, img.height * scale);
    }
    const status = skin.station ? L('Clear station ' + skin.station, '通关第 ' + skin.station + ' 站')
      : skin.wave ? L('Clear Endless wave ' + skin.wave, '完成无尽第 ' + skin.wave + ' 波')
      : skin.price ? this.collectionPrice(skin, endless)
      : L('Starter paint', '初始涂装');
    _tx(ctx, state.equipped ? L('Equipped', '已装备') : status, x + 26, y + 358, PETROL, F(21), _AL);
    const gap = 8, bw = (w - 48 - gap * (options.length - 1)) / options.length;
    options.forEach((paint, i) => {
      const bx = x + 24 + i * (bw + gap);
      _bx(ctx, bx, y + 403, bw, 95, 9, paint.id === skin.id ? AMBER : progress.isSkinUnlocked(paint.id, endless) ? WHITE : SLATE, INK, 1.6);
      _bx(ctx, bx + 10, y + 416, bw - 20, 23, 6, paint.bodyTop, paint.bodyBot, 1.6);
      ctx.fillStyle = INK; ctx.font = F(17); ctx.textAlign = _AC;
      ctx.fillText(trSkinName(paint), bx + bw / 2, y + 468, bw - 12);
      this.addBox('focus_paint', bx, y + 403, bw, 95, { skinId: paint.id });
    });
    if (!state.equipped) this.drawCosmeticAction(ctx, state, skin, x + w - 238, y + 336);
  }

  collectionPrice(skin, endless) {
    const gate = endless ? L('Wave ' + skin.minWave, '无尽第 ' + skin.minWave + ' 波')
      : skin.medals + ' S' + (skin.mastery ? ' · ' + skin.mastery + ' SS' : '');
    return gate + L(' · ' + skin.price + ' gold', ' · ' + skin.price + ' 金币');
  }

  drawCosmeticAction(ctx, state, skin, x, y) {
    if (!state.owned && !state.canBuy) return;
    const text = state.equipped ? L('Use original', '换回原装')
      : state.owned ? L('Equip', '装备') : L('Buy · ' + skin.price + ' G', '购买 · ' + skin.price + ' 金币');
    this.resultAction(ctx, 'equip_cosmetic', text, x, y, 208, 46, 'ticket', { skinId: skin.id });
  }

  /** Choose a perk between endless waves. */
  drawPerksModal(ctx, world, choices, perkRerolled, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 696; const ch = 432;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
    this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, border: _C14, radius: 28, shadow: 8 });

    _tx(ctx, L(`WAYSTATION · WAVE ${(world.level.wave || 1) + 1}`, `补给驿站 · 第 ${(world.level.wave || 1) + 1} 波`), cx + cw / 2, cy + 42, INK, F(23), _AC);
    _fs(ctx,MUTED); _fn(ctx,`800 12px ${FONT}`);
    _ft(ctx,
      L('CHOOSE ONE PERK', '选择一项强化'),
      cx + cw / 2, cy + 62
    );

    const gap = 16;
    const pw = _fl((cw - 56 - gap * 2) / 3);
    const ph = 258;
    (choices || []).slice(0, 3).forEach((chItem, i) => {
      const px = cx + 28 + i * (pw + gap);
      const py = cy + 80;
      const choice = chItem && chItem.kind ? chItem : { kind: 'perk', perk: chItem };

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
