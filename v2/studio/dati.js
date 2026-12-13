/* Studio · dati in sola lettura (luoghi, personaggi, misure, libri) e registro delle schede consultate.
   I file JSON stanno tutti in v2/data (così funzionano offline con il service worker di v2).
   Caricati una sola volta, al bisogno. */
import * as store from '../core/store.js';

const FILES = {
  places: new URL('../data/places.json', import.meta.url),
  people: new URL('../data/people.json', import.meta.url),
  measures: new URL('../data/measures.json', import.meta.url),
  books: new URL('../data/books.json', import.meta.url),
  viaggi: new URL('../data/viaggi.json', import.meta.url),
};
const cache = {};
function load(name) {
  return cache[name] ??= fetch(FILES[name]).then(r => { if (!r.ok) throw Error(name + ' ' + r.status); return r.json(); })
    .catch(e => { delete cache[name]; throw e; });
}
export const places = () => load('places');
export const people = () => load('people');
export const measures = () => load('measures');
export const books = () => load('books');
export const viaggi = () => load('viaggi');

/* Schede consultate (per la Home): [{kind, id, title, t}], le più recenti in testa */
export const K_RECENT = 'margine.v2.studio.recenti';
export function recents() {
  return store.getJson(K_RECENT, [], 'array')
    .filter(x => x && typeof x.kind === 'string' && typeof x.id === 'string' && typeof x.title === 'string')
    .slice(0, 5);
}
export function remember(kind, id, title) {
  const list = recents().filter(x => !(x.kind === kind && x.id === id));
  store.setJson(K_RECENT, [{kind, id, title, t: Date.now()}, ...list].slice(0, 8));
}
