/**
 * Процедурный генератор оригинальных GLB-деталей аватара nmchv.
 *
 * Запуск: npm run models
 *
 * Контракт моделей (см. MODEL_REQUIREMENTS.md):
 *  - base/base_01.glb содержит узлы-слоты: slot_hair, slot_eyes, slot_ears, slot_teeth (внутри головы)
 *    и slot_clothing (корень). Узлы Head, Arm_L/R, Forearm_L/R — для анимации.
 *  - Все детали головы моделируются в локальных координатах центра головы.
 *  - Узел с именем "attach__<ИмяУзла>" (двоеточие нельзя: GLTFLoader вычищает его из имён) внутри детали переносится в указанный узел базы (рукава и т.п.).
 *  - Материал с именем "skin" перекрашивается выбором цвета кожи.
 *
 * Это замена до появления ручной работы в Blender: формат и контракт те же,
 * поэтому GLB можно подменять без изменения кода.
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// --- полифил FileReader для GLTFExporter в Node ---
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); this.onload?.(); });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,` + Buffer.from(b).toString('base64');
      this.onloadend?.(); this.onload?.();
    });
  }
};

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../public/models');

// ---------- помощники ----------
const matCache = new Map();
function mat(name, color, o = {}) {
  const key = name + color + JSON.stringify(o);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    name, color: new THREE.Color(color),
    roughness: o.roughness ?? 0.55, metalness: o.metalness ?? 0.0,
    emissive: new THREE.Color(o.emissive ?? '#000000'), emissiveIntensity: o.emissiveIntensity ?? 1,
    side: o.double ? THREE.DoubleSide : THREE.FrontSide,
  });
  matCache.set(key, m);
  return m;
}
const SKIN = () => mat('skin', '#e8c3a8', { roughness: 0.6 });

function mesh(name, geo, material, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0] } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.name = name; m.position.set(...p); m.scale.set(...s); m.rotation.set(...r);
  return m;
}
const sphere = (w = 24, h = 16) => new THREE.SphereGeometry(1, w, h);
const cyl = (rt, rb, h, seg = 20) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r, h, seg = 12) => new THREE.ConeGeometry(r, h, seg);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
function group(name, p = [0, 0, 0]) { const g = new THREE.Group(); g.name = name; g.position.set(...p); return g; }

// Полуоси головы
const HA = 0.115, HB = 0.131, HC = 0.125;

async function save(rel, obj) {
  const scene = new THREE.Scene();
  scene.add(obj);
  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(scene, { binary: true });
  const out = resolve(ROOT, rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, Buffer.from(glb));
  console.log('✓', rel, (glb.byteLength / 1024).toFixed(1) + ' KB');
}

// ---------- БАЗОВОЕ ТЕЛО ----------
function buildBase() {
  const root = group('Avatar');
  const skin = SKIN();
  const lips = mat('lips', '#c27580', { roughness: 0.4 });
  const brow = mat('brow', '#20232c', { roughness: 0.8 });
  const mouthIn = mat('mouth_inner', '#2a0f16', { roughness: 0.9 });
  const under = mat('base_layer', '#15181f', { roughness: 0.7 });

  // Торс
  const body = group('Body');
  const torsoPts = [[0.001, 0.86], [0.12, 0.88], [0.145, 0.98], [0.122, 1.1], [0.145, 1.26], [0.168, 1.34], [0.1, 1.42], [0.001, 1.44]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  body.add(mesh('torso', new THREE.LatheGeometry(torsoPts, 28), skin, { s: [1.38, 1, 0.82] }));
  body.add(mesh('hips', sphere(), under, { p: [0, 0.9, 0], s: [0.2, 0.11, 0.14] }));
  body.add(mesh('neck', cyl(0.046, 0.054, 0.1), skin, { p: [0, 1.43, 0] }));
  root.add(body);

  // Ноги
  for (const [side, x] of [['L', 0.09], ['R', -0.09]]) {
    const leg = group(`Leg_${side}`, [x, 0.9, 0]);
    leg.add(mesh('thigh', cyl(0.088, 0.064, 0.44), skin, { p: [0, -0.22, 0] }));
    leg.add(mesh('knee', sphere(), skin, { p: [0, -0.44, 0], s: [0.064, 0.064, 0.064] }));
    leg.add(mesh('shin', cyl(0.062, 0.046, 0.4), skin, { p: [0, -0.64, 0] }));
    leg.add(mesh('foot', sphere(), skin, { p: [0, -0.855, 0.03], s: [0.056, 0.034, 0.1] }));
    root.add(leg);
  }

  // Руки (иерархия для анимации)
  for (const [side, sx, rest] of [['L', 1, 0.12], ['R', -1, -0.12]]) {
    const arm = group(`Arm_${side}`, [sx * 0.245, 1.35, 0]);
    arm.rotation.z = rest;
    arm.add(mesh('shoulder', sphere(), skin, { s: [0.062, 0.062, 0.062] }));
    arm.add(mesh('upper_arm', cyl(0.054, 0.043, 0.27), skin, { p: [0, -0.135, 0] }));
    const fore = group(`Forearm_${side}`, [0, -0.27, 0]);
    fore.add(mesh('elbow', sphere(), skin, { s: [0.045, 0.045, 0.045] }));
    fore.add(mesh('forearm', cyl(0.043, 0.034, 0.25), skin, { p: [0, -0.125, 0] }));
    fore.add(mesh('hand', sphere(), skin, { p: [0, -0.29, 0.005], s: [0.042, 0.058, 0.03] }));
    arm.add(fore);
    root.add(arm);
  }

  // Голова
  const head = group('Head', [0, 1.46, 0]);
  head.scale.setScalar(1.32);
  const hc = group('HeadCenter', [0, 0.105, 0]);
  hc.add(mesh('skull', sphere(40, 28), skin, { s: [HA, HB, HC] }));
  // подбородок/челюсть — более «острый» силуэт
  hc.add(mesh('jaw', sphere(28, 18), skin, { p: [0, -0.07, 0.012], s: [0.088, 0.07, 0.098] }));
  hc.add(mesh('nose', cone(0.013, 0.03, 10), skin, { p: [0, -0.016, 0.122], r: [Math.PI / 2 - 0.25, 0, 0] }));
  hc.add(mesh('nose_tip', sphere(12, 8), skin, { p: [0, -0.026, 0.128], s: [0.012, 0.01, 0.011] }));
  // рот
  hc.add(mesh('mouth_inner', sphere(16, 10), mouthIn, { p: [0, -0.0555, 0.111], s: [0.025, 0.009, 0.009] }));
  hc.add(mesh('lip_upper', sphere(16, 10), lips, { p: [0, -0.047, 0.113], s: [0.026, 0.0065, 0.008] }));
  hc.add(mesh('lip_lower', sphere(16, 10), lips, { p: [0, -0.064, 0.112], s: [0.023, 0.0075, 0.008] }));
  // брови
  for (const sx of [1, -1]) {
    hc.add(mesh(`brow_${sx > 0 ? 'L' : 'R'}`, box(0.04, 0.007, 0.01), brow, { p: [sx * 0.044, 0.05, 0.111], r: [-0.1, 0, sx * -0.12] }));
  }
  // слоты для сменных деталей
  for (const s of ['hair', 'eyes', 'ears', 'teeth']) hc.add(group(`slot_${s}`));
  head.add(hc);
  root.add(head);
  root.add(group('slot_clothing'));
  return root;
}

// ---------- ГЛАЗА ----------
function buildEyes(variant) {
  const g = group('eyes');
  const cfg = variant === 1
    ? { sclera: '#f4f6fb', iris: '#4a7fc9', pupil: '#0a0d14', emissive: '#000000', slit: false }
    : { sclera: '#0c0e14', iris: '#ffb347', pupil: '#2a1200', emissive: '#ff9a1f', slit: true };
  for (const sx of [1, -1]) {
    const eye = group(`eye_${sx > 0 ? 'L' : 'R'}`, [sx * 0.043, 0.012, 0.092]);
    eye.add(mesh('sclera', sphere(20, 14), mat('sclera', cfg.sclera, { roughness: 0.25 }), { s: [0.03, 0.03, 0.03] }));
    eye.add(mesh('iris', sphere(20, 12), mat('iris', cfg.iris, { roughness: 0.2, emissive: cfg.emissive, emissiveIntensity: 0.9 }),
      { p: [0, 0, 0.0235], s: [0.0205, 0.0205, 0.008] }));
    eye.add(mesh('pupil', sphere(16, 10), mat('pupil', cfg.pupil, { roughness: 0.2 }),
      { p: [0, 0, 0.0295], s: cfg.slit ? [0.0045, 0.017, 0.004] : [0.0095, 0.0095, 0.004] }));
    eye.add(mesh('glint', sphere(8, 6), mat('glint', '#ffffff', { emissive: '#ffffff', roughness: 0.1 }),
      { p: [0.008, 0.009, 0.0315], s: [0.0045, 0.0045, 0.002] }));
    g.add(eye);
  }
  return g;
}

// ---------- УШИ ----------
function buildEars(variant) {
  const g = group('ears');
  const skin = SKIN();
  for (const sx of [1, -1]) {
    const n = sx > 0 ? 'L' : 'R';
    if (variant === 1) {
      g.add(mesh(`ear_${n}`, sphere(14, 10), skin, { p: [sx * 0.116, -0.004, -0.004], s: [0.012, 0.027, 0.019], r: [0, 0, sx * 0.1] }));
    } else {
      const e = group(`ear_${n}`, [sx * 0.112, 0.012, -0.004]);
      e.add(mesh('ear_base', sphere(14, 10), skin, { s: [0.012, 0.024, 0.018] }));
      e.add(mesh('ear_tip', cone(0.02, 0.11, 14), skin, { p: [sx * 0.035, 0.04, 0], r: [0, 0, -sx * 1.05] }));
      e.add(mesh('ear_stud', sphere(10, 8), mat('accent', '#5b8def', { emissive: '#5b8def', emissiveIntensity: 1.2, metalness: 0.4, roughness: 0.3 }),
        { p: [sx * 0.012, -0.012, 0.012], s: [0.006, 0.006, 0.006] }));
      g.add(e);
    }
  }
  return g;
}

// ---------- ЗУБЫ ----------
function buildTeeth(variant) {
  const g = group('teeth');
  const m = mat('teeth', '#f6f4ee', { roughness: 0.3 });
  for (let i = -3; i <= 3; i++) {
    const fang = variant === 2 && (i === -2 || i === 2);
    if (fang) continue;
    g.add(mesh(`tooth_${i}`, box(0.0075, 0.0085, 0.004), m, { p: [i * 0.0085, -0.0505, 0.1135 - Math.abs(i) * 0.0009] }));
  }
  if (variant === 2) {
    for (const i of [-2, 2]) {
      g.add(mesh(`fang_${i}`, cone(0.0052, 0.02, 8), m, { p: [i * 0.0095, -0.0555, 0.1135], r: [Math.PI, 0, 0] }));
    }
  }
  return g;
}

// ---------- ВОЛОСЫ ----------
function hairCap(m, { tilt = -0.5, theta = 1.75, scale = 1.07, y = 0.012 } = {}) {
  const geo = new THREE.SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, theta);
  return mesh('cap', geo, m, { p: [0, y, -0.004], s: [HA * scale, HB * scale, HC * scale], r: [tilt, 0, 0] });
}
function buildHair(variant) {
  const g = group('hair');
  if (variant === 1) {
    // Короткая гладкая стрижка с чёлкой набок
    const m = mat('hair', '#1b2030', { roughness: 0.35, metalness: 0.15, double: true });
    g.add(hairCap(m, { tilt: -0.55, theta: 1.8 }));
    g.add(mesh('fringe', sphere(20, 12), m, { p: [0.03, 0.098, 0.082], s: [0.075, 0.03, 0.045], r: [0.55, 0, -0.3] }));
    g.add(mesh('side_L', sphere(16, 10), m, { p: [0.1, 0.045, -0.015], s: [0.026, 0.05, 0.07] }));
    g.add(mesh('side_R', sphere(16, 10), m, { p: [-0.1, 0.045, -0.015], s: [0.026, 0.05, 0.07] }));
  } else if (variant === 2) {
    // Высокий хвост с кольцом
    const m = mat('hair', '#d9deea', { roughness: 0.3, metalness: 0.2, double: true });
    g.add(hairCap(m, { tilt: -0.5, theta: 1.78 }));
    g.add(mesh('bang', sphere(20, 12), m, { p: [0, 0.1, 0.082], s: [0.1, 0.026, 0.04], r: [0.5, 0, 0] }));
    const ring = mesh('ring', new THREE.TorusGeometry(0.022, 0.006, 8, 20), mat('accent', '#5b8def', { emissive: '#5b8def', emissiveIntensity: 1.3, metalness: 0.5, roughness: 0.3 }),
      { p: [0, 0.115, -0.085], r: [Math.PI / 2 - 0.5, 0, 0] });
    g.add(ring);
    const tail = group('ponytail', [0, 0.115, -0.085]);
    tail.rotation.x = 0.55;
    tail.add(mesh('tail_a', cone(0.028, 0.2, 14), m, { p: [0, -0.1, 0], r: [Math.PI, 0, 0] }));
    tail.add(mesh('tail_b', sphere(14, 10), m, { p: [0, 0.0, 0], s: [0.03, 0.03, 0.03] }));
    g.add(tail);
  } else {
    // Ирокез с шипами
    const m = mat('hair', '#4f86f0', { roughness: 0.3, metalness: 0.1, emissive: '#16346b', emissiveIntensity: 0.6, double: true });
    const stub = mat('hair_stub', '#222735', { roughness: 0.8, double: true });
    g.add(hairCap(stub, { tilt: -0.45, theta: 1.55, scale: 1.02 }));
    const N = 8;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const ang = -0.9 + t * 2.1; // от лба к затылку
      const y = 0.015 + Math.cos(ang) * 0.128, z = 0.005 + Math.sin(ang) * 0.12;
      const h = 0.07 + Math.sin(t * Math.PI) * 0.06;
      g.add(mesh(`spike_${i}`, cone(0.02, h, 8), m, { p: [0, y + Math.cos(ang) * h * 0.4, z + Math.sin(ang) * h * 0.4], r: [ang, 0, 0] }));
    }
  }
  return g;
}

// ---------- ОДЕЖДА ----------
function buildClothing(variant) {
  const g = group('clothing');
  const cfg = variant === 1
    ? { main: '#33405e', trim: '#5b8def', pants: '#1c202b', boots: '#10131a', metal: 0.2 }
    : { main: '#e8eaf0', trim: '#2a2f3d', pants: '#9aa2b6', boots: '#f1f2f5', metal: 0.1 };
  const main = mat('cloth_main', cfg.main, { roughness: 0.55, metalness: cfg.metal, double: true });
  const trim = mat('cloth_trim', cfg.trim, { roughness: 0.35, metalness: 0.3, emissive: variant === 1 ? cfg.trim : '#000000', emissiveIntensity: 0.55 });
  const pants = mat('cloth_pants', cfg.pants, { roughness: 0.65 });
  const boots = mat('cloth_boots', cfg.boots, { roughness: 0.5 });

  // торс (чуть крупнее базового)
  const pts = [[0.001, 0.84], [0.128, 0.86], [0.152, 0.98], [0.132, 1.12], [0.148, 1.27], [0.172, 1.35], [0.115, 1.41], [0.062, 1.43], [0.001, 1.43]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  g.add(mesh('torso_cloth', new THREE.LatheGeometry(pts, 28), main, { s: [1.38, 1, 0.84] }));
  // воротник / акцент
  g.add(mesh('collar', new THREE.TorusGeometry(0.062, 0.016, 10, 24), variant === 1 ? trim : main, { p: [0, 1.425, 0], r: [Math.PI / 2, 0, 0] }));
  // полоса-акцент на груди
  g.add(mesh('chest_stripe', box(0.26, 0.014, 0.01), trim, { p: [0, 1.17, 0.12] }));
  if (variant === 2) {
    g.add(mesh('hood_pocket', box(0.22, 0.08, 0.02), main, { p: [0, 0.98, 0.12] }));
    g.add(mesh('hood_back', sphere(16, 10), main, { p: [0, 1.4, -0.07], s: [0.1, 0.06, 0.05] }));
  } else {
    g.add(mesh('shoulder_plate_L', sphere(16, 10), trim, { p: [0.235, 1.4, 0], s: [0.08, 0.028, 0.075], r: [0, 0, -0.35] }));
    g.add(mesh('shoulder_plate_R', sphere(16, 10), trim, { p: [-0.235, 1.4, 0], s: [0.08, 0.028, 0.075], r: [0, 0, 0.35] }));
  }
  // штаны
  g.add(mesh('hips_cloth', sphere(), pants, { p: [0, 0.9, 0], s: [0.225, 0.125, 0.16] }));
  g.add(mesh('belt', cyl(0.145, 0.15, 0.04, 28), trim, { p: [0, 0.9, 0], s: [1.38, 1, 0.84] }));
  for (const sx of [1, -1]) {
    const x = sx * 0.09;
    g.add(mesh(`pant_thigh_${sx}`, cyl(0.098, 0.072, 0.45, 18), pants, { p: [x, 0.68, 0] }));
    g.add(mesh(`pant_shin_${sx}`, cyl(0.072, 0.056, 0.4, 18), pants, { p: [x, 0.26, 0] }));
    g.add(mesh(`boot_${sx}`, sphere(16, 10), boots, { p: [x, 0.04, 0.03], s: [0.07, 0.048, 0.12] }));
    g.add(mesh(`boot_top_${sx}`, cyl(0.064, 0.066, 0.1, 16), boots, { p: [x, 0.11, 0] }));
  }
  // рукава — крепятся к рукам базы
  for (const n of ['L', 'R']) {
    const up = group(`attach__Arm_${n}`);
    up.add(mesh('sleeve_upper', cyl(0.068, 0.056, 0.27, 16), main, { p: [0, -0.135, 0] }));
    up.add(mesh('sleeve_shoulder', sphere(14, 10), main, { s: [0.07, 0.07, 0.07] }));
    g.add(up);
    const lo = group(`attach__Forearm_${n}`);
    lo.add(mesh('sleeve_lower', cyl(0.052, variant === 1 ? 0.045 : 0.056, 0.19, 16), main, { p: [0, -0.095, 0] }));
    lo.add(mesh('cuff', cyl(0.048, 0.048, 0.03, 16), trim, { p: [0, -0.2, 0] }));
    g.add(lo);
  }
  return g;
}

// ---------- запуск ----------
const jobs = [
  ['base/base_01.glb', buildBase()],
  ['eyes/eyes_01.glb', buildEyes(1)], ['eyes/eyes_02.glb', buildEyes(2)],
  ['ears/ears_01.glb', buildEars(1)], ['ears/ears_02.glb', buildEars(2)],
  ['teeth/teeth_01.glb', buildTeeth(1)], ['teeth/teeth_02.glb', buildTeeth(2)],
  ['hair/hair_01.glb', buildHair(1)], ['hair/hair_02.glb', buildHair(2)], ['hair/hair_03.glb', buildHair(3)],
  ['clothing/clothing_01.glb', buildClothing(1)], ['clothing/clothing_02.glb', buildClothing(2)],
];
for (const [rel, obj] of jobs) await save(rel, obj);
