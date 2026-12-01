import { VEHICLES, vehicleById } from '../core/vehicles.js';
// Poki Polished Tactile UI — Clean Vector Craftsmanship + Ultra-Short Universal Hints (1-3 Words)
import { LEVELS, WORLDS, pickRunTitle, TRAIN_SKINS, RIDER_SKINS, STATION_CARD_REWARDS, ENDLESS_UNLOCK_STATION, SQUAD_CARDS, SQUAD_CARD_LIST } from '../core/levels.js';
import { LAYER_POINTS, ON_TIME_POINTS, layerPoints } from '../core/physics.js';
import { COIN_TYPES } from '../core/coins.js';
import { stationMechanics, counterForRole } from '../core/formations.js';
import { VW, VH, FONT, MONO, rrect, drawCollectibleCoin, drawPortrait } from '../core/render.js';
import { drawIcon } from '../core/icons.js';
import {
  isZh, L, trCardName, trSkinName, trWorldName, trStationTitle,
} from '../core/i18n.js';
const _X6='rgba(22,63,71, 0.86)',_X7='rgba(22,63,71, 0.88)',_X8='rgba(22,63,71, 0.90)',_X9='rgba(255,255,255,0.24)',_X10='rgba(255, 255, 255, 0.22)',_X11='rgba(255,255,255,0.16)';
const _X0='rgba(22,63,71, 0.22)',_X1='rgba(255, 255, 255, 0.24)',_X2='rgba(255, 255, 255, 0.26)',_X3='rgba(22,63,71, 0.56)',_X4='rgba(255, 255, 255, 0.12)',_X5='rgba(255,255,255,0.22)';
const _S0='running',_S1='loading';
const _R0='rgba(22,63,71, 0.78)';
const _AC='center',_AL='left',_AR='right',_RD='round';
const _C0='#163F47',_C1='#FFB82E',_C2='#38BDF8',_C3='#22C55E',_C4='#FEF08A',_C5='#FFB82E',_C6='#EF4444',_C7='#FFF6E3',_C8='#163F47',_C9='#e7e5d8',_C10='#163F47',_C11='#163F47',_C12='#163F47',_C13='#e7e5d8',_C14='#163F47',_C15='#FFF6E3',_C16='#FFF6E3',_C17='#FFF6E3',_C18='#163F47';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, hypot: _hy, sqrt: _sq } = Math;

function drawCoinGlyph(ctx, cx, cy, r = 6) {
  _sv(ctx);
  ctx.fillStyle = _C1;
  ctx.strokeStyle = _C0;
  ctx.lineWidth = 1.6;
  _bp(ctx); ctx.arc(cx, cy, r, 0, _PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#163F47';
  ctx.lineWidth = 1.2;
  _bp(ctx); ctx.arc(cx, cy, r * 0.56, 0, _PI * 2); ctx.stroke();
  _r(ctx);
}

const F = (n, m) => `900 ${n}px ${m ? MONO : FONT}`;
function _tx(c, s, x, y, fill, f, al, maxWidth) {
  if (fill) c.fillStyle = fill;
  if (f) c.font = f;
  if (al) c.textAlign = al;
  if (maxWidth) c.fillText(s, x, y, maxWidth);
  else c.fillText(s, x, y);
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
const _C19="#FFB82E",_C20="#163F47",_C21="#163F47",_C22="#163F47",_C23="#FFF6E3",_C24="#FFF6E3",_C25="#FFF6E3",_C26="#EEF2FF";
function _st(c,s,w){c.strokeStyle=s;if(w)c.lineWidth=w;c.stroke();}
function _bx(c, x, y, w, h, r, fill, st, lw) {
  rrect(c, x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (st) { c.strokeStyle = st; if (lw) c.lineWidth = lw; c.stroke(); }
}

const INK = '#163F47';
const PAPER = '#FFF6E3';
const PETROL = '#163F47';
const AMBER = '#FFB82E';
const WHITE = '#FFF6E3';
const SLATE = '#e7e5d8';
const RECESS = '#efe5d0';
const PAPER_EDGE = '#c7b68e';
const SELECTED = '#ffe9b4';
const SUCCESS = '#d7eedf';
const CAUTION = '#ffd9cd';
const CORAL = '#ef4444';
const TEAL = '#22c55e';
const PANEL_HEADER = 68;
const PANEL_SIZES = { stations: [840, 550], garage: [760, 540], pause: [744, 490], score_guide: [748, 440], endless_vehicle: [760, 482], wreck: [520, 430] };
const VEHICLE_TRAITS = {
  scooter: ['Quick flips', '空翻灵巧'], moto: ['Strong launch', '起步爆发'],
  trike: ['Steady with tall stacks', '稳载高塔'], car: ['Smashes crates at speed', '高速破箱'],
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

function arrivalTipText(reason, hasSumo) {
  const base = hasSumo ? L(' Use Sumo as the base.', ' · 可用胖叔打底') : '';
  switch (reason) {
    case 'crash': return L('Countersteer when the red warning appears.', '出现红色预警时反打，把车轮压回轨道。');
    case 'king_fell': return L('The King fell. Seat him on a stable tower.', '国王摔落 · 让国王坐稳塔顶') + base;
    case 'king_clash': return L('Rival kings clashed. Seat them apart.', '王不见王 · 将两位国王分开');
    case 'slope': return L('A tower shifted on the hill. Build a wider base.', '坡道甩散了人塔 · 加宽塔底') + base;
    case 'brake': return L('Grip broke under braking. Duck into the stop.', '急刹时松手了 · 进站前按住缩头');
    case 'downhill': return L('The stack tipped downhill. Brake before the descent.', '下坡晃散了高塔 · 下坡前刹车') + base;
    case 'tip': return L('The tower tipped. Brake and duck as it wobbles.', '高塔翻散了 · 摇晃时刹车并缩头') + base;
    case 'bridge': return L('Duck before the low bridge reaches the roof.', '撞到限高桥 · 桥到车头前按住缩头');
    case 'landing': return L('Hard landing. Level out before contact.', '落地震散高塔 · 轻调车头后再着地');
    case 'rock': return L('A wheel hit the rock. Build speed before the crest.', '车轮磕上暗石 · 到坡顶前加速');
    case 'crate': return L('Crate hit. Accelerate to smash it.', '木箱颠散高塔 · 提前加速撞碎木箱');
    case 'accelerate': return L('The launch threw riders back. Ease off the throttle.', '起步甩落乘客 · 适时松开油门') + base;
    case 'fall': return L('A rider fell. Try a wider base.', '有人跌落 · 把底层摆稳些');
    case 'board': return L('No riders arrived. Start with riders on the roof.', '没人到站 · 先把乘客放到车顶');
    case 'mail_ducked': return L('Passed under the mail. Stand up to catch it.', '缩头错过邮袋 · 接袋时先站起');
    case 'coins': return L('Stack higher or build speed before the ramp.', '错过高处玩具 · 叠高一点，或在坡前加速');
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
    this.stationWorld = 0; // 0=World 1, 1=World 2, 2=World 3
    this.endlessDraft = null;
    this.panelScale = 1;
    this.resultAge = Infinity;
    this.reduceResultMotion = false;
    this.gradeAt = 0;
    this.awardAt = 0;
    this.awardDuration = 0.7;
    this.resultDoneAt = 0;
    this.keyboardFocus = false;
    this.focusByScreen = new Map();
    this.scoreGains = [];
    this.scorePulse = 0;
  }

  setPolaroid(img, caption) {
    this.polaroid = img ? { img, caption: caption || '' } : null;
  }

  showToast(text, dur = 1.9) {
    this.toast = { text, life: dur, maxLife: dur };
  }

  beginResult(meta = {}) {
    this.hitboxes.length = 0;
    this.focusByScreen.delete('result');
    this.reduceResultMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    this.gradeAt = 0.55;
    this.awardAt = 0.80;
    this.awardDuration = 0.30;
    this.resultDoneAt = 1.10;
    this.resultAge = 0;
    this.stampPending = true;
    this.awardPending = meta.earnedGold > 0;
  }

  resultReady() { return this.resultAge >= this.resultDoneAt; }

  skipResult() {
    this.resultAge = this.resultDoneAt;
    this.stampPending = false;
    this.awardPending = false;
  }

  clearScoreGains() {
    this.scoreGains.length = 0;
    this.scorePulse = 0;
    this.clockGain = 0;
    this.clockFlash = 0;
  }

  addScoreGain(origin, gain, pending, label, time) {
    if (!(gain > 0)) return;
    if (this.scoreGains.length >= 4) this.scoreGains.shift();
    this.scoreGains.push({ ...origin, gain, pending, label, age: 0 });
    if (!pending) this.scorePulse = 0.24;
    if (time) {
      this.clockGain = (this.clockFlash ? this.clockGain : 0) + time;
      this.clockFlash = 0.62;
    }
  }

  update(dt) {
    if (!this.resultReady()) this.resultAge = Math.min(this.resultDoneAt, this.resultAge + dt);
    if (this.toast) {
      this.toast.life -= dt;
      if (this.toast.life <= 0) this.toast = null;
    }
    this.scorePulse = Math.max(0, this.scorePulse - dt);
    this.clockFlash = Math.max(0, (this.clockFlash || 0) - dt);
    for (let i = this.scoreGains.length - 1; i >= 0; i--) {
      const effect = this.scoreGains[i];
      const previous = effect.age;
      effect.age += dt;
      if (!effect.pending && previous < 0.54 && effect.age >= 0.54) this.scorePulse = 0.16;
      if (effect.age >= 0.59) this.scoreGains.splice(i, 1);
    }
  }

  _gp(c,x,y,w,h,o){return this.drawGlassPill(c,x,y,w,h,o);}
  _ab(id,x,y,w,h,d){return this.addBox(id,x,y,w,h,d);}
  _tb(c,x,y,w,h,o){return this.drawToyBtn(c,x,y,w,h,o);}
  _tc(c,x,y,w,h,o){return this.drawToyCard(c,x,y,w,h,o);}
  addBox(id, x, y, w, h, extra = {}) {
    this.hitboxes.push({ id, x, y, w, h, ...extra });
  }

  hitTest(vx, vy, includeDisabled = false) {
    if (this.panelScale !== 1) {
      vx = VW / 2 + (vx - VW / 2) / this.panelScale;
      vy = VH / 2 + (vy - VH / 2) / this.panelScale;
    }
    for (let i = this.hitboxes.length - 1; i >= 0; i--) {
      const b = this.hitboxes[i];
      if (b.disabled && !includeDisabled) continue;
      if (vx >= b.x && vx <= b.x + b.w && vy >= b.y && vy <= b.y + b.h) return b;
    }
    return null;
  }

  acceptsInput(world, uiMode, modal) {
    return this.drawnWorld === world && this.drawnMode === uiMode && this.drawnModal === modal &&
      this.drawnPhase === world.phase;
  }

  focusKey(box) {
    return box.focusKey || `${box.id}:${box.idx ?? box.worldIdx ?? box.tab ?? box.slotIdx ?? box.vehicleId ?? box.cardId ?? box.skinId ?? ''}`;
  }

  focusedMenuBox() {
    if (!this.keyboardFocus || !this.focusScreen) return null;
    const key = this.focusByScreen.get(this.focusScreen);
    const available = box => !box.disabled && !box.hold;
    return this.hitboxes.find(box => available(box) && this.focusKey(box) === key)
      || this.hitboxes.find(box => available(box) && box.primary)
      || this.hitboxes.find(available) || null;
  }

  moveMenuFocus(direction, fromDefault = false) {
    if (!this.focusScreen) return;
    const boxes = this.hitboxes.filter(box => !box.disabled && !box.hold);
    if (!boxes.length) return;
    boxes.sort((a, b) => Number(Boolean(b.primary)) - Number(Boolean(a.primary)) ||
      (this.drawnModal === 'result' ? Number(a.id === 'save_polaroid') - Number(b.id === 'save_polaroid') : a.y - b.y || a.x - b.x));
    const current = this.focusedMenuBox();
    const index = current ? boxes.indexOf(current) : fromDefault ? 0 : direction > 0 ? -1 : 0;
    const next = boxes[(index + direction + boxes.length) % boxes.length];
    this.keyboardFocus = true;
    this.focusByScreen.set(this.focusScreen, this.focusKey(next));
  }

  isInPlayArea(vx, vy) {
    return vy > this.visibleTop + 84 && vy < (this.dockTop || this.visibleBottom - 130) - 28;
  }

  drawToyBtn(ctx, x, y, w, h, { fill = _C3, top = null, border = INK, radius = 16, shadow = 3 } = {}) {
    _sv(ctx);
    _bx(ctx, x + 1, y + shadow + 2, w, h, radius, _X0);
    _bx(ctx, x, y + shadow, w, h, radius, border);
    _bx(ctx, x, y, w, h, radius, fill);
    // Tactile top specular rim + subtle bottom bevel depth
    _sv(ctx);
    rrect(ctx, x + 1, y + 1, w - 2, h - 2, _mx(2, radius - 1));
    _cl(ctx);
    _bx(ctx, x + 5, y + 2.5, w - 10, 3.5, 2, top || 'rgba(255,255,255,0.34)');
    _fs(ctx, 'rgba(22,63,71,0.14)');
    _fr(ctx, x, y + h - 5, w, 5);
    _r(ctx);
    _ss(ctx,border); _lw(ctx,2.4);
    rrect(ctx, x, y, w, h, radius); _s0(ctx);
    _r(ctx);
  }

  drawToyCard(ctx, x, y, w, h, { fill = PAPER, border = INK, radius = 16, shadow = 3 } = {}) {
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
    _bx(ctx, x + 1, y + 3, w, h, radius, 'rgba(22,63,71, 0.28)');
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
      _fs(ctx,'rgba(22,63,71, 0.30)');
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
      _fs(ctx,'rgba(22,63,71, 0.18)');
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
    if (key) _tx(ctx, key, x + w / 2, y + h - 12, INK, F(building ? 17 : 14, 1), _AC, w - 32);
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

  drawPanel(ctx, x, y, w, h, title, icon) {
    this.drawToyCard(ctx, x, y, w, h, { radius: 17, shadow: 6 });
    ctx.save();
    rrect(ctx, x, y, w, h, 17);
    ctx.clip();
    ctx.fillStyle = PETROL;
    ctx.fillRect(x, y, w, PANEL_HEADER);
    ctx.fillStyle = AMBER;
    ctx.fillRect(x, y + PANEL_HEADER - 3, w, 3);
    ctx.restore();
    _bx(ctx, x, y, w, h, 17, null, INK, 2.4);
    if (icon) drawIcon(ctx, icon, x + 32, y + 33, 24, AMBER);
    _tx(ctx, title, x + (icon ? 53 : 25), y + 44, PAPER, F(27), _AL);
    const closeX = x + w - 33, closeY = y + 32;
    this.drawCircleBtn(ctx, 'close_modal', closeX, closeY, 20, null, { fill: PAPER, label: '✕' });
    if (this.touchUI) {
      const size = Math.max(48, 44 / (this.viewScale * this.panelScale));
      Object.assign(this.hitboxes.at(-1), { x: closeX - size / 2, y: closeY - size / 2, w: size, h: size });
    }
  }

  drawTab(ctx, id, label, x, y, w, h, selected, extra) {
    this.drawToyBtn(ctx, x, y, w, h, { fill: selected ? AMBER : PAPER, radius: 9, shadow: 2 });
    _tx(ctx, label, x + w / 2, y + h / 2 + (selected ? 3 : 5), INK, F(16), _AC, w - 14);
    if (selected) _bx(ctx, x + w / 2 - 11, y + h - 7, 22, 2.5, 1, INK);
    this.addBox(id, x, y, w, h, extra);
  }

  drawButtonFeedback(ctx, box, focused) {
    ctx.save();
    const inset = focused ? 5 : 3;
    if (focused) {
      _bx(ctx, box.x + inset, box.y + inset, box.w - 2 * inset, box.h - 2 * inset, 9, null, PAPER, 6);
      ctx.setLineDash([5, 3]);
    }
    _bx(ctx, box.x + inset, box.y + inset, box.w - 2 * inset, box.h - 2 * inset, 9, null, INK, focused ? 2.8 : 2);
    ctx.restore();
  }

  draw(ctx, state) {
    this.hitboxes.length = 0;
    const {
      world, uiMode, modal, muted, bgmMuted = false, progress,
      leftV = 0, rightV = VW, isTouch = false,
      resultMeta = {},
    } = state;

    this.viewScale = state.viewScale || 1;
    this.touchUI = isTouch;
    this.visibleTop = state.topV ?? 0;
    this.visibleBottom = state.bottomV ?? VH;
    this.visibleLeft = leftV;
    this.visibleRight = rightV;
    const size = modal === 'result' ? (rightV - leftV >= 1088 ? [1040, 578] : [704, 578]) : PANEL_SIZES[modal];
    this.panelScale = size ? Math.min(Math.max(1, 0.85 / this.viewScale), 1.30,
      (rightV - leftV - 24) / size[0], (this.visibleBottom - this.visibleTop - 24) / size[1]) : 1;
    this.drawnWorld = world;
    this.drawnMode = uiMode;
    this.drawnModal = modal;
    this.drawnPhase = world.phase;
    this.focusScreen = modal || (uiMode === 'title' ? 'title' : world.isBoardingPhase() ? 'boarding' : null);
    if (!modal && uiMode === 'title') {
      this.drawTitle(ctx, world, progress, muted, leftV, rightV, isTouch);
    } else if (!modal) {
      this.drawPlayHUD(ctx, world, leftV, rightV, isTouch);
    }

    if (modal) this.drawBackdrop(ctx, leftV, rightV);
    if (this.panelScale !== 1) {
      ctx.save();
      ctx.translate(VW / 2, VH / 2);
      ctx.scale(this.panelScale, this.panelScale);
      ctx.translate(-VW / 2, -VH / 2);
    }
    if (modal === 'stations') this.drawStationsModal(ctx, world, progress);
    else if (modal === 'score_guide') this.drawScoreGuide(ctx, Boolean(world.level.trackDecisions));
    else if (modal === 'garage') this.drawGarageModal(ctx, progress, world.level);
    else if (modal === 'endless_vehicle' && this.endlessDraft) this.drawEndlessVehicleModal(ctx, progress, this.endlessDraft);
    else if (modal === 'result') this.drawResultModal(ctx, world, progress, resultMeta, leftV, rightV);
    else if (modal === 'wreck') this.drawWreckRetry(ctx, isTouch, world.level.isEndless);
    else if (modal === 'pause') this.drawPauseModal(ctx, muted, bgmMuted, isTouch, uiMode === 'title');
    const focus = this.focusedMenuBox();
    const hovered = state.pointer && this.hitTest(state.pointer.vx, state.pointer.vy, true);
    if (hovered && hovered !== focus && !hovered.hold && !hovered.disabled) this.drawButtonFeedback(ctx, hovered, false);
    if (focus) this.drawButtonFeedback(ctx, focus, true);
    if (this.panelScale !== 1) ctx.restore();

    if (this.toast && modal !== 'result' && (modal || world.phase !== 'running')) {
      const a = _mn(1, this.toast.life / 0.25);
      _sv(ctx);
      _ga(ctx,a);
      _fn(ctx,F(14));
      const tw = _mn(rightV - leftV - 28, _mx(150, _mt2(ctx,this.toast.text).width + 36));
      const tx = (VW - tw) / 2;
      const ty = modal ? this.visibleBottom - 51 : this.visibleTop + 98;
      this._gp(ctx, tx, ty, tw, 36, { fill: _X8, border: _C1, radius: 18, borderW: 2 });
      _tx(ctx, this.toast.text, VW / 2, ty + 22.5, _C4, 0, _AC, tw - 24);
      _r(ctx);
    }
  }

  drawHudIcon(ctx, id, x, y, size, icon, label) {
    this.drawCircleBtn(ctx, id, x + size / 2, y + size / 2, size / 2, icon, {
      fill: PAPER, iconColor: INK, label: icon ? null : label,
    });
    Object.assign(this.hitboxes.at(-1), { x, y, w: size, h: size, label });
  }

  drawTitle(ctx, world, progress, muted, leftV, rightV, isTouch) {
    const size = isTouch ? 44 / this.viewScale : Math.min(64, 44 / this.viewScale);
    const y = this.visibleTop + Math.min(4, 4 / this.viewScale);
    const right = rightV - 14;
    for (const [i, [id, icon, label]] of [
      ['pause', 'settings', L('Settings', '设置')],
      ['open_garage', 'paint', L('Garage', '车库')],
      ['open_stations', 'map', L('Map', '选关')],
    ].entries()) this.drawHudIcon(ctx, id, right - size - i * (size + 10), y, size, icon, label);
    const x = VW / 2;
    const plateY = this.visibleTop + 85;
    const plateW = Math.min(476, rightV - leftV - 48), plateX = x - plateW / 2;
    this.drawToyCard(ctx, plateX, plateY, plateW, 150, { fill: PETROL, radius: 18, shadow: 6 });
    _bx(ctx, plateX + 9, plateY + 9, plateW - 18, 132, 13, null, AMBER, 2);
    for (const sx of [plateX + 23, plateX + plateW - 23]) for (const sy of [plateY + 23, plateY + 127]) {
      ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); _fi(ctx, PAPER);
    }
    _tx(ctx, L('OVERLOAD', '满载特快'), x, plateY + 71, PAPER, F(62), _AC, plateW - 60);
    _tx(ctx, L('EXPRESS', 'OVERLOAD EXPRESS'), x, plateY + 119, AMBER, F(isZh() ? 24 : 37), _AC, plateW - 54);
    const bottom = this.visibleBottom - 118;
    const station = LEVELS[Math.min(progress.data.unlockedIdx, LEVELS.length - 1)];
    const actionW = Math.min(390, rightV - leftV - 44);
    const actionX = x - actionW / 2;
    _bx(ctx, actionX + 12, bottom - 38, actionW - 24, 33, 8, PAPER, INK, 1.6);
    _tx(ctx, station.name + '  ' + trStationTitle(station), x, bottom - 15, INK, F(19), _AC, actionW - 44);
    this.drawTicket(ctx, actionX, bottom, actionW, 88, L(progress.data.hasPlayed ? '▶  CONTINUE' : '▶  PLAY', progress.data.hasPlayed ? '▶  继续主线' : '▶  开始游戏'), isTouch ? '' : 'SPACE');
    this.addBox('play_now', actionX, bottom, actionW, 88, { primary: true });
  }

  drawPlayHUD(ctx, world, leftV, rightV, isTouch) {
    const loading = world.isBoardingPhase();
    const running = world.phase === _S0;
    const left = leftV + 16, right = rightV - 16;
    const size = isTouch ? 44 / this.viewScale : Math.min(64, 44 / this.viewScale);
    const y = this.visibleTop + Math.min(loading ? 4 : 2, 4 / this.viewScale);
    const cardW = loading ? 194 : 158;
    const centerY = y + size / 2;
    const clockX = left + cardW + 7, clockW = 91;
    const mailX = clockX + clockW + 7, mailW = 82;
    const pendingMail = running ? world.pendingMailPoints : 0;
    this.drawToyCard(ctx, left, y, cardW, size, { radius: 16, shadow: 3 });
    if (loading) {
      drawCrewGlyph(ctx, left + 24, y + size / 2, 22, INK);
      _tx(ctx, L('SEATS', '余位'), left + 46, y + size / 2 + 7, INK, F(19), _AL, 58);
      _tx(ctx, String(world.remainingPopulation()), left + cardW - 46, y + size / 2 + 9, INK, F(27, 1), _AR);
      _tx(ctx, '/' + world.level.maxPop, left + cardW - 12, y + size / 2 + 7, PETROL, F(16, 1), _AR, 33);
    } else {
      const score = world.phase === 'arrived' ? world.finalScore : world.stationScore().total;
      drawIcon(ctx, 'star', left + 24, y + size / 2, 28, AMBER);
      const pulse = running ? this.scorePulse / 0.24 : 0;
      const font = 34 + (this.stage?.reduceMotion ? 0 : 7 * pulse);
      _tx(ctx, String(score), left + 48, centerY + font * 0.32, pulse ? '#98510d' : INK, F(font, 1), _AL, cardW - 90);
      const cx = left + cardW - 25, cy = y + size / 2;
      ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); _st(ctx, 'rgba(22,63,71,.18)', 3);
      ctx.beginPath(); ctx.arc(cx, cy, 15, -Math.PI / 2, -Math.PI / 2 + Math.min(1, score / world.level.targets[2]) * Math.PI * 2);
      _st(ctx, AMBER, 3);
      _tx(ctx, 'S', cx, cy + 5, INK, F(15), _AC);
    }
    if (running) {
      const projected = world.projectedOnTimeBonus;
      const clockColor = projected > 10 ? INK : '#913e2c';
      this.drawToyCard(ctx, clockX, y, clockW, size, { radius: 13, shadow: 3, fill: projected > 10 ? PAPER : '#ffe5ca' });
      drawIcon(ctx, 'clock', clockX + 19, centerY, 23, clockColor);
      const timerText = this.clockFlash ? '+' + this.clockGain.toFixed(1) + 's' : '+' + projected;
      _tx(ctx, timerText, clockX + 34, centerY + 8, this.clockFlash ? '#246953' : clockColor, F(23, true), _AL, clockW - 40);
      if (pendingMail) {
        this.drawToyCard(ctx, mailX, y, mailW, size, { radius: 13, shadow: 3, fill: '#ffe4a9' });
        drawIcon(ctx, 'mail', mailX + 17, centerY, 21, INK);
        _tx(ctx, '+' + pendingMail, mailX + 30, centerY + 7, INK, F(20, true), _AL, mailW - 36);
      }
    }
    const toolbar = loading ? [
      ['pause', null, 'Ⅱ'], ['open_garage', 'paint', L('Garage', '车库')], ['open_stations', 'map', L('Map', '选关')],
    ] : [['pause', null, 'Ⅱ']];
    toolbar.forEach(([id, icon, label], i) =>
      this.drawHudIcon(ctx, id, right - size - i * (size + 10), y, size, icon, label));
    const progressLeft = (pendingMail ? mailX + mailW : running ? clockX + clockW : left + cardW) + 22;
    const progressRight = right - toolbar.length * (size + 10) - 14;
    const width = Math.min(278, progressRight - progressLeft);
    if (running && width > 55) {
      const cy = y + size / 2;
      const x = Math.max(progressLeft, Math.min((VW - width) / 2, progressRight - width));
      const ratio = Math.max(0, Math.min(1, world.trainX / world.level.distance));
      const markerX = x + 8 + (width - 16) * ratio;
      _bx(ctx, x, cy - 6, width, 12, 6, 'rgba(255,246,227,.62)');
      ctx.beginPath();
      for (let tie = x + 11; tie < x + width - 8; tie += 13) {
        ctx.moveTo(tie, cy - 5);
        ctx.lineTo(tie, cy + 5);
      }
      _st(ctx, 'rgba(22,63,71,.42)', 2);
      ctx.beginPath();
      ctx.moveTo(x + 8, cy - 2);
      ctx.lineTo(x + width - 8, cy - 2);
      ctx.moveTo(x + 8, cy + 2);
      ctx.lineTo(x + width - 8, cy + 2);
      _st(ctx, 'rgba(22,63,71,.68)', 1.4);
      _bx(ctx, markerX - 11, cy - 8, 22, 16, 6, AMBER, INK, 1.4);
      drawIcon(ctx, 'vehicle', markerX, cy, 16, INK);
    }
    if (loading) {
      this.drawLoadingDock(ctx, world, left, right, isTouch);
    } else if (running) {
      this.drawRunningControls(ctx, world, left, right, isTouch);
      const cue = world.drivingCue();
      if (cue) this.drawDrivingCue(ctx, world, cue);
      this.drawScoreGains(ctx, left + 65, pendingMail ? mailX + mailW / 2 : mailX, centerY);
    }
  }

  drawScoreGains(ctx, scoreX, pendingX, targetY) {
    const reduced = this.stage?.reduceMotion;
    for (const effect of this.scoreGains) {
      const p = Math.min(1, Math.max(0, (effect.age - 0.16) / 0.43));
      const flight = reduced ? 0 : p * p;
      const sx = Math.max(this.visibleLeft + 46, Math.min(this.visibleRight - 46, effect.x));
      const sy = Math.max(this.visibleTop + 105, Math.min(this.visibleBottom - 98, effect.y));
      const targetX = effect.pending ? pendingX : scoreX;
      const x = sx + (targetX - sx) * flight;
      const y = sy + (targetY - sy) * flight - (reduced ? 0 : 46 * Math.sin(p * Math.PI));
      const size = effect.gain > 1 ? 36 : 24;
      const burst = reduced ? 1 : 1 + 0.22 * Math.sin(Math.min(1, effect.age / 0.16) * Math.PI);
      const text = '+' + effect.gain + (effect.gain > 1 && !effect.pending ? '!' : '');
      ctx.save();
      ctx.globalAlpha = Math.min(1, (0.59 - effect.age) / 0.13);
      ctx.font = F(size * burst * (1 - flight * 0.48), true);
      ctx.textAlign = _AC;
      if (effect.pending) drawIcon(ctx, 'mail', x - 34 * (1 - flight * 0.48), y - 9, 19, '#ffe29e');
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = effect.pending ? '#ffe29e' : PAPER;
      ctx.fillText(text, x, y);
      if (effect.label && effect.age < 0.30) {
        ctx.font = F(23);
        ctx.strokeText(effect.label, x, y - 33);
        ctx.fillText(effect.label, x, y - 33);
      }
      ctx.restore();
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

  drawLoadingDock(ctx, world, left, right, isTouch) {
    const slots = SQUAD_CARD_LIST.map(card => ({ ...card, slotIdx: world.runCards.findIndex(slot => slot.cardId === card.id) }));
    const width = right - left;
    const compact = width < 820;
    const gap = compact ? 8 : 12;
    const h = 92;
    const bottom = this.visibleBottom - 16;
    const y = bottom - h;
    this.dockTop = y;
    const undoSize = Math.max(compact ? 64 : 74, isTouch ? 44 / this.viewScale : 0);
    const goW = compact ? (isTouch ? Math.max(128, 64 / this.viewScale) : 172) : 226;
    const touchSide = isTouch ? 44 / this.viewScale : 0;
    const canUndo = !world.grabbedPerson && world.undoStack.length > 0;
    const canClear = !world.grabbedPerson && [...world.people, ...world.stationLine].some(p => !p.boardingLocked);
    const toolH = Math.max(43, touchSide);
    const toolY = y + Math.min(0, h - toolH * 2 - 7);
    this.resultAction(ctx, 'undo', L('UNDO', '撤回'), left, canClear ? toolY : y + (h - toolH) / 2,
      undoSize, toolH, canUndo ? 'outline' : 'inactive', { disabled: !canUndo });
    if (canClear) this.resultAction(ctx, 'clear_boarding', L('CLEAR', '清空'), left, toolY + toolH + 7, undoSize, toolH, 'outline');
    const areaLeft = left + undoSize + gap, areaRight = right - goW - gap;
    const actualCardW = Math.min(128, (areaRight - areaLeft - gap * (slots.length - 1)) / slots.length);
    const trayW = slots.length * actualCardW + gap * (slots.length - 1);
    const trayLeft = (areaLeft + areaRight - trayW) / 2;
    _bx(ctx, trayLeft - 4, y - 4, trayW + 8, h + 12, 13, PETROL);
    const active = world.runCards[world.activeSlotIdx];
    const chants = {
      thin: ['Stack high, jump', '轻身叠高起跳'],
      fat: ['Weight the base', '压住塔底配重'],
      acrobat: ['Tie two towers', '拉紧双塔稳住'],
      vip: ['Ride on shoulders', '稳坐乘客肩头'],
    };
    if (active) {
      const chant = L(...chants[active.typeId]), chantX = (areaLeft + areaRight) / 2;
      ctx.font = F(19);
      const chantW = Math.min(areaRight - areaLeft, ctx.measureText(chant).width + 28);
      _bx(ctx, chantX - chantW / 2, y - 44, chantW, 28, 10, PAPER, PAPER_EDGE, 1.5);
      _tx(ctx, chant, chantX, y - 24, INK, F(19), _AC, chantW - 12);
    }
    slots.forEach((card, i) => {
      const available = card.slotIdx >= 0;
      const selected = available && world.activeSlotIdx === card.slotIdx;
      const x = trayLeft + i * (actualCardW + gap), top = y - (selected ? 5 : 0);
      this.drawToyCard(ctx, x, top, actualCardW, h,
        { fill: selected ? SELECTED : available ? PAPER : SLATE, border: selected ? AMBER : INK, radius: 12, shadow: 3 });
      ctx.save();
      if (!available) ctx.globalAlpha = 0.38;
      drawPortrait(ctx, card.typeId, x + actualCardW / 2, top + 38, Math.min(1.62, actualCardW / 47));
      ctx.restore();
      _tx(ctx, trCardName(card), x + actualCardW / 2, top + 80, INK, F(17), _AC, actualCardW - 8);
      if (available) {
        if (!isTouch) _tx(ctx, String(card.slotIdx + 1), x + 13, top + 21, INK, F(17, 1), _AC);
        this.addBox('pick_loadout_slot', x, top, actualCardW, h, { slotIdx: card.slotIdx, label: trCardName(card) });
      } else {
        drawIcon(ctx, 'lock', x + 13, top + 15, 15, INK);
      }
    });
    const canLeave = !world.grabbedPerson && world.onBoardCount() > 0;
    const boardingHint = L('Board a rider first', '先放一名乘客');
    this.drawTicket(ctx, right - goW, y, goW, h, L('▶ GO!', '▶ 发车'), canLeave ? (isTouch ? '' : 'SPACE') : boardingHint, canLeave);
    this.addBox('depart', right - goW, y, goW, h, { primary: true, disabled: !canLeave });
  }

  drawDrivingCue(ctx, world, cue) {
    if (cue.kind === 'rollover') {
      const inset = 5, width = this.visibleRight - this.visibleLeft, height = this.visibleBottom - this.visibleTop;
      const flicker = this.stage?.reduceMotion ? 0.70 : 0.63 + 0.22 * Math.sin(world.time * 14);
      _bx(ctx, this.visibleLeft, this.visibleTop + 54, inset, Math.max(0, height - 100), 2, `rgba(239,68,68,${flicker})`);
      _bx(ctx, this.visibleLeft + width - inset, this.visibleTop + 54, inset, Math.max(0, height - 100), 2, `rgba(239,68,68,${flicker})`);
      const x = this.visibleRight - 76, y = this.visibleTop + height * 0.27;
      this.drawToyCard(ctx, x, y, 60, 53, { fill: '#EF4444', radius: 16, shadow: 3 });
      if (this.touchUI) drawIcon(ctx, cue.pedal === 'brake' ? 'arrowLeft' : 'arrowRight', x + 30, y + 26, 27, PAPER);
      else _tx(ctx, cue.pedal === 'brake' ? 'A ◀' : 'D ▶', x + 30, y + 33, PAPER, F(21), _AC);
      return;
    }
    const duck = cue.kind === 'bridge' || cue.kind === 'station';
    const jump = cue.kind === 'skywalk';
    const brake = !duck && cue.pedal === 'brake';
    const key = duck ? 'S' : jump ? 'W' : brake ? 'A' : 'D';
    const icon = duck ? 'chevronDown' : jump ? 'jump' : brake ? 'arrowLeft' : 'arrowRight';
    const bob = this.stage?.reduceMotion ? 0 : Math.sin(world.time * 6) * 4;
    const size = 54, x = this.visibleRight - size - 14;
    const y = this.visibleTop + Math.min(225, (this.visibleBottom - this.visibleTop) * 0.27) + bob;
    this.drawToyCard(ctx, x, y, size, size, { fill: duck || brake ? CAUTION : AMBER, radius: 15, shadow: 3 });
    const cx = x + size / 2;
    drawIcon(ctx, icon, cx, y + (this.touchUI ? 27 : 20), this.touchUI ? 29 : 23, INK);
    if (!this.touchUI) _tx(ctx, key, cx, y + 45, INK, F(15, 1), _AC);
  }

  drawRunningControls(ctx, world, left, right, isTouch) {
    const scale = this.viewScale;
    const specs = [
      { id: 'brake', key: 'A', label: L('Brake', '刹车'), icon: 'arrowLeft', color: CORAL, active: world.driveInput < 0 },
      { id: 'crouch', key: 'S', label: L('Duck', '缩头'), icon: 'chevronDown', color: PETROL, active: world.crouching },
      { id: 'jump', key: 'W / Space', label: L('Jump', '跳跃'), icon: 'jump', color: TEAL, active: world.jumpHeld || world.jumpAnimTimer > 0 },
      { id: 'boost', key: 'D', label: L('Throttle', '油门'), icon: 'arrowRight', color: AMBER, active: world.driveInput > 0 },
    ];
    if (isTouch) {
      const size = Math.max(88, 48 / scale);
      const gap = Math.max(12, 7 / scale);
      const bottom = this.visibleBottom - size - 16;
      specs.forEach((control, i) => {
        const x = i < 2 ? left : right - size;
        const y = i === 0 || i === 3 ? bottom : bottom - size - gap;
        const lift = control.active ? 3 : 0;
        const fill = control.active ? AMBER : PAPER;
        this.drawToyBtn(ctx, x, y + lift, size, size, { fill, top: control.color, radius: 17, shadow: control.active ? 1 : 3 });
        drawIcon(ctx, control.icon, x + size / 2, y + size * 0.36 + lift, size * 0.32, INK);
        _tx(ctx, control.label, x + size / 2, y + size * 0.76 + lift, INK, F(20), _AC, size - 12);
        this.addBox(control.id, x, y, size, size, { hold: true, label: control.label });
      });
      return;
    }
    const y = this.visibleBottom - 48;
    const gap = 8;
    const available = right - left - 176;
    const fullLabels = available >= 600;
    const keyWidths = fullLabels ? [131, 147, 112, 180] : [76, 86, 68, 123];
    const totalW = keyWidths.reduce((total, width) => total + width, 3 * gap);
    const scaleX = Math.min(1, available / totalW);
    let x = (left + right - totalW * scaleX) / 2;
    [specs[0], specs[3], specs[1], specs[2]].forEach((control, i) => {
      const width = keyWidths[i] * scaleX;
      _bx(ctx, x, y, width, 32, 8, control.active ? AMBER : 'rgba(255,246,227,.72)', INK, 1.5);
      _tx(ctx, fullLabels ? control.key + ' · ' + control.label : control.key, x + width / 2, y + 22, INK, F(18), _AC, width - 14);
      this.addBox(control.id, x, y, width, 32, { hold: true, label: control.label });
      x += width + gap * scaleX;
    });
    this.drawSpeedometer(ctx, world, right - 40, this.visibleBottom - 49);
  }

  drawSpeedometer(ctx, world, x, y) {
    const minAngle = Math.PI * 0.82, sweep = Math.PI * 1.36;
    const ratio = Math.max(0, Math.min(1, world.speed / (1.45 * world.level.maxSpeed)));
    const angle = minAngle + sweep * ratio;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath(); ctx.arc(0, 3, 36, 0, Math.PI * 2); _fi(ctx, INK);
    ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); _fi(ctx, PAPER); _st(ctx, INK, 2.5);
    ctx.beginPath(); ctx.arc(0, 0, 26, minAngle + sweep * 0.73, minAngle + sweep); _st(ctx, AMBER, 4);
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const tick = minAngle + sweep * i / 8;
      const r = i % 2 === 0 ? 20 : 23;
      ctx.moveTo(Math.cos(tick) * r, Math.sin(tick) * r);
      ctx.lineTo(Math.cos(tick) * 28, Math.sin(tick) * 28);
    }
    _st(ctx, INK, 1.8);
    ctx.beginPath();
    ctx.moveTo(-5 * Math.cos(angle), -5 * Math.sin(angle));
    ctx.lineTo(24 * Math.cos(angle), 24 * Math.sin(angle));
    _st(ctx, '#EF4444', 3);
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); _fi(ctx, INK);
    _tx(ctx, (world.speed / world.level.maxSpeed).toFixed(2) + '×', 0, 21, INK, F(13, 1), _AC);
    ctx.restore();
  }

  resultAction(ctx, id, label, x, y, w, h, style = 'link', extra = {}) {
    if (style === 'ticket') {
      this.drawTicket(ctx, x, y, w, h, label);
    } else {
      if (style === 'outline' || style === 'inactive') this.drawToyBtn(ctx, x + 2, y + 3, w - 4, h - 6, { fill: style === 'inactive' ? SLATE : PAPER, radius: 9, shadow: 2 });
      const maxWidth = w - 16;
      let size = style === 'outline' ? 19 : 21;
      ctx.font = F(size);
      while (ctx.measureText(label).width > maxWidth && size > 15) ctx.font = F(--size);
      _tx(ctx, label, x + w / 2, y + h / 2 + size * .32, style === 'back' ? PAPER : PETROL, ctx.font, _AC, maxWidth);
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
    ctx.fillStyle = AMBER;
    ctx.fillRect(x, y + band - 3, w, 3);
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
    const w = rightV - leftV < 1088 ? 704 : 1040;
    const h = 578, x = (VW - w) / 2, y = (VH - h) / 2;
    const left = x + 24, split = x + w * 0.62, right = x + w - 24;
    const sheet = world.scoreReceipt || world.stationScore();
    const refs = world.scoreReferences(sheet.crew);
    let lowest = null, weakest = 1;
    for (const key of ['crew', 'loot', 'onTimeBonus']) {
      if (!refs[key]) continue;
      const ratio = sheet[key] / refs[key];
      if (ratio < weakest) { weakest = ratio; lowest = key; }
    }
    const rank = world.rankOf(world.finalScore), passed = rank.idx > 0;
    const { level } = world;
    const entry = Math.min(1, this.resultAge / 0.16);
    const stamp = Math.min(1, Math.max(0, (this.resultAge - this.gradeAt) / 0.23));
    const shake = !this.reduceResultMotion && stamp > 0 && stamp < 1 ? 4 * Math.sin(stamp * Math.PI * 4) * (1 - stamp) : 0;
    ctx.save();
    ctx.globalAlpha = entry;
    if (!this.reduceResultMotion) ctx.translate(shake, 18 * (1 - entry) ** 2);
    this.resultPaper(ctx, x, y, w, h, 66, 454);

    const station = level.isEndless ? L('WAVE ' + level.wave, '无尽第 ' + level.wave + ' 波')
      : level.isDaily ? L('DAILY EXPRESS', '每日特快') : level.name + '  ' + trStationTitle(level);
    ctx.font = F(w === 704 ? 27 : 35);
    ctx.textAlign = _AL; ctx.fillStyle = PAPER;
    ctx.fillText(station, left, y + 44, split - left - 16);
    const title = meta.sceneTitle || pickRunTitle(world);
    const titleWidth = right - split;
    _tx(ctx, L('TRIP RESULT', '到站结算'), right, y + 42, AMBER, F(22), _AR, titleWidth - 14);

    ctx.save();
    ctx.strokeStyle = '#c3b497'; ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.moveTo(split, y + 81); ctx.lineTo(split, y + 425); ctx.stroke();
    ctx.restore();
    const reveal = (at, draw) => {
      const t = Math.max(0, Math.min(1, (this.resultAge - at) / 0.055));
      if (!t) return;
      ctx.save();
      ctx.globalAlpha *= t;
      if (!this.reduceResultMotion) ctx.translate(0, (1 - t) * 5);
      draw();
      ctx.restore();
    };

    const totalX = split - 24, contentW = totalX - left;
    const drawRatio = (key, x, y) => {
      const value = refs[key] ? sheet[key] + '/' + refs[key] : '—';
      const color = key === lowest ? '#a0452c' : INK;
      _tx(ctx, value, x, y, color, F(22, true), _AR, 112);
      if (key === lowest) {
        const markX = x - Math.min(112, ctx.measureText(value).width) - 14;
        _bx(ctx, markX - 7, y - 15, 14, 16, 4, '#ffd8bd');
        _tx(ctx, '!', markX, y - 2, color, F(14), _AC);
      }
    };
    reveal(0.16, () => {
      _tx(ctx, L('ARRIVED LAYERS', '到站层分'), left, y + 199, PETROL, F(19), _AL);
      drawRatio('crew', totalX, y + 201);
      const counts = LAYER_POINTS.map((points, i) => ({ label: i + 1, count: sheet.layers[i] || 0, points }));
      const high = sheet.layers.slice(LAYER_POINTS.length).reduce((sum, count) => sum + count, 0);
      if (high) counts.push({ label: '6+', count: high, points: layerPoints(6) });
      const cell = Math.min(88, (contentW + 6) / counts.length - 6);
      counts.forEach(({ label, count, points }, i) => {
        const cellX = left + i * (cell + 6);
        _bx(ctx, cellX, y + 209, cell, 43, 6, count ? SELECTED : RECESS, PAPER_EDGE, 1.4);
        _tx(ctx, label + '×' + count, cellX + cell / 2, y + 226, INK, F(17), _AC);
        _tx(ctx, '+' + count * points, cellX + cell / 2, y + 245, PETROL, F(14, true), _AC);
      });
    });
    const rows = [
      ['coin', L('ROUTE LOOT & STUNTS', '战利品与特技'), 'loot',
        [sheet.gold && L('Coins ', '金币 ') + sheet.gold, sheet.crates && L('Crates ', '木箱 ') + sheet.crates,
          sheet.mail && L('Mail ', '邮袋 ') + sheet.mail, sheet.stunts && L('Stunts ', '特技 ') + sheet.stunts].filter(Boolean).join(' · ')],
      ['clock', L('ON-TIME BONUS', '准点飙车奖'), 'onTimeBonus', world.runTime > 0 ? world.runTime.toFixed(1) + L('s', ' 秒') : ''],
    ];
    rows.forEach(([icon, label, key, detail], i) => reveal(0.24 + i * 0.075, () => {
      const ry = y + 288 + i * 65;
      _bx(ctx, left, ry - 19, contentW, 55, 7, RECESS);
      if (icon === 'coin') drawCoinGlyph(ctx, left + 13, ry, 8);
      else _di(ctx, icon, left + 13, ry, 10, PETROL);
      _tx(ctx, label, left + 30, ry + 7, PETROL, F(18), _AL);
      if (detail) _tx(ctx, detail, left + 30, ry + 23, PETROL, F(14), _AL, contentW - 45);
      drawRatio(key, totalX - 7, ry + 8);
    }));

    const needsSchedule = world.lateForMastery && world.finalScore >= level.targets[2];
    const needsDriving = world.idleFlatSumos && world.finalScore >= level.targets[0];
    const gap = passed && rank.idx < 3
      ? { label: 'S', need: level.targets[2] - world.finalScore, target: level.targets[2] }
      : world.nextRankGap(world.finalScore);
    reveal(0.10, () => {
      _bx(ctx, left, y + 83, contentW, 88, 9, SELECTED);
      _tx(ctx, L('TOTAL SCORE', '总分'), left + 13, y + 110, PETROL, F(17), _AL);
      _tx(ctx, String(world.finalScore), left + 13, y + 156, INK, F(47, true), _AL, 116);
      const progressX = left + 143, progressW = totalX - progressX - 12;
      const goal = world.endlessCrewLost ? L('NO CREW ARRIVED', '没有乘客到站')
        : needsDriving ? L('DRIVE FOR B OR ABOVE', '参与驾驶可获 B 及以上')
        : needsSchedule ? L('ON TIME FOR S / SS', '准点可获 S / SS')
        : gap ? L(gap.need + ' PTS TO ' + gap.label, '距 ' + gap.label + ' 还差 ' + gap.need + ' 分')
        : L('SS TARGET REACHED', '已达到 SS 目标');
      ctx.font = F(19); ctx.fillStyle = PETROL; ctx.textAlign = _AL;
      ctx.fillText(goal, progressX, y + 123, progressW);
      _bx(ctx, progressX, y + 137, progressW, 11, 5, '#fff6e3');
      const ratio = world.endlessCrewLost ? 0
        : needsDriving ? world.rankScore(world.finalScore) / level.targets[0]
        : world.finalScore / (gap?.target || level.targets[3]);
      const filled = Math.min(1, ratio) * progressW;
      if (filled > 0) _bx(ctx, progressX, y + 137, filled, 11, Math.min(5, filled / 2), PETROL);
    });

    const reason = world.arrivalTip();
    const tip = needsDriving ? L('Drive the route or stack your crew before departure.', '主动驾驶，或在发车前叠高乘客。')
      : needsSchedule ? L('Boost between hazards to arrive on time.', '避开机关后加油，争取准点到站。')
      : rank.idx < 3 || reason === 'king_fell' || reason === 'king_clash' ? arrivalTipText(reason, world.getRoleCard('fat')) : '';
    if (tip) reveal(this.gradeAt, () => {
      _bx(ctx, left, y + 405, contentW, 29, 5, '#FFF6E3');
      ctx.fillStyle = '#163F47'; ctx.font = F(17); ctx.textAlign = _AL;
      ctx.fillText(tip, left + 10, y + 425, contentW - 20);
    });
    this.drawResultPhoto(ctx, split + 24, right, y, rank, stamp);
    if (title) _tx(ctx, L(title.en, title.zh), split + 16, y + 311, INK, F(17), _AL, titleWidth - 18);
    this.drawResultWallet(ctx, progress, meta, level.isEndless, split + 16, right, y);
    this.resultSeam(ctx, left, y + 454, right - left);
    if (this.resultReady()) this.drawResultActions(ctx, world, progress, meta, passed, left, right, y);
    ctx.restore();

  }

  drawResultPhoto(ctx, left, right, y, rank, stamp) {
    const center = (left + right) / 2, w = Math.min(294, right - left - 14);
    const h = Math.round((w - 16) * 158 / 288);
    ctx.save();
    ctx.translate(center, y + 100);
    ctx.rotate(-3 * Math.PI / 180);
    _bx(ctx, -w / 2, 3, w, h + 35, 4, '#c9b99a');
    _bx(ctx, -w / 2, 0, w, h + 33, 4, '#fffbef', '#d0bd99', 1.5);
    _bx(ctx, -w / 2 + 8, 8, w - 16, h, 3, '#274750');
    if (this.polaroid?.img) ctx.drawImage(this.polaroid.img, -w / 2 + 8, 8, w - 16, h);
    else _di(ctx, 'vehicle', 0, 8 + h / 2, 24, PAPER);
    ctx.restore();
    if (this.resultReady() && this.polaroid?.img) {
      this.drawCircleBtn(ctx, 'save_polaroid', center - w / 2 + 16, y + 105, 17, 'camera', { fill: PAPER });
    }

    if (this.resultAge < this.gradeAt) return;
    ctx.save();
    const settle = this.reduceResultMotion ? 1 : 1 + 0.6 * (1 - stamp) ** 2;
    ctx.translate(center + w * 0.14, y + 267);
    ctx.rotate(-8 * Math.PI / 180);
    ctx.scale(settle, settle);
    const ink = rank.idx < 1 ? '#163F47' : '#20605b';
    _bx(ctx, -60, -42, 120, 79, 10, '#fff4d8', ink, 4);
    _bx(ctx, -54, -36, 108, 67, 7, null, ink, 1.4);
    _tx(ctx, L('GRADE', '评级'), 0, -18, ink, F(13, true), _AC);
    _tx(ctx, rank.name, 0, 23, ink, F(47, true), _AC);
    if (stamp < 1 && !this.reduceResultMotion) {
      ctx.globalAlpha *= 1 - stamp;
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4, radius = 59 + stamp * 27;
        _bx(ctx, Math.cos(angle) * radius, Math.sin(angle) * radius * 0.72, 3 + i % 3, 3, 1, i % 2 ? '#a4591c' : ink);
      }
    }
    ctx.restore();
  }

  drawWreckRetry(ctx, isTouch, endless) {
    const x = VW / 2, y = VH / 2 - 200;
    ctx.save();
    ctx.translate(x, y);
    if (!this.stage?.reduceMotion) ctx.rotate(-0.045);
    _bx(ctx, -184, 0, 368, 259, 9, PAPER, INK, 2.5);
    _bx(ctx, -172, 12, 344, 202, 4, PETROL);
    if (this.polaroid?.img) ctx.drawImage(this.polaroid.img, -172, 12, 344, 202);
    _tx(ctx, L('WIPEOUT', '翻车了！'), 0, 244, INK, F(22), _AC);
    ctx.restore();
    this.drawTicket(ctx, x - 191, y + 284, 382, 80, L('RETRY', '重来'), isTouch ? '' : 'SPACE');
    this.addBox('retry', x - 191, y + 284, 382, 80, { primary: true });
    _bx(ctx, x - 182, y + 377, 364, 32, 8, PETROL);
    _tx(ctx, endless ? L('Restart from wave 1', '从第 1 波重开') : L('Return to boarding with your crew', '带原阵型回到装人界面'),
      x, y + 399, PAPER, F(18), _AC, 342);
  }

  drawResultWallet(ctx, progress, meta, endless, x, right, y) {
    if (this.resultAge < this.awardAt) return;
    const p = Math.min(1, (this.resultAge - this.awardAt) / this.awardDuration);
    const earned = meta.earnedGold || 0;
    const paid = this.reduceResultMotion ? earned : Math.round(earned * (1 - (1 - p) ** 2));
    const balance = (meta.walletBefore ?? progress.wallet(endless) - earned) + paid;
    _bx(ctx, x, y + 321, right - x, 47, 8, '#ffe4a9', '#d7ad67', 1.5);
    drawCoinGlyph(ctx, x + 16, y + 344, 9);
    ctx.font = F(24); ctx.fillStyle = INK; ctx.textAlign = _AL;
    ctx.fillText(L('GOLD +', '外观金币 +') + paid, x + 33, y + 352, right - x - 44);
    const notes = [
      meta.recordGold ? L('Record +', '新纪录 +') + meta.recordGold : '',
      meta.replayGold ? L('Finish +', '完赛 +') + meta.replayGold : '',
    ].filter(Boolean);
    if (notes.length) {
      ctx.font = F(17); ctx.fillStyle = PETROL; ctx.textAlign = _AL;
      ctx.fillText(notes.join('  ·  '), x, y + 388, right - x);
    }
    _tx(ctx, L('Balance ', '余额 ') + balance, right, y + 413, PETROL, F(19), _AR);
    if (this.resultAge >= this.awardAt + this.awardDuration - 1e-6) {
      const gate = endless ? null : meta.gate || progress.chapterGate();
      const paint = gate ? null : progress.nextPaintGoal(endless);
      let goal = '';
      if (gate) {
        const chapter = gate.station === 7 ? 2 : 3;
        goal = L(`CH. ${chapter} · ${gate.missing} S LEFT`, `第 ${chapter} 章还差 ${gate.missing} 枚 S`);
      } else if (paint) {
        const name = trSkinName(paint.skin);
        goal = paint.wave ? L(`WAVE ${paint.skin.minWave} · ${name}`, `第 ${paint.skin.minWave} 波 · ${name}`)
          : paint.medals ? L(`${paint.medals} S LEFT · ${name}`, `还差 ${paint.medals} 枚 S · ${name}`)
          : paint.mastery ? L(`${paint.mastery} SS LEFT · ${name}`, `还差 ${paint.mastery} 枚 SS · ${name}`)
          : paint.gold ? L(`${paint.gold} GOLD LEFT · ${name}`, `还差 ${paint.gold} 金 · ${name}`)
          : L(`${name} AVAILABLE`, `${name}可购买`);
      }
      if (goal) {
        drawIcon(ctx, gate ? 'lock' : 'paint', x + 9, y + 434, 17, PETROL);
        _tx(ctx, goal, x + 22, y + 440, PETROL, F(16), _AL, right - x - 24);
      }
    }
    if (p > 0 && p < 1 && earned && !this.reduceResultMotion) {
      for (let i = 0; i < 4; i++) {
        const t = p * 1.4 - i * 0.12;
        if (t > 0 && t < 1) drawCoinGlyph(ctx, right - 8 - t * (right - x - 24), y + 344 - Math.sin(t * Math.PI) * 39, 7);
      }
    }
  }

  drawResultActions(ctx, world, progress, meta, passed, left, right, y) {
    const { level } = world;
    let next = { id: 'next_level', label: L('NEXT STATION  ▶', '下一站  ▶') };
    const restart = { id: 'retry', label: L('RETRY', '重来') };
    let other = restart;
    if (!passed) {
      next = other;
      other = null;
    } else if (meta.gate) {
      next = { id: 'open_gate_map', label: L('FIND S MEDALS', '去补 S 勋章') };
      if (meta.gateAdAvailable) other = { id: 'ad_chapter_gate', label: L('AD · OPEN CHAPTER', '看广告提前解锁'), station: meta.gate.station };
    } else if (level.isDaily) {
      next = { id: 'open_stations', label: L('STATION MAP', '返回地图') };
    } else if (level.isEndless) {
      next = { id: 'endless_next_wave', label: L('NEXT WAVE  ▶', '下一波  ▶') };
      other = { id: 'start_endless', label: L('NEW ENDLESS RUN', '重开无尽') };
    } else if (meta.unlockedStation > level.index + 1) {
      next = { id: 'next_level', label: L('NEW CHAPTER  ▶', '进入新区  ▶'), idx: meta.unlockedStation - 1 };
    } else if (level.id === LEVELS.at(-1).id) {
      next = { id: 'open_stations', label: L('CAMPAIGN RECORD', '查看主线战绩') };
    }
    const gate = meta.gate;
    const card = SQUAD_CARDS[meta.unlockedCard];
    const notice = gate ? L('Chapter gate · ' + gate.medals + '/' + gate.required + ' S medals', '新区门禁 · 已获 S 级 ' + gate.medals + '/' + gate.required + ' 关')
      : meta.endlessOpened ? L('Endless mode unlocked', '无尽模式已开放')
      : card ? L('Unlocked · ', '首通解锁 · ') + trCardName(card)
      : meta.unlockedSkin ? L('Paint unlocked · ', '获得涂装 · ') + trSkinName(meta.unlockedSkin)
      : meta.hasHistory ? L('Previous best reward ', '历史最高奖励 ') + meta.previousReward : '';
    if (notice) {
      const width = right - left - (other?.id === 'ad_chapter_gate' ? 147 : 0);
      _tx(ctx, notice, left + width / 2, y + 553, PETROL, F(17), _AC, width - 8);
    }
    const width = right - left, primaryW = other ? width * 0.58 : width;
    this.resultAction(ctx, next.id, next.label, left, y + 466, primaryW, 55, 'ticket', { primary: true, idx: next.idx });
    if (other) this.resultAction(ctx, other.id, other.label, left + primaryW + 10, y + 466, width - primaryW - 10, 55, 'outline', { station: other.station });
    if (other?.id === 'ad_chapter_gate') {
      this.resultAction(ctx, restart.id, restart.label, right - 132, y + 524, 132, 45, 'outline');
    }
  }

  drawScoreGuide(ctx, withSchedule) {
    const [w, h] = PANEL_SIZES.score_guide, x = (VW - w) / 2, y = (VH - h) / 2;
    const left = x + 24, innerW = w - 48, gap = 14;
    this.drawPanel(ctx, x, y, w, h, L('HOW TO SCORE', '本站怎么得分'), 'star');
    _tx(ctx, L('Riders score their boarding layer', '到站乘客按发车层数得分'), left, y + 110, INK, F(22), _AL);
    const layerW = (innerW - 4 * 8) / 5;
    LAYER_POINTS.forEach((points, i) => {
      const bx = left + i * (layerW + 8), cx = bx + layerW / 2;
      const label = i === LAYER_POINTS.length - 1 ? L('LAYER 5+', '5 层及以上') : L('LAYER ' + (i + 1), '第 ' + (i + 1) + ' 层');
      _bx(ctx, bx, y + 126, layerW, 74, 8, i === LAYER_POINTS.length - 1 ? SELECTED : RECESS, PAPER_EDGE, 1.5);
      _tx(ctx, label, cx, y + 151, PETROL, F(18), _AC);
      _tx(ctx, '+' + points, cx, y + 187, INK, F(31, true), _AC);
    });
    const lootW = 390, clockX = left + lootW + gap, clockW = innerW - lootW - gap;
    _bx(ctx, left, y + 224, lootW, 184, 10, RECESS);
    _bx(ctx, clockX, y + 224, clockW, 184, 10, RECESS);
    _tx(ctx, L('ROUTE LOOT & STUNTS', '战利品与特技'), left + 14, y + 256, INK, F(20), _AL);
    Object.entries(COIN_TYPES).forEach(([type, coin], i) => {
      const cx = left + 24 + i * 121;
      drawCollectibleCoin(ctx, type, cx, y + 291, 12);
      _tx(ctx, L(coin.en, coin.zh) + ' +' + coin.points, cx + 18, y + 297, INK, F(17), _AL, 91);
    });
    _tx(ctx, L('Mail +10  ·  Crate +8', '邮袋 +10 · 木箱 +8'), left + 14, y + 336, INK, F(19), _AL);
    _tx(ctx, L('Clean landing +3  ·  Full flip +10', '贴坡 +3 · 整圈空翻 +10'), left + 14, y + 377, INK, F(19), _AL);
    _tx(ctx, L('ON-TIME BONUS', '准点飙车奖'), clockX + 14, y + 256, INK, F(20), _AL);
    _tx(ctx, L('Up to +20', '最多 +20'), clockX + 14, y + 302, INK, F(25, true), _AL);
    _tx(ctx, L('Stunts add time to the clock.', '完成特技可补回计时。'), clockX + 14, y + 337, PETROL, F(18), _AL, clockW - 28);
    if (withSchedule) _tx(ctx, L('Arrive on time for S or SS.', '准点到站才可获 S 或 SS。'), clockX + 14, y + 378, INK, F(18), _AL, clockW - 28);
  }

  drawStationsModal(ctx, world, progress) {
    const [w, h] = PANEL_SIZES.stations, x = (VW - w) / 2, y = (VH - h) / 2;
    this.drawPanel(ctx, x, y, w, h, L('MAP', '站点地图'), 'map');

    const worldIdx = Math.max(0, Math.min(WORLDS.length - 1, this.stationWorld));
    const pad = 24, gap = 12, innerW = w - pad * 2, left = x + pad;
    const cardW = (innerW - gap * 2) / 3, cardH = 132;
    WORLDS.forEach((chapter, idx) => {
      this.drawTab(ctx, 'station_world_tab', trWorldName(idx, chapter.name),
        left + idx * (cardW + gap), y + 82, cardW, 45, worldIdx === idx, { worldIdx: idx });
    });

    const [start, end] = WORLDS[worldIdx].range;
    const chapterLock = progress.chapterGate(start + 1);
    const guide = progress.chapterGate();
    const focusedGate = chapterLock || guide;
    const easiest = focusedGate ? progress.easiestMissingS(focusedGate.station) : null;
    for (let index = start; index < end; index++) {
      const level = LEVELS[index], offset = index - start;
      const bx = left + (offset % 3) * (cardW + gap);
      const by = y + 144 + Math.floor(offset / 3) * (cardH + gap);
      const open = progress.isLevelUnlocked(index), active = level.id === world.level.id;
      const rank = progress.data.rankByLevel[level.id], best = progress.data.bestByLevel[level.id];
      const role = SQUAD_CARDS[STATION_CARD_REWARDS[level.id]];
      const paint = TRAIN_SKINS.find(item => item.station === level.index);
      const nextVehicle = VEHICLES.find(vehicle => vehicle.station === level.index + 1);
      const unlock = role ? trCardName(role) : paint ? trSkinName(paint) : nextVehicle ? L(...nextVehicle.name) : '';
      this.drawToyCard(ctx, bx, by, cardW, cardH, {
        fill: active ? SELECTED : open ? PAPER : SLATE, border: active ? AMBER : INK, radius: 12,
      });
      const tab = rank || (active ? L('HERE', '当前') : '');
      _tx(ctx, String(level.index).padStart(2, '0'), bx + 14, by + 29, INK, F(20, 1), _AL);
      if (tab) {
        _bx(ctx, bx + cardW - 61, by + 10, 49, 25, 6, active ? AMBER : rank === 'SS' ? PETROL : SUCCESS);
        _tx(ctx, tab, bx + cardW - 36.5, by + 28, !active && rank === 'SS' ? PAPER : INK, F(15), _AC);
      } else if (!open) drawIcon(ctx, 'lock', bx + cardW - 23, by + 22, 18, INK);
      _tx(ctx, trStationTitle(level), bx + 14, by + 59, INK, F(20), _AL, cardW - 28);
      const detail = open ? L(level.maxPop + ' riders', level.maxPop + ' 人') + '  ·  ' +
        (Number.isFinite(best) ? L('Best ' + best, '最高 ' + best) : L('B at ' + level.targets[0], 'B 线 ' + level.targets[0]))
        : chapterLock ? L(chapterLock.medals + '/' + chapterLock.required + ' S medals', 'S 勋章 ' + chapterLock.medals + '/' + chapterLock.required)
          : L('Clear station ' + index, '先通关第 ' + index + ' 站');
      _tx(ctx, detail, bx + 14, by + 88, PETROL, F(17), _AL, cardW - 28);
      if (unlock) _tx(ctx, L('First clear · ', '首通 · ') + unlock, bx + 14, by + 115, PETROL, F(15), _AL, cardW - 28);
      if (open) this.addBox('pick_level', bx, by, cardW, cardH, { idx: index });
    }

    const footerY = y + 452;
    const canReplay = Number.isInteger(easiest);
    const footerW = canReplay ? (innerW - gap) / 2 : innerW;
    if (canReplay) {
      this.drawToyBtn(ctx, left, footerY, footerW, 70, { fill: AMBER, radius: 10 });
      _tx(ctx, L('REPLAY STATION ' + (easiest + 1), '重玩第 ' + (easiest + 1) + ' 站'), left + 16, footerY + 29, INK, F(19), _AL, footerW - 32);
      _tx(ctx, L(focusedGate.missing + ' S medals to next chapter', '距下一章还差 ' + focusedGate.missing + ' 枚 S'),
        left + 16, footerY + 52, INK, F(16), _AL, footerW - 32);
      this.addBox('pick_level', left, footerY, footerW, 70, { idx: easiest });
    }
    const ex = left + (canReplay ? footerW + gap : 0), open = progress.isEndlessUnlocked();
    this.drawToyBtn(ctx, ex, footerY, footerW, 70, { fill: open ? PETROL : RECESS, radius: 10 });
    drawIcon(ctx, open ? 'vehicle' : 'lock', ex + 25, footerY + 31, 22, open ? AMBER : INK);
    _tx(ctx, L('ENDLESS MODE', '无尽挑战'), ex + 47, footerY + 29, open ? PAPER : INK, F(20), _AL, footerW - 60);
    _tx(ctx, open ? L('Best wave ' + progress.data.bestEndlessWave, '最高波次 ' + progress.data.bestEndlessWave)
      : L('Clear station ' + ENDLESS_UNLOCK_STATION + ' to unlock', '第 ' + ENDLESS_UNLOCK_STATION + ' 站通关后开放'),
      ex + 47, footerY + 53, open ? PAPER : INK, F(17), _AL, footerW - 60);
    if (open) this.addBox('start_endless', ex, footerY, footerW, 70);
  }

  drawGarageModal(ctx, progress, level) {
    const [w, h] = PANEL_SIZES.garage, x = (VW - w) / 2, y = (VH - h) / 2;
    const endless = this.garageTab === 'endless';
    this.drawPanel(ctx, x, y, w, h, L('GARAGE', '车库'), 'wrench');
    if (this.garageTab !== 'vehicles') {
      const walletLabel = endless ? L('Endless gold', '无尽金币') : L('Cosmetic gold', '外观金币');
      drawCoinGlyph(ctx, x + w - 315, y + 34, 11);
      _tx(ctx, walletLabel, x + w - 294, y + 41, PAPER, F(18), _AL, 139);
      _tx(ctx, String(progress.wallet(endless)), x + w - 84, y + 42, AMBER, F(24, true), _AR, 70);
    }
    const tabs = [
      ['vehicles', L('Vehicles', '载具')],
      ['chars', L('Crew looks', '角色外观')],
      ['paint', L('Paint', '主线涂装')],
    ];
    if (progress.isEndlessUnlocked()) tabs.push(['endless', L('Endless paint', '无尽涂装')]);
    const tabW = (w - 48 - (tabs.length - 1) * 8) / tabs.length;
    tabs.forEach(([tab, text], i) =>
      this.drawTab(ctx, 'garage_tab', text, x + 24 + i * (tabW + 8), y + 85, tabW, 45, tab === this.garageTab, { tab }));
    if (this.garageTab === 'vehicles') this.drawVehicleCollection(ctx, progress, x, y, w, level);
    else if (this.garageTab === 'chars') this.drawRiderCollection(ctx, progress, x, y, w, level);
    else this.drawPaintCollection(ctx, progress, x, y, w, { ...level, isEndless: endless });
  }

  drawVehicleCollection(ctx, progress, x, y, w, level) {
    const selection = progress.selectedVehicle(level.isEndless);
    this.drawVehicleCards(ctx, progress, x, y + 154, w, level, selection, 'pick_vehicle');
    this.resultAction(ctx, 'pick_vehicle', L('Route default', '按关卡自动选车'), x + 24, y + 442, w - 48, 60,
      selection === 'auto' ? 'ticket' : 'outline', { vehicleId: 'auto' });
  }

  drawEndlessVehicleModal(ctx, progress, draft) {
    const [w, h] = PANEL_SIZES.endless_vehicle, x = (VW - w) / 2, y = (VH - h) / 2;
    this.drawPanel(ctx, x, y, w, h, L('CHOOSE AN ENDLESS VEHICLE', '选择无尽载具'), 'vehicle');
    _tx(ctx, L('This vehicle stays with your crew for every wave.', '本次挑战的所有波次使用同一辆车。'), x + 24, y + 101, PETROL, F(19), _AL);
    this.drawVehicleCards(ctx, progress, x, y + 121, w, draft.level, draft.vehicleId, 'pick_endless_vehicle', draft.starting);
    const canStart = !draft.starting && progress.isVehicleUnlocked(draft.vehicleId);
    this.drawTicket(ctx, x + 24, y + 402, w - 48, 57, L('START ENDLESS', '开始无尽'), '', canStart);
    this.addBox('confirm_endless', x + 24, y + 402, w - 48, 57, { primary: true, disabled: !canStart });
  }

  drawVehicleCards(ctx, progress, x, y, w, level, selection, action, disabled = false) {
    const active = selection === 'auto' ? progress.getVehicleId(level) : selection;
    const skin = progress.getActiveSkin(level.isEndless);
    const cardW = (w - 48 - 14) / 2;
    VEHICLES.forEach((vehicle, index) => {
      const left = x + 24 + index % 2 * (cardW + 14);
      const top = y + Math.floor(index / 2) * 134;
      const open = progress.isVehicleUnlocked(vehicle.id);
      const chosen = active === vehicle.id;
      this.drawToyCard(ctx, left, top, cardW, 122,
        { fill: chosen ? SELECTED : open ? PAPER : SLATE, border: chosen ? AMBER : INK, radius: 11 });
      _bx(ctx, left + 10, top + 12, 124, 98, 8, RECESS);
      if (this.stage) {
        const img = this.stage.trainPreview(skin, vehicle, level);
        const scale = Math.min(118 / img.width, 76 / img.height);
        ctx.drawImage(img, left + 72 - scale * img.width / 2, top + 61 - scale * img.height / 2, scale * img.width, scale * img.height);
      }
      const contentX = left + 148, contentW = cardW - 158;
      _tx(ctx, L(...vehicle.name), contentX, top + 36, INK, F(23), _AL, contentW);
      _tx(ctx, L(...VEHICLE_TRAITS[vehicle.id]), contentX, top + 63, PETROL, F(17), _AL, contentW);
      const condition = !open ? L('Unlock at #' + vehicle.station, '第 ' + vehicle.station + ' 关解锁')
        : selection === vehicle.id ? L('Selected', '已选择') : chosen ? L('Route default', '本关默认') : '';
      if (condition) {
        drawIcon(ctx, open ? 'check' : 'lock', contentX + 7, top + 92, 15, INK);
        _tx(ctx, condition, contentX + 21, top + 98, PETROL, F(17), _AL, contentW - 22);
      }
      this.addBox(action, left, top, cardW, 122, { vehicleId: vehicle.id, disabled: disabled || !open });
    });
  }

  drawRiderCollection(ctx, progress, x, y, w, level) {
    const cards = SQUAD_CARD_LIST.filter(card => progress.isRoleUnlocked(card.id));
    const focus = cards.find(card => card.id === this.crewFocus) || cards[0];
    const mechanics = level ? stationMechanics(level) : [];
    const cw = Math.min(218, (w - 48) / cards.length);
    cards.forEach((card, i) => {
      const bx = x + 24 + i * cw;
      const selected = card.id === focus.id;
      this.drawToyCard(ctx, bx, y + 153, cw - 8, 104, { fill: selected ? SELECTED : PAPER, border: selected ? AMBER : INK, radius: 11 });
      drawPortrait(ctx, card.typeId, bx + (cw - 8) / 2, y + 191, 1.62);
      _tx(ctx, trCardName(card), bx + (cw - 8) / 2, y + 238, INK, F(18), _AC);
      this.addBox('focus_crew', bx, y + 153, cw - 8, 104, { cardId: card.id });
    });
    const skin = RIDER_SKINS.find(item => item.typeId === focus.typeId);
    const state = progress.cosmeticState(skin.id);
    const counter = counterForRole(mechanics, focus.typeId);
    _bx(ctx, x + 24, y + 274, w - 48, 77, 10, RECESS);
    _tx(ctx, trCardName(focus), x + 38, y + 302, INK, F(24), _AL);
    if (counter) this.drawCounterBadge(ctx, counter, x + w - 38, y + 285);
    _tx(ctx, L(...focus.specialty), x + 38, y + 331, PETROL, F(21), _AL, w - 76);
    _bx(ctx, x + 24, y + 365, w - 48, 137, 11, PAPER, INK, 2);
    _bx(ctx, x + 38, y + 379, 103, 109, 9, RECESS);
    drawPortrait(ctx, focus.typeId, x + 90, y + 432, 2.08, skin.color);
    _tx(ctx, L(...skin.name), x + 160, y + 414, INK, F(25), _AL, w - 420);
    _tx(ctx, state.equipped ? L('Equipped', '已装备') : state.owned ? L('Collected', '已收藏') : this.collectionPrice(skin, false),
      x + 160, y + 453, PETROL, F(19), _AL, w - 420);
    this.drawCosmeticAction(ctx, state, skin, x + w - 245, y + 420);
  }

  drawPaintCollection(ctx, progress, x, y, w, level) {
    const endless = level.isEndless;
    const equipped = progress.getActiveSkin(endless);
    const options = TRAIN_SKINS.filter(skin => progress.cosmeticState(skin.id, endless));
    const skin = options.find(paint => paint.id === this.skinFocus) || equipped;
    const state = progress.cosmeticState(skin.id, endless);
    const gap = 8, bw = (w - 48 - gap * (options.length - 1)) / options.length;
    options.forEach((paint, i) => {
      const bx = x + 24 + i * (bw + gap);
      const selected = paint.id === skin.id;
      const owned = progress.isSkinUnlocked(paint.id, endless);
      this.drawToyCard(ctx, bx, y + 153, bw, 95, { fill: selected ? SELECTED : owned ? PAPER : SLATE, border: selected ? AMBER : INK, radius: 10 });
      _bx(ctx, bx + 10, y + 165, bw - 20, 29, 6, paint.bodyTop, paint.bodyBot, 1.6);
      if (!owned || paint.id === equipped.id) drawIcon(ctx, owned ? 'check' : 'lock', bx + bw - 21, y + 179, 17, INK);
      _tx(ctx, trSkinName(paint), bx + bw / 2, y + 223, INK, F(17), _AC, bw - 12);
      this.addBox('focus_paint', bx, y + 153, bw, 95, { skinId: paint.id });
    });

    const previewW = (w - 48) * 0.48, detailX = x + 42 + previewW, detailW = x + w - 24 - detailX;
    _bx(ctx, x + 24, y + 270, previewW, 229, 11, RECESS, PAPER_EDGE, 1.5);
    if (this.stage) {
      const img = this.stage.trainPreview(skin, vehicleById(progress.getVehicleId(level)), level);
      const scale = Math.min((previewW - 22) / img.width, 176 / img.height);
      ctx.drawImage(img, x + 24 + (previewW - img.width * scale) / 2, y + 384 - img.height * scale / 2, img.width * scale, img.height * scale);
    }
    const status = state.equipped ? L('Equipped', '已装备') : state.owned ? L('Collected', '已收藏')
      : skin.station ? L('Clear station ' + skin.station, '通关第 ' + skin.station + ' 站')
      : skin.wave ? L('Clear Endless wave ' + skin.wave, '完成无尽第 ' + skin.wave + ' 波')
      : this.collectionPrice(skin, endless);
    _tx(ctx, trSkinName(skin), detailX, y + 321, INK, F(31), _AL, detailW);
    _tx(ctx, status, detailX, y + 363, PETROL, F(19), _AL, detailW);
    if (!state.owned && skin.price && (skin.station || skin.wave)) {
      _tx(ctx, L('Or buy · ', '或购买 · ') + this.collectionPrice(skin, endless),
        detailX, y + 393, PETROL, F(18), _AL, detailW);
    }
    if (!state.equipped) this.drawCosmeticAction(ctx, state, skin, detailX, y + 420);
  }

  collectionPrice(skin, endless) {
    const gate = endless ? L('Wave ' + skin.minWave, '无尽第 ' + skin.minWave + ' 波')
      : skin.medals + ' S' + (skin.mastery ? ' · ' + skin.mastery + ' SS' : '');
    return gate + L(' · ' + skin.price + ' gold', ' · ' + skin.price + ' 外观金币');
  }

  drawCosmeticAction(ctx, state, skin, x, y) {
    if (!state.owned && !state.canBuy) return;
    const text = state.equipped ? L('Use original', '换回原装')
      : state.owned ? L('Equip', '装备') : L('Buy · ' + skin.price + ' G', '购买 · ' + skin.price + ' 金币');
    this.resultAction(ctx, 'equip_cosmetic', text, x, y, 208, 46, 'ticket', { skinId: skin.id });
  }

  drawPauseModal(ctx, muted, bgmMuted, isTouch = false, title = false) {
    const [w, h] = PANEL_SIZES.pause;
    const x = (VW - w) / 2, y = (VH - h) / 2;
    const left = x + 24, columnW = (w - 66) / 2, right = left + columnW + 18;
    this.drawPanel(ctx, x, y, w, h, title ? L('SETTINGS', '设置') : L('PAUSED', '已暂停'), 'settings');
    _tx(ctx, L('DRIVING CONTROLS', '驾驶操作'), left, y + 109, INK, F(21), _AL);
    _tx(ctx, L('PREFERENCES', '偏好设置'), right, y + 109, INK, F(21), _AL);
    _bx(ctx, left, y + 123, columnW, 107, 10, RECESS);
    const hints = isTouch
      ? [L('Left pads · Duck / Brake', '左侧踏板 · 缩头 / 刹车'), L('Right pads · Jump / Throttle', '右侧踏板 · 跳跃 / 油门')]
      : [L('A / D  ·  Brake / Throttle', 'A / D  ·  刹车 / 油门'), L('W / Space  ·  Jump', 'W / 空格  ·  豚跳'), L('S  ·  Duck', 'S  ·  缩头')];
    hints.forEach((hint, i) => _tx(ctx, hint, left + 14, y + (isTouch ? 167 : 153) + i * 28, INK, F(19), _AL, columnW - 28));
    this.drawTool(ctx, 'score_guide', left + columnW, y + 244, columnW, 56, L('HOW TO SCORE', '计分说明'), 'star');
    const shortcutsW = (columnW - 9) / 2;
    this.drawTool(ctx, 'open_stations', left + shortcutsW, y + 310, shortcutsW, 56, L('ROUTE MAP', '站点地图'), 'map');
    this.drawTool(ctx, 'open_garage', left + columnW, y + 310, shortcutsW, 56, L('GARAGE', '车库'), 'wrench');
    const preferences = [
      ['toggle_bgm', L('Music', '音乐'), bgmMuted ? L('Off', '关') : L('On', '开'), bgmMuted],
      ['mute', L('Sound effects', '音效'), muted ? L('Off', '关') : L('On', '开'), muted],
      ['toggle_lang', L('Language', '语言'), isZh() ? '简体中文' : 'ENGLISH', false],
    ];
    preferences.forEach(([id, label, value, off], i) => {
      const ry = y + 123 + i * 66;
      this.drawToyBtn(ctx, right, ry, columnW, 54, { fill: PAPER, radius: 8, shadow: 2 });
      _tx(ctx, label, right + 15, ry + 34, INK, F(18), _AL);
      _bx(ctx, right + columnW - 120, ry + 10, 107, 34, 6, off ? RECESS : i === 2 ? SELECTED : SUCCESS);
      _tx(ctx, value, right + columnW - 67, ry + 33, INK, F(17), _AC, 95);
      this.addBox(id, right, ry, columnW, 54, { label });
    });
    if (!title) this.resultAction(ctx, 'reset', L('RESTART STATION', '重新开始本站'), left, y + 404, columnW, 60, 'outline');
    this.resultAction(ctx, 'close_modal', title ? L('BACK TO TITLE', '返回首页') : L('▶  RESUME', '▶  继续'),
      right, y + 404, columnW, 60, 'ticket', { primary: true, focusKey: 'resume' });
  }
}
