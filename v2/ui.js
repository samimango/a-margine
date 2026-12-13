/* Elementi d'interfaccia della lettura: icone (SVG fisse, niente emoji), fogli dal basso/dall'alto, tost. */
/* Set d'icone proprio dell'app: griglia 24, tratto 1.75, estremi arrotondati. Le versioni «…On» sono piene (stato attivo della barra
   tab); i dettagli in negativo usano --cut (colore della barra). I nomi sono gli stessi di prima; in più: gear, aa, filter, plus, trash,
   cloud, account, undo, check, history, bookClosed. */
const HOUSE = 'M4 10.8 12 4l8 6.8V19a1.5 1.5 0 0 1-1.5 1.5h-3.7v-5.3a.9.9 0 0 0-.9-.9h-3.8a.9.9 0 0 0-.9.9v5.3H5.5A1.5 1.5 0 0 1 4 19z';
const BOOK = 'M12 6.6C10.3 5.3 7.9 4.7 4.5 4.9v12.8c3.4-.2 5.8.4 7.5 1.7 1.7-1.3 4.1-1.9 7.5-1.7V4.9c-3.4-.2-5.8.4-7.5 1.7z';
const SHEET = 'M12.5 4.5H8A2.5 2.5 0 0 0 5.5 7v10A2.5 2.5 0 0 0 8 19.5h8a2.5 2.5 0 0 0 2.5-2.5v-4.5';
const NIB = 'M17.7 4a1.7 1.7 0 0 1 2.4 2.4l-6.3 6.3-3.1.7.7-3.1z';
const BM = 'M8 4.5h8A1.5 1.5 0 0 1 17.5 6v14L12 16.1 6.5 20V6A1.5 1.5 0 0 1 8 4.5z';
export const ICONS = {
  clock: '<path d="M4.6 12a7.4 7.4 0 1 0 2.3-5.4L4.6 8.8"/><path d="M4.6 4.6v4.2h4.2"/><path d="M12 8.2v4l2.7 1.7"/>',
  pen: '<path d="M5.2 19.2l.8-3.6L16.5 5.1a1.9 1.9 0 0 1 2.7 0l-.1-.1a1.9 1.9 0 0 1 .1 2.7L8.7 18.3z"/><path d="M14.6 7l2.8 2.8"/>',
  bm: '<path d="' + BM + '"/>',
  bmOn: '<path d="' + BM + '" fill="currentColor"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V7a2.5 2.5 0 0 0-2.5-2.5H7A2.5 2.5 0 0 0 4.5 7v6A2.5 2.5 0 0 0 7 15.5h1.5"/>',
  share: '<path d="M12 14.5V4.2"/><path d="M8.2 7.6 12 3.9l3.8 3.7"/><path d="M8.5 10.5H7.5A2 2 0 0 0 5.5 12.5v5.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-5.5a2 2 0 0 0-2-2h-1"/>',
  up: '<path d="M6 14.5l6-6 6 6"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  left: '<path d="M14.5 5.5l-6.5 6.5 6.5 6.5"/>',
  right: '<path d="M9.5 5.5l6.5 6.5-6.5 6.5"/>',
  back: '<path d="M14.5 5.5l-6.5 6.5 6.5 6.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  cards: '<rect x="4.5" y="3.5" width="12.5" height="14" rx="2.2"/><path d="M8 20.5h9.5a2.5 2.5 0 0 0 2.5-2.5V8"/><path d="M8 8.5h5.5M8 11.5h3.5"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  check: '<path d="M5 12.8l4.4 4.4L19 7.6"/>',
  trash: '<path d="M4.5 7h15"/><path d="M9.5 7V5.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7"/><path d="M6.4 7l.8 11.3a2 2 0 0 0 2 1.7h5.6a2 2 0 0 0 2-1.7L17.6 7"/><path d="M10.2 11v5.2M13.8 11v5.2"/>',
  filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
  home: '<path d="' + HOUSE + '"/>',
  homeOn: '<path d="' + HOUSE + '" fill="currentColor"/>',
  book: '<path d="' + BOOK + '"/><path d="M12 6.6v12.8"/>',
  bookOn: '<path d="' + BOOK + '" fill="currentColor"/><path d="M12 6.6v12.8" style="stroke:var(--cut,#fff)"/>',
  bookClosed: '<path d="M6.5 4.5H17a1.5 1.5 0 0 1 1.5 1.5v12.5a1.5 1.5 0 0 1-1.5 1.5H7.5A2 2 0 0 1 5.5 18V5.5a1 1 0 0 1 1-1z"/><path d="M5.5 17.5a2 2 0 0 1 2-2h11"/><path d="M9 8.5h6"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.2"/><path d="M15.4 15.4 20 20"/>',
  searchOn: '<circle cx="10.8" cy="10.8" r="6" stroke-width="2.6"/><path d="M15.6 15.6 20 20" stroke-width="2.6"/>',
  notebook: '<path d="' + SHEET + '"/><path d="' + NIB + '"/><path d="M8.7 9.2h2.3M8.7 12.6h1.6"/>',
  notebookOn: '<path d="' + SHEET + 'z" fill="currentColor"/><path d="' + NIB + '" fill="currentColor" style="stroke:var(--cut,#fff)"/><path d="M8.7 9.2h2.3M8.7 12.6h1.6" style="stroke:var(--cut,#fff)"/>',
  studio: '<rect x="3.6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="9.2" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="16" y="5" width="4.2" height="14.6" rx="1.2" transform="rotate(-11 18.1 12.3)"/>',
  studioOn: '<rect x="3.6" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor"/><rect x="9.2" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor"/><rect x="16" y="5" width="4.2" height="14.6" rx="1.2" fill="currentColor" transform="rotate(-11 18.1 12.3)"/>',
  hl: '<path d="M14.6 4.6l4.8 4.8-7.1 7.1-4.8-4.8z"/><path d="M7.5 11.7 5.6 16.5l2.4.1 1.7 1.2 2.6-1.3"/><path d="M13.5 20h6.5"/>',
  map: '<path d="M3.8 6.6l5.2-2 6 2 5.2-2v12.8l-5.2 2-6-2-5.2 2z"/><path d="M9 4.6v12.8M15 6.6v12.8"/>',
  pin: '<path d="M12 20.8s-6.3-5.5-6.3-10.6a6.3 6.3 0 0 1 12.6 0c0 5.1-6.3 10.6-6.3 10.6z"/><circle cx="12" cy="10.2" r="2.3"/>',
  person: '<circle cx="12" cy="8.2" r="3.7"/><path d="M5 19.8c.9-3.6 3.6-5.5 7-5.5s6.1 1.9 7 5.5"/>',
  account: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="10" r="2.8"/><path d="M6.6 18c1.1-2.2 3-3.2 5.4-3.2s4.3 1 5.4 3.2"/>',
  cloud: '<path d="M7.2 18.5a4.3 4.3 0 0 1-.7-8.5 5.6 5.6 0 0 1 10.8 1.3 3.6 3.6 0 0 1-.5 7.2z"/>',
  ruler: '<path d="M4.4 16.2 16.2 4.4a1.5 1.5 0 0 1 2.1 0l1.3 1.3a1.5 1.5 0 0 1 0 2.1L7.8 19.6a1.5 1.5 0 0 1-2.1 0l-1.3-1.3a1.5 1.5 0 0 1 0-2.1z"/><path d="M8.2 12.4l2 2M11 9.6l1.4 1.4M13.8 6.8l2 2"/>',
  theme: '<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor"/>',
  download: '<path d="M12 4.5v10.2"/><path d="M7.8 11 12 15.2 16.2 11"/><path d="M5 19.5h14"/>',
  type: '<path d="M3.3 19 8.6 5l5.3 14"/><path d="M5.3 14.2h6.6"/><circle cx="17.9" cy="15.9" r="2.6"/><path d="M20.5 13.2V19"/>',
  aa: '<path d="M3.3 19 8.6 5l5.3 14"/><path d="M5.3 14.2h6.6"/><circle cx="17.9" cy="15.9" r="2.6"/><path d="M20.5 13.2V19"/>',
  bold: '<path d="M7.5 4.8h5.6a3.3 3.3 0 0 1 0 6.6H7.5zM7.5 11.4h6.3a3.4 3.4 0 0 1 0 6.8H7.5z" stroke-width="2.1"/>',
  italic: '<path d="M10.5 5h7M6.5 19h7M14.5 5l-5 14"/>',
  list: '<path d="M9.5 7h10M9.5 12h10M9.5 17h10"/><circle cx="5.3" cy="7" r=".6" fill="currentColor"/><circle cx="5.3" cy="12" r=".6" fill="currentColor"/><circle cx="5.3" cy="17" r=".6" fill="currentColor"/>',
  quote: '<path d="M10 7.5C7 8 5 10 5 13.5V17h4.5v-4.5H6.8"/><path d="M19 7.5c-3 .5-5 2.5-5 6V17h4.5v-4.5h-2.7"/>',
  undo: '<path d="M8.6 5.6 4.6 9.6l4 4"/><path d="M4.6 9.6h9.2a5.3 5.3 0 0 1 0 10.6H9.5"/>',
  ref: '<path d="M10.2 13.8a3.6 3.6 0 0 0 5.1 0l3-3a3.6 3.6 0 0 0-5.1-5.1l-.9.9"/><path d="M13.8 10.2a3.6 3.6 0 0 0-5.1 0l-3 3a3.6 3.6 0 0 0 5.1 5.1l.9-.9"/>',
  gear: '<path d="M10.61 5.14 L10.79 2.78 L13.21 2.78 L13.39 5.14 L15.87 6.17 L17.67 4.63 L19.37 6.33 L17.83 8.13 L18.86 10.61 L21.22 10.79 L21.22 13.21 L18.86 13.39 L17.83 15.87 L19.37 17.67 L17.67 19.37 L15.87 17.83 L13.39 18.86 L13.21 21.22 L10.79 21.22 L10.61 18.86 L8.13 17.83 L6.33 19.37 L4.63 17.67 L6.17 15.87 L5.14 13.39 L2.78 13.21 L2.78 10.79 L5.14 10.61 L6.17 8.13 L4.63 6.33 L6.33 4.63 L8.13 6.17Z"/><circle cx="12" cy="12" r="2.9"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  more: '<circle cx="5.8" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="18.2" cy="12" r="1.5" fill="currentColor"/>',
};
ICONS.settings = ICONS.gear; ICONS.history = ICONS.clock;
export const icon = (name, size = 18) => `<svg class="svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
/* Inserisce un'icona in un elemento senza innerHTML con testo utente (l'SVG è una costante interna).
   Nella barra tab (.ti) si inseriscono due versioni, a linea e piena: il CSS mostra quella giusta in base a aria-current. */
export function setIcon(node, name, size) {
  const t = document.createElement('template');
  if (node.classList.contains('ti') && ICONS[name + 'On']) t.innerHTML = icon(name, size).replace('class="svg"', 'class="svg i-o"') + icon(name + 'On', size).replace('class="svg"', 'class="svg i-f"');
  else t.innerHTML = icon(name, size);
  node.replaceChildren(...t.content.children);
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
  const done = document.createElement('button');
  done.type = 'button'; done.className = 'sh-done'; done.textContent = 'Fine';
  done.addEventListener('click', () => closeSheet());
  head.append(t, done);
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
  const begin = (id, x, y, t) => { st = {id, x0: x, y0: y, t0: t, on: false, dist: 0, h: panel.offsetHeight || 1}; };
  /* restituisce true quando il gesto è diventato un trascinamento del foglio */
  const move = (x, y) => {
    const d = sign * (y - st.y0);                    // verso la chiusura, in px
    if (!st.on) {
      if (Math.abs(x - st.x0) > Math.max(10, Math.abs(d))) { st = null; return false; }
      if (d < 8) return false;
      st.on = true;
      root.classList.add('dragging');
    }
    st.dist = Math.max(0, d);
    panel.style.transform = `translate3d(0, ${sign * st.dist}px, 0)`;
    scrim.style.opacity = String(Math.max(0, 1 - st.dist / st.h));
    return true;
  };
  const finish = (t, cancel) => {
    const s = st; st = null;
    if (!s || !s.on) return;
    root.classList.remove('dragging');
    const v = s.dist / Math.max(16, t - s.t0);       // px per ms
    // inline a riposo nello stesso istante in cui il foglio cambia stato: la transizione parte dalla posizione del dito
    panel.style.transform = ''; scrim.style.opacity = '';
    if (!cancel && (s.dist > Math.min(120, s.h * 0.3) || (s.dist > 32 && v > 0.6))) { closeSheet(); return; }
    panel.classList.add('rebound');
    setTimeout(() => panel.classList.remove('rebound'), 420);
  };
  /* 1) Maniglia e titolo (non i pulsanti): il foglio segue il dito. Qui il browser non scorre nulla (touch-action: none). */
  panel.addEventListener('pointerdown', e => {
    if (!phoneNow() || !e.isPrimary || e.button > 0 || !root.classList.contains('open')) return;
    if (!e.target.closest('.sheet-grab, .sheet-head') || e.target.closest('button, a, input')) return;
    begin(e.pointerId, e.clientX, e.clientY, e.timeStamp); st.pointer = true;
  });
  panel.addEventListener('pointermove', e => {
    if (!st || !st.pointer || e.pointerId !== st.id) return;
    move(e.clientX, e.clientY);     // niente setPointerCapture: il tocco è già legato all'elemento toccato, e spostarlo faceva arrivare un «lostpointercapture» che annullava il gesto
  });
  const pend = (e, cancel) => { if (st && st.pointer && e.pointerId === st.id) finish(e.timeStamp, cancel); };
  panel.addEventListener('pointerup', e => pend(e, false));
  panel.addEventListener('pointercancel', e => pend(e, true));
  /* 2) Dal contenuto: solo se è già in cima (in fondo per il foglio dall'alto) e si tira nel verso della chiusura.
        Con gli eventi touch si può fermare lo scorrimento del browser in quel solo caso; altrimenti l'elenco scorre come sempre. */
  const atEdge = () => dir === 'top' ? body.scrollTop + body.clientHeight >= body.scrollHeight - 1 : body.scrollTop <= 0;
  const inner = t => { for (let n = t; n && n !== body; n = n.parentElement) { if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollTop > 0) return true; } return false; };
  body.addEventListener('touchstart', e => {
    if (!phoneNow() || e.touches.length !== 1 || !root.classList.contains('open') || st) return;
    if (!atEdge() || inner(e.target) || e.target.closest('input[type="range"], textarea, .seg, [data-nodrag]')) return;
    const t = e.touches[0];
    begin(t.identifier, t.clientX, t.clientY, e.timeStamp); st.touch = true;
  }, {passive: true});
  body.addEventListener('touchmove', e => {
    if (!st || !st.touch) return;
    const t = [...e.touches].find(x => x.identifier === st.id); if (!t) return;
    if (!st.on && sign * (t.clientY - st.y0) < 0) { st = null; return; }      // si scorre il contenuto: non è una chiusura
    if (move(t.clientX, t.clientY) && e.cancelable) e.preventDefault();
  }, {passive: false});
  const tend = (e, cancel) => { if (st && st.touch) finish(e.timeStamp, cancel); };
  body.addEventListener('touchend', e => tend(e, false));
  body.addEventListener('touchcancel', e => tend(e, true));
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

/* Stato vuoto (componente .empty-state): icona, titolo, testo e, se serve, un'azione. */
export function emptyState({icon: name, title, text, action, onAction}) {
  const box = document.createElement('div');
  box.className = 'empty-state';
  if (name) { const t = document.createElement('template'); t.innerHTML = icon(name, 44); box.append(...t.content.children); }
  const h = document.createElement('p'); h.className = 'es-t'; h.textContent = title; box.append(h);
  if (text) { const p = document.createElement('p'); p.className = 'es-s'; p.textContent = text; box.append(p); }
  if (action) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn tinted'; b.textContent = action; b.addEventListener('click', () => onAction?.()); box.append(b); }
  return box;
}

/* Conferma (finestra al centro, sopra a tutto): mai cancellare in silenzio. Restituisce una promessa true/false. */
export function confirmDialog({title, text = '', ok = 'Elimina', cancel = 'Annulla', danger = true}) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'dlg'; wrap.setAttribute('role', 'alertdialog'); wrap.setAttribute('aria-modal', 'true');
    const scrim = document.createElement('div'); scrim.className = 'dlg-scrim';
    const box = document.createElement('div'); box.className = 'dlg-box';
    const t = document.createElement('p'); t.className = 'dlg-t'; t.textContent = title; t.id = 'dlg-t-' + Date.now(); wrap.setAttribute('aria-labelledby', t.id);
    const row = document.createElement('div'); row.className = 'dlg-btns';
    const no = document.createElement('button'); no.type = 'button'; no.className = 'dlg-no'; no.textContent = cancel;
    const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'dlg-yes' + (danger ? ' danger' : ''); yes.textContent = ok;
    row.append(no, yes); box.append(t);
    if (text) { const p = document.createElement('p'); p.className = 'dlg-s'; p.textContent = text; box.append(p); }
    box.append(row); wrap.append(scrim, box); document.body.append(wrap);
    const done = v => { document.removeEventListener('keydown', onKey, true); wrap.remove(); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    document.addEventListener('keydown', onKey, true);
    no.addEventListener('click', () => done(false)); scrim.addEventListener('click', () => done(false)); yes.addEventListener('click', () => done(true));
    no.focus();
  });
}
