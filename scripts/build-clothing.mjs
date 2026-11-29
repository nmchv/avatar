/**
 * Одежда под тело base_01: clothing_01 (tech-куртка), clothing_02 (худи) и пак из models/clothing-pack.mjs.
 *
 * Запуск: npm run models:body (сначала тело, затем одежда).
 *
 * Каждая вещь — оболочка вокруг формы тела с запасом, обрезанная по краям (ворот, манжеты, подол).
 * Веса костей переносятся с поверхности тела, поэтому одежда гнётся так же, как тело, и не прорезается.
 * CharacterBuilder перепривязывает кости одежды к костям тела по именам.
 */
import { NodeIO, Document } from '@gltf-transform/core';
import { MeshoptSimplifier } from 'meshoptimizer';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BONES, smooth, lerp, G, smin, section, capped, cone, torsoSDF, legSDF, footSDF, armSDF, toArm,
  polygonize, neighbours, relax, project, gradient, compact,
} from './build-body.mjs';
import { createPack } from './models/clothing-pack.mjs';

const MODELS = fileURLToPath(new URL('../public/models/', import.meta.url));
const VOXEL = 0.0034;

const STYLES = {
  clothing_01: {
    hood: false, loose: 0,
    materials: {
      cloth_main: ['#2f3b5c', 0.52, 0.2], cloth_trim: ['#5b8def', 0.35, 0.3, 0.55], cloth_pants: ['#1b1f2a', 0.68, 0.05],
      cloth_boots: ['#12151d', 0.45, 0.15], cloth_sole: ['#c9d2e6', 0.6, 0.0],
    },
  },
  clothing_02: {
    hood: true, loose: 0.0035,
    materials: {
      cloth_main: ['#e6e8ee', 0.82, 0.0], cloth_trim: ['#9aa2b8', 0.85, 0.0], cloth_pants: ['#8f97ab', 0.78, 0.0],
      cloth_boots: ['#f1f2f5', 0.5, 0.05], cloth_sole: ['#2a2f3d', 0.65, 0.0],
    },
  },
};

const armLength = (x, y, z) => -toArm(Math.abs(x), y, z)[1];
const isSleeve = (x, y, z) => armSDF(Math.abs(x), y, z) < torsoSDF(x, y, z);

// ---------- верх ----------
function topSDF(style) {
  const { loose } = style;
  return (x, y, z) => {
    const ax = Math.abs(x);
    // корпус: тело с запасом; на талии ткань не повторяет изгиб, а свисает ровнее
    let torso = torsoSDF(x, Math.max(y, 0.90), z) - (0.0105 + loose);
    const drape = capped(section(x, z + 0.006, 0.128 + loose, 0.084 + loose, 0.084 + loose, 2.3), y, 0.93, 1.19, 0.05);
    torso = smin(torso, drape, 0.035);
    torso = Math.max(torso, 0.915 - y);
    // рукава: до запястья, свободнее к манжете, с мягкими складками у локтя
    const s = armLength(x, y, z);
    const folds = 0.0012 * Math.sin(s * 210) * G(s, 0, 0.275, 0, 0.040);
    const puff = 0.004 * smooth(0.28, 0.40, s) * (1 - smooth(0.425, 0.455, s));
    let sleeve = armSDF(ax, y, z) - (0.0095 + loose + puff + folds);
    sleeve = Math.max(sleeve, s - 0.475);
    let d = smin(torso, sleeve, 0.006 + 0.024 * smooth(1.20, 1.29, y));
    d -= 0.0014 * Math.sin(y * 190 + x * 25) * G(y, ax, 1.02, 0.09, 0.035, 0.06); // складки у пояса
    if (style.hood) {
      // капюшон, лежащий на спине, и валик вокруг шеи
      const k = smooth(1.215, 1.335, y);
      let hood = capped(section(x, z + 0.096, lerp(0.022, 0.100, k), 0.024, lerp(0.016, 0.029, k), 2.2), y, 1.222, 1.368, 0.020);
      hood += 0.0030 * G(x, y, 0, 1.30, 0.0050, 0.040); // центральный шов
      d = smin(d, hood, 0.007);
      const roll = Math.hypot(Math.hypot(x, (z + 0.014) * 1.05) - 0.064, y - 1.372 - 0.18 * Math.max(0, -z - 0.01) + 0.16 * Math.max(0, z - 0.02)) - 0.0135;
      d = smin(d, roll, 0.012);
      // карман-кенгуру
      if (z > 0) d -= 0.0045 * smooth(-0.004, 0.004, 0.078 - 0.45 * Math.max(0, y - 1.02) - ax) * smooth(-0.004, 0.004, y - 0.968) * smooth(-0.004, 0.004, 1.068 - y);
    }
    return d;
  };
}

// ---------- брюки ----------
function pantsSDF(style) {
  const g = 0.0070 + style.loose * 0.6;
  return (x, y, z) => {
    const ax = Math.abs(x);
    let leg = y < 1.0 ? legSDF(ax, y, z) - g : 1;
    // прямой низ штанин
    leg = smin(leg, cone(ax, y, z, [0.089, 0.47, -0.006], [0.097, 0.115, -0.014], 0.049 + style.loose, 0.0465 + style.loose), 0.02);
    let hips = y > 0.74 ? torsoSDF(x, y, z) - g : 1;
    hips = Math.max(hips, y - 1.01);
    let d = smin(hips, leg, 0.028 * smooth(0.75, 0.83, y) + 0.001);
    d -= 0.0016 * Math.sin(y * 160 + z * 40) * G(y, 0, 0.19, 0, 0.045); // складки у щиколотки
    d -= 0.0012 * Math.sin(y * 150) * G(y, 0, 0.47, 0, 0.035);          // и у колена
    return Math.max(d, 0.112 - y);
  };
}

// ---------- обувь ----------
function bootsSDF() {
  return (x, y, z) => {
    if (y > 0.2) return 1;
    const ax = Math.abs(x);
    let d = footSDF(ax, y, z) - 0.008;
    // общий мыс вместо отдельных пальцев и подъём
    const toe = (Math.hypot((ax - 0.103) / 0.052, (y - 0.027) / 0.030, (z - 0.108) / 0.064) - 1) * 0.030;
    d = smin(d, toe, 0.016);
    const ankle = capped(section(ax - 0.097, z + 0.014, 0.039, 0.040, 0.042, 2.1), y, 0.035, 0.175, 0.006);
    d = smin(d, ankle, 0.028);
    const sole = capped(section(ax - 0.101, z - 0.052, 0.054, 0.126, 0.119, 2.35), y, -0.008, 0.019, 0.007);
    d = smin(d, sole, 0.008);
    return Math.max(d, -0.006 - y, y - 0.165);
  };
}

// ---------- разрезы: ровные края отверстий и цветных вставок ----------
function split(m, level, mask = () => true) {
  const val = [];
  for (let i = 0; i < m.pos.length / 3; i++) {
    const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
    val.push(mask(...p) ? level(...p) : NaN);
  }
  const edges = new Map(), out = [];
  const mid = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!edges.has(key)) {
      const t = val[a] / (val[a] - val[b]);
      edges.set(key, m.pos.length / 3);
      for (let c = 0; c < 3; c++) m.pos.push(lerp(m.pos[a * 3 + c], m.pos[b * 3 + c], t));
      val.push(0);
    }
    return edges.get(key);
  };
  for (let i = 0; i < m.idx.length; i += 3) {
    const tri = m.idx.slice(i, i + 3);
    const above = [], below = [];
    let crossed = false;
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      if (!(val[a] < 0)) above.push(a);
      if (!(val[a] > 0)) below.push(a);
      if (val[a] * val[b] < 0) { const v = mid(a, b); above.push(v); below.push(v); crossed = true; }
    }
    if (!crossed) { out.push(...tri); continue; }
    for (const poly of [above, below]) for (let k = 1; k < poly.length - 1; k++) out.push(poly[0], poly[k], poly[k + 1]);
  }
  m.idx = out;
}
const centre = (m, i) => [0, 1, 2].map((c) => (m.pos[m.idx[i] * 3 + c] + m.pos[m.idx[i + 1] * 3 + c] + m.pos[m.idx[i + 2] * 3 + c]) / 3);
function keep(m, fn) {
  const out = [];
  for (let i = 0; i < m.idx.length; i += 3) if (fn(...centre(m, i))) out.push(m.idx[i], m.idx[i + 1], m.idx[i + 2]);
  m.idx = out;
}

const rawCache = new WeakMap(); // полигонизация — самый долгий шаг: не повторяем её при подборе бюджета
function shell(sdf, tris) {
  if (!rawCache.has(sdf)) rawCache.set(sdf, polygonize(sdf, VOXEL));
  const cached = rawCache.get(sdf);
  const raw = { ...cached, pos: cached.pos.slice(), idx: cached.idx.slice() };
  const nb = neighbours(raw.pos.length / 3, raw.idx);
  for (let it = 0; it < 4; it++) { relax(raw.pos, nb, 0.5); relax(raw.pos, nb, -0.52); }
  project(raw.pos, sdf);
  const [simple] = MeshoptSimplifier.simplify(raw.idx, raw.pos, 3, tris * 3, 0.05);
  return compact(raw.pos, simple);
}

/** Возвращает куски вещи: [{ sdf, mesh, material(x, y, z) }]. */
function garments(style) {
  const parts = [];
  // верх
  const top = topSDF(style);
  const m1 = shell(top, style.hood ? 3150 : 3750);
  const collarTop = (x, y, z) => y - ((style.hood ? 1.390 : 1.383) - 0.10 * Math.max(0, z + 0.005));   // вырез ворота
  const nearNeck = (x, y, z) => y > 1.30 && Math.hypot(x, z + 0.012) < 0.095;
  const cuffEnd = (x, y, z) => armLength(x, y, z) - 0.462;
  const hand = (x, y, z) => armLength(x, y, z) > 0.36 && isSleeve(x, y, z);
  const hemEnd = (x, y) => y - 0.930;
  const body = (x, y, z) => !isSleeve(x, y, z);
  split(m1, collarTop, nearNeck);
  split(m1, cuffEnd, hand);
  split(m1, hemEnd, body);
  keep(m1, (x, y, z) => !(nearNeck(x, y, z) && collarTop(x, y, z) > 0) && !(hand(x, y, z) && cuffEnd(x, y, z) > 0) && !(body(x, y, z) && hemEnd(x, y, z) < 0));
  // отделка
  const cuffBand = (x, y, z) => armLength(x, y, z) - 0.436;
  const hemBand = (x, y) => y - 0.958;
  const collarBand = (x, y, z) => collarTop(x, y, z) + 0.013;
  split(m1, cuffBand, hand);
  split(m1, hemBand, body);
  split(m1, collarBand, nearNeck);
  const trims = [
    (x, y, z) => hand(x, y, z) && cuffBand(x, y, z) > 0,
    (x, y, z) => body(x, y, z) && hemBand(x, y, z) < 0,
  ];
  if (!style.hood) {
    const front = (x, y, z) => z > 0.03 && !isSleeve(x, y, z);
    for (const lv of [(x) => x - 0.0045, (x) => x + 0.0045, (x) => x - 0.100, (x) => x + 0.100, (x, y) => y - 1.178, (x, y) => y - 1.190]) split(m1, lv, front);
    trims.push((x, y, z) => nearNeck(x, y, z) && collarBand(x, y, z) > 0);
    trims.push((x, y, z) => front(x, y, z) && (Math.abs(x) < 0.0045 || (y > 1.178 && y < 1.190 && Math.abs(x) < 0.100)));
  }
  if (style.hood) {
    // кромка ворота, шнурки и края кармана
    const front = (x, y, z) => z > 0.03 && !isSleeve(x, y, z);
    const string = (x) => Math.abs(Math.abs(x) - 0.020) - 0.0030;
    const edges = [-0.023, -0.017, 0.017, 0.023].map((e) => (x) => x - e);
    const pocket = (x, y) => Math.abs(x) - (0.078 - 0.45 * Math.max(0, y - 1.02));
    for (const lv of [...edges, (x, y) => y - 1.345, (x, y) => y - 1.245, (x, y) => y - 1.068, (x, y) => pocket(x, y), (x, y) => pocket(x, y) + 0.005, (x, y) => y - 1.063]) split(m1, lv, front);
    trims.push((x, y, z) => nearNeck(x, y, z) && collarBand(x, y, z) > 0);
    trims.push((x, y, z) => front(x, y, z) && y > 1.245 && y < 1.345 && string(x) < 0);
    trims.push((x, y, z) => front(x, y, z) && y > 0.97 && y < 1.068 && pocket(x, y) < 0 && (pocket(x, y) > -0.005 || y > 1.063));
  }
  parts.push({ sdf: top, mesh: m1, material: (x, y, z) => (trims.some((t) => t(x, y, z)) ? 'cloth_trim' : 'cloth_main') });

  // брюки: верх спрятан под подолом, низ — в обувь
  const pants = pantsSDF(style);
  const m2 = shell(pants, 2000);
  split(m2, (x, y) => y - 0.985); split(m2, (x, y) => y - 0.118);
  keep(m2, (x, y) => y < 0.985 && y > 0.118);
  parts.push({ sdf: pants, mesh: m2, material: () => 'cloth_pants' });

  const boots = bootsSDF();
  const m3 = shell(boots, 1300);
  split(m3, (x, y) => y - 0.158); split(m3, (x, y) => y - 0.017);
  keep(m3, (x, y) => y < 0.158);
  parts.push({ sdf: boots, mesh: m3, material: (x, y) => (y < 0.017 ? 'cloth_sole' : 'cloth_boots') });
  return parts;
}

// ---------- пак clothing_03+ ----------
const PACK = createPack({ lerp, smooth, smin, section, capped, cone, torsoSDF, legSDF, topSDF, pantsSDF, bootsSDF, armLength, isSleeve });

/** Делит длинные рёбра внутри зоны (без разрывов сетки) и возвращает новые вершины на поверхность. */
function refine(m, sdf, zone, maxEdge = 0.011) {
  const P = (i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
  for (let pass = 0; pass < 4; pass++) {
    const mids = new Map();
    const mid = (a, b) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!mids.has(key)) {
        const p = P(a), q = P(b), c = p.map((v, k) => (v + q[k]) / 2);
        const long = Math.hypot(...p.map((v, k) => v - q[k])) > maxEdge && zone(...c);
        if (long) { mids.set(key, m.pos.length / 3); m.pos.push(...c); } else mids.set(key, -1);
      }
      return mids.get(key);
    };
    const out = [];
    let changed = false;
    for (let i = 0; i < m.idx.length; i += 3) {
      let v = m.idx.slice(i, i + 3);
      let e = [mid(v[0], v[1]), mid(v[1], v[2]), mid(v[2], v[0])];
      const n = e.filter((x) => x >= 0).length;
      if (!n) { out.push(...v); continue; }
      changed = true;
      if (n === 3) { out.push(v[0], e[0], e[2], e[0], v[1], e[1], e[2], e[1], v[2], e[0], e[1], e[2]); continue; }
      // поворачиваем треугольник так, чтобы первое ребро было разделено, а третье (при двух) — тоже
      const turn = n === 1 ? e.findIndex((x) => x >= 0) : (e.findIndex((x) => x < 0) + 1) % 3;
      v = [0, 1, 2].map((k) => v[(k + turn) % 3]);
      e = [0, 1, 2].map((k) => e[(k + turn) % 3]);
      if (n === 1) out.push(v[0], e[0], v[2], e[0], v[1], v[2]);
      else out.push(e[0], v[1], e[1], v[0], e[0], e[1], v[0], e[1], v[2]);
    }
    m.idx = out;
    if (!changed) break;
  }
  project(m.pos, sdf);
}

/** Полигонизует кусок, ровно обрезает края и разрезает по линиям рисунка. */
function cutPart({ sdf, tris, edges, paint, material, zone }, scale) {
  const mesh = shell(sdf, Math.round(tris * scale));
  if (zone) refine(mesh, sdf, zone);
  for (const e of edges) split(mesh, e.level, e.where);
  keep(mesh, (x, y, z) => !edges.some((e) => (!e.where || e.where(x, y, z)) && e.drop(e.level(x, y, z))));
  for (const p of paint) for (const cut of p.cuts) split(mesh, cut, p.where);
  // более поздние слои рисунка перекрывают ранние
  return { sdf, mesh, material: (x, y, z) => paint.reduce((name, p) => p.test(x, y, z) ?? name, material) };
}
const countTris = (parts) => parts.reduce((sum, p) => sum + p.mesh.idx.length / 3, 0);
function packGarments(style, limit = 7950) {
  const specs = style.parts();
  for (let scale = 1; scale > 0.4; scale -= 0.05) { // укладываемся в бюджет треугольников
    const parts = specs.map((p) => cutPart(p, scale));
    if (countTris(parts) <= limit) return parts;
  }
  throw new Error(`Не укладывается в бюджет: ${style.label}`);
}

// ---------- веса с поверхности тела ----------
async function bodySource() {
  const doc = await new NodeIO().read(MODELS + 'base/base_01.glb');
  const node = doc.getRoot().listNodes().find((n) => n.getName() === 'BodyMesh');
  const verts = [];
  for (const prim of node.getMesh().listPrimitives()) {
    const [P, N, J, W] = ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0'].map((s) => prim.getAttribute(s));
    for (let i = 0; i < P.getCount(); i++) verts.push({ p: P.getElement(i, []), n: N.getElement(i, []), j: J.getElement(i, []), w: W.getElement(i, []) });
  }
  const skin = node.getSkin();
  const joints = skin.listJoints().map((j) => ({ name: j.getName(), t: j.getTranslation(), r: j.getRotation(), s: j.getScale(), parent: j.getParentNode()?.getName() }));
  return { verts, joints, ibm: skin.getInverseBindMatrices().getArray().slice() };
}

/** Средние веса ближайших вершин тела (с совпадающим направлением нормали — чтобы рукав не брал веса торса). */
function transfer(source, p, n) {
  const near = [];
  for (const v of source.verts) {
    const facing = v.n[0] * n[0] + v.n[1] * n[1] + v.n[2] * n[2];
    const d = Math.hypot(v.p[0] - p[0], v.p[1] - p[1], v.p[2] - p[2]) + (facing < 0.3 ? 0.03 : 0);
    if (near.length < 6 || d < near[5].d) { near.push({ d, v }); near.sort((a, b) => a.d - b.d); near.length = Math.min(near.length, 6); }
  }
  const sum = new Array(BONES.length).fill(0);
  for (const { d, v } of near) for (let k = 0; k < 4; k++) sum[v.j[k]] += v.w[k] / (d * d + 1e-5);
  return sum;
}

async function build(id, style, source) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const linear = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const materials = {};
  for (const [name, [color, rough, metal, glow = 0]] of Object.entries(style.materials)) {
    materials[name] = doc.createMaterial(name).setBaseColorFactor([...linear(color), 1]).setRoughnessFactor(rough)
      .setMetallicFactor(metal).setDoubleSided(true).setEmissiveFactor(linear(color).map((c) => c * glow));
  }

  const lists = {};
  let total = 0;
  for (const part of style.parts ? packGarments(style) : garments(style)) {
    const { mesh: m } = part;
    const count = m.pos.length / 3;
    const normals = [];
    for (let i = 0; i < count; i++) normals.push(gradient(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], part.sdf));
    const used = [...new Set(m.idx)];
    let w = new Array(count);
    for (const i of used) w[i] = transfer(source, m.pos.slice(i * 3, i * 3 + 3), normals[i]);
    const nb = neighbours(count, m.idx);
    for (let it = 0; it < 2; it++) w = w.map((v, i) => v && v.map((c, b) => 0.6 * c / v.reduce((a, x) => a + x, 0) + 0.4 * nb[i].reduce((s, j) => s + w[j][b] / w[j].reduce((a, x) => a + x, 0), 0) / nb[i].length));
    for (let t = 0; t < m.idx.length; t += 3) {
      const name = part.material(...centre(m, t));
      const list = (lists[name] ??= { pos: [], nor: [], j: [], w: [], idx: [], map: new Map() });
      for (let k = 0; k < 3; k++) {
        const v = m.idx[t + k], key = `${total}_${v}`;
        if (!list.map.has(key)) {
          list.map.set(key, list.pos.length / 3);
          list.pos.push(...m.pos.slice(v * 3, v * 3 + 3)); list.nor.push(...normals[v]);
          const best = w[v].map((c, b) => [c, b]).sort((a, b) => b[0] - a[0]).slice(0, 4);
          const sum = best.reduce((a, x) => a + x[0], 0);
          list.j.push(...best.map(([c, b]) => (c > 0 ? b : 0))); list.w.push(...best.map(([c]) => c / sum));
        }
        list.idx.push(list.map.get(key));
      }
    }
    total++;
  }

  const mesh = doc.createMesh('garment');
  let tris = 0;
  for (const [name, l] of Object.entries(lists)) {
    tris += l.idx.length / 3;
    mesh.addPrimitive(doc.createPrimitive().setMaterial(materials[name]).setIndices(acc('SCALAR', new Uint16Array(l.idx)))
      .setAttribute('POSITION', acc('VEC3', new Float32Array(l.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(l.nor)))
      .setAttribute('JOINTS_0', acc('VEC4', new Uint8Array(l.j))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(l.w))));
  }

  // копия скелета тела: те же имена костей, по ним движок перепривязывает одежду
  const root = doc.createNode('clothing');
  const nodes = Object.fromEntries(source.joints.map((j) => [j.name, doc.createNode(j.name).setTranslation(j.t).setRotation(j.r).setScale(j.s)]));
  for (const j of source.joints) (nodes[j.parent] ?? root).addChild(nodes[j.name]);
  const skin = doc.createSkin('rig').setInverseBindMatrices(acc('MAT4', source.ibm.slice()));
  for (const j of source.joints) skin.addJoint(nodes[j.name]);
  root.addChild(doc.createNode('GarmentMesh').setMesh(mesh).setSkin(skin));
  doc.createScene().addChild(root);
  mkdirSync(MODELS + 'clothing', { recursive: true });
  await new NodeIO().write(`${MODELS}clothing/${id}.glb`, doc);
  console.log(`✓ clothing/${id}.glb: ${tris} треугольников`);
}

await MeshoptSimplifier.ready;
const source = await bodySource();
const only = process.argv.slice(2); // например: node scripts/build-clothing.mjs clothing_03
for (const [id, style] of Object.entries({ ...STYLES, ...PACK })) if (!only.length || only.includes(id)) await build(id, style, source);
