/**
 * Зубы: 1 — обычные, 2 — клыки, 3 — крупные резцы, 4 — ровный ряд,
 * 5 — золотые, 6 — акульи, 7 — неоновые клыки. Координаты HeadCenter.
 * Ряд следует изгибу реальной поверхности лица у рта, поэтому не «плавает» перед губами.
 */
import { mat, mesh, group, blob } from '../lib/kit.mjs';
import { onSkin, mouthLine, SCALE } from './head.mjs';

/** Зуб — скруглённый «суперэллипсоид». */
function tooth(w, h, d) {
  const e = 0.62, pw = (v) => Math.sign(v) * Math.abs(v) ** e;
  return blob(10, 8, (x, y, z) => [pw(x) * w, pw(y) * h, pw(z) * d * (1 - 0.25 * Math.max(0, -y))]);
}

export const TEETH_VARIANTS = [1, 2, 3, 4, 5, 6, 7];

/** Конус-клык острием вниз: w — полуширина, h — полувысота. */
function fang(w, h, d) {
  return blob(10, 10, (dx, dy, dz) => {
    const t = (1 - dy) / 2;                       // 0 — верх, 1 — кончик
    return [dx * w * (1 - 0.82 * t), dy * h, dz * d * (1 - 0.6 * t)];
  });
}

/**
 * Губы у новой головы сомкнуты: из-под верхней губы выглядывают только кончики зубов.
 * Положение рассчитано на губы lips_01; для других губ сборщик сдвигает слот зубов (teethLift).
 */
export function buildTeeth(variant) {
  const g = group('teeth');
  const m = variant === 5 ? mat('teeth_gold', '#ffcc4d', { metalness: 0.35, roughness: 0.25, emissive: '#8a5a00', emissiveIntensity: 0.55 })
    : variant === 7 ? mat('teeth_neon', '#7ffbe4', { emissive: '#19d9b8', emissiveIntensity: 0.9, roughness: 0.25 })
    : mat('teeth', '#f6f4ee', { roughness: 0.25 });
  const line = (x) => SCALE * mouthLine(x / SCALE);
  /** Ставит зуб на поверхность у рта: x — по горизонтали, drop — насколько ниже линии смыкания. */
  const put = (name, geo, x, drop, off = 0.00165) => g.add(mesh(name, geo, m, { p: onSkin(x, line(x) - drop, off) }));
  for (const sg of [-1, 1]) {
    if (variant === 2 || variant === 7) {          // клыки поверх нижней губы
      put(`fang_${sg}`, fang(0.0021, 0.0038, 0.0011), sg * 0.0125, 0.0020, 0.0016);
    } else if (variant === 3) {                    // крупные резцы
      put(`tooth_${sg}`, tooth(0.0038, 0.0030, 0.0009), sg * 0.0041, 0.0017, 0.0018);
    } else if (variant === 4) {                    // ровный ряд: по три зуба с каждой стороны
      [[0.0027, 0.0025, 0.0018], [0.0079, 0.0023, 0.0016], [0.0127, 0.0020, 0.0014]]
        .forEach(([x, w, h], i) => put(`tooth_${sg}_${i}`, tooth(w, h, 0.0008), sg * x, 0.0008, 0.0027));
    } else if (variant === 6) {                    // акульи: частокол острых зубов
      [0.0022, 0.0066, 0.0110, 0.0154]
        .forEach((x, i) => put(`tooth_${sg}_${i}`, fang(0.0022, i === 2 ? 0.0030 : 0.0023, 0.0009), sg * x, 0.0014, 0.0027));
    } else {                                       // два передних резца (обычные и золотые)
      put(`tooth_${sg}`, tooth(0.0030, 0.0017, 0.0008), sg * 0.0033, 0.0007);
    }
  }
  return g;
}
