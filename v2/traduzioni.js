/* Bibbia Studio · traduzioni (fase 5). Oltre alla Riveduta 2020 (dal servizio Google, invariata) ci sono le traduzioni libere
   in data/bibbie/<cartella>/<indice libro>.json: un array di capitoli, ciascuno un array di versetti (stringhe).
   Gli indici dei libri sono quelli di core/bible.js. Le note, i colori e i segnalibri restano legati al riferimento
   (libro, capitolo, versetto), quindi valgono in tutte le traduzioni. */
import * as store from './core/store.js';
import {openSheet} from './ui.js';

export const MAIN = 'rv2020';
const K_PRIMARY = 'margine.v2.trans', K_COMPARE = 'margine.v2.cmp';

/* Licenze e fonti verificate: vedi LICENZE-TRADUZIONI.md nella radice del repository */
export const LIST = [
  {id: 'rv2020', sigla: 'RV20', name: 'Riveduta 2020', dir: null, main: true,
    fonte: 'LaParola.net, letto dal servizio Google dell’utente (non incluso nei file dell’app).',
    licenza: 'Riveduta 2020 © ADI-Media. Non ridistribuita: resta nel servizio dell’utente.'},
  {id: 'dio', sigla: 'DIO', name: 'Diodati 1885', dir: 'dio', main: false, titoli: true,
    fonte: 'eBible.org, modulo ita1885 (USFM), contributo United Bible Societies. Testo di Giovanni Diodati (1641), rivisto nel 1821.',
    licenza: 'Pubblico dominio (etichetta «Public Domain» di eBible.org).'},
  {id: 'riv27', sigla: 'RIV27', name: 'Riveduta 1927', dir: 'riv27', main: false,
    fonte: 'eBible.org, modulo ita1927 (USFM), contributo Bible Society in Italy.',
    licenza: 'Pubblico dominio (etichetta «Public Domain» di eBible.org). Giovanni Luzzi, autore, morì nel 1948: in Italia l’opera è oltre i 70 anni dalla morte.'},
];
export const byId = id => LIST.find(t => t.id === id) || null;
export const nameOf = id => (byId(id) || LIST[0]).name;

/* ---------- Preferenze ---------- */
export const primary = () => { const v = store.get(K_PRIMARY, MAIN); return byId(v) ? v : MAIN; };
export const compare = () => { const v = store.get(K_COMPARE, ''); return byId(v) && v !== primary() ? v : null; };
export function setPrimary(id) { if (byId(id)) store.set(K_PRIMARY, id); }
export function setCompare(id) { store.set(K_COMPARE, id && byId(id) ? id : ''); }

/* ---------- Dati per libro ---------- */
const cache = new Map();       // «id|libro» → array di capitoli (dopo il caricamento) oppure Promise
const base = new URL('./data/bibbie/', import.meta.url);
export function load(id, b) {
  const t = byId(id);
  if (!t || t.main) return Promise.resolve(null);
  const key = id + '|' + b;
  const have = cache.get(key);
  if (have && Array.isArray(have)) return Promise.resolve(have);
  if (have) return have;
  const p = fetch(new URL(t.dir + '/' + b + '.json', base))
    .then(r => { if (!r.ok) throw Error('Testo non disponibile.'); return r.json(); })
    .then(data => { cache.set(key, data); return data; }, err => { cache.delete(key); throw err; });
  cache.set(key, p);
  return p;
}
/* Carica i libri che servono a un capitolo (traduzione principale e di confronto) */
export function ensure(b) {
  const ids = [primary(), compare()].filter(id => id && id !== MAIN);
  return Promise.all(ids.map(id => load(id, b).catch(() => null)));
}
const data = (id, b) => { const v = cache.get(id + '|' + b); return Array.isArray(v) ? v : null; };
/* Testo di un versetto dalla traduzione (vuoto se non ancora caricata o assente) */
export function textOf(id, b, c, n) { const d = data(id, b); return d && d[c - 1] && d[c - 1][n - 1] || ''; }
/* Numero di versetti del capitolo nella traduzione (null se non caricata) */
export function lenOf(id, b, c) { const d = data(id, b); return d && d[c - 1] ? d[c - 1].length : null; }
/* Vero se la numerazione della traduzione non coincide con la Riveduta 2020 in questo capitolo */
export function differs(id, b, c, rvCount) {
  const len = lenOf(id, b, c);
  return Boolean(id && id !== MAIN && len !== null && rvCount > 0 && len !== rvCount);
}

/* ---------- Fogli ---------- */
const rowBtn = () => { const b = document.createElement('button'); b.className = 'row'; return b; };
const sub = (t, quiet = false) => { const p = document.createElement('p'); p.className = 'sub' + (quiet ? ' quiet' : ''); p.textContent = t; return p; };

/* Foglio con l'elenco delle traduzioni; onPick(id) al tocco */
export function openTrans(onChange) {
  openSheet({title: 'Traduzione', build: ({body, close}) => {
    body.append(sub('Note, colori e segnalibri restano uguali in tutte le traduzioni.', true));
    for (const t of LIST) {
      const r = rowBtn();
      const name = document.createElement('span'); name.className = 'grow'; name.textContent = t.name;
      const tag = document.createElement('span'); tag.className = 'dim'; tag.textContent = t.sigla;
      r.append(name, tag);
      if (t.id === primary()) r.classList.add('on');
      r.addEventListener('click', () => { setPrimary(t.id); close(true); onChange && onChange(t.id); });
      body.append(r);
    }
    body.append(sub('La Riveduta 2020 resta quella predefinita.', true));
  }});
}
/* Foglio «Confronta con…»: una traduzione in grigio sotto la principale (telefono) o accanto (PC) */
export function openCompare(onChange) {
  openSheet({title: 'Confronta con…', build: ({body, close}) => {
    const choices = [['', 'Nessuna']].concat(LIST.filter(t => t.id !== primary()).map(t => [t.id, t.name + ' (' + t.sigla + ')']));
    for (const [id, label] of choices) {
      const r = rowBtn();
      const name = document.createElement('span'); name.className = 'grow'; name.textContent = label;
      r.append(name);
      if ((compare() || '') === id) r.classList.add('on');
      r.addEventListener('click', () => { setCompare(id); close(true); onChange && onChange(id || null); });
      body.append(r);
    }
    body.append(sub('Sul telefono la seconda traduzione va sotto ogni versetto; su iPad e PC (schermo largo) due colonne allineate.', true));
  }});
}
/* Crediti e licenze di tutte le traduzioni in uso */
export function openCredits() {
  openSheet({title: 'Crediti e licenze', build: ({body}) => {
    for (const t of LIST) {
      const g = document.createElement('div'); g.className = 'tr-credit';
      const h = document.createElement('p'); h.className = 'tr-credit-h'; h.textContent = t.name + ' · ' + t.sigla;
      const f = document.createElement('p'); f.textContent = 'Fonte: ' + t.fonte;
      const l = document.createElement('p'); l.textContent = 'Licenza: ' + t.licenza;
      g.append(h, f, l); body.append(g);
    }
    const o = document.createElement('div'); o.className = 'tr-credit';
    const oh = document.createElement('p'); oh.className = 'tr-credit-h'; oh.textContent = 'Altri materiali';
    const of = document.createElement('p'); of.textContent = 'Riferimenti incrociati: OpenBible.info (CC BY 4.0). Luoghi: OpenBible.info, Bible Geocoding Data.';
    const oi = document.createElement('p'); oi.textContent = 'Interlineare greco (Studio, in preparazione): STEPBible.org, TAGNT (CC BY 4.0).';
    o.append(oh, of, oi); body.append(o);
  }});
}
/* Righe «Traduzione», «Confronta con…» e «Crediti e licenze» dentro il foglio Aa */
export function appendAaRows(body, onChange) {
  const grp = document.createElement('div'); grp.className = 'grp';
  const l = document.createElement('p'); l.className = 'grp-l'; l.textContent = 'Traduzione';
  grp.append(l);
  const rows = [
    ['Traduzione', () => nameOf(primary()), () => openTrans(onChange)],
    ['Confronta con…', () => (compare() ? nameOf(compare()) : 'Nessuna'), () => openCompare(onChange)],
    ['Crediti e licenze', () => '', () => openCredits()],
  ];
  for (const [label, value, act] of rows) {
    const r = rowBtn(); r.classList.add('sw');
    const n = document.createElement('span'); n.className = 'grow'; n.textContent = label;
    const v = document.createElement('span'); v.className = 'dim'; v.textContent = value();
    r.append(n, v);
    r.addEventListener('click', act);
    grp.append(r);
  }
  body.append(grp);
}

/* Il CSS di questa funzione sta in traduzioni.css, caricato una volta sola */
export function injectCss() {
  if (typeof document === 'undefined' || document.getElementById('tr-css')) return;
  const l = document.createElement('link'); l.id = 'tr-css'; l.rel = 'stylesheet';
  l.href = new URL('./traduzioni.css', import.meta.url).href;
  document.head.append(l);
}
injectCss();
