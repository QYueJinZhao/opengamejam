import * as THREE from 'three';

// Ground actors share the same skin and sampled poses. Each instance selects its
// own pair of frames, so phases stay independent without one draw per commuter.
export function createCommuterBatch(gltf, capacity) {
  let skin;
  gltf?.scene.traverse((node) => { if (node.isSkinnedMesh) skin = node; });
  const clips = Object.fromEntries(['idle', 'run'].map((pose) =>
    [pose, THREE.AnimationClip.findByName(gltf?.animations ?? [], `anim_${pose}`)]));
  if (!skin || !clips.idle?.duration || !clips.run?.duration) return null;

  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(skin, true);
  const center = bounds.getCenter(new THREE.Vector3());
  const normalization = 1.65 / (bounds.max.y - bounds.min.y);
  const toe = scene.getObjectByName('L_ToeBase');
  const foot = scene.getObjectByName('L_Foot');
  const travel = toe && foot ? toe.getWorldPosition(new THREE.Vector3()).sub(foot.getWorldPosition(new THREE.Vector3())) :
    new THREE.Vector3(0, 0, 1);
  const alignment = new THREE.Matrix4().makeRotationY(-Math.atan2(travel.x, travel.z))
    .multiply(new THREE.Matrix4().makeScale(normalization, normalization, normalization))
    .multiply(new THREE.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z));
  const base = alignment.multiply(skin.matrixWorld);
  const bind = skin.bindMatrix.clone();
  const bindInverse = skin.bindMatrixInverse.clone();
  const width = skin.skeleton.bones.length * 4;
  const ranges = {};
  let rows = 0;
  for (const [pose, clip] of Object.entries(clips)) {
    const count = Math.max(2, Math.ceil(clip.duration * 15));
    ranges[pose] = { start: rows, count, duration: clip.duration };
    rows += count;
  }
  const table = new Float32Array(width * rows * 4);
  const mixer = new THREE.AnimationMixer(scene);
  for (const [pose, clip] of Object.entries(clips)) {
    const { start, count } = ranges[pose];
    const action = mixer.clipAction(clip).play();
    for (let i = 0; i < count; i += 1) {
      mixer.setTime(i * clip.duration / count);
      scene.updateMatrixWorld(true);
      skin.skeleton.update();
      table.set(skin.skeleton.boneMatrices, (start + i) * width * 4);
    }
    action.stop();
  }
  mixer.uncacheRoot(scene);

  const poses = new THREE.DataTexture(table, width, rows, THREE.RGBAFormat, THREE.FloatType);
  poses.needsUpdate = true;
  const frames = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  frames.setUsage(THREE.DynamicDrawUsage);
  const shirts = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  shirts.setUsage(THREE.DynamicDrawUsage);
  const geometry = skin.geometry.clone();
  geometry.setAttribute('commuterFrames', frames);
  geometry.setAttribute('commuterShirt', shirts);
  const material = skin.material.clone();
  material.defines = { ...material.defines, USE_SKINNING: '' };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.commuterPoses = { value: poses };
    shader.uniforms.bindMatrix = { value: bind };
    shader.uniforms.bindMatrixInverse = { value: bindInverse };
    shader.vertexShader = shader.vertexShader.replace('#include <skinning_pars_vertex>', `
      attribute vec3 commuterFrames;
      attribute vec3 commuterShirt;
      varying vec3 vCommuterShirt;
      uniform highp sampler2D commuterPoses;
      uniform mat4 bindMatrix;
      uniform mat4 bindMatrixInverse;
      mat4 getBoneMatrix(float index) {
        int x = int(index) * 4;
        int row = int(commuterFrames.x);
        int next = int(commuterFrames.y);
        float f = commuterFrames.z;
        return mat4(
          mix(texelFetch(commuterPoses, ivec2(x, row), 0), texelFetch(commuterPoses, ivec2(x, next), 0), f),
          mix(texelFetch(commuterPoses, ivec2(x+1, row), 0), texelFetch(commuterPoses, ivec2(x+1, next), 0), f),
          mix(texelFetch(commuterPoses, ivec2(x+2, row), 0), texelFetch(commuterPoses, ivec2(x+2, next), 0), f),
          mix(texelFetch(commuterPoses, ivec2(x+3, row), 0), texelFetch(commuterPoses, ivec2(x+3, next), 0), f));
      }
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vCommuterShirt = commuterShirt;
    `);
    shader.fragmentShader = 'varying vec3 vCommuterShirt;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 cloth = diffuseColor.rgb;
        float shirtMask = smoothstep(0.045, 0.19, cloth.b - cloth.r) *
          smoothstep(0.015, 0.08, cloth.g - cloth.r);
        float brightest = max(0.0001, max(max(vCommuterShirt.r, vCommuterShirt.g), vCommuterShirt.b));
        diffuseColor.rgb = mix(cloth, vCommuterShirt * max(cloth.b, cloth.g) / brightest, shirtMask);
      `);
  };
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = 'char_commuter';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  const placement = new THREE.Matrix4();
  const tint = new THREE.Color();
  return {
    mesh,
    add(pose, time, world, shirt) {
      const range = ranges[pose];
      if (!range || mesh.count >= capacity) return false;
      const cycle = ((time % range.duration) + range.duration) % range.duration;
      const frame = cycle * range.count / range.duration;
      const step = Math.floor(frame);
      frames.setXYZ(mesh.count, range.start + step, range.start + (step + 1) % range.count, frame - step);
      tint.set(shirt);
      shirts.setXYZ(mesh.count, tint.r, tint.g, tint.b);
      mesh.setMatrixAt(mesh.count, placement.multiplyMatrices(world, base));
      mesh.count += 1;
      return true;
    },
    end() {
      mesh.visible = mesh.count > 0;
      frames.needsUpdate = true;
      shirts.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
      poses.dispose();
    },
  };
}
