import { GAME_CONFIG } from './config.js';
import { CameraRig } from './view/camera.js';
import { EffectLayer } from './view/effect_layer.js';
import { SceneRenderer } from './view/scene_renderer.js';
import { HudRenderer } from './view/hud_renderer.js';

export class Renderer {
  constructor(canvas, { config = GAME_CONFIG, environment = globalThis } = {}) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.config = config; this.environment = environment;
    this.camera = new CameraRig(config); this.effects = new EffectLayer(config);
    this.scene = new SceneRenderer(config, this.camera); this.hud = new HudRenderer(config);
  }
  get hitboxes() { return this.hud.hitboxes; }
  get camX() { return this.camera.x; }
  get camY() { return this.camera.y; }
  get zoom() { return this.camera.zoom; }
  get pops() { return this.effects.pops; }
  get sparks() { return this.effects.sparks; }
  addPop(...args) { this.effects.addPop(...args); }
  addSparks(...args) { this.effects.addSparks(...args); }
  screenToWorld(x, y) { return this.camera.screenToWorld(x, y, this.canvas.clientWidth, this.canvas.clientHeight); }
  updateFx(dt, world) { this.camera.update(dt, world); this.effects.update(dt); }
  render(world, uiState) {
    const display = this.config.view.canvas, camera = this.config.view.camera;
    const dpr = Math.min(this.environment.devicePixelRatio || 1, display.maxDpr);
    const width = this.canvas.clientWidth || display.fallbackWidth, height = this.canvas.clientHeight || display.fallbackHeight;
    this.camera.anchorY = world.phase === 'building' && uiState.tab === 'build' && height < camera.compactBuildHeight ? camera.compactBuildAnchorY : camera.screenAnchorY;
    if (this.canvas.width !== Math.round(width * dpr) || this.canvas.height !== Math.round(height * dpr)) {
      this.canvas.width = Math.round(width * dpr); this.canvas.height = Math.round(height * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.scene.renderBackground(ctx, width, height, world);
    ctx.save();
    ctx.translate(width * camera.screenAnchorX, height * this.camera.anchorY);
    ctx.scale(this.zoom, this.zoom); ctx.translate(-this.camX, -this.camY);
    const left = this.camX - (width * camera.cullLeft) / this.zoom - camera.cullPadding;
    const right = this.camX + (width * camera.cullRight) / this.zoom + camera.cullPadding;
    this.scene.renderWorld(ctx, world, uiState, left, right); this.effects.draw(ctx);
    ctx.restore();
    this.hud.render(ctx, width, height, world, uiState);
  }
}
