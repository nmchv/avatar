/**
 * Пак одежды clothing_03+ : сначала привычные образы (03–15), затем необычные (16–22).
 * Каждый образ — набор кусков (верх, низ, обувь, аксессуары) поверх тех же форм, что и clothing_01/02.
 */

const WHITE = '#eef0f4', BLACK = '#17181d', GOLD = '#e3b24a';
/** Материал: цвет, шероховатость, металличность, свечение. */
const m = (color, rough = 0.8, metal = 0, glow = 0) => [color, rough, metal, glow];

export function createPack(k) {
  const { lerp, smooth, smin, section, capped, cone, torsoSDF, legSDF, topSDF, pantsSDF, bootsSDF, armLength, isSleeve } = k;
  const front = (x, y, z) => z > 0.02 && !isSleeve(x, y, z);
  const torsoOnly = (x, y, z) => !isSleeve(x, y, z);

  // ---------- рисунки: cuts — линии разреза (ровные края), test — где какой материал ----------
  const band = (level, from, to, name, where = () => true) => ({
    cuts: [(x, y, z) => level(x, y, z) - from, (x, y, z) => level(x, y, z) - to], where,
    test: (x, y, z) => (where(x, y, z) && level(x, y, z) > from && level(x, y, z) < to ? name : null),
  });
  const yBand = (from, to, name, where) => band((x, y) => y, from, to, name, where);
  const xBand = (from, to, name, where) => band((x) => x, from, to, name, where);
  const sleeveBand = (from, to, name) => band(armLength, from, to, name, (x, y, z) => isSleeve(x, y, z) && armLength(x, y, z) > from - 0.10);
  const stripes = (from, to, step, width, name, where) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => yBand(from + i * step, from + i * step + width, name, where));
  /** Зона разреза с большим запасом: треугольники сетки бывают крупнее самой детали. */
  const near = (x0, x1, y0, y1) => (x, y, z) => front(x, y, z) && x > x0 - 0.08 && x < x1 + 0.08 && y > y0 - 0.08 && y < y1 + 0.08;
  /** Прямоугольная деталь спереди (пуговица, пульт): ровные все четыре стороны. */
  const rect = (x0, x1, y0, y1, name) => {
    const where = (x, y, z) => front(x, y, z) && x > x0 - 0.02 && x < x1 + 0.02 && y > y0 - 0.02 && y < y1 + 0.02;
    return { cuts: [(x) => x - x0, (x) => x - x1, (x, y) => y - y0, (x, y) => y - y1], where: near(x0, x1, y0, y1), test: (x, y, z) => (where(x, y, z) && x > x0 && x < x1 && y > y0 && y < y1 ? name : null) };
  };
  /** Клин спереди: от ширины w на уровне top сходится в точку на уровне bottom. */
  const wedge = (bottom, top, w, name) => {
    const level = (x, y) => Math.abs(x) - w * (y - bottom) / (top - bottom);
    const where = (x, y, z) => z > 0.02 && y > bottom && !isSleeve(x, y, z) && Math.abs(x) < w + 0.03;
    return { cuts: [level, (x, y) => y - bottom], where: near(-w, w, bottom, top), test: (x, y, z) => (where(x, y, z) && level(x, y) < 0 ? name : null) };
  };

  /** Ромб на груди. Режем по прямым сторонам, иначе в углах край получается рваным. */
  const diamond = (cx, cy, a, b, name) => {
    const where = (x, y, z) => front(x, y, z) && Math.abs(x - cx) < a + 0.015 && Math.abs(y - cy) < b + 0.015;
    const cuts = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => (x, y) => (i * (x - cx)) / a + (j * (y - cy)) / b - 1);
    return { cuts, where: near(cx - a, cx + a, cy - b, cy + b), test: (x, y, z) => (where(x, y, z) && Math.abs(x - cx) / a + Math.abs(y - cy) / b < 1 ? name : null) };
  };

  // ---------- верх ----------
  function top({ sleeve = 0.475, hem = 0.93, neck = 'crew', loose = 0, hood = false, quilt = 0, material = 'cloth_main', paint = [], tris = 3300 } = {}) {
    const base = topSDF({ loose, hood });
    const sdf = (x, y, z) => {
      let d = base(x, y, z);
      if (quilt) d -= quilt * (Math.abs(Math.sin((y - 0.93) * 62)) - 0.35);
      if (isSleeve(x, y, z)) d = Math.max(d, armLength(x, y, z) - sleeve - 0.015);
      else d = Math.max(d, hem - 0.015 - y);
      return d;
    };
    // у глубоких вырезов зона разреза шире самого выреза, иначе на крупных треугольниках край получается рваным
    const deep = neck === 'v' || neck === 'scoop';
    const nearNeck = (x, y, z) => (deep && z > 0 ? y > 1.19 && Math.abs(x) < 0.13 && !isSleeve(x, y, z)
      : y > 1.22 && Math.abs(x) < 0.095 && Math.hypot(x, (z + 0.012) * (z > 0 ? 0.5 : 1)) < 0.095);
    const dip = (x, y, z) => {
      const f = smooth(-0.015, 0.025, z);
      if (neck === 'v') return 0.095 * f * Math.max(0, 1 - Math.abs(x) / 0.058);
      if (neck === 'scoop') return 0.065 * f * Math.max(0, 1 - (x / 0.070) ** 2);
      return 0;
    };
    const base0 = neck === 'turtle' ? 1.414 : hood ? 1.390 : 1.383;
    const collar = (x, y, z) => y - (base0 - (neck === 'turtle' ? 0.02 : 0.10) * Math.max(0, z + 0.005) - dip(x, y, z));
    const edges = [
      { level: collar, where: nearNeck, drop: (v) => v > 0 },
      { level: (x, y, z) => armLength(x, y, z) - sleeve, where: (x, y, z) => isSleeve(x, y, z) && armLength(x, y, z) > sleeve - 0.08, drop: (v) => v > 0 },
      { level: (x, y) => y - hem, where: torsoOnly, drop: (v) => v < 0 },
    ];
    const zone = deep ? (x, y, z) => z > 0.02 && y > 1.25 && y < 1.40 && Math.abs(x) < 0.082 : undefined;
    return { sdf, tris, edges, paint, material, zone };
  }
  /** Отделка краёв верха: ворот, манжеты, подол. */
  const trimCuffs = (sleeve, name = 'cloth_trim', w = 0.022) => sleeveBand(sleeve - w, sleeve + 0.03, name);
  const trimHem = (hem, name = 'cloth_trim', w = 0.026) => yBand(hem - 0.03, hem + w, name, torsoOnly);

  // ---------- брюки и шорты ----------
  function pants({ end = 0.118, wide = 0, loose = 0, material = 'cloth_pants', paint = [], tris = 2000 } = {}) {
    const base = pantsSDF({ loose });
    const sdf = (x, y, z) => {
      let d = base(x, y, z);
      if (wide && y < 0.84) {
        const t = smooth(0.84, 0.50, y);
        d = smin(d, cone(Math.abs(x), y, z, [0.083, 0.82, -0.008], [0.104, 0.11, -0.012], 0.060, 0.050 + wide * t), 0.015);
        d = Math.max(d, 0.112 - y);
      }
      return Math.max(d, end - 0.015 - y);
    };
    const edges = [{ level: (x, y) => y - 0.985, drop: (v) => v > 0 }, { level: (x, y) => y - end, drop: (v) => v < 0 }];
    return { sdf, tris, edges, paint, material };
  }

  // ---------- юбки и подолы ----------
  function skirt({ from = 0.99, to = 0.62, width = 0.165, depth = 0.115, pleats = 0, folds = 0, material = 'cloth_pants', paint = [], tris = 2100 } = {}) {
    const sdf = (x, y, z) => {
      const t = Math.max(0, Math.min(1, (0.87 - y) / Math.max(0.01, 0.87 - to)));
      const wave = 1 + (pleats ? 0.045 * Math.sin(Math.atan2(x, z + 0.008) * pleats) * t : 0) + (folds ? 0.035 * Math.sin(Math.atan2(x, z + 0.008) * folds) * t : 0);
      const rx = lerp(0.153, width, t) * wave, rz = lerp(0.098, depth, t) * wave, back = lerp(0.114, depth, t) * wave;
      let flare = capped(section(x, z + 0.008, rx, rz, back, 2.15), y, to - 0.03, 0.885, 0.012);
      const waist = Math.max(torsoSDF(x, y, z) - 0.0135, 0.85 - y, y - from - 0.015);
      return smin(flare, waist, 0.02);
    };
    const edges = [{ level: (x, y) => y - from, drop: (v) => v > 0 }, { level: (x, y) => y - to, drop: (v) => v < 0 }];
    return { sdf, tris, edges, paint, material };
  }

  // ---------- обувь и носки ----------
  function shoes({ type = 'boots', height, material = 'cloth_boots', sole = 'cloth_sole', paint = [], tris = 1300 } = {}) {
    const base = bootsSDF();
    const cutAt = height ?? (type === 'sneakers' ? 0.100 : type === 'flats' ? 0.060 : 0.158);
    const sdf = (x, y, z) => {
      let d = cutAt > 0.16 && y > 0.1 ? Math.min(base(x, y, z), Math.max(legSDF(Math.abs(x), y, z) - 0.011, 0.11 - y)) : base(x, y, z);
      return Math.max(d, y - cutAt - 0.012);
    };
    const edges = [{ level: (x, y) => y - cutAt, drop: (v) => v > 0 }];
    return { sdf, tris: cutAt > 0.2 ? tris + 500 : tris, edges, paint: [yBand(-0.05, 0.017, sole), ...paint], material };
  }
  function socks({ from = 0.085, to = 0.43, material = 'cloth_socks', paint = [], tris = 800 } = {}) {
    const sdf = (x, y, z) => Math.max(legSDF(Math.abs(x), y, z) - 0.0055, from - 0.015 - y, y - to - 0.015);
    const edges = [{ level: (x, y) => y - to, drop: (v) => v > 0 }, { level: (x, y) => y - from, drop: (v) => v < 0 }];
    return { sdf, tris, edges, paint, material };
  }

  // ---------- аксессуары ----------
  const piece = (sdf, material, tris, paint = []) => ({ sdf, tris, edges: [], paint, material });
  const belt = (material = 'cloth_trim', y0 = 0.985, loose = 0) => {
    const outer = (x, y, z) => smin(torsoSDF(x, y, z) - (0.0105 + loose), section(x, z + 0.006, 0.128 + loose, 0.084 + loose, 0.084 + loose, 2.3), 0.035);
    return piece((x, y, z) => Math.max(outer(x, y, z) - 0.0065, -(outer(x, y, z) + 0.004), Math.abs(y - y0) - 0.014), material, 700);
  };
  const cape = (material) => piece((x, y, z) => {
    const t = Math.max(0, Math.min(1, (1.34 - y) / 0.84));
    const half = lerp(0.105, 0.19, t);
    const zc = -lerp(0.106, 0.150, smooth(1.34, 1.15, y)) - 0.007 * t * Math.sin(x * 95) + 0.9 * x * x * (1 - t);
    return capped(Math.max(Math.abs(z - zc) - 0.0042, Math.abs(x) - half), y, 0.50, 1.345, 0.004);
  }, material, 700);
  const pauldrons = (material, size = 1) => piece((x, y, z) => {
    const d = (Math.hypot((Math.abs(x) - 0.176) / (0.056 * size), (y - 1.318) / (0.046 * size), (z + 0.014) / (0.058 * size)) - 1) * 0.042 * size;
    return Math.max(d, 1.298 - y);
  }, material, 600);
  const neckRing = (material, r = 0.068, thick = 0.014) => piece(
    (x, y, z) => Math.hypot(Math.hypot(x, z + 0.012) - r, y - 1.378) - thick, material, 500);
  const backpack = (material) => piece(
    (x, y, z) => capped(section(x, z + 0.126, 0.088, 0.036, 0.036, 3.4), y, 1.07, 1.30, 0.020), material, 500);

  // ---------- образы ----------
  const out = {};
  /** cover — где ткань обязана закрывать тело (для проверки прорезей): корпус [y0, y1], ноги — список отрезков. */
  const add = (n, label, color, materials, parts, cover = {}) => {
    out[`clothing_${String(n).padStart(2, '0')}`] = {
      label, color, materials: { cloth_sole: m('#c9d2e6', 0.6), ...materials }, parts: () => parts(),
      cover: { torso: [0.96, 1.30], legs: [[0.20, 0.44], [0.52, 0.72]], reach: 0.08, ...cover },
    };
  };
  const shortCover = { legs: [[0.66, 0.72]] };
  const skirtCover = (legs = [[0.66, 0.72]]) => ({ legs, reach: 0.2 });

  // ===== привычные =====
  add(3, 'Футболка и джинсы', '#f2f2ee', { cloth_main: m('#f2f2ee', 0.85), cloth_trim: m('#d5d6d2', 0.85), cloth_pants: m('#3f6396', 0.8), cloth_stitch: m('#d29a4c', 0.7), cloth_boots: m('#f4f4f4', 0.55) },
    () => [top({ sleeve: 0.15, paint: [trimCuffs(0.15, 'cloth_trim', 0.014)] }), pants({ paint: [yBand(0.960, 0.968, 'cloth_stitch')] }), shoes({ type: 'sneakers' })]);

  add(4, 'Тельняшка', '#27457c', { cloth_main: m('#f1efe8'), cloth_stripe: m('#223b6e'), cloth_pants: m('#1d2230', 0.7), cloth_boots: m('#26272d', 0.45, 0.1) },
    () => [top({ neck: 'scoop', paint: [...stripes(0.950, 1.29, 0.056, 0.026, 'cloth_stripe', torsoOnly), ...Array.from({ length: 6 }, (_, i) => sleeveBand(0.09 + i * 0.064, 0.118 + i * 0.064, 'cloth_stripe'))], tris: 2700 }), pants(), shoes()]);

  add(5, 'Поло и чиносы', '#2f8a63', { cloth_main: m('#2f8a63'), cloth_trim: m(WHITE), cloth_pants: m('#c3a77d', 0.78), cloth_belt: m('#5a3b26', 0.55), cloth_boots: m('#6b4428', 0.5, 0.05), cloth_sole: m('#e8dcc4', 0.7) },
    () => [top({ sleeve: 0.17, paint: [trimCuffs(0.17), yBand(1.350, 1.42, 'cloth_trim', torsoOnly), xBand(-0.005, 0.005, 'cloth_trim', (x, y, z) => front(x, y, z) && y > 1.26)] }), pants({ paint: [yBand(0.955, 0.99, 'cloth_belt')] }), shoes({ type: 'sneakers' })]);

  add(6, 'Водолазка и широкие брюки', '#c7a58a', { cloth_main: m('#c7a58a', 0.9), cloth_trim: m('#b08c72', 0.9), cloth_pants: m('#4a3f3a', 0.82), cloth_boots: m('#2b211d', 0.4, 0.1), cloth_sole: m('#17120f', 0.7) },
    () => [top({ neck: 'turtle', paint: [trimCuffs(0.475), trimHem(0.93), yBand(1.372, 1.45, 'cloth_trim', torsoOnly)] }), pants({ wide: 0.022 }), shoes({ type: 'sneakers' })]);

  add(7, 'Деловой костюм', '#343a46', { cloth_main: m('#343a46', 0.7), cloth_shirt: m('#f3f4f6'), cloth_tie: m('#8c2432', 0.5), cloth_pants: m('#2c313c', 0.72), cloth_boots: m('#0f1013', 0.3, 0.2), cloth_sole: m('#0a0a0c', 0.7) },
    () => [top({ hem: 0.90, paint: [wedge(1.12, 1.385, 0.056, 'cloth_shirt'), wedge(1.135, 1.50, 0.021, 'cloth_tie'), sleeveBand(0.458, 0.52, 'cloth_shirt'), ...[1.055, 1.095].map((y) => rect(-0.007, 0.007, y, y + 0.013, 'cloth_tie'))], tris: 3500 }), pants(), shoes({ type: 'sneakers' })]);

  add(8, 'Спортивный костюм', '#c23b42', { cloth_main: m('#c23b42', 0.65), cloth_trim: m(WHITE, 0.65), cloth_pants: m('#22242c', 0.7), cloth_boots: m(WHITE, 0.5), cloth_accent: m('#c23b42', 0.55) },
    () => [top({ neck: 'turtle', loose: 0.002, paint: [xBand(-0.004, 0.004, 'cloth_trim', front), band((x, y) => y - 0.55 * Math.abs(x), 1.175, 1.200, 'cloth_trim', torsoOnly), trimHem(0.93, 'cloth_pants'), trimCuffs(0.475, 'cloth_pants')] }),
      pants({ loose: 0.002, paint: [band((x, y, z) => z + 0.010, -0.011, 0.007, 'cloth_trim', (x, y) => Math.abs(x) > 0.118 && y < 0.93)] }), shoes({ type: 'sneakers', paint: [yBand(0.045, 0.062, 'cloth_accent')] })]);

  add(9, 'Майка и шорты', '#f08a3c', { cloth_main: m('#f08a3c'), cloth_trim: m(WHITE), cloth_pants: m('#35506b', 0.8), cloth_boots: m('#2e3440', 0.6), cloth_socks: m(WHITE) },
    () => [top({ sleeve: 0.035, neck: 'scoop', paint: [trimCuffs(0.035, 'cloth_trim', 0.012)] }), pants({ end: 0.60, loose: 0.004 }), socks({ to: 0.17, tris: 500 }), shoes({ type: 'sneakers' })], shortCover);

  add(10, 'Топ и юбка', '#e56f9c', { cloth_main: m('#e56f9c', 0.7), cloth_trim: m(WHITE), cloth_pants: m('#2b2e3b', 0.75), cloth_boots: m(WHITE, 0.5) },
    () => [top({ sleeve: 0.13, hem: 1.075, paint: [trimHem(1.075, 'cloth_trim', 0.014), trimCuffs(0.13, 'cloth_trim', 0.012)] }), skirt({ to: 0.64, width: 0.178, depth: 0.128, pleats: 22 }), shoes({ type: 'sneakers' })],
    { ...skirtCover(), torso: [1.10, 1.30] });

  add(11, 'Летнее платье', '#f4cf4d', { cloth_main: m('#f4cf4d'), cloth_trim: m(WHITE), cloth_boots: m('#b9774a', 0.6), cloth_sole: m('#6e452a', 0.7) },
    () => [top({ sleeve: 0.10, neck: 'scoop', hem: 0.955, paint: [trimCuffs(0.10, 'cloth_trim', 0.014), yBand(0.975, 1.005, 'cloth_trim', torsoOnly)] }), skirt({ to: 0.55, width: 0.182, depth: 0.135, folds: 12, material: 'cloth_main', paint: [yBand(0.575, 0.597, 'cloth_trim')] }), shoes({ type: 'flats' })],
    skirtCover([[0.60, 0.72]]));

  add(12, 'Вечернее платье', '#7a1733', { cloth_main: m('#7a1733', 0.32, 0.25), cloth_trim: m(GOLD, 0.3, 0.65), cloth_boots: m(BLACK, 0.3, 0.2) },
    () => [top({ sleeve: 0.03, neck: 'v', hem: 0.955, paint: [yBand(0.985, 1.008, 'cloth_trim', torsoOnly)] }), skirt({ to: 0.075, width: 0.172, depth: 0.128, folds: 16, material: 'cloth_main', tris: 2900 }), shoes({ type: 'flats' })],
    skirtCover([[0.20, 0.44], [0.52, 0.72]]));

  add(13, 'Пуховик', '#e0a42b', { cloth_main: m('#e0a42b', 0.55, 0.05), cloth_trim: m('#2a2c33', 0.7), cloth_pants: m('#23252e', 0.75), cloth_boots: m('#7b5636', 0.7), cloth_sole: m('#2c2019', 0.8) },
    () => [top({ neck: 'turtle', loose: 0.009, quilt: 0.0042, paint: [xBand(-0.0045, 0.0045, 'cloth_trim', front), trimCuffs(0.475), trimHem(0.93)], tris: 3700 }), pants({ loose: 0.002 }), shoes({ height: 0.185 })]);

  add(14, 'Пальто', '#a8845c', { cloth_main: m('#a8845c', 0.92), cloth_trim: m('#6f5438', 0.8), cloth_shirt: m('#232630'), cloth_pants: m('#2a2d36', 0.78), cloth_boots: m('#231914', 0.4, 0.1), cloth_sole: m('#120d0a', 0.7) },
    () => [top({ neck: 'v', loose: 0.005, hem: 0.955, paint: [wedge(1.17, 1.39, 0.045, 'cloth_shirt'), ...[1.03, 1.09, 1.15].map((y) => rect(0.013, 0.029, y, y + 0.016, 'cloth_trim'))] }),
      skirt({ to: 0.50, width: 0.166, depth: 0.118, material: 'cloth_main', paint: [xBand(-0.004, 0.004, 'cloth_trim', (x, y, z) => z > 0.02)], tris: 1600 }), belt('cloth_trim', 0.982, 0.005), pants({ tris: 1100 }), shoes({ tris: 900 })],
    skirtCover([[0.20, 0.44], [0.55, 0.72]]));

  add(15, 'Футбольная форма', '#2c7be5', { cloth_main: m('#2c7be5', 0.6), cloth_trim: m(WHITE, 0.6), cloth_pants: m(WHITE, 0.65), cloth_socks: m('#2c7be5', 0.75), cloth_boots: m(BLACK, 0.4, 0.1), cloth_sole: m('#d7f23c', 0.5) },
    () => [top({ sleeve: 0.16, neck: 'v', paint: [trimCuffs(0.16), xBand(-0.050, -0.030, 'cloth_trim', front), xBand(0.030, 0.050, 'cloth_trim', front)], tris: 2800 }), pants({ end: 0.60, loose: 0.003, tris: 1500 }),
      socks({ to: 0.43, paint: [yBand(0.390, 0.410, 'cloth_trim')], tris: 1100 }), shoes({ type: 'sneakers', tris: 1100 })], { legs: [[0.20, 0.40], [0.66, 0.72]] });

  // ===== необычные =====
  add(16, 'Рыцарские доспехи', '#b9c0cc', { cloth_main: m('#aeb5c2', 0.34, 0.62), cloth_trim: m(GOLD, 0.32, 0.62), cloth_dark: m('#3b3f49', 0.55, 0.45), cloth_pants: m('#8b929f', 0.4, 0.6), cloth_boots: m('#9aa1ae', 0.35, 0.62), cloth_sole: m('#2b2e35', 0.6, 0.3) },
    () => [top({ loose: 0.005, paint: [sleeveBand(0.20, 0.29, 'cloth_dark'), sleeveBand(0.36, 0.378, 'cloth_trim'), yBand(0.985, 1.075, 'cloth_dark', torsoOnly), xBand(-0.006, 0.006, 'cloth_trim', (x, y, z) => front(x, y, z) && y > 1.09), yBand(1.255, 1.270, 'cloth_trim', front)], tris: 2800 }),
      pauldrons('cloth_main', 1.08), neckRing('cloth_trim', 0.066, 0.010), belt('cloth_trim', 0.985, 0.005),
      pants({ paint: [yBand(0.445, 0.515, 'cloth_dark')], tris: 1500 }), shoes({ height: 0.36, paint: [yBand(0.335, 0.36, 'cloth_trim')], tris: 900 })]);

  add(17, 'Скафандр', '#e9ebf0', { cloth_main: m('#e9ebf0', 0.62), cloth_trim: m('#ef7a2d', 0.55), cloth_dark: m('#59606f', 0.55, 0.3), cloth_light: m('#53d9ff', 0.3, 0, 0.9), cloth_pants: m('#e1e4ea', 0.65), cloth_boots: m('#d5d9e2', 0.55, 0.1), cloth_sole: m('#3a3f4b', 0.8) },
    () => [top({ loose: 0.010, paint: [sleeveBand(0.175, 0.200, 'cloth_trim'), trimCuffs(0.475, 'cloth_dark', 0.045), rect(-0.055, 0.055, 1.10, 1.185, 'cloth_dark'), rect(0.008, 0.040, 1.142, 1.166, 'cloth_light'), rect(-0.040, -0.008, 1.118, 1.136, 'cloth_trim')], tris: 2700 }),
      neckRing('cloth_dark', 0.074, 0.016), backpack('cloth_dark'), belt('cloth_trim', 0.975, 0.010),
      pants({ loose: 0.012, paint: [yBand(0.45, 0.49, 'cloth_trim')], tris: 1700 }), shoes({ height: 0.23, tris: 900 })]);

  add(18, 'Супергерой', '#d62839', { cloth_main: m('#1f4fbf', 0.45, 0.15), cloth_cape: m('#d62839', 0.65), cloth_trim: m('#ffd23f', 0.35, 0.4), cloth_pants: m('#1f4fbf', 0.45, 0.15), cloth_boots: m('#d62839', 0.45, 0.1), cloth_sole: m('#7d1520', 0.7) },
    () => [top({ paint: [diamond(0, 1.225, 0.060, 0.050, 'cloth_trim'), trimCuffs(0.475, 'cloth_cape', 0.075)], tris: 2800 }),
      cape('cloth_cape'), belt('cloth_trim', 0.972, 0.001), pants({ paint: [yBand(0.80, 0.955, 'cloth_cape')], tris: 1600 }), shoes({ height: 0.34, tris: 900 })]);

  add(19, 'Киберпанк', '#ff2bd6', { cloth_main: m('#1a1626', 0.42, 0.35), cloth_neon: m('#ff2bd6', 0.4, 0, 1.0), cloth_cyan: m('#19e6ff', 0.4, 0, 1.0), cloth_pants: m('#12121b', 0.5, 0.25), cloth_boots: m('#23222f', 0.4, 0.4), cloth_sole: m('#19e6ff', 0.4, 0, 0.8) },
    () => [top({ neck: 'turtle', loose: 0.003, paint: [band((x, y) => y - 0.75 * x, 1.145, 1.158, 'cloth_neon', front), band((x, y) => y + 0.75 * x, 1.095, 1.104, 'cloth_cyan', front), sleeveBand(0.30, 0.312, 'cloth_neon'), sleeveBand(0.40, 0.409, 'cloth_cyan'), trimHem(0.93, 'cloth_neon', 0.010)], tris: 3200 }),
      pauldrons('cloth_boots', 0.92), pants({ wide: 0.012, paint: [yBand(0.40, 0.412, 'cloth_cyan'), band((x) => Math.abs(x), 0.128, 0.139, 'cloth_neon', (x, y) => y < 0.86)], tris: 1900 }), shoes({ height: 0.24, tris: 1000 })]);

  add(20, 'Мантия волшебника', '#4b2f83', { cloth_main: m('#3d2670', 0.85), cloth_trim: m(GOLD, 0.35, 0.55, 0.12), cloth_inner: m('#7b55c2', 0.8), cloth_boots: m('#2a1b12', 0.7), cloth_sole: m('#150d08', 0.8) },
    () => [top({ neck: 'v', loose: 0.008, hem: 0.955, paint: [wedge(1.12, 1.39, 0.052, 'cloth_inner'), trimCuffs(0.475, 'cloth_trim', 0.030)] }),
      skirt({ to: 0.07, width: 0.200, depth: 0.140, folds: 10, material: 'cloth_main', paint: [yBand(0.095, 0.130, 'cloth_trim'), yBand(0.150, 0.160, 'cloth_trim'), xBand(-0.016, 0.016, 'cloth_inner', (x, y, z) => z > 0.02)], tris: 2700 }),
      neckRing('cloth_trim', 0.075, 0.007), belt('cloth_trim', 0.985, 0.008), shoes({ type: 'sneakers', tris: 700 })], skirtCover([[0.20, 0.44], [0.52, 0.72]]));

  const bones = [
    ...[1.115, 1.150, 1.185, 1.220, 1.255].map((y) => band((x, py) => py + 0.9 * x * x * 6, y, y + 0.016, 'cloth_bone', (x, py, z) => front(x, py, z) && Math.abs(x) > 0.010 && Math.abs(x) < 0.085)),
    xBand(-0.007, 0.007, 'cloth_bone', (x, y, z) => front(x, y, z) && y < 1.30),
    sleeveBand(0.06, 0.225, 'cloth_bone_arm'), sleeveBand(0.285, 0.445, 'cloth_bone_arm'),
  ];
  /** Кости рук и ног видны только спереди. */
  const frontOnly = (list, name) => list.map((p) => ({ ...p, test: (x, y, z) => { const r = p.test(x, y, z); return r === name ? (z > 0.008 ? 'cloth_bone' : null) : r; } }));
  add(21, 'Костюм скелета', '#d9d6c8', { cloth_main: m('#101015', 0.85), cloth_bone: m('#e8e5d6', 0.6, 0, 0.22), cloth_pants: m('#101015', 0.85), cloth_boots: m('#101015', 0.7), cloth_sole: m('#e8e5d6', 0.6, 0, 0.2) },
    () => [top({ paint: frontOnly(bones, 'cloth_bone_arm'), tris: 3000 }),
      pants({ paint: [band((x) => Math.abs(x), 0.078, 0.100, 'cloth_bone', (x, y, z) => z > 0.008 && ((y > 0.52 && y < 0.80) || (y > 0.16 && y < 0.43))), yBand(0.455, 0.495, 'cloth_bone', (x, y, z) => z > 0.02 && Math.abs(Math.abs(x) - 0.089) < 0.024), yBand(0.895, 0.935, 'cloth_bone', (x, y, z) => z > 0.02 && Math.abs(x) < 0.085)], tris: 2100 }), shoes()]);

  add(22, 'Галактическое платье', '#5a46d6', { cloth_main: m('#171447', 0.34, 0.3, 0.10), cloth_mid: m('#47259a', 0.34, 0.3, 0.22), cloth_low: m('#a13bb8', 0.34, 0.3, 0.35), cloth_star: m('#dff6ff', 0.3, 0, 1.1), cloth_boots: m('#171447', 0.3, 0.3) },
    () => {
      const swirl = (x, y, z) => y + 0.030 * Math.sin(Math.atan2(x, z) * 3);
      return [top({ sleeve: 0.03, neck: 'scoop', hem: 0.955, paint: [yBand(0.975, 0.992, 'cloth_star', torsoOnly)] }),
        skirt({ to: 0.10, width: 0.215, depth: 0.150, folds: 14, material: 'cloth_main', paint: [band(swirl, -1, 0.34, 'cloth_low'), band(swirl, 0.34, 0.62, 'cloth_mid'), band(swirl, 0.470, 0.478, 'cloth_star')], tris: 2600 }),
        pauldrons('cloth_mid', 0.72), shoes({ type: 'flats' })];
    }, skirtCover([[0.20, 0.44], [0.52, 0.72]]));

  return out;
}
