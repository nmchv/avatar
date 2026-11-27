/**
 * Инструменты причёсок. Координаты — HeadCenter (начало — центр головы, +Z — вперёд, +Y — вверх).
 * Направление на голове задаётся парой (phi, el) в градусах: phi 0 — лоб, 90 — сторона +X, 180 — затылок;
 * el 90 — макушка, 0 — на уровне центра головы.
 */
import { THREE, clamp, smooth, lerp, pchip, mergeGeometries } from './kit.mjs';
import { headData } from '../models/head.mjs';

export const DEG = Math.PI / 180;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const f = smooth(0, 1, x - i), g = smooth(0, 1, y - j), h = smooth(0, 1, z - k);
  const n = (a, b, c) => hash(i + a + 57 * (k + c), j + b);
  return lerp(lerp(lerp(n(0, 0, 0), n(1, 0, 0), f), lerp(n(0, 1, 0), n(1, 1, 0), f), g),
    lerp(lerp(n(0, 0, 1), n(1, 0, 1), f), lerp(n(0, 1, 1), n(1, 1, 1), f), g), h);
}

// ---------- карта радиусов черепа ----------
const NE = 48, NP = 96;
let map = null;
function radiusMap() {
  if (map) return map;
  const m = new Float32Array((NE + 1) * NP);
  const pos = headData().probe.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, y, z);
    const e = Math.round(((Math.asin(y / r) / Math.PI) + 0.5) * NE);
    const p = (Math.round((Math.atan2(x, z) / (2 * Math.PI)) * NP) + NP) % NP;
    m[e * NP + p] = Math.max(m[e * NP + p], r);
  }
  const around = (src, e, p) => {
    let s = 0, n = 0;
    for (let de = -1; de <= 1; de++) for (let dp = -1; dp <= 1; dp++) {
      const ee = e + de; if (ee < 0 || ee > NE) continue;
      const v = src[ee * NP + ((p + dp + NP) % NP)];
      if (v > 0) { s += v; n++; }
    }
    return n ? s / n : 0;
  };
  for (let it = 0; it < 40; it++) { // дырки (уши, макушка)
    const src = m.slice();
    for (let e = 0; e <= NE; e++) for (let p = 0; p < NP; p++) if (!src[e * NP + p]) m[e * NP + p] = around(src, e, p);
  }
  for (const e of [0, NE]) { const avg = m.subarray(e * NP, (e + 1) * NP).reduce((a, b) => a + b, 0) / NP; m.fill(avg, e * NP, (e + 1) * NP); }
  for (let it = 0; it < 2; it++) {
    const src = m.slice();
    for (let e = 1; e < NE; e++) for (let p = 0; p < NP; p++) m[e * NP + p] = Math.max(around(src, e, p), src[e * NP + p] - 0.0006);
  }
  return (map = m);
}
export function skullR(d) {
  const m = radiusMap();
  const e = clamp((Math.asin(clamp(d.y, -1, 1)) / Math.PI + 0.5) * NE, 0, NE - 1e-4);
  const p = ((Math.atan2(d.x, d.z) / (2 * Math.PI)) * NP + NP) % NP;
  const e0 = Math.floor(e), p0 = Math.floor(p) % NP, p1 = (p0 + 1) % NP, fe = e - e0, fp = p - Math.floor(p);
  return lerp(lerp(m[e0 * NP + p0], m[e0 * NP + p1], fp), lerp(m[(e0 + 1) * NP + p0], m[(e0 + 1) * NP + p1], fp), fe);
}
export const dirOf = (phi, el) => v3(Math.sin(phi * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(phi * DEG) * Math.cos(el * DEG));
/** Точка над черепом. */
export function P(phi, el, off = 0) { const d = dirOf(phi, el); return d.multiplyScalar(skullR(d) + off); }
export function PD(d, off = 0) { const u = d.clone().normalize(); return u.multiplyScalar(skullR(u) + off); }

// ---------- обход ушей и плеч ----------
/** Раздвигает висящие волосы вокруг ушей. */
export function clearEars(p, margin = 0) {
  const w = Math.exp(-(((p.y + 0.040) / 0.054) ** 4) - (((p.z - 0.032) / 0.046) ** 4));
  const min = (0.131 + margin) * w;
  if (w > 0.05 && Math.abs(p.x) < min && Math.abs(p.x) > 0.06) p.x = Math.sign(p.x) * min;
  return p;
}
/** Огибает торс, воротник и плечи (с запасом под обе одежды); учитывает масштаб узла Head. */
const BODY = [ // [мировая высота, полуось X, полуось Z]
  [1.00, 0.230, 0.150], [1.27, 0.250, 0.152], [1.34, 0.335, 0.150], [1.40, 0.335, 0.136], [1.425, 0.300, 0.115],
  [1.438, 0.130, 0.098], [1.455, 0.088, 0.088], [1.480, 0.050, 0.055], [1.500, 0.001, 0.001],
];
const bx = pchip(BODY.map((k) => k[0]), BODY.map((k) => k[1])), bz = pchip(BODY.map((k) => k[0]), BODY.map((k) => k[2]));
export function clearBody(p, margin = 0.006) {
  const wx = 1.32 * p.x, wy = 1.46 + 1.32 * (p.y + 0.128), wz = 1.32 * p.z;
  if (wy > 1.497) return p;
  const ax = bx(wy) + margin, az = bz(wy) + margin;
  const q = 1 - (wx / ax) ** 2;
  if (q <= 0) return p;
  const edge = az * Math.sqrt(q);
  if (Math.abs(wz) < edge) p.z = (wz > 0.035 ? edge : -edge) / 1.32;
  return p;
}

// ---------- цвет ----------
export const col = (h) => new THREE.Color(h);
/** Палитра пряди: корни → середина → концы. Возвращает f(t, shade). */
export function ramp(...stops) {
  const cs = stops.map(col);
  return (t, shade = 1) => {
    const s = clamp(t) * (cs.length - 1), i = Math.min(cs.length - 2, Math.floor(s));
    return (cs.length === 1 ? cs[0].clone() : cs[i].clone().lerp(cs[i + 1], s - i)).multiplyScalar(shade);
  };
}
/** Геометрия из сетки: fn(i, j) → [Vector3, Color]. closedU — шов по u замкнут. */
export function surfaceGrid(nu, nv, fn, { flip = false } = {}) {
  const pos = [], cl = [], idx = [], w = nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const [p, c] = fn(i, j);
    pos.push(p.x, p.y, p.z); cl.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
    if (flip) idx.push(a, d, b, a, c, d); else idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
  g.setIndex(idx);
  smoothNormals(g);
  return g;
}
/** Сглаженные нормали с объединением совпадающих вершин (швы и полюса без рёбер). */
export function smoothNormals(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, acc = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i), a = acc.get(k) ?? [0, 0, 0];
    a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(k, a);
  }
  for (let i = 0; i < p.count; i++) {
    const a = acc.get(key(i)), l = Math.hypot(...a) || 1;
    n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l);
  }
}

// ---------- шапка волос ----------
/** Линия роста по ключам [phi°, el°]; keys от 0 до 180 — симметрично, до 360 — по всей окружности. */
export function hairline(keys) {
  const f = pchip(keys.map((k) => k[0]), keys.map((k) => k[1]));
  const full = keys.at(-1)[0] > 200;
  return (phi) => { const a = ((phi % 360) + 360) % 360; return f(full ? a : a > 180 ? 360 - a : a); };
}
export const HL = {
  // уши занимают phi 61…87°, el −34…−1°; перед ухом (phi ≈ 52°) — висок
  natural: hairline([[0, 41], [26, 40], [40, 31], [47, 12], [53, -9], [59, 3], [74, 5], [88, 3], [98, -8], [108, -22], [128, -33], [155, -37], [180, -38]]),
  high: hairline([[0, 44], [28, 43], [43, 34], [49, 17], [54, 4], [62, 8], [76, 9], [90, 7], [100, -2], [114, -20], [132, -28], [155, -32], [180, -33]]),
  low: hairline([[0, 38], [26, 37], [40, 27], [46, 8], [52, -13], [60, 1], [74, 4], [88, 2], [98, -12], [110, -28], [130, -36], [155, -40], [180, -41]]),
};
/**
 * Оболочка по черепу.
 *  line    — линия роста (phi → el)
 *  thick   — (d: направление) → толщина объёма над черепом
 *  grooves — { n, depth, swirl, part } бороздки прядей, расходящиеся от макушки
 *  bump    — (d) → дополнительный рельеф
 *  color   — ramp; t = 0 у макушки, 1 у линии роста
 */
export function cap({ line = HL.natural, thick = () => 0.005, edge = 0.16, grooves = { n: 34, depth: 0.0012, swirl: 0.5 }, bump = null, color, nu = 96, nv = 28 }) {
  return surfaceGrid(nu, nv + 1, (i, j) => {
    const phi = (i / nu) * 360 - 180, e0 = line(phi);
    const v = Math.max(0, j - 1) / nv;
    const el = lerp(e0, 90, v ** 1.15);
    const d = dirOf(phi, el);
    if (j === 0) return [d.clone().multiplyScalar(skullR(d) - 0.002), color(1, 0.7)];
    const rise = smooth(0, edge, v);
    let off = 0.0013 + thick(d, phi, v) * Math.sqrt(rise);
    let shade = 1;
    if (grooves) {
      const wave = (phi * DEG + grooves.swirl * (1 - v) * (1 - v)) * grooves.n / 2 + noise3(d.x * 5, d.y * 5, d.z * 5) * 2.2;
      const ridge = Math.abs(Math.sin(wave));
      const fade = rise * smooth(1, 0.78, v);
      off += grooves.depth * (ridge ** 0.5 - 0.6) * fade;
      shade = 1 - 0.28 * (1 - ridge ** 0.35) * fade + 0.1 * (hash(Math.floor(wave / Math.PI), 3) - 0.5) * fade;
    }
    if (bump) { const b = bump(d, v); off += b[0] * rise; shade *= b[1] ?? 1; }
    return [d.clone().multiplyScalar(skullR(d) + off), color(1 - v, shade)];
  });
}

// ---------- прядь ----------
/**
 * Объёмная прядь вдоль пути.
 *  pts — Vector3[]; w, t — полуширина и полутолщина (число или функция от 0..1);
 *  up(point) — направление «толщины»; twist — закрутка (рад); lobes — рёбра на сечении.
 */
export function strand({ pts, w, t, color, steps = 16, radial = 8, up = null, twist = 0, lobes = 0.16, tip = true, clear = false, shade = 1 }) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const W = typeof w === 'function' ? w : (s) => w * (tip ? Math.min(1, 0.55 + s * 2.4) * (1 - s ** 2.4) + 0.03 : 1);
  const T = typeof t === 'function' ? t : (s) => t * (tip ? (1 - s ** 2.6) + 0.05 : 1);
  const frames = [];
  let prevN = null;
  for (let j = 0; j <= steps; j++) {
    const s = j / steps, c = curve.getPointAt(s), tan = curve.getTangentAt(s).normalize();
    let n = prevN ? prevN.clone() : (up ? up(c) : c.clone().normalize());
    if (up) n = up(c);
    n.addScaledVector(tan, -n.dot(tan));
    if (n.lengthSq() < 1e-8) n = v3(1, 0, 0).addScaledVector(tan, -tan.x);
    n.normalize(); prevN = n;
    frames.push({ c, tan, n, b: v3().crossVectors(tan, n).normalize() });
  }
  const rows = [{ ...frames[0], k: 0, s: 0 }, ...frames.map((f, j) => ({ ...f, k: 1, s: j / steps })), { ...frames[steps], k: 0, s: 1 }];
  return surfaceGrid(radial, rows.length - 1, (i, j) => {
    const r = rows[j], a = (i / radial) * Math.PI * 2 + twist * r.s;
    const ridge = 1 + lobes * Math.cos(3 * ((i / radial) * Math.PI * 2));
    const ca = Math.cos(a), sa = Math.sin(a);
    const p = r.c.clone().addScaledVector(r.b, ca * W(r.s) * r.k).addScaledVector(r.n, sa * T(r.s) * ridge * r.k);
    if (clear) clearBody(clearEars(p));
    return [p, color(r.s, shade * (0.86 + 0.14 * (sa * 0.5 + 0.5)) * (1 - 0.1 * lobes * 3 * Math.max(0, -Math.cos(3 * ((i / radial) * Math.PI * 2)))))];
  });
}

// ---------- свисающее полотно ----------
/**
 * Длинные волосы: колонки идут по черепу от макушки до уровня отрыва и дальше свисают.
 *  from, to    — диапазон phi (например 62 … 298 — всё, кроме лица)
 *  top, release— el начала и отрыва от черепа
 *  end(u)      — высота кончиков (HeadCenter y)
 *  locks       — число прядей; jag — насколько заострены кончики
 *  flare(s)    — изменение радиуса по мере свисания; wave — { amp, freq, spin }
 */
export function curtain({ from = 66, to = 294, top = 62, release = 8, end = () => -0.16, locks = 18, jag = 0.02, off = 0.008, depth = 0.0028,
  flare = () => 0, wave = null, color, nu = 108, nv = 34, thickness = 0.007, clear = true, relFn = null }) {
  const column = (u) => {
    const phi = lerp(from, to, u), rel = relFn ? relFn(phi) : release;
    const lockPos = u * locks + (noise3(u * locks * 0.7, 3, 1) - 0.5) * 0.8;
    const ridge = Math.abs(Math.sin(lockPos * Math.PI));
    const pts = [];
    for (let k = 0; k <= 8; k++) { const el = lerp(top, rel, k / 8); pts.push(P(phi, el, off + 0.004 * Math.sin((k / 8) * Math.PI * 0.5))); }
    const start = pts.at(-1).clone();
    const yEnd = end(u, phi) + jag * (0.6 - ridge) + (hash(Math.floor(lockPos), 7) - 0.5) * jag * 0.8;
    const drop = Math.max(0.004, start.y - yEnd);
    const radial = v3(start.x, 0, start.z), r0 = radial.length(); radial.normalize();
    for (let k = 1; k <= 22; k++) {
      const s = k / 22;
      let r = r0 + flare(s, u, phi), y = start.y - drop * s, side = 0;
      if (wave) {
        const ph = s * drop * wave.freq + (wave.spin ?? 0) * Math.floor(lockPos) + u * (wave.sweep ?? 0);
        const grow = smooth(0, wave.start ?? 0.25, s);
        r += wave.amp * Math.sin(ph) * grow; side = wave.amp * (wave.side ?? 0.5) * Math.cos(ph) * grow;
      }
      const p = v3(radial.x * r - radial.z * side, y, radial.z * r + radial.x * side);
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    return { curve, ridge, lockPos, radial };
  };
  const cols = [];
  for (let i = 0; i <= nu; i++) cols.push(column(i / nu));
  const point = (i, j, inner) => {
    const c = cols[i], s = j / nv, p = c.curve.getPointAt(s);
    const edgeFade = smooth(0, 0.05, Math.min(i, nu - i) / nu);
    const body = (0.35 + 0.65 * smooth(0, 0.3, s)) * smooth(0, 0.12, 1 - s);
    const lift = depth * (c.ridge ** 0.5 - 0.55) * smooth(0, 0.15, s) - (inner ? thickness * body * edgeFade : 0);
    p.x += c.radial.x * lift; p.z += c.radial.z * lift; if (inner) p.y -= 0.0005;
    if (clear) clearBody(clearEars(p, inner ? -0.004 : 0), inner ? 0.002 : 0.007);
    const shade = (1 - 0.3 * (1 - c.ridge ** 0.35) + 0.14 * (hash(Math.floor(c.lockPos), 5) - 0.5)) * (inner ? 0.62 : 1);
    return [p, color(s, shade)];
  };
  const outer = surfaceGrid(nu, nv, (i, j) => point(i, j, false), { flip: false });
  const inner = surfaceGrid(nu, nv, (i, j) => point(i, j, true), { flip: true });
  return orient([outer, inner]);
}
/** Гарантирует, что внешний слой смотрит наружу. */
function orient([outer, inner]) {
  const p = outer.attributes.position, n = outer.attributes.normal;
  let s = 0;
  for (let i = 0; i < p.count; i++) s += p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i);
  if (s < 0) for (const g of [outer, inner]) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } smoothNormals(g); }
  return [outer, inner];
}

// ---------- комки: пучки, кудри, звенья кос ----------
/** Деформированный эллипсоид. axes — [ось X, ось Y, ось Z] (единичные векторы), radii — полуоси. */
export function lump({ at, radii, axes = null, color, t = 0, nu = 14, nv = 10, warp = null }) {
  const [ax, ay, az] = axes ?? [v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)];
  return surfaceGrid(nu, nv, (i, j) => {
    const th = (i / nu) * Math.PI * 2, ph = (j / nv) * Math.PI;
    const d = v3(Math.sin(ph) * Math.sin(th), -Math.cos(ph), Math.sin(ph) * Math.cos(th));
    const [k, sh] = warp ? warp(d) : [1, 1];
    const p = at.clone().addScaledVector(ax, d.x * radii[0] * k).addScaledVector(ay, d.y * radii[1] * k).addScaledVector(az, d.z * radii[2] * k);
    return [p, color(typeof t === 'function' ? t(d) : t, sh)];
  });
}
/** Пучок: шар с витыми бороздками. */
export const bun = (at, r, color, { turns = 9, axis = null, squash = 0.86, t = 0.4 } = {}) => {
  const y = (axis ?? at.clone().normalize()).clone().normalize();
  const x = v3().crossVectors(Math.abs(y.y) > 0.95 ? v3(1, 0, 0) : v3(0, 1, 0), y).normalize();
  const z = v3().crossVectors(x, y).normalize();
  return lump({
    at, radii: [r, r * squash, r], axes: [x, y, z], color, t, nu: 40, nv: 22,
    warp: (d) => { const a = Math.atan2(d.x, d.z), g = Math.abs(Math.sin((a * turns + d.y * 7) / 2)); return [1 + 0.11 * (g ** 0.5 - 0.6) * (1 - Math.abs(d.y) ** 4), 0.74 + 0.26 * g ** 0.35]; },
  });
};
/** Коса: чередующиеся наклонные звенья вдоль пути. */
export function braid({ pts, r0, r1 = r0 * 0.55, links = 22, color, clear = true }) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const parts = [];
  for (let i = 0; i < links; i++) {
    const s = i / links, c = curve.getPointAt(s), tan = curve.getTangentAt(s).normalize();
    const out = v3(c.x, 0, c.z).normalize();
    const side = v3().crossVectors(tan, out).normalize(), sg = i % 2 ? 1 : -1, r = lerp(r0, r1, s);
    const at = c.clone().addScaledVector(side, sg * r * 0.42);
    const ay = tan.clone().multiplyScalar(0.82).addScaledVector(side, -sg * 0.58).normalize();
    const az = out.clone().addScaledVector(ay, -out.dot(ay)).normalize();
    const ax = v3().crossVectors(ay, az).normalize();
    if (clear) clearBody(at, r * 0.75);
    parts.push(lump({ at, radii: [r * 0.66, r * 1.18, r * 0.62], axes: [ax, ay, az], color, t: s, nu: 12, nv: 8, warp: (d) => [1, 0.8 + 0.2 * Math.abs(Math.sin(d.x * 7)) ** 0.4] }));
  }
  return parts;
}

/** Равномерные направления по сфере выше линии роста. */
export function scatter(count, line, margin = 4, seed = 0) {
  const out = [], total = Math.round(count * 1.9);
  for (let i = 0; i < total; i++) {
    const y = 1 - (2 * (i + 0.5)) / total, r = Math.sqrt(1 - y * y), a = i * 2.399963 + seed;
    const d = v3(Math.sin(a) * r, y, Math.cos(a) * r);
    const phi = Math.atan2(d.x, d.z) / DEG, el = Math.asin(y) / DEG;
    if (el > line(phi) + margin) out.push({ d, phi, el, i });
  }
  return out;
}

/** Склейка в один меш на материал; цвета — компактные нормализованные байты. */
export function bake(list) {
  const g = mergeGeometries(list.flat(Infinity), false);
  const c = g.attributes.color, data = new Uint8Array(c.count * 4);
  for (let i = 0; i < c.count; i++) {
    data.set([c.getX(i), c.getY(i), c.getZ(i)].map((v) => Math.round(clamp(v) * 255)), i * 4);
    data[i * 4 + 3] = 255;
  }
  g.setAttribute('color', new THREE.BufferAttribute(data, 4, true));
  return g;
}
