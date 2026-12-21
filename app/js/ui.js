// Small building blocks: elements, icons, toasts, dialogs, popovers, theme.
import { call } from './host.js';
import { emit, S } from './store.js';

// Icons: Lucide (ISC licence).
const ICONS = {
  back: '<path d="m15 18-6-6 6-6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  moon: '<path d="M20.99 12.49A9 9 0 1 1 11.51 3a7 7 0 0 0 9.48 9.49Z"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  note: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  prev: '<path d="M19 20 9 12l10-8z" fill="currentColor"/><path d="M5 19V5"/>',
  skip: '<path d="m5 4 10 8-10 8z" fill="currentColor"/><path d="M19 5v14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  reset: '<path d="M3 12a9 9 0 1 0 9-9 9.7 9.7 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5"/>',
  mini: '<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="12" y="12" width="6" height="5" rx="1" fill="currentColor"/>',
  expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  cup: '<path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM7 2v3M11 2v3"/>',
  flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2.500-6.500C10 8.500 10.500 10 10.500 11 12 9 12.500 5 12 2Z"/>',
  kisa: '<path d="M4 14.900A7 7 0 1 1 15.700 8h1.800a4.500 4.500 0 0 1 2.500 8.200"/><path d="M16 14v6M8 14v6M12 16v6"/>',
  sum: '<path d="M3 12h2l2-6 3 13 3-16 3 14 2-5h3"/>',
  vatra: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2.500-6.500C10 8.500 10.500 10 10.500 11 12 9 12.500 5 12 2Z"/>',
  kafic: '<path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4ZM7 2v3M11 2v3"/>',
};
export const icon = name => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style') el.style.cssText = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(v => v != null && v !== false));
  return el;
}

export const button = (name, label, onclick, props = {}) =>
  h('button', { type: 'button', class: 'ib', 'aria-label': label, 'data-tip': label, html: icon(name), onclick, ...props });

export function toast(text, action, run) {
  const el = h('div', { class: `toast${action ? ' act' : ''}` }, h('span', {}, text));
  const gone = () => { el.classList.add('out'); setTimeout(() => el.remove(), 250); };
  if (action) el.append(h('button', { type: 'button', onclick: () => { gone(); run(); } }, action));
  const box = document.getElementById('toasts');
  for (const old of box.querySelectorAll('.toast:not(.stays)')) old.remove();
  box.append(el);
  const timer = setTimeout(gone, action ? 7000 : 4000);
  return { gone: () => { clearTimeout(timer); gone(); }, stay: () => { clearTimeout(timer); el.classList.add('stays'); } };
}

let lastPop = {};
// Opens beside the anchor when there is room, otherwise on its other side; `below` puts it under.
export function popover(anchor, below, ...content) {
  if (lastPop.anchor === anchor && performance.now() - lastPop.closed < 250) return null; // the click that just closed it
  const p = h('div', { popover: 'auto', class: 'pop' }, ...content);
  document.body.append(p);
  anchor.toggleAttribute('data-open', true);
  p.addEventListener('toggle', e => {
    if (e.newState !== 'closed') return;
    anchor.removeAttribute('data-open');
    lastPop = { anchor, closed: performance.now() };
    p.remove();
  });
  p.showPopover();
  const place = () => {
    const a = anchor.getBoundingClientRect(), r = p.getBoundingClientRect();
    const x = below ? a.right - r.width : a.right + 8 + r.width < innerWidth - 8 ? a.right + 8 : a.left - 8 - r.width;
    const y = below ? a.bottom + 8 : a.top - 6;
    p.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
    p.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  };
  place();
  new ResizeObserver(() => p.isConnected && anchor.isConnected && place()).observe(p);
  return p;
}

export function setTheme(dark) {
  S.dark = dark;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  localStorage.setItem('tema', dark ? 'dark' : 'light');
  call('look', dark, getComputedStyle(document.documentElement).getPropertyValue('--panel').trim());
  emit('theme');
}
