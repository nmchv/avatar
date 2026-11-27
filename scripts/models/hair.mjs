/**
 * Волосы hair_01 (стрижка с косой чёлкой), hair_02 (высокий хвост с кольцом), hair_03 (ирокез).
 * Скальп повторяет форму головы (по той же функции, что и череп) с линией роста волос,
 * сверху — пряди-ленты, уложенные вдоль поверхности. Координаты — HeadCenter.
 */
import { THREE, mat, mesh, group, grid, finish, sweep, pchip, smooth, clamp, lerp } from '../lib/kit.mjs';
import { HA, HB, HC, headPoint } from './head.mjs';

const DEG = Math.PI / 180;
const dirOf = (phi, el) => [Math.sin(phi) * Math.cos(el), Math.sin(el), Math.cos(phi) * Math.cos(el)];
function normalOf(d) {
  const n = new THREE.Vector3(d[0] / HA, d[1] / HB, d[2] / HC).normalize();
  return n;
}
/** Точка над поверхностью головы: направление (phi, el), подъём off вдоль нормали. */
function shell(phi, el, off) {
  const d = dirOf(phi, el);
  const p = headPoint(...d), n = normalOf(d);
  return [p[0] + n.x * off, p[1] + n.y * off, p[2] + n.z * off];
}
const shellDir = (d, off) => {
  const l = Math.hypot(...d); const u = d.map((v) => v / l);
  const p = headPoint(...u), n = normalOf(u);
  return [p[0] + n.x * off, p[1] + n.y * off, p[2] + n.z * off];
};

/** Линия роста: ключи [|phi|, el°] → функция. */
function hairline(keys) {
  const f = pchip(keys.map((k) => k[0]), keys.map((k) => k[1] * DEG));
  return (phi) => f(Math.abs(phi));
}

/** Скальп: оболочка толщиной thk от линии роста до макушки, с закруглённой кромкой. */
function scalp(hl, thk, nu = 56, nv = 12) {
  const g = grid(nu, nv, (u, v) => {
    const phi = (u * 2 - 1) * Math.PI;
    const e0 = hl(phi);
    const w = Math.pow(v, 1.25);
    const el = e0 + (Math.PI / 2 - e0) * w;
    const off = 0.0012 + (thk - 0.0012) * smooth(0, 0.14, v);
    return shell(phi, el, off);
  });
  return finish(g, { center: [0, 0.02, 0] });
}

/** Прядь: лента вдоль заданного пути. */
function lock(pts, w, t = 0.0034, { radial = 5, steps = 6, tipCap = true } = {}) {
  return sweep({
    pts, radial, steps, up: (u, c) => { const l = Math.hypot(c.x / HA, c.y / HB, c.z / HC) || 1; return [c.x / HA / l, c.y / HB / l, c.z / HC / l]; },
    prof: [[0, t * 0.9, w * 0.45], [0.35, t, w], [0.75, t * 0.8, w * 0.7], [1, t * 0.25, w * 0.12]],
    caps: [false, tipCap], capSteps: 2,
  });
}

const hairMat = (color, o = {}) => mat('hair', color, { roughness: 0.35, ...o });

// ---------- 1. стрижка с косой чёлкой ----------
function hair1() {
  const g = group('hair');
  const m = hairMat('#1b2030', { metalness: 0.15 });
  const hl = hairline([[0, 40], [0.5, 38], [0.95, 26], [1.3, 12], [1.57, 14], [1.8, -2], [2.2, -26], [3.14, -36]]);
  g.add(mesh('scalp', scalp(hl, 0.0050), m));
  const N = 16;
  for (let i = 0; i < N; i++) {
    const phi0 = -Math.PI + ((i + 0.5) / N) * Math.PI * 2;
    // чёлка делается отдельно — спереди пряди короче
    const front = Math.abs(phi0) < 0.7;
    const e1 = hl(phi0) + (front ? 0.30 : 0.02);
    const pts = [];
    for (let k = 0; k <= 4; k++) {
      const l = k / 4;
      const el = lerp(84 * DEG, e1, Math.pow(l, 0.9));
      const phi = phi0 + 0.14 * Math.sin(l * Math.PI * 0.9 + phi0 * 2) * (1 - l * 0.4);
      pts.push(shell(phi, el, 0.0042 + 0.0016 * Math.sin(l * Math.PI) + (l > 0.85 ? 0.001 : 0)));
    }
    g.add(mesh(`lock_${i}`, lock(pts, 0.0105, 0.0030), m));
  }
  // чёлка набок: две крупные пряди
  const fr = (cfg) => cfg.map(([p, e, o]) => shell(p, e * DEG, o));
  g.add(mesh('fringe_a', lock(fr([[0.75, 66, 0.0050], [0.38, 55, 0.0125], [0.00, 44, 0.0165], [-0.40, 36, 0.0130], [-0.80, 27, 0.0070]]), 0.0230, 0.0062, { radial: 6, steps: 9 }), m));
  g.add(mesh('fringe_b', lock(fr([[0.45, 62, 0.0048], [0.12, 50, 0.0105], [-0.22, 41, 0.0130], [-0.58, 33, 0.0090]]), 0.0170, 0.0050, { radial: 6, steps: 8 }), m));
  return g;
}

// ---------- 2. высокий хвост ----------
function hair2() {
  const g = group('hair');
  const m = hairMat('#d9deea', { metalness: 0.2, roughness: 0.3 });
  const accent = mat('accent', '#5b8def', { emissive: '#5b8def', emissiveIntensity: 1.3, metalness: 0.5, roughness: 0.3 });
  const hl = hairline([[0, 38], [0.5, 36], [0.95, 25], [1.3, 13], [1.57, 14], [1.8, 0], [2.3, -22], [3.14, -32]]);
  g.add(mesh('scalp', scalp(hl, 0.0048), m));
  const T = shell(Math.PI, 52 * DEG, 0.0085); // точка стяжки (затылок, высоко)
  const Td = new THREE.Vector3(...dirOf(Math.PI, 52 * DEG));
  const N = 14;
  for (let i = 0; i < N; i++) {
    const phi0 = -Math.PI + ((i + 0.5) / N) * Math.PI * 2;
    const d0 = new THREE.Vector3(...dirOf(phi0, hl(phi0) + 0.03));
    const pts = [];
    for (let k = 0; k <= 4; k++) {
      const l = k / 4;
      const d = d0.clone().lerp(Td, Math.pow(l, 1.1)).normalize();
      pts.push(shellDir(d.toArray(), 0.0042 + 0.0050 * smooth(0.2, 1, l)));
    }
    pts[pts.length - 1] = [T[0] * 0.98, T[1] * 0.98, T[2] * 0.98];
    g.add(mesh(`lock_${i}`, lock(pts, 0.0095, 0.0030, { tipCap: false }), m));
  }
  // хвост: пучок лент из точки стяжки — короткая дуга вверх-назад, затем падает вниз за головой
  const tails = [[0, 1.0, 0.0], [1, 0.92, 0.009], [2, 0.92, -0.009], [3, 0.82, 0.017], [4, 0.82, -0.017]];
  for (const [k, sc, sx] of tails) {
    const pts = [
      [T[0], T[1] - 0.004, T[2] + 0.002],
      [sx * 0.5, T[1] + 0.020, T[2] - 0.026],
      [sx * 1.0, T[1] + 0.026, T[2] - 0.064],
      [sx * 1.4, T[1] + 0.004, T[2] - 0.094],
      [sx * 1.7, T[1] - 0.050 * sc, T[2] - 0.108],
      [sx * 1.9, T[1] - 0.125 * sc, T[2] - 0.104],
    ];
    g.add(mesh(`tail_${k}`, sweep({
      pts, radial: 6, steps: 9, up: [1, 0, 0],
      prof: [[0, 0.0085, 0.0145], [0.3, 0.0105, 0.0185], [0.75, 0.0080, 0.0140], [1, 0.0012, 0.0030]],
      caps: [false, true], capSteps: 2,
    }), m));
  }
  // кольцо-стяжка
  const ring = new THREE.TorusGeometry(0.0205, 0.0052, 6, 18);
  g.add(mesh('ring', ring, accent, { p: [T[0], T[1] + 0.002, T[2] - 0.010], r: [Math.PI / 2 - 0.80, 0, 0] }));
  return g;
}

// ---------- 3. ирокез ----------
function hair3() {
  const g = group('hair');
  const m = hairMat('#4f86f0', { metalness: 0.1, roughness: 0.3, emissive: '#16346b', emissiveIntensity: 0.6 });
  const stub = hairMat('#222735', { roughness: 0.8 });
  const hl = hairline([[0, 38], [0.6, 33], [1.0, 22], [1.4, 12], [1.8, -3], [2.4, -24], [3.14, -33]]);
  g.add(mesh('scalp', scalp(hl, 0.0034, 56, 12), stub));
  const N = 14, a0 = 40 * DEG, a1 = 196 * DEG;
  for (let i = 0; i < N; i++) {
    const s = i / (N - 1);
    const a = lerp(a0, a1, s);
    const base = [0, Math.sin(a), Math.cos(a)];
    const P = shellDir(base, 0.0012);
    const nrm = new THREE.Vector3(base[0] / HA, base[1] / HB, base[2] / HC).normalize();
    const tb = new THREE.Vector3(0, Math.cos(a), -Math.sin(a)); // направление к затылку
    const h = 0.046 + 0.052 * Math.sin(Math.pow(s, 0.85) * Math.PI);
    const at = (kn, kt) => [P[0], P[1] + nrm.y * h * kn + tb.y * h * kt, P[2] + nrm.z * h * kn + tb.z * h * kt];
    const pts = [[P[0], P[1] - nrm.y * 0.004, P[2] - nrm.z * 0.004], at(0.45, 0.06), at(0.78, 0.24), at(1.0, 0.50)];
    g.add(mesh(`spike_${i}`, sweep({
      pts, radial: 6, steps: 6, up: [1, 0, 0],
      prof: [[0, 0.0078, 0.0160], [0.5, 0.0058, 0.0118], [1, 0.0010, 0.0018]],
      caps: [false, true], capSteps: 2,
    }), m));
  }
  return g;
}

export function buildHair(variant) { return variant === 1 ? hair1() : variant === 2 ? hair2() : hair3(); }
