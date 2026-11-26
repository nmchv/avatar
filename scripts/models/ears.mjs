/**
 * Уши ears_01 (обычные) и ears_02 (острые, со светящейся серьгой).
 * Узлы ear_L / ear_R — в координатах HeadCenter. Ухо лепится из контура (завиток, мочка)
 * и профиля сечения (ладьевидная ямка в центре, валик по краю), а не из сферы.
 */
import { THREE, mat, mesh, group, grid, finish, mirrorX, SKIN, blob } from '../lib/kit.mjs';

// контур уха в локальных координатах: x — назад, y — вверх (центр уха в 0,0)
const OUTLINE = {
  1: [[0.002, 0.029], [0.010, 0.025], [0.016, 0.011], [0.015, -0.008], [0.010, -0.022], [0.003, -0.031], [-0.004, -0.030], [-0.008, -0.022], [-0.011, -0.006], [-0.009, 0.010], [-0.005, 0.022]],
  2: [[-0.006, 0.024], [-0.003, 0.044], [0.003, 0.064], [0.008, 0.079], [0.0125, 0.066], [0.0155, 0.040], [0.0165, 0.016], [0.015, -0.006], [0.0105, -0.020], [0.003, -0.027], [-0.003, -0.026], [-0.008, -0.018], [-0.011, -0.004], [-0.0105, 0.012]],
};
// профиль сечения (ρ — от центра к краю, z — наружу)
const SECTION = [[0, 0.0034], [0.2, 0.0016], [0.48, 0.0036], [0.76, 0.0068], [0.93, 0.0082], [1.0, 0.0052], [0.96, 0.0014], [0.85, -0.0014], [0.5, -0.0026], [0, -0.0030]];

function earGeometry(variant) {
  const outline = new THREE.CatmullRomCurve3(OUTLINE[variant].map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  const section = new THREE.CatmullRomCurve3(SECTION.map(([r, z]) => new THREE.Vector3(r, z, 0)), false, 'centripetal');
  const g = grid(28, 16, (u, v) => {
    const o = outline.getPoint(u % 1);
    const sct = section.getPoint(v);
    return [o.x * sct.x, o.y * sct.x, sct.y];
  });
  return finish(g, { closed: true });
}

export function buildEars(variant) {
  const root = group('ears');
  const skin = SKIN();
  const base = earGeometry(variant);
  const tilt = variant === 2 ? 0.20 : 0.14;     // верх уха чуть назад
  for (const sg of [1, -1]) {
    const n = sg > 0 ? 'L' : 'R';
    let geo = base.clone();
    if (sg < 0) geo = mirrorX(geo);
    geo.rotateZ(-sg * tilt);
    const e = group(`ear_${n}`, [sg * 0.1128, 0.003, -0.004]);
    e.rotation.y = sg * (Math.PI / 2 - 0.20);   // чуть развернуто наружу
    e.add(mesh('ear', geo, skin));
    if (variant === 2) {
      const accent = mat('accent', '#5b8def', { emissive: '#5b8def', emissiveIntensity: 1.3, metalness: 0.4, roughness: 0.3 });
      // серьга в мочке
      e.add(mesh('ear_stud', blob(10, 8, (x, y, z) => [x * 0.0042, y * 0.0042, z * 0.0042]), accent, { p: [sg * -0.0005 + (sg > 0 ? 0.0 : 0.0), -0.0225, 0.0062] }));
    }
    root.add(e);
  }
  return root;
}
