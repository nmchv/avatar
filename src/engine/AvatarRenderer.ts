import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CharacterBuilder } from './CharacterBuilder';
import { AvatarAnimations, type AnimationName } from './AvatarAnimations';
import { supportsWebGL, isTouchDevice, prefersLowPower } from './capabilities';
import { DEFAULT_CONFIG, normalizeConfig, type AvatarConfig } from '../config/avatar-defaults';

export type ControlsMode = 'full' | 'rotate' | 'none';
export type CameraPreset = 'full' | 'bust';
export type Quality = 'auto' | 'high' | 'low';

export interface RendererOptions {
  modelsBase?: string;
  controls?: ControlsMode;
  camera?: CameraPreset;
  autoRotate?: boolean;
  quality?: Quality;
  /** Следить головой за указателем мыши */
  followPointer?: boolean;
  /** Показывать мягкую тень под ногами */
  groundShadow?: boolean;
}

export interface RendererEvents {
  ready: void;
  loading: boolean;
  error: Error;
  tap: { hit: boolean };
  quality: { pixelRatio: number; fps: number };
}
type Handler<T> = (v: T) => void;

export { supportsWebGL, prefersLowPower };

export class WebGLUnsupportedError extends Error {
  constructor() { super('WebGL не поддерживается или отключён'); this.name = 'WebGLUnsupportedError'; }
}

const CAMERA = {
  full: { target: new THREE.Vector3(0, 0.9, 0), distance: 5.6, min: 2.4, max: 8.5, fov: 26 },
  bust: { target: new THREE.Vector3(0, 1.49, 0), distance: 1.95, min: 1.0, max: 2.6, fov: 26 },
};

/**
 * Рендерер аватара: сцена, камера, свет, управление, цикл отрисовки, адаптация качества и очистка ресурсов.
 */
export class AvatarRenderer {
  readonly builder: CharacterBuilder;
  readonly animations: AvatarAnimations;
  readonly canvas: HTMLCanvasElement;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private controls: OrbitControls | null = null;
  private readonly ro: ResizeObserver;
  private readonly io: IntersectionObserver;
  private readonly clock = new THREE.Clock(false);
  private readonly listeners: { [K in keyof RendererEvents]?: Handler<RendererEvents[K]>[] } = {};
  private raf = 0;
  private visible = true;
  private disposed = false;
  private running = false;
  private lastFrame = 0;
  private maxFps = 60;
  private pixelRatioCap: number;
  private lowPower: boolean;
  private resumeRotateTimer = 0;
  private envTex: THREE.Texture | null = null;
  private shadow: THREE.Mesh | null = null;
  private fpsAcc = { frames: 0, time: 0, bad: 0 };
  private readonly opts: Required<Omit<RendererOptions, 'modelsBase'>>;
  private cleanup: (() => void)[] = [];

  constructor(private readonly container: HTMLElement, options: RendererOptions = {}) {
    if (!supportsWebGL()) throw new WebGLUnsupportedError();
    this.opts = {
      controls: options.controls ?? 'full',
      camera: options.camera ?? 'full',
      autoRotate: options.autoRotate ?? false,
      quality: options.quality ?? 'auto',
      followPointer: options.followPointer ?? false,
      groundShadow: options.groundShadow ?? options.camera !== 'bust',
    };
    this.lowPower = this.opts.quality === 'low' || (this.opts.quality === 'auto' && prefersLowPower());
    // На мобильных ограничиваем разрешение рендера, в экономном режиме — до 1.
    this.pixelRatioCap = this.lowPower ? 1 : isTouchDevice() ? 1.75 : 2;
    this.maxFps = this.lowPower ? 30 : 60;

    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !this.lowPower,
      powerPreference: this.lowPower ? 'low-power' : 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'avatar-canvas';
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:' + (this.opts.controls === 'none' ? 'auto' : 'none') + ';outline:none';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Трёхмерный аватар nmchv');
    container.appendChild(this.canvas);

    const preset = CAMERA[this.opts.camera];
    this.camera = new THREE.PerspectiveCamera(preset.fov, 1, 0.1, 50);
    this.camera.position.set(0.0, preset.target.y + 0.08, preset.distance);

    this.setupLights();
    if (!this.lowPower) this.setupEnvironment();
    if (this.opts.groundShadow) this.setupShadow();
    this.setupControls();

    this.builder = new CharacterBuilder({ modelsBase: options.modelsBase });
    this.animations = new AvatarAnimations(this.builder);
    this.scene.add(this.builder.root);
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { this.animations.intensity = 0.35; }

    // слежение, тап
    this.bindPointer();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.io = new IntersectionObserver((e) => { this.visible = e[0]?.isIntersecting ?? true; this.updateLoop(); }, { threshold: 0 });
    this.io.observe(container);
    const onVis = () => this.updateLoop();
    document.addEventListener('visibilitychange', onVis);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', onVis));

    // потеря контекста (энергосбережение iOS, нехватка памяти)
    const onLost = (e: Event) => { e.preventDefault(); this.stopLoop(); };
    const onRestored = () => { this.resize(); this.updateLoop(); };
    this.canvas.addEventListener('webglcontextlost', onLost);
    this.canvas.addEventListener('webglcontextrestored', onRestored);
    this.cleanup.push(() => {
      this.canvas.removeEventListener('webglcontextlost', onLost);
      this.canvas.removeEventListener('webglcontextrestored', onRestored);
    });

    this.resize();
  }

  // ---------- события ----------
  on<K extends keyof RendererEvents>(ev: K, cb: Handler<RendererEvents[K]>): () => void {
    (this.listeners[ev] ??= [] as never).push(cb as never);
    return () => { this.listeners[ev] = (this.listeners[ev] as Handler<RendererEvents[K]>[]).filter((f) => f !== cb) as never; };
  }
  private emit<K extends keyof RendererEvents>(ev: K, v: RendererEvents[K]): void {
    (this.listeners[ev] as Handler<RendererEvents[K]>[] | undefined)?.slice().forEach((f) => f(v));
  }

  // ---------- публичное API ----------
  /** Загружает персонажа. Не бросает исключение на отдельных деталях — они возвращаются в errors. */
  async init(config: Partial<AvatarConfig> = DEFAULT_CONFIG): Promise<{ errors: Error[] }> {
    this.emit('loading', true);
    try {
      const res = await this.builder.build(normalizeConfig(config));
      if (this.disposed) return res;
      this.updateLoop();
      this.animations.play('idle');
      this.emit('ready', undefined);
      res.errors.forEach((e) => this.emit('error', e));
      return res;
    } catch (e) {
      this.emit('error', e as Error);
      throw e;
    } finally {
      this.emit('loading', false);
    }
  }

  /** Меняет внешность «на лету». */
  async setConfig(config: Partial<AvatarConfig>): Promise<void> {
    this.emit('loading', true);
    try {
      const { errors } = await this.builder.apply({ ...this.builder.config, ...config });
      errors.forEach((e) => this.emit('error', e));
    } finally { this.emit('loading', false); }
  }

  play(name: AnimationName): void { this.animations.play(name); }

  setCameraPreset(p: CameraPreset): void {
    const c = CAMERA[p];
    this.camera.fov = c.fov; this.camera.updateProjectionMatrix();
    this.camera.position.set(0, c.target.y + 0.08, c.distance);
    if (this.controls) { this.controls.target.copy(c.target); this.controls.minDistance = c.min; this.controls.maxDistance = c.max; this.controls.update(); }
  }

  setAutoRotate(on: boolean): void { if (this.controls) this.controls.autoRotate = on; this.opts.autoRotate = on; }

  setLowPower(on: boolean): void {
    this.lowPower = on;
    this.pixelRatioCap = on ? 1 : isTouchDevice() ? 1.75 : 2;
    this.maxFps = on ? 30 : 60;
    this.resize();
  }

  get isLowPower(): boolean { return this.lowPower; }

  // ---------- внутреннее ----------
  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1a1d26, 0.55);
    const key = new THREE.DirectionalLight(0xfff1e3, 2.1); key.position.set(2.2, 3.2, 3.2);
    const rim = new THREE.DirectionalLight(0x5b8def, 2.6); rim.position.set(-3, 2.2, -2.8);
    const fill = new THREE.DirectionalLight(0x9fb8ff, 0.5); fill.position.set(-2.5, 1, 2.5);
    this.scene.add(hemi, key, rim, fill);
  }

  private setupEnvironment(): void {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      this.scene.environmentIntensity = 0.35;
      pmrem.dispose();
    } catch { /* без окружения тоже работает */ }
  }

  private setupShadow(): void {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.002;
    this.scene.add(this.shadow);
  }

  private setupControls(): void {
    const mode = this.opts.controls;
    const p = CAMERA[this.opts.camera];
    if (mode === 'none') return;
    const c = new OrbitControls(this.camera, this.canvas);
    c.target.copy(p.target);
    c.enablePan = false;
    c.enableDamping = true; c.dampingFactor = 0.08;
    c.enableZoom = mode === 'full';
    c.minDistance = p.min; c.maxDistance = p.max;
    c.minPolarAngle = Math.PI * 0.25; c.maxPolarAngle = Math.PI * 0.62;
    c.rotateSpeed = 0.7; c.zoomSpeed = 0.7;
    c.autoRotate = this.opts.autoRotate; c.autoRotateSpeed = 1.2;
    c.update();
    // пауза авто-вращения на время взаимодействия
    c.addEventListener('start', () => { c.autoRotate = false; clearTimeout(this.resumeRotateTimer); });
    c.addEventListener('end', () => {
      clearTimeout(this.resumeRotateTimer);
      if (this.opts.autoRotate) this.resumeRotateTimer = window.setTimeout(() => { c.autoRotate = true; }, 3500);
    });
    this.controls = c;
  }

  private bindPointer(): void {
    let down: { x: number; y: number; t: number } | null = null;
    const ray = new THREE.Raycaster(); const v = new THREE.Vector2();
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const dur = performance.now() - down.t;
      down = null;
      if (moved > 6 || dur > 450) return;
      const r = this.canvas.getBoundingClientRect();
      v.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
      ray.setFromCamera(v, this.camera);
      const hit = ray.intersectObject(this.builder.root, true).length > 0;
      this.emit('tap', { hit });
    };
    this.canvas.addEventListener('pointerdown', onDown);
    this.canvas.addEventListener('pointerup', onUp);
    this.cleanup.push(() => { this.canvas.removeEventListener('pointerdown', onDown); this.canvas.removeEventListener('pointerup', onUp); });

    if (this.opts.followPointer && !isTouchDevice()) {
      const onMove = (e: PointerEvent) => {
        const r = this.canvas.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height * 0.3;
        this.animations.lookAt((e.clientX - cx) / Math.max(300, window.innerWidth / 2), -(e.clientY - cy) / Math.max(300, window.innerHeight / 2));
      };
      const onLeave = () => this.animations.lookAt(null);
      window.addEventListener('pointermove', onMove, { passive: true });
      document.addEventListener('pointerleave', onLeave);
      this.cleanup.push(() => { window.removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeave); });
    }
  }

  private resize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // на узких (портретных) областях немного отодвигаем камеру, чтобы персонаж помещался
    this.camera.updateProjectionMatrix();
    this.fitCameraToAspect();
    this.renderOnce();
  }

  private fitCameraToAspect(): void {
    const p = CAMERA[this.opts.camera];
    const need = this.camera.aspect < 0.8 ? 0.8 / this.camera.aspect : 1;
    const target = this.controls?.target ?? p.target;
    const dir = this.camera.position.clone().sub(target);
    const dist = dir.length();
    const want = Math.min(p.max, Math.max(dist, p.distance * Math.min(need, 1.45)));
    if (this.camera.aspect < 0.8 && want > dist) { dir.setLength(want); this.camera.position.copy(target).add(dir); }
  }

  private renderOnce(): void {
    if (this.disposed) return;
    this.controls?.update();
    this.renderer.render(this.scene, this.camera);
  }

  private updateLoop(): void {
    const shouldRun = !this.disposed && this.visible && !document.hidden && this.builder.root.children.length > 0;
    if (shouldRun && !this.running) this.startLoop(); else if (!shouldRun && this.running) this.stopLoop();
  }

  private startLoop(): void {
    this.running = true; this.clock.start(); this.lastFrame = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      const minDt = 1000 / this.maxFps - 1;
      if (now - this.lastFrame < minDt) return;
      const dt = (now - this.lastFrame) / 1000; this.lastFrame = now;
      this.animations.update(dt);
      this.renderOnce();
      this.monitor(dt);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private stopLoop(): void { this.running = false; cancelAnimationFrame(this.raf); this.clock.stop(); }

  /** Автоматическое снижение качества на слабых устройствах. */
  private monitor(dt: number): void {
    if (this.opts.quality !== 'auto') return;
    const a = this.fpsAcc; a.frames++; a.time += dt;
    if (a.time < 2) return;
    const fps = a.frames / a.time;
    a.frames = 0; a.time = 0;
    if (fps < 24 * (this.maxFps / 60) + 4) {
      if (++a.bad >= 2) {
        a.bad = 0;
        if (this.pixelRatioCap > 1) { this.pixelRatioCap = Math.max(1, this.pixelRatioCap - 0.5); this.resize(); }
        else if (this.maxFps > 30) { this.maxFps = 30; }
        this.emit('quality', { pixelRatio: this.pixelRatioCap, fps });
      }
    } else a.bad = 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    clearTimeout(this.resumeRotateTimer);
    this.ro.disconnect(); this.io.disconnect();
    this.cleanup.forEach((f) => f()); this.cleanup = [];
    this.controls?.dispose();
    this.animations.dispose();
    this.builder.dispose();
    if (this.shadow) {
      this.shadow.geometry.dispose();
      const m = this.shadow.material as THREE.MeshBasicMaterial; m.map?.dispose(); m.dispose();
    }
    this.envTex?.dispose();
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
