/**
 * Экспорт GLB в Node: полифил FileReader для GLTFExporter и функция save().
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); this.onload?.(); });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,` + Buffer.from(b).toString('base64');
      this.onloadend?.(); this.onload?.();
    });
  }
};

export const MODELS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../public/models');

export async function toGLB(obj) {
  const scene = new THREE.Scene();
  scene.add(obj);
  return Buffer.from(await new GLTFExporter().parseAsync(scene, { binary: true }));
}

export async function save(rel, obj) {
  const glb = await toGLB(obj);
  const out = resolve(MODELS_ROOT, rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, glb);
  return glb.byteLength;
}
