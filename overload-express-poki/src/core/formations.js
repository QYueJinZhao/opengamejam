// Station signs and roof marks describe where the crew can use its abilities.
// The marks guide boarding positions. They do not add points or grip strength.
export const PLACEMENT_NAMES = {
  tower: ['TOWER SPOT', '在此叠塔'],
  front: ['FRONT ANCHOR', '车头压舱'],
  rear: ['REAR ANCHOR', '车尾压舱'],
  base: ['HEAVY BASE', '胖叔打底'],
  door: ['DOOR HOOK', '挂门捞客'],
  span: ['SPAN THE GAP', '搭桥过断口'],
  spring: ['SPRINGBOARD', '竹竿弹射'],
  crown: ['HIGH KING SEAT', '国王坐高层'],
};

const ROUTE_MECHANICS = [
  { icon: 'ice', title: ['ICE', '冰面'], role: 'fat', badge: ['ICE GRIP', '防滑'], on: level => level.icyRoof },
  { icon: 'arrowUp', title: ['HILLS', '陡坡'], role: 'fat', badge: ['ANCHOR', '压舱'], on: level => level.slopes?.some(slope => Math.abs(slope.grade) > 0.16) },
  { icon: 'train', title: ['EXPRESS', '会车'], role: 'fat', badge: ['SHIELD', '护航'], on: level => level.passingExpress },
  { icon: 'gap', title: ['GAP', '断口'], role: 'tall', badge: ['SPAN', '搭桥'], on: level => level.roofGap },
  { icon: 'passenger', title: ['PICKUPS', '路边客'], role: 'acrobat', badge: ['PICKUP', '捞客'], on: level => level.roadsideStops?.length },
  { icon: 'skywalk', title: ['SKYWALK', '天桥'], role: 'thin', badge: ['SKYWALK', '上桥'], on: level => level.tunnels?.some(tunnel => tunnel.walkableDeck) },
  { icon: 'crown', title: ['ROYAL', '皇室'], role: 'vip', badge: ['ROYAL', '皇室'], on: level => level.royalBonus },
];

export function stationMechanics(level) {
  return ROUTE_MECHANICS.filter(mechanic => mechanic.on(level));
}

export function counterForRole(mechanics, role) {
  return mechanics.find(mechanic => mechanic.role === role);
}

function routeFormation(hint, extras, columns) {
  const first = columns.map(([x, height, cap, base = 'thin']) => [x, height, base, cap]);
  const marks = [
    ...extras.map(([role, x]) => [role, role === 'fat' ? (x > 0 ? 'front' : 'rear') : 'door', x]),
    ...first.map(([x, height, base, cap]) => [cap || base, cap ? 'crown' : base === 'tall' ? 'span' : base === 'fat' ? 'base' : 'tower', x, height]),
  ];
  return { hint, marks, recipe: { extras, first, fillHeight: 1 } };
}

const sumo = (x = 178) => ['fat', x, -170];
const gecko = (x = -124) => ['acrobat', x, -96];
const king = 'vip';
const stretch = 'tall';

export const FORMATION_GUIDES = {
  s1: routeFormation(['Tall middle stack reaches the mail.', '中间叠高接邮袋'], [], [[0, 7], [95, 3]]),
  s2: routeFormation(['Front stack jumps onto the yellow bridge.', '前塔听提示起跳上黄桥'], [], [[75, 6], [-95, 6]]),
  s3: routeFormation(['Stack on Sumo to hold through the hills.', '胖叔打底，带人塔过坡'], [], [[-60, 7, null, 'fat'], [100, 5]]),
  s4: routeFormation(['Sumo anchors the slippery uphill stack.', '胖叔托起主塔，稳过冰坡'], [], [[-65, 7, null, 'fat'], [83, 6]]),
  s5: routeFormation(['Rear Gecko picks up three late commuters.', '挂壁守后门捞三位迟到乘客'], [gecko()], [[113, 7], [-109, 6], [7, 3]]),
  s6: routeFormation(['Sumo up front, lower rear stack, Gecko on the door.', '胖叔托前塔，后塔放低，挂壁守门捞客'], [gecko()], [[118, 6, null, 'fat'], [-112, 4], [-3, 5]]),
  s7: routeFormation(['Stretchy spans the gap. Stack in the middle.', '竹竿先跨断口，再在中间叠高'], [], [[0, 7, null, stretch], [-124, 6], [116, 5]]),
  s8: routeFormation(['Span the gap. Gecko catches the rear of the crew.', '竹竿跨断口，挂壁在后门保塔'], [gecko()], [[0, 7, null, stretch], [106, 6], [-119, 5]]),
  s9: routeFormation(['Stretchy opens the center. Sumo holds the icy climb.', '竹竿开中央位，胖叔守冰坡'], [sumo(-179)], [[0, 7, null, stretch], [135, 7], [-142, 3]]),
  s10: routeFormation(['Two high Kings. Sumo leads the descent.', '双塔封国王，胖叔守车头带队下坡'], [sumo()], [[71, 6, king], [-119, 6, king], [-19, 3]]),
  s11: routeFormation(['Bridge the gap, then use both yellow decks.', '竹竿跨车顶，瘦猴跳两座黄桥'], [gecko(124)], [[0, 7, null, stretch], [112, 7], [-121, 7]]),
  s12: routeFormation(['Crown the middle. Sumo leads down the slope.', '中塔封国王，胖叔守车头过陡坡'],
    [sumo(177)], [[34, 6, king], [-110, 6], [95, 6], [-54, 1]]),
  s13: routeFormation(['Sumo leads four stacks. Send Sprinters onto both bridges.', '胖叔车头打底，四塔分开，起跳上两座黄桥'],
    [], [[123, 5, null, 'fat'], [44, 6], [-40, 6], [-124, 6]]),
  s14: routeFormation(['Sumo carries the high King. Gecko takes both fares.', '胖叔托住高层国王，挂壁守门捞两客'],
    [gecko()], [[95, 6, king, 'fat'], [-97, 7, king], [-12, 6]]),
  s15: routeFormation(['Both royal stacks stand on ice-grip Sumo bases.', '双胖叔防滑打底，两座塔顶封国王'],
    [], [[131, 7, king, 'fat'], [-112, 7, king, 'fat'], [9, 5]]),
  s16: routeFormation(['King rides on layer five. Sprinters jump the two decks.', '国王坐第五层，瘦猴跳两座黄桥'],
    [gecko()], [[36, 5, king], [-116, 7], [136, 7], [-42, 6]]),
  s17: routeFormation(['Bridge the gap. Sumo protects King downhill.', '竹竿跨断口，胖叔护国王下坡'],
    [sumo(190)], [[0, 7, null, stretch], [128, 7, king], [-133, 7], [-70, 3]]),
  s18: routeFormation(['Taller King at the back. Duck under all three bridges.', '后塔更高，双胖叔托国王，过三桥都缩头'],
    [gecko()], [[-105, 7, king, 'fat'], [108, 6, king, 'fat'], [15, 6], [-49, 4]]),
};
