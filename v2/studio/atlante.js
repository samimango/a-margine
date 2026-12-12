/* Studio · atlante tradizionale (dodici tavole Biblica, CC BY-SA 4.0) e atlante interattivo (mappa).
   Il codice è copiato da js/features/mondo-*.js della vecchia app (v2/features/).
   Le immagini delle tavole stanno in img/atlante/ (servite da ../img/atlante/ dentro v2/). */
import {h} from '../core/dom.js';
import {parseRef, sectionOf} from '../core/bible.js';
import {elencoTavole, apriTavola, ATTRIBUZIONE} from '../features/mondo-atlante.js';
import * as dati from './dati.js';
import {luogoPage} from './schede.js';

/* Fogli di stile della vecchia app per le tavole e la mappa: caricati una sola volta */
const loaded = new Set();
export function css(rel) {
  const href = new URL(rel, import.meta.url).href;
  if (loaded.has(href)) return;
  loaded.add(href);
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = href;
  document.head.append(l);
}

/* ---------- Atlante tradizionale ---------- */
export function tavole(body) {   // mette nel corpo l'elenco (con l'attribuzione) e la tavola aperta
  css('../css/f-atlante.css');
  const list = elencoTavole({onOpen: id => show(id)});
  const credit = h('p', {class: 'st-credit', text: ATTRIBUZIONE});   // solo nell'elenco: la tavola ha già la sua attribuzione
  const listBox = h('div', {}, list, credit);
  const view = h('div', {class: 'st-tv-view'});
  const inner = h('div');
  view.hidden = true;
  const back = h('button', {class: 'st-action', type: 'button', text: '‹ Tutte le tavole', on: {click: () => {
    inner.replaceChildren(); view.hidden = true; listBox.hidden = false;
  }}});
  view.append(back, inner);
  function show(id) {
    listBox.hidden = true;
    view.hidden = false;
    apriTavola(inner, id);
  }
  body.append(listBox, view);
}

/* ---------- Atlante interattivo ---------- */
/* Mappa con i luoghi toccabili. luogo: id da aprire centrato; restituisce la funzione per chiudere la mappa */
export function mappa(body, ctx, {luogo} = {}) {
  css('../css/f-mondo.css');
  const box = h('div', {class: 'st-map'});
  const card = h('div', {class: 'st-map-card', 'aria-live': 'polite'});
  const credit = h('p', {class: 'st-map-credit', text: 'Luoghi: OpenBible.info (CC BY 4.0)'});   // riga fissa sotto la mappa
  body.append(box, credit, card);
  let map = null, gone = false;
  Promise.all([dati.places(), import('../features/mondo-mappa.js')]).then(([places, mod]) => {
    if (gone) return;
    map = mod.createMap({
      places,
      bible: {parseRef, sectionOf},
      reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onSelect: p => showPlace(p),
    });
    box.append(map.el);
    requestAnimationFrame(() => { map.resize(); if (luogo) map.flyToPlace(luogo); });
    if (luogo) {
      const p = places.find(x => x.id === luogo);
      if (p) showPlace(p);
    }
  }).catch(err => {
    console.error('mappa', err);
    box.replaceChildren(h('p', {class: 'st-hint', text: 'La mappa non si è caricata. Riprova con la rete attiva.'}));
  });
  function showPlace(p) {
    card.replaceChildren(luogoPage(p, ctx));
  }
  return () => { gone = true; map?.destroy?.(); };
}
