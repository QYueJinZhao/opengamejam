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
  thin: '跑酷仔', fat: '胖叔', acrobat: '杂技娃', vip: '国王',
};
const RARITY_ZH = { common: '普通', rare: '稀有', epic: '史诗', legendary: '传说' };

const CARD_ZH = {
  sprinter_trio: ['跑酷仔', '天桥跑酷'], sumo_anchor: ['胖叔', '压舱稳座'],
  gecko_pair: ['杂技娃', '双端抓握'],
  king_vip: ['国王', '皇室倍率'],
};

const SKIN_ZH = { classic: '原木', mint: '蒸汽涂装', sky: '磁浮涂装', gold: '地铁涂装',
  cyber: '霓虹紫', cherry: '樱桃特快', aurora: '极光限量' };

const PERK_ZH = {
  glue502: ['强力502胶', '抓力+30%', '全员抗滑抗急刹'],
  ironFat: ['铁靴胖叔', '绝对底座', '坡道与急刹中稳住底座'],
  energyDrink: ['无限能量饮', '∞ 体力', '无限按住缩头不耗力'],
  tieCrew: ['杂技增援', '+2 杂技娃', '本波新增两名杂技娃'],
  vipDrop: ['皇室空降', '+2 国王', '本波新增两名国王'],
};

const BIOME_ZH = {
  sun: '晴空草地', viaduct: '钢铁高架', city: '天桥都市', canyon: '赤岩峡谷',
  snow: '暴雪冰原', sunset: '落日大桥', lava: '熔岩火山', storm: '雷暴风暴', cyber: '赛博天路',
};

const STATION_ZH = {
  s1: '晴空草地',
  s2: '阳光天桥',
  s3: '过山车高架',
  s4: '暴雪冰坡',
  s5: '铁道集市',
  s6: '早高峰总站',
  s7: '熔岩断口',
  s8: '深山矿洞',
  s9: '冰川飞跃',
  s10: '皇室峡谷',
  s11: '盘山三连桥',
  s12: '火山绝顶',
  s13: '霓虹高速',
  s14: '皇室穹顶',
  s15: '磁暴冰眼',
  s16: '立体迷宫',
  s17: '超音断口',
  s18: '星光终局',
};

const WORLD_ZH = ['城市早高峰', '跨省抄近道', '星际通勤'];

const TAG_ZH = {
  FRONT: '车头', SHIELD: '压舱护航', BASE: '底座', TAIL: '车尾',
  BRIDGE: '搭桥', LEFT: '左跨', RIGHT: '右跨', 'SPAN GAP': '跨断口',
  'ROYAL THRONE': '王座', 'VIP SEAT': '贵宾席',
  PARKOUR: '跑酷', 'JUMP ZONE': '起跳区',
  'BASE LOCKED!': '底座锁死!', 'FRONT ANCHOR!': '车头定海!',
  'GAP BRIDGED!': '跨缝成功!',
  'CROWN!': '别踩王冠！', 'RIVAL KINGS!': '王不见王！',
  'CABLE LOCKED!': '拉索就位!', 'ROYAL THRONE!': '御驾亲征!',
  'GUARDED VIP!': '重兵护驾!',
  'PARKOUR READY!': '跑酷就位!',
  'NO GRIP ON GAP!': '缺口无法落脚!', 'PYRAMID LOCKED!': '三角底座！', 'WOBBLY STACK': '单肩晃悠', 'TOO HEAVY!': '压扁啦！',
  'SLIPPERY NOSE!': '车头太滑!', 'TOO SLIPPERY HERE!': '此处太滑!',
  'ROOF ONLY!': '只能上车顶！', 'MY SHOES!': '陛下不沾地！', 'HANDS OFF!': '休碰朕！',
  'IRON PALANQUIN!': '双胖铁轿！', 'CABLE PALANQUIN!': '高空软轿！', 'ROYAL BALANCE!': '小心王冠！',
  'CABLE ALREADY SET!': '已有这根拉索！', 'PLACE AT EDGES!': '放车头或车尾!',
  'PLACE AT FRONT OR TAIL!': '放车头或车尾!',
};

const ROLE_EN = { thin: 'SPRINTER', fat: 'SUMO', acrobat: 'ACROBAT', vip: 'KING' };
export function trRole(id, fallback = '') { return isZh() ? (ROLE_ZH[id] || id) : (fallback || ROLE_EN[id] || String(id || '').toUpperCase()); }
export function trRarity(id, fallback = '') { return isZh() ? (RARITY_ZH[id] || fallback) : fallback; }
export function trCardName(c) { return isZh() ? (CARD_ZH[c?.id]?.[0] || c?.name || '') : (c?.name || '').toUpperCase(); }
export function trCardBadge(c) { return isZh() ? (CARD_ZH[c?.id]?.[1] || c?.badge || '') : (c?.badge || ''); }
export function trCardDesc(c) { return isZh() ? (CARD_ZH[c?.id]?.[2] || c?.desc || '') : (c?.desc || ''); }
export function trSkinName(skin) { return isZh() ? SKIN_ZH[skin.id] : skin.name; }
export function trPerkName(p) { return isZh() ? (PERK_ZH[p?.id]?.[0] || p?.name || '') : (p?.name || ''); }
export function trPerkBadge(p) { return isZh() ? (PERK_ZH[p?.id]?.[1] || p?.badge || '') : (p?.badge || ''); }
export function trPerkDesc(p) { return isZh() ? (PERK_ZH[p?.id]?.[2] || p?.desc || '') : (p?.desc || ''); }
export function trBiome(b, en) { return isZh() ? (BIOME_ZH[b] || en) : en; }
export function trWorldName(idx, en) { return isZh() ? (WORLD_ZH[idx] || en) : en; }
export function trStationTitle(lv) {
  if (!isZh()) return (lv?.title || lv?.name || '').toUpperCase();
  if (lv?.isDaily) return '每日快车';
  return STATION_ZH[lv?.id] || lv?.title || lv?.name || '';
}
export function trTag(tag) {
  return isZh() ? (TAG_ZH[tag] || tag) : tag;
}
