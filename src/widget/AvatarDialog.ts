export interface DialogAction { label: string; primary?: boolean; onClick?: () => void; close?: boolean }
export interface DialogOptions {
  title?: string;
  /** Текст, готовый HTML-узел или фабрика. Строки вставляются как текст (без HTML) — безопасно. */
  content?: string | Node | (() => string | Node);
  actions?: DialogAction[];
  onClose?: () => void;
}

/**
 * Лёгкое диалоговое окно, прикрепляемое к виджету. Закрывается по Esc, клику вне окна и кнопке ×.
 * Намеренно не содержит бизнес-логики: контент и действия передаются снаружи.
 */
export class AvatarDialog {
  readonly el: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly actionsEl: HTMLElement;
  private opts: DialogOptions;
  private lastFocus: Element | null = null;
  private readonly onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') this.close(); };
  private readonly onDoc = (e: Event) => {
    const host = this.el.parentElement;
    if (host && !host.contains(e.target as Node)) this.close();
  };

  constructor(host: HTMLElement, opts: DialogOptions = {}) {
    this.opts = opts;
    this.el = document.createElement('div');
    this.el.className = 'nmchv-avatar-dialog';
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'false');
    this.el.innerHTML = `
      <div class="nmchv-avatar-dialog__head">
        <h3 class="nmchv-avatar-dialog__title"></h3>
        <button type="button" class="nmchv-avatar-dialog__close" aria-label="Закрыть">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 2l10 10M12 2L2 12"/></svg>
        </button>
      </div>
      <div class="nmchv-avatar-dialog__body"></div>
      <div class="nmchv-avatar-dialog__actions"></div>`;
    this.titleEl = this.el.querySelector('.nmchv-avatar-dialog__title')!;
    this.bodyEl = this.el.querySelector('.nmchv-avatar-dialog__body')!;
    this.actionsEl = this.el.querySelector('.nmchv-avatar-dialog__actions')!;
    this.el.querySelector('.nmchv-avatar-dialog__close')!.addEventListener('click', () => this.close());
    const id = 'nmchv-dlg-' + Math.random().toString(36).slice(2, 8);
    this.titleEl.id = id; this.el.setAttribute('aria-labelledby', id);
    host.appendChild(this.el);
    this.update(opts);
  }

  get isOpen(): boolean { return this.el.dataset.open === 'true'; }

  update(opts: DialogOptions): void {
    this.opts = { ...this.opts, ...opts };
    this.titleEl.textContent = this.opts.title ?? '';
    const c = typeof this.opts.content === 'function' ? this.opts.content() : this.opts.content;
    this.bodyEl.replaceChildren();
    if (typeof c === 'string') { const p = document.createElement('p'); p.textContent = c; this.bodyEl.appendChild(p); }
    else if (c) this.bodyEl.appendChild(c);
    this.actionsEl.replaceChildren();
    for (const a of this.opts.actions ?? []) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'nmchv-avatar-dialog__btn'; b.textContent = a.label;
      if (a.primary) b.setAttribute('data-primary', '');
      b.addEventListener('click', () => { a.onClick?.(); if (a.close !== false) this.close(); });
      this.actionsEl.appendChild(b);
    }
  }

  open(opts?: DialogOptions): void {
    if (opts) this.update(opts);
    if (this.isOpen) return;
    this.lastFocus = document.activeElement;
    this.el.dataset.open = 'true';
    document.addEventListener('keydown', this.onKey);
    setTimeout(() => document.addEventListener('pointerdown', this.onDoc), 0);
    (this.el.querySelector('.nmchv-avatar-dialog__btn[data-primary], .nmchv-avatar-dialog__close') as HTMLElement | null)?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.isOpen) return;
    this.el.dataset.open = 'false';
    document.removeEventListener('keydown', this.onKey);
    document.removeEventListener('pointerdown', this.onDoc);
    (this.lastFocus as HTMLElement | null)?.focus?.({ preventScroll: true });
    this.opts.onClose?.();
  }

  toggle(): void { this.isOpen ? this.close() : this.open(); }

  destroy(): void {
    document.removeEventListener('keydown', this.onKey);
    document.removeEventListener('pointerdown', this.onDoc);
    this.el.remove();
  }
}
