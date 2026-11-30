// Heights grow downwards in Canvas. A positive grade means the track climbs.
export function trackProfile(slopes = [], ramps = [], terrain = []) {
  const segments = slopes.map(({ x, len, grade }) => ({ x, len, grade, edge: Math.min(128, len / 3) }));
  const humps = ramps.map(({ x, amp }) => ({ start: x - 130, span: 260, height: amp ?? 23 }));
  const features = terrain.map(feature => ({ ...feature, angle: 0, angularSpeed: 0 }));
  const gaps = features.filter(feature => feature.kind === 'gap');
  const seesaws = features.filter(feature => feature.kind === 'seesaw');
  const seesawAt = x => seesaws.find(feature => x >= feature.x && x <= feature.x + feature.len);
  for (const feature of features) {
    if (feature.kind === 'rock' || feature.kind === 'counter') {
      humps.push({ start: feature.x, span: feature.len, height: feature.height });
    } else if (feature.kind === 'wash') {
      for (let i = 0; i < feature.count; i++) {
        humps.push({ start: feature.x + i * feature.spacing, span: feature.width, height: feature.height });
      }
    }
  }

  function yAt(x) {
    let y = 0;
    for (const slope of segments) {
      const { len, edge, grade } = slope;
      const t = Math.max(0, Math.min(len, x - slope.x));
      const left = len - t;
      const rise = t < edge ? t * t / (2 * edge)
        : left < edge ? len - edge - left * left / (2 * edge) : t - edge / 2;
      y -= grade * rise;
    }
    for (const ramp of humps) {
      const t = (x - ramp.start) / ramp.span;
      if (t > 0 && t < 1) y -= ramp.height * Math.sin(Math.PI * t) ** 2;
    }
    return y;
  }

  function gradeAt(x) {
    let grade = 0;
    for (const slope of segments) {
      const t = x - slope.x;
      const blend = Math.max(0, Math.min(1, t / slope.edge, (slope.len - t) / slope.edge));
      grade += slope.grade * blend;
    }
    for (const ramp of humps) {
      const t = (x - ramp.start) / ramp.span;
      if (t > 0 && t < 1) grade += ramp.height * Math.PI / ramp.span * Math.sin(2 * Math.PI * t);
    }
    const bridge = seesawAt(x);
    if (bridge) grade -= Math.sin(bridge.angle);
    return Math.max(-0.28, Math.min(0.28, grade));
  }

  function railAt(x) {
    if (gaps.some(gap => x > gap.x && x < gap.x + gap.len)) return null;
    const bridge = seesawAt(x);
    return yAt(x) + (bridge ? Math.sin(bridge.angle) * (x - bridge.x - bridge.len / 2) : 0);
  }

  function advance(dt, wheels) {
    for (const bridge of seesaws) {
      const pivot = bridge.x + bridge.len / 2;
      let torque = 0;
      for (const wheel of wheels) {
        if (wheel.contact && wheel.x >= bridge.x && wheel.x <= bridge.x + bridge.len) {
          torque += (wheel.x - pivot) * wheel.force / 13500;
        }
      }
      bridge.angularSpeed += (torque - bridge.angle * 19 - bridge.angularSpeed * 4) * dt;
      bridge.angle = Math.max(-0.21, Math.min(0.21, bridge.angle + bridge.angularSpeed * dt));
      if (Math.abs(bridge.angle) === 0.21 && bridge.angle * bridge.angularSpeed > 0) bridge.angularSpeed = 0;
    }
  }

  return { yAt, gradeAt, railAt, advance, features };
}
