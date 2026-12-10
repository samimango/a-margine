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
  home: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6.5 9.8V19.5h11V9.8"/><path d="M10 19.5v-4.6h4v4.6"/>',
  book: '<path d="M12 6.2C10.4 5 8.2 4.5 5 4.6v13.9c3.2-.1 5.4.4 7 1.6 1.6-1.2 3.8-1.7 7-1.6V4.6c-3.2-.1-5.4.4-7 1.6z"/><path d="M12 6.2v13.9"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.6 15.6L20 20"/>',
  notebook: '<rect x="5.5" y="3.5" width="13" height="17" rx="2"/><path d="M9 8.5h6M9 12h6M9 15.5h4"/>',
  studio: '<path d="M12 4.5l8 4-8 4-8-4z"/><path d="M4 12.5l8 4 8-4"/><path d="M4 16.5l8 4 8-4"/>',
  hl: '<circle cx="12" cy="12" r="6.5" fill="currentColor" fill-opacity=".28"/><circle cx="12" cy="12" r="6.5"/>',
  more: '<circle cx="6.5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="17.5" cy="12" r="1.4" fill="currentColor"/>',
};
export const icon = (name, size = 18) => `<svg class="svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
/* Inserisce un'icona in un elemento senza innerHTML con testo utente (l'SVG è una costante interna) */
export function setIcon(node, name, size) {
  const t = document.createElement('template');
  t.innerHTML = icon(name, size);
  node.replaceChildren(t.content.firstChild);
}

let toastTimer = 0;
export function toast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

/* Foglio: dal basso (predefinito) o dall'alto. Apertura e chiusura con molla (320 ms). Sul telefono il foglio segue il dito:
   oltre il 30% dell'altezza, o con velocità, chiude; altrimenti rimbalza. build(corpo) riempie il contenuto;
   chiude con tocco sul velo, trascinamento o Esc. */
const sheetEl = () => document.getElementById('sheet');
let closeTimer = 0, onCloseFn = null;
const phoneNow = () => !matchMedia('(min-width: 900px)').matches;
/* Focus: con un foglio aperto il resto della pagina è inerte (Tab e VoiceOver restano nel foglio); alla chiusura il focus torna
   al pulsante da cui il foglio è partito. */
let opener = null, inerted = [], inertTimer = 0;
function inertBackground(on) {
  for (const el of inerted) el.inert = false;
  inerted = [];
  if (!on) return;
  for (const el of document.body.children) {
    if (el.id === 'sheet' || el.id === 'toast' || el.classList.contains('toast') || /^(SCRIPT|STYLE|LINK|NOSCRIPT)$/.test(el.tagName) || el.inert) continue;
    el.inert = true; inerted.push(el);
  }
}
function restoreFocus() {
  const o = opener; opener = null;
  if (o && o.isConnected && !o.closest('[inert]') && !o.hidden) { try { o.focus({preventScroll: true}); } catch { /* ok */ } }
}
export function openSheet({title = '', dir = 'bottom', build, onClose}) {
  const root = sheetEl();
  const replacing = !root.hidden;
  if (!replacing) opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  closeSheet(true, true);
  const body = document.createElement('div');
  body.className = 'sheet-body';
  const grab = document.createElement('div');
  grab.className = 'sheet-grab';
  grab.innerHTML = '<span class="grab"></span>';
  const panel = document.createElement('div');
  panel.className = 'panel ' + dir;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.tabIndex = -1;
  panel.setAttribute('aria-label', title || 'Pannello');
  const head = document.createElement('div');
  head.className = 'sheet-head';
  const t = document.createElement('h2');
  t.textContent = title;
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'sheet-close'; close.setAttribute('aria-label', 'Chiudi pannello');
  setIcon(close, 'x', 20); close.addEventListener('click', () => closeSheet());
  head.append(t, close);
  panel.append(grab, head, body);
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.addEventListener('click', () => closeSheet());
  root.replaceChildren(scrim, panel);
  root.hidden = false;
  onCloseFn = onClose || null;
  dragSheet(root, panel, body, dir);
  const add = (el) => body.append(el);
  build({body, head, add, close: closeSheet});
  // il fotogramma iniziale (fuori schermo) deve essere disegnato prima di aprire: così la molla parte davvero
  void panel.offsetWidth;
  root.classList.add('open');
  inertTimer = setTimeout(() => { if (root.classList.contains('open')) inertBackground(true); }, 260);   // a fine apertura: renderlo inerte a metà animazione costava un ridisegno
  panel.focus({preventScroll: true});
  return {close: closeSheet, body, head};
}

/* Trascinamento del foglio con il dito (pointer events). Parte dalla maniglia o dal titolo, oppure dal testo
   quando è già in fondo (in alto per il foglio dall'alto) e si tira nel verso della chiusura. */
function dragSheet(root, panel, body, dir) {
  const scrim = root.querySelector('.scrim');
  const sign = dir === 'top' ? -1 : 1;
  let st = null;
  panel.addEventListener('pointerdown', e => {
    // Solo la maniglia controlla il foglio. Il contenuto mantiene lo scroll nativo.
    if (!phoneNow() || !e.isPrimary || e.button > 0 || !root.classList.contains('open') || !e.target.closest('.sheet-grab')) return;
    st = {id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, on: false, dist: 0, h: panel.offsetHeight || 1};
  });
  panel.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    const d = sign * (e.clientY - st.y0);            // verso la chiusura, in px
    if (!st.on) {
      if (Math.abs(e.clientX - st.x0) > Math.max(10, Math.abs(d))) { st = null; return; }
      if (d < 8) return;
      st.on = true;
      panel.setPointerCapture(e.pointerId);
      root.classList.add('dragging');

    }
    st.dist = Math.max(0, d);
    panel.style.transform = `translate3d(0, ${sign * st.dist}px, 0)`;
    scrim.style.opacity = String(Math.max(0, 1 - st.dist / st.h));
  });
  const end = (e, cancel) => {
    if (!st || e.pointerId !== st.id) return;
    const s = st; st = null;
    if (!s.on) return;
    root.classList.remove('dragging');
    const v = s.dist / Math.max(16, e.timeStamp - s.t0);     // px per ms
    // inline a riposo nello stesso istante in cui il foglio cambia stato: la transizione parte dalla posizione del dito
    panel.style.transform = ''; scrim.style.opacity = '';
    if (!cancel && (s.dist > Math.min(120, s.h * 0.3) || (s.dist > 32 && v > 0.6))) { closeSheet(); return; }
    panel.classList.add('rebound');
    setTimeout(() => panel.classList.remove('rebound'), 420);
  };
  panel.addEventListener('pointerup', e => end(e, false));
  panel.addEventListener('pointercancel', e => end(e, true));
  panel.addEventListener('lostpointercapture', e => end(e, true));
}
export function closeSheet(silent = false, replacing = false) {
  const root = sheetEl();
  if (root.hidden) return;
  clearTimeout(inertTimer);
  if (!replacing) { inertBackground(false); restoreFocus(); }
  root.classList.remove('open', 'dragging');
  clearTimeout(closeTimer);
  const cb = onCloseFn; onCloseFn = null;
  // Programma la chiusura prima della callback: se apre un altro foglio, openSheet cancella questo timer.
  if (silent) { root.hidden = true; root.replaceChildren(); return; }
  closeTimer = setTimeout(() => { root.hidden = true; root.replaceChildren(); }, 220);
  if (cb) cb();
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
