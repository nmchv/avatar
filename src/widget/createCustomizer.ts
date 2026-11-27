import { ASSETS, CUSTOMIZABLE, type Category } from '../config/avatar-assets';
import type { AvatarConfig } from '../config/avatar-defaults';

export interface CustomizerHandle { update(config: AvatarConfig): void; setBusy(b: boolean): void }

/**
 * Панель выбора элементов внешности. Генерируется из реестра ASSETS —
 * новые элементы появляются в панели автоматически.
 */
export function createCustomizer(
  container: HTMLElement,
  initial: AvatarConfig,
  onSelect: (category: Category, id: string) => void,
  modelsBase = '/models/',
): CustomizerHandle {
  container.replaceChildren();
  const groups = new Map<Category, HTMLElement>();
  const titles = new Map<Category, HTMLElement>(); // у сеток в заголовке показываем выбранное название
  for (const cat of CUSTOMIZABLE) {
    const def = ASSETS[cat];
    const fs = document.createElement('div');
    fs.className = 'cz-group'; fs.setAttribute('role', 'radiogroup'); fs.setAttribute('aria-label', def.label);
    const h = document.createElement('div'); h.className = 'cz-label'; h.textContent = def.label;
    const grid = def.options.some((o) => o.thumb);
    const row = document.createElement('div'); row.className = grid ? 'cz-row cz-grid' : 'cz-row';
    for (const opt of def.options) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cz-opt'; b.dataset.id = opt.id; b.setAttribute('role', 'radio');
      if (opt.thumb) {
        // круглая миниатюра; название — в подсказке и для экранных дикторов
        b.classList.add('cz-thumb'); b.title = opt.label; b.setAttribute('aria-label', opt.label);
        const img = new Image(); img.src = modelsBase + opt.thumb; img.alt = ''; img.loading = 'lazy'; img.width = img.height = 40;
        b.appendChild(img);
      } else {
        if (opt.color) { const sw = document.createElement('i'); sw.className = 'cz-sw'; sw.style.background = opt.color; b.appendChild(sw); }
        const t = document.createElement('span'); t.textContent = opt.label; b.appendChild(t);
      }
      b.addEventListener('click', () => onSelect(cat, opt.id));
      row.appendChild(b);
    }
    fs.append(h, row); container.appendChild(fs); groups.set(cat, row);
    if (grid) titles.set(cat, h);
  }
  const update = (cfg: AvatarConfig) => {
    for (const [cat, row] of groups) {
      const title = titles.get(cat);
      if (title) {
        const id = (cfg as unknown as Record<string, string>)[cat];
        title.textContent = `${ASSETS[cat].label} · ${ASSETS[cat].options.find((o) => o.id === id)?.label ?? ''}`;
      }
      row.querySelectorAll<HTMLElement>('.cz-opt').forEach((b) => {
        const on = b.dataset.id === (cfg as unknown as Record<string, string>)[cat];
        b.setAttribute('aria-checked', String(on)); b.classList.toggle('is-active', on);
      });
    }
  };
  update(initial);
  return { update, setBusy: (b) => container.classList.toggle('is-busy', b) };
}
