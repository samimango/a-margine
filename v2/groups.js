import {h} from './core/dom.js';
import {names, abbr} from './core/bible.js';

/* Gruppi di libri per le copertine e i quadrati-icona: Pentateuco, Storici, Poetici, Profeti, Vangeli, Lettere, Apocalisse.
   (Atti sta con i Vangeli: stessa mano, Luca.) Solo dati: i colori sono nel CSS (.g-<id>). */
export const GROUPS = [
  {id: 'pent', label: 'Pentateuco', from: 0, to: 4},
  {id: 'stor', label: 'Libri storici', from: 5, to: 16},
  {id: 'poet', label: 'Libri poetici', from: 17, to: 21},
  {id: 'prof', label: 'Profeti', from: 22, to: 38},
  {id: 'vang', label: 'Vangeli e Atti', from: 39, to: 43},
  {id: 'lett', label: 'Lettere', from: 44, to: 64},
  {id: 'apoc', label: 'Apocalisse', from: 65, to: 65},
];
export const groupOf = b => GROUPS.find(g => b >= g.from && b <= g.to) || GROUPS[0];

/* Copertina tipografica in CSS: colore per gruppo di libri, nome in serif sul piatto, abbreviazione sul dorso */
export const bookCover = b => h('span', {class: 'bk-cover g-' + groupOf(b).id, 'aria-hidden': 'true'},
  h('span', {class: 'bk-spine', text: abbr[b]}),
  h('span', {class: 'bk-face'}, h('span', {class: 'bk-name' + (names[b].length > 9 ? ' long' : ''), text: names[b]})));
