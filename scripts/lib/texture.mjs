/** Мини-инструменты текстур без внешних зависимостей: растеризация «пиксельным шейдером», PNG, GLB. */
import { deflateSync } from 'node:zlib';

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
/** RGB/RGBA 8 бит → PNG (построчный фильтр Sub/Up/Paeth по минимуму суммы). */
export function png(w, h, data, channels = 3) {
  const stride = w * channels, rows = [];
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < h; y++) {
    let best = null, score = Infinity;
    for (const f of [1, 2, 4]) {
      const row = Buffer.alloc(stride + 1); row[0] = f;
      let s = 0;
      for (let i = 0; i < stride; i++) {
        const p = y * stride + i;
        const a = i >= channels ? data[p - channels] : 0, b = y ? data[p - stride] : 0, c = y && i >= channels ? data[p - stride - channels] : 0;
        const v = (data[p] - (f === 1 ? a : f === 2 ? b : paeth(a, b, c))) & 255;
        row[i + 1] = v; s += v < 128 ? v : 256 - v;
      }
      if (s < score) { score = s; best = row; }
    }
    rows.push(best);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = channels === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** shader(x, y) → число каналов ≥ n; координаты — квадрат [-half, half], y вверх; ss — сглаживание. */
export function raster(size, half, n, shader, ss = 2) {
  const out = Array.from({ length: n }, () => new Float32Array(size * size * 3));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const acc = Array.from({ length: n }, () => [0, 0, 0]);
    for (let b = 0; b < ss; b++) for (let a = 0; a < ss; a++) {
      const x = (((i + (a + 0.5) / ss) / size) * 2 - 1) * half;
      const y = (1 - ((j + (b + 0.5) / ss) / size) * 2) * half;
      const layers = shader(x, y);
      for (let l = 0; l < n; l++) for (let k = 0; k < 3; k++) acc[l][k] += Math.min(1, Math.max(0, layers[l][k]));
    }
    for (let l = 0; l < n; l++) for (let k = 0; k < 3; k++) out[l][(j * size + i) * 3 + k] = acc[l][k] / (ss * ss);
  }
  return out.map((f) => Uint8Array.from(f, (v) => Math.round(v * 255)));
}

/**
 * Запись GLB: список узлов { name, translation, positions, normals, uvs, indices, material }.
 * material: { name, color: PNG, emissive: PNG, roughness }.
 */
export function texturedGLB(rootName, nodes) {
  const json = {
    asset: { version: '2.0', generator: 'nmchv eye painter' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: rootName, children: [] }], meshes: [], materials: [], textures: [], images: [],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }], accessors: [], bufferViews: [], buffers: [],
  };
  const parts = []; let offset = 0;
  const view = (buf, target) => {
    const pad = (4 - (buf.length % 4)) % 4;
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, ...(target ? { target } : {}) });
    parts.push(buf, Buffer.alloc(pad)); offset += buf.length + pad;
    return json.bufferViews.length - 1;
  };
  const shared = new Map();
  const accessor = (arr, type, componentType, target, bounds) => {
    if (shared.has(arr)) return shared.get(arr);
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type];
    const a = { bufferView: view(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), target), componentType, count: arr.length / width, type };
    if (bounds) {
      a.min = [0, 1, 2].map((k) => arr.reduce((m, v, i) => (i % 3 === k ? Math.min(m, v) : m), Infinity));
      a.max = [0, 1, 2].map((k) => arr.reduce((m, v, i) => (i % 3 === k ? Math.max(m, v) : m), -Infinity));
    }
    json.accessors.push(a); shared.set(arr, json.accessors.length - 1);
    return json.accessors.length - 1;
  };
  const images = new Map(), materials = new Map();
  const texture = (buf) => {
    if (!images.has(buf)) {
      json.images.push({ mimeType: 'image/png', bufferView: view(buf) });
      json.textures.push({ sampler: 0, source: json.images.length - 1 });
      images.set(buf, json.textures.length - 1);
    }
    return { index: images.get(buf) };
  };
  for (const n of nodes) {
    if (!materials.has(n.material)) {
      const m = n.material;
      json.materials.push({
        name: m.name, emissiveFactor: [1, 1, 1], emissiveTexture: texture(m.emissive),
        pbrMetallicRoughness: { baseColorTexture: texture(m.color), metallicFactor: 0, roughnessFactor: m.roughness },
      });
      materials.set(m, json.materials.length - 1);
    }
    json.meshes.push({ name: `${n.name}_mesh`, primitives: [{
      attributes: { POSITION: accessor(n.positions, 'VEC3', 5126, 34962, true), NORMAL: accessor(n.normals, 'VEC3', 5126, 34962), TEXCOORD_0: accessor(n.uvs, 'VEC2', 5126, 34962) },
      indices: accessor(n.indices, 'SCALAR', 5123, 34963), material: materials.get(n.material),
    }] });
    json.nodes.push({ name: n.name, translation: n.translation, mesh: json.meshes.length - 1 });
    json.nodes[0].children.push(json.nodes.length - 1);
  }
  const bin = Buffer.concat(parts);
  json.buffers.push({ byteLength: bin.length });
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + text.length + bin.length, 8);
  jh.writeUInt32LE(text.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, text, bh, bin]);
}
