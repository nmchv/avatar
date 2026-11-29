import { AvatarDialog, type DialogOptions } from './AvatarDialog';
import { injectWidgetStyles } from './styles';
import { shouldRender3D, getRenderMode, type RenderMode } from '../engine/capabilities';
import { loadConfig, normalizeConfig, type AvatarConfig } from '../config/avatar-defaults';
import type { AnimationName } from '../engine/AvatarAnimations';
import type { AvatarRenderer } from '../engine/AvatarRenderer';

export type WidgetPosition = 'bottom-right' | 'bottom-left';
export type WidgetSize = 'small' | 'medium' | 'large' | number;

export interface AvatarWidgetOptions {
  /** Угол экрана. По умолчанию bottom-right. */
  position?: WidgetPosition;
  /** false — виджет не фиксируется на экране, а встаёт в поток внутри `mount`. */
  fixed?: boolean;
  /** Куда добавить виджет. По умолчанию document.body. */
  mount?: HTMLElement;
  size?: WidgetSize;
  /** Стартовая анимация. */
  animation?: AnimationName;
  interactive?: boolean;
  /** Конфигурация внешности. Если не задана — берётся сохранённая в LocalStorage (или по умолчанию). */
  config?: Partial<AvatarConfig>;
  /** Ключ LocalStorage для чтения сохранённой конфигурации. */
  storageKey?: string;
  /** Базовый URL каталога с моделями (по умолчанию `${assetsBase}models/`). */
  modelsBase?: string;
  /** Базовый путь статических ресурсов аватара. По умолчанию "/". */
  assetsBase?: string;
  /** Статичная картинка для режима без 3D. */
  fallbackImage?: string;
  /** 'auto' | '3d' | 'static'. По умолчанию — настройка пользователя (LocalStorage). */
  renderMode?: RenderMode;
  /** Диалог, открываемый по нажатию. false — не открывать. */
  dialog?: DialogOptions | false;
  /** Когда запускать загрузку 3D: сразу или в простое браузера (рекомендуется для основного сайта). */
  loading?: 'idle' | 'eager';
  onClick?: (event: MouseEvent | KeyboardEvent) => void;
  onReady?: () => void;
  onError?: (error: Error) => void;
}

export interface AvatarWidgetHandle {
  readonly element: HTMLElement;
  /** Экземпляр рендерера (null, пока 3D не загружен или в статичном режиме). */
  readonly renderer: AvatarRenderer | null;
  readonly dialog: AvatarDialog | null;
  play(animation: AnimationName): void;
  setConfig(config: Partial<AvatarConfig>): Promise<void>;
  getConfig(): AvatarConfig;
  setSize(size: WidgetSize): void;
  setPosition(position: WidgetPosition, fixed?: boolean): void;
  setInteractive(on: boolean): void;
  /** Показать реплику-уведомление рядом с аватаром. */
  say(text: string, durationMs?: number): void;
  /** Показать индикатор уведомления на аватаре; при включении проигрывается анимация «пришло уведомление». */
  setNotification(on: boolean): void;
  openDialog(opts?: DialogOptions): void;
  closeDialog(): void;
  show(): void;
  hide(): void;
  /** Переключение 3D / статичная картинка без перезагрузки страницы. */
  setRenderMode(mode: RenderMode): Promise<void>;
  destroy(): void;
}

const SIZES: Record<'small' | 'medium' | 'large', number> = { small: 96, medium: 144, large: 208 };
/** Размер в CSS: на узких экранах крупные виджеты автоматически уменьшаются (не меньше 96px). */
const px = (s: WidgetSize) => {
  const n = typeof s === 'number' ? s : SIZES[s] ?? SIZES.medium;
  return n <= 96 ? `${n}px` : `max(96px, min(${n}px, 34vw))`;
};

/**
 * Универсальный виджет аватара. Не зависит от Astro или бизнес-логики сайта:
 * достаточно вызвать функцию в браузере. Three.js подгружается отдельным чанком только при необходимости.
 */
export function createAvatarWidget(options: AvatarWidgetOptions = {}): AvatarWidgetHandle {
  if (typeof document === 'undefined') throw new Error('createAvatarWidget нужно вызывать в браузере');
  injectWidgetStyles();

  const o = { position: 'bottom-right' as WidgetPosition, fixed: true, size: 'medium' as WidgetSize, animation: 'idle' as AnimationName, interactive: true, assetsBase: '/', loading: 'idle' as const, ...options };
  const assetsBase = o.assetsBase.replace(/\/?$/, '/');
  const modelsBase = o.modelsBase ?? assetsBase + 'models/';
  const fallback = o.fallbackImage ?? assetsBase + 'avatar-poster-bust.png';
  let config = normalizeConfig(o.config ?? loadConfig(o.storageKey));
  let renderer: AvatarRenderer | null = null;
  let destroyed = false;
  let mode: RenderMode = o.renderMode ?? getRenderMode();
  let bubbleTimer = 0;
  let animation: AnimationName = o.animation;

  // ---- DOM ----
  const el = document.createElement('div');
  el.className = 'nmchv-avatar-widget';
  el.dataset.position = o.position;
  el.dataset.fixed = String(o.fixed);
  el.dataset.interactive = String(o.interactive);
  el.style.setProperty('--nav-size', px(o.size));
  el.innerHTML = `
    <div class="nmchv-avatar-widget__bubble" role="status" aria-live="polite"></div>
    <div class="nmchv-avatar-widget__body" role="button" tabindex="0" aria-label="Аватар nmchv">
      <div class="nmchv-avatar-widget__stage"></div>
      <div class="nmchv-avatar-widget__loader"></div>
      <span class="nmchv-avatar-widget__dot"></span>
    </div>`;
  const body = el.querySelector<HTMLElement>('.nmchv-avatar-widget__body')!;
  const stage = el.querySelector<HTMLElement>('.nmchv-avatar-widget__stage')!;
  const bubble = el.querySelector<HTMLElement>('.nmchv-avatar-widget__bubble')!;
  (o.mount ?? document.body).appendChild(el);

  const dialog = o.dialog === false ? null : new AvatarDialog(el, o.dialog ?? {
    title: 'Привет! Я аватар nmchv',
    content: 'Это демонстрационное окно. Здесь появятся уведомления, подсказки и действия экосистемы.',
    actions: [{ label: 'Понятно', primary: true }],
  });

  // ---- режимы отображения ----
  function showStatic(): void {
    renderer?.dispose(); renderer = null;
    stage.replaceChildren();
    const img = new Image();
    img.src = fallback; img.alt = 'Аватар nmchv'; img.decoding = 'async'; img.draggable = false;
    stage.appendChild(img);
    el.dataset.ready = 'true';
  }

  async function start3D(): Promise<void> {
    if (destroyed || renderer) return;
    el.dataset.ready = 'false';
    try {
      const { AvatarRenderer } = await import('../engine/AvatarRenderer');
      if (destroyed) return;
      stage.replaceChildren();
      const r = new AvatarRenderer(stage, { modelsBase, controls: 'none', camera: 'bust', followPointer: true, groundShadow: false });
      renderer = r;
      r.on('error', (e) => o.onError?.(e));
      await r.init(config);
      if (destroyed || renderer !== r) return;
      r.play(animation);
      el.dataset.ready = 'true';
      o.onReady?.();
    } catch (e) {
      o.onError?.(e as Error);
      showStatic(); // WebGL недоступен или модель не загрузилась — показываем картинку
    }
  }

  function boot(): void {
    if (!shouldRender3D(mode)) { showStatic(); o.onReady?.(); return; }
    const go = () => { void start3D(); };
    if (o.loading === 'eager') go();
    else {
      // Не мешаем загрузке основного сайта: стартуем после load и в простое.
      const idle = () => ('requestIdleCallback' in window ? (window as any).requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 600));
      if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
      // пока 3D не загружен — показываем статичную картинку
      const img = new Image(); img.src = fallback; img.alt = ''; stage.appendChild(img);
    }
  }

  // ---- взаимодействие ----
  function activate(e: MouseEvent | KeyboardEvent): void {
    if (!o.interactive) return;
    renderer?.play('nod');
    o.onClick?.(e);
    if (dialog && o.dialog !== false) { dialog.toggle(); el.dataset.notify = 'false'; }
  }
  body.addEventListener('click', activate);
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(e); } });
  body.setAttribute('aria-haspopup', dialog ? 'dialog' : 'false');

  boot();

  const handle: AvatarWidgetHandle = {
    element: el,
    get renderer() { return renderer; },
    dialog,
    play(a) { animation = (a === 'idle' || a === 'lookAround') ? a : animation; renderer?.play(a); },
    async setConfig(c) { config = normalizeConfig({ ...config, ...c }); await renderer?.setConfig(config); },
    getConfig() { return { ...config }; },
    setSize(s) { el.style.setProperty('--nav-size', px(s)); },
    setPosition(p, fixed) { el.dataset.position = p; if (fixed !== undefined) el.dataset.fixed = String(fixed); },
    setInteractive(on) { o.interactive = on; el.dataset.interactive = String(on); },
    say(text, ms = 4200) {
      bubble.textContent = text; bubble.dataset.show = 'true';
      clearTimeout(bubbleTimer);
      bubbleTimer = window.setTimeout(() => { bubble.dataset.show = 'false'; }, ms);
      if (renderer?.animations.state !== 'notify') renderer?.play('wave'); // не перебиваем анимацию уведомления
    },
    setNotification(on) { el.dataset.notify = String(on); if (on) renderer?.play('notify'); },
    openDialog(opts) { dialog?.open(opts); },
    closeDialog() { dialog?.close(); },
    show() { el.dataset.hidden = 'false'; },
    hide() { el.dataset.hidden = 'true'; dialog?.close(); },
    async setRenderMode(m) {
      mode = m;
      if (shouldRender3D(m)) { if (!renderer) { stage.replaceChildren(); await start3D(); } }
      else showStatic();
    },
    destroy() {
      destroyed = true; clearTimeout(bubbleTimer);
      renderer?.dispose(); renderer = null; dialog?.destroy(); el.remove();
    },
  };
  return handle;
}
