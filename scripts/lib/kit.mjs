/**
 * Набор инструментов процедурного 3D-моделирования для генератора моделей аватара.
 *
 *  - mat / mesh / group / sphere / cyl / cone / box — базовые помощники (как раньше)
 *  - grid()   — параметрическая поверхность (u, v) → точка
 *  - sweep()  — «труба» вдоль кривой с переменным эллиптическим/суперэллиптическим сечением
 *               (конечности, пальцы, пряди, брови, губы, ресницы)
 *  - blob()   — деформируемая сфера (ладони, ступни, мышцы)
 *  - finish() — сварка вершин, удаление вырожденных треугольников, ориентация, сглаженные нормали
 */
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export { THREE, mergeGeometries };

// ---------- материалы и узлы ----------
const matCache = new Map();
export function mat(name, color, o = {}) {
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
export const SKIN = () => mat('skin', '#e8c3a8', { roughness: 0.6 });

export function mesh(name, geo, material, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0] } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.name = name; m.position.set(...p); m.scale.set(...s); m.rotation.set(...r);
  return m;
}
export const sphere = (w = 24, h = 16) => new THREE.SphereGeometry(1, w, h);
export const cyl = (rt, rb, h, seg = 20) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const cone = (r, h, seg = 12) => new THREE.ConeGeometry(r, h, seg);
export const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
export function group(name, p = [0, 0, 0]) { const g = new THREE.Group(); g.name = name; g.position.set(...p); return g; }

// ---------- математика ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
/** Гауссов «холм» в плоскости (x, y). */
export const G = (x, y, cx, cy, sx, sy = sx) => Math.exp(-0.5 * (((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));

/** Монотонная кубическая интерполяция (PCHIP) — без «звона» между ключами. */
export function pchip(xs, ys) {
  const n = xs.length;
  const h = [], d = [];
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  const m = new Array(n);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i]
      + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
/** keys: [[t, a, b], ...] → t ↦ [a, b] */
export function profile(keys) {
  const xs = keys.map((k) => k[0]);
  const fa = pchip(xs, keys.map((k) => k[1]));
  const fb = pchip(xs, keys.map((k) => k[2] ?? k[1]));
  return (t) => [fa(t), fb(t)];
}

// ---------- геометрия ----------
export function flipWinding(g) {
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  g.index.needsUpdate = true;
}
function volume(g) {
  const p = g.attributes.position.array, ix = g.index.array;
  let v = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
      - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}
function dropDegenerate(g) {
  const ix = g.index.array, out = [];
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i], b = ix[i + 1], c = ix[i + 2];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  g.setIndex(out);
}

/**
 * Финализация: сварка вершин (бесшовные сглаженные нормали), чистка, ориентация.
 *  closed — замкнутая поверхность (ориентация по знаку объёма)
 *  center — для открытых поверхностей: нормали должны смотреть от этой точки
 *  flip   — принудительно перевернуть
 */
export function finish(geo, { closed = false, center = null, flip = false, tol = 1e-6 } = {}) {
  geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
  let g = mergeVertices(geo, tol);
  dropDegenerate(g);
  if (flip) flipWinding(g);
  if (closed) { if (volume(g) < 0) flipWinding(g); }
  g.computeVertexNormals();
  if (!closed && center) {
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    let s = 0;
    for (let i = 0; i < p.length; i += 3) s += n[i] * (p[i] - center[0]) + n[i + 1] * (p[i + 1] - center[1]) + n[i + 2] * (p[i + 2] - center[2]);
    if (s < 0) { flipWinding(g); g.computeVertexNormals(); }
  }
  return g;
}

/** Параметрическая поверхность: fn(u, v) → [x, y, z], u и v в 0..1. */
export function grid(nu, nv, fn) {
  const pos = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...fn(i / nu, j / nv));
  const idx = [], w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Труба вдоль кривой Catmull-Rom.
 *  pts     — опорные точки пути [[x,y,z],...]
 *  prof    — t ↦ [a, b] (полуоси сечения) или массив ключей [[t,a,b],...]
 *  up      — вектор (или функция (t, c, T) → вектор): направление полуоси «a»
 *  n       — показатель суперэллипса сечения (2 — эллипс, >2 — «квадратнее»)
 *  caps    — скруглённые торцы [начало, конец]
 *  warp    — (x,y,z) → [x,y,z] — скульптурная правка каждой вершины
 */
export function sweep({ pts, prof, radial = 12, steps, up = [0, 0, 1], n = 2, caps = [true, true], capSteps = 3, warp = null, closed = true }) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  steps ??= Math.max(4, (pts.length - 1) * 4);
  const P = typeof prof === 'function' ? prof : profile(prof);
  const rings = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = curve.getPointAt(t);
    const T = curve.getTangentAt(t).normalize();
    const u = new THREE.Vector3(...(typeof up === 'function' ? up(t, c, T) : up));
    let N = u.clone().sub(T.clone().multiplyScalar(T.dot(u)));
    if (N.lengthSq() < 1e-8) N = new THREE.Vector3(1, 0, 0).sub(T.clone().multiplyScalar(T.x));
    N.normalize();
    const B = new THREE.Vector3().crossVectors(T, N);
    const [a, b] = P(t);
    rings.push({ c, T, N, B, a, b });
  }
  const first = rings[0], last = rings[rings.length - 1];
  const head = [], tail = [];
  if (caps[0]) for (let j = capSteps; j >= 1; j--) {
    const f = (j / capSteps) * Math.PI / 2, m = (first.a + first.b) / 2;
    head.push({ ...first, c: first.c.clone().addScaledVector(first.T, -m * Math.sin(f)), a: first.a * Math.cos(f), b: first.b * Math.cos(f) });
  }
  if (caps[1]) for (let j = 1; j <= capSteps; j++) {
    const f = (j / capSteps) * Math.PI / 2, m = (last.a + last.b) / 2;
    tail.push({ ...last, c: last.c.clone().addScaledVector(last.T, m * Math.sin(f)), a: last.a * Math.cos(f), b: last.b * Math.cos(f) });
  }
  const all = [...head, ...rings, ...tail];
  const e = 2 / n;
  const sp = (x) => Math.sign(x) * Math.abs(x) ** e;
  const pos = [];
  for (const r of all) {
    for (let k = 0; k < radial; k++) {
      const th = (k / radial) * Math.PI * 2;
      const ca = sp(Math.cos(th)) * r.a, sb = sp(Math.sin(th)) * r.b;
      let x = r.c.x + r.N.x * ca + r.B.x * sb;
      let y = r.c.y + r.N.y * ca + r.B.y * sb;
      let z = r.c.z + r.N.z * ca + r.B.z * sb;
      if (warp) [x, y, z] = warp(x, y, z);
      pos.push(x, y, z);
    }
  }
  const idx = [];
  for (let i = 0; i < all.length - 1; i++) for (let k = 0; k < radial; k++) {
    const a = i * radial + k, b = i * radial + (k + 1) % radial, c = a + radial, d = b + radial;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return finish(g, { closed: closed && caps[0] && caps[1] });
}

/** Деформируемая сфера: fn(dx,dy,dz) (единичный вектор) → [x,y,z]. */
export function blob(w, h, fn) {
  const g = grid(w, h, (u, v) => {
    const th = u * Math.PI * 2, ph = v * Math.PI;
    return fn(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th));
  });
  return finish(g, { closed: true });
}

/** Зеркало по X (с правильной ориентацией граней). */
export function mirrorX(geo) {
  const g = geo.clone();
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); if (n) n.setX(i, -n.getX(i)); }
  flipWinding(g);
  return g;
}

/** Применить функцию к позициям готовой геометрии и пересчитать нормали. */
export function warpGeo(geo, fn, { closed = true } = {}) {
  const g = geo.clone();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const r = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, r[0], r[1], r[2]); }
  g.computeVertexNormals();
  return g;
}

export const merge = (list) => mergeGeometries(list, false);

/** Число треугольников у объекта и всех потомков. */
export function triCount(obj) {
  let t = 0;
  obj.traverse((o) => { if (o.isMesh) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return Math.round(t);
}
