/* Bibbia Studio · titoli di sezione (sopratitoli, come nelle Bibbie stampate).
   Fonti:
   - Riveduta 2020: dall'HTML di LaParola.net (servizio Google dell'utente). Parser in parseTitles(). Il capitolo analizzato
     non è conservato da core/chapters.js (vi salva solo il testo), quindi i titoli si leggono con una richiesta in più,
     una sola volta per capitolo, e si tengono nel database «margine-v2-titoli».
   - Diodati 1885: dai file USFM di eBible.org (\s, \s1, \s2), in data/bibbie/dio/titoli/<indice>.json.
   - Riveduta 1927: il file USFM di eBible.org non contiene titoli di sezione: nessun dato, nessuna richiesta.
   Non si inventa nessun titolo: se una fonte non li ha, il testo resta senza. */
import * as store from '../v2/core/store.js';
import * as api from '../v2/core/api.js';
import {names, lapRef} from '../v2/core/bible.js';
const byId=id=>id==='dio'?{dir:'dio',titoli:true}:null;

/* versione del parser: le voci salvate con un parser precedente (senza titoli della Riveduta 2020) si rileggono */
export const PARSER = 2;
const K_TIT = 'margine.v2.titoli';
const DB = 'margine-v2-titoli', STORE = 'titoli';
const base = new URL('../v2/data/bibbie/', import.meta.url);

/* Interruttore «Titoli di sezione» (acceso di serie) */
export const enabled = () => store.get(K_TIT) !== '0';
export function setEnabled(on) { store.set(K_TIT, on ? '1' : '0'); }

/* ---- Parser dell'HTML di LaParola.net ----
   Dentro #brano raccoglie ogni elemento h1–h6, o con class/id che contiene «tit», «head», «sez» o «pericop»,
   che NON contenga un numero di versetto. Il titolo va al primo versetto che segue in ordine di documento.
   Ignora il testo vuoto, i numeri e l'intestazione del capitolo («Giovanni 3»). Restituisce {«libro.cap.vers»: [titoli]}. */
const VERSE_RX = /tit|head|sez|pericop/i;
const isVerseMark = el => el.tagName === 'STRONG' && /^\d+$/.test(el.textContent.trim());
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
export function parseTitles(html, book, ch) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = doc.querySelector('#brano');
  const result = {};
  if (!root) return result;
  const chapterHead = t => {
    const name = names[book] || '';
    return t === name + ' ' + ch || t === name || (t.startsWith(name + ' ') && /^\D*\s\d+$/.test(t));
  };
  const isCandidate = el => /^H[1-6]$/.test(el.tagName) || VERSE_RX.test(el.getAttribute('class') || '') || VERSE_RX.test(el.id || '');
  const hasVerse = el => [...el.querySelectorAll('strong')].some(isVerseMark);
  /* Riveduta 2020 su LaParola: il titolo è un <i> all'inizio di un <p>, seguito da <br> e dalla riga dei paralleli «(Matteo 3:13-17; …)».
     Il corsivo dentro i versetti (citazioni) ha testo prima di sé nel paragrafo, quindi non conta. */
  const blank = n => n.nodeType === 3 && !n.textContent.trim();
  const isSectionItalic = el => {
    if (el.tagName !== 'I' || !el.parentElement || el.parentElement.tagName !== 'P') return false;
    let p = el.previousSibling; while (p && blank(p)) p = p.previousSibling;
    if (p) return false;
    let n = el.nextSibling; while (n && blank(n)) n = n.nextSibling;
    return Boolean(n && n.nodeType === 1 && n.tagName === 'BR');
  };
  let pending = [];
  const visit = el => {
    for (const node of el.childNodes) {
      if (node.nodeType !== 1) continue;
      if (/^(SCRIPT|STYLE|NOSCRIPT)$/.test(node.tagName)) continue;
      if (isVerseMark(node)) {
        const id = book + '.' + ch + '.' + Number(node.textContent.trim());
        if (pending.length) { (result[id] ||= []).push(...pending); pending = []; }
        continue;
      }
      if (isSectionItalic(node)) {
        const t = clean(node.textContent);
        if (t && !pending.includes(t)) pending.push(t);
        continue;
      }
      if (isCandidate(node) && !hasVerse(node)) {
        const t = clean(node.textContent);
        if (t && !/^\d+$/.test(t) && !chapterHead(t) && !pending.includes(t)) pending.push(t);
        continue;   // il titolo non si scende dentro: niente doppioni
      }
      visit(node);
    }
  };
  visit(root);
  return result;
}

/* ---- Cache IndexedDB (Riveduta 2020): chiave «libro.cap», valore {titoli, salvato} ---- */
let dbP;
function open() {
  return dbP || (dbP = new Promise(resolve => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  }));
}
async function idbGet(key) {
  const db = await open();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const req = db.transaction(STORE).objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result && req.result.p === PARSER && req.result.titoli ? req.result.titoli : null);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
async function idbPut(key, titoli) {
  const db = await open();
  if (!db) return;
  try { db.transaction(STORE, 'readwrite').objectStore(STORE).put({titoli, p: PARSER, salvato: Date.now()}, key); } catch { /* ok */ }
}

/* ---- Caricamento e lettura sincrona ---- */
const rvMaps = {};       // «b.c» → {«libro.cap.vers»: [titoli]}
const rvBusy = new Map();
const dataMaps = {};     // «id|libro» → {«libro.cap.vers»: [titoli]}
const dataBusy = new Map();

/* Titoli della Riveduta 2020 per un capitolo: cache, poi (se collegati e online) una richiesta in più, una sola volta */
export function prepareRv(b, c) {
  const key = b + '.' + c;
  if (rvMaps[key]) return Promise.resolve(rvMaps[key]);
  if (rvBusy.has(key)) return rvBusy.get(key);
  const p = (async () => {
    const saved = await idbGet(key);
    if (saved) { rvMaps[key] = saved; return saved; }
    if (!api.isConfigured() || navigator.onLine === false) return {};
    const html = await api.call('chapter', lapRef(b, c));
    const map = parseTitles(html, b, c);
    rvMaps[key] = map;
    idbPut(key, map);
    return map;
  })().catch(() => ({})).finally(() => rvBusy.delete(key));
  rvBusy.set(key, p);
  return p;
}

/* Titoli di una traduzione libera (file data/bibbie/<cartella>/titoli/<libro>.json); solo dove la fonte li ha */
export function prepareData(id, b) {
  const t = byId(id);
  if (!t || t.main || !t.titoli) return Promise.resolve({});
  const key = id + '|' + b;
  if (dataMaps[key]) return Promise.resolve(dataMaps[key]);
  if (dataBusy.has(key)) return dataBusy.get(key);
  const p = fetch(new URL(t.dir + '/titoli/' + b + '.json', base))
    .then(r => { if (!r.ok) throw Error('Titoli non disponibili.'); return r.json(); })
    .then(chapters => {
      const map = {};
      chapters.forEach((ch, ci) => { for (const [v, list] of Object.entries(ch)) map[b + '.' + (ci + 1) + '.' + v] = list; });
      dataMaps[key] = map;
      return map;
    })
    .catch(() => ({}))
    .finally(() => dataBusy.delete(key));
  dataBusy.set(key, p);
  return p;
}

/* Prepara i titoli della traduzione principale per un capitolo (un solo punto d'ingresso) */
export function prepare(id, b, c) {
  if (!enabled()) return Promise.resolve({});
  if (id === 'rv2020') return prepareRv(b, c);
  return prepareData(id, b);
}

/* Titoli del capitolo già pronti: «libro.cap.vers» → [titoli]. Vuoto se non ancora caricati o disattivati. */
export function mapFor(id, b, c) {
  if (!enabled()) return {};
  if (id === 'rv2020') return rvMaps[b + '.' + c] || {};
  const m = dataMaps[id + '|' + b] || {};
  const pre = b + '.' + c + '.', out = {};
  for (const k of Object.keys(m)) if (k.startsWith(pre)) out[k] = m[k];
  return out;
}
