import { shouldRender3D, getRenderMode, setRenderMode, type RenderMode } from '../engine/capabilities';
import { loadConfig, saveConfig, clearConfig, normalizeConfig, DEFAULT_CONFIG, type AvatarConfig } from '../config/avatar-defaults';
import type { AvatarRenderer, RendererOptions } from '../engine/AvatarRenderer';
import type { AnimationName } from '../engine/AvatarAnimations';

export interface ViewerOptions extends RendererOptions {
  config?: Partial<AvatarConfig>;
  assetsBase?: string;
  fallbackImage?: string;
  onChange?: (config: AvatarConfig) => void;
  onError?: (error: Error) => void;
  onLoading?: (loading: boolean) => void;
}

export interface ViewerHandle {
  readonly renderer: AvatarRenderer | null;
  getConfig(): AvatarConfig;
  setPart<K extends keyof AvatarConfig>(key: K, value: AvatarConfig[K]): Promise<void>;
  setConfig(c: Partial<AvatarConfig>): Promise<void>;
  reset(): Promise<void>;
  save(): boolean;
  play(a: AnimationName): void;
  setRenderMode(m: RenderMode): Promise<void>;
  destroy(): void;
}

/** Большая область просмотра: 3D (или статичная картинка) + управление конфигурацией. */
export async function createAvatarViewer(container: HTMLElement, opts: ViewerOptions = {}): Promise<ViewerHandle> {
  const assetsBase = (opts.assetsBase ?? '/').replace(/\/?$/, '/');
  const fallback = opts.fallbackImage ?? assetsBase + 'avatar-poster.png';
  let config = normalizeConfig(opts.config ?? loadConfig());
  let renderer: AvatarRenderer | null = null;
  let destroyed = false;

  const showStatic = () => {
    renderer?.dispose(); renderer = null;
    container.querySelector('.avatar-canvas')?.remove();
    if (!container.querySelector('img.avatar-static')) {
      const img = new Image(); img.className = 'avatar-static'; img.src = fallback; img.alt = 'Аватар nmchv (статичное изображение)';
      img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block';
      container.appendChild(img);
    }
  };

  async function start3D() {
    container.querySelector('img.avatar-static')?.remove();
    opts.onLoading?.(true);
    try {
      const { AvatarRenderer } = await import('../engine/AvatarRenderer');
      if (destroyed) return;
      const r = new AvatarRenderer(container, { modelsBase: opts.modelsBase ?? assetsBase + 'models/', controls: 'full', camera: 'full', autoRotate: true, followPointer: false, ...opts });
      renderer = r;
      r.on('error', (e) => opts.onError?.(e));
      await r.init(config);
    } catch (e) {
      opts.onError?.(e as Error);
      showStatic();
    } finally { opts.onLoading?.(false); }
  }

  if (shouldRender3D()) await start3D(); else showStatic();

  const emit = () => opts.onChange?.({ ...config });
  return {
    get renderer() { return renderer; },
    getConfig: () => ({ ...config }),
    async setPart(key, value) { config = normalizeConfig({ ...config, [key]: value }); await renderer?.setConfig(config); emit(); },
    async setConfig(c) { config = normalizeConfig({ ...config, ...c }); await renderer?.setConfig(config); emit(); },
    async reset() { clearConfig(); config = { ...DEFAULT_CONFIG }; await renderer?.setConfig(config); emit(); },
    save: () => saveConfig(config),
    play: (a) => renderer?.play(a),
    async setRenderMode(m) {
      setRenderMode(m);
      if (shouldRender3D(m)) { if (!renderer) await start3D(); } else showStatic();
    },
    destroy() { destroyed = true; renderer?.dispose(); renderer = null; },
  };
}
export { getRenderMode };
