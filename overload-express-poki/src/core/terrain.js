import { TERRAIN_PROFILE } from '../config/terrain.js';
// Heights grow downwards in Canvas. A positive grade means the track climbs.
export function trackProfile(slopes = [], ramps = [], terrain = []) {
  const segments = slopes.map(({ x, len, grade }) => ({ x, len, grade, edge: Math.min(TERRAIN_PROFILE.slopeEdge, len / 3) }));
  const humps = [];
  const features = terrain.map(feature => ({ ...feature, angle: 0, angularSpeed: 0 }));
  const crates = features.filter(feature => feature.kind === 'crate');
  const gaps = features.filter(feature => feature.kind === 'gap');
  const seesaws = features.filter(feature => feature.kind === 'seesaw');
  const seesawAt = x => seesaws.find(feature => x >= feature.x && x <= feature.x + feature.len);
  // A distinct lip launches the coach. A longer descending face catches the wheels farther down the arc.
  const lips = ramps.map(({ x, amp = TERRAIN_PROFILE.lip.defaultHeight }) => ({
    x, height: amp * TERRAIN_PROFILE.lip.heightScale, approach: Math.max(TERRAIN_PROFILE.lip.approachMin, amp * TERRAIN_PROFILE.lip.approachScale / TERRAIN_PROFILE.lip.approachGrade), exit: Math.max(TERRAIN_PROFILE.lip.exitMin, amp * TERRAIN_PROFILE.lip.exitScale), drop: amp * TERRAIN_PROFILE.lip.dropScale,
  }));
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
    for (const gap of gaps) {
      if (!gap.drop) continue;
      const u = Math.max(0, Math.min(1, (x - gap.x) / gap.len));
      y += gap.drop * u * u * (3 - 2 * u);
    }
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
    for (const lip of lips) {
      const t = (x - lip.x + lip.approach) / lip.approach;
      const u = (x - lip.x) / lip.exit;
      if (t > 0 && t <= 1) y -= lip.height * t * t;
      else if (u > 0 && u < 1) y += -lip.height * (1 - u) ** 5 + 16 * lip.drop * (u * (1 - u)) ** 2;
    }
    return y;
  }

  function gradeAt(x) {
    let grade = 0;
    for (const gap of gaps) {
      const u = (x - gap.x) / gap.len;
      if (gap.drop && u > 0 && u < 1) grade -= gap.drop * 6 * u * (1 - u) / gap.len;
    }
    for (const slope of segments) {
      const t = x - slope.x;
      const blend = Math.max(0, Math.min(1, t / slope.edge, (slope.len - t) / slope.edge));
      grade += slope.grade * blend;
    }
    for (const ramp of humps) {
      const t = (x - ramp.start) / ramp.span;
      if (t > 0 && t < 1) grade += ramp.height * Math.PI / ramp.span * Math.sin(2 * Math.PI * t);
    }
    for (const lip of lips) {
      const t = (x - lip.x + lip.approach) / lip.approach;
      const u = (x - lip.x) / lip.exit;
      if (t > 0 && t <= 1) grade += 2 * lip.height * t / lip.approach;
      else if (u > 0 && u < 1) grade -= (5 * lip.height * (1 - u) ** 4 + 32 * lip.drop * u * (1 - u) * (1 - 2 * u)) / lip.exit;
    }
    const bridge = seesawAt(x);
    if (bridge) grade -= Math.sin(bridge.angle);
    return grade;
  }

  function railAt(x) {
    if (gaps.some(gap => x > gap.x && x < gap.x + gap.len)) return null;
    const bridge = seesawAt(x);
    let y = yAt(x) + (bridge ? Math.sin(bridge.angle) * (x - bridge.x - bridge.len / 2) : 0);
    for (const crate of crates) {
      const t = (x - crate.x) / crate.len + 0.5;
      if (!crate.cleared && t > 0 && t < 1) y -= crate.height * Math.sin(Math.PI * t) ** 2;
    }
    return y;
  }

  function contactGradeAt(x) {
    let grade = gradeAt(x);
    for (const crate of crates) {
      const span = crate.len;
      const t = (x - crate.x) / span + 0.5;
      if (!crate.cleared && t > 0 && t < 1) grade += crate.height * Math.PI / span * Math.sin(2 * Math.PI * t);
    }
    return grade;
  }

  function advance(dt, wheels) {
    for (const bridge of seesaws) {
      const pivot = bridge.x + bridge.len / 2;
      let torque = 0;
      for (const wheel of wheels) {
        if (wheel.contact && wheel.x >= bridge.x && wheel.x <= bridge.x + bridge.len) {
          torque += (wheel.x - pivot) * wheel.force / TERRAIN_PROFILE.seesaw.inertia;
        }
      }
      bridge.angularSpeed += (torque - bridge.angle * TERRAIN_PROFILE.seesaw.spring - bridge.angularSpeed * TERRAIN_PROFILE.seesaw.damping) * dt;
      bridge.angle = Math.max(-TERRAIN_PROFILE.seesaw.maxAngle, Math.min(TERRAIN_PROFILE.seesaw.maxAngle, bridge.angle + bridge.angularSpeed * dt));
      if (Math.abs(bridge.angle) === TERRAIN_PROFILE.seesaw.maxAngle && bridge.angle * bridge.angularSpeed > 0) bridge.angularSpeed = 0;
    }
  }

  function velocityAt(x) {
    const bridge = seesawAt(x);
    return bridge ? Math.cos(bridge.angle) * bridge.angularSpeed * (x - bridge.x - bridge.len / 2) : 0;
  }

  return { yAt, gradeAt, railAt, contactGradeAt, velocityAt, advance, features };
}
