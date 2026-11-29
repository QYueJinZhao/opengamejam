// Heights grow downwards in Canvas. A positive grade means the track climbs.
export function trackProfile(slopes = [], ramps = []) {
  const segments = slopes.map(({ x, len, grade }) => ({ x, len, grade, edge: Math.min(128, len / 3) }));
  const humps = ramps.map(({ x, amp }) => ({ start: x - 72, span: 260, height: amp ?? 24 }));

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
    return Math.max(-0.286, Math.min(0.286, grade));
  }

  return { yAt, gradeAt };
}
