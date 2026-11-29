// 纯 Canvas2D 主舞台渲染（抖音小游戏 V4 卡通厚涂明快画风版，零 DOM 依赖）：
// - 4 套明快插画时段色板（清晨晴空 / 午后蓝天 / 晚高峰橘霞 / 深夜春运霓虹），彻底告别沉闷黑灰后台感
// - 0 黑边宽屏延伸：蓬松白云、圆润双层丘陵、城市剪影、悬垂接触网电线、暖色站台砖石直铺底边
// - 5 套纯 Canvas 火车涂装 + 金属高光/铆钉/窗户反光 + 车头超载冒汗与急刹瞪眼表情
// - 导出 drawPortrait() 供底部立体角色卡绘制真实迷你头像
// - 短视频爆点导演：撞洞 1.18x 动态镜头特写 + 夸张厚描边大字吐槽横幅

import { TRAIN, layerPoints, TRAIN_ANCHORS, TYPE_MAP, DOOR_BAR_XS, PLATFORM_FLOOR, legLength } from './physics.js';
import { COIN_TYPES } from './coins.js';
import { BRIDGE_DEPTH } from './bridge_run.js';
import { TRAIN_SKINS } from './levels.js';
import { L, trTag, trStationTitle, trTierName, trSynName } from './i18n.js';
import { armReach, cheerOffset, GripPoses, shoulderSpan } from './grip_pose.js';
const _X0='rgba(255, 255, 255, 0.88)',_X1='rgba(250, 204, 21, 0.45)',_X2='rgba(254, 240, 138, 0.22)',_X3='rgba(30, 41, 59, 0.45)',_X4='rgba(255,255,255,0.22)';
const _T0='thin',_T1='fat',_T2='tall',_T3='vip';
const _S0='running',_S1='loading',_S2='waystation',_S4='acrobat',_S5='auntie';
const _AC='center',_AL='left',_AR='right',_RD='round';
const _C0='#0F172A',_C1='#FFFFFF',_C2='#FACC15',_C3='#38BDF8',_C4='#22C55E',_C5='#FEF08A',_C6='#F59E0B',_C7='#EF4444',_C8='#1E293B',_C9='#E2E8F0',_C10='#CBD5E1',_C11='#64748B',_C12='#475569',_C13='#334155',_C14='#94A3B8',_C15='#0EA5E9',_C16='#F97316',_C17='#E0F2FE';
const { max: _mx, min: _mn, abs: _ab, sin: _sn, cos: _cs, PI: _PI, round: _rd, floor: _fl, hypot: _hy, sqrt: _sq } = Math;

export const VW = 1280;
export const VH = 720;
export const ORIGIN_X = 600;
export const GROUND_Y = 532;

const PI2 = _PI * 2;
export const FONT = '"Fredoka","Nunito","Segoe UI Rounded","Arial Rounded MT Bold",system-ui,sans-serif';
export const MONO = '"DIN Alternate","Arial Rounded MT Bold","Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';

/** 兼容旧版 Canvas（部分抖音低版本设备无 roundRect） */
const _H0='#1E293B',_H1='#334155',_H2='#475569',_H3='#64748B',_H4='#94A3B8',_H5='#CBD5E1',_H6='#E2E8F0',_H7='#F8FAFC',_H8='#DC2626',_H9='#FB923C',_H10='#FEF3C7',_H11='#F59E0B',_H12='#15803D';
export function rrect(ctx, x, y, w, h, r = 8) {
  const rad = _mn(r, w / 2, h / 2);
  _bp(ctx);
  _mt(ctx,x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  _cp(ctx);
}

const WINDOW_FACES = Array.from({ length: 24 }, (_, i) => ({
  dx: ((i % 4) - 1.5) * 14 + ((i * 7) % 5 - 2),
  dy: _fl(i / 4) * 5 - 4,
  r: 8 + (i % 3) * 1.5,
  tone: ['#FAD7B8', '#F2C099', '#E6AB81', '#FDE0C6'][i % 4],
  shirt: [_C7, _C3, _C6, _C4, '#A855F7'][i % 5],
}));

// 4 套明快手绘感时段色板，按关卡推进自然切换，兼顾清爽观感与抖音短视频辨识度
const SKY_THEMES = {
  morning: {
    sky: [_C3, '#7DD3FC', '#C7EEFF', _H10],
    sunColor: _C5, sunHalo: 'rgba(254, 240, 138, 0.32)', sunY: 165,
    cloudColor: _X0,
    cityColor: '#8FBCD4',
    hillFar: '#67B8A8', hillNear: '#47A384',
    poleColor: 'rgba(51, 65, 85, 0.42)',
    wireColor: 'rgba(51, 65, 85, 0.28)',
    platformTop: '#F1E7D5', platformBody: '#D8C7AE',
    ballast: '#6E635B', isNight: false,
  },
  noon: {
    sky: ['#0284C7', _C3, '#BAE6FD', _C17],
    sunColor: _C1, sunHalo: 'rgba(255, 255, 255, 0.30)', sunY: 135,
    cloudColor: 'rgba(255, 255, 255, 0.92)',
    cityColor: '#7CB2D1',
    hillFar: '#4CAF93', hillNear: '#2E9370',
    poleColor: 'rgba(30, 41, 59, 0.40)',
    wireColor: 'rgba(30, 41, 59, 0.25)',
    platformTop: '#EFE6D8', platformBody: '#D2C3AC',
    ballast: '#665D56', isNight: false,
  },
  sunset: {
    sky: ['#4338CA', '#C026D3', _C16, '#FDE047'],
    sunColor: _C5, sunHalo: 'rgba(253, 224, 71, 0.34)', sunY: 268,
    cloudColor: 'rgba(255, 228, 200, 0.72)',
    cityColor: '#7E3B7D',
    hillFar: '#5B2E6B', hillNear: '#3E2252',
    poleColor: 'rgba(30, 27, 75, 0.48)',
    wireColor: 'rgba(30, 27, 75, 0.32)',
    platformTop: '#DFC7B2', platformBody: '#BFA089',
    ballast: '#594846', isNight: false,
  },
  canyon: {
    sky: [_C16, _H9, '#FDE68A', _H10],
    sunColor: '#FFFBEB', sunHalo: 'rgba(253, 224, 71, 0.35)', sunY: 165,
    cloudColor: 'rgba(255, 247, 237, 0.84)',
    cityColor: '#C2410C',
    hillFar: '#D97706', hillNear: '#B45309',
    poleColor: 'rgba(67, 20, 7, 0.40)',
    wireColor: 'rgba(67, 20, 7, 0.24)',
    platformTop: '#FDE68A', platformBody: '#D97706',
    ballast: '#78350F', isNight: false,
  },
  snow: {
    sky: [_C3, '#7DD3FC', _C17, _H7],
    sunColor: _C1, sunHalo: 'rgba(255, 255, 255, 0.45)', sunY: 140,
    cloudColor: 'rgba(255, 255, 255, 0.95)',
    cityColor: _C14,
    hillFar: _C10, hillNear: _C9,
    poleColor: 'rgba(30, 41, 59, 0.36)',
    wireColor: 'rgba(30, 41, 59, 0.22)',
    platformTop: '#F1F5F9', platformBody: _C10,
    ballast: _C11, isNight: false, isSnow: true,
  },
  lava: {
    sky: ['#450A0A', '#991B1B', '#EA580C', '#FDBA74'],
    sunColor: _C5, sunHalo: 'rgba(251, 146, 60, 0.42)', sunY: 220,
    cloudColor: 'rgba(254, 215, 170, 0.36)',
    cityColor: '#7C2D12',
    hillFar: '#431407', hillNear: '#290C05',
    poleColor: 'rgba(67, 20, 7, 0.56)',
    wireColor: 'rgba(251, 146, 60, 0.30)',
    platformTop: '#78350F', platformBody: '#451A03',
    ballast: '#3B1806', isNight: true, isLava: true,
  },
  storm: {
    sky: [_C0, _C8, _C13, _C11],
    sunColor: _C9, sunHalo: 'rgba(148, 163, 184, 0.25)', sunY: 160,
    cloudColor: 'rgba(71, 85, 105, 0.72)',
    cityColor: _C8,
    hillFar: _C13, hillNear: _C8,
    poleColor: 'rgba(15, 23, 42, 0.58)',
    wireColor: 'rgba(148, 163, 184, 0.30)',
    platformTop: _C10, platformBody: _C14,
    ballast: _C12, isNight: true, isStorm: true,
  },
  cyber: {
    sky: ['#090D1F', '#1E1B4B', '#4C1D95', '#0E7490'],
    sunColor: '#22D3EE', sunHalo: 'rgba(34, 211, 238, 0.34)', sunY: 160,
    cloudColor: 'rgba(167, 139, 250, 0.22)',
    cityColor: '#1E1B4B',
    hillFar: '#312E81', hillNear: '#1E1B4B',
    poleColor: 'rgba(34, 211, 238, 0.42)',
    wireColor: 'rgba(34, 211, 238, 0.28)',
    platformTop: _C8, platformBody: _C0,
    ballast: '#1E1B4B', isNight: true, isCyber: true,
  },
  night: {
    sky: [_C0, '#1E1B4B', '#3730A3', '#6D28D9'],
    sunColor: '#FEF9C3', sunHalo: 'rgba(254, 249, 195, 0.24)', sunY: 155,
    cloudColor: 'rgba(165, 180, 252, 0.22)',
    cityColor: _C8,
    hillFar: '#1E2647', hillNear: '#171E3A',
    poleColor: 'rgba(15, 23, 42, 0.62)',
    wireColor: 'rgba(148, 163, 184, 0.28)',
    platformTop: '#3B4664', platformBody: '#273047',
    ballast: '#36323A', isNight: true,
  },
};

function getSkyTheme(level) {
  const b = level && level.biome;
  if (b === 'snow') return SKY_THEMES.snow;
  if (b === 'canyon') return SKY_THEMES.canyon;
  if (b === 'sunset') return SKY_THEMES.sunset;
  if (b === 'lava') return SKY_THEMES.lava;
  if (b === 'storm') return SKY_THEMES.storm;
  if (b === 'cyber') return SKY_THEMES.cyber;
  if (b === 'city' || b === 'viaduct') return SKY_THEMES.noon;
  return SKY_THEMES.morning;
}

// 统一角色插画主墨线（暖深炭蓝，6 位乘客全局统一「暖复古粗描边绘本群像风」）
function _ln(c, x1, y1, x2, y2, st, lw) {
  if (st) c.strokeStyle = st;
  if (lw) c.lineWidth = lw;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}
function _el(c, x, y, rx, ry, rot, fill, st, lw) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, PI2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (st) { c.strokeStyle = st; if (lw) c.lineWidth = lw; c.stroke(); }
}
function _fi(c,f){c.fillStyle=f;c.fill();}
function _m2(c,a,b,d,e){c.beginPath();c.moveTo(a,b);c.lineTo(d,e);}
function _cs2(c,x,y,r){c.beginPath();c.arc(x,y,r,0,PI2);c.fill();c.stroke();}
function _bp(c){c.beginPath();}
function _sv(c){c.save();}
function _qc(c,a,b,d,e){c.quadraticCurveTo(a,b,d,e);}
function _s0(c){c.stroke();}
const _rn=Math.random;
function _fn(c,v){c.font=v;}
function _rr(c,x,y,w,h,r){rrect(c,x,y,w,h,r);}
function _stx(c,t,x,y){c.strokeText(t,x,y);}
function _ac(g,o,v){g.addColorStop(o,v);}
function _sr(c,x,y,w,h){c.strokeRect(x,y,w,h);}
function _cl(c){c.clip();}
function _ar(c,x,y,r,a,b){c.arc(x,y,r,a,b);}
function _sc(c,x,y){c.scale(x,y);}
function _f0(c){c.fill();}
function _rt(c,a){c.rotate(a);}
function _ga(c,v){c.globalAlpha=v;}
function _ft(c,t,x,y){c.fillText(t,x,y);}
function _fr(c,x,y,w,h){c.fillRect(x,y,w,h);}
function _ta(c,v){c.textAlign=v;}
function _lc(c,v){c.lineCap=v;}
function _ld(c,v){c.setLineDash(v);}
function _mt2(c,t){return c.measureText(t);}
function _lg(c,a,b,d,e){return c.createLinearGradient(a,b,d,e);}
function _lt(c,x,y){c.lineTo(x,y);}
function _mt(c,x,y){c.moveTo(x,y);}
function _tr(c,x,y){c.translate(x,y);}
function _fs(c,v){c.fillStyle=v;}
function _ss(c,v){c.strokeStyle=v;}
function _lw(c,v){c.lineWidth=v;}
function _r(c){c.restore();}
function _cp(c){c.closePath();}
function _st(c,s,w){c.strokeStyle=s;if(w)c.lineWidth=w;c.stroke();}
function _rf(c,x,y,w,h,f){c.fillStyle=f;c.fillRect(x,y,w,h);}
function _rb(c, x, y, w, h, r, fill, st, lw) {
  rrect(c, x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (st) { c.strokeStyle = st; if (lw) c.lineWidth = lw; c.stroke(); }
}
function _ci(c, x, y, r, fill, st, lw) {
  c.beginPath(); c.arc(x, y, r, 0, PI2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (st) { c.strokeStyle = st; if (lw) c.lineWidth = lw; c.stroke(); }
}

const CHAR_INK = '#232738';

/** 共享暖复古绘本卡通头部绘制（6 位角色同画风、同表情语法、舞台与头像卡 100% 同步！） */
function drawCharacterHead(ctx, spec, hr, mood, time = 0, id = 0, isPortrait = false) {
  _sv(ctx);
  _lc(ctx,_RD);
  ctx.lineJoin = _RD;

  // 1) 后层动态装饰：挂壁娃双条红飘带 / 大妈蓬松泡面烫发团
  if (spec.id === _S4) {
    const fl1 = isPortrait ? 0 : _sn(time * 18 + id) * 5.0;
    const fl2 = isPortrait ? 2 : _cs(time * 16 + id) * 4.2;
    _ss(ctx,CHAR_INK); _lw(ctx,5.4);
    _bp(ctx);
    _mt(ctx,-hr * 0.72, -hr * 0.34);
    _qc(ctx,-hr * 1.58, -hr * 0.62 + fl1 * 0.5, -hr * 2.40, -hr * 0.24 + fl1);
    _mt(ctx,-hr * 0.70, -hr * 0.10);
    _qc(ctx,-hr * 1.48, -hr * 0.04 + fl2 * 0.5, -hr * 2.22, hr * 0.28 + fl2);
    _s0(ctx);
    _st(ctx,'#E04F45',2.9);
  } else if (spec.id === _S5) {
    _fs(ctx,'#4E342E'); _ss(ctx,CHAR_INK); _lw(ctx,2.2);
    const curls = [
      [0, -1.00, 0.54], [-0.72, -0.62, 0.45], [0.72, -0.62, 0.45],
      [-0.96, -0.04, 0.40], [0.96, -0.04, 0.40], [-0.76, 0.44, 0.33], [0.76, 0.44, 0.33],
    ];
    for (const [cx, cy, cr] of curls) {
      _ci(ctx, cx * hr, cy * hr, cr * hr, ctx.fillStyle); _s0(ctx);
    }
    // 珊瑚粉碎花蝴蝶结发带
    _el(ctx, -hr * 0.30, -hr * 1.12, hr * 0.34, hr * 0.22, -0.28, '#E86F7D'); _s0(ctx);
    _bp(ctx); _el(ctx,hr * 0.30, -hr * 1.12, hr * 0.34, hr * 0.22, 0.28, 0, PI2); _f0(ctx); _s0(ctx);
    _ci(ctx, 0, -hr * 1.12, hr * 0.16, '#FFF5EB'); _s0(ctx);
  }

  // 2) 耳朵 + 差异化圆润绘本脸型（统一暖肤色 + 粗炭蓝描边）
  _fs(ctx,mood === 'panic' ? '#FECACA' : spec.skin);
  _ss(ctx,CHAR_INK); _lw(ctx,2.3);

  const earR = spec.id === _T0 ? hr * 0.34 : spec.id === _T1 ? hr * 0.27 : hr * 0.23;
  const earX = spec.id === _T1 ? hr * 1.06 : hr * 0.96;
  _ci(ctx, -earX, hr * 0.06, earR, ctx.fillStyle); _s0(ctx);
  _ci(ctx, earX, hr * 0.06, earR, ctx.fillStyle); _s0(ctx);

  if (spec.id === _T1) {
    // 胖叔：宽厚福相方圆脸 + 温和下巴笑纹（与全队完全统一的绘本正面/微3/4 Q版比例）
    _bp(ctx);
    _el(ctx,0, hr * 0.08, hr * 1.12, hr * 1.00, 0, 0, PI2);
    _f0(ctx); _s0(ctx);
    // 慈祥下巴弧线
    _ss(ctx,'rgba(138, 82, 48, 0.38)'); _lw(ctx,1.6);
    _bp(ctx); _ar(ctx,0, hr * 0.66, hr * 0.42, 0.16 * _PI, 0.84 * _PI); _s0(ctx);
  } else if (spec.id === _T2) {
    _bp(ctx);
    _el(ctx,0, 0, hr * 0.86, hr * 1.10, 0, 0, PI2);
    _f0(ctx); _s0(ctx);
  } else {
    _cs2(ctx,0,0,hr);
  }

  // 3) 角色专属发型与标志帽饰（6 人 6 种顶饰，手机端一眼分清）
  if (spec.id === _T0) {
    // 瘦猴：复古双色反戴鸭舌帽（靛蓝帽顶 + 奶白前片 + 俏皮后帽檐）+ 额前呆毛
    _fs(ctx,'#2B6CB0'); _ss(ctx,CHAR_INK); _lw(ctx,2.2);
    _bp(ctx); _ar(ctx,0, -hr * 0.16, hr * 1.02, _PI, 0); _cp(ctx); _f0(ctx); _s0(ctx);
    _fs(ctx,'#FFF6E5');
    _bp(ctx); _ar(ctx,0, -hr * 0.16, hr * 0.98, _PI * 1.24, _PI * 1.76); _cp(ctx); _f0(ctx);
    _ss(ctx,CHAR_INK); _lw(ctx,2.0);
    _bp(ctx); _ar(ctx,0, -hr * 0.16, hr * 1.02, _PI, 0); _cp(ctx); _s0(ctx);
    _rb(ctx, -hr * 1.46, -hr * 0.34, hr * 0.86, hr * 0.28, 4, '#1E4E8C'); _s0(ctx);
    _fs(ctx,CHAR_INK);
    _m2(ctx,-hr * 0.36, -hr * 0.18,-hr * 0.08, -hr * 0.46); _lt(ctx,hr * 0.22, -hr * 0.14); _cp(ctx); _f0(ctx);
  } else if (spec.id === _T1) {
    // Sumo: bold dark topknot + fiery orange/red headband
    _el(ctx, 0, -hr * 1.15, hr * 0.36, hr * 0.28, 0, _C0, CHAR_INK, 2.0);
    _fs(ctx,_C0);
    _bp(ctx); _ar(ctx,0, -hr * 0.26, hr * 0.98, _PI, 0); _cp(ctx); _f0(ctx);
    _rb(ctx, -hr * 1.06, -hr * 0.62, hr * 2.12, hr * 0.32, 4, _C7, CHAR_INK, 2.0);
    _ci(ctx, 0, -hr * 0.46, hr * 0.14, _C2);
  } else if (spec.id === _S4) {
    // Gecko: spiky ninja hair + bright red headband
    _fs(ctx,CHAR_INK);
    _m2(ctx,-hr * 0.98, -hr * 0.28,-hr * 0.72, -hr * 1.24); _lt(ctx,-hr * 0.22, -hr * 0.84);
    _lt(ctx,0, -hr * 1.38); _lt(ctx,hr * 0.30, -hr * 0.84);
    _lt(ctx,hr * 0.78, -hr * 1.20); _lt(ctx,hr * 0.98, -hr * 0.28);
    _cp(ctx); _f0(ctx);
    _rb(ctx, -hr * 1.04, -hr * 0.54, hr * 2.08, hr * 0.34, 3.5, _C7, CHAR_INK, 1.9);
  } else if (spec.id === _T2) {
    // Stretchy: electric purple hair + bright yellow pilot goggles on forehead!
    _fs(ctx,'#581C87');
    _bp(ctx); _ar(ctx,0, -hr * 0.24, hr * 1.02, _PI, 0); _cp(ctx); _f0(ctx);
    _rb(ctx, -hr * 1.05, -hr * 0.68, hr * 2.10, hr * 0.22, 3, _C2, CHAR_INK, 2.0);
    for (const gx of [-hr * 0.40, hr * 0.40]) {
      _ci(ctx, gx, -hr * 0.58, hr * 0.34, _C3, CHAR_INK, 2.1);
      _ci(ctx, gx - hr * 0.1, -hr * 0.66, hr * 0.10, _C1);
    }
  } else if (spec.id === _S5) {
    // Chef: tall puffy white Chef Toque hat!
    _fs(ctx,_C1); _ss(ctx,CHAR_INK); _lw(ctx,2.1);
    _bp(ctx);
    _ar(ctx,-hr * 0.45, -hr * 1.08, hr * 0.42, 0, PI2);
    _ar(ctx,0, -hr * 1.28, hr * 0.48, 0, PI2);
    _ar(ctx,hr * 0.45, -hr * 1.08, hr * 0.42, 0, PI2);
    _f0(ctx); _s0(ctx);
    _rb(ctx, -hr * 0.88, -hr * 0.88, hr * 1.76, hr * 0.42, 4, _C1); _s0(ctx);
    _rf(ctx, -hr * 0.84, -hr * 0.62, hr * 1.68, hr * 0.14, _C7);
  } else if (spec.id === _T3) {
    // King: shiny 3-point gold crown with ruby gem!
    _fs(ctx,_C2); _ss(ctx,CHAR_INK); _lw(ctx,2.2);
    _m2(ctx,-hr * 0.92, -hr * 0.42,-hr * 1.06, -hr * 1.38);
    _lt(ctx,-hr * 0.42, -hr * 0.88);
    _lt(ctx,0, -hr * 1.56);
    _lt(ctx,hr * 0.42, -hr * 0.88);
    _lt(ctx,hr * 1.06, -hr * 1.38);
    _lt(ctx,hr * 0.92, -hr * 0.42);
    _cp(ctx); _f0(ctx); _s0(ctx);
    _ci(ctx, 0, -hr * 0.72, hr * 0.20, _C7, CHAR_INK, 1.4);
  }

  // 4) 统一暖珊瑚腮红 + 可爱绘本小圆鼻
  _fs(ctx,'rgba(232, 108, 102, 0.28)');
  _bp(ctx);
  _el(ctx,-hr * 0.56, hr * 0.24, hr * 0.22, hr * 0.14, 0, 0, PI2);
  _el(ctx,hr * 0.56, hr * 0.24, hr * 0.22, hr * 0.14, 0, 0, PI2);
  _f0(ctx);

  if (mood !== 'panic') {
    _ss(ctx,'#8F5B3C'); _lw(ctx,1.7);
    _bp(ctx);
    _ar(ctx,0, hr * 0.10, spec.id === _T1 ? hr * 0.15 : hr * 0.10, 0.1 * _PI, 0.9 * _PI);
    _s0(ctx);
  }

  // 5) 统一绘本风五官与 4 态神情（白眼白+灵动瞳孔+粗眉，全员风格彻底一致！）
  if (spec.id === _T3 && mood !== 'panic') {
    _rb(ctx, -hr * 0.74, -hr * 0.24, hr * 0.64, hr * 0.42, 3.5, '#171B26', '#0F131C', 1.4);
    rrect(ctx, hr * 0.10, -hr * 0.24, hr * 0.64, hr * 0.42, 3.5); _f0(ctx); _s0(ctx);
    _fr(ctx,-hr * 0.12, -hr * 0.10, hr * 0.24, 2.2);
    _ss(ctx,'rgba(255,250,235,0.72)'); _lw(ctx,1.6);
    _m2(ctx,-hr * 0.56, -hr * 0.16,-hr * 0.36, hr * 0.06);
    _mt(ctx,hr * 0.26, -hr * 0.16); _lt(ctx,hr * 0.46, hr * 0.06);
    _s0(ctx);
    if (mood === 'cheer') {
      _fs(ctx,'#DC4C46'); _ss(ctx,CHAR_INK); _lw(ctx,1.7);
      _bp(ctx); _ar(ctx,0, hr * 0.32, hr * 0.30, 0, _PI); _cp(ctx); _f0(ctx); _s0(ctx);
    } else {
      _ss(ctx,CHAR_INK); _lw(ctx,1.9);
      _bp(ctx); _ar(ctx,0, hr * 0.28, hr * 0.26, 0.12 * _PI, 0.85 * _PI); _s0(ctx);
    }
  } else if (mood === 'cheer') {
    _ss(ctx,CHAR_INK); _lw(ctx,2.3);
    _bp(ctx);
    _ar(ctx,-hr * 0.35, -hr * 0.04, hr * 0.21, _PI * 1.1, _PI * 1.9); _s0(ctx);
    _bp(ctx);
    _ar(ctx,hr * 0.35, -hr * 0.04, hr * 0.21, _PI * 1.1, _PI * 1.9); _s0(ctx);
    _fs(ctx,'#DC4C46'); _ss(ctx,CHAR_INK); _lw(ctx,1.7);
    _bp(ctx); _ar(ctx,0, hr * 0.28, hr * 0.34, 0, _PI); _cp(ctx); _f0(ctx); _s0(ctx);
    _rf(ctx, -hr * 0.22, hr * 0.28, hr * 0.44, hr * 0.10, '#FFF7EA');
  } else if (mood === 'panic') {
    _ci(ctx, -hr * 0.35, -hr * 0.08, hr * 0.29, '#FFFDF7', CHAR_INK, 1.8);
    _ci(ctx, hr * 0.35, -hr * 0.08, hr * 0.29, ctx.fillStyle); _s0(ctx);
    _fs(ctx,CHAR_INK);
    _bp(ctx); _ar(ctx,-hr * 0.35, -hr * 0.08, hr * 0.12, 0, PI2); _ar(ctx,hr * 0.35, -hr * 0.08, hr * 0.12, 0, PI2); _f0(ctx);
    _el(ctx, 0, hr * 0.42, hr * 0.24, hr * 0.30, 0, '#7A2E2B', CHAR_INK, 1.7);
    _el(ctx, hr * 0.84, -hr * 0.16, hr * 0.14, hr * 0.23, 0, _C3);
  } else if (mood === 'crouch') {
    _ss(ctx,CHAR_INK); _lw(ctx,2.2);
    _m2(ctx,-hr * 0.54, -hr * 0.18,-hr * 0.20, -hr * 0.02); _lt(ctx,-hr * 0.54, hr * 0.12);
    _mt(ctx,hr * 0.54, -hr * 0.18); _lt(ctx,hr * 0.20, -hr * 0.02); _lt(ctx,hr * 0.54, hr * 0.12);
    _s0(ctx);
    _rb(ctx, -hr * 0.32, hr * 0.30, hr * 0.64, hr * 0.24, 3, '#FFFDF7', CHAR_INK, 1.7);
  } else if (spec.id === _S5) {
    // 大妈：慈祥弯弯笑眯眼 + 暖心大微笑
    _ss(ctx,CHAR_INK); _lw(ctx,2.2);
    _bp(ctx);
    _ar(ctx,-hr * 0.34, -hr * 0.04, hr * 0.20, _PI * 1.1, _PI * 1.9); _s0(ctx);
    _bp(ctx);
    _ar(ctx,hr * 0.34, -hr * 0.04, hr * 0.20, _PI * 1.1, _PI * 1.9); _s0(ctx);
    _bp(ctx); _ar(ctx,0, hr * 0.26, hr * 0.30, 0.12 * _PI, 0.88 * _PI); _s0(ctx);
  } else {
    // 统一绘本大眼（白眼白 + 深瞳孔 + 高光 + 个性眉毛）
    for (const sx of [-1, 1]) {
      const ex = sx * hr * 0.34;
      const ey = -hr * 0.08;
      _el(ctx, ex, ey, hr * 0.21, hr * 0.25, 0, '#FFFDF7', CHAR_INK, 1.5);
      _ci(ctx, ex + hr * 0.04, ey, hr * 0.12, CHAR_INK);
      _ci(ctx, ex - hr * 0.01, ey - hr * 0.08, hr * 0.055, _C1);
    }
    // 角色个性眉毛
    _ss(ctx,CHAR_INK);
    _lw(ctx,spec.id === _T1 ? 2.5 : 2.0);
    _bp(ctx);
    if (spec.id === _S4) {
      // 挂壁娃：酷酷斜飞剑眉
      _mt(ctx,-hr * 0.56, -hr * 0.36); _lt(ctx,-hr * 0.15, -hr * 0.24);
      _mt(ctx,hr * 0.56, -hr * 0.36); _lt(ctx,hr * 0.15, -hr * 0.24);
    } else if (spec.id === _T1) {
      // 胖叔：厚实和善弯浓眉（独立路径杜绝连线）
      _ar(ctx,-hr * 0.35, -hr * 0.24, hr * 0.20, _PI * 1.18, _PI * 1.82);
      _s0(ctx);
      _bp(ctx);
      _ar(ctx,hr * 0.35, -hr * 0.24, hr * 0.20, _PI * 1.18, _PI * 1.82);
    } else {
      _mt(ctx,-hr * 0.50, -hr * 0.36); _lt(ctx,-hr * 0.18, -hr * 0.38);
      _mt(ctx,hr * 0.18, -hr * 0.38); _lt(ctx,hr * 0.50, -hr * 0.36);
    }
    _s0(ctx);

    // 灿烂微笑
    _ss(ctx,CHAR_INK); _lw(ctx,2.0);
    _bp(ctx);
    _ar(ctx,0, hr * 0.25, spec.id === _T1 ? hr * 0.34 : hr * 0.27, 0.12 * _PI, 0.88 * _PI);
    _s0(ctx);
  }

  // 竹竿：标志性复古大黑框圆眼镜
  if (spec.id === _T2) {
    _fs(ctx,'rgba(255, 253, 247, 0.35)');
    _ss(ctx,CHAR_INK); _lw(ctx,2.1);
    _ci(ctx, -hr * 0.36, -hr * 0.06, hr * 0.34, ctx.fillStyle); _s0(ctx);
    _ci(ctx, hr * 0.36, -hr * 0.06, hr * 0.34, ctx.fillStyle); _s0(ctx);
    _ln(ctx, -hr * 0.02, -hr * 0.06, hr * 0.02, -hr * 0.06);
  }
  _r(ctx);
}

/** Chef's Twin Silver Catch-Pan / Safety Net */
function drawVeggieBasket(ctx, bx, by, scale = 1.0) {
  _sv(ctx);
  _tr(ctx,bx, by);
  _sc(ctx,scale, scale);
  // Pan handle
  _ss(ctx,_C0); _lw(ctx,4.2); _lc(ctx,_RD);
  _ln(ctx, 0, 6, 0, 14);
  // Shiny deep silver catch pan
  _fs(ctx,_C9); _ss(ctx,_C0); _lw(ctx,2.4);
  _m2(ctx,-14, -5,14, -5);
  _qc(ctx,13, 9, 0, 9);
  _qc(ctx,-13, 9, -14, -5);
  _cp(ctx); _f0(ctx); _s0(ctx);
  // Yellow bouncy safety rim
  _rb(ctx, -15, -8, 30, 5, 2.5, _C2, _C0, 1.8);
  _r(ctx);
}

/** 导出给 ui_canvas.js 使用：在角色卡片上画活灵活现的迷你卡通角色半身像！ */
export function drawCollectibleCoin(ctx, type, x, y, radius) {
  if (type === 'regular') {
    _ci(ctx, x, y, radius, '#ffcb43', '#593c28', 2);
    _ci(ctx, x, y, radius * 0.65, '#e9a32f', '#ffe899', 1.5);
    _ln(ctx, x, y - radius * 0.32, x, y + radius * 0.32, '#fff2ac', 2.4);
    return;
  }
  const gem = type === 'gem', n = gem ? 4 : 10;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n - Math.PI / 2;
    const r = radius * (gem || i % 2 === 0 ? 1.28 : 0.66);
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = gem ? '#cf83f0' : '#80e7d2';
  ctx.fill(); ctx.strokeStyle = gem ? '#502763' : '#24594e'; ctx.lineWidth = 2; ctx.stroke();
  _ci(ctx, x, y, radius * 0.26, gem ? '#fae4ff' : '#e7ffde');
}

export function drawPortrait(ctx, typeId, cx, cy, scale = 1.0) {
  _sv(ctx);
  _tr(ctx,cx, cy);
  _sc(ctx,scale, scale);

  const spec = TYPE_MAP[typeId];
  if (!spec) { _r(ctx); return; }

  // 大妈背后探出的两个带大葱小菜篮
  if (spec.basketCatch) {
    drawVeggieBasket(ctx, -14, 9, 0.56);
    drawVeggieBasket(ctx, 14, 9, 0.56);
  }

  // 身体肩部 + 专属服装细节（与舞台 6 位统一暖复古绘本角色 100% 同步！）
  const bodyW = spec.id === _T1 ? 14.5 : spec.id === _S5 ? 12.2 : spec.id === _T2 ? 8.8 : 10.6;
  _fs(ctx,spec.shirt);
  _ss(ctx,CHAR_INK); _lw(ctx,2.2);
  _bp(ctx);
  _ar(ctx,0, 14, bodyW, _PI, 0);
  _cp(ctx); _f0(ctx); _s0(ctx);

  if (spec.id === _T1) {
    // 胖叔（车站老师傅）：暖砖红敞开式工装马甲左右衣襟 + 米白内搭
    _sv(ctx);
    _bp(ctx); _ar(ctx,0, 14, bodyW, _PI, 0); _cp(ctx); _cl(ctx);
    _fs(ctx,spec.vest || '#C8553D');
    _ss(ctx,CHAR_INK); _lw(ctx,1.6);
    _bp(ctx); ctx.rect(-bodyW - 2, 1, bodyW - 4.5, 14); _f0(ctx); _s0(ctx);
    _bp(ctx); ctx.rect(4.5, 1, bodyW - 2.5, 14); _f0(ctx); _s0(ctx);
    _r(ctx);
    _ss(ctx,CHAR_INK); _lw(ctx,2.2);
    _bp(ctx); _ar(ctx,0, 14, bodyW, _PI, 0); _cp(ctx); _s0(ctx);
  } else if (spec.id === _T3) {
    // VIP 老板：炭黑西装 + 香槟金马甲 + 奶白衬衫 + 暖红领带
    _fs(ctx,'#EAB308');
    _m2(ctx,-5.5, 4,5.5, 4); _lt(ctx,4, 14); _lt(ctx,-4, 14); _cp(ctx); _f0(ctx);
    _fs(ctx,'#FFFDF7');
    _m2(ctx,-4, 4,4, 4); _lt(ctx,0, 11); _cp(ctx); _f0(ctx);
    _fs(ctx,'#DC4C46');
    _m2(ctx,0, 5,-2.2, 11); _lt(ctx,0, 14); _lt(ctx,2.2, 11); _cp(ctx); _f0(ctx);
  } else if (spec.id === _T2) {
    // 竹竿：丁香紫+奶白横条纹针织毛衣
    _ss(ctx,'#FFF8EC'); _lw(ctx,2.4);
    _m2(ctx,-7, 8.5,7, 8.5); _mt(ctx,-8, 12.5); _lt(ctx,8, 12.5); _s0(ctx);
  } else if (spec.id === _T0) {
    // 瘦猴：姜黄围巾 + 焦糖斜挎包带
    _ln(ctx, -6, 6, 5, 14, '#D97706', 2.2);
    _rb(ctx, -6.5, 4.5, 13, 4.2, 2, '#F5B82E', CHAR_INK, 1.5);
  } else if (spec.id === _S4) {
    // 挂壁娃：松石绿运动卫衣 + 奶白肩条 + 胸前斜拉链
    _ln(ctx, -4.5, 5, 3.5, 13.5, '#FFF7E8', 1.8);
    _rf(ctx, -7, 11.5, 14, 2.5, '#E04F45');
  } else if (spec.id === _S5) {
    // 大妈：暖杏开衫 + 珊瑚粉碎花围裙
    _fs(ctx,'#FFF5EB'); _ss(ctx,CHAR_INK); _lw(ctx,1.3);
    _fr(ctx,-6.5, 6.5, 13, 7.5); _sr(ctx,-6.5, 6.5, 13, 7.5);
    _fs(ctx,'#E86F7D');
    _bp(ctx); _ar(ctx,-2.8, 10.5, 1.5, 0, PI2); _ar(ctx,3, 11, 1.5, 0, PI2); _f0(ctx);
  }

  // 头部（全员同比例绘本正面头，100% 同步！）
  const hr = spec.id === _T1 ? 10.2 : spec.id === _S5 ? 9.4 : 9.2;
  const hy = spec.id === _T2 ? -4 : -1.5;
  _sv(ctx);
  _tr(ctx,0, hy);
  drawCharacterHead(ctx, spec, hr, 'happy', 0, 0, true);
  _r(ctx);

  _r(ctx);
}

function drawPalm(ctx, spec, x, y, glue) {
  if (glue) {
    _ci(ctx, x, y, 6.4, 'rgba(250, 204, 21, 0.55)');
  }
  const radius = spec.id === _T1 ? 5.2 : spec.id === _S4 ? 4.9 : 3.8;
  _fs(ctx,glue ? '#FDE047' : spec.id === _S4 ? '#FFF7E8' : spec.skin);
  _ss(ctx,CHAR_INK); _lw(ctx,1.9);
  _bp(ctx); _el(ctx,x, y, radius * (spec.id === _T1 ? 1.17 : 1), radius * 0.91, 0, 0, PI2);
  _f0(ctx); _s0(ctx);
}

export class StageRenderer {
  constructor() {
    this.gripPoses = new GripPoses();
    this.smoke = [];
    this.sparks = [];
    this.confetti = [];
    this.pops = [];
    this.shake = 0;

    this.camZoom = 1.0;
    this.camZoomTarget = 1.0;
    this.camFocusX = ORIGIN_X;
    this.camFocusY = GROUND_Y - 190;
    this.camHold = 0;
    this.camTimer = 0;
    this.camDur = 0.7;
    this.banner = null;
    this.photoFlash = 0;
    this._matPatterns = null;
  }

  /** Pre-bake 4 tactile procedural material textures ONCE (zero external PNGs, zero per-frame cost!) */
  getTrainPatterns(ctx) {
    if (this._matPatterns) return this._matPatterns;
    const out = { wood: null, iron: null, brushed: null, carbon: null };
    if (typeof document === 'undefined' || typeof ctx.createPattern !== 'function') {
      this._matPatterns = out;
      return out;
    }
    const makeCanvas = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      return [c, c.getContext('2d')];
    };

    // 1) RICH HAND-CARVED OAK WOOD PLANK TEXTURE (256x132)
    {
      const [c, g] = makeCanvas(256, 132);
      const planks = [
        { base: '#CE8740', hi: '#E2A35E', lo: '#9E5C1E' },
        { base: '#BA722C', hi: '#D48E48', lo: '#8B4D15' },
        { base: '#D48F46', hi: '#E8AC68', lo: '#A36122' },
        { base: '#B26A26', hi: '#CA843E', lo: '#804512' },
        { base: '#C77E36', hi: '#DD9A54', lo: '#935419' },
        { base: '#A65F1F', hi: '#BE7834', lo: '#743D0E' },
      ];
      const ph = 132 / planks.length;
      for (let i = 0; i < planks.length; i++) {
        const y0 = i * ph;
        const p = planks[i];
        const grad = g.createLinearGradient(0, y0, 0, y0 + ph);
        _ac(grad,0, p.hi);
        _ac(grad,0.18, p.base);
        _ac(grad,0.84, p.base);
        _ac(grad,1, p.lo);
        g.fillStyle = grad;
        g.fillRect(0, y0, 256, ph);

        // Dense organic flowing wood-grain fibers!
        for (let f = 0; f < 9; f++) {
          const fy = y0 + 2.5 + (f / 9) * (ph - 4);
          const amp = 1.6 + ((i * 7 + f * 3) % 3) * 0.9;
          const phase = (i * 1.7 + f * 0.9);
          g.strokeStyle = f % 2 === 0 ? 'rgba(72, 32, 6, 0.30)' : 'rgba(255, 220, 165, 0.16)';
          g.lineWidth = f % 3 === 0 ? 1.5 : 1.0;
          g.beginPath();
          g.moveTo(0, fy);
          for (let x = 16; x <= 256; x += 16) {
            g.lineTo(x, fy + _sn(x * 0.045 + phase) * amp);
          }
          g.stroke();
        }

        // Wood knots (concentric dark rings)
        const kx = (42 + i * 73) % 210 + 22;
        const ky = y0 + ph * 0.52;
        g.strokeStyle = 'rgba(69, 26, 3, 0.42)';
        g.lineWidth = 1.4;
        g.beginPath(); g.ellipse(kx, ky, 9, 3.4, 0.06, 0, PI2); g.stroke();
        g.fillStyle = 'rgba(69, 26, 3, 0.34)';
        g.beginPath(); g.ellipse(kx, ky, 4.2, 1.6, 0.06, 0, PI2); g.fill();

        // Staggered vertical plank butt-joint
        const jx = (i % 2 === 0 ? 92 : 178) + (i * 11) % 24;
        g.strokeStyle = 'rgba(58, 22, 4, 0.65)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(jx, y0); g.lineTo(jx, y0 + ph); g.stroke();
        g.strokeStyle = 'rgba(255, 224, 178, 0.25)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(jx + 2, y0); g.lineTo(jx + 2, y0 + ph); g.stroke();

        // Deep 3D carved horizontal plank groove + top edge catch-light!
        g.fillStyle = '#4A2107';
        g.fillRect(0, y0, 256, 2.2);
        g.fillStyle = 'rgba(255, 224, 175, 0.32)';
        g.fillRect(0, y0 + 2.2, 256, 1.2);
      }
      out.wood = ctx.createPattern(c, 'repeat');
    }

    // 2) SATIN ENAMELED IRON LOCOMOTIVE FINISH (clean brushed metal, zero tile grid!)
    {
      const [c, g] = makeCanvas(128, 64);
      g.fillStyle = '#166534';
      g.fillRect(0, 0, 128, 64);
      for (let y = 0; y < 64; y += 3) {
        g.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.06)';
        g.fillRect(0, y, 128, 1);
      }
      out.iron = ctx.createPattern(c, 'repeat');
    }

    // 3) AEROSPACE BRUSHED TITANIUM MICRO-GRAIN (128x64)
    {
      const [c, g] = makeCanvas(128, 64);
      g.fillStyle = '#F1F5F9';
      g.fillRect(0, 0, 128, 64);
      for (let y = 0; y < 64; y += 2) {
        g.fillStyle = y % 4 === 0 ? 'rgba(148, 163, 184, 0.12)' : 'rgba(255, 255, 255, 0.36)';
        g.fillRect(0, y, 128, 1);
      }
      out.brushed = ctx.createPattern(c, 'repeat');
    }

    // 4) SLEEK SATIN OBSIDIAN TITANIUM COMPOSITE (64x64 subtle diagonal metallic grain, zero checkerboard!)
    {
      const [c, g] = makeCanvas(64, 64);
      g.fillStyle = '#111827';
      g.fillRect(0, 0, 64, 64);
      g.strokeStyle = 'rgba(255, 255, 255, 0.035)';
      g.lineWidth = 1;
      for (let x = -64; x < 128; x += 6) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 64, 64); g.stroke();
      }
      out.carbon = ctx.createPattern(c, 'repeat');
    }

    this._matPatterns = out;
    return out;
  }

  resetImpact() {
    this.camZoom = 1.0;
    this.camZoomTarget = 1.0;
    this.camFocusX = ORIGIN_X;
    this.camFocusY = GROUND_Y - 190;
    this.camHold = 0;
    this.camTimer = 0;
    this.banner = null;
    this.shake = 0;
  }

  addPop(x, y, text, color = _C5, size = 21) {
    if (this.pops.some(p => p.text === text && p.life > 0.35 && _ab(p.x - x) < 220)) return;
    // Cap concurrent pops so fast-paced action never clutters the rider/obstacle sightline.
    while (this.pops.length >= 4) this.pops.shift();
    // Leave the station plaque legible during a burst of placements.
    let py = y;
    if (_ab(x - ORIGIN_X) < 190 && py > GROUND_Y - 344 && py < GROUND_Y - 280) {
      py = GROUND_Y - 262;
    }
    for (let pass = 0; pass < 4; pass++) {
      const clash = this.pops.some((p) => _ab(p.x - x) < 160 && _ab(p.y - py) < 28);
      if (!clash) break;
      py -= 30;
    }
    this.pops.push({ x, y: py, text, color, size, life: 1.05, max: 1.05 });
  }

  addShake(v) {
    this.shake = _mn(20, this.shake + v);
  }

  triggerImpactZoom(localX, localY, bannerText = '', bannerColor = _C5) {
    this.camZoomTarget = 1.18;
    this.camHold = 0.22;
    this.camDur = 0.7;
    this.camTimer = 0.7;
    this.camFocusX = _mx(ORIGIN_X - 180, _mn(ORIGIN_X + 180, ORIGIN_X + localX * 0.55));
    this.camFocusY = _mx(GROUND_Y - 260, _mn(GROUND_Y - 130, GROUND_Y + localY * 0.65));
    if (bannerText) this.showBanter(bannerText, bannerColor, 1.35);
  }

  showBanter(text, color = _C5, dur = 1.35) {
    this.banner = { text, color, life: dur, max: dur };
  }

  triggerPhotoFinish() {
    this.photoFlash = 0.48;
    this.triggerImpactZoom(0, TRAIN.roofY - 30);
  }

  capturePolaroid(srcCanvas) {
    if (!srcCanvas || typeof document === 'undefined') return null;
    try {
      const c = document.createElement('canvas');
      c.width = 180; c.height = 112;
      const g = c.getContext('2d');
      const sw = srcCanvas.width || 1280; const sh = srcCanvas.height || 720;
      const cw = sw * 0.46; const ch = sh * 0.44;
      g.drawImage(srcCanvas, (sw - cw) * 0.5, sh * 0.30, cw, ch, 0, 0, 180, 112);
      return c;
    } catch { return null; }
  }

  /** 切关/回首页/无尽换站时清空上一局残留飘字、粒子、吐槽大横幅与特写镜头 */
  clearTransientEffects() {
    this.pops.length = 0;
    this.sparks.length = 0;
    this.confetti.length = 0;
    this.banner = null;
    this.camTimer = 0;
    this.camZoom = 1;
    this.shake = 0;
  }

  burstBonk(localX, localY) {
    const x = ORIGIN_X + localX;
    const y = GROUND_Y + localY;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI2 + _rn() * 0.4;
      const sp = 95 + _rn() * 145;
      this.sparks.push({
        x, y, vx: _cs(a) * sp - 90, vy: _sn(a) * sp - 50,
        size: 5 + _rn() * 4.5,
        color: i % 2 ? _C5 : _C1,
        kind: 'star', life: 0.58, max: 0.58,
      });
    }
  }

  burstGold(localX, localY) {
    const x = ORIGIN_X + localX;
    const y = GROUND_Y + localY;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * PI2;
      const sp = 60 + _rn() * 70;
      this.sparks.push({
        x, y, vx: _cs(a) * sp, vy: _sn(a) * sp - 35,
        size: 4 + _rn() * 3,
        color: i % 2 ? _C2 : '#4ADE80',
        kind: 'star', life: 0.48, max: 0.48,
      });
    }
  }

  burstConfetti() {
    const cols = [_C2, _C3, '#FB7185', '#4ADE80', '#C084FC'];
    for (let i = 0; i < 55; i++) {
      const a = -_PI * (0.15 + _rn() * 0.7);
      const sp = 180 + _rn() * 340;
      this.confetti.push({
        x: ORIGIN_X + (_rn() - 0.5) * 460,
        y: GROUND_Y - 190 - _rn() * 60,
        vx: _cs(a) * sp, vy: _sn(a) * sp - 60,
        rot: _rn() * PI2, vr: (_rn() - 0.5) * 10,
        w: 7 + _rn() * 6, h: 4 + _rn() * 4,
        color: cols[i % cols.length], life: 2.2 + _rn() * 0.8, max: 3.0,
      });
    }
  }

  pulseZoom(peak = 1.055, dur = 0.28, x = 0, y = TRAIN.roofY - 40) {
    if (this.camTimer > 0 && (this.camPeak || 1.18) > peak) return;
    this.camPeak = peak;
    this.camDur = dur;
    this.camTimer = dur;
    this.camFocusX = ORIGIN_X + x * 0.35;
    this.camFocusY = GROUND_Y + y * 0.35;
  }

  updateFx(dt, world) {
    if (this.photoFlash > 0) this.photoFlash = _mx(0, this.photoFlash - dt);
    this.shake *= Math.exp(-9 * dt);
    if (this.shake < 0.1) this.shake = 0;

    if (this.camTimer > 0) {
      this.camTimer = _mx(0, this.camTimer - dt);
      const elapsed = this.camDur - this.camTimer;
      const pk = (this.camPeak || 1.18) - 1.0;
      const holdT = _mn(0.26, this.camDur * 0.38);
      if (this.camTimer <= 1e-6) {
        this.camTimer = 0;
        this.camPeak = 1.18;
        this.camZoom = 1.0;
        this.camZoomTarget = 1.0;
      } else if (elapsed <= 0.10) {
        const k = elapsed / 0.10;
        this.camZoom = 1.0 + pk * (1 - (1 - k) * (1 - k));
      } else if (elapsed <= holdT) {
        this.camZoom = 1.0 + pk;
      } else {
        const k = (this.camDur - elapsed) / _mx(0.01, this.camDur - holdT);
        this.camZoom = 1.0 + pk * (k * k * (3 - 2 * k));
      }
    } else {
      this.camZoom = 1.0;
    }

    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }

    const smokeRate = world.phase === _S0 ? 0.36 : 0.09;
    if (_rn() < smokeRate) {
      this.smoke.push({
        x: ORIGIN_X + TRAIN.halfW - 34,
        y: GROUND_Y + TRAIN.roofY - 36,
        vx: -28 - world.speed * 0.45 - _rn() * 25,
        vy: -52 - _rn() * 42,
        r: 9 + _rn() * 8,
        life: 1.05, max: 1.05,
      });
    }

    if (world.phase === _S0 && world.accelX < -90 && world.speed > 40) {
      for (const wx of [-210, -135, 135, 210]) {
        if (_rn() < 0.45) {
          this.sparks.push({
            x: ORIGIN_X + wx, y: GROUND_Y - 3,
            vx: -140 - _rn() * 180, vy: -40 - _rn() * 110,
            size: 2.5 + _rn() * 2.5,
            color: _rn() < 0.5 ? '#FDE047' : _H9,
            kind: 'dot', life: 0.32, max: 0.32,
          });
        }
      }
    }

    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r += 18 * dt;
      if (s.life <= 0) this.smoke.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt;
      if (p.life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i]; c.life -= dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 260 * dt;
      c.vx *= Math.exp(-1.2 * dt); c.rot += c.vr * dt;
      if (c.life <= 0) this.confetti.splice(i, 1);
    }

    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; p.life -= dt; p.y -= 38 * dt;
      if (p.life <= 0) this.pops.splice(i, 1);
    }
  }

  trainBaseY(world) {
    const load = typeof world.usedWeight === 'function' ? _mn(1.2, world.usedWeight() / _mx(1, world.maxWeight())) : 0;
    return GROUND_Y + world.bumpY + load * 7.5;
  }

  virtualToTrain(vx, vy, world) {
    const dx = vx - ORIGIN_X;
    const dy = vy - this.trainBaseY(world);
    const c = _cs(-world.tilt);
    const s = _sn(-world.tilt);
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }

  draw(ctx, world, previewPt, opts = {}) {
    const showPlayHud = Boolean(opts.showPlayHud);
    const skin = opts.skin || TRAIN_SKINS[0];
    const leftV = opts.leftV ?? 0;
    const rightV = opts.rightV ?? VW;
    const doorHintTimer = opts.doorHintTimer || 0;
    const theme = getSkyTheme(world.level);

    _sv(ctx);
    if (this.camZoom > 1.001) {
      _tr(ctx,this.camFocusX, this.camFocusY);
      _sc(ctx,this.camZoom, this.camZoom);
      _tr(ctx,-this.camFocusX, -this.camFocusY);
    }
    if (this.shake > 0.2) {
      _tr(ctx,(_rn() - 0.5) * this.shake, (_rn() - 0.5) * this.shake);
    }

    this.drawSkyAndParallax(ctx, world, theme, leftV, rightV, opts.topV);
    this.drawTracksAndStation(ctx, world, theme, leftV, rightV, showPlayHud, opts.bottomV);
    this.drawPassingExpress(ctx, world, leftV, rightV);
    this.drawMidStopSignals(ctx, world, leftV, rightV);
    if (world.mail && world.phase === 'running') {
      const x = ORIGIN_X + world.level.mailX - world.trainX;
      const y = GROUND_Y + TRAIN.roofY - 151;
      if (x > leftV - 70 && x < rightV + 50) {
        _ln(ctx, x + 44, GROUND_Y - 14, x + 44, y, '#527070', 8);
        _ln(ctx, x + 44, y + 27, x + 18, y, '#527070', 4);
        _ln(ctx, x + 49, y, x - 5, y, '#354f51', 7);
      }
    }
    this.drawSmoke(ctx, theme);

    _sv(ctx);
    _tr(ctx,ORIGIN_X, this.trainBaseY(world));
    _rt(ctx,world.tilt);
    this.drawTrainBody(ctx, world, skin, doorHintTimer);
    this.drawAnchors(ctx, world, showPlayHud);
    this.drawPeople(ctx, world);
    // Cliffhanger Human-Chain Rescue Arm + Pulsing TAP JUMP Cue!
    if (world.phase === _S0) {
      const byId = world.syncPeopleIndex();
      for (const p of world.people) {
        if (p.fallen || !p.cliffhanger) continue;
        const ally = byId.get(p.cliffhanger.allyId);
        if (ally && !ally.fallen) {
          _ln(ctx, ally.p0.x, ally.p0.y, p.p1.x, p.p1.y, _C0, 6);
          _ln(ctx, ally.p0.x, ally.p0.y, p.p1.x, p.p1.y, _C2, 3);
        }
        _rb(ctx, p.p1.x - 30, p.p1.y - 30, 60, 16, 7, _H8, _C5, 1.6);
        _fs(ctx,_C1); _fn(ctx,`900 9px ${MONO}`); _ta(ctx,_AC);
        _ft(ctx,L('▲ JUMP!', '▲ 点跳救人!'), p.p1.x, p.p1.y - 19);
      }
    }
    if (world.grabbedPerson) {
      const gp = world.grabbedPerson;
      _sv(ctx);
      if (gp.waiting) this.drawSinglePerson(ctx, gp, 1, world.time, 0, world);
      if (gp.dragZone !== 'train') {
        const refund = gp.dragZone === 'refund';
        _rb(ctx, gp.p1.x - 49, gp.p1.y - 45, 98, 26, 8, refund ? '#923d34' : '#195959', _C0, 2);
        _fs(ctx,_C1); _fn(ctx,'800 16px ' + FONT); _ta(ctx,_AC);
        _ft(ctx,refund ? L('REFUND', '退回预算') : L('PLATFORM', '站台暂放'), gp.p1.x, gp.p1.y - 26);
      } else {
        _el(ctx, gp.p0.x, _mn(TRAIN.roofY, gp.p0.y + 4), 16, 5, 0, 'rgba(250,204,21,0.32)', _C2, 2);
      }
      _r(ctx);
    }
    if (showPlayHud && (world.phase === _S1 || world.phase === _S2)) {
      // Subtle cyan sweat-drop warning on fragile high-stack crew with <= 1 grip
      for (const p of world.people) {
        if (p.fallen || p.flying || p.onSideWall || p.grips.length > 1) continue;
        if ((TRAIN.roofY - p.p0.y) < 42) continue;
        const wy = p.p1.y - 24 + _sn((world.time || 0) * 10 + p.id) * 2;
        _sv(ctx);
        _fs(ctx,_C3); _ss(ctx,_C0); _lw(ctx,1.4);
        _bp(ctx);
        _mt(ctx,p.p1.x + 12, wy - 6);
        _qc(ctx,p.p1.x + 17, wy + 1, p.p1.x + 12, wy + 4);
        _qc(ctx,p.p1.x + 7, wy + 1, p.p1.x + 12, wy - 6);
        _f0(ctx); _s0(ctx);
        _r(ctx);
      }
    }
    if (showPlayHud && (world.phase === _S1 || world.phase === _S2) && previewPt) {
      this.drawPlacementPreview(ctx, world, previewPt);
    }
    // Loading Duck-Line Indicator (labeled red clearance line + pulsing DUCK warning on over-height crew!)
    if (showPlayHud && (world.phase === _S1 || world.phase === _S2)) {
      const lowBlack = (world.level.tunnels || []).filter((t) => !t.walkableDeck);
      if (lowBlack.length > 0) {
        const minClear = _mx(...lowBlack.map((t) => t.clearY));
        _sv(ctx);
        _ss(ctx,'rgba(239, 68, 68, 0.72)');
        _lw(ctx,2.4);
        _ld(ctx,[8, 6]);
        _m2(ctx,-TRAIN.halfW + 6, minClear,TRAIN.halfW - 6, minClear);
        _s0(ctx);
        _ld(ctx,[]);
        // Crisp red clearance pill anchored outside right roof edge (single unified count badge, zero roof clutter!)
        let overCount = 0;
        for (const p of world.people) {
          if (!p.fallen && !p.flying && !p.onSideWall && p.p1.y - 10 < minClear) {
          overCount++;
          const wy = p.p1.y - 26 + _sn((world.time || 0) * 12) * 3;
          _fs(ctx,'#EF4444'); _bp(ctx); _mt(ctx,p.p1.x, wy + 7); _lt(ctx,p.p1.x - 6, wy - 3); _lt(ctx,p.p1.x + 6, wy - 3); _cp(ctx); _f0(ctx);
        }
        }
        const tag = overCount > 0
          ? L(`▼ ${overCount} OVER · DUCK`, `▼ ${overCount}人超高 · 缩头`)
          : L('▼ LOW BRIDGE', '▼ 限高矮桥');
        _fn(ctx,`900 10px ${FONT}`);
        const tw = _mt2(ctx,tag).width + 16;
        _rb(ctx, TRAIN.halfW + 6, minClear - 11, tw, 22, 11, overCount > 0 ? _H8 : 'rgba(15, 23, 42, 0.78)', overCount > 0 ? _C5 : _C7, 1.8);
        _fs(ctx,_C1); _ta(ctx,_AC);
        _ft(ctx,tag, TRAIN.halfW + 6 + tw / 2, minClear + 3.5);
        _r(ctx);
      }
    }

    // Running-Phase Active Mechanic Auras: Sumo Wind/Brake Shield + Crouched Wind-Shell + Brake Wheel Sparks!
    if (world.phase === _S0) {
      const t = world.time || 0;
      // 1) Active DUCK streamlined golden protective arc hugging roof crew
      if ((world.crouchBlend || 0) > 0.35) {
        _sv(ctx);
        _ga(ctx,_mn(0.62, (world.crouchBlend - 0.3) * 0.85));
        _ss(ctx,_C2);
        _lw(ctx,4);
        _bp(ctx);
        _mt(ctx,-TRAIN.halfW + 10, TRAIN.roofY - 6);
        _qc(ctx,0, TRAIN.roofY - 66, TRAIN.halfW - 4, TRAIN.roofY - 6);
        _s0(ctx);
        _fi(ctx,'rgba(250, 204, 21, 0.12)');
        _r(ctx);
      }
      // 2) Sumo Wind-Block & Brake-Shield Force Arcs
      if (world.activeWind || world.terminalBrakeActive) {
        for (const p of world.people) {
          if (p.fallen || p.flying || p.onSideWall || p.typeId !== _T1) continue;
          const sx = p.p0.x + 22;
          const sy = (p.p0.y + p.p1.y) * 0.5;
          const pulse = 0.65 + 0.35 * _sn(t * 14);
          _sv(ctx);
          _ga(ctx,pulse);
          _ss(ctx,_H9);
          _lw(ctx,4.2);
          _lc(ctx,_RD);
          _bp(ctx);
          _ar(ctx,sx - 6, sy, 26, -_PI * 0.42, _PI * 0.42);
          _s0(ctx);
          _ss(ctx,_C5);
          _lw(ctx,2);
          _bp(ctx);
          _ar(ctx,sx - 2, sy, 22, -_PI * 0.34, _PI * 0.34);
          _s0(ctx);
          _rb(ctx, p.p0.x - 24, p.p1.y - 34, 48, 15, 6, _C0);
          _fs(ctx,'#FDBA74'); _fn(ctx,`900 9px ${MONO}`); _ta(ctx,_AC);
          _ft(ctx,L('SHIELD', '护盾'), p.p0.x, p.p1.y - 23.5);
          _r(ctx);
        }
      }
      // 3) Duck-Charge Coil Glow + Combo Heat Aura!
      const chg = world.duckCharge || 0;
      const coilOn = chg >= 0.95 || (world.coilWindow || 0) > 0;
      if (chg > 0.15 || coilOn) {
        _sv(ctx);
        const cw = (TRAIN.halfW - 14) * 2 * (coilOn ? 1 : chg);
        _rb(ctx, -cw / 2, TRAIN.roofY - 4, cw, 5, 2.5, coilOn ? _C2 : _C3);
        if (coilOn) {
          _fs(ctx,_C5); _fn(ctx,`900 9.5px ${MONO}`); _ta(ctx,_AC);
          _ft(ctx,L('▲ COIL JUMP READY!', '▲ 蓄力超级跳就绪!'), 0, TRAIN.roofY - 10);
        }
        _r(ctx);
      }
      if ((world.comboCount || 0) >= 3) {
        const hot = world.comboCount >= 5;
        _sv(ctx);
        _ga(ctx,0.28 + 0.16 * _sn(t * 16));
        _ss(ctx,hot ? '#E879F9' : _C2);
        _lw(ctx,hot ? 5 : 3.5);
        _m2(ctx,-TRAIN.halfW + 6, TRAIN.roofY - 2,TRAIN.halfW - 6, TRAIN.roofY - 2);
        _s0(ctx);
        _r(ctx);
      }
      // 4) Terminal Brake OR Overload Crush Hot Wheel Sparks + L3/L4 Spire Flame Badge
      const cntNow = world.onBoardCount();
      if ((world.braking || cntNow >= 7) && world.speed > 40) {
        _sv(ctx);
        for (let k = 0; k < (world.braking ? 10 : 6); k++) {
          const phase = ((t * 16 + k * 0.37) % 1);
          const wx = (k % 2 === 0 ? -TRAIN.halfW + 44 : TRAIN.halfW - 44) - phase * 42;
          const wy = -4 - _sn(phase * _PI) * (10 + (k % 3) * 6);
          _ci(ctx, wx, wy, _mx(1.2, (1 - phase) * 3.8), k % 2 === 0 ? _C5 : _C16);
        }
        _r(ctx);
      }
      // L3 / L4 Tower Spire Hype Badge
      let spire = null;
      for (let i = 0; i < world.people.length; i++) {
        const pp = world.people[i];
        if (!pp.fallen && !pp.flying && !pp.onSideWall && (!spire || pp.p1.y < spire.p1.y)) spire = pp;
      }
      if (spire && spire.p1.y < TRAIN.roofY - 108) {
        const crown = spire.p1.y < TRAIN.roofY - 148;
        const txt = crown ? L('CROWN HEIGHT', '塔尖高度') : L('HIGH GOLD', '高处金币');
        _sv(ctx);
        const bx = spire.p1.x; const by = spire.p1.y - 34 + _sn(t * 9) * 3;
        _rb(ctx, bx - 44, by - 12, 88, 20, 10, crown ? _H8 : '#D97706', _C2, 1.8);
        _fs(ctx,_C1); _fn(ctx,`900 10px ${FONT}`); _ta(ctx,_AC);
        _ft(ctx,txt, bx, by + 2);
        _r(ctx);
      }
    }
    const isEarlyLevel = !world.level.isEndless && !world.level.isDaily && !world.level.strictQueue && (world.level.index || 1) <= 3;
    const idleSec = _mx(0, (world.time || 0) - (world.lastLaunchTime || 0));
    const onBoardScore = world.onBoardScore();
    const targetB = (world.level.targets && world.level.targets[0]) || 6;
    const hasWaiting = world.poolTotal() > 0;
    // 前 3 关智能空等引导（左右分流专列禁点车顶，不弹出车顶引导）：
    // - 0 人上车时立刻显示；
    // - 放了人但还没达 B 级过关线，只要玩家停手发呆 >= 3.2 秒，立刻在车顶弹出「上车标记 + 动态点击小手」，不打扰顺手连点、卡壳立刻救场！
    const showRoofGuide = showPlayHud && world.phase === _S1 && !world.stationLine.length && !world.level.strictQueue && hasWaiting && (
      (world.onBoardCount() === 0 && (isEarlyLevel || idleSec >= 1.2)) ||
      (isEarlyLevel && world.squadFilter !== 'thin' && onBoardScore < targetB && idleSec >= 3.2)
    );
    if (showRoofGuide) {
      const cnt = world.onBoardCount();
      const t = world.time || 0;
      const bounce = _sn(t * 7.5) * 6;
      const ripple = (t * 1.35) % 1;
      const tapCycle = (t * 1.6) % 1; // 模拟手指“按下-抬起”节拍
      const tapPress = tapCycle < 0.28 ? _sn((tapCycle / 0.28) * _PI) : 0;
      _sv(ctx);

      const gHalf = _mx(96, _mn(206, (TRAIN.halfW || 220) - 14));
      _rb(ctx, -gHalf, TRAIN.roofY - 40, gHalf * 2, 37, 8, 'rgba(255,187,66,0.15)');
      _ss(ctx, '#fcc66a'); _lw(ctx, 3); _ld(ctx, [9, 6]);
      _rr(ctx, -gHalf, TRAIN.roofY - 40, gHalf * 2, 37, 8); _s0(ctx); _ld(ctx, []);
      _sv(ctx);
      _ga(ctx, (1 - ripple) * 0.85);
      _ss(ctx, '#ffd57a'); _lw(ctx, 3);
      _bp(ctx); _el(ctx, 0, TRAIN.roofY - 9, 12 + ripple * 24, 5 + ripple * 10, 0, 0, PI2); _s0(ctx);
      _r(ctx);
      const guide = cnt ? L('STACK MORE', '继续叠放') : (opts.isTouch ? L('TAP THE ROOF', '轻点车顶上客') : L('CLICK THE ROOF', '点击车顶上客'));
      _fn(ctx, '900 21px ' + FONT);
      const tagW = ctx.measureText(guide).width + 32;
      const tagY = TRAIN.roofY - 85 + bounce * 0.3;
      _rb(ctx, -tagW / 2, tagY, tagW, 34, 8, '#ffbb42', '#192b38', 2.5);
      _fs(ctx, '#192b38'); _ta(ctx, _AC); _ft(ctx, guide, 0, tagY + 24);

      // 2) 动态卡通点击小手（在车顶中央反复做点击下压动作，不看字 0.5 秒秒懂！）
      const handX = _mn(26, _rd(gHalf * 0.18));
      const handY = TRAIN.roofY - 10 + tapPress * 9;
      _sv(ctx);
      _tr(ctx,handX, handY);
      _rt(ctx,-0.35 + tapPress * 0.14);
      _sc(ctx,1 - tapPress * 0.08, 1 - tapPress * 0.08);
      // 卡通白手套食指点击图标
      _fs(ctx,_C1);
      _ss(ctx,_C8);
      _lw(ctx,2.4);
      // 手掌
      _rr(ctx, -11, 2, 24, 20, 8); _f0(ctx); _s0(ctx);
      // 伸出的食指
      _rr(ctx, -9, -18, 9, 24, 4.5); _f0(ctx); _s0(ctx);
      // 握起的其余三指
      _rr(ctx, 0, -4, 7, 11, 3); _f0(ctx); _s0(ctx);
      _rr(ctx, 6, -1, 7, 10, 3); _f0(ctx); _s0(ctx);
      // 腕口蓝袖边
      _rb(ctx, -10, 19, 22, 6, 3, _C3); _s0(ctx);
      _r(ctx);

      _r(ctx);
    }
    if (showPlayHud) this.drawTowerCrew(ctx, world);
    _r(ctx);

    if (world.isBoardingPhase() && world.stationLine.length) {
      _sv(ctx);
      _tr(ctx, ORIGIN_X, GROUND_Y);
      for (const p of world.stationLine) {
        if (p.grabbed) continue;
        _el(ctx, p.p0.x, PLATFORM_FLOOR, p.spec.r0 + 6, 4, 0, 'rgba(29,42,44,.35)');
        this.drawSinglePerson(ctx, p, 1, world.time, 0, world);
      }
      if (showPlayHud && !world.grabbedPerson) {
        const p = world.stationLine[world.stationLine.length - 1];
        const x = p.p1.x, y = p.p1.y - 24;
        const label = L('↑ DRAG TO ROOF', '↑ 拖回车顶');
        _fn(ctx,'800 18px ' + FONT); _ta(ctx,_AC);
        const w = ctx.measureText(label).width + 18;
        _rb(ctx, x - w / 2, y - 21, w, 28, 8, '#174f51', '#fff2d5', 2);
        _fs(ctx,'#fff2d5'); _ft(ctx, label, x, y);
      }
      _r(ctx);
    }

    this.drawSkyRings(ctx, world, leftV, rightV);
    this.drawTunnelsForeground(ctx, world, leftV, rightV);
    this.drawHitchhikers(ctx, world, leftV, rightV);
    if (world.activeWind) this.drawWindStreaks(ctx, world, leftV, rightV);
    // Canyon Updraft rising warm air ribbons!
    if (world.level && world.level.canyonUpdraft) {
      _sv(ctx);
      _ss(ctx,'rgba(253, 186, 116, 0.48)');
      _lw(ctx,2.6);
      _lc(ctx,_RD);
      const t = world.time || 0;
      const span = rightV - leftV + 160;
      for (let i = 0; i < 12; i++) {
        const ux = leftV + ((i * 137 + 40) % span);
        const uy = GROUND_Y - ((t * 140 + i * 73) % 340);
        const wave = _sn(t * 5 + i) * 7;
        _bp(ctx);
        _mt(ctx,ux + wave, uy + 28);
        _qc(ctx,ux - wave, uy + 14, ux + wave * 0.5, uy);
        _s0(ctx);
      }
      _r(ctx);
    }
    // Snowy biome falling snowflakes / Storm rain / Lava embers / Low-G violet motes!
    if (theme.isSnow) {
      _sv(ctx);
      _fs(ctx,_X0);
      const t = world.time || 0;
      for (let i = 0; i < 36; i++) {
        const sx = leftV + (((i * 173 + t * (45 + (i % 4) * 18) + (world.trainX || 0) * 0.25) % (rightV - leftV + 80)) + (rightV - leftV + 80)) % (rightV - leftV + 80) - 40;
        const sy = ((i * 97 + t * (55 + (i % 3) * 22)) % (VH + 40)) - 20;
        _bp(ctx);
        _ar(ctx,sx, sy, 2.2 + (i % 3) * 1.1, 0, PI2);
        _f0(ctx);
      }
      _r(ctx);
    } else if (theme.isStorm) {
      _sv(ctx);
      _ss(ctx,'rgba(186, 230, 253, 0.42)');
      _lw(ctx,1.8); _lc(ctx,_RD);
      const t = world.time || 0;
      const span = rightV - leftV + 120;
      for (let i = 0; i < 34; i++) {
        const rx = leftV + ((i * 131 - t * 380) % span + span) % span;
        const ry = ((i * 89 + t * 620) % (VH + 60)) - 30;
        _ln(ctx, rx, ry, rx - 10, ry + 22);
      }
      _r(ctx);
    } else if (theme.isLava) {
      _sv(ctx);
      const t = world.time || 0;
      const span = rightV - leftV + 100;
      for (let i = 0; i < 26; i++) {
        const ex = leftV + ((i * 157 + _sn(t * 2 + i) * 24) % span + span) % span;
        const ey = VH - ((i * 83 + t * (70 + (i % 3) * 25)) % (VH + 40));
        _ci(ctx, ex, ey, 2 + (i % 3), i % 2 === 0 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(251, 146, 60, 0.80)');
      }
      _r(ctx);
    }
    if (world.level && world.level.lowGravity) {
      _sv(ctx);
      const t = world.time || 0;
      const span = rightV - leftV + 100;
      for (let i = 0; i < 20; i++) {
        const gx = leftV + ((i * 191) % span + span) % span;
        const gy = VH - ((i * 113 + t * 55) % (VH + 40));
        _ss(ctx,'rgba(34, 211, 238, 0.55)'); _lw(ctx,2);
        _bp(ctx); _ar(ctx,gx, gy, 3.5 + (i % 3), 0, PI2); _s0(ctx);
      }
      _r(ctx);
    }
    if (world.phase === _S0 && ((world.speed || 0) > 360 || world.feverTimer > 0)) {
      const isFev = world.feverTimer > 0;
      const spdAlpha = isFev ? 0.55 : _mn(0.28, (world.speed - 360) / 380);
      const t = world.time || 0;
      const span = rightV - leftV + 220;
      _sv(ctx);
      _ss(ctx,isFev ? `rgba(251, 146, 60, ${spdAlpha.toFixed(2)})` : `rgba(255, 255, 255, ${spdAlpha.toFixed(3)})`);
      _lw(ctx,isFev ? 3.2 : 2.2);
      _lc(ctx,_RD);
      for (let i = 0; i < (isFev ? 10 : 6); i++) {
        const sx = rightV + 110 - (((i * 211 + t * (world.speed * 2.1 + i * 35)) % span) + span) % span;
        const sy = 118 + ((i * 79) % _mx(120, GROUND_Y - 190));
        const len = (isFev ? 82 : 54) + (i % 3) * 28;
        _m2(ctx,sx, sy,sx + len, sy);
        _s0(ctx);
      }
      if (isFev) {
        const fw = 212; const fx = leftV + 16; const fy = 82;
        _rb(ctx, fx, fy, fw, 26, 13, 'rgba(15,23,42,0.88)', _H9, 2);
        _rb(ctx, fx + 4, fy + 4, _mx(14, (fw - 8) * _mn(1, world.feverTimer / 4.0)), 18, 9, _C16);
        _fs(ctx,_C5); _fn(ctx,`900 12px ${FONT}`); _ta(ctx,_AC);
        _ft(ctx,L('🔥 OVERLOAD FEVER!', '🔥 超载狂热冲刺!'), VW / 2, fy + 17.5);
      }
      _r(ctx);
    }
    // One-time gentle tactile micro-hints (auto-dismiss forever once player uses the mechanic!)
    if (showPlayHud && world.phase === _S1 && world.squadFilter !== 'thin' && world.people.length >= 2 && !world.hasDraggedCrew && world.time < 9) {
      const topP = world.people[world.people.length - 1];
      if (topP && !topP.fallen && !topP.flying) {
        const hx = ORIGIN_X + topP.p1.x; const hy = GROUND_Y + topP.p1.y - 46 + _sn(world.time * 5) * 4;
        _sv(ctx);
        _rb(ctx, hx - 58, hy - 14, 116, 22, 11, 'rgba(15,23,42,0.82)', _C2, 1.5);
        _fs(ctx,_C5); _fn(ctx,`900 10.5px ${FONT}`); _ta(ctx,_AC);
        _ft(ctx,L('✋ DRAG TO MOVE', '✋ 可拖拽微调'), hx, hy + 1);
        _r(ctx);
      }
    }
    if (showPlayHud && world.phase === _S0 && world.duckCharge >= 0.92 && world.level?.showJump !== false && !world.hasUsedCoilJump) {
      _sv(ctx);
      const pulse = 0.8 + 0.2 * _sn((world.time || 0) * 18);
      _rb(ctx, ORIGIN_X - 88, GROUND_Y - 238, 176, 24, 12, `rgba(14,165,233,${pulse.toFixed(2)})`, _C5, 2);
      _fs(ctx,_C1); _fn(ctx,`900 11px ${FONT}`); _ta(ctx,_AC);
      _ft(ctx,L('▲ RELEASE → SUPER JUMP!', '▲ 松手弹簧大跳!'), ORIGIN_X, GROUND_Y - 222);
      _r(ctx);
    }
    // Roof-level low-stamina warning so players watching the train never get blindsided by stamina exhaustion.
    if (showPlayHud && world.phase === _S0 && world.crouching && (world.stamina ?? 1) < 0.35) {
      _sv(ctx);
      const st = _mx(0, _mn(1, world.stamina ?? 0));
      const blink = 0.72 + 0.28 * _sn((world.time || 0) * 24);
      const bw = 136, bx = ORIGIN_X - bw / 2, by = GROUND_Y + TRAIN.roofY - 96;
      _rb(ctx, bx, by, bw, 22, 11, `rgba(220,38,38,${blink.toFixed(2)})`, _C5, 2);
      _rb(ctx, bx + 4, by + 16, _mx(6, (bw - 8) * st), 4, 2, _C5);
      _fs(ctx, _C1); _fn(ctx, `900 11px ${FONT}`); _ta(ctx, _AC);
      _ft(ctx, L('⚠ LOW STAMINA!', '⚠ 体力见底!'), ORIGIN_X, by + 13);
      _r(ctx);
    }
    this.drawSparksAndConfetti(ctx);
    if (showPlayHud) {
      this.drawPops(ctx);
    }
    if (this.photoFlash > 0) {
      _rf(ctx,leftV - 40,-20,rightV - leftV + 80,VH + 40,`rgba(255, 255, 255, ${_mn(0.82, (this.photoFlash / 0.48) * 0.85).toFixed(2)})`);
    }
    _r(ctx);

  }

  drawSkyAndParallax(ctx, world, theme, leftV, rightV, topV = 0) {
    const x0 = leftV - 160;
    const w = (rightV - leftV) + 320;
    const sky = _lg(ctx,0, -60, 0, GROUND_Y);
    _ac(sky,0, theme.sky[0]);
    _ac(sky,0.45, theme.sky[1]);
    _ac(sky,0.82, theme.sky[2]);
    _ac(sky,1, theme.sky[3]);
    const skyTop = Math.min(-140, topV - 20);
    _rf(ctx, x0, skyTop, w, GROUND_Y - skyTop, sky);

    // 夜晚星光点点（移除白天突兀的大圆太阳贴片，让天空更通透干净）
    if (theme.isNight) {
      _fs(ctx,'rgba(255, 255, 255, 0.72)');
      for (let i = 0; i < 28; i++) {
        const sx = leftV + ((i * 193) % _mx(800, rightV - leftV));
        const sy = 36 + (i * 53) % 210;
        const tw = 1.2 + _sn(world.time * 3 + i) * 0.7;
        _bp(ctx); _ar(ctx,sx, sy, _mx(0.6, tw), 0, PI2); _f0(ctx);
      }
    }

    // 蓬松多层插画白云（慢速视差）
    const cloudSpan = 520;
    const cloudOff = -((world.trainX * 0.06 + world.time * 6) % cloudSpan);
    const startCloud = _fl((x0 - cloudOff) / cloudSpan) * cloudSpan + cloudOff;
    _fs(ctx,theme.cloudColor);
    for (let x = startCloud; x < rightV + 560; x += cloudSpan) {
      this.drawCloud(ctx, x + 90, 128, 1.0);
      this.drawCloud(ctx, x + 335, 182, 0.78);
    }

    // 远景地标剪影：按关卡主题动态变化（摩天轮游乐园 / 跨海斜拉大桥 / 山谷大风车群 / 标准都市天际线），让每一站沿途风景绝不一成不变！
    const lvIdx = world.level.isEndless ? (((world.level.wave || 1) - 1) % 10) + 1 : (world.level.index || 1);
    const citySpan = 480;
    const cityOff = -(world.trainX * 0.10) % citySpan;
    const startCity = _fl((x0 - cityOff) / citySpan) * citySpan + cityOff;
    _fs(ctx,theme.cityColor);
    const bldgs = [[20, 96, 48], [76, 134, 42], [126, 82, 54], [210, 148, 46], [266, 104, 58], [344, 124, 44], [398, 92, 50]];
    for (let x = startCity; x < rightV + 520; x += citySpan) {
      if (lvIdx === 7) {
        // 第 7 关【横风跨海桥】：远景宏伟双塔斜拉跨海大桥剪影
        const tx = x + 150;
        const ty = GROUND_Y - 178;
        _rf(ctx, tx - 8, ty, 16, 154, theme.cityColor);
        _fr(ctx,tx + 180 - 8, ty, 16, 154);
        _fr(ctx,x, GROUND_Y - 56, citySpan, 10);
        _ss(ctx,theme.cityColor);
        _lw(ctx,2);
        for (let k = 1; k <= 4; k++) {
          _m2(ctx,tx, ty + 14,tx - k * 28, GROUND_Y - 52);
          _mt(ctx,tx, ty + 14); _lt(ctx,tx + k * 22, GROUND_Y - 52);
          _mt(ctx,tx + 180, ty + 14); _lt(ctx,tx + 180 - k * 22, GROUND_Y - 52);
          _mt(ctx,tx + 180, ty + 14); _lt(ctx,tx + 180 + k * 28, GROUND_Y - 52);
          _s0(ctx);
        }
      } else {
        for (const [bx, bh, bw] of bldgs) {
          _rr(ctx, x + bx, GROUND_Y - bh - 30, bw, bh + 30, 5);
          _f0(ctx);
          if (theme.isNight) {
            _fs(ctx,'rgba(254, 240, 138, 0.45)');
            for (let wy = GROUND_Y - bh - 16; wy < GROUND_Y - 56; wy += 16) {
              _fr(ctx,x + bx + 8, wy, 7, 8);
              _fr(ctx,x + bx + bw - 16, wy, 7, 8);
            }
            _fs(ctx,theme.cityColor);
          }
        }
        // 第 3/6/9 关：远景缓慢旋转的城市巨型摩天轮地标
        if (lvIdx === 3 || lvIdx === 6 || lvIdx === 9) {
          const wx = x + 185;
          const wy = GROUND_Y - 148;
          _sv(ctx);
          _ss(ctx,theme.isNight ? _X1 : theme.cityColor);
          _lw(ctx,3);
          _bp(ctx); _ar(ctx,wx, wy, 44, 0, PI2); _s0(ctx);
          _m2(ctx,wx - 24, GROUND_Y - 30,wx, wy); _lt(ctx,wx + 24, GROUND_Y - 30); _s0(ctx);
          _lw(ctx,1.6);
          for (let k = 0; k < 8; k++) {
            const a = world.time * 0.35 + (k / 8) * PI2;
            _bp(ctx); _mt(ctx,wx, wy); _lt(ctx,wx + _cs(a) * 44, wy + _sn(a) * 44); _s0(ctx);
          }
          _r(ctx);
          _fs(ctx,theme.cityColor);
        }
      }
    }

    // 圆润柔和的双层渐变丘陵（告别尖锐暗三角！）
    const hillSpan = 560;
    const farOff = -(world.trainX * 0.16) % hillSpan;
    const startFar = _fl((x0 - farOff) / hillSpan) * hillSpan + farOff;
    _fs(ctx,theme.hillFar);
    _bp(ctx);
    _mt(ctx,startFar, GROUND_Y);
    for (let x = startFar; x < rightV + 640; x += hillSpan) {
      _qc(ctx,x + hillSpan * 0.25, GROUND_Y - 122, x + hillSpan * 0.5, GROUND_Y - 56);
      _qc(ctx,x + hillSpan * 0.78, GROUND_Y - 102, x + hillSpan, GROUND_Y - 30);
    }
    _lt(ctx,rightV + 640, GROUND_Y);
    _cp(ctx); _f0(ctx);

    const nearSpan = 420;
    const nearOff = -(world.trainX * 0.28) % nearSpan;
    const startNear = _fl((x0 - nearOff) / nearSpan) * nearSpan + nearOff;
    _fs(ctx,theme.hillNear);
    _bp(ctx);
    _mt(ctx,startNear, GROUND_Y);
    for (let x = startNear; x < rightV + 500; x += nearSpan) {
      _qc(ctx,x + nearSpan * 0.3, GROUND_Y - 68, x + nearSpan * 0.55, GROUND_Y - 26);
      _qc(ctx,x + nearSpan * 0.82, GROUND_Y - 52, x + nearSpan, GROUND_Y - 14);
    }
    _lt(ctx,rightV + 500, GROUND_Y);
    _cp(ctx); _f0(ctx);

    // 第 5/7/8/10 关及有风关卡：近景丘陵上矗立迎风旋转的白色风力大风车群！
    if ((world.level.winds && world.level.winds.length > 0) || lvIdx === 4 || lvIdx === 8) {
      for (let x = startNear; x < rightV + 420; x += nearSpan) {
        const tx = x + 135;
        const ty = GROUND_Y - 118;
        _sv(ctx);
        _ss(ctx,theme.isNight ? 'rgba(226, 232, 240, 0.55)' : 'rgba(255, 255, 255, 0.78)');
        _lw(ctx,4);
        _ln(ctx, tx, GROUND_Y - 32, tx, ty);
        _lw(ctx,2.6);
        const rot = world.time * (world.activeWind ? 4.2 : 1.6) + x * 0.01;
        for (let b = 0; b < 3; b++) {
          const ang = rot + (b * PI2) / 3;
          _bp(ctx);
          _mt(ctx,tx, ty);
          _lt(ctx,tx + _cs(ang) * 34, ty + _sn(ang) * 34);
          _s0(ctx);
        }
        _r(ctx);
      }
    }

    // 铁路接触网电线杆 + 优雅弧形悬垂电线
    const poleSpan = 300;
    const poleOff = -(world.trainX * 0.82) % poleSpan;
    const startPole = _fl((x0 - poleOff) / poleSpan) * poleSpan + poleOff;
    _ss(ctx,theme.wireColor);
    _lw(ctx,1.6);
    for (let x = startPole; x < rightV + 340; x += poleSpan) {
      _bp(ctx);
      _mt(ctx,x, GROUND_Y - 216);
      _qc(ctx,x + poleSpan * 0.5, GROUND_Y - 196, x + poleSpan, GROUND_Y - 216);
      _s0(ctx);
    }
    _fs(ctx,theme.poleColor);
    for (let x = startPole; x < rightV + 340; x += poleSpan) {
      _fr(ctx,x - 2, GROUND_Y - 224, 5, 224);
      _fr(ctx,x - 12, GROUND_Y - 218, 26, 4);
    }
  }

  drawCloud(ctx, x, y, s) {
    _sv(ctx);
    _tr(ctx,x, y);
    _sc(ctx,s, s);
    _bp(ctx);
    _ar(ctx,0, 0, 26, 0, PI2);
    _ar(ctx,28, -8, 32, 0, PI2);
    _ar(ctx,60, 0, 24, 0, PI2);
    _ar(ctx,30, 8, 26, 0, PI2);
    _f0(ctx);
    _r(ctx);
  }

  drawTracksAndStation(ctx, world, theme, leftV, rightV, showPlayHud = false, bottomV = VH) {
    const x0 = leftV - 160;
    const w = (rightV - leftV) + 320;

    // 暖色插画站台地面直铺底边（不再用黑条压死底部！）
    _rf(ctx, x0, GROUND_Y - 2, w, 26, theme.ballast);

    const tieOff = -(world.trainX % 44);
    const startTie = _fl((x0 - tieOff) / 44) * 44 + tieOff;
    _fs(ctx,'rgba(100, 82, 68, 0.42)');
    for (let x = startTie; x < rightV + 160; x += 44) {
      _rr(ctx, x, GROUND_Y + 4, 20, 5, 1.5);
      _f0(ctx);
    }
    // 亮银金属双轨 + 高光
    _rf(ctx, x0, GROUND_Y - 3, w, 6, _C14);
    _rf(ctx, x0, GROUND_Y - 3, w, 2, _H7);

    const stX = ORIGIN_X - world.trainX;
    const finX = ORIGIN_X + world.level.distance - world.trainX;

    // 1) 站间野外路基与沿途草坪地面（发车离开站台后转为真实铁路沿线野外护坡，不再全程铺车站盲道地砖！）
    const isSunset = theme === SKY_THEMES.sunset;
    const embCurb = theme.isNight ? '#2A334A' : (isSunset ? '#B59B86' : '#C9BEA9');
    const embField = theme.isNight ? '#1E263B' : (isSunset ? '#7D697A' : '#8AB084');
    const embLine = theme.isNight ? 'rgba(148, 163, 184, 0.14)' : 'rgba(71, 85, 105, 0.16)';
    const tuftCol = theme.isNight ? 'rgba(148, 163, 184, 0.16)' : (isSunset ? _X2 : 'rgba(255, 255, 255, 0.24)');

    _rf(ctx, x0, GROUND_Y + 22, w, 24, embCurb);
    const groundH = Math.max(VH, bottomV) - GROUND_Y + 120;
    _rf(ctx, x0, GROUND_Y + 46, w, groundH, embField);

    // 路肩石缝与野外滚动草丛/里程纹理，强化行车速度感
    _fs(ctx,embLine);
    const embOff = -(world.trainX % 96);
    const startEmb = _fl((x0 - embOff) / 96) * 96 + embOff;
    for (let sx = startEmb; sx < rightV + 160; sx += 96) {
      _fr(ctx,sx, GROUND_Y + 25, 3, 18);
    }
    _fs(ctx,tuftCol);
    const tuftOff = -(world.trainX % 180);
    const startTuft = _fl((x0 - tuftOff) / 180) * 180 + tuftOff;
    for (let gx = startTuft; gx < rightV + 160; gx += 180) {
      _rr(ctx, gx + 18, GROUND_Y + 72, 26, 6, 3); _f0(ctx);
      _rr(ctx, gx + 96, GROUND_Y + 122, 34, 6, 3); _f0(ctx);
    }

    // 2) 仅在起点站台与终点站台区间绘制高站台石面、黄线盲道凸点与地砖透视线
    const dotOff = -(world.trainX % 14);
    const startDot = _fl((x0 - dotOff) / 14) * 14 + dotOff;
    const tileOff = -(world.trainX % 120);
    const startTile = _fl((x0 - tileOff) / 120) * 120 + tileOff;
    const drawPlatformSpan = (pLeft, pRight, clipLeftEdge, clipRightEdge) => {
      const cLeft = _mx(x0, pLeft);
      const cRight = _mn(x0 + w, pRight);
      if (cRight <= cLeft) return;
      _sv(ctx);
      _bp(ctx);
      ctx.rect(cLeft, GROUND_Y + 22, cRight - cLeft, groundH);
      _cl(ctx);

      _rf(ctx, cLeft, GROUND_Y + 22, cRight - cLeft, 24, theme.platformTop);
      _rf(ctx, cLeft, GROUND_Y + 24, cRight - cLeft, 6, _C2);
      _fs(ctx,'rgba(180, 83, 9, 0.35)');
      for (let dx = startDot; dx < cRight + 14; dx += 14) {
        if (dx + 6 >= cLeft) _fr(ctx,dx, GROUND_Y + 26, 6, 2);
      }
      _rf(ctx, cLeft, GROUND_Y + 44, cRight - cLeft, groundH, theme.platformBody);

      _ss(ctx,theme.isNight ? 'rgba(255,255,255,0.06)' : 'rgba(120, 96, 70, 0.14)');
      _lw(ctx,2);
      for (let x = startTile; x < cRight + 120; x += 120) {
        _m2(ctx,x, GROUND_Y + 44,x - 36, VH + 40);
        _s0(ctx);
      }
      for (const hy of [GROUND_Y + 106, GROUND_Y + 166]) {
        _m2(ctx,cLeft, hy,cRight, hy);
        _s0(ctx);
      }
      _rf(ctx, cLeft, VH - 16, cRight - cLeft, 16, theme.isNight ? 'rgba(15, 23, 42, 0.35)' : 'rgba(120, 96, 70, 0.13)');

      // 站台起止端收口斜面路缘，清晰过渡到野外路基
      _fs(ctx,'rgba(30, 41, 59, 0.32)');
      if (clipLeftEdge) _fr(ctx,pLeft, GROUND_Y + 22, 6, groundH);
      if (clipRightEdge) _fr(ctx,pRight - 6, GROUND_Y + 22, 6, groundH);
      _r(ctx);
    };

    const depRight = stX + 860;
    if (depRight > leftV - 40) {
      drawPlatformSpan(_mn(x0, stX - 960), depRight, false, true);
    }
    const arrLeft = finX - 540;
    if (arrLeft < rightV + 40) {
      drawPlatformSpan(arrLeft, _mx(rightV + 160, finX + 960), true, false);
    }

    // 精致插画感热闹火车站（站房进站口 + 立体雨棚钢架 + 挂钟 + 电子发车屏 + 广播喇叭 + 候车长椅 + 站台地贴！）
    if (stX > leftV - 920 && stX < rightV + 680) {
      _sv(ctx);
      _tr(ctx,stX, GROUND_Y);

      // A) 站台左侧背景：温暖砖白站房与「进站口 · 检票」门廊（呼应左侧涌入的候车人群！）
      const hallWall = theme.isNight ? '#24304B' : '#F3ECE0';
      const hallTrim = theme.isNight ? '#3B4A6B' : '#D9CCBA';
      _rb(ctx, -560, -174, 214, 172, 10, hallWall, 'rgba(30, 41, 59, 0.35)', 2);
      // 站房小斜檐顶
      _rb(ctx, -570, -184, 234, 16, 6, theme.isNight ? _C12 : '#B45309');
      // 站房拱门进站通道
      _rb(ctx, -492, -108, 78, 106, 12, theme.isNight ? _C0 : _C13);
      _rb(ctx, -486, -102, 66, 98, 9, theme.isNight ? _X2 : 'rgba(186, 230, 253, 0.45)');
      // 蓝底「进站口 · 检票」站牌
      _rb(ctx, -504, -142, 102, 24, 6, '#0284C7', _C8, 1.8);
      _fs(ctx,_C1); _fn(ctx,`900 11.5px ${FONT}`); _ta(ctx,_AC);
      _ft(ctx,L('TICKETS', '售票处'), -453, -126);
      // 左侧玻璃窗 + 站房检票小闸机立柱
      _rb(ctx, -546, -112, 38, 52, 6, theme.isNight ? 'rgba(254, 240, 138, 0.35)' : '#BAE6FD', hallTrim, 2);
      for (const gx of [-474, -432]) {
        _rf(ctx, gx - 4, -34, 8, 32, _C14);
        _ci(ctx, gx, -28, 2.8, _C4);
      }

      // B) 站台右侧背景：候车木长椅 + 竖式站台线路灯箱牌（左右平衡，低饱和不抢列车！）
      _rf(ctx, 374, -20, 5, 18, _C12); _fr(ctx,436, -20, 5, 18);
      _rb(ctx, 368, -28, 78, 10, 4, '#D97706');
      _rr(ctx, 370, -44, 74, 12, 4); _f0(ctx);
      _ss(ctx,_X3); _lw(ctx,1.6);
      _rr(ctx, 368, -28, 78, 10, 4); _s0(ctx);
      // 绿色站台小垃圾桶
      _rb(ctx, 456, -34, 18, 32, 4, _H12);
      _rb(ctx, 454, -38, 22, 6, 3, _C4);
      // 竖式线路指示灯箱牌
      _rf(ctx, 498, -120, 6, 118, _C13);
      _rb(ctx, 476, -158, 52, 64, 8, theme.isNight ? _C8 : '#FFFDF7', _C8, 2);
      _rb(ctx, 480, -154, 44, 16, 4, _C7);
      _fs(ctx,_C1); _fn(ctx,`900 10px ${FONT}`); _ta(ctx,_AC);
      _ft(ctx,'LINE 9½', 502, -142);
      _ln(ctx, 490, -126, 514, -126, '#0284C7', 2.4);
      for (const dx of [490, 502, 514]) {
        _ci(ctx, dx, -126, 3.5, dx === 502 ? _C2 : _C1);
        _st(ctx, '#0284C7', 1.5);
      }
      _fs(ctx,theme.isNight ? _C10 : _C12);
      _fn(ctx,`900 9px ${FONT}`);
      _ft(ctx,'PLAT 9½', 502, -104);

      // C) 立体雨棚立柱 + 斜撑三角钢架
      _rf(ctx, -348, -322, 14, 322, _C13);
      _fr(ctx,334, -322, 14, 322);
      _rf(ctx, -346, -322, 4, 322, _C11);
      _fr(ctx,336, -322, 4, 322);
      // 经典火车站斜撑钢梁
      _ss(ctx,_C13); _lw(ctx,5); _lc(ctx,_RD);
      _m2(ctx,-334, -276,-292, -320);
      _mt(ctx,334, -276); _lt(ctx,292, -320);
      _s0(ctx);

      // 悬挂暖光站台吊灯（雨棚下方，傍晚/夜间点亮暖黄光晕）
      for (const lampX of [-184, 184]) {
        _rf(ctx, lampX - 1.5, -322, 3, 14, _C13);
        _fs(ctx,_C8);
        _m2(ctx,lampX - 13, -304,lampX + 13, -304);
        _lt(ctx,lampX + 7, -310); _lt(ctx,lampX - 7, -310); _cp(ctx); _f0(ctx);
        _fs(ctx,theme.isNight ? _C5 : '#FEF9C3');
        _bp(ctx); _ar(ctx,lampX, -303, 5, 0, _PI); _f0(ctx);
        if (theme.isNight) {
          const lg = ctx.createRadialGradient(lampX, -296, 4, lampX, -272, 68);
          _ac(lg,0, 'rgba(254, 240, 138, 0.30)');
          _ac(lg,1, 'rgba(254, 240, 138, 0)');
          _fs(ctx,lg);
          _m2(ctx,lampX - 12, -302,lampX + 12, -302);
          _lt(ctx,lampX + 52, -230); _lt(ctx,lampX - 52, -230); _cp(ctx); _f0(ctx);
        }
      }

      // 雨棚左侧挂钟（真实走针的复古车站圆钟！）
      _rf(ctx, -260, -322, 4, 14, _C13);
      _ci(ctx, -258, -292, 17, _C1, _C8, 2.6);
      _ss(ctx,_C8); _lw(ctx,2); _lc(ctx,_RD);
      const minAng = -_PI / 2 + (world.time * 0.25);
      const hrAng = -_PI / 2 + 0.65; // 早高峰 8:15 感！
      _bp(ctx);
      _mt(ctx,-258, -292); _lt(ctx,-258 + _cs(hrAng) * 8, -292 + _sn(hrAng) * 8);
      _mt(ctx,-258, -292); _lt(ctx,-258 + _cs(minAng) * 12, -292 + _sn(minAng) * 12);
      _s0(ctx);
      _ci(ctx, -258, -292, 2.2, _C7);

      // 雨棚角落迷你广播大喇叭 + 柔和声波圈
      _fs(ctx,_C11); _ss(ctx,_C8); _lw(ctx,1.6);
      _m2(ctx,-332, -292,-318, -299); _lt(ctx,-318, -283); _cp(ctx);
      _f0(ctx); _s0(ctx);
      if (world.phase === _S1) {
        const waveCyc = (world.time * 0.9) % 2.4;
        if (waveCyc < 0.9) {
          _sv(ctx);
          _ga(ctx,(1 - waveCyc / 0.9) * 0.55);
          _ss(ctx,_C3); _lw(ctx,1.8);
          _bp(ctx); _ar(ctx,-316, -291, 6 + waveCyc * 18, -0.55, 0.55); _s0(ctx);
          _r(ctx);
        }
      }

      // 彩色遮雨棚顶（奶油白+红条）
      _rb(ctx, -378, -342, 756, 22, 8, _C8);
      _rb(ctx, -374, -339, 748, 12, 5, _H7);
      _fs(ctx,'#b65038');
      for (let ax = -360; ax < 350; ax += 60) {
        _fr(ctx,ax, -339, 28, 12);
      }

      // Enamel platform sign with a separate route number.
      _rb(ctx, -169, -331, 338, 46, 8, '#192b38');
      _rb(ctx, -167, -333, 334, 43, 7, '#174f52', '#192b38', 2.5);
      _rb(ctx, -161, -327, 322, 31, 5, null, '#dfc793', 1.4);
      const special = world.level.isDaily || world.level.isEndless;
      if (!special) {
        _rb(ctx, -157, -325, 49, 27, 4, '#ffbb42');
        _fs(ctx, '#192b38'); _fn(ctx, '900 20px ' + MONO); _ta(ctx, _AC);
        _ft(ctx, String(world.level.index || 1).padStart(2, '0'), -133, -305);
      }
      const signTitle = world.level.isDaily ? L(world.level.name.toUpperCase(), '每日快车挑战')
        : world.level.isEndless ? L('ENDLESS · ' + world.level.wave, '无尽 · 第 ' + world.level.wave + ' 波')
        : trStationTitle(world.level);
      _fs(ctx, '#fff1d5'); _fn(ctx, '900 21px ' + FONT); _ta(ctx, _AC);
      ctx.fillText(signTitle, special ? 0 : 25, -304, special ? 295 : 245);

      // (Platform REAR/FRONT ZONE watermarks removed in V6 — VIP golden carpet + crown is self-evident)

      for (const lx of [-210, 0, 210]) {
        const pulse = _sn(world.time * (world.phase === _S1 ? 3.5 : 14) + lx) > 0;
        _rb(ctx, lx - 10, 25, 20, 4, 2, world.phase === _S1 ? (pulse ? _C4 : _H12) : (pulse ? _C2 : '#EA580C'));
      }

      // 深夜春运关卡：雨棚悬挂暖红喜庆霓虹灯笼（对称布置在雨棚两端与主牌两侧，避开时钟与 LED 发车屏！）
      if (theme.isNight) {
        for (const lx of [-354, -172, 172, 354]) {
          const glow = 0.35 + 0.15 * _sn(world.time * 5 + lx);
          _ci(ctx, lx, -302, 22, `rgba(251, 146, 60, ${glow.toFixed(2)})`);
          _el(ctx, lx, -302, 10, 12, 0, _C7, _C8, 2);
          _rf(ctx, lx - 5, -315, 10, 3, _C2); _fr(ctx,lx - 5, -291, 10, 3);
        }
      }
      _r(ctx);
    }

    // 场景机制视觉 A：高架上下斜坡段路牌与地面坡向警示箭头（让玩家提前看到前方上坡/下坡！）
    for (const sl of (world.level.slopes || [])) {
      const sx = ORIGIN_X + sl.x - world.trainX;
      const ex = sx + sl.len;
      if (ex < leftV - 140 || sx > rightV + 200) continue;
      const isUp = (sl.grade || 0) > 0;
      _sv(ctx);
      // 铁轨旁发光斜坡导向带
      _rf(ctx, sx, GROUND_Y - 10, sl.len, 10, isUp ? 'rgba(249, 115, 22, 0.25)' : 'rgba(56, 189, 248, 0.25)');
      _fs(ctx,isUp ? _H9 : _C3);
      for (let ax = sx + 28; ax < ex - 24; ax += 90) {
        _bp(ctx);
        if (isUp) {
          _mt(ctx,ax - 28, GROUND_Y - 22.5); _lt(ctx,ax - 32.5, GROUND_Y - 14.5); _lt(ctx,ax - 23.5, GROUND_Y - 14.5);
        } else {
          _mt(ctx,ax - 28, GROUND_Y - 14.5); _lt(ctx,ax - 32.5, GROUND_Y - 22.5); _lt(ctx,ax - 23.5, GROUND_Y - 22.5);
        }
        _cp(ctx);
        _f0(ctx);
        _fn(ctx,`900 13px ${FONT}`);
        _ta(ctx,_AC);
        _ft(ctx,isUp ? L('UPHILL', '上坡') : L('BOOST', '加速'), ax + 4, GROUND_Y - 14);
      }
      // 坡头警示立牌
      if (sx > leftV - 80 && sx < rightV + 80) {
        _tr(ctx,sx, GROUND_Y);
        _rf(ctx, -3, -108, 6, 108, _C13);
        _rb(ctx, -44, -134, 88, 28, 8, isUp ? _C16 : '#0284C7', _C8, 2.2);
        _fs(ctx,_C1); _fn(ctx,`900 12px ${FONT}`); _ta(ctx,_AC);
        _ft(ctx,L(sl.label || (isUp ? 'UPHILL' : 'BOOST'), isUp ? '上坡' : '下坡加速'), 0, -116);
      }
      _r(ctx);
    }

    // 场景机制视觉 B：铁轨飞坡跳台（黄黑弹簧跳板 + 醒目「飞坡跳台」立牌！）
    for (const rp of (world.level.ramps || [])) {
      const rx = ORIGIN_X + rp.x - world.trainX;
      if (rx < leftV - 140 || rx > rightV + 200) continue;
      _sv(ctx);
      _tr(ctx,rx, GROUND_Y);
      // 铁轨上的黄色楔形跳板
      _fs(ctx,_C2);
      _ss(ctx,_C8); _lw(ctx,2.6);
      _m2(ctx,-28, 0,42, -20);
      _lt(ctx,52, 0);
      _cp(ctx);
      _f0(ctx); _s0(ctx);
      // 跳板下方的红黄弹簧支座
      _ss(ctx,_C7); _lw(ctx,3);
      _m2(ctx,16, 0,22, -7); _lt(ctx,14, -11); _lt(ctx,26, -15);
      _s0(ctx);
      // 飞坡立牌
      _rf(ctx, -3, -105, 6, 86, _C13);
      _fs(ctx,_C2);
      const rTxt = rp.label || '▲ BOOST RAMP';
      _fn(ctx,`900 11.5px ${FONT}`);
      const rw = _mx(96, _mt2(ctx,rTxt).width + 18);
      _rr(ctx, -rw / 2, -132, rw, 26, 8); _f0(ctx);
      _st(ctx, _C8, 2.2);
      _fs(ctx,_C8); _ta(ctx,_AC);
      _ft(ctx,rTxt, 0, -115);
      _r(ctx);
    }

    // 场景机制视觉 C：强逆风区入口立牌与地面风带（提前预警按住 DUCK / 放胖叔挡风！）
    for (const wd of (world.level.winds || [])) {
      const wx = ORIGIN_X + wd.x - world.trainX;
      const wEnd = wx + wd.len;
      if (wEnd < leftV - 140 || wx > rightV + 220) continue;
      _sv(ctx);
      _rf(ctx, wx, GROUND_Y - 12, wd.len, 12, 'rgba(56, 189, 248, 0.16)');
      if (wx > leftV - 100 && wx < rightV + 120) {
        _tr(ctx,wx, GROUND_Y);
        _rf(ctx, -3, -116, 6, 116, _C13);
        const wTxt = wd.label || '💨 HEADWIND · DUCK!';
        _fn(ctx,`900 11.5px ${FONT}`);
        const ww = _mx(122, _mt2(ctx,wTxt).width + 20);
        _rb(ctx, -ww / 2, -142, ww, 28, 8, _C15, _C0, 2.2);
        _fs(ctx,_C1); _ta(ctx,_AC);
        _ft(ctx,wTxt, 0, -124);
      }
      _r(ctx);
    }

    // 场景机制视觉 D：终点急刹地面红黄警戒区
    const tb = world.level.terminalBrake;
    const brakeSpan = tb ? _mn(tb.dist || 460, 480) : _mn(world.level.brakeDist || 360, 360);
    const bStartX = finX - brakeSpan;
    if (finX > leftV - 100 && bStartX < rightV + 180) {
      _sv(ctx);
      _rf(ctx, bStartX, GROUND_Y - 10, brakeSpan, 10, 'rgba(239, 68, 68, 0.22)');
      if (bStartX > leftV - 120 && bStartX < rightV + 140) {
        _tr(ctx,bStartX, GROUND_Y);
        _rf(ctx, -3, -104, 6, 104, _C13);
        _rb(ctx, -64, -130, 128, 26, 8, _C7, _C0, 2.2);
        _fs(ctx,_C5); _fn(ctx,`900 11px ${FONT}`); _ta(ctx,_AC);
        _ft(ctx,L('⚠ BRAKE · DUCK!', '⚠ 急刹 · 缩头'), 0, -113);
      }
      _r(ctx);
    }

    // 终点拱门 + 胜利庆祝高空烟花
    if (finX > leftV - 200 && finX < rightV + 320) {
      _sv(ctx);
      _tr(ctx,finX, GROUND_Y);
      _rf(ctx, -8, -310, 16, 310, '#059669');
      _rb(ctx, -86, -334, 172, 44, 12, '#10B981', _C8, 3);
      _fs(ctx,_C1);
      _fn(ctx,`900 19px ${FONT}`);
      _ta(ctx,_AC);
      _ft(ctx,L('FINISH!', '终点！'), 0, -305);

      // 过关到站时终点站上空绽放绚丽烟花！
      if (world.phase === 'arrived' && world.rankOf(world.finalScore).idx >= 1) {
        const bursts = [[-130, -390, _C2, 0], [110, -420, '#F472B6', 0.45], [-20, -445, _C3, 0.9]];
        for (const [fx, fy, fcol, off] of bursts) {
          const cyc = (world.settleTime + off) % 1.3;
          const r = 10 + cyc * 46;
          const a = _mx(0, 1 - cyc / 1.25);
          _sv(ctx);
          _ga(ctx,a);
          _ss(ctx,fcol); _lw(ctx,3); _lc(ctx,_RD);
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * PI2 + cyc * 0.3;
            _bp(ctx);
            _mt(ctx,fx + _cs(ang) * r * 0.55, fy + _sn(ang) * r * 0.55);
            _lt(ctx,fx + _cs(ang) * r, fy + _sn(ang) * r);
            _s0(ctx);
          }
          _r(ctx);
        }
      }
      _r(ctx);
    }
  }

  drawMidStopSignals(ctx, world, leftV, rightV) {
    for (const ms of world.midStopStates) {
      const sx = ORIGIN_X + ms.x - world.trainX;
      if (sx < leftV - 340 || sx > rightV + 340) continue;
      _sv(ctx);
      _tr(ctx,sx, GROUND_Y);
      const isGreen = ms.state === 'done' || (ms.boarding && !ms.requested);

      if (ms.boarding) {
        // Midway Waystation Platform Canopy & Sign behind train!
        _rf(ctx, -190, -296, 10, 296, _C12);
        _fr(ctx,140, -296, 10, 296);
        _rb(ctx, -230, -312, 420, 22, 8, _C0);
        _rb(ctx, -226, -309, 412, 12, 5, _C15);
        _fs(ctx,_C5);
        for (let ax = -212; ax < 170; ax += 52) _fr(ctx,ax, -309, 24, 12);
        _rb(ctx, -108, -286, 180, 30, 9, '#0284C7', _C5, 2.2);
        _fs(ctx,_C1); _fn(ctx,`900 13px ${FONT}`); _ta(ctx,_AC);
        _ft(ctx,L('★ WAYSTATION ★', '★ 中途补给站 ★'), -18, -266);
      }

      // 铁道道口红白条纹起落栏杆（红灯时放下拦路，放行后自动抬起！）
      _sv(ctx);
      _tr(ctx,0, -56);
      _rt(ctx,isGreen ? -1.25 : 0);
      _fs(ctx,_C1); _ss(ctx,_C8); _lw(ctx,2.2);
      _rr(ctx, -124, -6, 130, 12, 5); _f0(ctx);
      _sv(ctx); _cl(ctx);
      _fs(ctx,ms.boarding ? _C15 : _C7);
      for (let gx = -124; gx < 10; gx += 26) _fr(ctx,gx, -6, 13, 12);
      _r(ctx);
      _rr(ctx, -124, -6, 130, 12, 5); _s0(ctx);
      _r(ctx);

      // 信号灯立柱 + 灯箱
      _rf(ctx, -5, -245, 10, 245, _C13);
      _ci(ctx, 0, -56, 9, _C2, _C8, 2);
      _rb(ctx, -18, -280, 36, 68, 9, _C8, _C0, 2.5);

      const flashOn = _sn(world.time * 16) > 0;
      if (!isGreen && flashOn) {
        _ci(ctx, 0, -260, 24, ms.boarding ? 'rgba(14, 165, 233, 0.35)' : 'rgba(239, 68, 68, 0.35)');
      }
      _bp(ctx); _ar(ctx,0, -260, 10, 0, PI2);
      _fi(ctx,isGreen ? _C13 : (ms.boarding ? _C3 : (flashOn ? '#FF3B4E' : _H8)));
      _ci(ctx,0,-230,10,isGreen ? _C4 : _C13);

      if (!isGreen) {
        _fn(ctx,`900 15px ${FONT}`); _ta(ctx,_AC);
        _lw(ctx,4); _ss(ctx,_C8);
        const sigTxt = ms.boarding ? L('STOP · BOARD!', '停靠补给!') : 'STOP!';
        _stx(ctx,sigTxt, 0, -292);
        _fs(ctx,_C5); _ft(ctx,sigTxt, 0, -292);
      }
      _r(ctx);
    }
  }

  drawWindStreaks(ctx, world, leftV, rightV) {
    _sv(ctx);
    _ss(ctx,'rgba(255, 255, 255, 0.56)');
    _lw(ctx,2.8);
    _lc(ctx,_RD);
    const span = rightV - leftV + 220;
    for (let i = 0; i < 16; i++) {
      const seed = (i * 197.3 + world.time * 920) % span;
      const x = rightV + 80 - seed;
      const y = 95 + (i * 27) % 320;
      const len = 72 + (i % 4) * 28;
      _ln(ctx, x, y, x - len, y + 6);
    }
    // 强阵风区飞舞落叶与翻滚塑料袋（短视频一眼看出狂风来袭！）
    const leafCols = [_C4, _C16, _C2, '#84CC16'];
    for (let i = 0; i < 10; i++) {
      const seed = (i * 163.7 + world.time * 740) % span;
      const lx = rightV + 70 - seed;
      const ly = 120 + (i * 41) % 310 + _sn(world.time * 8 + i) * 18;
      _sv(ctx);
      _tr(ctx,lx, ly);
      _rt(ctx,world.time * 7 + i * 1.4);
      if (i % 4 === 0) {
        // 半透明翻滚早市红白塑料袋
        _fs(ctx,'rgba(255, 255, 255, 0.55)');
        _ss(ctx,'rgba(239, 68, 68, 0.65)'); _lw(ctx,1.6);
        _bp(ctx); _el(ctx,0, 0, 12, 8, 0, 0, PI2); _f0(ctx); _s0(ctx);
      } else {
        // 旋转绿/橘树叶
        _fs(ctx,leafCols[i % leafCols.length]);
        _ss(ctx,_C8); _lw(ctx,1.4);
        _bp(ctx); _el(ctx,0, 0, 8, 4.2, 0, 0, PI2); _f0(ctx); _s0(ctx);
      }
      _r(ctx);
    }
    _r(ctx);
  }

  trainPreview(tier, stretch, skin) {
    const key = tier.id + ':' + stretch;
    if (this.previewClass !== key) {
      this.previewClass = key;
      this.previewPaints = new Map();
    }
    if (this.previewPaints.has(skin.id)) return this.previewPaints.get(skin.id);
    const halfW = tier.halfW + stretch * (tier.stretchHalfW || 18);
    const shape = { ...TRAIN, halfW, tailW: tier.tailW, noseW: tier.noseW };
    const doorX = Math.round(halfW * 0.47);
    const canvas = document.createElement('canvas');
    canvas.width = 2 * halfW + shape.tailW + shape.noseW + 52;
    canvas.height = 246;
    const ctx = canvas.getContext('2d');
    ctx.translate(halfW + shape.tailW + 26, 224);
    const displayTrain = { trainTierObj: { ...tier, stretchLv: stretch }, trainX: 0, beatPhase: 0, gear: {} };
    this.drawTrainBody(ctx, displayTrain, skin, 0, shape, [-doorX, doorX]);
    this.previewPaints.set(skin.id, canvas);
    return canvas;
  }

  drawTrainBody(ctx, world, skinArg, doorHintTimer, shape = TRAIN, doors = DOOR_BAR_XS) {
    const { halfW, roofY, floorY, noseW, noseY, tailW, tailY } = shape;
    const h = floorY - roofY;
    const tierObj = world.trainTierObj || { tier: 0, id: 'wood', name: 'WOOD CART', stretchLv: 0 };
    const tier = tierObj.tier || 0;
    const stretchLv = tierObj.stretchLv || (world.upgrades && world.upgrades.trainStretch) || 0;
    const skin = (skinArg && skinArg.id !== 'classic') ? skinArg : { ...skinArg, ...tierObj };
    const pats = this.getTrainPatterns(ctx);
    const tNow = world.time || 0;

    // Ground shadow (Maglev emits pulsing cyan levitation aura on the rails!)
    if (tier >= 4) {
      const hoverGlow = 0.28 + 0.14 * _sn(tNow * 10);
      _el(ctx, 10, -2, halfW + 66, 15, 0, `rgba(34, 211, 238, ${hoverGlow.toFixed(2)})`);
      _el(ctx, 10, -2, halfW + 30, 7, 0, 'rgba(224, 242, 254, 0.35)');
    } else {
      _el(ctx, 4, -2, halfW + 46, 11, 0, 'rgba(15, 23, 42, 0.32)');
    }

    const gripLv = (world.upgrades && world.upgrades.gripLv) || 0;
    const springLv = (world.upgrades && world.upgrades.springLv) || 0;
    const staminaLv = (world.upgrades && world.upgrades.staminaLv) || 0;
    const totalUpLv = gripLv + springLv + staminaLv;

    // 1) UNDERBODY, WHEELS / BOGIES / HOVER THRUSTERS (Distinct per Train Class!)
    const wheelAngle = world.trainX / 22;
    const wheelXs = tier === 0
      ? (stretchLv >= 2 ? [-halfW + 44, 0, halfW - 44] : [-halfW + 42, halfW - 42])
      : tier === 1
        ? [-halfW + 46, -halfW * 0.14, halfW * 0.40, halfW + 18]
        : tier === 2
          ? [-halfW + 52, -halfW + 104, halfW - 104, halfW - 52]
          : [-halfW + 54, -halfW * 0.38, halfW * 0.38, halfW - 48];

    // Metro Express: dark articulated bogie frames around the twin wheel pairs
    if (tier === 2) {
      _sv(ctx);
      _rb(ctx, -halfW + 30, -26, 96, 16, 6, _C8, _C0, 2.4);
      _rr(ctx, halfW - 126, -26, 96, 16, 6); _f0(ctx); _s0(ctx);
      _r(ctx);
    }

    for (let wi = 0; wi < wheelXs.length; wi++) {
      const wx = wheelXs[wi];
      if (springLv > 0 && tier < 4) {
        _sv(ctx);
        _tr(ctx,wx, -34);
        const coilCol = springLv >= 4 ? _C2 : _H9;
        _ss(ctx,_C8); _lw(ctx,5.2); _lc(ctx,_RD);
        _m2(ctx,-6, -10,6, -6); _lt(ctx,-6, -2); _lt(ctx,6, 2); _lt(ctx,-6, 6);
        _s0(ctx);
        _st(ctx,coilCol,2.4 + _mn(1.4, springLv * 0.22));
        _r(ctx);
      }
      _sv(ctx);
      if (tier >= 4) {
        // Tier 4 HYPER MAGLEV: Sleek obsidian-titanium hover-thrusters (dark ink frame, glowing cyan levitation cone)
        const pulse = 0.72 + 0.28 * _sn(tNow * 14 + wx * 0.04);
        _tr(ctx,wx, -21);
        _fs(ctx,`rgba(34, 211, 238, ${(pulse * 0.50).toFixed(2)})`);
        _m2(ctx,-18, 2,18, 2); _lt(ctx,26, 19); _lt(ctx,-26, 19);
        _cp(ctx); _f0(ctx);
        _rb(ctx, -22, -9, 44, 14, 6, _C8, _C0, 2.6);
        _rf(ctx, -16, -6, 32, 2.2, _C6);
        _el(ctx, 0, 6, 16, 4.5, 0, `rgba(34, 211, 238, ${pulse.toFixed(2)})`);
        _el(ctx, 0, 5.5, 9, 2.5, 0, _C17);
      } else if (tier === 0) {
        // Tier 0 WOOD CART: Carved wooden spoke wheels!
        _tr(ctx,wx, -16);
        _ci(ctx,0,0,16,'#92400E');
        _st(ctx,'#3B1806',3.6);
        _rt(ctx,wheelAngle);
        _ss(ctx,'#FDE68A'); _lw(ctx,2.4);
        _m2(ctx,-11, 0,11, 0); _mt(ctx,0, -11); _lt(ctx,0, 11);
        _s0(ctx);
        _ci(ctx,0,0,4.2,'#5C2D0C');
      } else if (tier === 1) {
        // Tier 1 IRON STEAM: Big crimson spoked locomotive drive wheels + smaller pilot wheel up front!
        const isPilot = wi === wheelXs.length - 1;
        const wr = isPilot ? 14 : 21;
        _tr(ctx,wx, -wr);
        _ci(ctx,0,0,wr,'#991B1B');
        _st(ctx,_C9,4);
        _bp(ctx); _ar(ctx,0, 0, wr + 1.5, 0, PI2);
        _st(ctx,_C0,2.4);
        _rt(ctx,wheelAngle);
        // Steel counterweight crescent + 6 spokes
        _fs(ctx,_C13);
        _bp(ctx); _ar(ctx,0, 0, wr - 4, 0.25, 1.35); _lt(ctx,0, 0); _cp(ctx); _f0(ctx);
        _ss(ctx,_C5); _lw(ctx,2.2);
        for (let k = 0; k < 3; k++) {
          const a = (k * _PI) / 3;
          _bp(ctx);
          _mt(ctx,-_cs(a) * (wr - 4), -_sn(a) * (wr - 4));
          _lt(ctx,_cs(a) * (wr - 4), _sn(a) * (wr - 4));
          _s0(ctx);
        }
        _ci(ctx,0,0,5,_C2);
        _st(ctx, _C0, 1.6);
      } else {
        // Tier 2 Metro & Tier 3 Bullet: Precision steel transit wheels
        _tr(ctx,wx, -16);
        _ci(ctx,0,0,16,_C13);
        _st(ctx,_C10,3.5);
        _bp(ctx); _ar(ctx,0, 0, 17.5, 0, PI2);
        _st(ctx,_C0,2.2);
        _rt(ctx,wheelAngle);
        _ss(ctx,_C14); _lw(ctx,2.4);
        _m2(ctx,-10, 0,10, 0); _mt(ctx,0, -10); _lt(ctx,0, 10);
        _s0(ctx);
        _ci(ctx,0,0,4,skin.stripe);
      }
      _r(ctx);
    }

    // Tier 1 IRON STEAM: Reciprocating steel side-rod + steam piston cylinder!
    if (tier === 1) {
      const rx = _cs(wheelAngle) * 9;
      const ry = _sn(wheelAngle) * 9;
      _sv(ctx);
      // Main drive side-rod linking all 3 large drive wheels
      _ss(ctx,_C0); _lw(ctx,8.5); _lc(ctx,_RD);
      _m2(ctx,wheelXs[0] + rx, -21 + ry,wheelXs[2] + rx, -21 + ry);
      _s0(ctx);
      _st(ctx,_C9,4);
      // Angled piston rod entering front steam cylinder
      const cylX = halfW + 10;
      _ln(ctx, wheelXs[2] + rx, -21 + ry, cylX, -28, _C0, 6.5);
      _st(ctx,_C10,3);
      // Front iron steam piston cylinder
      _rb(ctx, cylX - 6, -37, 24, 18, 4, _C13, _C0, 2.6);
      _rf(ctx, cylX + 12, -35, 4, 14, _C2);
      _r(ctx);
    }

    // 2) TAIL & NOSE / UNIFIED STREAMLINED SHELLS
    if (tier === 0) {
      _rb(ctx, -halfW - tailW, tailY, tailW + 6, floorY - tailY, 5, pats.wood || '#92400E');
      _rb(ctx, -halfW - tailW, tailY, tailW + 6, floorY - tailY, 5, 'rgba(69, 26, 3, 0.24)', '#3B1806', 3);
    } else if (tier === 1) {
      _sv(ctx);
      _fs(ctx,_C8); _ss(ctx,_C0); _lw(ctx,2.4);
      _bp(ctx);
      _ar(ctx,-halfW - tailW * 0.55, tailY + 2, 14, _PI, 0);
      _ar(ctx,-halfW - tailW * 0.25, tailY - 3, 12, _PI, 0);
      _f0(ctx); _s0(ctx);
      _ci(ctx, -halfW - tailW * 0.52, tailY - 4, 4, _C12);
      _rb(ctx, -halfW - tailW, tailY, tailW + 6, floorY - tailY, 5, _C13, _C0, 3);
      _rf(ctx, -halfW - tailW + 3, tailY + 6, tailW - 2, 5, _C2);
      _r(ctx);
    } else if (tier === 2) {
      _sv(ctx);
      _rb(ctx, -halfW - 18, roofY + 12, 22, h - 18, 5, _C8);
      _ss(ctx,_C12); _lw(ctx,2);
      for (let ry = roofY + 20; ry < floorY - 12; ry += 12) {
        _ln(ctx, -halfW - 16, ry, -halfW - 2, ry);
      }
      _ss(ctx,_C0); _lw(ctx,2.6);
      _rr(ctx, -halfW - 18, roofY + 12, 22, h - 18, 5); _s0(ctx);
      _rb(ctx, -halfW - 15, floorY - 26, 6, 14, 3, _C7);
      _r(ctx);
    } else if (tier === 4) {
      // Plasma afterburner plumes emerging cleanly behind seamless Maglev tail cone
      _sv(ctx);
      const flameLen = (world.speed > 20 ? 42 : 16) + _sn(tNow * 32) * 7;
      for (const ny of [floorY - 44, floorY - 20]) {
        _fs(ctx,'rgba(34, 211, 238, 0.72)');
        _m2(ctx,-halfW - tailW + 8, ny - 9,-halfW - tailW - flameLen, ny);
        _lt(ctx,-halfW - tailW + 8, ny + 9);
        _cp(ctx); _f0(ctx);
        _fs(ctx,_C17);
        _m2(ctx,-halfW - tailW + 8, ny - 4.5,-halfW - tailW - flameLen * 0.5, ny);
        _lt(ctx,-halfW - tailW + 8, ny + 4.5);
        _cp(ctx); _f0(ctx);
      }
      _r(ctx);
    }

    // 3) NOSE SECTION (Tier 0 & Tier 1 keep distinct cab/boiler silhouettes; Tier 2/3/4 use unified shells!)
    if (tier === 0) {
      _rb(ctx, halfW - 4, noseY + 4, noseW + 4, floorY - noseY - 4, 8, pats.wood || '#B45309');
      _rb(ctx, halfW, noseY + 8, noseW - 4, 10, 4, 'rgba(255, 224, 175, 0.16)');
      _ss(ctx,'#3B1806'); _lw(ctx,3.2);
      _rr(ctx, halfW - 4, noseY + 4, noseW + 4, floorY - noseY - 4, 8); _s0(ctx);
      _ci(ctx, halfW + noseW - 6, noseY + 26, 9, _C5, '#3B1806', 2.4);
      _rb(ctx, halfW + noseW - 4, floorY - 14, 12, 14, 3, '#92400E', '#3B1806', 2.2);
    } else if (tier === 1) {
      const bY = roofY + 30;
      const bH = floorY - bY - 8;
      const bEnd = halfW + noseW - 14;
      _sv(ctx);
      const boilGrad = _lg(ctx,0, bY, 0, bY + bH);
      _ac(boilGrad,0, _C11);
      _ac(boilGrad,0.22, _C13);
      _ac(boilGrad,0.75, _C8);
      _ac(boilGrad,1, _C0);
      _rb(ctx, halfW - 6, bY, noseW - 4, bH, 10, boilGrad, _C0, 3.2);
      const brassV = _lg(ctx,0, bY, 0, bY + bH);
      _ac(brassV,0, _C5); _ac(brassV,0.5, '#D97706'); _ac(brassV,1, '#92400E');
      _rf(ctx, halfW + 8, bY + 2, 6, bH - 4, brassV);
      _fr(ctx,halfW + 30, bY + 2, 6, bH - 4);
      _fs(ctx,_C8); _ss(ctx,_C0); _lw(ctx,2.6);
      _bp(ctx); _el(ctx,bEnd + 4, bY + bH * 0.5, 9, bH * 0.44, 0, -_PI / 2, _PI / 2); _f0(ctx); _s0(ctx);
      _ci(ctx, bEnd + 7, bY + bH * 0.5, 4.5, _C2); _s0(ctx);
      _rb(ctx, halfW - 4, floorY - 12, noseW + 4, 12, 3, '#7F1D1D', _C0, 2.6);
      _fs(ctx,_C12); _ss(ctx,_C0); _lw(ctx,2.8);
      _m2(ctx,bEnd - 2, floorY - 30,bEnd + 30, floorY);
      _lt(ctx,bEnd - 2, floorY);
      _cp(ctx); _f0(ctx); _s0(ctx);
      _ss(ctx,_C2); _lw(ctx,2.2);
      for (let ci = 1; ci <= 3; ci++) {
        _m2(ctx,bEnd + 1, floorY - 26 + ci * 6,bEnd + ci * 7.5, floorY - 2);
        _s0(ctx);
      }
      const stX = halfW + 28;
      _fs(ctx,_C8); _ss(ctx,_C0); _lw(ctx,2.6);
      _m2(ctx,stX - 9, bY + 2,stX - 16, roofY - 26);
      _lt(ctx,stX + 16, roofY - 26);
      _lt(ctx,stX + 9, bY + 2);
      _cp(ctx); _f0(ctx); _s0(ctx);
      _rb(ctx, stX - 18, roofY - 31, 36, 9, 4, _C2); _s0(ctx);
      _fs(ctx,brassV); _ss(ctx,_C0); _lw(ctx,2.4);
      _bp(ctx); _ar(ctx,halfW + 6, bY + 2, 12, _PI, 0); _cp(ctx); _f0(ctx); _s0(ctx);
      _rb(ctx, bEnd - 6, bY - 12, 16, 16, 4, _C6); _s0(ctx);
      _ci(ctx, bEnd + 9, bY - 4, 8, '#FEF9C3'); _s0(ctx);
      _r(ctx);
    }

    // 肉鸽词条【风平浪静】进化外观
    if (world.hasPerk && world.hasPerk('calmWind')) {
      const shieldPulse = 0.55 + 0.25 * _sn(tNow * 6);
      _sv(ctx);
      _ga(ctx,shieldPulse);
      _ss(ctx,_C3); _lw(ctx,5);
      _bp(ctx); _ar(ctx,halfW + 10, -82, 86, -0.58 * _PI, 0.42 * _PI); _s0(ctx);
      _ss(ctx,_C17); _lw(ctx,2);
      _bp(ctx); _ar(ctx,halfW + 10, -82, 91, -0.52 * _PI, 0.36 * _PI); _s0(ctx);
      _r(ctx);
    }

    // 4) ROOF HARDWARE (Distinct per Train Class + Grows with Car Stretch Lv.0 -> Lv.2!)
    if (staminaLv > 0) {
      const tankX = halfW - 84;
      const tankY = roofY - 22;
      _rb(ctx, tankX, tankY, 30, 20, 7, staminaLv >= 4 ? _C3 : '#0284C7', _C8, 2.2);
      _rf(ctx, tankX + 6, tankY + 2, 5, 16, _C2); _fr(ctx,tankX + 19, tankY + 2, 5, 16);
    }
    if (tier === 0) {
      // Wood Cart: Little iron stovepipe + at Lv.2 XL, wooden corner safety posts!
      _rb(ctx, halfW - 40, roofY - 20, 14, 22, 3, _C12, _C8, 2.4);
      if (stretchLv >= 2) {
        _rb(ctx, -halfW + 10, roofY - 14, 10, 14, 2, '#92400E', '#3B1806', 2);
        _rr(ctx, halfW - 20, roofY - 14, 10, 14, 2); _f0(ctx); _s0(ctx);
      }
    } else if (tier === 1) {
      // Iron Steam: Gleaming brass steam whistle + extra sand dome at Stretch Lv.2 XL!
      _rb(ctx, halfW - 28, roofY - 16, 8, 16, 3, _C2, _C0, 2);
      if (stretchLv >= 2) {
        _bp(ctx); _ar(ctx,halfW - 62, roofY, 12, _PI, 0); _cp(ctx); _f0(ctx); _s0(ctx);
      }
    } else if (tier === 2) {
      // Metro Express: Sleek Roof HVAC AC Pods (scales 1 -> 2 -> 3 with stretchLv!) + Rear Folded Pantograph!
      const nPods = 1 + stretchLv;
      for (let pi = 0; pi < nPods; pi++) {
        const px = -halfW * 0.45 + pi * (halfW * 0.48);
        _rb(ctx, px - 24, roofY - 11, 48, 11, 4, _C10, _C8, 2.2);
        _rf(ctx, px - 16, roofY - 8, 32, 4, _C12);
      }
      // Folded diamond electric pantograph at rear
      _ss(ctx,_C13); _lw(ctx,2.4);
      _m2(ctx,-halfW + 30, roofY,-halfW + 48, roofY - 14);
      _lt(ctx,-halfW + 24, roofY - 22); _lt(ctx,-halfW + 56, roofY - 22);
      _s0(ctx);
    } else if (tier === 4 && stretchLv >= 2) {
      // Hyper Maglev XL: Dorsal gold-rimmed plasma stabilizer fin!
      _fs(ctx,_C0); _ss(ctx,_C6); _lw(ctx,2.4);
      _m2(ctx,-halfW + 24, roofY,-halfW - 14, roofY - 22); _lt(ctx,-halfW + 4, roofY);
      _cp(ctx); _f0(ctx); _s0(ctx);
    }

    // 5) MAIN HULL BODY — Seamless Unified Shells with Cylindrical 3D Specular & Shadow
    if (tier === 0) {
      _sv(ctx);
      _rr(ctx, -halfW, roofY, halfW * 2, h, 12);
      _fi(ctx,pats.wood || '#C68642');
      _cl(ctx);
      const shade = _lg(ctx,0, roofY, 0, floorY);
      _ac(shade,0, 'rgba(255, 232, 185, 0.30)');
      _ac(shade,0.14, 'rgba(69, 26, 3, 0.22)');
      _ac(shade,0.24, 'rgba(255, 255, 255, 0)');
      _ac(shade,0.76, 'rgba(69, 26, 3, 0.12)');
      _ac(shade,1, 'rgba(58, 22, 4, 0.55)');
      _rf(ctx, -halfW, roofY, halfW * 2, h, shade);
      _rf(ctx, -halfW, roofY + 14, halfW * 2, 14, 'rgba(92, 45, 12, 0.42)');
      _fs(ctx,'#3B1806');
      for (let nx = -halfW + 22; nx < halfW - 14; nx += 34) {
        _ci(ctx, nx, roofY + 21, 2.8, ctx.fillStyle);
      }
      if (stretchLv >= 1) {
        _rf(ctx, -halfW, roofY, 12, h, _C13);
        _fr(ctx,halfW - 12, roofY, 12, h);
      }
      _r(ctx);
      _ss(ctx,'#3B1806'); _lw(ctx,4.0);
      _rr(ctx, -halfW, roofY, halfW * 2, h, 12); _s0(ctx);
    } else if (tier === 1) {
      // === TIER 1: SATIN ENAMELED LOCOMOTIVE GREEN WITH PIANO-GLOSS SHADING ===
      _sv(ctx);
      _rr(ctx, -halfW, roofY, halfW * 2, h, 10);
      _fi(ctx,(skinArg && skinArg.id !== 'classic') ? skin.bodyTop : (pats.iron || '#166534'));
      _cl(ctx);
      const ironShade = _lg(ctx,0, roofY, 0, floorY);
      _ac(ironShade,0, 'rgba(255,255,255,0.26)');
      _ac(ironShade,0.18, 'rgba(255,255,255,0.04)');
      _ac(ironShade,0.68, 'rgba(0,0,0,0)');
      _ac(ironShade,1, 'rgba(15,23,42,0.56)');
      _rf(ctx, -halfW, roofY, halfW * 2, h, ironShade);
      _rf(ctx, -halfW + 10, roofY + 4, halfW * 2 - 20, 4, 'rgba(255,255,255,0.20)');
      const brass = _lg(ctx,0, roofY + 13, 0, roofY + 22);
      _ac(brass,0, _C5); _ac(brass,0.5, '#D97706'); _ac(brass,1, '#92400E');
      _rf(ctx, -halfW, roofY + 13, halfW * 2, 8, brass);
      _rf(ctx, -halfW, floorY - 14, halfW * 2, 14, '#7F1D1D');
      _r(ctx);
      _ss(ctx,_C0); _lw(ctx,3.8);
      _rr(ctx, -halfW, roofY, halfW * 2, h, 10); _s0(ctx);
    } else if (tier === 2) {
      // === TIER 2: SEAMLESS METRO EXPRESS BODY + SLOPED DRIVER CAB IN ONE CONTOUR ===
      const cabW = noseW + 4;
      const traceMetro = () => {
        _m2(ctx,-halfW + 12, roofY,halfW + cabW - 18, roofY + 3);
        _qc(ctx,halfW + cabW + 4, roofY + 18, halfW + cabW + 4, floorY - 14);
        _qc(ctx,halfW + cabW + 4, floorY, halfW + cabW - 10, floorY);
        _lt(ctx,-halfW + 12, floorY);
        _qc(ctx,-halfW, floorY, -halfW, floorY - 12);
        _lt(ctx,-halfW, roofY + 12);
        _qc(ctx,-halfW, roofY, -halfW + 12, roofY);
        _cp(ctx);
      };
      _sv(ctx);
      traceMetro();
      _fi(ctx,pats.brushed || _C9);
      _cl(ctx);
      _rf(ctx, -halfW, roofY + 86, halfW * 2 + cabW + 10, h - 86, skin.bodyTop);
      _rf(ctx, -halfW, floorY - 16, halfW * 2 + cabW + 10, 16, skin.bodyBot);
      _rf(ctx, -halfW, roofY + 80, halfW * 2 + cabW + 10, 7, skin.stripe);
      _rf(ctx, -halfW, roofY, halfW * 2 + cabW + 10, 15, skin.bodyTop);
      // Soft skylight curvature highlight along roof edge
      const mGrad = _lg(ctx,0, roofY, 0, floorY);
      _ac(mGrad,0, _X4);
      _ac(mGrad,0.25, 'rgba(255,255,255,0)');
      _ac(mGrad,1, 'rgba(15,23,42,0.22)');
      _rf(ctx, -halfW, roofY, halfW * 2 + cabW + 10, h, mGrad);
      // Cab front features (LED matrix, windshield, headlight) seamlessly inside same shell
      _rb(ctx, halfW + 4, roofY + 19, cabW - 22, 13, 4, _C0);
      _fs(ctx,_C2); _fn(ctx,`900 8px ${MONO}`); _ta(ctx,_AC);
      _ft(ctx,'9½ EXP', halfW + 4 + (cabW - 22) / 2, roofY + 28.5);
      _fs(ctx,_C8); _ss(ctx,_C0); _lw(ctx,2.2);
      _m2(ctx,halfW + 6, roofY + 36,halfW + cabW - 10, roofY + 36);
      _lt(ctx,halfW + cabW - 2, roofY + 74);
      _lt(ctx,halfW + 6, roofY + 74);
      _cp(ctx); _f0(ctx); _s0(ctx);
      _fs(ctx,'rgba(186, 230, 253, 0.34)');
      _m2(ctx,halfW + 13, roofY + 38,halfW + 24, roofY + 38);
      _lt(ctx,halfW + 17, roofY + 72); _lt(ctx,halfW + 8, roofY + 72);
      _cp(ctx); _f0(ctx);
      _rb(ctx, halfW + cabW - 18, floorY - 30, 14, 9, 4, _C5, _C0, 2);
      _r(ctx);
      traceMetro();
      _st(ctx, _C0, 3.6);
    } else if (tier === 3) {
      // === TIER 3: SINGLE SEAMLESS SHINKANSEN AERODYNAMIC SHELL (Tail + Cabin + Nose) ===
      const traceBullet = () => {
        _m2(ctx,-halfW + 4, roofY,halfW - 4, roofY);
        ctx.bezierCurveTo(halfW + noseW * 0.36, roofY + 4, halfW + noseW * 0.72, roofY + 42, halfW + noseW + 14, floorY - 14);
        _qc(ctx,halfW + noseW + 18, floorY, halfW + noseW - 2, floorY);
        _lt(ctx,-halfW - tailW + 14, floorY);
        _qc(ctx,-halfW - tailW, floorY, -halfW - tailW, floorY - 14);
        _qc(ctx,-halfW - tailW * 0.72, roofY + 8, -halfW + 4, roofY);
        _cp(ctx);
      };
      _sv(ctx);
      // Swept dorsal tail fin behind shell
      _fs(ctx,'#0284C7'); _ss(ctx,_C0); _lw(ctx,2.6);
      _m2(ctx,-halfW + 16, roofY + 2,-halfW - 18, roofY - 22);
      _lt(ctx,-halfW - 2, roofY + 2);
      _cp(ctx); _f0(ctx); _s0(ctx);
      _r(ctx);

      _sv(ctx);
      traceBullet();
      _fi(ctx,(skinArg && skinArg.id !== 'classic') ? skin.bodyTop : (pats.brushed || _H7));
      _cl(ctx);
      const bGrad = _lg(ctx,0, roofY, 0, floorY);
      _ac(bGrad,0, 'rgba(255,255,255,0.75)');
      _ac(bGrad,0.24, 'rgba(255,255,255,0.08)');
      _ac(bGrad,0.75, 'rgba(15,23,42,0.08)');
      _ac(bGrad,1, 'rgba(15,23,42,0.34)');
      _rf(ctx, -halfW - tailW - 10, roofY, halfW * 2 + tailW + noseW + 30, h, bGrad);
      // Continuous window band + seamless swept cobalt/cyan aero stripe
      _rf(ctx, -halfW, roofY + 26, halfW * 2 - 4, 44, _C8);
      _ss(ctx,'#0284C7'); _lw(ctx,10);
      _m2(ctx,-halfW - tailW, floorY - 22,-halfW, roofY + 72);
      _lt(ctx,halfW - 6, roofY + 72);
      _qc(ctx,halfW + noseW * 0.45, roofY + 76, halfW + noseW + 12, floorY - 18);
      _s0(ctx);
      _ss(ctx,_C3); _lw(ctx,3.5);
      _m2(ctx,-halfW - tailW, floorY - 13,-halfW, roofY + 83);
      _lt(ctx,halfW - 6, roofY + 83);
      _qc(ctx,halfW + noseW * 0.45, roofY + 86, halfW + noseW + 10, floorY - 10);
      _s0(ctx);
      _rf(ctx, -halfW - tailW, floorY - 14, halfW * 2 + tailW + noseW + 20, 14, _C12);
      // Flush cockpit canopy & xenon headlight
      _fs(ctx,_C0); _ss(ctx,_C3); _lw(ctx,2);
      _bp(ctx);
      _mt(ctx,halfW + 4, roofY + 20);
      _qc(ctx,halfW + noseW * 0.42, roofY + 22, halfW + noseW * 0.56, roofY + 46);
      _lt(ctx,halfW + 8, roofY + 48);
      _cp(ctx); _f0(ctx); _s0(ctx);
      _ln(ctx, halfW + 14, roofY + 26, halfW + noseW * 0.42, roofY + 34, 'rgba(224, 242, 254, 0.72)', 2.4);
      _el(ctx, halfW + noseW - 8, floorY - 22, 10, 4, -0.35, _C5, _C0, 1.8);
      _r(ctx);
      traceBullet();
      _st(ctx, _C0, 3.6);
    } else {
      // === TIER 4: SEAMLESS HYPER MAGLEV SATIN-OBSIDIAN TITANIUM SHELL (Zero Checkerboard, Zero Yellow Outline!) ===
      const traceMaglev = () => {
        _m2(ctx,-halfW + 6, roofY,halfW - 6, roofY);
        ctx.bezierCurveTo(halfW + noseW * 0.42, roofY + 8, halfW + noseW * 0.78, roofY + 56, halfW + noseW + 18, floorY - 12);
        _qc(ctx,halfW + noseW + 20, floorY, halfW + noseW - 4, floorY);
        _lt(ctx,-halfW - tailW + 6, floorY);
        _lt(ctx,-halfW - tailW + 10, roofY + 24);
        _qc(ctx,-halfW - tailW * 0.35, roofY + 2, -halfW + 6, roofY);
        _cp(ctx);
      };
      _sv(ctx);
      traceMaglev();
      _fi(ctx,pats.carbon || _C0);
      _cl(ctx);
      // Cylindrical 3D metallic sheen + subtle cyan levitation bounce glow on lower skirt
      const mShade = _lg(ctx,0, roofY, 0, floorY);
      _ac(mShade,0, 'rgba(148, 163, 184, 0.34)');
      _ac(mShade,0.14, 'rgba(255, 255, 255, 0.08)');
      _ac(mShade,0.50, 'rgba(15, 23, 42, 0.25)');
      _ac(mShade,0.88, 'rgba(2, 6, 23, 0.55)');
      _ac(mShade,1, 'rgba(34, 211, 238, 0.24)');
      _rf(ctx, -halfW - tailW - 10, roofY, halfW * 2 + tailW + noseW + 36, h, mShade);
      // Crisp top bevel specular highlight
      _rf(ctx, -halfW + 10, roofY + 3, halfW * 2 - 20, 4, 'rgba(226, 232, 240, 0.22)');
      // Subtle recessed champagne-gold upper trim line (thin & refined!)
      const goldTrim = _lg(ctx,-halfW, 0, halfW + noseW, 0);
      _ac(goldTrim,0, '#D97706'); _ac(goldTrim,0.5, '#FDE68A'); _ac(goldTrim,1, _C6);
      _rf(ctx, -halfW - tailW, roofY + 12, halfW * 2 + tailW + noseW, 3, goldTrim);
      _fr(ctx,-halfW - tailW, floorY - 10, halfW * 2 + tailW + noseW, 3);
      // Continuous glowing cyan plasma energy conduit seamlessly sweeping into nose blade
      const pPulse = 0.72 + 0.28 * _sn(tNow * 8);
      _ss(ctx,`rgba(34, 211, 238, ${pPulse.toFixed(2)})`);
      _lw(ctx,4);
      _m2(ctx,-halfW - tailW + 8, floorY - 20,halfW - 4, floorY - 20);
      _qc(ctx,halfW + noseW * 0.55, floorY - 22, halfW + noseW + 12, floorY - 12);
      _s0(ctx);
      // Holographic cyan panoramic cockpit visor
      _fs(ctx,'#083344'); _ss(ctx,'#22D3EE'); _lw(ctx,2.2);
      _bp(ctx);
      _mt(ctx,halfW + 2, roofY + 18);
      _qc(ctx,halfW + noseW * 0.48, roofY + 24, halfW + noseW * 0.64, roofY + 54);
      _lt(ctx,halfW + 6, roofY + 54);
      _cp(ctx); _f0(ctx); _s0(ctx);
      _ln(ctx, halfW + 14, roofY + 25, halfW + noseW * 0.48, roofY + 36, 'rgba(224, 242, 254, 0.68)', 2);
      // Bright cyan plasma core headlight
      _el(ctx, halfW + noseW - 2, floorY - 18, 12, 3.6, -0.25, _C17);
      _r(ctx);
      // Unified deep comic ink outline matching entire game style!
      traceMaglev();
      _st(ctx, _C0, 3.6);
    }

    // Roof top trim (Wood Cart = wooden deck planks! Others = metal / icy / grip treads)
    if (tier === 0 && !(world.level && world.level.icyRoof) && gripLv === 0) {
      _rb(ctx, -halfW + 6, roofY - 5, halfW * 2 - 12, 8, 3, '#B45309', '#451A03', 2.2);
      for (let rx = -halfW + 30; rx < halfW - 20; rx += 32) {
        _ln(ctx, rx, roofY - 5, rx, roofY + 3);
      }
    } else {
      ctx.fillStyle = world.level && world.level.icyRoof
        ? '#BAE6FD'
        : (gripLv >= 1 ? _C2 : skin.accent);
      _rr(ctx, -halfW + 10, roofY - 4, halfW * 2 - 20, 7, 3); _f0(ctx);
      _st(ctx, _C8, 2);
    }

    if (skinArg && skinArg.id !== 'classic') {
      const sideY = floorY - 40;
      _rb(ctx, -halfW + 10, sideY, halfW * 2 - 20, 29, 6, skin.bodyTop, skin.bodyBot, 2);
      _rf(ctx, -halfW + 16, sideY + 18, halfW * 2 - 32, 5, skin.stripe);
    }

    // Heavy-duty coil springs visual upgrade
    if (springLv > 0 && tier < 4) {
      _sv(ctx);
      const sCol = springLv >= 3 ? _C3 : _C2;
      for (const sx of wheelXs) {
        _ss(ctx,_C0); _lw(ctx,5.5);
        _m2(ctx,sx - 6, floorY - 2,sx + 6, floorY + 3);
        _lt(ctx,sx - 6, floorY + 8); _lt(ctx,sx + 6, floorY + 13);
        _s0(ctx);
        _st(ctx,sCol,2.8);
      }
      _r(ctx);
    }

    // Anti-slip roof treads
    if (gripLv > 0 || world.gear.superGrip) {
      _sv(ctx);
      _rr(ctx, -halfW + 12, roofY - 4, halfW * 2 - 24, 7, 3);
      _cl(ctx);
      _fs(ctx,world.gear.superGrip ? 'rgba(255,255,255,0.55)' : _C8);
      const step = gripLv >= 3 ? 18 : 26;
      for (let gx = -halfW + 14; gx < halfW - 14; gx += step) {
        _m2(ctx,gx, roofY - 4,gx + 7, roofY - 4);
        _lt(ctx,gx + 2, roofY + 3); _lt(ctx,gx - 5, roofY + 3);
        _cp(ctx); _f0(ctx);
      }
      _r(ctx);
    }

    // 6) RECESSED WINDOWS & BESPOKE DOORS FOR ALL 5 TIERS (Grab poles NEVER overlap windows!)
    const winW = tier === 0 ? 48 : (tier === 3 ? 66 : 56);
    const winH = tier === 0 ? 38 : (tier === 3 ? 36 : 44);
    const winY = tier === 0 ? roofY + 40 : (tier === 3 ? roofY + 30 : roofY + 28);
    const gapW = tier === 3 ? 12 : 14;
    const nWins = _mx(3, _fl((halfW * 2 - 44) / (winW + gapW)));
    const winSpan = nWins * (winW + gapW) - gapW;
    const winStartX = -winSpan / 2;

    for (let i = 0; i < nWins; i++) {
      const wx = winStartX + i * (winW + gapW);
      const wMid = wx + winW * 0.5;
      if (doors.some((dx) => _ab(wMid - dx) < winW * 0.5 + 18)) continue;
      const traceWinPath = () => {
        if (tier === 1) {
          _m2(ctx,wx, winY + winH,wx, winY + 14);
          _qc(ctx,wx + winW / 2, winY - 4, wx + winW, winY + 14);
          _lt(ctx,wx + winW, winY + winH);
          _cp(ctx);
        } else if (tier === 4) {
          _m2(ctx,wx + 7, winY,wx + winW, winY);
          _lt(ctx,wx + winW - 7, winY + winH); _lt(ctx,wx, winY + winH);
          _cp(ctx);
        } else {
          _rr(ctx, wx, winY, winW, winH, tier === 0 ? 4 : (tier === 3 ? 6 : 8));
        }
      };
      _sv(ctx);
      traceWinPath();
      _fi(ctx,tier === 0 ? '#451A03' : (tier === 4 ? '#082F49' : _C8));
      _sv(ctx); _cl(ctx);
      for (let k = 0; k < 4; k++) {
        const f = WINDOW_FACES[(i * 4 + k) % WINDOW_FACES.length];
        const fx = wx + winW * 0.5 + f.dx;
        const fy = winY + winH * 0.56 + f.dy;
        _fs(ctx,f.shirt);
        _bp(ctx); _ar(ctx,fx, fy + 15, f.r * 1.15, _PI, 0); _f0(ctx);
        _ci(ctx, fx, fy, f.r, f.tone);
        _rf(ctx, fx - 3.5, fy - 2, 1.8, 1.8, _C8);
        _fr(ctx,fx + 1.7, fy - 2, 1.8, 1.8);
      }
      // Subtle recessed interior top shadow + cool glass tint so silhouettes sit naturally BEHIND glass!
      const glTint = _lg(ctx,0, winY, 0, winY + winH);
      _ac(glTint,0, 'rgba(15, 23, 42, 0.36)');
      _ac(glTint,0.24, tier === 4 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(186, 230, 253, 0.20)');
      _ac(glTint,1, 'rgba(15, 23, 42, 0.22)');
      _rf(ctx, wx - 4, winY, winW + 8, winH, glTint);
      if (tier === 0) {
        _rf(ctx, wx, winY + winH - 10, winW, 5, '#92400E');
        _ss(ctx,'#451A03'); _lw(ctx,1.5); _sr(ctx,wx, winY + winH - 10, winW, 5);
      } else {
        _fs(ctx,tier === 4 ? 'rgba(125,211,252,0.28)' : _X4);
        _m2(ctx,wx + 12, winY,wx + 23, winY);
        _lt(ctx,wx + 9, winY + winH); _lt(ctx,wx - 2, winY + winH);
        _cp(ctx); _f0(ctx);
      }
      _r(ctx);
      traceWinPath();
      _st(ctx,tier === 0 ? '#5C2D0C' : (tier === 1 ? '#D97706' : (tier === 4 ? _C3 : _C0)),tier === 0 ? 3.2 : 2.4);
      _r(ctx);
    }

    // Bespoke Recessed Doors at DOOR_BAR_XS across ALL 5 Train Classes!
    for (const dx of doors) {
      _sv(ctx);
      if (tier === 0) {
        _rb(ctx, dx - 18, roofY + 26, 36, h - 30, 4, '#78350F', '#3B1806', 2.4);
        _rf(ctx, dx - 16, roofY + 38, 12, 4, _C13); _fr(ctx,dx - 16, floorY - 22, 12, 4);
      } else if (tier === 1) {
        _rb(ctx, dx - 19, roofY + 24, 38, h - 28, 6, '#7F1D1D', _C0, 2.4);
        _ci(ctx, dx, roofY + 46, 9, _C8, '#D97706', 2);
      } else if (tier === 2) {
        _rb(ctx, dx - 22, roofY + 20, 44, h - 24, 6, _C10, _C0, 2.4);
        _rb(ctx, dx - 17, roofY + 26, 15, 42, 4, _C8);
        _rr(ctx, dx + 2, roofY + 26, 15, 42, 4); _f0(ctx);
        _ln(ctx, dx, roofY + 20, dx, floorY - 4, _C0, 2);
        _rf(ctx, dx - 20, floorY - 10, 40, 5, _C2);
        _ci(ctx, dx, roofY + 13, 3.2, _C4);
      } else if (tier === 3) {
        _rb(ctx, dx - 19, roofY + 22, 38, h - 28, 8, _C9, _C0, 2.2);
        _rb(ctx, dx - 8, roofY + 30, 16, 30, 5, _C0);
        _rf(ctx, dx - 17, roofY + 70, 34, 8, '#0284C7');
      } else {
        _rb(ctx, dx - 20, roofY + 20, 40, h - 26, 8, _C8, _C0, 2.4);
        _ss(ctx,'rgba(245, 158, 11, 0.72)'); _lw(ctx,1.6);
        _rr(ctx, dx - 17, roofY + 23, 34, h - 32, 6); _s0(ctx);
        _rf(ctx, dx - 10, roofY + 26, 20, 3, '#22D3EE');
      }
      _r(ctx);
    }

    // 7) DOOR GRAB POLES (Gecko Cling Anchors cleanly centered on door frames)
    const isAcrobatNext = (world.phase === _S1 || world.phase === _S2) && (
      world.squadFilter === _S4 ||
      (world.squadFilter === 'mix' && (
        (world.queue && world.queue[0] === _S4) ||
        ((!world.queue || world.queue.length === 0) && world.pool && world.pool.acrobat > 0)
      ))
    );
    for (const dx of doors) {
      _sv(ctx);
      if (doorHintTimer > 0 || isAcrobatNext) {
        const glowA = 0.28 + 0.36 * _sn(tNow * 10);
        _ss(ctx,`rgba(74, 222, 128, ${glowA.toFixed(2)})`);
        _lw(ctx,18); _lc(ctx,_RD);
        _ln(ctx, dx, -118, dx, -56);
      }
      _ss(ctx,tier === 0 ? '#3B1806' : _C0); _lw(ctx,8.0); _lc(ctx,_RD);
      _ln(ctx, dx, -118, dx, -56);
      _st(ctx, tier === 0 ? '#D97706' : (tier === 4 ? _C3 : (tier === 2 ? _H7 : skin.stripe)), 3.8);
      _r(ctx);
    }

    // Subtle metallic hull nameplate (low-contrast model badge so it never competes with train body!)
    _fs(ctx,tier === 3 ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.46)');
    _fn(ctx,`800 9.5px ${FONT}`);
    _ta(ctx,_AC);
    const lenPrefix = stretchLv === 2 ? L('XL ', '超长·') : (stretchLv === 1 ? L('LONG ', '加长·') : '');
    const modTag = totalUpLv > 0 ? ` · LV+${totalUpLv}` : '';
    _ft(ctx,`${lenPrefix}${trTierName(tierObj) || 'OVERLOAD EXPRESS'}${modTag}`, 0, floorY - 11);
  }

  drawAnchors(ctx, world, showPlayHud = true) {
    const pulse = 0.5 + 0.5 * _sn(world.beatPhase * PI2);
    const gap = world.level && world.level.roofGap;
    const isBoarding = world.phase === _S1 || world.phase === _S2;

    // 1) 若本关存在「车顶通风天窗断口」（第4/7/10关），在车顶中央绘制醒目的天窗百叶禁区（提示需竹竿跨缝拉索！）
    if (gap) {
      const gx = gap.minX;
      const gw = gap.maxX - gap.minX;
      const gy = TRAIN.roofY - 11;
      _sv(ctx);
      _fs(ctx,_C8);
      _rr(ctx, gx, gy, gw, 12, 4);
      _f0(ctx);
      _st(ctx,_C6,2);
      // 百叶斜纹
      _ss(ctx,_C11);
      _lw(ctx,1.6);
      for (let sx = gx + 8; sx < gx + gw - 6; sx += 10) {
        _m2(ctx,sx, gy + 2,sx - 4, gy + 10);
        _s0(ctx);
      }
      if (isBoarding) {
        _fs(ctx,_C5);
        _fn(ctx,`900 10px ${FONT}`);
        _ta(ctx,_AC);
        _ft(ctx,L('GAP · SPAN WITH STRETCHY', '车顶缺口 · 用竹竿搭桥'), 0, gy - 4);
      }
      _r(ctx);
    }

    // 2) 绘制车顶乐高凸粒锚点（天窗断口内不画锚点）
    for (const a of TRAIN_ANCHORS) {
      if (a.kind !== 'roof') continue;
      if (gap && a.x >= gap.minX && a.x <= gap.maxX) continue;
      _ci(ctx,a.x,a.y,isBoarding ? 3.4 + pulse * 0.6 : 2.5,_C5);
      _st(ctx, '#B45309', 1.2);
    }

    // 3) 布阵期：仅当角色有库存且负重允许时，绘制未被占用的空卡槽（放人后自动隐藏，绝不穿帮！）
    const selId = world.squadFilter;
    const canPlaceSel = selId && selId !== 'mix'
      && (typeof world.getStock !== 'function' || world.getStock(selId) > 0)
      && (typeof world.canAffordWeight !== 'function' || world.canAffordWeight(selId));
    if (showPlayHud && isBoarding && canPlaceSel && selId !== 'thin' && typeof world.getLegoSlots === 'function') {
      const slots = world.getLegoSlots(selId);
      if (slots && slots.length) {
        const t = world.time || 0;
        const breathe = 0.58 + 0.32 * _sn(t * 7);
        const hideSlotTags = world.onBoardCount() === 0 && !world.level.isEndless && !world.level.isDaily && (world.level.index || 1) <= 3;
        for (let i = 0; i < slots.length; i++) {
          const sl = slots[i];
          const occupied = world.people && world.people.some(
            (p) => !p.fallen && !p.onSideWall && _hy(p.p0.x - sl.x, p.p0.y - sl.y) < 42
          );
          if (occupied) continue;
          _sv(ctx);
          _ga(ctx,hideSlotTags ? breathe * 0.65 : breathe);
          _fs(ctx,'rgba(15, 23, 42, 0.24)');
          _rr(ctx, sl.x - sl.w / 2, sl.y - sl.h / 2, sl.w, sl.h, 8);
          _f0(ctx);
          _ss(ctx,sl.color || _C2);
          _lw(ctx,2.0);
          _ld(ctx,[5, 3]);
          _rr(ctx, sl.x - sl.w / 2, sl.y - sl.h / 2, sl.w, sl.h, 8);
          _s0(ctx);
          _ld(ctx,[]);

          _rb(ctx, sl.x - 13, sl.y + sl.h / 2 - 4, 9, 4, 1.5, sl.color || _C2);
          _rr(ctx, sl.x + 4, sl.y + sl.h / 2 - 4, 9, 4, 1.5); _f0(ctx);

          if (sl.tag && !hideSlotTags) {
            const slotLabel = trTag(sl.tag);
            _fn(ctx,`900 9.5px ${FONT}`);
            const tw = _mt2(ctx,slotLabel).width + 10;
            _fs(ctx,'rgba(15, 23, 42, 0.85)');
            _rr(ctx, sl.x - tw / 2, sl.y - sl.h / 2 - 14, tw, 14, 5);
            _f0(ctx);
            _st(ctx,sl.color || _C2,1.2);
            _fs(ctx,_C5);
            _ta(ctx,_AC);
            _ft(ctx,slotLabel, sl.x, sl.y - sl.h / 2 - 3.5);
          }
          _r(ctx);
        }
      }
    }
  }

  drawPeople(ctx, world) {
    // 0) 阵型羁绊发光能量连线（装车与行车实时连结触发组合技的成员！）
    if (world.activeSynergies && world.activeSynergies.length) {
      const pulse = 0.55 + 0.3 * _sn((world.time || 0) * 6);
      _sv(ctx);
      _lc(ctx,_RD);
      _ld(ctx,[7, 5]);
      ctx.lineDashOffset = -(world.time || 0) * 28;
      for (const syn of world.activeSynergies) {
        if (!syn.links || !syn.links.length) continue;
        _ss(ctx,syn.color || _C2);
        _ga(ctx,pulse);
        _lw(ctx,3.2);
        for (const [x1, y1, x2, y2] of syn.links) {
          const cx = (x1 + x2) * 0.5;
          const cy = _mn(y1, y2) - 18;
          _bp(ctx);
          _mt(ctx,x1, y1);
          _qc(ctx,cx, cy, x2, y2);
          _s0(ctx);
        }
      }
      _ld(ctx,[]);
      _r(ctx);
    }

    this.gripPoses.prepare(world);
    const byPerson = this.gripPoses.byPerson;
    for (const p of world.people) {
      const pose = byPerson.get(p);
      for (let i = 0; i < pose.linkCount; i++) {
        const { grip: g, x, y, tx, ty, target, contact } = pose.links[i];
        if (contact || g.anchor?.kind === 'door') continue;
        const s = _mn(1.2, g.strain);
        const slack = _mn(4, _hy(tx - x, ty - y) * 0.12);
        const mx = (x + tx) * 0.5 + (s > 0.7 ? (_rn() - 0.5) * slack : 0);
        const my = (y + ty) * 0.5 + slack + (s > 0.7 ? (_rn() - 0.5) * slack : 0);
        _sv(ctx);
        _lc(ctx,_RD);
        _bp(ctx);
        _mt(ctx,x, y);
        _qc(ctx,mx, my, tx, ty);
        _st(ctx,_C8,s > 0.82 ? 7.5 : 6.0);

        let ropeCol = _C1;
        if (s > 0.82) ropeCol = '#FF3B4E';
        else if (g.kind === 'basket') ropeCol = _H9;
        else if (target && target.typeId === _T1) ropeCol = _C2;
        else if (p.typeId === _T2 && g.kind === 'person') ropeCol = '#C084FC';
        else if (s > 0.45) ropeCol = '#FDE047';

        _st(ctx,ropeCol,(target && target.typeId === _T1) || g.kind === 'basket' ? 4.0 : (s > 0.82 ? 4.2 : 3.2));
        // 肉鸽【竹竿钢筋】进化：紫色跨堆拉索内置高亮银白钢筋芯线！
        if (p.typeId === _T2 && g.kind === 'person' && world.hasPerk && world.hasPerk('steelTall')) {
          _st(ctx,_H7,1.6);
        }
        _r(ctx);
      }
    }

    const glue = Boolean(world.hasPerk && world.hasPerk('glue502'));
    _sv(ctx);
    for (const p of world.people) {
      const pose = byPerson.get(p);
      this.drawSinglePerson(ctx, p, 1.0, world.time, world.speed, world, pose.supporting, pose);
      for (const hand of pose.palms) drawPalm(ctx, hand.owner.spec, hand.x, hand.y, glue);
    }
    _r(ctx);
  }

  drawSinglePerson(ctx, p, alpha = 1.0, time = 0, speed = 0, world = null, supporting = false, pose = null) {
    const { spec } = p;
    const { p0, p1 } = pose || p;
    const cardMod = p.cardMod || null;
    const hasIronFat = Boolean((world && world.hasPerk && world.hasPerk('ironFat') && spec.id === _T1) || (cardMod === 'iron' && (spec.id === _T1 || spec.id === _T2)));
    const hasSteelTall = Boolean(world && world.hasPerk && world.hasPerk('steelTall') && spec.id === _T2);
    const hasMegaBasket = Boolean(world && world.hasPerk && world.hasPerk('megaBasket') && spec.id === _S5);
    const hasGlue502 = Boolean(world && world.hasPerk && world.hasPerk('glue502'));
    const hasEnergyDrink = Boolean(world && world.hasPerk && world.hasPerk('energyDrink'));
    const perkLv = (world && world.getPerkLevel)
      ? (hasIronFat ? world.getPerkLevel('ironFat') : hasSteelTall ? world.getPerkLevel('steelTall') : hasMegaBasket ? world.getPerkLevel('megaBasket') : 0)
      : 0;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const bodyLen = _mx(8, _hy(dx, dy));
    const ang = Math.atan2(dy, dx) + _PI / 2;
    const mood = p.fallen ? 'panic' : p.mood;
    const cheering = mood === 'cheer';
    const isWaiter = Boolean(p.waiting);
    // 胜利欢呼原地快乐蹦跳！
    const cheerJump = cheerOffset(p, time);
    const mx = (p0.x + p1.x) * 0.5;
    const my = (p0.y + p1.y) * 0.5 + cheerJump;
    const y0 = p0.y + cheerJump;
    const y1 = p1.y + cheerJump;

    _sv(ctx);
    _ga(ctx,alpha);

    // 0) 乐高积木卡扣落座回弹（1.18x -> 0.90x -> 1.0x）+ 金色铆钉锁死扩散光环！
    if (p.snapTimer > 0 && !p.fallen) {
      const u = 1 - _mn(1, p.snapTimer / 0.38);
      let sx = 1; let sy = 1;
      if (u < 0.35) {
        const k = u / 0.35;
        sx = 1 + 0.16 * _sn(k * _PI);
        sy = 1 - 0.14 * _sn(k * _PI);
      } else if (u < 0.75) {
        const k = (u - 0.35) / 0.40;
        sx = 1 - 0.06 * _sn(k * _PI);
        sy = 1 + 0.08 * _sn(k * _PI);
      }
      _tr(ctx,p0.x, y0);
      _sc(ctx,sx, sy);
      _tr(ctx,-p0.x, -y0);

      // 脚底扩散金色铆钉锁死环
      const ringA = _mx(0, 1 - u);
      _sv(ctx);
      _ss(ctx,p.tabooTag ? `rgba(239, 68, 68, ${ringA.toFixed(2)})` : `rgba(250, 204, 21, ${ringA.toFixed(2)})`);
      _lw(ctx,3.0 * ringA);
      _bp(ctx);
      _el(ctx,p0.x, y0 + 4, 14 + u * 26, 6 + u * 11, 0, 0, PI2);
      _s0(ctx);
      _r(ctx);
    }
    // Balatro Arrival Cascade Card-Bounce + Golden Flash Ring
    if (p.cascadePopT > 0) {
      const cb = 1 + 0.30 * _sn(p.cascadePopT * _PI);
      _tr(ctx, p0.x, y0); _sc(ctx, cb, cb); _tr(ctx, -p0.x, -y0);
      _sv(ctx);
      _ss(ctx, `rgba(250,204,21,${p.cascadePopT.toFixed(2)})`); _lw(ctx, 3.2);
      _bp(ctx); _ar(ctx, mx, my - 2, spec.r0 * (1.5 + (1 - p.cascadePopT) * 1.1), 0, PI2); _s0(ctx);
      _r(ctx);
    }

    // 0.5) 角色特性专属运行时视觉反馈：
    // - 胖叔：车头迎风蓝色避风护盾弧 + 千斤顶金色底座铆钉
    if (spec.id === _T1 && !p.fallen && !isWaiter) {
      if (p.isBaseLocked) {
        _fs(ctx,_C2);
        _ss(ctx,_C8);
        _lw(ctx,1.4);
        _rr(ctx, p0.x - 16, y0 + 5, 10, 5, 2); _f0(ctx); _s0(ctx);
        _rr(ctx, p0.x + 6, y0 + 5, 10, 5, 2); _f0(ctx); _s0(ctx);
      }
      if (p.windShielding || (world && world.activeWind && p0.x >= -20)) {
        const shPulse = 0.55 + 0.25 * _sn(time * 12);
        _sv(ctx);
        _ss(ctx,`rgba(56, 189, 248, ${shPulse.toFixed(2)})`);
        _lw(ctx,4.2);
        _bp(ctx);
        _ar(ctx,p0.x + 8, my - 6, 36, -_PI * 0.48, _PI * 0.36);
        _s0(ctx);
        _ss(ctx,`rgba(224, 242, 254, ${(shPulse * 0.85).toFixed(2)})`);
        _lw(ctx,1.8);
        _bp(ctx);
        _ar(ctx,p0.x + 12, my - 6, 41, -_PI * 0.42, _PI * 0.30);
        _s0(ctx);
        _r(ctx);
      }
    }
    // Character / Card Star-Level Cosmetics (★2 Rim, ★3 Hero Cape, ★4 Orbit Star, ★5 Golden Crown!)
    const charLv = (world && typeof world.getCharLv === 'function' && !isWaiter) ? world.getCharLv(spec.id) : 0;
    const starLv = (!isWaiter && p.cardLv) ? p.cardLv : 1;
    const visLv = _mx(charLv, starLv - 1);
    if (visLv >= 1 && !p.fallen && !isWaiter) {
      _sv(ctx);
      // ★3+ (visLv>=2): Flowing hero cape behind upgraded passengers!
      if (visLv >= 2) {
        const fl = _sn(time * 14 + (p.id || 0)) * 5;
        _fs(ctx, visLv >= 4 ? _C5 : (visLv >= 3 ? '#A855F7' : (spec.id === _T3 ? _H8 : (spec.id === _S4 ? _C4 : _C2))));
        _ss(ctx,CHAR_INK); _lw(ctx,1.8);
        _bp(ctx);
        _mt(ctx,p1.x - 4, y1 + 4);
        _qc(ctx,p1.x - 18, y1 + 10 + fl * 0.5, p1.x - 26, y0 + 4 + fl);
        _lt(ctx,p0.x - 6, y0 + 2);
        _cp(ctx); _f0(ctx); _s0(ctx);
      }
      // ★2+: Glowing star-tier power rim (Sky -> Gold -> Violet -> Radiant Gold)
      const rimCol = visLv >= 4 ? 'rgba(245,158,11,0.95)' : (visLv >= 3 ? 'rgba(192,132,252,0.9)' : (visLv >= 2 ? 'rgba(250,204,21,0.88)' : 'rgba(56,189,248,0.82)'));
      _ss(ctx, rimCol);
      _lw(ctx, visLv >= 3 ? 2.5 : (visLv >= 2 ? 2.0 : 1.6));
      _bp(ctx);
      _ar(ctx,mx, my - 2, spec.r0 * 1.44, 0, PI2);
      _s0(ctx);
      // ★4+ (visLv>=3): Orbiting star sparkle (dual at ★5!)
      if (visLv >= 3) {
        const angS = time * 4.2 + (p.id || 0);
        _ci(ctx, mx + _cs(angS) * (spec.r0 * 1.54), my - 2 + _sn(angS) * (spec.r0 * 1.54), 3.3, _C2);
        if (visLv >= 4) {
          _ci(ctx, mx + _cs(angS + _PI) * (spec.r0 * 1.54), my - 2 + _sn(angS + _PI) * (spec.r0 * 1.54), 3.0, '#FACC15');
        }
      }
      // ★5 (visLv>=4): Mini Golden Crown perched above head!
      if (visLv >= 4) {
        const cyC = y1 - spec.r1 - 4;
        _fs(ctx, '#FACC15'); _ss(ctx, CHAR_INK); _lw(ctx, 1.3);
        _bp(ctx);
        _mt(ctx, p1.x - 6, cyC + 4); _lt(ctx, p1.x - 7, cyC - 3); _lt(ctx, p1.x - 3, cyC);
        _lt(ctx, p1.x, cyC - 5); _lt(ctx, p1.x + 3, cyC); _lt(ctx, p1.x + 7, cyC - 3);
        _lt(ctx, p1.x + 6, cyC + 4); _cp(ctx); _f0(ctx); _s0(ctx);
      }
      // Sumo Aerodynamic Wind-Break Shield Cone (visible physical strategy when Sumo blocks headwind!)
      if (spec.id === _T1 && !p.fallen && !isWaiter && world && world.activeWind && mx > -20) {
        _sv(ctx);
        const wp = 0.55 + 0.3 * _sn(time * 16);
        _ss(ctx, `rgba(56, 189, 248, ${wp.toFixed(2)})`); _lw(ctx, 3.6); _lc(ctx, 'round');
        _bp(ctx); _ar(ctx, mx + 14, my - 4, 34, -_PI * 0.42, _PI * 0.42); _s0(ctx);
        _ss(ctx, 'rgba(224, 242, 254, 0.85)'); _lw(ctx, 1.8);
        _bp(ctx); _mt(ctx, mx + 44, my - 22); _lt(ctx, mx + 22, my - 34); _mt(ctx, mx + 44, my + 14); _lt(ctx, mx + 22, my + 26); _s0(ctx);
        _r(ctx);
      }
      // Live Overload L2 / L3 Stack Tier Micro-Badge (shows pyramid height bonus right on the roof!)
      if (!p.fallen && !isWaiter && !p.onSideWall && !p.bridgeRun && world && typeof world.getPassengerStackTier === 'function') {
        const sTier = world.getPassengerStackTier(p);
        if (sTier >= 2 && world.phase === 'loading') {
          const ly = y1 - spec.r1 - 14;
          _sv(ctx);
          _rb(ctx, p1.x - 13, ly - 9, 26, 13, 5, sTier >= 3 ? '#F97316' : '#FACC15', CHAR_INK, 1.3);
          _fn(ctx,`900 8.5px ${MONO}`); _ta(ctx, 'center');
          _fs(ctx, sTier >= 3 ? '#FFFFFF' : CHAR_INK);
          _ft(ctx, sTier >= 3 ? 'L3!' : 'L2', p1.x, ly + 0.5);
          _r(ctx);
        }
      }
      // During loading phase, show crisp ★N pill above ★2+ crew so upgraded units stand out immediately!
      if (starLv >= 2 && world && world.phase === 'loading') {
        _fn(ctx,`900 9px ${MONO}`); _ta(ctx,'center');
        const by = y1 - spec.r1 - (visLv >= 4 ? 14 : 7);
        _fs(ctx, CHAR_INK); _ft(ctx,`★${starLv}`, p1.x + 1, by + 1);
        _fs(ctx, starLv >= 4 ? '#E879F9' : (starLv >= 3 ? '#FACC15' : '#7DD3FC'));
        _ft(ctx,`★${starLv}`, p1.x, by);
      }
      _r(ctx);
    }

    // - 金钟罩专座 / Golden Kings 变体卡：VIP 身上绕着金色守护光环与闪耀星光
    if (spec.id === _T3 && !p.fallen && !isWaiter && (cardMod === 'gold' || (p.isVipLocked && world && world.synergySet && world.synergySet.has('gold_shield')))) {
      const gPulse = 0.50 + 0.25 * _sn(time * 9);
      _sv(ctx);
      ctx.strokeStyle = cardMod === 'gold'
        ? `rgba(250, 204, 21, ${(gPulse + 0.15).toFixed(2)})`
        : `rgba(245, 158, 11, ${gPulse.toFixed(2)})`;
      _lw(ctx,(world && world.terminalBrakeActive) || cardMod === 'gold' ? 3.2 : 2.2);
      _bp(ctx);
      _ar(ctx,mx, my - 2, spec.r0 * 1.55, 0, PI2);
      _s0(ctx);
      if (cardMod === 'gold') {
        const angG = time * 4.5 + (p.id || 0);
        const sx = mx + _cs(angG) * (spec.r0 * 1.6);
        const sy = my - 2 + _sn(angG) * (spec.r0 * 1.6);
        _fs(ctx,_C2); _ss(ctx,CHAR_INK); _lw(ctx,1.1);
        _m2(ctx,sx, sy - 4.5,sx + 1.5, sy - 1.5); _lt(ctx,sx + 4.5, sy);
        _lt(ctx,sx + 1.5, sy + 1.5); _lt(ctx,sx, sy + 4.5); _lt(ctx,sx - 1.5, sy + 1.5);
        _lt(ctx,sx - 4.5, sy); _lt(ctx,sx - 1.5, sy - 1.5); _cp(ctx);
        _f0(ctx); _s0(ctx);
      }
      _r(ctx);
    }
    // - 挂壁娃：车门外侧下方青色倒挂金钩救援圈
    if (spec.id === _S4 && p.onSideWall && !p.fallen && !isWaiter) {
      const hookPulse = 0.36 + 0.22 * _sn(time * 8 + (p.id || 0));
      _sv(ctx);
      _ss(ctx,`rgba(45, 212, 191, ${hookPulse.toFixed(2)})`);
      _lw(ctx,2.0);
      _ld(ctx,[4, 3]);
      _bp(ctx);
      _ar(ctx,p0.x, y0 + 18, 22, 0, PI2);
      _s0(ctx);
      _ld(ctx,[]);
      _r(ctx);
    }

    // 肉鸽【冰镇功能饮】进化：全员环绕冰蓝能量护体光环
    if (hasEnergyDrink && !p.fallen) {
      _sv(ctx);
      _fs(ctx,'rgba(56, 189, 248, 0.20)');
      _ss(ctx,'rgba(125, 211, 252, 0.75)');
      _lw(ctx,1.6);
      _cs2(ctx,mx,my - 2,spec.r0 * 1.45);
      _r(ctx);
    }
    // 局内满本 LV.4 HYPER 光环：全员 +15% 抓力暖金强力边环
    if (p.hyperShop && !p.fallen && !isWaiter) {
      _sv(ctx);
      _ss(ctx,'rgba(250, 204, 21, 0.56)');
      _lw(ctx,2.0);
      _bp(ctx);
      _ar(ctx,mx, my - 2, spec.r0 * 1.38, 0, PI2);
      _s0(ctx);
      _r(ctx);
    }

    // 1) 清晰比例双腿 + 特色鞋袜（肉鸽【铁鞋胖叔】进化为银灰铆钉磁力钢铁重靴！）
    const kickFreq = p.fallen ? 24 : cheering ? 11 : isWaiter ? (speed > 40 ? 14 : 3) : (speed > 80 ? 15 : 5);
    const kickAmp = p.fallen ? 10 : cheering ? 4 : isWaiter ? (speed > 40 ? 6 : 0.6) : (p.grips && p.grips.length === 0 ? 7 : speed > 120 ? 5 : 1.5);
    const legLen = legLength(spec);
    const phase = time * kickFreq + (p.id || 0) * 1.7;
    const runningOnDeck = p.bridgeRun?.phase === 'run';
    _lc(ctx,_RD);
    ctx.lineJoin = _RD;
    for (const side of [-1, 1]) {
      const hipX = p0.x + side * (spec.id === _T1 ? 12.5 : spec.id === _T0 ? 4.8 : spec.r0 * 0.44);
      const hipY = y0 + spec.r0 * 0.30;
      const swing = _sn(phase + (side > 0 ? _PI : 0)) * kickAmp;
      const footX = hipX + side * (spec.id === _T1 ? 3.5 : cheering ? 5 : 2.5) + swing - (isWaiter ? 0 : _mn(6, speed * 0.012));
      const footY = runningOnDeck
        ? y0 + spec.r0 - 5 - _mx(0, swing)
        : hipY + legLen;
      _ln(ctx, hipX, hipY, footX, footY, CHAR_INK, spec.id === _T1 ? 11.4 : spec.id === _S5 ? 7.2 : spec.id === _T2 ? 5.2 : 6.0);
      _ln(ctx, hipX, hipY, footX, footY, spec.pants, spec.id === _T1 ? 7.2 : spec.id === _S5 ? 3.8 : spec.id === _T2 ? 2.6 : 3.2);
      if (hasIronFat) {
        // 铁鞋胖叔：脚底蓝色磁力吸盘光圈 + 银白重装甲铁靴
        _el(ctx, footX + 2.5, footY + 3.5, 11.0, 3.6, 0, 'rgba(56, 189, 248, 0.45)');
        _fs(ctx,_C9);
        _ss(ctx,CHAR_INK); _lw(ctx,2.2);
        _bp(ctx); _el(ctx,footX + 2.5, footY + 1, 9.0, 5.0, 0, 0, PI2); _f0(ctx); _s0(ctx);
        _ci(ctx, footX + 2.5, footY + 0.5, 1.8, _C2);
      } else if (cardMod === 'spring' && spec.id === _T0) {
        // Spring Squad 变体：脚底金色螺旋弹簧鞋！
        _ss(ctx,CHAR_INK); _lw(ctx,4.2);
        _m2(ctx,footX - 3, footY + 1,footX + 4, footY + 3.5);
        _lt(ctx,footX - 3, footY + 6); _lt(ctx,footX + 5, footY + 8);
        _s0(ctx);
        _st(ctx,_C2,2.0);
        _el(ctx, footX + side * 1.6, footY + 1.0, 5.4, 3.6, 0, _C3, CHAR_INK, 1.9);
      } else {
        // 统一暖复古绘本厚底圆头鞋
        _fs(ctx,spec.id === _T0 ? '#D9534F' : spec.id === _S4 ? '#FFF7E8' : spec.id === _T1 ? (spec.shoe || '#3F322D') : spec.id === _T2 ? '#4A3728' : '#232738');
        _ss(ctx,CHAR_INK); _lw(ctx,2.1);
        _bp(ctx); _el(ctx,footX + side * 1.8, footY + 1.2, spec.id === _T1 ? 8.2 : 5.6, spec.id === _T1 ? 4.4 : 3.8, 0, 0, PI2); _f0(ctx); _s0(ctx);
      }
    }

    // 2) 全员统一厚实绘本摆动手臂（胖叔托举队友/欢呼时双臂高举，竹竿钢筋进化机械臂，502胶双手泛金光！）
    const fatLifting = spec.id === _T1 && !p.fallen && (supporting || cheering);
    const waving = cheering || fatLifting || p.fallen || (!isWaiter && p.grips && p.grips.length === 0) || mood === 'panic';
    const armLen = pose ? pose.reach : armReach(spec);
    _lc(ctx,_RD);
    for (const side of [-1, 1]) {
      const hand = pose && pose.hands[side < 0 ? 0 : 1];
      const attached = hand && hand.grip;
      const shX = hand ? hand.sx : p1.x + side * shoulderSpan(spec);
      const shY = hand ? hand.sy : y1 + (spec.id === _T1 ? 5 : 4);
      let handX; let handY; let elbowX; let elbowY;
      if (attached) {
        handX = hand.x; handY = hand.y; elbowX = hand.ex; elbowY = hand.ey;
      } else if (runningOnDeck) {
        const swing = _sn(phase) * side;
        elbowX = shX - 4 + 8 * swing; elbowY = shY + armLen * 0.55;
        handX = elbowX + 7; handY = elbowY - 4 - 4 * swing;
      } else if (cheering || fatLifting) {
        const wave = _sn(time * (cheering ? 16 : 8) + (p.id || 0) + side) * (cheering ? 6 : 2.2);
        handX = shX + side * (armLen * (fatLifting ? 0.62 : 0.72)) + wave;
        handY = shY - armLen * (fatLifting ? 1.08 : 1.05);
        elbowX = (shX + handX) * 0.5 + side * (spec.id === _T1 ? 6.5 : 4);
        elbowY = (shY + handY) * 0.5 + 3.5;
      } else {
        const waveA = waving
          ? _PI * 0.42 * side + _sn(time * 20 + (p.id || 0) + side) * 0.45
          : side * (spec.id === _T1 ? 0.72 : 0.65);
        handX = shX + _sn(waveA) * armLen;
        handY = shY + (waving ? -_ab(_cs(waveA)) * armLen * 0.65 : _cs(waveA) * armLen * 0.72);
        elbowX = (shX + handX) * 0.5 + side * (spec.id === _T2 ? 8 : spec.id === _T1 ? 4 : 2);
        elbowY = (shY + handY) * 0.5 + (spec.id === _T2 ? 6 : 1.5);
      }
      if (pose && !attached) {
        // 松手的那一帧也沿用同一肩膀，倒挂时按身体朝向摆臂。
        const hx = handX - shX, hy = handY - shY;
        const ex = elbowX - shX, ey = elbowY - shY;
        handX = shX + hx * pose.rightX - hy * pose.rightY;
        handY = shY + hx * pose.rightY + hy * pose.rightX;
        elbowX = shX + ex * pose.rightX - ey * pose.rightY;
        elbowY = shY + ex * pose.rightY + ey * pose.rightX;
      }
      const armOuterW = spec.id === _T1 ? 9.6 : (hasSteelTall ? 7.4 : (spec.id === _T2 ? 5.2 : 6.4));
      const armInnerW = spec.id === _T1 ? 5.6 : (hasSteelTall ? 4.0 : (spec.id === _T2 ? 2.8 : 3.4));
      if (spec.id === _T1) {
        // 胖叔挽起米白长袖上臂 + 结实裸露前臂（对齐 depot-worker 挽袖造型！）
        _ln(ctx, shX, shY, elbowX, elbowY, CHAR_INK, armOuterW);
        _ln(ctx, shX, shY, elbowX, elbowY, spec.shirt, armInnerW);
        _ln(ctx, elbowX, elbowY, handX, handY, CHAR_INK, armOuterW - 1.2);
        _ln(ctx, elbowX, elbowY, handX, handY, spec.skin, armInnerW - 1.0);
      } else {
        _ss(ctx,CHAR_INK); _lw(ctx,armOuterW);
        _m2(ctx,shX, shY,elbowX, elbowY); _lt(ctx,handX, handY); _s0(ctx);
        _ss(ctx,hasSteelTall ? _C9 : spec.shirt);
        _lw(ctx,armInnerW);
        _m2(ctx,shX, shY,elbowX, elbowY); _lt(ctx,handX, handY); _s0(ctx);
        if (attached && hand.grip.anchor?.kind === 'door') {
          _ss(ctx,spec.skin);
          _ln(ctx, elbowX, elbowY, handX, handY);
        }
      }
      if (hasSteelTall) {
        _ci(ctx, elbowX, elbowY, 3.3, _C2, CHAR_INK, 1.4);
      }
      if (!attached) drawPalm(ctx, spec, handX, handY, hasGlue502);
    }

    // 瘦猴专属：脖子后方迎风飘扬的姜黄小围巾
    if (spec.id === _T0) {
      const fl = _sn(time * 15 + (p.id || 0)) * (speed > 40 ? 6 : 2.5);
      _ss(ctx,CHAR_INK); _lw(ctx,6.2); _lc(ctx,_RD);
      _bp(ctx);
      _mt(ctx,p1.x - 4, y1 + 1);
      _qc(ctx,p1.x - 14, y1 + 3 + fl * 0.5, p1.x - 24, y1 + 6 + fl);
      _s0(ctx);
      _st(ctx,'#F5B82E',3.4);
    }

    // 3) 统一暖复古粗描边绘本躯干与职业服装（6 人 6 种鲜明剪影）
    _sv(ctx);
    _tr(ctx,mx, my);
    _rt(ctx,ang);
    const halfH = bodyLen * 0.5 + spec.r0 * 0.56;

    if (spec.id === _T1) {
      // 胖叔（车站老师傅）：敦实圆方宽身板 + 暖米白内搭 + 暖砖红敞开式工装马甲 + 与裤腿完全同色的深石板灰工装裤！
      const fw = spec.r0 * 1.28;
      const fh = halfH * 1.04;
      _bp(ctx);
      _mt(ctx,-fw * 0.80, -fh * 0.72);
      _qc(ctx,0, -fh * 1.02, fw * 0.80, -fh * 0.72);
      _qc(ctx,fw * 1.08, 0, fw * 0.96, fh * 0.72);
      _qc(ctx,0, fh * 1.06, -fw * 0.96, fh * 0.72);
      _qc(ctx,-fw * 1.08, 0, -fw * 0.80, -fh * 0.72);
      _cp(ctx);
      _fs(ctx,spec.shirt); // 暖米白内搭
      _f0(ctx);

      _sv(ctx); _cl(ctx);
      // 下半身深石板灰工装裤（与粗壮双腿同色一体！）
      _rf(ctx, -fw * 1.25, fh * 0.24, fw * 2.5, fh, spec.pants);
      // 裤腰皮带线与铜扣
      _rf(ctx, -fw * 1.2, fh * 0.18, fw * 2.4, 4.5, '#2B303D');
      _rb(ctx, -4.5, fh * 0.16, 9, 6.2, 1.5, '#EAB308');
      // 左右对称暖砖红敞开式工装马甲（留出中央暖米白内搭，完美还原 depot-worker 造型！）
      _fs(ctx,spec.vest || '#C8553D');
      _ss(ctx,CHAR_INK); _lw(ctx,2.1);
      _m2(ctx,-fw * 1.25, -fh,-fw * 0.28, -fh);
      _qc(ctx,-fw * 0.22, -fh * 0.15, -fw * 0.34, fh * 0.28);
      _lt(ctx,-fw * 1.25, fh * 0.28);
      _cp(ctx); _f0(ctx); _s0(ctx);
      _m2(ctx,fw * 1.25, -fh,fw * 0.28, -fh);
      _qc(ctx,fw * 0.22, -fh * 0.15, fw * 0.34, fh * 0.28);
      _lt(ctx,fw * 1.25, fh * 0.28);
      _cp(ctx); _f0(ctx); _s0(ctx);
      // 马甲小暗袋缝线
      _ss(ctx,'rgba(35, 39, 56, 0.35)'); _lw(ctx,1.4);
      _rr(ctx, -fw * 0.82, -fh * 0.08, fw * 0.36, fh * 0.24, 2); _s0(ctx);
      _rr(ctx, fw * 0.46, -fh * 0.08, fw * 0.36, fh * 0.24, 2); _s0(ctx);
      _r(ctx);

      _st(ctx, CHAR_INK, 2.8);
    } else if (spec.id === _T2) {
      // 竹竿：筷子般超细长身形 + 丁香紫奶白宽条纹针织毛衣
      const tw = 7.2;
      _rr(ctx, -tw, -halfH * 0.90, tw * 2, halfH * 1.85, 6);
      _fi(ctx,spec.shirt);
      _sv(ctx); _cl(ctx);
      _rf(ctx, -tw - 2, halfH * 0.28, tw * 2 + 4, halfH, spec.pants);
      _fs(ctx,'#FFF8EC');
      for (let sy = -halfH * 0.70; sy < halfH * 0.24; sy += 12) {
        _fr(ctx,-tw - 2, sy, tw * 2 + 4, 4.0);
      }
      _r(ctx);
      _st(ctx, CHAR_INK, 2.6);
    } else {
      const topW = spec.id === _S4 ? spec.r1 * 1.12 : spec.id === _T0 ? spec.r1 * 0.74 : spec.id === _T3 ? spec.r1 * 1.06 : spec.r1 * 0.96;
      const botW = spec.id === _S5 ? spec.r0 * 1.22 : spec.id === _S4 ? spec.r0 * 0.78 : spec.id === _T0 ? spec.r0 * 0.76 : spec.r0 * 0.94;
      _bp(ctx);
      _mt(ctx,-topW, -halfH * 0.68);
      _qc(ctx,0, -halfH, topW, -halfH * 0.68);
      _qc(ctx,botW * 1.12, 0, botW * 0.95, halfH * 0.72);
      _qc(ctx,0, halfH * 1.05, -botW * 0.95, halfH * 0.72);
      _qc(ctx,-botW * 1.12, 0, -topW, -halfH * 0.68);
      _cp(ctx);
      _fi(ctx,spec.shirt);

      _sv(ctx); _cl(ctx);
      _rf(ctx, -botW * 1.3, halfH * 0.18, botW * 2.6, halfH, spec.pants);

      if (spec.id === _T0) {
        // 瘦猴：焦糖色帆布斜挎快递小包 + 姜黄小领口
        _ln(ctx, -topW, -halfH * 0.6, botW, halfH * 0.26, '#D97706', 3.2);
        _rb(ctx, 1, 2, 8.5, 8.5, 2.2, '#F5B82E', CHAR_INK, 1.4);
      } else if (spec.id === _S4) {
        // 挂壁娃：奶白运动肩斜襟 + 暖红束腰带
        _ln(ctx, -topW * 0.72, -halfH * 0.6, topW * 0.42, halfH * 0.12, '#FFF7E8', 2.5);
        _rf(ctx, -botW * 1.2, halfH * 0.10, botW * 2.4, 5.2, '#E04F45');
      } else if (spec.id === _S5) {
        // 大妈：暖米白碎花大围裙 + 珊瑚粉兜边
        _rb(ctx, -botW * 0.62, -halfH * 0.18, botW * 1.24, halfH * 0.98, 6, '#FFF5EB', CHAR_INK, 1.6);
        _ss(ctx,'rgba(232, 111, 125, 0.45)'); _lw(ctx,1.4);
        _m2(ctx,-4, -2,-4, 14); _mt(ctx,4, -2); _lt(ctx,4, 14); _s0(ctx);
        _fs(ctx,'#E86F7D');
        _bp(ctx); _ar(ctx,-4.5, 3, 2.3, 0, PI2); _ar(ctx,5, 8, 2.3, 0, PI2); _f0(ctx);
      } else if (spec.id === _T3) {
        // VIP老板：炭黑双排扣礼服 + 香槟金马甲 + 奶白衬衫 + 暖红领带 + 金袋巾
        _fs(ctx,'#EAB308');
        _m2(ctx,-7, -halfH * 0.68,7, -halfH * 0.68); _lt(ctx,5, halfH * 0.22); _lt(ctx,-5, halfH * 0.22); _cp(ctx); _f0(ctx);
        _fs(ctx,'#FFFDF7');
        _m2(ctx,-5.5, -halfH * 0.85,5.5, -halfH * 0.85); _lt(ctx,0, halfH * 0.02); _cp(ctx); _f0(ctx);
        _fs(ctx,'#DC4C46');
        _m2(ctx,0, -halfH * 0.72,-3.0, -halfH * 0.04); _lt(ctx,0, halfH * 0.18); _lt(ctx,3.0, -halfH * 0.04); _cp(ctx); _f0(ctx);
        _fs(ctx,_C2);
        _m2(ctx,5, -halfH * 0.28,10, -halfH * 0.36); _lt(ctx,10, -halfH * 0.16); _cp(ctx); _f0(ctx);
      }
      _r(ctx);
      _st(ctx, CHAR_INK, 2.7);
    }
    _r(ctx);

    // Iron Variant 变体：钢青色肩膀护甲光泽弧
    if (cardMod === 'iron' && (spec.id === _T1 || spec.id === _T2) && !p.fallen && !isWaiter) {
      _sv(ctx);
      _ss(ctx,'rgba(56, 189, 248, 0.72)');
      _lw(ctx,2.4);
      _bp(ctx);
      _ar(ctx,mx, my - 2, spec.r0 * 1.18, -_PI * 0.82, -_PI * 0.18);
      _s0(ctx);
      _r(ctx);
    }

    // 4) 大妈双侧超醒目巨型菜篮（兜住人后沉甸甸下压并发出翠绿金边救生光环；肉鸽【巨无霸菜篮】进化时放大至 1.6x！Jumbo Chefs 放大至 1.36x！）
    if (spec.basketCatch) {
      const hasWideNet = cardMod === 'wideNet';
      const bScale = hasMegaBasket ? (1.56 + _mx(0, perkLv - 1) * 0.14) : (hasWideNet ? 1.36 : 1.18);
      const bSpan = hasMegaBasket ? 30 : (hasWideNet ? 28 : 25);
      const leftFull = (p.basketLeftCount || 0) > 0;
      const rightFull = (p.basketRightCount || 0) > 0;
      if (!isWaiter && (hasMegaBasket || hasWideNet || leftFull || rightFull)) {
        const netPulse = 0.24 + 0.16 * _sn(time * 7 + (p.id || 0));
        for (const s of [-1, 1]) {
          const isLoaded = s < 0 ? leftFull : rightFull;
          if (!hasMegaBasket && !hasWideNet && !isLoaded) continue;
          _sv(ctx);
          _fs(ctx,isLoaded ? 'rgba(74, 222, 128, 0.34)' : `rgba(250, 204, 21, ${netPulse.toFixed(2)})`);
          _ss(ctx,isLoaded || hasWideNet ? _C2 : 'rgba(245, 158, 11, 0.75)');
          _lw(ctx,isLoaded || hasWideNet ? 2.4 : 1.6);
          _bp(ctx);
          _el(ctx,p0.x + s * bSpan, y0 - 5 + (isLoaded ? 4 : 0), 17 * (bScale / 1.4), 12 * (bScale / 1.4), 0, 0, PI2);
          _f0(ctx);
          _s0(ctx);
          _r(ctx);
        }
      }
      drawVeggieBasket(ctx, p0.x - bSpan, y0 - 5 + (leftFull ? 4 : 0), bScale * (leftFull ? 1.08 : 1));
      drawVeggieBasket(ctx, p0.x + bSpan, y0 - 5 + (rightFull ? 4 : 0), bScale * (rightFull ? 1.08 : 1));
    }

    // 5) VIP 闪亮镀金大公文包
    if (spec.id === _T3) {
      const cx = p0.x + 18;
      const cy = y0 + 1;
      _rb(ctx, cx - 10.5, cy - 7, 21, 15, 3.5, _C2, _C8, 2.4);
      _ss(ctx,_C8); _lw(ctx,2.0);
      _bp(ctx); _ar(ctx,cx, cy - 7, 4, _PI, 0); _s0(ctx);
      _rf(ctx, cx - 2.5, cy - 1, 5, 3.5, _C1);
    }

    // 6) 头部（全员统一绘本头身比例，不再偏移缩放胖叔头部！）
    _sv(ctx);
    _tr(ctx,p1.x, y1 - spec.r1 * 0.48);
    _rt(ctx,ang * 0.45);
    const hr = spec.id === _T1 ? spec.r1 * 0.86 : _mx(10.2, spec.r1 * 0.90);
    if (cardMod === 'wideDoor' && spec.id === _S4 && !p.fallen && !isWaiter) {
      // Ninja Geckos 变体：脑后迎风飘扬的翡翠忍术双尾飘带！
      const nf = _sn(time * 16 + (p.id || 0)) * 4.5;
      _ss(ctx,CHAR_INK); _lw(ctx,5.4); _lc(ctx,_RD);
      _bp(ctx);
      _mt(ctx,-hr * 0.7, -2); _qc(ctx,-hr - 9, -6 + nf * 0.5, -hr - 18, -2 + nf);
      _mt(ctx,-hr * 0.7, 2); _qc(ctx,-hr - 8, 5 - nf * 0.4, -hr - 16, 7 - nf * 0.6);
      _s0(ctx);
      _st(ctx,'#10B981',2.6);
    }
    drawCharacterHead(ctx, spec, hr, mood, time, p.id || 0, false);

    // 肉鸽专属角色进化星级徽章（铁鞋胖叔 / 竹竿钢筋 / 巨无霸菜篮激活时头顶亮起矢量金星徽章！）
    if (perkLv > 0 && alpha > 0.7 && !isWaiter) {
      const nStars = _mn(3, perkLv);
      _fs(ctx,hasIronFat ? _C7 : hasSteelTall ? '#9333EA' : '#EA580C');
      _rr(ctx, -14, -hr - 25, 28, 13, 6);
      _f0(ctx);
      _st(ctx, _C5, 1.4);
      _fs(ctx,_C5);
      const spacing = 7.5;
      const sx0 = -((nStars - 1) * spacing) / 2;
      for (let si = 0; si < nStars; si++) {
        const sx = sx0 + si * spacing;
        const sy = -hr - 18.5;
        _bp(ctx);
        for (let k = 0; k < 10; k++) {
          const ang = -_PI / 2 + (k * _PI) / 5;
          const sr = k % 2 === 0 ? 3.3 : 1.45;
          const px = sx + _cs(ang) * sr;
          const py = sy + _sn(ang) * sr;
          if (k === 0) _mt(ctx,px, py);
          else _lt(ctx,px, py);
        }
        _cp(ctx);
        _f0(ctx);
      }
    }

    // 胜利欢呼时头顶冒出跃动小金星！
    if (cheering && alpha > 0.7) {
      const starY = -hr - 14 - _ab(_sn(time * 9 + (p.id || 0))) * 7;
      _fs(ctx,_C2); _ss(ctx,_C8); _lw(ctx,1.4);
      _m2(ctx,0, starY - 6,2, starY - 2); _lt(ctx,6, starY);
      _lt(ctx,2, starY + 2); _lt(ctx,0, starY + 6); _lt(ctx,-2, starY + 2);
      _lt(ctx,-6, starY); _lt(ctx,-2, starY - 2); _cp(ctx);
      _f0(ctx); _s0(ctx);
    }

    if (spec.id === _T3 && alpha > 0.7) {
      _rb(ctx, -15, -hr - 27, 30, 15, 7, _C2, _C8, 1.8);
      _fs(ctx,'#111827'); _fn(ctx,`900 10px ${MONO}`); _ta(ctx,_AC);
      _ft(ctx,'×3', 0, -hr - 16);
    }

    _r(ctx);
    _r(ctx);
  }

  drawPlacementPreview(ctx, world, pt) {
    const cx = _mx(-TRAIN.halfW - 55, _mn(TRAIN.halfW + 65, pt.x));
    const cy = _mx(-440, _mn(-42, pt.y));
    const form = world.previewFormation(cx, cy);
    if (!form.length) return;

    _sv(ctx);
    // Tactile Puzzle-Strategy Blueprint Sightlines (shows REAL physical role interactions at hover spot!)
    const first = form[0];
    const support = world.syncPeopleIndex().get(first.support);
    const stackTier = support ? world.passengerLayer(support) + 1 : 1;
    let hasBanner = false;
    let hasSynergy = false;
    let hasTaboo = false;
    if (first) {
      const live = (world.people || []).filter((p) => !p.fallen && !p.flying);
      const sumos = live.filter((p) => p.typeId === _T1);
      const chefs = live.filter((p) => p.typeId === _S5);
      const onSumo = sumos.find((s) => _ab(s.p1.x - first.x) <= 36 && first.y <= s.p1.y - 6 && first.y >= s.p1.y - 62);
      const behindSumo = sumos.find((s) => s.p0.x > first.x && (s.p0.x - first.x) <= 130 && _ab(s.p0.y - first.y) <= 75);
      const nearChef = chefs.find((c) => _hy(c.p0.x - first.x, c.p0.y - first.y) <= 68);
      const hasWind = Boolean((world.level?.winds || []).length);
      let strat = null;
      _sv(ctx);
      if (first.typeId === _T1 && first.x > 10) {
        // Sumo Wind-Break & Brake-Stop Shield Cone
        _ss(ctx, _C3); _lw(ctx, 3); _lc(ctx, _RD);
        _bp(ctx); _ar(ctx, first.x + 14, first.y - 18, 34, -_PI * 0.42, _PI * 0.42); _s0(ctx);
        _ld(ctx, [5, 4]); _fs(ctx, 'rgba(56,189,248,0.14)');
        _fr(ctx, first.x - 110, first.y - 52, 110, 56); _ld(ctx, []);
        strat = { col: _C3, txt: hasWind ? L('🛡 WIND SHIELD (-75% WIND)', '🛡 车头破风 (-75%风力)') : L('🛡 FRONT ANCHOR (BRAKE STOP)', '🛡 车头止动桩 · 防急刹') };
      } else if (first.typeId === _S5) {
        // Chef Parabolic Wok Catch-Net Zone
        _ld(ctx, [6, 4]); _ss(ctx, _C2); _lw(ctx, 2.4); _fs(ctx, 'rgba(250,204,21,0.14)');
        _bp(ctx); _ar(ctx, first.x, first.y - 14, 48, 0, PI2); _f0(ctx); _s0(ctx); _ld(ctx, []);
        strat = { col: _C2, txt: L('🍳 CATCH NET ZONE', '🍳 铁锅兜底安全网') };
      } else if (first.typeId === _S4 && first.y > TRAIN.roofY - 12 && (_ab(first.x + 115) < 42 || _ab(first.x - 115) < 42)) {
        strat = { col: _C4, txt: L('🪝 DOOR SAVE + SCOOP (+6 PTS)', '🪝 挂门捞人 + 顺路捞客(+6分)') };
      } else if (!world.level.isEndless) {
        const pts = layerPoints(stackTier);
        if (first.typeId === _T3) {
          const kingPts = pts + Math.ceil(pts * 0.5) + (world.level?.royalBonus ? 5 : 0);
          strat = { col: _C2, txt: L(`👑 KING ×1.5 · +${kingPts} PTS`, `👑 国王1.5倍 · +${kingPts} 分`) };
        } else if (first.typeId === _T1) {
          strat = { col: _C3, txt: hasWind || world.level?.icyRoof ? L('🛡 SHIELD BASE · +5 PTS', '🛡 挡风防滑 · 护航+5分') : L('🛡 HEAVY BASE · +5 IF STACKED', '🛡 稳固底座 · 叠人+5分') };
        } else {
          strat = {
            col: stackTier >= 3 ? '#F97316' : stackTier === 2 ? _C2 : '#94A3B8',
            txt: L(`LAYER ${stackTier} · +${pts} PTS`, `第 ${stackTier} 层 · +${pts} 分`),
          };
        }
      } else if (world.level.isEndless && onSumo) {
        _ss(ctx, _C4); _lw(ctx, 3); _bp(ctx); _mt(ctx, first.x, first.y); _lt(ctx, onSumo.p1.x, onSumo.p1.y); _s0(ctx);
        strat = { col: _C4, txt: L('✓ STACK L2 · +2C +0.15× MULT', '✓ 胖叔叠层 · +2筹码 +0.15×') };
      } else if (world.level.isEndless && first.typeId === _T3) {
        if (behindSumo || nearChef) {
          const g = behindSumo || nearChef;
          _ld(ctx, [5, 4]); _ss(ctx, _C2); _lw(ctx, 2.6); _bp(ctx); _mt(ctx, first.x, first.y - 14); _lt(ctx, g.p0.x, g.p0.y - 14); _s0(ctx); _ld(ctx, []);
          strat = { col: _C2, txt: L('👑 ROYAL AURA ×1.25 MULT!', '👑 国王光环 ×1.25 倍率!') };
        } else if (first.x > 65) {
          strat = { col: '#F97316', txt: L('⚠ EXPOSED! GUARD WITH SUMO', '⚠ 车头易滑! 胖叔放前面护驾') };
        }
      } else if (world.level.isEndless && live.some((p) => p.typeId === first.typeId && _ab(p.p0.x - first.x) <= 72)) {
        const mate = live.find((p) => p.typeId === first.typeId && _ab(p.p0.x - first.x) <= 72);
        _ld(ctx, [5, 4]); _ss(ctx, '#F97316'); _lw(ctx, 2.6); _bp(ctx); _mt(ctx, first.x, first.y - 12); _lt(ctx, mate.p0.x, mate.p0.y - 12); _s0(ctx); _ld(ctx, []);
        strat = { col: _H9, txt: L('🔥 PAIR CHAIN · +0.1× MULT!', '🔥 同类连击 · +0.1× 倍率!') };
      } else if (first.typeId === _T2) {
        const leftB = live.find((p) => p.p0.x < first.x - 12 && first.x - p.p0.x <= 82);
        const rightB = live.find((p) => p.p0.x > first.x + 12 && p.p0.x - first.x <= 82);
        if (leftB && rightB) {
          _ld(ctx, [5, 4]); _ss(ctx, '#A855F7'); _lw(ctx, 2.8);
          _bp(ctx); _mt(ctx, leftB.p1.x, leftB.p1.y); _lt(ctx, first.x, first.y - 16); _lt(ctx, rightB.p1.x, rightB.p1.y); _s0(ctx); _ld(ctx, []);
          strat = { col: '#C084FC', txt: L('↔ BRIDGE LINK (STABILIZES)', '↔ 跨桥拉索 · 稳固整堆') };
        }
      }
      if (strat) {
        hasBanner = true;
        hasSynergy = true;
        _fn(ctx,`900 11px ${FONT}`);
        const tw = _mt2(ctx, strat.txt).width + 18;
        _rb(ctx, first.x - tw / 2, first.y - 68, tw, 22, 11, _C0, strat.col, 2);
        _fs(ctx, strat.col); _ta(ctx, _AC);
        _ft(ctx, strat.txt, first.x, first.y - 53);
      }
      _r(ctx);
    }

    // Placement Taboo Live Warning Badge (warns before dropping on gap, nose, or crushing light crew!)
    if (first && typeof world.checkPlacementTaboo === 'function') {
      const taboo = world.checkPlacementTaboo(first.x, first.y, first.typeId);
      if (taboo) {
        hasBanner = true;
        hasTaboo = true;
        _sv(ctx);
        const tag = `⚠ ${trTag(taboo)}`;
        _fn(ctx,`900 11.5px ${FONT}`);
        const tw = _mt2(ctx,tag).width + 18;
        _rb(ctx, first.x - tw / 2, first.y - 68, tw, 22, 11, _C7, _C0, 2);
        _fs(ctx,_C1); _ta(ctx,_AC);
        _ft(ctx,tag, first.x, first.y - 53);
        _r(ctx);
      }
    }

    if (!hasBanner && first && first.cardMod) {
      const modTag = {
        spring: L('★ +25% JUMP', '★ 跳跃+25%'),
        iron: L('★ ICE IMMUNE', '★ 冰面免疫'),
        wideDoor: L('★ +35% DOOR', '★ 车门+35%'),
        wideNet: L('★ +30% NET', '★ 锅网+30%'),
        gold: L('★ ANTI-SLIP', '★ 超级防滑'),
      }[first.cardMod];
      if (modTag) {
        _sv(ctx);
        _fn(ctx,`900 10.5px ${MONO}`);
        const tw = _mt2(ctx,modTag).width + 16;
        _rb(ctx, first.x - tw / 2, first.y - 66, tw, 20, 10, _C0, '#C084FC', 1.8);
        _fs(ctx,'#F5D0FE'); _ta(ctx,_AC);
        _ft(ctx,modTag, first.x, first.y - 52);
        _r(ctx);
      }
    }

    // Crisp pulsing foot-drop reticle (emerald = safe, gold = strategy/high-tier, red = taboo)
    const isHighStack = !hasTaboo && stackTier >= 2;
    const retCol = hasTaboo ? _C7 : (hasSynergy || stackTier >= 3 ? _C2 : (stackTier === 2 ? _H9 : _C4));
    const retPulse = 1 + 0.08 * _sn((world.time || 0) * 10);
    if (!hasBanner && isHighStack && first) {
      _sv(ctx);
      const sTag = L('LAYER ' + stackTier + ' · +' + layerPoints(stackTier) + ' PTS', '第 ' + stackTier + ' 层 · +' + layerPoints(stackTier) + ' 分');
      _fn(ctx,`900 10.5px ${MONO}`);
      const sw = _mt2(ctx,sTag).width + 16;
      _rb(ctx, first.x - sw / 2, first.y - 66, sw, 20, 10, _C0, stackTier >= 3 ? _C2 : _H9, 1.8);
      _fs(ctx,stackTier >= 3 ? _C5 : '#FED7AA'); _ta(ctx,_AC);
      _ft(ctx,sTag, first.x, first.y - 52);
      _r(ctx);
    }
    for (const slot of form) {
      _sv(ctx);
      _fs(ctx,hasTaboo ? 'rgba(239, 68, 68, 0.24)' : (hasSynergy || stackTier >= 3 ? 'rgba(250, 204, 21, 0.26)' : (stackTier === 2 ? 'rgba(251, 146, 60, 0.24)' : 'rgba(34, 197, 94, 0.22)')));
      _ss(ctx,retCol);
      _lw(ctx,2.2);
      _bp(ctx);
      _el(ctx,slot.x, slot.y + 2, 18 * retPulse, 6 * retPulse, 0, 0, PI2);
      _f0(ctx); _s0(ctx);
      _m2(ctx,slot.x, slot.y - 8,slot.x, slot.y - 2);
      _s0(ctx);
      _r(ctx);

      const spec = TYPE_MAP[slot.typeId];
      this.drawSinglePerson(ctx, {
        id: 0, spec, cardMod: slot.cardMod || null,
        p0: { x: slot.x, y: slot.y }, p1: { x: slot.x, y: slot.y - spec.bone },
        grips: [], mood: 'happy',
      }, 0.52, world.time, 0);
    }
    _r(ctx);
  }

  drawMailBag(ctx, x, y) {
    _rb(ctx, x - 15, y - 11, 30, 22, 5, '#b83d32', '#243742', 2.5);
    _ln(ctx, x - 12, y - 7, x, y + 2, '#fff2ca', 2.5);
    _ln(ctx, x, y + 2, x + 12, y - 7, '#fff2ca', 2.5);
    _rb(ctx, x - 3, y + 1, 6, 6, 2, '#ffc353');
  }

  drawTowerCrew(ctx, world) {
    const m = world.mail;
    if (world.isBoardingPhase() && !world.level.strictQueue && world.canDeploy('thin') && world.squadFilter === 'thin') {
      let top = null;
      for (const p of world.people) {
        if (!p.flying && !p.fallen && !p.grabbed && !p.onSideWall && !p.onUnderCarriage && (!top || p.p1.y < top.p1.y)) top = p;
      }
      if (!top) return;
      const tier = _mn(5, _mx(1, 1 + _rd((TRAIN.roofY - top.p1.y - 24) / 34)));
      const next = _mn(5, tier + 1);
      const ready = tier >= 2;
      const x = top.p1.x, y = top.p1.y - 48;
      const tag = !ready ? L('STACK HERE', '点这里叠人') : tier === 2 && m ? L('MAIL IN REACH ↑', '够得到邮袋 ↑')
        : tier === 5 ? L('TOP ROW · 5 COINS', '顶排 · 五枚金币') : L('↑ ' + next + ' HIGH · ' + next + ' COINS', '↑ 第' + next + '层 · ' + next + '枚金币');
      _fn(ctx, '900 18px ' + FONT); _ta(ctx, _AC);
      const w = ctx.measureText(tag).width + 23;
      _ln(ctx, x, y, x, top.p1.y - 9, '#a6392a', 2);
      _rb(ctx, x - w / 2, y - 15, w, 28, 8, ready ? '#21615b' : '#a6392a', '#263a40', 2);
      _fs(ctx, '#fff4dc'); _ft(ctx, tag, x, y + 5);
    } else if (m?.state === 'aboard') {
      const p = world.syncPeopleIndex().get(m.carrier);
      if (!p || p.fallen) return;
      const tucked = world.crouchBlend;
      const x = p.p1.x + 12, y = p.p1.y - 31 + 25 * tucked;
      _ln(ctx, p.p1.x, p.p1.y + 5, x, y, '#66332c', 3);
      this.drawMailBag(ctx, x, y);
    }
  }

  drawSkyRings(ctx, world, leftV, rightV) {
    if (world.phase === 'running' && world.mail?.state === 'waiting') {
      const x = ORIGIN_X + world.level.mailX - world.trainX;
      const y = GROUND_Y + TRAIN.roofY - 61;
      if (x > leftV - 45 && x < rightV + 45) {
        _sv(ctx);
        _ln(ctx, x, y - 90, x, y, '#534637', 3);
        _rb(ctx, x - 41, y - 85, 82, 24, 5, '#fbebcd', '#583d36', 2);
        _fs(ctx, '#9a3229'); _fn(ctx, '900 16px ' + FONT); _ta(ctx, _AC);
        _ft(ctx, L('MAIL +10', '邮袋 +10'), x, y - 68);
        this.drawMailBag(ctx, x, y);
        _r(ctx);
      }
    }
    const rings = world.skyRings;
    if (!rings || !rings.length) return;
    const t = world.time || 0;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (r.collected && r.popT <= 0) continue;
      const sx = ORIGIN_X + r.x - world.trainX;
      if (sx < leftV - 80 || sx > rightV + 80) continue;
      const bob = _sn(t * 5.2 + r.id * 1.4) * (r.tier ? 1.4 : 5);
      const sy = GROUND_Y + r.y + bob;
      _sv(ctx);
      if (r.collected) {
        const k = 1 - r.popT / 0.45;
        _ga(ctx,_mx(0, 1 - k));
        _ss(ctx,_C5);
        _lw(ctx,4 * (1 - k * 0.5));
        _bp(ctx);
        _ar(ctx,sx, sy, r.tier ? 6 + k * 11 : 22 + k * 34, 0, PI2);
        _s0(ctx);
        _r(ctx);
        continue;
      }
      const type = r.coinType || 'regular';
      drawCollectibleCoin(ctx, type, sx, sy, r.tier ? 10.5 : 14);
      if (type !== 'regular') {
        _rb(ctx, sx - 24, sy - 37, 48, 18, 5, '#45344f');
        _fs(ctx, '#fff0ca'); _fn(ctx, '900 14px ' + FONT); _ta(ctx, _AC);
        _ft(ctx, '+' + COIN_TYPES[type].points, sx, sy - 23);
      }
      _r(ctx);
    }
  }

  drawHitchhikers(ctx, world, leftV, rightV) {
    const list = world.hitchhikers;
    if (!list || !list.length) return;
    const t = world.time || 0;
    for (const h of list) {
      if (h.picked) continue;
      const sx = ORIGIN_X + h.x - world.trainX;
      if (sx < leftV - 80 || sx > rightV + 80) continue;
      const sy = GROUND_Y + h.y;
      const wave = _sn(t * 10 + h.id) * 4;
      _sv(ctx);
      _rb(ctx, sx - 18, sy + 14, 36, 16, 4, '#B45309', _C8, 2);
      drawPortrait(ctx, 'thin', sx, sy - 4 + wave * 0.4, 0.72);
      _rb(ctx, sx - 24, sy - 38 + wave, 48, 16, 7, _C15, _C5, 1.6);
      _fs(ctx,_C1); _fn(ctx,`900 9px ${MONO}`); _ta(ctx,_AC);
      _ft(ctx,L('PICK +8G', '捞+8金'), sx, sy - 27 + wave);
      _r(ctx);
    }
  }

  drawPassingExpress(ctx, world, leftV, rightV) {
    if (!world.passingActive) return;
    const prog = world.passingActive.prog || 0;
    const span = (rightV - leftV) + 1200;
    const tx = rightV + 560 - prog * span;
    const ty = GROUND_Y - 122;
    _sv(ctx);
    _ga(ctx,0.88);
    _rb(ctx, tx, ty, 540, 88, 22, _H8, _C0, 3);
    _rf(ctx, tx + 10, ty + 48, 520, 12, _C2);
    for (let wx = tx + 40; wx < tx + 500; wx += 62) _rb(ctx, wx, ty + 16, 44, 24, 6, '#BAE6FD', _C0, 1.8);
    _ss(ctx,'rgba(255,255,255,0.65)'); _lw(ctx,3);
    for (let i = 0; i < 4; i++) {
      _ln(ctx, tx + 540, ty + 14 + i * 20, tx + 680 + i * 24, ty + 14 + i * 20);
    }
    _r(ctx);
  }

  drawTunnelsForeground(ctx, world, leftV, rightV) {
    if (!world.level.tunnels.length) return;
    for (const tun of world.level.tunnels) {
      const left = ORIGIN_X + tun.x - world.trainX;
      const right = left + tun.len;
      if (right < leftV - 100 || left > rightV + 140) continue;

      const beamBottom = GROUND_Y + tun.clearY;
      _sv(ctx);
      // 桥面、横梁与警戒边共用同一限高位置。
      const deckTop = beamBottom - BRIDGE_DEPTH;
      const isWalkable = Boolean(tun.walkableDeck);
      _rf(ctx, left, deckTop, tun.len, 60, isWalkable ? '#D97706' : _C12);
      _rf(ctx, left, deckTop + 15, 9, 44, isWalkable ? '#92400E' : _C13);
      _fr(ctx,right - 9, deckTop + 15, 9, 44);
      _fr(ctx,left, beamBottom - 28, tun.len, 10);
      _rf(ctx, left - 4, deckTop - 2, tun.len + 8, 12, isWalkable ? _C2 : _C14);
      _ss(ctx,_C8);
      _lw(ctx,2);
      _sr(ctx,left - 4, deckTop - 2, tun.len + 8, 12);

      if (isWalkable) {
        // 黄顶跑酷天桥：醒目跑道引导箭头 + 前沿起跳踏板
        _fs(ctx,_C5);
        for (let x = left + 14; x < right - 14; x += 28) {
          _fr(ctx,x, deckTop + 2, 14, 4);
        }
        // 桥头左侧跳板斜坡提示
        _fs(ctx,_C2);
        _ss(ctx,_C8);
        _lw(ctx,2);
        _m2(ctx,left - 18, deckTop + 14,left - 2, deckTop - 2);
        _lt(ctx,left - 2, deckTop + 14);
        _cp(ctx);
        _f0(ctx);
        _s0(ctx);
      }

      // 黄黑警戒条
      _rf(ctx, left, beamBottom - 18, tun.len, 18, isWalkable ? _C6 : _C2);
      _sv(ctx);
      _bp(ctx); ctx.rect(left, beamBottom - 18, tun.len, 18); _cl(ctx);
      _fs(ctx,_C8);
      for (let sx = left - 20; sx < right + 20; sx += 26) {
        _m2(ctx,sx, beamBottom,sx + 12, beamBottom);
        _lt(ctx,sx + 22, beamBottom - 18); _lt(ctx,sx + 10, beamBottom - 18);
        _cp(ctx); _f0(ctx);
      }
      _r(ctx);
      _ss(ctx,_C8); _lw(ctx,2.5);
      _sr(ctx,left, beamBottom - 18, tun.len, 18);

      // 桥墩纵影
      _rf(ctx, left, beamBottom, 16, GROUND_Y - beamBottom, _X3);
      _fr(ctx,right - 16, beamBottom, 16, GROUND_Y - beamBottom);

      if (!isWalkable) {
        const lit = world.bridgeBank?.gate === tun;
        const sx = right + 18, sy = beamBottom + 30;
        _ln(ctx, right - 6, sy, sx, sy, '#3a4846', 5);
        _rb(ctx, sx - 14, sy - 18, 28, 36, 9, '#213642', '#eddfb7', 2);
        _ci(ctx, sx, sy, 10, lit ? '#89f0b0' : '#58716b');
        if (lit) {
          _ln(ctx, sx - 5, sy + 2, sx, sy - 4, '#134841', 3);
          _ln(ctx, sx, sy - 4, sx + 5, sy + 2, '#134841', 3);
        }
      }

      // 醒目限高与操作口诀牌（黄顶桥提示“▲起跳跑桥”，黑梁桥提示“▼按住缩头”）
      const badgeTxt = isWalkable ? L('▲ JUMP ON TOP!', '▲ 跳上黄顶桥!') : L('▼ HOLD DUCK!', '▼ 按住缩头!');
      _fn(ctx,`900 12.5px ${FONT}`);
      const bw = _mx(134, _mt2(ctx,badgeTxt).width + 22);
      _rb(ctx, left + tun.len * 0.5 - bw / 2, beamBottom - 47, bw, 25, 7, isWalkable ? _C5 : _C8);
      _st(ctx, isWalkable ? '#B45309' : _C2, 1.8);
      _fs(ctx,isWalkable ? '#78350F' : _C5);
      _ta(ctx,_AC);
      _ft(ctx,badgeTxt, left + tun.len * 0.5, beamBottom - 30);
      _r(ctx);
    }
  }

  /** 站台长单排一字排开候车队伍：从左侧进站口一直排到排头，一簇一簇清晰无遮挡、零跳行！ */
  drawSmoke(ctx, theme) {
    for (const s of this.smoke) {
      const a = _mx(0, s.life / s.max);
      _bp(ctx); _ar(ctx,s.x, s.y, s.r, 0, PI2);
      ctx.fillStyle = theme.isNight
        ? `rgba(241, 245, 249, ${(a * 0.38).toFixed(3)})`
        : `rgba(255, 255, 255, ${(a * 0.65).toFixed(3)})`;
      _f0(ctx);
    }
  }

  drawSparksAndConfetti(ctx) {
    for (const p of this.sparks) {
      const a = _mx(0, p.life / p.max);
      _sv(ctx); _ga(ctx,a); _fs(ctx,p.color);
      if (p.kind === 'star') {
        _tr(ctx,p.x, p.y); _rt(ctx,p.life * 8);
        _bp(ctx);
        for (let i = 0; i < 8; i++) {
          const r = i % 2 ? p.size * 0.42 : p.size;
          const ang = (i / 8) * PI2;
          i ? _lt(ctx,_cs(ang) * r, _sn(ang) * r) : _mt(ctx,_cs(ang) * r, _sn(ang) * r);
        }
        _cp(ctx); _f0(ctx);
      } else {
        _ci(ctx, p.x, p.y, p.size * a, ctx.fillStyle);
      }
      _r(ctx);
    }
    for (const c of this.confetti) {
      const a = _mn(1, c.life / 0.6);
      _sv(ctx); _ga(ctx,a); _tr(ctx,c.x, c.y); _rt(ctx,c.rot);
      _rf(ctx, -c.w / 2, -c.h / 2, c.w, c.h, c.color);
      _r(ctx);
    }
  }

  drawPops(ctx) {
    _sv(ctx);
    _ta(ctx,_AC);
    for (const p of this.pops) {
      const a = _mn(1, (p.life / p.max) * 1.4);
      _ga(ctx,a);
      _fn(ctx,`900 ${p.size}px ${FONT}`);
      _lw(ctx,4.5); _ss(ctx,_C8);
      _stx(ctx,p.text, p.x, p.y);
      _fs(ctx,p.color);
      _ft(ctx,p.text, p.x, p.y);
    }
    _r(ctx);
  }

  drawBanterBanner(ctx) {
    const b = this.banner;
    const u = 1 - b.life / b.max;
    const popScale = u < 0.14 ? 0.72 + (u / 0.14) * 0.36 : 1.0;
    const alpha = b.life < 0.28 ? b.life / 0.28 : 1.0;
    _sv(ctx);
    _ga(ctx,alpha);
    // 上移至 y=108 并适度收敛字号，绝不遮挡黄顶天桥面上奔跑的跑酷小人！
    _tr(ctx,VW / 2, 108);
    _sc(ctx,popScale, popScale);
    _fn(ctx,`900 28px ${FONT}`);
    _ta(ctx,_AC);
    _lw(ctx,7);
    _ss(ctx,_C8);
    _stx(ctx,b.text, 0, 0);
    _fs(ctx,b.color);
    _ft(ctx,b.text, 0, 0);
    _r(ctx);
  }
}
