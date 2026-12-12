/* Atlante biblico: dodici tavole di Biblica (open maps, CC BY-SA 4.0), tradotte e adattate in italiano.
   Le immagini sono in img/atlante/<id>.webp (1800 px), le miniature in img/atlante/thumb/. Qui: elenco con miniature e vista a schermo intero
   (pizzico per ingrandire, trascinamento, doppio tocco, pulsante «Tutta»). Nessun righello.
   Il modulo non tocca il DOM all'import: si carica in modo pigro da mondo.js. */

/* Attribuzione obbligatoria (CC BY-SA 4.0): mostrata nell'atlante e nelle Impostazioni (vedi mondo.js) */
export const ATTRIBUZIONE = 'Mappe tradotte e adattate da Bibbia Studio. L’opera originale di Biblica, Inc. è disponibile gratuitamente su www.biblica.com e open.bible. Licenza CC BY-SA 4.0';

const TAVOLE = [
  {id: 'OT012', titolo: 'Il viaggio di Abramo verso Canaan', sottotitolo: 'Antico Testamento · Genesi 11–12'},
  {id: 'OT030', titolo: 'Possibili vie dell’Esodo', sottotitolo: 'Antico Testamento · Esodo; Numeri 33'},
  {id: 'OT053', titolo: 'Le tribù d’Israele in Canaan', sottotitolo: 'Antico Testamento · Giosuè 13–19'},
  {id: 'OT125', titolo: 'Roboamo, Geroboamo e il regno diviso', sottotitolo: 'Antico Testamento · 1 Re 12; 2 Cronache 10'},
  {id: 'NT001', titolo: 'L’impero romano al tempo di Gesù', sottotitolo: 'Vangeli · Luca 2:1; Matteo 2'},
  {id: 'NT003', titolo: 'Divisione politica della Terra promessa', sottotitolo: 'Vangeli · Luca 3:1; Matteo 14:1'},
  {id: 'NT005', titolo: 'La Galilea al tempo di Gesù', sottotitolo: 'Vangeli · Nazaret, Cafarnao, mar di Galilea'},
  {id: 'NT006', titolo: 'La Giudea al tempo di Gesù', sottotitolo: 'Vangeli · Gerusalemme, Betlemme, Gerico'},
  {id: 'NT007', titolo: 'Gerusalemme al tempo di Gesù', sottotitolo: 'Vangeli · Giovanni 5; Luca 19'},
  {id: 'NT008', titolo: 'Il monte del Tempio di Erode', sottotitolo: 'Vangeli e Atti · Giovanni 2; Atti 21'},
  {id: 'NT024', titolo: 'I viaggi di Paolo', sottotitolo: 'Atti degli apostoli · Atti 13–21'},
  {id: 'NT048', titolo: 'Il viaggio di Paolo verso Roma', sottotitolo: 'Atti degli apostoli · Atti 27–28'},
];

const MAX = 5;                                   // ingrandimento massimo
const url = id => new URL(`../img/atlante/${id}.webp`, import.meta.url).href;
const thumb = id => new URL(`../img/atlante/thumb/${id}.webp`, import.meta.url).href;   // miniature da 288 px per l'elenco (pochi KB ciascuna)
const el = (tag, cls, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
};
const txt = s => document.createTextNode(s);

/* ---------- elenco: miniature caricate solo quando entrano nello schermo ---------- */
export function elencoTavole({onOpen} = {}) {
  const rows = el('div', 'rows f-atl-rows');
  TAVOLE.forEach((tv, i) => {
    const img = el('img', '', {src: thumb(tv.id), alt: '', loading: 'lazy', decoding: 'async', width: '72', height: '54'});
    const btn = el('button', 'row f-atl-row', {type: 'button', 'data-id': tv.id},
      el('span', 'f-atl-thumb', {}, img),
      el('span', 'row-main', {}, el('b', '', {}, txt(`${i + 1}. ${tv.titolo}`)), el('small', '', {}, txt(tv.sottotitolo))));
    btn.addEventListener('click', () => onOpen?.(tv.id));
    rows.append(btn);
  });
  return rows;
}

/* ---------- vista a schermo intero di una tavola ---------- */
/* restituisce {resize, close}, oppure null se l'id non esiste */
export function apriTavola(container, id) {
  const tv = TAVOLE.find(t => t.id === id);
  if (!tv) return null;
  const img = el('img', 'f-atl-img', {src: url(tv.id), alt: tv.titolo, draggable: 'false'});
  img.decoding = 'async';
  const stage = el('div', 'f-atl-stage', {role: 'img', 'aria-label': tv.titolo, 'data-zoom': '1'}, img);
  const fail = el('p', 'f-atl-note', {hidden: ''}, txt('La tavola non si è caricata: riprova con la rete attiva.'));
  const bTutta = el('button', 'f-atl-btn', {type: 'button', 'aria-label': 'Mostra tutta la tavola'}, txt('Tutta'));
  const bMeno = el('button', 'f-atl-btn f-atl-round', {type: 'button', 'aria-label': 'Riduci'}, txt('−'));
  const bPiu = el('button', 'f-atl-btn f-atl-round', {type: 'button', 'aria-label': 'Ingrandisci'}, txt('+'));
  const bar = el('div', 'f-atl-bar', {}, bTutta, bMeno, bPiu);
  const attr = el('p', 'f-atl-attrib', {}, txt(ATTRIBUZIONE));
  const head = el('div', 'f-atl-head', {}, el('h3', 'f-atl-title', {}, txt(tv.titolo)), el('p', 'f-atl-sub', {}, txt(tv.sottotitolo)));
  const hint = el('p', 'f-atl-hint', {role: 'status'}, txt('Pizzica per ingrandire'));
  stage.append(hint);
  const frame = el('div', 'f-atl-frame', {}, stage, bar, attr);
  container.replaceChildren(el('div', 'f-atl-tv', {}, head, frame, fail));

  const st = {s: 1, x: 0, y: 0, pts: new Map(), pinch: null, lastTap: null, down: null};
  const W = () => stage.clientWidth, Hh = () => stage.clientHeight;
  const apply = () => {
    st.s = Math.min(MAX, Math.max(1, st.s));
    st.x = Math.min(0, Math.max(W() * (1 - st.s), st.x));
    st.y = Math.min(0, Math.max(Hh() * (1 - st.s), st.y));
    img.style.transform = `translate(${st.x}px, ${st.y}px) scale(${st.s})`;
    stage.dataset.zoom = st.s.toFixed(2);
    stage.classList.toggle('is-zoomed', st.s > 1.01);
  };
  /* ingrandisce o riduce attorno al punto (px, py) dello schermo, che resta fermo */
  const zoomAt = (px, py, s2) => {
    const r = stage.getBoundingClientRect();
    const x = px - r.left, y = py - r.top, k = Math.min(MAX, Math.max(1, s2)) / st.s;
    st.x = x - (x - st.x) * k;
    st.y = y - (y - st.y) * k;
    st.s *= k;
    apply();
  };
  const fit = () => { st.s = 1; st.x = 0; st.y = 0; apply(); };
  const stepZoom = f => { const r = stage.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, st.s * f); };
  const dist = () => { const [a, b] = [...st.pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const mid = () => { const [a, b] = [...st.pts.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2]; };

  const dropHint = () => { if (hint.isConnected) { hint.classList.add('gone'); setTimeout(() => hint.remove(), 260); } };
  const onDown = e => {
    dropHint();
    stage.setPointerCapture?.(e.pointerId);
    st.pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (st.pts.size === 1) { st.down = {x: e.clientX, y: e.clientY, t: performance.now(), moved: false}; st.pinch = null; }
    else if (st.pts.size === 2) { st.pinch = {d0: dist()}; st.down = null; }
  };
  const onMove = e => {
    if (!st.pts.has(e.pointerId)) return;
    const prev = st.pts.get(e.pointerId);
    st.pts.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (st.pts.size === 2 && st.pinch) {
      const [mx, my] = mid(), d = dist();
      zoomAt(mx, my, st.s * d / st.pinch.d0);
      st.pinch.d0 = d;                                 // riferimento aggiornato a ogni passo: zoom continuo
    } else if (st.pts.size === 1 && st.s > 1.01) {
      st.x += e.clientX - prev.x; st.y += e.clientY - prev.y;
      apply();
    }
    if (st.down && Math.hypot(e.clientX - st.down.x, e.clientY - st.down.y) > 10) st.down.moved = true;
  };
  const onUp = e => {
    const wasOne = st.pts.size === 1;
    st.pts.delete(e.pointerId);
    if (wasOne && st.down && !st.down.moved && performance.now() - st.down.t < 300) {
      const now = performance.now(), lt = st.lastTap;
      if (lt && now - lt.t < 320 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 30) {
        st.lastTap = null;
        if (st.s > 1.01) fit(); else zoomAt(e.clientX, e.clientY, 2.5);
      } else st.lastTap = {t: now, x: e.clientX, y: e.clientY};
    }
    if (st.pts.size < 2) st.pinch = null;
    if (st.pts.size === 0) st.down = null;
    if (st.pts.size === 1) { const [p] = st.pts.values(); st.down = {x: p.x, y: p.y, t: 0, moved: true}; }
  };
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('wheel', e => { dropHint(); e.preventDefault(); zoomAt(e.clientX, e.clientY, st.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, {passive: false});
  bTutta.addEventListener('click', () => { dropHint(); fit(); });
  bMeno.addEventListener('click', () => { dropHint(); stepZoom(1 / 1.5); });
  bPiu.addEventListener('click', () => { dropHint(); stepZoom(1.5); });
  img.addEventListener('error', () => { fail.hidden = false; });

  /* la larghezza piena dà l'altezza della tavola, secondo le proporzioni dell'immagine */
  const resize = () => {
    const ratio = img.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.75;
    stage.style.height = Math.round(stage.clientWidth * ratio) + 'px';
    if (!opened && img.naturalWidth) { opened = true; st.s = 2; st.x = W() * (1 - 2) / 2; st.y = Hh() * (1 - 2) / 2; }   // si apre a 2x, centrata
    apply();
  };
  let opened = false;
  img.addEventListener('load', resize);
  if (img.complete && img.naturalWidth) resize();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(stage);
  resize();
  return {
    resize,
    close() { ro?.disconnect(); container.replaceChildren(); },
  };
}

export {TAVOLE};
