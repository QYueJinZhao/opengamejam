// DOM HUD：标题 / 选关 / 车库商店 / 起点装车 / 驾驶顶栏 / 复古车票结算 / 暂停。
// 全部界面为复古南亚车票风格，触屏热区 >= 56px。
import { ZONES, LEVELS, getLevel } from '../core/levels.js';
import { VEHICLES, VEHICLE_IDS, getVehicle } from '../core/vehicles.js';
import {
  COSMETICS,
  isLevelUnlocked,
  isVehicleUnlocked,
  isEndlessUnlocked,
  reachesLevel,
} from '../core/profile.js';

const fmt = (t) => {
  if (!Number.isFinite(t)) return '--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  if (m > 0) return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  return `${s.toFixed(1)}s`;
};

const WARN_TEXT = {
  LOW_BAR: '限高！按住 S 全员压低',
  COW: '神牛挡道！绕开它',
  LANE_CHANGE: '前车打灯，准备变道',
  CROSSING: '行人横穿！注意让行',
  RAMP: '前方坡道，准备起跳',
  GRIP_RISK: '外挂快甩飞！回正或按住 S 抓稳',
};

const PAINTS_UI = COSMETICS.paints;
const HORNS_UI = COSMETICS.horns;
const HATS_UI = COSMETICS.hats;

export class Hud {
  constructor(root, callbacks, input) {
    this.root = root;
    this.cb = callbacks;
    this.input = input;
    this.profile = null;
    this.selectedVehicle = 'escooter';
    this.tab = 'levels';
    this.current = null;
    this.speedOn = false;
    this.warningKey = null;
    this._muted = false;

    root.innerHTML = `
      <div class="screen" id="screen-title" hidden>
        <div class="title-wrap">
          <div class="logo">满载<span class="accent">狂飙</span><br>3D</div>
          <div class="logo-sub">OVERLOAD EXPRESS</div>
          <div class="title-card">
            <button class="btn primary big" data-action="play">开始跑单</button>
            <div class="wallet">金币 <span data-ref="title-coins">0</span></div>
            <div class="title-hint">A/D 或 ←/→ 变道 · 空格跳跃 · 按住 S 压低头钻限高<br>手机：左右滑动变道，上滑跳跃，下滑压低，或使用底部大按钮</div>
            <a class="title-hint" href="${import.meta.env.BASE_URL}asset-credits.html">素材来源</a>
          </div>
        </div>
      </div>

      <div class="screen" id="screen-levels" hidden>
        <div class="panel">
          <div class="ls-head">
            <div>
              <div class="ls-title">选择跑单</div>
              <div class="ls-sub">3 大区 · 18 关 · 满载越快越狠</div>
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
        <div class="panel station-panel" data-ref="station-panel"></div>
      </div>

      <div class="hud" id="hud-driving" hidden style="position:absolute;inset:0;pointer-events:none">
        <div class="hud-bar">
          <div class="hud-card left">
            <div>
              <div class="hud-label">待送</div>
              <div class="hud-num" data-ref="hud-remaining">0</div>
            </div>
            <div style="width:2px;height:34px;background:rgba(43,45,66,.16)"></div>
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
        <div class="turbo-pill" data-ref="turbo">TURBO 冲刺</div>
        <div class="warning-banner" data-ref="warning">LOW BAR</div>
        <div class="floaters" data-ref="floaters"></div>
        <div class="touch-controls">
          <div class="tc-left">
            <button class="tc-btn" data-ctl="left" aria-label="左移">←</button>
            <button class="tc-btn" data-ctl="right" aria-label="右移">→</button>
          </div>
          <div class="tc-right">
            <button class="tc-btn duck" data-ctl="duck" aria-label="压低">S</button>
            <button class="tc-btn jump" data-ctl="jump" aria-label="跳跃">↑</button>
          </div>
        </div>
      </div>

      <div class="screen" id="screen-results" hidden><div class="ticket" data-ref="ticket"></div></div>

      <div class="screen" id="screen-pause" hidden>
        <div class="panel pause-card">
          <div class="ls-sub">PAUSED · 歇口气</div>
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

      <div id="toasts"></div>
      <div id="flash"></div>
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
      stationPanel: root.querySelector('[data-ref="station-panel"]'),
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
      warning: root.querySelector('[data-ref="warning"]'),
      floaters: root.querySelector('[data-ref="floaters"]'),
      flash: root.querySelector('#flash'),
      toasts: root.querySelector('#toasts'),
    };
    this.speedlines = document.querySelector('#speedlines');
    this.touch = matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    document.body.classList.toggle('touch', this.touch);

    root.addEventListener('click', (e) => this._onClick(e));
    this._bindTouch();
  }

  _onClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action !== 'mute') this.cb.gesture?.();
    switch (action) {
      case 'play':
        this.cb.onPlay?.();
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
      case 'load-plus':
        this.cb.onLoadDelta?.(1);
        break;
      case 'load-max':
        this.cb.onLoadMax?.();
        break;
      case 'depart':
        this.cb.onDepart?.();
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
    }
  }

  _show(name) {
    for (const [key, el] of Object.entries(this.screens)) {
      el.hidden = key !== name;
    }
    this.hud.hidden = !(name === 'driving' || name === 'pause' || name === 'null');
    this.current = name;
  }

  showTitle(profile) {
    this.profile = profile;
    this.refs.titleCoins.textContent = profile?.coins ?? 0;
    this._show('title');
  }

  showDriving() {
    for (const el of Object.values(this.screens)) el.hidden = true;
    this.hud.hidden = false;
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
        <button class="vehicle-chip${sel}${lockCls}" data-action="vehicle" data-id="${id}">
          <span class="dot" style="background:${v.color}"></span>
          <span>${v.name}<small>${unlocked ? `${v.slots.length} 座 · ${Math.round(v.topSpeed * 3.6)} km/h` : `S${v.unlockLevel} 解锁`}</small></span>
        </button>`;
    }).join('');
  }

  _levelCards() {
    let html = '';
    for (const zone of ZONES) {
      const levels = LEVELS.filter((l) => l.zone === zone.id);
      html += `<div class="zone"><div class="zone-name">${zone.name} · ${zone.subtitle}</div><div class="level-grid">`;
      for (const lv of levels) {
        const unlocked = isLevelUnlocked(this.profile, lv.id);
        const rec = this.profile?.levels?.[lv.id];
        const best = rec?.grade ? `<span class="best grade-${rec.grade}">${rec.grade}</span>` : '';
        const vehicle = getVehicle(lv.recommendedVehicle);
        html += `
          <button class="level-card${unlocked ? '' : ' locked'}" data-action="${unlocked ? 'start-level' : 'locked-level'}" data-id="${lv.id}"
            data-unlock="${unlocked ? '' : `先通关 S${Math.max(1, reachesLevel(this.profile) - 1)}`}">
            ${best}
            <div class="lv">S${lv.id}<small>${vehicle.name}</small></div>
            <div class="meta">${lv.passengers} 人待送<br>${fmt(lv.targets.S)} 内拿 S</div>
          </button>`;
      }
      html += '</div></div>';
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
    let body = `
      <div class="vehicle-row">${this._vehicleChips()}</div>
      <div class="tabs">
        <button class="tab${this.tab === 'levels' ? ' on' : ''}" data-action="tab" data-id="levels">跑单关卡</button>
        <button class="tab${this.tab === 'garage' ? ' on' : ''}" data-action="tab" data-id="garage">车库与商店</button>
      </div>`;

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
    // 锁定的关卡卡也用同一事件出口提示
    for (const el of this.refs.menuBody.querySelectorAll('[data-action="locked-level"]')) {
      el.addEventListener('click', () => this.toast(el.dataset.unlock || '尚未解锁', true), { once: true });
    }
  }

  showStation(view) {
    this.stationView = view;
    const { level, vehicle, hud, filledByTier, maxByTier } = view;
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
    const canDepart = hud.load > 0;
    this.refs.stationPanel.innerHTML = `
      <div class="station-col">
        <div class="station-title">${hud.endless ? 'ENDLESS' : `S${level.id}`} · ${level.name}</div>
        <div class="station-sub">${ZONES.find((z) => z.id === level.zone)?.name ?? ''} · ${vehicle.name}${hud.endless ? ` · 第 ${hud.wave || hud.trips} 趟` : ''}</div>
        <div class="load-row">
          <button class="round-btn" data-action="load-minus" ${hud.load <= 0 ? 'disabled' : ''}>−</button>
          <div class="load-count">${hud.load}<small> / ${hud.capacity} 座</small></div>
          <button class="round-btn" data-action="load-plus" ${hud.load >= Math.min(hud.capacity, hud.passengersRemaining) ? 'disabled' : ''}>＋</button>
        </div>
        <div class="tier-bar">${blocks}</div>
        <div class="tier-legend">
          <span><i style="background:var(--green)"></i>安全座</span>
          <span><i style="background:var(--yellow)"></i>超载 / 车顶</span>
          <span><i style="background:var(--red)"></i>外挂</span>
        </div>
      </div>
      <div class="station-col grow">
        <div class="targets">${targetsHtml}</div>
        <div class="station-hint">
          本轮待送 <b>${hud.passengersRemaining}</b> 人 · 当前第 <b>${hud.trips + 1}</b> 趟。
          ${hud.endless ? '无尽模式：每趟到站回复时间，送达越多时间越充裕。' : '多装人提升一趟收益，但更宽的车身怕刮、2 层外挂怕限高；按 S 可全员压低并收窄 30%。'}
        </div>
        <div class="station-sub">金币 ${hud.coins} · 已送 ${hud.delivered} 人 · 掉落 ${hud.dropped} 人</div>
      </div>
      <div class="depart-col">
        <button class="btn green big" data-action="depart" ${canDepart ? '' : 'disabled'}>发车！</button>
        <button class="btn" data-action="quit">返回选关</button>
      </div>`;
    this._show('station');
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

    const warn = hud.warning?.kind ?? (hud.maxFlag > 0.35 ? 'GRIP_RISK' : null);
    if (warn !== this.warningKey) {
      this.warningKey = warn;
      if (warn) {
        this.refs.warning.textContent = WARN_TEXT[warn] ?? warn;
        this.refs.warning.classList.add('on');
      } else {
        this.refs.warning.classList.remove('on');
      }
    }
    this.refs.turbo.classList.toggle('on', hud.turbo > 0);
    this.setSpeedLines(hud.speed > 16.5 || hud.turbo > 0 || hud.state === 'return');
  }

  setSpeedLines(on) {
    if (on === this.speedOn) return;
    this.speedOn = on;
    this.speedlines?.classList.toggle('on', on);
  }

  showResults(result, profile, nextLevel) {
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
    this.refs.ticket.innerHTML = `
      <div class="ticket-head">
        <div>
          <div class="sub">OVERLOAD EXPRESS · FARE RECEIPT</div>
          <h2>${result.levelName}${result.mode === 'endless' ? ' · 无尽收工' : ''}</h2>
          <div class="ls-sub">${result.mode === 'endless' ? 'ENDLESS RUN' : '第 ' + result.levelId + ' 关结算'}</div>
        </div>
        <div class="stamp ${gradeCls}">${stampText}</div>
      </div>
      <div class="ticket-rows">
        ${rows.map(([k, v]) => `<div class="trow"><span>${k}</span><b>${v}</b></div>`).join('')}
      </div>
      <div class="ticket-targets">${targets}</div>
      <div class="ticket-actions">
        <button class="btn" data-action="levels">返回选关</button>
        <button class="btn blue" data-action="retry">再跑一趟</button>
        ${nextLevel ? `<button class="btn primary" data-action="next">下一关 S${nextLevel}</button>` : ''}
      </div>
      <p class="ticket-note">掉落乘客会在下一趟回到站台重新排队。安全座稳送拿 B，装外挂一趟狂飙冲 SS。</p>`;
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
    el.textContent = text;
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
      btn.textContent = muted ? '×' : 'M';
      btn.style.opacity = muted ? '0.6' : '';
    }
  }
}
