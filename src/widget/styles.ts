/** Самодостаточные стили виджета и диалога (не зависят от стилей конкретного сайта). */
export const WIDGET_CSS = `
.nmchv-avatar-widget{--nav-bg:#111318;--nav-bg-deep:#08090b;--nav-accent:#5b8def;--nav-text:#e9ecf3;
  position:relative;z-index:2147483000;font-family:Manrope,system-ui,-apple-system,sans-serif;color:var(--nav-text);
  width:var(--nav-size,144px);height:var(--nav-size,144px);transition:opacity .35s ease,transform .45s cubic-bezier(.2,.8,.2,1)}
.nmchv-avatar-widget[data-fixed="true"]{position:fixed;bottom:calc(20px + env(safe-area-inset-bottom));}
.nmchv-avatar-widget[data-position="bottom-right"][data-fixed="true"]{right:calc(20px + env(safe-area-inset-right));}
.nmchv-avatar-widget[data-position="bottom-left"][data-fixed="true"]{left:calc(20px + env(safe-area-inset-left));}
.nmchv-avatar-widget[data-hidden="true"]{opacity:0;transform:translateY(16px) scale(.92);pointer-events:none}
.nmchv-avatar-widget__body{position:absolute;inset:0;border-radius:28px;overflow:hidden;cursor:default;
  background:radial-gradient(120% 90% at 50% 0%,#1a2033 0%,var(--nav-bg) 55%,var(--nav-bg-deep) 100%);
  border:1px solid rgba(255,255,255,.08);box-shadow:0 18px 40px -12px rgba(0,0,0,.65),0 0 0 1px rgba(91,141,239,.06) inset;
  transition:box-shadow .3s ease,transform .3s cubic-bezier(.2,.8,.2,1),border-color .3s ease}
.nmchv-avatar-widget[data-interactive="true"] .nmchv-avatar-widget__body{cursor:pointer}
.nmchv-avatar-widget[data-interactive="true"] .nmchv-avatar-widget__body:hover{transform:translateY(-3px);border-color:rgba(91,141,239,.45);
  box-shadow:0 22px 48px -12px rgba(0,0,0,.7),0 0 28px -6px rgba(91,141,239,.45)}
.nmchv-avatar-widget__body:focus-visible{outline:2px solid var(--nav-accent);outline-offset:3px}
.nmchv-avatar-widget__stage{position:absolute;inset:0}
.nmchv-avatar-widget__stage img{width:100%;height:100%;object-fit:cover;object-position:50% 18%;display:block}
.nmchv-avatar-widget__loader{position:absolute;inset:0;display:grid;place-items:center;transition:opacity .4s ease;pointer-events:none}
.nmchv-avatar-widget__loader::after{content:"";width:22px;height:22px;border-radius:50%;border:2px solid rgba(255,255,255,.12);
  border-top-color:var(--nav-accent);animation:nmchv-spin .9s linear infinite}
.nmchv-avatar-widget[data-ready="true"] .nmchv-avatar-widget__loader{opacity:0}
.nmchv-avatar-widget__dot{position:absolute;top:10px;right:10px;width:11px;height:11px;border-radius:50%;background:var(--nav-accent);
  box-shadow:0 0 0 3px rgba(91,141,239,.25);display:none}
.nmchv-avatar-widget[data-notify="true"] .nmchv-avatar-widget__dot{display:block;animation:nmchv-pulse 1.8s ease-in-out infinite}
.nmchv-avatar-widget__bubble{position:absolute;bottom:calc(100% + 12px);max-width:min(260px,70vw);width:max-content;padding:10px 14px;border-radius:16px;
  background:var(--nav-bg);border:1px solid rgba(255,255,255,.1);font-size:13px;line-height:1.4;box-shadow:0 14px 32px -10px rgba(0,0,0,.7);
  opacity:0;transform:translateY(8px) scale(.96);transition:opacity .25s ease,transform .3s cubic-bezier(.2,.8,.2,1);pointer-events:none}
.nmchv-avatar-widget[data-position="bottom-right"] .nmchv-avatar-widget__bubble{right:0;border-bottom-right-radius:5px}
.nmchv-avatar-widget:not([data-position="bottom-right"]) .nmchv-avatar-widget__bubble{left:0;border-bottom-left-radius:5px}
.nmchv-avatar-widget__bubble[data-show="true"]{opacity:1;transform:none}

.nmchv-avatar-dialog{position:absolute;bottom:calc(100% + 14px);width:min(340px,calc(100vw - 32px));border-radius:22px;padding:18px 18px 16px;
  background:rgba(17,19,24,.96);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.1);
  box-shadow:0 28px 60px -16px rgba(0,0,0,.8);opacity:0;transform:translateY(10px) scale(.97);visibility:hidden;
  transition:opacity .25s ease,transform .35s cubic-bezier(.2,.8,.2,1),visibility 0s linear .35s;transform-origin:bottom right}
.nmchv-avatar-widget[data-position="bottom-right"] .nmchv-avatar-dialog{right:0}
.nmchv-avatar-widget:not([data-position="bottom-right"]) .nmchv-avatar-dialog{left:0;transform-origin:bottom left}
.nmchv-avatar-dialog[data-open="true"]{opacity:1;transform:none;visibility:visible;transition-delay:0s}
.nmchv-avatar-dialog__head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}
.nmchv-avatar-dialog__title{font-size:15px;font-weight:700;letter-spacing:-.01em;margin:0}
.nmchv-avatar-dialog__close{all:unset;cursor:pointer;width:28px;height:28px;border-radius:9px;display:grid;place-items:center;color:#9aa3b5;
  transition:background .2s,color .2s}
.nmchv-avatar-dialog__close:hover{background:rgba(255,255,255,.07);color:#fff}
.nmchv-avatar-dialog__close:focus-visible{outline:2px solid var(--nav-accent)}
.nmchv-avatar-dialog__body{font-size:13.5px;line-height:1.55;color:#c3c9d6}
.nmchv-avatar-dialog__body p{margin:0 0 10px}
.nmchv-avatar-dialog__actions{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.nmchv-avatar-dialog__btn{all:unset;cursor:pointer;padding:8px 14px;border-radius:11px;font-size:13px;font-weight:600;
  background:rgba(255,255,255,.06);color:#e9ecf3;transition:background .2s,transform .15s}
.nmchv-avatar-dialog__btn:hover{background:rgba(255,255,255,.11)}
.nmchv-avatar-dialog__btn:active{transform:scale(.97)}
.nmchv-avatar-dialog__btn[data-primary]{background:var(--nav-accent);color:#fff}
.nmchv-avatar-dialog__btn[data-primary]:hover{background:#7aa3f3}
.nmchv-avatar-dialog__btn:focus-visible{outline:2px solid #fff;outline-offset:2px}
@keyframes nmchv-spin{to{transform:rotate(360deg)}}
@keyframes nmchv-pulse{50%{box-shadow:0 0 0 7px rgba(91,141,239,0)}}
@media (prefers-reduced-motion:reduce){.nmchv-avatar-widget,.nmchv-avatar-widget *{transition-duration:.01s!important;animation-duration:.01s!important}}
`;

let injected = false;
export function injectWidgetStyles(): void {
  if (injected || typeof document === 'undefined') return;
  if (document.getElementById('nmchv-avatar-styles')) { injected = true; return; }
  const s = document.createElement('style');
  s.id = 'nmchv-avatar-styles';
  s.textContent = WIDGET_CSS;
  document.head.appendChild(s);
  injected = true;
}
