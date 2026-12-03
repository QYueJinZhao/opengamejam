import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createVehicleModel,
  characterGeometries,
  trackPrefabGeometries,
  ACCESSORY_TYPES,
  disposeMaterialCache,
} from '../src/render/asset_loader.js';
import { VEHICLE_IDS, getVehicle } from '../src/core/vehicles.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function triCount(geo) {
  return (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
}

function collectFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(p, out);
    else out.push(p);
  }
  return out;
}

test('纯基础图形架构：源码不含任何 GLB 模型或 Draco 依赖', () => {
  const srcFiles = collectFiles(join(ROOT, 'src'));
  const glbs = srcFiles.filter((f) => f.endsWith('.glb') || f.endsWith('.gltf'));
  assert.equal(glbs.length, 0, `不应再保留任何外部 GLB 模型，发现: ${glbs.join(', ')}`);
});

test('三档基础图形潮玩载具（2轮/3轮）：合批 body_chassis、轮数精确、支持涂装且面数轻量化', () => {
  assert.deepEqual(VEHICLE_IDS, ['escooter', 'moto', 'tuktuk']);
  for (const id of VEHICLE_IDS) {
    const def = getVehicle(id);
    const model = createVehicleModel(id, '#FF6B9D');
    assert.equal(model.paintColor, '#FF6B9D');
    assert.equal(model.wheels.length, def.wheelCount, `${id} 轮数应为 ${def.wheelCount}`);
    const body = model.chassis.getObjectByName('body_chassis');
    assert.ok(body && body.isMesh, `${id} 应将静态基础几何合并为 body_chassis`);
    let totalTris = 0;
    model.group.traverse((o) => {
      if (o.isMesh) {
        totalTris += triCount(o.geometry);
        o.geometry.dispose();
        if (o.material && !o.material.__shared) o.material.dispose();
      }
    });
    assert.ok(totalTris > 100 && totalTris <= 2500, `${id} 面数应在 100~2500 之间，实际=${totalTris}`);
  }
  disposeMaterialCache();
});

test('潮玩胶囊角色与 5 类合批挂件：含豆豆眼面部、圆手与完整顶点色几何', () => {
  const geos = characterGeometries();
  for (const key of ['torso', 'head', 'face', 'hair', 'arm', 'hand', 'leg', 'shoe', 'driverCap', 'driverVest', 'driverScarf', ...ACCESSORY_TYPES]) {
    assert.ok(geos[key], `缺少角色几何部件: ${key}`);
    assert.ok(triCount(geos[key]) >= 8, `${key} 应包含有效三角面`);
  }
  assert.ok(geos.face.attributes.color, '豆豆眼与腮红面部应含顶点色');
  for (const acc of ACCESSORY_TYPES) {
    assert.ok(geos[acc].attributes.color, `挂件 ${acc} 应已合批烘焙顶点色`);
  }
  for (const g of Object.values(geos)) g.dispose();
});

test('赛道合批基础图形预制件：轿车/大巴/神牛/水果摊/纸箱/道具全部 1 Draw Call 顶点色合批', () => {
  const prefabs = trackPrefabGeometries();
  for (const key of ['sedanDetail', 'busDetail', 'sacredCow', 'fruitStallBase', 'cardboardStack', 'bill', 'turboCan', 'timeClock']) {
    const g = prefabs[key];
    assert.ok(g, `缺少赛道预制件: ${key}`);
    assert.ok(g.attributes.color, `${key} 应含顶点色属性`);
    const tris = triCount(g);
    assert.ok(tris >= 12 && tris <= 2000, `${key} 面数应精简合理，实际=${tris}`);
    g.dispose();
  }
});
