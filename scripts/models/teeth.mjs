/**
 * Зубы teeth_01 (обычные) и teeth_02 (с клыками). Координаты HeadCenter.
 * Ряд следует изгибу реальной поверхности лица у рта, поэтому не «плавает» перед губами.
 */
import { mat, mesh, group, blob } from '../lib/kit.mjs';
import { onSkin, mouthLine, SCALE } from './head.mjs';

/** Зуб — скруглённый «суперэллипсоид». */
function tooth(w, h, d) {
  const e = 0.62, pw = (v) => Math.sign(v) * Math.abs(v) ** e;
  return blob(10, 8, (x, y, z) => [pw(x) * w, pw(y) * h, pw(z) * d * (1 - 0.25 * Math.max(0, -y))]);
}

/**
 * Губы у новой головы сомкнуты: из-под верхней губы выглядывают только кончики зубов.
 * Положение рассчитано на губы lips_01; для других губ сборщик сдвигает слот зубов (teethLift).
 */
export function buildTeeth(variant) {
  const g = group('teeth');
  const m = mat('teeth', '#f6f4ee', { roughness: 0.25 });
  const line = (x) => SCALE * mouthLine(x / SCALE);
  for (const sg of [-1, 1]) {
    if (variant === 2) { // клыки поверх нижней губы
      const x = sg * 0.0125, y = line(x) - 0.0020;
      const [px, py, pz] = onSkin(x, y, 0.0016);
      g.add(mesh(`fang_${sg}`, blob(10, 10, (dx, dy, dz) => {
        const t = (1 - dy) / 2;                       // 0 — верх, 1 — кончик
        return [dx * 0.0021 * (1 - 0.82 * t), dy * 0.0038, dz * 0.0011 * (1 - 0.6 * t)];
      }), m, { p: [px, py, pz] }));
    } else {            // два передних резца
      const x = sg * 0.0033, y = line(x) - 0.0007;
      const [px, py, pz] = onSkin(x, y, 0.00165);
      g.add(mesh(`tooth_${sg}`, tooth(0.0030, 0.0017, 0.0008), m, { p: [px, py, pz] }));
    }
  }
  return g;
}
