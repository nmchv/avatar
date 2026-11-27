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
import { buildBase } from './models/base.mjs';
import { buildEyes } from './models/eyes.mjs';
import { buildEars } from './models/ears.mjs';
import { buildTeeth } from './models/teeth.mjs';
import { LIPS, buildLips } from './models/lips.mjs';
import { buildHair } from './models/hair.mjs';
import { buildClothing } from './models/clothing.mjs';

let failed = 0;
const ok = (c, msg) => { if (!c) { failed++; console.log('  ✗', msg); } return c; };

// ---- контракт и бюджеты ----
const base = buildBase();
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
for (const v of [1, 2]) { budget(`eyes_0${v}`, buildEyes(v), 3500); budget(`ears_0${v}`, buildEars(v), 7000); budget(`teeth_0${v}`, buildTeeth(v), 3000); }
for (const v of [1, 2, 3]) budget(`hair_0${v}`, buildHair(v), 3000);
for (const v of [1, 2]) {
  const e = buildEyes(v);
  ok(e.getObjectByName('eye_L') && e.getObjectByName('eye_R'), `eyes_0${v}: нужны eye_L/eye_R`);
  const r = buildEars(v); ok(r.getObjectByName('ear_L') && r.getObjectByName('ear_R'), `ears_0${v}: нужны ear_L/ear_R`);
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
  for (const v of [1, 2]) { // каждый зуб должен хотя бы частично выступать перед губами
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

// ---- посадка под одеждой ----
function inside(point, meshes, ray) {
  const dirs = [new THREE.Vector3(0.577, 0.577, 0.577), new THREE.Vector3(-0.31, 0.9, 0.31).normalize(), new THREE.Vector3(0.2, -0.3, 0.93).normalize()];
  return meshes.some((m) => {
    let votes = 0;
    for (const d of dirs) { ray.set(point, d); if (ray.intersectObject(m, false).length % 2 === 1) votes++; }
    return votes >= 2;
  });
}
console.log('Посадка под одеждой');
for (const variant of [1, 2]) {
  const body = buildBase();
  const cloth = buildClothing(variant);
  const attach = [], clothMeshes = [];
  cloth.traverse((n) => { if (n.name.startsWith('attach__')) attach.push(n); if (n.isMesh) clothMeshes.push(n); });
  for (const c of attach) { c.parent.remove(c); body.getObjectByName(c.name.slice(8)).add(c); }
  body.getObjectByName('slot_clothing').add(cloth);
  body.updateMatrixWorld(true);
  const cm = clothMeshes.map((o) => {
    const p = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    p.matrixAutoUpdate = false; p.matrixWorld.copy(o.matrixWorld); return p;
  });
  const ray = new THREE.Raycaster();
  let bad = 0, total = 0; const byPart = {};
  const v = new THREE.Vector3();
  body.traverse((o) => {
    if (!o.isMesh || (o.material.name !== 'skin' && o.name !== 'briefs' && o.name !== 'briefs_leg')) return;
    const pos = o.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld);
      // зоны, закрытые одеждой
      let covered = false;
      if (o.name === 'torso') covered = v.y > 0.87 && v.y < 1.395;
      else if (o.name === 'briefs' || o.name === 'briefs_leg') covered = true;
      else if (o.name === 'leg') covered = v.y > 0.17 && v.y < 0.99;
      else if (o.name === 'arm') covered = true;
      else if (o.name === 'forearm') { const lp = new THREE.Vector3().fromBufferAttribute(pos, k); covered = lp.y > -0.185; }
      if (!covered) continue;
      total++;
      if (!inside(v.clone(), cm, ray)) { bad++; byPart[o.name] = (byPart[o.name] ?? 0) + 1; }
    }
  });
  const pct = ((bad / total) * 100).toFixed(2);
  console.log(`  clothing_0${variant}: прорезей ${bad} из ${total} вершин (${pct}%)`, bad ? JSON.stringify(byPart) : '');
  ok(bad / total < 0.005, `clothing_0${variant}: тело прорезает одежду (${pct}%)`);
}
console.log(failed ? `\nПРОВАЛЕНО: ${failed}` : '\nВсе проверки пройдены');
process.exit(failed ? 1 : 0);
