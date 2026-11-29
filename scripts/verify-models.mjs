/**
 * Проверка моделей: контракт узлов, бюджеты треугольников, посадка тела под одеждой.
 * Запуск: npm run models:verify
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { THREE, triCount } from './lib/kit.mjs';
import { MODELS_ROOT } from './lib/runtime.mjs';
import { DESIGNS } from './models/eye-designs.mjs';
import { HAIR } from './models/hair-designs.mjs';
import { buildPackHair } from './models/hair-pack.mjs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildEyes } from './models/eyes.mjs';
import { buildEars } from './models/ears.mjs';
import { createPack } from './models/clothing-pack.mjs';
import { EAR_VARIANTS } from './models/head.mjs';
import { buildTeeth, TEETH_VARIANTS } from './models/teeth.mjs';
import { LIPS, buildLips } from './models/lips.mjs';
import { buildHair } from './models/hair.mjs';

let failed = 0;
const ok = (c, msg) => { if (!c) { failed++; console.log('  ✗', msg); } return c; };

/** Читает готовый GLB (тело и одежда проверяются по файлам, а не по коду генератора). */
async function loadGLB(rel) {
  const buf = readFileSync(resolve(MODELS_ROOT, rel));
  const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return (await new GLTFLoader().parseAsync(data, '')).scene;
}

// ---- контракт и бюджеты ----
const base = await loadGLB('base/base_01.glb');
const need = ['Head', 'HeadCenter', 'slot_hair', 'slot_eyes', 'slot_ears', 'slot_lips', 'slot_teeth', 'slot_clothing', 'Body', 'Arm_L', 'Arm_R', 'Forearm_L', 'Forearm_R', 'Leg_L', 'Leg_R'];
console.log('Контракт базы');
for (const n of need) ok(base.getObjectByName(n), `нет узла ${n}`);
let skinMats = 0; base.traverse((o) => { if (o.isMesh && o.material.name === 'skin') skinMats++; });
ok(skinMats > 0, 'нет материала skin');
const hc = base.getObjectByName('HeadCenter');
ok(['slot_hair', 'slot_eyes', 'slot_ears', 'slot_lips', 'slot_teeth'].every((n) => base.getObjectByName(n).parent === hc), 'слоты головы должны быть внутри HeadCenter');

const budget = (name, obj, max) => { const t = triCount(obj); ok(t <= max, `${name}: ${t} > ${max}`); console.log(`  ${name.padEnd(14)} ${String(t).padStart(6)} / ${max}`); };
console.log('Бюджеты треугольников');
budget('base_01', base, 45000);
for (const v of [1, 2]) budget(`eyes_0${v}`, buildEyes(v), 3500);
for (const v of EAR_VARIANTS) {
  const r = buildEars(v); budget(`ears_0${v}`, r, 7000);
  ok(r.getObjectByName('ear_L') && r.getObjectByName('ear_R'), `ears_0${v}: нужны ear_L/ear_R`);
  ok(existsSync(resolve(MODELS_ROOT, `ears/ears_0${v}.glb`)), `нет файла ears_0${v}.glb (npm run models)`);
}
for (const v of TEETH_VARIANTS) {
  budget(`teeth_0${v}`, buildTeeth(v), 3000);
  ok(existsSync(resolve(MODELS_ROOT, `teeth/teeth_0${v}.glb`)), `нет файла teeth_0${v}.glb (npm run models)`);
}
for (const v of [1, 2, 3]) budget(`hair_0${v}`, buildHair(v), 3000);
for (const v of [1, 2]) {
  const e = buildEyes(v);
  ok(e.getObjectByName('eye_L') && e.getObjectByName('eye_R'), `eyes_0${v}: нужны eye_L/eye_R`);
}

// ---- текстурные глаза ----
console.log('Текстурные глаза');
for (const d of DESIGNS) {
  const file = resolve(MODELS_ROOT, `eyes/${d.id}.glb`);
  if (!ok(existsSync(file), `нет файла ${d.id}.glb (npm run models)`)) continue;
  const buf = readFileSync(file);
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
  ok(['eye_L', 'eye_R'].every((n) => json.nodes.some((x) => x.name === n)), `${d.id}: нужны eye_L/eye_R`);
  ok(buf.readUInt32LE(8) === buf.length, `${d.id}: неверная длина GLB`);
  ok(buf.length <= 512 * 1024, `${d.id}: файл больше 512 КБ`);
  ok(existsSync(resolve(MODELS_ROOT, `eyes/thumbs/${d.id}.png`)), `${d.id}: нет миниатюры`);
}
console.log(`  проверено: ${DESIGNS.length}`);

// ---- пак причёсок ----
console.log('Пак причёсок');
for (const d of HAIR) {
  const o = buildPackHair(d);
  let eye = 0, bad = 0;
  o.traverse((m) => {
    if (!m.isMesh) return;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i);
      if (![x, y, z].every(Number.isFinite)) bad++;
      else if (x > 0.022 && x < 0.083 && y > -0.044 && y < 0.004 && z > 0.085) eye++; // прорезь глаза
    }
  });
  ok(!bad, `${d.id}: некорректные координаты`);
  ok(!eye, `${d.id}: волосы перекрывают глаза (${eye} вершин)`);
  ok(triCount(o) <= 40000, `${d.id}: больше 40k треугольников (${triCount(o)})`);
  const file = resolve(MODELS_ROOT, `hair/${d.id}.glb`);
  if (ok(existsSync(file), `нет файла ${d.id}.glb (npm run models)`)) ok(statSync(file).size <= 1024 * 1024, `${d.id}: файл больше 1 МБ`);
  ok(existsSync(resolve(MODELS_ROOT, `hair/thumbs/${d.id}.png`)), `${d.id}: нет миниатюры`);
}
console.log(`  проверено: ${HAIR.length}`);

// ---- губы и сочетания с зубами ----
console.log('Пак губ');
for (const d of LIPS) {
  const lips = buildLips(d);
  ok(triCount(lips) <= 6000, `${d.id}: больше 6k треугольников (${triCount(lips)})`);
  const lift = lips.userData.teethLift;
  ok(Number.isFinite(lift) && Math.abs(lift) < 0.002, `${d.id}: некорректный teethLift`);
  const surf = lips.getObjectByName('lips_surface');
  surf.material.side = THREE.DoubleSide; lips.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), q = new THREE.Vector3();
  for (const v of TEETH_VARIANTS) { // каждый зуб должен хотя бы частично выступать перед губами
    const teeth = buildTeeth(v); teeth.position.z = lift; teeth.updateMatrixWorld(true);
    teeth.traverse((m) => {
      if (!m.isMesh) return;
      const p = m.geometry.attributes.position; let seen = 0;
      for (let i = 0; i < p.count; i++) {
        q.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        ray.set(new THREE.Vector3(q.x, q.y, 0.6), new THREE.Vector3(0, 0, -1));
        const hit = ray.intersectObject(surf, false)[0];
        if (!hit || q.z > hit.point.z + 0.0001) seen++;
      }
      ok(seen / p.count >= 0.05, `${d.id} + teeth_0${v}: «${m.name}» скрыт губами`);
    });
  }
  const file = resolve(MODELS_ROOT, `lips/${d.id}.glb`);
  if (ok(existsSync(file), `нет файла ${d.id}.glb (npm run models)`)) ok(statSync(file).size <= 256 * 1024, `${d.id}: файл больше 256 КБ`);
  ok(existsSync(resolve(MODELS_ROOT, `lips/thumbs/${d.id}.png`)), `${d.id}: нет миниатюры`);
}
console.log(`  проверено: ${LIPS.length}`);

/** Зоны, которые каждый образ обязан закрывать (задаются в models/clothing-pack.mjs). */
const COVER = Object.fromEntries(Object.entries(createPack({})).map(([id, s]) => [id, s.cover]));
/** Проверяем всё, что объявлено в паке, плюс две базовые вещи. */
const ASSETS_CLOTHING = () => ['clothing_01', 'clothing_02', ...Object.keys(COVER)];

// ---- одежда: кости, бюджет и посадка ----
console.log('Одежда');
const skinned = (root) => { const list = []; root.traverse((o) => { if (o.isSkinnedMesh) list.push(o); }); return list; };
const bodyMeshes = skinned(base);
ok(bodyMeshes.length > 0, 'у тела нет скелета');
const bodyBones = new Set(bodyMeshes[0]?.skeleton.bones.map((b) => b.name));
base.updateMatrixWorld(true);
const DEFAULT_COVER = { torso: [0.96, 1.30], legs: [[0.20, 0.44], [0.52, 0.72]], reach: 0.08 };
const clothingIds = ASSETS_CLOTHING();
for (const id of clothingIds) {
  const cover = COVER[id] ?? DEFAULT_COVER; // у шорт, юбок и топов часть тела открыта намеренно
  if (!ok(existsSync(resolve(MODELS_ROOT, `clothing/${id}.glb`)), `нет файла ${id}.glb (npm run models:body)`)) continue;
  const cloth = await loadGLB(`clothing/${id}.glb`);
  budget(id, cloth, 8000);
  const meshes = skinned(cloth);
  ok(meshes.length > 0, `${id}: нет скелета`);
  for (const m of meshes) for (const b of m.skeleton.bones) ok(bodyBones.has(b.name), `${id}: в теле нет кости ${b.name}`);
  cloth.updateMatrixWorld(true);
  const targets = meshes.map((m) => {
    const t = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    t.matrixAutoUpdate = false; t.matrixWorld.copy(m.matrixWorld); return t;
  });
  // из точек тела под одеждой луч по нормали должен упираться в ткань
  const ray = new THREE.Raycaster(), p = new THREE.Vector3(), n = new THREE.Vector3();
  let bad = 0, total = 0;
  for (const m of bodyMeshes) {
    const P = m.geometry.attributes.position, N = m.geometry.attributes.normal;
    for (let i = 0; i < P.count; i += 3) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      const x = Math.abs(p.x), y = p.y;
      const torso = x < 0.09 && y > cover.torso[0] && y < cover.torso[1];
      const legs = x < 0.17 && cover.legs.some(([a, b]) => y > a && y < b);
      if (!torso && !legs) continue;
      if (legs && Math.sign(n.x) !== Math.sign(p.x)) continue; // внутренняя сторона ног: луч уходит в соседнюю штанину
      total++;
      ray.set(p, n); ray.far = cover.reach;
      if (!ray.intersectObjects(targets, false).length) bad++;
    }
  }
  const pct = (bad / Math.max(1, total)) * 100;
  console.log(`  ${id}: прорезей ${bad} из ${total} точек (${pct.toFixed(2)}%)`);
  ok(total > 50 && pct < 0.5, `${id}: тело прорезает одежду`);
}
console.log(failed ? `\nПРОВАЛЕНО: ${failed}` : '\nВсе проверки пройдены');
process.exit(failed ? 1 : 0);
