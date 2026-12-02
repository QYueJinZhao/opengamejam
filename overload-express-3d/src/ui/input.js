// 统一输入：WASD/方向键 + 空格/S + 触屏滑动（横滑变道/上滑跳/下滑压）+ 屏幕按钮。
const SWIPE_UP = 42;
const SWIPE_DOWN = 42;

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.steerButtons = { left: false, right: false };
    this.virtualDuck = false;
    this.touchSteer = 0;
    this.swipeDuck = false;
    this.jumpPulseUntil = 0;
    this.pointers = new Map();
    this.stationMode = false;
    this.onSpecial = {};
    this._onKeyDown = (e) => {
      if (e.defaultPrevented) return;
      if ((e.code === 'Enter' || e.code === 'Space') && e.target?.closest?.('button')) return;
      if (e.repeat) {
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
        return;
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.code === 'KeyP' || e.code === 'Escape') this.onSpecial.pause?.();
      else if (e.code === 'KeyM') this.onSpecial.mute?.();
      else if (e.code === 'F2') this.onSpecial.debug?.();
      else if (e.code === 'KeyH') this.onSpecial.horn?.();
      else if (e.code === 'KeyE') this.onSpecial.cyclePose?.();
      else if (e.code === 'KeyR') this.onSpecial.rotateOrRetry?.();
      else if (e.code === 'KeyF') this.onSpecial.toggleMoveMode?.();
      else if (this.stationMode && (e.code === 'KeyA' || e.code === 'ArrowLeft')) this.onSpecial.nudge?.(-0.08, 0, 0);
      else if (this.stationMode && (e.code === 'KeyD' || e.code === 'ArrowRight')) this.onSpecial.nudge?.(0.08, 0, 0);
      else if (this.stationMode && e.code === 'KeyW') this.onSpecial.nudge?.(0, 0, 0.08);
      else if (this.stationMode && e.code === 'KeyS') this.onSpecial.nudge?.(0, 0, -0.08);
      else if (this.stationMode && e.code === 'KeyQ') this.onSpecial.nudge?.(0, 0.06, 0);
      else if (this.stationMode && e.code === 'KeyZ') this.onSpecial.nudge?.(0, -0.06, 0);
      else if (e.code === 'Backspace' || e.code === 'Delete') this.onSpecial.removeSelected?.();
      else if (e.code === 'Space' || e.code === 'Enter') this.onSpecial.confirm?.();
      else if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'ArrowUp') this.onSpecial.loadDelta?.(1);
      else if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.code === 'ArrowDown') this.onSpecial.loadDelta?.(-1);
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);

    this._onPointerDown = (e) => {
      if (e.target !== this.canvas) return;
      this.onSpecial.gesture?.();
      if (this.stationMode) return;
      this.canvas.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, {
        x0: e.clientX,
        y0: e.clientY,
        x: e.clientX,
        y: e.clientY,
        jumped: false,
        ducked: false,
      });
      e.preventDefault();
    };
    this._onPointerMove = (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;
      const dx = p.x - p.x0;
      const dy = p.y - p.y0;
      this.touchSteer = Math.abs(dx) > 8 ? Math.max(-1, Math.min(1, dx / 64)) : 0;
      if (!p.jumped && dy < -SWIPE_UP) {
        p.jumped = true;
        this.pulseJump();
      }
      if (dy > SWIPE_DOWN) {
        p.ducked = true;
        this.swipeDuck = true;
      }
      e.preventDefault();
    };
    this._onPointerUp = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        this.touchSteer = 0;
        this.swipeDuck = false;
      }
    };
    canvas.addEventListener('pointerdown', this._onPointerDown);
    canvas.addEventListener('pointermove', this._onPointerMove);
    canvas.addEventListener('pointerup', this._onPointerUp);
    canvas.addEventListener('pointercancel', this._onPointerUp);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  pulseJump() {
    this.jumpPulseUntil = performance.now() + 180;
  }

  setVirtual(name, pressed) {
    if (name === 'duck') this.virtualDuck = pressed;
  }

  setSteerButton(side, pressed) {
    if (side === 'left') this.steerButtons.left = pressed;
    else if (side === 'right') this.steerButtons.right = pressed;
  }

  state() {
    let steer = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (this.steerButtons.left) steer -= 1;
    if (this.steerButtons.right) steer += 1;
    if (steer === 0) steer = this.touchSteer;
    steer = Math.max(-1, Math.min(1, steer));
    const jump =
      this.keys.has('Space') ||
      this.keys.has('KeyW') ||
      this.keys.has('ArrowUp') ||
      performance.now() < this.jumpPulseUntil;
    const duck =
      this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.virtualDuck || this.swipeDuck;
    return { steer, jump, duck };
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointercancel', this._onPointerUp);
  }
}
