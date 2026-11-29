import { addHandBones } from './hand-rig';
import * as THREE from 'three';
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ASSETS, findOption, type Category, type PartCategory } from '../config/avatar-assets';
import { DEFAULT_CONFIG, normalizeConfig, type AvatarConfig } from '../config/avatar-defaults';

export interface BuilderOptions {
  /** Базовый URL, под которым лежит каталог models/ */
  modelsBase?: string;
}

const PART_CATEGORIES: PartCategory[] = ['hair', 'eyes', 'ears', 'lips', 'teeth', 'clothing'];

/**
 * Собирает персонажа из базовой модели и сменных деталей.
 * Детали загружаются лениво (только выбранные), кэшируются и освобождаются в dispose().
 */
export class CharacterBuilder {
  readonly root = new THREE.Group();
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<THREE.Group>>();
  private readonly base: string;
  private baseScene: THREE.Group | null = null;
  private readonly attached = new Map<PartCategory, { id: string; objects: THREE.Object3D[] }>();
  private readonly skinMaterial = new THREE.MeshStandardMaterial({ name: 'skin', roughness: 0.6 });
  private readonly tokens = new Map<Category, number>();
  private nodeCache = new Map<string, THREE.Object3D | null>();
  config: AvatarConfig = { ...DEFAULT_CONFIG };

  constructor(opts: BuilderOptions = {}) {
    this.base = (opts.modelsBase ?? '/models/').replace(/\/?$/, '/');
    this.root.name = 'AvatarRoot';
  }

  /** Загрузка GLB с кэшем. Ошибка не кэшируется, чтобы можно было повторить. */
  private load(file: string): Promise<THREE.Group> {
    let p = this.cache.get(file);
    if (!p) {
      p = this.loader.loadAsync(this.base + file).then((g) => g.scene).catch((e) => {
        this.cache.delete(file);
        throw new Error(`Не удалось загрузить модель «${file}»: ${e?.message ?? e}`);
      });
      this.cache.set(file, p);
    }
    return p;
  }

  /** Находит узел по имени в собранном персонаже (с кэшем). */
  getNode(name: string): THREE.Object3D | null {
    if (this.nodeCache.has(name)) {
      const n = this.nodeCache.get(name)!;
      if (n === null || n.parent) return n;
    }
    const n = this.root.getObjectByName(name) ?? null;
    if (n) this.nodeCache.set(name, n); else this.nodeCache.delete(name);
    return n;
  }

  /** Полная сборка по конфигурации. Базовая модель обязательна, остальные детали — по возможности. */
  async build(config: Partial<AvatarConfig> | AvatarConfig): Promise<{ errors: Error[] }> {
    const cfg = normalizeConfig(config);
    const errors: Error[] = [];
    await this.setBody(cfg.body);
    this.config = { ...this.config, body: cfg.body };
    this.setSkin(cfg.skin);
    const results = await Promise.allSettled(PART_CATEGORIES.map((c) => this.setPart(c, cfg[c])));
    for (const r of results) if (r.status === 'rejected') errors.push(r.reason as Error);
    return { errors };
  }

  /** Применяет новую конфигурацию, меняя только то, что отличается. */
  async apply(config: Partial<AvatarConfig> | AvatarConfig): Promise<{ errors: Error[] }> {
    const cfg = normalizeConfig(config);
    if (!this.baseScene || cfg.body !== this.config.body) return this.build(cfg);
    const errors: Error[] = [];
    if (cfg.skin !== this.config.skin) this.setSkin(cfg.skin);
    const tasks = PART_CATEGORIES.filter((c) => cfg[c] !== this.config[c]).map((c) => this.setPart(c, cfg[c]));
    const results = await Promise.allSettled(tasks);
    for (const r of results) if (r.status === 'rejected') errors.push(r.reason as Error);
    return { errors };
  }

  private async setBody(id: string): Promise<void> {
    const opt = findOption('body', id);
    if (!opt?.file) throw new Error(`Неизвестное тело: ${id}`);
    const scene = await this.load(opt.file);
    // Снимаем прежнее тело и все детали.
    for (const c of PART_CATEGORIES) this.detach(c);
    if (this.baseScene) this.root.remove(this.baseScene);
    this.nodeCache.clear();
    this.baseScene = cloneRig(scene) as THREE.Group; // тело со скелетом: обычный clone() не перепривязывает кости
    this.applySkin(this.baseScene);
    addHandBones(this.baseScene);
    this.root.add(this.baseScene);
    this.baseScene.traverse((o) => { o.userData.rest = { rot: o.rotation.clone(), pos: o.position.clone(), scale: o.scale.clone() }; });
    this.config.body = id;
  }

  setSkin(id: string): void {
    const opt = findOption('skin', id);
    if (!opt?.color) return;
    const f = opt.finish;
    this.skinMaterial.color.set(opt.color);
    // Материал общий, поэтому задаём все параметры: иначе отделка «перетечёт» на следующий цвет.
    this.skinMaterial.roughness = f?.roughness ?? 0.6;
    this.skinMaterial.metalness = f?.metalness ?? 0;
    this.skinMaterial.emissive.set(f?.emissive ?? '#000000');
    this.skinMaterial.emissiveIntensity = f?.emissiveIntensity ?? 1;
    this.config.skin = id;
  }

  /** Подмена детали. Устаревшие вызовы (гонки при быстром переключении) игнорируются. */
  async setPart(category: PartCategory, id: string): Promise<void> {
    const opt = findOption(category, id);
    const def = ASSETS[category];
    if (!opt?.file || !def.slot) throw new Error(`Неизвестный элемент ${category}:${id}`);
    const token = (this.tokens.get(category) ?? 0) + 1;
    this.tokens.set(category, token);
    if (this.attached.get(category)?.id === id) { this.config[category] = id; return; }

    const scene = await this.load(opt.file);
    if (this.tokens.get(category) !== token || !this.baseScene) return; // пришёл более новый запрос

    this.detach(category);
    const clone = cloneRig(scene) as THREE.Group;
    this.applySkin(clone);
    this.bindToBody(clone);
    const objects: THREE.Object3D[] = [];
    const slot = this.getNode(def.slot);
    if (!slot) throw new Error(`В базовой модели нет слота «${def.slot}»`);

    // Узлы вида "attach__<Имя>" переезжают к соответствующим узлам базы (рукава и т.п.)
    const attachNodes: THREE.Object3D[] = [];
    clone.traverse((n) => { if (n.name.startsWith('attach__')) attachNodes.push(n); });
    for (const child of attachNodes) {
      const target = this.getNode(child.name.slice(8));
      if (target) { child.parent?.remove(child); target.add(child); objects.push(child); }
    }
    slot.add(clone);
    if (category === 'lips') this.fitTeeth(clone);
    objects.push(clone);
    this.attached.set(category, { id, objects });
    this.config[category] = id;
  }

  /**
   * Детали со скелетом (одежда) перепривязываются к костям тела по именам,
   * поэтому двигаются и дышат вместе с ним. Собственные кости детали после этого удаляются.
   */
  private bindToBody(part: THREE.Object3D): void {
    const meshes: THREE.SkinnedMesh[] = [];
    part.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); });
    const unused = new Set<THREE.Bone>();
    for (const mesh of meshes) {
      const bones = mesh.skeleton.bones.map((own) => {
        const target = this.getNode(own.name);
        if (!target) throw new Error(`В базовой модели нет кости «${own.name}»`);
        unused.add(own);
        return target as THREE.Bone;
      });
      mesh.bind(new THREE.Skeleton(bones, mesh.skeleton.boneInverses), mesh.bindMatrix);
      mesh.frustumCulled = false;
    }
    for (const bone of unused) bone.removeFromParent();
  }

  /** Зубы сдвигаются под толщину выбранных губ (поле teethLift в extras модели губ). */
  private fitTeeth(lips: THREE.Object3D): void {
    let lift = 0;
    lips.traverse((o) => { if (typeof o.userData.teethLift === 'number') lift = o.userData.teethLift; });
    const slot = this.getNode('slot_teeth');
    if (slot) slot.position.z = lift;
  }

  private detach(category: PartCategory): void {
    const a = this.attached.get(category);
    if (!a) return;
    for (const o of a.objects) {
      o.traverse((n) => (n as THREE.SkinnedMesh).skeleton?.dispose()); // у каждой копии свой скелет
      o.parent?.remove(o); // геометрии/материалы общие с кэшем — не освобождаем
    }
    this.attached.delete(category);
  }

  private applySkin(obj: THREE.Object3D): void {
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.Material).name === 'skin') m.material = this.skinMaterial;
    });
  }

  /** Предзагрузка вариантов (например, при наведении), без применения. */
  preload(category: PartCategory, id: string): void {
    const f = findOption(category, id)?.file;
    if (f) this.load(f).catch(() => undefined);
  }

  /** Освобождение всех ресурсов GPU. */
  dispose(): void {
    const seen = new Set<THREE.Material | THREE.BufferGeometry | THREE.Texture>();
    const free = (scene: THREE.Object3D) => scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (!seen.has(m.geometry)) { seen.add(m.geometry); m.geometry.dispose(); }
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) (v as THREE.Texture).dispose();
        mat.dispose();
      }
    });
    for (const p of this.cache.values()) p.then(free).catch(() => undefined);
    this.skinMaterial.dispose();
    this.cache.clear();
    this.attached.clear();
    this.nodeCache.clear();
    this.root.clear();
    this.baseScene = null;
  }
}
