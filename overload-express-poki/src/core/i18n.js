// Compact Bilingual i18n ('en' default for global Poki compliance, 'zh' Simplified Chinese switchable live)
const LANG_KEY = 'overload_express_lang';

function initLang() {
  try {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const q = qs.get('lang');
      if (q === 'zh' || q === 'en') return q;
    }
    if (typeof localStorage !== 'undefined') {
      const v = localStorage.getItem(LANG_KEY);
      if (v === 'zh' || v === 'en') return v;
    }
  } catch (_) {}
  return 'en';
}

let curLang = initLang();

export function getLang() { return curLang; }
export function isZh() { return curLang === 'zh'; }
export function L(en, zh) { return curLang === 'zh' ? zh : en; }
export function setLang(lang) {
  curLang = lang === 'zh' ? 'zh' : 'en';
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_KEY, curLang);
  } catch (_) {}
  return curLang;
}
export function toggleLang() {
  return setLang(curLang === 'zh' ? 'en' : 'zh');
}

const ROLE_ZH = {
  thin: '瘦猴', fat: '胖叔', acrobat: '挂壁娃', tall: '竹竿', auntie: '大妈', vip: '国王',
};
const RARITY_ZH = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' };

const CARD_ZH = {
  sprinter_trio: ['冲刺瘦猴', '跑酷跳跃', '敏捷轻盈的高跳跑酷手'],
  sumo_anchor: ['重甲胖叔', '重甲底盘', '挡风抗急刹的稳固底座'],
  gecko_pair: ['飞檐壁虎', '车门倒挂', '扒住车门并接住跌落队友'],
  stretchy_pair: ['长臂竹竿', '跨隙搭桥', '跨越天窗断口并助推跳跃'],
  chef_guard: ['热锅大妈', '铁锅接人', '双平底锅兜住滑落乘员'],
  king_vip: ['黄金国王', '3倍高分', '1人顶3分 · 需胖叔护驾'],
  spring_sprinters: ['弹簧瘦猴', '高跳+25%', '涡轮弹跳强化，轻松登顶'],
  iron_sumo: ['钢铁胖叔', '免疫冰滑', '无视结冰打滑 · 抓力+30%'],
  ninja_geckos: ['忍者壁虎', '3人门网', '大范围车门救生网最多接3人'],
  titan_stretchy: ['钛金竹竿', '抓力+30%', '防滑强化长臂，稳固跨桥'],
  jumbo_chefs: ['巨锅大妈', '巨锅+30%', '超大双锅兜网，容错极高'],
  golden_kings: ['防滑金皇', '防滑3倍', '高防滑皇室核心，稳拿3倍分'],
};

const TIER_ZH = [
  ['木板手推车', '手工橡木轻型轨道车', '木车'],
  ['钢铁蒸汽机', '重型铆接铸铁蒸汽机车', '蒸汽'],
  ['城市地铁', '双开门高运力通勤地铁', '地铁'],
  ['复兴动车', '流线钛合金高速列车', '动车'],
  ['磁悬浮专列', '碳金等离子超稳悬浮列车', '磁浮'],
];

const UPGRADE_ZH = {
  springs: ['扩容弹簧', '开局+1预算 · 减震5%'],
  gripPaint: ['防滑涂装', '全员抓力防滑 +4%/级'],
  staminaCup: ['体力水杯', '缩头耐力上限 +8%/级'],
};

const SKIN_ZH = {
  classic: ['经典红金快车', '招牌红金通勤涂装'],
  mint: ['薄荷地铁', '清新翠绿都市涂装'],
  sky: ['晴空子弹头', '高空蔚蓝流线涂装'],
  gold: ['皇家御金号', '尊贵烫金旗舰涂装'],
  cyber: ['赛博霓虹号', '电光紫青夜行涂装'],
};

const SYN_ZH = {
  human_wall: ['防风人墙', '胖叔+2瘦猴 · 挡风护队 +2分'],
  parkour_squad: ['高空跑酷队', '叠2+瘦猴 · 高跳 +2分'],
  gold_shield: ['皇家护卫', '国王+胖叔 · 护驾防跌 +2分'],
  sky_bridge: ['长臂弹射桥', '竹竿+2瘦猴 · 助推高跳 +2分'],
  iron_net: ['铁壁救生网', '大妈+胖叔 · 兜底防滑 +2分'],
  door_relay: ['双门接力队', '双门挂壁娃 · 门神接人 +2分'],
};

const PERK_ZH = {
  glue502: ['强力502胶', '抓力+30%', '全员抗滑抗急刹'],
  megaBasket: ['巨无霸菜篮', '兜底+40%', '大妈双锅更宽更稳'],
  ironFat: ['铁靴胖叔', '绝对底座', '狂风中纹丝不动'],
  energyDrink: ['无限能量饮', '∞ 体力', '无限按住缩头不耗力'],
  doorRush: ['车门突袭', '+5 挂壁娃', '立刻空降5名挂壁娃'],
  calmWind: ['风平浪静', '无逆风', '移除本趟全部迎面狂风'],
  steelTall: ['钢筋竹竿', '2倍拉索', '竹竿跨桥拉索强度翻倍'],
  vipDrop: ['皇室空降', '+2 国王', '立刻空降2名3倍分国王'],
};

const BIOME_ZH = {
  sun: '晴空草地', viaduct: '钢铁高架', city: '天桥都市', canyon: '赤岩峡谷',
  snow: '暴雪冰原', sunset: '落日大桥', lava: '熔岩火山', storm: '雷暴风暴', cyber: '赛博天路',
};

const STATION_ZH = {
  s1: ['晴空草地', '新手线 · 终点急刹'],
  s2: ['钢铁高架', '黑限高桥 · 按住缩头'],
  s3: ['天桥都市', '黄跑酷桥 · 点按起跳'],
  s4: ['赤岩峡谷', '车顶天窗 · 上升气流+15%'],
  s5: ['暴雪风口', '冰滑车顶(-22%) · 强风'],
  s6: ['落日大桥', '全机制 · 夕阳国王+1分'],
  s7: ['深山矿洞', '连续限高桥 · 节奏缩头'],
  s8: ['雷暴高架', '雷暴强风 + 天桥起跳'],
  s9: ['熔岩峡谷', '火山热风+15% · 断口天窗'],
  s10: ['雪山隘口', '冰面(-22%) · 中途红灯急刹'],
  s11: ['盘山山脊', '3连高低天桥 · 热风跃起'],
  s12: ['火山绝顶', '热风+狂风+双跳台 Boss!'],
  s13: ['霓虹高架', '高速双天桥跑酷'],
  s14: ['低重穹顶', '低重力 · 超高滞空大跳'],
  s15: ['磁暴风眼', '冰面+狂风+红灯急刹'],
  s16: ['立交迷宫', '低重力 + 3连高架考验'],
  s17: ['超音环线', '超高速 + 天窗 + 低重力'],
  s18: ['星光终局', '终极Boss · 低重力+国王+1'],
};

const WORLD_ZH = ['一区：晴空', '二区：崇山', '三区：赛博'];

const TAG_ZH = {
  FRONT: '车头', SHIELD: '挡风', BASE: '底座', TAIL: '车尾',
  'DOOR L': '左车门', 'DOOR R': '右车门',
  BRIDGE: '搭桥', LEFT: '左跨', RIGHT: '右跨', 'SPAN GAP': '跨断口',
  'TAIL NET': '尾网', 'FRONT NET': '前网',
  'ROYAL THRONE': '王座', 'VIP SEAT': '贵宾席',
  PARKOUR: '跑酷', 'JUMP ZONE': '起跳区',
  'BASE LOCKED!': '底座锁死!', 'FRONT ANCHOR!': '车头定海!',
  'DOOR GRIP!': '车门扣住!', 'GAP BRIDGED!': '跨缝成功!',
  'CABLE LOCKED!': '拉索就位!', 'ROYAL THRONE!': '御驾亲征!',
  'GUARDED VIP!': '重兵护驾!', 'FRONT NET READY!': '前网就位!',
  'TAIL NET READY!': '尾网就位!', 'TWIN PANS READY!': '双锅就位!',
  'PARKOUR READY!': '跑酷就位!',
  'NO GRIP ON GAP!': '缺口无法落脚!', 'TOO HEAVY ON TOP!': '太重别放顶上!',
  'SLIPPERY NOSE!': '车头太滑!', 'TOO SLIPPERY HERE!': '此处太滑!',
  'TRY THE DOORS!': '挂车门更稳!', 'PLACE AT EDGES!': '放车头或车尾!',
  'PLACE AT FRONT OR TAIL!': '放车头或车尾!',
};

const ROLE_EN = { thin: 'SPRINTER', fat: 'SUMO', acrobat: 'GECKO', tall: 'STRETCHY', auntie: 'CHEF', vip: 'KING' };
export function trRole(id, fallback = '') { return isZh() ? (ROLE_ZH[id] || id) : (fallback || ROLE_EN[id] || String(id || '').toUpperCase()); }
export function trRarity(id, fallback = '') { return isZh() ? (RARITY_ZH[id] || fallback) : fallback; }
export function trCardName(c) { return isZh() ? (CARD_ZH[c?.id]?.[0] || c?.name || '') : (c?.name || '').toUpperCase(); }
export function trCardBadge(c) { return isZh() ? (CARD_ZH[c?.id]?.[1] || c?.badge || '') : (c?.badge || ''); }
export function trCardDesc(c) { return isZh() ? (CARD_ZH[c?.id]?.[2] || c?.desc || '') : (c?.desc || ''); }
export function trTierName(t) { return isZh() ? (TIER_ZH[t?.tier || 0]?.[0] || t?.name || '') : (t?.name || ''); }
export function trTierDesc(t) { return isZh() ? (TIER_ZH[t?.tier || 0]?.[1] || t?.desc || '') : (t?.desc || ''); }
export function trTierShort(idx, en) { return isZh() ? (TIER_ZH[idx]?.[2] || en) : en; }
export function trUpgrade(up, fallbackTitle, fallbackSub) {
  if (!isZh()) return { title: fallbackTitle, sub: fallbackSub };
  const p = UPGRADE_ZH[up?.id];
  return p ? { title: p[0], sub: p[1] } : { title: fallbackTitle, sub: fallbackSub };
}
export function trSkinName(sk) { return isZh() ? (SKIN_ZH[sk?.id]?.[0] || sk?.name || '') : (sk?.name || ''); }
export function trSkinDesc(sk) { return isZh() ? (SKIN_ZH[sk?.id]?.[1] || sk?.desc || '') : (sk?.desc || ''); }
export function trSynName(s) { return isZh() ? (SYN_ZH[s?.id]?.[0] || s?.name || '') : (s?.name || ''); }
export function trSynDesc(s) { return isZh() ? (SYN_ZH[s?.id]?.[1] || s?.desc || '') : (s?.desc || ''); }
export function trPerkName(p) { return isZh() ? (PERK_ZH[p?.id]?.[0] || p?.name || '') : (p?.name || ''); }
export function trPerkBadge(p) { return isZh() ? (PERK_ZH[p?.id]?.[1] || p?.badge || '') : (p?.badge || ''); }
export function trPerkDesc(p) { return isZh() ? (PERK_ZH[p?.id]?.[2] || p?.desc || '') : (p?.desc || ''); }
export function trBiome(b, en) { return isZh() ? (BIOME_ZH[b] || en) : en; }
export function trWorldName(idx, en) { return isZh() ? (WORLD_ZH[idx] || en) : en; }
export function trStationTitle(lv) {
  if (!isZh()) return (lv?.title || lv?.name || '').toUpperCase();
  if (lv?.isDaily) return '每日快车';
  return STATION_ZH[lv?.id]?.[0] || lv?.title || lv?.name || '';
}
export function trStationHazard(id, fallback = '') {
  return isZh() ? (STATION_ZH[id]?.[1] || fallback) : fallback;
}
export function trTag(tag) {
  return isZh() ? (TAG_ZH[tag] || tag) : tag;
}
