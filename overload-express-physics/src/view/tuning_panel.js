export class TuningPanel {
  constructor(config) { this.config = config; this.settings = config.view.hud.tuningPanel; this.theme = config.view.theme; }
  render(ctx, W, H, world, ui, hitboxes, button) {
    const settings = this.settings, palette = this.theme.colors;
    const columns = H < settings.compactHeight ? 2 : 1;
    const width = Math.min(columns === 2 ? settings.compactWidth : settings.width, W - settings.margin * 2);
    const header = columns === 2 ? settings.compactHeader : settings.header;
    const height = header + Math.ceil(this.config.tuning.order.length / columns) * settings.rowHeight + settings.footer;
    const x = columns === 2 ? (W - width) / 2 : W - width - settings.margin;
    const y = columns === 2 ? Math.max(settings.minTop, (H - height) / 2) : settings.top;
    const gap = settings.columnGap, cellWidth = (width - settings.padding * 2 - gap * (columns - 1)) / columns;
    hitboxes.push({ id: 'noop', x: 0, y: 0, w: W, h: H });
    ctx.save();
    ctx.fillStyle = settings.scrim; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = palette.paper; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x, y, width, height, 18); ctx.fill(); ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = this.theme.ink; ctx.font = '900 20px ' + this.theme.font;
    ctx.fillText('物理调校', x + settings.padding, y + 32);
    ctx.font = '600 11px ' + this.theme.font; ctx.fillStyle = palette.steel;
    ctx.fillText('拖动即生效 · 未调项目保留材质值', x + settings.padding, y + 54);
    const metrics = world.vehicleMetrics();
    ctx.fillText('总质量 ' + metrics.mass.toFixed(2) + '  ·  起步推重比 ' + metrics.thrustWeightRatio.toFixed(2), x + settings.padding, y + 72);
    button('close_tuning', x + width - 58, y + 10, 44, 44, '×', palette.infoSurface);
    this.config.tuning.order.forEach((key, index) => {
      const parameter = this.config.tuning.parameters[key];
      const cx = x + settings.padding + (index % columns) * (cellWidth + gap);
      const cy = y + header + Math.floor(index / columns) * settings.rowHeight;
      const materials = world.tuningValues(key), tuning = world.vehicleTuning;
      const value = tuning.controlValue(key, materials);
      const format = number => number.toFixed(parameter.digits) + parameter.unit;
      let label = format(value);
      if (parameter.material && !tuning.isOverridden(key)) {
        const min = materials.length ? Math.min(...materials) : parameter.default, max = materials.length ? Math.max(...materials) : parameter.default;
        label = '材质 ' + format(min) + (Math.abs(max - min) > 1e-9 ? '–' + format(max) : '');
      }
      ctx.fillStyle = this.theme.ink; ctx.font = '800 12px ' + this.theme.font; ctx.textAlign = 'left';
      ctx.fillText(parameter.label, cx, cy + 12);
      ctx.textAlign = 'right'; ctx.fillStyle = tuning.isOverridden(key) ? palette.infoText : palette.steel;
      ctx.fillText(label, cx + cellWidth, cy + 12);
      const trackX = cx + 8, trackW = cellWidth - 16, trackY = cy + 34;
      const fraction = Math.max(0, Math.min(1, (value - parameter.min) / (parameter.max - parameter.min)));
      ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.strokeStyle = palette.line; ctx.beginPath(); ctx.moveTo(trackX, trackY); ctx.lineTo(trackX + trackW, trackY); ctx.stroke();
      ctx.strokeStyle = palette.info; ctx.beginPath(); ctx.moveTo(trackX, trackY); ctx.lineTo(trackX + trackW * fraction, trackY); ctx.stroke();
      ctx.fillStyle = palette.paper; ctx.strokeStyle = this.theme.ink; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(trackX + trackW * fraction, trackY, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (ui.focusedTuning === key) {
        ctx.strokeStyle = palette.infoText; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(cx - 5, cy - 4, cellWidth + 10, settings.rowHeight, 8); ctx.stroke();
      }
      ctx.fillStyle = palette.steel; ctx.font = '600 10px ' + this.theme.font;
      ctx.textAlign = 'left'; ctx.fillText(format(parameter.min), cx, cy + 52);
      ctx.textAlign = 'right'; ctx.fillText(format(parameter.max), cx + cellWidth, cy + 52);
      hitboxes.push({ id: 'tune_' + key, kind: 'slider', key, x: cx - 4, y: cy + 14, w: cellWidth + 8, h: 44, trackX, trackW });
    });
    ctx.textAlign = 'left'; ctx.fillStyle = palette.steel; ctx.font = '600 10px ' + this.theme.font;
    const foot = y + height - settings.footer;
    ctx.fillText('Tab 切换 · 方向键微调 · Esc 关闭', x + settings.padding, foot + 18);
    ctx.restore();
    button('reset_tuning', x + width - 150, foot + 6, 130, 44, '恢复默认', palette.holdSurface);
  }
}
