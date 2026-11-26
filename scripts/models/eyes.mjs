/**
 * Глаза eyes_01 (синие) и eyes_02 (янтарные, щелевой зрачок).
 * Узлы eye_L / eye_R — пивот в центре глазного яблока. Веки и ресницы лежат внутри узла,
 * поэтому моргание (масштаб по Y) закрывает глаз, а вращение даёт взгляд.
 * Материал 'skin' у век перекрашивается выбором цвета кожи.
 */
import { THREE, mat, mesh, group, sphere, sweep, grid, finish, clamp, SKIN } from '../lib/kit.mjs';
import { EYE } from './head.mjs';

const R = EYE.R;
const RL = R + 0.0016;               // радиус внешней поверхности век
const DEG = Math.PI / 180;
const AZ_OPEN = 64 * DEG;            // полуширина открытого глаза по азимуту

/** Край века (возвышение, рад) для азимута; s>0 — внешний угол. */
const edgeUpper = (az, sg) => { const s = clamp((az * sg) / AZ_OPEN, -1, 1); return (29 * (1 - s * s) - 4 + 5 * s) * DEG; };
const edgeLower = (az, sg) => { const s = clamp((az * sg) / AZ_OPEN, -1, 1); return (-22 * (1 - s * s) - 4 + 5 * s) * DEG; };

const onBall = (r, az, el) => [r * Math.cos(el) * Math.sin(az), r * Math.sin(el), r * Math.cos(el) * Math.cos(az)];

/** Шапочка на шаре вокруг оси +Z; форма зрачка/радужки задаётся масштабом. */
function cap(theta, sx, sy, radius, domeH = 0) {
  const g = grid(14, 3, (u, v) => {
    const az = u * Math.PI * 2, pol = v * theta;
    let dx = Math.sin(pol) * Math.cos(az) * sx, dy = Math.sin(pol) * Math.sin(az) * sy, dz = Math.cos(pol);
    const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    const dome = domeH * Math.max(0, 1 - (pol / theta) ** 2);
    const r = radius + dome;
    return [dx * r, dy * r, dz * r];
  });
  return finish(g, { center: [0, 0, 0] });
}

function lid(upper, sg) {
  const NA = 14, NE = 3;
  const g = grid(NA, NE, (u, v) => {
    const az = (u * 2 - 1) * (Math.PI / 2) * 0.98;
    const e0 = upper ? edgeUpper(az, sg) : edgeLower(az, sg);
    const e1 = upper ? 82 * DEG : -82 * DEG;
    return onBall(RL, az, e0 + (e1 - e0) * v);
  });
  return finish(g, { center: [0, 0, 0] });
}

/** Тонкая кромка века (кожа) и ресничная линия. */
function rim(upper, sg) {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const az = (-AZ_OPEN + (2 * AZ_OPEN * i) / 10);
    const e = upper ? edgeUpper(az, sg) : edgeLower(az, sg);
    pts.push(onBall(RL + 0.0004, az, e));
  }
  return sweep({
    pts, radial: 5, steps: 12, up: [0, 0, 1],
    prof: [[0, 0.0005, 0.0010], [0.5, 0.0009, 0.0012], [1, 0.0005, 0.0010]],
  });
}
function lash(sg) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const az = sg * (-AZ_OPEN * 0.95 + (2 * AZ_OPEN * 0.95 * i) / 8); // от внутреннего угла к внешнему
    pts.push(onBall(RL + 0.0008, az, edgeUpper(az, sg) + 0.045));
  }
  // «хвостик» ресниц на внешнем углу
  const last = pts[pts.length - 1];
  pts.push([last[0] + sg * 0.0055, last[1] + 0.0030, last[2] - 0.0006]);
  pts.push([last[0] + sg * 0.0095, last[1] + 0.0062, last[2] - 0.0016]);
  return sweep({
    pts, radial: 5, steps: 14, up: [0, 0, 1],
    prof: [[0, 0.0005, 0.0009], [0.55, 0.0009, 0.0013], [0.8, 0.0010, 0.0013], [1, 0.0002, 0.0004]],
  });
}

function oneEye(side, cfg) {
  const sg = side === 'L' ? 1 : -1;
  const g = group(`eye_${side}`, [sg * EYE.x, EYE.y, EYE.z]);
  const skin = SKIN();
  const lashM = mat('lash', cfg.lash, { roughness: 0.6 });

  g.add(mesh('sclera', new THREE.SphereGeometry(R, 18, 12), mat('sclera', cfg.sclera, { roughness: 0.22 })));

  // радужка слоями (limbus → iris → inner → pupil) с лёгким куполом роговицы
  const ir = cfg.irisR;
  const th = (r) => Math.asin(r / R);
  g.add(mesh('limbus', cap(th(ir * 1.05), 1, 1, R + 0.00010, 0.0010), mat('limbus', cfg.limbus, { roughness: 0.3 })));
  g.add(mesh('iris', cap(th(ir), 1, 1, R + 0.00024, 0.0011), mat('iris', cfg.iris, { roughness: 0.2, emissive: cfg.emissive, emissiveIntensity: 0.8 })));
  g.add(mesh('iris_inner', cap(th(ir * 0.56), 1, 1, R + 0.00038, 0.0012), mat('iris_inner', cfg.inner, { roughness: 0.2, emissive: cfg.emissive, emissiveIntensity: 0.9 })));
  const pr = ir * 0.40;
  g.add(mesh('pupil', cap(th(pr * (cfg.slit ? 1.5 : 1)), cfg.slit ? 0.30 : 1, cfg.slit ? 1.35 : 1, R + 0.00052, 0.0013), mat('pupil', cfg.pupil, { roughness: 0.15 })));
  // блики
  const glint = mat('glint', '#ffffff', { emissive: '#ffffff', emissiveIntensity: 1, roughness: 0.1 });
  g.add(mesh('glint', new THREE.SphereGeometry(0.0028, 8, 6), glint, { p: [sg * -0.0048, 0.0040, R + 0.0012], s: [1, 1, 0.4] }));
  g.add(mesh('glint_small', new THREE.SphereGeometry(0.0016, 6, 4), glint, { p: [sg * 0.0050, -0.0040, R + 0.0012], s: [1, 1, 0.4] }));

  // веки, кромки, ресницы
  g.add(mesh('lid_upper', lid(true, sg), skin));
  g.add(mesh('lid_lower', lid(false, sg), skin));
  g.add(mesh('rim_upper', rim(true, sg), skin));
  g.add(mesh('rim_lower', rim(false, sg), skin));
  g.add(mesh('lashes', lash(sg), lashM));
  return g;
}

export function buildEyes(variant) {
  const root = group('eyes');
  const cfg = variant === 1
    ? { sclera: '#f4f6fb', limbus: '#17304f', iris: '#4a7fc9', inner: '#8fb9f0', pupil: '#0a0d14', emissive: '#0b1f3d', slit: false, irisR: 0.0138, lash: '#171a22' }
    : { sclera: '#0c0e14', limbus: '#7a3d00', iris: '#ffb347', inner: '#ffe08a', pupil: '#2a1200', emissive: '#ff9a1f', slit: true, irisR: 0.0148, lash: '#171a22' };
  root.add(oneEye('L', cfg));
  root.add(oneEye('R', cfg));
  return root;
}
