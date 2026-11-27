/**
 * Пак губ lips_01…lips_10. Координаты HeadCenter.
 * Каждый вариант — гладкая накладка по поверхности лица со своим контуром, объёмом и отделкой;
 * кожа под губами цельная, поэтому формы можно менять без щелей. Цвета — в вершинах.
 */
import { THREE, group, mesh, smooth, lerp, clamp } from '../lib/kit.mjs';
import { headData, mouthLine, toHC } from './head.mjs';

/** Высота кожи (z) в зоне рта: луч только по треугольникам вокруг губ — так быстрее. */
let patch = null;
const ray = new THREE.Raycaster();
const skinCache = new Map();
function mouthPatch() {
  const g = headData().probe, p = g.attributes.position, ids = g.index.array, keep = [];
  const [, y0] = toHC([0, -1.15, 0]), [, y1] = toHC([0, -0.70, 0]), [x1] = toHC([0.40, 0, 0]), [, , z0] = toHC([0, 0, 0.55]);
  for (let i = 0; i < ids.length; i += 3) {
    const t = [ids[i], ids[i + 1], ids[i + 2]];
    if (t.some((v) => Math.abs(p.getX(v)) < x1 && p.getY(v) > y0 && p.getY(v) < y1 && p.getZ(v) > z0)) keep.push(...t);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', p); out.setIndex(keep);
  return new THREE.Mesh(out, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
}
function skinZ(x, y) {
  const key = `${x.toFixed(6)},${y.toFixed(6)}`;
  let z = skinCache.get(key);
  if (z === undefined) {
    ray.set(new THREE.Vector3(x, y, 0.6), new THREE.Vector3(0, 0, -1));
    z = ray.intersectObject((patch ??= mouthPatch()), false)[0]?.point.z ?? 0;
    skinCache.set(key, z);
  }
  return z;
}

/** Форма по умолчанию; размеры контура — в единицах исходного OBJ, объём — в координатах HeadCenter. */
const SHAPE = {
  w: 0.232,                 // полуширина
  up: 0.100, lo: 0.082,     // высота верхней и нижней губы
  bow: 0.017, bowW: 0.040,  // «лук купидона»
  eu: 0.85, el: 0.70,       // скругление контура
  puffU: 0.0011, puffL: 0.0014,
};
const hex = (h) => new THREE.Color(h);
const mix = (a, b, t) => a.clone().lerp(b, clamp(t));

/** Обычная окраска: верхняя губа чуть темнее, тёмная линия смыкания, мягкий край. */
const paint = (color, { seam = '#4a1f28', upper = 0.86, line = 1 } = {}) => {
  const c = hex(color), s = hex(seam);
  return ({ x, t, top }) => {
    let out = c.clone().multiplyScalar(top ? upper : 1);
    out.multiplyScalar(1 - 0.045 * Math.max(0, Math.sin(x * 55) * Math.sin(x * 23 + 1)) * smooth(0.15, 0.5, t)); // складочки
    return mix(out, s, line * (1 - smooth(0.02, 0.13, t)));
  };
};

export const LIPS = [
  { id: 'lips_01', label: 'Натуральные', shape: {}, roughness: 0.3, color: paint('#ad626c') },
  { id: 'lips_02', label: 'Пухлые с блеском', teeth: 0.00016, shape: { w: 0.236, up: 0.122, lo: 0.112, bow: 0.017, el: 0.66, puffU: 0.0025, puffL: 0.0033 }, roughness: 0.13, color: paint('#c97a7c', { upper: 0.9 }) },
  { id: 'lips_03', label: 'Тонкие', shape: { w: 0.238, up: 0.060, lo: 0.052, bow: 0.007, puffU: 0.0005, puffL: 0.0007 }, roughness: 0.62, color: paint('#a5604f') },
  { id: 'lips_04', label: 'Бантик', shape: { w: 0.188, up: 0.132, lo: 0.100, bow: 0.031, bowW: 0.044, eu: 0.9, el: 0.75, puffU: 0.0021, puffL: 0.0025 }, roughness: 0.28, color: paint('#9e1f45', { seam: '#35050f' }) },
  { id: 'lips_05', label: 'Широкие нюд', shape: { w: 0.272, up: 0.100, lo: 0.096, bow: 0.012, bowW: 0.05, el: 0.62, puffU: 0.0015, puffL: 0.0021 }, roughness: 0.46, color: paint('#bb7c68') },
  { id: 'lips_06', label: 'Нейтральные', shape: { w: 0.252, up: 0.068, lo: 0.066, bow: 0.006, bowW: 0.05, el: 0.6, puffU: 0.0006, puffL: 0.0010 }, roughness: 0.66, color: paint('#aa7568', { seam: '#5a342e', upper: 0.9, line: 0.85 }) },
  { id: 'lips_07', label: 'Красная помада', shape: { up: 0.110, lo: 0.092, bow: 0.024, puffU: 0.0016, puffL: 0.0020 }, roughness: 0.2, color: paint('#c40c1c', { seam: '#3d0006', upper: 0.9 }) },
  { id: 'lips_08', label: 'Градиент', shape: { up: 0.102, lo: 0.094, bow: 0.018, puffU: 0.0016, puffL: 0.0022 }, roughness: 0.16,
    color: ({ x, t, nx }) => mix(hex('#b01245'), hex('#dc9d92'), smooth(0.12, 0.85, Math.hypot(t, nx * 0.85))).lerp(hex('#4a0a1e'), 1 - smooth(0.02, 0.11, t)) },
  { id: 'lips_09', label: 'Жидкий хром', shape: { up: 0.112, lo: 0.096, bow: 0.022, puffU: 0.0020, puffL: 0.0026 }, roughness: 0.14, metalness: 0.82, glow: '#22242c',
    color: ({ nx, t, top }) => { const stops = ['#f2a6dd', '#d9dcf2', '#8fe3f0', '#c4b2fa']; const u = clamp((nx + 1) / 2 + (top ? -0.12 : 0.12) * t) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(u)); return mix(hex(stops[i]), hex(stops[i + 1]), u - i).lerp(hex('#3b3550'), 1 - smooth(0.02, 0.12, t)); } },
  { id: 'lips_10', label: 'Кибер-неон', shape: { up: 0.108, lo: 0.092, bow: 0.025, bowW: 0.038, eu: 1.0, puffU: 0.0015, puffL: 0.0019 }, roughness: 0.34, metalness: 0.25,
    color: paint('#171922', { seam: '#05060a', upper: 0.8 }), neon: '#00c8ff' },
];

const NU = 72, NT = 12;

/** Контур в единицах OBJ. */
function outline(S) {
  return (x) => {
    const nx = clamp(x / S.w, -1, 1), k = Math.max(0, 1 - nx * nx);
    const line = mouthLine(x);
    return {
      line,
      top: line + S.up * k ** S.eu - S.bow * Math.exp(-((x / S.bowW) ** 2)),
      bottom: line - S.lo * k ** S.el,
    };
  };
}

/** Профиль объёма поперёк губы: ложбинка у смыкания, максимум ближе к середине, ноль у края. */
const profile = (t) => {
  const peak = 0.48;
  if (t >= peak) return Math.max(0, 1 - ((t - peak) / (1 - peak)) ** 2);
  return 0.1 + 0.9 * smooth(0, 1, t / peak);
};

/**
 * Точка на губе: u ∈ [−1, 1] — вдоль рта, t ∈ [0, 1] — от линии смыкания к краю.
 * Возвращает { x, y (OBJ), z (HC), skin (HC) }.
 */
function lipPoint(S, u, t, top) {
  const x = S.w * Math.sin((u * Math.PI) / 2);
  const o = outline(S)(x);
  const y = lerp(o.line, top ? o.top : o.bottom, t);
  const [hx, hy] = toHC([x, y, 0]);
  const skin = skinZ(hx, hy);
  const taper = Math.max(0, 1 - (x / S.w) ** 2) ** 0.55;
  const puff = (top ? S.puffU : S.puffL) * profile(t) * taper;
  return { x, y, hx, hy, skin, z: skin + 0.00014 + 0.00040 * (1 - smooth(0.7, 1, t)) + puff };
}

/** Половина губ (верхняя или нижняя) как сетка (u, t) + «юбка» под кожу по внешнему краю. */
function half(design, S, top, pos, col, idx) {
  const rows = NT + 2, cols = NU + 1, grid = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = (i / NU) * 2 - 1, t = Math.min(1, j / NT);
    const p = lipPoint(S, u, t, top);
    if (j === rows - 1) { // юбка: чуть за контур и под поверхность
      const [, hy] = toHC([0, p.y + (top ? 0.004 : -0.004), 0]);
      p.hy = hy; p.z = skinZ(p.hx, hy) - 0.0008;
    }
    grid.push(p);
  }
  // сглаживаем «грани» исходной сетки лица, не опускаясь под кожу
  for (let it = 0; it < 6; it++) {
    const z = grid.map((p) => p.z);
    for (let j = 1; j < NT; j++) for (let i = 1; i < NU; i++) {
      const k = j * cols + i;
      grid[k].z = Math.max(grid[k].skin + 0.0004, (z[k] * 2 + z[k - 1] + z[k + 1] + z[k - cols] + z[k + cols]) / 6);
    }
  }
  const base = pos.length / 3;
  grid.forEach((p, k) => {
    const j = Math.floor(k / cols), t = Math.min(1, j / NT);
    pos.push(p.hx, p.hy, p.z);
    const c = design.color({ x: p.x, nx: p.x / S.w, t, top });
    col.push(c.r, c.g, c.b);
  });
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < NU; i++) {
    const a = base + j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    if (top) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
  }
}

function geometry(pos, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Светящиеся линии «кибер»-губ: вдоль смыкания и короткая вертикаль на нижней губе. */
function neonLines(S) {
  const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, r, 6, false);
  const at = (u, t, top) => { const p = lipPoint(S, u, t, top); return new THREE.Vector3(p.hx, p.hy, p.z + 0.0002); };
  const list = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  return [
    tube(list(24, (k) => at(lerp(-0.86, 0.86, k), 0.07, false)), 0.00042),
    tube(list(8, (k) => at(0, lerp(0.2, 0.9, k), false)), 0.00038),
  ];
}

/** Толщина губ там, где лежат кончики зубов, — по ней зубы выдвигаются вперёд или назад. */
function thickness(S) {
  const at = (x, dy, top) => {
    const o = outline(S)(x), t = Math.min(1, Math.abs(dy) / Math.abs((top ? o.top : o.bottom) - o.line));
    const p = lipPoint(S, (Math.asin(x / S.w) * 2) / Math.PI, t, top);
    return p.z - p.skin;
  };
  return (at(0.109, -0.018, false) + at(0.109, -0.030, false) + at(0.029, -0.008, false)) / 3;
}

export function buildLips(design) {
  const S = { ...SHAPE, ...design.shape };
  const pos = [], col = [], idx = [];
  half(design, S, true, pos, col, idx);
  half(design, S, false, pos, col, idx);
  const material = new THREE.MeshStandardMaterial({
    name: 'lips', color: '#ffffff', vertexColors: true, roughness: design.roughness, metalness: design.metalness ?? 0,
    emissive: new THREE.Color(design.glow ?? '#000000'),
  });
  const root = group('lips');
  // glTF extras → userData: сборщик персонажа сдвигает slot_teeth на эту величину по Z
  root.userData.teethLift = +(thickness(S) - thickness(SHAPE) + (design.teeth ?? 0)).toFixed(5);
  root.add(mesh('lips_surface', geometry(pos, col, idx), material));
  if (design.neon) {
    const glow = new THREE.MeshStandardMaterial({ name: 'lips_glow', color: '#16383d', emissive: new THREE.Color(design.neon), emissiveIntensity: 0.85, roughness: 0.4 });
    neonLines(S).forEach((g, i) => { g.deleteAttribute('uv'); root.add(mesh(`lips_neon_${i}`, g, glow)); });
  }
  return root;
}
