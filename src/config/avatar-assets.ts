/**
 * Реестр элементов внешности.
 * Чтобы добавить новый элемент: положить GLB в public/models/<категория>/ и добавить запись сюда.
 * Код движка менять не нужно.
 */

export type PartCategory = 'body' | 'hair' | 'eyes' | 'ears' | 'lips' | 'teeth' | 'clothing';
export type ColorCategory = 'skin';
export type Category = PartCategory | ColorCategory;

export interface AssetOption {
  id: string;
  label: string;
  /** Путь к GLB относительно базового URL моделей (для цветовых вариантов не нужен). */
  file?: string;
  /** Цвет (для категорий-цветов) или цвет-превью в UI. */
  color?: string;
  /** Картинка-превью (путь относительно базового URL моделей); категория с превью показывается сеткой. */
  thumb?: string;
  /** Подгруппа внутри выпадающего списка (подзаголовок). */
  group?: string;
  /** Отделка материала кожи. Если не задана — обычная матовая кожа. */
  finish?: SkinFinish;
}

export interface SkinFinish {
  roughness?: number;
  /** Держим не выше 0.65: в экономном режиме нет карты окружения, и чистый металл выглядит чёрным. */
  metalness?: number;
  /** Цвет собственного свечения и его сила. */
  emissive?: string;
  emissiveIntensity?: number;
}

export interface CategoryDef {
  category: Category;
  label: string;
  /** Имя узла-слота в базовой модели, куда крепится деталь. Если не задано — не крепится (цвет). */
  slot?: string;
  options: AssetOption[];
}

export const ASSET_VERSION = 1;

export const ASSETS: Record<Category, CategoryDef> = {
  body: {
    category: 'body', label: 'Тело', slot: undefined,
    options: [{ id: 'base_01', label: 'Базовое', file: 'base/base_01.glb' }],
  },
  skin: {
    category: 'skin', label: 'Кожа',
    options: [
      { id: 'skin_04', label: 'Фарфоровая', color: '#f6dfd1', group: 'Натуральные' },
      { id: 'skin_05', label: 'Слоновая кость', color: '#f0d2b6', group: 'Натуральные' },
      { id: 'skin_01', label: 'Светлая', color: '#e8c3a8', group: 'Натуральные' },
      { id: 'skin_06', label: 'Розоватая', color: '#e6b3a0', group: 'Натуральные' },
      { id: 'skin_07', label: 'Персиковая', color: '#e3ae8a', group: 'Натуральные' },
      { id: 'skin_08', label: 'Песочная', color: '#d6a57c', group: 'Натуральные' },
      { id: 'skin_09', label: 'Оливковая', color: '#bd9468', group: 'Натуральные' },
      { id: 'skin_10', label: 'Золотистая', color: '#c68e5f', group: 'Натуральные' },
      { id: 'skin_02', label: 'Бронзовая', color: '#a8714e', group: 'Натуральные' },
      { id: 'skin_11', label: 'Карамельная', color: '#935c3a', group: 'Натуральные' },
      { id: 'skin_12', label: 'Каштановая', color: '#7a4a30', group: 'Натуральные' },
      { id: 'skin_13', label: 'Шоколадная', color: '#5e3824', group: 'Натуральные' },
      { id: 'skin_14', label: 'Эбеновая', color: '#3f261b', group: 'Натуральные' },
      { id: 'skin_03', label: 'Кобальт', color: '#7fa6e0', group: 'Необычные' },
      { id: 'skin_15', label: 'Лавандовая', color: '#b59ad9', group: 'Необычные' },
      { id: 'skin_16', label: 'Аметистовая', color: '#7650a8', group: 'Необычные' },
      { id: 'skin_17', label: 'Мятная', color: '#98d8bc', group: 'Необычные' },
      { id: 'skin_18', label: 'Орочья зелень', color: '#6f9a4a', group: 'Необычные' },
      { id: 'skin_19', label: 'Бирюзовая', color: '#35a7a5', group: 'Необычные' },
      { id: 'skin_20', label: 'Сакура', color: '#f09abb', group: 'Необычные' },
      { id: 'skin_21', label: 'Алая', color: '#b83a34', group: 'Необычные' },
      { id: 'skin_22', label: 'Пепельная', color: '#8d929c', group: 'Необычные' },
      { id: 'skin_23', label: 'Обсидиан', color: '#25232b', group: 'Необычные', finish: { roughness: 0.28, metalness: 0.2 } },
      { id: 'skin_24', label: 'Золото', color: '#e3b24a', group: 'Необычные', finish: { roughness: 0.32, metalness: 0.65 } },
      { id: 'skin_25', label: 'Серебро', color: '#c9ced8', group: 'Необычные', finish: { roughness: 0.3, metalness: 0.65 } },
      { id: 'skin_26', label: 'Перламутр', color: '#e9dcf2', group: 'Необычные', finish: { roughness: 0.22, metalness: 0.3, emissive: '#6a5a9a', emissiveIntensity: 0.12 } },
      { id: 'skin_27', label: 'Неон', color: '#39e6c8', group: 'Необычные', finish: { roughness: 0.5, emissive: '#12c9a8', emissiveIntensity: 0.35 } },
      { id: 'skin_28', label: 'Лава', color: '#4a1c14', group: 'Необычные', finish: { roughness: 0.55, emissive: '#ff4a12', emissiveIntensity: 0.22 } },
    ],
  },
  hair: {
    category: 'hair', label: 'Волосы', slot: 'slot_hair',
    options: [
      { id: 'hair_01', label: 'Классика', file: 'hair/hair_01.glb', color: '#1b2030', thumb: 'hair/thumbs/hair_01.png' },
      { id: 'hair_02', label: 'Хвост', file: 'hair/hair_02.glb', color: '#d9deea', thumb: 'hair/thumbs/hair_02.png' },
      { id: 'hair_03', label: 'Ирокез', file: 'hair/hair_03.glb', color: '#4f86f0', thumb: 'hair/thumbs/hair_03.png' },
      { id: 'hair_04', label: 'Бокс', file: 'hair/hair_04.glb', thumb: 'hair/thumbs/hair_04.png' },
      { id: 'hair_05', label: 'Текстурный кроп', file: 'hair/hair_05.glb', thumb: 'hair/thumbs/hair_05.png' },
      { id: 'hair_06', label: 'Андеркат назад', file: 'hair/hair_06.glb', thumb: 'hair/thumbs/hair_06.png' },
      { id: 'hair_07', label: 'Помпадур', file: 'hair/hair_07.glb', thumb: 'hair/thumbs/hair_07.png' },
      { id: 'hair_08', label: 'Боковой пробор', file: 'hair/hair_08.glb', thumb: 'hair/thumbs/hair_08.png' },
      { id: 'hair_09', label: 'Взъерошенные', file: 'hair/hair_09.glb', thumb: 'hair/thumbs/hair_09.png' },
      { id: 'hair_10', label: 'Короткие кудри', file: 'hair/hair_10.glb', thumb: 'hair/thumbs/hair_10.png' },
      { id: 'hair_11', label: 'Афро', file: 'hair/hair_11.glb', thumb: 'hair/thumbs/hair_11.png' },
      { id: 'hair_12', label: 'Дреды', file: 'hair/hair_12.glb', thumb: 'hair/thumbs/hair_12.png' },
      { id: 'hair_13', label: 'Самурайский пучок', file: 'hair/hair_13.glb', thumb: 'hair/thumbs/hair_13.png' },
      { id: 'hair_14', label: 'Маллет', file: 'hair/hair_14.glb', thumb: 'hair/thumbs/hair_14.png' },
      { id: 'hair_15', label: 'Пикси', file: 'hair/hair_15.glb', thumb: 'hair/thumbs/hair_15.png' },
      { id: 'hair_16', label: 'Боб с чёлкой', file: 'hair/hair_16.glb', thumb: 'hair/thumbs/hair_16.png' },
      { id: 'hair_17', label: 'Асимметричный боб', file: 'hair/hair_17.glb', thumb: 'hair/thumbs/hair_17.png' },
      { id: 'hair_18', label: 'Волнистое каре', file: 'hair/hair_18.glb', thumb: 'hair/thumbs/hair_18.png' },
      { id: 'hair_19', label: 'Длинные прямые', file: 'hair/hair_19.glb', thumb: 'hair/thumbs/hair_19.png' },
      { id: 'hair_20', label: 'Длинные волны', file: 'hair/hair_20.glb', thumb: 'hair/thumbs/hair_20.png' },
      { id: 'hair_21', label: 'Химэ', file: 'hair/hair_21.glb', thumb: 'hair/thumbs/hair_21.png' },
      { id: 'hair_22', label: 'Два пучка', file: 'hair/hair_22.glb', thumb: 'hair/thumbs/hair_22.png' },
      { id: 'hair_23', label: 'Два высоких хвоста', file: 'hair/hair_23.glb', thumb: 'hair/thumbs/hair_23.png' },
      { id: 'hair_24', label: 'Длинная коса', file: 'hair/hair_24.glb', thumb: 'hair/thumbs/hair_24.png' },
      { id: 'hair_25', label: 'Живое пламя', file: 'hair/hair_25.glb', thumb: 'hair/thumbs/hair_25.png' },
      { id: 'hair_26', label: 'Кристаллы', file: 'hair/hair_26.glb', thumb: 'hair/thumbs/hair_26.png' },
      { id: 'hair_27', label: 'Неоновые кабели', file: 'hair/hair_27.glb', thumb: 'hair/thumbs/hair_27.png' },
      { id: 'hair_28', label: 'Жидкий хром', file: 'hair/hair_28.glb', thumb: 'hair/thumbs/hair_28.png' },
      { id: 'hair_29', label: 'Щупальца', file: 'hair/hair_29.glb', thumb: 'hair/thumbs/hair_29.png' },
      { id: 'hair_30', label: 'Облако', file: 'hair/hair_30.glb', thumb: 'hair/thumbs/hair_30.png' },
      { id: 'hair_31', label: 'Радужные шипы', file: 'hair/hair_31.glb', thumb: 'hair/thumbs/hair_31.png' },
      { id: 'hair_32', label: 'Витые рога', file: 'hair/hair_32.glb', thumb: 'hair/thumbs/hair_32.png' },
      { id: 'hair_33', label: 'Орбита', file: 'hair/hair_33.glb', thumb: 'hair/thumbs/hair_33.png' },
    ],
  },
  eyes: {
    category: 'eyes', label: 'Глаза', slot: 'slot_eyes',
    options: [
      { id: 'eyes_01', label: 'Синие', file: 'eyes/eyes_01.glb', thumb: 'eyes/thumbs/eyes_01.png' },
      { id: 'eyes_02', label: 'Янтарные', file: 'eyes/eyes_02.glb', thumb: 'eyes/thumbs/eyes_02.png' },
      { id: 'eyes_03', label: 'Изумрудные', file: 'eyes/eyes_03.glb', thumb: 'eyes/thumbs/eyes_03.png' },
      { id: 'eyes_04', label: 'Карие', file: 'eyes/eyes_04.glb', thumb: 'eyes/thumbs/eyes_04.png' },
      { id: 'eyes_05', label: 'Тёмный шоколад', file: 'eyes/eyes_05.glb', thumb: 'eyes/thumbs/eyes_05.png' },
      { id: 'eyes_06', label: 'Ореховые', file: 'eyes/eyes_06.glb', thumb: 'eyes/thumbs/eyes_06.png' },
      { id: 'eyes_07', label: 'Серые', file: 'eyes/eyes_07.glb', thumb: 'eyes/thumbs/eyes_07.png' },
      { id: 'eyes_08', label: 'Ледяные', file: 'eyes/eyes_08.glb', thumb: 'eyes/thumbs/eyes_08.png' },
      { id: 'eyes_09', label: 'Фиалковые', file: 'eyes/eyes_09.glb', thumb: 'eyes/thumbs/eyes_09.png' },
      { id: 'eyes_10', label: 'Бирюзовые', file: 'eyes/eyes_10.glb', thumb: 'eyes/thumbs/eyes_10.png' },
      { id: 'eyes_11', label: 'Медовые', file: 'eyes/eyes_11.glb', thumb: 'eyes/thumbs/eyes_11.png' },
      { id: 'eyes_12', label: 'Розовый кварц', file: 'eyes/eyes_12.glb', thumb: 'eyes/thumbs/eyes_12.png' },
      { id: 'eyes_13', label: 'Рубиновые', file: 'eyes/eyes_13.glb', thumb: 'eyes/thumbs/eyes_13.png' },
      { id: 'eyes_14', label: 'Сапфировые', file: 'eyes/eyes_14.glb', thumb: 'eyes/thumbs/eyes_14.png' },
      { id: 'eyes_15', label: 'Гетерохромия', file: 'eyes/eyes_15.glb', thumb: 'eyes/thumbs/eyes_15.png' },
      { id: 'eyes_16', label: 'Серебро', file: 'eyes/eyes_16.glb', thumb: 'eyes/thumbs/eyes_16.png' },
      { id: 'eyes_17', label: 'Кошачьи', file: 'eyes/eyes_17.glb', thumb: 'eyes/thumbs/eyes_17.png' },
      { id: 'eyes_18', label: 'Вампир', file: 'eyes/eyes_18.glb', thumb: 'eyes/thumbs/eyes_18.png' },
      { id: 'eyes_19', label: 'Робот', file: 'eyes/eyes_19.glb', thumb: 'eyes/thumbs/eyes_19.png' },
      { id: 'eyes_20', label: 'Киборг', file: 'eyes/eyes_20.glb', thumb: 'eyes/thumbs/eyes_20.png' },
      { id: 'eyes_21', label: 'Дракон', file: 'eyes/eyes_21.glb', thumb: 'eyes/thumbs/eyes_21.png' },
      { id: 'eyes_22', label: 'Змея', file: 'eyes/eyes_22.glb', thumb: 'eyes/thumbs/eyes_22.png' },
      { id: 'eyes_23', label: 'Галактика', file: 'eyes/eyes_23.glb', thumb: 'eyes/thumbs/eyes_23.png' },
      { id: 'eyes_24', label: 'Пришелец', file: 'eyes/eyes_24.glb', thumb: 'eyes/thumbs/eyes_24.png' },
      { id: 'eyes_25', label: 'Демон', file: 'eyes/eyes_25.glb', thumb: 'eyes/thumbs/eyes_25.png' },
      { id: 'eyes_26', label: 'Гипноз', file: 'eyes/eyes_26.glb', thumb: 'eyes/thumbs/eyes_26.png' },
      { id: 'eyes_27', label: 'Сердца', file: 'eyes/eyes_27.glb', thumb: 'eyes/thumbs/eyes_27.png' },
      { id: 'eyes_28', label: 'Звёзды', file: 'eyes/eyes_28.glb', thumb: 'eyes/thumbs/eyes_28.png' },
      { id: 'eyes_29', label: 'Голограмма', file: 'eyes/eyes_29.glb', thumb: 'eyes/thumbs/eyes_29.png' },
      { id: 'eyes_30', label: 'Матрица', file: 'eyes/eyes_30.glb', thumb: 'eyes/thumbs/eyes_30.png' },
      { id: 'eyes_31', label: 'Затмение', file: 'eyes/eyes_31.glb', thumb: 'eyes/thumbs/eyes_31.png' },
      { id: 'eyes_32', label: 'Пиксель', file: 'eyes/eyes_32.glb', thumb: 'eyes/thumbs/eyes_32.png' },
    ],
  },
  ears: {
    category: 'ears', label: 'Уши', slot: 'slot_ears',
    options: [
      { id: 'ears_01', label: 'Обычные', file: 'ears/ears_01.glb' },
      { id: 'ears_03', label: 'Оттопыренные', file: 'ears/ears_03.glb' },
      { id: 'ears_04', label: 'Крупные', file: 'ears/ears_04.glb' },
      { id: 'ears_02', label: 'Острые', file: 'ears/ears_02.glb' },
      { id: 'ears_05', label: 'Эльфийские', file: 'ears/ears_05.glb' },
      { id: 'ears_06', label: 'Гоблинские', file: 'ears/ears_06.glb' },
      { id: 'ears_07', label: 'Киберуши', file: 'ears/ears_07.glb' },
    ],
  },
  lips: {
    category: 'lips', label: 'Губы', slot: 'slot_lips',
    options: [
      { id: 'lips_01', label: 'Натуральные', file: 'lips/lips_01.glb', thumb: 'lips/thumbs/lips_01.png' },
      { id: 'lips_02', label: 'Пухлые с блеском', file: 'lips/lips_02.glb', thumb: 'lips/thumbs/lips_02.png' },
      { id: 'lips_03', label: 'Тонкие', file: 'lips/lips_03.glb', thumb: 'lips/thumbs/lips_03.png' },
      { id: 'lips_04', label: 'Бантик', file: 'lips/lips_04.glb', thumb: 'lips/thumbs/lips_04.png' },
      { id: 'lips_05', label: 'Широкие нюд', file: 'lips/lips_05.glb', thumb: 'lips/thumbs/lips_05.png' },
      { id: 'lips_06', label: 'Нейтральные', file: 'lips/lips_06.glb', thumb: 'lips/thumbs/lips_06.png' },
      { id: 'lips_07', label: 'Красная помада', file: 'lips/lips_07.glb', thumb: 'lips/thumbs/lips_07.png' },
      { id: 'lips_08', label: 'Градиент', file: 'lips/lips_08.glb', thumb: 'lips/thumbs/lips_08.png' },
      { id: 'lips_09', label: 'Жидкий хром', file: 'lips/lips_09.glb', thumb: 'lips/thumbs/lips_09.png' },
      { id: 'lips_10', label: 'Кибер-неон', file: 'lips/lips_10.glb', thumb: 'lips/thumbs/lips_10.png' },
    ],
  },
  teeth: {
    category: 'teeth', label: 'Зубы', slot: 'slot_teeth',
    options: [
      { id: 'teeth_01', label: 'Обычные', file: 'teeth/teeth_01.glb' },
      { id: 'teeth_03', label: 'Крупные резцы', file: 'teeth/teeth_03.glb' },
      { id: 'teeth_04', label: 'Ровный ряд', file: 'teeth/teeth_04.glb' },
      { id: 'teeth_02', label: 'Клыки', file: 'teeth/teeth_02.glb' },
      { id: 'teeth_05', label: 'Золотые', file: 'teeth/teeth_05.glb' },
      { id: 'teeth_06', label: 'Акульи', file: 'teeth/teeth_06.glb' },
      { id: 'teeth_07', label: 'Неоновые клыки', file: 'teeth/teeth_07.glb' },
    ],
  },
  clothing: {
    category: 'clothing', label: 'Одежда', slot: 'slot_clothing',
    options: [
      { id: 'clothing_01', label: 'Tech-куртка', file: 'clothing/clothing_01.glb', color: '#5b8def' },
      { id: 'clothing_02', label: 'Худи', file: 'clothing/clothing_02.glb', color: '#e8eaf0' },
      { id: 'clothing_03', label: 'Футболка и джинсы', file: 'clothing/clothing_03.glb', color: '#f2f2ee' },
      { id: 'clothing_04', label: 'Тельняшка', file: 'clothing/clothing_04.glb', color: '#27457c' },
      { id: 'clothing_05', label: 'Поло и чиносы', file: 'clothing/clothing_05.glb', color: '#2f8a63' },
      { id: 'clothing_06', label: 'Водолазка и широкие брюки', file: 'clothing/clothing_06.glb', color: '#c7a58a' },
      { id: 'clothing_07', label: 'Деловой костюм', file: 'clothing/clothing_07.glb', color: '#343a46' },
      { id: 'clothing_08', label: 'Спортивный костюм', file: 'clothing/clothing_08.glb', color: '#c23b42' },
      { id: 'clothing_09', label: 'Майка и шорты', file: 'clothing/clothing_09.glb', color: '#f08a3c' },
      { id: 'clothing_10', label: 'Топ и юбка', file: 'clothing/clothing_10.glb', color: '#e56f9c' },
      { id: 'clothing_11', label: 'Летнее платье', file: 'clothing/clothing_11.glb', color: '#f4cf4d' },
      { id: 'clothing_12', label: 'Вечернее платье', file: 'clothing/clothing_12.glb', color: '#7a1733' },
      { id: 'clothing_13', label: 'Пуховик', file: 'clothing/clothing_13.glb', color: '#e0a42b' },
      { id: 'clothing_14', label: 'Пальто', file: 'clothing/clothing_14.glb', color: '#a8845c' },
      { id: 'clothing_15', label: 'Футбольная форма', file: 'clothing/clothing_15.glb', color: '#2c7be5' },
      { id: 'clothing_16', label: 'Рыцарские доспехи', file: 'clothing/clothing_16.glb', color: '#b9c0cc' },
      { id: 'clothing_17', label: 'Скафандр', file: 'clothing/clothing_17.glb', color: '#e9ebf0' },
      { id: 'clothing_18', label: 'Супергерой', file: 'clothing/clothing_18.glb', color: '#d62839' },
      { id: 'clothing_19', label: 'Киберпанк', file: 'clothing/clothing_19.glb', color: '#ff2bd6' },
      { id: 'clothing_20', label: 'Мантия волшебника', file: 'clothing/clothing_20.glb', color: '#4b2f83' },
      { id: 'clothing_21', label: 'Костюм скелета', file: 'clothing/clothing_21.glb', color: '#d9d6c8' },
      { id: 'clothing_22', label: 'Галактическое платье', file: 'clothing/clothing_22.glb', color: '#5a46d6' },
    ],
  },
};

/** Порядок категорий в панели выбора. */
export const CUSTOMIZABLE: Category[] = ['skin', 'hair', 'eyes', 'lips', 'ears', 'teeth', 'clothing'];

export function findOption(category: Category, id: string): AssetOption | undefined {
  return ASSETS[category].options.find((o) => o.id === id);
}
