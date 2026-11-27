/**
 * Тело base_01: цельная плавная поверхность со скелетом (стилизованные «аватарные» пропорции).
 *
 * Запуск: npm run models:body (тело, затем одежда).
 *
 * Скрипт берёт public/models/base/base_01.glb, сохраняет голову, веки, брови и слоты (в меше головы
 * подгоняется только нижний край шеи) и заново собирает всё, что ниже шеи.
 *
 * Как устроено: форма задаётся полем расстояний (SDF) из сечений, плавно слитых друг с другом,
 * → полигонизация (surface nets) → упрощение → нормали из поля → веса костей.
 * Имена костей совпадают с контрактом: Body, Arm_L/R → Forearm_L/R, Leg_L/R.
 */
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../public/models/base/base_01.glb', import.meta.url));
const VOXEL = 0.0021;
// бюджет треугольников по зонам: кистям и стопам нужно больше плотности, чем корпусу
const TRIS = { hands: 5000, feet: 2200, rest: 7900 };

// ---------- математика ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const G = (x, y, cx, cy, sx, sy = sx) => Math.exp(-0.5 * (((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return lerp(b, a, h) - k * h * (1 - h); };

/** Монотонная кубическая интерполяция (PCHIP) по строкам [t, v1, v2, …]. */
function table(rows) {
  const xs = rows.map((r) => r[0]);
  const fns = rows[0].slice(1).map((_, c) => {
    const ys = rows.map((r) => r[c + 1]);
    const n = xs.length, h = [], d = [], m = [];
    for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i]); }
    }
    return (x) => {
      let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
      const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
    };
  });
  return { lo: xs[0], hi: xs[xs.length - 1], at: (x) => fns.map((f) => f(x)) };
}

/** Расстояние до суперэллипса с разными полуосями «вперёд» и «назад». */
function section(du, dv, ru, front, back, n) {
  const rv = dv > 0 ? front : back;
  const qu = Math.abs(du) / ru, qv = Math.abs(dv) / rv;
  const q = (qu ** n + qv ** n) ** (1 / n);
  if (q < 1e-6) return -Math.min(ru, rv);
  // расстояние по градиенту неявной функции — точнее, чем (q-1)·min(r)
  const gu = (qu / q) ** (n - 1) / ru, gv = (qv / q) ** (n - 1) / rv;
  return (q - 1) / Math.hypot(gu, gv);
}
/** Закрывает «лофт» по концам скруглением. */
function capped(d, t, lo, hi, round) {
  const e = Math.max(lo - t, t - hi) + round;
  const a = d + round;
  return Math.min(Math.max(a, e), 0) + Math.hypot(Math.max(a, 0), Math.max(e, 0)) - round;
}
/** Скруглённый конус между точками a и b. */
function cone(x, y, z, a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(ra, rb, t);
}

// ---------- торс и шея ----------
// [y, полуширина, перед, зад, центр по z, «квадратность»]
const TORSO = table([
  [0.790, 0.062, 0.050, 0.060, -0.004, 2.0],
  [0.825, 0.112, 0.070, 0.084, -0.006, 2.2],
  [0.870, 0.138, 0.078, 0.094, -0.008, 2.25],
  [0.920, 0.139, 0.080, 0.092, -0.008, 2.25],
  [0.975, 0.124, 0.076, 0.077, -0.006, 2.25],
  [1.045, 0.108, 0.071, 0.066, -0.004, 2.2],
  [1.110, 0.114, 0.074, 0.069, -0.005, 2.25],
  [1.180, 0.132, 0.083, 0.076, -0.007, 2.35],
  [1.245, 0.147, 0.088, 0.082, -0.009, 2.4],
  [1.295, 0.154, 0.082, 0.082, -0.011, 2.4],
  [1.330, 0.153, 0.070, 0.074, -0.013, 2.3],
  [1.352, 0.130, 0.058, 0.065, -0.013, 2.15],
  [1.370, 0.088, 0.049, 0.058, -0.012, 2.05],
  [1.386, 0.0575, 0.0465, 0.0525, -0.011, 2.0],
  [1.397, 0.0466, 0.0462, 0.0461, -0.0108, 2.0],
  [1.406, 0.0445, 0.0463, 0.0447, -0.0106, 2.0],
  [1.416, 0.0447, 0.0472, 0.0453, -0.0105, 2.0], // стык с шеей головы
  [1.432, 0.0405, 0.0425, 0.0425, -0.0108, 2.0],
  [1.462, 0.0375, 0.0385, 0.0390, -0.0112, 2.0],
  [1.488, 0.0340, 0.0350, 0.0350, -0.0115, 2.0],
]);

function torsoSDF(x, y, z) {
  const t = clamp(y, TORSO.lo, TORSO.hi);
  const [w, f, b, zc, n] = TORSO.at(t);
  let d = capped(section(x, z - zc, w, f, b, n), y, TORSO.lo, TORSO.hi, 0.018);
  const ax = Math.abs(x);
  if (z > zc) {
    d -= 0.0042 * G(ax, y, 0.062, 1.245, 0.036, 0.028);          // грудь
    d += 0.0016 * G(ax, y, 0.0, 1.235, 0.009, 0.055);            // середина груди
    d += 0.0012 * G(ax, y, 0.0, 1.09, 0.007, 0.065);             // линия живота
    d += 0.0034 * G(ax, y, 0.0, 1.035, 0.0048, 0.0062);          // пупок
    // ключицы
    const cy = 1.342 + 0.10 * (ax - 0.03);
    d -= 0.0030 * G(y, 0, cy, 0, 0.0065) * smooth(0.012, 0.035, ax) * (1 - smooth(0.095, 0.135, ax));
    d += 0.0034 * G(ax, y, 0.0, 1.355, 0.010, 0.012);            // яремная ямка
  } else {
    d += 0.0030 * G(ax, y, 0.0, 1.17, 0.008, 0.12);              // позвоночник
    d -= 0.0032 * G(ax, y, 0.065, 1.255, 0.030, 0.042);          // лопатки
    d -= 0.0070 * G(ax, y, 0.062, 0.878, 0.038, 0.040);          // ягодицы
    d += 0.0050 * G(ax, y, 0.0, 0.862, 0.0085, 0.040);
  }
  return d;
}

// ---------- ноги ----------
const HIP = [0.074, 0.890, -0.006];
// [y, центр x, центр z, полуширина, перед, зад]
const LEG = table([
  [0.052, 0.098, -0.014, 0.0270, 0.0290, 0.0300],
  [0.095, 0.097, -0.014, 0.0250, 0.0260, 0.0265],
  [0.160, 0.096, -0.014, 0.0300, 0.0290, 0.0350],
  [0.260, 0.095, -0.013, 0.0420, 0.0360, 0.0530],
  [0.345, 0.093, -0.011, 0.0448, 0.0370, 0.0550],
  [0.420, 0.091, -0.007, 0.0385, 0.0385, 0.0420],
  [0.470, 0.089, -0.004, 0.0405, 0.0420, 0.0400],
  [0.525, 0.088, -0.005, 0.0425, 0.0425, 0.0410],
  [0.620, 0.086, -0.004, 0.0530, 0.0540, 0.0520],
  [0.720, 0.082, -0.004, 0.0640, 0.0630, 0.0660],
  [0.800, 0.078, -0.006, 0.0710, 0.0670, 0.0760],
  [0.860, 0.072, -0.008, 0.0680, 0.0640, 0.0760],
  [0.915, 0.062, -0.008, 0.0560, 0.0540, 0.0640],
]);
function legSDF(x, y, z) { // левая нога (x > 0)
  const t = clamp(y, LEG.lo, LEG.hi);
  const [cx, cz, w, f, b] = LEG.at(t);
  let d = capped(section(x - cx, z - cz, w, f, b, 2.05), y, LEG.lo, LEG.hi, 0.022);
  if (z > cz) {
    d -= 0.0036 * G(x - cx, y, 0, 0.483, 0.017, 0.022);                // коленная чашечка
    d += 0.0016 * G(x - cx, y, 0, 0.438, 0.022, 0.012);
  } else d += 0.0026 * G(x - cx, y, 0, 0.478, 0.014, 0.026);           // ямка под коленом
  // лодыжки
  d -= 0.0040 * G(y, z, 0.092, -0.017, 0.013) * G(x - cx, 0, -0.024, 0, 0.012);
  d -= 0.0040 * G(y, z, 0.081, -0.022, 0.013) * G(x - cx, 0, 0.024, 0, 0.012);
  return d;
}

// ---------- стопа ----------
// [z, центр x, полуширина, верх]
const FOOT = table([
  [-0.060, 0.098, 0.0215, 0.040],
  [-0.040, 0.098, 0.0300, 0.064],
  [-0.012, 0.098, 0.0320, 0.083],
  [0.022, 0.100, 0.0355, 0.061],
  [0.056, 0.102, 0.0415, 0.043],
  [0.090, 0.103, 0.0445, 0.030],
  [0.112, 0.103, 0.0420, 0.023],
]);
const TOES = [ // [смещение x от центра (− к середине тела), конец по z, радиус]
  [-0.0275, 0.157, 0.0128], [-0.0055, 0.150, 0.0092], [0.0111, 0.143, 0.0087], [0.0262, 0.135, 0.0082], [0.0398, 0.126, 0.0076],
];
function footSDF(x, y, z) {
  const t = clamp(z, FOOT.lo, FOOT.hi);
  const [cx, w, top] = FOOT.at(t);
  const hh = top / 2;
  let d = capped(section(x - cx, y - hh, w, hh, hh, 2.5), z, FOOT.lo, FOOT.hi, 0.014);
  for (const [dx, z1, r] of TOES) {
    const toe = cone(x, y, z, [0.103 + dx * 0.88, r * 1.12, 0.093], [0.103 + dx * 1.06, r * 0.92, z1 - r], r * 1.12, r);
    d = smin(d, toe, 0.0045);
  }
  // свод стопы и плоская подошва
  d += 0.006 * G(x, z, cx - 0.032, 0.025, 0.018, 0.030) * (1 - smooth(0.0, 0.022, y));
  return -smin(-d, y - 0.001, 0.007);
}

// ---------- рука (в локальных координатах плеча, смотрит вниз) ----------
const SHOULDER = [0.169, 1.312, -0.014];
const ARM_ANGLE = 0.19;                 // поза покоя: руки чуть отведены
const ELBOW = 0.255, WRIST = 0.487;     // расстояния от плеча
// [s вниз от плеча, смещение x, смещение z, полуширина x, перед, зад]
const ARM = table([
  [-0.028, -0.016, 0.000, 0.0200, 0.0260, 0.0260],
  [-0.004, -0.006, 0.000, 0.0350, 0.0390, 0.0390],
  [0.030, 0.003, 0.000, 0.0390, 0.0400, 0.0400],
  [0.075, 0.002, 0.000, 0.0325, 0.0345, 0.0345],
  [0.140, 0.000, 0.001, 0.0290, 0.0320, 0.0310],
  [0.215, 0.000, 0.000, 0.0240, 0.0260, 0.0250],
  [0.255, 0.000, -0.001, 0.0230, 0.0245, 0.0255],
  [0.305, 0.000, 0.000, 0.0255, 0.0300, 0.0285],
  [0.375, -0.001, 0.001, 0.0210, 0.0255, 0.0240],
  [0.450, -0.001, 0.002, 0.0135, 0.0192, 0.0184],
  [0.487, -0.001, 0.002, 0.0125, 0.0196, 0.0186],
  [0.505, -0.002, 0.002, 0.0124, 0.0220, 0.0215],
]);
// [основание z, радиус, длины фаланг, разворот в стороны]
const FINGERS = [
  [0.0232, 0.0088, [0.036, 0.024, 0.020], 0.075],
  [0.0070, 0.0090, [0.039, 0.027, 0.021], 0.015],
  [-0.0092, 0.0087, [0.036, 0.025, 0.020], -0.050],
  [-0.0246, 0.0078, [0.029, 0.019, 0.018], -0.125],
];
const CURL = [0.10, 0.20, 0.18];
const FINGER_PATHS = FINGERS.map(([z0, r, seg, splay]) => {
  let p = [-0.002, -0.558, z0], ang = 0;
  const pts = [p];
  seg.forEach((L, i) => {
    ang += CURL[i];
    p = [p[0] - Math.sin(ang) * L, p[1] - Math.cos(ang) * L * Math.cos(splay), p[2] + Math.sin(splay) * L];
    pts.push(p);
  });
  return { pts, rad: [r * 1.02, r * 0.95, r * 0.88, r * 0.76] };
});
const THUMB = {
  pts: [[-0.003, -0.505, 0.012], [-0.009, -0.535, 0.036], [-0.015, -0.565, 0.0485], [-0.019, -0.590, 0.0525]],
  rad: [0.0150, 0.0112, 0.0095, 0.0080],
};
const chain = (x, y, z, f) => {
  let d = 1e9;
  for (let i = 0; i < 3; i++) d = smin(d, cone(x, y, z, f.pts[i], f.pts[i + 1], f.rad[i], f.rad[i + 1]), 0.0022);
  return d;
};
function handSDF(x, y, z) {
  if (y > -0.44) return 1e9;
  // ладонь
  const s = -y;
  const P = clamp(s, 0.490, 0.564);
  const k = smooth(0.490, 0.540, P);
  let d = capped(section(x + 0.002, z - 0.001, lerp(0.0125, 0.0108, k), lerp(0.021, 0.032, k), lerp(0.020, 0.033, k), 2.7), s, 0.486, 0.564, 0.009);
  let fingers = 1e9;
  for (const f of FINGER_PATHS) fingers = Math.min(fingers, chain(x, y, z, f)); // без слияния: пальцы раздельные
  d = smin(d, fingers, 0.0055);
  return smin(d, chain(x, y, z, THUMB), 0.008);
}
const COS = Math.cos(ARM_ANGLE), SIN = Math.sin(ARM_ANGLE);
/** Локальные координаты левой руки → мировые. */
const fromArm = (x, y, z) => [SHOULDER[0] + x * COS - y * SIN, SHOULDER[1] + x * SIN + y * COS, SHOULDER[2] + z];
/** Мировые координаты → локальные координаты левой руки. */
function toArm(x, y, z) {
  const px = x - SHOULDER[0], py = y - SHOULDER[1];
  return [px * COS + py * SIN, -px * SIN + py * COS, z - SHOULDER[2]];
}

function armSDF(x, y, z) { // левая рука (x > 0)
  const [lx, ly, lz] = toArm(x, y, z);
  const s = -ly;
  const t = clamp(s, ARM.lo, ARM.hi);
  const [ox, oz, w0, f0, b0] = ARM.at(t);
  const g = 1 + 0.07 * (1 - smooth(0.40, 0.47, s));       // объём плеча и предплечья
  const w = w0 * g, f = f0 * g, b = b0 * g;
  let d = capped(section(lx - ox, lz - oz, w, f, b, 2.05), s, ARM.lo, ARM.hi, 0.012);
  d -= 0.0022 * G(s, lz, ELBOW, -0.022, 0.016, 0.015);   // локоть
  return smin(d, handSDF(lx, ly, lz), 0.010);
}

// ---------- сборка тела ----------
const lowerSDF = (ax, y, z) => {
  let d = 1e9;
  if (y < 1.0) d = legSDF(ax, y, z);
  if (y < 0.14) d = smin(d, footSDF(ax, y, z), 0.016);
  return d;
};
function coreSDF(x, y, z) {
  const ax = Math.abs(x);
  let d = y > 0.74 ? torsoSDF(x, y, z) : 1e9;
  const leg = lowerSDF(ax, y, z);
  // слияние бёдер с тазом; под пахом ноги остаются раздельными
  return smin(d, leg, 0.030 * smooth(0.74, 0.82, y) + 0.001);
}
function bodySDF(x, y, z) {
  const ax = Math.abs(x);
  const core = coreSDF(x, y, z);
  const arm = armSDF(ax, y, z);
  // мягкое слияние только у плеча
  return smin(core, arm, 0.0015 + 0.030 * smooth(1.215, 1.30, y));
}

// ---------- полигонизация (surface nets, пропуск пустых блоков) ----------
function polygonize(f, voxel = VOXEL) {
  const lo = [-0.40, -0.016, -0.17], hi = [0.40, 1.52, 0.20];
  const N = lo.map((v, i) => Math.ceil((hi[i] - v) / voxel) + 1);
  const [nx, ny, nz] = N;
  const field = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  const B = 8, reach = B * voxel * 1.9;
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const c = f(lo[0] + (bi + B / 2) * voxel, lo[1] + (bj + B / 2) * voxel, lo[2] + (bk + B / 2) * voxel);
    const far = Math.abs(c) > reach;
    for (let k = bk; k < Math.min(nz, bk + B); k++) for (let j = bj; j < Math.min(ny, bj + B); j++) for (let i = bi; i < Math.min(nx, bi + B); i++) {
      field[id(i, j, k)] = far ? Math.sign(c) : f(lo[0] + i * voxel, lo[1] + j * voxel, lo[2] + k * voxel);
    }
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [];
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = field[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      const b = a | bit;
      if (a & bit || (v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += (a & 1) + t * ((b & 1) - (a & 1));
      sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
      sz += (a >> 2) + t * ((b >> 2) - (a >> 2));
      n++;
    }
    cell[id(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * voxel, lo[1] + (j + sy / n) * voxel, lo[2] + (k + sz / n) * voxel);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = field[id(i, j, k)] < 0;
    if (a !== field[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !a);
    if (a !== field[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !a);
    if (a !== field[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !a);
  }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

function neighbours(count, idx) {
  const nb = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + ((k + 1) % 3)];
    nb[a].add(b); nb[b].add(a);
  }
  return nb.map((s) => [...s]);
}
function gradient(x, y, z, f = bodySDF) {
  const e = 0.0012;
  const g = [
    f(x + e, y, z) - f(x - e, y, z),
    f(x, y + e, z) - f(x, y - e, z),
    f(x, y, z + e) - f(x, y, z - e),
  ];
  const l = Math.hypot(...g) || 1;
  return g.map((c) => c / l);
}
/** Возвращает вершины на поверхность после сглаживания. */
function project(pos, f = bodySDF) {
  for (let i = 0; i < pos.length; i += 3) {
    const d = clamp(f(pos[i], pos[i + 1], pos[i + 2]), -VOXEL, VOXEL);
    const g = gradient(pos[i], pos[i + 1], pos[i + 2], f);
    for (let c = 0; c < 3; c++) pos[i + c] -= g[c] * d * 0.85;
  }
}
function relax(pos, nb, factor) {
  const out = pos.slice();
  for (let i = 0; i < nb.length; i++) for (let c = 0; c < 3; c++) {
    let s = 0;
    for (const j of nb[i]) s += pos[j * 3 + c];
    out[i * 3 + c] = pos[i * 3 + c] + factor * (s / nb[i].length - pos[i * 3 + c]);
  }
  pos.set(out);
}

function compact(pos, idx) {
  const map = new Map(), p = [];
  const out = Uint32Array.from(idx, (v) => {
    if (!map.has(v)) { map.set(v, p.length / 3); p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); }
    return map.get(v);
  });
  return { pos: p, idx: [...out] };
}

// ---------- упрощение по зонам (границы зон заблокированы, поэтому щелей нет) ----------
function simplifyByZones({ pos, idx }) {
  const zones = { hands: [], feet: [], rest: [] };
  for (let i = 0; i < idx.length; i += 3) {
    const c = [0, 1, 2].map((k) => (pos[idx[i] * 3 + k] + pos[idx[i + 1] * 3 + k] + pos[idx[i + 2] * 3 + k]) / 3);
    const hand = isArm(...c) && -toArm(Math.abs(c[0]), c[1], c[2])[1] > 0.47;
    zones[hand ? 'hands' : c[1] < 0.11 ? 'feet' : 'rest'].push(idx[i], idx[i + 1], idx[i + 2]);
  }
  return Object.entries(zones).flatMap(([name, list]) => [
    ...MeshoptSimplifier.simplify(Uint32Array.from(list), pos, 3, TRIS[name] * 3, 0.05, ['LockBorder'])[0],
  ]);
}

// ---------- бельё: ровные кромки (разрез треугольников по уровню) ----------
const isArm = (x, y, z) => armSDF(Math.abs(x), y, z) < coreSDF(x, y, z);
const WAIST = (x, y, z) => y - (0.958 + 0.012 * smooth(0.02, -0.08, z)); // сзади чуть выше
const HEM = (x, y) => y - (0.742 + 0.012 * smooth(0.04, 0.14, Math.abs(x)));
function cut(m, fn) {
  const val = [];
  for (let i = 0; i < m.pos.length / 3; i++) {
    const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
    val.push(isArm(...p) ? NaN : fn(...p));
  }
  const edge = new Map(), out = [];
  const split = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!edge.has(key)) {
      const t = val[a] / (val[a] - val[b]);
      edge.set(key, m.pos.length / 3);
      for (let c = 0; c < 3; c++) m.pos.push(lerp(m.pos[a * 3 + c], m.pos[b * 3 + c], t));
      val.push(0);
    }
    return edge.get(key);
  };
  for (let i = 0; i < m.idx.length; i += 3) {
    const tri = m.idx.slice(i, i + 3);
    const above = [], below = [];
    let crossed = false;
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      if (!(val[a] < 0)) above.push(a);
      if (!(val[a] > 0)) below.push(a);
      if (val[a] * val[b] < 0) { const v = split(a, b); above.push(v); below.push(v); crossed = true; }
    }
    if (!crossed) { out.push(...tri); continue; }
    for (const poly of [above, below]) for (let k = 1; k < poly.length - 1; k++) out.push(poly[0], poly[k], poly[k + 1]);
  }
  m.idx = out;
}

// ---------- веса костей ----------
const BONES = ['Hips', 'Body', 'Arm_L', 'Forearm_L', 'Arm_R', 'Forearm_R', 'Leg_L', 'Leg_R', 'Head'];
function weights(pos, nb) {
  const n = pos.length / 3;
  let w = Array.from({ length: n }, (_, i) => {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const out = new Array(BONES.length).fill(0);
    const side = x >= 0 ? 0 : 1;
    const ax = Math.abs(x);
    const [, ly] = toArm(ax, y, z);
    const s = -ly;
    const diff = coreSDF(x, y, z) - armSDF(ax, y, z); // > 0 — вершина ближе к руке
    let arm = smooth(-0.022, 0.022, diff);
    if (y > 1.20) arm = lerp(arm, smooth(-0.035, 0.045, s + (ax - SHOULDER[0]) * 0.9), smooth(1.20, 1.27, y));
    if (y > 1.20) arm *= smooth(0.095, 0.185, ax);
    if (s > 0.13 && diff > -0.004) arm = 1;
    const fore = smooth(ELBOW - 0.045, ELBOW + 0.045, s);
    out[2 + side * 2] = arm * (1 - fore);
    out[3 + side * 2] = arm * fore;
    const rest = 1 - arm;
    const leg = rest * (1 - smooth(0.76, 0.90, y));
    const chest = rest * smooth(0.99, 1.15, y) * (1 - smooth(1.375, 1.415, y));
    out[6 + side] = leg;
    out[1] = chest;
    out[0] = Math.max(0, rest - leg - chest);
    return out;
  });
  // диффузия весов у плеч и локтей — чтобы сгибы были без заломов
  const soft = (i) => {
    const [, ly] = toArm(Math.abs(pos[i * 3]), pos[i * 3 + 1], pos[i * 3 + 2]);
    return (pos[i * 3 + 1] > 1.16 && -ly < 0.13) || Math.abs(-ly - ELBOW) < 0.07;
  };
  const mask = Array.from({ length: n }, (_, i) => soft(i));
  for (let it = 0; it < 14; it++) {
    w = w.map((v, i) => {
      if (!mask[i]) return v;
      return v.map((c, b) => 0.5 * c + (0.5 * nb[i].reduce((s, j) => s + w[j][b], 0)) / nb[i].length);
    });
  }
  // верх шеи следует за головой: на срезе (y = 1.416) вес ровно 1, поэтому стык не расходится при поворотах
  w.forEach((v, i) => {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (y < 1.362 || Math.hypot(x, z + 0.0105) > 0.085) return;
    const h = smooth(1.362, 1.4155, y);
    for (let b = 0; b < v.length; b++) v[b] *= 1 - h;
    v[BONES.indexOf('Head')] += h;
  });
  const joints = new Uint8Array(n * 4), wts = new Float32Array(n * 4);
  w.forEach((v, i) => {
    const top = v.map((c, b) => [c, b]).sort((a, b) => b[0] - a[0]).slice(0, 4);
    const sum = top.reduce((s, t) => s + t[0], 0);
    top.forEach(([c, b], k) => { joints[i * 4 + k] = c > 0 ? b : 0; wts[i * 4 + k] = c / sum; });
  });
  return { joints, wts };
}

// ---------- запись в GLB ----------
const IO = new NodeIO();

/**
 * Подгонка нижнего края шеи (последние 3 см меша головы): у среза был узкий «ободок»,
 * из-за которого на стыке с телом оставалась перетяжка. Лицо и остальная голова не меняются.
 */
const NECK_PUSH = table([[1.416, 0.0025], [1.420, 0.0013], [1.425, 0.0007], [1.434, 0.0004], [1.446, 0]]);
function fitNeck(head) {
  const skull = head.listChildren().find((n) => n.getName() === 'HeadCenter').listChildren().find((n) => n.getName() === 'skull');
  if (skull.getExtras().neckFitted) return; // повторный запуск не расширяет шею дважды
  const prim = skull.getMesh().listPrimitives()[0];
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), ix = prim.getIndices().getArray();
  const scale = head.getScale()[0], base = head.getTranslation()[1];
  const before = P.getArray().slice(), after = before.slice(), moved = new Set();
  for (let i = 0; i < P.getCount(); i++) {
    const y = base + (before[i * 3 + 1] + 0.128) * scale;
    if (y >= 1.446) continue;
    const x = before[i * 3] * scale, z = before[i * 3 + 2] * scale + 0.0105;
    const r = Math.hypot(x, z);
    const push = NECK_PUSH.at(Math.max(y, 1.416))[0] * (1 - smooth(0.056, 0.068, r)) / scale;
    if (push <= 0 || r < 0.02) continue;
    after[i * 3] += (x / r) * push;
    after[i * 3 + 2] += (z / r) * push;
    moved.add(i);
  }
  // нормали: к исходным добавляется только изменение от сдвига (швы меша сохраняются)
  const normalsOf = (p) => {
    const out = new Float64Array(p.length);
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3];
      const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const o of [a, b, c]) for (let k = 0; k < 3; k++) out[o + k] += n[k];
    }
    for (let o = 0; o < out.length; o += 3) {
      const l = Math.hypot(out[o], out[o + 1], out[o + 2]) || 1;
      for (let k = 0; k < 3; k++) out[o + k] /= l;
    }
    return out;
  };
  const n0 = normalsOf(before), n1 = normalsOf(after), normals = N.getArray().slice();
  for (let o = 0; o < normals.length; o += 3) {
    const n = [0, 1, 2].map((k) => normals[o + k] + n1[o + k] - n0[o + k]);
    const l = Math.hypot(...n) || 1;
    if (n.some((c, k) => Math.abs(n1[o + k] - n0[o + k]) > 1e-6)) for (let k = 0; k < 3; k++) normals[o + k] = n[k] / l;
  }
  P.setArray(after); N.setArray(normals);
  skull.setExtras({ ...skull.getExtras(), neckFitted: true });
  console.log(`✓ край шеи подогнан: ${moved.size} вершин`);
}

/** Нормали головы на нижнем срезе шеи — чтобы свет переходил на тело без полосы. */
function neckNormals(head) {
  const skull = head.listChildren().find((n) => n.getName() === 'HeadCenter').listChildren().find((n) => n.getName() === 'skull');
  const prim = skull.getMesh().listPrimitives()[0];
  const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL');
  const out = [], p = [], n = [];
  const hs = head.getScale()[0], hy = head.getTranslation()[1], cy = 0.128;
  for (let i = 0; i < P.getCount(); i++) {
    P.getElement(i, p);
    const w = [p[0] * hs, hy + (p[1] + cy) * hs, p[2] * hs];
    if (w[1] < 1.4175) { N.getElement(i, n); out.push({ p: w, n: [...n] }); }
  }
  return out;
}

async function main() {
  await MeshoptSimplifier.ready;
  const doc = await IO.read(FILE);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const avatar = scene.listChildren().find((n) => n.getName() === 'Avatar');
  const child = (name) => avatar.listChildren().find((n) => n.getName() === name);
  const head = child('Head');
  fitNeck(head);

  const raw = polygonize(bodySDF);
  const nbRaw = neighbours(raw.pos.length / 3, raw.idx);
  for (let it = 0; it < 3; it++) { relax(raw.pos, nbRaw, 0.5); relax(raw.pos, nbRaw, -0.52); }
  project(raw.pos);
  const m = compact(raw.pos, simplifyByZones(raw));
  cut(m, WAIST);
  cut(m, HEM);
  const pos = new Float32Array(m.pos);
  const idx = new Uint32Array(m.idx);
  const count = pos.length / 3;

  const normals = new Float32Array(count * 3);
  const ring = neckNormals(head);
  for (let i = 0; i < count; i++) {
    const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    let g = gradient(...p);
    const blend = smooth(1.392, 1.416, p[1]) * (1 - smooth(1.418, 1.432, p[1]));
    if (blend > 0 && ring.length) {
      const a = Math.atan2(p[0], p[2] + 0.0105);
      let best = ring[0], bd = 1e9;
      for (const r of ring) { const d = Math.abs(Math.atan2(Math.sin(a - Math.atan2(r.p[0], r.p[2] + 0.0105)), Math.cos(a - Math.atan2(r.p[0], r.p[2] + 0.0105)))); if (d < bd) { bd = d; best = r; } }
      g = g.map((c, k) => lerp(c, best.n[k], blend));
      const l = Math.hypot(...g); g = g.map((c) => c / l);
    }
    normals.set(g, i * 3);
  }

  const { joints, wts } = weights(pos, neighbours(count, idx));

  // убираем прежнее тело (старые трубки или предыдущую сборку этого скрипта)
  const drop = (node) => { for (const c of node.listChildren()) drop(c); node.dispose(); };
  for (const n of avatar.listChildren()) if (n !== head && n.getName() !== 'slot_clothing') drop(n);
  for (const s of root.listSkins()) s.dispose();
  const slot = child('slot_clothing');
  avatar.removeChild(head); avatar.removeChild(slot);

  const buffer = root.listBuffers()[0];
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);

  const skin = root.listMaterials().find((x) => x.getName() === 'skin');
  let under = root.listMaterials().find((x) => x.getName() === 'base_layer');
  under ??= doc.createMaterial('base_layer').setBaseColorFactor([0.0075, 0.0091, 0.0137, 1]).setRoughnessFactor(0.7).setMetallicFactor(0);

  const position = acc('VEC3', pos), normal = acc('VEC3', normals), j0 = acc('VEC4', joints), w0 = acc('VEC4', wts);
  const parts = { skin: [], under: [] };
  for (let i = 0; i < idx.length; i += 3) {
    const t = [idx[i], idx[i + 1], idx[i + 2]];
    const c = [0, 1, 2].map((k) => (pos[t[0] * 3 + k] + pos[t[1] * 3 + k] + pos[t[2] * 3 + k]) / 3);
    parts[!isArm(...c) && WAIST(...c) < 0 && HEM(...c) > 0 ? 'under' : 'skin'].push(...t);
  }
  const mesh = doc.createMesh('body');
  for (const [key, material] of [['skin', skin], ['under', under]]) {
    // у каждого примитива свой компактный набор вершин
    const map = new Map(), order = [];
    const local = parts[key].map((v) => { if (!map.has(v)) { map.set(v, order.length); order.push(v); } return map.get(v); });
    const pick = (src, size, Type) => { const a = new Type(order.length * size); order.forEach((v, i) => a.set(src.subarray(v * size, v * size + size), i * size)); return a; };
    mesh.addPrimitive(doc.createPrimitive().setMaterial(material)
      .setIndices(acc('SCALAR', new Uint16Array(local)))
      .setAttribute('POSITION', acc('VEC3', pick(pos, 3, Float32Array)))
      .setAttribute('NORMAL', acc('VEC3', pick(normals, 3, Float32Array)))
      .setAttribute('JOINTS_0', acc('VEC4', pick(joints, 4, Uint8Array)))
      .setAttribute('WEIGHTS_0', acc('VEC4', pick(wts, 4, Float32Array))));
  }
  for (const a of [position, normal, j0, w0]) a.dispose();

  // скелет
  const joint = (name, t = [0, 0, 0], rz = 0) => doc.createNode(name).setTranslation(t).setRotation([0, 0, Math.sin(rz / 2), Math.cos(rz / 2)]);
  const bones = {}, world = {};
  const identity = { t: [0, 0, 0], a: 0 };
  for (const name of ['Hips', 'Body']) { bones[name] = joint(name); world[name] = identity; avatar.addChild(bones[name]); }
  for (const [side, sx] of [['L', 1], ['R', -1]]) {
    const leg = joint(`Leg_${side}`, [sx * HIP[0], HIP[1], HIP[2]]);
    world[`Leg_${side}`] = { t: [sx * HIP[0], HIP[1], HIP[2]], a: 0 };
    const a = sx * ARM_ANGLE;
    const sh = [sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]];
    const arm = joint(`Arm_${side}`, sh, a);
    const fore = joint(`Forearm_${side}`, [0, -ELBOW, 0]);
    arm.addChild(fore);
    world[`Arm_${side}`] = { t: sh, a };
    world[`Forearm_${side}`] = { t: [sh[0] + Math.sin(a) * ELBOW, sh[1] - Math.cos(a) * ELBOW, sh[2]], a };
    avatar.addChild(arm); avatar.addChild(leg);
    Object.assign(bones, { [`Leg_${side}`]: leg, [`Arm_${side}`]: arm, [`Forearm_${side}`]: fore });
  }
  const ibm = new Float32Array(BONES.length * 16);
  BONES.forEach((name, i) => {
    if (name === 'Head') return;
    const { t, a } = world[name], c = Math.cos(a), s = Math.sin(a);
    ibm.set([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, -(c * t[0] + s * t[1]), s * t[0] - c * t[1], -t[2], 1], i * 16);
  });
  // голова — тоже кость: учитываем её масштаб в матрице привязки
  const hs = head.getScale()[0], ht = head.getTranslation();
  ibm.set([1 / hs, 0, 0, 0, 0, 1 / hs, 0, 0, 0, 0, 1 / hs, 0, -ht[0] / hs, -ht[1] / hs, -ht[2] / hs, 1], BONES.indexOf('Head') * 16);
  bones.Head = head;
  const rig = doc.createSkin('rig').setInverseBindMatrices(acc('MAT4', ibm)).setSkeleton(avatar);
  for (const name of BONES) rig.addJoint(bones[name]);
  avatar.addChild(doc.createNode('BodyMesh').setMesh(mesh).setSkin(rig));
  avatar.addChild(head); avatar.addChild(slot);

  await doc.transform(prune({ keepLeaves: true, keepAttributes: true }));
  await IO.write(FILE, doc);
  console.log(`✓ тело: ${idx.length / 3} треугольников, ${count} вершин`);

}

export {
  TORSO, LEG, FOOT, ARM, SHOULDER, ELBOW, BONES, clamp, smooth, lerp, G, smin, section, capped, cone,
  torsoSDF, legSDF, footSDF, armSDF, toArm, fromArm, polygonize, neighbours, relax, project, gradient, compact,
};

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
