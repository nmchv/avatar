import { ASSETS, ASSET_VERSION, type Category } from './avatar-assets';

/** Формат конфигурации — чистый JSON, не зависит от UI. */
export interface AvatarConfig {
  version: number;
  body: string;
  skin: string;
  hair: string;
  eyes: string;
  ears: string;
  lips: string;
  teeth: string;
  clothing: string;
}

export const DEFAULT_CONFIG: Readonly<AvatarConfig> = Object.freeze({
  version: ASSET_VERSION,
  body: 'base_01',
  skin: 'skin_01',
  hair: 'hair_01',
  eyes: 'eyes_01',
  ears: 'ears_01',
  lips: 'lips_01',
  teeth: 'teeth_01',
  clothing: 'clothing_01',
});

export const STORAGE_KEY = 'nmchv.avatar.config';

const KEYS: Category[] = ['body', 'skin', 'hair', 'eyes', 'ears', 'lips', 'teeth', 'clothing'];

/** Приводит произвольный объект к валидной конфигурации (неизвестные id заменяются на значения по умолчанию). */
export function normalizeConfig(input: unknown): AvatarConfig {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const out: AvatarConfig = { ...DEFAULT_CONFIG };
  for (const key of KEYS) {
    const v = src[key];
    if (typeof v === 'string' && ASSETS[key].options.some((o) => o.id === v)) {
      (out as unknown as Record<string, unknown>)[key] = v;
    }
  }
  return out;
}

export function loadConfig(key = STORAGE_KEY): AvatarConfig {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return normalizeConfig(JSON.parse(raw));
  } catch { /* LocalStorage недоступен или данные повреждены */ }
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(config: AvatarConfig, key = STORAGE_KEY): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

export function clearConfig(key = STORAGE_KEY): void {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}
