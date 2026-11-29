import * as THREE from 'three';

/** Расстояния вдоль руки от плеча (как в scripts/build-body.mjs). */
const ELBOW = 0.255, WRIST = 0.487;

/**
 * Добавляет телу кости кистей Hand_L/R прямо при загрузке — файл модели не меняется.
 * Часть веса предплечья ниже запястья переходит на новую кость, чтобы кисть могла сгибаться.
 * Одежду это не затрагивает: рукава заканчиваются выше запястья.
 */
export function addHandBones(scene: THREE.Object3D): void {
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
  scene.updateMatrixWorld(true);

  for (const side of ['L', 'R']) {
    const arm = scene.getObjectByName(`Arm_${side}`);
    const forearm = scene.getObjectByName(`Forearm_${side}`) as THREE.Bone | undefined;
    if (!arm || !forearm || scene.getObjectByName(`Hand_${side}`)) continue;

    const hand = new THREE.Bone();
    hand.name = `Hand_${side}`;
    hand.position.set(0, -(WRIST - ELBOW), 0);
    forearm.add(hand);
    hand.updateMatrixWorld(true);

    const shoulder = arm.getWorldPosition(new THREE.Vector3());
    const axis = forearm.getWorldPosition(new THREE.Vector3()).sub(shoulder).normalize();
    const done = new Set<THREE.BufferAttribute | THREE.InterleavedBufferAttribute>(); // атрибуты общие у частей тела
    const v = new THREE.Vector3();

    for (const mesh of meshes) {
      const { skeleton } = mesh;
      const from = skeleton.bones.indexOf(forearm);
      if (from < 0) continue;
      const to = skeleton.bones.length;
      const inverse = hand.matrix.clone().invert().multiply(skeleton.boneInverses[from]);
      mesh.bind(new THREE.Skeleton([...skeleton.bones, hand], [...skeleton.boneInverses, inverse]), mesh.bindMatrix);

      const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
      if (done.has(skinIndex)) continue;
      done.add(skinIndex);
      for (let i = 0; i < position.count; i++) {
        const s = v.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix).sub(shoulder).dot(axis);
        const t = THREE.MathUtils.smoothstep(s, WRIST - 0.022, WRIST + 0.016);
        if (t <= 0) continue;
        const joints = [0, 1, 2, 3].map((k) => skinIndex.getComponent(i, k));
        const weights = [0, 1, 2, 3].map((k) => skinWeight.getComponent(i, k));
        const src = joints.findIndex((j, k) => j === from && weights[k] > 0);
        if (src < 0) continue;
        let free = weights.findIndex((w) => w === 0);
        const moved = weights[src] * t;
        if (free < 0) { // все четыре слота заняты — переносим вес целиком
          if (t > 0.5) skinIndex.setComponent(i, src, to);
          continue;
        }
        skinWeight.setComponent(i, src, weights[src] - moved);
        skinIndex.setComponent(i, free, to);
        skinWeight.setComponent(i, free, moved);
      }
      skinIndex.needsUpdate = true; skinWeight.needsUpdate = true;
    }
  }
}
