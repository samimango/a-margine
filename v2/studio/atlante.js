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
  const chips = h('div', {class: 'st-viaggi', role: 'group', 'aria-label': 'Luoghi o viaggi'});
  const box = h('div', {class: 'st-map'});
  const card = h('div', {class: 'st-map-card', 'aria-live': 'polite'});
  const credit = h('p', {class: 'st-map-credit', text: 'Luoghi: OpenBible.info (CC BY 4.0)'});   // riga fissa sotto la mappa
  body.append(chips, box, credit, card);
  let map = null, gone = false, places = [], current = null;
  Promise.all([dati.places(), import('../features/mondo-mappa.js'), dati.viaggi().catch(() => [])]).then(([pl, mod, viaggi]) => {
    if (gone) return;
    places = pl;
    map = mod.createMap({
      places,
      bible: {parseRef, sectionOf},
      reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onSelect: p => showPlace(p),
    });
    box.append(map.el);
    drawChips(viaggi);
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
  /* «Luoghi» (tutti i punti) oppure un viaggio: la linea con le tappe numerate e, sotto, l'elenco con i passi */
  function drawChips(viaggi) {
    if (!viaggi.length) return;
    const mk = (label, id) => h('button', {class: 'chip-pill st-viaggio', type: 'button', 'aria-pressed': String(current === id), 'data-viaggio': id || 'luoghi', text: label,
      on: {click: () => { current = id; for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.viaggio === (id || 'luoghi'))); id ? showJourney(viaggi.find(v => v.id === id)) : clearJourney(); }}});
    chips.replaceChildren(mk('Luoghi', null), ...viaggi.map(v => mk(v.breve || v.nome, v.id)));
  }
  function clearJourney() { map.setRoute(null); map.home(); card.replaceChildren(); }
  function showJourney(v) {
    const stops = v.tappe.map(t => ({...t, p: places.find(x => x.id === t.luogo)})).filter(t => t.p);
    const rows = [];
    const focus = (i, fly = true) => {
      rows.forEach((r, k) => r.classList.toggle('on', k === i));
      map.focusStop(i, fly ? {lon: stops[i].p.lon, lat: stops[i].p.lat} : null);
    };
    map.setRoute(stops.map(t => ({id: t.p.id, lon: t.p.lon, lat: t.p.lat})), {incerto: Boolean(v.incerto), onStop: i => { focus(i, false); rows[i].scrollIntoView({block: 'nearest', behavior: 'smooth'}); }});
    const list = h('ol', {class: 'list-group st-tappe'});
    stops.forEach((t, i) => {
      const ref = parseRef(t.rif);
      const row = h('li', {class: 'st-tappa'},
        h('button', {class: 'st-tappa-main', type: 'button', 'aria-label': 'Tappa ' + (i + 1) + ': ' + t.p.nome_it + '. Mostra sulla mappa', on: {click: () => { focus(i); box.scrollIntoView({block: 'nearest', behavior: 'smooth'}); }}},
          h('span', {class: 'st-tappa-n', 'aria-hidden': 'true', text: String(i + 1)}),
          h('span', {class: 'st-tappa-t'}, h('b', {text: t.p.nome_it}), h('span', {text: t.testo}))),
        ref ? h('button', {class: 'st-ref st-tappa-ref', type: 'button', text: t.rif, 'aria-label': 'Apri ' + t.rif + ' nella Bibbia', on: {click: () => ctx.openRef(ref.book, ref.ch, ref.v1 || 1)}})
            : h('span', {class: 'st-ref st-ref-plain', text: t.rif}));
      rows.push(row); list.append(row);
    });
    card.replaceChildren(h('article', {class: 'st-entry st-viaggio-card'},
      h('h2', {class: 'st-viaggio-t', text: v.nome}),
      h('p', {class: 'st-viaggio-s', text: v.chi + ' · ' + v.anni}),
      v.nota_anni ? h('p', {class: 'st-viaggio-n', text: v.nota_anni}) : null,
      h('p', {class: 'list-group-l', text: stops.length + ' tappe'}), list,
      h('p', {class: 'list-group-f', text: 'Tappe e passi dal testo biblico. La linea unisce le tappe in linea retta: non è la strada percorsa.'})));
  }
  return () => { gone = true; map?.destroy?.(); };
}
