/** Лёгкие проверки возможностей устройства — не тянут Three.js в основной бандл. */

export function supportsWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export const isTouchDevice = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

type NavExt = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

/** Пользователь включил экономию трафика. */
export function saveDataEnabled(): boolean {
  return !!(navigator as NavExt).connection?.saveData;
}

/** Слабое устройство: мало памяти/ядер или экономия трафика → облегчённый рендер. */
export function prefersLowPower(): boolean {
  const nav = navigator as NavExt;
  if (nav.connection?.saveData) return true;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return true;
  return (navigator.hardwareConcurrency ?? 8) <= 2;
}

export type RenderMode = 'auto' | '3d' | 'static';
const RENDER_KEY = 'nmchv.avatar.render';

export function getRenderMode(): RenderMode {
  try { const v = localStorage.getItem(RENDER_KEY); if (v === '3d' || v === 'static' || v === 'auto') return v; } catch { /* ignore */ }
  return 'auto';
}
export function setRenderMode(m: RenderMode): void {
  try { localStorage.setItem(RENDER_KEY, m); } catch { /* ignore */ }
}

/** Нужно ли рисовать 3D (иначе показываем статичное изображение). */
export function shouldRender3D(mode: RenderMode = getRenderMode()): boolean {
  if (mode === 'static') return false;
  if (!supportsWebGL()) return false;
  if (mode === 'auto' && saveDataEnabled()) return false;
  return true;
}
