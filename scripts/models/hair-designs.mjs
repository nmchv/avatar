/**
 * Пак причёсок hair_04 … hair_33. Каждая запись: { id, label, group, color, build() → { hair, glow?, finish? } }.
 * hair — список геометрий основного материала, glow — светящиеся элементы; finish — параметры материала.
 * Новая причёска: добавить запись в конец HAIR и запустить `npm run models`.
 */
import { THREE, smooth, lerp, clamp } from '../lib/kit.mjs';
import {
  DEG, v3, hash, noise3, P, PD, dirOf, skullR, ramp, cap, HL, hairline, strand, curtain, lump, bun, braid, scatter,
  surfaceGrid, clearBody, clearEars,
} from '../lib/hairkit.mjs';

const g = (d, cx, cy, cz, s) => Math.exp(-(((d.x - cx) ** 2 + (d.y - cy) ** 2 + (d.z - cz) ** 2) / (s * s)));
const top = (d) => smooth(0.25, 0.9, d.y);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const path = (list) => list.map(([phi, el, off]) => P(phi, el, off));
const X = (list) => list.map((a) => v3(...a));
const mirrorPts = (pts) => pts.map((p) => v3(-p.x, p.y, p.z));

/** Прядь, лежащая на голове: ключи [phi, el, подъём]. */
const lay = (keys, w, t, color, o = {}) => strand({ pts: path(keys), w, t, color, steps: 14, radial: 8, ...o });
/** Короткие «перья», растущие по всей шапке в направлении flow(phi, el) → [dPhi, dEl, lift]. */
function tufts({ count, line, flow, w = 0.01, t = 0.0035, color, base = 0.006, margin = 8, seed = 0, steps = 5, radial = 6, filter = null }) {
  return scatter(count, line, margin, seed).filter((s) => !filter || filter(s)).map(({ phi, el, i }) => {
    const [dp, de, lift] = flow(phi, el, i);
    const k = 0.75 + 0.5 * hash(i, 2);
    const pts = [0, 0.5, 1].map((s) => P(phi + (dp * s * k) / Math.max(0.35, Math.cos(el * DEG)), Math.min(89, el + de * s * k), base + lift * s * s * k));
    return strand({ pts, w: w * (0.8 + 0.4 * hash(i, 4)), t, color: (s) => color(s, 0.86 + 0.28 * hash(i, 9)), steps, radial });
  });
}
/** Чёлка: пряди от темени ко лбу. tipEl(u) — где заканчиваются кончики. */
function fringe({ from = -52, to = 52, n = 9, root = 66, tipEl = () => 24, lean = 0, w = 0.015, t = 0.004, off = 0.011, blunt = false, color }) {
  // blunt — ровный срез: ширина пряди почти не сужается к концу
  const cut = blunt ? { w: (s) => w * Math.min(1, 0.5 + s * 2) * (1 - 0.18 * s ** 8), t: (s) => t * (1 - 0.65 * s ** 4), lobes: 0.08 } : {};
  return range(n).map((i) => {
    const u = n === 1 ? 0.5 : i / (n - 1), phi = lerp(from, to, u), e1 = tipEl(u) + (hash(i, 1) - 0.5) * 3;
    return lay([[phi - lean * 0.2, root, off * 0.6], [phi + lean * 0.35, lerp(root, e1, 0.5), off * 1.25], [phi + lean * 0.8, lerp(root, e1, 0.82), off], [phi + lean, e1, off * 0.72]],
      w, t, (s) => color(s, 0.9 + 0.2 * hash(i, 8)), cut);
  });
}
/** Боковые пряди у лица. */
function sideLocks({ phi = 62, endY = -0.12, w = 0.014, t = 0.005, color, curve = 0.006 }) {
  return [1, -1].map((s) => {
    const a = P(s * phi * 0.7, 54, 0.008), b = P(s * phi, 28, 0.014), c = P(s * (phi + 8), 8, 0.016);
    return strand({ pts: [a, b, c, v3(c.x * 1.02 + s * curve, lerp(c.y, endY, 0.55), c.z * 0.98), v3(c.x * 0.96, endY, c.z * 0.9)], w, t, color, steps: 18, clear: true });
  });
}
/** Хвост из нескольких прядей вдоль общей оси. */
function tail({ pts, r = 0.022, n = 9, color, wave = 0, freq = 3, flare = 1, steps = 22, clear = true, seed = 0 }) {
  const axis = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  return range(n).map((i) => {
    const a = (i / n) * Math.PI * 2 + seed, rr = i === 0 ? 0 : r * 0.62;
    const len = i === 0 ? 1 : 0.84 + 0.16 * hash(i, seed + 3);
    const path2 = range(9).map((k) => {
      const s = (k / 8) * len, c = axis.getPointAt(s), T = axis.getTangentAt(s);
      const A = v3(1, 0, 0).addScaledVector(T, -T.x).normalize(), B = v3().crossVectors(T, A);
      const spread = rr * (0.25 + Math.sin(Math.min(1, s * 1.5) * Math.PI * 0.62) * flare);
      const wv = wave * Math.sin(s * freq * Math.PI * 2 + i) * smooth(0, 0.3, s);
      return c.addScaledVector(A, Math.cos(a) * spread + wv).addScaledVector(B, Math.sin(a) * spread + wv * 0.4);
    });
    return strand({ pts: path2, w: (s) => r * 0.72 * (Math.min(1, 0.4 + s * 2.2) * (1 - s ** 3) + 0.03), t: (s) => r * 0.5 * (Math.min(1, 0.5 + s * 2) * (1 - s ** 3) + 0.04),
      color: (s) => color(s, 0.88 + 0.24 * hash(i, 6)), steps, radial: 8, up: (c) => v3(c.x, 0, c.z).normalize(), clear });
  });
}
const ring = (at, normal, R, r, color, t = 0.5, nu = 36, nv = 8) => {
  const n = normal.clone().normalize();
  const a = v3().crossVectors(Math.abs(n.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0), n).normalize(), b = v3().crossVectors(n, a);
  return surfaceGrid(nu, nv, (i, j) => {
    const u = (i / nu) * Math.PI * 2, v = (j / nv) * Math.PI * 2;
    const dir = a.clone().multiplyScalar(Math.cos(u)).addScaledVector(b, Math.sin(u));
    return [at.clone().addScaledVector(dir, R + r * Math.cos(v)).addScaledVector(n, r * Math.sin(v)), color(t, 1)];
  });
};
const buzzBump = (k = 0.0007, f = 330) => (d) => { const n = noise3(d.x * f * 0.2, d.y * f * 0.2, d.z * f * 0.2); return [(n - 0.5) * k * 2, 0.78 + 0.44 * n]; };
/** Выбритые бока: короткая «тень» по всей линии роста. */
const shaved = (color, line = HL.natural, thick = 0.0008) => cap({ line, thick: () => thick, edge: 0.1, grooves: null, bump: buzzBump(0.0004, 380), color, nu: 90, nv: 26 });
/** Шапка с объёмом только сверху; ниже el0 она уходит под выбритую часть. */
const topCap = ({ el0 = 30, front = 42, back = 18, thick, grooves, color, bump = null, edge = 0.14 }) =>
  cap({ line: hairline([[0, front], [35, front - 1], [60, el0 + 6], [90, el0], [130, el0 - 6], [180, back]]), thick, grooves, color, bump, edge });

export const HAIR = [
  // ============ короткие ============
  { id: 'hair_04', label: 'Бокс', group: 'short', color: '#2b221d', build: () => {
    const c = ramp('#3a2e26', '#241c17');
    return { hair: [cap({ line: HL.high, thick: (d) => 0.0014 + 0.0018 * top(d), grooves: null, bump: buzzBump(0.00075), color: c, nu: 110, nv: 34 })], finish: { roughness: 0.82 } };
  } },
  { id: 'hair_05', label: 'Текстурный кроп', group: 'short', color: '#4a2f1d', build: () => {
    const c = ramp('#33200f', '#563619', '#6f4826');
    return { hair: [shaved(ramp('#2a1b10'), HL.high),
      topCap({ el0: 32, front: 40, back: 12, thick: (d) => 0.004 + 0.007 * top(d), grooves: { n: 40, depth: 0.002, swirl: 0.3 }, color: ramp('#33200f', '#43291a') }),
      tufts({ count: 150, line: HL.high, margin: 26, base: 0.008, w: 0.0085, t: 0.0033, color: c, flow: (phi) => [(hash(phi, 1) - 0.5) * 14, Math.abs(phi) < 90 ? -15 : -17, 0.006], filter: (s) => s.el > 40 }),
      fringe({ from: -40, to: 40, n: 9, root: 62, tipEl: () => 41, w: 0.0135, off: 0.0105, color: (s, sh) => c(0.5 - s * 0.2, sh) })] };
  } },
  { id: 'hair_06', label: 'Андеркат назад', group: 'short', color: '#15171f', build: () => {
    const c = ramp('#12141c', '#1d2130', '#2b3146');
    const vol = (d) => 0.004 + 0.010 * top(d) * (0.55 + 0.45 * smooth(-0.3, 0.7, d.z));
    return { hair: [shaved(ramp('#1c1c22'), HL.natural),
      topCap({ el0: 36, front: 43, back: 8, thick: vol, grooves: null, color: c }),
      range(17).map((i) => { const x = lerp(-1, 1, i / 16), phi = x * 52;
        return lay([[phi, 43 + Math.abs(x) * 3, 0.008], [phi * 1.05, 64, 0.025 - Math.abs(x) * 0.006], [x < 0 ? -95 - 30 * (1 + x) : 95 + 30 * (1 - x), 68, 0.021], [180 - x * 38, 42, 0.014], [180 - x * 34, 20, 0.006]],
          0.0105, 0.0045, (s) => c(s, 0.85 + 0.3 * hash(i, 2)), { steps: 20 }); })], finish: { roughness: 0.3, metalness: 0.2 } };
  } },
  { id: 'hair_07', label: 'Помпадур', group: 'short', color: '#6b3a1c', build: () => {
    const c = ramp('#3f1f0e', '#6b3a1c', '#a8652f');
    return { hair: [shaved(ramp('#321a0d'), HL.high),
      topCap({ el0: 34, front: 43, back: 4, thick: (d) => 0.005 + 0.006 * top(d), grooves: { n: 44, depth: 0.0013, swirl: 0.2 }, color: c }),
      range(11).map((i) => { const x = lerp(-1, 1, i / 10), h = 1 - x * x * 0.62;
        return strand({ pts: path([[x * 50, 41 + Math.abs(x) * 3, 0.004], [x * 46, 49, 0.030 * h + 0.008], [x * 42, 62, 0.046 * h + 0.008], [x * 58, 76, 0.030 * h + 0.008], [180 - x * 60, 68, 0.012], [180 - x * 42, 46, 0.005]]),
          w: 0.0135, t: 0.0085, color: (s) => c(0.25 + s * 0.6, 0.86 + 0.28 * hash(i, 5)), steps: 22, radial: 9 }); })], finish: { roughness: 0.32, metalness: 0.1 } };
  } },
  { id: 'hair_08', label: 'Боковой пробор', group: 'short', color: '#b98a4e', build: () => {
    const c = ramp('#7a5428', '#b98a4e', '#e2bd7e');
    return { hair: [cap({ line: HL.natural, thick: (d) => 0.0045 + 0.007 * top(d) - 0.0035 * Math.exp(-(((d.x - 0.5) / 0.045) ** 2)) * smooth(0.5, 0.8, d.y), grooves: { n: 52, depth: 0.0015, swirl: 1.5 }, color: c }),
      range(8).map((i) => { const u = i / 7;
        return lay([[40 - u * 6, 74 - u * 18, 0.004], [6 - u * 10, 66 - u * 13, 0.020 - u * 0.004], [-34 - u * 8, 56 - u * 11, 0.017 - u * 0.004], [-64 - u * 6, 40 - u * 10, 0.007]], 0.013, 0.0048, (s) => c(0.3 + s * 0.6, 0.88 + 0.24 * hash(i, 3)), { steps: 18 }); }),
      range(4).map((i) => lay([[44, 70 - i * 11, 0.004], [66 + i * 4, 56 - i * 10, 0.011], [92 + i * 6, 40 - i * 7, 0.006]], 0.011, 0.0035, c))], finish: { roughness: 0.4 } };
  } },
  { id: 'hair_09', label: 'Взъерошенные', group: 'short', color: '#8a2d24', build: () => {
    const c = ramp('#3d100c', '#8a2d24', '#e0644a');
    return { hair: [cap({ line: HL.natural, thick: (d) => 0.006 + 0.005 * top(d), grooves: { n: 30, depth: 0.0018, swirl: 1 }, color: ramp('#3d100c', '#551a13') }),
      tufts({ count: 135, line: HL.natural, margin: 7, base: 0.006, w: 0.0115, t: 0.0042, color: c, steps: 7,
        flow: (phi, el, i) => [(hash(i, 11) - 0.5) * 46 + 14, -16 + (hash(i, 12) - 0.5) * 22, 0.008 + 0.022 * hash(i, 13) * smooth(25, 80, el)] }),
      fringe({ from: -48, to: 40, n: 8, root: 68, tipEl: (u) => 34 + 6 * hash(u * 9, 2), lean: 14, w: 0.0115, color: c })] };
  } },
  { id: 'hair_10', label: 'Короткие кудри', group: 'short', color: '#3a2316', build: () => {
    const c = ramp('#2a170d', '#5a3822');
    return { hair: [cap({ line: HL.natural, thick: () => 0.008, grooves: null, bump: buzzBump(0.002, 100), color: ramp('#24140b') }),
      scatter(165, HL.natural, 5).map(({ d, i, el }) => { const r = 0.0115 + 0.0035 * hash(i, 1);
        return lump({ at: PD(d, 0.009 + 0.006 * smooth(20, 70, el) + 0.003 * hash(i, 2)), radii: [r, r, r], color: c, t: hash(i, 3), nu: 9, nv: 7,
          warp: (q) => { const w = Math.sin(q.x * 5 + q.y * 3 + i) * Math.sin(q.z * 5 - q.y * 2 + i * 2); return [1 + 0.2 * w, 0.82 + 0.3 * Math.max(0, w + 0.4)]; } }); })], finish: { roughness: 0.75 } };
  } },
  { id: 'hair_11', label: 'Афро', group: 'short', color: '#1d1210', build: () => ({ hair: [cap({
    line: hairline([[0, 42], [28, 40], [43, 31], [53, 8], [62, 9], [80, 10], [96, 7], [112, -14], [140, -28], [180, -30]]),
    thick: (d) => 0.020 + 0.048 * smooth(-0.1, 0.75, d.y) + 0.012 * smooth(0.2, -0.8, d.z), edge: 0.42, grooves: null, nu: 130, nv: 44,
    bump: (d, v) => { const a = noise3(d.x * 15, d.y * 15, d.z * 15), b = noise3(d.x * 33 + 4, d.y * 33, d.z * 33); return [(Math.abs(a - 0.5) * 0.017 + (b - 0.5) * 0.006) * smooth(0, 0.3, v), 0.62 + 1.1 * Math.abs(a - 0.5) + 0.35 * b]; },
    color: ramp('#2c1b15', '#1d1210') })], finish: { roughness: 0.9 } }) },
  { id: 'hair_12', label: 'Дреды', group: 'medium', color: '#7a4a24', build: () => {
    const c = ramp('#2c180b', '#5e3819', '#c8934d');
    const locks = scatter(80, HL.natural, 9).map(({ d, phi, el, i }) => {
      const a = PD(d, 0.004), out = Math.abs(phi) < 55 ? (phi >= 0 ? 78 : -78) : phi;
      const b = P(lerp(phi, out, 0.6), el - 8 > 20 ? el - 10 : el, 0.024), m = P(out + (hash(i, 4) - 0.5) * 12, Math.max(14, el - 40), 0.022 + 0.012 * hash(i, 5));
      const endY = -0.075 - 0.075 * hash(i, 6);
      const e = v3(m.x * 1.03, Math.min(m.y - 0.03, endY), m.z * 1.02 - 0.008);
      return strand({ pts: [a, b, m, v3((m.x + e.x) / 2 * 1.03, (m.y + e.y) / 2, (m.z + e.z) / 2), e],
        w: (s) => 0.0072 * (1 + 0.13 * Math.sin(s * 70)) * (1 - 0.35 * s ** 6), t: (s) => 0.0072 * (1 + 0.13 * Math.sin(s * 70)) * (1 - 0.35 * s ** 6), lobes: 0.05,
        color: (s) => c(s, 0.8 + 0.2 * Math.abs(Math.sin(s * 35)) + 0.2 * hash(i, 7)), steps: 26, radial: 6, clear: true });
    });
    return { hair: [cap({ thick: () => 0.005, grooves: { n: 22, depth: 0.003, swirl: 0.2 }, color: ramp('#2c180b') }), locks], finish: { roughness: 0.8 } };
  } },
  { id: 'hair_13', label: 'Самурайский пучок', group: 'medium', color: '#211a18', build: () => {
    const c = ramp('#2a211e', '#17110f');
    const knot = P(180, 66, 0.038);
    return { hair: [shaved(ramp('#231c19'), HL.natural),
      topCap({ el0: 30, front: 43, back: 22, thick: (d) => 0.004 + 0.004 * top(d), grooves: null, color: c }),
      range(18).map((i) => { const x = lerp(-1, 1, i / 17);
        return lay([[x * 62, 43 + x * x * 2, 0.005], [x * 80, 58, 0.012], [x < 0 ? -135 : 135, 66 - Math.abs(x) * 12, 0.012], [180 - x * 8, 66, 0.020]], 0.0095, 0.0033, (s) => c(s, 0.85 + 0.35 * hash(i, 1)), { tip: false }); }),
      bun(knot, 0.039, c, { turns: 7, axis: v3(0, 1, -0.45) }),
      tail({ pts: [knot.clone().add(v3(0, 0.012, -0.012)), knot.clone().add(v3(0, 0.020, -0.040)), knot.clone().add(v3(0.004, -0.004, -0.058))], r: 0.012, n: 6, color: c, clear: false, steps: 12 })],
    glow: [ring(knot.clone().add(v3(0, -0.023, 0.010)), v3(0, 1, -0.45), 0.033, 0.0048, ramp('#ff2438'))] };
  } },
  { id: 'hair_14', label: 'Маллет', group: 'medium', color: '#c9733a', build: () => {
    const c = ramp('#6e3514', '#c9733a', '#f5b46c');
    return { hair: [cap({ line: HL.natural, thick: (d) => 0.006 + 0.010 * top(d), grooves: { n: 36, depth: 0.0022, swirl: 0.6 }, color: c }),
      curtain({ from: 112, to: 248, top: 30, release: -8, end: (u) => -0.17 - 0.035 * Math.sin(u * Math.PI), locks: 11, jag: 0.045, depth: 0.0055, flare: (s) => 0.020 * s * s, color: c }),
      tufts({ count: 120, line: HL.natural, margin: 14, base: 0.010, w: 0.0105, t: 0.004, color: c, filter: (s) => s.el > 38, flow: (phi, el, i) => [(hash(i, 3) - 0.5) * 26, -20, 0.012] }),
      fringe({ from: -46, to: 46, n: 11, tipEl: (u) => 34 + 4 * Math.sin(u * 17), w: 0.0095, color: c })] };
  } },

  // ============ женские и длинные ============
  { id: 'hair_15', label: 'Пикси', group: 'short', color: '#e8d7c4', build: () => {
    const c = ramp('#b49a86', '#eadccd', '#fff6ec');
    return { hair: [cap({ line: HL.natural, thick: (d) => 0.0055 + 0.008 * top(d), grooves: { n: 40, depth: 0.0018, swirl: 1.2 }, color: c }),
      range(9).map((i) => { const u = i / 8;
        return lay([[58 - u * 22, 76 - u * 5, 0.006], [18 - u * 24, 66 - u * 5, 0.021], [-24 - u * 24, 54 - u * 8, 0.019], [-54 - u * 20, 38 - u * 12, 0.012]], 0.0135, 0.0045, (s) => c(s, 0.9 + 0.2 * hash(i, 4)), { steps: 18 }); }),
      [1, -1].map((s) => [lay([[s * 52, 54, 0.008], [s * 66, 30, 0.014], [s * 70, 13, 0.011], [s * 67, 0, 0.008]], 0.0095, 0.0036, c),
        lay([[s * 110, 42, 0.008], [s * 120, 12, 0.012], [s * 126, -14, 0.011]], 0.012, 0.004, c)]),
      tufts({ count: 70, line: HL.natural, margin: 16, base: 0.008, w: 0.01, t: 0.0035, color: c, filter: (s) => Math.abs(s.phi) > 90, flow: () => [0, -22, 0.008] })] };
  } },
  { id: 'hair_16', label: 'Боб с чёлкой', group: 'medium', color: '#2a1c3a', build: () => {
    const c = ramp('#150e20', '#2c1d40', '#5a3b82');
    return { hair: [cap({ line: HL.low, thick: () => 0.009, grooves: { n: 46, depth: 0.0011, swirl: 0.1 }, color: c }),
      curtain({ from: 58, to: 302, top: 64, release: 12, off: 0.012, end: () => -0.112, locks: 26, jag: 0.006, depth: 0.0018, flare: (s) => 0.014 * Math.sin(s * Math.PI * 0.8) - 0.012 * s ** 3, color: c }),
      fringe({ from: -50, to: 50, n: 15, root: 70, tipEl: () => 25, w: 0.0092, t: 0.0042, off: 0.0128, blunt: true, color: c })], finish: { roughness: 0.34, metalness: 0.12 } };
  } },
  { id: 'hair_17', label: 'Асимметричный боб', group: 'medium', color: '#e43f7a', build: () => {
    const c = ramp('#3d0a24', '#c92365', '#ff7fb0');
    const len = (u, phi) => { const x = Math.sin(phi * DEG); return lerp(-0.045, -0.160, smooth(-0.9, 0.9, x)) - 0.010 * smooth(0.2, -1, Math.cos(phi * DEG)) * 0; };
    return { hair: [cap({ line: HL.low, thick: (d) => 0.008 + 0.006 * smooth(-0.4, 0.8, d.x) * top(d), grooves: { n: 46, depth: 0.0012, swirl: 1.3 }, color: c }),
      curtain({ from: 60, to: 300, top: 64, release: 12, off: 0.012, end: len, locks: 24, jag: 0.012, depth: 0.0022, flare: (s) => 0.012 * Math.sin(s * Math.PI * 0.8) - 0.010 * s ** 3, color: c }),
      range(7).map((i) => { const u = i / 6;
        return lay([[-46 + u * 10, 72 - u * 4, 0.006], [-4 + u * 14, 65 - u * 8, 0.022], [38 + u * 12, 50 - u * 9, 0.020], [60 + u * 10, 26 - u * 10, 0.017]], 0.016, 0.005, (s) => c(s, 0.9 + 0.2 * hash(i, 2)), { steps: 18 }); })], finish: { roughness: 0.34, metalness: 0.1 } };
  } },
  { id: 'hair_18', label: 'Волнистое каре', group: 'medium', color: '#a5603a', build: () => {
    const c = ramp('#4a2413', '#a5603a', '#e8a574');
    return { hair: [cap({ line: HL.low, thick: (d) => 0.009 + 0.005 * top(d), grooves: { n: 30, depth: 0.0022, swirl: 0.9 }, color: c }),
      curtain({ from: 60, to: 300, top: 62, release: 16, off: 0.013, end: () => -0.158, locks: 13, jag: 0.022, depth: 0.007, flare: (s) => 0.022 * s, wave: { amp: 0.011, freq: 92, spin: 0.9, side: 0.7 }, color: c, nv: 44 }),
      [1, -1].map((s) => lay([[s * 6, 74, 0.008], [s * 34, 58, 0.022], [s * 60, 40, 0.019], [s * 74, 18, 0.020], [s * 70, 2, 0.015]], 0.021, 0.007, c, { steps: 22, twist: s * 0.8 }))], finish: { roughness: 0.42 } };
  } },
  { id: 'hair_19', label: 'Длинные прямые', group: 'long', color: '#17131a', build: () => {
    const c = ramp('#0d0b10', '#1c1721', '#332b3d');
    return { hair: [cap({ line: HL.low, thick: (d) => 0.0085 - 0.004 * Math.exp(-((d.x / 0.04) ** 2)) * smooth(0.55, 0.8, d.y), grooves: { n: 50, depth: 0.0009, swirl: 0 }, color: c }),
      curtain({ from: 62, to: 298, top: 66, release: 8, off: 0.012, end: (u) => -0.305 - 0.035 * Math.sin(u * Math.PI), locks: 22, jag: 0.025, depth: 0.0025, flare: (s) => 0.012 * s, color: c, nv: 48 }),
      [1, -1].map((s) => lay([[s * 3, 72, 0.008], [s * 32, 55, 0.017], [s * 56, 36, 0.015], [s * 70, 16, 0.017], [s * 74, -4, 0.015]], 0.019, 0.0048, c, { steps: 20 })),
      sideLocks({ phi: 68, endY: -0.185, w: 0.012, color: c })], finish: { roughness: 0.3, metalness: 0.15 } };
  } },
  { id: 'hair_20', label: 'Длинные волны', group: 'long', color: '#d9a55a', build: () => {
    const c = ramp('#6d4318', '#c98f45', '#ffe0a0');
    return { hair: [cap({ line: HL.low, thick: (d) => 0.010 + 0.007 * top(d), grooves: { n: 28, depth: 0.0025, swirl: 0.8 }, color: c }),
      curtain({ from: 58, to: 302, top: 62, release: 20, off: 0.016, end: (u) => -0.275 - 0.040 * Math.sin(u * Math.PI), locks: 12, jag: 0.040, depth: 0.011, flare: (s) => 0.038 * s - 0.012 * s * s, wave: { amp: 0.0145, freq: 70, spin: 0.75, side: 0.9 }, color: c, nv: 64 }),
      [1, -1].map((s) => lay([[s * -4, 72, 0.010], [s * 30, 60, 0.028], [s * 58, 42, 0.022], [s * 76, 18, 0.028], [s * 68, 0, 0.020]], 0.024, 0.0085, c, { steps: 24, twist: s * 1.1 }))], finish: { roughness: 0.4 } };
  } },
  { id: 'hair_21', label: 'Химэ', group: 'long', color: '#3b4a86', build: () => {
    const c = ramp('#12162e', '#2a3568', '#6a82d0');
    return { hair: [cap({ line: HL.low, thick: () => 0.009, grooves: { n: 52, depth: 0.0009, swirl: 0 }, color: c }),
      curtain({ from: 92, to: 268, top: 66, release: 6, off: 0.012, end: () => -0.300, locks: 18, jag: 0.004, depth: 0.0016, flare: (s) => 0.008 * s, color: c, nv: 46 }),
      [[58, 90], [270, 302]].map(([a, b]) => curtain({ from: a, to: b, top: 58, release: 18, off: 0.015, end: () => -0.098, locks: 4, jag: 0.002, depth: 0.0016, flare: (s) => 0.006 * s, color: c, nu: 24, nv: 28 })),
      fringe({ from: -48, to: 48, n: 15, root: 70, tipEl: () => 26, w: 0.009, off: 0.0128, blunt: true, color: c })], finish: { roughness: 0.3, metalness: 0.18 } };
  } },
  { id: 'hair_22', label: 'Два пучка', group: 'medium', color: '#ff9ec7', build: () => {
    const c = ramp('#a53d6e', '#ff8fc0', '#ffd0e4');
    const knots = [1, -1].map((s) => P(s * 98, 60, 0.030));
    return { hair: [cap({ line: HL.natural, thick: () => 0.0065, grooves: { n: 40, depth: 0.0013, swirl: 0.7 }, color: c }),
      knots.map((k) => bun(k, 0.039, c, { turns: 10 })),
      fringe({ from: -48, to: 48, n: 11, root: 68, tipEl: (u) => 30 + 7 * Math.abs(u - 0.5), w: 0.0105, color: c }),
      sideLocks({ phi: 64, endY: -0.130, w: 0.0085, t: 0.0035, color: c, curve: 0.012 })],
    glow: knots.map((k) => ring(k.clone().addScaledVector(k.clone().normalize(), -0.022), k, 0.027, 0.0038, ramp('#7ff6ff'))) };
  } },
  { id: 'hair_23', label: 'Два высоких хвоста', group: 'long', color: '#6fe3d8', build: () => {
    const c = ramp('#12716e', '#4fd8cc', '#c6fff4');
    const roots = [1, -1].map((s) => P(s * 108, 48, 0.014));
    return { hair: [cap({ line: HL.natural, thick: () => 0.007, grooves: { n: 38, depth: 0.0013, swirl: 1.1 }, color: c }),
      roots.map((r, k) => { const s = k ? -1 : 1;
        return tail({ pts: [r, v3(s * 0.158, r.y + 0.018, r.z - 0.012), v3(s * 0.196, r.y - 0.040, r.z - 0.030), v3(s * 0.186, r.y - 0.150, r.z - 0.040), v3(s * 0.196, r.y - 0.270, r.z - 0.028)], r: 0.030, n: 10, color: c, flare: 1.15, steps: 28, seed: k * 2 }); }),
      fringe({ from: -48, to: 48, n: 11, root: 68, tipEl: (u) => 27 + 6 * Math.sin(u * Math.PI * 3) ** 2, w: 0.0105, color: c }),
      sideLocks({ phi: 64, endY: -0.150, w: 0.010, color: c })],
    glow: roots.map((r, k) => ring(r.clone().add(v3((k ? -1 : 1) * 0.014, 0.004, -0.002)), v3(k ? -1 : 1, 0.35, -0.2), 0.020, 0.0048, ramp('#ff6ad5'))) };
  } },
  { id: 'hair_24', label: 'Длинная коса', group: 'long', color: '#8c5a2e', build: () => {
    const c = ramp('#4a2a12', '#8c5a2e', '#d39a5c');
    const start = P(180, -2, 0.020);
    const pts = [start, v3(0.004, -0.075, -0.128), v3(0.012, -0.150, -0.138), v3(0.020, -0.235, -0.142), v3(0.028, -0.325, -0.138)];
    return { hair: [cap({ line: HL.natural, thick: (d) => 0.007 + 0.004 * top(d) + 0.010 * g(d, 0, -0.1, -1, 0.5), grooves: { n: 38, depth: 0.0016, swirl: 0.2 }, color: c }),
      range(12).map((i) => { const x = lerp(-1, 1, i / 11);
        return lay([[x * 60, 46 + x * x * 4, 0.007], [x * 92, 46 - Math.abs(x) * 8, 0.014], [180 - x * 55, 26, 0.016], [180 - x * 6, -2, 0.018]], 0.013, 0.0042, (s) => c(s, 0.88 + 0.26 * hash(i, 1)), { tip: false }); }),
      braid({ pts, r0: 0.027, r1: 0.0145, links: 25, color: c }),
      tail({ pts: [pts.at(-1), v3(0.032, -0.355, -0.137), v3(0.034, -0.385, -0.132)], r: 0.013, n: 6, color: c, steps: 10 }),
      sideLocks({ phi: 62, endY: -0.125, w: 0.009, t: 0.0036, color: c, curve: 0.012 }),
      fringe({ from: -40, to: 8, n: 4, root: 70, tipEl: (u) => 30 + u * 12, lean: -26, w: 0.014, color: c })],
    glow: [ring(clearBody(v3(0.028, -0.327, -0.138), 0.02), v3(0.1, -1, 0), 0.015, 0.004, ramp('#ffd45a'))] };
  } },

  // ============ необычные ============
  { id: 'hair_25', label: 'Живое пламя', group: 'fantasy', color: '#ff6a00', build: () => {
    const c = ramp('#6b0500', '#ff3d00', '#ff9a00', '#fff08a');
    const flames = scatter(66, HL.high, 14).filter((s) => s.el > 22 || Math.abs(s.phi) > 100).map(({ d, i, el }) => {
      const a = PD(d, 0.002), h = 0.038 + 0.100 * smooth(20, 80, el) * (0.55 + 0.7 * hash(i, 1)), s = hash(i, 2) < 0.5 ? -1 : 1;
      const n = d.clone().multiplyScalar(0.6).add(v3(0, 0.75, -0.42)).normalize();
      const q = (k, side) => a.clone().addScaledVector(n, h * k).add(v3(s * side, 0, 0));
      return strand({ pts: [a, q(0.35, 0.010), q(0.68, -0.007), q(1, 0.006)], w: (t) => 0.0165 * (1 - t ** 1.4) * (0.7 + 0.5 * Math.sin(t * Math.PI)) + 0.0004,
        t: (t) => 0.0085 * (1 - t ** 1.4) + 0.0003, color: (t) => c(t * 0.95 + 0.04), steps: 14, radial: 7 });
    });
    return { hair: [shaved(ramp('#3a0d02'), HL.high)], glow: [cap({ line: HL.high, thick: (d) => 0.003 + 0.007 * top(d), grooves: { n: 24, depth: 0.003, swirl: 2 }, color: (t, s) => c((1 - t) * 0.3, s * 0.9) }), flames], finish: { glow: 0.95 } };
  } },
  { id: 'hair_26', label: 'Кристаллы', group: 'fantasy', color: '#8fd8ff', build: () => {
    const c = ramp('#2338a8', '#4fb8ff', '#d8fbff');
    const shard = (a, n, len, r, i) => {
      const x = v3().crossVectors(Math.abs(n.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0), n).normalize(), z = v3().crossVectors(x, n);
      const rows = [[0, 0.85], [0.68, 1], [1, 0.02]];
      const geo = surfaceGrid(6, 2, (k, j) => { const ang = (k / 6) * Math.PI * 2 + i, [h, rr] = rows[j];
        const p = a.clone().addScaledVector(n, len * h).addScaledVector(x, Math.cos(ang) * r * rr).addScaledVector(z, Math.sin(ang) * r * rr);
        return [p, c(h, 0.75 + 0.5 * hash(k % 6, i))]; }, { flip: true }).toNonIndexed();
      geo.computeVertexNormals(); // плоские грани
      geo.setIndex(range(geo.attributes.position.count));
      return geo;
    };
    const list = scatter(80, HL.high, 12).filter((s) => s.el > 18 || Math.abs(s.phi) > 105).map(({ d, i, el }) => {
      const n = d.clone().multiplyScalar(0.8).add(v3((hash(i, 4) - 0.5) * 0.45, 0.38, -0.42)).normalize();
      const len = 0.022 + 0.062 * smooth(25, 85, el) * (0.35 + hash(i, 5));
      return shard(PD(d, -0.002), n, len, 0.0072 + 0.0075 * hash(i, 6), i);
    });
    return { hair: [cap({ line: HL.high, thick: () => 0.004, grooves: null, bump: buzzBump(0.0022, 90), color: ramp('#2c4fb8', '#17235c') })], glow: list, finish: { roughness: 0.08, metalness: 0.35, glow: 0.42 } };
  } },
  { id: 'hair_27', label: 'Неоновые кабели', group: 'fantasy', color: '#27e6ff', build: () => {
    const dark = ramp('#242a36', '#11141b'), tones = [ramp('#27e6ff'), ramp('#ff3fd0')];
    const cables = [], lights = [];
    range(26).forEach((i) => {
      const u = i / 25, phi = lerp(96, 264, u), row = i % 2;
      const a = P(phi, 62 - row * 18, 0.002), b = P(phi, 40 - row * 18, 0.026), m = P(phi, 6 - row * 10, 0.030 + 0.012 * hash(i, 1));
      const endY = -0.150 - 0.110 * hash(i, 2);
      const pts = [a, b, m, v3(m.x * 1.12, lerp(m.y, endY, 0.5), m.z * 1.06 - 0.01), v3(m.x * 1.0, endY, m.z * 1.02 - 0.012)];
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => clearBody(clearEars(p.clone()), 0.012)), false, 'centripetal');
      const r = 0.0052 + 0.0018 * hash(i, 3);
      cables.push(strand({ pts: range(13).map((k) => curve.getPointAt(k / 12)), w: r, t: r, tip: false, lobes: 0, color: dark, steps: 22, radial: 7 }));
      const tone = tones[i % 3 === 0 ? 1 : 0];
      for (const k of [0.46, 0.72]) lights.push(ring(curve.getPointAt(k + 0.1 * hash(i, 5)), curve.getTangentAt(k), r + 0.0012, 0.0017, tone, 0.5, 14, 5));
      lights.push(lump({ at: curve.getPointAt(1), radii: [r * 1.25, r * 1.8, r * 1.25], color: tone, nu: 10, nv: 8 }));
    });
    return { hair: [cap({ line: HL.natural, thick: () => 0.006, grooves: { n: 18, depth: 0.0032, swirl: 0 }, color: dark }), cables,
      range(7).map((i) => { const x = lerp(-54, 54, i / 6); return strand({ pts: path([[x, 44, 0.006], [x * 1.2, 66, 0.012], [180 - x * 1.3, 66, 0.012], [180 - x, 36, 0.008]]), w: 0.0055, t: 0.0055, tip: false, lobes: 0, color: dark, steps: 24, radial: 7 }); })],
    glow: lights, finish: { roughness: 0.28, metalness: 0.6, glow: 1.1 } };
  } },
  { id: 'hair_28', label: 'Жидкий хром', group: 'fantasy', color: 'linear-gradient(135deg,#bfe9ff,#d9b8ff,#ffc2e2)', build: () => {
    const stops = ramp('#7fd8ff', '#b79bff', '#ff9ed2', '#fff0b8', '#9fffe0');
    const iri = (t, s = 1) => stops(t, s);
    const wavecap = cap({ line: HL.natural, thick: (d) => 0.006 + 0.008 * top(d), grooves: null, nu: 110, nv: 36,
      bump: (d) => [0.0028 * Math.sin(d.x * 14 + d.y * 9 + Math.sin(d.z * 8) * 2), 1], color: (t, s) => iri(0.15 + 0.7 * t, s) });
    const swoosh = range(5).map((i) => { const o = i * 0.0045;
      return strand({ pts: path([[170 - i * 14, 40 + i * 4, 0.006], [128 - i * 16, 72, 0.026 + o], [20 - i * 10, 70 - i * 3, 0.046 + o], [-42 - i * 5, 50 - i * 4, 0.040], [-62 - i * 8, 34 - i * 5, 0.030], [-84 - i * 8, 28 - i * 4, 0.050 - o]]),
        w: 0.021 - i * 0.002, t: 0.0075, lobes: 0.03, color: (s) => iri((s * 0.9 + i * 0.19) % 1), steps: 36, radial: 12 }); });
    return { hair: [wavecap, swoosh], finish: { roughness: 0.13, metalness: 0.75, glow: 0.12 } };
  } },
  { id: 'hair_29', label: 'Щупальца', group: 'fantasy', color: '#8e5bd9', build: () => {
    const c = ramp('#2b0f55', '#7a3fc4', '#e08bff');
    const arms = [], dots = [];
    const spec = [[100, 36, -0.150, 1], [-100, 36, -0.150, -1], [128, 42, -0.205, 1], [-128, 42, -0.205, -1], [158, 46, -0.175, 1], [-158, 46, -0.175, -1], [180, 58, -0.230, 1], [76, 44, -0.100, 1], [-76, 44, -0.100, -1]];
    spec.forEach(([phi, el, endY, s], i) => {
      const a = P(phi, el + 14, 0.000), b = P(phi, el - 8, 0.030), m = P(phi * 1.02, 0, 0.036);
      const e = v3(m.x * 1.22, endY, m.z * 1.12);
      const curl = [v3(e.x * 1.12, endY + 0.006, e.z * 1.04), v3(e.x * 1.15, endY + 0.036, e.z * 1.06), v3(e.x * 1.00, endY + 0.040, e.z * 1.08)];
      const pts = [a, b, m, v3((m.x + e.x) * 0.47, (m.y + e.y) / 2, (m.z + e.z) / 2), e, ...curl].map((p) => clearBody(clearEars(p), 0.016));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const r = (t) => 0.019 * (1 - t) ** 0.8 + 0.0028;
      arms.push(strand({ pts: range(15).map((k) => curve.getPointAt(k / 14)), w: r, t: r, lobes: 0, color: (t) => c(t * t), steps: 40, radial: 10 }));
      for (let k = 0; k < 6; k++) { const t = 0.3 + k * 0.11, at = curve.getPointAt(t), out = v3(at.x, 0, at.z).normalize();
        dots.push(lump({ at: at.addScaledVector(out, r(t) * 0.92), radii: [r(t) * 0.30, r(t) * 0.30, r(t) * 0.30], color: ramp('#7dfff0'), nu: 8, nv: 6 })); }
    });
    return { hair: [cap({ line: HL.natural, thick: (d) => 0.008 + 0.006 * top(d), grooves: { n: 14, depth: 0.004, swirl: 0.4 }, color: ramp('#4b2382', '#2b0f55') }), arms], glow: dots, finish: { roughness: 0.22, metalness: 0.2, glow: 0.8 } };
  } },
  { id: 'hair_30', label: 'Облако', group: 'fantasy', color: '#f2f6ff', build: () => {
    const c = ramp('#a9c4ff', '#e6eeff', '#ffffff');
    const puffs = scatter(54, hairline([[0, 46], [40, 42], [70, 26], [92, 22], [120, 4], [150, -14], [180, -18]]), 8).map(({ d, i, el }) => {
      const r = 0.026 + 0.017 * hash(i, 1) + 0.008 * smooth(30, 80, el);
      return lump({ at: PD(d, r * 0.72 + 0.016 * smooth(30, 80, el)), radii: [r, r * 0.92, r], color: c, t: (q) => 0.5 + 0.5 * q.y, nu: 16, nv: 12,
        warp: (q) => [1 + 0.07 * Math.sin(q.x * 6 + i) * Math.sin(q.y * 6 + i * 3) * Math.sin(q.z * 6), 1] });
    });
    const bits = [[0.185, 0.115, 0.010, 0.020], [-0.175, 0.165, -0.030, 0.015], [0.095, 0.222, -0.050, 0.012]].map(([x, y, z, r]) =>
      [[0, 0, 1], [r * 0.9, -0.002, 0.72], [-r * 0.85, -0.003, 0.65]].map(([dx, dy, k]) => lump({ at: v3(x + dx, y + dy, z), radii: [r * k, r * k * 0.85, r * k], color: c, t: (q) => 0.5 + 0.5 * q.y })));
    return { hair: [cap({ line: HL.high, thick: () => 0.007, grooves: null, color: c }), puffs, bits], finish: { roughness: 0.95, glow: 0.14 } };
  } },
  { id: 'hair_31', label: 'Радужные шипы', group: 'fantasy', color: 'linear-gradient(90deg,#ff3b5c,#ffb000,#45e06a,#2fb8ff,#9a5bff)', build: () => {
    const hues = ['#ff2f55', '#ff7a1a', '#ffd000', '#45e06a', '#19d3c5', '#2f8cff', '#7c4dff', '#d64dff'];
    const spikes = [];
    const rows = [[0, 9, 1], [-34, 7, 0.74], [34, 7, 0.74]];
    for (const [side, n, k] of rows) range(n).forEach((i) => {
      const u = i / (n - 1), a = lerp(50, 196, u) * DEG;
      const base = v3(Math.sin(side * DEG), Math.sin(a) * Math.cos(side * DEG), Math.cos(a) * Math.cos(side * DEG)).normalize();
      const h = (0.075 + 0.050 * Math.sin(u * Math.PI)) * k;
      const A = PD(base, 0.0), n2 = base.clone().add(v3(side / 220, 0.08, -0.12)).normalize();
      const hue = ramp('#14121c', hues[Math.round(u * 7)], '#ffffff');
      spikes.push(strand({ pts: [A, A.clone().addScaledVector(n2, h * 0.5), A.clone().addScaledVector(n2, h).add(v3(0, -0.006, -0.010))],
        w: (s) => 0.0145 * k ** 0.3 * (1 - s) ** 0.9 + 0.0003, t: (s) => 0.0145 * k ** 0.3 * (1 - s) ** 0.9 + 0.0003, lobes: 0.1,
        color: (s) => hue(s < 0.72 ? s * 0.72 : 0.52 + (s - 0.72) * 1.4), steps: 12, radial: 9 }));
    });
    return { hair: [shaved(ramp('#181621'), HL.natural, 0.0014), spikes], finish: { roughness: 0.3, metalness: 0.15 } };
  } },
  { id: 'hair_32', label: 'Витые рога', group: 'fantasy', color: '#c81f3c', build: () => {
    const c = ramp('#17070d', '#6e0d22', '#ff3f5e');
    const horns = [1, -1].map((s) => {
      const A = P(s * 70, 54, 0.002);
      const pts = [A, v3(s * 0.112, 0.148, 0.050), v3(s * 0.162, 0.168, 0.005), v3(s * 0.188, 0.140, -0.052), v3(s * 0.172, 0.094, -0.055), v3(s * 0.150, 0.090, -0.012), v3(s * 0.158, 0.114, 0.008)];
      const r = (t) => 0.033 * (1 - t) ** 0.75 + 0.0018;
      return [strand({ pts, w: r, t: r, lobes: 0.22, twist: s * 9, color: (t) => c(t * t, 0.8 + 0.3 * Math.abs(Math.sin(t * 62))), steps: 56, radial: 15 }),
        range(7).map((i) => lay([[s * (8 + i * 3), 44 + i * 5, 0.007], [s * (46 + i * 8), 58 + i * 2, 0.017], [s * 70, 54, 0.012]], 0.0125, 0.0045, (t) => c(t * 0.5, 0.9 + 0.3 * hash(i, 2)), { tip: false }))];
    });
    return { hair: [cap({ line: HL.natural, thick: () => 0.0065, grooves: { n: 40, depth: 0.0015, swirl: 1.1 }, color: ramp('#4a0a18', '#17070d') }), horns,
      curtain({ from: 118, to: 242, top: 40, release: 0, off: 0.010, end: (u) => -0.20 - 0.07 * Math.sin(u * Math.PI), locks: 9, jag: 0.055, depth: 0.0055, flare: (t) => 0.018 * t, color: (t, sh) => c(t * 0.9, sh) }),
      sideLocks({ phi: 62, endY: -0.14, w: 0.011, color: (t, sh) => c(t, sh) })], finish: { roughness: 0.32, metalness: 0.2 } };
  } },
  { id: 'hair_33', label: 'Орбита', group: 'fantasy', color: '#cfd6ff', build: () => {
    const c = ramp('#f4f6ff', '#a9b4e8', '#5862a8');
    const glowC = ramp('#8ff4ff');
    const center = v3(0, 0.196, -0.012), axis = v3(0.16, 1, -0.22).normalize();
    const a = v3().crossVectors(v3(0, 0, 1), axis).normalize(), b = v3().crossVectors(axis, a);
    const sats = range(9).map((i) => { const u = (i / 9) * Math.PI * 2 + 0.3, R = 0.148, r = 0.0055 + 0.0075 * hash(i, 2);
      return lump({ at: center.clone().addScaledVector(a, Math.cos(u) * R).addScaledVector(b, Math.sin(u) * R), radii: [r, r, r], color: i % 3 === 0 ? ramp('#ff8be0') : glowC, nu: 12, nv: 9 }); });
    return { hair: [cap({ line: HL.natural, thick: () => 0.0048, grooves: { n: 62, depth: 0.0008, swirl: 2.4 }, color: c }),
      range(9).map((i) => { const x = lerp(-1, 1, i / 8); return lay([[x * 56, 43 + x * x * 3, 0.005], [x * 82, 62, 0.010], [180 - x * 50, 58, 0.010], [180 - x * 10, 34, 0.006]], 0.0075, 0.0026, (s) => c(s, 0.95), { tip: false }); }),
      bun(P(180, 34, 0.020), 0.030, c, { turns: 12, squash: 0.7 })],
    glow: [ring(center, axis, 0.112, 0.0042, glowC), ring(center, axis, 0.148, 0.0013, glowC), sats], finish: { roughness: 0.22, metalness: 0.55, glow: 1.0 } };
  } },
];
