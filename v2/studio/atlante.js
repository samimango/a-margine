/* Studio · atlante tradizionale (dodici tavole Biblica, CC BY-SA 4.0) e atlante interattivo (mappa).
   Il codice è quello della vecchia app, importato dalla radice senza modifiche: js/features/mondo-*.js.
   Le immagini delle tavole stanno in img/atlante/ (servite da ../img/atlante/ nella radice del sito). */
import {h} from '../core/dom.js';
import {parseRef, sectionOf} from '../core/bible.js';
import {elencoTavole, apriTavola, ATTRIBUZIONE} from '../../js/features/mondo-atlante.js';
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
export function tavole(body) {
  css('../../css/f-atlante.css');
  const list = elencoTavole({onOpen: id => show(id)});
  const view = h('div', {class: 'st-tv-view'});
  const inner = h('div');
  view.hidden = true;
  const back = h('button', {class: 'st-action', type: 'button', text: '‹ Tutte le tavole', on: {click: () => {
    inner.replaceChildren(); view.hidden = true; list.hidden = false;
  }}});
  view.append(back, inner);
  function show(id) {
    list.hidden = true;
    view.hidden = false;
    apriTavola(inner, id);
  }
  body.append(list, view);
  return h('p', {class: 'st-credit', text: ATTRIBUZIONE});
}

/* ---------- Atlante interattivo ---------- */
/* Mappa con i luoghi toccabili. luogo: id da aprire centrato; restituisce la funzione per chiudere la mappa */
export function mappa(body, ctx, {luogo} = {}) {
  css('../../css/f-mondo.css');
  const box = h('div', {class: 'st-map'});
  const card = h('div', {class: 'st-map-card', 'aria-live': 'polite'});
  body.append(box, card);
  let map = null, gone = false;
  Promise.all([dati.places(), import('../../js/features/mondo-mappa.js')]).then(([places, mod]) => {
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
