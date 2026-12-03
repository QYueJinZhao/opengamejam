// DOM HUD：标题 / 选关 / 车库商店 / 起点装车 / 驾驶顶栏 / 复古车票结算 / 暂停。
// 全部界面为复古南亚车票风格，触屏热区 >= 56px。
import { ZONES, LEVELS, getLevel, levelRoadTags } from '../core/levels.js';
import {
  VEHICLES,
  VEHICLE_IDS,
  getVehicle,
  POSES,
  POSE_IDS,
  FACINGS,
  ALIGN_MODES,
  allowedPosesForSlot,
  zoneLabel,
} from '../core/vehicles.js';
import { getArchetype } from '../core/comedy_systems.js';
import {
  COSMETICS,
  isLevelUnlocked,
  isVehicleUnlocked,
  isEndlessUnlocked,
} from '../core/profile.js';

const fmt = (t) => {
  if (!Number.isFinite(t)) return '--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  if (m > 0) return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  return `${s.toFixed(1)}s`;
};

const WARN_TEXT = {
  GRIP_GRACE: '抓不住啦！按住 S 或「压低」救人',
  LOW_BAR: '限高！按住 S 全员压低',
  COW: '神牛挡道！绕开或用气球/喇叭',
  LANE_CHANGE: '前车打灯，准备变道',
  CROSSING: '行人横穿！注意让行',
  RAMP: '前方坡道，准备起跳',
  SLIP: '香蕉皮油渍！注意防滑',
  GRIP_RISK: '外挂快甩飞！回正或按住 S 抓稳',
};

const PAINTS_UI = COSMETICS.paints;
const HORNS_UI = COSMETICS.horns;
const HATS_UI = COSMETICS.hats;

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
const badgeLabel = (badge) => typeof badge === 'string'
  ? badge
  : [badge?.icon, badge?.name].filter(Boolean).join(' ');

const STATION_TOOLS = [
  { mode: 'select', label: '选择', key: 'Q', symbol: '↖' },
  { mode: 'translate', label: '移动', key: 'W', symbol: '✥' },
  { mode: 'rotate', label: '旋转', key: 'E', symbol: '↻' },
];

function stationChoice(action, value, label, active, disabled = false, title = '') {
  return `<button type="button" class="paper-choice" data-action="${action}" data-val="${escapeHtml(value)}"
    aria-pressed="${active}" ${disabled ? 'disabled' : ''} ${title ? `title="${escapeHtml(title)}"` : ''}>${escapeHtml(label)}</button>`;
}

function stationField(label, content, note = '') {
  return `<section class="paper-field" aria-label="${label}">
    <div class="field-heading"><h3>${label}</h3>${note}</div>${content}</section>`;
}

function stationDetails(id, label, content) {
  return `<details class="ticket-fold" data-section="${id}"><summary>${label}</summary>
    <div class="fold-body">${content}</div></details>`;
}

function renderPassengerFields({ slot, placement }, moveMode) {
  const allowed = allowedPosesForSlot(slot);
  const poseChoices = POSE_IDS.map((id) =>
    stationChoice('set-pose', id, POSES[id].label, placement.pose === id, !allowed.includes(id))).join('');
  const yaw = placement.yaw ?? 0;
  const facingChoices = FACINGS.map(({ yaw: angle, short }) => {
    const active = Math.abs(Math.atan2(Math.sin(yaw - angle), Math.cos(yaw - angle))) < 0.01;
    return stationChoice('set-yaw', angle, short, active);
  }).join('');
  const offset = placement.offset ?? [0, 0, 0];
  const axes = [
    ['x', '左右', '向左', '向右', 0.08],
    ['y', '高度', '向下', '向上', 0.06],
    ['z', '前后', '向后', '向前', 0.08],
  ].map(([axis, label, less, more, step], i) => {
    const value = Math.round(offset[i] * 100);
    return `<div class="axis-row axis-${axis}">
      <span class="axis-name"><b>${axis.toUpperCase()}</b>${label}</span>
      <output aria-label="${label}偏移">${value > 0 ? '+' : ''}${value}<small> cm</small></output>
      <button type="button" data-action="nudge" data-d${axis}="-${step}" aria-label="${less}微移" title="${less} ${step * 100} 厘米">−</button>
      <button type="button" data-action="nudge" data-d${axis}="${step}" aria-label="${more}微移" title="${more} ${step * 100} 厘米">＋</button></div>`;
  }).join('');
  const reset = `<button class="field-reset" data-action="reset-offset" ${offset.some((v) => Math.abs(v) > 0.005) ? '' : 'disabled'}>归位</button>`;
  const degrees = Math.round(yaw * 180 / Math.PI);
  return `${stationField('位置', `<div class="axis-table">${axes}</div>`, reset)}
    ${stationField('朝向', `<div class="paper-options">${facingChoices}</div>`, `<span>${degrees}°</span>`)}
    ${stationField('姿势', `<div class="paper-options">${poseChoices}</div>`)}
    <div class="passenger-actions">
      <button class="paper-choice" data-action="editor-hug" title="贴紧司机或邻座形成零重叠环抱（H）">🤝 贴身抱紧</button>
      <button class="paper-choice" data-action="toggle-move" aria-pressed="${moveMode}">${moveMode ? '取消换位' : '更换挂点'}</button>
      <button class="paper-choice remove-rider" data-action="remove-slot" title="让选中乘客下车（Delete）">乘客下车</button>
    </div>`;
}

function renderBrushFields(brush) {
  const positions = [['click', '随点'], ['left', '偏左'], ['center', '居中'], ['right', '偏右']];
  const positionChoices = positions.map(([id, label]) =>
    stationChoice('brush-pos', id, label, (brush.posBias ?? 'click') === id)).join('');
  const poseChoices = stationChoice('brush-pose', 'auto', '自动', brush.pose === 'auto') +
    POSE_IDS.map((id) => stationChoice('brush-pose', id, POSES[id].short, brush.pose === id)).join('');
  const facingChoices = stationChoice('brush-yaw', 'auto', '自动', brush.yaw === 'auto') +
    FACINGS.map(({ yaw, short }) => stationChoice('brush-yaw', yaw, short,
      brush.yaw !== 'auto' && Math.abs(Number(brush.yaw) - yaw) < 0.05)).join('');
  return stationDetails('brush', '放置笔刷',
    stationField('落点', `<div class="paper-options">${positionChoices}</div>`) +
    stationField('初始朝向', `<div class="paper-options">${facingChoices}</div>`) +
    stationField('初始姿势', `<div class="paper-options">${poseChoices}</div>`));
}

function renderRiderPicker(selected, riders, next, load) {
  const selectedName = selected ? getArchetype(selected.placement.archetype).name : '';
  const title = selectedName || (load ? '选择车上乘客' : (next?.name ?? '等待上客'));
  const subtitle = selected ? `乘客 ${String(selected.identity?.id ?? '').padStart(2, '0')} · ${zoneLabel(selected.slot.zone)} · ${POSES[selected.placement.pose]?.label ?? ''}`
    : load ? '也可以直接点车上的人' : '下一位上车 · 点车身或彩环放人';
  const identity = `<span class="rider-identity"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subtitle)}</small></span>`;
  if (!riders.length) return `<div class="rider-ticket">${identity}</div>`;
  const list = riders.map(({ id, label }) =>
    stationChoice('editor-select', id, label, selected?.slot.id === id)).join('');
  return `<details class="rider-ticket rider-picker" data-section="riders">
    <summary title="从车上乘客名单中选择">${identity}<span class="list-caption">名单 ▾</span></summary>
    <div class="rider-list" role="group" aria-label="车上乘客">${list}</div></details>`;
}

function renderSynergyChips(synergies) {
  if (!synergies?.length) return '';
  const chips = synergies.map((synergy) => {
    const bonus = synergy?.bonusText ? ` · ${synergy.bonusText}` : '';
    return `<span class="synergy-chip" title="${escapeHtml(synergy?.desc)}">${escapeHtml(badgeLabel(synergy) + bonus)}</span>`;
  }).join('');
  return `<div class="synergy-row">${chips}</div>`;
}

const TABLOID_DEFAULTS = { heatLabel: '街头热搜', headline: '冲线名场面' };

export async function renderTabloidPoster(photo) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 820;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法绘制海报');

  const paper = '#fff4dc';
  const ink = '#211a1c';
  const red = '#b61f2b';
  const font = '"Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
  const { heatLabel, headline, badges } = { ...TABLOID_DEFAULTS, ...photo.tabloid };
  ctx.textBaseline = 'middle';
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 640, 820);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 616, 796);

  ctx.fillStyle = red;
  ctx.fillRect(24, 24, 592, 72);
  ctx.fillStyle = paper;
  ctx.font = `900 36px ${font}`;
  ctx.textAlign = 'center';
  ctx.fillText('满载狂飙 · 街头热搜头版', 320, 62, 560);
  ctx.fillStyle = red;
  ctx.font = `900 23px ${font}`;
  ctx.textAlign = 'left';
  const heatText = heatLabel.startsWith('🔥') ? heatLabel : '🔥 ' + heatLabel;
  ctx.fillText(heatText, 32, 123, 576);

  const frame = { x: 32, y: 148, width: 576, height: 344 };
  ctx.fillStyle = ink;
  ctx.fillRect(frame.x, frame.y, frame.width, frame.height);
  if (photo.dataUrl) {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('无法读取冲线快照'));
      img.src = photo.dataUrl;
    });
    const scale = Math.min((frame.width - 8) / image.naturalWidth, (frame.height - 8) / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.save();
    ctx.imageSmoothingQuality = 'high';
    if (photo.grayscale) ctx.filter = 'grayscale(1) contrast(1.1)';
    ctx.drawImage(image, frame.x + (frame.width - width) / 2, frame.y + (frame.height - height) / 2, width, height);
    ctx.restore();
  } else {
    ctx.fillStyle = paper;
    ctx.font = `800 26px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillText(`第 ${photo.trip ?? '—'} 趟冲线！`, 320, 320, 560);
  }

  ctx.save();
  ctx.translate(504, 451);
  ctx.rotate(-Math.PI / 22);
  ctx.fillStyle = paper;
  ctx.fillRect(-82, -24, 164, 48);
  ctx.strokeStyle = red;
  ctx.lineWidth = 4;
  ctx.strokeRect(-82, -24, 164, 48);
  ctx.fillStyle = red;
  ctx.font = `900 28px ${font}`;
  ctx.textAlign = 'center';
  ctx.fillText(photo.stamp ?? '冲线', 0, 0, 148);
  ctx.restore();

  ctx.fillStyle = ink;
  ctx.font = `900 46px ${font}`;
  ctx.textAlign = 'left';
  let firstLine = '';
  let secondLine = '';
  for (const character of String(headline)) {
    if (secondLine || ctx.measureText(firstLine + character).width > 576) secondLine += character;
    else firstLine += character;
  }
  ctx.fillText(firstLine, 32, secondLine ? 540 : 568, 576);
  if (secondLine) ctx.fillText(secondLine.trimStart(), 32, 596, 576);

  const styleBonus = photo.styleCoins > 0 ? ` · +${photo.styleCoins}` : '';
  const stats = [
    ['阵型', badgeLabel(photo.formation) || '自由搭配'],
    ['送达', `${photo.survivors ?? 0}/${photo.departed ?? 0} 人`],
    ['风格', `×${(photo.styleMultiplier ?? 1).toFixed(2)}${styleBonus}`],
  ];
  ctx.fillStyle = '#ffebbf';
  ctx.fillRect(32, 642, 576, 94);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 642, 576, 94);
  stats.forEach(([label, value], index) => {
    const x = 32 + index * 192;
    ctx.fillStyle = ink;
    if (index > 0) ctx.fillRect(x, 642, 2, 94);
    ctx.font = `900 23px ${font}`;
    ctx.fillText(value, x + 12, 706, 168);
    ctx.fillStyle = red;
    ctx.font = `800 18px ${font}`;
    ctx.fillText(label, x + 12, 668);
  });

  const posterBadges = (badges ?? []).slice(0, 3);
  const badgeLimit = posterBadges.length + 2;
  const seenBadges = new Set(badges ?? []);
  for (const synergy of photo.synergies ?? []) {
    const label = badgeLabel(synergy);
    const name = synergy?.name;
    if (!label || seenBadges.has(label) || seenBadges.has(name)) continue;
    posterBadges.push(label);
    seenBadges.add(label);
    if (name) seenBadges.add(name);
    if (posterBadges.length === badgeLimit) break;
  }
  if (posterBadges.length) {
    ctx.fillStyle = '#ffebbf';
    ctx.fillRect(32, 742, 576, 22);
    ctx.fillStyle = ink;
    ctx.font = `800 16px ${font}`;
    ctx.textAlign = 'center';
    ctx.fillText(posterBadges.join(' · '), 320, 753, 560);
  }

  ctx.fillStyle = '#775749';
  ctx.font = `800 17px ${font}`;
  ctx.textAlign = 'center';
  ctx.fillText('OVERLOAD EXPRESS 3D', 320, 774);
  return canvas.toDataURL('image/png');
}

export class Hud {
  constructor(root, callbacks, input) {
    this.root = root;
    this.cb = callbacks;
    this.actions = callbacks;
    this.input = input;
    this.profile = null;
    this.selectedVehicle = 'escooter';
    this.tab = 'levels';
    this.current = null;
    this.activeChallenge = null;
    this._lastPhoto = null;
    this.speedOn = false;
    this.warningKey = null;
    this._muted = false;

    root.innerHTML = `
      <div class="screen" id="screen-title" hidden>
        <div class="title-wrap">
          <div class="title-brand">
            <h1 class="logo">满载狂飙 <small>3D</small></h1>
          </div>
          <div class="title-card">
            <div class="challenge-banner hidden" data-ref="challengeBanner"></div>
            <button class="btn primary big" data-action="play">开始跑单</button>
            <div class="wallet">金币 <span data-ref="title-coins">0</span></div>
            <div class="title-hint hint-keys">A/D 或 ←/→ 变道 · 空格跳跃 · S 压低 · H 鸣笛</div>
            <div class="title-hint hint-touch">左右滑动变道 · 上滑跳跃 · 下滑压低<br>也可使用下方驾驶按钮</div>
          </div>
        </div>
      </div>

      <div class="screen" id="screen-levels" hidden>
        <div class="panel">
          <div class="ls-head">
            <div>
              <h2 class="ls-title">选择跑单</h2>
              <div class="ls-sub">3 条线路，18 个站点</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <div class="wallet">金币 <span data-ref="menu-coins">0</span></div>
              <button class="btn icon" data-action="mute" title="静音 M">M</button>
            </div>
          </div>
          <div data-ref="menu-body"></div>
        </div>
      </div>

      <div class="screen" id="screen-station" hidden>
        <div class="viewport-tools">
          <div class="enamel-tools" role="group" aria-label="摆阵视口工具">
            <div class="transform-tools" role="group" aria-label="变换工具">
              ${STATION_TOOLS.map(({ mode, label, key, symbol }) => `
                <button class="view-tool" data-action="editor-tool" data-val="${mode}" aria-label="${label}工具"
                  title="${label}（${key}）" aria-keyshortcuts="${key}" aria-pressed="false">
                  <span class="tool-symbol" aria-hidden="true">${symbol}</span>
                  <span class="tool-label">${label}</span><kbd>${key}</kbd></button>`).join('')}
            </div>
            <details class="camera-menu" data-ref="editor-camera-menu">
              <summary class="view-tool" title="视角与操作说明" aria-label="视角与操作说明">
                <span class="tool-symbol" aria-hidden="true">⊙</span><span class="tool-label">视角</span>
                <span class="camera-scale" data-ref="editor-zoom">100%</span>
              </summary>
              <div class="camera-popover">
                <div class="camera-actions" role="group" aria-label="视角操作">
                  <button data-action="editor-camera" data-val="closer">拉近 ＋</button>
                  <button data-action="editor-camera" data-val="farther">拉远 −</button>
                  <button data-action="editor-camera" data-val="up">升高 ↑</button>
                  <button data-action="editor-camera" data-val="down">降低 ↓</button>
                  <button data-action="editor-camera" data-val="focus" title="聚焦（F）">聚焦</button>
                  <button data-action="editor-camera" data-val="reset">全车视角</button>
                </div>
                <div class="viewport-guide hint-keys">
                  <p><b>工具</b>Q 选择，W 移动，E 旋转</p>
                  <p><b>环绕</b>拖空白处或 Alt ＋ 左键</p>
                  <p><b>平移</b>拖中键　<b>缩放</b>滚轮或 Alt ＋ 右键</p>
                  <p><b>飞行</b>拖右键转头，按住右键用 WASD 移动、Q 降 E 升</p>
                  <p><b>选中</b>F 聚焦，Delete 下车</p>
                </div>
                <div class="viewport-guide hint-touch">
                  <p><b>环绕</b>单指拖空白处　<b>缩放</b>双指捏合</p>
                  <p><b>编辑</b>点选乘客后拖动轴柄或转向环</p>
                </div>
              </div>
            </details>
            <button class="view-tool" data-action="editor-snap" aria-pressed="true" title="网格吸附（G，拖动按住 Shift 临时关闭）">
              <span class="tool-symbol" aria-hidden="true">⊞</span><span class="tool-label" data-ref="editor-snap-label">吸附</span><kbd>G</kbd>
            </button>
            <button class="view-tool" data-action="editor-undo" title="撤销（Ctrl+Z）" disabled>
              <span class="tool-symbol" aria-hidden="true">↶</span><span class="tool-label">撤销</span>
            </button>
            <button class="view-tool" data-action="action-board" aria-pressed="false" title="切换到乘客越肩动作上车（B）">
              <span class="tool-symbol" aria-hidden="true">🧍</span><span class="tool-label">挤车</span><kbd>B</kbd>
            </button>
            <button class="view-tool compare-tool" data-action="editor-compare" aria-pressed="false" disabled>
              <span class="tool-symbol" aria-hidden="true">⇄</span><span class="tool-label" data-ref="editor-compare-label">修改前</span>
            </button>
          </div>
          <div class="viewport-cue" data-ref="editor-cue"></div>
          <div class="action-bar" data-ref="action-bar" hidden>
            <button class="act-btn" data-action="action-jump">跳 Space</button>
            <button class="act-btn primary" data-action="action-commit" data-ref="action-commit-btn">🤝 抱紧落位 E</button>
            <button class="act-btn" data-action="action-pose" data-val="sit">坐</button>
            <button class="act-btn" data-action="action-pose" data-val="prone">趴</button>
            <button class="act-btn" data-action="action-pose" data-val="cling">抱</button>
            <button class="act-btn" data-action="action-pose" data-val="stand">站</button>
            <button class="act-btn" data-action="action-fill">一键群挤</button>
          </div>
          <div class="station-quip" data-ref="station-quip" role="status" hidden><span></span></div>
        </div>
        <div class="station-dock">
          <div class="panel station-panel" data-ref="station-panel"></div>
          <section class="station-drawer" id="station-drawer" aria-label="摆阵工具" hidden>
            <div class="drawer-head"><h2 data-ref="editor-title">摆阵工具</h2>
              <button class="drawer-close" data-action="close-station-tools" aria-label="收起摆阵工具" title="收起（Esc）">×</button></div>
            <div class="drawer-body" data-ref="editor-fields"></div>
          </section>
        </div>
      </div>

      <div class="hud" id="hud-driving" hidden style="position:absolute;inset:0;pointer-events:none">
        <div class="driving-top">
          <div class="hud-bar">
            <div class="hud-card left">
              <div>
                <div class="hud-label">待送</div>
                <div class="hud-num" data-ref="hud-remaining">0</div>
              </div>
              <div>
                <div class="hud-label">载客</div>
                <div class="hud-load"><span data-ref="hud-load">0</span><small data-ref="hud-cap">/0</small></div>
              </div>
            </div>
            <div class="hud-card center">
              <div class="time-row">
                <div class="time-main" data-ref="hud-time">0.0s</div>
                <div class="grade-live" data-ref="hud-grade">--</div>
                <div class="hud-speed" data-ref="hud-speed">0 km/h</div>
              </div>
              <div class="progress">
                <div class="fill" data-ref="hud-fill"></div>
                <div class="tick" data-ref="tick-ss" style="left:0%"></div>
                <div class="tick" data-ref="tick-s" style="left:0%"></div>
                <div class="tick" data-ref="tick-a" style="left:0%"></div>
              </div>
            </div>
            <div class="hud-card right">
              <button class="btn icon" data-action="pause" title="暂停 P">II</button>
              <button class="btn icon" data-action="mute" title="静音 M">M</button>
            </div>
          </div>
          <div class="warning-banner" data-ref="warning" role="status"></div>
          <div class="buff-row" data-ref="buffs">
            <div class="buff-pill static-mode" data-ref="buff-static">非模拟稳态</div>
            <div class="turbo-pill" data-ref="turbo">冲刺</div>
            <div class="buff-pill bungee" data-ref="buff-bungee">🪢 绑绳护盾</div>
            <div class="buff-pill balloon" data-ref="buff-balloon">🎈 气球减重</div>
            <div class="buff-pill magnet" data-ref="buff-magnet">🧲 招财磁铁</div>
            <div class="buff-pill boost" data-ref="buff-boost">⚡ 加速冲刺</div>
            <div class="buff-pill spicy" data-ref="buff-spicy">🌶️ 香辣喷射</div>
            <div class="buff-pill disco" data-ref="buff-disco">🕺 狂欢吸金</div>
          </div>
          <div class="stunt-banner" data-ref="stunt-banner" role="status" hidden></div>
        </div>
        <div class="arrival-photo" id="arrival-photo" hidden>
          <div class="polaroid" data-ref="polaroid"></div>
        </div>
        <div class="floaters" data-ref="floaters"></div>
        <div class="touch-controls">
          <div class="tc-left">
            <button class="tc-btn" data-ctl="left" aria-label="左移">←</button>
            <button class="tc-btn" data-ctl="right" aria-label="右移">→</button>
          </div>
          <div class="tc-actions">
            <button class="horn-btn" data-action="manual-horn" data-ref="hornBtn" title="鸣笛 H">📣 喇叭 <span data-ref="hornCd">H</span></button>
            <div class="tc-right">
              <button class="tc-btn duck" data-ctl="duck">压低</button>
              <button class="tc-btn jump" data-ctl="jump">跳跃</button>
            </div>
          </div>
        </div>
      </div>

      <div class="screen" id="screen-results" hidden><div class="ticket" data-ref="ticket"></div></div>

      <div class="screen" id="screen-pause" hidden>
        <div class="panel pause-card">
          <h2>暂停</h2>
          <div class="pause-actions">
            <button class="btn primary big" data-action="resume">继续跑单</button>
            <button class="btn" data-action="restart">从头再来</button>
            <button class="btn" data-action="quit">返回选关</button>
            <button class="btn icon" data-action="mute" style="margin:0 auto">M</button>
          </div>
          <div class="muted-note">按 P / Esc 继续 · M 静音 · F2 挂点调试</div>
        </div>
      </div>

      <div id="stage-loader" hidden>
        <div class="stage-loader-card">
          <div class="sl-row"><span data-ref="sl-label">正在准备车辆与赛道…</span><b data-ref="sl-pct">0%</b></div>
          <div class="boot-bar"><div class="boot-fill" data-ref="sl-fill"></div></div>
        </div>
      </div>
      <div id="toasts"></div>
      <div id="flash"></div>
      <style>
        .challenge-banner {
          margin-bottom: 8px; padding: 8px 10px; text-align: left; line-height: 1.35;
          color: #211a1c; background: #fff1bf; border: 2px solid #b61f2b; border-radius: 10px;
          box-shadow: 0 2px 0 #b61f2b; overflow-wrap: anywhere;
        }
        .challenge-banner.hidden { display: none; }
        .challenge-banner strong { color: #9f1a28; }
        .challenge-detail { margin: 2px 0 6px; font-size: .875rem; }
        .challenge-actions, .synergy-row { display: flex; flex-wrap: wrap; gap: 6px; }
        .synergy-row { margin-top: 4px; }
        .synergy-chip {
          padding: 2px 8px; border: 1px solid #a97ee0; border-radius: 999px;
          color: #292153; background: #f6eaff; box-shadow: 0 0 7px #c18fff99;
          font-size: .75rem; font-weight: 800; overflow-wrap: anywhere;
        }
        .preset-row, .polaroid-actions, .ticket-actions { flex-wrap: wrap; }
        .wobble-btn { border-style: dashed; }
        .horn-btn {
          display: inline-flex; align-items: center; gap: 5px; min-height: 34px; padding: 4px 9px;
          border: 2px solid #211a1c; border-radius: 10px; box-shadow: 0 2px 0 #211a1c;
          background: #ffd36a; color: #211a1c; font: inherit; font-size: .82rem; font-weight: 800;
          cursor: pointer; pointer-events: auto; white-space: nowrap;
        }
        .horn-btn span {
          min-width: 4ch; padding: 2px 4px; border-radius: 4px; background: #fff4dc;
          text-align: center; font-variant-numeric: tabular-nums; pointer-events: none;
        }
        .horn-btn.cooling { opacity: .72; cursor: default; }
        .touch .horn-btn { min-height: 56px; }
      </style>
    `;

    this.screens = {
      title: root.querySelector('#screen-title'),
      levels: root.querySelector('#screen-levels'),
      station: root.querySelector('#screen-station'),
      results: root.querySelector('#screen-results'),
      pause: root.querySelector('#screen-pause'),
    };
    this.hud = root.querySelector('#hud-driving');
    this.refs = {
      titleCoins: root.querySelector('[data-ref="title-coins"]'),
      menuCoins: root.querySelector('[data-ref="menu-coins"]'),
      menuBody: root.querySelector('[data-ref="menu-body"]'),
      challengeBanner: root.querySelector('[data-ref="challengeBanner"]'),
      stationPanel: root.querySelector('[data-ref="station-panel"]'),
      stationDrawer: root.querySelector('#station-drawer'),
      stationQuip: root.querySelector('[data-ref="station-quip"]'),
      editorTitle: root.querySelector('[data-ref="editor-title"]'),
      editorFields: root.querySelector('[data-ref="editor-fields"]'),
      editorTools: root.querySelectorAll('[data-action="editor-tool"]'),
      editorSnap: root.querySelector('[data-action="editor-snap"]'),
      editorUndo: root.querySelector('[data-action="editor-undo"]'),
      actionBoardBtn: root.querySelector('[data-action="action-board"]'),
      actionBar: root.querySelector('[data-ref="action-bar"]'),
      actionCommitBtn: root.querySelector('[data-ref="action-commit-btn"]'),
      editorCameraMenu: root.querySelector('[data-ref="editor-camera-menu"]'),
      editorZoom: root.querySelector('[data-ref="editor-zoom"]'),
      editorCompare: root.querySelector('[data-action="editor-compare"]'),
      editorCompareLabel: root.querySelector('[data-ref="editor-compare-label"]'),
      editorCue: root.querySelector('[data-ref="editor-cue"]'),
      ticket: root.querySelector('[data-ref="ticket"]'),
      remaining: root.querySelector('[data-ref="hud-remaining"]'),
      load: root.querySelector('[data-ref="hud-load"]'),
      cap: root.querySelector('[data-ref="hud-cap"]'),
      time: root.querySelector('[data-ref="hud-time"]'),
      grade: root.querySelector('[data-ref="hud-grade"]'),
      speed: root.querySelector('[data-ref="hud-speed"]'),
      fill: root.querySelector('[data-ref="hud-fill"]'),
      tickSS: root.querySelector('[data-ref="tick-ss"]'),
      tickS: root.querySelector('[data-ref="tick-s"]'),
      tickA: root.querySelector('[data-ref="tick-a"]'),
      turbo: root.querySelector('[data-ref="turbo"]'),
      buffStatic: root.querySelector('[data-ref="buff-static"]'),
      buffBungee: root.querySelector('[data-ref="buff-bungee"]'),
      buffBalloon: root.querySelector('[data-ref="buff-balloon"]'),
      buffMagnet: root.querySelector('[data-ref="buff-magnet"]'),
      buffBoost: root.querySelector('[data-ref="buff-boost"]'),
      buffSpicy: root.querySelector('[data-ref="buff-spicy"]'),
      buffDisco: root.querySelector('[data-ref="buff-disco"]'),
      stuntBanner: root.querySelector('[data-ref="stunt-banner"]'),
      hornBtn: root.querySelector('[data-ref="hornBtn"]'),
      hornCd: root.querySelector('[data-ref="hornCd"]'),
      arrivalPhoto: root.querySelector('#arrival-photo'),
      polaroid: root.querySelector('[data-ref="polaroid"]'),
      warning: root.querySelector('[data-ref="warning"]'),
      floaters: root.querySelector('[data-ref="floaters"]'),
      flash: root.querySelector('#flash'),
      toasts: root.querySelector('#toasts'),
      stageLoader: root.querySelector('#stage-loader'),
      slLabel: root.querySelector('[data-ref="sl-label"]'),
      slPct: root.querySelector('[data-ref="sl-pct"]'),
      slFill: root.querySelector('[data-ref="sl-fill"]'),
    };
    this.speedlines = document.querySelector('#speedlines');
    const touchLayout = matchMedia('(pointer: coarse), (max-width: 759px)');
    const updateTouchLayout = () => {
      this.touch = touchLayout.matches;
      document.body.classList.toggle('touch', this.touch);
    };
    updateTouchLayout();
    touchLayout.addEventListener('change', updateTouchLayout);

    root.addEventListener('click', (e) => this._onClick(e));
    document.addEventListener('pointerdown', (e) => {
      const menu = this.refs.editorCameraMenu;
      if (menu.open && !menu.contains(e.target)) menu.open = false;
    }, true);
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.current !== 'station') return;
      if (this.refs.editorCameraMenu.open) {
        e.preventDefault();
        this.refs.editorCameraMenu.open = false;
        this.refs.editorCameraMenu.querySelector('summary').focus({ preventScroll: true });
      } else if (!this.refs.stationDrawer.hidden) {
        e.preventDefault();
        this._setStationTools(false);
      }
    }, true);
    root.addEventListener('pointerover', (e) => {
      const chip = e.target.closest?.('[data-action="vehicle"]');
      if (chip && !chip.classList.contains('locked')) {
        this.cb.onPrefetchVehicle?.(chip.dataset.id);
      }
      const lvCard = e.target.closest?.('[data-action="start-level"]');
      if (lvCard && !lvCard.classList.contains('locked')) {
        this.cb.onPrefetchLevel?.(Number(lvCard.dataset.id));
      }
    });
    this._bindTouch();
  }

  _onClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el || el.matches(':disabled')) return;
    const action = el.dataset.action;
    if (action !== 'mute') this.cb.gesture?.();
    switch (action) {
      case 'play':
        this.cb.onPlay?.();
        break;
      case 'accept-challenge':
        this.actions.onAcceptChallenge?.(this.activeChallenge);
        break;
      case 'dismiss-challenge':
        this.showChallengeBanner(null);
        break;
      case 'mute':
        this.cb.onToggleMute?.();
        break;
      case 'tab':
        this.tab = el.dataset.id;
        this.showLevels(this.profile, this.selectedVehicle);
        break;
      case 'start-level':
        this.cb.onStartLevel?.(Number(el.dataset.id), this.selectedVehicle);
        break;
      case 'locked-level':
        this.toast(el.dataset.unlock, true);
        break;
      case 'start-endless':
        this.cb.onStartEndless?.(this.selectedVehicle);
        break;
      case 'vehicle': {
        const v = getVehicle(el.dataset.id);
        if (!isVehicleUnlocked(this.profile, v)) {
          this.toast(`S${v.unlockLevel} 解锁后可用`, true);
          return;
        }
        this.selectedVehicle = v.id;
        this.cb.onSelectVehicle?.(v.id);
        this.showLevels(this.profile, this.selectedVehicle);
        break;
      }
      case 'buy': {
        const cat = el.dataset.cat;
        const id = el.dataset.id;
        this.cb.onBuy?.(cat, id);
        break;
      }
      case 'load-minus':
        this.cb.onLoadDelta?.(-1);
        break;
      case 'station-tools':
        this._setStationTools(this.refs.stationDrawer.hidden);
        break;
      case 'close-station-tools':
        this._setStationTools(false);
        break;
      case 'editor-tool':
        this.cb.onEditorTool?.(el.dataset.val);
        break;
      case 'editor-snap':
        this.cb.onEditorSnap?.();
        break;
      case 'editor-undo':
        this.cb.onEditorUndo?.();
        break;
      case 'editor-hug':
        this.cb.onEditorHug?.();
        break;
      case 'action-board':
        this.cb.onToggleActionBoard?.();
        break;
      case 'action-jump':
        this.cb.onActionJump?.();
        break;
      case 'action-commit':
        this.cb.onActionCommit?.();
        break;
      case 'action-pose':
        this.cb.onActionPose?.(el.dataset.val);
        break;
      case 'action-fill':
        this.cb.onLoadMax?.();
        break;
      case 'editor-camera':
        this.cb.onEditorCamera?.(el.dataset.val);
        break;
      case 'editor-compare':
        this.cb.onEditorCompare?.();
        break;
      case 'editor-select':
        el.closest('details').open = false;
        this.cb.onEditorSelect?.(el.dataset.val);
        break;
      case 'load-plus':
        this.cb.onLoadDelta?.(1);
        break;
      case 'load-clear':
        this.cb.onLoadClear?.();
        break;
      case 'load-safe':
        this.cb.onLoadSafe?.();
        break;
      case 'load-last':
        this.cb.onLoadLast?.();
        break;
      case 'load-max':
        this.cb.onLoadMax?.();
        break;
      case 'wobble-test':
        this.actions.onWobbleTest?.();
        break;
      case 'cycle-pose':
        this.cb.onCyclePose?.();
        break;
      case 'set-pose':
        this.cb.onSetPose?.(el.dataset.val);
        break;
      case 'rotate-yaw':
        this.cb.onRotateYaw?.();
        break;
      case 'set-yaw':
        this.cb.onSetYaw?.(Number(el.dataset.val));
        break;
      case 'nudge':
        this.cb.onNudge?.(Number(el.dataset.dx || 0), Number(el.dataset.dy || 0), Number(el.dataset.dz || 0));
        break;
      case 'reset-offset':
        this.cb.onResetOffset?.();
        break;
      case 'toggle-move':
        this.cb.onToggleMove?.();
        break;
      case 'brush-pose':
        this.cb.onSetBrushPose?.(el.dataset.val);
        break;
      case 'brush-yaw':
        this.cb.onSetBrushYaw?.(el.dataset.val);
        break;
      case 'brush-pos':
        this.cb.onSetBrushPosBias?.(el.dataset.val);
        break;
      case 'align-mode':
        this.cb.onSetAlignMode?.(el.dataset.val);
        break;
      case 'physics-mode':
        this.cb.onSetPhysicsMode?.(el.dataset.val);
        break;
      case 'remove-slot':
        this.cb.onRemoveSelected?.();
        break;
      case 'skip-unload':
        this.cb.onSkipUnload?.();
        break;
      case 'save-poster':
        this.cb.onSavePoster?.(this._lastPhoto);
        if (!this.cb.onSavePoster) void this.downloadPoster(this._lastPhoto);
        break;
      case 'copy-challenge':
        this.actions.onCopyChallenge?.();
        break;
      case 'depart':
        this.cb.onDepart?.();
        break;
      case 'manual-horn':
        this.actions.onManualHorn?.();
        break;
      case 'pause':
        this.cb.onPause?.();
        break;
      case 'resume':
        this.cb.onResume?.();
        break;
      case 'restart':
        this.cb.onRestart?.();
        break;
      case 'quit':
        this.cb.onQuit?.();
        break;
      case 'retry':
        this.cb.onRetry?.();
        break;
      case 'next':
        this.cb.onNext?.();
        break;
      case 'levels':
        this.cb.onLevels?.();
        break;
      default:
        break;
    }
  }

  _bindTouch() {
    const buttons = this.root.querySelectorAll('[data-ctl]');
    for (const btn of buttons) {
      const ctl = btn.dataset.ctl;
      const press = (e) => {
        e.preventDefault();
        this.cb.gesture?.();
        btn.classList.add('held');
        if (ctl === 'jump') this.input?.pulseJump?.();
        else if (ctl === 'left' || ctl === 'right') this.input?.setSteerButton?.(ctl, true);
        else this.input?.setVirtual?.('duck', true);
      };
      const release = (e) => {
        e.preventDefault();
        btn.classList.remove('held');
        if (ctl === 'left' || ctl === 'right') this.input?.setSteerButton?.(ctl, false);
        else this.input?.setVirtual?.('duck', false);
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('keydown', (e) => {
        if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) press(e);
      });
      btn.addEventListener('keyup', (e) => {
        if (e.code === 'Space' || e.code === 'Enter') release(e);
      });
      btn.addEventListener('blur', release);
    }
  }

  _show(name) {
    if (this.current === 'levels' && name !== 'levels') {
      this.refs.toasts.querySelectorAll('[data-screen="levels"]').forEach((toast) => toast.remove());
    }
    if (name === 'title' || name === 'levels') {
      const anchor = name === 'title'
        ? this.screens.title.querySelector('[data-action="play"]')
        : this.refs.menuBody;
      if (anchor.previousElementSibling !== this.refs.challengeBanner) {
        anchor.before(this.refs.challengeBanner);
      }
    }
    for (const [key, el] of Object.entries(this.screens)) {
      el.hidden = key !== name;
    }
    this.hud.hidden = !(name === 'driving' || name === 'pause' || name === 'null');
    document.body.classList.toggle('in-station', name === 'station');
    this.current = name;
  }

  showTitle(profile) {
    this.profile = profile;
    this.tab = 'levels';
    this.refs.titleCoins.textContent = profile?.coins ?? 0;
    this._show('title');
  }

  showChallengeBanner(challenge) {
    this.activeChallenge = challenge || null;
    const banner = this.refs.challengeBanner;
    banner.classList.toggle('hidden', !challenge);
    if (!challenge) {
      banner.replaceChildren();
      return;
    }

    const elapsed = Number(challenge.elapsed || 0).toFixed(1);
    const formation = challenge.formationName ? `· 「${challenge.formationName}」` : '';
    const detail = `TA 跑出 ${challenge.grade || '完赛'}（${elapsed}s · 送达${challenge.delivered}人 · 掉${challenge.dropped}人）${formation}`;
    banner.innerHTML = `
      <strong>🔥 好友下战书！S${escapeHtml(challenge.levelId)}</strong>
      <div class="challenge-detail">${escapeHtml(detail)}</div>
      <div class="challenge-actions">
        <button class="btn mini primary" data-action="accept-challenge">接招开飙</button>
        <button class="btn mini" data-action="dismiss-challenge">先逛逛</button>
      </div>`;
  }

  showDriving() {
    for (const toast of this.refs.toasts.querySelectorAll('[data-screen="station"]')) toast.remove();
    for (const el of Object.values(this.screens)) el.hidden = true;
    clearTimeout(this._stuntBannerTimer);
    this.refs.stuntBanner.hidden = true;
    this.refs.stuntBanner.textContent = '';
    this.refs.floaters.replaceChildren();
    this.refs.warning.classList.remove('on');
    this.warningKey = null;
    this.hud.hidden = false;
    document.body.classList.remove('in-station');
    this.current = 'driving';
  }

  showLevels(profile, selectedVehicle) {
    this.profile = profile ?? this.profile;
    this.selectedVehicle = selectedVehicle ?? this.selectedVehicle ?? 'escooter';
    this.refs.menuCoins.textContent = this.profile?.coins ?? 0;
    this._renderMenu();
    this._show('levels');
  }

  _vehicleChips() {
    return VEHICLE_IDS.map((id) => {
      const v = VEHICLES[id];
      const unlocked = isVehicleUnlocked(this.profile, v);
      const sel = this.selectedVehicle === id ? ' sel' : '';
      const lockCls = unlocked ? '' : ' locked';
      return `
        <button class="vehicle-chip${sel}${lockCls}" data-action="vehicle" data-id="${id}" aria-pressed="${this.selectedVehicle === id}">
          <span class="dot" style="background:${v.color}"></span>
          <span>${v.name}<small>${unlocked ? `${v.slots.length} 座 · ${Math.round(v.topSpeed * 3.6)} km/h` : `S${v.unlockLevel} 解锁`}</small></span>
        </button>`;
    }).join('');
  }

  _levelCards() {
    let html = '';
    for (const zone of ZONES) {
      const levels = LEVELS.filter((l) => l.zone === zone.id);
      html += `<section class="zone" data-zone="${zone.id}">
        <header class="route-head">
          <div class="route-heading"><h3>${zone.name}</h3><p>${zone.subtitle}</p></div>
          <div class="route-art" data-zone="${zone.id}" aria-hidden="true"></div>
        </header>
        <div class="level-grid">`;
      for (const lv of levels) {
        const unlocked = isLevelUnlocked(this.profile, lv.id);
        const rec = this.profile?.levels?.[lv.id];
        const best = rec?.grade ? `<span class="best grade-${rec.grade}">${rec.grade}</span>` : '';
        const vehicle = getVehicle(lv.recommendedVehicle);
        html += `
          <button class="level-card${unlocked ? '' : ' locked'}" data-action="${unlocked ? 'start-level' : 'locked-level'}" data-id="${lv.id}"
            data-unlock="${unlocked ? '' : `通关 S${lv.id - 1} 后解锁 S${lv.id}`}">
            ${best}
            <div class="lv">S${lv.id}</div>
            <strong class="stop-name">${lv.name}</strong>
            <div class="meta">${vehicle.name} · ${lv.passengers} 人<br>${fmt(lv.targets.S)} 内拿 S</div>
          </button>`;
      }
      html += '</div></section>';
    }
    return html;
  }

  _shopSection(category, list, selectedId, ownedFn) {
    const cards = list
      .map((item) => {
        const owned = ownedFn ? ownedFn(item) : item.id === selectedId;
        const equipped = item.id === selectedId;
        const swatch = item.color
          ? `<span class="dot" style="width:18px;height:18px;border-radius:50%;border:2px solid var(--ink);display:inline-block;background:${item.color}"></span>`
          : '';
        const btn = equipped
          ? '<span class="owned">已装备</span>'
          : owned
            ? `<button class="btn" data-action="buy" data-cat="${category}" data-id="${item.id}">装备</button>`
            : `<button class="btn" data-action="buy" data-cat="${category}" data-id="${item.id}" ${this.profile.coins < item.price ? 'disabled' : ''}>购买</button>`;
        return `
          <div class="shop-card">
            <div class="name">${swatch} ${item.name}</div>
            <div class="desc">${category === 'paints' ? '车身烤漆 · 纯外观' : category === 'horns' ? '喇叭音色 · 纯外观' : '乘客头饰主题 · 纯外观'}</div>
            <div class="row">
              <span class="price">${item.price === 0 ? '免费' : `${item.price} 金币`}</span>
              ${btn}
            </div>
          </div>`;
      })
      .join('');
    return `<div class="shop-grid">${cards}</div>`;
  }

  _renderMenu() {
    const profile = this.profile;
    const selected = this.selectedVehicle;
    const endlessUnlocked = isEndlessUnlocked(profile);
    const active = document.activeElement;
    const focusedOption = this.refs.menuBody.contains(active) && active.matches('button:focus-visible') ? active.dataset : null;
    this.screens.levels.querySelector('.ls-title').textContent = this.tab === 'garage' ? '车库与商店' : '选择跑单';
    this.screens.levels.querySelector('.ls-sub').hidden = this.tab === 'garage';
    let body = `
      <div class="tabs">
        <button class="tab${this.tab === 'levels' ? ' on' : ''}" data-action="tab" data-id="levels" aria-pressed="${this.tab === 'levels'}">跑单关卡</button>
        <button class="tab${this.tab === 'garage' ? ' on' : ''}" data-action="tab" data-id="garage" aria-pressed="${this.tab === 'garage'}">车库与商店</button>
      </div>
      <div class="vehicle-row">${this._vehicleChips()}</div>`;

    if (this.tab === 'levels') {
      body += this._levelCards();
      body += `
        <div class="endless-card">
          <div>
            <h3>无尽运送</h3>
            <p>${endlessUnlocked ? `最高送达 ${profile.endlessBest ?? 0} 人 · 每趟到站回血，时间归零收工` : '累计通关 6 关后解锁'}</p>
          </div>
          <button class="btn blue big" data-action="start-endless" ${endlessUnlocked ? '' : 'disabled'}>
            ${endlessUnlocked ? '开始无尽' : '尚未解锁'}
          </button>
        </div>`;
    } else {
      const garage = VEHICLE_IDS.map((id) => {
        const v = VEHICLES[id];
        const unlocked = isVehicleUnlocked(profile, v);
        return `
          <div class="shop-card">
            <div class="name"><span class="dot" style="background:${v.color};width:18px;height:18px;border-radius:50%;border:2px solid var(--ink);display:inline-block"></span> ${v.name}</div>
            <div class="desc">${v.slots.length} 挂点 · 极速 ${Math.round(v.topSpeed * 3.6)} km/h · 空车 ${v.emptyMass} kg</div>
            <div class="row">
              <span class="price">${unlocked ? '已拥有' : `通关 S${v.unlockLevel - 1} 解锁`}</span>
              <button class="btn" data-action="vehicle" data-id="${id}" ${unlocked ? '' : 'disabled'} ${selected === id ? 'disabled' : ''}>${selected === id ? '当前' : '选用'}</button>
            </div>
          </div>`;
      }).join('');
      body += `<div class="zone-name">载具</div><div class="shop-grid">${garage}</div>`;
      body += `<div class="zone-name">烤漆</div>${this._shopSection('paints', PAINTS_UI, profile.cosmetics.paint, (i) => (profile.cosmetics.paints ?? []).includes(i.id))}`;
      body += `<div class="zone-name">喇叭</div>${this._shopSection('horns', HORNS_UI, profile.cosmetics.horn, (i) => (profile.cosmetics.ownedHorns ?? ['classic']).includes(i.id))}`;
      body += `<div class="zone-name">头饰主题</div>${this._shopSection('hats', HATS_UI, profile.cosmetics.hat, (i) => (profile.cosmetics.ownedHats ?? ['random']).includes(i.id))}`;
    }

    this.refs.menuBody.innerHTML = body;
    if (focusedOption) {
      const options = this.refs.menuBody.querySelectorAll('button:enabled');
      const next = Array.from(options).find((button) =>
        Object.keys(focusedOption).every((key) => button.dataset[key] === focusedOption[key]));
      next?.focus({ preventScroll: true });
    }
  }

  showStation(view) {
    this.updateStation(view);
  }

  _setStationTools(open) {
    const { stationPanel, stationDrawer, editorFields } = this.refs;
    const toggle = stationPanel.querySelector('[data-action="station-tools"]');
    stationDrawer.hidden = !open;
    this.cb.onInspectorResize?.();
    if (open) editorFields.scrollTop = 0;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '收起工具' : this.stationView.selected ? '乘客属性' : '摆阵工具';
    const nextFocus = open ? stationDrawer.querySelector('[data-action="close-station-tools"]') : toggle;
    nextFocus.focus({ preventScroll: true });
  }

  setEditorZoom(zoom) {
    this.refs.editorZoom.textContent = `${Math.round(zoom * 100)}%`;
  }

  _updateViewportTools(editor, selected, moveMode) {
    const mode = editor.mode ?? 'translate';
    const comparing = Boolean(editor.comparing);
    const actionActive = Boolean(editor.actionActive);
    const {
      editorTools, editorSnap, editorUndo, actionBoardBtn, actionBar, actionCommitBtn,
      editorCompare, editorCompareLabel, editorCue,
    } = this.refs;
    for (const button of editorTools) {
      button.setAttribute('aria-pressed', String(!actionActive && mode === button.dataset.val));
      button.disabled = comparing || actionActive;
    }
    if (editorSnap) {
      editorSnap.setAttribute('aria-pressed', String(editor.snap !== false));
      editorSnap.disabled = comparing || actionActive;
    }
    if (editorUndo) {
      editorUndo.disabled = comparing || actionActive || !editor.canUndo;
    }
    if (actionBoardBtn) {
      actionBoardBtn.setAttribute('aria-pressed', String(actionActive));
      actionBoardBtn.disabled = comparing;
    }
    if (actionBar) {
      actionBar.hidden = !actionActive;
      if (actionActive) {
        if (actionCommitBtn) {
          actionCommitBtn.textContent = editor.actionHugLabel ? `🤝 ${editor.actionHugLabel} E` : '🤝 抱紧落位 E';
        }
        for (const b of actionBar.querySelectorAll('[data-action="action-pose"]')) {
          b.setAttribute('aria-pressed', String(b.dataset.val === editor.actionPose));
        }
      }
    }
    this.setEditorZoom(editor.zoom ?? 1);
    editorCompare.disabled = !comparing && (!editor.canCompare || actionActive);
    editorCompare.setAttribute('aria-pressed', String(comparing));
    editorCompare.title = comparing ? '返回正在编辑的阵型' : editor.canCompare ? '查看修改前的阵型' : '修改阵型后可对比';
    editorCompareLabel.textContent = comparing ? '返回编辑' : '修改前';
    const stab = this.stationView?.hud?.stabilityReport;
    const comTag = stab && this.stationView.hud.load > 0
      ? ` · 重心${stab.risk === 'danger' ? '危' : stab.risk === 'warn' ? '偏' : '稳'}${stab.hugCount ? ` · 抱团×${stab.hugCount}` : stab.humanChainCount ? ` · 人链×${stab.humanChainCount}` : ''}`
      : '';
    let cue = this.stationView.hud.load
      ? `点乘客拖轴/双轴 · B 动作挤车 · H 贴身抱紧${comTag}`
      : '点车身放人，或按 B 切「乘客动作挤车」亲自爬上车抱团！';
    if (actionActive && editor.actionCue) {
      cue = editor.actionCue;
    } else if (selected) {
      const [ox, oy, oz] = selected.placement.offset ?? [0, 0, 0];
      const deg = Math.round(((selected.placement.yaw ?? 0) * 180) / Math.PI);
      const linkTxt = editor.selectedLink ? ` · 🔗${editor.selectedLink}` : '';
      const hint = moveMode ? '点目标挂点换位' : mode === 'translate'
        ? `拖轴/内角平面 (${Math.round(ox * 100)},${Math.round(oy * 100)},${Math.round(oz * 100)}cm)`
        : mode === 'rotate' ? `拖转向环 (${deg}°)` : zoneLabel(selected.slot.zone);
      cue = `${getArchetype(selected.placement.archetype).name} · ${hint}${linkTxt}`;
    }
    editorCue.textContent = comparing ? '正在查看修改前的阵型' : cue;
  }

  updateStation(view) {
    this.stationView = view;
    this.hideArrivalPhoto();
    const {
      level,
      vehicle,
      hud,
      filledByTier,
      maxByTier,
      selected,
      brush = { pose: 'auto', yaw: 'auto' },
      moveMode = false,
      editor = {},
    } = view;
    const blocks = [1, 2, 3]
      .map((tier) => {
        const max = maxByTier[tier] ?? 0;
        const filled = filledByTier[tier] ?? 0;
        let s = '';
        for (let i = 0; i < max; i += 1) {
          s += `<span class="tier-block t${tier}${i < filled ? ' on' : ''}"></span>`;
        }
        return s;
      })
      .join('');
    const targets = hud.targets ?? level.targets;
    const targetsHtml = hud.endless
      ? `<span class="tchip" style="color:#2a6fdb">时间银行<b>${Math.ceil(hud.timer)}s</b></span>
         <span class="tchip" style="color:#ff8c1a">已送<b>${hud.delivered}</b></span>`
      : `<span class="tchip" style="color:#2a6fdb">B<b>${fmt(targets.B)}</b></span>
         <span class="tchip" style="color:#0f8b8d">A<b>${fmt(targets.A)}</b></span>
         <span class="tchip" style="color:#ff8c1a">S<b>${fmt(targets.S)}</b></span>
         <span class="tchip" style="color:#8a6a00">SS<b>${fmt(targets.SS)}</b></span>`;
    const roads = levelRoadTags(level);
    const roadTags = roads
      .map((t) => `<span class="rtag ${t.tone}">${t.label}</span>`)
      .join('');
    const { dare, dareCompleted, formation } = hud;
    const comedyHtml = dare || formation ? `
      <div class="comedy-strip">
        ${dare ? `<span class="dare-chip${dareCompleted ? ' done' : ''}">
          🏆 ${escapeHtml(dare.title)}：${escapeHtml(dare.desc)} (+${escapeHtml(dare.reward)}币)
          ${dareCompleted ? '<strong>已达成</strong>' : ''}
        </span>` : ''}
        ${formation ? `<span class="formation-pill">${escapeHtml(badgeLabel(formation))} · ${escapeHtml(formation.perkText)}</span>` : ''}
      </div>` : '';
    const queueCards = (hud.nextQueue ?? []).slice(0, 4).map(({ archetype }, index) => `
      <div class="q-card${index === 0 ? ' next' : ''}" title="${escapeHtml(archetype.quirk)}">
        <span class="q-icon" aria-hidden="true">${escapeHtml(archetype.icon)}</span>
        <span class="q-copy">
          <b>${escapeHtml(archetype.name)}</b>
          <small>${index === 0 ? '<strong>下一位</strong> · ' : ''}${escapeHtml(archetype.tag)}</small>
        </span>
      </div>`).join('');
    const d = hud.diagnostics ?? {
      balanceLabel: '平衡',
      balanceRisk: 'ok',
      topHeight: vehicle.baseHeight,
      heightRisk: 'ok',
      totalWidth: vehicle.baseHalfWidth * 2,
      widthRisk: 'ok',
      stability: 100,
      styleMultiplier: 1,
    };
    const isPhysics = (hud.physicsMode ?? 'physics') === 'physics';
    const curAlign = hud.alignMode ?? 'free';
    const comparing = Boolean(editor.comparing);
    const maxCanLoad = Math.min(hud.capacity, hud.passengersRemaining);
    const { stationPanel, stationDrawer, editorFields, editorTitle, editorCameraMenu } = this.refs;
    const onStation = this.current === 'station';
    const toolsOpen = onStation && !stationDrawer.hidden;
    const focus = document.activeElement;
    const focusedData = this.screens.station.contains(focus) && focus.matches('button:focus-visible')
      ? { ...focus.dataset } : null;
    const focusedSection = this.screens.station.contains(focus) && focus.matches('summary:focus-visible')
      ? focus.parentElement.dataset.section : null;

    if (!onStation) editorCameraMenu.open = false;
    this._updateViewportTools(editor, selected, moveMode);
    const routeCode = hud.endless ? '∞' : `S${level.id}`;
    const roadPreview = roads[0]?.label.split('（')[0];
    const dockHtml = `
      <div class="station-summary">
        <b class="station-code">${escapeHtml(routeCode)}</b>
        <div class="station-route"><div class="station-title">${escapeHtml(level.name)}</div>
          <div class="station-sub">待送 ${hud.passengersRemaining} 人${roadPreview ? ` · ${escapeHtml(roadPreview)}` : ''}</div></div>
      </div>
      <div class="dock-condition"><span>车况</span>
        <b>${escapeHtml(d.balanceLabel)}</b><small>高 ${d.topHeight.toFixed(2)} m · 宽 ${d.totalWidth.toFixed(2)} m</small></div>
      <div class="load-row">
        <button class="round-btn" data-action="load-minus" aria-label="减少一名乘客" ${hud.load <= 0 || comparing ? 'disabled' : ''}>−</button>
        <div class="load-count" aria-label="载客 ${hud.load} 人，容量 ${hud.capacity} 人"><span>载客</span><b>${hud.load}<small> / ${hud.capacity}</small></b></div>
        <button class="round-btn" data-action="load-plus" aria-label="增加一名乘客" ${hud.load >= maxCanLoad || comparing ? 'disabled' : ''}>＋</button>
      </div>
      <button class="station-tools" data-action="station-tools" aria-controls="station-drawer" aria-expanded="${toolsOpen}">${toolsOpen ? '收起工具' : selected ? '乘客属性' : '摆阵工具'}</button>
      <button class="station-depart" data-action="depart" ${hud.load > 0 && !comparing ? '' : 'disabled'}>${comparing ? '对比中' : hud.load ? '发车' : '请先放人'}</button>`;
    if (this.stationDockMarkup !== dockHtml) {
      stationPanel.innerHTML = dockHtml;
      this.stationDockMarkup = dockHtml;
    }

    editorTitle.textContent = comparing ? '修改前的阵型' : selected ? '乘客属性' : '摆阵工具';
    stationDrawer.hidden = !toolsOpen;
    const alignChoices = ALIGN_MODES.map(({ id, label, desc }) =>
      stationChoice('align-mode', id, label, curAlign === id, false, desc)).join('');
    const presets = `<div class="paper-options">
      <button class="paper-choice" data-action="load-safe" ${hud.passengersRemaining <= 0 ? 'disabled' : ''}>只坐安全座</button>
      ${hud.hasLastLayout ? '<button class="paper-choice" data-action="load-last">沿用上趟</button>' : ''}
      <button class="paper-choice remove-rider" data-action="load-clear" ${hud.load <= 0 ? 'disabled' : ''}>清空车辆</button></div>`;
    const vehicleDetails = `
      <div class="vehicle-metrics">
        <span>配平<b>${escapeHtml(d.balanceLabel)}</b></span><span>稳固<b>${d.stability}%</b></span>
        <span>车高<b>${d.topHeight.toFixed(2)} m</b></span><span>车宽<b>${d.totalWidth.toFixed(2)} m</b></span>
        <span>风格<b>×${d.styleMultiplier.toFixed(2)}</b></span>
      </div>
      <div class="tier-bar" aria-label="各载客层占用状态">${blocks}</div>
      <div class="paper-options">
        ${stationChoice('physics-mode', 'physics', '开车启用物理', isPhysics)}
        ${stationChoice('physics-mode', 'static', '静态稳态', !isPhysics)}
      </div>
      <button class="paper-choice" data-action="wobble-test" ${hud.load <= 0 ? 'disabled' : ''}>试车抖一抖</button>`;
    const journeyDetails = `
      <div class="journey-name">${escapeHtml(vehicle.name)} · ${escapeHtml(ZONES.find((z) => z.id === level.zone)?.name ?? '')}</div>
      <div class="targets">${targetsHtml}</div><div class="road-tags">${roadTags}</div>
      ${comedyHtml}${renderSynergyChips(hud.synergies)}
      ${queueCards ? `<div class="queue-strip" aria-label="待上车乘客">${queueCards}</div>` : ''}`;
    const fieldsHtml = `
      ${renderRiderPicker(selected, editor.riders ?? [], hud.nextQueue?.[0]?.archetype, hud.load)}
      ${selected ? renderPassengerFields(selected, moveMode) : ''}
      ${stationField('对齐方式', `<div class="paper-options align-options">${alignChoices}</div>`)}
      ${selected ? '' : renderBrushFields(brush)}
      <div class="boarding-shortcuts">
        <button class="paper-choice quick-fill" data-action="load-max" ${hud.load >= maxCanLoad ? 'disabled' : ''}>一键坐满</button>
        ${stationDetails('presets', '装车预设', presets)}
      </div>
      ${stationDetails('vehicle', '车况与试车', vehicleDetails)}
      ${stationDetails('route', '路况与乘客队列', journeyDetails)}
      <button class="station-exit" data-action="quit">返回选关</button>`;

    if (!onStation || this.stationFieldsMarkup !== fieldsHtml || this.fieldsComparing !== comparing) {
      const scrollTop = toolsOpen ? editorFields.scrollTop : 0;
      const openSections = onStation
        ? [...editorFields.querySelectorAll('details[open]')].map((section) => section.dataset.section)
        : [];
      editorFields.innerHTML = fieldsHtml;
      this.stationFieldsMarkup = fieldsHtml;
      this.fieldsComparing = comparing;
      for (const section of editorFields.querySelectorAll('details')) {
        section.open = openSections.includes(section.dataset.section);
      }
      if (comparing) {
        for (const button of editorFields.querySelectorAll('button')) {
          if (button.dataset.action !== 'quit') button.disabled = true;
        }
      }
      editorFields.scrollTop = scrollTop;
    }
    this._show('station');
    if (focusedData && !focus.isConnected) {
      const buttons = this.screens.station.querySelectorAll('button:enabled');
      const next = Array.from(buttons).find((button) =>
        Object.keys(focusedData).every((key) => button.dataset[key] === focusedData[key]));
      (next ?? stationPanel.querySelector('[data-action="station-tools"]')).focus({ preventScroll: true });
    } else if (focusedSection && !focus.isConnected) {
      editorFields.querySelector(`[data-section="${focusedSection}"] > summary`)?.focus({ preventScroll: true });
    }

    const quip = this.refs.stationQuip;
    if (!hud.quip || comparing) {
      quip.hidden = true;
      quip.classList.remove('on');
    } else if (quip.hidden || quip.firstElementChild.textContent !== hud.quip) {
      quip.hidden = false;
      quip.firstElementChild.textContent = hud.quip;
      quip.classList.remove('on');
      void quip.offsetWidth;
      quip.classList.add('on');
    }
  }

  showArrivalPhoto(photo) {
    this.showPolaroid(photo);
  }

  showPolaroid(photo) {
    if (!photo) return;
    this._lastPhoto = photo;
    const tabloid = { ...TABLOID_DEFAULTS, ...photo.tabloid };
    const formation = badgeLabel(photo.formation);
    const badges = (tabloid.badges ?? []).slice(0, 3)
      .map((badge) => `<span>${escapeHtml(badge)}</span>`).join('');
    const grayCls = photo.grayscale ? ' gray' : '';
    const styleStr = photo.styleCoins > 0 ? ` · 风格奖 +${photo.styleCoins}` : '';
    const modeLabel = photo.physicsMode === 'static' ? '非模拟稳态' : '物理模拟';
    const alignLabel = ALIGN_MODES.find((a) => a.id === photo.alignMode)?.label ?? '自由';
    const imgHtml = photo.dataUrl
      ? `<img src="${photo.dataUrl}" alt="冲线快照" class="polaroid-img${grayCls}">`
      : `<div class="polaroid-img placeholder">第 ${photo.trip} 趟冲线！</div>`;
    this.refs.polaroid.innerHTML = `
      <div class="polaroid-head">
        <strong class="polaroid-heat">${escapeHtml(tabloid.heatLabel)}</strong>
        ${formation ? `<span>${escapeHtml(formation)}</span>` : ''}
        ${photo.dareCompleted ? '<span>🏆 悬赏达成</span>' : ''}
      </div>
      <div class="polaroid-frame">
        ${imgHtml}
        <div class="polaroid-stamp">${photo.stamp}</div>
      </div>
      <div class="polaroid-cap">
        <div class="polaroid-title">第 ${photo.trip} 趟高光时刻 · 送达 ${photo.survivors}/${photo.departed} 人</div>
        <div class="polaroid-headline">${escapeHtml(tabloid.headline)}</div>
        ${badges ? `<div class="polaroid-badges">${badges}</div>` : ''}
        ${renderSynergyChips(photo.synergies)}
        <div class="polaroid-sub">${photo.subtitle}${styleStr}</div>
        <div class="polaroid-meta">${modeLabel} · ${alignLabel}对齐 · 风格 ×${(photo.styleMultiplier ?? 1).toFixed(2)}</div>
      </div>
      <div class="polaroid-actions">
        <button class="btn mini" data-action="save-poster">保存热搜海报</button>
        <button class="btn mini blue" data-action="copy-challenge">复制战书链接</button>
        <button class="btn mini primary polaroid-next" data-action="skip-unload">继续 / 弹射回站（空格）</button>
      </div>`;
    this.refs.arrivalPhoto.hidden = false;
  }

  hideArrivalPhoto() {
    if (this.refs.arrivalPhoto) this.refs.arrivalPhoto.hidden = true;
  }

  renderTabloidPoster(photo) {
    return renderTabloidPoster(photo);
  }

  async downloadPoster(photo) {
    if (!photo) return;
    try {
      const url = await this.renderTabloidPoster(photo);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'overload-express-poster.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      this.toast('已保存街头热搜海报！');
    } catch {
      this.toast('热搜海报保存失败', true);
    }
  }

  updateDriving(hud) {
    this.refs.remaining.textContent = hud.endless ? Math.max(0, Math.ceil(hud.timer)) : hud.passengersRemaining;
    this.refs.load.textContent = hud.load;
    this.refs.cap.textContent = `/${hud.capacity}`;
    const t = hud.timer;
    this.refs.time.textContent = hud.endless ? `${t.toFixed(1)}s` : fmt(t);
    this.refs.time.classList.toggle('endless', hud.endless && t < 10);
    const grade = hud.endless ? `W${Math.max(1, hud.wave || 1)}` : hud.grade ?? '--';
    this.refs.grade.textContent = grade;
    this.refs.grade.className = `grade-live grade-${hud.grade ?? ''}`;
    this.refs.speed.textContent = `${Math.round(hud.speed * 3.6)} km/h`;

    const hornCooldown = hud.manualHornCd ?? 0;
    const cooling = hornCooldown > 0.05;
    const { hornBtn, hornCd } = this.refs;
    hornBtn.disabled = cooling;
    hornBtn.classList.toggle('cooling', cooling);
    const hornLabel = cooling ? `${hornCooldown.toFixed(1)}s` : (hud.discoActive ? '🕺 H' : 'H');
    if (hornCd.textContent !== hornLabel) hornCd.textContent = hornLabel;

    if (hud.endless) {
      const frac = Math.min(1, t / 45);
      this.refs.fill.style.width = `${frac * 100}%`;
      this.refs.tickSS.style.display = 'none';
      this.refs.tickS.style.display = 'none';
      this.refs.tickA.style.display = 'none';
    } else if (hud.targets) {
      const max = hud.targets.B * 1.15;
      this.refs.fill.style.width = `${Math.min(100, (t / max) * 100)}%`;
      this.refs.tickSS.style.display = '';
      this.refs.tickS.style.display = '';
      this.refs.tickA.style.display = '';
      this.refs.tickSS.style.left = `${(hud.targets.SS / max) * 100}%`;
      this.refs.tickS.style.left = `${(hud.targets.S / max) * 100}%`;
      this.refs.tickA.style.left = `${(hud.targets.A / max) * 100}%`;
    }

    const hazard = hud.warning?.kind ?? (hud.maxFlag > 0.35 ? 'GRIP_RISK' : null);
    const warn = hud.state === 'driving' ? (hud.gripGrace ? 'GRIP_GRACE' : hazard) : null;
    if (warn !== this.warningKey) {
      this.warningKey = warn;
      if (warn) {
        this.refs.warning.textContent = WARN_TEXT[warn] ?? warn;
        this.refs.warning.classList.add('on');
      } else {
        this.refs.warning.classList.remove('on');
      }
    }
    this.refs.buffStatic?.classList.toggle('on', hud.physicsMode === 'static');
    this.refs.turbo.classList.toggle('on', hud.turbo > 0);
    this.refs.buffBungee?.classList.toggle('on', hud.bungee > 0 || hud.bungeeShield > 0);
    this.refs.buffBalloon?.classList.toggle('on', hud.balloon > 0);
    this.refs.buffMagnet?.classList.toggle('on', hud.magnet > 0);
    this.refs.buffBoost?.classList.toggle('on', hud.boostPad > 0);
    this.refs.buffSpicy?.classList.toggle('on', (hud.spicy ?? 0) > 0);
    this.refs.buffDisco?.classList.toggle('on', !!hud.discoActive);
    this.setSpeedLines(
      hud.speed > 16.5 || hud.turbo > 0 || hud.boostPad > 0 || (hud.spicy ?? 0) > 0 || hud.state === 'return',
    );
  }

  showStuntBanner(text, tone = 'stunt') {
    const banner = this.refs.stuntBanner;
    clearTimeout(this._stuntBannerTimer);
    banner.classList.remove('on');
    banner.textContent = text;
    banner.hidden = false;
    void banner.offsetWidth;
    banner.className = `stunt-banner on tone-${tone}`;
    this._stuntBannerTimer = setTimeout(() => {
      banner.hidden = true;
      banner.classList.remove('on');
    }, 1350);
  }

  setSpeedLines(on) {
    if (on === this.speedOn) return;
    this.speedOn = on;
    this.speedlines?.classList.toggle('on', on);
  }

  showResults(result, profile, nextLevel, bestPhoto = null) {
    this.hideArrivalPhoto();
    this.profile = profile;
    const gradeCls = result.grade ? `grade-${result.grade}` : '';
    const stampText = result.grade ?? '送达';
    const rows = [
      ['耗时', result.grade ? fmt(result.elapsed) : '—'],
      ['送达乘客', `${result.delivered} 人`],
      ['掉落乘客', `${result.dropped} 人`],
      ['趟数', `${result.trips}`],
      ['获得金币', `+${result.coins}`],
      ['本关最佳', profile?.levels?.[result.levelId]?.grade ?? '—'],
    ];
    if (result.mode === 'endless') {
      rows[0] = ['剩余时间', `${result.timeLeft ?? 0}s`];
      rows[1] = ['累计送达', `${result.delivered} 人`];
      rows[5] = ['无尽纪录', `${profile?.endlessBest ?? 0} 人`];
    }
    const targets = result.targets
      ? (() => {
          const rank = { C: -1, B: 0, A: 1, S: 2, SS: 3 };
          return ['B', 'A', 'S', 'SS']
            .map((k) => {
              const met = result.grade && (rank[result.grade] ?? -1) >= rank[k];
              return `<span class="tchip" style="${met ? 'background:var(--green)' : ''}">${k}<b>${fmt(result.targets[k])}</b></span>`;
            })
            .join('');
        })()
      : '';
    const photoHtml = bestPhoto?.dataUrl
      ? `<div class="ticket-photo">
           <img src="${bestPhoto.dataUrl}" alt="本关最佳抓拍" class="${bestPhoto.grayscale ? 'gray' : ''}">
           <div class="tp-meta"><b>${bestPhoto.stamp}</b><span>第 ${bestPhoto.trip} 趟 · ${bestPhoto.subtitle}</span></div>
         </div>`
      : '';
    this.refs.ticket.innerHTML = `
      <div class="ticket-head">
        <div>
          <div class="sub">${result.mode === 'endless' ? '无尽运送结算' : '第 ' + result.levelId + ' 关结算'}</div>
          <h2>${result.levelName}${result.mode === 'endless' ? ' · 无尽收工' : ''}</h2>
        </div>
        <div class="stamp ${gradeCls}">${stampText}</div>
      </div>
      ${photoHtml}
      <div class="ticket-rows">
        ${rows.map(([k, v]) => `<div class="trow"><span>${k}</span><b>${v}</b></div>`).join('')}
      </div>
      <div class="ticket-targets">${targets}</div>
      <div class="ticket-actions">
        <button class="btn" data-action="levels">返回选关</button>
        <button class="btn blue" data-action="retry">再跑一趟</button>
        <button class="btn blue" data-action="copy-challenge">📋 复制战书链接</button>
        ${nextLevel ? `<button class="btn primary" data-action="next">下一关 S${nextLevel}</button>` : ''}
      </div>
      <p class="ticket-note">掉落乘客会在下一趟回到站台重新排队。合理搭配位置、姿态与朝向，冲线留影冲 SS！</p>`;
    this._show('results');
  }

  showPause() {
    this.screens.pause.hidden = false;
    this.hud.hidden = false;
    this.current = 'pause';
  }

  hidePause() {
    this.screens.pause.hidden = true;
    if (this.hud.hidden === false) this.current = 'driving';
  }

  toast(text, bad = false) {
    const el = document.createElement('div');
    el.className = `toast${bad ? ' bad' : ''}`;
    el.dataset.screen = this.current ?? '';
    el.textContent = text;
    while (this.refs.toasts.children.length >= 2) this.refs.toasts.firstChild.remove();
    this.refs.toasts.appendChild(el);
    setTimeout(() => el.remove(), 2300);
  }

  float(text, cls = '') {
    const el = document.createElement('div');
    el.className = `floater ${cls}`;
    el.textContent = text;
    this.refs.floaters.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  flash() {
    const el = this.refs.flash;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  setMuted(muted) {
    this._muted = muted;
    for (const btn of this.root.querySelectorAll('[data-action="mute"]')) {
      btn.textContent = muted ? '开声' : '静音';
      btn.title = muted ? '开启声音 M' : '静音 M';
      btn.setAttribute('aria-pressed', String(muted));
    }
  }

  setStageLoading(active, label = '正在准备载具与赛道…', progress = 0) {
    if (!this.refs.stageLoader) return;
    this.refs.stageLoader.hidden = !active;
    if (!active) return;
    const p = Math.max(0.05, Math.min(1, progress));
    this.refs.slLabel.textContent = label;
    this.refs.slPct.textContent = `${Math.round(p * 100)}%`;
    this.refs.slFill.style.transform = `scaleX(${p})`;
  }
}
