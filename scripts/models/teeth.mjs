/**
 * Зубы teeth_01 (обычные) и teeth_02 (с клыками). Координаты HeadCenter.
 * Ряд следует изгибу реальной поверхности лица у рта, поэтому не «плавает» перед губами.
 */
import { THREE, mat, mesh, group, blob, cone, sweep } from '../lib/kit.mjs';
import { surface } from './head.mjs';
import { MOUTH } from './base.mjs';

/** Зуб — скруглённый «суперэллипсоид». */
function tooth(w, h, d) {
  const e = 0.62, pw = (v) => Math.sign(v) * Math.abs(v) ** e;
  return blob(10, 8, (x, y, z) => [pw(x) * w, pw(y) * h, pw(z) * d * (1 - 0.25 * Math.max(0, -y))]);
}

export function buildTeeth(variant) {
  const g = group('teeth');
  const m = mat('teeth', '#f6f4ee', { roughness: 0.3 });
  const mz = surface(0, MOUTH.y).z;
  const xs = { 1: 0.0040, 2: 0.0112, 3: 0.0178 };
  const widths = { 1: 0.0040, 2: 0.0036, 3: 0.0031 };
  const yTop = -0.0494;
  for (const i of [-3, -2, -1, 1, 2, 3]) {
    const a = Math.abs(i), sg = Math.sign(i);
    const x = sg * xs[a];
    const z = surface(x, MOUTH.y).z + 0.0004 - a * 0.0003;
    if (variant === 2 && a === 3) { // клыки
      g.add(mesh(`fang_${i}`, blob(8, 8, (px, py, pz) => [px * 0.0030, py * 0.0030, pz * 0.0019]), m, { p: [x, yTop - 0.0055, z], s: [1, 2.5, 1], r: [Math.PI, 0, 0] }));
      continue;
    }
    const h = a === 1 ? 0.0040 : 0.0036;
    g.add(mesh(`tooth_${i}`, tooth(widths[a], h, 0.0016), m, { p: [x, yTop - h - 0.0004, z] }));
  }
  return g;
}
