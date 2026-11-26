/**
 * Базовое тело base_01: голова с лицом, шея, торс, руки с пальцами, ноги со ступнями.
 * Контракт узлов (см. MODEL_REQUIREMENTS.md): Head/HeadCenter/slot_*, Body, Arm_L/R → Forearm_L/R, Leg_L/R, slot_clothing.
 * Габариты тела остаются внутри одежды, поэтому clothing_* садится без правок.
 */
import { THREE, mat, mesh, group, sphere, sweep, blob, finish, merge, mirrorX, smooth, G, clamp, SKIN } from '../lib/kit.mjs';
import { headGeometry, onSkin, surface, HA, HB, HC } from './head.mjs';

// ---------- лицо ----------
const LIPS = () => mat('lips', '#c4727b', { roughness: 0.38 });
const BROW = () => mat('brow', '#20232c', { roughness: 0.8 });
const MOUTH_IN = () => mat('mouth_inner', '#2a0f16', { roughness: 0.9 });

export const MOUTH = { y: -0.0545, depth: 0.0 };

function lip(upper) {
  const N = 9, pts = [];
  for (let i = 0; i < N; i++) {
    const x = -0.0232 + (0.0464 * i) / (N - 1), k = (x / 0.0232) ** 2;
    const y = upper
      ? -0.0480 + 0.0042 * k - 0.0012 * Math.exp(-((x / 0.004) ** 2)) // «лук Амура»
      : -0.0616 + 0.0108 * k;
    pts.push(onSkin(x, y, 0.0006));
  }
  const th = upper ? 0.0022 : 0.0026, ht = upper ? 0.0036 : 0.0050;
  return sweep({
    pts, radial: 8, steps: 12,
    prof: [[0, 0.0009, 0.0014], [0.1, th * 0.8, ht * 0.7], [0.5, th, ht], [0.9, th * 0.8, ht * 0.7], [1, 0.0009, 0.0014]],
    up: (t, c) => surface(c.x, c.y).n.toArray(),
  });
}

function brow(sx) {
  const N = 8, pts = [];
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1), x = 0.016 + u * 0.056;
    const y = 0.0490 + 0.0070 * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.8) - 0.003 * u * u;
    pts.push(onSkin(sx * x, y, 0.0006));
  }
  const g = sweep({
    pts, radial: 6, steps: 10,
    prof: [[0, 0.0014, 0.0030], [0.25, 0.0018, 0.0042], [0.6, 0.0016, 0.0036], [1, 0.0005, 0.0009]],
    up: (t, c) => surface(c.x, c.y).n.toArray(),
  });
  return g;
}

function buildFace(hc) {
  hc.add(mesh('skull', headGeometry(), SKIN()));
  hc.add(mesh('lip_upper', lip(true), LIPS()));
  hc.add(mesh('lip_lower', lip(false), LIPS()));
  const mz = surface(0, MOUTH.y).z;
  hc.add(mesh('mouth_inner', blob(12, 8, (x, y, z) => [x * 0.0205, y * 0.0034, z * 0.0036]), MOUTH_IN(), { p: [0, MOUTH.y, mz - 0.0024] }));
  hc.add(mesh('brow_L', brow(1), BROW()));
  hc.add(mesh('brow_R', brow(-1), BROW()));
  for (const s of ['hair', 'eyes', 'ears', 'teeth']) hc.add(group(`slot_${s}`));
}

// ---------- торс ----------
function buildTorso() {
  const y0 = 0.86, y1 = 1.52;
  const keys = [ // [y, a(z), b(x)]
    [0.86, 0.100, 0.150], [0.92, 0.110, 0.168], [0.98, 0.112, 0.170], [1.05, 0.103, 0.158],
    [1.11, 0.098, 0.148], [1.19, 0.104, 0.166], [1.26, 0.110, 0.188], [1.32, 0.114, 0.212],
    [1.365, 0.108, 0.200], [1.40, 0.088, 0.135], [1.42, 0.066, 0.083], [1.435, 0.054, 0.056],
    [1.46, 0.049, 0.048], [1.52, 0.048, 0.047],
  ].map(([y, a, b]) => [(y - y0) / (y1 - y0), a, b]);
  const warp = (x, y, z) => {
    // грудные мышцы, лопатки, ягодицы, скругление трапеций
    const sx = Math.abs(x);
    if (z > 0) z += 0.0050 * G(sx, y, 0.070, 1.265, 0.046, 0.032) - 0.0016 * G(sx, y, 0.0, 1.24, 0.008, 0.06);
    if (z < 0) { z -= 0.0035 * G(sx, y, 0.075, 1.27, 0.05, 0.04); z -= 0.0060 * G(sx, y, 0.065, 0.93, 0.05, 0.04); }
    return [x, y, z];
  };
  return sweep({
    pts: [[0, y0, 0], [0, 1.43, 0], [0, y1, 0.006]], prof: keys, radial: 28, steps: 22, n: 2.15, up: [0, 0, 1],
    caps: [false, true], capSteps: 2, warp,
  });
}

function buildBriefs() {
  const y0 = 0.806, y1 = 0.975;
  const keys = [[0.806, 0.058, 0.086], [0.828, 0.088, 0.130], [0.86, 0.106, 0.160], [0.90, 0.116, 0.176], [0.95, 0.119, 0.180], [0.975, 0.118, 0.178]]
    .map(([y, a, b]) => [(y - y0) / (y1 - y0), a, b]);
  return sweep({ pts: [[0, y0, 0], [0, y1, 0]], prof: keys, radial: 28, steps: 9, n: 2.1, caps: [true, false], capSteps: 2 });
}
/** Короткие штанины трусов: концентрично бедру, чтобы кромка была чистым кольцом. */
function buildBriefLeg() {
  const yt = 0.04, yb = -0.095;
  return sweep({
    pts: [[0, yt, 0], [0, yb, 0]], radial: 20, steps: 5, caps: [false, false],
    prof: [[0, 0.087, 0.083], [1, 0.090, 0.086]],
  });
}

// ---------- ноги ----------
function buildLeg() {
  const yt = 0.03, yb = -0.868;
  const keys = [ // [y(локально), a(z), b(x)]
    [0.03, 0.084, 0.080], [-0.12, 0.086, 0.082], [-0.26, 0.078, 0.072], [-0.40, 0.062, 0.058], [-0.445, 0.058, 0.054],
    [-0.50, 0.057, 0.053], [-0.58, 0.058, 0.052], [-0.70, 0.047, 0.041], [-0.80, 0.037, 0.034], [-0.868, 0.034, 0.033],
  ].map(([y, a, b]) => [(yt - y) / (yt - yb), a, b]);
  const warp = (x, y, z) => {
    if (z > 0) z += 0.0055 * G(Math.abs(x), y, 0, -0.44, 0.03, 0.035);       // коленная чашечка
    if (z < 0) z -= 0.007 * G(Math.abs(x), y, 0, -0.58, 0.04, 0.07);        // икра
    return [x, y, z];
  };
  return sweep({ pts: [[0, yt, 0], [0, -0.44, 0], [0, yb, -0.002]], prof: keys, radial: 18, steps: 20, n: 2.05, caps: [false, true], warp });
}

function buildFoot() {
  return blob(18, 12, (dx, dy, dz) => {
    const f = smooth(0.0, 1.0, dz);       // носок
    const h = smooth(0.0, 1.0, -dz);      // пятка
    let x = dx * 0.040 * (1 - 0.30 * f - 0.14 * h);
    let y = dy * 0.033 * (1 - 0.45 * f);
    if (y < -0.028) y = -0.028 - (-0.028 - y) * 0.25;     // плоская подошва
    let z = dz * 0.088;
    return [x, y, z];
  });
}

// ---------- руки ----------
/** Кисть (для левой руки; правая получается зеркалом). Локальные координаты — узла Forearm. */
function buildHand() {
  const parts = [];
  const wy = -0.248;
  // ладонь
  parts.push(blob(16, 10, (dx, dy, dz) => {
    const w = 1 - 0.18 * smooth(0, 1, -dy);     // к запястью уже
    return [dx * 0.0172 * w, -0.283 + dy * 0.0385, dz * 0.0315 * w];
  }));
  // пальцы: [z, длина, радиус, изгибы по фалангам]
  const fingers = [
    [0.0225, 0.034, 0.0078, [0.10, 0.34, 0.30]],
    [0.0075, 0.038, 0.0080, [0.12, 0.40, 0.36]],
    [-0.0075, 0.035, 0.0077, [0.16, 0.46, 0.42]],
    [-0.0222, 0.027, 0.0068, [0.20, 0.50, 0.46]],
  ];
  for (const [z, L, r, bends] of fingers) {
    let x = -0.001, y = -0.306, ang = 0;
    const pts = [[x, y, z]];
    const seg = [0.44, 0.31, 0.25];
    seg.forEach((k, i) => {
      ang += bends[i];
      x += -Math.sin(ang) * L * k; y += -Math.cos(ang) * L * k;
      pts.push([x, y, z]);
    });
    parts.push(sweep({
      pts, radial: 6, steps: 5, capSteps: 2, up: [1, 0, 0],
      prof: [[0, r * 0.98, r * 1.0], [0.5, r * 0.92, r * 0.95], [1, r * 0.74, r * 0.78]],
    }));
  }
  // большой палец
  parts.push(sweep({
    pts: [[-0.003, -0.262, 0.022], [-0.008, -0.285, 0.037], [-0.0125, -0.309, 0.044], [-0.0135, -0.328, 0.0435]],
    radial: 6, steps: 6, capSteps: 2, up: [1, 0, 0],
    prof: [[0, 0.0100, 0.0100], [0.5, 0.0088, 0.0088], [1, 0.0070, 0.0072]],
  }));
  // возвышение у основания большого пальца
  parts.push(blob(10, 8, (dx, dy, dz) => [-0.004 + dx * 0.0105, -0.272 + dy * 0.020, 0.020 + dz * 0.0125]));
  return merge(parts.map((g) => { const c = g.clone(); c.deleteAttribute('uv'); return c; }));
}

function buildArmGeoms() {
  // верхняя часть: дельта + плечо
  const upper = merge([
    sweep({
      pts: [[0, 0.0, 0], [0, -0.272, 0]], radial: 14, steps: 8, up: [0, 0, 1], caps: [false, true], capSteps: 2,
      prof: [[0, 0.053, 0.051], [0.12, 0.054, 0.052], [0.32, 0.052, 0.050], [0.7, 0.043, 0.041], [1, 0.040, 0.038]],
    }),
    blob(16, 10, (x, y, z) => [x * 0.054, y * 0.060 + 0.004, z * 0.052]),
  ].map((g) => { const c = g.clone(); c.deleteAttribute('uv'); return c; }));
  const fore = merge([
    sweep({
      pts: [[0, 0, 0], [0, -0.252, 0]], radial: 14, steps: 8, up: [0, 0, 1], caps: [true, true], capSteps: 3,
      prof: [[0, 0.0385, 0.0355], [0.22, 0.041, 0.037], [0.65, 0.032, 0.027], [0.9, 0.0275, 0.0185], [1, 0.0245, 0.0135]],
    }),
    buildHand(),
  ].map((g) => { const c = g.clone(); c.deleteAttribute('uv'); return c; }));
  return { upper: finish(upper, { closed: false, tol: 1e-6 }), fore: finish(fore, { closed: false, tol: 1e-6 }) };
}

export function buildBase() {
  const root = group('Avatar');
  const skin = SKIN();
  const under = mat('base_layer', '#15181f', { roughness: 0.7 });

  // Торс + шея
  const body = group('Body');
  body.add(mesh('torso', buildTorso(), skin));
  body.add(mesh('briefs', buildBriefs(), under));
  root.add(body);

  // Ноги
  const legG = buildLeg(), footG = buildFoot(), briefLegG = buildBriefLeg();
  for (const [side, x] of [['L', 0.09], ['R', -0.09]]) {
    const leg = group(`Leg_${side}`, [x, 0.9, 0]);
    leg.add(mesh('leg', side === 'L' ? legG : mirrorX(legG), skin));
    leg.add(mesh('briefs_leg', briefLegG, under));
    leg.add(mesh('foot', side === 'L' ? footG : mirrorX(footG), skin, { p: [0, -0.862, 0.040] }));
    root.add(leg);
  }

  // Руки
  const arm = buildArmGeoms();
  for (const [side, sx, rest] of [['L', 1, 0.12], ['R', -1, -0.12]]) {
    const a = group(`Arm_${side}`, [sx * 0.245, 1.35, 0]);
    a.rotation.z = rest;
    a.add(mesh('arm', sx > 0 ? arm.upper : mirrorX(arm.upper), skin));
    const f = group(`Forearm_${side}`, [0, -0.27, 0]);
    f.add(mesh('forearm', sx > 0 ? arm.fore : mirrorX(arm.fore), skin));
    a.add(f);
    root.add(a);
  }

  // Голова
  const head = group('Head', [0, 1.46, 0]);
  head.scale.setScalar(1.32);
  const hc = group('HeadCenter', [0, 0.105, 0]);
  buildFace(hc);
  head.add(hc);
  root.add(head);
  root.add(group('slot_clothing'));
  return root;
}
