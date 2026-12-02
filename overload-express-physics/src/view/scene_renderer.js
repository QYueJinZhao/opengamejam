import { keyLabel, commandKey } from '../core/key_bindings.js';
export class SceneRenderer {
  constructor(config, camera) {
    this.config = config; this.camera = camera; this.theme = config.view.theme;
    this.palette = this.theme.colors; this.scene = config.view.scene;
  }
  stressColor(stress) {
    const tuning = this.theme.stress;
    if (stress >= tuning.dangerAt) return tuning.danger;
    if (stress >= tuning.warningAt) return tuning.warning;
    return tuning.safe;
  }
  renderBackground(ctx, W, H, world) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, world.track.sky[0]); sky.addColorStop(1, world.track.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    this._drawParallaxHills(ctx, W, H, world.track.night);
  }
  renderWorld(ctx, world, uiState, viewL, viewR) {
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
    if (world.phase === 'building' || world.phase === 'running') this._drawCoMReticle(ctx, world);
    if (world.phase === 'running') this._drawChargeIndicator(ctx, world);

    const curBlockId = world.currentBlockId();
    if (world.phase === 'building' && uiState.tab === 'cargo' && uiState.hoverWorld && curBlockId) {
      const placement = world.currentBlockPlacement(uiState.hoverWorld.x, uiState.hoverWorld.y, uiState.blockAngle);
      if (placement) this._drawGhostBlock(ctx, placement, world.time);
    }
    // Clean, zero-clutter bobbing drop cue until the player places their first block
    if (world.phase === 'building' && uiState.tab === 'cargo' && world.cargoBodies.length === 0) {
      const c = world.vehicleCenter();
      const bob = Math.sin(world.time * this.scene.cue.speed) * this.scene.cue.amplitude;
      ctx.save();
      ctx.font = `900 ${this.scene.cue.size}px ${this.theme.font}`; ctx.textAlign = 'center';
      ctx.lineWidth = this.scene.cue.outline; ctx.strokeStyle = this.theme.ink;
      ctx.strokeText('点这里放方块 · 右键/' + keyLabel(commandKey(this.config.controls, 'rotateOrRetry')) + ' 旋转 ↓', c.x, c.y - this.scene.cue.offsetY + bob);
      ctx.fillStyle = this.palette.accent;
      ctx.fillText('点这里放方块 · 右键/' + keyLabel(commandKey(this.config.controls, 'rotateOrRetry')) + ' 旋转 ↓', c.x, c.y - this.scene.cue.offsetY + bob);
      ctx.restore();
    }
  }
  _drawParallaxHills(ctx, W, H, night) {
    ctx.save();
    ctx.fillStyle = night ? this.palette.nightHills : this.palette.dayHills;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + this.scene.hills.sample; x += this.scene.hills.sample) {
      const wx = x + this.camera.x * this.scene.hills.parallax;
      const y = H * this.scene.hills.baseY - Math.sin(wx * this.scene.hills.sineFrequency) * this.scene.hills.sineAmplitude - Math.cos(wx * this.scene.hills.cosineFrequency) * this.scene.hills.cosineAmplitude;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  _drawRoad(ctx, world, viewL, viewR) {
    const step = this.scene.roadSample;
    const startX = Math.floor(viewL / step) * step;
    const night = world.track.night;
    let segment = [];
    const flush = () => {
      if (segment.length < 2) { segment = []; return; }
      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1]);
      for (const [x, y] of segment) ctx.lineTo(x, y);
      ctx.lineTo(segment.at(-1)[0], this.config.physics.groundBaseY + this.scene.groundFillDepth);
      ctx.lineTo(segment[0][0], this.config.physics.groundBaseY + this.scene.groundFillDepth);
      ctx.closePath();
      ctx.fillStyle = night ? this.palette.rubber : this.palette.grass;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1] + this.scene.roadOffset);
      for (const [x, y] of segment) ctx.lineTo(x, y + this.scene.roadOffset);
      ctx.lineWidth = this.scene.roadWidth; ctx.strokeStyle = night ? this.palette.ink : this.palette.road; ctx.lineCap = 'round'; ctx.stroke();

      ctx.save(); ctx.setLineDash(this.scene.roadDash);
      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1] + this.scene.roadOffset);
      for (const [x, y] of segment) ctx.lineTo(x, y + this.scene.roadOffset);
      ctx.lineWidth = this.scene.roadStripeWidth; ctx.strokeStyle = night ? this.palette.info : this.palette.paleAccent; ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(segment[0][0], segment[0][1]);
      for (const [x, y] of segment) ctx.lineTo(x, y);
      ctx.lineWidth = this.scene.roadEdgeWidth; ctx.strokeStyle = night ? this.palette.purple : this.palette.line; ctx.stroke();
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
      for (let x = Math.max(z.from, startX); x <= Math.min(z.to, viewR); x += this.scene.iceSample) {
        const y = world.groundY(x) + this.scene.iceOffset;
        first ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        first = false;
      }
      ctx.lineWidth = this.scene.iceWidth; ctx.strokeStyle = this.palette.ice; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = this.scene.iceGlintWidth; ctx.strokeStyle = this.palette.iceGlint; ctx.stroke();
      ctx.restore();
    }
  }
  _drawDynamicTerrain(ctx, world) {
    // 1) Hinged Seesaws with steel triangular fulcrum
    for (const s of world.seesawBodies) {
      const p = s.pivotPos;
      ctx.save();
      ctx.fillStyle = this.palette.steel; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 22, p.y + 44); ctx.lineTo(p.x + 22, p.y + 44); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.translate(s.position.x, s.position.y); ctx.rotate(s.angle);
      ctx.fillStyle = this.palette.orangeAccent; ctx.fillRect(-p.len / 2, -this.config.terrain.seesaw.height / 2, p.len, this.config.terrain.seesaw.height);
      ctx.strokeRect(-p.len / 2, -this.config.terrain.seesaw.height / 2, p.len, this.config.terrain.seesaw.height);
      ctx.fillStyle = this.palette.line; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // 2) Multi-plank Rope Suspension Bridges
    if (world.ropeBridgePlanks.length) {
      ctx.save();
      ctx.strokeStyle = this.palette.woodGrain; ctx.lineWidth = 3;
      ctx.beginPath();
      world.ropeBridgePlanks.forEach((pl, i) => {
        i === 0 ? ctx.moveTo(pl.position.x, pl.position.y) : ctx.lineTo(pl.position.x, pl.position.y);
      });
      ctx.stroke();
      for (const pl of world.ropeBridgePlanks) {
        ctx.save(); ctx.translate(pl.position.x, pl.position.y); ctx.rotate(pl.angle);
        ctx.fillStyle = this.palette.darkWood; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2;
        ctx.fillRect(-pl.plankW / 2, -this.config.terrain.rope.height / 2, pl.plankW, this.config.terrain.rope.height);
        ctx.strokeRect(-pl.plankW / 2, -this.config.terrain.rope.height / 2, pl.plankW, this.config.terrain.rope.height);
        ctx.restore();
      }
      ctx.restore();
    }
  }
  _drawTethers(ctx, world) {
    for (const t of world.tethers) {
      if (t.broken) continue;
      ctx.save();
      ctx.strokeStyle = this.stressColor(t.stress);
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
    if (world.phase === 'running') ctx.globalAlpha = this.scene.com.runningAlpha;
    ctx.translate(com.x, com.y);
    ctx.strokeStyle = this.palette.danger; ctx.lineWidth = this.scene.com.lineWidth;
    ctx.beginPath(); ctx.arc(0, 0, this.scene.com.radius, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-this.scene.com.arm, 0); ctx.lineTo(this.scene.com.arm, 0); ctx.moveTo(0, -this.scene.com.arm); ctx.lineTo(0, this.scene.com.arm); ctx.stroke();
    ctx.fillStyle = this.palette.danger; ctx.beginPath(); ctx.arc(0, 0, this.scene.com.centerRadius, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  _drawChargeIndicator(ctx, world) {
    const rebound = world.springRebound > 0;
    if (world.springCharge <= 0 && !rebound) return;
    const center = world.vehicleCenter();
    const x = Math.max(center.x, ...world.partBodies.map(b => b.bounds.max.x)) + this.scene.charge.gapX;
    const y = center.y + this.scene.charge.offsetY;
    const width = this.scene.charge.width, height = this.scene.charge.height;
    const charge = rebound ? 1 : Math.max(0, Math.min(1, world.springCharge));
    ctx.save();
    ctx.fillStyle = this.theme.ink; ctx.strokeStyle = this.palette.paper; ctx.lineWidth = this.scene.charge.border;
    ctx.beginPath(); ctx.roundRect(x, y, width, height, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = this.palette.info;
    if (rebound) ctx.fillStyle = this.palette.success;
    else if (charge >= this.scene.charge.highAt) ctx.fillStyle = this.palette.accent;
    if (charge > 0) {
      ctx.beginPath(); ctx.roundRect(x + this.scene.charge.inset, y + this.scene.charge.inset, (width - this.scene.charge.inset * 2) * charge, height - this.scene.charge.inset * 2, 3); ctx.fill();
    }
    ctx.font = '800 ' + this.scene.charge.labelSize + 'px ' + this.theme.font; ctx.textAlign = 'left';
    ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 3;
    const label = rebound ? '回弹' : '蓄力 ' + Math.round(charge * 100) + '%';
    ctx.strokeText(label, x, y - this.scene.charge.labelGap);
    ctx.fillStyle = this.palette.paper; ctx.fillText(label, x, y - this.scene.charge.labelGap);
    ctx.restore();
  }
  _drawFinishArch(ctx, world) {
    const fx = world.track.finishX, fy = world.groundY(fx);
    ctx.save();
    ctx.fillStyle = this.palette.rubber; ctx.fillRect(fx - 8, fy - 240, 14, 240);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? this.palette.paper : this.palette.ink;
      ctx.fillRect(fx - 46 + i * 16, fy - 242, 16, 16);
      ctx.fillStyle = i % 2 === 1 ? this.palette.paper : this.palette.ink;
      ctx.fillRect(fx - 46 + i * 16, fy - 226, 16, 16);
    }
    ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 3; ctx.strokeRect(fx - 46, fy - 242, 96, 32);
    ctx.restore();
  }
  _drawBridges(ctx, world, viewL, viewR) {
    for (const b of world.bridgeBodies) {
      if (b.position.x + b.meta.w < viewL || b.position.x - b.meta.w > viewR) continue;
      const { x, y } = b.position;
      const w = b.meta.w, h = this.config.terrain.bridge.height;
      ctx.save();
      ctx.fillStyle = this.palette.steel;
      ctx.fillRect(x - w / 2 + 8, y + h / 2, 12, b.meta.groundY - (y + h / 2));
      ctx.fillRect(x + w / 2 - 20, y + h / 2, 12, b.meta.groundY - (y + h / 2));
      ctx.fillStyle = this.palette.accent; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 3;
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = this.theme.ink;
      for (let sx = -w / 2 + 10; sx < w / 2 - 14; sx += 28) ctx.fillRect(x + sx, y - h / 2 + 3, 12, h - 6);
      ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.fillStyle = this.palette.paper; ctx.font = `900 13px ${this.theme.font}`; ctx.textAlign = 'center';
      ctx.fillText('限高 / LOW', x, y - h / 2 - 8);
      ctx.restore();
    }
  }
  _drawCrates(ctx, world) {
    for (const c of world.crateBodies) {
      ctx.save(); ctx.translate(c.position.x, c.position.y); ctx.rotate(c.angle);
      ctx.fillStyle = c.smashed ? this.palette.wood : this.palette.darkWood; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.5;
      ctx.fillRect(-this.config.terrain.crate.size / 2, -this.config.terrain.crate.size / 2, this.config.terrain.crate.size, this.config.terrain.crate.size); ctx.strokeRect(-this.config.terrain.crate.size / 2, -this.config.terrain.crate.size / 2, this.config.terrain.crate.size, this.config.terrain.crate.size);
      ctx.strokeStyle = this.palette.paleGold; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, -16); ctx.lineTo(16, 16); ctx.moveTo(16, -16); ctx.lineTo(-16, 16); ctx.stroke();
      ctx.restore();
    }
  }
  _drawBuildGrid(ctx, world, uiState) {
    const hoverCell = uiState.hoverWorld ? world.worldToCell(uiState.hoverWorld.x, uiState.hoverWorld.y) : null;
    ctx.save();
    for (let c = 0; c < this.config.grid.cols; c++) {
      for (let r = 0; r < this.config.grid.rows; r++) {
        const pos = world.cellWorldPos(c, r);
        const isHover = hoverCell && hoverCell.c === c && hoverCell.r === r;
        ctx.fillStyle = isHover ? this.palette.gridHover : this.palette.gridFill;
        ctx.strokeStyle = isHover ? this.palette.accent : this.palette.gridOutline;
        ctx.lineWidth = isHover ? 2.5 : 1.2;
        ctx.beginPath();
        ctx.roundRect(pos.x - this.config.grid.cell / 2 + 2, pos.y - this.config.grid.cell / 2 + 2, this.config.grid.cell - 4, this.config.grid.cell - 4, 6);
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
      ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 5.4; ctx.stroke();
      ctx.strokeStyle = this.stressColor(w.stress || 0); ctx.lineWidth = 2.6; ctx.stroke();
      ctx.restore();
    }

    // 1.5) Draw structural weld stress dots & hinge pins between connected parts
    for (const wl of world.weldLinks) {
      if (wl.broken) continue;
      const mx = (wl.a.position.x + wl.b.position.x) * 0.5;
      const my = (wl.a.position.y + wl.b.position.y) * 0.5;
      ctx.save();
      ctx.fillStyle = wl.isHinge ? this.palette.purple : this.stressColor(wl.stress || 0);
      ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(mx, my, wl.isHinge ? 6.5 : 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // 2) Draw structural parts (wood, iron, engines, gas rockets)
    const half = (this.config.grid.cell - this.config.vehicle.bodyInset) * 0.5;
    for (const b of world.partBodies) {
      const m = b.partMeta;
      ctx.save();
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);
      if (m.kind === 'frame') {
        ctx.fillStyle = m.color; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(-half, -half, half * 2, half * 2, 4); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = m.materialId === 'rubber' ? m.trim : m.materialId === 'stone' ? this.palette.steel : this.palette.woodGrain; ctx.lineWidth = 2.5;
        if (m.materialId !== 'iron') {
          ctx.beginPath(); ctx.moveTo(-half + 5, -half + 5); ctx.lineTo(half - 5, half - 5);
          if (m.materialId === 'stone') { ctx.lineTo(2, -half + 8); ctx.moveTo(-5, 0); ctx.lineTo(-half + 3, 8); }
          if (m.materialId === 'rubber') { ctx.moveTo(-half + 6, half - 5); ctx.lineTo(half - 6, -half + 5); }
          ctx.stroke();
        }
        ctx.fillStyle = m.trim;
        for (const sx of [-half + 6, half - 6]) for (const sy of [-half + 6, half - 6]) {
          ctx.beginPath(); ctx.arc(sx, sy, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      } else if (m.kind === 'hinge') {
        ctx.fillStyle = m.color; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.roundRect(-half + 3, -half + 3, half * 2 - 6, half * 2 - 6, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = this.palette.paper; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (m.kind === 'engine') {
        const vibe = world.phase === 'running' ? Math.sin(world.time * this.scene.engineVibration.speed) * this.scene.engineVibration.amplitude : 0;
        ctx.translate(0, vibe);
        ctx.fillStyle = m.color; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.roundRect(-half, -half, half * 2, half * 2, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = this.palette.rubber; ctx.fillRect(-12, -12, 24, 14);
        ctx.fillStyle = m.trim; ctx.font = `900 10px ${this.theme.font}`; ctx.textAlign = 'center';
        ctx.fillText('V8', 0, 12);
      } else if (m.kind === 'rocket') {
        ctx.rotate(b.mountAngle);
        // Exhaust flame when firing!
        if (world.rocketFiring && b.fuel > 0) {
          const flare = this.scene.rocketFlame.base + Math.sin(world.time * this.scene.rocketFlame.speed) * this.scene.rocketFlame.amplitude;
          ctx.fillStyle = this.palette.flame;
          ctx.beginPath(); ctx.moveTo(-half, -9); ctx.lineTo(-half - flare - 14, 0); ctx.lineTo(-half, 9); ctx.closePath(); ctx.fill();
          ctx.fillStyle = this.palette.paleAccent;
          ctx.beginPath(); ctx.moveTo(-half, -5); ctx.lineTo(-half - flare, 0); ctx.lineTo(-half, 5); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = m.color; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.roundRect(-half, -half + 3, half * 2, half * 2 - 6, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = this.palette.paleAccent; ctx.fillRect(-half + 6, -4, (half * 2 - 12) * (b.fuel / m.fuel), 8);
        ctx.fillStyle = this.theme.ink; ctx.font = `900 9px ${this.theme.font}`; ctx.textAlign = 'center';
        ctx.fillText('▶▶', 0, 3);
      } else if (m.kind === 'balloon') {
        ctx.fillStyle = m.color; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, m.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = m.trim; ctx.beginPath(); ctx.ellipse(-5, -6, 4, 7, 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, m.radius); ctx.lineTo(0, half + 2); ctx.stroke();
      }
      ctx.restore();
    }

    // 3) Draw rotating spoked rubber wheels
    for (const w of world.wheelEntries) {
      const r = w.part.wheelR;
      ctx.save();
      ctx.translate(w.wheel.position.x, w.wheel.position.y);
      ctx.rotate(w.wheel.angle);
      ctx.fillStyle = w.part.tireId === 'wood' ? w.part.color : w.part.tireId === 'stone' ? this.palette.steel : this.palette.rubber;
      ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (w.part.tireId === 'spiked') {
        ctx.strokeStyle = w.part.trim; ctx.lineWidth = 3;
        for (let i = 0; i < 12; i++) { const angle = i * Math.PI / 6;
          ctx.beginPath(); ctx.moveTo(Math.cos(angle) * (r - 5), Math.sin(angle) * (r - 5)); ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r); ctx.stroke(); }
      }
      ctx.fillStyle = w.part.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-r + 6, 0); ctx.lineTo(r - 6, 0); ctx.moveTo(0, -r + 6); ctx.lineTo(0, r - 6); ctx.stroke();
      ctx.fillStyle = this.theme.ink; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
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
        ctx.strokeStyle = this.theme.ink;
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Crisp Tetris inner highlight bevel
        ctx.save();
        ctx.translate(p.position.x, p.position.y);
        ctx.rotate(b.angle);
        const h = this.config.tetroCell * 0.5 - 3.5;
        ctx.fillStyle = m.light || this.palette.bevel;
        ctx.fillRect(-h, -h, h * 2, 3.5);
        ctx.fillRect(-h, -h, 3.5, h * 2);
        ctx.restore();
      }
      ctx.restore();
    }
  }
  _drawGhostBlock(ctx, placement, time) {
    const { body, valid } = placement;
    ctx.save();
    ctx.globalAlpha = this.scene.ghost.alpha * (valid ? 1 : 0.65 + 0.35 * Math.abs(Math.sin(time * this.scene.ghost.blinkSpeed)));
    ctx.fillStyle = valid ? body.cargoMeta.color : this.scene.ghost.invalid;
    ctx.strokeStyle = valid ? this.scene.ghost.valid : this.scene.ghost.invalidOutline;
    ctx.lineWidth = this.scene.ghost.lineWidth;
    ctx.setLineDash(this.scene.ghost.dash);
    for (const part of body.parts.slice(1)) {
      ctx.beginPath();
      part.vertices.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
