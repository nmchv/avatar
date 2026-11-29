import * as THREE from 'three';
import type { CharacterBuilder } from './CharacterBuilder';
import { NotificationBell } from './NotificationBell';

/** Постоянные состояния (держатся, пока не переключены). */
export type BaseState = 'idle' | 'lookAround';
/** Однократные реакции (после завершения возврат в базовое состояние). */
export type OneShot = 'wave' | 'notify' | 'turnHead' | 'nod';
/** 'react' — прежнее «пожимание плечами»; имя оставлено для старых интеграций и означает кивок. */
export type AnimationName = BaseState | OneShot | 'react';

const ONE_SHOTS: Record<OneShot, number> = { wave: 3.0, notify: 3.4, turnHead: 2.2, nod: 1.0 };
const isOneShot = (n: string): n is OneShot => n in ONE_SHOTS;

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** Огибающая: плавный вход и выход в рамках 0..1 */
const envelope = (p: number, inn = 0.18, out = 0.22) => smooth(p / inn) * smooth((1 - p) / out);
const damp = (cur: number, target: number, k: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-k * dt));

/** Плавный переход 0→1 на отрезке времени [a, b] (секунды). */
const ramp = (t: number, a: number, b: number) => smooth((t - a) / (b - a));
/** Поднялось за [a, b], держится, вернулось за [c, d]. */
const hold = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) * (1 - ramp(t, c, d));
/** Появление с лёгким «перелётом» — для выскакивающего колокольчика. */
const popIn = (x: number) => { const t = Math.min(1, Math.max(0, x)) - 1; return 1 + 2.7 * t ** 3 + 1.7 * t ** 2; };

/**
 * Приветствие. Звенья руки движутся с небольшим запаздыванием (плечо → предплечье → кисть),
 * ладонь развёрнута к зрителю, кисть мягко догоняет качание предплечья.
 */
function waveShot(pose: Pose, t: number, duration: number): void {
  const upper = hold(t, 0.00, 0.55, duration - 0.55, duration);
  const fore = hold(t, 0.08, 0.68, duration - 0.65, duration - 0.06);
  const palm = hold(t, 0.14, 0.70, duration - 0.60, duration - 0.05);
  const swing = hold(t, 0.50, 0.90, duration - 0.95, duration - 0.50);
  const phase = (t - 0.55) * Math.PI * 2 * 1.65;
  const sway = Math.sin(phase) * swing;

  pose.armR += -0.38 * upper + 0.04 * sway;
  pose.armRX += -0.22 * upper;
  pose.foreR += -2.46 * fore + 0.22 * sway;
  pose.handR += 0.30 * Math.sin(phase - 1.0) * swing;
  pose.twistR += -0.72 * palm;
  pose.wristTwistR += -0.83 * palm;
  pose.armL += 0.04 * upper;

  // аватар чуть наклоняет голову к приветствию и слегка приподнимается
  pose.headRoll += 0.11 * upper + 0.025 * sway;
  pose.headYaw += 0.07 * upper;
  pose.headPitch += -0.05 * upper;
  pose.bob += 0.007 * upper + 0.002 * Math.abs(sway);
}

/**
 * «Пришло уведомление»: аватар вздрагивает, замечает колокольчик, показывает на него
 * открытой ладонью и, повернувшись обратно, кивает.
 */
function notifyShot(pose: Pose, t: number): void {
  const startle = t < 0.45 ? Math.sin((t / 0.45) * Math.PI) : 0;
  pose.bob += 0.016 * startle;
  pose.headPitch += -0.10 * startle;

  const look = hold(t, 0.25, 0.65, 2.15, 2.55);
  pose.headYaw += 0.36 * look;
  pose.headPitch += -0.12 * look;
  pose.headRoll += -0.09 * look;
  pose.eyeX += 0.22 * look;
  pose.eyeY += 0.14 * look;

  const upper = hold(t, 0.45, 0.95, 2.30, 2.95);
  const fore = hold(t, 0.52, 1.05, 2.22, 2.90);
  pose.armL += 0.26 * upper;
  pose.armLX += -0.24 * upper;
  pose.foreL += 2.52 * fore;
  pose.twistL += 0.65 * fore;
  pose.wristTwistL += 0.70 * fore;
  pose.handL += -0.18 * fore + 0.12 * Math.sin((t - 1.35) * 14) * hold(t, 1.35, 1.5, 1.85, 2.05);

  const nodT = (t - 2.5) / 0.55;
  if (nodT > 0 && nodT < 1) pose.headPitch += 0.15 * Math.sin(nodT * Math.PI);
}

interface Pose {
  headYaw: number; headPitch: number; headRoll: number;
  armR: number; foreR: number; armL: number; foreL: number;
  bob: number; squash: number; eyeX: number; eyeY: number;
  /** Движение руки вперёд (поворот плеча вокруг X; минус — к зрителю). */
  armRX: number; armLX: number;
  /** Разворот предплечья и кисти вокруг своей оси: куда смотрит ладонь. */
  twistR: number; twistL: number; wristTwistR: number; wristTwistL: number;
  /** Сгиб запястья. */
  handR: number; handL: number;
}
const zero = (): Pose => ({ headYaw: 0, headPitch: 0, headRoll: 0, armR: 0, foreR: 0, armL: 0, foreL: 0, bob: 0, squash: 0, eyeX: 0, eyeY: 0, armRX: 0, armLX: 0, twistR: 0, twistL: 0, wristTwistR: 0, wristTwistL: 0, handR: 0, handL: 0 });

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

  /** Освобождает ресурсы колокольчика. */
  dispose(): void { this.bell?.dispose(); this.bell = null; }

  private bell: NotificationBell | null = null;

  /** Колокольчик виден только во время анимации уведомления (в том числе в режиме без движения). */
  private updateBell(): void {
    if (this.shot?.name !== 'notify') { this.bell?.set(0, 0, 0, 0); return; }
    if (!this.bell) { this.bell = new NotificationBell(); this.bell.object.position.set(0.272, 1.70, 0.07); }
    if (this.bell.object.parent !== this.builder.root) this.builder.root.add(this.bell.object);
    const t = this.shot.t;
    const moving = this.intensity > 0 ? 1 : 0;
    // два «дзинь-дзинь»: каждый затухает по экспоненте
    const burst = (from: number) => (t < from ? 0 : Math.exp(-(t - from) * 3.2) * ramp(t, from, from + 0.05));
    const energy = burst(0.28) + burst(1.30);
    const gone = 1 - ramp(t, 2.85, 3.25);
    const scale = (moving ? popIn(t / 0.38) : 1) * gone;
    this.bell.set(scale, 0.55 * energy * Math.sin(t * Math.PI * 2 * 4.2) * moving, energy * 1.5 * gone, t);
  }

  get state(): AnimationName { return this.shot?.name ?? this.base; }

  /** Переключение: базовые состояния заменяют текущее, однократные проигрываются поверх. */
  play(requested: AnimationName): void {
    const name = requested === 'react' ? 'nod' : requested;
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
        case 'wave':
          waveShot(target, this.shot.t, d);
          break;
        case 'notify':
          notifyShot(target, this.shot.t);
          break;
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
    const fast = this.shot ? 22 : 8; // в реакциях кривые уже плавные — сглаживаем слабее, чтобы не «съедать» взмах
    (Object.keys(c) as (keyof Pose)[]).forEach((key) => { c[key] = damp(c[key], target[key] * (key === 'eyeX' || key === 'eyeY' ? 1 : k), fast, dt); });

    const head = this.builder.getNode('Head');
    if (head) {
      const r = head.userData.rest?.rot as THREE.Euler | undefined;
      head.rotation.set((r?.x ?? 0) + c.headPitch, (r?.y ?? 0) + c.headYaw, (r?.z ?? 0) + c.headRoll);
    }
    this.pose('Arm_R', c.armR, c.armRX); this.pose('Arm_L', c.armL, c.armLX);
    this.pose('Forearm_R', c.foreR, 0, c.twistR); this.pose('Forearm_L', c.foreL, 0, c.twistL);
    this.pose('Hand_R', c.handR, 0, c.wristTwistR); this.pose('Hand_L', c.handL, 0, c.wristTwistL);
    this.updateBell();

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

  /** Порядок ZXY: сначала разворот вокруг оси руки (Y), затем движение вперёд (X) и в сторону (Z). */
  private pose(name: string, z: number, x = 0, twist = 0): void {
    const n = this.builder.getNode(name);
    if (!n) return;
    const rest = n.userData.rest?.rot as THREE.Euler | undefined;
    n.rotation.set((rest?.x ?? 0) + x, (rest?.y ?? 0) + twist, (rest?.z ?? 0) + z, 'ZXY');
  }
}
