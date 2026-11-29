/**
 * Голова: авторский меш assets/head/head_base.obj + доработка кодом:
 *  - выразительные скулы с лёгкой впадиной под ними;
 *  - новые большие миндалевидные глазницы со скруглённой кромкой и сферической полостью под глазное яблоко;
 *  - подвижные веки (morph targets blink_half / blink_full);
 *  - мягкая пухлость в зоне рта (сами губы — сменная деталь lips_*, см. lips.mjs);
 *  - уши отделяются в сменные детали без шва.
 * Скульптинг ведётся в единицах исходного OBJ, результат переводится в координаты HeadCenter.
 */
import { readFileSync } from 'node:fs';
import { THREE, smooth, lerp, clamp, pchip } from '../lib/kit.mjs';

/** Перевод OBJ → HeadCenter: p_hc = SCALE · (p + OFFSET) */
export const SCALE = 0.115;
const OFFSET = [0, 0, 0.2];
export const toHC = (p) => [SCALE * (p[0] + OFFSET[0]), SCALE * (p[1] + OFFSET[1]), SCALE * (p[2] + OFFSET[2])];
/** Полуоси «условного эллипсоида» черепа — для нормалей прядей волос. */
export const HA = 0.109, HB = 0.144, HC = 0.141;

// ---------- параметры глаза (единицы OBJ, сторона +X; −X зеркально) ----------
const EC = [0.445, -0.195, 0.482];   // центр глазного яблока
const ER = 0.36;                  // радиус
/** Центр и радиус глаза в координатах HeadCenter (для деталей eyes_*). */
export const EYE = (() => { const [x, y, z] = toHC(EC); return { x, y, z, R: ER * SCALE }; })();

/** Контур проёма относительно центра глаза: внутренний угол → верхнее веко → внешний угол → нижнее. */
const EYE_SHAPE = [
  [-0.255, -0.045], [-0.180, 0.062], [-0.045, 0.140], [0.115, 0.152], [0.225, 0.112], [0.290, 0.050],
  [0.215, -0.050], [0.075, -0.118], [-0.080, -0.122], [-0.195, -0.093],
];
const contour = new THREE.CatmullRomCurve3(EYE_SHAPE.map(([x, y]) => new THREE.Vector3(x * 1.06, y * 1.13, 0)), true, 'centripetal');
const CONTOUR = contour.getSpacedPoints(240).slice(0, 240).map((p) => [p.x, p.y]);
/** Расстояние от центра до контура в направлении угла th. */
const radiusAt = (() => {
  const s = CONTOUR.map(([x, y]) => [Math.atan2(y, x), Math.hypot(x, y)]).sort((a, b) => a[0] - b[0]);
  const xs = [s.at(-1)[0] - 2 * Math.PI, ...s.map((k) => k[0]), s[0][0] + 2 * Math.PI];
  const ys = [s.at(-1)[1], ...s.map((k) => k[1]), s[0][1]];
  return (th) => { let i = 0; while (i < xs.length - 2 && th > xs[i + 1]) i++; return lerp(ys[i], ys[i + 1], (th - xs[i]) / (xs[i + 1] - xs[i] || 1)); };
})();
/** Нормированный «радиус»: 1 — на контуре проёма. */
const rho = (x, y) => { const dx = x - EC[0], dy = y - EC[1]; return Math.hypot(dx, dy) / radiusAt(Math.atan2(dy, dx)); };

// ---------- чтение OBJ ----------
function loadOBJ() {
  const V = [], T = [];
  const src = readFileSync(new URL('../../assets/head/head_base.obj', import.meta.url), 'utf8');
  for (const line of src.split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') V.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'f') {
      const f = p.slice(1).map((s) => parseInt(s, 10) - 1);
      if (f.length === 4) {
        const d = (a, b) => Math.hypot(...V[a].map((v, k) => v - V[b][k]));
        if (d(f[0], f[2]) <= d(f[1], f[3])) T.push([f[0], f[1], f[2]], [f[0], f[2], f[3]]);
        else T.push([f[0], f[1], f[3]], [f[1], f[2], f[3]]);
      } else for (let i = 1; i + 1 < f.length; i++) T.push([f[0], f[i], f[i + 1]]);
    }
  }
  return { V, T };
}

function neighbours(n, T) {
  const nb = Array.from({ length: n }, () => new Set());
  for (const [a, b, c] of T) { nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  return nb.map((s) => [...s]);
}

function normals(V, T) {
  const N = V.map(() => [0, 0, 0]);
  for (const [a, b, c] of T) {
    const u = V[b].map((v, k) => v - V[a][k]), w = V[c].map((v, k) => v - V[a][k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i][k] += n[k];
  }
  return N.map((n) => { const l = Math.hypot(...n) || 1; return n.map((v) => v / l); });
}

// ---------- скулы ----------
/** Повёрнутый гауссиан: длинная ось идёт от щеки вверх к уху. */
function ridge(x, y, cx, cy, sl, ss, ang) {
  const dx = x - cx, dy = y - cy, c = Math.cos(ang), s = Math.sin(ang);
  return Math.exp(-0.5 * (((dx * c + dy * s) / sl) ** 2 + ((-dx * s + dy * c) / ss) ** 2));
}
function cheekbones(V, T) {
  const N = normals(V, T);
  V.forEach((p, i) => {
    const ax = Math.abs(p[0]), y = p[1];
    const front = smooth(0.15, 0.45, p[2]);
    if (!front) return;
    const d = front * (0.040 * ridge(ax, y, 0.665, -0.465, 0.21, 0.092, 0.50)
      - 0.022 * ridge(ax, y, 0.560, -0.705, 0.21, 0.105, 0.62));
    for (let k = 0; k < 3; k++) p[k] += N[i][k] * d;
  });
}

// ---------- тонкий сплайн (TPS) для гладкой поверхности вокруг глаза ----------
function tps(samples, reg = 1e-4) {
  const n = samples.length, m = n + 3;
  const U = (r) => (r < 1e-9 ? 0 : r * r * Math.log(r));
  const A = Array.from({ length: m }, () => new Float64Array(m + 1));
  for (let i = 0; i < n; i++) {
    const [xi, yi, zi] = samples[i];
    for (let j = 0; j < n; j++) A[i][j] = U(Math.hypot(xi - samples[j][0], yi - samples[j][1]));
    A[i][i] += reg;
    A[i][n] = A[n][i] = 1; A[i][n + 1] = A[n + 1][i] = xi; A[i][n + 2] = A[n + 2][i] = yi;
    A[i][m] = zi;
  }
  for (let c = 0; c < m; c++) {
    let piv = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = 0; r < m; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      if (f) for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k];
    }
  }
  const w = A.map((row, i) => row[m] / row[i]);
  return (x, y) => {
    let z = w[n] + w[n + 1] * x + w[n + 2] * y;
    for (let j = 0; j < n; j++) z += w[j] * U(Math.hypot(x - samples[j][0], y - samples[j][1]));
    return z;
  };
}
const thin = (list, max) => list.filter((_, i) => i % Math.max(1, Math.ceil(list.length / max)) === 0);
const sphereZ = (x, y, r) => EC[2] + Math.sqrt(Math.max(0, r * r - (x - EC[0]) ** 2 - (y - EC[1]) ** 2));

// ---------- глазницы ----------
function boundaryLoops(T) {
  const dir = new Map();
  for (const t of T) for (let k = 0; k < 3; k++) dir.set(`${t[k]},${t[(k + 1) % 3]}`, [t[k], t[(k + 1) % 3]]);
  const next = new Map();
  for (const [a, b] of dir.values()) if (!dir.has(`${b},${a}`)) next.set(a, b);
  const loops = [], seen = new Set();
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const loop = [];
    for (let v = s; v !== undefined && !seen.has(v); v = next.get(v)) { seen.add(v); loop.push(v); }
    loops.push(loop);
  }
  return loops;
}

/** Вырезает проём, подгоняет кромку под контур, сглаживает веки и достраивает полость. sg = ±1. */
function carveEye(mesh, sg) {
  const { V } = mesh;
  const m = (i) => [sg * V[i][0], V[i][1], V[i][2]];     // зеркалим на сторону +X
  const onSide = (x, z) => x > 0.02 && z > 0.5;
  let T = mesh.T.filter((t) => {
    const c = [0, 1, 2].map((k) => (m(t[0])[k] + m(t[1])[k] + m(t[2])[k]) / 3);
    return !(onSide(c[0], c[2]) && rho(c[0], c[1]) < 1.02);
  });
  const nearEye = (i) => { const [x, y, z] = m(i); return onSide(x, z) && rho(x, y) < 1.6; };
  // убираем «язычки» по краю разреза
  for (let pass = 0; pass < 8; pass++) {
    const count = new Map();
    for (const t of T) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; const key = a < b ? `${a},${b}` : `${b},${a}`; count.set(key, (count.get(key) ?? 0) + 1); }
    const before = T.length;
    T = T.filter((t) => {
      if (!t.every(nearEye)) return true;
      let open = 0;
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (count.get(a < b ? `${a},${b}` : `${b},${a}`) === 1) open++; }
      return open < 2;
    });
    if (T.length === before) break;
  }
  const loops = boundaryLoops(T).filter((l) => l.every(nearEye)).sort((a, b) => b.length - a.length);
  const loop = loops[0];
  if (!loop || loops.length !== 1) throw new Error(`глазница ${sg}: ожидалась одна кромка, получено ${loops.map((l) => l.length)}`);

  // 1. кромка → точки контура, равномерно по длине (направление обхода и фаза подбираются)
  const L = loop.length;
  const area = loop.reduce((s, v, i) => { const a = m(v), b = m(loop[(i + 1) % L]); return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const cArea = CONTOUR.reduce((s, a, i) => { const b = CONTOUR[(i + 1) % CONTOUR.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const dirSign = Math.sign(area) === Math.sign(cArea) ? 1 : -1;
  const curveAt = (u) => { const p = contour.getPointAt(((u % 1) + 1) % 1); return [EC[0] + p.x, EC[1] + p.y]; };
  let best = 0, bestCost = Infinity;
  for (let o = 0; o < 360; o++) {
    let cost = 0;
    for (let i = 0; i < L; i++) { const c = curveAt(o / 360 + (dirSign * i) / L), p = m(loop[i]); cost += (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2; }
    if (cost < bestCost) { bestCost = cost; best = o / 360; }
  }
  const rim = new Map(loop.map((v, i) => [v, curveAt(best + (dirSign * i) / L)]));

  // 2. зона сглаживания и гармоническое растяжение в плоскости XY
  const nb = neighbours(V.length, T);
  const used = new Set(T.flat());
  const free = [];
  for (const i of used) {
    const [x, y, z] = m(i);
    if (!rim.has(i) && x > 0.085 && z > 0.5 && rho(x, y) < 2.15) free.push(i);
  }
  const orig = new Map([...free, ...rim.keys()].map((i) => [i, m(i)]));
  const D = new Map(free.map((i) => [i, [0, 0]]));
  for (const [i, c] of rim) { const p = m(i); D.set(i, [c[0] - p[0], c[1] - p[1]]); }
  for (let it = 0; it < 700; it++) for (const i of free) {
    let a = 0, b = 0;
    for (const j of nb[i]) { const d = D.get(j); if (d) { a += d[0]; b += d[1]; } }
    D.set(i, [a / nb[i].length, b / nb[i].length]);
  }
  const xy = new Map();
  for (const i of [...free, ...rim.keys()]) { const p = orig.get(i), d = D.get(i); xy.set(i, [p[0] + d[0], p[1] + d[1]]); }
  const at = (j) => xy.get(j) ?? m(j);
  for (let it = 0; it < 25; it++) for (const i of free) {   // выравнивание сетки
    let a = 0, b = 0;
    for (const j of nb[i]) { const q = at(j); a += q[0]; b += q[1]; }
    const w = 0.5 * (1 - smooth(1.5, 2.1, rho(...xy.get(i))));
    const q = xy.get(i);
    xy.set(i, [lerp(q[0], a / nb[i].length, w), lerp(q[1], b / nb[i].length, w)]);
  }

  // 3. новая глубина: гладкая поверхность через окружающую кожу и новую кромку
  const outer = thin(free.map((i) => orig.get(i)).filter((p) => { const r = rho(p[0], p[1]); return r > 1.72; }), 170);
  for (const i of used) { const [x, y, z] = m(i); if (x > 0.02 && x <= 0.085 && z > 0.5 && Math.abs(y - EC[1]) < 0.3 && i % 3 === 0) outer.push([x, y, z]); }
  const faceZ = tps(outer, 2e-3);
  const rimSamples = thin([...rim.values()], 72).map(([x, y]) => {
    const s = sphereZ(x, y, ER + 0.034);
    return [x, y, Math.max(s, lerp(s, faceZ(x, y), 0.34))];
  });
  const skinZ = tps([...outer, ...rimSamples], 2e-5);
  // складка верхнего века
  const crease = (x, y) => {
    const dx = x - EC[0], dy = y - EC[1], th = Math.atan2(dy, dx);
    const gate = smooth(0.15, 0.75, Math.sin(th));
    const dist = Math.hypot(dx, dy) - radiusAt(th);
    return gate * (-0.013 * Math.exp(-(((dist - 0.064) / 0.026) ** 2)) + 0.006 * Math.exp(-(((dist - 0.018) / 0.024) ** 2)));
  };
  for (const i of [...free, ...rim.keys()]) {
    const [x, y] = xy.get(i), o = orig.get(i);
    const r = rho(x, y);
    const w = rim.has(i) ? 0 : Math.max(smooth(1.55, 2.12, r), 1 - smooth(0.085, 0.17, x));
    let z = lerp(skinZ(x, y), o[2], w) + crease(x, y);
    const min = ER + 0.030;
    if ((x - EC[0]) ** 2 + (y - EC[1]) ** 2 < min * min) z = Math.max(z, sphereZ(x, y, min));
    V[i] = [sg * x, y, z];
  }

  // сглаживание глубины (убирает следы старой топологии)
  for (let it = 0; it < 12; it++) {
    const next = free.map((i) => {
      const r = rho(...xy.get(i));
      const w = 0.55 * (1 - smooth(1.6, 2.1, r));
      return lerp(V[i][2], nb[i].reduce((s, j) => s + V[j][2], 0) / nb[i].length, w);
    });
    free.forEach((i, k) => {
      const [x, y] = xy.get(i), min = ER + 0.030;
      V[i][2] = (x - EC[0]) ** 2 + (y - EC[1]) ** 2 < min * min ? Math.max(next[k], sphereZ(x, y, min)) : next[k];
    });
  }

  // 4. скруглённая кромка века и полость
  const E = [EC[0], EC[1], EC[2]];
  const rings = [loop.slice()];
  const info = loop.map((v) => {
    const p = m(v), d = p.map((c, k) => c - E[k]), r = Math.hypot(...d);
    return { p, r, d: d.map((c) => c / r) };
  });
  const RS = ER * 1.075;
  const addRing = (fn) => { rings.push(info.map((q, i) => { const p = fn(q, i); V.push([sg * p[0], p[1], p[2]]); return V.length - 1; })); };
  const radial = (d, r) => E.map((c, k) => c + d[k] * r);
  const towards = (d, t) => {   // сферическая интерполяция направления d → «назад»
    const back = [0, 0, -1], dot = clamp(-d[2], -0.9999, 0.9999), om = Math.acos(dot);
    const a = Math.sin((1 - t) * om) / Math.sin(om), b = Math.sin(t * om) / Math.sin(om);
    return d.map((c, k) => a * c + b * back[k]);
  };
  addRing((q) => radial(q.d, lerp(q.r, RS, 0.30)).map((c, k) => (k === 2 ? c - 0.006 : c)));
  addRing((q) => radial(q.d, lerp(q.r, RS, 0.72)));
  addRing((q) => radial(q.d, RS));
  const skinRings = rings.length - 1;
  for (const t of [0.14, 0.34, 0.56, 0.78]) addRing((q) => radial(towards(q.d, t), RS));
  V.push([sg * E[0], E[1], E[2] - RS]);
  const pole = V.length - 1;

  const cavity = [];
  // порядок обхода кромки задан исходными гранями — новые грани продолжают его
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < L; i++) {
    const a = rings[r][i], b = rings[r][(i + 1) % L], c = rings[r + 1][i], d = rings[r + 1][(i + 1) % L];
    const out = r <= skinRings ? T : cavity;   // первый пояс за кромкой — тоже кожа
    out.push([b, a, c], [b, c, d]);
  }
  for (let i = 0; i < L; i++) cavity.push([rings.at(-1)[(i + 1) % L], rings.at(-1)[i], pole]);

  const lidRim = loop.map((v) => m(v));
  return { T, cavity, rim: lidRim };
}

// ---------- шея ----------
/** Продлевает нижний срез шеи вниз, чтобы он уходил внутрь торса и не оставлял ступеньки. */
function neckSkirt(mesh) {
  const { V, T } = mesh;
  const loop = boundaryLoops(T).filter((l) => l.every((i) => V[i][1] < -1.15 && V[i][2] < 0.3)).sort((a, b) => b.length - a.length)[0];
  if (!loop) throw new Error('не найден срез шеи');
  const c = [0, 2].map((k) => loop.reduce((s, i) => s + V[i][k], 0) / loop.length);
  let prev = loop;
  for (const [drop, k] of [[0.05, 0.99], [0.11, 0.955], [0.17, 0.89]]) {
    const ring = loop.map((i) => { V.push([c[0] + (V[i][0] - c[0]) * k, V[i][1] - drop, c[1] + (V[i][2] - c[1]) * k]); return V.length - 1; });
    for (let i = 0; i < loop.length; i++) {
      const j = (i + 1) % loop.length;
      T.push([prev[j], prev[i], ring[i]], [prev[j], ring[i], ring[j]]);
    }
    prev = ring;
  }
}

// ---------- веки ----------
/** Сферические координаты вокруг оси X: a — вдоль оси, b — угол поворота века. */
const toAB = ([x, y, z]) => { const dx = x - EC[0], dy = y - EC[1], dz = z - EC[2]; const r = Math.hypot(dx, dy, dz); return [Math.asin(dx / r), Math.atan2(dy, dz)]; };
const fromAB = (a, b, r) => [EC[0] + r * Math.sin(a), EC[1] + r * Math.cos(a) * Math.sin(b), EC[2] + r * Math.cos(a) * Math.cos(b)];

function eyeEdges(rim) {
  const ab = rim.map(toAB);
  let iMin = 0, iMax = 0;
  ab.forEach(([a], i) => { if (a < ab[iMin][0]) iMin = i; if (a > ab[iMax][0]) iMax = i; });
  const path = (from, to) => { const out = []; for (let i = from; ; i = (i + 1) % ab.length) { out.push(i); if (i === to) break; } return out; };
  const p1 = path(iMin, iMax), p2 = path(iMax, iMin).reverse();
  const meanB = (p) => p.reduce((s, i) => s + ab[i][1], 0) / p.length;
  const [up, lo] = meanB(p1) > meanB(p2) ? [p1, p2] : [p2, p1];
  const fn = (ids) => {
    const pts = ids.map((i) => ({ a: ab[i][0], b: ab[i][1], p: rim[i] })).sort((u, v) => u.a - v.a)
      .filter((q, i, s) => i === 0 || q.a - s[i - 1].a > 1e-4);
    const xs = pts.map((q) => q.a);
    const f = (get) => pchip(xs, pts.map(get));
    return { b: f((q) => q.b), p: [0, 1, 2].map((k) => f((q) => q.p[k])) };
  };
  return { a0: ab[iMin][0], a1: ab[iMax][0], upper: fn(up), lower: fn(lo) };
}

/** Сетка с двумя morph-целями; build(state, u, v) → точка (OBJ, сторона +X). */
function morphGrid(nu, nv, sg, build) {
  const states = [0, 0.5, 1].map((s) => {
    const pos = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = toHC(build(s, i / nu, j / nv));
      pos.push(sg * (p[0] - EYE.x), p[1] - EYE.y, p[2] - EYE.z);
    }
    return pos;
  });
  const idx = [], w = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
    if (sg > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
  }
  const make = (pos) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const [g, half, full] = states.map(make);
  g.morphAttributes.position = [half.attributes.position, full.attributes.position];
  g.morphAttributes.normal = [half.attributes.normal, full.attributes.normal];
  return g;
}

/** Подвижное веко и ресничная линия со стрелкой; координаты — относительно центра глаза. */
function lidGeometry(edges, sg) {
  const { a0, a1, upper, lower } = edges;
  const clampA = (a) => clamp(a, a0 + 1e-3, a1 - 1e-3);
  const edgeB = (s, a) => { const q = clampA(a); return lerp(upper.b(q) + 0.07, lower.b(q) - 0.07, s); };
  const shell = morphGrid(32, 8, sg, (s, u, v) => {
    const a = lerp(a0 - 0.30, a1 + 0.16, u);  // с запасом за уголки: перекрывает щели в полость
    return fromAB(a, lerp(edgeB(s, a), upper.b(clampA(a)) + 0.34, v), ER * 1.045);
  });
  // ресницы: лента вдоль верхней кромки, к внешнему углу толще и с «хвостиком»
  const lash = morphGrid(40, 3, sg, (s, u, v) => {
    const t = Math.min(1, u / 0.86), tail = Math.max(0, (u - 0.86) / 0.14);
    const a = lerp(a0 + 0.03, a1 - 0.01, t);
    const thick = (0.006 + 0.036 * smooth(0.05, 0.85, t)) * (1 - 0.94 * tail);
    const lift = (v - 0.2) * thick;
    const open = upper.p.map((f) => f(clampA(a)));
    const ox = open[0] - EC[0], oy = open[1] - EC[1], ol = Math.hypot(ox, oy) || 1;
    const p0 = [open[0] + (ox / ol) * lift, open[1] + (oy / ol) * lift, open[2] + 0.010 + 0.008 * Math.sin(v * Math.PI)];
    // у уголков кромка век выдвинута вперёд — ресницы идут по ней, а не уходят под кожу
    const rimR = Math.hypot(open[0] - EC[0], open[1] - EC[1], open[2] + 0.012 - EC[2]);
    const corner = smooth(0.55, 0.98, Math.abs(2 * t - 1));
    const shut = fromAB(a, lerp(upper.b(clampA(a)), lower.b(clampA(a)), s) + (lift / ER), lerp(ER * 1.075, Math.max(rimR, ER * 1.075), corner));
    const p = s === 0 ? p0 : shut;
    p[0] += 0.082 * tail; p[1] += 0.052 * tail * (1 - 0.5 * s); p[2] -= 0.045 * tail;
    return p;
  });
  return { shell, lash };
}

// ---------- линия рта (общая для губ и зубов) ----------
const MW = 0.232;
export const mouthLine = (x) => -0.929 + 0.026 * (x / MW) ** 2;

// ---------- уши ----------
const isEar = (c) => Math.abs(c[0]) > 0.76 && ((c[2] - 0.13) / 0.33) ** 2 + ((c[1] + 0.43) / 0.40) ** 2 < 1;
/** Эльфийская форма: верх ушной раковины вытягивается вверх-назад; граница ушной заплатки не двигается. */
function pointed(p) {
  const ax = Math.abs(p[0]);
  const stick = smooth(0.935, 1.035, ax);                 // насколько точка выступает над черепом
  const top = smooth(-0.40, -0.17, p[1]);
  const back = Math.exp(-(((p[2] - 0.10) / 0.17) ** 2));
  const w = stick * top * (0.35 + 0.65 * back);
  return [p[0] + Math.sign(p[0]) * 0.10 * w, p[1] + 0.40 * w * w + 0.05 * w, p[2] - 0.27 * w * w];
}

/** Насколько точка выступает над черепом (0 у основания уха, 1 у внешнего края). */
const sticking = (p) => smooth(0.935, 1.035, Math.abs(p[0]));
const out = (p, d) => p[0] + Math.sign(p[0]) * d;

/** Оттопыренные: задний край раковины отходит от головы. */
function protruding(p) {
  const w = sticking(p) * (1 - smooth(0.10, 0.34, p[2]));
  return [out(p, 0.13 * w), p[1], p[2] + 0.05 * w];
}
/** Крупные: раковина увеличена относительно своего центра. */
function large(p) {
  const w = sticking(p);
  return [out(p, 0.08 * w), p[1] + 0.62 * (p[1] + 0.43) * w, p[2] + 0.52 * (p[2] - 0.13) * w];
}
/** Длинные эльфийские: острый кончик заметно длиннее, чем у pointed. */
function elven(p) {
  const w = sticking(p) * smooth(-0.40, -0.17, p[1]) * (0.35 + 0.65 * Math.exp(-(((p[2] - 0.10) / 0.17) ** 2)));
  return [out(p, 0.18 * w * w), p[1] + 0.68 * w * w + 0.06 * w, p[2] - 0.50 * w * w];
}
/** Гоблинские: кончик вытянут в сторону. */
function goblin(p) {
  const w = sticking(p) * Math.exp(-(((p[1] + 0.32) / 0.17) ** 2)) * (1 - smooth(0.12, 0.38, p[2]));
  return [out(p, 0.46 * w * w + 0.05 * w), p[1] + 0.16 * w * w, p[2] - 0.20 * w * w];
}
/** Форма сетки уха по номеру варианта ears_0N; без записи — исходная раковина. */
const EAR_SHAPES = { 2: pointed, 3: protruding, 4: large, 5: elven, 6: goblin };
export const EAR_VARIANTS = [1, 2, 3, 4, 5, 6, 7];

// ---------- сборка ----------
function indexed(V, N, T) {
  const map = new Map(), pos = [], nor = [], idx = [];
  for (const t of T) for (const i of t) {
    let j = map.get(i);
    if (j === undefined) { j = map.size; map.set(i, j); pos.push(...toHC(V[i])); nor.push(...N[i]); }
    idx.push(j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

let cache = null;
export function headData() {
  if (cache) return cache;
  const mesh = loadOBJ();
  cheekbones(mesh.V, mesh.T);
  neckSkirt(mesh);
  // мягкая пухлость губ
  for (const p of mesh.V) {
    if (p[2] < 0.8) continue;
    p[2] += 0.016 * Math.exp(-((p[0] / 0.13) ** 2) - (((p[1] + 0.865) / 0.040) ** 2))
      + 0.022 * Math.exp(-((p[0] / 0.12) ** 2) - (((p[1] + 0.968) / 0.030) ** 2));
  }
  const cavity = [], rims = {};
  for (const sg of [1, -1]) {
    const r = carveEye(mesh, sg);
    mesh.T = r.T; cavity.push(...r.cavity); rims[sg] = r.rim;
  }
  const { V } = mesh;
  const N = normals(V, [...mesh.T, ...cavity]);
  const ears = [], rest = [];
  for (const t of mesh.T) {
    const c = [0, 1, 2].map((k) => (V[t[0]][k] + V[t[1]][k] + V[t[2]][k]) / 3);
    (isEar(c) ? ears : rest).push(t);
  }

  // уши: разные формы с общей границей — без шва
  const earSet = {};
  const border = new Set(rest.flat());
  for (const variant of EAR_VARIANTS) {
    let VV = V, NN = N;
    const shape = EAR_SHAPES[variant];
    if (shape) {
      VV = V.slice();
      for (const i of new Set(ears.flat())) if (variant === 2 || !border.has(i)) VV[i] = shape(V[i]); // 2 — как было раньше
      NN = normals(VV, [...rest, ...ears]);
      for (const i of border) NN[i] = N[i];
    }
    earSet[variant] = {
      L: indexed(VV, NN, ears.filter((t) => VV[t[0]][0] > 0)),
      R: indexed(VV, NN, ears.filter((t) => VV[t[0]][0] < 0)),
      V: VV, T: ears,
    };
  }

  const lids = {}, edges = {};
  for (const sg of [1, -1]) { edges[sg] = eyeEdges(rims[sg]); lids[sg] = lidGeometry(edges[sg], sg); }

  cache = {
    skin: indexed(V, N, rest),
    cavity: indexed(V, N, cavity),
    lids, ears: earSet, edges,
    /** вся наружная поверхность без ушей — для посадки бровей, зубов и волос */
    probe: indexed(V, N, rest),
  };
  return cache;
}
export const headGeometry = () => headData().probe;

// ---------- запросы к поверхности кожи ----------
let probeMesh = null;
const ray = new THREE.Raycaster();
const probe = () => (probeMesh ??= new THREE.Mesh(headData().probe, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
function zAt(x, y) {
  ray.set(new THREE.Vector3(x, y, 0.6), new THREE.Vector3(0, 0, -1));
  const hit = ray.intersectObject(probe(), false)[0];
  return hit ? hit.point.z : 0;
}
export function surface(x, y) {
  const z = zAt(x, y), e = 0.0025;
  const zx = (zAt(x + e, y) - zAt(x - e, y)) / (2 * e);
  const zy = (zAt(x, y + e) - zAt(x, y - e)) / (2 * e);
  return { z, n: new THREE.Vector3(-zx, -zy, 1).normalize() };
}
/** Точка на коже со смещением вдоль нормали. */
export function onSkin(x, y, off = 0) {
  const { z, n } = surface(x, y);
  return [x + n.x * off, y + n.y * off, z + n.z * off];
}
/** Точка наружной поверхности головы по направлению из начала HeadCenter. */
const hpCache = new Map();
export function headPoint(dx, dy, dz) {
  const l = Math.hypot(dx, dy, dz) || 1;
  const key = `${(dx / l).toFixed(4)},${(dy / l).toFixed(4)},${(dz / l).toFixed(4)}`;
  let p = hpCache.get(key);
  if (!p) {
    const d = new THREE.Vector3(dx / l, dy / l, dz / l);
    ray.set(d.clone().multiplyScalar(0.6), d.clone().negate());
    const hit = ray.intersectObject(probe(), false)[0];
    const dist = hit ? 0.6 - hit.distance : 1 / Math.hypot(d.x / HA, d.y / HB, d.z / HC);
    p = [d.x * dist, d.y * dist, d.z * dist];
    hpCache.set(key, p);
  }
  return p;
}
