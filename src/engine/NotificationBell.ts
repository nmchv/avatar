import * as THREE from 'three';

/**
 * Колокольчик «пришло уведомление»: золотой колокол с красной точкой и дугами звона.
 * Строится кодом, без файла модели; геометрии и материалы освобождаются в dispose().
 */
export class NotificationBell {
  readonly object = new THREE.Group();
  private readonly swing = new THREE.Group();
  private readonly clapper: THREE.Mesh;
  private readonly badge: THREE.Mesh;
  private readonly arcs: THREE.Mesh[] = [];
  private readonly arcMaterial = new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, depthWrite: false });
  private readonly owned: (THREE.BufferGeometry | THREE.Material)[] = [this.arcMaterial];

  constructor() {
    const gold = this.own(new THREE.MeshStandardMaterial({ color: '#ffc83d', metalness: 0.45, roughness: 0.3, emissive: '#8a5a00', emissiveIntensity: 0.55, side: THREE.DoubleSide }));
    const red = this.own(new THREE.MeshBasicMaterial({ color: '#ff3b4e' }));
    const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, y = 0, parent: THREE.Object3D = this.swing) => {
      const m = new THREE.Mesh(this.own(geometry), material);
      m.position.y = y; parent.add(m);
      return m;
    };
    // ось качания — у верхнего ушка, поэтому всё построено вниз от нуля
    const profile = [[0.052, -0.088], [0.048, -0.080], [0.038, -0.068], [0.033, -0.048], [0.030, -0.030], [0.022, -0.018], [0.001, -0.012]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    mesh(new THREE.LatheGeometry(profile, 28), gold);
    mesh(new THREE.TorusGeometry(0.010, 0.0035, 8, 20), gold, -0.006);
    this.clapper = mesh(new THREE.SphereGeometry(0.013, 16, 12), gold, -0.095);
    this.badge = mesh(new THREE.SphereGeometry(0.020, 20, 14), red, -0.022, this.object);
    this.badge.position.set(0.036, -0.022, 0.034);
    for (const side of [-1, 1]) for (const radius of [0.078, 0.100]) {
      const arc = mesh(new THREE.TorusGeometry(radius, 0.0035, 6, 20, Math.PI * 0.36), this.arcMaterial, -0.052, this.object);
      arc.rotation.z = (side > 0 ? 0 : Math.PI) - Math.PI * 0.18;
      this.arcs.push(arc);
    }
    this.object.add(this.swing);
    this.object.name = 'NotificationBell';
    this.object.visible = false;
  }

  private own<T extends THREE.BufferGeometry | THREE.Material>(x: T): T { this.owned.push(x); return x; }

  /**
   * @param scale общий масштаб (0 — скрыт)
   * @param swing угол качания колокола, рад
   * @param ring  сила звона 0..1 (видимость дуг)
   */
  set(scale: number, swing: number, ring: number, time: number): void {
    this.object.visible = scale > 0.01;
    this.object.scale.setScalar(Math.max(scale, 0.001));
    this.swing.rotation.z = swing;
    this.clapper.position.x = -swing * 0.035;
    this.badge.scale.setScalar(1 + 0.12 * Math.sin(time * 9));
    this.arcMaterial.opacity = Math.min(1, ring);
    this.arcs.forEach((a, i) => a.scale.setScalar(1 + 0.08 * Math.sin(time * 16 - (i % 2) * 1.4)));
  }

  dispose(): void {
    this.object.removeFromParent();
    this.owned.forEach((x) => x.dispose());
  }
}
