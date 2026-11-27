/**
 * 30 дизайнов глаз (eyes_03 … eyes_32). Каждый — «пиксельный шейдер» вида спереди.
 * Координаты — в радиусах глазного яблока: (0, 0) — центр, x — вправо от зрителя, y — вверх.
 * В прорези век видно примерно |x| < 0.65, −0.35 < y < 0.45; радиус радужки ≈ 0.47.
 * paint(x, y, side) → [цвет, свечение], оба sRGB [r, g, b] в 0..1.
 *
 * Новый дизайн: добавить запись в конец DESIGNS и запустить `npm run models`.
 */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * clamp(t));
const mul = (a, s) => a.map((v) => v * s);
const add = (a, b, s = 1) => a.map((v, k) => v + b[k] * s);
const TAU = Math.PI * 2;

/** Заливка по знаковому расстоянию: 1 внутри (d < 0). */
const fill = (d, soft = 0.005) => 1 - sm(-soft, soft, d);
const band = (r, at, w, soft = 0.004) => fill(Math.abs(r - at) - w / 2, soft);

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = sm(0, 1, x - i), g = sm(0, 1, y - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + noise(x * 4.3 + 13, y * 4.3 + 11) * 0.15;
/** Радиальные волокна: шум без шва по окружности. */
const fibres = (a, r, n = 9, seed = 0) => fbm(Math.cos(a) * n + seed + r * 2.0, Math.sin(a) * n + seed - r * 1.3);

const heartD = (x, y, s) => { // < 0 внутри сердца
  const X = Math.abs(x / s), Y = y / s + 0.12;
  const v = (X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y;
  return Math.sign(v) * Math.abs(v) ** (1 / 3) * s * 0.4;
};
function starD(x, y, ro, ri, n = 5, rot = Math.PI / 2) {
  const seg = TAU / n;
  let a = (Math.atan2(y, x) - rot) % seg; if (a < 0) a += seg; if (a > seg / 2) a = seg - a;
  const r = Math.hypot(x, y), px = r * Math.cos(a), py = r * Math.sin(a);
  const bx = ri * Math.cos(seg / 2), by = ri * Math.sin(seg / 2);
  const ex = bx - ro, ey = by, l = Math.hypot(ex, ey);
  return ((px - ro) * -ey + py * ex) / l * -1;
}

/** Белок: мягкое затемнение к краям и тень от верхнего века. */
function sclera(x, y, base = '#eef1f8', edge = '#b9bfd0') {
  const r = Math.hypot(x, y);
  return mul(mix(rgb(base), rgb(edge), sm(0.45, 0.95, r)), 1 - 0.16 * sm(0.12, 0.46, y));
}

/** Два блика — одинаково для всех, чтобы взгляд читался «живым». */
function glints(out, x, y, k = 1) {
  const big = fill(Math.hypot((x + 0.175) / 1.0, (y - 0.175) / 0.85) - 0.092, 0.006);
  const small = fill(Math.hypot(x - 0.19, y + 0.16) - 0.040, 0.005);
  const a = clamp(big + 0.85 * small) * k;
  return [mix(out[0], [1, 1, 1], a), mix(out[1], [0.9, 0.93, 1], a)];
}

/**
 * Базовая «живая» радужка: лимб, градиент сверху вниз, волокна, светлое кольцо у зрачка.
 * o: { deep, base, light, core, ir, pr, glow, slit: [ширина, высота], n, white, whiteEdge, pupil }
 */
function iris(x, y, o) {
  const ir = o.ir ?? 0.47, r = Math.hypot(x, y), a = Math.atan2(y, x), u = x / ir, v = y / ir, q = r / ir;
  const white = sclera(x, y, o.white, o.whiteEdge);
  let c = mix(rgb(o.base), rgb(o.light), sm(0.05, -0.85, v) * (1 - sm(0.7, 1, q)));
  c = mix(c, rgb(o.deep), sm(-0.2, 0.75, v) * 0.92);
  const f = fibres(a, q * 2.2, o.n ?? 11, o.seed ?? 0);
  c = mul(c, 0.74 + 0.54 * f);
  if (o.core) c = mix(c, rgb(o.core), (1 - sm(0.36, 0.62, q + (fibres(a, 0, 16, 5) - 0.5) * 0.22)) * 0.85);
  c = mix(c, mul(rgb(o.deep), 0.45), sm(0.80, 0.97, q));
  c = mix(c, rgb(o.light), band(q, 0.765, 0.028, 0.012) * 0.55);
  const [sw, sh] = o.slit ?? [1, 1], pr = (o.pr ?? 0.41) * ir;
  // щелевой зрачок — «линза» с острыми концами
  const pd = o.slit ? Math.abs(x) - pr * sw * Math.max(0, 1 - (y / (pr * sh)) ** 2) + (Math.abs(y) > pr * sh ? 1 : 0) : r - pr;
  const pupil = fill(pd, 0.006);
  c = mix(c, rgb(o.pupil ?? '#05060a'), pupil);
  const inIris = fill(r - ir, 0.006);
  const halo = (1 - sm(ir * 1.0, ir * 1.09, r)) * (1 - inIris);
  const color = mix(mix(white, mul(rgb(o.deep), 0.8), halo * 0.55), c, inIris);
  const glow = mul(c, (o.glow ?? 0.26) * inIris * (1 - pupil));
  return [color, glow];
}
const natural = (o) => (x, y) => glints(iris(x, y, o), x, y);

// ---------- особые ----------
function cat(x, y) {
  const out = iris(x, y, { deep: '#1f3d0a', base: '#7fae1c', light: '#e8f04a', core: '#f2b21e', ir: 0.62, pr: 0.74, slit: [0.27, 1.02], glow: 0.42, white: '#c9c48e', whiteEdge: '#4d4a2c', n: 14 });
  return glints(out, x, y, 0.95);
}

function vampire(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  const out = iris(x, y, { deep: '#2a0006', base: '#c2001a', light: '#ff4a2a', pr: 0.27, glow: 0.85, white: '#d9c4c6', whiteEdge: '#4a0a14', n: 13 });
  // кровяные прожилки на белке
  const warp = (fbm(r * 9, a * 3) - 0.5) * 0.85;
  const vein = Math.max(0, 1 - Math.abs(Math.sin((a + warp) * 11)) / 0.13) * sm(0.50, 0.72, r) * sm(0.35, 0.65, fbm(a * 5, r * 4));
  out[0] = mix(out[0], rgb('#8e0716'), vein * 0.9);
  const ring = band(r, 0.158, 0.018, 0.012);
  out[0] = mix(out[0], rgb('#ffb08a'), ring); out[1] = add(out[1], rgb('#ff3b1f'), ring);
  return glints(out, x, y, 0.9);
}

/** Объектив робота: тёмный металл с панелями, диафрагма, шкала и перекрестие. */
function robot(x, y, glowHex = '#27e6ff') {
  const r = Math.hypot(x, y), a = Math.atan2(y, x), glow = rgb(glowHex);
  let c = mix(rgb('#3a424f'), rgb('#12151c'), sm(0.45, 0.9, r));
  c = mul(c, 0.9 + 0.18 * noise(r * 70, 0.5));
  const seam = Math.max(band(r, 0.605, 0.012), fill(Math.abs(Math.sin(a * 3)) * r - 0.008) * sm(0.61, 0.63, r), band(Math.abs(y), 0.2, 0.009) * sm(0.62, 0.64, Math.abs(x)));
  c = mix(c, rgb('#05070a'), seam);
  let e = [0, 0, 0];
  const light = (m, k = 1) => { c = mix(c, glow, m * k); e = add(e, glow, m * k); };
  c = mix(c, rgb('#07090e'), fill(r - 0.50));
  light(band(r, 0.50, 0.020));
  light(band(r, 0.452, 0.034) * (((a / TAU) * 48 + 48) % 1 < 0.45 ? 1 : 0), 0.75);
  light(band(r, 0.375, 0.052) * (Math.sin(a * 3 + 0.6) > -0.45 ? 1 : 0), 0.9);
  // лепестки диафрагмы
  if (r < 0.315) {
    const blade = ((((a + r * 3.2) / TAU) * 8) % 1 + 1) % 1;
    c = mix(rgb('#1b222d'), rgb('#4c5869'), blade) ;
    c = mix(c, rgb('#000000'), fill(Math.abs(blade - 0.02) - 0.025, 0.02));
  }
  light(band(r, 0.175, 0.016));
  const core = fill(r - 0.075, 0.012);
  c = mix(c, [0.88, 1, 1], core); e = add(e, glow, core);
  e = add(e, glow, Math.exp(-((r / 0.13) ** 2)) * 0.35);
  const cross = Math.max(fill(Math.abs(x) - 0.004), fill(Math.abs(y) - 0.004)) * sm(0.20, 0.22, r) * (1 - sm(0.54, 0.56, r));
  light(cross, 0.7);
  return glints([c, e], x, y, 0.45);
}

/** Киборг: левый глаз персонажа (+X) — имплант, правый — обычный. */
function cyborg(x, y, side) {
  if (side === 'L') return robot(x, y, '#ff3d33');
  return natural({ deep: '#202833', base: '#66798c', light: '#b8cbd8', glow: 0.22 })(x, y);
}

function dragon(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  const out = iris(x, y, { deep: '#3b0500', base: '#e2480a', light: '#ffc21c', core: '#ffe44a', ir: 0.66, pr: 0.76, slit: [0.19, 1.0], glow: 0.55, white: '#5c1808', whiteEdge: '#140200', n: 8 });
  // чешуйчатый узор
  const gx = a * 7.5, gy = r * 15 + (Math.floor(gx) % 2) * 0.5;
  const cell = Math.hypot((((gx % 1) + 1) % 1) - 0.5, ((gy % 1) + 1) % 1 - 0.5);
  const edge = sm(0.36, 0.52, cell) * sm(0.24, 0.34, r);
  out[0] = mix(out[0], rgb('#2a0300'), edge * 0.62); out[1] = mul(out[1], 1 - edge * 0.75);
  return glints(out, x, y, 0.9);
}

function snake(x, y) {
  const out = iris(x, y, { deep: '#34400a', base: '#a9b520', light: '#f1e85a', ir: 0.63, pr: 0.72, slit: [0.21, 0.98], glow: 0.35, white: '#3d4a16', whiteEdge: '#101504', n: 20 });
  // мелкая сетка чешуи по всему глазу
  const s = 16, u = (x + y) * s, v = (x - y) * s;
  const net = Math.max(sm(0.36, 0.5, Math.abs((((u % 1) + 1) % 1) - 0.5)), sm(0.36, 0.5, Math.abs((((v % 1) + 1) % 1) - 0.5))) * sm(0.2, 0.34, Math.hypot(x, y));
  out[0] = mul(out[0], 1 - 0.38 * net); out[1] = mul(out[1], 1 - 0.38 * net);
  return glints(out, x, y, 0.9);
}

function stars(x, y, density, size = 0.17) {
  const gx = x * density, gy = y * density, i = Math.floor(gx), j = Math.floor(gy), h = hash(i, j);
  if (h < 0.72) return 0;
  const dx = gx - i - 0.3 - 0.4 * hash(i + 5, j), dy = gy - j - 0.3 - 0.4 * hash(i, j + 9);
  return fill(Math.hypot(dx, dy) - size * (0.5 + hash(i + 2, j + 2)), 0.08) * (h - 0.72) / 0.28;
}

function galaxy(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  const swirl = a + r * 6.5;
  const n1 = fbm(Math.cos(swirl) * 1.6 + r * 5, Math.sin(swirl) * 1.6);
  const n2 = fbm(x * 6 + 20, y * 6 + 4);
  let c = mix(rgb('#060720'), rgb('#4b1d91'), sm(0.3, 0.68, n1));
  c = mix(c, rgb('#d83fa8'), sm(0.55, 0.82, n1) * sm(0.35, 0.65, n2));
  c = mix(c, rgb('#2fc7ff'), sm(0.52, 0.78, n2) * 0.7);
  c = add(c, rgb('#ffe9c2'), Math.exp(-((r / 0.12) ** 2)) * 0.95);
  const s = clamp(stars(x, y, 17) + stars(x + 3, y + 1, 31, 0.15));
  c = mix(c, [1, 1, 1], s);
  const inIris = fill(r - 0.53);
  let color = mix(mix(rgb('#0b0c22'), rgb('#02020a'), sm(0.5, 0.95, r)), mix(c, rgb('#05051a'), sm(0.40, 0.53, r)), inIris);
  color = mix(color, [1, 1, 1], stars(x + 9, y + 9, 13, 0.1) * (1 - inIris));
  const rim = band(r, 0.515, 0.014, 0.014);
  color = mix(color, rgb('#8d7bff'), rim * 0.8);
  const out = [color, add(mul(color, 0.5), [1, 1, 1], s * 0.5)];
  out[0] = mix(out[0], [1, 1, 1], fill(starD(x + 0.175, y - 0.175, 0.15, 0.022, 4), 0.006));
  out[1] = mix(out[1], [1, 1, 1], fill(starD(x + 0.175, y - 0.175, 0.15, 0.022, 4), 0.006));
  return glints(out, x, y, 0.35);
}

function alien(x, y) {
  const r = Math.hypot(x, y);
  let c = mix(rgb('#0c1512'), rgb('#000000'), sm(0.2, 0.75, r));
  // переливчатый отсвет внизу и большое «нефтяное» отражение
  const sheen = sm(0.05, -0.45, y) * (1 - sm(0.35, 0.75, r));
  c = mix(c, mix(rgb('#16d98b'), rgb('#6a3df0'), sm(-0.35, 0.35, x + (fbm(x * 4, y * 4) - 0.5) * 0.5)), sheen * 0.62);
  const glare = fill(Math.hypot((x + 0.2 + y * 0.35) / 1.7, (y - 0.19) / 0.72) - 0.11, 0.03);
  c = mix(c, rgb('#cffff0'), glare * 0.92);
  const dot = fill(Math.hypot(x - 0.2, y + 0.13) - 0.032);
  c = mix(c, rgb('#d8ffe9'), dot);
  return [c, add(mul(c, 0.28), rgb('#bfffe6'), dot * 0.7)];
}

function demon(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  const flame = fbm(Math.cos(a) * 5 + r * 2, Math.sin(a) * 5 - r * 7);
  const edge = 0.36 + (flame - 0.5) * 0.34;
  const body = 1 - sm(edge, edge + 0.09, r);
  let f = mix(rgb('#8c0900'), rgb('#ff6a00'), sm(0.40, 0.14, r) + (flame - 0.5) * 0.9);
  f = mix(f, rgb('#fff2a6'), sm(0.24, 0.08, r) * (0.45 + flame));
  let c = mix(mix(rgb('#17070a'), rgb('#000000'), sm(0.4, 0.9, r)), f, body);
  const pupil = fill(Math.abs(x) - 0.052 * Math.max(0, 1 - (y / 0.27) ** 2) + (Math.abs(y) > 0.27 ? 1 : 0));
  c = mix(c, rgb('#0a0000'), pupil);
  const e = mul(f, body * (1 - pupil) * 0.95);
  const ember = stars(x * 1.0 + 2, y + 5, 15, 0.11) * (1 - body) * (1 - sm(0.5, 0.7, r));
  c = mix(c, rgb('#ff7a1a'), ember);
  return glints([c, add(e, rgb('#ff5a00'), ember)], x, y, 0.5);
}

function hypno(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  const wave = Math.sin(a * 1 + r * 44);
  const s = sm(-0.12, 0.12, wave);
  const stripe = mix(rgb('#160327'), mix(rgb('#ff3fd0'), rgb('#7a5cff'), r / 0.5), s);
  const inIris = fill(r - 0.51);
  let c = mix(sclera(x, y), stripe, inIris);
  c = mix(c, rgb('#160327'), band(r, 0.51, 0.03));
  c = mix(c, rgb('#0a0112'), fill(r - 0.05));
  return glints([c, mul(stripe, inIris * s * 0.55)], x, y, 0.85);
}

function hearts(x, y) {
  const out = iris(x, y, { deep: '#5a0630', base: '#ff3f86', light: '#ffb3d1', pr: 0.001, glow: 0.4, white: '#fdeef4', whiteEdge: '#d3a9bb', ir: 0.50 });
  const d = heartD(x, y + 0.012, 0.215);
  const rim = fill(d - 0.036, 0.007), core = fill(d, 0.006);
  out[0] = mix(mix(out[0], rgb('#ffe3ee'), rim), mix(rgb('#8a0030'), rgb('#26000d'), sm(-0.1, 0.12, y)), core);
  out[1] = mix(mix(out[1], rgb('#ff6aa6'), rim * 0.65), [0, 0, 0], core);
  return glints(out, x, y);
}

function starEyes(x, y) {
  const out = iris(x, y, { deep: '#0b1460', base: '#2f6bff', light: '#8ce8ff', pr: 0.001, glow: 0.4, ir: 0.50 });
  const d = starD(x, y + 0.008, 0.285, 0.128);
  const rim = fill(d - 0.020, 0.007), core = fill(d + 0.008, 0.006);
  out[0] = mix(mix(out[0], rgb('#0a1040'), rim), mix(rgb('#fffbe0'), rgb('#ffc928'), sm(0.15, -0.18, y)), core);
  out[1] = mix(out[1], rgb('#ffb81f'), core * 0.8);
  const tiny = Math.max(fill(starD(x - 0.30, y - 0.10, 0.055, 0.012, 4), 0.005), fill(starD(x + 0.26, y + 0.22, 0.045, 0.010, 4), 0.005));
  out[0] = mix(out[0], [1, 1, 1], tiny); out[1] = mix(out[1], [1, 1, 1], tiny);
  return glints(out, x, y, 0.9);
}

function hologram(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  const hue = (a / TAU + r * 1.35 + 1) % 1;
  const rain = [0, 1 / 3, 2 / 3].map((p) => 0.62 + 0.38 * Math.cos(TAU * (hue + p)));
  const inIris = fill(r - 0.50);
  let c = mix(mix(rgb('#e9ecff'), rgb('#9aa0c8'), sm(0.45, 0.95, r)), rain, inIris);
  const scan = 0.82 + 0.18 * sm(-0.3, 0.3, Math.sin(y * 190));
  c = mix(c, mul(c, scan), inIris);
  const facet = Math.max(0, 1 - Math.abs(((a / TAU) * 6 % 1 + 1) % 1 - 0.5) * 22 * r) * inIris * sm(0.18, 0.24, r);
  c = mix(c, [1, 1, 1], facet * 0.75);
  const hex = starD(x, y, 0.17, 0.147, 6);
  c = mix(c, rgb('#221a52'), fill(hex));
  c = mix(c, [1, 1, 1], band(hex, 0.012, 0.016));
  c = mix(c, [1, 1, 1], band(r, 0.50, 0.016));
  return glints([c, mul(c, inIris * 0.42)], x, y, 0.85);
}

/** Цифровой дождь из глифов 3×5. */
function matrix(x, y) {
  const r = Math.hypot(x, y), cw = 0.054, ch = 0.072;
  const i = Math.floor(x / cw), j = Math.floor(y / ch);
  const px = Math.floor((x / cw - i) * 4), py = Math.floor((y / ch - j) * 6);
  const on = px < 3 && py < 5 && hash(i * 17 + px, j * 31 + py) > 0.48;
  const fall = (j * 0.135 + hash(i, 3) * 3) % 1;
  const k = on ? clamp(1.15 - ((fall + 1) % 1)) : 0;
  const green = mix(rgb('#0a7a2c'), rgb('#7dffa0'), k);
  let c = mix(mix(rgb('#06160c'), rgb('#010402'), sm(0.4, 0.9, r)), green, k * (r < 0.5 ? 1 : 0.45));
  let e = mul(green, k * (r < 0.5 ? 0.85 : 0.3));
  const ring = band(r, 0.50, 0.020);
  c = mix(c, rgb('#43ff7d'), ring); e = add(e, rgb('#2bd65f'), ring);
  c = mix(c, rgb('#000000'), fill(r - 0.135));
  const eye = band(r, 0.135, 0.016) + fill(Math.max(Math.abs(x) - 0.016, Math.abs(y) - 0.072));
  c = mix(c, rgb('#b6ffc9'), clamp(eye)); e = add(e, rgb('#4dff86'), clamp(eye));
  return glints([c, e], x, y, 0.4);
}

function eclipse(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  const ray = fibres(a, r * 1.4, 7, 4), fine = fibres(a, r * 3, 19, 9);
  const corona = sm(0.235, 0.262, r) * Math.exp(-(r - 0.25) / (0.055 + 0.22 * ray * ray)) * (0.55 + 0.9 * fine);
  let c = mix(rgb('#0b0712'), rgb('#010104'), sm(0.4, 0.9, r));
  const warm = mix(rgb('#ff6a14'), rgb('#fff6d8'), clamp(corona * 1.25 - 0.35));
  c = mix(c, warm, clamp(corona));
  const ring = band(r, 0.255, 0.018, 0.012);
  const diamond = Math.exp(-(((x - 0.18) ** 2 + (y + 0.18) ** 2) / 0.0022)) + fill(starD(x - 0.18, y + 0.18, 0.17, 0.012, 4), 0.01) * 0.8;
  c = mix(c, [1, 0.98, 0.92], clamp(ring + diamond));
  c = mix(c, rgb('#000000'), fill(r - 0.243));
  const e = add(mul(warm, clamp(corona) * (r > 0.245 ? 0.85 : 0)), [1, 0.95, 0.85], clamp(diamond + ring));
  return glints([c, e], x, y, 0.3);
}

/** Пиксель-арт: всё квантуется в крупные квадраты, блики тоже квадратные. */
function pixel(x, y) {
  const s = 0.082, qx = (Math.floor(x / s) + 0.5) * s, qy = (Math.floor(y / s) + 0.5) * s, r = Math.hypot(qx, qy);
  let c = qy > 0.28 ? rgb('#b8c0da') : rgb('#f2f4ff');
  if (r < 0.53) c = rgb('#171b52');
  if (r < 0.445) c = qy > 0.12 ? rgb('#2c3fa8') : qy > -0.14 ? rgb('#3d7bff') : rgb('#5ee0ff');
  if (r < 0.19) c = rgb('#070818');
  let e = r < 0.445 && r >= 0.19 ? mul(c, 0.4) : [0, 0, 0];
  const big = qx > -0.25 && qx < -0.08 && qy > 0.08 && qy < 0.25, small = Math.abs(qx - 0.205) < 0.04 && Math.abs(qy + 0.205) < 0.04;
  if (big || small) { c = [1, 1, 1]; e = [0.9, 0.9, 1]; }
  return [c, e];
}

export const DESIGNS = [
  // ---------- цвета ----------
  { id: 'eyes_03', label: 'Изумрудные', color: '#1f9e62', paint: natural({ deep: '#04301f', base: '#168a56', light: '#7ff0a8', core: '#b9a23a' }) },
  { id: 'eyes_04', label: 'Карие', color: '#8a5326', paint: natural({ deep: '#260f04', base: '#7a431c', light: '#d99648', core: '#a86420', glow: 0.2 }) },
  { id: 'eyes_05', label: 'Тёмный шоколад', color: '#432517', paint: natural({ deep: '#0c0402', base: '#3b1d10', light: '#96562c', glow: 0.16, seed: 3 }) },
  { id: 'eyes_06', label: 'Ореховые', color: '#8c7a2e', paint: natural({ deep: '#232a0c', base: '#6f7a2a', light: '#c4b455', core: '#b4661c', seed: 7 }) },
  { id: 'eyes_07', label: 'Серые', color: '#8793a3', paint: natural({ deep: '#232a36', base: '#6d7b8d', light: '#d3dee8', core: '#8f9a9e', seed: 2 }) },
  { id: 'eyes_08', label: 'Ледяные', color: '#bfeaff', paint: natural({ deep: '#0f3f6b', base: '#58aee0', light: '#d8f6ff', pr: 0.30, glow: 0.24, n: 16 }) },
  { id: 'eyes_09', label: 'Фиалковые', color: '#8d52e0', paint: natural({ deep: '#1c0850', base: '#7438cf', light: '#d6a6ff', core: '#4b4fe0', glow: 0.34 }) },
  { id: 'eyes_10', label: 'Бирюзовые', color: '#12b5b0', paint: natural({ deep: '#022f3d', base: '#0e9c9e', light: '#8dfff0', core: '#2f7fd0', glow: 0.34, seed: 4 }) },
  { id: 'eyes_11', label: 'Медовые', color: '#e3a02a', paint: natural({ deep: '#4a2002', base: '#cf8412', light: '#ffe075', core: '#8d4a0c', glow: 0.3, seed: 9 }) },
  { id: 'eyes_12', label: 'Розовый кварц', color: '#f47ab4', paint: natural({ deep: '#6a1146', base: '#e8579f', light: '#ffd2e8', core: '#a96be0', glow: 0.36 }) },
  { id: 'eyes_13', label: 'Рубиновые', color: '#c21f3a', paint: natural({ deep: '#2e0210', base: '#ad1230', light: '#ff7a7a', glow: 0.34, seed: 6 }) },
  { id: 'eyes_14', label: 'Сапфировые', color: '#1d3fb8', paint: natural({ deep: '#02072e', base: '#1230a0', light: '#4f8dff', core: '#09175c', glow: 0.3, n: 14 }) },
  { id: 'eyes_15', label: 'Гетерохромия', color: 'linear-gradient(90deg,#f5a623 50%,#2f8ae8 50%)', paint: (x, y, side) => natural(side === 'L'
    ? { deep: '#07254f', base: '#2377d6', light: '#8fe0ff', glow: 0.34 } : { deep: '#4a2002', base: '#d27c0e', light: '#ffdc6a', glow: 0.32 })(x, y), perSide: true },
  { id: 'eyes_16', label: 'Серебро', color: '#dfe6f0', paint: natural({ deep: '#1e2436', base: '#7f8aa8', light: '#e6ecfa', core: '#b3a2dc', pr: 0.33, glow: 0.18, n: 22 }) },
  // ---------- особые ----------
  { id: 'eyes_17', label: 'Кошачьи', color: '#b5d321', paint: cat },
  { id: 'eyes_18', label: 'Вампир', color: '#e0061f', paint: vampire },
  { id: 'eyes_19', label: 'Робот', color: '#27e6ff', paint: (x, y) => robot(x, y) },
  { id: 'eyes_20', label: 'Киборг', color: 'linear-gradient(90deg,#66798c 50%,#ff3d33 50%)', paint: cyborg, perSide: true },
  { id: 'eyes_21', label: 'Дракон', color: '#ff7a0f', paint: dragon },
  { id: 'eyes_22', label: 'Змея', color: '#a9b520', paint: snake },
  { id: 'eyes_23', label: 'Галактика', color: '#6a35c9', paint: galaxy },
  { id: 'eyes_24', label: 'Пришелец', color: '#0f3a2c', paint: alien },
  { id: 'eyes_25', label: 'Демон', color: '#ff5a00', paint: demon },
  { id: 'eyes_26', label: 'Гипноз', color: '#ff3fd0', paint: hypno },
  { id: 'eyes_27', label: 'Сердца', color: '#ff3f86', paint: hearts },
  { id: 'eyes_28', label: 'Звёзды', color: '#ffc928', paint: starEyes },
  { id: 'eyes_29', label: 'Голограмма', color: '#b9d8ff', paint: hologram },
  { id: 'eyes_30', label: 'Матрица', color: '#2bd65f', paint: matrix },
  { id: 'eyes_31', label: 'Затмение', color: '#ff9a2a', paint: eclipse },
  { id: 'eyes_32', label: 'Пиксель', color: '#3d7bff', paint: pixel },
];
