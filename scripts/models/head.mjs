/**
 * Голова: одна гладкая поверхность с лепным рельефом лица.
 * Координаты — локальные для HeadCenter (начало — центр головы, +Z — вперёд).
 * Череп выше линии глаз остаётся эллипсоидом HA×HB×HC, поэтому волосы
 * и другие детали, рассчитанные на него, продолжают садиться точно.
 */
import { THREE, grid, finish, smooth, G, mat } from '../lib/kit.mjs';

export const HA = 0.115, HB = 0.131, HC = 0.125;
/** Положение и размер глазного яблока (общие для базы и деталей глаз). */
export const EYE = { x: 0.0435, y: 0.013, z: 0.0885, R: 0.0295 };

/** Точка поверхности по единичному направлению из центра головы. */
export function headPoint(dx, dy, dz) {
  let x = HA * dx, y = HB * dy, z = HC * dz;

  // Нижняя часть лица: «боксовый» профиль вместо яйца — шире скулы и квадратнее подбородок.
  if (dy < 0) {
    const rOld = Math.sqrt(Math.max(1e-6, 1 - dy * dy));
    const rNew = Math.pow(Math.max(0, 1 - Math.pow(-dy, 2.5)), 1 / 2.5);
    const k = rNew / rOld;
    x *= k; z *= k;
  }
  // Лёгкое сужение к подбородку.
  const t = Math.max(0, -y / HB);
  const s = smooth(0, 1, t);
  x *= 1 - 0.10 * s - 0.04 * s * s;
  if (z < 0) z *= 1 - 0.03 * s;

  // Единичная нормаль эллипсоида — направление лепки.
  let nx = dx / HA, ny = dy / HB, nz = dz / HC;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;

  // Лепка действует только на лицевой стороне.
  const face = smooth(0.02, 0.4, dz);
  let d = 0;
  for (const sx of [1, -1]) {
    // надбровные дуги и скулы
    d += 0.0050 * G(x, y, sx * 0.041, 0.048, 0.026, 0.0075);
    d += 0.0040 * G(x, y, sx * 0.064, -0.014, 0.021, 0.017);
    // «подушечки» щёк и лёгкая впадина под скулой
    d += 0.0035 * G(x, y, sx * 0.050, -0.050, 0.022, 0.016);
    d -= 0.0030 * G(x, y, sx * 0.082, -0.050, 0.014, 0.016);
    // крылья носа
    d += 0.0055 * G(x, y, sx * 0.0120, -0.029, 0.0058, 0.0058);
    // носогубные складки
    d -= 0.0016 * G(x, y, sx * 0.027, -0.044, 0.0055, 0.015);
    // впадины у висков
    d -= 0.0025 * G(x, y, sx * 0.097, 0.030, 0.012, 0.030);
  }
  d += 0.0040 * G(x, y, 0, 0.040, 0.011, 0.008);   // переносица у бровей
  d += 0.0055 * G(x, y, 0, 0.004, 0.0070, 0.024);  // спинка носа
  d += 0.0095 * G(x, y, 0, -0.028, 0.0085, 0.0085); // кончик носа
  d += 0.0022 * G(x, y, 0, -0.049, 0.026, 0.0130); // область над губой
  d -= 0.0030 * G(x, y, 0, -0.076, 0.016, 0.0050); // ямка под нижней губой
  d += 0.0060 * G(x, y, 0, -0.096, 0.022, 0.0120); // подбородок
  d += 0.0020 * G(x, y, 0, 0.098, 0.040, 0.020);   // лоб чуть выпуклее
  d *= face;

  return [x + nx * d, y + ny * d, z + nz * d];
}

// Неравномерная сетка: плотнее там, где лицо (спереди, около экватора).
const NU = 60, NV = 42;
const warpAxis = (w, a) => a * w + (1 - a) * w * w * w;
function headGrid() {
  return grid(NU, NV, (u, v) => {
    const phi = Math.PI * warpAxis(2 * u - 1, 0.5);
    const el = (Math.PI / 2) * warpAxis(2 * v - 1, 0.6);
    return headPoint(Math.sin(phi) * Math.cos(el), Math.sin(el), Math.cos(phi) * Math.cos(el));
  });
}

let cache = null;
export function headGeometry() {
  cache ??= finish(headGrid(), { closed: true });
  return cache;
}

// ---------- запрос поверхности кожи (для посадки губ, бровей, зубов, волос) ----------
let probe = null;
const ray = new THREE.Raycaster();
export function surface(x, y) {
  probe ??= new THREE.Mesh(headGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  ray.set(new THREE.Vector3(x, y, 0.6), new THREE.Vector3(0, 0, -1));
  const hit = ray.intersectObject(probe, false)[0];
  const z = hit ? hit.point.z : 0;
  const e = 0.0015;
  const zx = (zAt(x + e, y) - zAt(x - e, y)) / (2 * e);
  const zy = (zAt(x, y + e) - zAt(x, y - e)) / (2 * e);
  const n = new THREE.Vector3(-zx, -zy, 1).normalize();
  return { z, n };
}
function zAt(x, y) {
  ray.set(new THREE.Vector3(x, y, 0.6), new THREE.Vector3(0, 0, -1));
  const hit = ray.intersectObject(probe, false)[0];
  return hit ? hit.point.z : 0;
}
/** Точка на коже со смещением вдоль нормали. */
export function onSkin(x, y, off = 0) {
  const { z, n } = surface(x, y);
  return [x + n.x * off, y + n.y * off, z + n.z * off];
}
