/**
 * Глаза eyes_01 (неоново-голубые) и eyes_02 (янтарные, щелевой зрачок, тёмный белок).
 * Узлы eye_L / eye_R — пивот в центре глазного яблока, вращение даёт взгляд.
 * Веки и ресницы принадлежат базовой голове (lid_L / lid_R), поэтому глаза можно менять свободно.
 * Все слои лежат почти на сфере (выступ ≤ 2 % радиуса), чтобы веко проходило над ними.
 */
import { THREE, mat, mesh, group, grid, finish, clamp } from '../lib/kit.mjs';
import { EYE } from './head.mjs';

const R = EYE.R;

/** Участок сферы: кольцо r0..r1 (в долях радиуса радужки) вокруг оси +Z, с масштабом по X/Y и сдвигом. */
function patch(r0, r1, ir, lift, { sx = 1, sy = 1, at = [0, 0], nu = 28, nv = 2 } = {}) {
  const g = grid(nu, nv, (u, v) => {
    const az = u * Math.PI * 2, rr = (r0 + (r1 - r0) * v) * ir;
    const x = at[0] + rr * sx * Math.cos(az), y = at[1] + rr * sy * Math.sin(az);
    const r = R * (1 + lift);
    return [x, y, Math.sqrt(Math.max(0, r * r - x * x - y * y))];
  });
  return finish(g, { center: [0, 0, 0] });
}

/** Градиент радужки: тёмный верх (тень века), светящийся низ и тонкие радиальные волокна. */
function paintIris(geo, ir, cfg) {
  const p = geo.attributes.position, colors = [];
  const dark = new THREE.Color(cfg.limbus), base = new THREE.Color(cfg.iris), light = new THREE.Color(cfg.inner);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / ir, y = p.getY(i) / ir;
    const r = Math.hypot(x, y), az = Math.atan2(y, x);
    const c = base.clone()
      .lerp(light, clamp((-y - 0.05) * 1.25) * clamp((1.0 - r) * 3.2))
      .lerp(dark, clamp((y + 0.15) * 1.15))
      .lerp(dark, clamp((r - 0.78) * 4.5));
    c.multiplyScalar(1 + 0.16 * Math.sin(az * 12 + r * 3) * clamp((r - 0.3) * 4));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}

function oneEye(side, cfg) {
  const sg = side === 'L' ? 1 : -1;
  const g = group(`eye_${side}`, [sg * EYE.x, EYE.y, EYE.z]);
  const ir = cfg.irisR;
  const layer = (name, color, geo, o = {}) => g.add(mesh(name, geo, mat(name, color, { roughness: 0.12, ...o })));

  g.add(mesh('sclera', new THREE.SphereGeometry(R, 24, 16), mat('sclera', cfg.sclera, { roughness: 0.18 })));
  layer('limbus', cfg.limbus, patch(0, 1.09, ir, 0.0030, { nv: 4 }));
  const iris = patch(0.30, 0.97, ir, 0.0060, { nu: 48, nv: 6 });
  paintIris(iris, ir, cfg);
  const irisM = mat(`iris_paint_${cfg.iris}`, '#ffffff', { roughness: 0.12, emissive: cfg.emissive, emissiveIntensity: 0.55 });
  irisM.name = 'iris'; irisM.vertexColors = true;
  g.add(mesh('iris', iris, irisM));
  // тонкое светящееся кольцо — «киберлинза»
  layer('iris_ring', cfg.ring, patch(0.755, 0.79, ir, 0.0095, { nv: 1 }), { emissive: cfg.ring, emissiveIntensity: 0.9 });
  layer('pupil', cfg.pupil, patch(0, cfg.slit ? 0.62 : 0.40, ir, 0.0110, { sx: cfg.slit ? 0.28 : 1, sy: cfg.slit ? 1.25 : 1 }));
  // блики: крупный сверху и маленький снизу, с одной стороны у обоих глаз
  const white = { emissive: '#ffffff', emissiveIntensity: 1 };
  layer('glint', '#ffffff', patch(0, 0.21, ir, 0.0150, { sy: 0.85, at: [-0.40 * ir, 0.40 * ir], nu: 16, nv: 2 }), white);
  layer('glint_small', '#ffffff', patch(0, 0.09, ir, 0.0150, { at: [0.42 * ir, -0.36 * ir], nu: 12, nv: 1 }), white);
  return g;
}

export function buildEyes(variant) {
  const root = group('eyes');
  const cfg = variant === 1
    ? { sclera: '#e9edf6', limbus: '#0b1b3a', iris: '#2f78e0', inner: '#7fd4ff', ring: '#a8f0ff', pupil: '#05070d', emissive: '#0d3068', slit: false, irisR: 0.0192 }
    : { sclera: '#0c0e14', limbus: '#5a2c00', iris: '#f59a1f', inner: '#ffe08a', ring: '#ffd35c', pupil: '#1c0c00', emissive: '#c86a08', slit: true, irisR: 0.0198 };
  root.add(oneEye('L', cfg));
  root.add(oneEye('R', cfg));
  return root;
}
