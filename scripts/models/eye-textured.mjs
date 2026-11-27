/** Сборка текстурных глаз: одна сфера на глаз, рисунок проецируется спереди. Контракт тот же: eye_L / eye_R. */
import { THREE } from '../lib/kit.mjs';
import { png, raster, texturedGLB } from '../lib/texture.mjs';
import { EYE } from './head.mjs';

/** Полуширина квадрата текстуры в радиусах глаза. */
const HALF = 0.8;
const SIZE = 512;

function eyeSphere() {
  const g = new THREE.SphereGeometry(EYE.R, 40, 28);
  g.rotateX(Math.PI / 2); // полюс смотрит вперёд: ровные кольца вокруг радужки
  const p = g.attributes.position, uvs = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) / EYE.R, y = p.getY(i) / EYE.R;
    if (p.getZ(i) < 0) { const l = Math.hypot(x, y); [x, y] = l > 1e-3 ? [x / l, y / l] : [1, 1]; } // затылочная сторона = край белка
    uvs[i * 2] = 0.5 + x / (2 * HALF); uvs[i * 2 + 1] = 0.5 - y / (2 * HALF);
  }
  return {
    positions: new Float32Array(p.array), normals: new Float32Array(g.attributes.normal.array),
    uvs, indices: new Uint16Array(g.index.array),
  };
}

export function buildTexturedEyes(design) {
  const sphere = eyeSphere();
  const material = (side) => {
    const [color, glow] = raster(SIZE, HALF, 2, (x, y) => design.paint(x, y, side));
    return { name: design.perSide ? `eye_paint_${side}` : 'eye_paint', color: png(SIZE, SIZE, color), emissive: png(SIZE, SIZE, glow), roughness: 0.16 };
  };
  const shared = design.perSide ? null : material('L');
  const nodes = ['L', 'R'].map((side) => ({
    name: `eye_${side}`, translation: [(side === 'L' ? 1 : -1) * EYE.x, EYE.y, EYE.z], ...sphere, material: shared ?? material(side),
  }));
  return { glb: texturedGLB('eyes', nodes), tris: (sphere.indices.length / 3) * 2 };
}

/** Круглая миниатюра для панели выбора (для асимметричных — половинки обоих глаз). */
export function eyeThumb(design, size = 96) {
  const R = 0.58;
  const data = new Uint8Array(size * size * 4);
  const [color] = raster(size, R, 1, (x, y) => {
    const [c, e] = design.paint(x, y, design.perSide && x < 0 ? 'R' : 'L');
    return [c.map((v, k) => v + e[k] * 0.25)];
  }, 3);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const d = Math.hypot(i + 0.5 - size / 2, j + 0.5 - size / 2), p = j * size + i;
    data.set(color.subarray(p * 3, p * 3 + 3), p * 4);
    data[p * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0, size / 2 - d)));
  }
  return png(size, size, data, 4);
}
