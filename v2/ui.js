/* Elementi d'interfaccia della lettura: icone (SVG fisse, niente emoji), fogli dal basso/dall'alto, tost. */
export const ICONS = {
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pen: '<path d="M4 20l4.2-1 10.3-10.3a2.1 2.1 0 0 0-3-3L5.2 16 4 20z"/><path d="M14 6.5l3.5 3.5"/>',
  bm: '<path d="M7 4.5h10v15.5l-5-3.6-5 3.6z"/>',
  bmOn: '<path d="M7 4.5h10v15.5l-5-3.6-5 3.6z" fill="currentColor"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  share: '<path d="M12 4v11"/><path d="M8 8l4-4 4 4"/><path d="M6.5 12.5v5.5a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-5.5"/>',
  up: '<path d="M6 14.5l6-6 6 6"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>',
  right: '<path d="M9.5 6l6 6-6 6"/>',
  back: '<path d="M14.5 6l-6 6 6 6"/>',
  x: '<path d="M7 7l10 10M17 7L7 17"/>',
};
const SIZE = 18;
export const icon = name => `<svg class="svg" viewBox="0 0 24 24" width="${SIZE}" height="${SIZE}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
/* Inserisce un'icona in un elemento senza innerHTML con testo utente (l'SVG è una costante interna) */
export function setIcon(node, name) {
  const t = document.createElement('template');
  t.innerHTML = icon(name);
  node.replaceChildren(t.content.firstChild);
}

let toastTimer = 0;
export function toast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

/* Foglio: dal basso (predefinito) o dall'alto. build(corpo) riempie il contenuto; chiude con tocco sul velo, trascinamento della maniglia o Esc. */
const sheetEl = () => document.getElementById('sheet');
let closeTimer = 0, onCloseFn = null;
export function openSheet({title = '', dir = 'bottom', build, onClose}) {
  closeSheet(true);
  const root = sheetEl();
  const body = document.createElement('div');
  body.className = 'sheet-body';
  const grab = document.createElement('div');
  grab.className = 'sheet-grab';
  grab.innerHTML = '<span class="grab"></span>';
  const panel = document.createElement('div');
  panel.className = 'panel ' + dir;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', title || 'Pannello');
  const head = document.createElement('div');
  head.className = 'sheet-head';
  const t = document.createElement('h2');
  t.textContent = title;
  head.append(t);
  panel.append(grab, head, body);
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.addEventListener('click', () => closeSheet());
  root.replaceChildren(scrim, panel);
  root.hidden = false;
  onCloseFn = onClose || null;
  // trascinamento della maniglia per chiudere
  let y0 = null;
  grab.addEventListener('pointerdown', e => { y0 = e.clientY; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointerup', e => { if (y0 !== null && (dir === 'top' ? y0 - e.clientY : e.clientY - y0) > 40) closeSheet(); y0 = null; });
  const add = (el) => body.append(el);
  build({body, head, add, close: closeSheet});
  requestAnimationFrame(() => root.classList.add('open'));
  return {close: closeSheet, body, head};
}
export function closeSheet(silent = false) {
  const root = sheetEl();
  if (root.hidden) return;
  root.classList.remove('open');
  clearTimeout(closeTimer);
  const cb = onCloseFn; onCloseFn = null;
  if (!silent && cb) cb();
  closeTimer = setTimeout(() => { root.hidden = true; root.replaceChildren(); }, silent ? 0 : 200);
}
export const sheetOpen = () => !sheetEl().hidden;
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

/* Controllo segmentato (es. Lettura / Riferimenti / Studio). */
export function segmented(options, current, onPick, label) {
  const wrap = document.createElement('div');
  wrap.className = 'seg';
  wrap.setAttribute('role', 'radiogroup');
  wrap.setAttribute('aria-label', label);
  for (const [value, text] of options) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(value === current));
    b.className = value === current ? 'on' : '';
    b.textContent = text;
    b.addEventListener('click', () => {
      for (const other of wrap.children) { other.className = other === b ? 'on' : ''; other.setAttribute('aria-checked', String(other === b)); }
      onPick(value);
    });
    wrap.append(b);
  }
  return wrap;
}
