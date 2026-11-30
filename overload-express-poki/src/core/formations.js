// Boarding guides describe footprints and desired heights without granting score.
const ROUTE_MECHANICS = [
  { icon: 'bolt', title: ['BOOST RAMPS', '飞坡'], role: 'thin', badge: ['AIR TOYS', '飞坡收集'], on: level => level.ramps?.length },
  { icon: 'crouch', title: ['LOW BRIDGE', '矮桥'], on: level => level.tunnels?.some(tunnel => !tunnel.walkableDeck) },
  { icon: 'ice', title: ['ICE', '冰面'], role: 'fat', badge: ['ICE GRIP', '防滑'], on: level => level.icyRoof },
  { icon: 'arrowUp', title: ['HILLS', '陡坡'], role: 'fat', badge: ['ANCHOR', '压舱'], on: level => level.slopes?.some(slope => Math.abs(slope.grade) > 0.16) },
  { icon: 'train', title: ['EXPRESS', '会车'], role: 'fat', badge: ['SHIELD', '护航'], on: level => level.passingExpress },
  { icon: 'gap', title: ['GAP', '断口'], role: 'acrobat', badge: ['SPAN', '搭桥'], on: level => level.roofGap },
  { icon: 'hook', title: ['CABLES', '拉索'], role: 'acrobat', badge: ['TIE', '稳塔'], on: level => level.index === 6 && !level.isEndless },
  { icon: 'skywalk', title: ['SKYWALK', '天桥'], role: 'thin', badge: ['SKYWALK', '上桥'], on: level => level.tunnels?.some(tunnel => tunnel.walkableDeck) },
  { icon: 'crown', title: ['ROYAL', '皇室'], role: 'vip', badge: ['ROYAL', '皇室'], on: level => level.royalBonus },
  { icon: 'arrowUp', title: ['LIFT GATE', '升降栏'], on: level => level.tunnels?.some(tunnel => tunnel.lift) },
  { icon: 'gap', title: ['RAIL GAP', '断轨'], on: level => level.terrain?.some(item => item.kind === 'gap') },
  { icon: 'gap', title: ['TILTING BRIDGE', '跷跷板'], on: level => level.terrain?.some(item => item.kind === 'seesaw') },
  { icon: 'bolt', title: ['BUMPS', '颠簸'], on: level => level.terrain?.some(item => ['rock', 'wash', 'landing', 'counter'].includes(item.kind)) },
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
  s1: routeFormation(['Stack three at the rear and two at the front. Boost over the crests.', '车尾叠三人、车头叠两人，坡顶加油'], [[-113, 3], [94, 2]]),
  s2: routeFormation(['Set a Sprinter high at the front. Boost onto the yellow bridge.', '跑酷仔叠前塔，见黄桥加油'], [[105, 3], [-108, 2], [2, 1]]),
  s3: routeFormation(['Give each tower a Sumo base before the steep descents.', '两座塔各用胖叔打底，稳过陡坡'], [[-91, 3, null, 'fat'], [88, 3, null, 'fat']]),
  s4: routeFormation(['Brace three Sumos in a triangle on ice.', '两位胖叔并排，第三位坐中间'], [[-62, 3, null, 'fat', 34], [101, 3]]),
  s5: routeFormation(['Put Sumo under the front tower. Brake for the black bridges.', '胖叔托前塔，进矮桥刹车缩头'], [[107, 3, null, 'fat'], [-105, 3], [3, 1]]),
  s6: routeFormation(['Put Sumo up front and tie the two towers. Boost between bridges.', '胖叔坐前方，双塔拉索相连，两桥之间加油'],
    [[83, 4, null, 'fat'], [-56, 2]], [[14, 2]]),
  s7: routeFormation(['Span the gap first, then stack at the center and sides.', '杂技娃先跨断口，再叠中央和两侧'],
    [[0, 3, null, span], [-117, 2, null, 'fat'], [118, 2]]),
  s8: routeFormation(['Span the gap and tie the right-hand tower to it.', '先跨断口，再用拉索稳住前塔'],
    [[0, 3, null, span], [-120, 2, null, 'fat'], [120, 2]], [[59, 2]]),
  s9: routeFormation(['Support the ice run with Sumo on both sides.', '杂技娃搭中央桥，两侧由胖叔稳住'],
    [[0, 4, null, span], [-120, 2, null, 'fat'], [120, 2, null, 'fat']]),
  s10: routeFormation(['Seat the two Kings far apart on Sumo bases.', '双王分坐两端，各由胖叔压舱'],
    [[118, 3, king, 'fat'], [-118, 3, king, 'fat'], [0, 2]]),
  s11: routeFormation(['Span the gap. Keep a Sprinter on the front tower for the skywalks.', '先搭中央桥，让跑酷仔坐前塔跑黄桥'],
    [[0, 3, null, span], [128, 3, null, 'fat'], [-124, 3, king, 'fat']]),
  s12: routeFormation(['Use a Sumo pyramid for the front King. Brake early on the last descent.', '胖叔品字托前王，最后一段下坡提前刹车'],
    [[94, 3, king, 'fat', 34], [-126, 4, king, 'fat'], [-24, 1]]),
  s13: routeFormation(['A front Sumo steadies the launch. Brake for the oncoming train.', '胖叔放前方，会车时刹车缩头'],
    [[128, 3, null, 'fat'], [-107, 3], [5, 1]], [[-50, 1]]),
  s14: routeFormation(['Seat one King at the rear and another on the cable.', '一位国王坐后塔，另一位坐高空软轿'],
    [[-128, 3, king, 'fat'], [-33, 2], [82, 2, null, 'fat']], [[25, 2, true]]),
  s15: routeFormation(['Brace the front King on two Sumos and keep the other at the rear.', '前王坐双胖铁轿，后王由胖叔托住'],
    [[110, 2, king, 'fat', 34], [-132, 4, king, 'fat'], [-30, 2]]),
  s16: routeFormation(['Tie the rear towers. Let a front Sprinter take both skywalks.', '后塔拉索稳住，前塔跑酷仔上两座黄桥'],
    [[127, 3, null, 'fat'], [-125, 3, king, 'fat'], [-24, 2]], [[-72, 2]]),
  s17: routeFormation(['Span the gap and seat the King well behind the Sprinters.', '杂技娃跨断口，国王稳坐后塔'],
    [[0, 3, null, span], [125, 3], [-129, 4, king, 'fat']]),
  s18: routeFormation(['Keep the Kings apart, tie the center and brake for the gates.', '双王分塔，拉索稳中间，过闸前提前刹车'],
    [[-127, 3, king, 'fat'], [128, 3, king, 'fat'], [-28, 2], [67, 1]], [[22, 1]]),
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
