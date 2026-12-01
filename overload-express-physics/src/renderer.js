import { GRID, PARTS, PART_ORDER, PRESETS, BLOCKS, BLOCK_ORDER } from './config.js';
import { GROUND_BASE_Y } from './physics_world.js';

const INK = '#0F172A';
const FONT = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = GRID.originX;
    this.camY = GROUND_BASE_Y - 120;
    this.zoom = 1.05;
    this.pops = [];
    this.splats = [];
    this.sparks = [];
    this.hitboxes = [];
  }

  addPop(x, y, text, color = '#FACC15', size = 24) {
    this.pops.push({ x, y, text, color, size, life: 1.3, max: 1.3 });
  }

  addSparks(x, y, color = '#FACC15', count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 180;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, color, life: 0.45 });
    }
  }

  addCreamSplat() {
    const w = this.canvas.clientWidth || 1280;
    const h = this.canvas.clientHeight || 720;
    for (let i = 0; i < 7; i++) {
      this.splats.push({
        x: w * (0.2 + Math.random() * 0.6),
        y: h * (0.18 + Math.random() * 0.54),
        r: 24 + Math.random() * 34,
        drip: 0,
        life: 2.8,
      });
    }
  }

  screenToWorld(sx, sy) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    return {
      x: (sx - w * 0.36) / this.zoom + this.camX,
      y: (sy - h * 0.64) / this.zoom + this.camY,
    };
  }

  updateFx(dt, world) {
    const center = world.vehicleCenter();
    const targetX = world.phase === 'building'
      ? GRID.originX + 40
      : center.x + Math.min(200, Math.max(-40, center.vx * 16));
    const targetY = Math.min(GROUND_BASE_Y - 75, center.y - 35);
    this.camX += (targetX - this.camX) * Math.min(1, dt * 7);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 6);
    const spd = Math.abs(center.vx);
    const targetZoom = world.phase === 'building' ? 1.12 : Math.max(0.74, Math.min(1.02, 1.0 - spd * 0.014));
    this.zoom += (targetZoom - this.zoom) * Math.min(1, dt * 4);

    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i]; p.life -= dt; p.y -= 42 * dt;
      if (p.life <= 0) this.pops.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }
    for (let i = this.splats.length - 1; i >= 0; i--) {
      const s = this.splats[i]; s.life -= dt; s.drip += dt * 16;
      if (s.life <= 0) this.splats.splice(i, 1);
    }
  }

  render(world, uiState) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = this.canvas.clientWidth || 1280;
    const H = this.canvas.clientHeight || 720;
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) {
      this.canvas.width = Math.round(W * dpr);
      this.canvas.height = Math.round(H * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.hitboxes.length = 0;

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, world.track.sky[0]);
    sky.addColorStop(1, world.track.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    this._drawParallaxHills(ctx, W, H, world.track.night);

    ctx.save();
    ctx.translate(W * 0.36, H * 0.64);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    const viewL = this.camX - (W * 0.5) / this.zoom - 180;
    const viewR = this.camX + (W * 0.8) / this.zoom + 180;

    this._drawRoad(ctx, world, viewL, viewR);
    this._drawFinishArch(ctx, world);
    this._drawBridges(ctx, world, viewL, viewR);
    this._drawCrates(ctx, world);

    // Draw 7x4 snap grid when in Build Mode!
    if (world.phase === 'building' && uiState.tab === 'build') {
      this._drawBuildGrid(ctx, world, uiState);
    }

    this._drawModularVehicle(ctx, world);
    this._drawCargoBlocks(ctx, world);

    if (world.phase === 'building' && uiState.tab === 'cargo' && uiState.hoverWorld && uiState.selectedBlock) {
      this._drawGhostBlock(ctx, BLOCKS[uiState.selectedBlock], uiState.hoverWorld.x, uiState.hoverWorld.y, uiState.blockAngle);
    }

    for (const s of this.sparks) {
      ctx.save(); ctx.globalAlpha = Math.min(1, s.life / 0.2);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    for (const p of this.pops) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life / 0.4);
      ctx.font = `900 ${p.size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = INK;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
    ctx.restore();

    for (const s of this.splats) {
      ctx.save(); ctx.globalAlpha = Math.min(0.92, s.life / 0.8);
      ctx.fillStyle = '#FFFDF7';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(s.x - s.r * 0.5, s.y + s.r * 0.35 + s.drip * 0.5, s.r * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(s.x + s.r * 0.45, s.y + s.r * 0.4 + s.drip, s.r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath(); ctx.arc(s.x + 6, s.y - 4, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    this._drawHUD(ctx, W, H, world, uiState);
  }

  _drawParallaxHills(ctx, W, H, night) {
    ctx.save();
    ctx.fillStyle = night ? 'rgba(49, 46, 129, 0.55)' : 'rgba(134, 239, 172, 0.42)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 40; x += 40) {
      const wx = x + this.camX * 0.14;
      const y = H * 0.62 - Math.sin(wx * 0.004) * 55 - Math.cos(wx * 0.009) * 24;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  _drawRoad(ctx, world, viewL, viewR) {
    const step = 28;
    const startX = Math.floor(viewL / step) * step;
    const night = world.track.night;
    let segment = [];
    const flush = () => {
      if (segment.length < 2) { segment = []; return; }
      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1]);
      for (const [x, y] of segment) ctx.lineTo(x, y);
      ctx.lineTo(segment.at(-1)[0], GROUND_BASE_Y + 420);
      ctx.lineTo(segment[0][0], GROUND_BASE_Y + 420);
      ctx.closePath();
      ctx.fillStyle = night ? '#1E293B' : '#86EFAC';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1] + 9);
      for (const [x, y] of segment) ctx.lineTo(x, y + 9);
      ctx.lineWidth = 22; ctx.strokeStyle = night ? '#0F172A' : '#334155'; ctx.lineCap = 'round'; ctx.stroke();

      ctx.save(); ctx.setLineDash([28, 22]);
      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1] + 9);
      for (const [x, y] of segment) ctx.lineTo(x, y + 9);
      ctx.lineWidth = 4; ctx.strokeStyle = night ? '#38BDF8' : '#FEF08A'; ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1]);
      for (const [x, y] of segment) ctx.lineTo(x, y);
      ctx.lineWidth = 3.5; ctx.strokeStyle = night ? '#A855F7' : '#E2E8F0'; ctx.stroke();
      segment = [];
    };
    for (let x = startX; x <= viewR; x += step) {
      if (world.inGap(x)) { flush(); continue; }
      segment.push([x, world.groundY(x)]);
    }
    flush();
  }

  _drawFinishArch(ctx, world) {
    const fx = world.track.finishX, fy = world.groundY(fx);
    ctx.save();
    ctx.fillStyle = '#1E293B'; ctx.fillRect(fx - 8, fy - 240, 14, 240);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#0F172A';
      ctx.fillRect(fx - 46 + i * 16, fy - 242, 16, 16);
      ctx.fillStyle = i % 2 === 1 ? '#FFFFFF' : '#0F172A';
      ctx.fillRect(fx - 46 + i * 16, fy - 226, 16, 16);
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(fx - 46, fy - 242, 96, 32);
    ctx.restore();
  }

  _drawBridges(ctx, world, viewL, viewR) {
    for (const b of world.bridgeBodies) {
      if (b.position.x + b.meta.w < viewL || b.position.x - b.meta.w > viewR) continue;
      const { x, y } = b.position;
      const w = b.meta.w, h = 30;
      ctx.save();
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - w / 2 + 8, y + h / 2, 12, b.meta.groundY - (y + h / 2));
      ctx.fillRect(x + w / 2 - 20, y + h / 2, 12, b.meta.groundY - (y + h / 2));
      ctx.fillStyle = '#FACC15'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = INK;
      for (let sx = -w / 2 + 10; sx < w / 2 - 14; sx += 28) ctx.fillRect(x + sx, y - h / 2 + 3, 12, h - 6);
      ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = '#FFFFFF'; ctx.font = `900 13px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText('限高 / LOW', x, y - h / 2 - 8);
      ctx.restore();
    }
  }

  _drawCrates(ctx, world) {
    for (const c of world.crateBodies) {
      ctx.save(); ctx.translate(c.position.x, c.position.y); ctx.rotate(c.angle);
      ctx.fillStyle = c.smashed ? '#D97706' : '#B45309'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.fillRect(-21, -21, 42, 42); ctx.strokeRect(-21, -21, 42, 42);
      ctx.strokeStyle = '#FDE68A'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, -16); ctx.lineTo(16, 16); ctx.moveTo(16, -16); ctx.lineTo(-16, 16); ctx.stroke();
      ctx.restore();
    }
  }

  _drawBuildGrid(ctx, world, uiState) {
    const hoverCell = uiState.hoverWorld ? world.worldToCell(uiState.hoverWorld.x, uiState.hoverWorld.y) : null;
    ctx.save();
    for (let c = 0; c < GRID.cols; c++) {
      for (let r = 0; r < GRID.rows; r++) {
        const pos = world.cellWorldPos(c, r);
        const isHover = hoverCell && hoverCell.c === c && hoverCell.r === r;
        ctx.fillStyle = isHover ? 'rgba(250, 204, 21, 0.35)' : 'rgba(255, 255, 255, 0.16)';
        ctx.strokeStyle = isHover ? '#FACC15' : 'rgba(15, 23, 42, 0.32)';
        ctx.lineWidth = isHover ? 2.5 : 1.2;
        ctx.beginPath();
        ctx.roundRect(pos.x - GRID.cell / 2 + 2, pos.y - GRID.cell / 2 + 2, GRID.cell - 4, GRID.cell - 4, 6);
        ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawModularVehicle(ctx, world) {
    // 1) Draw real coil springs connecting parent frames to attached wheels
    for (const w of world.wheelEntries) {
      if (w.detached || !w.parent) continue;
      const ax = w.parent.position.x, ay = w.parent.position.y;
      const bx = w.wheel.position.x, by = w.wheel.position.y;
      const dx = bx - ax, dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(ax, ay);
      for (let i = 1; i <= 5; i++) {
        const t = i / 6;
        const side = i % 2 ? 5 : -5;
        ctx.lineTo(ax + dx * t + nx * side, ay + dy * t + ny * side);
      }
      ctx.lineTo(bx, by);
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
      ctx.strokeStyle = '#FDE68A'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.restore();
    }

    // 2) Draw structural parts (wood, iron, engines, gas rockets)
    const half = (GRID.cell - 2) * 0.5;
    for (const b of world.partBodies) {
      const m = b.partMeta;
      ctx.save();
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);
      if (m.id === 'wood') {
        ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(-half, -half, half * 2, half * 2, 4); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#92400E'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-half + 5, -half + 5); ctx.lineTo(half - 5, half - 5); ctx.stroke();
        ctx.fillStyle = '#FEF3C7';
        for (const sx of [-half + 6, half - 6]) for (const sy of [-half + 6, half - 6]) {
          ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (m.id === 'iron') {
        ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(-half, -half, half * 2, half * 2, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#94A3B8'; ctx.fillRect(-half + 5, -half + 5, half * 2 - 10, half * 2 - 10);
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
        ctx.strokeRect(-half + 5, -half + 5, half * 2 - 10, half * 2 - 10);
      } else if (m.kind === 'engine') {
        const vibe = world.phase === 'running' ? Math.sin(world.time * (m.id === 'engine_v8' ? 42 : 28)) * 1.6 : 0;
        ctx.translate(0, vibe);
        ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.roundRect(-half, -half, half * 2, half * 2, 6); ctx.fill(); ctx.stroke();
        // Pistons / V8 blower badge
        ctx.fillStyle = '#1E293B'; ctx.fillRect(-12, -12, 24, 14);
        ctx.fillStyle = m.trim; ctx.font = `900 10px ${FONT}`; ctx.textAlign = 'center';
        ctx.fillText(m.id === 'engine_v8' ? 'V8' : 'ENG', 0, 12);
      } else if (m.kind === 'rocket') {
        // Exhaust flame when firing!
        if (world.rocketFiring && b.fuel > 0) {
          const flare = 26 + Math.sin(world.time * 55) * 10;
          ctx.fillStyle = '#F97316';
          ctx.beginPath(); ctx.moveTo(-half, -9); ctx.lineTo(-half - flare - 14, 0); ctx.lineTo(-half, 9); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath(); ctx.moveTo(-half, -5); ctx.lineTo(-half - flare, 0); ctx.lineTo(-half, 5); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.roundRect(-half, -half + 3, half * 2, half * 2 - 6, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FEF08A'; ctx.fillRect(-half + 6, -4, (half * 2 - 12) * (b.fuel / m.fuel), 8);
        ctx.fillStyle = INK; ctx.font = `900 9px ${FONT}`; ctx.textAlign = 'center';
        ctx.fillText('▶▶', 0, 3);
      }
      ctx.restore();
    }

    // 3) Draw rotating spoked rubber wheels
    for (const w of world.wheelEntries) {
      const r = w.part.wheelR;
      ctx.save();
      ctx.translate(w.wheel.position.x, w.wheel.position.y);
      ctx.rotate(w.wheel.angle);
      ctx.fillStyle = '#1E293B'; ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = w.part.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-r + 6, 0); ctx.lineTo(r - 6, 0); ctx.moveTo(0, -r + 6); ctx.lineTo(0, r - 6); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  _drawCargoBlocks(ctx, world) {
    for (const b of world.cargoBodies) {
      if (b.splatted) continue;
      const m = b.cargoMeta;
      ctx.save();
      ctx.beginPath();
      if (m.shape === 'circle') ctx.arc(b.position.x, b.position.y, m.r, 0, Math.PI * 2);
      else {
        b.vertices.forEach((pt, idx) => idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
        ctx.closePath();
      }
      ctx.fillStyle = m.color; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();

      ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle);
      if (m.id === 'fridge') {
        ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-m.w / 2 + 2, -6); ctx.lineTo(m.w / 2 - 2, -6); ctx.stroke();
        ctx.fillStyle = '#94A3B8'; ctx.fillRect(-m.w / 2 + 6, -24, 4, 12); ctx.fillRect(-m.w / 2 + 6, 2, 4, 18);
      } else if (m.id === 'cake') {
        ctx.fillStyle = '#FBCFE8'; ctx.fillRect(-m.w / 2 + 3, -m.h / 2 + 3, m.w - 6, 12);
        ctx.fillStyle = '#F9A8D4'; ctx.fillRect(-m.w / 2 + 3, 2, m.w - 6, 10);
        ctx.fillStyle = '#F43F5E';
        ctx.beginPath(); ctx.arc(-8, -m.h / 2 - 2, 4.5, 0, Math.PI * 2); ctx.arc(8, -m.h / 2 - 2, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      if (m.face) {
        const panic = Math.abs(b.angularVelocity) > 0.08 || Math.abs(b.velocity.y) > 4.5 || Math.abs(b.angle) > 0.7;
        const lx = Math.max(-2.5, Math.min(2.5, b.velocity.x * 0.4));
        const ly = Math.max(-2.5, Math.min(2.5, b.velocity.y * 0.4));
        const sp = m.id === 'beam' ? 16 : 8, ey = m.id === 'beam' ? -1 : -4;
        for (const ex of [-sp, sp]) {
          ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(ex, ey, panic ? 6.2 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + lx, ey + ly, 2.3, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
        if (panic) { ctx.fillStyle = '#EF4444'; ctx.beginPath(); ctx.arc(0, ey + 10, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(0, ey + 6, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
      }
      if (m.crown) {
        ctx.fillStyle = '#FDE047'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, -20); ctx.lineTo(-12, -31); ctx.lineTo(-4, -25); ctx.lineTo(0, -34);
        ctx.lineTo(4, -25); ctx.lineTo(12, -31); ctx.lineTo(10, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawGhostBlock(ctx, m, x, y, angle) {
    ctx.save(); ctx.globalAlpha = 0.55; ctx.translate(x, y); ctx.rotate(angle || 0);
    ctx.fillStyle = m.color; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
    if (m.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    else if (m.shape === 'poly') {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
        const px = Math.cos(a) * m.w * 0.56, py = Math.sin(a) * m.w * 0.56;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else { ctx.fillRect(-m.w / 2, -m.h / 2, m.w, m.h); ctx.strokeRect(-m.w / 2, -m.h / 2, m.w, m.h); }
    ctx.restore();
  }

  _btn(ctx, id, x, y, w, h, label, fill = '#FFFFFF', textCol = INK, active = false) {
    ctx.save();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(x, y + 3, w, h, 12); ctx.fill();
    ctx.fillStyle = fill; ctx.strokeStyle = active ? '#F59E0B' : INK; ctx.lineWidth = active ? 3.5 : 2.5;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = textCol; ctx.font = `900 13px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 5);
    ctx.restore();
    this.hitboxes.push({ id, x, y, w, h });
  }

  _drawHUD(ctx, W, H, world, uiState) {
    const center = world.vehicleCenter();
    const aboard = world.aboardBlocks().length;
    const score = world.phase === 'arrived' ? world.score : world.computeScore();
    const prog = Math.round(Math.max(0, Math.min(100, (center.x / world.track.finishX) * 100)));
    const eng = world.engineStats();

    this._btn(ctx, 'noop', 14, 14, 156, 42, `★ ${score} · 货 ${aboard} · 马力 ${eng.power.toFixed(1)}`, '#FFFBEB', INK);
    this._btn(ctx, 'next_track', 178, 14, 134, 42, `🗺 ${world.track.name}`, '#E0F2FE', INK);
    if (world.phase === 'building') {
      this._btn(ctx, 'next_preset', 320, 14, 122, 42, `🔧 ${PRESETS[world.presetIndex].name}`, '#FEF3C7', INK);
    }

    const barW = Math.min(240, W - 620);
    if (barW > 70) {
      const bx = W - barW - 140;
      ctx.save();
      ctx.fillStyle = '#334155'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(bx, 27, barW, 14, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath(); ctx.roundRect(bx + 2, 29, Math.max(12, (barW - 4) * prog / 100), 10, 5); ctx.fill();
      ctx.restore();
    }
    this._btn(ctx, 'retry', W - 120, 14, 106, 42, '↻ 重来 [R]', '#FEE2E2', '#991B1B');

    if (world.phase === 'building') {
      const dockY = H - 82;
      // Mode toggle tabs right above dock
      this._btn(ctx, 'tab_build', 16, dockY - 46, 112, 38, '🔧 拼装车体', uiState.tab === 'build' ? '#FACC15' : '#F1F5F9', INK, uiState.tab === 'build');
      this._btn(ctx, 'tab_cargo', 136, dockY - 46, 112, 38, '📦 堆放货物', uiState.tab === 'cargo' ? '#38BDF8' : '#F1F5F9', INK, uiState.tab === 'cargo');

      const items = uiState.tab === 'build' ? PART_ORDER : BLOCK_ORDER;
      const bw = 82, gap = 7;
      const startX = 16;
      items.forEach((id, i) => {
        const meta = uiState.tab === 'build' ? PARTS[id] : BLOCKS[id];
        const active = uiState.tab === 'build' ? uiState.selectedPart === id : uiState.selectedBlock === id;
        this._btn(ctx, (uiState.tab === 'build' ? 'part_' : 'pick_') + id, startX + i * (bw + gap), dockY, bw, 62,
          meta.name, meta.color, INK, active);
      });
      this._btn(ctx, 'depart', W - 156, dockY, 140, 62, '▶ 发车 [空格]', '#22C55E', '#FFFFFF');

      const hint = uiState.tab === 'build'
        ? '左键点网格装零件 · 右键拆零件 · 记得装【引擎 + 轮子】 · 切【堆放货物】装奇葩货！'
        : '点击车上方投放刚体货物 · Q/E 旋转角度 · 按 [空格] 发车 · [Shift] 点燃煤气火箭！';
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.78)';
      ctx.beginPath(); ctx.roundRect(W / 2 - 270, 66, 540, 28, 14); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(hint, W / 2, 84);
      ctx.restore();
    } else if (world.phase === 'running') {
      const fuel = world.rocketFuelRatio();
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.76)';
      ctx.beginPath(); ctx.roundRect(W / 2 - 230, H - 46, 460, 30, 15); ctx.fill();
      ctx.fillStyle = '#FEF08A'; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center';
      const rocketTip = fuel > 0 ? ` · Shift 火箭(${Math.round(fuel * 100)}%)` : '';
      ctx.fillText(`D/→ 油门 · A/← 刹车 · W/空格 跳跃${rocketTip} · 进度 ${prog}%`, W / 2, H - 26);
      ctx.restore();
    } else if (world.phase === 'crashed' || world.phase === 'arrived') {
      const win = world.phase === 'arrived';
      const mw = 430, mh = 220, mx = (W - mw) / 2, my = (H - mh) / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#FFFBEB'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = win ? '#15803D' : '#B91C1C';
      ctx.beginPath(); ctx.roundRect(mx + 2, my + 2, mw - 4, 54, [15, 15, 0, 0]); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = `900 24px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(world.flyingFinish ? '飞人绝杀冲线!!' : win ? '魔改车送达成功!!' : '彻底散架掉坑啦!', W / 2, my + 38);
      ctx.fillStyle = INK; ctx.font = `900 18px ${FONT}`;
      ctx.fillText(win ? `得分 ${world.score} · 送达 ${aboard} 件 · 断焊 ${world.weldsBroken} 处` : `跑到 ${prog}% · 断焊 ${world.weldsBroken} 处 · 甩飞 ${world.maxFlingMeters} 米`, W / 2, my + 106);
      ctx.restore();
      this._btn(ctx, 'retry', mx + 24, my + 144, 184, 52, '↻ 原车重来 [空格]', '#FACC15', INK);
      this._btn(ctx, 'next_track', mx + 222, my + 144, 184, 52, '▶ 下一关', '#22C55E', '#FFFFFF');
    }
  }
}
