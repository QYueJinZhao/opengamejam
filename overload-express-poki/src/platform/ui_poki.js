// Poki Polished Tactile UI — Clean Vector Craftsmanship + Ultra-Short Universal Hints (1-3 Words)
import { LEVELS, WORLDS, pickRunTitle, TRAIN_SKINS, RIDER_SKINS, STATION_CARD_REWARDS, ENDLESS_UNLOCK_STATION, SQUAD_CARDS, SQUAD_CARD_LIST, todayDateKey } from '../core/levels.js';
import { LAYER_POINTS, layerPoints } from '../core/physics.js';
import { COIN_TYPES } from '../core/coins.js';
import { FORMATION_GUIDES, stationMechanics, counterForRole } from '../core/formations.js';
import { VW, VH, FONT, MONO, rrect, drawCollectibleCoin, drawPortrait } from '../core/render.js';
import { drawIcon } from '../core/icons.js';
import {
  isZh, L, trRole, trRarity, trCardName, trCardBadge, trCardDesc,
  trSkinName,
  trPerkName, trPerkBadge, trPerkDesc, trBiome,
  trWorldName, trStationTitle,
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
const MUTED = _C10;

const BIOME_BADGE = {
  sun: { label: 'MEADOW', bg: _C17, fg: _C18 },
  viaduct: { label: 'VIADUCT', bg: _C7, fg: _C12 },
  city: { label: 'SKYWALK', bg: _C16, fg: '#163F47' },
  canyon: { label: 'CANYON', bg: '#FFEDD5', fg: '#C2410C' },
  snow: { label: 'ICY SNOW', bg: _C16, fg: '#163F47' },
  sunset: { label: 'ROYAL', bg: _C15, fg: '#163F47' },
  lava: { label: 'VOLCANO', bg: '#FFF6E3', fg: '#B91C1C' },
  storm: { label: 'STORM', bg: _C7, fg: '#163F47' },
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

function arrivalTipText(reason, hasSumo) {
  const base = hasSumo ? L(' Use Sumo as the base.', ' · 可用胖叔打底') : '';
  switch (reason) {
    case 'king_fell': return L('The King fell. Seat him on a stable tower.', '国王摔落 · 让国王坐稳塔顶') + base;
    case 'king_clash': return L('Rival kings clashed. Seat them apart.', '王不见王 · 将两位国王分开');
    case 'slope': return L('A tower shifted on the hill. Build a wider base.', '坡道甩散了人塔 · 加宽塔底') + base;
    case 'express': return L('The express shook the crew. Duck as it passes.', '会车甩落了乘客 · 两车交错时缩头');
    case 'brake': return L('Grip broke under braking. Duck into the stop.', '急刹时松手了 · 进站前按住缩头');
    case 'downhill': return L('The stack tipped downhill. Brake before the descent.', '下坡晃散了高塔 · 下坡前刹车') + base;
    case 'tip': return L('The tower tipped. Brake and duck as it wobbles.', '高塔翻散了 · 摇晃时刹车并缩头') + base;
    case 'bridge': return L('Duck before the low bridge reaches the roof.', '撞到限高桥 · 桥到车头前按住缩头');
    case 'landing': return L('Hard landing. Level out before contact.', '落地震散高塔 · 轻调车头后再着地');
    case 'rock': return L('A wheel hit the rock. Jump earlier.', '车轮磕上暗石 · 提前起跳越过');
    case 'crate': return L('Crate hit. Accelerate or jump.', '木箱颠散高塔 · 加速撞碎或起跳越过');
    case 'accelerate': return L('The launch threw riders back. Ease off the throttle.', '起步甩落乘客 · 适时松开油门') + base;
    case 'fall': return L('A rider fell. Try a wider base.', '有人跌落 · 把底层摆稳些');
    case 'board': return L('No riders arrived. Start with riders on the roof.', '没人到站 · 先把乘客放到车顶');
    case 'mail_ducked': return L('Passed under the mail. Stand up to catch it.', '缩头错过邮袋 · 接袋时先站起');
    case 'coins': return L('Stack higher or jump from a ramp to reach the toys.', '错过高处玩具 · 叠高一点，或冲坡起跳');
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
    this.resultAge = Infinity;
    this.reduceResultMotion = false;
    this.gradeAt = 0;
    this.awardAt = 0;
    this.awardDuration = 0.7;
    this.resultDoneAt = 0;
    this.resultFocus = -1;
  }

  setPolaroid(img, caption) {
    this.polaroid = img ? { img, caption: caption || '' } : null;
  }

  showToast(text, dur = 1.9) {
    this.toast = { text, life: dur, maxLife: dur };
  }

  beginResult(meta = {}) {
    this.hitboxes.length = 0;
    this.resultFocus = -1;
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

  update(dt) {
    if (!this.resultReady()) this.resultAge = Math.min(this.resultDoneAt, this.resultAge + dt);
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
      perkChoices = [], perkRerolled = false,
      resultMeta = {},
    } = state;

    this.viewScale = state.viewScale || 1;
    this.visibleTop = state.topV ?? 0;
    this.visibleBottom = state.bottomV ?? VH;
    this.visibleLeft = leftV;
    this.visibleRight = rightV;
    const panelWidth = modal === 'result' && rightV - leftV >= 1144 ? 1120 : 716;
    const panelHeight = modal === 'result' ? 594 : 1;
    this.panelScale = modal ? Math.max(1, Math.min(1.30, 0.85 / (state.viewScale || 1),
      (rightV - leftV - 24) / panelWidth, (this.visibleBottom - this.visibleTop - 24) / panelHeight)) : 1;
    this.drawnWorld = world;
    this.drawnMode = uiMode;
    this.drawnModal = modal;
    this.drawnPhase = world.phase;
    if (!modal && uiMode === 'title') {
      this.drawTitle(ctx, world, progress, muted, leftV, rightV, isTouch);
    } else if (!modal) {
      this.drawPlayHUD(ctx, world, progress, muted, bgmMuted, leftV, rightV, isTouch);
    }

    if (this.panelScale > 1) {
      ctx.save();
      ctx.translate(VW / 2, VH / 2);
      ctx.scale(this.panelScale, this.panelScale);
      ctx.translate(-VW / 2, -VH / 2);
    }
    if (modal === 'stations') this.drawStationsModal(ctx, world, progress, leftV, rightV);
    else if (modal === 'score_guide') this.drawScoreGuide(ctx, leftV, rightV, Boolean(world.level.trackDecisions));
    else if (modal === 'garage') this.drawGarageModal(ctx, progress, leftV, rightV, world.level);
    else if (modal === 'result') this.drawResultModal(ctx, world, progress, resultMeta, leftV, rightV);
    else if (modal === 'perks') this.drawPerksModal(ctx, world, perkChoices, perkRerolled, leftV, rightV);
    else if (modal === 'pause') this.drawPauseModal(ctx, muted, bgmMuted, leftV, rightV, world);
    if (this.panelScale > 1) ctx.restore();

    if (this.toast && modal !== 'result' && (modal || world.phase !== 'running' || !(world.tunnelAlert || world.terminalBrakeActive || world.passingAlert || world.tipWarning))) {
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
    this.drawToyCard(ctx, leftV + 16, y, 136, size, { radius: 16, shadow: 3 });
    drawCoinGlyph(ctx, leftV + 42, y + size / 2, 13);
    _tx(ctx, String(progress.data.tickets), leftV + 66, y + size / 2 + 9, INK, F(27, 1), _AL);
    const x = VW / 2;
    this.drawToyCard(ctx, x - 184, 83, 368, 124, { fill: PETROL, radius: 18, shadow: 3 });
    _bx(ctx, x - 176, 91, 352, 108, 14, null, AMBER, 2);
    for (const sx of [x - 166, x + 166]) for (const sy of [101, 189]) {
      ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); _fi(ctx, PAPER);
    }
    _tx(ctx, 'OVERLOAD', x, 142, PAPER, F(49), _AC);
    _tx(ctx, isZh() ? '满载特快' : 'EXPRESS', x, 182, AMBER, F(34), _AC);
    const bottom = this.visibleBottom - 134;
    this.drawTicket(ctx, x - 164, bottom, 328, 96, L('▶  PLAY', '▶  出发'), isTouch ? '' : 'SPACE');
    this.addBox('play_now', x - 164, bottom, 328, 96);
  }

  drawPlayHUD(ctx, world, progress, muted, bgmMuted, leftV, rightV, isTouch) {
    const loading = world.isBoardingPhase();
    const left = leftV + 16, right = rightV - 16;
    const size = isTouch ? 44 / this.viewScale : Math.min(64, 44 / this.viewScale);
    const y = this.visibleTop + Math.min(4, 4 / this.viewScale);
    const cardW = 194;
    this.drawToyCard(ctx, left, y, cardW, size, { radius: 16, shadow: 3 });
    if (loading) {
      drawCrewGlyph(ctx, left + 24, y + size / 2, 22, INK);
      _tx(ctx, L('SEATS', '余位'), left + 48, y + size / 2 + 8, INK, F(21), _AL);
      _tx(ctx, String(world.remainingPopulation()), left + cardW - 18, y + size / 2 + 10, INK, F(31, 1), _AR);
    } else {
      const score = world.phase === 'arrived' ? world.finalScore : world.stationScore().total;
      drawIcon(ctx, 'star', left + 24, y + size / 2, 28, AMBER);
      _tx(ctx, String(score), left + 48, y + size / 2 + 11, INK, F(34, 1), _AL);
      const cx = left + cardW - 28, cy = y + size / 2;
      ctx.beginPath(); ctx.arc(cx, cy, 19, 0, Math.PI * 2); _st(ctx, 'rgba(22,63,71,.18)', 4);
      ctx.beginPath(); ctx.arc(cx, cy, 19, -Math.PI / 2, -Math.PI / 2 + Math.min(1, score / world.level.targets[2]) * Math.PI * 2);
      _st(ctx, AMBER, 4);
      _tx(ctx, 'S', cx, cy + 6, INK, F(17), _AC);
    }
    const toolbar = loading ? [
      ['pause', null, 'Ⅱ'], ['open_garage', 'paint', L('Garage', '车库')], ['open_stations', 'map', L('Map', '选关')],
    ] : [['pause', null, 'Ⅱ']];
    toolbar.forEach(([id, icon, label], i) =>
      this.drawHudIcon(ctx, id, right - size - i * (size + 10), y, size, icon, label));
    const progressLeft = left + cardW + 24;
    const progressRight = right - toolbar.length * (size + 10) - 14;
    const width = Math.min(278, progressRight - progressLeft);
    if (width > 55) {
      const x = (progressLeft + progressRight - width) / 2;
      const cy = y + size / 2;
      _bx(ctx, x, cy - 8, width, 16, 8, 'rgba(255,246,227,.72)');
      const ratio = loading ? 0 : Math.max(0, Math.min(1, world.trainX / world.level.distance));
      ctx.beginPath(); ctx.moveTo(x + 8, cy); ctx.lineTo(x + width - 8, cy); _st(ctx, INK, 3);
      for (const bridge of world.level.tunnels || []) {
        drawIcon(ctx, bridge.walkableDeck ? 'skywalk' : 'crouch', x + bridge.x / world.level.distance * width, cy - 15, 13, INK);
      }
      drawIcon(ctx, 'train', x + 8 + (width - 16) * ratio, cy, 28, AMBER);
      drawIcon(ctx, 'check', x + width + 8, cy, 16, INK);
    }
    if (loading) {
      this.drawLoadingDock(ctx, world, left, right, isTouch);
      if (world.phase === 'loading') this.drawFormationSign(ctx, world, left, right);
    } else if (world.phase === 'running') {
      this.drawRunningControls(ctx, world, left, right, isTouch);
      const cue = world.drivingCue();
      if (cue) this.drawDrivingCue(ctx, world, cue, isTouch);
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

  drawFormationSign(ctx, world, left, right) {
    const plan = FORMATION_GUIDES[world.level.id];
    if (!plan) return;
    const x = right - 54, y = this.dockTop - 68;
    this.drawCircleBtn(ctx, 'formation_guide', x + 24, y + 24, 24, 'bulb', { fill: world.formationGuideOpen ? AMBER : PAPER });
    if (world.formationGuideOpen) {
      const width = Math.min(724, right - left - 76);
      _bx(ctx, left, y + 2, width, 44, 16, PAPER, INK, 2.5);
      ctx.font = F(19); ctx.fillStyle = INK; ctx.textAlign = _AL;
      ctx.fillText(L(...plan.hint), left + 15, y + 29, width - 30);
    }
  }

  drawLoadingDock(ctx, world, left, right, isTouch) {
    const slots = world.runCards;
    const width = right - left;
    const compact = width < 820;
    const gap = compact ? 8 : 12;
    const h = 106;
    const bottom = this.visibleBottom - 16;
    const y = bottom - h;
    this.dockTop = y;
    const undoSize = Math.max(compact ? 64 : 74, isTouch ? 44 / this.viewScale : 0);
    const goW = compact ? (isTouch ? Math.max(128, 64 / this.viewScale) : 172) : 226;
    this.drawCircleBtn(ctx, 'undo', left + undoSize / 2, y + h / 2, undoSize / 2, 'undo', { fill: PAPER });
    this.hitboxes.at(-1).disabled = Boolean(world.grabbedPerson || !world.undoStack.length);
    const areaLeft = left + undoSize + gap, areaRight = right - goW - gap;
    const actualCardW = Math.min(128, (areaRight - areaLeft - gap * (slots.length - 1)) / slots.length);
    const trayW = slots.length * actualCardW + gap * (slots.length - 1);
    const trayLeft = (areaLeft + areaRight - trayW) / 2;
    const active = slots[world.activeSlotIdx];
    const chants = {
      thin: ['Sprinter · stack high', '跑酷仔 · 叠高起跳'],
      fat: ['Sumo · balance the base', '胖叔 · 压底调配重'],
      acrobat: ['Acrobat · tie two towers', '杂技娃 · 拉索稳塔'],
      vip: ['King · ride on shoulders', '国王 · 坐稳人肩'],
    };
    const chant = L(...chants[active.typeId]), chantX = (areaLeft + areaRight) / 2;
    ctx.font = F(21);
    const chantW = Math.min(areaRight - areaLeft, ctx.measureText(chant).width + 30);
    _bx(ctx, chantX - chantW / 2, y - 49, chantW, 34, 14, PAPER);
    _tx(ctx, chant, chantX, y - 25, INK, F(21), _AC);
    slots.forEach((slot, i) => {
      const selected = world.activeSlotIdx === i;
      const x = trayLeft + i * (actualCardW + gap), top = y - (selected ? 10 : 0);
      this.drawToyCard(ctx, x, top, actualCardW, h, { fill: selected ? AMBER : PAPER, border: INK, radius: 16, shadow: 3 });
      drawPortrait(ctx, slot.typeId, x + actualCardW / 2, top + 47, 1.82);
      _tx(ctx, trCardName(SQUAD_CARDS[slot.cardId]), x + actualCardW / 2, top + 92, INK, F(17), _AC);
      _tx(ctx, String(i + 1), x + 13, top + 21, INK, F(17, 1), _AC);
      this.addBox('pick_loadout_slot', x, top, actualCardW, h, { slotIdx: i });
    });
    const canLeave = !world.grabbedPerson && (world.onBoardCount() > 0 || world.phase === 'waystation');
    const pulse = canLeave && !this.stage?.reduceMotion ? Math.sin(world.time * 3) * 1.5 : 0;
    this.drawTicket(ctx, right - goW, y - pulse, goW, h, L('▶ GO!', '▶ 发车'), isTouch ? '' : 'SPACE', canLeave);
    this.addBox('depart', right - goW, y - pulse, goW, h, { disabled: !canLeave });
  }

  drawDrivingCue(ctx, world, cue, isTouch) {
    const danger = ['bridge', 'passing', 'tilt', 'tension', 'descent', 'counter', 'wash', 'station'].includes(cue.kind);
    const icon = ['ramp', 'gap', 'skywalk', 'rock'].includes(cue.kind) ? 'jump'
      : ['tilt', 'tension'].includes(cue.kind) ? 'crouch' : danger ? 'chevronDown' : 'bolt';
    const reduced = this.stage?.reduceMotion;
    const bob = reduced ? 0 : Math.sin(world.time * 6) * 4;
    const size = 66, x = this.visibleRight - size - 14;
    const y = this.visibleTop + Math.min(225, (this.visibleBottom - this.visibleTop) * 0.27) + bob;
    this.drawToyCard(ctx, x, y, size, size, { fill: danger ? '#EF4444' : AMBER, radius: 18, shadow: 3 });
    drawIcon(ctx, icon, x + size / 2, y + size / 2, 39, danger ? PAPER : INK);
  }

  drawSpeedometer(ctx, world, x, y, radius) {
    const ratio = Math.min(1.5, world.speed / world.level.maxSpeed);
    const start = Math.PI * 0.84, end = Math.PI * 2.16;
    ctx.save();
    ctx.globalAlpha = 0.86;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); _fi(ctx, PAPER); _st(ctx, INK, 2.5);
    ctx.beginPath(); ctx.arc(x, y, radius - 8, start, end); _st(ctx, INK, 3);
    ctx.beginPath(); ctx.arc(x, y, radius - 8, start + (end - start) * 0.79, end); _st(ctx, '#EF4444', 4);
    for (let i = 0; i < 7; i++) {
      const angle = start + (end - start) * i / 6;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(angle) * (radius - 8), y + Math.sin(angle) * (radius - 8));
      ctx.lineTo(x + Math.cos(angle) * (radius - 13), y + Math.sin(angle) * (radius - 13)); _st(ctx, INK, 2);
    }
    const vibration = ratio > 1.2 && world.boosting && !this.stage?.reduceMotion ? Math.sin(world.time * 33) * 0.012 : 0;
    const angle = start + (end - start) * ratio / 1.5 + vibration;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(angle) * (radius - 16), y + Math.sin(angle) * (radius - 16)); _st(ctx, '#EF4444', 3);
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); _fi(ctx, INK);
    _tx(ctx, ratio.toFixed(2) + '×', x, y + radius * 0.55, INK, F(16, 1), _AC);
    ctx.restore();
  }

  drawRunningControls(ctx, world, left, right, isTouch) {
    const scale = this.viewScale;
    const specs = [
      { id: 'brake', key: 'A / ←', label: L('Brake', '刹车'), icon: 'arrowLeft', color: '#EF4444', active: world.driveInput < 0 },
      { id: 'crouch', key: 'S / ↓', label: L('Duck', '缩头'), icon: 'crouch', color: PETROL, active: world.crouching },
      { id: 'jump', key: 'SPACE / W', label: L('Jump', '跳跃'), icon: 'jump', color: '#22C55E', active: world.jumpHeld || world.jumpAnimTimer > 0 },
      { id: 'boost', key: 'D / →', label: L('Throttle', '油门'), icon: 'arrowRight', color: AMBER, active: world.boosting },
    ];
    if (isTouch) {
      const size = Math.max(92, 48 / scale);
      const gap = Math.max(16, 8 / scale);
      const y = this.visibleBottom - size - 18;
      specs.forEach((control, i) => {
        const x = i < 2 ? left + i * (size + gap) : right - (4 - i) * size - (3 - i) * gap;
        const down = control.active ? 3 : 0;
        if (i === 1 || i === 2) this.drawCircleBtn(ctx, control.id, x + size / 2, y + size / 2 + down, size / 2 - 2,
          control.icon, { fill: control.active ? PAPER : control.color, iconColor: control.active ? INK : PAPER });
        else {
          this.drawToyBtn(ctx, x, y + down, size, size, { fill: control.active ? PAPER : control.color, radius: 18, shadow: 3 });
          drawIcon(ctx, control.icon, x + size / 2, y + size * 0.35 + down, 33, INK);
          _tx(ctx, control.label, x + size / 2, y + size * 0.76 + down, INK, F(20), _AC);
        }
        this.hitboxes = this.hitboxes.filter(box => box.id !== control.id);
        this.addBox(control.id, x, y, size, size, { hold: true, label: control.label });
      });
      this.drawSpeedometer(ctx, world, (left + right) / 2, y + size / 2, 39);
    } else {
      const y = this.visibleBottom - 60;
      const keyWidths = [88, 88, 130, 76], gap = 10;
      let x = left;
      [specs[0], specs[3], specs[2], specs[1]].forEach((control, i) => {
        if (i === 2) x = right - 110 - keyWidths[2] - keyWidths[3] - gap * 2;
        const width = keyWidths[i], down = control.active ? 3 : 0;
        _bx(ctx, x, y + down, width, 38, 12, control.active ? control.color : 'rgba(255,246,227,.64)', INK, 2);
        _tx(ctx, control.key, x + width / 2, y + 26 + down, control.active && control.id === 'crouch' ? PAPER : INK, F(17, 1), _AC);
        this.addBox(control.id, x, y, width, 38, { hold: true, label: control.label });
        x += width + gap;
      });
      this.drawSpeedometer(ctx, world, right - 43, this.visibleBottom - 47, 41);
    }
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
      if (style === 'outline') _bx(ctx, x + 2, y + 5, w - 4, h - 10, 9, PAPER, INK, 1.5);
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
    ctx.fillStyle = '#FFB82E';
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
    const w = rightV - leftV < 1144 ? 704 : 1120;
    const h = 578, x = (VW - w) / 2, y = (VH - h) / 2;
    const left = x + 24, split = x + w * 0.62, right = x + w - 24;
    const sheet = world.scoreReceipt || world.stationScore();
    const rank = world.rankOf(world.finalScore), passed = rank.idx > 0;
    const { level } = world;
    const entry = Math.min(1, this.resultAge / 0.16);
    const stamp = Math.min(1, Math.max(0, (this.resultAge - this.gradeAt) / 0.23));
    const shake = !this.reduceResultMotion && stamp > 0 && stamp < 1 ? 4 * Math.sin(stamp * Math.PI * 4) * (1 - stamp) : 0;
    ctx.save();
    ctx.globalAlpha = entry;
    if (!this.reduceResultMotion) ctx.translate(shake, 18 * (1 - entry) ** 2);
    this.resultPaper(ctx, x, y, w, h, 66, 454, passed ? PETROL : '#163F47');

    const station = level.isEndless ? L('WAVE ' + level.wave, '无尽第 ' + level.wave + ' 波')
      : level.isDaily ? L('DAILY EXPRESS', '每日特快') : level.name + '  ' + trStationTitle(level);
    ctx.font = F(w === 704 ? 27 : 35);
    ctx.textAlign = _AL; ctx.fillStyle = PAPER;
    ctx.fillText(station, left, y + 44, split - left - 16);
    const title = meta.sceneTitle || pickRunTitle(world) || { en: 'BACK ON TRACK', zh: '整装再来', color: '#edcc94' };
    const titleWidth = right - split;
    _bx(ctx, split + 3, y + 15, titleWidth - 3, 35, 7, AMBER);
    ctx.fillStyle = INK; ctx.font = F(19); ctx.textAlign = _AC;
    ctx.fillText(L(title.en, title.zh), split + titleWidth / 2, y + 39, titleWidth - 22);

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
    reveal(0.16, () => {
      _tx(ctx, L('ARRIVED LAYERS', '到站层分'), left, y + 104, PETROL, F(19), _AL);
      _tx(ctx, '+' + sheet.crew, totalX, y + 106, INK, F(25), _AR);
      const counts = LAYER_POINTS.map((points, i) => ({ label: i + 1, count: sheet.layers[i] || 0, points }));
      const high = sheet.layers.slice(LAYER_POINTS.length).reduce((sum, count) => sum + count, 0);
      if (high) counts.push({ label: '6+', count: high, points: layerPoints(6) });
      const cell = Math.min(88, (contentW + 6) / counts.length - 6);
      counts.forEach(({ label, count, points }, i) => {
        const cellX = left + i * (cell + 6);
        _bx(ctx, cellX, y + 116, cell, 39, 6, count ? '#FFF6E3' : '#eee7d5', '#163F47', 1);
        _tx(ctx, label + '×' + count, cellX + cell / 2, y + 133, INK, F(17), _AC);
        _tx(ctx, '+' + count * points, cellX + cell / 2, y + 150, PETROL, F(14, true), _AC);
      });
    });
    const rows = [
      ['coin', L('ROUTE LOOT', '沿途战利品'), sheet.loot,
        [sheet.gold && L('Coins ', '金币 ') + sheet.gold, sheet.crates && L('Crates ', '木箱 ') + sheet.crates,
          sheet.mail && L('Mail ', '邮袋 ') + sheet.mail].filter(Boolean).join(' · ')],
      ['bolt', L('ON-TIME BONUS', '准点飙车奖'), sheet.onTimeBonus, world.runTime > 0 ? world.runTime.toFixed(1) + L('s', ' 秒') : ''],
    ];
    rows.forEach(([icon, label, score, detail], i) => reveal(0.24 + i * 0.075, () => {
      const ry = y + 191 + i * 66;
      _bx(ctx, left, ry - 19, contentW, 55, 6, i === 0 ? '#FFF6E3' : '#FFF6E3');
      if (icon === 'coin') drawCoinGlyph(ctx, left + 13, ry, 8);
      else _di(ctx, icon, left + 13, ry, 10, PETROL);
      _tx(ctx, label, left + 30, ry + 7, PETROL, F(18), _AL);
      if (detail) _tx(ctx, detail, left + 30, ry + 23, PETROL, F(13, true), _AL);
      _tx(ctx, '+' + (score || 0), totalX - 7, ry + 8, INK, F(23), _AR);
    }));

    const needsSchedule = world.lateForMastery && world.finalScore >= level.targets[2];
    const gap = passed && rank.idx < 3
      ? { label: 'S', need: level.targets[2] - world.finalScore, target: level.targets[2] }
      : world.nextRankGap(world.finalScore);
    reveal(0.465, () => {
      this.resultSeam(ctx, left, y + 311, contentW);
      _tx(ctx, L('TOTAL SCORE', '总分'), left, y + 345, PETROL, F(21), _AL);
      _tx(ctx, String(world.finalScore), left, y + 390, INK, F(53), _AL);
      const progressX = left + 166, progressW = totalX - progressX;
      const goal = needsSchedule ? L('ON TIME FOR S / SS', '准点可获 S / SS')
        : gap ? L(gap.need + ' PTS TO ' + gap.label, '距 ' + gap.label + ' 还差 ' + gap.need + ' 分')
        : L('SS TARGET REACHED', '已达到 SS 目标');
      ctx.font = F(19); ctx.fillStyle = PETROL; ctx.textAlign = _AL;
      ctx.fillText(goal, progressX, y + 351, progressW);
      _bx(ctx, progressX, y + 365, progressW, 12, 6, '#e7e5d8');
      const filled = Math.min(1, world.finalScore / (gap?.target || level.targets[3])) * progressW;
      if (filled > 0) _bx(ctx, progressX, y + 365, filled, 12, Math.min(6, filled / 2), PETROL);
    });

    const reason = world.arrivalTip();
    const tip = needsSchedule ? L('Boost between hazards to arrive on time.', '避开机关后加油，争取准点到站。')
      : rank.idx < 3 || reason === 'king_fell' || reason === 'king_clash' ? arrivalTipText(reason, world.getRoleCard('fat')) : '';
    if (tip) reveal(this.gradeAt, () => {
      _bx(ctx, left, y + 405, contentW, 29, 5, '#FFF6E3');
      ctx.fillStyle = '#163F47'; ctx.font = F(17); ctx.textAlign = _AL;
      ctx.fillText(tip, left + 10, y + 425, contentW - 20);
    });
    this.drawResultPhoto(ctx, split + 24, right, y, rank, stamp);
    this.drawResultWallet(ctx, progress, meta, level.isEndless, split + 16, right, y, w > 704);
    this.resultSeam(ctx, left, y + 454, right - left);
    if (this.resultReady()) this.drawResultActions(ctx, world, progress, meta, passed, rank, left, right, y);
    ctx.restore();

    const focus = this.hitboxes[this.resultFocus];
    if (focus) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      _bx(ctx, focus.x + 3, focus.y + 3, focus.w - 6, focus.h - 6, 9, null, '#a4591c', 4);
      ctx.restore();
    }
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
    else _di(ctx, 'train', 0, 8 + h / 2, 24, PAPER);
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

  drawResultWallet(ctx, progress, meta, endless, x, right, y, showHistory) {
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
    if (meta.hasHistory && showHistory) {
      ctx.fillStyle = PETROL; ctx.font = F(16); ctx.textAlign = _AL;
      ctx.fillText(L('Previous best reward ', '历史最高奖励 ') + meta.previousReward, x, y + 413, right - x - 144);
    }
    if (p > 0 && p < 1 && earned && !this.reduceResultMotion) {
      for (let i = 0; i < 4; i++) {
        const t = p * 1.4 - i * 0.12;
        if (t > 0 && t < 1) drawCoinGlyph(ctx, right - 8 - t * (right - x - 24), y + 344 - Math.sin(t * Math.PI) * 39, 7);
      }
    }
  }

  drawResultActions(ctx, world, progress, meta, passed, rank, left, right, y) {
    const { level } = world;
    let next = { id: 'next_level', label: L('NEXT STATION  ▶', '下一站  ▶') };
    let other = { id: 'retry', label: rank.idx < 3 ? L('REPLAY FOR S', '原阵冲 S') : L('BEAT RECORD', '再刷纪录') };
    if (!passed) {
      const adjust = { id: 'adjust_formation', label: L('ADJUST CREW', '调整阵型') };
      const showGuide = progress.shouldShowFormation(level.id);
      next = showGuide ? adjust : { id: 'retry', label: L('SAME CREW AGAIN', '原阵再来') };
      other = showGuide ? null : adjust;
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
      : meta.hasHistory && right - left < 680 ? L('Previous best reward ', '历史最高奖励 ') + meta.previousReward : '';
    if (notice) {
      _bx(ctx, left, y + 434, right - left, 22, 4, '#FFF6E3');
      _tx(ctx, notice, (left + right) / 2, y + 451, PETROL, F(16), _AC);
    }
    const width = right - left, primaryW = other ? width * 0.58 : width;
    this.resultAction(ctx, next.id, next.label, left, y + 466, primaryW, 55, 'ticket', { primary: true, idx: next.idx });
    if (other) this.resultAction(ctx, other.id, other.label, left + primaryW + 10, y + 466, width - primaryW - 10, 55, 'outline', { station: other.station });
    if (next.id !== 'open_stations') this.resultAction(ctx, 'open_stations', L('Map', '选关'), left, y + 524, 132, 45, 'outline');
    if (meta.endlessOpened) this.resultAction(ctx, 'start_endless', L('Try Endless', '试试无尽'), left + 138, y + 524, 154, 45);
    this.resultAction(ctx, 'open_garage', L('Garage', '车库'), right - 136, y + 524, 136, 45, 'outline');
    const canBuy = [...RIDER_SKINS, ...TRAIN_SKINS].some(skin => progress.cosmeticState(skin.id, level.isEndless)?.canBuy);
    if (canBuy) {
      ctx.beginPath(); ctx.arc(right - 30, y + 537, 6, 0, Math.PI * 2);
      _fi(ctx, '#cd4843');
    }
  }

  drawScoreGuide(ctx, left, right, withSchedule) {
    this.drawBackdrop(ctx, left, right);
    const w = 658, h = withSchedule ? 390 : 360, x = (VW - w) / 2, y = (VH - h) / 2;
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
    _tx(ctx, L('Mail +10   ·   Crate +8   ·   Early arrival up to +20', '邮袋 +10   ·   木箱 +8   ·   准点最多 +20'),
      x + 25, y + 313, PETROL, F(22), _AL);
    if (withSchedule) _tx(ctx, L('S and SS also require on-time arrival', 'S 和 SS 评级还要求准点到站'),
      x + 25, y + 351, PETROL, F(20), _AL);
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
      const reward = rewardCard
        ? (progress.isRoleUnlocked(rewardCard.id) ? trCardName(rewardCard) : L('New crew member', '新角色'))
        : paint ? trSkinName(paint) : '';
      const hint = reward ? L('Clear unlocks · ', '首通解锁 · ') + reward : unlocked ? L(...guide.hint) : '';
      ctx.fillText(hint, x + 12, y + 69, cardW - 24);

      _tx(ctx, L('HIGH ≈' + lv.referenceScore + '  ·  SS ' + lv.targets[3], '高分参考 ≈' + lv.referenceScore + '  ·  SS ' + lv.targets[3]), x + 12, y + 94, PETROL, F(15), _AL);

      if (unlocked) {
        const rkStyle = rank === 'SS'
          ? { bg: '#F3E8FF', bd: '#9333EA', fg: '#6B21A8' }
          : rank === 'S'
            ? { bg: _C15, bd: _C19, fg: _C20 }
            : rank === 'A'
              ? { bg: _C16, bd: _C21, fg: '#163F47' }
              : rank === 'B'
                ? { bg: _C17, bd: '#16A34A', fg: _C18 }
                : { bg: _C15, bd: _C5, fg: INK };
        _bx(ctx, x + 10, y + cardH - 36, cardW - 20, 26, 9, rkStyle.bg, rkStyle.bd, 1.4);
        _fs(ctx,rkStyle.fg); _fn(ctx,F(10.5,1)); _ta(ctx,_AC);
        const prior = progress.data.bestRewardByLevel[lv.id];
        _ft(ctx, prior !== undefined ? L('BEST REWARD ', '历史最高奖励 ') + prior + ' · ' + (rank || 'C')
          : lv.maxPop + L(' RIDERS · GOAL ', ' 人 · 达标 ') + lv.targets[0],
          x + cardW / 2, y + cardH - 19
        );
        this._ab('pick_level', x, y, cardW, cardH, { idx: i });
      } else {
        _bx(ctx, x + 10, y + cardH - 36, cardW - 20, 26, 9, _C16, _C21, 1.4);
        _di(ctx, 'lock', x + 22, y + cardH - 23, 12, '#163F47');
        const gate = progress.chapterGate(lv.index);
        _tx(ctx, gate ? L(gate.medals + '/' + gate.required + ' S MEDALS', 'S 级 ' + gate.medals + '/' + gate.required + ' 关')
          : L('Clear #' + i, '通关第 ' + i + ' 站'), x + 36, y + cardH - 19, '#163F47', F(10.5), _AL);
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
        : L('+60 GOLD', '+60 外观金币'),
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
    drawCoinGlyph(ctx, x + w - 277, y + 34, 10);
    ctx.fillStyle = AMBER; ctx.font = F(24); ctx.textAlign = _AR;
    ctx.fillText(String(progress.wallet(endless)), x + w - 207, y + 43, 52);
    const progressLabel = endless ? L('Best wave ', '最高波次 ') + progress.data.bestEndlessWave
      : progress.medalCount() + ' S  ·  ' + progress.masteryCount() + ' SS';
    ctx.fillStyle = PAPER; ctx.font = F(17); ctx.textAlign = _AR;
    ctx.fillText(progressLabel, x + w - 91, y + 42, 98);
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
    const cards = SQUAD_CARD_LIST.filter(card => progress.isRoleUnlocked(card.id));
    const focus = cards.find(card => card.id === this.crewFocus) || cards[0];
    const mechanics = level ? stationMechanics(level) : [];
    const cw = Math.min(218, (w - 48) / cards.length);
    cards.forEach((card, i) => {
      const bx = x + 24 + i * cw;
      _bx(ctx, bx, y + 153, cw - 8, 104, 10, card.id === focus.id ? AMBER : WHITE, INK, 2);
      drawPortrait(ctx, card.typeId, bx + (cw - 8) / 2, y + 191, 1.62);
      _tx(ctx, trCardName(card), bx + (cw - 8) / 2, y + 238, INK, F(18), _AC);
      this.addBox('focus_crew', bx, y + 153, cw - 8, 104, { cardId: card.id });
    });
    const skin = RIDER_SKINS.find(item => item.typeId === focus.typeId);
    const state = progress.cosmeticState(skin.id);
    const counter = counterForRole(mechanics, focus.typeId);
    _tx(ctx, trCardName(focus), x + 26, y + 302, INK, F(25), _AL);
    if (counter) this.drawCounterBadge(ctx, counter, x + w - 28, y + 274);
    _tx(ctx, L(...focus.specialty), x + 26, y + 337, PETROL, F(21), _AL);
    _bx(ctx, x + 24, y + 365, w - 48, 138, 11, '#FFF6E3', '#163F47', 2);
    drawPortrait(ctx, focus.typeId, x + 74, y + 428, 2.35, skin.color);
    _bx(ctx, x + 106, y + 384, 20, 20, 6, skin.color, INK, 1.5);
    _tx(ctx, L(...skin.name), x + 139, y + 405, INK, F(25), _AL);
    _tx(ctx, state.owned ? L('Collected', '已收藏') : this.collectionPrice(skin, false), x + 139, y + 441, PETROL, F(19), _AL);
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
    return gate + L(' · ' + skin.price + ' gold', ' · ' + skin.price + ' 外观金币');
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
    const w = 580, h = 548;
    const x = (VW - w) / 2, y = (VH - h) / 2;
    this.drawToyCard(ctx, x, y, w, h, { fill: PAPER, radius: 16, shadow: 6 });
    _tx(ctx, L('PAUSED', '已暂停'), VW / 2, y + 49, PETROL, F(33), _AC);
    this.drawTicket(ctx, x + 24, y + 68, w - 48, 72, L('▶  RESUME', '▶  继续'));
    this.addBox('close_modal', x + 24, y + 68, w - 48, 72);
    _tx(ctx, L('A / D  ·  BRAKE / THROTTLE', 'A / D  ·  刹车 / 油门'), VW / 2, y + 168, INK, F(19), _AC);
    _tx(ctx, L('SPACE / W  ·  JUMP     S  ·  DUCK', '空格 / W  ·  跳跃     S  ·  缩头'), VW / 2, y + 195, INK, F(19), _AC);
    const options = [
      ['open_stations', L('ROUTE MAP', '站点地图'), 'train'],
      ['open_garage', L('GARAGE', '车库'), 'wrench'],
      ['toggle_bgm', bgmMuted ? L('MUSIC OFF', '音乐关') : L('MUSIC ON', '音乐开')],
      ['mute', muted ? L('SFX OFF', '音效关') : L('SFX ON', '音效开'), muted ? 'mute' : 'sound'],
      ['toggle_lang', isZh() ? '简体中文' : 'ENGLISH'],
      ['score_guide', L('HOW TO SCORE', '计分说明'), 'star'],
    ];
    const half = (w - 60) / 2;
    options.forEach(([id, label, icon], i) => {
      const bx = x + 24 + (i % 2) * (half + 12);
      this.drawTool(ctx, id, bx + half, y + 218 + Math.floor(i / 2) * 72, half, 60, label, icon);
    });
    const replay = world?.phase === 'running' && !world.level.isEndless && world.departSnapshot;
    this.drawTool(ctx, 'reset', x + w - 24, y + 452, w - 48, 69, replay ? L('REPLAY THIS CREW', '用原阵型重跑') : L('RESTART STATION', '重新开始本站'), 'reset');
  }
}
