/**
 * Процедурный генератор оригинальных GLB-деталей аватара nmchv.
 *
 * Запуск: npm run models
 *
 * Модели строятся из гладких поверхностей (скульптурная голова, sweep-трубы для конечностей,
 * пальцев, прядей, бровей и губ), а не из примитивов. Инструменты — scripts/lib/kit.mjs,
 * детали — scripts/models/*.mjs.
 *
 * Контракт моделей (см. MODEL_REQUIREMENTS.md):
 *  - base/base_01.glb содержит узлы-слоты: slot_hair, slot_eyes, slot_ears, slot_teeth (внутри головы)
 *    и slot_clothing (корень). Узлы Head, Arm_L/R, Forearm_L/R — для анимации.
 *  - Все детали головы моделируются в локальных координатах центра головы.
 *  - Узел с именем "attach__<ИмяУзла>" внутри детали переносится в указанный узел базы (рукава и т.п.).
 *  - Материал с именем "skin" перекрашивается выбором цвета кожи.
 *
 * Формат и контракт те же, что у будущих моделей из Blender, поэтому GLB можно подменять без изменения кода.
 */
import { save } from './lib/runtime.mjs';
import { triCount } from './lib/kit.mjs';
import { buildBase } from './models/base.mjs';
import { buildEyes } from './models/eyes.mjs';
import { buildEars } from './models/ears.mjs';
import { buildTeeth } from './models/teeth.mjs';
import { buildHair } from './models/hair.mjs';
import { buildClothing } from './models/clothing.mjs';

export const JOBS = () => [
  ['base/base_01.glb', buildBase()],
  ['eyes/eyes_01.glb', buildEyes(1)], ['eyes/eyes_02.glb', buildEyes(2)],
  ['ears/ears_01.glb', buildEars(1)], ['ears/ears_02.glb', buildEars(2)],
  ['teeth/teeth_01.glb', buildTeeth(1)], ['teeth/teeth_02.glb', buildTeeth(2)],
  ['hair/hair_01.glb', buildHair(1)], ['hair/hair_02.glb', buildHair(2)], ['hair/hair_03.glb', buildHair(3)],
  ['clothing/clothing_01.glb', buildClothing(1)], ['clothing/clothing_02.glb', buildClothing(2)],
];

for (const [rel, obj] of JOBS()) {
  const bytes = await save(rel, obj);
  console.log('✓', rel.padEnd(28), String(triCount(obj)).padStart(6), 'tris ', (bytes / 1024).toFixed(1) + ' KB');
}
