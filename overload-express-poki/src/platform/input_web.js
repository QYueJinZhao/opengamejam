// Poki Web Platform & Input Layer: Desktop Mouse/Keyboard FIRST + Touch Adaptive
export class WebPlatform {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.dpr = 1;
    this.winW = 1280;
    this.winH = 720;
    this.isTouchDevice = false;
    this.forceLandscape = false;
    this.hover = { x: 0, y: 0, active: false };
    this.keys = new Set();

    this._ptrDown = [];
    this._ptrMove = [];
    this._ptrUp = [];
    this._keyDown = [];
    this._keyUp = [];
    this._wheel = [];
    this._hide = [];
    this._show = [];
  }

  init() {
    this.canvas = document.getElementById('game') || document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    this.refreshMetrics();
    this._bindEvents();
    return this;
  }

  setForceLandscape(on) {
    const doc = document.documentElement;
    if (on) {
      if (doc.requestFullscreen) {
        doc.requestFullscreen().then(() => {
          if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
        }).catch(() => {});
      } else if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
      // If device stays portrait (iOS Safari / WeChat / Rotation Lock ON), activate CSS 90deg landscape!
      const applyFallback = () => {
        const isPort = window.innerHeight > window.innerWidth;
        this.forceLandscape = isPort;
        document.body.classList.toggle('force-landscape', isPort);
        this.refreshMetrics();
      };
      applyFallback();
      setTimeout(applyFallback, 260);
    } else {
      this.forceLandscape = false;
      document.body.classList.remove('force-landscape');
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      if (screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch {} }
      this.refreshMetrics();
    }
  }

  refreshMetrics() {
    const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (this.forceLandscape && vw > vh) {
      this.forceLandscape = false;
      document.body.classList.remove('force-landscape');
    }
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this.forceLandscape) {
      this.winW = Math.max(320, Math.round(vh));
      this.winH = Math.max(240, Math.round(vw));
    } else {
      const rect = this.canvas.getBoundingClientRect();
      this.winW = Math.max(320, Math.round(rect.width || vw));
      this.winH = Math.max(240, Math.round(rect.height || vh));
    }
    this.canvas.width = Math.round(this.winW * this.dpr);
    this.canvas.height = Math.round(this.winH * this.dpr);
  }

  _bindEvents() {
    const onOrient = () => { this.refreshMetrics(); setTimeout(() => this.refreshMetrics(), 140); setTimeout(() => this.refreshMetrics(), 360); };
    window.addEventListener('resize', () => this.refreshMetrics());
    window.addEventListener('orientationchange', onOrient);
    if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', onOrient);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this.refreshMetrics());
    }
    window.__toggleLandscape = (on) => this.setForceLandscape(Boolean(on));
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    const activeMouseButtons = new Set();
    const toLocal = (clientX, clientY) => {
      if (this.forceLandscape) {
        const sw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
        return { x: clientY, y: sw - clientX };
      }
      const r = this.canvas.getBoundingClientRect();
      return { x: clientX - r.left, y: clientY - r.top };
    };

    // Mouse
    this.canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      this.isTouchDevice = false;
      activeMouseButtons.add(e.button);
      const pt = toLocal(e.clientX, e.clientY);
      this.hover = { x: pt.x, y: pt.y, active: true };
      const id = `m_${e.button}`;
      this._ptrDown.forEach((f) => f([{ id, x: pt.x, y: pt.y, button: e.button, isTouch: false }]));
    });
    window.addEventListener('mousemove', (e) => {
      const pt = toLocal(e.clientX, e.clientY);
      this.hover = { x: pt.x, y: pt.y, active: true };
      if (activeMouseButtons.size > 0) {
        const list = [...activeMouseButtons].map((b) => ({ id: `m_${b}`, x: pt.x, y: pt.y, button: b, isTouch: false }));
        this._ptrMove.forEach((f) => f(list));
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (!activeMouseButtons.has(e.button)) return;
      activeMouseButtons.delete(e.button);
      const pt = toLocal(e.clientX, e.clientY);
      this._ptrUp.forEach((f) => f([{ id: `m_${e.button}`, x: pt.x, y: pt.y, button: e.button, isTouch: false }]));
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.hover.active = false;
    });

    // Wheel (quick switch character)
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1;
      this._wheel.forEach((f) => f(dir));
    }, { passive: false });

    // Touch
    const normTouch = (list) => Array.from(list).map((t) => {
      const pt = toLocal(t.clientX, t.clientY);
      return { id: `t_${t.identifier}`, x: pt.x, y: pt.y, button: 0, isTouch: true };
    });
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.isTouchDevice = true;
      this.hover.active = false;
      this._ptrDown.forEach((f) => f(normTouch(e.changedTouches)));
    }, { passive: false });
    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      this._ptrMove.forEach((f) => f(normTouch(e.changedTouches)));
    }, { passive: false });
    const endTouch = (e) => {
      e.preventDefault();
      this._ptrUp.forEach((f) => f(normTouch(e.changedTouches)));
    };
    this.canvas.addEventListener('touchend', endTouch, { passive: false });
    this.canvas.addEventListener('touchcancel', endTouch, { passive: false });

    // Keyboard (prevent Poki page scroll on Space/Arrows!)
    const BLOCKED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    window.addEventListener('keydown', (e) => {
      if (BLOCKED.has(e.code)) e.preventDefault();
      this.isTouchDevice = false;
      if (!e.repeat) {
        this.keys.add(e.code);
        this._keyDown.forEach((f) => f(e.code));
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this._keyUp.forEach((f) => f(e.code));
    });

    // Focus / Visibility (Poki requirement: auto-mute & pause on blur/tab switch)
    const onLoseFocus = () => {
      this.keys.clear();
      this._hide.forEach((f) => f());
    };
    const onGainFocus = () => {
      this._show.forEach((f) => f());
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) onLoseFocus(); else onGainFocus();
    });
    window.addEventListener('blur', onLoseFocus);
    window.addEventListener('focus', onGainFocus);
  }

  now() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  createAudioContext() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      return AC ? new AC() : null;
    } catch {
      return null;
    }
  }

  vibrate() {
    try {
      if (this.isTouchDevice && navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(14);
      }
    } catch { /* ignore */ }
  }

  onPointerDown(fn) { this._ptrDown.push(fn); }
  onPointerMove(fn) { this._ptrMove.push(fn); }
  onPointerUp(fn) { this._ptrUp.push(fn); }
  onKeyDown(fn) { this._keyDown.push(fn); }
  onKeyUp(fn) { this._keyUp.push(fn); }
  onWheel(fn) { this._wheel.push(fn); }
  onHide(fn) { this._hide.push(fn); }
  onShow(fn) { this._show.push(fn); }
}
