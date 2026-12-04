/* Sincronizzazione per campo con revisioni e conflitti (logica collaudata dell'app precedente).
   Campi: «<id nota>.note», «<id nota>.color», «bm.<libro>.<cap>.<vers>», «label.<0-4>».
   Il formato di margine.pending.v1 / margine.snapshot.v1 e del servizio NON cambia.
   Più schede aperte insieme: la coda si rilegge da localStorage prima di ogni modifica e si scrive solo
   il campo toccato (merge per id); le sincronizzazioni passano una alla volta da navigator.locks, se c'è. */
import * as store from './store.js';
import {K} from './store.js';
import * as api from './api.js';
import {emit, on} from './bus.js';
import {names, colorNames, defaultLabels, ref} from './bible.js';

export const NOTE_LIMIT = 8000;                       // byte del testo JSON di una nota (come nel backend)
export const noteBytes = text => new TextEncoder().encode(JSON.stringify(String(text ?? ''))).length;

const NOTE_PREFIX = K.note;
const LOCK = 'margine-sync';
const STAGE_WAIT = 3000;                              // attesa dopo una modifica prima di inviarla
const SYNC_EVERY = 5 * 60 * 1000;                     // sincronizzazione periodica (oltre a focus, avvio, rete)

let pending = store.getJson(K.pending, {}, 'object');
let snapshot = store.getJson(K.snapshot, {}, 'object');
let syncing = false, timer = 0, knownConflicts = 0, state = '';
let lastOk = 0, result = {kind: '', msg: ''};         // esito dell'ultima sincronizzazione: ok | offline | error | auth

export const connected = () => api.isConfigured();
export const statusText = () => state;
export const pendingMap = () => pending;
export const snapshotMap = () => snapshot;
function setState(text) { state = text; emit('sync:state', text); }
const lockAvailable = () => typeof navigator !== 'undefined' && Boolean(navigator.locks) && typeof navigator.locks.request === 'function';
function schedule(ms) { clearTimeout(timer); timer = setTimeout(synchronize, ms); }

/* ---- Coda condivisa tra schede: si rilegge da localStorage e si scrivono solo gli id toccati ---- */
function fresh() {
  pending = store.getJson(K.pending, {}, 'object');
  snapshot = store.getJson(K.snapshot, {}, 'object');
}
function persist(ids) {
  const disk = store.getJson(K.pending, {}, 'object');
  for (const id of ids) { if (pending[id]) disk[id] = pending[id]; else delete disk[id]; }
  pending = disk;
  store.setJson(K.pending, pending);
}
/* Solo in memoria: chi chiama deve poi persist([id]) */
function queue(id, value) {
  const prev = pending[id];
  const item = {rev: prev?.rev ?? snapshot[id]?.rev ?? 0, value};
  if (prev?.conflict) item.conflict = true;
  pending[id] = item;
}

/* Mette in coda una modifica di un campo (solo se collegati: in locale i dati restano sul dispositivo
   e al collegamento requeueLocal() manda tutto ciò che differisce dall'ultimo stato noto) */
export function stage(id, value) {
  if (!connected()) return;
  fresh();
  queue(id, value);
  persist([id]);
  setState('Salvato sul dispositivo · In attesa di sincronizzazione');
  schedule(STAGE_WAIT);
}

/* ---- Conflitti ---- */
export function conflicts() {
  fresh();
  const out = [];
  for (const [id, change] of Object.entries(pending)) {
    if (!change.conflict) continue;
    const other = snapshot[id];
    const isMark = id.startsWith('bm.');
    const describe = value => isMark ? (value == null ? 'Segnalibro tolto' : 'Segnalibro presente')
      : id.endsWith('.color') ? (colorNames[value] || 'Nessun colore')
      : id.startsWith('label.') ? String(value ?? '')
      : (String(value ?? '') || '(nota vuota)');
    const field = isMark ? 'Segnalibro · ' + names[id.split('.')[1]] + ' ' + id.split('.')[2] + ',' + id.split('.')[3]
      : id.startsWith('label.') ? 'Significato del colore'
      : ref(id.split('.').slice(0, -1).join('.'));
    out.push({id, field, mine: describe(change.value), theirs: describe(other?.value), mineValue: change.value, theirsValue: other?.value ?? null});
  }
  return out;
}
export function resolveConflict(id, useLocal) {
  fresh();
  if (!pending[id]) return;
  if (useLocal) pending[id] = {value: pending[id].value, rev: snapshot[id]?.rev || 0};
  else delete pending[id];
  persist([id]);
  applySnapshot();
  synchronize();
  emit('sync:state', state);
}

/* ---- Modifiche rifiutate dal servizio (restano sul dispositivo, con il motivo) ---- */
export function rejected() {
  fresh();
  return Object.entries(pending).filter(([id, p]) => p.bad && id.endsWith('.note')).map(([id, p]) => ({id, why: p.why || 'il servizio non l’ha accettata'}));
}

/* Stato per l’interfaccia: local | conflict | error | offline | queued | ok */
export function syncInfo() {
  fresh();
  const items = Object.values(pending);
  const conflictN = items.filter(p => p.conflict).length;
  const queued = items.filter(p => !p.conflict && !p.bad).length;
  const rejectedN = items.filter(p => p.bad).length;
  let kind = 'ok';
  if (!connected()) kind = 'local';
  else if (conflictN) kind = 'conflict';
  else if (result.kind === 'auth' || result.kind === 'error') kind = 'error';
  else if (result.kind === 'offline') kind = 'offline';
  else if (queued) kind = 'queued';
  return {kind, conflicts: conflictN, queued, rejected: rejectedN, at: lastOk, msg: result.msg};
}

/* ---- Applicazione dello stato condiviso ai dati locali ---- */
function applyBookmarks() {
  let list = store.getJson(K.bm, [], 'array');
  const map = new Map(list.map(m => [m[0] + '.' + m[1] + '.' + m[2], m]));
  for (const [id, entry] of Object.entries(snapshot)) {
    if (!id.startsWith('bm.') || pending[id]) continue;
    const k = id.slice(3);
    if (entry.value == null) map.delete(k);
    else { const [bk, ch, vs] = k.split('.').map(Number); if (Number.isInteger(bk) && bk >= 0 && bk < names.length) map.set(k, [bk, ch, vs, entry.value]); }
  }
  const json = JSON.stringify([...map.values()].sort((x, y) => (y[3] || 0) - (x[3] || 0)));
  if (json !== store.get(K.bm)) store.set(K.bm, json);
}
function recordOf(id) { return store.getJson(NOTE_PREFIX + id, {}, 'object'); }
export function applySnapshot() {
  fresh();
  applyBookmarks();
  const labels = (() => { const l = store.getJson(K.labels, null, 'array'); return l && l.length === 5 && l.every(x => typeof x === 'string' && x.trim()) ? l : [...defaultLabels]; })();
  for (const [id, entry] of Object.entries(snapshot)) {
    if (pending[id] || id.startsWith('bm.')) continue;
    if (id.startsWith('label.')) { const i = Number(id.slice(6)); if (i >= 0 && i < 5 && typeof entry.value === 'string' && entry.value.trim()) labels[i] = entry.value; continue; }
    const parts = id.split('.'), field = parts.pop(), verse = parts.join('.');
    if (field !== 'note' && field !== 'color') continue;
    const before = recordOf(verse);
    const item = {...before, [field]: entry.value};
    if (!item.note && item.color == null) { if (store.get(NOTE_PREFIX + verse) !== null) store.remove(NOTE_PREFIX + verse); continue; }
    if (before[field] !== entry.value) item.t = Date.now();
    const json = JSON.stringify(item);
    if (json !== store.get(NOTE_PREFIX + verse)) store.set(NOTE_PREFIX + verse, json);
  }
  store.setJson(K.labels, labels);
  emit('data:changed');
}

/* Registra la risposta del servizio per le modifiche inviate; true se lo stato condiviso è cambiato */
function absorb(batch, reply) {
  if (!reply || typeof reply !== 'object' || !reply.state || !reply.conflicts) throw Error('Risposta non valida.');
  fresh();
  const ids = [];
  for (const sent of batch) {
    const now = pending[sent.id];
    if (!now) continue;
    ids.push(sent.id);
    if (reply.conflicts[sent.id]) {
      const theirs = reply.state[sent.id]?.value;
      if (sent.id.startsWith('bm.') && (sent.value == null) === (theirs == null)) delete pending[sent.id];
      else now.conflict = true;
    } else if (now.value === sent.value) delete pending[sent.id];
    else now.rev = reply.state[sent.id]?.rev || 0;
  }
  const changed = JSON.stringify(snapshot) !== JSON.stringify(reply.state);
  snapshot = reply.state;
  store.setJson(K.snapshot, snapshot);
  persist(ids);
  return changed;
}

/* Una modifica rifiutata per dati (non per chiave o rete): resta sul dispositivo e si mostra il motivo */
function markBad(item, err) {
  fresh();
  const p = pending[item.id];
  if (!p || p.value !== item.value) return;
  p.bad = true;
  const why = item.id.endsWith('.note') && noteBytes(item.value) > NOTE_LIMIT ? 'il testo supera 8 KB'
    : String(err?.message || '').trim().replace(/\.$/, '') || 'dati non accettati';
  p.why = why;
  persist([item.id]);
}
/* Dopo un cambio di configurazione le modifiche rifiutate si ritentano */
function clearBad() {
  fresh();
  const ids = [];
  for (const [id, p] of Object.entries(pending)) if (p.bad) { delete p.bad; delete p.why; ids.push(id); }
  if (ids.length) persist(ids);
}

/* ---- Accodamento di tutto ciò che sul dispositivo differisce dall'ultimo stato noto del servizio ----
   Ripetibile e sicuro: non duplica (una voce per id), salta ciò che è già in coda o in conflitto.
   Serve al collegamento (modifiche fatte da scollegato) e all'avvio. */
export function requeueLocal() {
  if (!connected()) return 0;
  /* i vecchi contrassegni di migrazione restano (la vecchia app li legge), ma non bloccano più nulla */
  if (!store.get(K.notesSync)) store.set(K.notesSync, '1');
  if (!store.get(K.bmSync)) store.set(K.bmSync, '1');
  fresh();
  const ids = [];
  const put = (id, value) => {
    const prev = pending[id];
    if (prev?.conflict || (prev && prev.value === value)) return;
    queue(id, value); ids.push(id);
  };
  // segnalibri: timestamp validi, poi confronto con lo stato noto
  const raw = store.getJson(K.bm, [], 'array');
  const base = Date.now();
  const list = raw.filter(m => Array.isArray(m) && names[m[0]]).map((m, i) => [m[0], m[1], m[2], Number.isSafeInteger(m[3]) && m[3] > 0 ? m[3] : base - i]);
  if (JSON.stringify(list) !== JSON.stringify(raw)) store.setJson(K.bm, list);
  const localBm = new Map(list.map(m => ['bm.' + m[0] + '.' + m[1] + '.' + m[2], m[3]]));
  for (const [id, ts] of localBm) { const s = snapshot[id]; if (!s || s.value == null) put(id, ts); }
  for (const [id, s] of Object.entries(snapshot)) if (id.startsWith('bm.') && s.value != null && !localBm.has(id)) put(id, null);
  // meditazioni: note e colori (anche quelle cancellate da scollegato: il servizio ha ancora il valore precedente)
  const verses = new Set(store.keys(NOTE_PREFIX).map(k => k.slice(NOTE_PREFIX.length)));
  for (const id of Object.keys(snapshot)) {
    if (id.startsWith('bm.') || id.startsWith('label.')) continue;
    const cut = id.lastIndexOf('.'), field = id.slice(cut + 1);
    if (field === 'note' || field === 'color') verses.add(id.slice(0, cut));
  }
  for (const v of verses) {
    const item = recordOf(v);
    const wantNote = typeof item.note === 'string' ? item.note : '';
    if (wantNote !== (snapshot[v + '.note']?.value ?? '')) put(v + '.note', wantNote);
    const wantColor = item.color ?? null;
    if (wantColor !== (snapshot[v + '.color']?.value ?? null)) put(v + '.color', wantColor);
  }
  // significati dei colori
  const labels = store.getJson(K.labels, null, 'array');
  const good = Boolean(labels && labels.length === 5 && labels.every(x => typeof x === 'string' && x.trim()));
  for (let i = 0; i < 5; i++) {
    const want = good ? labels[i] : defaultLabels[i];
    if (want !== (snapshot['label.' + i]?.value ?? defaultLabels[i])) put('label.' + i, want);
  }
  const unique = [...new Set(ids)];
  if (unique.length) persist(unique);
  return unique.length;
}

/* ---- Invio ---- */
async function run() {
  if (!connected()) return;
  fresh();
  const batch = Object.entries(pending).filter(([, p]) => !p.conflict && !p.bad).slice(0, 100).map(([id, item]) => ({id, rev: item.rev, value: item.value}));
  let changed = false;
  try {
    try { changed = absorb(batch, await api.call('sync', batch)); }
    catch (err) {
      if (!api.isInvalid(err) || !batch.length) throw err;
      /* Una sola modifica non valida blocca tutto il gruppo: le provo una per una e isolo quella rifiutata */
      for (const item of batch) {
        try { if (absorb([item], await api.call('sync', [item]))) changed = true; }
        catch (e2) { if (api.isInvalid(e2)) markBad(item, e2); else throw e2; }
      }
    }
    if (changed) applySnapshot();
    fresh();
    const queueNow = Object.values(pending), nConf = queueNow.filter(p => p.conflict).length;
    if (nConf > knownConflicts) emit('sync:conflict', nConf);
    knownConflicts = nConf;
    lastOk = Date.now(); result = {kind: 'ok', msg: ''};
    setState(nConf ? 'Scegli quale modifica conservare.'
      : queueNow.some(p => p.bad) ? 'Alcune modifiche non sono accettate dal servizio e restano solo su questo dispositivo.'
      : queueNow.length ? 'Sincronizzazione in corso…'
      : 'Sincronizzato nel tuo account Google');
    emit('sync:done');
    if (queueNow.some(p => !p.conflict && !p.bad)) schedule(800);
  } catch (err) {
    const auth = api.isAuthError(err);
    const offline = !auth && (navigator.onLine === false || err?.name === 'TypeError' || err?.name === 'AbortError' || /Tempo scaduto/.test(String(err?.message)));
    const previous = result.msg;
    result = {kind: auth ? 'auth' : offline ? 'offline' : 'error', msg: auth ? 'La chiave non è accettata dal servizio.' : String(err?.message || err || 'Errore sconosciuto')};
    setState(auth ? 'La chiave non è accettata dal servizio: controlla «Collega il tuo Google».'
      : Object.keys(pending).length ? 'Modifiche sul dispositivo · Sincronizzazione da riprovare' : 'Archivio condiviso non raggiungibile.');
    if (!offline && result.msg !== previous) emit('sync:error', result.msg);   // il toast compare una sola volta per errore
    emit('sync:done');
  }
}

export function synchronize() {
  if (!connected() || syncing) return Promise.resolve();
  syncing = true;
  const p = lockAvailable() ? navigator.locks.request(LOCK, run) : run();
  return Promise.resolve(p).finally(() => { syncing = false; });
}

/* ---- Eventi: avvio, focus, rete, sincronizzazione periodica; altre schede ---- */
function onStorage(e) {
  if (e.key === K.pending) { pending = store.getJson(K.pending, {}, 'object'); emit('sync:state', state); emit('sync:done'); }
  else if (e.key === K.snapshot) snapshot = store.getJson(K.snapshot, {}, 'object');
  else if (e.key === null || e.key === K.labels || e.key === K.bm || (e.key || '').startsWith(NOTE_PREFIX)) emit('data:changed');
}

/* Da chiamare una volta all'avvio (e dopo ogni cambio di configurazione, lo fa già da sé) */
export function init() {
  addEventListener('online', () => synchronize());
  addEventListener('focus', () => synchronize());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) synchronize(); });
  setInterval(() => { if (!document.hidden) synchronize(); }, SYNC_EVERY);
  addEventListener('storage', onStorage);
  on('config:changed', () => {
    if (!connected()) { setState(''); return; }
    clearBad(); requeueLocal(); synchronize();
  });
  if (connected()) { requeueLocal(); synchronize(); }
}
