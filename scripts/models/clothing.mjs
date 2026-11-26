/**
 * Одежда clothing_01 / clothing_02 — без изменений (вынесена из generate-models.mjs как есть).
 */
import { THREE, mat, mesh, group, sphere, cyl, box } from '../lib/kit.mjs';

// ---------- ОДЕЖДА ----------
export function buildClothing(variant) {
  const g = group('clothing');
  const cfg = variant === 1
    ? { main: '#33405e', trim: '#5b8def', pants: '#1c202b', boots: '#10131a', metal: 0.2 }
    : { main: '#e8eaf0', trim: '#2a2f3d', pants: '#9aa2b6', boots: '#f1f2f5', metal: 0.1 };
  const main = mat('cloth_main', cfg.main, { roughness: 0.55, metalness: cfg.metal, double: true });
  const trim = mat('cloth_trim', cfg.trim, { roughness: 0.35, metalness: 0.3, emissive: variant === 1 ? cfg.trim : '#000000', emissiveIntensity: 0.55 });
  const pants = mat('cloth_pants', cfg.pants, { roughness: 0.65 });
  const boots = mat('cloth_boots', cfg.boots, { roughness: 0.5 });

  // торс (чуть крупнее базового)
  const pts = [[0.001, 0.84], [0.128, 0.86], [0.152, 0.98], [0.132, 1.12], [0.148, 1.27], [0.172, 1.35], [0.115, 1.41], [0.062, 1.43], [0.001, 1.43]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  g.add(mesh('torso_cloth', new THREE.LatheGeometry(pts, 28), main, { s: [1.38, 1, 0.84] }));
  // воротник / акцент
  g.add(mesh('collar', new THREE.TorusGeometry(0.062, 0.016, 10, 24), variant === 1 ? trim : main, { p: [0, 1.425, 0], r: [Math.PI / 2, 0, 0] }));
  // полоса-акцент на груди
  g.add(mesh('chest_stripe', box(0.26, 0.014, 0.01), trim, { p: [0, 1.17, 0.12] }));
  if (variant === 2) {
    g.add(mesh('hood_pocket', box(0.22, 0.08, 0.02), main, { p: [0, 0.98, 0.12] }));
    g.add(mesh('hood_back', sphere(16, 10), main, { p: [0, 1.4, -0.07], s: [0.1, 0.06, 0.05] }));
  } else {
    g.add(mesh('shoulder_plate_L', sphere(16, 10), trim, { p: [0.235, 1.4, 0], s: [0.08, 0.028, 0.075], r: [0, 0, -0.35] }));
    g.add(mesh('shoulder_plate_R', sphere(16, 10), trim, { p: [-0.235, 1.4, 0], s: [0.08, 0.028, 0.075], r: [0, 0, 0.35] }));
  }
  // штаны
  g.add(mesh('hips_cloth', sphere(), pants, { p: [0, 0.9, 0], s: [0.225, 0.125, 0.16] }));
  g.add(mesh('belt', cyl(0.145, 0.15, 0.04, 28), trim, { p: [0, 0.9, 0], s: [1.38, 1, 0.84] }));
  for (const sx of [1, -1]) {
    const x = sx * 0.09;
    g.add(mesh(`pant_thigh_${sx}`, cyl(0.098, 0.072, 0.45, 18), pants, { p: [x, 0.68, 0] }));
    g.add(mesh(`pant_shin_${sx}`, cyl(0.072, 0.056, 0.4, 18), pants, { p: [x, 0.26, 0] }));
    g.add(mesh(`boot_${sx}`, sphere(16, 10), boots, { p: [x, 0.04, 0.03], s: [0.07, 0.048, 0.12] }));
    g.add(mesh(`boot_top_${sx}`, cyl(0.064, 0.066, 0.1, 16), boots, { p: [x, 0.11, 0] }));
  }
  // рукава — крепятся к рукам базы
  for (const n of ['L', 'R']) {
    const up = group(`attach__Arm_${n}`);
    up.add(mesh('sleeve_upper', cyl(0.068, 0.056, 0.27, 16), main, { p: [0, -0.135, 0] }));
    up.add(mesh('sleeve_shoulder', sphere(14, 10), main, { s: [0.07, 0.07, 0.07] }));
    g.add(up);
    const lo = group(`attach__Forearm_${n}`);
    lo.add(mesh('sleeve_lower', cyl(0.052, variant === 1 ? 0.045 : 0.056, 0.19, 16), main, { p: [0, -0.095, 0] }));
    lo.add(mesh('cuff', cyl(0.048, 0.048, 0.03, 16), trim, { p: [0, -0.2, 0] }));
    g.add(lo);
  }
  return g;
}
