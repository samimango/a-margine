/* Bibbia offline (Bibbia Studio v2): scarica in sottofondo tutti i capitoli della Riveduta 2020.
   Il testo arriva dal servizio Google dell'utente, come i capitoli letti: stessa cache IndexedDB «margine-cache»
   (store «chapters», valore {text, saved}) e stessa cache dei titoli «margine-v2-titoli» (store «titoli», valore {titoli, salvato}).
   Differenza rispetto a chapters.fetchChapter: una sola richiesta per capitolo, da cui si ricavano testo e titoli
   (fetchChapter non espone la risposta HTML e titoli.js ne farebbe una seconda). core/ non viene toccato.
   Stato in localStorage «margine.v2.offline»: {state, next, done, total, bytes, missing, avg, owner, beat, msg}. */
import * as store from './core/store.js';
import * as api from './core/api.js';
import * as chapters from './core/chapters.js';
import {on, emit} from './core/bus.js';
import {counts, lapRef} from './core/bible.js';
import {parseTitles, PARSER} from './titoli.js';
import {h} from './core/dom.js';

const K = 'margine.v2.offline';
const CHAP_DB = 'margine-cache', CHAP_STORE = 'chapters';
const TIT_DB = 'margine-v2-titoli', TIT_STORE = 'titoli';
const KK = 'margine.v2.offline.keys';        // capitoli scaricati da questa funzione (gli altri sono letti online e non si toccano)
const ownKeys = () => { const a = store.getJson(KK, [], 'array'); return Array.isArray(a) ? a : []; };
const ME = Math.random().toString(36).slice(2);
const LEASE_MS = 20000;                     // una scheda che non dà segni di vita per 20 s non blocca le altre
const RETRY_LATER_MS = 60000;               // dopo errori ripetuti, un nuovo tentativo automatico

/* Parametri di prova (impostati solo dai test): {limit, gap:[min,max], retry:[ms,…]} */
const TEST = () => globalThis.__offlineTest || {};

/* Tutti i capitoli, nell'ordine della Bibbia: 1.189 */
const ALL = [];
counts.forEach((n, b) => { for (let c = 1; c <= n; c++) ALL.push({b, c, key: b + '.' + c}); });
export const TOTAL = ALL.length;
const plan = () => (TEST().limit ? ALL.slice(0, TEST().limit) : ALL);
const rnd = ([a, b]) => a + Math.random() * (b - a);
const gapMs = () => rnd(TEST().gap || [300, 600]);
const retryMs = i => (TEST().retry || [1000, 2000, 4000])[i];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nf = n => Number(n).toLocaleString('it-IT');
const mb = bytes => (bytes / 1048576).toLocaleString('it-IT', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + ' MB';
const fmtDur = ms => {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min';
};
const QUOTA_MSG = 'Il servizio Google ha raggiunto il limite di richieste di oggi. Il download si ferma qui: riprendi domani, il testo già scaricato resta sul dispositivo.';
const AUTH_MSG = 'La chiave del servizio non è accettata. Ricollega Google da Impostazioni › Account Google.';
const QUOTA_RX = /quota|too many times|service invoked|limite/i;

/* ---------- Stato ---------- */
const get = () => store.getJson(K, {}, 'object') || {};
function set(patch) {
  const next = {...get(), ...patch};
  store.setJson(K, next);
  emit('offline:changed', next);
  return next;
}

/* Testo della riga di stato: «Non scaricata», «1.034 di 1.189 capitoli», «Scaricata · 5,1 MB» */
export function statusText() {
  const s = get(), total = s.total || TOTAL, done = s.done || 0;
  if (s.state === 'done') return 'Pronta offline · ' + mb(s.bytes || 0);
  if (!done) return 'Non scaricata';
  return nf(done) + ' di ' + nf(total) + ' capitoli';
}

/* Riga (Home o Aa) che mostra lo stato e si aggiorna finché è nel documento */
export function bindStatus(el) {
  let unsub = () => {};
  const paint = () => { if (!el.isConnected) { unsub(); return; } el.textContent = statusText(); };
  unsub = on('offline:changed', paint);
  el.textContent = statusText();
  return el;
}

/* ---------- Cache IndexedDB (stesso nome, stesso store e stessa versione delle cache dei moduli esistenti) ---------- */
const dbs = {};
function openDb(name, store) {
  if (dbs[name]) return dbs[name];
  dbs[name] = new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { delete dbs[name]; reject(req.error); };
  });
  return dbs[name];
}
async function idbPut(name, store, key, value) {
  const db = await openDb(name, store);
  await new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error || Error('Salvataggio non riuscito.'));
  });
}
async function idbDelete(name, store, keys) {
  const db = await openDb(name, store);
  await new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    keys.forEach(k => tx.objectStore(store).delete(k));
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error || Error('Eliminazione non riuscita.'));
  });
}

/* ---------- Un capitolo: una richiesta, testo e titoli ---------- */
const enc = s => new TextEncoder().encode(JSON.stringify(s)).length;
async function grab(b, c, key) {
  const html = await api.call('chapter', lapRef(b, c));
  let text;
  try { text = chapters.parseChapter(html, b, c); } catch (err) { throw Object.assign(err, {skip: true}); }
  const titles = parseTitles(html, b, c);
  await idbPut(CHAP_DB, CHAP_STORE, key, {text, saved: Date.now()});
  await idbPut(TIT_DB, TIT_STORE, key, {titoli: titles, p: PARSER, salvato: Date.now()});
  const mine = ownKeys(); if (!mine.includes(key)) { mine.push(key); store.setJson(KK, mine); }
  return enc(text) + enc(titles);
}
/* Tre nuovi tentativi con attesa crescente; quota e chiave non si ritentano; riferimento rifiutato o senza versetti si salta */
async function fetchOne(b, c, key) {
  let lastErr = null;
  for (let attempt = 0; attempt <= 3; attempt++) {
    if (attempt) await sleep(retryMs(attempt - 1));
    if (navigator.onLine === false) throw Object.assign(Error('offline'), {offline: true});
    try {
      return await grab(b, c, key);
    } catch (err) {
      if (err.skip || api.isInvalid(err)) throw Object.assign(err, {skip: true});
      if (err.offline) throw err;
      if (api.isAuthError(err)) throw Object.assign(err, {kind: 'auth'});
      if (QUOTA_RX.test(err && err.message || '')) throw Object.assign(err, {kind: 'quota'});
      lastErr = err;
    }
  }
  throw lastErr;
}

/* ---------- Ciclo di download: uno alla volta, saltando i capitoli già in cache ---------- */
let looping = false, retryTimer = 0;
const leaseTaken = s => Boolean(s.owner && s.owner !== ME && Date.now() - (s.beat || 0) < LEASE_MS);

async function work() {
  const list = plan();
  const s0 = get();
  if (leaseTaken(s0)) return set({msg: 'Il download è in corso in un’altra scheda.'});
  navigator.storage?.persist?.().catch(() => {});      // iOS e i browser non cancellano il testo scaricato
  const have = new Set(await chapters.cachedSections().catch(() => []));
  const tally = () => list.filter(x => have.has(x.key)).length;
  let i = Math.min(s0.next || 0, list.length), done = tally(), bytes = s0.bytes || 0, missing = s0.missing || 0, avg = s0.avg || 1000;
  set({state: 'running', owner: ME, beat: Date.now(), total: list.length, done});
  wake();
  while (i < list.length) {
    const cur = get();
    if (cur.state !== 'running' || cur.owner !== ME) return set({owner: cur.owner === ME ? null : cur.owner});
    if (navigator.onLine === false || !api.isConfigured()) {
      return set({state: 'waiting', owner: null, next: i, msg: navigator.onLine === false ? 'In attesa della rete.' : 'Collegati a Google per scaricare.'});
    }
    const {b, c, key} = list[i];
    if (have.has(key)) { i++; set({next: i}); continue; }
    const t0 = performance.now();
    try {
      bytes += await fetchOne(b, c, key);
      have.add(key); done++;
      avg = Math.round(avg * 0.8 + (performance.now() - t0 + 450) * 0.2);
    } catch (err) {
      if (err.skip) { missing++; }
      else if (err.offline) return set({state: 'waiting', owner: null, next: i, msg: 'In attesa della rete.'});
      else if (err.kind === 'quota') return set({state: 'stopped', owner: null, next: i, msg: QUOTA_MSG});
      else if (err.kind === 'auth') return set({state: 'stopped', owner: null, next: i, msg: AUTH_MSG});
      else {
        scheduleRetry();
        return set({state: 'waiting', owner: null, next: i, msg: 'Il servizio non risponde. Riprovo tra poco.'});
      }
    }
    i++;
    set({next: i, done, bytes, missing, avg, beat: Date.now()});   // non tocca stato, proprietario né messaggi: possono essere cambiati nel frattempo
    await sleep(gapMs());
  }
  releaseWake();
  if (done >= list.length) set({state: 'done', owner: null, next: list.length, done, bytes, missing, avg, msg: ''});
  else set({state: 'stopped', owner: null, next: list.length, done, bytes, missing, avg,
    msg: 'Non è completa: ' + nf(list.length - done) + (list.length - done === 1 ? ' capitolo non è disponibile' : ' capitoli non sono disponibili') + ' nella fonte. «Pronta offline» compare solo con tutti i capitoli salvati.'});
}

async function run() {
  if (looping || !api.isConfigured()) return;
  looping = true;
  try { await work(); } catch (err) { set({state: 'stopped', owner: null, msg: 'Download interrotto: ' + (err.message || 'errore')}); }
  finally { looping = false; if (get().bg && !document.hidden) setTimeout(resume, 300); }
}
function scheduleRetry() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(resume, RETRY_LATER_MS);
}

/* iOS sospende le web app appena escono dal primo piano (altra app, schermo bloccato): il download non può continuare.
   Il progresso è già salvato capitolo per capitolo; qui lo si segna come sospeso e, al rientro, riprende da solo. */
function suspend() {
  const s = get();
  if (s.owner !== ME || s.state !== 'running') return;
  releaseWake();
  set({state: 'waiting', owner: null, bg: true, msg: 'Sospeso: iOS ferma il download quando esci dall’app o blocchi lo schermo. Riprende da solo quando torni qui.'});
}
/* Schermo acceso durante il download (Wake Lock, iOS 16.4+): evita che il blocco automatico sospenda tutto */
let lock = null;
async function wake() {
  try { if (!lock && get().state === 'running' && !document.hidden) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } } catch { lock = null; }
}
function releaseWake() { try { lock?.release(); } catch {} lock = null; }
/* All'apertura: controlla che i capitoli salvati ci siano ancora tutti (il sistema può liberare spazio) */
export async function verify() {
  const s = get(); if (!s.state || s.state === 'idle') return;
  const keys = new Set(await chapters.cachedSections().catch(() => []));
  const n = plan().filter(x => keys.has(x.key)).length;
  if (s.state === 'done' && n < plan().length) set({state: 'idle', done: n, next: 0, msg: 'Una parte della copia è stata rimossa dal sistema. Riprendi il download: i capitoli rimasti non si riscaricano.'});
  else if (n !== s.done) set({done: n});
}
/* Vero solo se tutti i capitoli sono salvati: la ricerca può allora restare sul dispositivo */
export const isComplete = () => get().state === 'done';

/* Riprende da solo: all'apertura della Home, al ritorno della rete e quando l'app torna in primo piano.
   Non riparte se l'utente ha messo in pausa o se la quota/la chiave hanno fermato il download. */
export function resume() {
  const s = get();
  if (looping || !api.isConfigured()) return;
  if (s.state !== 'running' && s.state !== 'waiting') return;
  if (navigator.onLine === false) return;
  if (leaseTaken(s)) return;
  if (s.bg) set({bg: false, msg: 'Ripreso da dove era rimasto.'});
  run();
}

/* Avvia (o riprende) dal sottofondo: si chiama dal pulsante, quindi con un gesto dell'utente */
export function start() {
  if (!api.isConfigured()) return set({msg: 'Il download funziona solo se sei collegato a Google.'});
  set({state: 'running', msg: '', bg: false});
  run();
}
export function pause() { releaseWake(); set({state: 'paused', owner: null, msg: 'In pausa. Riprendi quando vuoi.'}); }

/* Elimina la copia offline: toglie solo i capitoli scaricati da questa funzione, non quelli letti online */
export async function remove() {
  const mine = ownKeys();
  await idbDelete(CHAP_DB, CHAP_STORE, mine).catch(() => {});
  await idbDelete(TIT_DB, TIT_STORE, mine).catch(() => {});
  store.setJson(KK, []);
  const left = (await chapters.cachedSections().catch(() => [])).length;
  set({state: 'idle', owner: null, next: 0, done: left, bytes: 0, missing: 0, avg: 0, msg: ''});
}

/* Stima dello spazio (navigator.storage.estimate): quanto usa l'app e quanto il browser concede */
async function storageLine() {
  try {
    const e = await navigator.storage.estimate();
    const gb = (e.quota / 1073741824).toLocaleString('it-IT', {maximumFractionDigits: 1});
    return 'Spazio usato da Bibbia Studio: ' + mb(e.usage || 0) + ' · quota del browser circa ' + gb + ' GB';
  } catch { return ''; }
}

/* ---------- Foglio «Bibbia offline» ---------- */
let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const st = document.createElement('style');
  st.textContent = '.of-lead{margin:0 0 14px;line-height:1.5;color:var(--dim)}' +
    '.of-status{margin:0;font-size:16px;color:var(--ink)}' +
    '.of-bar{height:6px;margin:12px 0 6px;border-radius:3px;background:var(--chip);overflow:hidden}' +
    '.of-bar-in{display:block;height:100%;background:var(--accent-text);transition:width 300ms}' +
    '.of-detail,.of-msg{margin:6px 0 0;font-size:14px;line-height:1.45;color:var(--dim)}' +
    '.of-msg{color:var(--ink)}' +
    '.of-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}' +
    '.of-actions .pill{margin:0;flex:1 1 auto}';
  document.head.append(st);
}

export function openSheet(open) {
  css();
  open({title: 'Bibbia offline', build: ({body}) => paintSheet(body)});
}

function paintSheet(body) {
  let confirming = false, storageText = '', storageAt = 0, unsub = () => {};
  const lead = h('p', {class: 'of-lead', text: 'Scarica tutti i ' + nf(TOTAL) + ' capitoli della Riveduta 2020 per leggerli e cercarli senza rete. ' +
    'Il testo arriva dal tuo servizio Google, un capitolo alla volta, in sottofondo. Su iPhone il download avanza solo con l’app aperta e lo schermo acceso: se esci o blocchi, si ferma e riprende da solo al ritorno.'});
  const status = h('p', {class: 'of-status', 'aria-live': 'polite'});
  const bar = h('div', {class: 'of-bar', role: 'progressbar', 'aria-label': 'Avanzamento del download', 'aria-valuemin': '0', 'aria-valuemax': '100'},
    h('span', {class: 'of-bar-in', style: {width: '0%'}}));
  const detail = h('p', {class: 'of-detail'});
  const msg = h('p', {class: 'of-msg', 'aria-live': 'polite'});
  const actions = h('div', {class: 'of-actions'});
  const storageEl = h('p', {class: 'of-detail'});
  body.append(lead, status, bar, detail, msg, actions, storageEl);

  const btn = (label, fn, cls = '') => h('button', {class: 'pill ' + cls, type: 'button', text: label, on: {click: fn}});

  const paint = () => {
    if (!body.isConnected) { unsub(); return; }
    const s = get(), total = s.total || TOTAL, done = s.done || 0, pct = Math.min(100, Math.round(done / total * 100));
    const running = s.state === 'running' || s.state === 'waiting';
    status.textContent = s.state === 'done' ? statusText() : (running ? 'Scaricamento · ' + statusText() : statusText() + (s.state === 'paused' ? ' · in pausa' : ''));
    bar.setAttribute('aria-valuenow', String(pct));
    bar.firstChild.style.width = pct + '%';
    const left = Math.max(0, total - done);
    detail.textContent = running && left ? 'Tempo stimato: circa ' + fmtDur(left * (s.avg || 1000)) + ' · puoi chiudere il foglio' : '';
    msg.textContent = !api.isConfigured() ? 'Funziona solo se sei collegato a Google: collega l’account da Impostazioni › Account Google.' : (s.msg || '');
    storageEl.textContent = storageText;
    actions.replaceChildren();
    if (!api.isConfigured()) return;
    if (running) {
      actions.append(btn('Pausa', () => { pause(); paint(); }));
    } else if (s.state !== 'done' || (s.done || 0) < total) {
      actions.append(btn(done ? 'Riprendi' : 'Scarica tutta la Bibbia', () => { start(); paint(); }, 'solid'));
    }
    if (ownKeys().length) {
      if (confirming) {
        actions.append(btn('Sì, elimina', async () => { confirming = false; await remove(); paint(); }, 'solid'),
          btn('Annulla', () => { confirming = false; paint(); }));
      } else {
        actions.append(btn('Elimina copia offline', () => { confirming = true; paint(); }));
      }
    }
  };

  /* lo spazio si legge una volta all'apertura e alla fine del download */
  const refreshStorage = async () => {
    if (Date.now() - storageAt < 3000) return;
    storageAt = Date.now(); storageText = await storageLine(); paint();
  };
  unsub = on('offline:changed', () => { paint(); if (get().state === 'done') refreshStorage(); });
  paint();
  refreshStorage();
  /* la scheda con un download in corso riprende anche se il foglio si apre ora */
  resume();
}

/* ---------- Ascolto: rete e primo piano ---------- */
if (typeof window !== 'undefined') {
  window.addEventListener('online', resume);
  window.addEventListener('offline', () => { if (get().state === 'running') set({state: 'waiting', owner: null, msg: 'In attesa della rete.'}); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); else { wake(); resume(); } });
  window.addEventListener('pagehide', suspend);
  window.addEventListener('pageshow', () => { wake(); resume(); });
  setTimeout(verify, 1500);
}
