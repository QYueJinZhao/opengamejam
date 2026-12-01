import { GRID, PARTS, PART_ORDER, PRESETS, TETRO_CELL, BLOCKS, BLOCK_ORDER } from './config.js';
import { GROUND_BASE_Y } from './physics_world.js';

const INK = '#0F172A';
const FONT = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

function stressColor(s) {
  if (s >= 0.72) return '#EF4444';
  if (s >= 0.38) return '#FACC15';
  return '#4ADE80';
}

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
    this._drawDynamicTerrain(ctx, world);
    this._drawFinishArch(ctx, world);
    this._drawBridges(ctx, world, viewL, viewR);
    this._drawCrates(ctx, world);

    // Draw 7x4 snap grid when in Build Mode!
    if (world.phase === 'building' && uiState.tab === 'build') {
      this._drawBuildGrid(ctx, world, uiState);
    }

    this._drawModularVehicle(ctx, world);
    this._drawCargoBlocks(ctx, world);
    this._drawTethers(ctx, world);
    if (world.phase === 'building') this._drawCoMReticle(ctx, world);

    const curBlockId = world.currentBlockId();
    if (world.phase === 'building' && uiState.tab === 'cargo' && uiState.hoverWorld && curBlockId) {
      this._drawGhostBlock(ctx, BLOCKS[curBlockId], uiState.hoverWorld.x, uiState.hoverWorld.y, uiState.blockAngle);
    }
    // Clean, zero-clutter bobbing drop cue until the player places their first block
    if (world.phase === 'building' && uiState.tab === 'cargo' && world.cargoBodies.length === 0) {
      const c = world.vehicleCenter();
      const bob = Math.sin(world.time * 5) * 6;
      ctx.save();
      ctx.font = `900 16px ${FONT}`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = INK;
      ctx.strokeText('点这里放方块 · 右键/R 旋转 ↓', c.x, c.y - 108 + bob);
      ctx.fillStyle = '#FACC15';
      ctx.fillText('点这里放方块 · 右键/R 旋转 ↓', c.x, c.y - 108 + bob);
      ctx.restore();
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

    // Glossy cyan ice surface overlay
    for (const z of (world.track.iceZones || [])) {
      if (z.to < viewL || z.from > viewR) continue;
      ctx.save();
      ctx.beginPath();
      let first = true;
      for (let x = Math.max(z.from, startX); x <= Math.min(z.to, viewR); x += 24) {
        const y = world.groundY(x) + 4;
        first ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        first = false;
      }
      ctx.lineWidth = 14; ctx.strokeStyle = '#7DD3FC'; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = 4; ctx.strokeStyle = '#F0F9FF'; ctx.stroke();
      ctx.restore();
    }
  }

  _drawDynamicTerrain(ctx, world) {
    // 1) Hinged Seesaws with steel triangular fulcrum
    for (const s of world.seesawBodies) {
      const p = s.pivotPos;
      ctx.save();
      ctx.fillStyle = '#475569'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 22, p.y + 44); ctx.lineTo(p.x + 22, p.y + 44); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.translate(s.position.x, s.position.y); ctx.rotate(s.angle);
      ctx.fillStyle = '#F59E0B'; ctx.fillRect(-p.len / 2, -9, p.len, 18);
      ctx.strokeRect(-p.len / 2, -9, p.len, 18);
      ctx.fillStyle = '#E2E8F0'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // 2) Multi-plank Rope Suspension Bridges
    if (world.ropeBridgePlanks.length) {
      ctx.save();
      ctx.strokeStyle = '#92400E'; ctx.lineWidth = 3;
      ctx.beginPath();
      world.ropeBridgePlanks.forEach((pl, i) => {
        i === 0 ? ctx.moveTo(pl.position.x, pl.position.y) : ctx.lineTo(pl.position.x, pl.position.y);
      });
      ctx.stroke();
      for (const pl of world.ropeBridgePlanks) {
        ctx.save(); ctx.translate(pl.position.x, pl.position.y); ctx.rotate(pl.angle);
        ctx.fillStyle = '#B45309'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.fillRect(-pl.plankW / 2, -7, pl.plankW, 14);
        ctx.strokeRect(-pl.plankW / 2, -7, pl.plankW, 14);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  _drawTethers(ctx, world) {
    for (const t of world.tethers) {
      if (t.broken) continue;
      ctx.save();
      ctx.strokeStyle = stressColor(t.stress);
      ctx.lineWidth = 3 + t.stress * 2;
      ctx.beginPath();
      ctx.moveTo(t.a.position.x, t.a.position.y);
      ctx.lineTo(t.b.position.x, t.b.position.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawCoMReticle(ctx, world) {
    const com = world.computeCoM();
    if (!com.totalMass) return;
    ctx.save();
    ctx.translate(com.x, com.y);
    ctx.strokeStyle = '#EF4444'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.moveTo(0, -16); ctx.lineTo(0, 16); ctx.stroke();
    ctx.fillStyle = '#EF4444'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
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
      ctx.strokeStyle = INK; ctx.lineWidth = 5.4; ctx.stroke();
      ctx.strokeStyle = stressColor(w.stress || 0); ctx.lineWidth = 2.6; ctx.stroke();
      ctx.restore();
    }

    // 1.5) Draw structural weld stress dots & hinge pins between connected parts
    for (const wl of world.weldLinks) {
      if (wl.broken) continue;
      const mx = (wl.a.position.x + wl.b.position.x) * 0.5;
      const my = (wl.a.position.y + wl.b.position.y) * 0.5;
      ctx.save();
      ctx.fillStyle = wl.isHinge ? '#A855F7' : stressColor(wl.stress || 0);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(mx, my, wl.isHinge ? 6.5 : 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 2) Draw structural parts (wood, iron, engines, gas rockets)
    const half = (GRID.cell - 2) * 0.5;
    for (const b of world.partBodies) {
      const m = b.partMeta;
      ctx.save();
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);
      if (m.kind === 'frame') {
        ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(-half, -half, half * 2, half * 2, 4); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#92400E'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-half + 5, -half + 5); ctx.lineTo(half - 5, half - 5); ctx.stroke();
        ctx.fillStyle = '#FEF3C7';
        for (const sx of [-half + 6, half - 6]) for (const sy of [-half + 6, half - 6]) {
          ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (m.kind === 'hinge') {
        ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(-half + 3, -half + 3, half * 2 - 6, half * 2 - 6, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (m.kind === 'engine') {
        const vibe = world.phase === 'running' ? Math.sin(world.time * 38) * 1.6 : 0;
        ctx.translate(0, vibe);
        ctx.fillStyle = m.color; ctx.strokeStyle = INK; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.roundRect(-half, -half, half * 2, half * 2, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1E293B'; ctx.fillRect(-12, -12, 24, 14);
        ctx.fillStyle = m.trim; ctx.font = `900 10px ${FONT}`; ctx.textAlign = 'center';
        ctx.fillText('V8', 0, 12);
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
      const m = b.cargoMeta;
      const subParts = b.parts.length > 1 ? b.parts.slice(1) : [b];
      ctx.save();
      for (const p of subParts) {
        ctx.beginPath();
        p.vertices.forEach((pt, idx) => idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
        ctx.closePath();
        ctx.fillStyle = m.color;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Crisp Tetris inner highlight bevel
        ctx.save();
        ctx.translate(p.position.x, p.position.y);
        ctx.rotate(b.angle);
        const h = TETRO_CELL * 0.5 - 3.5;
        ctx.fillStyle = m.light || 'rgba(255,255,255,0.45)';
        ctx.fillRect(-h, -h, h * 2, 3.5);
        ctx.fillRect(-h, -h, 3.5, h * 2);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  _drawGhostBlock(ctx, m, x, y, angle) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    const s = TETRO_CELL - 1;
    for (const [cx, cy] of m.cells) {
      const rx = cx * TETRO_CELL - s * 0.5;
      const ry = cy * TETRO_CELL - s * 0.5;
      ctx.fillStyle = m.color;
      ctx.fillRect(rx, ry, s, s);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(rx, ry, s, s);
    }
    ctx.restore();
  }

  _drawMiniTetro(ctx, meta, cx, cy, sz = 10) {
    if (!meta) return;
    ctx.save();
    for (const [gx, gy] of meta.cells) {
      const x = cx + gx * sz - sz * 0.5;
      const y = cy + gy * sz - sz * 0.5;
      ctx.fillStyle = meta.color;
      ctx.fillRect(x, y, sz - 1, sz - 1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x, y, sz - 1, sz - 1);
    }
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
    const quota = world.track.minQuota || 3;
    const prog = Math.round(Math.max(0, Math.min(100, (center.x / world.track.finishX) * 100)));

    // Minimal 1-row top HUD: Cargo Quota + Track + Progress + Retry
    const quotaOk = aboard >= quota;
    this._btn(ctx, 'noop', 16, 14, 156, 42, `方块 ${aboard} / 保底 ${quota}`, quotaOk ? '#DCFCE7' : '#FFFBEB', quotaOk ? '#166534' : INK);
    this._btn(ctx, 'next_track', 180, 14, 152, 42, world.track.name, '#E0F2FE', INK);

    const barW = Math.min(220, W - 490);
    if (barW > 60) {
      const bx = W - barW - 134;
      ctx.save();
      ctx.fillStyle = '#334155'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(bx, 27, barW, 14, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath(); ctx.roundRect(bx + 2, 29, Math.max(12, (barW - 4) * prog / 100), 10, 5); ctx.fill();
      ctx.restore();
    }
    this._btn(ctx, 'retry', W - 118, 14, 102, 42, '↻ 重来', '#FEE2E2', '#991B1B');

    if (world.phase === 'building') {
      const dockY = H - 78;
      const inBuild = uiState.tab === 'build' && world.track.allowBuild;

      if (inBuild) {
        const items = world.track.unlockedParts;
        const bw = 86, gap = 8;
        const totalW = 92 + gap + items.length * (bw + gap) + 138;
        let curX = Math.max(16, (W - totalW) / 2);
        this._btn(ctx, 'tab_cargo', curX, dockY, 92, 58, '← 放方块', '#38BDF8', INK);
        curX += 100;
        items.forEach((id) => {
          const meta = PARTS[id];
          this._btn(ctx, 'part_' + id, curX, dockY, bw, 58, meta.name, meta.color, INK, uiState.selectedPart === id);
          curX += bw + gap;
        });
        this._btn(ctx, 'depart', curX + 4, dockY, 134, 58, '▶ 发车', '#22C55E', '#FFFFFF');

        ctx.save();
        ctx.fillStyle = 'rgba(15,23,42,0.72)';
        ctx.beginPath(); ctx.roundRect(W / 2 - 135, 66, 270, 26, 13); ctx.fill();
        ctx.fillStyle = '#FFFFFF'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center';
        ctx.fillText('左键装零件 · 右键拆零件', W / 2, 83);
        ctx.restore();
      } else {
        // Minimal Tetris Dock: [改车?] [暂存(C)] [当前块] [↻ 旋转] [🪢 绑绳(2)] [清空] [▶ 发车]
        const gap = 8;
        const modeW = world.track.allowBuild ? 84 + gap : 0;
        const totalW = modeW + 70 + gap + 74 + gap + 76 + gap + 96 + gap + 62 + gap + 136;
        let curX = Math.max(10, (W - totalW) / 2);

        if (world.track.allowBuild) {
          this._btn(ctx, 'tab_build', curX, dockY, 84, 58, '🔧 改车', '#FEF3C7', INK);
          curX += 84 + gap;
        }

        // Hold slot (C)
        this._btn(ctx, 'hold_block', curX, dockY, 70, 58, '', '#FEF9C3', INK, Boolean(world.holdBlock));
        if (world.holdBlock) this._drawMiniTetro(ctx, BLOCKS[world.holdBlock], curX + 35, dockY + 25, 10);
        ctx.fillStyle = '#854D0E'; ctx.font = `800 10px ${FONT}`; ctx.textAlign = 'center';
        ctx.fillText('暂存 [C]', curX + 35, dockY + 52);
        curX += 70 + gap;

        // Current block card
        const curId = world.currentBlockId();
        this._btn(ctx, 'rotate_block', curX, dockY, 74, 58, curId ? '' : '发完啦', '#FFFFFF', INK, Boolean(curId));
        if (curId) {
          this._drawMiniTetro(ctx, BLOCKS[curId], curX + 37, dockY + 25, 11);
          ctx.fillStyle = INK; ctx.font = `800 10px ${FONT}`; ctx.textAlign = 'center';
          ctx.fillText('当前', curX + 37, dockY + 52);
        }
        curX += 74 + gap;

        this._btn(ctx, 'rotate_block', curX, dockY, 76, 58, '↻ 旋转', '#E0F2FE', '#0369A1');
        curX += 76 + gap;

        const left = world.tethersLeft();
        this._btn(ctx, 'tie_tether', curX, dockY, 96, 58, `🪢 绑绳(${left})`, left > 0 ? '#E0E7FF' : '#E2E8F0', left > 0 ? '#3730A3' : '#94A3B8');
        curX += 96 + gap;

        this._btn(ctx, 'clear_cargo', curX, dockY, 62, 58, '清空', '#FEE2E2', '#991B1B');
        curX += 62 + gap;

        const ready = world.cargoBodies.length >= quota;
        const pulse = ready ? Math.sin(world.time * 7) * 2 : 0;
        this._btn(ctx, 'depart', curX, dockY - pulse, 136, 58 + pulse * 2,
          ready ? '▶ 发车 [空格]' : `装够${quota}块发车`,
          ready ? '#22C55E' : '#94A3B8', '#FFFFFF');
      }
    } else if (world.phase === 'running') {
      const fuel = world.rocketFuelRatio();
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.72)';
      ctx.beginPath(); ctx.roundRect(W / 2 - 180, H - 44, 360, 28, 14); ctx.fill();
      ctx.fillStyle = '#FEF08A'; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center';
      const rocketTip = fuel > 0 ? ' · Shift 火箭' : '';
      ctx.fillText(`D 油门 · A 刹车 · 按住空格 蓄力弹簧跳${rocketTip}`, W / 2, H - 25);
      ctx.restore();
    } else if (world.phase === 'crashed' || world.phase === 'arrived') {
      const win = world.phase === 'arrived' && world.stars > 0;
      const mw = 400, mh = 220, mx = (W - mw) / 2, my = (H - mh) / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#FFFBEB'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = win ? '#15803D' : '#B91C1C';
      ctx.beginPath(); ctx.roundRect(mx + 2, my + 2, mw - 4, 52, [15, 15, 0, 0]); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = `900 24px ${FONT}`; ctx.textAlign = 'center';
      const title = world.flyingFinish ? '残骸绝杀冲线!!' : win ? '送达成功!' : (world.phase === 'arrived' ? '货掉太多啦!' : '翻车散架啦!');
      ctx.fillText(title, W / 2, my + 36);

      // Stars row
      ctx.font = `900 32px ${FONT}`;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < world.stars ? '#FACC15' : '#CBD5E1';
        ctx.fillText('★', W / 2 + (i - 1) * 44, my + 92);
      }

      ctx.fillStyle = INK; ctx.font = `900 16px ${FONT}`;
      const sub = world.phase === 'arrived'
        ? `送达 ${world.deliveredCount} / 保底 ${quota} 块${world.deliveredCount > quota ? '（超载三星！）' : ''}`
        : `跑到 ${prog}% · 甩飞 ${world.maxFlingMeters} 米`;
      ctx.fillText(sub, W / 2, my + 126);
      ctx.restore();
      this._btn(ctx, 'retry', mx + 22, my + 148, 170, 50, '↻ 重来 [空格]', '#FACC15', INK);
      this._btn(ctx, 'next_track', mx + 208, my + 148, 170, 50, '▶ 下一关', '#22C55E', '#FFFFFF');
    }
  }
}
