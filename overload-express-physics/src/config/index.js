import { GRID, PARTS, PART_ORDER, TETRO_CELL, BLOCKS, BLOCK_ORDER } from './catalog.js';
import { PRESETS } from './presets.js';
import { TRACKS } from './tracks.js';
import { PHYSICS_TUNING, PHYSICS_CONFIG, VEHICLE_CONFIG, TERRAIN_CONFIG, CARGO_CONFIG, RULES_CONFIG, TIMING_CONFIG } from './physics.js';
import { AUDIO_TUNING } from './audio.js';
import { VIEW_CONFIG } from './presentation.js';
import { CONTROLS_CONFIG } from './controls.js';
import { MATERIALS, TIRES, PART_GROUPS } from './materials.js';
import { TUNING_CONFIG } from './tuning.js';
import { mergeConfig, freezeConfig, validateGameConfig } from './validation.js';

export { GRID, PARTS, PART_ORDER, TETRO_CELL, BLOCKS, BLOCK_ORDER, PRESETS, TRACKS, PHYSICS_TUNING, AUDIO_TUNING, MATERIALS, TIRES, PART_GROUPS, validateGameConfig };
export const GAME_CONFIG = freezeConfig(validateGameConfig({
  grid: GRID, parts: PARTS, partOrder: PART_ORDER, tetroCell: TETRO_CELL,
  blocks: BLOCKS, blockOrder: BLOCK_ORDER, presets: PRESETS, tracks: TRACKS,
  physics: PHYSICS_CONFIG, vehicle: VEHICLE_CONFIG, terrain: TERRAIN_CONFIG, cargo: CARGO_CONFIG,
  rules: RULES_CONFIG, timing: TIMING_CONFIG, view: VIEW_CONFIG, audio: AUDIO_TUNING, controls: CONTROLS_CONFIG,
  materials: MATERIALS, tires: TIRES, partGroups: PART_GROUPS, tuning: TUNING_CONFIG,
}));
export function createGameConfig(overrides = {}) {
  return freezeConfig(validateGameConfig(mergeConfig(GAME_CONFIG, overrides)));
}
