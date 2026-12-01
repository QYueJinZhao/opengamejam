import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import dracoWrapper from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url';
import dracoBinary from 'three/addons/libs/draco/gltf/draco_decoder.wasm?url';

const urls = import.meta.glob('../assets/models/*.glb', { eager: true, query: '?url', import: 'default' });
const decoderUrls = { 'draco_wasm_wrapper.js': dracoWrapper, 'draco_decoder.wasm': dracoBinary };

const vehicleModels = {
  escooter: ['veh_escooter', ['wheel_f', 'wheel_r']],
  moto: ['veh_moto', ['wheel_f', 'wheel_r']],
  tuktuk: ['veh_tuktuk', ['wheel_f', 'wheel_rl', 'wheel_rr']],
  truck: ['veh_pickup', ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']],
};
const streetNodes = [
  'bldg_shop_a', 'bldg_shop_b', 'bldg_shop_c', 'prop_palm_tree', 'prop_shade_tree',
  'prop_lamp_pole', 'prop_station_start', 'prop_gate_finish', 'prop_clothesline',
  'prop_fruit_stall', 'prop_cardboard_stack',
];
const trackNodes = [
  'traffic_sedan', 'traffic_bus', 'item_fare_bill', 'item_turbo_can',
  'item_time_bonus', 'acc_helmet', 'acc_strawhat', 'acc_cap', 'acc_backpack', 'acc_briefcase',
];

function toLambert(scene) {
  const materials = new Map();
  const convert = (source) => {
    if (materials.has(source)) return materials.get(source);
    const result = new THREE.MeshLambertMaterial({
      color: source.color, map: source.map, vertexColors: source.vertexColors, side: source.side,
      transparent: source.transparent, opacity: source.opacity, alphaTest: source.alphaTest,
    });
    result.__shared = true;
    materials.set(source, result);
    return result;
  };
  scene.traverse((node) => {
    if (!node.isMesh) return;
    node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material);
    node.geometry.userData.assetShared = true;
  });
}

function readKit(scene, definitions) {
  scene.updateMatrixWorld(true);
  const kit = {};
  for (const name of definitions) {
    const mesh = scene.getObjectByName(name);
    if (!mesh?.isMesh || Array.isArray(mesh.material)) continue;
    const geometry = mesh.geometry;
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    if (bounds.isEmpty()) continue;
    const asset = { geometry, material: mesh.material, matrix: mesh.matrixWorld.clone(), bounds };
    if (name === 'prop_clothesline') {
      const point = new THREE.Vector3();
      const position = geometry.attributes.position;
      const center = bounds.getCenter(new THREE.Vector3()).x;
      const halfSpan = (bounds.max.x - bounds.min.x) * 0.3;
      let bottom = Infinity;
      for (let i = 0; i < position.count; i += 1) {
        point.fromBufferAttribute(position, i).applyMatrix4(asset.matrix);
        if (Math.abs(point.x - center) < halfSpan) bottom = Math.min(bottom, point.y);
      }
      if (Number.isFinite(bottom)) asset.barBottom = bottom - bounds.min.y;
    }
    kit[name] = asset;
  }
  return kit;
}

export async function loadGLBAssets() {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => decoderUrls[url] ?? url);
  const draco = new DRACOLoader(manager).setWorkerLimit(2);
  const loader = new GLTFLoader(manager).setDRACOLoader(draco);
  const read = async (file) => {
    const url = urls[`../assets/models/${file}.glb`];
    if (!url) return null;
    try {
      const model = await loader.loadAsync(url);
      if (model.parser.associations.size === 0) throw new Error('empty GLB');
      toLambert(model.scene);
      return model;
    } catch (error) {
      console.warn(`[models] ${file}: ${error.message}`);
      return null;
    }
  };
  try {
    const entries = Object.entries(vehicleModels);
    const models = await Promise.all([
      ...entries.map(([, [file]]) => read(file)),
      read('street_kit'), read('track_kit'), read('char_commuter'), read('npc_sacred_cow'),
    ]);
    const vehicles = {};
    entries.forEach(([id, [file, wheelNames]], index) => {
      const scene = models[index]?.scene;
      const chassis = scene?.getObjectByName('body_chassis');
      if (!scene) return;
      if (!chassis?.isMesh || !wheelNames.every((name) => scene.getObjectByName(name)?.isMesh)) {
        console.warn(`[models] ${file}: missing chassis or wheel nodes`);
        return;
      }
      vehicles[id] = { scene, wheelNames };
    });
    const [street, track, commuter, cow] = models.slice(entries.length);
    return {
      vehicles,
      street: street ? readKit(street.scene, streetNodes) : {},
      track: {
        ...(track ? readKit(track.scene, trackNodes) : {}),
        ...(cow ? readKit(cow.scene, ['npc_sacred_cow']) : {}),
      },
      commuter,
    };
  } finally {
    draco.dispose();
  }
}

// The instance transform is expressed in game metres with the base on Y=0.
export function fitAsset(asset, width, height, length, centerY = false) {
  const size = asset.bounds.getSize(new THREE.Vector3());
  const origin = asset.bounds.getCenter(new THREE.Vector3());
  if (!centerY) origin.y = asset.bounds.min.y;
  const scale = new THREE.Matrix4().makeScale(
    (width ?? size.x) / size.x, (height ?? size.y) / size.y, (length ?? size.z) / size.z,
  );
  return scale.multiply(new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z))
    .multiply(asset.matrix);
}

const accessoryDimensions = {
  helmet: [0.37, 0.21, 0.36],
  strawhat: [0.56, 0.20, 0.54],
  cap: [0.34, 0.19, 0.38],
  backpack: [0.29, 0.38, 0.20],
  briefcase: [0.26, 0.24, 0.13],
};

export function accessoryModel(assets, type) {
  const asset = assets[`acc_${type}`];
  if (!asset) return null;
  return { ...asset, fit: fitAsset(asset, ...accessoryDimensions[type], true) };
}
