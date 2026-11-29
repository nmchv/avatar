import { ASSETS, CUSTOMIZABLE, type AssetOption, type Category } from '../config/avatar-assets';
import type { AvatarConfig } from '../config/avatar-defaults';

export interface CustomizerHandle { update(config: AvatarConfig): void; setBusy(b: boolean): void }

let uid = 0;

/** Фон кружка-превью: у кожи с отделкой показываем блик или свечение. */
function swatchBackground({ color = 'transparent', finish }: AssetOption): string {
  if (finish?.metalness) return `linear-gradient(135deg, ${color} 20%, #fff 45%, ${color} 62%, #0006 130%), ${color}`;
  if (finish?.emissive) return `radial-gradient(circle at 50% 60%, ${finish.emissive} 0%, ${color} 75%)`;
  return color;
}

function swatch(opt: AssetOption): HTMLElement {
  const sw = document.createElement('i');
  sw.className = 'cz-sw'; sw.style.background = swatchBackground(opt);
  return sw;
}

function thumb(src: string, size: number): HTMLImageElement {
  const img = new Image(); img.src = src; img.alt = ''; img.loading = 'lazy'; img.width = img.height = size;
  return img;
}

/**
 * Панель выбора элементов внешности: каждая категория — выпадающий список.
 * Генерируется из реестра ASSETS — новые элементы появляются в панели автоматически.
 * Одновременно раскрыт только один список; после выбора он не закрывается, чтобы удобно было примерять.
 */
export function createCustomizer(
  container: HTMLElement,
  initial: AvatarConfig,
  onSelect: (category: Category, id: string) => void,
  modelsBase = '/models/',
): CustomizerHandle {
  container.replaceChildren();
  const prefix = `cz-${++uid}`;
  const groups: { cat: Category; head: HTMLButtonElement; panel: HTMLElement; value: HTMLElement; preview: HTMLElement }[] = [];

  const setOpen = (cat: Category | null) => {
    for (const g of groups) {
      const open = g.cat === cat;
      g.head.setAttribute('aria-expanded', String(open));
      g.panel.hidden = !open;
    }
  };

  for (const cat of CUSTOMIZABLE) {
    const def = ASSETS[cat];
    const wrap = document.createElement('div'); wrap.className = 'cz-group';

    const head = document.createElement('button');
    head.type = 'button'; head.className = 'cz-head'; head.id = `${prefix}-${cat}-head`;
    head.setAttribute('aria-expanded', 'false'); head.setAttribute('aria-controls', `${prefix}-${cat}`);
    const preview = document.createElement('span'); preview.className = 'cz-preview'; preview.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span'); text.className = 'cz-text';
    const label = document.createElement('span'); label.className = 'cz-label'; label.textContent = def.label;
    const value = document.createElement('span'); value.className = 'cz-value';
    text.append(label, value);
    const count = document.createElement('span'); count.className = 'cz-count'; count.textContent = String(def.options.length);
    head.append(preview, text, count);
    head.addEventListener('click', () => setOpen(head.getAttribute('aria-expanded') === 'true' ? null : cat));

    const panel = document.createElement('div');
    panel.className = 'cz-panel'; panel.id = `${prefix}-${cat}`; panel.hidden = true;
    panel.setAttribute('role', 'radiogroup'); panel.setAttribute('aria-labelledby', head.id);

    // сетка кружков — для категорий с миниатюрами и для кожи; остальное — кнопки с названиями
    const grid = def.options.some((o) => o.thumb) || cat === 'skin';
    let row: HTMLElement | null = null;
    let group: string | undefined;
    for (const opt of def.options) {
      if (!row || opt.group !== group) {
        group = opt.group;
        if (group) { const h = document.createElement('div'); h.className = 'cz-sub'; h.textContent = group; panel.appendChild(h); }
        row = document.createElement('div'); row.className = grid ? 'cz-row cz-grid' : 'cz-row';
        panel.appendChild(row);
      }
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cz-opt'; b.dataset.id = opt.id; b.setAttribute('role', 'radio');
      if (grid) {
        // круглая миниатюра или образец цвета; название — в подсказке и для экранных дикторов
        b.classList.add('cz-thumb'); b.title = opt.label; b.setAttribute('aria-label', opt.label);
        b.appendChild(opt.thumb ? thumb(modelsBase + opt.thumb, 40) : swatch(opt));
      } else {
        if (opt.color) b.appendChild(swatch(opt));
        const t = document.createElement('span'); t.textContent = opt.label; b.appendChild(t);
      }
      b.addEventListener('click', () => onSelect(cat, opt.id));
      row.appendChild(b);
    }

    wrap.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || panel.hidden) return;
      setOpen(null); head.focus();
    });
    wrap.append(head, panel); container.appendChild(wrap);
    groups.push({ cat, head, panel, value, preview });
  }

  const update = (cfg: AvatarConfig) => {
    for (const g of groups) {
      const id = (cfg as unknown as Record<string, string>)[g.cat];
      const opt = ASSETS[g.cat].options.find((o) => o.id === id);
      g.value.textContent = opt?.label ?? '';
      g.preview.replaceChildren();
      if (opt?.thumb) g.preview.appendChild(thumb(modelsBase + opt.thumb, 32));
      else if (opt?.color) g.preview.appendChild(swatch(opt));
      g.preview.hidden = !g.preview.hasChildNodes();
      g.panel.querySelectorAll<HTMLElement>('.cz-opt').forEach((b) => {
        const on = b.dataset.id === id;
        b.setAttribute('aria-checked', String(on)); b.classList.toggle('is-active', on);
      });
    }
  };
  update(initial);
  return { update, setBusy: (b) => container.classList.toggle('is-busy', b) };
}
