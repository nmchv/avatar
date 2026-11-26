# nmchv Avatar — прототип

Универсальный 3D-аватар экосистемы nmchv: Astro + TypeScript + Three.js, модели — GLB.

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # статическая сборка в dist/
npm run check      # проверка типов
npm run models     # перегенерировать GLB (scripts/generate-models.mjs)
npm run models:verify  # контракт узлов, бюджеты треугольников, посадка тела под одеждой
```

## Структура
```
public/models/{base,hair,eyes,ears,teeth,clothing}/*.glb   модели
public/avatar-poster*.png                                   статичная замена при отключённом 3D
src/engine/      AvatarRenderer (сцена, камера, свет, цикл, качество, dispose),
                 CharacterBuilder (загрузка, слоты, замена деталей, кэш),
                 AvatarAnimations (idle, моргание, поворот головы, реакция, приветствие),
                 capabilities (WebGL / экономия трафика / режим отображения)
src/config/      avatar-assets (реестр элементов), avatar-defaults (JSON-конфиг + LocalStorage)
src/widget/      createAvatarWidget, AvatarDialog, createAvatarViewer, createCustomizer (без Astro)
src/components/  AvatarWidget.astro, AvatarViewer.astro, AvatarDialog.astro
src/pages/       index.astro — демо
```

## Формат конфигурации
```json
{ "version": 1, "body": "base_01", "skin": "skin_02", "hair": "hair_03",
  "eyes": "eyes_01", "ears": "ears_02", "teeth": "teeth_02", "clothing": "clothing_01" }
```
Хранится в `localStorage["nmchv.avatar.config"]`; неизвестные id при чтении заменяются значениями по умолчанию.

## AvatarWidget
```ts
import { createAvatarWidget } from './widget/createAvatarWidget';

const avatar = createAvatarWidget({
  position: 'bottom-right',   // 'bottom-left'
  fixed: true,                // false — встаёт в поток внутри mount
  size: 'medium',             // 'small' | 'medium' | 'large' | число px
  animation: 'idle',
  interactive: true,
  config: { hair: 'hair_02' },            // иначе берётся сохранённая конфигурация
  dialog: { title: 'Привет', content: 'Текст', actions: [{ label: 'Ок', primary: true }] },
  onClick: () => console.log('Avatar clicked'),
});
avatar.play('wave'); avatar.say('Новое уведомление'); avatar.setConfig({ skin: 'skin_03' });
avatar.setRenderMode('static'); // 3D → картинка; avatar.destroy() освобождает ресурсы
```
В Astro: `<AvatarWidget position="bottom-right"><AvatarDialog>…</AvatarDialog></AvatarWidget>`.

Перенос в другой проект: скопировать `src/engine`, `src/config`, `src/widget`, `src/components`,
`public/models`, `public/avatar-poster*.png`; зависимость — только `three`. Если сайт лежит не в корне домена —
передать `assetsBase`. Three.js грузится отдельным чанком (~155 КБ gzip) только после `load` и в простое браузера.

## Анимации
`idle`, `lookAround` (постоянные); `wave` (приветствие), `react` (нажатие), `turnHead`, `nod` (однократные).
Моргание и лёгкие движения головы — всегда включены; голова и глаза следят за курсором в виджете.

## Производительность
Ленивая загрузка только выбранных деталей и кэш; лимит pixel ratio (мобильные 1.75, экономный режим 1);
авто-снижение качества при низком FPS; пауза рендера вне экрана и в фоновой вкладке; 30 FPS в экономном режиме;
обработка потери WebGL-контекста; полный `dispose()`; при ошибке загрузки или отсутствии WebGL — статичная картинка.
Режим «Авто / 3D / Картинка» сохраняется в `localStorage["nmchv.avatar.render"]`; при включённом Save-Data авто-режим = картинка.

## Модели
Текущие GLB генерируются кодом (`scripts/generate-models.mjs`, детали — `scripts/models/*`, инструменты — `scripts/lib/kit.mjs`)
и построены из гладких поверхностей: скульптурная голова с рельефом лица (нос, скулы, подбородок, брови, губы), веки и ресницы,
радужка из слоёв с куполом роговицы, уши с завитком и мочкой, руки с пальцами, ноги со ступнями, волосы из прядей.
Контракт слотов и габариты тела не менялись — одежда садится без правок. Требования к моделям из Blender — в `MODEL_REQUIREMENTS.md`.
