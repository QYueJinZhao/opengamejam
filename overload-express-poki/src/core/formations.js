// Boarding guides describe footprints and desired heights without granting score.
const ROUTE_MECHANICS = [
  { icon: 'ice', title: ['ICE', '冰面'], role: 'fat', badge: ['ICE GRIP', '防滑'], on: level => level.icyRoof },
  { icon: 'arrowUp', title: ['HILLS', '陡坡'], role: 'fat', badge: ['ANCHOR', '压舱'], on: level => level.slopes?.some(slope => Math.abs(slope.grade) > 0.16) },
  { icon: 'train', title: ['EXPRESS', '会车'], role: 'fat', badge: ['SHIELD', '护航'], on: level => level.passingExpress },
  { icon: 'gap', title: ['GAP', '断口'], role: 'acrobat', badge: ['SPAN', '搭桥'], on: level => level.roofGap },
  { icon: 'hook', title: ['CABLES', '拉索'], role: 'acrobat', badge: ['TIE', '稳塔'], on: level => level.index === 6 && !level.isEndless },
  { icon: 'skywalk', title: ['SKYWALK', '天桥'], role: 'thin', badge: ['SKYWALK', '上桥'], on: level => level.tunnels?.some(tunnel => tunnel.walkableDeck) },
  { icon: 'crown', title: ['ROYAL', '皇室'], role: 'vip', badge: ['ROYAL', '皇室'], on: level => level.royalBonus },
];

export function stationMechanics(level) {
  return ROUTE_MECHANICS.filter(mechanic => mechanic.on(level));
}

export function counterForRole(mechanics, role) {
  return mechanics.find(mechanic => mechanic.role === role);
}

function routeFormation(hint, columns, ties = []) {
  const first = columns.map(([x, height, cap, base = 'thin', halfWidth]) => [x, height, base, cap, halfWidth]);
  const marks = first.map(([x, height, base, cap]) => [cap || base,
    cap ? 'crown' : base === 'acrobat' ? 'span' : base === 'fat' ? 'base' : 'tower', x, height]);
  return { hint, marks, recipe: { first, ties, fillHeight: 1 } };
}

const king = 'vip';
const span = 'acrobat';

export const FORMATION_GUIDES = {
  s1: routeFormation(['Tall middle stack reaches the mail.', '中间叠高接邮袋'], [[0, 5], [95, 5]]),
  s2: routeFormation(['Front stack jumps onto the yellow bridge.', '前塔听提示起跳上黄桥'], [[130, 6], [-130, 5]]),
  s3: routeFormation(['Put Sumo under both towers before the rough descent.', '双塔各用胖叔打底，稳住颠簸下坡'], [[128, 6, null, 'fat'], [-120, 6, null, 'fat']]),
  s4: routeFormation(['Seat a third Sumo across two bases on ice.', '两位胖叔并排打底，第三位坐中间'], [[-72, 6, null, 'fat', 29], [101, 6]]),
  s5: routeFormation(['Sumo steadies the front. Jump onto the yellow bridge.', '胖叔托稳前塔，跑酷仔跳上黄桥'], [[104, 5, null, 'fat'], [-115, 5], [0, 4]]),
  s6: routeFormation(['Tie the rear towers at two heights. Sumo steadies the front.', '后方双塔上下各接一根拉索，胖叔托前塔'],
    [[118, 5, null, 'fat'], [-122, 4], [-18, 4]], [[-71, 2], [-71, 3]]),
  s7: routeFormation(['Acrobat spans the gap. Stack in the middle.', '杂技娃先跨断口，再在中间叠高'], [[0, 5, null, span], [-112, 4, null, 'fat'], [121, 5]], [[-52, 3]]),
  s8: routeFormation(['Span the gap and tie the front stacks.', '先跨断口，再拉住前方两座塔'],
    [[0, 5, null, span], [94, 5], [-120, 5, null, 'fat']], [[53, 2]]),
  s9: routeFormation(['Acrobat opens the center. Sumo holds the icy climb.', '杂技娃搭中央桥，胖叔守冰坡'],
    [[0, 5, null, span], [-130, 5, null, 'fat'], [130, 5, null, 'fat']], [[-63, 2]]),
  s10: routeFormation(['Seat one King on two Sumos and the other on a high cable.', '一位国王坐双胖铁轿，另一位坐高空软轿'],
    [[105, 2, king, 'fat', 28], [22, 6, null, 'fat'], [-46, 3], [-138, 3]], [[-91, 3, true]]),
  s11: routeFormation(['Span the gap. Send Sprinters onto both yellow bridges.', '杂技娃跨车顶，跑酷仔跳两座黄桥'],
    [[0, 5, null, span], [131, 6, null, 'fat'], [-124, 6, king, 'fat']], [[-56, 3]]),
  s12: routeFormation(['Build a Sumo pyramid under the front King.', '前塔搭胖叔三角，双王分塔封顶'],
    [[104, 5, king, 'fat', 27], [-142, 5, king, 'fat'], [-47, 4], [24, 4]]),
  s13: routeFormation(['Sumo leads four stacks. Send Sprinters onto both bridges.', '胖叔车头打底，四塔分开，跑酷仔上两座黄桥'],
    [[138, 5, null, 'fat'], [48, 4], [-44, 4], [-135, 4]], [[0, 2], [0, 3]]),
  s14: routeFormation(['Put one King on the high cable. Keep the other at the rear.', '一位国王坐高空软轿，另一位封后塔'],
    [[-137, 5, king, 'fat'], [-46, 5], [57, 4], [145, 4]], [[102, 4, true]]),
  s15: routeFormation(['Sumo braces the royal towers. Acrobat ties the rear.', '胖叔三角抗冰，杂技娃拉住后塔，两王封顶'],
    [[110, 5, king, 'fat', 29], [-143, 5, king, 'fat'], [-40, 4], [45, 4]], [[-88, 2]]),
  s16: routeFormation(['King rides high. Sprinters run both bridge decks.', '国王坐高塔，跑酷仔跳两座黄桥'],
    [[132, 5, king, 'fat'], [-128, 5], [46, 5], [-38, 5]], [[-84, 2]]),
  s17: routeFormation(['Span the gap. Seat King on the rear tower.', '杂技娃跨断口，国王坐胖叔托住的后塔'],
    [[0, 5, null, span], [-130, 5, king, 'fat'], [141, 6], [77, 6]]),
  s18: routeFormation(['Tie the center, keep the Kings apart and duck under all three bridges.', '拉索稳中塔、双王分塔，三座桥都缩头'],
    [[-132, 5, king, 'fat'], [132, 5, king, 'fat'], [46, 5], [-38, 5]], [[6, 2], [6, 3], [6, 4]]),
};

export function cablePlacement(world, riders, [x, anchorLayer], roofY) {
  const sides = [null, null];
  for (const rider of riders) {
    if (rider.typeId === king || rider.geckoMode === 'tie' || world.passengerLayer(rider) !== anchorLayer) continue;
    const dx = rider.p1.x - x;
    const side = dx < 0 ? 0 : 1;
    if (!sides[side] || Math.abs(dx) < Math.abs(sides[side].p1.x - x)) sides[side] = rider;
  }
  const [left, right] = sides;
  return left && right ? { x: (left.p1.x + right.p1.x) / 2, y: (left.p1.y + right.p1.y) / 2 }
    : { x, y: roofY - 38 - (anchorLayer - 1) * 33 };
}

export function formationPoint(world, recipe, roofY) {
  const riders = world.people.filter(p => !p.fallen && !p.flying && !p.grabbed && !p.bridgeRun && !p.returning);
  const columns = recipe.first.map(([x, height, base, cap, halfWidth]) => ({
    x, height, base, cap, layer: 0, top: null,
    baseXs: halfWidth ? [x - halfWidth, x + halfWidth] : [x],
  }));
  for (const rider of riders) {
    if (rider.geckoMode === 'tie' || rider.grips.some(grip => grip.targetPart === 2)) continue;
    const { layer, root } = world.boardingStack(rider);
    let nearest = null, distance = 42;
    for (const col of columns) {
      if (col.base !== root.typeId) continue;
      for (const x of col.baseXs) {
        const diff = Math.abs(x - root.flyToX);
        if (diff < distance) { nearest = col; distance = diff; }
      }
    }
    if (nearest && layer > nearest.layer) { nearest.layer = layer; nearest.top = rider; }
  }

  const col = columns.find(c => c.layer < c.height);
  if (col) {
    const { layer, height, base, cap, top, x, baseXs } = col;
    const pair = baseXs.length === 2;
    const role = cap && layer + 1 === height ? cap : layer === 0 ? base : 'thin';
    if (pair) {
      const bases = baseXs.map(bx => riders.find(p => p.typeId === base && Math.abs(p.flyToX - bx) < 21));
      const absent = bases.findIndex(p => !p);
      if (absent >= 0) return { role: base, x: baseXs[absent], y: roofY - 12, layer: 1, height };
      if (layer === 1) return { role: cap && height === 2 ? cap : base,
        x: (bases[0].p1.x + bases[1].p1.x) / 2, y: (bases[0].p1.y + bases[1].p1.y) / 2 - 48,
        note: cap && height === 2 ? 'iron' : 'pyramid' };
    }
    return { role, x: top ? top.p1.x : x, y: top ? top.p1.y - 48 : roofY - (base === span ? 42 : 12),
      layer: layer + 1, height };
  }

  for (const [x, layer, carryKing] of recipe.ties) {
    const cable = riders.find(p => world.isRoofTie(p) && Math.abs(p.flyToX - x) < 40 && world.passengerLayer(p) === layer + 1);
    if (!cable) return { role: span, ...cablePlacement(world, riders, [x, layer], roofY), note: 'tie' };
    if (carryKing && !riders.some(p => p.grips.some(grip => grip.targetPart === 2 && grip.targetId === cable.id))) {
      return { role: king, x: (cable.p0.x + cable.p1.x) / 2, y: (cable.p0.y + cable.p1.y) / 2 - 48, note: 'soft' };
    }
  }
}
