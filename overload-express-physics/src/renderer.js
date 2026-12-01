import { BLOCKS, VEHICLE_ORDER, BLOCK_ORDER, VEHICLES, TRACKS } from './config.js';
import { GROUND_BASE_Y } from './physics_world.js';

const INK = '#0F172A';
const FONT = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 200;
    this.camY = GROUND_BASE_Y - 120;
    this.zoom = 1.0;
    this.pops = [];
    this.splats = [];
    this.hitboxes = [];
  }

  addPop(x, y, text, color = '#FACC15', size = 24) {
    this.pops.push({ x, y, text, color, size, life: 1.3, max: 1.3 });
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
      y: (sy - h * 0.66) / this.zoom + this.camY,
    };
  }

  updateFx(dt, world) {
    const targetX = world.phase === 'building'
      ? world.chassis.position.x + 60
      : world.chassis.position.x + Math.min(180, Math.max(-40, world.chassis.velocity.x * 16));
    const targetY = Math.min(GROUND_BASE_Y - 70, world.chassis.position.y - 40);
    this.camX += (targetX - this.camX) * Math.min(1, dt * 7);
    this.camY += (targetY - this.camY) * Math.min(1, dt * 6);
    const spd = Math.abs(world.chassis.velocity.x);
    const targetZoom = world.phase === 'building' ? 1.12 : Math.max(0.76, Math.min(1.04, 1.02 - spd * 0.015));
    this.zoom += (targetZoom - this.zoom) * Math.min(1, dt * 4);

    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= dt;
      p.y -= 42 * dt;
      if (p.life <= 0) this.pops.splice(i, 1);
    }
    for (let i = this.splats.length - 1; i >= 0; i--) {
      const s = this.splats[i];
      s.life -= dt;
      s.drip += dt * 16;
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

    // Sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, world.track.sky[0]);
    sky.addColorStop(1, world.track.sky[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Distant stylized hills
    this._drawParallaxHills(ctx, W, H, world.track.night);

    // World space transform
    ctx.save();
    ctx.translate(W * 0.36, H * 0.66);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    const viewL = this.camX - (W * 0.5) / this.zoom - 160;
    const viewR = this.camX + (W * 0.8) / this.zoom + 160;

    this._drawRoad(ctx, world, viewL, viewR);
    this._drawFinishArch(ctx, world);
    this._drawBridges(ctx, world, viewL, viewR);
    this._drawCrates(ctx, world);
    this._drawVehicle(ctx, world);
    this._drawCargoBlocks(ctx, world);

    // Ghost drop preview while building
    if (world.phase === 'building' && uiState.hoverWorld && uiState.selectedBlock) {
      this._drawGhostBlock(ctx, BLOCKS[uiState.selectedBlock], uiState.hoverWorld.x, uiState.hoverWorld.y);
    }

    // World-space floating popups
    for (const p of this.pops) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life / 0.4);
      ctx.font = `900 ${p.size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }

    ctx.restore();

    // Screen-space cake cream splatters
    for (const s of this.splats) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.92, s.life / 0.8);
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
    ctx.fillStyle = night ? 'rgba(49, 46, 129, 0.55)' : 'rgba(134, 239, 172, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 40; x += 40) {
      const wx = x + this.camX * 0.14;
      const y = H * 0.62 - Math.sin(wx * 0.004) * 55 - Math.cos(wx * 0.009) * 24;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _drawRoad(ctx, world, viewL, viewR) {
    const step = 28;
    const startX = Math.floor(viewL / step) * step;
    const night = world.track.night;

    // Ground fill under continuous road spans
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

      // Asphalt top slab
      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1] + 9);
      for (const [x, y] of segment) ctx.lineTo(x, y + 9);
      ctx.lineWidth = 22;
      ctx.strokeStyle = night ? '#0F172A' : '#334155';
      ctx.lineCap = 'round';
      ctx.stroke();

      // Lane dashes
      ctx.save();
      ctx.setLineDash([28, 22]);
      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1] + 9);
      for (const [x, y] of segment) ctx.lineTo(x, y + 9);
      ctx.lineWidth = 4;
      ctx.strokeStyle = night ? '#38BDF8' : '#FEF08A';
      ctx.stroke();
      ctx.restore();

      // Crisp top curb
      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1]);
      for (const [x, y] of segment) ctx.lineTo(x, y);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = night ? '#A855F7' : '#E2E8F0';
      ctx.stroke();
      segment = [];
    };

    for (let x = startX; x <= viewR; x += step) {
      if (world.inGap(x)) {
        flush();
        continue;
      }
      segment.push([x, world.groundY(x)]);
    }
    flush();
  }

  _drawFinishArch(ctx, world) {
    const fx = world.track.finishX;
    const fy = world.groundY(fx);
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(fx - 8, fy - 240, 14, 240);
    // Checkered banner
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#FFFFFF' : '#0F172A';
      ctx.fillRect(fx - 46 + i * 16, fy - 242, 16, 16);
      ctx.fillStyle = i % 2 === 1 ? '#FFFFFF' : '#0F172A';
      ctx.fillRect(fx - 46 + i * 16, fy - 226, 16, 16);
    }
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.strokeRect(fx - 46, fy - 242, 96, 32);
    ctx.restore();
  }

  _drawBridges(ctx, world, viewL, viewR) {
    for (const b of world.bridgeBodies) {
      if (b.position.x + b.meta.w < viewL || b.position.x - b.meta.w > viewR) continue;
      const { x, y } = b.position;
      const w = b.meta.w, h = 30;
      ctx.save();
      // Support pillars
      ctx.fillStyle = '#475569';
      ctx.fillRect(x - w / 2 + 8, y + h / 2, 12, b.meta.groundY - (y + h / 2));
      ctx.fillRect(x + w / 2 - 20, y + h / 2, 12, b.meta.groundY - (y + h / 2));
      // Yellow/black hazard beam
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = '#0F172A';
      for (let sx = -w / 2 + 10; sx < w / 2 - 14; sx += 28) {
        ctx.fillRect(x + sx, y - h / 2 + 3, 12, h - 6);
      }
      ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('限高 / LOW', x, y - h / 2 - 8);
      ctx.restore();
    }
  }

  _drawCrates(ctx, world) {
    for (const c of world.crateBodies) {
      ctx.save();
      ctx.translate(c.position.x, c.position.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = c.smashed ? '#D97706' : '#B45309';
      ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.fillRect(-21, -21, 42, 42);
      ctx.strokeRect(-21, -21, 42, 42);
      ctx.strokeStyle = '#FDE68A'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, -16); ctx.lineTo(16, 16); ctx.moveTo(16, -16); ctx.lineTo(-16, 16); ctx.stroke();
      ctx.restore();
    }
  }

  _drawVehicle(ctx, world) {
    const v = world.vehicle;
    // 1) Draw real coil springs connecting chassis anchors to wheel centers
    if (!world.wheelsDetached) {
      const cos = Math.cos(world.chassis.angle), sin = Math.sin(world.chassis.angle);
      const cy = world.chassisBaseOffsetY + 4;
      for (const [wheel, lx] of [[world.rearWheel, -v.wheelX], [world.frontWheel, v.wheelX]]) {
        const ax = world.chassis.position.x + lx * cos - cy * sin;
        const ay = world.chassis.position.y + lx * sin + cy * cos;
        const bx = wheel.position.x, by = wheel.position.y;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        const coils = 6;
        const dx = bx - ax, dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        for (let i = 1; i <= coils; i++) {
          const t = i / (coils + 1);
          const side = i % 2 ? 6 : -6;
          ctx.lineTo(ax + dx * t + nx * side, ay + dy * t + ny * side);
        }
        ctx.lineTo(bx, by);
        ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.stroke();
        ctx.strokeStyle = '#FDE68A'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.restore();
      }
    }

    // 2) Draw compound chassis parts (actual rigid-body geometry = what you see!)
    ctx.save();
    for (let i = 1; i < world.chassis.parts.length; i++) {
      const part = world.chassis.parts[i];
      ctx.beginPath();
      part.vertices.forEach((pt, idx) => idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
      ctx.closePath();
      ctx.fillStyle = i === 1 ? v.colors.main : i === 2 ? v.colors.dark : v.colors.main;
      ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
    }
    // Headlight & Overload Warning Plate attached to chassis
    ctx.translate(world.chassis.position.x, world.chassis.position.y);
    ctx.rotate(world.chassis.angle);
    const baseY = world.chassisBaseOffsetY;
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(v.chassisW * 0.5 + 2, baseY - v.frontCabH * 0.55, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Dangling Overload Warning Plate
    const aboard = world.aboardBlocks().length;
    if (aboard > v.ratedSeats) {
      const pct = Math.round((aboard / v.ratedSeats) * 100);
      const severe = pct >= 300;
      ctx.save();
      ctx.translate(-v.chassisW * 0.5 - 6, baseY - 12);
      ctx.rotate(Math.sin(world.time * (severe ? 16 : 9)) * 0.14);
      ctx.fillStyle = severe ? '#DC2626' : '#FACC15';
      ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(-84, -6, 82, 28, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = severe ? '#FFFFFF' : INK;
      ctx.font = `900 10px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(`核载${v.ratedSeats} · 实载${aboard}`, -43, 6);
      ctx.fillText(`超载 ${pct}%!`, -43, 18);
      ctx.restore();
    }
    ctx.restore();

    // 3) Draw real rotating rubber wheels with spokes!
    for (const w of [world.rearWheel, world.frontWheel]) {
      ctx.save();
      ctx.translate(w.position.x, w.position.y);
      ctx.rotate(w.angle);
      ctx.fillStyle = '#1E293B'; ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, v.wheelR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = v.colors.trim; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, v.wheelR - 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-v.wheelR + 6, 0); ctx.lineTo(v.wheelR - 6, 0);
      ctx.moveTo(0, -v.wheelR + 6); ctx.lineTo(0, v.wheelR - 6);
      ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  _drawCargoBlocks(ctx, world) {
    for (const b of world.cargoBodies) {
      if (b.splatted) continue;
      const m = b.cargoMeta;
      ctx.save();
      // Draw actual rigid-body shape
      ctx.beginPath();
      if (m.shape === 'circle') {
        ctx.arc(b.position.x, b.position.y, m.r, 0, Math.PI * 2);
      } else {
        b.vertices.forEach((pt, idx) => idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
        ctx.closePath();
      }
      ctx.fillStyle = m.color;
      ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();

      // Local decorative details & expressive googly eyes!
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);

      if (m.id === 'fridge') {
        ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-m.w / 2 + 2, -6); ctx.lineTo(m.w / 2 - 2, -6); ctx.stroke();
        ctx.fillStyle = '#94A3B8';
        ctx.fillRect(-m.w / 2 + 6, -24, 4, 12);
        ctx.fillRect(-m.w / 2 + 6, 2, 4, 18);
      } else if (m.id === 'cake') {
        ctx.fillStyle = '#FBCFE8';
        ctx.fillRect(-m.w / 2 + 3, -m.h / 2 + 3, m.w - 6, 12);
        ctx.fillStyle = '#F9A8D4';
        ctx.fillRect(-m.w / 2 + 3, 2, m.w - 6, 10);
        ctx.fillStyle = '#F43F5E';
        ctx.beginPath(); ctx.arc(-9, -m.h / 2 - 2, 4.5, 0, Math.PI * 2); ctx.arc(9, -m.h / 2 - 2, 4.5, 0, Math.PI * 2); ctx.fill();
      }

      if (m.face) {
        const panic = Math.abs(b.angularVelocity) > 0.08 || Math.abs(b.velocity.y) > 4.5 || Math.abs(b.angle) > 0.7;
        const lookX = Math.max(-2.5, Math.min(2.5, b.velocity.x * 0.4));
        const lookY = Math.max(-2.5, Math.min(2.5, b.velocity.y * 0.4));
        const eyeSpacing = m.id === 'beam' ? 16 : 8;
        const eyeY = m.id === 'beam' ? -1 : -4;
        for (const ex of [-eyeSpacing, eyeSpacing]) {
          ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(ex, eyeY, panic ? 6.2 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK;
          ctx.beginPath(); ctx.arc(ex + lookX, eyeY + lookY, 2.3, 0, Math.PI * 2); ctx.fill();
        }
        // Mouth: happy smile vs panicked O-mouth!
        ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
        if (panic) {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath(); ctx.arc(0, eyeY + 10, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(0, eyeY + 6, 5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        }
      }
      if (m.crown) {
        ctx.fillStyle = '#FDE047'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, -20); ctx.lineTo(-12, -31); ctx.lineTo(-4, -25);
        ctx.lineTo(0, -34); ctx.lineTo(4, -25); ctx.lineTo(12, -31); ctx.lineTo(10, -20);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  _drawGhostBlock(ctx, m, x, y) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(x, y);
    ctx.fillStyle = m.color;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    if (m.shape === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (m.shape === 'poly') {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
        const px = Math.cos(a) * m.w * 0.56, py = Math.sin(a) * m.w * 0.56;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillRect(-m.w / 2, -m.h / 2, m.w, m.h);
      ctx.strokeRect(-m.w / 2, -m.h / 2, m.w, m.h);
    }
    ctx.restore();
  }

  _btn(ctx, id, x, y, w, h, label, fill = '#FFFFFF', textCol = INK, active = false) {
    ctx.save();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.roundRect(x, y + 3, w, h, 12); ctx.fill();
    ctx.fillStyle = fill;
    ctx.strokeStyle = active ? '#F59E0B' : INK;
    ctx.lineWidth = active ? 3.5 : 2.5;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = textCol;
    ctx.font = `900 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 5);
    ctx.restore();
    this.hitboxes.push({ id, x, y, w, h });
  }

  _drawHUD(ctx, W, H, world, uiState) {
    // Top bar: Score / Progress / Track Switch / Vehicle Switch
    const aboard = world.aboardBlocks().length;
    const score = world.phase === 'arrived' ? world.score : world.computeScore();
    const prog = Math.round(Math.max(0, Math.min(100, (world.chassis.position.x / world.track.finishX) * 100)));

    this._btn(ctx, 'noop', 16, 14, 168, 44, `★ ${score} · 车上 ${aboard} 件`, '#FFFBEB', INK);
    this._btn(ctx, 'next_track', 194, 14, 138, 44, `🗺 ${world.track.name}`, '#E0F2FE', INK);
    if (world.phase === 'building') {
      this._btn(ctx, 'next_vehicle', 342, 14, 138, 44, `⇄ ${world.vehicle.name}`, '#FEF3C7', INK);
    }
    // Progress bar
    const barW = Math.min(260, W - 640);
    if (barW > 80) {
      const bx = W - barW - 140;
      ctx.save();
      ctx.fillStyle = '#334155'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(bx, 28, barW, 14, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = world.vehicle.colors.main;
      ctx.beginPath(); ctx.roundRect(bx + 2, 30, Math.max(12, (barW - 4) * prog / 100), 10, 5); ctx.fill();
      ctx.restore();
    }
    this._btn(ctx, 'retry', W - 122, 14, 106, 44, '↻ 重来 [R]', '#FEE2E2', '#991B1B');

    // Bottom Dock
    if (world.phase === 'building') {
      const dockY = H - 84;
      const bw = 92, gap = 8;
      const totalW = BLOCK_ORDER.length * (bw + gap) + 210;
      const startX = Math.max(16, (W - totalW) / 2);
      BLOCK_ORDER.forEach((id, i) => {
        const m = BLOCKS[id];
        this._btn(ctx, 'pick_' + id, startX + i * (bw + gap), dockY, bw, 62,
          `${m.name}`, m.color, INK, uiState.selectedBlock === id);
      });
      const actX = startX + BLOCK_ORDER.length * (bw + gap) + 8;
      this._btn(ctx, 'undo', actX, dockY, 64, 62, '撤回', '#F1F5F9', INK);
      this._btn(ctx, 'depart', actX + 72, dockY, 136, 62, '▶ 发车 [空格]', '#22C55E', '#FFFFFF');

      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.beginPath(); ctx.roundRect(W / 2 - 220, 68, 440, 30, 15); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText('点击车顶上方投放真实刚体积木 · 按 [空格] 发车 · A/D 控车 · W/空格 跳跃', W / 2, 88);
      ctx.restore();
    } else if (world.phase === 'running') {
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.72)';
      ctx.beginPath(); ctx.roundRect(W / 2 - 190, H - 46, 380, 30, 15); ctx.fill();
      ctx.fillStyle = '#FEF08A'; ctx.font = `800 13px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(`D/→ 油门 · A/← 刹车/压头 · W/空格 跳跃 · 进度 ${prog}%`, W / 2, H - 26);
      ctx.restore();
    } else if (world.phase === 'crashed' || world.phase === 'arrived') {
      const win = world.phase === 'arrived';
      const mw = 420, mh = 220, mx = (W - mw) / 2, my = (H - mh) / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#FFFBEB'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = win ? '#15803D' : '#B91C1C';
      ctx.beginPath(); ctx.roundRect(mx + 2, my + 2, mw - 4, 54, [15, 15, 0, 0]); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = `900 24px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText(world.flyingFinish ? '飞人绝杀冲线!!' : win ? '稳稳送达!!' : '翻车散架啦!', W / 2, my + 38);
      ctx.fillStyle = INK; ctx.font = `900 20px ${FONT}`;
      ctx.fillText(win ? `最终得分: ${world.score}  ·  送达 ${aboard} 件` : `跑到 ${prog}% 翻车 · 最远甩飞 ${world.maxFlingMeters} 米`, W / 2, my + 106);
      ctx.restore();
      this._btn(ctx, 'retry', mx + 24, my + 144, 180, 52, '↻ 原阵重来 [空格]', '#FACC15', INK);
      this._btn(ctx, win ? 'next_track' : 'clear_retry', mx + 216, my + 144, 180, 52, win ? '▶ 下一关' : '清空重摆', win ? '#22C55E' : '#E2E8F0', win ? '#FFFFFF' : INK);
    }
  }
}
