import { keyLabel, commandKey } from '../core/key_bindings.js';
export class HudRenderer {
  constructor(config) {
    this.config = config; this.settings = config.view.hud; this.theme = config.view.theme;
    this.palette = this.theme.colors; this.hitboxes = [];
  }
  _drawMiniTetro(ctx, meta, cx, cy, sz = this.settings.iconSize) {
    if (!meta) return;
    ctx.save();
    for (const [gx, gy] of meta.cells) {
      const x = cx + gx * sz - sz * 0.5;
      const y = cy + gy * sz - sz * 0.5;
      ctx.fillStyle = meta.color;
      ctx.fillRect(x, y, sz - 1, sz - 1);
      ctx.strokeStyle = this.theme.ink;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x, y, sz - 1, sz - 1);
    }
    ctx.restore();
  }
  _btn(ctx, id, x, y, w, h, label, fill = this.palette.paper, textCol = this.theme.ink, active = false) {
    ctx.save();
    ctx.fillStyle = this.theme.ink; ctx.beginPath(); ctx.roundRect(x, y + this.settings.button.shadowY, w, h, this.settings.button.radius); ctx.fill();
    ctx.fillStyle = fill; ctx.strokeStyle = active ? this.palette.orangeAccent : this.theme.ink; ctx.lineWidth = active ? this.settings.button.activeWidth : this.settings.button.borderWidth;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, this.settings.button.radius); ctx.fill(); ctx.stroke();
    ctx.fillStyle = textCol; ctx.font = `900 ${this.settings.button.labelSize}px ${this.theme.font}`; ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + this.settings.button.labelOffsetY);
    ctx.restore();
    this.hitboxes.push({ id, x, y, w, h });
  }
  render(ctx, W, H, world, uiState) {
    this.hitboxes.length = 0;
    const top = this.settings.top, progress = this.settings.progress, dock = this.settings.dock;
    const center = world.vehicleCenter();
    const aboard = world.aboardBlocks().length;
    const quota = world.track.minQuota || this.config.rules.quotaFallback;
    const prog = Math.round(Math.max(0, Math.min(100, (center.x / world.track.finishX) * 100)));

    // Minimal 1-row top HUD: Cargo Quota + Track + Progress + Retry
    const quotaOk = aboard >= quota;
    this._btn(ctx, 'noop', top.x, top.y, top.quotaWidth, top.height, `方块 ${aboard} / 保底 ${quota}`, quotaOk ? this.palette.successSurface : this.palette.warningSurface, quotaOk ? this.palette.successDark : this.theme.ink);
    this._btn(ctx, 'next_track', top.trackX, top.y, top.trackWidth, top.height, world.track.name, this.palette.infoSurface, this.theme.ink);

    const barW = Math.min(progress.maxWidth, W - progress.reservedWidth);
    if (barW > progress.minWidth) {
      const bx = W - barW - progress.right;
      ctx.save();
      ctx.fillStyle = this.palette.road; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(bx, progress.y, barW, progress.height, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = this.palette.accent;
      ctx.beginPath(); ctx.roundRect(bx + progress.inset, progress.fillY, Math.max(progress.minFill, (barW - progress.inset * 2) * prog / 100), progress.fillHeight, 5); ctx.fill();
      ctx.restore();
    }
    this._btn(ctx, 'retry', W - top.retryRight, top.y, top.retryWidth, top.height, '↻ 重来', this.palette.dangerSurface, this.palette.dangerDark);

    if (world.phase === 'building') {
      const dockY = H - dock.bottom;
      const inBuild = uiState.tab === 'build' && world.track.allowBuild;

      if (inBuild) {
        const items = world.track.unlockedParts;
        const bw = dock.partWidth, gap = dock.gap;
        const totalW = dock.buildBackWidth + gap + items.length * (bw + gap) + dock.buildTailWidth;
        let curX = Math.max(dock.buildMinX, (W - totalW) / 2);
        this._btn(ctx, 'tab_cargo', curX, dockY, dock.buildBackWidth, dock.height, '← 放方块', this.palette.info, this.theme.ink);
        curX += dock.buildBackWidth + gap;
        items.forEach((id) => {
          const meta = this.config.parts[id];
          this._btn(ctx, 'part_' + id, curX, dockY, bw, dock.height, meta.name, meta.color, this.theme.ink, uiState.selectedPart === id);
          curX += bw + gap;
        });
        this._btn(ctx, 'depart', curX + 4, dockY, dock.buildDepartWidth, dock.height, '▶ 发车', this.palette.drive, this.palette.paper);

        ctx.save();
        ctx.fillStyle = this.palette.tipSurface;
        ctx.beginPath(); ctx.roundRect(W / 2 - 135, 66, 270, 26, 13); ctx.fill();
        ctx.fillStyle = this.palette.paper; ctx.font = `700 12px ${this.theme.font}`; ctx.textAlign = 'center';
        ctx.fillText('左键装零件 · 右键拆零件', W / 2, 83);
        ctx.restore();
      } else {
        // Minimal Tetris Dock: [改车?] [暂存(C)] [当前块] [↻ 旋转] [🪢 绑绳(2)] [清空] [▶ 发车]
        const gap = dock.gap;
        const modeW = world.track.allowBuild ? dock.modeWidth + gap : 0;
        const totalW = modeW + dock.holdWidth + gap + dock.currentWidth + gap + dock.rotateWidth + gap + dock.tetherWidth + gap + dock.clearWidth + gap + dock.departWidth;
        let curX = Math.max(dock.minX, (W - totalW) / 2);

        if (world.track.allowBuild) {
          this._btn(ctx, 'tab_build', curX, dockY, dock.modeWidth, dock.height, '🔧 改车', this.palette.cream, this.theme.ink);
          curX += dock.modeWidth + gap;
        }

        // Hold slot (C)
        this._btn(ctx, 'hold_block', curX, dockY, dock.holdWidth, dock.height, '', this.palette.holdSurface, this.theme.ink, Boolean(world.holdBlock));
        if (world.holdBlock) this._drawMiniTetro(ctx, this.config.blocks[world.holdBlock], curX + dock.holdWidth / 2, dockY + 25, this.settings.iconSize);
        ctx.fillStyle = this.palette.holdText; ctx.font = `800 10px ${this.theme.font}`; ctx.textAlign = 'center';
        ctx.fillText('暂存 [' + keyLabel(commandKey(this.config.controls, 'hold')) + ']', curX + dock.holdWidth / 2, dockY + 52);
        curX += dock.holdWidth + gap;

        // Current block card
        const curId = world.currentBlockId();
        this._btn(ctx, 'rotate_block', curX, dockY, dock.currentWidth, dock.height, curId ? '' : '发完啦', this.palette.paper, this.theme.ink, Boolean(curId));
        if (curId) {
          this._drawMiniTetro(ctx, this.config.blocks[curId], curX + dock.currentWidth / 2, dockY + 25, this.settings.currentIconSize);
          ctx.fillStyle = this.theme.ink; ctx.font = `800 10px ${this.theme.font}`; ctx.textAlign = 'center';
          ctx.fillText('当前', curX + dock.currentWidth / 2, dockY + 52);
        }
        curX += dock.currentWidth + gap;

        this._btn(ctx, 'rotate_block', curX, dockY, dock.rotateWidth, dock.height, '↻ 旋转', this.palette.infoSurface, this.palette.infoText);
        curX += dock.rotateWidth + gap;

        const left = world.tethersLeft();
        this._btn(ctx, 'tie_tether', curX, dockY, dock.tetherWidth, dock.height, `🪢 绑绳(${left})`, left > 0 ? this.palette.tetherSurface : this.palette.line, left > 0 ? this.palette.tetherText : this.palette.disabled);
        curX += dock.tetherWidth + gap;

        this._btn(ctx, 'clear_cargo', curX, dockY, dock.clearWidth, dock.height, '清空', this.palette.dangerSurface, this.palette.dangerDark);
        curX += dock.clearWidth + gap;

        const ready = world.cargoBodies.length >= quota;
        const pulse = ready ? Math.sin(world.time * dock.pulseSpeed) * dock.pulseAmplitude : 0;
        this._btn(ctx, 'depart', curX, dockY - pulse, dock.departWidth, dock.height + pulse * 2,
          ready ? '▶ 发车 [' + keyLabel(commandKey(this.config.controls, 'departOrRetry')) + ']' : `装够${quota}块发车`,
          ready ? this.palette.drive : this.palette.disabled, this.palette.paper);
      }
    } else if (world.phase === 'running') {
      const fuel = world.rocketFuelRatio();
      ctx.save();
      ctx.fillStyle = this.palette.tipSurface;
      ctx.beginPath(); ctx.roundRect(W / 2 - this.settings.drivingTip.width / 2, H - this.settings.drivingTip.bottom, this.settings.drivingTip.width, this.settings.drivingTip.height, 14); ctx.fill();
      ctx.fillStyle = this.palette.paleAccent; ctx.font = `800 13px ${this.theme.font}`; ctx.textAlign = 'center';
      const rocketTip = fuel > 0 ? ' · ' + keyLabel(this.config.controls.rocket[0]) + ' 火箭' : '';
      ctx.fillText(`${keyLabel(this.config.controls.drive[0])} 油门 · ${keyLabel(this.config.controls.brake[0])} 刹车 · 按住${keyLabel(this.config.controls.charge[0])} 蓄力弹簧跳${rocketTip}`, W / 2, H - this.settings.drivingTip.textBottom);
      ctx.restore();
    } else if (world.phase === 'crashed' || world.phase === 'arrived') {
      const win = world.phase === 'arrived' && world.stars > 0;
      const mw = this.settings.result.width, mh = this.settings.result.height, mx = (W - mw) / 2, my = (H - mh) / 2;
      ctx.save();
      ctx.fillStyle = this.palette.scrim; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = this.palette.warningSurface; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 18); ctx.fill(); ctx.stroke();
      ctx.fillStyle = win ? this.palette.win : this.palette.loss;
      ctx.beginPath(); ctx.roundRect(mx + 2, my + 2, mw - 4, 52, [15, 15, 0, 0]); ctx.fill();
      ctx.fillStyle = this.palette.paper; ctx.font = `900 24px ${this.theme.font}`; ctx.textAlign = 'center';
      const title = world.flyingFinish ? '残骸绝杀冲线!!' : win ? '送达成功!' : (world.phase === 'arrived' ? '货掉太多啦!' : '翻车散架啦!');
      ctx.fillText(title, W / 2, my + 36);

      // Stars row
      ctx.font = `900 32px ${this.theme.font}`;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < world.stars ? this.palette.accent : this.palette.emptyStar;
        ctx.fillText('★', W / 2 + (i - 1) * 44, my + 92);
      }

      ctx.fillStyle = this.theme.ink; ctx.font = `900 16px ${this.theme.font}`;
      const sub = world.phase === 'arrived'
        ? `送达 ${world.deliveredCount} / 保底 ${quota} 块${world.deliveredCount > quota ? '（超载三星！）' : ''}`
        : `跑到 ${prog}% · 甩飞 ${world.maxFlingMeters} 米`;
      ctx.fillText(sub, W / 2, my + 126);
      ctx.restore();
      this._btn(ctx, 'retry', mx + 22, my + this.settings.result.buttonY, this.settings.result.buttonWidth, this.settings.result.buttonHeight, '↻ 重来 [' + keyLabel(commandKey(this.config.controls, 'departOrRetry')) + ']', this.palette.accent, this.theme.ink);
      this._btn(ctx, 'next_track', mx + 208, my + this.settings.result.buttonY, this.settings.result.buttonWidth, this.settings.result.buttonHeight, '▶ 下一关', this.palette.drive, this.palette.paper);
    }
  }
}
