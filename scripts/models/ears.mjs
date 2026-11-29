/**
 * Уши: 1 — обычные, 2 — острые (со светящейся серьгой), 3 — оттопыренные, 4 — крупные,
 * 5 — длинные эльфийские, 6 — гоблинские, 7 — киберуши (обычные с металлическими кольцами и огоньком).
 * Это участки авторского меша головы: граница совпадает с вырезом в базе, поэтому шва нет.
 * Узлы ear_L / ear_R — в координатах HeadCenter, материал skin перекрашивается.
 */
import { THREE, mat, mesh, group, blob, SKIN } from '../lib/kit.mjs';
import { headData, toHC } from './head.mjs';

/** Самая нижняя из выступающих точек уха — мочка. */
function lobe(set, sg) {
  const ids = [...new Set(set.T.flat())].filter((i) => set.V[i][0] * sg > 0.975);
  const low = ids.reduce((a, b) => (set.V[b][1] < set.V[a][1] ? b : a));
  return toHC(set.V[low]);
}

export function buildEars(variant) {
  const root = group('ears');
  const set = headData().ears[variant];
  for (const [n, sg] of [['L', 1], ['R', -1]]) {
    const e = group(`ear_${n}`);
    e.add(mesh('ear', set[n], SKIN()));
    if (variant === 2) {
      const accent = mat('accent', '#5b8def', { emissive: '#5b8def', emissiveIntensity: 1.3, metalness: 0.4, roughness: 0.3 });
      const [x, y, z] = lobe(set, sg);
      e.add(mesh('ear_stud', blob(10, 8, (px, py, pz) => [px * 0.0042, py * 0.0042, pz * 0.0042]), accent, { p: [x + sg * 0.0012, y + 0.0030, z] }));
    }
    if (variant === 7) {
      const metal = mat('metal', '#aeb6c6', { metalness: 0.6, roughness: 0.3 });
      const glow = mat('accent', '#39e6c8', { emissive: '#39e6c8', emissiveIntensity: 1.3, roughness: 0.3 });
      const [x, y, z] = lobe(set, sg);
      for (const [i, dy] of [0.0020, 0.0125].entries()) { // два кольца на мочке
        e.add(mesh(`ear_ring_${i}`, new THREE.TorusGeometry(0.0072, 0.0018, 5, 12), metal, { p: [x + sg * 0.0030, y + dy, z + i * 0.0012], r: [0, Math.PI / 2, 0] }));
      }
      e.add(mesh('ear_led', blob(8, 6, (px, py, pz) => [px * 0.0052, py * 0.0052, pz * 0.0052]), glow, { p: [x + sg * 0.0050, y + 0.0290, z + 0.0020] }));
    }
    root.add(e);
  }
  return root;
}
