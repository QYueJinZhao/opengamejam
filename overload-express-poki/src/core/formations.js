// Route icons and role hints for the station map.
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
