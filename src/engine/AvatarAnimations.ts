import * as THREE from 'three';
import type { CharacterBuilder } from './CharacterBuilder';

/** Постоянные состояния (держатся, пока не переключены). */
export type BaseState = 'idle' | 'lookAround';
/** Однократные реакции (после завершения возврат в базовое состояние). */
export type OneShot = 'wave' | 'react' | 'turnHead' | 'nod';
export type AnimationName = BaseState | OneShot;

const ONE_SHOTS: Record<OneShot, number> = { wave: 2.6, react: 0.8, turnHead: 2.2, nod: 1.0 };
const isOneShot = (n: string): n is OneShot => n in ONE_SHOTS;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** Огибающая: плавный вход и выход в рамках 0..1 */
const envelope = (p: number, inn = 0.18, out = 0.22) => smooth(p / inn) * smooth((1 - p) / out);
const damp = (cur: number, target: number, k: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-k * dt));

interface Pose {
  headYaw: number; headPitch: number; headRoll: number;
  armR: number; foreR: number; armL: number; foreL: number;
  bob: number; squash: number; eyeX: number; eyeY: number;
}
const zero = (): Pose => ({ headYaw: 0, headPitch: 0, headRoll: 0, armR: 0, foreR: 0, armL: 0, foreL: 0, bob: 0, squash: 0, eyeX: 0, eyeY: 0 });

/**
 * Процедурные анимации поверх узлов модели (без скелета, поэтому подходят для любых GLB с узлами из контракта).
 * Слои: базовое состояние (idle / lookAround) + моргание + однократные реакции + слежение за указателем.
 */
export class AvatarAnimations {
  private base: BaseState = 'idle';
  private shot: { name: OneShot; t: number; dir: number } | null = null;
  private time = 0;
  private cur = zero();
  private blinkAt = 2;
  private blinkT = -1;
  private doubleBlink = false;
  private look = { x: 0, y: 0, tx: 0, ty: 0, enabled: false };
  /** Множитель интенсивности (0 — статика, для режима экономии/reduced motion). */
  intensity = 1;
  onFinished?: (name: OneShot) => void;

  constructor(private readonly builder: CharacterBuilder) {}

  get state(): AnimationName { return this.shot?.name ?? this.base; }

  /** Переключение: базовые состояния заменяют текущее, однократные проигрываются поверх. */
  play(name: AnimationName): void {
    if (isOneShot(name)) {
      this.shot = { name, t: 0, dir: Math.random() < 0.5 ? -1 : 1 };
    } else {
      this.base = name;
      this.shot = null;
    }
  }

  /** Слежение головы и глаз за точкой (нормализованные -1..1). null — отключить. */
  lookAt(nx: number | null, ny = 0): void {
    if (nx === null) { this.look.enabled = false; this.look.tx = 0; this.look.ty = 0; return; }
    this.look.enabled = true;
    this.look.tx = Math.max(-1, Math.min(1, nx));
    this.look.ty = Math.max(-1, Math.min(1, ny));
  }

  update(dt: number): void {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const t = this.time;
    const k = this.intensity;
    const target = zero();

    // ---- базовый слой ----
    // дыхание и микро-движения головы
    target.bob = Math.sin(t * 1.7) * 0.004;
    target.squash = Math.sin(t * 1.7) * 0.006;
    target.headYaw = Math.sin(t * 0.55) * 0.07 + Math.sin(t * 0.23 + 1.3) * 0.05;
    target.headPitch = Math.sin(t * 0.8) * 0.03;
    target.headRoll = Math.sin(t * 0.41 + 0.6) * 0.025;
    target.armR = Math.sin(t * 1.7 + 0.5) * 0.015;
    target.armL = Math.sin(t * 1.7 + 0.3) * -0.015;
    target.foreR = Math.sin(t * 1.3) * 0.02; target.foreL = -target.foreR;

    if (this.base === 'lookAround') {
      // плавные повороты головы влево-вправо с паузами
      target.headYaw += 0.55 * Math.tanh(3 * Math.sin(t * 0.55));
      target.headPitch += Math.sin(t * 0.55 + 1) * 0.05;
    }

    // ---- слежение за указателем ----
    this.look.x = damp(this.look.x, this.look.tx, 6, dt);
    this.look.y = damp(this.look.y, this.look.ty, 6, dt);
    target.headYaw += this.look.x * 0.45;
    target.headPitch += -this.look.y * 0.25;
    target.eyeX = this.look.x * 0.32;
    target.eyeY = this.look.y * 0.22;

    // ---- однократная реакция ----
    if (this.shot) {
      const d = ONE_SHOTS[this.shot.name];
      this.shot.t += dt;
      const p = Math.min(1, this.shot.t / d);
      const e = envelope(p);
      switch (this.shot.name) {
        case 'wave': // приветствие: поднятая рука, помахивание, лёгкий наклон головы
          target.armR += -2.55 * e;
          target.foreR += (-0.35 + Math.sin(this.shot.t * 10) * 0.42) * e;
          target.headRoll += 0.1 * e;
          target.headYaw += 0.12 * e;
          target.bob += Math.sin(this.shot.t * 5) * 0.003 * e;
          break;
        case 'react': { // реакция на нажатие: короткий подскок, кивок и «сжатие»
          const s = Math.sin(p * Math.PI);
          target.bob += s * 0.035;
          target.squash += -Math.sin(p * Math.PI * 2) * 0.02;
          target.headPitch += -Math.sin(p * Math.PI) * 0.18;
          target.armL += s * 0.25; target.armR += -s * 0.25;
          break;
        }
        case 'turnHead': // поворот головы в сторону и обратно
          target.headYaw += this.shot.dir * 0.75 * envelope(p, 0.3, 0.3);
          target.headPitch += 0.05 * e;
          target.eyeX += this.shot.dir * 0.3 * e;
          break;
        case 'nod':
          target.headPitch += Math.sin(p * Math.PI * 3) * 0.16 * Math.sin(p * Math.PI);
          break;
      }
      if (p >= 1) {
        const finished = this.shot.name;
        this.shot = null;
        this.onFinished?.(finished);
      }
    }

    // ---- сглаживание и применение ----
    const c = this.cur;
    const fast = this.shot ? 14 : 8;
    (Object.keys(c) as (keyof Pose)[]).forEach((key) => { c[key] = damp(c[key], target[key] * (key === 'eyeX' || key === 'eyeY' ? 1 : k), fast, dt); });

    const head = this.builder.getNode('Head');
    if (head) {
      const r = head.userData.rest?.rot as THREE.Euler | undefined;
      head.rotation.set((r?.x ?? 0) + c.headPitch, (r?.y ?? 0) + c.headYaw, (r?.z ?? 0) + c.headRoll);
    }
    this.rotZ('Arm_R', c.armR); this.rotZ('Arm_L', c.armL);
    this.rotZ('Forearm_R', c.foreR); this.rotZ('Forearm_L', c.foreL);

    const body = this.builder.getNode('Body');
    const root = this.builder.root;
    root.position.y = c.bob;
    if (body) body.scale.set(1 + c.squash * -0.5, 1 + c.squash, 1 + c.squash * -0.5);

    // ---- моргание ----
    let lid = 1;
    this.blinkAt -= dt;
    if (this.blinkT < 0 && this.blinkAt <= 0) { this.blinkT = 0; }
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const dur = 0.16;
      const bp = this.blinkT / dur;
      lid = 1 - 0.93 * Math.sin(Math.min(1, bp) * Math.PI);
      if (bp >= 1) {
        this.blinkT = -1;
        if (!this.doubleBlink && Math.random() < 0.2) { this.doubleBlink = true; this.blinkAt = 0.12; }
        else { this.doubleBlink = false; this.blinkAt = 2 + Math.random() * 3.5; }
      }
    }
    const closed = Math.min(1, (1 - lid) / 0.93);
    for (const side of ['L', 'R']) {
      const lidNode = this.builder.getNode(`lid_${side}`);
      if (lidNode) this.setBlink(lidNode, closed);
      const eye = this.builder.getNode(`eye_${side}`);
      if (!eye) continue;
      if (!lidNode) eye.scale.y = lid; // модели без отдельных век: моргание сжатием глаза
      eye.rotation.y = c.eyeX;
      eye.rotation.x = -c.eyeY;
    }
  }

  /** Веко идёт по дуге вокруг глаза: две morph-цели (наполовину и полностью закрыто). */
  private setBlink(node: THREE.Object3D, closed: number): void {
    const half = closed < 0.5 ? closed * 2 : (1 - closed) * 2;
    const full = closed < 0.5 ? 0 : closed * 2 - 1;
    node.traverse((o) => {
      const w = (o as THREE.Mesh).morphTargetInfluences;
      if (w && w.length >= 2) { w[0] = half; w[1] = full; }
    });
  }

  private rotZ(name: string, delta: number): void {
    const n = this.builder.getNode(name);
    if (!n) return;
    const rest = (n.userData.rest?.rot as THREE.Euler | undefined)?.z ?? 0;
    n.rotation.z = rest + delta;
  }
}
