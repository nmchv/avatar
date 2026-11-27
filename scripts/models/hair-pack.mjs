/** Сборка причёски из пака: максимум два меша — основной и светящийся; цвета — в вершинах. */
import { THREE, group, mesh } from '../lib/kit.mjs';
import { bake } from '../lib/hairkit.mjs';

export function buildPackHair(design) {
  const { hair = [], glow = [], finish = {} } = design.build();
  const root = group('hair');
  const material = (name, extra) => {
    const m = new THREE.MeshStandardMaterial({ name, color: '#ffffff', vertexColors: true, roughness: finish.roughness ?? 0.48, metalness: finish.metalness ?? 0.05, side: THREE.DoubleSide });
    Object.assign(m, extra);
    return m;
  };
  if (hair.length) root.add(mesh('hair', bake(hair), material('hair', {})));
  if (glow.length) {
    // свечение берёт средний цвет светящихся вершин: glTF не умеет умножать emissive на цвет вершин
    const geo = bake(glow);
    const groups = splitByTone(geo);
    groups.forEach(({ geometry, tone }, i) => root.add(mesh(`hair_glow_${i}`, geometry,
      material('hair_glow', { color: new THREE.Color(0.42, 0.42, 0.42), emissive: tone, emissiveIntensity: (finish.glow ?? 0.9) * 0.72 }))));
  }
  return root;
}

/** Делит светящуюся геометрию по тону и яркости, чтобы у каждой группы было своё свечение. */
function splitByTone(geo) {
  const color = geo.attributes.color, index = geo.index.array, buckets = new Map();
  const hsl = {};
  for (let i = 0; i < index.length; i += 3) {
    const c = new THREE.Color(0, 0, 0);
    for (let k = 0; k < 3; k++) { c.r += color.getX(index[i + k]) / 3; c.g += color.getY(index[i + k]) / 3; c.b += color.getZ(index[i + k]) / 3; }
    c.getHSL(hsl);
    const key = `${Math.floor(((hsl.h + 1 / 24) % 1) * 12)}:${hsl.l > 0.55 ? 1 : 0}`;
    const b = buckets.get(key) ?? { tris: [], sum: new THREE.Color(0, 0, 0), n: 0 };
    b.tris.push(index[i], index[i + 1], index[i + 2]); b.sum.add(c); b.n++; buckets.set(key, b);
  }
  return [...buckets.values()].map((b) => {
    const map = new Map(), order = [], idx = b.tris.map((v) => { if (!map.has(v)) { map.set(v, order.length); order.push(v); } return map.get(v); });
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
      const a = geo.attributes[name], arr = new a.array.constructor(order.length * a.itemSize);
      order.forEach((v, j) => { for (let k = 0; k < a.itemSize; k++) arr[j * a.itemSize + k] = a.array[v * a.itemSize + k]; });
      geometry.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
    }
    geometry.setIndex(idx);
    return { geometry, tone: b.sum.multiplyScalar(1 / b.n) };
  });
}
