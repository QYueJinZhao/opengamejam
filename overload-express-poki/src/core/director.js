import { IMPACT_TIMING } from '../config/feedback.js';
// 独立处理短视频冲击节奏与搞笑吐槽统一调度；避免撞洞特写与技能失败横幅同帧互盖！
import { SKILL_FAIL_LINES } from './levels.js';
import { L, isZh } from './i18n.js';

const BONK_KEY = {
  acrobat: 'acrobat_bonk',
  vip: 'vip_fail',
};

const BONK_ZH = {
  acrobat_bonk: ['低桥撞头啦!', '咣当！'],
  vip_fail: ['国王跌落!', '快保护国王!'],
};

export class TowerImpactClock {
  constructor() { this.reset(); }

  reset() {
    this.hold = 0;
    this.slow = 0;
    this.cooldown = 0;
    this.crateCooldown = 0;
  }

  get active() { return this.hold + this.slow > 1e-9; }

  trigger() {
    if (this.cooldown > 0) return false;
    this.hold = IMPACT_TIMING.towerHold;
    this.slow = IMPACT_TIMING.towerSlow;
    this.cooldown = IMPACT_TIMING.towerCooldown;
    return true;
  }

  triggerCrate() {
    if (this.active || this.crateCooldown > 0) return false;
    this.hold = IMPACT_TIMING.crateHold;
    this.crateCooldown = IMPACT_TIMING.crateCooldown;
    return true;
  }

  triggerWreck() {
    this.hold = IMPACT_TIMING.wreckHold;
    this.slow = IMPACT_TIMING.wreckSlow;
  }

  advance(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.crateCooldown = Math.max(0, this.crateCooldown - dt);
    const hold = Math.min(this.hold, dt);
    const slow = Math.min(this.slow, dt - hold);
    this.hold -= hold;
    this.slow -= slow;
    return dt - hold - slow * IMPACT_TIMING.slowFactor;
  }
}

export class ImpactDirector {
  constructor(stage) {
    this.stage = stage;
    this.cursor = {};
    this.reset();
  }

  reset() {
    this.cooldown = 0;
    this.beginFrame();
    this.stage.resetImpact();
  }

  advance(dt) {
    this.cooldown = Math.max(0, this.cooldown - dt);
  }

  beginFrame() { this.falls = 0; this.fallX = 0; this.fallY = 0; }

  pickBonkText(typeId) {
    const k = BONK_KEY[typeId];
    if (k && SKILL_FAIL_LINES[k]?.length) {
      const arr = isZh() && BONK_ZH[k] ? BONK_ZH[k] : SKILL_FAIL_LINES[k];
      const idx = this.cursor[k] || 0;
      this.cursor[k] = idx + 1;
      return arr[idx % arr.length];
    }
    if (typeId === 'fat') return L('BIG BONK!', '重磅撞头!');
    return L('BONK!', '撞头啦!');
  }

  observe(event) {
    if (event.type === 'bonk') {
      return this.trigger(event.x, event.y, this.pickBonkText(event.typeId));
    }
    if (event.type === 'fall') {
      this.falls++;
      this.fallX += event.x;
      this.fallY += event.y;
    }
    return false;
  }

  endFrame() {
    if (this.falls >= 3) {
      return this.trigger(this.fallX / this.falls, this.fallY / this.falls, L('YEET! HUMAN CONFETTI!', '全员飞天大散花!'));
    }
    return false;
  }

  trigger(x, y, text) {
    if (this.cooldown > 0) return false;
    this.cooldown = 0.90;
    this.stage.triggerImpactZoom(x, y, text, '#FB7185');
    return true;
  }

}
