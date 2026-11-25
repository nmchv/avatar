/**
 * Реестр элементов внешности.
 * Чтобы добавить новый элемент: положить GLB в public/models/<категория>/ и добавить запись сюда.
 * Код движка менять не нужно.
 */

export type PartCategory = 'body' | 'hair' | 'eyes' | 'ears' | 'teeth' | 'clothing';
export type ColorCategory = 'skin';
export type Category = PartCategory | ColorCategory;

export interface AssetOption {
  id: string;
  label: string;
  /** Путь к GLB относительно базового URL моделей (для цветовых вариантов не нужен). */
  file?: string;
  /** Цвет (для категорий-цветов) или цвет-превью в UI. */
  color?: string;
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
      { id: 'skin_01', label: 'Светлая', color: '#e8c3a8' },
      { id: 'skin_02', label: 'Бронзовая', color: '#a8714e' },
      { id: 'skin_03', label: 'Кобальт', color: '#7fa6e0' },
    ],
  },
  hair: {
    category: 'hair', label: 'Волосы', slot: 'slot_hair',
    options: [
      { id: 'hair_01', label: 'Классика', file: 'hair/hair_01.glb', color: '#1b2030' },
      { id: 'hair_02', label: 'Хвост', file: 'hair/hair_02.glb', color: '#d9deea' },
      { id: 'hair_03', label: 'Ирокез', file: 'hair/hair_03.glb', color: '#4f86f0' },
    ],
  },
  eyes: {
    category: 'eyes', label: 'Глаза', slot: 'slot_eyes',
    options: [
      { id: 'eyes_01', label: 'Синие', file: 'eyes/eyes_01.glb', color: '#4a7fc9' },
      { id: 'eyes_02', label: 'Янтарные', file: 'eyes/eyes_02.glb', color: '#ffb347' },
    ],
  },
  ears: {
    category: 'ears', label: 'Уши', slot: 'slot_ears',
    options: [
      { id: 'ears_01', label: 'Обычные', file: 'ears/ears_01.glb' },
      { id: 'ears_02', label: 'Острые', file: 'ears/ears_02.glb' },
    ],
  },
  teeth: {
    category: 'teeth', label: 'Зубы', slot: 'slot_teeth',
    options: [
      { id: 'teeth_01', label: 'Обычные', file: 'teeth/teeth_01.glb' },
      { id: 'teeth_02', label: 'Клыки', file: 'teeth/teeth_02.glb' },
    ],
  },
  clothing: {
    category: 'clothing', label: 'Одежда', slot: 'slot_clothing',
    options: [
      { id: 'clothing_01', label: 'Tech-куртка', file: 'clothing/clothing_01.glb', color: '#5b8def' },
      { id: 'clothing_02', label: 'Худи', file: 'clothing/clothing_02.glb', color: '#e8eaf0' },
    ],
  },
};

/** Порядок категорий в панели выбора. */
export const CUSTOMIZABLE: Category[] = ['skin', 'hair', 'eyes', 'ears', 'teeth', 'clothing'];

export function findOption(category: Category, id: string): AssetOption | undefined {
  return ASSETS[category].options.find((o) => o.id === id);
}
