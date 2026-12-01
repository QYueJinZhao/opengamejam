import { PASSENGER_META, ROLE_DEFINITIONS } from '../config/characters.js';

export { RARITY_META, PASSENGER_META, DECK_MAX, STARTER_DECK_IDS } from '../config/characters.js';

export const SQUAD_CARD_LIST = ROLE_DEFINITIONS.map(({ id, typeId, station, specialty }) => {
  const { name, rarity } = PASSENGER_META[typeId];
  return { id, typeId, station, name, short: name.toUpperCase(), rarity, specialty };
});
export const SQUAD_CARDS = Object.fromEntries(SQUAD_CARD_LIST.map(card => [card.id, card]));
export const CORE_ROLE_IDS = SQUAD_CARD_LIST.map(card => card.typeId);
export const STATION_CARD_REWARDS = Object.fromEntries(SQUAD_CARD_LIST.slice(1).map(card => ['s' + (card.station - 1), card.id]));
