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
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { save, MODELS_ROOT } from './lib/runtime.mjs';
import { HAIR } from './models/hair-designs.mjs';
import { buildPackHair } from './models/hair-pack.mjs';
import { DESIGNS } from './models/eye-designs.mjs';
import { buildTexturedEyes, eyeThumb } from './models/eye-textured.mjs';
import { triCount } from './lib/kit.mjs';
import { buildBase } from './models/base.mjs';
import { buildEyes } from './models/eyes.mjs';
import { buildEars } from './models/ears.mjs';
import { buildTeeth } from './models/teeth.mjs';
import { LIPS, buildLips } from './models/lips.mjs';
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

for (const d of LIPS) await save(`lips/${d.id}.glb`, buildLips(d)).then((b) => console.log('✓', `lips/${d.id}.glb`.padEnd(28), (b / 1024).toFixed(1) + ' KB', ' ', d.label));

for (const d of HAIR) await save(`hair/${d.id}.glb`, buildPackHair(d)).then((b) => console.log('✓', `hair/${d.id}.glb`.padEnd(28), (b / 1024).toFixed(1) + ' KB', ' ', d.label));

mkdirSync(resolve(MODELS_ROOT, 'eyes/thumbs'), { recursive: true });
for (const d of DESIGNS) {
  const { glb, tris } = buildTexturedEyes(d);
  writeFileSync(resolve(MODELS_ROOT, `eyes/${d.id}.glb`), glb);
  writeFileSync(resolve(MODELS_ROOT, `eyes/thumbs/${d.id}.png`), eyeThumb(d));
  console.log('✓', `eyes/${d.id}.glb`.padEnd(28), String(tris).padStart(6), 'tris ', (glb.length / 1024).toFixed(1) + ' KB', ' ', d.label);
}
