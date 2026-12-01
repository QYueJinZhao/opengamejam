// Cosmetic catalog. IDs are persisted in saves.
// Paint is renderer data. Chapters and Endless each grant their own colors.
export const TRAIN_SKINS = [
  { id: 'classic', name: 'Original', bodyTop: '#dca36a', bodyBot: '#91522c', door: '#8f4d28', stripe: '#ffd496', roof: '#b76c37' },
  { id: 'mint', name: 'Mint Enamel', station: 6, price: 120, medals: 2, bodyTop: '#81cfaa', bodyBot: '#257660', door: '#216851', stripe: '#e0f6ac', roof: '#629f7e' },
  { id: 'gold', name: 'Gold Enamel', station: 12, price: 200, medals: 5, bodyTop: '#ffd173', bodyBot: '#ac6027', door: '#984a29', stripe: '#fff0bc', roof: '#d09048' },
  { id: 'sky', name: 'Glacier Enamel', station: 18, bodyTop: '#8bcaef', bodyBot: '#336baf', door: '#245980', stripe: '#e7f4fa', roof: '#5d97c7' },
  { id: 'cyber', name: 'Neon Violet', wave: 6, bodyTop: '#a895e9', bodyBot: '#4c3f85', door: '#483768', stripe: '#83edf0', roof: '#745cb2' },
  { id: 'cherry', name: 'Cherry Express', price: 560, medals: 9, mastery: 4, bodyTop: '#fb9b8a', bodyBot: '#ae3949', door: '#9f3142', stripe: '#fff1ab', roof: '#db6b5a' },
  { id: 'aurora', name: 'Aurora Limited', mode: 'endless', price: 510, minWave: 3, bodyTop: '#7ce8db', bodyBot: '#27456e', door: '#315075', stripe: '#c9f77d', roof: '#468f9d' },
];

export const RIDER_SKINS = [
  { id: 'express_cap', typeId: 'thin', name: ['Express Cap', '特快鸭舌帽'], price: 160, medals: 2, color: '#facc15' },
  { id: 'platform_apron', typeId: 'fat', name: ['Platform Apron', '站台围裙'], price: 195, medals: 3, color: '#fde68a' },
  { id: 'signal_scarf', typeId: 'acrobat', name: ['Signal Scarf', '信号围巾'], price: 210, medals: 4, color: '#ef4444' },
  { id: 'night_cape', typeId: 'vip', name: ['Night Cape', '星夜披风'], price: 520, medals: 9, mastery: 3, color: '#c084fc' },
];
