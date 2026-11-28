// Poki Polished Tactile UI — Clean Vector Craftsmanship + Ultra-Short Universal Hints (1-3 Words)
import { LEVELS, WORLDS, PASSENGER_META, RARITY_META, SYNERGY_DEFS, RUN_CONTRACTS, getAvailableContracts, pickRunTitle, UPGRADES, TRAIN_SKINS, TRAIN_TIERS, SYNERGY_DISCOVERY_REWARD, SQUAD_CARDS, SQUAD_CARD_LIST, cardStarFareBonus, DECK_MIN, DECK_MAX, SHOP_AD_BANK_COINS, todayDateKey } from '../core/levels.js';
import { VW, VH, FONT, MONO, rrect, drawPortrait } from '../core/render.js';
import { drawIcon } from '../core/icons.js';
import {
  isZh, L, trRole, trRarity, trCardName, trCardBadge, trCardDesc,
  trTierName, trTierDesc, trTierShort, trUpgrade, trSkinName, trSkinDesc,
  trSynName, trSynDesc, trPerkName, trPerkBadge, trPerkDesc, trBiome,
  trWorldName, trStationTitle, trStationHazard,
} from '../core/i18n.js';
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
function _sr(c,x,y,w,h){c.strokeRect(x,y,w,h);}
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

const INK = _C0;
const WHITE = '#FFFFFF';
const SLATE = '#F1F5F9';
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
  constructor() {
    this.hitboxes = [];
    this.toast = null;
    this.polaroid = null;
    this.garageTab = 'train'; // 'train' | 'chars' | 'skins'
    this.stationWorld = 0; // 0=World 1, 1=World 2, 2=World 3
    this.resultAnim = { active: false, t: 0 };
  }

  setPolaroid(img, caption) {
    this.polaroid = img ? { img, caption: caption || '' } : null;
  }

  drawPolaroid(ctx, x, y, passed) {
    const p = this.polaroid;
    if (!p || !p.img || x + 196 > VW) return;
    _sv(ctx);
    _tr(ctx,x + 96, y + 78);
    _rt(ctx,passed ? 0.065 : -0.075);
    _fs(ctx,'rgba(15,23,42,0.28)');
    rrect(ctx, -90, -72, 188, 152, 8); _f0(ctx);
    _bx(ctx, -94, -76, 188, 152, 8, WHITE, INK, 2.6);
    ctx.drawImage(p.img, -84, -66, 168, 104);
    _ss(ctx,_C9); _lw(ctx,1.2); _sr(ctx,-84, -66, 168, 104);
    _bx(ctx, -26, -84, 52, 15, 3, 'rgba(250,204,21,0.88)', 'rgba(180,83,9,0.45)', 1.2);
    _tx(ctx, p.caption, 0, 56, INK, F(12), _AC);
    _bx(ctx, -44, 62, 88, 18, 9, '#0F172A', '#FACC15', 1.2);
    _tx(ctx, L('📸 SAVE', '📸 存图'), 0, 74.5, '#FEF08A', F(9.5, 1), _AC);
    _r(ctx);
    this.addBox('save_polaroid', x, y, 192, 162);
  }

  showToast(text, dur = 1.9) {
    this.toast = { text, life: dur, maxLife: dur };
  }

  startResultAnim() {
    this.resultAnim = { active: true, t: 0 };
  }

  update(dt) {
    if (this.toast) {
      this.toast.life -= dt;
      if (this.toast.life <= 0) this.toast = null;
    }
    if (this.resultAnim.active) this.resultAnim.t += dt;
  }

  _gp(c,x,y,w,h,o){return this.drawGlassPill(c,x,y,w,h,o);}
  _ab(id,x,y,w,h,d){return this.addBox(id,x,y,w,h,d);}
  _tb(c,x,y,w,h,o){return this.drawToyBtn(c,x,y,w,h,o);}
  _tc(c,x,y,w,h,o){return this.drawToyCard(c,x,y,w,h,o);}
  addBox(id, x, y, w, h, extra = {}) {
    this.hitboxes.push({ id, x, y, w, h, ...extra });
  }

  hitTest(vx, vy) {
    for (let i = this.hitboxes.length - 1; i >= 0; i--) {
      const b = this.hitboxes[i];
      if (b.disabled) continue;
      if (vx >= b.x && vx <= b.x + b.w && vy >= b.y && vy <= b.y + b.h) return b;
    }
    return null;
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

  drawToyCard(ctx, x, y, w, h, { fill = WHITE, border = INK, radius = 22, shadow = 6 } = {}) {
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
    radius = 20, fill = _R0, border = 'rgba(255, 255, 255, 0.22)', borderW = 1.8,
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
      _fs(ctx,'rgba(255,255,255,0.16)');
      _bp(ctx); ctx.ellipse(cx, cy - r * 0.44, r * 0.54, r * 0.20, 0, 0, _PI * 2); _f0(ctx);
      _ss(ctx,border || _X2); _lw(ctx,2);
      _bp(ctx); _ar(ctx,cx, cy, r, 0, _PI * 2); _s0(ctx);
      const fg = fill === WHITE ? WHITE : iconColor;
      if (label) {
        _tx(ctx,label,cx,cy + r * 0.30,fg,`900 ${_rd(r * 0.82)}px ${FONT}`,'center');
      } else if (icon) {
        drawIcon(ctx, icon, cx, cy, r * 0.88, fg);
      }
    } else {
      _fs(ctx,'rgba(15, 23, 42, 0.18)');
      _bp(ctx); _ar(ctx,cx + 1, cy + 5, r, 0, _PI * 2); _f0(ctx);
      _fs(ctx,INK);
      _bp(ctx); _ar(ctx,cx, cy + 3.5, r, 0, _PI * 2); _f0(ctx);
      _fs(ctx,fill);
      _bp(ctx); _ar(ctx,cx, cy, r, 0, _PI * 2); _f0(ctx);
      _fs(ctx,'rgba(255,255,255,0.24)');
      _bp(ctx); ctx.ellipse(cx, cy - r * 0.42, r * 0.56, r * 0.22, 0, 0, _PI * 2); _f0(ctx);
      _ss(ctx,INK); _lw(ctx,2.4);
      _bp(ctx); _ar(ctx,cx, cy, r, 0, _PI * 2); _s0(ctx);

      if (label) {
        _tx(ctx,label,cx,cy + r * 0.30,iconColor,`900 ${_rd(r * 0.82)}px ${FONT}`,'center');
      } else if (icon) {
        drawIcon(ctx, icon, cx, cy, r * 0.88, iconColor);
      }
      if (sub) {
        _fn(ctx,F(9.5,1));
        const sw = _mx(40, Math.ceil(_mt2(ctx,sub).width + 12));
        _bx(ctx, cx - sw / 2, cy + r - 5, sw, 16, 7, INK);
        _tx(ctx, sub, cx, cy + r + 6.5, WHITE, 0, _AC);
      }
    }
    _r(ctx);
    this._ab(id, cx - r - 4, cy - r - 4, (r + 4) * 2, (r + 4) * 2);
  }

  drawBackdrop(ctx, leftV, rightV) {
    _fs(ctx,_X3);
    _fr(ctx,leftV - 40, -20, rightV - leftV + 80, VH + 40);
  }

  draw(ctx, state) {
    this.hitboxes.length = 0;
    const {
      world, uiMode, modal, muted, bgmMuted = false, progress,
      leftV = 0, rightV = VW, isTouch = false,
      duckHeld = false, perkChoices = [], perkRerolled = false, packState = null,
      lootDraft = null, resultMeta = {},
    } = state;

    if (uiMode === 'title') {
      this.drawTitle(ctx, world, progress, muted, leftV, rightV, isTouch);
    } else {
      this.drawPlayHUD(ctx, world, progress, muted, bgmMuted, leftV, rightV, isTouch, duckHeld);
    }

    if (modal === 'stations') this.drawStationsModal(ctx, world, progress, leftV, rightV);
    else if (modal === 'garage') this.drawGarageModal(ctx, progress, leftV, rightV);
    else if (modal === 'synergies') this.drawSynergiesModal(ctx, progress, leftV, rightV);
    else if (modal === 'result') this.drawResultModal(ctx, world, progress, resultMeta, leftV, rightV);
    else if (modal === 'perks') this.drawPerksModal(ctx, world, perkChoices, perkRerolled, leftV, rightV);
    else if (modal === 'pack' && packState) this.drawPackModal(ctx, world, packState, leftV, rightV);
    else if (modal === 'pause') this.drawPauseModal(ctx, muted, bgmMuted, leftV, rightV);

    if (this.toast) {
      const a = _mn(1, this.toast.life / 0.25);
      _sv(ctx);
      _ga(ctx,a);
      _fn(ctx,F(14));
      const tw = _mx(150, _mt2(ctx,this.toast.text).width + 36);
      const tx = (VW - tw) / 2;
      const ty = 98;
      this._gp(ctx, tx, ty, tw, 36, { fill: 'rgba(15, 23, 42, 0.90)', border: _C1, radius: 18, borderW: 2 });
      _tx(ctx, this.toast.text, VW / 2, ty + 22.5, _C4, 0, _AC);
      _r(ctx);
    }
  }

  /** Sunny Poki Title Screen — Bold Logo + Giant ▶ PLAY + Clear Mini Control Strip */
  drawTitle(ctx, world, progress, muted, leftV, rightV, isTouch) {
    const t = world.time || 0;
    const bob = _sn(t * 3.0) * 5;
    const rx = rightV - 24;
    const lx = leftV + 22;

    // Top-left: Tickets Pill (clean — no Synergy recipe clutter!)
    this._tc(ctx, lx, 16, 118, 42, { fill: _C23, radius: 21, shadow: 4 });
    drawIcon(ctx, 'ticket', lx + 25, 37, 19, _C19);
    _tx(ctx, String(progress.data.tickets), lx + 44, 44, INK, F(19,1), _AL);

    // Top-right: Crisp circular icon buttons with clear micro-labels + EN/中 Language Toggle
    this.drawCircleBtn(ctx, 'mute', rx - 24, 38, 22, muted ? 'mute' : 'sound', { sub: muted ? L('MUTE', '静音') : L('SFX', '音效') });
    this.drawCircleBtn(ctx, 'open_garage', rx - 86, 38, 22, 'wrench', { fill: progress.canEvolveTrain() ? _C1 : _C15, sub: progress.canEvolveTrain() ? L('EVOLVE', '进化') : L('SHOP', '车库') });
    this.drawCircleBtn(ctx, 'open_stations', rx - 148, 38, 22, 'train', { fill: _C16, sub: L('MAP', '站点') });
    this.drawCircleBtn(ctx, 'toggle_lang', rx - 210, 38, 22, null, { fill: _C26, iconColor: '#312E81', label: isZh() ? '中' : 'EN', sub: isZh() ? 'EN' : 'CN' });

    // Bouncy 3D-extruded Golden Logo cleanly above canopy
    _sv(ctx);
    _tr(ctx,VW / 2, 102 + bob);
    _rt(ctx,-0.024);
    _ta(ctx,_AC);
    _fn(ctx,F(64));
    ctx.lineJoin = _RD;
    _lw(ctx,14); _ss(ctx,INK);
    _stx(ctx,'OVERLOAD', 0, 5);
    _stx(ctx,'OVERLOAD', 0, 0);
    const lGrad = _lg(ctx, 0, -48, 0, 8);
    _ac(lGrad,0, '#FEF08A'); _ac(lGrad,0.55, _C1); _ac(lGrad,1, _C5);
    _fs(ctx, lGrad);
    _ft(ctx,'OVERLOAD', 0, 0);

    _fn(ctx,F(40));
    _lw(ctx,10); _ss(ctx,INK);
    _stx(ctx,'EXPRESS', 0, 48);
    _stx(ctx,'EXPRESS', 0, 44);
    _fs(ctx,WHITE);
    _ft(ctx,'EXPRESS', 0, 44);
    if (isZh()) {
      _fn(ctx,F(18));
      _lw(ctx,6); _ss(ctx,INK);
      _stx(ctx,'满载特快 · 超载发车', 0, 72);
      _fs(ctx,_C4);
      _ft(ctx,'满载特快 · 超载发车', 0, 72);
    }
    _r(ctx);

    // Giant chunky green ▶ PLAY pill with live diagonal sheen sweep
    const pulse = 1 + 0.032 * _sn(t * 5.0);
    const pw = 248; const ph = 72;
    _sv(ctx);
    _tr(ctx,VW / 2, VH - 104);
    _sc(ctx,pulse, pulse);
    this._tb(ctx, -pw / 2, -ph / 2, pw, ph, { fill: _C3, radius: 36, shadow: 7 });
    _sv(ctx);
    rrect(ctx, -pw / 2 + 2, -ph / 2 + 2, pw - 4, ph - 4, 34); _cl(ctx);
    const swp = ((t * 145) % (pw + 180)) - pw / 2 - 90;
    _fs(ctx, 'rgba(255,255,255,0.24)');
    _bp(ctx); _mt(ctx, swp, -ph / 2); _lt(ctx, swp + 34, -ph / 2); _lt(ctx, swp + 4, ph / 2); _lt(ctx, swp - 30, ph / 2); _cp(ctx); _f0(ctx);
    _r(ctx);
    _fs(ctx,WHITE); _ss(ctx,INK); _lw(ctx,4);
    _fn(ctx,F(32)); _ta(ctx,_AC);
    const playLbl = L('▶  PLAY', '▶  发车出发');
    _stx(ctx,playLbl, 0, 11);
    _ft(ctx,playLbl, 0, 11);
    _r(ctx);
    this._ab('play_now', VW / 2 - pw / 2, VH - 104 - ph / 2, pw, ph);

    // Subtle 1-line control hint strip at very bottom
    const ctrlTxt = isTouch
      ? L(
        'TAP OR DRAG ROOF TO STACK  ·  PICK CARDS BELOW  ·  HOLD RIGHT: DUCK  ·  TAP LEFT: JUMP',
        '点按或拖划车顶叠人  ·  下方直选出战卡  ·  长按右侧: 低头  ·  点左侧: 跳跃'
      )
      : L(
        'CLICK OR DRAG: STACK  ·  [1-6]: CARDS  ·  [Z]: UNDO  ·  [SPACE]: GO',
        '点击或拖扫: 叠人  ·  [1-6]: 选卡  ·  [Z]: 撤回  ·  [空格]: 发车'
      );
    _sv(ctx);
    _bx(ctx, VW / 2 - 328, VH - 42, 656, 26, 13, 'rgba(15, 23, 42, 0.72)');
    _tx(ctx, ctrlTxt, VW / 2, VH - 25, _C7, `800 11.5px ${MONO}`, _AC);
    _r(ctx);
  }

  /** Play HUD: Sleek Frosted-Glass Telemetry + Consolidated Synergy Pill + Clean Controls */
  drawPlayHUD(ctx, world, progress, muted, bgmMuted, leftV, rightV, isTouch, duckHeld) {
    const lv = world.level;
    const lx = leftV + 16;
    const rx = rightV - 16;

    // 1) Top-left: Sleek 294px Frosted-Glass Telemetry Pill (Unified Budget + Score + Next Goal!)
    const curScore = world.phase === 'arrived' ? world.finalScore : world.onBoardScore();
    const bLeft = typeof world.remainingBudget === 'function' ? world.remainingBudget() : (world.budgetLeft || 0);
    const bMax = typeof world.maxBudget === 'function' ? world.maxBudget() : _mx(1, bLeft);
    const bRatio = _mn(1, bLeft / _mx(1, bMax));
    const targets = lv.targets || [6, 9, 12, 14];
    const rankNames = ['B', 'A', 'S', 'SS'];
    let nextGoalTxt = L('★ SS MAX', '★ SS 满星');
    let nextGoalColor = '#C084FC';
    for (let i = 0; i < 4; i++) {
      if (curScore < targets[i]) {
        nextGoalTxt = `→ ${rankNames[i]} ${targets[i]}`;
        nextGoalColor = i === 0 ? '#4ADE80' : (i === 1 ? _C2 : (i === 2 ? _C1 : '#E879F9'));
        break;
      }
    }

    const teleW = 294;
    this._gp(ctx, lx, 12, teleW, 50, { radius: 25 });

    // Left Gauge: Loading Budget during boarding, Live Alive Crew Ratio during running & arrived
    const isRun = world.phase === _S0 || world.phase === 'arrived';
    const depCount = _mx(1, world.departCount || world.onBoardCount() || 1);
    const aliveNow = world.onBoardCount();
    const gRatio = isRun ? _mn(1, aliveNow / depCount) : bRatio;
    const sCol = gRatio <= 0.15 ? _C6 : (gRatio <= 0.40 ? _C5 : _C3);
    _bx(ctx, lx + 8, 19, 108, 36, 14, _X4);
    if (gRatio > 0) {
      _fs(ctx,sCol);
      rrect(ctx, lx + 8, 19, _mx(20, _rd(108 * gRatio)), 36, 14); _f0(ctx);
    }
    if (isRun) drawCrewGlyph(ctx, lx + 23, 37, 8, WHITE);
    else drawCoinGlyph(ctx, lx + 23, 37, 7.6);
    _tx(ctx, isRun ? `${aliveNow}/${depCount}` : `${bLeft}/${bMax}`, lx + 35, 42, WHITE, F(13.5,1), _AL);

    // Current Star Score (clean, zero clutter!)
    drawIcon(ctx, 'star', lx + 132, 37, 13, _C1);
    _tx(ctx, String(curScore), lx + 145, 43, WHITE, F(18,1), _AL);

    // Next Rank Chip
    _bx(ctx, lx + 196, 20, 88, 34, 13, _X4, nextGoalColor, 1.6);
    _tx(ctx, nextGoalTxt, lx + 240, 42, nextGoalColor, F(12.5,1), _AC);

    // Decluttered Compact Badge Row below Telemetry (Running Combo + Live Fare only — no Synergy clutter!)
    let sx = lx;
    const sy = 68;
    if ((world.comboCount || 0) >= 2 && world.phase === _S0) {
      const mult = typeof world.getComboMult === 'function' ? world.getComboMult() : 1.0;
      const cTxt = `×${world.comboCount} · ${mult.toFixed(1)}×`;
      _fn(ctx,F(11.5,1));
      const cw = _mt2(ctx,cTxt).width + 18;
      const cFill = world.feverTimer > 0 ? 'rgba(249, 115, 22, 0.96)' : (world.comboCount >= 5 ? 'rgba(168, 85, 247, 0.94)' : 'rgba(220, 38, 38, 0.90)');
      this._gp(ctx, sx, sy, cw, 24, { fill: cFill, border: _C1, radius: 12 });
      _tx(ctx, cTxt, sx + cw / 2, sy + 16, WHITE, 0, _AC);
      sx += cw + 6;
    }
    if (world.phase === _S0) {
      const estFare = typeof world.estimatedFare === 'function' ? world.estimatedFare() : 0;
      if (estFare > 0) {
        const fTxt = isZh() ? `+${estFare}票` : `+${estFare}T`;
        _fn(ctx,F(10.5,1));
        const fw = _mt2(ctx,fTxt).width + 16;
        this._gp(ctx, sx, sy, fw, 24, { fill: 'rgba(254, 243, 199, 0.94)', border: _C5, radius: 12 });
        _tx(ctx, fTxt, sx + fw / 2, sy + 16, _C20, 0, _AC);
      }
    }

    // 2) Top-center: Frosted Route Progress Strip
    const midW = 244;
    const midX = (VW - midW) / 2;
    this._gp(ctx, midX, 14, midW, 44, { radius: 22 });
    const trX0 = midX + 22;
    const trX1 = midX + midW - 22;
    const trY = 36;
    const trW = trX1 - trX0;
    const prog = world.phase === _S1 ? 0 : _mx(0, _mn(1, world.trainX / lv.distance));

    _ss(ctx,_X1); _lw(ctx,6); ctx.lineCap = _RD;
    _bp(ctx); _mt(ctx,trX0, trY); _lt(ctx,trX1, trY); _s0(ctx);
    if (prog > 0) {
      _ss(ctx,_C2);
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

    // Compact Biome Rule or Early Route Briefing Pill docked below route bar
    let envRule = null;
    if (lv.lowGravity && lv.royalBonus) envRule = { text: L('⚡ LOW-G + 👑 KING +1', '⚡ 低重力 + 👑 国王+1分'), border: '#E879F9', fg: '#F3E8FF' };
    else if (lv.lowGravity) envRule = { text: L('⚡ LOW GRAVITY', '⚡ 低重力'), border: _C2, fg: '#BAE6FD' };
    else if (lv.icyRoof) envRule = { text: L('❄ ICY ROOF', '❄ 结冰车顶'), border: '#7DD3FC', fg: _C16 };
    else if (lv.canyonUpdraft) envRule = { text: L('▲ +15% JUMP', '▲ 热风跳跃+15%'), border: '#FB923C', fg: '#FFEDD5' };
    else if (lv.royalBonus) envRule = { text: L('👑 KING +1 PTS', '👑 国王+1分'), border: _C1, fg: _C4 };
    else if (world.phase === _S1) {
      if (lv.index === 1) envRule = { text: L('▲ STACK L2/L3 FOR BONUS · [S] BRAKE', '▲ 叠2/3层加价 · 终点按住[S]'), border: '#4ADE80', fg: _C17 };
      else if (lv.index === 2) envRule = { text: L('▼ 3 LOW BRIDGES · DUCK ×3 = FEVER!', '▼ 3连低桥 · 连蹲3次触发狂热!'), border: '#FB923C', fg: '#FFEDD5' };
      else if (lv.index === 3) envRule = { text: L('▲ SKYWALK + RAMP · TAP [W] JUMP', '▲ 天桥+跳台 · 壁虎挂门 + 点按起跳'), border: _C2, fg: _C16 };
    }
    if (envRule) {
      _sv(ctx);
      _fn(ctx,F(10,1));
      const ew = _mt2(ctx,envRule.text).width + 20;
      const ex = midX + midW / 2 - ew / 2;
      const ey = 64;
      this._gp(ctx, ex, ey, ew, 22, { border: envRule.border, radius: 11, borderW: 1.5 });
      _tx(ctx, envRule.text, midX + midW / 2, ey + 14.5, envRule.fg, 0, _AC);
      _r(ctx);
    }

    // (Sky stays clean — Run Contracts moved to single cycle pill above GO! button on Station 5+)

    // 3) Top-right: 5 Clean Frosted-Glass Circular Icon Buttons (RESET, SFX, GARAGE, MAP, LANG)
    this.drawCircleBtn(ctx, 'reset', rx - 22, 34, 19, 'reset', { glass: true });
    this.drawCircleBtn(ctx, 'mute', rx - 68, 34, 19, muted ? 'mute' : 'sound', { glass: true });
    this.drawCircleBtn(ctx, 'open_garage', rx - 114, 34, 19, 'wrench', {
      glass: true,
      fill: progress.canEvolveTrain() ? 'rgba(250, 204, 21, 0.92)' : WHITE,
      iconColor: progress.canEvolveTrain() ? INK : WHITE,
      border: progress.canEvolveTrain() ? _C4 : _X2,
    });
    this.drawCircleBtn(ctx, 'open_stations', rx - 160, 34, 19, 'train', { glass: true });
    this.drawCircleBtn(ctx, 'toggle_lang', rx - 206, 34, 19, null, { glass: true, label: isZh() ? '中' : 'EN' });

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
              fill: _C2, fg: WHITE, prox,
            }
          : {
              text: actNow ? L('▼ DUCK NOW!', '▼ 立刻缩头!') : (isTouch ? L('▼ HOLD DUCK!', '▼ 按住缩头!') : L('▼ HOLD [S] TO DUCK!', '▼ 按住 [S] 缩头避障!')),
              fill: _C6, fg: WHITE, prox,
            };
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
        _tr(ctx,VW / 2, 92);
        _sc(ctx,pulse, pulse);
        _fn(ctx,F(17));
        const cw = _mt2(ctx,cue.text).width + 38;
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

    if (world.phase === 'waystation') {
      _sv(ctx);
      if (world.waystationChoicePending) {
        // Centered unmistakable Mid-Screen Waystation Strategy Modal (blocks accidental GO! before picking)
        _fs(ctx, 'rgba(15, 23, 42, 0.56)');
        _fr(ctx, leftV, 0, rightV - leftV, VH);

        const cw = 612; const ch = 264;
        const cx = (VW - cw) / 2; const cy = (VH - ch) / 2 - 12;
        this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, border: _C14, radius: 26, shadow: 8 });

        // Header Ribbon
        _bx(ctx, cx + 12, cy + 12, cw - 24, 48, 16, _C14, INK, 2.4);
        _tx(ctx, L('★ MIDWAY WAYSTATION · PICK 1 STRATEGY ★', '★ 中途补给站 · 2 选 1 战术 ★'), cx + cw / 2, cy + 43, WHITE, F(18.5), _AC);

        // Two Big Side-by-Side Tactile Strategy Cards
        const cGap = 16;
        const cardW = _fl((cw - 48 - cGap) / 2);
        const cardH = 176;
        const cardY = cy + 72;
        const x1 = cx + 24;
        const x2 = x1 + cardW + cGap;
        const opts = [
          {
            id: 'reinforce', x: x1, bg: '#ECFDF5', bd: _C3, pillBg: _C3, pillFg: WHITE,
            key: '1', title: L('+ REINFORCE', '+ 增援加码'),
            perk: L('+5 BUDGET · +1 ALL STOCK', '+5 预算 · 全员库存 +1'),
            sub: L('Stack more crew for S / SS rank!', '立即补员叠高，冲刺 S / SS 级！'),
            cta: L('CHOOSE REINFORCE', '选择增援加码'), ctaBg: _C3, ctaFg: WHITE,
          },
          {
            id: 'secure', x: x2, bg: '#FFFBEB', bd: _C5, pillBg: _C5, pillFg: INK,
            key: '2', title: L('🛡 FORTIFY', '🛡 加固保底'),
            perk: L('+25% GRIP · BANK 50% FARE', '+25% 抓力 · 锁一半车费'),
            sub: L('Lock half tickets + anti-slip shield!', '先落袋一半车票 + 全员防滑加固！'),
            cta: L('CHOOSE FORTIFY', '选择加固保底'), ctaBg: _C5, ctaFg: INK,
          },
        ];
        for (const o of opts) {
          this._tc(ctx, o.x, cardY, cardW, cardH, { fill: o.bg, border: o.bd, radius: 18, shadow: 4 });
          if (!isTouch) {
            _bx(ctx, o.x + 10, cardY + 10, 22, 20, 6, INK);
            _tx(ctx, o.key, o.x + 21, cardY + 24, _C1, F(11, 1), _AC);
          }
          _tx(ctx, o.title, o.x + cardW / 2, cardY + 42, INK, F(19), _AC);
          _bx(ctx, o.x + 14, cardY + 56, cardW - 28, 28, 9, o.pillBg, INK, 1.5);
          _tx(ctx, o.perk, o.x + cardW / 2, cardY + 74, o.pillFg, F(11.5, 1), _AC);
          _tx(ctx, o.sub, o.x + cardW / 2, cardY + 106, _C12, `800 11px ${FONT}`, _AC);
          this._tb(ctx, o.x + 16, cardY + 122, cardW - 32, 40, { fill: o.ctaBg, border: INK, radius: 12, shadow: 3 });
          _tx(ctx, o.cta, o.x + cardW / 2, cardY + 147, o.ctaFg, F(13.5), _AC);
          this._ab('choose_waystation', o.x, cardY, cardW, cardH, { choiceId: o.id });
        }
        _r(ctx);
      } else {
        const isSec = world.waystationChoice === 'secure';
        const bTxt = isSec
          ? L('🛡 +25% GRIP & FARE BANKED · HIT GO WHEN READY! 🛡', '🛡 车费已锁定 +25%抓力 · 随时点击发车！🛡')
          : L('★ +5 BUDGET & +1 STOCK READY · PLACE CREW & HIT GO! ★', '★ 增援已到位 · 补员后点击发车！★');
        _fn(ctx, F(14));
        const bw = _mt2(ctx, bTxt).width + 34;
        this._tc(ctx, (VW - bw) / 2, 102, bw, 36, { fill: isSec ? _C5 : _C3, border: INK, radius: 18, shadow: 4 });
        _tx(ctx, bTxt, VW / 2, 125, isSec ? INK : WHITE, 0, _AC);
        _r(ctx);
        this.drawLoadingDock(ctx, world, progress, lx, rx, isTouch);
      }
    } else if (world.phase === _S1) {
      this.drawLoadingDock(ctx, world, progress, lx, rx, isTouch);
    } else if (world.phase === _S0) {
      this.drawRunningControls(ctx, world, lx, rx, isTouch, duckHeld);
    }
  }

  /** PvZ-Style 1:1 Custom Loadout Dock — Your Equipped Cards [1..6] + Unified Budget + Undo + GO */
  drawLoadingDock(ctx, world, progress, lx, rx, isTouch) {
    const lv = world.level;
    const dockY = VH - 110;
    const dockH = 98;
    const cards = Array.isArray(world.runCards) && world.runCards.length
      ? world.runCards
      : ((lv && lv.unlockedTypes) || ['thin']).map((tid) => ({
        cardId: tid,
        typeId: tid,
        cost: world.unitCost(tid),
        stock: world.getStock(tid),
        cardLv: 1,
        variant: false,
      }));
    const budgetLeft = typeof world.remainingBudget === 'function' ? world.remainingBudget() : (world.budgetLeft || 0);
    const hasDeployable = cards.some((_, i) => (
      typeof world.canDeploySlot === 'function' ? world.canDeploySlot(i) : world.canDeploy(cards[i].typeId)
    ));

    // Subtle frosted dock tray anchoring bottom controls cleanly into any biome
    this._gp(ctx, lx - 6, dockY - 6, (rx - lx) + 12, dockH + 12, {
      fill: _X3, border: 'rgba(255, 255, 255, 0.14)', radius: 24, borderW: 1.4,
    });

    // 1) Primary Green GO! ▶ button (Hero Focal Point)
    const goW = 140;
    const goX = rx - goW;
    const ready = world.onBoardScore() >= lv.targets[0];
    const pulse = (!hasDeployable || ready) ? 1 + 0.045 * _sn((world.time || 0) * 8.5) : 1;
    _sv(ctx);
    _tr(ctx,goX + goW / 2, dockY + dockH / 2);
    _sc(ctx,pulse, pulse);
    this._tb(ctx, -goW / 2, -dockH / 2, goW, dockH, { fill: _C3, radius: 20, shadow: 5 });
    if (ready) {
      _sv(ctx);
      rrect(ctx, -goW / 2 + 2, -dockH / 2 + 2, goW - 4, dockH - 4, 18); _cl(ctx);
      const swG = (((world.time || 0) * 140) % (goW + 140)) - goW / 2 - 70;
      _fs(ctx, 'rgba(255,255,255,0.24)');
      _bp(ctx); _mt(ctx, swG, -dockH / 2); _lt(ctx, swG + 26, -dockH / 2); _lt(ctx, swG - 4, dockH / 2); _lt(ctx, swG - 30, dockH / 2); _cp(ctx); _f0(ctx);
      _r(ctx);
    }
    _fs(ctx,WHITE); _ss(ctx,INK); _lw(ctx,3.2);
    _fn(ctx,`900 ${isZh() ? 23 : 25}px ${FONT}`); _ta(ctx,_AC);
    _stx(ctx,L('GO! ▶', '发车 ▶'), 0, 4);
    _ft(ctx,L('GO! ▶', '发车 ▶'), 0, 4);
    _tx(ctx, ready ? L('READY! [SPACE]', '可发车 [空格]') : (isTouch ? L('START', '发车') : L('[SPACE]', '[空格]')), 0, 27, _C17, F(9.5,1));
    _r(ctx);
    this._ab('depart', goX, dockY, goW, dockH);

    let cursorX = goX - 8;

    // 2) Frosted Undo button
    const uw = 64;
    cursorX -= uw;
    const canUndo = world.undoStack.length > 0;
    _sv(ctx);
    if (!canUndo) _ga(ctx,0.36);
    this._gp(ctx, cursorX, dockY, uw, dockH, {
      fill: 'rgba(30, 41, 59, 0.90)', border: 'rgba(255, 255, 255, 0.25)', radius: 16, borderW: 2,
    });
    drawIcon(ctx, 'undo', cursorX + uw / 2, dockY + 35, 18, WHITE);
    _tx(ctx, L('UNDO', '撤回'), cursorX + uw / 2, dockY + 62, WHITE, F(10), _AC);
    if (!isTouch) {
      _tx(ctx, '[Z]', cursorX + uw / 2, dockY + 80, _C13, F(9.5,1));
    }
    _r(ctx);
    this._ab('undo', cursorX, dockY, uw, dockH, { disabled: !canUndo });
    cursorX -= 10;

    // 3) Left Hero Area: Exact 1:1 Player Equipped Loadout Cards (1..6 slots)
    const availW = _mx(220, cursorX - lx);
    const gap = 8;
    const n = cards.length;
    const cardW = _mn(210, _fl((availW - _mx(0, n - 1) * gap) / _mx(1, n)));

    for (let i = 0; i < n; i++) {
      const slot = cards[i];
      const card = SQUAD_CARDS[slot.cardId];
      const meta = PASSENGER_META[slot.typeId] || PASSENGER_META.thin;
      const rm = RARITY_META[(card && card.rarity) || meta.rarity] || RARITY_META.common;
      const canDep = slot.stock > 0 && budgetLeft >= slot.cost;
      const isSel = world.activeSlotIdx === i && canDep;
      const tx = lx + i * (cardW + gap);
      const ty = isSel ? dockY - 9 : dockY;

      _sv(ctx);
      if (!canDep) _ga(ctx,0.36);
      if (isSel) {
        _bx(ctx, tx - 3, ty - 3, cardW + 6, dockH + 6, 19, 'rgba(250, 204, 21, 0.30)');
      }
      this._gp(ctx, tx, ty, cardW, dockH, {
        fill: isSel ? 'rgba(254, 249, 195, 0.96)' : 'rgba(15, 23, 42, 0.88)',
        border: isSel ? _C1 : rm.border,
        radius: 16,
        borderW: isSel ? 3.2 : 2,
      });

      // Colored bottom role/rarity strip (clean 1-word role tag — no fare math clutter!)
      _bx(ctx, tx + 4, ty + dockH - 22, cardW - 8, 18, 7, rm.border);
      _fs(ctx,WHITE); _fn(ctx,`900 ${cardW < 130 ? 8.5 : 9.5}px ${MONO}`); _ta(ctx,_AC);
      const sLv = slot.cardLv || 1;
      const badgeTxt = card ? trCardBadge(card) : trRole(slot.typeId);
      _ft(ctx,badgeTxt, tx + cardW / 2, ty + dockH - 9);

      // Center single crisp character portrait + clean Star Badge (★2..★5)
      drawPortrait(ctx, slot.typeId, tx + cardW / 2, ty + 39, cardW < 120 ? 0.72 : 0.82);
      if (sLv >= 2) {
        const stCol = sLv >= 5 ? _C5 : (sLv >= 4 ? _C8 : (sLv >= 3 ? _C1 : _C2));
        _bx(ctx, tx + 6, ty + 26, 26, 15, 5, stCol, INK, 1.2);
        _tx(ctx, `★${sLv}`, tx + 19, ty + 36.5, sLv >= 4 ? WHITE : INK, F(8.5, 1), _AC);
      } else if (slot.variant) {
        _tx(ctx, '★', tx + cardW / 2 + 16, ty + 33, _C1, F(9.5,1), _AL);
      }

      // Top-left keycap [1]-[6]
      if (!isTouch) {
        _bx(ctx, tx + 6, ty + 6, 17, 17, 5, isSel ? INK : 'rgba(255,255,255,0.16)');
        _tx(ctx, String(i + 1), tx + 14.5, ty + 18, WHITE, F(10,1), _AC);
      }

      // Top-right: Unified Budget Cost + Remaining Stock (×N)
      _bx(ctx, tx + cardW - 68, ty + 6, 29, 17, 6, isSel ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.18)');
      drawCoinGlyph(ctx, tx + cardW - 59, ty + 14.5, 4.4);
      _tx(ctx, String(slot.cost), tx + cardW - 52, ty + 18, isSel ? INK : _C4, F(10,1), _AL);

      _bx(ctx, tx + cardW - 36, ty + 6, 30, 17, 6, slot.stock > 0 ? _C3 : _C0);
      _tx(ctx, `×${slot.stock}`, tx + cardW - 21, ty + 18, WHITE, F(10,1), _AC);

      // Card Name centered cleanly above bottom strip
      const cName = card ? trCardName(card) : trRole(slot.typeId);
      _tx(ctx,cName,tx + cardW / 2,ty + 68,isSel ? INK : WHITE,`900 ${cardW < 125 ? 10.5 : 12}px ${FONT}`,'center');
      _r(ctx);

      this._ab('pick_loadout_slot', tx, ty, cardW, dockH, {
        slotIdx: i,
        cardId: slot.cardId,
        typeId: slot.typeId,
        unaffordable: !canDep,
        outOfStock: slot.stock <= 0,
        unitCost: slot.cost,
      });
    }

    // 4) Floating Telemetry Bar above slot 1 ([LOADOUT N/6] [+6 AD if broke] [Empty roof hint])
    const dcY = dockY - 36;
    const deckCap = progress && typeof progress.getDeckCapacity === 'function' ? progress.getDeckCapacity() : DECK_MAX;
    const deckN = ((progress && progress.data && progress.data.activeDeck) || []).length || n;
    const dkW = 104;
    this._gp(ctx, lx, dcY, dkW, 25, {
      fill: 'rgba(15, 23, 42, 0.86)', border: 'rgba(56, 189, 248, 0.55)', radius: 12.5, borderW: 1.6,
    });
    _tx(ctx, L(`LOADOUT ${deckN}/${deckCap}`, `出战 ${deckN}/${deckCap}`), lx + dkW / 2, dcY + 16.5, '#BAE6FD', F(10.5,1), _AC);
    this._ab('open_garage_cards', lx, dcY, dkW, 25);

    let hintStartX = lx + dkW + 8;
    const hasAnyStock = cards.some((s) => s.stock > 0);
    const minUnitCost = _mn(...cards.map((s) => s.cost || 1));
    if (!world.adBankUsed && hasAnyStock && budgetLeft < minUnitCost) {
      const abW = 94;
      this._tb(ctx, hintStartX, dcY, abW, 25, { fill: _C8, border: INK, radius: 12.5, shadow: 2 });
      drawIcon(ctx, 'videoAd', hintStartX + 16, dcY + 12.5, 10, WHITE);
      _tx(ctx, `+${SHOP_AD_BANK_COINS}`, hintStartX + 27, dcY + 16, WHITE, F(10,1), _AL);
      drawCoinGlyph(ctx, hintStartX + 49, dcY + 12.5, 4.4);
      _ft(ctx,L('AD', '领'), hintStartX + 57, dcY + 16);
      this._ab('ad_shop_bank', hintStartX, dcY, abW, 25);
      hintStartX += abW + 8;
    }

    if (world.onBoardCount() === 0 && hasDeployable) {
      const activeSlot = cards[world.activeSlotIdx] || cards[0];
      const activeCard = activeSlot && SQUAD_CARDS[activeSlot.cardId];
      const activeRole = activeCard ? trCardName(activeCard) : trRole(world.squadFilter);
      const hintTxt = L(`CLICK OR DRAG TO PLACE ${activeRole}!`, `点击或拖动放置 ${activeRole}!`);
      _fn(ctx,F(11));
      const tw = _mt2(ctx,hintTxt).width + 22;
      if (hintStartX + tw <= rx - 8) {
        this._tc(ctx, hintStartX, dcY, tw, 25, { fill: _C1, border: INK, radius: 12.5, shadow: 2 });
        _tx(ctx, hintTxt, hintStartX + tw / 2, dcY + 16.5, INK, 0, _AC);
        hintStartX += tw + 8;
      }
    }

    if ((lv.index || 1) <= 2 && ready) {
      const rTxt = L('READY! HIT GO ▶', '已达标! 点击发车 ▶');
      _fn(ctx,F(10.5));
      const rw = _mt2(ctx,rTxt).width + 20;
      if (hintStartX + rw <= rx - 8) {
        this._tc(ctx, hintStartX, dcY, rw, 25, { fill: _C3, border: INK, radius: 12.5, shadow: 2 });
        _tx(ctx, rTxt, hintStartX + rw / 2, dcY + 16.5, WHITE, 0, _AC);
        hintStartX += rw + 8;
      }
    }

    if ((lv.index || 1) <= 6 && !lv.isEndless && !lv.isDaily) {
      const tips = {
        fat: L('NEW! SUMO: HEAVY ANCHOR · NEVER SLIPS', '新角色 重甲胖叔: 重型底座 · 防滑稳如山'),
        acrobat: L('NEW! GECKO: DOOR-GRIP + EASY SKYWALK', '新角色 飞檐壁虎: 扒稳车门 · 轻松上天桥'),
        tall: L('NEW! STRETCHY: CANOPY GRIP · DUCK LOW', '新角色 长臂竹竿: 跨隙搭桥 · 过低桥缩头'),
        auntie: L('NEW! CHEF: PAN CATCHES FALLING CREW', '新角色 热锅大妈: 铁锅兜底 · 接住队友'),
        vip: L('NEW! KING: HIGH FARE · GUARD WITH TANK', '新角色 黄金国王: 3倍高分 · 需胖叔护驾'),
      };
      const tipTxt = tips[lv.newType] || (lv.index === 1 && world.onBoardCount() > 0 ? L('HOLD [S] AT BRAKE!', '终点急刹按住 [S]!') : '');
      if (tipTxt) {
        _fn(ctx,F(10.5));
        const sw = _mt2(ctx,tipTxt).width + 20;
        if (hintStartX + sw <= rx - 8) {
          this._gp(ctx, hintStartX, dcY, sw, 25, { fill: 'rgba(14, 165, 233, 0.90)', border: '#BAE6FD', radius: 12.5, borderW: 1.5 });
          _tx(ctx, tipTxt, hintStartX + sw / 2, dcY + 16.5, WHITE, 0, _AC);
        }
      }
    }
  }

  /** Running Controls: Progressive JUMP & DUCK Tactile Buttons + Radial Stamina */
  drawRunningControls(ctx, world, lx, rx, isTouch, duckHeld) {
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
      const cx = lx + 68; const cy = VH - 86; const r = 46;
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
      this.drawCircleBtn(ctx, 'jump', cx, cy, r, null, { fill: coilReady ? _C5 : _C2, iconColor: WHITE, sub: coilReady ? L('COIL!', '蓄力跳!') : (isTouch ? L('TAP', '点按') : L('W / ↑', 'W / ↑')) });
      // Crisp arrow + JUMP word always visible!
      _fs(ctx,WHITE); _ss(ctx,INK); _lw(ctx,3);
      _fn(ctx,F(22)); _ta(ctx,_AC);
      _stx(ctx,'▲', cx, cy - 6); _ft(ctx,'▲', cx, cy - 6);
      _fn(ctx,F(16));
      _stx(ctx,L('JUMP', '起跳'), cx, cy + 18); _ft(ctx,L('JUMP', '起跳'), cx, cy + 18);
      _r(ctx);
    }
    if (showDuck) {
      const cx = rx - 68; const cy = VH - 86; const r = 46;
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
      this.drawCircleBtn(ctx, 'crouch', cx, cy, r, null, { fill: duckHeld ? _C5 : _C1, iconColor: INK, sub: isTouch ? L('HOLD', '按住') : L('HOLD S', '按住 S') });
      const box = this.hitboxes[this.hitboxes.length - 1];
      if (box) box.hold = true;
      // Crisp arrow + DUCK word always visible!
      _tx(ctx, '▼', cx, cy - 6, INK, F(22), _AC);
      _fn(ctx,F(16));
      _ft(ctx,L('DUCK', '缩头'), cx, cy + 18);
      _r(ctx);
    }
  }

  drawFareInvoiceStrip(ctx, receipt, x, y, w, h) {
    _sv(ctx);
    _bx(ctx, x, y, w, h, 10, '#FFFBEB', _C5, 1.6);

    if (!receipt || receipt.survivorCount <= 0) {
      const lostPart = receipt?.lostFare > 0 ? L(` · LOST -${receipt.lostFare}T`, ` · 损失-${receipt.lostFare}票`) : '';
      _tx(ctx, L('0 SURVIVORS · BASE DISPATCH +4 TIX', '0人到站 · 基础保底车费 +4票') + lostPart, x + w / 2, y + h / 2 + 4, _C20, F(10.5,1), _AC);
      _r(ctx);
      return;
    }

    let rx = x + w - 8;
    const fareTotal = receipt.baseTotal ?? receipt.total ?? 0;
    if (fareTotal > 0) {
      const totTxt = L(`TOTAL +${fareTotal}T`, `总计 +${fareTotal}票`);
      _fn(ctx,F(9.5,1));
      const tw = Math.ceil(_mt2(ctx,totTxt).width) + 12;
      rx -= tw;
      _bx(ctx, rx, y + 4, tw, h - 8, 6, _C4, _C19, 1.2);
      _tx(ctx, totTxt, rx + tw / 2, y + h / 2 + 3.5, _C20, 0, _AC);
      rx -= 6;
    }
    if (receipt.lostFare > 0) {
      const lostTxt = L(`LOST -${receipt.lostFare}T`, `损失-${receipt.lostFare}票`);
      _fn(ctx,F(9.5,1));
      const lw = Math.ceil(_mt2(ctx,lostTxt).width) + 12;
      rx -= lw;
      _bx(ctx, rx, y + 4, lw, h - 8, 6, _C25);
      _tx(ctx, lostTxt, rx + lw / 2, y + h / 2 + 3.5, '#DC2626', 0, _AC);
      rx -= 6;
    }
    if ((receipt.worldMult || 1) > 1) {
      const mTxt = `×${receipt.worldMult}`;
      _fn(ctx,F(9.5,1));
      const mw = Math.ceil(_mt2(ctx,mTxt).width) + 12;
      rx -= mw;
      _bx(ctx, rx, y + 4, mw, h - 8, 6, '#EDE9FE');
      _tx(ctx, mTxt, rx + mw / 2, y + h / 2 + 3.5, '#6D28D9', 0, _AC);
      rx -= 6;
    }

    let curX = x + 10;
    _fs(ctx,_C20); _fn(ctx,F(10,1)); _ta(ctx,_AL);
    const lbl = L('FARE:', '车费:');
    _ft(ctx,lbl, curX, y + h / 2 + 3.5);
    curX += _mt2(ctx,lbl).width + 8;

    const topItems = (receipt.items || []).slice(0, 4);
    for (const it of topItems) {
      const txt = `×${it.count} (+${it.subtotal}${L('T', '票')})`;
      _fn(ctx,F(9.5,1));
      const tw = _mt2(ctx,txt).width;
      if (curX + 20 + tw > rx) break;
      drawPortrait(ctx, it.typeId, curX + 8, y + h / 2, 0.36);
      _tx(ctx, txt, curX + 18, y + h / 2 + 3.5, INK, 0, _AL);
      curX += 18 + tw + 8;
    }

    const extraTip = (receipt.synergyBonus || 0) + (receipt.rescueBonus || 0) + (receipt.midwayBonus || 0) + (receipt.contractBonus || 0);
    const drawChip = (txt, bg, fg) => {
      _fn(ctx,F(9,1));
      const cw = Math.ceil(_mt2(ctx,txt).width) + 10;
      if (curX + cw > rx) return;
      _bx(ctx, curX, y + 4, cw, h - 8, 6, bg);
      _tx(ctx, txt, curX + cw / 2, y + h / 2 + 3.5, fg, 0, _AC);
      curX += cw + 5;
    };
    if (receipt.bountyDone && (receipt.bountyBonus || 0) > 0) drawChip(L(`✓BOUNTY +${receipt.bountyBonus}T`, `✓悬赏+${receipt.bountyBonus}票`), _C17, _C18);
    if ((receipt.skyRingFare || 0) > 0) drawChip(`◎+${receipt.skyRingFare}${L('T', '票')}`, _C15, _C22);
    if ((receipt.vipZoneFare || 0) > 0) drawChip(`VIP+${receipt.vipZoneFare}${L('T', '票')}`, _C23, _C20);
    if ((receipt.overloadFare || 0) > 0) drawChip(`▲+${receipt.overloadFare}${L('T', '票')}`, '#FFEDD5', '#C2410C');
    if (receipt.flawless && (receipt.flawlessBonus || 0) > 0) drawChip(L(`★FLAWLESS +${receipt.flawlessBonus}T`, `★零损 +${receipt.flawlessBonus}票`), _C17, _C18);
    if (extraTip > 0) drawChip(`⚡+${extraTip}${L('T', '票')}`, _C16, '#0369A1');
    _r(ctx);
  }

  /** Single-Screen Arcade Result + Integrated Rank Loot Draft (1-Click Next!) */
  drawResultModal(ctx, world, progress, meta, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const score = world.finalScore;
    const rank = world.rankOf(score);
    const gap = world.nextRankGap(score);
    const passed = rank.idx >= 1;
    const earned = meta.earnedTickets || 0;
    const doubled = Boolean(meta.ticketsDoubled);
    const totalTickets = doubled ? earned * 2 : earned;
    const lootDraft = meta.lootDraft || null;
    const receipt = meta.fareReceipt || world.fareReceipt || null;
    const hasLootSection = Boolean(passed && lootDraft && Array.isArray(lootDraft.cards) && lootDraft.cards.length);

    const at = this.resultAnim.active ? (this.resultAnim.t || 0) : 3.5;
    // 5-Stage Progressive Disclosure Timeline (~2.9s total, tap anywhere to fast-forward!):
    // S1 (0.10-0.72s): Boarded -> Saved -> Dropped counters
    // S2 (0.76-1.44s): Achievements / Highlights pop in 1-by-1 while Score rolls up
    // S3 (1.50-1.92s): Rank Medal slams down + shockwave + Run Title
    // S4 (1.96-2.38s): Fare Invoice + Ticket Roll + Goal Bar + Polaroid Photo
    // S5 (2.36-2.95s): Staggered 3-Card Mystery Deal + Bottom Action Buttons
    const bP1 = _mx(0, _mn(1, (at - 0.12) / 0.22));
    const bP2 = _mx(0, _mn(1, (at - 0.32) / 0.22));
    const bP3 = _mx(0, _mn(1, (at - 0.52) / 0.22));
    const depN = _mx(world.finalCount || 0, world.departCount || (world.finalCount + (world.fallenTotal || 0)));
    const dropN = world.fallenTotal || 0;
    const scoreP = _mx(0, _mn(1, (at - 0.28) / 1.15));
    const shownScore = _rd(score * (1 - (1 - scoreP) * (1 - scoreP)));
    const medalP = _mx(0, _mn(1, (at - 1.50) / 0.28));
    const tixP = _mx(0, _mn(1, (at - 1.95) / 0.38));
    const shownTix = _rd(totalTickets * (1 - (1 - tixP) * (1 - tixP)));
    const btnP = _mx(0, _mn(1, (at - 2.65) / 0.26));
    const achList = (world.mechanicBreakdown || []).slice(0, 3);

    // Helper: draw staggered Stage-1 Crew Tally + Stage-2 Achievement Badges strip
    const drawCrewAndAch = (x0, y0, w0) => {
      const chipW = _fl((w0 - 16) / 3);
      const chips = [
        { p: bP1, bg: _C24, bd: '#94A3B8', fg: INK, txt: L(`BOARDED ${depN}`, `发车 ${depN}人`) },
        { p: bP2, bg: '#DCFCE7', bd: _C3, fg: '#15803D', txt: L(`✓ SAVED ${world.finalCount}`, `✓ 到站 ${world.finalCount}人`) },
        { p: bP3, bg: dropN > 0 ? _C25 : _C23, bd: dropN > 0 ? _C6 : _C5, fg: dropN > 0 ? '#B91C1C' : _C20, txt: dropN > 0 ? L(`✕ DROPPED ${dropN}`, `✕ 跌落 ${dropN}人`) : L('★ ZERO DROPS!', '★ 零人跌落!') },
      ];
      for (let i = 0; i < 3; i++) {
        const c = chips[i];
        if (c.p <= 0) continue;
        _sv(ctx); _ga(ctx,c.p); _tr(ctx,0, (1 - c.p) * 8);
        const cxI = x0 + i * (chipW + 8);
        _bx(ctx, cxI, y0, chipW, 22, 8, c.bg, c.bd, 1.4);
        _tx(ctx, c.txt, cxI + chipW / 2, y0 + 14.5, c.fg, F(10, 1), _AC);
        _r(ctx);
      }
      if (achList.length > 0) {
        const ay = y0 + 26;
        let ax = x0;
        for (let i = 0; i < achList.length; i++) {
          const ap = _mx(0, _mn(1, (at - (0.78 + i * 0.22)) / 0.22));
          if (ap <= 0) continue;
          const a = achList[i];
          const lbl = `★ ${a.label} +${a.bonus}`;
          _fn(ctx,F(9.5, 1));
          const aw = _mn(206, Math.ceil(_mt2(ctx,lbl).width) + 16);
          if (ax + aw > x0 + w0) break;
          _sv(ctx);
          const sc = 0.85 + 0.15 * ap;
          _ga(ctx,ap);
          _tr(ctx,ax + aw / 2, ay + 10); _sc(ctx,sc, sc); _tr(ctx,-(ax + aw / 2), -(ay + 10));
          _bx(ctx, ax, ay, aw, 20, 8, _C0, a.color || _C1, 1.4);
          _tx(ctx, lbl, ax + aw / 2, ay + 13.5, a.color || _C4, F(9.5, 1), _AC);
          _r(ctx);
          ax += aw + 6;
        }
      }
    };

    // Helper: Rank-Tiered Medal Stamp + Sunburst & Confetti Celebration on S/SS
    const drawMedalStamp = (mx, my, rad) => {
      const stampScale = 1 + (1 - medalP) * (1 - medalP) * 1.6;
      const medalCol = [_C13, _C3, _C2, _C1, _C8][rank.idx] || _C13;
      _sv(ctx);
      _tr(ctx, mx, my);
      if (rank.idx >= 3 && medalP > 0.2) {
        // Rotating celebratory sunburst rays behind S/SS medal
        _sv(ctx);
        _rt(ctx,(world.time || 0) * (rank.idx >= 4 ? 1.4 : 0.9));
        _ga(ctx, _mn(0.45, medalP * 0.45));
        _fs(ctx, rank.idx >= 4 ? '#E879F9' : _C1);
        for (let r = 0; r < 10; r++) {
          _rt(ctx,_PI / 5);
          _bp(ctx); _mt(ctx, 0, 0); _lt(ctx, -6, -rad * 2.1); _lt(ctx, 6, -rad * 2.1); _cp(ctx); _f0(ctx);
        }
        _r(ctx);
        // Bursting confetti ribbons around S/SS stamp
        const cCols = [_C1, _C2, _C3, '#F43F5E', _C8];
        const burstT = _mn(1, _mx(0, (at - 1.52) / 0.95));
        if (burstT > 0 && burstT < 1) {
          for (let k = 0; k < 14; k++) {
            const ang = (k / 14) * _PI * 2 + 0.2;
            const dist = rad * 1.1 + burstT * (48 + (k % 3) * 22);
            _sv(ctx);
            _ga(ctx, (1 - burstT) * 0.95);
            _tr(ctx, _cs(ang) * dist, _sn(ang) * dist + burstT * burstT * 18);
            _rt(ctx,ang + burstT * 4);
            _fs(ctx, cCols[k % cCols.length]);
            _fr(ctx, -4, -2, 8, 4);
            _r(ctx);
          }
        }
      }
      if (medalP > 0.25 && medalP < 1) {
        _ga(ctx, (1 - medalP) * 0.8);
        _bp(ctx); _ar(ctx,0, 0, rad + medalP * 38, 0, _PI * 2); _st(ctx, medalCol, 4);
        _ga(ctx, 1);
      }
      _rt(ctx,0.10);
      _sc(ctx,stampScale, stampScale);
      _fs(ctx, medalCol);
      _bp(ctx); _ar(ctx,0, 0, rad, 0, _PI * 2); _f0(ctx);
      _st(ctx, INK, 2.6);
      _tx(ctx, rank.name, 0, 8, rank.idx === 4 ? WHITE : INK, F(rad - 2, 1), _AC);
      _r(ctx);
    };

    // Helper: Aspiration Rank Ladder Bar (C -> B -> A -> S -> SS) showing exact next-rank reward pull!
    const drawRankLadder = (x0, y0, w0) => {
      const tg = (world.level && world.level.targets) || [5, 8, 12, 16];
      const maxT = _mx(1, tg[3] || 16);
      const barH = 22;
      const barW = _fl(w0 * 0.56);
      _bx(ctx, x0, y0, barW, barH, 8, _C24, _C9, 1.4);
      const fillRatio = _mn(1, shownScore / maxT);
      if (fillRatio > 0) {
        const fCol = rank.idx >= 4 ? _C8 : (rank.idx >= 3 ? _C1 : (rank.idx >= 2 ? _C2 : (rank.idx >= 1 ? _C3 : '#FB7185')));
        _fs(ctx, fCol);
        rrect(ctx, x0 + 2, y0 + 2, _mx(10, _rd((barW - 4) * fillRatio)), barH - 4, 6);
        _f0(ctx);
      }
      const rLbls = ['B', 'A', 'S', 'SS'];
      const rCols = [_C3, _C2, _C1, _C8];
      for (let i = 0; i < 4; i++) {
        const txP = x0 + _mn(barW - 14, _mx(14, _rd((tg[i] / maxT) * (barW - 12)) + 6));
        const hit = shownScore >= tg[i];
        _bx(ctx, txP - 11, y0 + 2, 22, barH - 4, 5, hit ? rCols[i] : WHITE, hit ? INK : _C13, 1.2);
        _tx(ctx, rLbls[i], txP, y0 + 14.5, (hit && i === 3) ? WHITE : (hit ? INK : _C10), F(8.5, 1), _AC);
      }
      const hookX = x0 + barW + 8;
      const hookW = w0 - barW - 8;
      const hookCol = !gap ? _C8 : (gap.label === 'SS' ? _C8 : (gap.label === 'S' ? _C5 : (gap.label === 'A' ? _C2 : '#DC2626')));
      const hookBg = !gap ? '#F3E8FF' : (gap.label === 'SS' ? '#F3E8FF' : (gap.label === 'S' ? '#FEF3C7' : (gap.label === 'A' ? '#E0F2FE' : _C25)));
      const needSkillSS = rank.idx === 3 && world.ssTechniqueMet === false;
      const hookTxt = needSkillSS
        ? L('⚡ STACK L2/L3 OR SKILL → SS!', '⚡ 叠2/3层或打技巧 → SS!')
        : (!gap
          ? L('👑 SKILL SS MASTER!', '👑 技巧 SS 大师!')
          : (gap.label === 'SS'
            ? L(`⚡ +${gap.need} → SS: 2-PEEK!`, `⚡ 差${gap.need}分冲 SS 双明牌!`)
            : (gap.label === 'S'
              ? L(`⚡ +${gap.need} → S: GOLD LOOT!`, `⚡ 差${gap.need}分冲 S 高稀选卡!`)
              : (gap.label === 'A'
                ? L(`⚡ +${gap.need} → A: LOOT CARD!`, `⚡ 差${gap.need}分得 A 战利品!`)
                : L(`⚡ +${gap.need} → B CLEAR!`, `⚡ 差${gap.need}分即可过关!`)))));
      _bx(ctx, hookX, y0, hookW, barH, 8, hookBg, hookCol, 1.4);
      _tx(ctx, hookTxt, hookX + hookW / 2, y0 + 14.5, hookCol === _C5 ? _C20 : hookCol, F(9.5, 1), _AC);
    };

    if (hasLootSection) {
      const cw = 696; const ch = 594;
      const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
      const cardPop = _mn(1, at / 0.20);
      _sv(ctx);
      if (cardPop < 1) {
        const sc = 0.88 + 0.12 * cardPop;
        _tr(ctx,VW / 2, VH / 2); _sc(ctx,sc, sc); _tr(ctx,-VW / 2, -VH / 2);
      }
      this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, border: rank.idx >= 4 ? _C8 : (rank.idx >= 3 ? _C5 : INK), radius: 28, shadow: 8 });

      // Top Ribbon
      _bx(ctx, cx + 12, cy + 12, cw - 24, 52, 18, rank.idx >= 4 ? _C8 : (rank.idx >= 3 ? _C5 : _C3), INK, 2.6);
      _tx(ctx, rank.idx >= 4 ? L('★ PERFECT SS! ★', '★ 完美 SS 通关! ★') : (rank.idx >= 3 ? L('★ S-RANK CLEAR! ★', '★ S 级高光通关! ★') : L('STAGE CLEAR!', '顺利到站!')), cx + 28, cy + 45, rank.idx === 3 ? INK : WHITE, F(22), _AL);

      // Stage 3 (1.50s): Dramatic Medal Slam + Sunburst + Confetti + Comedy Title Stamp
      if (medalP > 0) {
        const rTitle = pickRunTitle(world);
        if (rTitle) {
          _sv(ctx); _ga(ctx,medalP);
          const rtTxt = `★ ${isZh() ? rTitle.zh : rTitle.en}`;
          _fn(ctx,F(10.5, 1));
          const rtw = Math.ceil(_mt2(ctx,rtTxt).width) + 18;
          _bx(ctx, cx + cw - 82 - rtw, cy + 26, rtw, 24, 10, _C0, rTitle.color, 1.8);
          _tx(ctx, rtTxt, cx + cw - 82 - rtw / 2, cy + 42, rTitle.color, F(10.5, 1), _AC);
          _r(ctx);
        }
        drawMedalStamp(cx + cw - 48, cy + 38, 24);
      }

      // Stage 1 & 2: Boarded / Saved / Dropped Tally + Achievement Badges
      drawCrewAndAch(cx + 26, cy + 70, cw - 52);

      // Score + NEW BEST Badge + Stage 4 Ticket Pill & Goal Bar
      _tx(ctx, String(shownScore), cx + 28, cy + 148, INK, F(30,1), _AL);
      const sw = _mt2(ctx,String(shownScore)).width;
      _tx(ctx, L('PTS', '总分'), cx + 36 + sw, cy + 140, _C11, F(12));
      if (meta.isNewBest && medalP > 0.25) {
        const nbTxt = meta.bestDelta > 0 ? L(`★ NEW BEST +${meta.bestDelta}`, `★ 新纪录 +${meta.bestDelta}`) : L('★ NEW BEST!', '★ 刷新纪录!');
        _bx(ctx, cx + 36 + sw, cy + 143, 108, 16, 6, _C1, INK, 1.2);
        _tx(ctx, nbTxt, cx + 90 + sw, cy + 154, INK, F(8.5, 1), _AC);
      }

      // Stage 2-3 Aspiration Rank Ladder Bar
      drawRankLadder(cx + 26, cy + 162, cw - 52);

      // Stage 4 (1.95s): Ticket Pill + Goal Bar + Fare Invoice Strip
      if (tixP > 0) {
        _sv(ctx);
        _ga(ctx,tixP);
        _tr(ctx,0, (1 - tixP) * 10);
        this._tc(ctx, cx + 228, cy + 122, 104, 34, { fill: _C23, radius: 12, shadow: 3 });
        drawIcon(ctx, 'ticket', cx + 248, cy + 139, 14, _C19);
        _tx(ctx, `+${shownTix}`, cx + 261, cy + 145, _C20, F(15.5,1), _AL);

        const goal = typeof progress.getNextGoalSummary === 'function' ? progress.getNextGoalSummary() : null;
        const gx = cx + 344; const gy = cy + 122; const gw = cw - 370; const gh = 34;
        if (progress.canEvolveTrain() || progress.canStretchTrain()) {
          const canEv = progress.canEvolveTrain();
          this._tb(ctx, gx, gy, gw, gh, { fill: canEv ? _C5 : _C3, radius: 12, shadow: 3 });
          _tx(ctx, canEv ? L('★ EVOLVE TRAIN READY!', '★ 可进化新列车!') : L('↔ STRETCH TRAIN READY!', '↔ 可加长车厢!'), gx + gw / 2, gy + 22, canEv ? INK : WHITE, F(12), _AC);
          this._ab('open_garage_evolve', gx, gy, gw, gh);
        } else if (goal) {
          const pct = _mn(1, (goal.have * tixP) / _mx(1, goal.cost));
          _bx(ctx, gx, gy, gw, gh, 12, _C24);
          if (pct > 0) {
            _fs(ctx,goal.canAfford ? _C3 : _C1);
            rrect(ctx, gx, gy, _mx(20, _rd(gw * pct)), gh, 12); _f0(ctx);
          }
          _ss(ctx,INK); _lw(ctx,1.6);
          rrect(ctx, gx, gy, gw, gh, 12); _s0(ctx);
          _tx(ctx, `${goal.label} (${goal.have}/${goal.cost})`, gx + gw / 2, gy + 21, goal.canAfford ? WHITE : INK, F(10.5,1), _AC);
        }
        this.drawFareInvoiceStrip(ctx, receipt, cx + 26, cy + 188, cw - 52, 28);
        _r(ctx);
      }

      // Stage 5 (2.32s): Staggered 3-Card Mystery Deal (SS = 2 Auto-Revealed + 1 Mystery, 1-Tap Direct Pick!)
      const isSS = (lootDraft.rankIdx || 1) >= 4;
      const lootDone = Boolean(lootDraft.allClaimed || lootDraft.picksLeft <= 0);
      const lootIn = _mx(0, _mn(1, (at - 2.30) / 0.24));
      if (lootIn > 0) {
        _sv(ctx); _ga(ctx,lootIn);
        _bx(ctx, cx + 26, cy + 222, cw - 52, 26, 10, lootDone ? '#ECFDF5' : (isSS ? _C15 : '#F3E8FF'), lootDone ? _C3 : (isSS ? _C5 : _C8), 1.8);
        _fs(ctx,lootDone ? _C18 : (isSS ? _C20 : '#6B21A8'));
        _fn(ctx,F(12)); _ta(ctx,_AC);
        const lootBanner = lootDone
          ? (lootDraft.bonusPickUnlocked
            ? L('✓ SQUAD LOOT ADDED TO YOUR COLLECTION!', '✓ 战利品小队卡已加入卡库!')
            : L('ALL CARDS REVEALED! WATCH AD TO CLAIM 1 MORE!', '底牌全亮！看广告可指定补领 1 张！'))
          : (lootDraft.bonusPickUnlocked
            ? L('★ BONUS PICK: TAP ANY REVEALED CARD TO CLAIM!', '★ 补领特权：点选任意 1 张已翻开的牌！')
            : (isSS
              ? L('★★ SS PRIVILEGE · 2 REVEALED + 1 MYSTERY — TAP 1 TO CLAIM! ★★', '★★ SS 特权 · 2 明 1 暗 — 直接点选 1 张收下！★★')
              : L(`★ ${rank.name} MYSTERY DRAW · TAP 1 CARD TO FLIP & CLAIM!`, `★ ${rank.name} 级神秘翻牌 · 任点 1 张翻开直接收下！`)));
        _ft(ctx,lootBanner, cx + cw / 2, cy + 239);
        _r(ctx);
      }

      const cards = lootDraft.cards;
      const cGap = 14;
      const cardW = _fl((cw - 52 - cGap * 2) / 3);
      const cardH = 226;
      const rowY = cy + 254;
      for (let i = 0; i < _mn(3, cards.length); i++) {
        const dealP = _mx(0, _mn(1, (at - (2.36 + i * 0.13)) / 0.24));
        if (dealP <= 0) continue;
        const slot = cards[i];
        const card = SQUAD_CARDS[slot.cardId];
        if (!card) continue;
        const rm = RARITY_META[card.rarity] || RARITY_META.common;
        const px = cx + 26 + i * (cardW + cGap);
        const flip = slot.flipped ? (this.resultAnim.active ? (slot.flipT ?? 1) : 1) : 0;
        const scaleX = _mx(0.06, _ab(_cs(flip * _PI)));
        const revealed = Boolean(slot.flipped && flip >= 0.5);
        const claimed = Boolean(slot.claimed);
        const canPick = !lootDone && !claimed;

        _sv(ctx);
        _ga(ctx,dealP);
        _tr(ctx,px + cardW / 2, rowY + cardH / 2 + (1 - dealP) * 26);
        _sc(ctx,scaleX, 1);
        _tr(ctx,-(px + cardW / 2), -(rowY + cardH / 2));

        if (!revealed) {
          _sv(ctx);
          _ga(ctx,(0.24 + 0.14 * _sn((world.time || 0) * 5 + i)) * dealP);
          _bx(ctx, px - 3, rowY - 3, cardW + 6, cardH + 6, 20, rm.border);
          _r(ctx);
          this._tc(ctx, px, rowY, cardW, cardH, { fill: '#1E293B', border: rm.border, radius: 18, shadow: 4 });
          _bx(ctx, px + 14, rowY + 14, cardW - 28, cardH - 64, 12, 'rgba(255,255,255,0.06)', rm.border, 1.4);
          _tx(ctx, '?', px + cardW / 2, rowY + 106, rm.color || _C1, F(52), _AC);
          this._tb(ctx, px + 16, rowY + 181, cardW - 32, 38, { fill: canPick ? rm.border : _C9, radius: 12, shadow: 3 });
          _tx(ctx, isSS ? L('MYSTERY GAMBLE!', '盲盒赌一把!') : L('FLIP & CLAIM', '翻开领取'), px + cardW / 2, rowY + 204, WHITE, F(11.5), _AC);
        } else {
          if (claimed || lootDone) _ga(ctx,(claimed ? 0.58 : 0.78) * dealP);
          const pGrad = _lg(ctx,px, rowY, px, rowY + cardH);
          _ac(pGrad,0, rm.bg);
          _ac(pGrad,1, rm.bg2 || rm.bg);
          this._tc(ctx, px, rowY, cardW, cardH, { fill: pGrad, border: rm.border, radius: 18, shadow: 4 });
          if (rm.id !== 'common' && !claimed) {
            _sv(ctx);
            rrect(ctx, px + 2, rowY + 2, cardW - 4, cardH - 4, 16); _cl(ctx);
            const swp = (((world.time || 0) * 105 + i * 50) % (cardW + 100)) - 45;
            _fs(ctx,rm.id === 'legendary' ? 'rgba(255,255,255,0.42)' : _X5);
            _bp(ctx);
            _mt(ctx,px + swp, rowY); _lt(ctx,px + swp + 24, rowY);
            _lt(ctx,px + swp - 22, rowY + cardH); _lt(ctx,px + swp - 46, rowY + cardH);
            _cp(ctx); _f0(ctx);
            _r(ctx);
          }

          _bx(ctx, px + 9, rowY + 9, cardW - 60, 20, 7, rm.border);
          _tx(ctx, trRarity(card.rarity, rm.label), px + 9 + (cardW - 60) / 2, rowY + 22.5, WHITE, F(9.5,1), _AC);

          const uCost = card.cost ?? PASSENGER_META[card.typeId]?.cost ?? 1;
          _bx(ctx, px + cardW - 47, rowY + 9, 38, 20, 7, INK);
          drawCoinGlyph(ctx, px + cardW - 36, rowY + 19, 4.6);
          _tx(ctx, String(uCost), px + cardW - 27, rowY + 22.5, _C4, F(10,1), _AL);
          _ta(ctx,_AC);

          drawPortrait(ctx, card.typeId, px + cardW / 2, rowY + 72, 0.98);

          _tx(ctx, trCardName(card), px + cardW / 2, rowY + 122, INK, F(14.5));
          _tx(ctx, trCardDesc(card), px + cardW / 2, rowY + 139, _C12, `800 10px ${FONT}`);

          const fareVal = card.fare ?? PASSENGER_META[card.typeId]?.fare ?? 2;
          _bx(ctx, px + 18, rowY + 148, cardW - 36, 24, 9, INK);
          _tx(ctx, `${trCardBadge(card)} · +${fareVal}${L('T', '票')}`, px + cardW / 2, rowY + 164, _C4, F(10.5,1));

          const cSt = typeof progress.getSquadCardState === 'function' ? progress.getSquadCardState(slot.cardId) : null;
          const isUnowned = Boolean(cSt && !cSt.owned);
          const unlockNow = Boolean(isUnowned && cSt.copies + 1 >= cSt.needCopies);
          const shardReady = Boolean(cSt && cSt.owned && !cSt.maxed && cSt.copies + 1 >= cSt.needCopies);
          const ctaFill = claimed ? _C3 : (lootDone ? _C9 : (unlockNow ? _C3 : (shardReady ? _C5 : _C2)));
          this._tb(ctx, px + 12, rowY + 181, cardW - 24, 39, { fill: ctaFill, radius: 12, shadow: 3 });
          _fs(ctx,(!claimed && lootDone) ? _C11 : WHITE);
          _fn(ctx,F(11.5));
          const dupLabel = isUnowned
            ? (unlockNow ? L('★ UNLOCK NOW!', '★ 立即合成!') : L(`SHARD (${cSt.copies + 1}/${cSt.needCopies})`, `碎片 (${cSt.copies + 1}/${cSt.needCopies})`))
            : (shardReady
              ? L(`★ READY ★${cSt.lv + 1}!`, `★ 可升 ★${cSt.lv + 1}!`)
              : (cSt && !cSt.maxed ? L(`PICK (+1 · ${cSt.copies}/${cSt.needCopies})`, `选卡 (+1 · ${cSt.copies}/${cSt.needCopies})`) : L(`PICK (+1 · ★${slot.lv})`, `选择 (+1·★${slot.lv})`)));
          const ctaTxt = claimed
            ? L('✓ CLAIMED', '✓ 已领取')
            : (lootDone ? L('MISSED', '擦肩而过') : dupLabel);
          _ft(ctx,ctaTxt, px + cardW / 2, rowY + 205);
        }
        _r(ctx);

        if (canPick && dealP >= 0.7) {
          this._ab('claim_loot_card', px, rowY, cardW, cardH, { slotIdx: i, cardId: slot.cardId });
        }
      }

      // Bottom Single-Click Action Row (Beat 4 fade-in)
      if (btnP > 0) {
        _sv(ctx); _ga(ctx,btnP);
        const btnY = cy + ch - 70;
        const bx = cx + 26;
        const retryW = 134;
        this._tb(ctx, bx, btnY, retryW, 52, { fill: SLATE, radius: 16, shadow: 4 });
        _tx(ctx, world.level.isEndless ? L('MAP', '站点地图') : L('↻ RETRY', '↻ 重玩本关'), bx + retryW / 2, btnY + 32, INK, F(14.5), _AC);
        this._ab(world.level.isEndless ? 'open_stations' : 'retry', bx, btnY, retryW, 52);

        const adW = 228;
        const adX = bx + retryW + 14;
        if (!lootDraft.bonusPickUnlocked) {
          this._tb(ctx, adX, btnY, adW, 52, { fill: _C8, radius: 16, shadow: 4 });
          drawIcon(ctx, 'videoAd', adX + 22, btnY + 26, 13, WHITE);
          _tx(ctx, lootDone ? L('CLAIM 1 MORE! (AD)', '广告补领 1 张!') : L('REVEAL +1 PICK (AD)', '全亮多领 1 张!'), adX + adW / 2 + 8, btnY + 32, WHITE, F(14), _AC);
          this._ab('ad_take_all_loot', adX, btnY, adW, 52);
        } else if (!doubled && earned > 0) {
          this._tb(ctx, adX, btnY, adW, 52, { fill: _C8, radius: 16, shadow: 4 });
          drawIcon(ctx, 'videoAd', adX + 22, btnY + 26, 13, WHITE);
          _tx(ctx, L(`2× TICKETS (+${earned})`, `双倍车票 (+${earned})`), adX + adW / 2 + 8, btnY + 32, WHITE, F(14), _AC);
          this._ab('ad_double_tickets', adX, btnY, adW, 52);
        } else if (gap && gap.need <= 3 && !meta.vipBoosted) {
          this._tb(ctx, adX, btnY, adW, 52, { fill: _C1, radius: 16, shadow: 4 });
          drawIcon(ctx, 'videoAd', adX + 22, btnY + 26, 13, INK);
          _tx(ctx, L(`+3 PTS → ${gap.label}`, `+3 分直达 ${gap.label}`), adX + adW / 2 + 8, btnY + 32, INK, F(14), _AC);
          this._ab('ad_vip_boost', adX, btnY, adW, 52);
        } else {
          this._tb(ctx, adX, btnY, adW, 52, { fill: _C16, radius: 16, shadow: 3 });
          _tx(ctx, L('✎ EDIT DECK', '✎ 调整卡组'), adX + adW / 2, btnY + 32, '#0369A1', F(13.5), _AC);
          this._ab('open_garage_cards', adX, btnY, adW, 52);
        }

        const nextX = adX + adW + 14;
        const nextW = cx + cw - 26 - nextX;
        const curIdx = LEVELS.findIndex((l) => l.id === world.level.id);
        const hasNext = curIdx >= 0 && curIdx < LEVELS.length - 1;
        const isDaily = Boolean(world.level.isDaily);
        const nextPulse = lootDone ? 1 + 0.025 * _sn((world.time || 0) * 6) : 1;
        _sv(ctx);
        if (nextPulse !== 1) {
          const ncx = nextX + nextW / 2; const ncy = btnY + 26;
          _tr(ctx,ncx, ncy); _sc(ctx,nextPulse, nextPulse); _tr(ctx,-ncx, -ncy);
        }
        this._tb(ctx, nextX, btnY, nextW, 52, { fill: _C3, radius: 16, shadow: 4 });
        _fs(ctx,WHITE); _fn(ctx,F(18)); _ta(ctx,_AC);
        _ft(ctx,
          isDaily
            ? L('STATION MAP ▶', '返回地图 ▶')
            : (world.level.isEndless ? L('NEXT WAVE ▶', '下一波 ▶') : (hasNext ? L('NEXT STATION ▶', '下一站 ▶') : L('ENDLESS ▶', '无尽模式 ▶'))),
          nextX + nextW / 2, btnY + 33
        );
        _r(ctx);
        this._ab(
          isDaily ? 'open_stations' : (world.level.isEndless ? 'endless_next_wave' : (hasNext ? 'next_level' : 'start_endless')),
          nextX, btnY, nextW, 52
        );
        _r(ctx);
      }
      _r(ctx);
      if (tixP > 0.25) {
        _sv(ctx); _ga(ctx,_mn(1, (tixP - 0.25) / 0.5));
        this.drawPolaroid(ctx, cx + cw + 14, cy + 54, true);
        _r(ctx);
      }
      return;
    }

    // Compact Fail / Rank-C / Repeat-Clear Modal with 5-Stage Progressive Disclosure + Rank Ladder
    const cw = 532; const ch = 508;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
    this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, border: rank.idx >= 4 ? _C8 : (rank.idx >= 3 ? _C5 : INK), radius: 28, shadow: 8 });
    if (tixP > 0.25) {
      _sv(ctx); _ga(ctx,_mn(1, (tixP - 0.25) / 0.5));
      this.drawPolaroid(ctx, cx + cw + 16, cy + 44, passed);
      _r(ctx);
    }

    _bx(ctx, cx + 10, cy + 10, cw - 20, 56, 20, !passed ? '#FB7185' : (rank.idx >= 4 ? _C8 : (rank.idx >= 3 ? _C5 : _C3)), INK, 2.6);
    _tx(ctx, !passed ? L('TRY AGAIN!', '差一点·再来一次!') : (rank.idx >= 4 ? L('★ PERFECT SS! ★', '★ 完美 SS! ★') : (rank.idx >= 3 ? L('★ S-RANK CLEAR!', '★ S 级通关!') : L('STAGE CLEAR!', '顺利到站!'))), cx + 28, cy + 46, rank.idx === 3 ? INK : WHITE, F(24), _AL);
    if (medalP > 0) {
      const cTitle = passed ? pickRunTitle(world) : null;
      if (cTitle) {
        _sv(ctx); _ga(ctx,medalP);
        const ctTxt = `★ ${isZh() ? cTitle.zh : cTitle.en}`;
        _fn(ctx,F(10, 1));
        const ctw = Math.ceil(_mt2(ctx,ctTxt).width) + 16;
        _bx(ctx, cx + cw - 86 - ctw, cy + 26, ctw, 24, 10, _C0, cTitle.color, 1.6);
        _tx(ctx, ctTxt, cx + cw - 86 - ctw / 2, cy + 42, cTitle.color, F(10, 1), _AC);
        _r(ctx);
      }
      drawMedalStamp(cx + cw - 50, cy + 38, 25);
    }

    // Stage 1 & 2: Boarded -> Saved -> Dropped + Achievement Badges
    drawCrewAndAch(cx + 26, cy + 72, cw - 52);

    _tx(ctx, String(shownScore), cx + 28, cy + 164, INK, F(40,1), _AL);
    const sw = _mt2(ctx,String(shownScore)).width;
    _tx(ctx, L('SCORE', '总分'), cx + 38 + sw, cy + 150, _C11, F(13));
    if (meta.isNewBest && medalP > 0.25) {
      const nbTxt = meta.bestDelta > 0 ? L(`★ NEW BEST +${meta.bestDelta}`, `★ 新纪录 +${meta.bestDelta}`) : L('★ NEW BEST!', '★ 刷新纪录!');
      _bx(ctx, cx + 38 + sw, cy + 155, 110, 17, 6, _C1, INK, 1.2);
      _tx(ctx, nbTxt, cx + 93 + sw, cy + 167, INK, F(8.5, 1), _AC);
    }

    // Stage 2-3 Aspiration Rank Ladder Bar
    drawRankLadder(cx + 26, cy + 178, cw - 52);

    if (tixP > 0) {
      _sv(ctx); _ga(ctx,tixP); _tr(ctx,0, (1 - tixP) * 10);
      this._tc(ctx, cx + cw - 126, cy + 126, 102, 42, { fill: _C23, radius: 14, shadow: 3 });
      drawIcon(ctx, 'ticket', cx + cw - 102, cy + 147, 16, _C19);
      _tx(ctx, `+${shownTix}`, cx + cw - 86, cy + 153, _C20, F(18,1), _AL);
      this.drawFareInvoiceStrip(ctx, receipt, cx + 26, cy + 206, cw - 52, 32);
      _r(ctx);
    }

    if (btnP > 0) {
      _sv(ctx); _ga(ctx,btnP); _tr(ctx,0, (1 - btnP) * 10);
      if (!passed && world.lastFailureReason) {
        const fr = world.lastFailureReason;
        const frZh = fr.includes('skywalks')
          ? '提示: 遇到黄天桥点按起跳，遇到黑低桥按住缩头！'
          : fr.includes('low black bridges')
            ? '提示: 过低黑桥前按住 [S / ↓] 缩头避障！'
            : fr.includes('block wind')
              ? '提示: 车头放重甲胖叔挡风，车尾放热锅大妈兜底！'
              : fr.includes('FLAWLESS')
                ? '完美通关 — 零人跌落！'
                : '提示: 终点急刹按住缩头，车头放重甲胖叔压阵！';
        _bx(ctx, cx + 26, cy + 246, cw - 52, 34, 10, _C25, _C6, 1.6);
        _tx(ctx, L(fr, frZh), cx + cw / 2, cy + 267, '#991B1B', `800 11.5px ${FONT}`, _AC);
      } else if (meta.earnedPack && !meta.packOpened) {
        this._tb(ctx, cx + 26, cy + 246, cw - 52, 36, { fill: _C5, radius: 13, shadow: 3 });
        _tx(ctx, L('★ OPEN BONUS PACK! ★', '★ 开启充能战利品卡包! ★'), cx + cw / 2, cy + 269, INK, F(13.5), _AC);
        this._ab('open_earned_pack', cx + 26, cy + 246, cw - 52, 36);
      } else if (progress.canEvolveTrain() || progress.canStretchTrain() || progress.hasAffordableUpgrade()) {
        const canEv = progress.canEvolveTrain();
        const canSt = progress.canStretchTrain();
        this._tb(ctx, cx + 26, cy + 246, cw - 52, 36, { fill: canEv ? _C5 : _C3, radius: 13, shadow: 3 });
        _tx(ctx, canEv ? L('★ EVOLVE TRAIN READY!', '★ 可进化新列车!') : (canSt ? L('↔ STRETCH TRAIN READY!', '↔ 可加长车厢!') : L('★ UPGRADE READY!', '★ 车库可升级!')), cx + cw / 2, cy + 269, canEv ? INK : WHITE, F(13.5), _AC);
        this._ab('open_garage_evolve', cx + 26, cy + 246, cw - 52, 36);
      } else if (passed) {
        const pProg = _mn(3, meta.packProgress ?? progress.data.packProgress ?? 0);
        _bx(ctx, cx + 26, cy + 246, cw - 52, 36, 12, _C26, '#6366F1', 1.6);
        _fs(ctx,'#4338CA'); _fn(ctx,F(12,1)); _ta(ctx,_AC);
        _ft(ctx,
          L(`PACK CHARGE ${pProg}/3 · HIT S RANK FOR 3-PICK-1 LOOT!`, `卡包充能 ${pProg}/3 · S级通关必得3选1战利品!`),
          cx + cw / 2, cy + 268.5
        );
      }
      if (passed && !meta.earnedPack && (progress.canEvolveTrain() || progress.canStretchTrain() || progress.hasAffordableUpgrade())) {
        const pProg = _mn(3, meta.packProgress ?? progress.data.packProgress ?? 0);
        _fs(ctx,'#4338CA'); _fn(ctx,`800 10.5px ${MONO}`); _ta(ctx,_AC);
        _ft(ctx,
          L(`PACK CHARGE ${pProg}/3 · HIT S RANK FOR LOOT!`, `卡包充能 ${pProg}/3 · S级必掉选卡!`),
          cx + cw / 2, cy + 370
        );
      }

      const btnY = cy + 294;
      const bx = cx + 26; const bw = cw - 52;
      if (!passed) {
        this._tb(ctx, bx, btnY, bw, 58, { fill: '#FB7185', radius: 18, shadow: 5 });
        _tx(ctx, L('↻  RETRY  [R]', '↻  重玩本关 [R]'), cx + cw / 2, btnY + 36, WHITE, F(22), _AC);
        this._ab(world.level.isEndless ? 'start_endless' : 'retry', bx, btnY, bw, 58);
      } else {
        const rw = 148; const mw = bw - rw - 14;
        this._tb(ctx, bx, btnY, rw, 58, { fill: SLATE, radius: 18, shadow: 5 });
        _tx(ctx, world.level.isEndless ? L('MAP', '站点地图') : L('↻ RETRY', '↻ 重玩'), bx + rw / 2, btnY + 35, INK, F(15), _AC);
        this._ab(world.level.isEndless ? 'open_stations' : 'retry', bx, btnY, rw, 58);

        const curIdx = LEVELS.findIndex((l) => l.id === world.level.id);
        const hasNext = curIdx >= 0 && curIdx < LEVELS.length - 1;
        const isDaily = Boolean(world.level.isDaily);
        this._tb(ctx, bx + rw + 14, btnY, mw, 58, { fill: _C3, radius: 18, shadow: 5 });
        _fs(ctx,WHITE); _fn(ctx,F(19));
        _ft(ctx,
          isDaily ? L('STATION MAP ▶', '返回地图 ▶') : (world.level.isEndless ? L('NEXT WAVE ▶', '下一波 ▶') : (hasNext ? L('NEXT STATION ▶', '下一站 ▶') : L('ENDLESS ▶', '无尽模式 ▶'))),
          bx + rw + 14 + mw / 2, btnY + 36
        );
        this._ab(
          isDaily ? 'open_stations' : (world.level.isEndless ? 'endless_next_wave' : (hasNext ? 'next_level' : 'start_endless')),
          bx + rw + 14, btnY, mw, 58
        );
      }

      const adY = cy + 384;
      const ads = [];
      if (gap && gap.need <= 3 && !meta.vipBoosted) {
        ads.push({ id: 'ad_vip_boost', label: L(`+3 PTS → ${gap.label}`, `+3 分直达 ${gap.label}`), fill: _C1, text: INK });
      }
      if (world.departSnapshot) {
        ads.push({ id: 'ad_retry_tweak', label: L('KEEP +3 BUDGET/+1 STK', '保留阵型 +3预算+1库'), fill: _C2, text: WHITE });
      }
      if (ads.length > 0) {
        const aGap = 10;
        const aW = (bw - aGap * (ads.length - 1)) / ads.length;
        ads.forEach((a, i) => {
          const ax = bx + i * (aW + aGap);
          this._tb(ctx, ax, adY, aW, 50, { fill: a.fill, radius: 15, shadow: 4 });
          drawIcon(ctx, 'videoAd', ax + 18, adY + 25, 14, a.text);
          _tx(ctx, a.label, ax + aW / 2 + 8, adY + 30, a.text, F(13), _AC);
          this._ab(a.id, ax, adY, aW, 50);
        });
      }
      _r(ctx);
    }
  }

  /** Combo Formula Discovery Book — Clear Formula + Effect + Reward */
  drawSynergiesModal(ctx, progress, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 700; const ch = 480;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
    this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, radius: 28, shadow: 8 });

    const disc = progress.data.discoveredSynergies || [];
    drawIcon(ctx, 'bolt', cx + 38, cy + 36, 20, _C5);
    _tx(ctx, L(`COMBO FORMULAS  (${disc.length}/6)`, `羁绊配方图鉴 (${disc.length}/6)`), cx + 56, cy + 43, INK, F(22), _AL);
    _fs(ctx,MUTED); _fn(ctx,`800 12px ${FONT}`);
    _ft(ctx,
      L(
        `Stack matching crew on the train to trigger bonus +2 PTS & earn +${SYNERGY_DISCOVERY_REWARD} TIX!`,
        `在车顶凑齐对应乘员即可触发 +2 附加分，首次发现奖励 +${SYNERGY_DISCOVERY_REWARD} 车票！`
      ),
      cx + 56, cy + 61
    );
    this.drawCircleBtn(ctx, 'close_modal', cx + cw - 34, cy + 36, 18, null, { fill: SLATE, iconColor: INK, label: '✕' });

    const list = Object.values(SYNERGY_DEFS);
    const cols = 2; const gap = 14;
    const cardW = _fl((cw - 56 - gap) / cols);
    const cardH = 112;
    list.forEach((syn, i) => {
      const col = i % cols; const row = _fl(i / cols);
      const x = cx + 28 + col * (cardW + gap);
      const y = cy + 78 + row * (cardH + gap);
      const found = disc.includes(syn.id);

      this._tc(ctx, x, y, cardW, cardH, {
        fill: found ? _C23 : SLATE,
        border: found ? syn.color : _C13,
        radius: 18, shadow: 4,
      });

      _tx(ctx, found ? `⚡ ${trSynName(syn)}` : L('???  (UNDISCOVERED)', '??? (尚未发现)'), x + 14, y + 22, found ? INK : _C11, F(13), _AL);

      let fx = x + 30;
      _sv(ctx);
      if (!found) _ga(ctx,0.52);
      for (const tok of (syn.formula || [])) {
        if (PASSENGER_META[tok]) {
          drawPortrait(ctx, tok, fx, y + 56, 0.66);
          fx += 38;
        } else {
          _tx(ctx, tok, fx - 4, y + 61, INK, F(17), _AC);
          fx += 22;
        }
      }
      _r(ctx);

      // Clear effect / discovery instruction line at bottom of card
      _fs(ctx,found ? _C12 : MUTED);
      _fn(ctx,`800 10.5px ${FONT}`); _ta(ctx,_AL);
      const subText = found ? trSynDesc(syn) : L('Stack these crew together to discover!', '将这些角色一同叠上车顶即可解锁！');
      _ft(ctx,subText, x + 14, y + cardH - 12);

      _bx(ctx, x + cardW - 86, y + 28, 74, 42, 12, found ? INK : _C1, INK, 2);
      _tx(ctx, found ? L('+2 PTS', '+2 分') : `+${SYNERGY_DISCOVERY_REWARD}`, x + cardW - 49, y + 48, found ? syn.color : INK, F(13,1), _AC);
      _fn(ctx,F(9.5,1));
      _fs(ctx,found ? WHITE : '#78350F');
      _ft(ctx,found ? L('ACTIVE', '已激活') : L('TIX NEW', '新发现票'), x + cardW - 49, y + 63);
    });
  }

  /** 3-World × 6-Station Map (18 Stations) + Daily Express + Endless Mode! */
  drawStationsModal(ctx, world, progress, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 716; const ch = 516;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
    this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, radius: 28, shadow: 8 });

    drawIcon(ctx, 'train', cx + 36, cy + 34, 20, INK);
    _tx(ctx, L('MAP', '路线站点'), cx + 54, cy + 40, INK, F(20), _AL);
    this.drawCircleBtn(ctx, 'close_modal', cx + cw - 34, cy + 34, 18, null, { fill: SLATE, iconColor: INK, label: '✕' });

    // 3 Crisp World Tabs (W1: SUNNY | W2: MOUNTAIN | W3: CYBER)
    const wIdx = _mx(0, _mn(WORLDS.length - 1, this.stationWorld || 0));
    WORLDS.forEach((wObj, idx) => {
      const tw = 152;
      const tx = cx + 124 + idx * (tw + 10);
      const active = wIdx === idx;
      this._tb(ctx, tx, cy + 14, tw, 38, {
        fill: active ? wObj.color : SLATE,
        radius: 13, shadow: 3,
      });
      _tx(ctx, trWorldName(idx, wObj.name), tx + tw / 2, cy + 38, active ? WHITE : INK, F(12.5), _AC);
      this._ab('station_world_tab', tx, cy + 14, tw, 38, { worldIdx: idx });
    });

    const [startIdx, endIdx] = WORLDS[wIdx].range;
    const cols = 3; const gap = 14;
    const cardW = _fl((cw - 56 - gap * 2) / cols);
    const cardH = 148;
    for (let k = 0; k < endIdx - startIdx; k++) {
      const i = startIdx + k;
      const lv = LEVELS[i];
      if (!lv) continue;
      const col = k % cols; const row = _fl(k / cols);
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
      _tx(ctx, trStationTitle(lv) || sInfo.title, x + 12, y + 48, unlocked ? INK : _C11, F(13), _AL);

      // Hazard / Biome rule line
      _tx(ctx,trStationHazard(lv.id,sInfo.hazard),x + 12, y + 66,unlocked ? _C11 : MUTED,`800 10px ${FONT}`);

      // New crew unlock portrait + label (or Boss / Low-G highlight tag)
      if (lv.newType && PASSENGER_META[lv.newType]) {
        const nm = PASSENGER_META[lv.newType];
        drawPortrait(ctx, lv.newType, x + cardW - 28, y + 44, 0.66);
        _tx(ctx, L(`+ UNLOCKS ${nm.name.toUpperCase()}`, `+ 解锁 ${trRole(lv.newType)}`), x + 12, y + 88, nm.accent || INK, F(9.5,1), _AL);
      } else if (lv.lowGravity) {
        _tx(ctx, L('⚡ LOW GRAVITY ZONE', '⚡ 低重力漂浮区'), x + 12, y + 88, '#7C3AED', F(9.5,1), _AL);
      } else if (lv.index === 12 || lv.index === 18) {
        _tx(ctx, L('★ WORLD BOSS STATION', '★ 世界首领站'), x + 12, y + 88, '#DC2626', F(9.5,1), _AL);
      } else {
        _fs(ctx,_C18);
        _fn(ctx,F(9.5,1)); _ta(ctx,_AL);
        _ft(ctx,
          lv.index === 1 ? L('STARTER ROUTE', '新手发车站') : L('EXPRESS ROUTE', '高速特快线'),
          x + 12, y + 88
        );
      }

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
        _ft(ctx,
          L(
            `${lv.maxWeight} BUDGET · ${rank ? `BEST ${rank}` : `GOAL ★${lv.targets[0]}`}`,
            `${lv.maxWeight} 预算 · ${rank ? `最佳 ${rank}` : `达标 ★${lv.targets[0]}`}`
          ),
          x + cardW / 2, y + cardH - 19
        );
        this._ab('pick_level', x, y, cardW, cardH, { idx: i });
      } else {
        _bx(ctx, x + 10, y + cardH - 36, cardW - 20, 26, 9, _C16, _C21, 1.4);
        drawIcon(ctx, 'lock', x + 22, y + cardH - 23, 12, '#0369A1');
        _tx(ctx, L('▶ AD TRY NOW', '▶ 观看试玩'), x + 36, y + cardH - 19, '#0369A1', F(10.5), _AL);
        this._ab('ad_try_level', x, y, cardW, cardH, { idx: i });
      }
    }

    // Bottom Dual High-Retention Modes: DAILY EXPRESS (+100 TIX + GOLD PACK) & ENDLESS MODE!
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
        : L('+60 TIX + GOLD PACK!', '+60 车票 + 黄金卡包！'),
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
  drawGarageModal(ctx, progress, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 690; const ch = 504;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2 - 14;
    this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, radius: 28, shadow: 8 });

    // Tickets balance + Voluntary Rewarded +35 TIX Pill
    this._tc(ctx, cx + 24, cy + 16, 122, 40, { fill: _C23, radius: 20, shadow: 3 });
    drawIcon(ctx, 'ticket', cx + 44, cy + 36, 16, _C19);
    _tx(ctx, `${progress.data.tickets} ${L('TIX', '票')}`, cx + 59, cy + 42, INK, F(16,1), _AL);

    const adClaimsLeft = typeof progress.getRemainingGarageAdClaims === 'function' ? progress.getRemainingGarageAdClaims() : 0;
    if (adClaimsLeft > 0) {
      this._tb(ctx, cx + 154, cy + 18, 108, 36, { fill: _C3, radius: 14, shadow: 3 });
      drawIcon(ctx, 'videoAd', cx + 170, cy + 36, 12, WHITE);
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
      this._tb(ctx, tx, cy + 16, 108, 40, { fill: active ? _C2 : SLATE, radius: 14, shadow: 3 });
      _tx(ctx, label, tx + 54, cy + 42, active ? WHITE : INK, F(14.5), _AC);
      if (id === 'chars' && cardUpReady) {
        _fs(ctx,_C3); _ss(ctx,WHITE); _lw(ctx,2);
        _bp(ctx); _ar(ctx,tx + 98, cy + 20, 6.5, 0, _PI * 2); _f0(ctx); _s0(ctx);
      }
      this._ab('garage_tab', tx, cy + 16, 108, 40, { tab: id });
    });

    const bodyY = cy + 70;
    if (this.garageTab === 'train') {
      // 2-Axis Train Progression: Choice A = STRETCH CURRENT CAR (cheaper, lengthens roof +1 Budget!) vs Choice B = EVOLVE NEXT CLASS!
      const curT = progress.getTrainTier();
      const nextT = progress.getNextTrainTier();
      const maxUnlocked = progress.getMaxTrainTierIdx();
      const sLv = progress.getTrainStretchLv(curT.tier);
      const sCost = progress.getStretchCost(curT.tier);
      const curLen = (curT.halfW + sLv * (curT.stretchHalfW || 18)) * 2;
      const nextLen = (curT.halfW + _mn(2, sLv + 1) * (curT.stretchHalfW || 18)) * 2;
      const halfCardW = _fl((cw - 68) / 2);

      // Card A (Left): STRETCH CURRENT CAR (Standard -> Long -> XL)
      const ax = cx + 28;
      this._tc(ctx, ax, bodyY, halfCardW, 120, { fill: '#ECFDF5', border: '#10B981', radius: 18, shadow: 4 });
      _fs(ctx,'#065F46'); _fn(ctx,F(11,1)); _ta(ctx,_AL);
      const lenPrefix = sLv === 2 ? L('XL ', '超长 ') : sLv === 1 ? L('LONG ', '加长 ') : '';
      _ft(ctx,`${L('CURRENT:', '当前:')} ${lenPrefix}${trTierName(curT)}`, ax + 14, bodyY + 21);
      _tx(ctx, sLv < 2 ? L('↔ STRETCH CAR LENGTH', '↔ 加长本节车厢') : L('↔ MAX LENGTH (XL!)', '↔ 车厢长度已满 (XL!)'), ax + 14, bodyY + 42, INK, F(15));
      _fs(ctx,'#047857'); _fn(ctx,`800 11px ${MONO}`);
      const stretchW = curT.stretchWeight || 1;
      _ft(ctx,
        sLv < 2
          ? L(`LEN ${curLen}→${nextLen}px · +${stretchW}B`, `车长 ${curLen}→${nextLen}px · +${stretchW}预算`)
          : L(`LEN ${curLen}px · +${sLv * stretchW}B`, `车长 ${curLen}px · +${sLv * stretchW}预算`),
        ax + 14, bodyY + 58
      );
      if (curT.powerEn) {
        _tx(ctx, `⚡ ${isZh() ? curT.powerZh : curT.powerEn}`, ax + 14, bodyY + 108, '#065F46', F(9.5, 1), _AL);
      }
      // 3 Length pips (STD / LONG / XL)
      const lenTags = isZh() ? ['标准', '加长', '超长'] : ['STD', 'LONG', 'XL'];
      for (let p = 0; p < 3; p++) {
        _bx(ctx, ax + 14 + p * 54, bodyY + 72, 48, 20, 6, p <= sLv ? '#10B981' : _C9, INK, 1.5);
        _tx(ctx, lenTags[p], ax + 38 + p * 54, bodyY + 85.5, p <= sLv ? WHITE : _C11, F(9.5,1), _AC);
      }
      const canSt = sCost !== null && progress.data.tickets >= sCost;
      const stBtnX = ax + halfCardW - 96;
      this._tb(ctx, stBtnX, bodyY + 56, 84, 52, {
        fill: sCost === null ? _C9 : (canSt ? _C3 : _C7),
        radius: 14, shadow: 4,
      });
      _tx(ctx, sCost === null ? L('MAX XL', '已满级') : L('STRETCH', '加长'), stBtnX + 42, bodyY + 77, sCost === null ? _C11 : (canSt ? WHITE : MUTED), F(12), _AC);
      if (sCost !== null) {
        _fn(ctx,F(12.5,1));
        _ft(ctx,`${sCost} ${L('TIX', '票')}`, stBtnX + 42, bodyY + 95);
      }
      this._ab('buy_train_stretch', stBtnX, bodyY + 56, 84, 52, { disabled: sCost === null });

      // Card B (Right): EVOLVE TO NEXT TRAIN CLASS + ▶ TEST DRIVE (1 RUN) Rewarded Ad Hook!
      const bx2 = ax + halfCardW + 12;
      this._tc(ctx, bx2, bodyY, halfCardW, 120, { fill: _C23, border: _C5, radius: 18, shadow: 4 });
      _fs(ctx,_C20); _fn(ctx,F(11,1)); _ta(ctx,_AL);
      _ft(ctx,
        nextT ? L(`NEXT CLASS (TIER ${nextT.tier + 1}/5)`, `下一车型 (第 ${nextT.tier + 1}/5 阶)`) : L('ALL 5 CLASSES UNLOCKED!', '全 5 阶车型已解锁！'),
        bx2 + 14, bodyY + 21
      );
      _tx(ctx, nextT ? `★ ${trTierName(nextT)}` : `★ ${trTierName(curT)} (${L('MAX!', '满级!')})`, bx2 + 14, bodyY + 41, INK, F(15));
      const pwrTxt = (nextT || curT).powerEn ? `⚡ ${isZh() ? (nextT || curT).powerZh : (nextT || curT).powerEn}` : (nextT ? trTierDesc(nextT) : trTierDesc(curT));
      _tx(ctx, pwrTxt, bx2 + 14, bodyY + 57, _C20, F(10, 1));
      _fs(ctx,_C22); _fn(ctx,F(10,1));
      const showT = nextT || curT;
      const slotTag = nextT && (nextT.deckSlots || 4) > (curT.deckSlots || 4)
        ? L(` · ${nextT.deckSlots} SLOTS!`, ` · 解锁${nextT.deckSlots}卡槽!`)
        : '';
      _ft(ctx,
        L(
          `${showT.halfW * 2}px · +${showT.coinBonus ?? showT.weightBonus} BUDGET${slotTag}`,
          `${showT.halfW * 2}px · +${showT.coinBonus ?? showT.weightBonus}预算${slotTag}`
        ),
        bx2 + 14, bodyY + 73
      );
      if (nextT) {
        // Voluntary ▶ TEST DRIVE (1 RUN) button on bottom-left of Card B!
        this._tb(ctx, bx2 + 12, bodyY + 80, 124, 30, { fill: _C2, radius: 10, shadow: 3 });
        drawIcon(ctx, 'videoAd', bx2 + 26, bodyY + 95, 10, WHITE);
        _tx(ctx, L('TEST DRIVE (1×)', '试驾 1 局 (广告)'), bx2 + 37, bodyY + 99, WHITE, F(10), _AL);
        this._ab('ad_test_drive', bx2 + 12, bodyY + 80, 124, 30);
      }
      const canEvolve = Boolean(nextT && progress.data.tickets >= nextT.cost);
      const evBtnX = bx2 + halfCardW - 96;
      this._tb(ctx, evBtnX, bodyY + 58, 84, 52, {
        fill: !nextT ? _C9 : (canEvolve ? _C5 : _C7),
        radius: 14, shadow: 4,
      });
      _tx(ctx, !nextT ? L('MAXED', '已满阶') : L('UNLOCK', '解锁'), evBtnX + 42, bodyY + 79, !nextT ? _C11 : (canEvolve ? INK : MUTED), F(12), _AC);
      if (nextT) {
        _fn(ctx,F(12.5,1));
        _ft(ctx,`${nextT.cost} ${L('TIX', '票')}`, evBtnX + 42, bodyY + 97);
      }
      this._ab('buy_train_tier', evBtnX, bodyY + 58, 84, 52, { disabled: !nextT });

      // 5-Class Fleet Selector Strip (Click any unlocked train class to equip/compare!)
      const stripY = bodyY + 128;
      const chipGap = 8;
      const chipW = _fl((cw - 56 - chipGap * 4) / 5);
      for (let t = 0; t < TRAIN_TIERS.length; t++) {
        const td = TRAIN_TIERS[t];
        const unlocked = t <= maxUnlocked;
        const equipped = t === curT.tier;
        const chX = cx + 28 + t * (chipW + chipGap);
        this._tb(ctx, chX, stripY, chipW, 34, {
          fill: equipped ? _C2 : (unlocked ? WHITE : _C7),
          radius: 10, shadow: 2,
        });
        _fs(ctx,equipped ? WHITE : (unlocked ? INK : MUTED));
        _fn(ctx,F(10)); _ta(ctx,_AC);
        const shortName = trTierShort(t, ['WOOD', 'STEAM', 'METRO', 'BULLET', 'MAGLEV'][t]);
        _ft(ctx,unlocked ? shortName : `🔒 ${shortName}`, chX + chipW / 2, stripY + 21);
        if (unlocked && !equipped) {
          this._ab('select_train_tier', chX, stripY, chipW, 34, { tier: t });
        }
      }

      // 3 Compact Fine-Tuning Upgrades below Fleet Strip
      UPGRADES.forEach((up, i) => {
        const y = bodyY + 172 + i * 82;
        const lv = progress.data.upgrades[up.id] || 0;
        const maxed = lv >= up.maxLv;
        const cost = maxed ? 0 : up.costs[lv];
        const afford = progress.data.tickets >= cost;
        const info = UPGRADE_LABELS[up.id] || { title: up.name, sub: up.perLvText, fmt: (n) => `LV ${n}` };
        const upTr = trUpgrade(up, info.title, info.sub);
        const curStat = info.fmt(lv, isZh());
        const nextStat = info.fmt(lv + 1, isZh());

        this._tc(ctx, cx + 28, y, cw - 56, 74, { fill: SLATE, radius: 16, shadow: 3 });
        _tx(ctx, `${upTr.title}  (LV ${lv}/${up.maxLv})`, cx + 44, y + 23, INK, F(14.5), _AL);

        _fs(ctx,_C11); _fn(ctx,`800 11px ${FONT}`);
        const statProg = maxed
          ? L(`${upTr.sub}  ·  MAXED (${curStat})`, `${upTr.sub}  ·  已满级 (${curStat})`)
          : L(`${upTr.sub}  ·  NOW ${curStat} → NEXT ${nextStat}`, `${upTr.sub}  ·  当前 ${curStat} → 下级 ${nextStat}`);
        _ft(ctx,statProg, cx + 44, y + 40);

        for (let p = 0; p < up.maxLv; p++) {
          _bx(ctx, cx + 44 + p * 48, y + 49, 38, 15, 5, p < lv ? _C3 : _C9, INK, 1.5);
        }

        const bx = cx + cw - 156;
        this._tb(ctx, bx, y + 12, 114, 50, {
          fill: maxed ? _C9 : (afford ? _C3 : _C7),
          radius: 14, shadow: 4,
        });
        _tx(ctx, maxed ? L('MAXED', '已满级') : L('UPGRADE', '升级'), bx + 57, y + 32, maxed ? _C11 : (afford ? WHITE : MUTED), F(12.5), _AC);
        if (!maxed) {
          _fn(ctx,F(12.5,1));
          _ft(ctx,`${cost} ${L('TIX', '票')}`, bx + 57, y + 49);
        }
        this._ab('buy_upgrade', bx, y + 12, 114, 50, { upgradeId: up.id, disabled: maxed });
      });
    } else if (this.garageTab === 'chars') {
      // === SLAY-THE-SPIRE STYLE 8-CARD ACTIVE DECK BUILDER & COLLECTION ===
      const deckIds = (progress.data && progress.data.activeDeck) || [];
      const deckN = deckIds.length;
      const deckCap = typeof progress.getDeckCapacity === 'function' ? progress.getDeckCapacity() : DECK_MAX;
      const ownedCount = Object.keys((progress.data && progress.data.ownedSquadCards) || {}).length;
      const packLeft = typeof progress.getRemainingFreePackClaims === 'function' ? progress.getRemainingFreePackClaims() : 0;

      this._tc(ctx, cx + 28, bodyY, cw - 56, 44, { fill: _C26, border: '#6366F1', radius: 14, shadow: 3 });
      _fs(ctx,INK); _fn(ctx,F(12.5)); _ta(ctx,_AL);
      _ft(ctx,
        L(`LOADOUT: ${deckN}/${deckCap}  ·  OWNED ${ownedCount}/${SQUAD_CARD_LIST.length}`, `出战卡组: ${deckN}/${deckCap}  ·  已收集 ${ownedCount}/${SQUAD_CARD_LIST.length}`),
        cx + 44, bodyY + 19
      );
      _fs(ctx,'#4F46E5'); _fn(ctx,`800 10px ${MONO}`);
      _ft(ctx,
        deckCap < DECK_MAX
          ? L(`EVOLVE TRAIN TO UNLOCK ${deckCap + 1} SLOTS · EARN FARE PER SURVIVOR!`, `进化列车解锁第 ${deckCap + 1} 出战槽 · 按到站角色结算车费！`)
          : L('BUY CARDS & STAR UP WITH TIX · EARN FARE PER SURVIVOR!', '车票直购新卡与升星 · 按到站角色结算车费！'),
        cx + 44, bodyY + 35
      );

      const fpW = 148; const fpX = cx + cw - 36 - fpW;
      this._tb(ctx, fpX, bodyY + 5, fpW, 34, {
        fill: packLeft > 0 ? _C5 : _C9,
        radius: 11, shadow: 3,
      });
      if (packLeft > 0) drawIcon(ctx, 'videoAd', fpX + 16, bodyY + 22, 11, INK);
      _fs(ctx,packLeft > 0 ? INK : _C10);
      _fn(ctx,F(10.5)); _ta(ctx,_AC);
      _ft(ctx,
        packLeft > 0 ? L(`FREE PACK (${packLeft})`, `免费开包 (${packLeft})`) : L('PACK LIMIT', '次数已满'),
        fpX + fpW / 2 + (packLeft > 0 ? 8 : 0), bodyY + 26
      );
      this._ab('ad_free_pack', fpX, bodyY + 5, fpW, 34, { disabled: packLeft <= 0 });

      const cols = 4; const gap = 10;
      const cardW = _fl((cw - 56 - gap * (cols - 1)) / cols);
      const cardH = 114;
      const gridY = bodyY + 52;
      SQUAD_CARD_LIST.forEach((card, i) => {
        const st = progress.getSquadCardState(card.id);
        const rm = RARITY_META[card.rarity] || RARITY_META.common;
        const col = i % cols; const row = _fl(i / cols);
        const x = cx + 28 + col * (cardW + gap);
        const y = gridY + row * (cardH + gap);
        const splitUpgrade = Boolean(st.owned && !st.maxed);

        _sv(ctx);
        if (!st.owned && !st.worldUnlocked) _ga(ctx,0.65);
        const cardGrad = _lg(ctx,x, y, x, y + cardH);
        _ac(cardGrad,0, st.owned ? rm.bg : (st.worldUnlocked ? '#FFFBEB' : _C24));
        _ac(cardGrad,1, st.owned ? (rm.bg2 || WHITE) : (st.worldUnlocked ? _C15 : _C7));
        this._tc(ctx, x, y, cardW, cardH, {
          fill: cardGrad,
          border: st.lv >= 5 ? _C5 : (st.lv >= 4 ? _C8 : (st.lv >= 3 ? _C1 : (st.inDeck ? _C3 : (st.canBuy ? _C5 : (st.owned ? rm.border : _C13))))),
          radius: 14, shadow: 3,
        });

        // Top-left Level / Shard Discount Progress / Rarity + Top-right Weight
        const lvPillCol = !st.owned ? (st.worldUnlocked ? _C19 : _C10) : (st.lv >= 5 ? _C5 : (st.lv >= 4 ? _C8 : (st.lv >= 3 ? _C19 : (st.lv >= 2 ? _C21 : rm.border))));
        _bx(ctx, x + 7, y + 6, 66, 15, 5, lvPillCol);
        _fs(ctx,WHITE); _fn(ctx,F(8.5,1)); _ta(ctx,_AC);
        const rShort = isZh() ? trRarity(card.rarity, rm.label) : (card.rarity === 'legendary' ? 'LEGEND' : rm.label);
        const lvCopyLabel = !st.owned
          ? rShort
          : (st.maxed ? L('★5 MAX', '★5 满') : `★${st.lv} · ${st.copies}/${st.needCopies}`);
        _ft(ctx,lvCopyLabel, x + 40, y + 16.5);

        const uCost = card.cost ?? PASSENGER_META[card.typeId]?.cost ?? 1;
        _bx(ctx, x + cardW - 35, y + 6, 28, 15, 5, INK);
        drawCoinGlyph(ctx, x + cardW - 26.5, y + 13.5, 4.1);
        _tx(ctx, String(uCost), x + cardW - 19, y + 16.5, _C4, F(9,1), _AL);
        _ta(ctx,_AC);

        // Single Portrait + Card Name + Star Power / Next-Star Upgrade Preview!
        drawPortrait(ctx, card.typeId, x + cardW / 2, y + 35, 0.72);
        _tx(ctx, trCardName(card).toUpperCase(), x + cardW / 2, y + 63, INK, F(10.5), _AC);
        const starStat = st.owned && st.lv >= 2
          ? L(`+${st.powerPct}% PWR · +${st.fare}T`, `力+${st.powerPct}% · 票+${st.fare}`)
          : `${trCardBadge(card)} · +${st.fare}${L('T','票')}`;
        _tx(ctx, starStat, x + cardW / 2, y + 74, (st.owned && st.lv >= 2) ? _C22 : (st.owned ? _C12 : MUTED), `900 8px ${MONO}`);
        if (st.owned && !st.maxed && st.nextPerkEn) {
          _tx(ctx, L(`NEXT: ${st.nextPerkEn}`, `升星: ${st.nextPerkZh}`), x + cardW / 2, y + 83.5, '#4F46E5', `800 7.2px ${MONO}`);
        }

        if (!st.owned) {
          const wMin = st.worldMin || 1;
          const lockTxt = wMin >= 3 ? L('🔒 W3 (#13+)', '🔒 三区 #13+') : L('🔒 W2 (#7+)', '🔒 二区 #7+');
          const stripFill = !st.worldUnlocked ? _C9 : (st.canBuy ? _C3 : _C15);
          rrect(ctx, x + 7, y + cardH - 25, cardW - 14, 19, 6);
          _fi(ctx,stripFill);
          if (st.worldUnlocked) {
            _st(ctx,st.canBuy ? _C18 : _C19,1.4);
          }
          _fs(ctx,!st.worldUnlocked ? _C11 : (st.canBuy ? WHITE : _C20));
          _fn(ctx,F(9)); _ta(ctx,_AC);
          const btnTxt = !st.worldUnlocked ? lockTxt : L(`BUY · ${st.buyPrice}T`, `购买 · ${st.buyPrice}票`);
          _ft(ctx,btnTxt, x + cardW / 2, y + cardH - 12);
          _r(ctx);
          this._ab('buy_squad_card', x, y, cardW, cardH, { cardId: card.id, disabled: !st.worldUnlocked });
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
          _tx(ctx, L(`▲★${st.lv + 1} ${st.effectiveTicketCost}T`, `▲★${st.lv + 1} ${st.effectiveTicketCost}票`), upX + upW / 2, y + cardH - 12, st.canUpgrade ? INK : _C10, F(8.3,1), _AC);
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
        _bx(ctx, cx + 44, y + 14, 66, 38, 9, sk.bodyTop);
        _fs(ctx,sk.stripe);
        _fr(ctx,cx + 44, y + 28, 66, 8);
        _ss(ctx,INK); _lw(ctx,2.2);
        rrect(ctx, cx + 44, y + 14, 66, 38, 9); _s0(ctx);

        _tx(ctx, trSkinName(sk), cx + 124, y + 29, INK, F(15), _AL);
        _fs(ctx,_C11); _fn(ctx,`800 11px ${FONT}`);
        const skDesc = trSkinDesc(sk) || L('Unlocked paint finish', '专属车身涂装');
        const subLine = owned
          ? skDesc
          : L(`${skDesc} · Free at ${sk.unlockTotal} delivered`, `${skDesc} · 累计护送 ${sk.unlockTotal} 人免费`);
        _ft(ctx,subLine, cx + 124, y + 48);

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
          _tx(ctx, `${sk.ticketCost} ${L('TIX', '票')}`, bx + 52, y + 38, INK, F(13.5,1));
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
    if (!perkRerolled) drawIcon(ctx, 'videoAd', rrX + 26, rrY + 21, 13, WHITE);
    _fs(ctx,perkRerolled ? _C10 : WHITE);
    _fn(ctx,F(13.5)); _ta(ctx,_AC);
    _ft(ctx,
      perkRerolled ? L('REROLLED THIS WAVE', '本波已刷新') : L('↻ REROLL 3 (AD)', '↻ 广告重随 3 选 1'),
      rrX + rrW / 2 + (perkRerolled ? 0 : 10), rrY + 26
    );
    this._ab('ad_reroll_perks', rrX, rrY, rrW, 42, { disabled: perkRerolled });
  }

  /** Arcade 3-Card Booster Pack Opening Ceremony (Sequential Flip + Rarity Glow + 2× AD!) */
  drawPackModal(ctx, world, packState, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const isGold = packState.packType === 'gold';
    const t = packState.t || 0;
    const cw = 680; const ch = 446;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;

    // Rotating golden starburst rays behind the Pack Modal!
    _sv(ctx);
    _tr(ctx,VW / 2, VH / 2);
    _rt(ctx,(world.time || 0) * 0.45);
    _fs(ctx,isGold ? 'rgba(250, 204, 21, 0.16)' : 'rgba(56, 189, 248, 0.14)');
    for (let r = 0; r < 12; r++) {
      _rt(ctx,_PI / 6);
      _bp(ctx); _mt(ctx,0, 0); _lt(ctx,-28, -420); _lt(ctx,28, -420); _cp(ctx); _f0(ctx);
    }
    _r(ctx);

    this._tc(ctx, cx, cy, cw, ch, {
      fill: WHITE,
      border: isGold ? _C5 : _C21,
      radius: 28, shadow: 8,
    });

    // Header Ribbon
    _bx(ctx, cx + 12, cy + 12, cw - 24, 54, 18, isGold ? _C5 : _C2, INK, 2.6);
    _fs(ctx,isGold ? INK : WHITE);
    _fn(ctx,F(24)); _ta(ctx,_AC);
    _ft(ctx,
      isGold ? L('★  GOLD EXPRESS PACK!  ★', '★  黄金特快卡包！  ★') : L('★  COMMUTER CREW PACK!  ★', '★  通勤小队卡包！  ★'),
      cx + cw / 2, cy + 47
    );

    // 3 Collectible Cards Flipping Sequentially!
    const drops = packState.drops || [];
    const gap = 16;
    const cardW = _fl((cw - 56 - gap * 2) / 3);
    const cardH = 264;
    const rowY = cy + 84;
    for (let i = 0; i < _mn(3, drops.length); i++) {
      const d = drops[i];
      const card = d.cardId ? SQUAD_CARDS[d.cardId] : null;
      const meta = PASSENGER_META[d.typeId] || PASSENGER_META.thin;
      const rm = d.rarity || RARITY_META[(card || meta).rarity] || RARITY_META.common;
      const px = cx + 28 + i * (cardW + gap);
      const flip = _mx(0, _mn(1, (t - i * 0.22) / 0.30));
      const scaleX = _mx(0.06, _ab(_cs(flip * _PI)));
      const revealed = flip >= 0.5;

      _sv(ctx);
      _tr(ctx,px + cardW / 2, rowY + cardH / 2);
      _sc(ctx,scaleX, 1);
      _tr(ctx,-(px + cardW / 2), -(rowY + cardH / 2));

      if (!revealed) {
        // Card Back
        this._tc(ctx, px, rowY, cardW, cardH, { fill: '#1E293B', border: _C1, radius: 20, shadow: 5 });
        _tx(ctx, '?', px + cardW / 2, rowY + cardH / 2 + 18, _C1, F(54), _AC);
      } else {
        // Revealed Collectible Rarity Card with rich gradient & rarity glow!
        if (rm.glow) {
          _bx(ctx, px - 5, rowY - 5, cardW + 10, cardH + 10, 24, rm.glow);
        }
        const pGrad = _lg(ctx,px, rowY, px, rowY + cardH);
        _ac(pGrad,0, rm.bg);
        _ac(pGrad,1, rm.bg2 || rm.bg);
        this._tc(ctx, px, rowY, cardW, cardH, { fill: pGrad, border: rm.border, radius: 20, shadow: 5 });
        if (rm.id !== 'common') {
          _sv(ctx);
          rrect(ctx, px + 2, rowY + 2, cardW - 4, cardH - 4, 18); _cl(ctx);
          const swp = (((world.time || 0) * 110 + i * 50) % (cardW + 110)) - 50;
          _fs(ctx,rm.id === 'legendary' ? 'rgba(255,255,255,0.45)' : _X5);
          _bp(ctx);
          _mt(ctx,px + swp, rowY); _lt(ctx,px + swp + 26, rowY);
          _lt(ctx,px + swp - 24, rowY + cardH); _lt(ctx,px + swp - 50, rowY + cardH);
          _cp(ctx); _f0(ctx);
          _r(ctx);
        }
        _bx(ctx, px + 10, rowY + 10, cardW - 20, 24, 9, rm.border);
        _tx(ctx, trRarity(rm.id, rm.label), px + cardW / 2, rowY + 26, WHITE, F(11,1), _AC);

        drawPortrait(ctx, card ? card.typeId : d.typeId, px + cardW / 2, rowY + 98, 1.2);

        _tx(ctx, (card ? trCardName(card) : trRole(d.typeId)).toUpperCase(), px + cardW / 2, rowY + 156, INK, F(16));

        const cCost = (card && card.cost) ?? PASSENGER_META[d.typeId]?.cost ?? 1;
        _bx(ctx, px + 22, rowY + 168, cardW - 44, 28, 11, INK, rm.color, 2);
        _tx(ctx, card ? L(`${cCost}B · ${trCardBadge(card)}`, `${cCost}预 · ${trCardBadge(card)}`) : L(`+${d.count} CARDS`, `+${d.count} 张卡`), px + cardW / 2, rowY + 186, _C4, F(12,1));

        // Status pill (NEW CARD! / ★X UP! / +X COPY)
        const bx = px + 16; const by = rowY + 210; const bw = cardW - 32; const bh = 30;
        _bx(ctx, bx, by, bw, bh, 10, d.isNew || d.leveledUp ? _C3 : _C2, INK, 1.8);
        _fs(ctx,WHITE); _fn(ctx,F(11,1));
        const stTxt = d.isNew
          ? L('★ NEW SQUAD CARD!', '★ 新小队卡牌！')
          : (d.leveledUp ? L(`★${d.lv} LEVEL UP!`, `★${d.lv} 升星成功！`) : `+${d.count} (${d.copies || 0}/${d.needCopies || 2} ★${d.lv || 1})`);
        _ft(ctx,stTxt, bx + bw / 2, by + 19.5);
      }
      _r(ctx);
    }

    // Bottom Actions: 2× CARDS (AD) + COLLECT!
    const btnY = cy + ch - 76;
    const doubled = Boolean(packState.doubled);
    const adW = 240; const colW = 220;
    const totalW = adW + 18 + colW;
    const startX = cx + (cw - totalW) / 2;

    this._tb(ctx, startX, btnY, adW, 54, {
      fill: doubled ? _C9 : _C8,
      radius: 16, shadow: 4,
    });
    if (!doubled) drawIcon(ctx, 'videoAd', startX + 26, btnY + 27, 15, WHITE);
    _tx(ctx, doubled ? L('✓ 2× CARDS CLAIMED', '✓ 双倍卡已领') : L('2× CARDS (AD)', '双倍卡牌 (广告)'), startX + adW / 2 + (doubled ? 0 : 10), btnY + 32, doubled ? _C11 : WHITE, F(15), _AC);
    this._ab('ad_double_pack', startX, btnY, adW, 54, { disabled: doubled });

    this._tb(ctx, startX + adW + 18, btnY, colW, 54, { fill: _C3, radius: 16, shadow: 4 });
    _tx(ctx, L('COLLECT! ▶', '全部收下 ▶'), startX + adW + 18 + colW / 2, btnY + 34, WHITE, F(19));
    this._ab('close_pack', startX + adW + 18, btnY, colW, 54);
  }

  drawPauseModal(ctx, muted, bgmMuted, leftV, rightV) {
    this.drawBackdrop(ctx, leftV, rightV);
    const cw = 320; const ch = 354;
    const cx = (VW - cw) / 2; const cy = (VH - ch) / 2;
    this._tc(ctx, cx, cy, cw, ch, { fill: WHITE, radius: 26, shadow: 7 });
    _tx(ctx, L('PAUSED', '游戏暂停'), cx + cw / 2, cy + 44, INK, F(24), _AC);

    this._tb(ctx, cx + 32, cy + 64, cw - 64, 52, { fill: _C3, radius: 16, shadow: 4 });
    _tx(ctx, L('▶  RESUME', '▶  继续游戏'), cx + cw / 2, cy + 97, WHITE, F(19));
    this._ab('close_modal', cx + 32, cy + 64, cw - 64, 52);

    const halfW = _fl((cw - 64 - 10) / 2);
    this._tb(ctx, cx + 32, cy + 128, halfW, 46, { fill: bgmMuted ? _C7 : _C15, radius: 14, shadow: 3 });
    _tx(ctx, bgmMuted ? L('♪ BGM OFF', '♪ 音乐关') : L('♪ BGM ON', '♪ 音乐开'), cx + 32 + halfW / 2, cy + 156, INK, F(13));
    this._ab('toggle_bgm', cx + 32, cy + 128, halfW, 46);

    const sx = cx + 32 + halfW + 10;
    this._tb(ctx, sx, cy + 128, halfW, 46, { fill: muted ? _C7 : _C16, radius: 14, shadow: 3 });
    drawIcon(ctx, muted ? 'mute' : 'sound', sx + 22, cy + 151, 14, INK);
    _tx(ctx, muted ? L('SFX OFF', '音效关') : L('SFX ON', '音效开'), sx + halfW / 2 + 8, cy + 156, INK, F(13));
    this._ab('mute', sx, cy + 128, halfW, 46);

    this._tb(ctx, cx + 32, cy + 188, cw - 64, 46, { fill: SLATE, radius: 14, shadow: 3 });
    _tx(ctx, L('↻  RESTART [R]', '↻  重新本关 [R]'), cx + cw / 2, cy + 216, INK, F(15));
    this._ab('reset', cx + 32, cy + 188, cw - 64, 46);

    this._tb(ctx, cx + 32, cy + 246, cw - 64, 42, { fill: _C26, radius: 14, shadow: 3 });
    _tx(ctx, L('⚡ COMBO BOOK', '⚡ 羁绊图鉴'), cx + cw / 2, cy + 272, '#4338CA', F(13.5));
    this._ab('open_synergies', cx + 32, cy + 246, cw - 64, 42);

    this._tb(ctx, cx + 32, cy + 298, cw - 64, 40, { fill: _C15, radius: 13, shadow: 3 });
    _tx(ctx, L('🌐 LANGUAGE: EN', '🌐 当前语言: 简体中文'), cx + cw / 2, cy + 323, INK, F(13));
    this._ab('toggle_lang', cx + 32, cy + 298, cw - 64, 40);
  }
}
