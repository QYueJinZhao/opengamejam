// Lightweight geometry merger with vertex colors for crisp stylized procedural 3D primitives
// and ultra-low draw calls (<= 45 draw calls even on 9-NPC Tuk-Tuk stages).

import * as THREE from 'three';

/**
 * Merges an array of `{ geom, color, pos, rot, scale }` primitive parts into a single
 * non-indexed BufferGeometry with per-vertex RGB colors.
 */
export function mergeColoredParts(parts) {
  const expanded = [];
  let totalVerts = 0;

  const mat = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posV = new THREE.Vector3();
  const scaleV = new THREE.Vector3();
  const tmpColor = new THREE.Color();

  for (const p of parts) {
    const g = p.geom.index ? p.geom.toNonIndexed() : p.geom.clone();
    posV.set(p.pos?.[0] || 0, p.pos?.[1] || 0, p.pos?.[2] || 0);
    euler.set(p.rot?.[0] || 0, p.rot?.[1] || 0, p.rot?.[2] || 0);
    quat.setFromEuler(euler);
    scaleV.set(p.scale?.[0] ?? 1, p.scale?.[1] ?? 1, p.scale?.[2] ?? 1);
    mat.compose(posV, quat, scaleV);
    g.applyMatrix4(mat);
    if (!g.getAttribute('normal')) g.computeVertexNormals();

    const count = g.getAttribute('position').count;
    tmpColor.setHex(p.color ?? 0xffffff);
    expanded.push({ g, count, r: tmpColor.r, gr: tmpColor.g, b: tmpColor.b });
    totalVerts += count;
    if (p.dispose !== false) p.geom.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const item of expanded) {
    const posAttr = item.g.getAttribute('position');
    const normAttr = item.g.getAttribute('normal');
    for (let i = 0; i < item.count; i++) {
      const i3 = (offset + i) * 3;
      positions[i3] = posAttr.getX(i);
      positions[i3 + 1] = posAttr.getY(i);
      positions[i3 + 2] = posAttr.getZ(i);

      normals[i3] = normAttr.getX(i);
      normals[i3 + 1] = normAttr.getY(i);
      normals[i3 + 2] = normAttr.getZ(i);

      colors[i3] = item.r;
      colors[i3 + 1] = item.gr;
      colors[i3 + 2] = item.b;
    }
    offset += item.count;
    item.g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Creates a clean procedural canvas texture for the sunny Indian/Asian rush-hour asphalt road.
 */
export function createRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Warm sun-baked asphalt base
  ctx.fillStyle = '#383d4a';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle gritty tire wear bands
  ctx.fillStyle = 'rgba(20, 24, 32, 0.25)';
  ctx.fillRect(42, 0, 32, 512);
  ctx.fillRect(112, 0, 32, 512);
  ctx.fillRect(182, 0, 32, 512);

  // Outer yellow-orange painted shoulder stripes
  ctx.fillStyle = '#f5b82e';
  ctx.fillRect(8, 0, 8, 512);
  ctx.fillRect(240, 0, 8, 512);

  // Crisp dashed white lane dividers
  ctx.fillStyle = '#f7f4eb';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(88, y, 6, 34);
    ctx.fillRect(162, y, 6, 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
