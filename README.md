# nmchv Avatar — прототип

Универсальный 3D-аватар экосистемы nmchv: Astro + TypeScript + Three.js, модели — GLB.

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # статическая сборка в dist/
npm run check      # проверка типов
npm run models     # перегенерировать все GLB
npm run models:body # только тело и одежду
npm run models:verify  # контракт узлов, бюджеты треугольников, посадка тела под одеждой
```

## Тело и одежда
Тело — цельная поверхность со скелетом (`scripts/build-body.mjs`): форма задаётся таблицами сечений `TORSO`, `LEG`, `FOOT`, `ARM`
и кистями `FINGERS` / `THUMB`. Кости названы по контракту узлов, поэтому анимации работают с ними напрямую.
Скрипт берёт голову из существующего `base_01.glb` и пересобирает всё ниже шеи.
Одежда (`scripts/build-clothing.mjs`) строится по форме тела и получает его веса костей; `CharacterBuilder` перепривязывает её
к скелету тела по именам костей. После правки: `npm run models:body && npm run models:verify`.

## Структура
```
public/models/{base,hair,eyes,ears,lips,teeth,clothing}/*.glb   модели
public/avatar-poster*.png                                   статичная замена при отключённом 3D
src/engine/      AvatarRenderer (сцена, камера, свет, цикл, качество, dispose),
                 CharacterBuilder (загрузка, слоты, замена деталей, кэш),
                 AvatarAnimations (idle, моргание, поворот головы, уведомление, приветствие),
                 capabilities (WebGL / экономия трафика / режим отображения)
src/config/      avatar-assets (реестр элементов), avatar-defaults (JSON-конфиг + LocalStorage)
src/widget/      createAvatarWidget, AvatarDialog, createAvatarViewer, createCustomizer (без Astro)
src/components/  AvatarWidget.astro, AvatarViewer.astro, AvatarDialog.astro
src/pages/       index.astro — демо
```

## Формат конфигурации
```json
{ "version": 1, "body": "base_01", "skin": "skin_02", "hair": "hair_03",
  "eyes": "eyes_01", "ears": "ears_02", "lips": "lips_01", "teeth": "teeth_02", "clothing": "clothing_01" }
```
Формат хранится в `profiles.avatar_config` центральной БД Supabase для вошедшего пользователя; неизвестные id при чтении заменяются значениями по умолчанию. LocalStorage остаётся резервом для локальной работы и виджетов без профиля.

## Единый аккаунт

Страница редактора требует вход через `www.login.nmchv.ru`. Право `avatar.access` назначается ролям в Control Center. Для существующей базы примените миграцию `20261205120000_profile_avatar_config.sql` из репозитория Account после миграции `0011_role_service_access.sql` из Control Center; виджеты в остальных сервисах читают конфигурацию текущего пользователя из его строки `profiles`.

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
`idle`, `lookAround` (постоянные); `wave` (приветствие), `notify` (пришло уведомление: колокольчик и жест),
`turnHead`, `nod` (однократные; `nod` проигрывается при нажатии на виджет). `notify` запускается и через
`setNotification(true)`. Старое имя `react` работает как `nod`.
Моргание и лёгкие движения головы — всегда включены; голова и глаза следят за курсором в виджете.

## Производительность
Ленивая загрузка только выбранных деталей и кэш; лимит pixel ratio (мобильные 1.75, экономный режим 1);
авто-снижение качества при низком FPS; пауза рендера вне экрана и в фоновой вкладке; 30 FPS в экономном режиме;
обработка потери WebGL-контекста; полный `dispose()`; при ошибке загрузки или отсутствии WebGL — статичная картинка.
Режим «Авто / 3D / Картинка» сохраняется в `localStorage["nmchv.avatar.render"]`; при включённом Save-Data авто-режим = картинка.

## Причёски
33 варианта. `hair_01`–`hair_03` — базовые (`scripts/models/hair.mjs`); пак `hair_04`–`hair_33` задан в
`scripts/models/hair-designs.mjs` на инструментах `scripts/lib/hairkit.mjs` (шапка с линией роста, пряди, свисающие полотна,
косы, пучки). Цвета хранятся в вершинах, светящиеся элементы — отдельные материалы `hair_glow`.
Чтобы добавить вариант: запись в `HAIR` → `npm run models` → строка в `ASSETS.hair` → миниатюра `public/models/hair/thumbs/<id>.png`
(миниатюры сняты один раз с 3D-модели).
Волосы жёстко крепятся к голове (без физики): при сильных поворотах длинные пряди могут заходить в плечи.

## Глаза
32 варианта: `eyes_01`–`eyes_02` собраны из цветных слоёв (`scripts/models/eyes.mjs`), `eyes_03`–`eyes_32` — текстурные
(одна сфера на глаз, PNG 512² цвета и свечения внутри GLB). Рисунки заданы кодом в `scripts/models/eye-designs.mjs`.
Чтобы добавить вариант: запись в `DESIGNS` → `npm run models` → строка в `ASSETS.eyes` (`src/config/avatar-assets.ts`).
Миниатюры для панели — `public/models/eyes/thumbs/` (для `eyes_01`–`eyes_02` сняты один раз с 3D-модели).

## Губы

10 вариантов `lips_01`–`lips_10` (`scripts/models/lips.mjs`): различаются контуром, объёмом и отделкой, включая «Жидкий хром» и «Кибер-неон». Кожа под губами цельная, поэтому деталь губ обязательна для лица. Зубы подстраиваются под толщину губ: каждая модель губ несёт `teethLift` в extras, и `CharacterBuilder` сдвигает `slot_teeth`. Старые сохранённые конфигурации без поля `lips` получают `lips_01`.

## Модели
GLB собираются скриптом (`scripts/generate-models.mjs`, детали — `scripts/models/*`, инструменты — `scripts/lib/kit.mjs`).
Тело, волосы и одежда генерируются кодом (тело и одежда — отдельными скриптами, см. выше). Голова — авторский меш `assets/head/head_base.obj`; `scripts/models/head.mjs` добавляет:
выразительные скулы, большие миндалевидные глазницы со сферической полостью, подвижные веки, губы, продолжение шеи;
уши вырезаются из того же меша в сменные детали (обычные и острые) без шва. Требования к моделям из Blender — в `MODEL_REQUIREMENTS.md`.

Параметры в `head.mjs`: форма проёма глаза — `EYE_SHAPE`, положение и радиус глазного яблока — `EC` / `ER`,
сила скул — коэффициенты в `cheekbones()`. После правки: `npm run models && npm run models:verify`
(статичные постеры `public/avatar-poster*.png` при этом не перерисовываются).
