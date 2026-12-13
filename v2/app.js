/* Bibbia Studio · fase 1: il lettore.
   Stesso origine e stessi dati dell'app «A margine»: i moduli di dati sono copie di js/core/ (non modificate) in ./core.
   Chiavi nuove solo sotto margine.v2.*; le chiavi esistenti (margine.pos, margine.nota.*, margine.bm, margine.theme, margine.parole.*) restano quelle. */
import * as store from './core/store.js';
import * as notes from './core/notes.js';
import * as chapters from './core/chapters.js';
import * as api from './core/api.js';
import * as sync from './core/sync.js';
import * as theme from './core/theme.js';
import * as accent from './core/accent.js';
import {names, counts, bookStyle, colorNames, step, fmtRef, parseRef, SECTIONS} from './core/bible.js';
import {on} from './core/bus.js';
import {icon, setIcon, toast, openSheet, closeSheet, sheetOpen, segmented} from './ui.js';

import * as parole from './parole.js';
import * as tr from './traduzioni.js';
import * as xref from './xref.js';
import * as titoli from './titoli.js';
import * as offline from './offline.js';
import {NOTES} from './version.js';
import * as editor from './editor.js';
import * as memoria from './studio/memoria.js';
import {alerts, liveStatus} from './syncui.js';
import {openPicker, openLibrary} from './picker.js';

const $ = id => document.getElementById(id);
const K_SW_RELOAD = 'margine.v2.swReloaded', K_HIST = 'margine.v2.hist', K_FACE = 'margine.v2.face', K_SIZE = 'margine.v2.size', K_LEAD = 'margine.v2.lead', K_MARGIN = 'margine.v2.margin', K_MODE = 'margine.v2.mode', K_CONT = 'margine.v2.cont', K_JUST = 'margine.v2.just';
const FACES = [['iowan', 'Iowan'], ['georgia', 'Georgia'], ['sys', 'Sistema']];
const LEADS = [[1.45, 'Stretta'], [1.65, 'Normale'], [1.9, 'Ampia']];
const MARGINS = [[14, 'Stretti'], [22, 'Normali'], [32, 'Ampi']];
const MODES = [['lettura', 'Lettura'], ['rif', 'Riferimenti'], ['studio', 'Studio']];
const THEMES = [['light', 'Chiaro'], ['paper', 'Seppia'], ['dark', 'Scuro']];
const topPad = () => ($('bar-top')?.offsetHeight || 52) + 12; // include la safe area del dispositivo
const K_LAST = 'margine.v2.last', RESUME_MS = 20 * 60 * 1000;   // ultima lettura (ms) e finestra entro cui all'avvio si riapre il lettore

/* ---------- Stato ---------- */
const S = {b: 42, c: 1, v: 1};
const TEXT = {};                        // «libro.cap.vers» → testo di tutti i capitoli montati
const idOf = (b, c, n) => b + '.' + c + '.' + n;
const rvTextOf = (b, c, n) => TEXT[idOf(b, c, n)] ?? chapters.textOf(idOf(b, c, n)) ?? '';
const textFor = (id, b, c, n) => (id === tr.MAIN ? rvTextOf(b, c, n) : tr.textOf(id, b, c, n));
const verseTextOf = (b, c, n) => textFor(tr.primary(), b, c, n);
let navSeq = 0, tail = null, lastY = 0, barsOff = false, expanded = false, returnTo = null, posTimer = 0, trackRaf = 0;
let navBusy = false;                     // true mentre go() aspetta il capitolo nuovo
let pendingV = 0;                       // versetto da raggiungere quando il lettore torna visibile
let sec = 'bibbia', readerY = 0;          // sezione visibile e posizione della lettura quando si è in un'altra sezione
let sel = new Set(), selKey = null, moreObs = null, userGesture = false;
const readSections = new Set();
const secY = {};                        // posizione di scorrimento di ogni sezione quando la si lascia

/* ---------- Preferenze (solo visive, nuove chiavi) ---------- */
const num = (k, d, lo, hi) => { const raw = store.get(k); const v = Number(raw); return raw !== null && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const pick = (k, list, d) => { const v = store.get(k); return list.some(([x]) => x === v) ? v : d; };
const wide = () => matchMedia('(min-width: 900px)').matches;
const size = () => { const raw = store.get(K_SIZE), v = Number(raw); return raw !== null && Number.isFinite(v) ? Math.min(26, Math.max(15, v)) : wide() ? 21 : 19; };
const lead = () => { const v = num(K_LEAD, 1.65, 1, 3); return LEADS.some(([x]) => x === v) ? v : 1.65; };
const margin = () => { const v = num(K_MARGIN, 22, 8, 48); return MARGINS.some(([x]) => x === v) ? v : 22; };
const face = () => pick(K_FACE, FACES, 'iowan');
const mode = () => pick(K_MODE, MODES, 'lettura');
const cont = () => store.get(K_CONT) === '1';
const justified = () => store.get(K_JUST) === '1';

function applyLook() {
  const st = document.documentElement.style;
  st.setProperty('--ts', size() + 'px');
  st.setProperty('--lh', String(lead()));
  st.setProperty('--mg', margin() + 'px');
  document.body.dataset.face = face();
  document.body.classList.remove('mode-lettura', 'mode-rif', 'mode-studio');
  document.body.classList.add('mode-' + mode());
  document.body.classList.toggle('cont', cont());
  document.body.classList.toggle('just', justified());
  document.body.classList.toggle('bars-off', barsOff && !sel.size);
}

/* ---------- Testo ---------- */
/* Testo di un capitolo: cache → rete (se collegati) → testo importato a mano. Mai il testo di esempio di core/chapters.js: senza fonte vera il capitolo risulta non raggiungibile (null). */
async function loadText(b, c) {
  let m = null;
  try { m = await chapters.cached(b, c); } catch { m = null; }
  if (!m && api.isConfigured() && navigator.onLine !== false) {
    try { m = await chapters.fetchChapter(b, c); } catch { m = null; }
  }
  if (!m) {
    m = {};
    for (const [id, t] of Object.entries(chapters.passages)) if (id.startsWith(b + '.' + c + '.')) m[id] = t;
    if (!Object.keys(m).length) m = null;
  }
  await tr.ensure(b);                       // traduzione principale e di confronto di questo libro
  if (!m && tr.lenOf(tr.primary(), b, c) === null) return null;
  if (m) Object.assign(TEXT, m);
  return m || {};
}
const rvCountOf = (b, c) => { const pre = b + '.' + c + '.'; return Object.keys(TEXT).filter(k => k.startsWith(pre)).length; };
const numsOf = (b, c) => {
  const pre = b + '.' + c + '.';
  const rv = Object.keys(TEXT).filter(k => k.startsWith(pre)).map(k => Number(k.slice(pre.length))).sort((x, y) => x - y);
  const rvMax = rv.length ? rv[rv.length - 1] : 0;
  const other = Math.max(tr.lenOf(tr.primary(), b, c) || 0, (tr.compare() && tr.lenOf(tr.compare(), b, c)) || 0);
  if (other <= rvMax) return rv;              // stessa numerazione (o più versetti nella Riveduta 2020): come prima
  return Array.from({length: other}, (_, i) => i + 1);
};

/* Mappa dei versetti con meditazione del capitolo: n → [id] (un versetto può stare in più meditazioni) */
function medIndex(b, c) {
  const map = new Map(), pre = b + '.' + c + '.';
  for (const id of notes.noteIds()) {
    if (!id.startsWith(pre)) continue;
    const [f, t] = notes.bounds(id);
    for (let n = Math.max(1, f); n <= t; n++) { if (!map.has(n)) map.set(n, []); map.get(n).push(id); }
  }
  return map;
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const letterOf = i => (i < 26 ? LETTERS[i] : LETTERS[Math.floor(i / 26) - 1] + LETTERS[i % 26]);

function verseEl(b, c, n, meds) {
  const span = document.createElement('span');
  span.dataset.n = String(n);
  const num = document.createElement('sup');
  num.className = 'vn';
  num.textContent = String(n);
  span.append(num);
  for (const seg of parole.segments(verseTextOf(b, c, n))) {
    if (typeof seg === 'string') { span.append(seg); continue; }
    const w = document.createElement('span');
    w.className = 'pw pw-' + seg.type;
    w.dataset.type = seg.type;
    w.textContent = seg.t;
    span.append(w);
  }
  const alt = tr.compare();
  if (alt && !wide()) {
    const line = document.createElement('span');
    line.className = 'cmp-line';
    line.lang = 'it';
    const tag = document.createElement('span'); tag.className = 'cmp-tag'; tag.textContent = tr.byId(alt).sigla;
    line.append(tag, textFor(alt, b, c, n));
    span.append(line);
  }
  paintVerse(span, b, c, n, meds);
  return span;
}
/* Versetto della seconda traduzione nella colonna affiancata (schermo largo) */
function cmpVerseEl(b, c, n, alt) {
  const span = document.createElement('span');
  span.className = 'v cmp';
  span.dataset.n = String(n);
  const num = document.createElement('sup');
  num.className = 'vn';
  num.textContent = String(n);
  span.append(num, textFor(alt, b, c, n));
  return span;
}
/* Classi del versetto: colore, selezione, segno di meditazione (il segno sta in CSS dove serve) */
let rovingEl = null;
function paintVerse(span, b, c, n, meds) {
  const rec = notes.record(idOf(b, c, n));
  const cls = ['v'];
  if (span.classList.contains('cmp')) cls.push('cmp');
  if (rec.color != null) cls.push('k' + rec.color);
  if (selKey === b + '.' + c && sel.has(n)) cls.push('sel');
  span.className = cls.join(' ');
  if (!span.classList.contains('cmp')) {   // tastiera e VoiceOver: il versetto è un pulsante selezionabile; nella sequenza di Tab ce n'è uno solo (vedi roving)
    span.setAttribute('role', 'button');
    span.setAttribute('aria-pressed', String(cls.includes('sel')));
    if (span !== rovingEl) span.tabIndex = -1;
  }
  const has = meds.has(n) && !span.classList.contains('cmp');
  let mark = span.querySelector(':scope > .mn');
  if (has && !mark) { mark = document.createElement('i'); mark.className = 'mn'; mark.setAttribute('aria-label', 'Meditazione'); span.prepend(mark); }
  if (!has && mark) mark.remove();
}

function buildSection(b, c, nums) {
  const sec = document.createElement('section');
  sec.className = 'chap';
  sec.dataset.b = String(b);
  sec.dataset.c = String(c);
  const head = document.createElement('header');
  head.className = 'chap-head';
  const bk = document.createElement('p');
  bk.className = 'bk';
  bk.textContent = names[b];
  head.append(bk);
  const alt = tr.compare();
  const side = alt && wide();
  if (alt && differsNote(b, c)) {
    const note = document.createElement('p');
    note.className = 'cmp-note';
    note.textContent = 'In questo capitolo la numerazione dei versetti non coincide con la Riveduta 2020: i versetti si confrontano per numero, non per contenuto.';
    head.append(note);
  }
  if (side) {
    const cols = document.createElement('div');
    cols.className = 'cmp-head';
    cols.setAttribute('aria-hidden', 'true');
    const l1 = document.createElement('span'); l1.textContent = tr.nameOf(tr.primary());
    const l2 = document.createElement('span'); l2.textContent = tr.nameOf(alt);
    cols.append(l1, l2);
    sec.append(head, cols);
  } else sec.append(head);
  const newP = () => {
    const el = document.createElement('p');
    el.className = side ? 'txt cmp-grid' : 'txt';
    return el;
  };
  let p = newP(), hasVerse = false;
  const cap = document.createElement('span');
  cap.className = 'cap';
  cap.style.color = bookStyle(b).c1;
  cap.textContent = String(c);
  p.append(cap);
  const meds = medIndex(b, c);
  const tit = titoli.mapFor(tr.primary(), b, c);
  for (const n of nums) {
    /* titoli di sezione: il testo continuo si chiude prima del titolo, che sta sopra il versetto */
    const heads = tit[idOf(b, c, n)];
    if (heads && heads.length) {
      if (hasVerse) { sec.append(p); p = newP(); hasVerse = false; }
      for (const h of heads) { const el = document.createElement('p'); el.className = 'sopra'; el.textContent = h; sec.append(el); }
    }
    p.append(verseEl(b, c, n, meds));
    hasVerse = true;
    if (side) p.append(cmpVerseEl(b, c, n, alt));
    else p.append(' ');
  }
  sec.append(p);
  return sec;
}
/* Vero se la traduzione scelta (principale o di confronto) ha una numerazione diversa dalla Riveduta 2020 */
function differsNote(b, c) {
  const rv = rvCountOf(b, c);
  return tr.differs(tr.primary(), b, c, rv) || tr.differs(tr.compare(), b, c, rv);
}
/* Apici delle letterine (a, b, c…) sui versetti con riferimenti incrociati */
async function decorateXref(sec) {
  const b = +sec.dataset.b, c = +sec.dataset.c;
  const nums = await xref.verseNumbersWithRefs(b, c);
  let i = 0;
  for (const span of sec.querySelectorAll('.v:not(.cmp)')) {
    span.querySelector(':scope > .xr')?.remove();
    const n = Number(span.dataset.n);
    if (!nums.includes(n)) continue;
    const s = document.createElement('sup');
    s.className = 'xr';
    s.dataset.letter = letterOf(i++);
    s.textContent = s.dataset.letter;
    span.append(s);
  }
}
function unavailableSection(b, c) {
  const sec = document.createElement('section');
  sec.className = 'chap chap-missing';
  sec.dataset.b = String(b); sec.dataset.c = String(c);
  const head = document.createElement('header');
  head.className = 'chap-head';
  const bk = document.createElement('p');
  bk.className = 'bk';
  bk.textContent = names[b] + ' ' + c;
  head.append(bk);
  const p = document.createElement('p');
  p.className = 'missing';
  p.textContent = api.isConfigured() ? 'Questo capitolo non è raggiungibile adesso. Riprova quando hai la rete.' : 'Questo capitolo non è ancora sul dispositivo. Collega il tuo Google per leggere il testo completo.';
  const btn = document.createElement('button');
  btn.className = 'pill';
  btn.textContent = 'Riprova';
  btn.addEventListener('click', () => go(b, c, 1));
  sec.append(head, p, btn);
  return sec;
}

/* Monta un capitolo in fondo (append) o al posto di tutto (replace). Restituisce true se ha testo. */
async function mount(b, c, token, append) {
  const m = await loadText(b, c);
  if (token !== navSeq) return false;
  const sec = m ? buildSection(b, c, numsOf(b, c)) : unavailableSection(b, c);
  if (append) $('text').append(sec); else $('text').replaceChildren(sec);
  tail = {b, c, ok: Boolean(m)};
  if (m) {
    decorateXref(sec); chapters.prefetchAround(b, c);
    // titoli di sezione: arrivano dopo il testo; se ce ne sono si ridisegna (senza attendere il testo)
    titoli.prepare(tr.primary(), b, c).then(() => {
      if (sec.isConnected && !sec.querySelector('.sopra') && Object.keys(titoli.mapFor(tr.primary(), b, c)).length) redraw();
    });
  }
  return Boolean(m);
}

/* ---------- Navigazione ---------- */
async function go(b, c, v = 1, {keepReturn = false, restore = false} = {}) {
  const token = ++navSeq;
  S.b = b; S.c = c; S.v = v;
  if (!keepReturn) hideBack();
  clearSel();                                   // il testo vecchio resta a vista finché mount() non ha il capitolo nuovo
  navBusy = true;                               // finché il capitolo nuovo non è montato, lo scorrimento non deve leggere la posizione dal testo vecchio
  let ok = false;
  try { ok = await mount(b, c, token, false); }
  finally { if (token === navSeq) navBusy = false; }
  if (token !== navSeq) return;
  S.b = b; S.c = c; S.v = v;                    // la destinazione resta questa anche se nel frattempo è arrivato un evento di scorrimento
  if (ok) { notes.addRecent(b, c); remember(b, c); notes.markDay(); }
  if (ok && !restore && sec === 'bibbia') markRead();     // riaprire il lettore all'avvio non conta come lettura
  observeMore();
  updateRef();
  const target = v > 1 ? $('text').querySelector(`.v[data-n="${v}"]`) : null;
  pendingV = sec === 'bibbia' ? 0 : v > 1 ? v : 0;
  if (target && sec === 'bibbia') window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY - topPad());   // il versetto sotto la barra alta, non dietro
  else if (sec === 'bibbia') window.scrollTo(0, 0);
  lastY = window.scrollY;
  savePos();
}
function observeMore() {
  moreObs?.disconnect();
  moreObs = new IntersectionObserver(() => maybeMore(), {rootMargin: '0px 0px 600px 0px'});
  moreObs.observe($('more'));
}
let loadingMore = false;
async function maybeMore() {
  if (!cont() || loadingMore || !tail || !tail.ok || sec !== 'bibbia') return;
  const next = step(tail.b, tail.c, 1);
  if (!next) return;
  loadingMore = true;
  const token = navSeq;
  try { await mount(next[0], next[1], token, true); }
  finally { loadingMore = false; }
  if (token === navSeq && tail.ok && $('more').getBoundingClientRect().top < innerHeight + 300) maybeMore();
}
/* Capitolo precedente/successivo. Il nuovo si legge prima (loadText lo mette in cache): il vecchio resta a vista finché il nuovo è pronto */
async function turn(d) {
  const s = step(S.b, S.c, d);
  if (!s) return;
  await loadText(s[0], s[1]).catch(() => null);
  return go(s[0], s[1], 1);
}

function updateRef() { $('ref-txt').textContent = names[S.b] + ' ' + S.c; }
/* Ultima lettura (ms): si aggiorna solo con una lettura vera (tocco o scorrimento dell'utente), non all'avvio */
function markRead() { store.set(K_LAST, String(Date.now())); }
function recentlyRead() {
  const t = Number(store.get(K_LAST)), now = Date.now();
  return Number.isFinite(t) && t > 0 && now >= t && now - t < RESUME_MS;
}
function remember(b, c) {
  const list = store.getJson(K_HIST, [], 'array').filter(x => Array.isArray(x) && names[x[0]] && x[1] > 0 && !(x[0] === b && x[1] === c));
  store.setJson(K_HIST, [[b, c], ...list].slice(0, 10));
}

/* Posizione di lettura: versetto in cima allo schermo */
function topVerse() {
  const probe = topPad();
  let best = null;
  for (const sp of $('text').querySelectorAll('.chap:not(.chap-missing) .v')) {
    if (sp.getBoundingClientRect().top <= probe) best = sp; else break;
  }
  return best;
}
function savePos() { notes.setPos(S.b, S.c, S.v); }
function trackScroll() {
  cancelAnimationFrame(trackRaf);
  trackRaf = requestAnimationFrame(() => {
    if (navBusy) return;                          // si sta aprendo un altro capitolo: il testo a schermo è ancora quello vecchio
    const probe = topPad();
    let chapterEl = null;
    for (const s of $('text').querySelectorAll('.chap')) { if (s.getBoundingClientRect().top <= probe + 20) chapterEl = s; else break; }
    if (chapterEl) {
      const b = +chapterEl.dataset.b, c = +chapterEl.dataset.c;
      if (b !== S.b || c !== S.c) {
        S.b = b; S.c = c; updateRef();
        if (!chapterEl.classList.contains('chap-missing') && !readSections.has(b + '.' + c)) { readSections.add(b + '.' + c); notes.markRead(b, c); notes.addRecent(b, c); remember(b, c); }
      }
    }
    const v = topVerse();
    if (v && chapterEl && !chapterEl.classList.contains('chap-missing')) S.v = Number(v.dataset.n);
    clearTimeout(posTimer);
    posTimer = setTimeout(() => { savePos(); if (userGesture && sec === 'bibbia') markRead(); }, 350);
    if (cont()) maybeMore();
  });
}

/* ---------- Tastiera: un solo versetto nella sequenza di Tab (roving tabindex), frecce per spostarsi, Invio o Spazio per selezionare ---------- */
const verseEls = () => [...$('text').querySelectorAll('.chap:not(.chap-missing) .v:not(.cmp)')];
function setRoving(el) {
  if (rovingEl && rovingEl !== el && rovingEl.isConnected) rovingEl.tabIndex = -1;
  rovingEl = el; if (el) el.tabIndex = 0;
}
let rovingRaf = 0;
function ensureRoving() {
  cancelAnimationFrame(rovingRaf);
  rovingRaf = requestAnimationFrame(() => {
    if (rovingEl && rovingEl.isConnected) return;
    setRoving(verseEls()[0] || null);
  });
}
function setupVerseKeys() {
  const text = $('text');
  new MutationObserver(ensureRoving).observe(text, {childList: true, subtree: true});
  ensureRoving();
  text.addEventListener('focusin', e => { const v = e.target.closest?.('.v:not(.cmp)'); if (v) setRoving(v); });
  text.addEventListener('keydown', e => {
    const v = e.target.closest?.('.v:not(.cmp)'); if (!v || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapVerse(v); return; }
    if (e.key === 'Escape') { if (sel.size) { e.preventDefault(); clearSel(); } return; }
    const all = verseEls(), i = all.indexOf(v);
    let j = i;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = Math.min(all.length - 1, i + 1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = Math.max(0, i - 1);
    else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = all.length - 1;
    else return;
    e.preventDefault();
    if (j !== i) { setRoving(all[j]); all[j].focus({preventScroll: false}); }
  });
}

/* ---------- Barre ---------- */
function setBars(show) {
  if (show === !barsOff) return;
  barsOff = !show;
  document.body.classList.toggle('bars-off', barsOff && !sel.size);
}
function onScroll() {
  if (sec !== 'bibbia') return;
  const y = window.scrollY, d = y - lastY;
  lastY = y;
  if (Math.abs(d) > 6) { if (d > 0 && y > 80) setBars(false); else if (d < 0) setBars(true); }
  trackScroll();
}

/* ---------- Selezione e barra azioni ---------- */
const selArr = () => [...sel].sort((x, y) => x - y);
const selBook = () => selKey ? selKey.split('.').map(Number) : null;
function clearSel() {
  if (!sel.size && !selKey) return;
  sel = new Set(); selKey = null; expanded = false;
  repaint(); renderActions();
}
function tapVerse(span) {
  const sec = span.closest('.chap');
  const key = sec.dataset.b + '.' + sec.dataset.c;
  const n = Number(span.dataset.n);
  if (selKey !== key) { sel = new Set(); selKey = key; }
  if (sel.has(n)) sel.delete(n); else sel.add(n);
  if (!sel.size) selKey = null;
  repaint(); renderActions(); keepSelVisible();
}
/* Il versetto selezionato non sta sotto la barra azioni: se ci finisce, il testo scorre in su (mai oltre la cima) */
function keepSelVisible() {
  const bar = $('actions');
  if (!sel.size || bar.hidden || sec !== 'bibbia') return;
  const spans = [...$('text').querySelectorAll('.chap:not(.chap-missing) .v.sel')];
  if (!spans.length) return;
  const limit = innerHeight - bar.offsetHeight - 12;      // offsetHeight non risente dell'animazione di comparsa
  const low = Math.max(...spans.map(x => x.getBoundingClientRect().bottom));
  const high = Math.min(...spans.map(x => x.getBoundingClientRect().top));
  const d = Math.min(low - limit, high - topPad());
  if (d > 0) window.scrollBy(0, d);
}
/* Ridisegna colore, selezione e segni di meditazione di tutti i capitoli montati */
function repaint() {
  for (const sec of $('text').querySelectorAll('.chap:not(.chap-missing)')) {
    const b = +sec.dataset.b, c = +sec.dataset.c, meds = medIndex(b, c);
    for (const sp of sec.querySelectorAll('.v')) paintVerse(sp, b, c, Number(sp.dataset.n), meds);
  }
  document.body.classList.toggle('bars-off', barsOff && !sel.size);
}
function selectedIds(b, c) { return selArr().map(n => idOf(b, c, n)); }

const DOT_LABEL = i => colorNames[i] + ' · ' + notes.labels()[i];
/* Colori: sempre in vista sopra la riga delle azioni, con il significato sotto ogni disco; un tocco colora, un altro toglie */
function buildDots() {
  const box = $('dots');
  box.replaceChildren();
  for (let i = 0; i < 5; i++) {
    const d = document.createElement('button');
    d.className = 'dot k' + i;
    d.dataset.i = String(i);
    d.setAttribute('aria-label', DOT_LABEL(i));
    const disc = document.createElement('span'); disc.className = 'dd'; disc.setAttribute('aria-hidden', 'true');
    const nm = document.createElement('span'); nm.className = 'dn'; nm.setAttribute('aria-hidden', 'true'); nm.textContent = notes.labels()[i] || colorNames[i];
    d.append(disc, nm);
    d.addEventListener('click', () => applyColor(i));
    box.append(d);
  }
}
function allHave(pred) { const b = selBook(); return b && sel.size && selArr().every(n => pred(notes.record(idOf(b[0], b[1], n)))); }
function applyColor(i) {
  const b = selBook(); if (!b) return;
  const same = allHave(r => r.color === i);
  for (const id of selectedIds(b[0], b[1])) notes.saveNote(id, {color: same ? null : i}, true);
  repaint(); renderActions();
  toast(same ? 'Colore tolto' : 'Colore: ' + colorNames[i]);
}
function renderActions() {
  const on = sel.size > 0;
  $('actions').hidden = !on;
  $('act-cancel').hidden = !on;
  document.body.classList.toggle('sel-on', on);
  if (!on) { $('act-more').hidden = true; $('actions').classList.remove('open'); $('act-altro').setAttribute('aria-expanded', 'false'); return; }
  const [b, c] = selBook();
  const ns = selArr();
  $('act-ref').textContent = names[b] + ' ' + c + ',' + ns.join(', ');
  [...$('dots').children].forEach((d, i) => {
    const active = allHave(r => r.color === i);
    d.classList.toggle('on', Boolean(active));
    d.setAttribute('aria-pressed', String(Boolean(active)));
  });
  if (expanded) renderMore();
  if (!expanded) $('act-more').hidden = true;
}
function toggleExpand(force) {
  expanded = force ?? !expanded;
  $('actions').classList.toggle('open', expanded);
  $('act-more').hidden = !expanded;
  if (expanded) renderMore();
  $('act-grab').setAttribute('aria-expanded', String(expanded));
  $('act-grab').setAttribute('aria-label', expanded ? 'Chiudi' : 'Espandi');
  $('act-altro').setAttribute('aria-expanded', String(expanded));
  keepSelVisible();
}
function renderMore() {
  const box = $('act-more');
  box.replaceChildren();
  const b = selBook(); if (!b) return;
  const [bk, ch] = b, first = selArr()[0];
  // segnalibro e condividi: le azioni che non stanno nella riga fissa
  const bmOn = notes.isBm(bk, ch, first);
  const bm = rowBtn();
  bm.id = 'act-bm';
  bm.setAttribute('aria-pressed', String(bmOn));
  withIcon(bm, bmOn ? 'bmOn' : 'bm', bmOn ? 'Togli segnalibro' : 'Aggiungi segnalibro');
  bm.addEventListener('click', toggleBookmarks);
  const share = rowBtn();
  share.id = 'act-share';
  withIcon(share, 'share', 'Condividi');
  share.addEventListener('click', shareSel);
  const mem = rowBtn();
  mem.id = 'act-mem';
  withIcon(mem, 'cards', 'Impara a memoria');
  mem.addEventListener('click', learnSel);
  const nm = rowBtn();
  nm.id = 'act-names';
  withIcon(nm, 'pen', 'Cambia i nomi dei colori');
  nm.addEventListener('click', openColorNames);
  box.append(bm, share, mem, nm);
  if (selArr().some(n => notes.record(idOf(bk, ch, n)).color != null)) {
    const rm = rowBtn();
    withIcon(rm, 'x', 'Rimuovi colore');
    rm.addEventListener('click', () => { for (const id of selectedIds(bk, ch)) notes.saveNote(id, {color: null}, true); repaint(); renderActions(); toast('Colore tolto'); });
    box.append(rm);
  }
  // meditazioni del versetto
  const meds = selMeds();
  const h1 = sub('Meditazioni del versetto');
  box.append(h1);
  if (!meds.length) box.append(sub('Nessuna ancora. Tocca «Nuova meditazione» per scriverne una.', true));
  for (const id of meds) {
    const [f, t] = notes.bounds(id);
    const r = rowBtn();
    const txt = notes.record(id).note || '';
    const head = document.createElement('span'); head.className = 'grow'; head.textContent = fmtRef({book: bk, ch, v1: f, v2: t});
    const prev = document.createElement('span'); prev.className = 'prev'; prev.textContent = txt.length > 90 ? txt.slice(0, 90) + '…' : txt;
    r.classList.add('med-row');
    r.replaceChildren(head, prev);
    r.addEventListener('click', () => editor.open({id, b: bk, c: ch, from: f, to: t}));
    box.append(r);
  }
  const nuova = rowBtn();
  nuova.className = 'row nuova-med';
  withIcon(nuova, 'pen', 'Nuova meditazione');
  nuova.addEventListener('click', newMeditationForSelection);
  box.append(nuova);
  // riferimenti incrociati
  box.append(sub('Riferimenti incrociati'));
  xref.refsOf(bk, ch, first).then(list => {
    if (!expanded || !selBook() || selArr()[0] !== first) return;
    if (!list.length) { box.append(sub('Nessun riferimento per questo versetto.', true)); return; }
    for (const [tb, tc, tv, te] of list) {
      const r = rowBtn();
      const head = document.createElement('span'); head.className = 'grow';
      head.textContent = fmtRef({book: tb, ch: tc, v1: tv, v2: te});
      r.append(head);
      r.addEventListener('click', () => goRef(tb, tc, tv));
      box.append(r);
    }
  });
}
function rowBtn() { const b = document.createElement('button'); b.className = 'row'; return b; }
/* riga con icona a sinistra (icona e testo come nodi, niente innerHTML) */
function withIcon(row, name, label) { const s = document.createElement('span'); s.className = 'ri'; setIcon(s, name, 18); row.replaceChildren(s, document.createTextNode(label)); return row; }
/* Freccia di una riga: icona come elemento (icon() restituisce HTML, non nodi) */
function chevron() { const s = document.createElement('span'); setIcon(s, 'right'); return s; }
function sub(t, quiet = false) { const p = document.createElement('p'); p.className = 'sub' + (quiet ? ' quiet' : ''); p.textContent = t; return p; }

function copyText() {
  const b = selBook(); if (!b) return '';
  const ns = selArr();
  const t = ns.map(n => verseTextOf(b[0], b[1], n)).filter(Boolean).join(' ');
  return '«' + t + '»\n' + fmtRef({book: b[0], ch: b[1], v1: ns[0], v2: ns[ns.length - 1]}) + ' (' + tr.nameOf(tr.primary()) + ')';
}
async function copyToClip(s) {
  try { await navigator.clipboard.writeText(s); return true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = s; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove(); return ok;
  }
}
function shareSel() {
  const s = copyText();
  if (!s) return;
  if (navigator.share) navigator.share({text: s}).catch(() => {});
  else copyToClip(s).then(ok => toast(ok ? 'Copiato' : 'Non riesco a copiare'));
}
/* I cinque colori hanno un significato che si può riscrivere (stesso dato della vecchia app e del Quaderno: notes.labels) */
function openColorNames() {
  openSheet({title: 'Nomi dei colori', build: ({body}) => {
    const cur = notes.labels(), inputs = [];
    const list = document.createElement('div'); list.className = 'cn-list';
    for (let i = 0; i < 5; i++) {
      const row = document.createElement('label'); row.className = 'cn-row';
      const dot = document.createElement('span'); dot.className = 'dd k' + i; dot.setAttribute('aria-hidden', 'true');
      const input = document.createElement('input');
      input.type = 'text'; input.maxLength = 24; input.value = cur[i] || ''; input.placeholder = colorNames[i]; input.autocomplete = 'off';
      input.setAttribute('aria-label', 'Significato del colore ' + colorNames[i]); input.setAttribute('data-form-type', 'other'); input.name = 'colore-nome-' + i;
      inputs.push(input); row.append(dot, input); list.append(row);
    }
    const save = document.createElement('button'); save.type = 'button'; save.className = 'btn block'; save.id = 'cn-save'; save.textContent = 'Salva';
    save.addEventListener('click', () => {
      const vals = inputs.map((x, i) => x.value.trim() || cur[i]);
      if (!notes.setLabels(vals)) { toast('Memoria del dispositivo piena: non salvato'); return; }
      closeSheet(true); buildDots(); renderActions(); toast('Nomi salvati');
    });
    const hint = document.createElement('p'); hint.className = 'hint'; hint.textContent = 'Il nome compare sotto ogni colore quando scegli un versetto, e nel Quaderno.';
    body.append(list, hint, save);
  }});
}
/* «Impara a memoria»: il passo selezionato entra nei ripassi (Studio › A memoria) */
function learnSel() {
  const b = selBook(); if (!b) return;
  const ns = selArr(), from = ns[0], to = ns[ns.length - 1];
  if (to - from + 1 !== ns.length) { toast('Scegli versetti uno di seguito all’altro'); return; }
  const text = ns.map(n => verseTextOf(b[0], b[1], n)).filter(Boolean).join(' ');
  const res = memoria.addCard({book: b[0], ch: b[1], from, to, ref: fmtRef({book: b[0], ch: b[1], v1: from, v2: to}), text});
  toast(memoria.addMessage(res));
  if (res === 'ok') clearSel();
}
function toggleBookmarks() {
  const b = selBook(); if (!b) return;
  const ns = selArr();
  const want = !notes.isBm(b[0], b[1], ns[0]);
  for (const n of ns) if (notes.isBm(b[0], b[1], n) !== want) notes.toggleBm(b[0], b[1], n);
  renderActions();
  toast(want ? 'Segnalibro aggiunto' : 'Segnalibro tolto');
}

/* ---------- Riferimenti incrociati ---------- */
function goRef(tb, tc, tv) {
  returnTo = {b: S.b, c: S.c, v: S.v};
  toggleExpand(false);
  go(tb, tc, tv, {keepReturn: true});
  $('back').textContent = '';
  const back = document.createElement('span'); back.textContent = 'Torna a ' + names[returnTo.b] + ' ' + returnTo.c;
  $('back').append(back);
  $('back').hidden = false;
}
function hideBack() { returnTo = null; $('back').hidden = true; }
function openRefsSheet(span) {
  const sec = span.closest('.chap'), b = +sec.dataset.b, c = +sec.dataset.c, n = Number(span.dataset.n);
  openSheet({title: 'Riferimenti · ' + names[b] + ' ' + c + ',' + n, build: ({body}) => {
    xref.refsOf(b, c, n).then(list => {
      for (const [tb, tc, tv, te] of list) {
        const r = rowBtn();
        const head = document.createElement('span'); head.className = 'grow';
        head.textContent = fmtRef({book: tb, ch: tc, v1: tv, v2: te});
        r.append(head);
        r.addEventListener('click', () => { closeSheet(true); goRef(tb, tc, tv); });
        body.append(r);
      }
      const credit = sub('Riferimenti: OpenBible.info, Bible Cross References (CC BY 4.0).', true);
      body.append(credit);
    });
  }});
}

/* ---------- Meditazione: editor a schermo intero (editor.js) ---------- */
/* Meditazioni che includono l'intera selezione (anche più di una sullo stesso versetto) */
function selMeds() {
  const b = selBook(); if (!b) return [];
  const ns = selArr(), from = ns[0], to = ns[ns.length - 1];
  return (medIndex(b[0], b[1]).get(from) || []).filter(id => { const [f, t] = notes.bounds(id); return f <= from && t >= to; });
}
/* «Nota»: nessuna → ne crea una; una → la apre; più d'una → espande la barra sulla lista */
function openEditorForSelection() {
  const b = selBook(); if (!b) return;
  const ns = selArr(), from = ns[0], to = ns[ns.length - 1];
  const meds = selMeds();
  if (meds.length > 1) { toggleExpand(true); return; }
  if (meds.length === 1) { const [f, t] = notes.bounds(meds[0]); editor.open({id: meds[0], b: b[0], c: b[1], from: f, to: t}); return; }
  editor.open({id: null, b: b[0], c: b[1], from, to});
}
/* Nuova meditazione sulla selezione: stesso formato della vecchia app (id = libro.cap.da.a.uuid) */
function newMeditationForSelection() {
  const b = selBook(); if (!b) return;
  const ns = selArr();
  editor.open({id: null, b: b[0], c: b[1], from: ns[0], to: ns[ns.length - 1]});
}

/* ---------- Parole spiegate ---------- */
const STUDIO_KIND = {misure: 'misura', monete: 'misura', luoghi: 'luogo', personaggi: 'personaggio'};
/* Numeri in cifre o in parole italiane (fino a 999 e «mille»): «trecento» 300, «centoventi» 120, «due» 2 */
const NUM_UNIT = {uno: 1, una: 1, un: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
  undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19,
  venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90, cento: 100, mille: 1000};
const NUM_HUNDRED = {duecento: 200, trecento: 300, quattrocento: 400, cinquecento: 500, seicento: 600, settecento: 700, ottocento: 800, novecento: 900};
function numberWord(t) {
  const w = t.toLowerCase().replace(/[’']/g, '');
  if (/^\d{1,4}$/.test(w)) return Number(w);
  if (NUM_UNIT[w] !== undefined) return NUM_UNIT[w];
  if (NUM_HUNDRED[w] !== undefined) return NUM_HUNDRED[w];
  const m = /^(duecento|trecento|quattrocento|cinquecento|seicento|settecento|ottocento|novecento|cento)(.+)$/.exec(w);
  if (m) { const rest = NUM_UNIT[m[2]]; return rest !== undefined && rest < 100 ? (NUM_HUNDRED[m[1]] ?? 100) + rest : null; }
  return null;
}
/* Quantità scritta subito prima della parola spiegata (fino a tre parole numeriche di fila), oppure null */
function quantityBefore(span) {
  let before = '';
  for (let n = span.previousSibling; n && before.length < 80; n = n.previousSibling) before = n.textContent + before;
  if (!before && span.parentElement) before = span.parentElement.previousSibling?.textContent ?? '';
  const tokens = before.trim().split(/[\s-]+/).filter(Boolean).slice(-3);
  let sum = null;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const v = numberWord(tokens[i]);
    if (v === null) break;
    sum = (sum ?? 0) + v;
  }
  return sum;
}
function openWord(span) {
  const word = span.textContent;
  const hit = parole.segments(word).find(x => typeof x !== 'string');
  if (!hit) return;
  const card = parole.cardOf(hit.type, hit.entry);
  openSheet({title: card.title || word, build: ({body}) => {
    const kind = document.createElement('p'); kind.className = 'sub'; kind.textContent = parole.LABEL[hit.type]; body.append(kind);
    for (const [k, v] of card.rows) {
      const row = document.createElement('div'); row.className = 'card-row';
      const a = document.createElement('p'); a.className = 'dim'; a.textContent = k;
      const bb = document.createElement('p'); bb.textContent = v;
      row.append(a, bb); body.append(row);
    }
    const more = document.createElement('button'); more.className = 'pill'; more.textContent = 'Approfondisci in Studio';
    more.addEventListener('click', () => {
      closeSheet(true);
      const params = {kind: STUDIO_KIND[hit.type], id: hit.entry.id};
      if (params.kind === 'misura') params.n = quantityBefore(span) ?? 1;   // «trecento cubiti» → convertitore con 300 cubiti
      showSection('studio', params);
    });
    body.append(more);
  }});
}

/* ---------- Aspetto (foglio Aa) ---------- */
function openAa() {
  openSheet({title: 'Aspetto', build: ({body}) => {
    const group = (label, control) => {
      const g = document.createElement('div'); g.className = 'grp';
      const l = document.createElement('p'); l.className = 'grp-l'; l.textContent = label;
      g.append(l, control); body.append(g);
    };
    group('Carattere', segmented(FACES, face(), v => { store.set(K_FACE, v); applyLook(); }, 'Carattere'));
    const range = document.createElement('input');
    range.type = 'range'; range.min = '15'; range.max = '26'; range.step = '1'; range.value = String(size());
    range.setAttribute('aria-label', 'Dimensione del testo');
    range.addEventListener('input', () => { store.set(K_SIZE, range.value); applyLook(); });
    const rw = document.createElement('div'); rw.className = 'range-row';
    const small = document.createElement('span'); small.textContent = 'A'; small.className = 'dim small-a';
    const big = document.createElement('span'); big.textContent = 'A'; big.className = 'big-a';
    rw.append(small, range, big);
    group('Dimensione', rw);
    group('Interlinea', segmented(LEADS.map(([v, t]) => [v, t]), lead(), v => { store.set(K_LEAD, String(v)); applyLook(); }, 'Interlinea'));
    group('Margini', segmented(MARGINS, margin(), v => { store.set(K_MARGIN, String(v)); applyLook(); }, 'Margini'));
    group('Tema', segmented(THEMES, theme.currentTheme(), v => theme.setTheme(v), 'Tema'));
    group('Testo', segmented([['left', 'Sinistra'], ['justify', 'Giustificato']], justified() ? 'justify' : 'left', v => { store.set(K_JUST, v === 'justify' ? '1' : '0'); applyLook(); }, 'Allineamento'));
    group('Modalità', segmented(MODES, mode(), v => { store.set(K_MODE, v); applyLook(); }, 'Modalità'));
    tr.appendAaRows(body, transChanged);
    group('Capitoli', segmented([['0', 'Separati'], ['1', 'Continui']], cont() ? '1' : '0', v => {
      store.set(K_CONT, v);
      go(S.b, S.c, S.v);
    }, 'Capitoli'));
    const tg = document.createElement('div'); tg.className = 'grp';
    const tgl = document.createElement('p'); tgl.className = 'grp-l'; tgl.textContent = 'Titoli di sezione';
    const tgRow = document.createElement('button');
    tgRow.className = 'row sw'; tgRow.setAttribute('role', 'switch'); tgRow.setAttribute('aria-checked', String(titoli.enabled()));
    const tgName = document.createElement('span'); tgName.className = 'grow'; tgName.textContent = 'Mostra i titoli nel testo';
    const tgKnob = document.createElement('span'); tgKnob.className = 'knob';
    tgRow.append(tgName, tgKnob);
    tgRow.addEventListener('click', async () => {
      const next = !titoli.enabled();
      titoli.setEnabled(next);
      tgRow.setAttribute('aria-checked', String(next));
      if (next) await Promise.all([...$('text').querySelectorAll('.chap:not(.chap-missing)')].map(s => titoli.prepare(tr.primary(), +s.dataset.b, +s.dataset.c)));
      redraw();
    });
    tg.append(tgl, tgRow);
    body.append(tg);
    const wrap = document.createElement('div'); wrap.className = 'grp';
    const wl = document.createElement('p'); wl.className = 'grp-l'; wl.textContent = 'Parole spiegate';
    wrap.append(wl);
    const wh = document.createElement('p'); wh.className = 'hint'; wh.textContent = 'Le parole sottolineate si toccano per la scheda, in ogni modalità di lettura.';
    wrap.append(wh);
    for (const t of parole.TYPES) {
      const row = document.createElement('button');
      row.className = 'row sw'; row.setAttribute('role', 'switch');
      const on = parole.isOn(t);
      row.setAttribute('aria-checked', String(on));
      const name = document.createElement('span'); name.className = 'grow'; name.textContent = parole.LABEL[t];
      const knob = document.createElement('span'); knob.className = 'knob';
      row.append(name, knob);
      row.addEventListener('click', async () => {
        const next = !parole.isOn(t);
        parole.setOn(t, next);
        row.setAttribute('aria-checked', String(next));
        if (next) await parole.ensure();
        parole.reset();
        redraw();
      });
      wrap.append(row);
    }
    body.append(wrap);
    const acc = document.createElement('div'); acc.className = 'grp';
    const al = document.createElement('p'); al.className = 'grp-l'; al.textContent = 'Account';
    const row = rowBtn(); row.classList.add('sw');
    const rn = document.createElement('span'); rn.className = 'grow'; rn.textContent = 'Account Google';
    const rv = document.createElement('span'); rv.className = 'dim'; rv.textContent = api.isConfigured() ? 'Collegato' : 'Non collegato';
    row.append(rn, rv, chevron());
    row.addEventListener('click', openConnect);
    /* collegato: il link #setup=… da portare sugli altri dispositivi (copiato negli appunti, la chiave non si mostra) */
    const cpRow = rowBtn(); cpRow.classList.add('sw');
    const cpName = document.createElement('span'); cpName.className = 'grow'; cpName.textContent = 'Copia link di collegamento';
    cpRow.append(cpName, chevron());
    cpRow.addEventListener('click', copySetupLink);
    const offRow = rowBtn(); offRow.classList.add('sw');
    const offName = document.createElement('span'); offName.className = 'grow'; offName.textContent = 'Bibbia offline';
    const offVal = document.createElement('span'); offVal.className = 'dim';
    offRow.append(offName, offVal, chevron());
    offline.bindStatus(offVal);
    offRow.addEventListener('click', () => offline.openSheet(openSheet));
    const verRow = rowBtn(); verRow.classList.add('sw');
    const verName = document.createElement('span'); verName.className = 'grow'; verName.textContent = 'Versione e novità';
    const verVal = document.createElement('span'); verVal.className = 'dim'; verVal.textContent = '…';
    verRow.append(verName, verVal, chevron());
    appVersion().then(v => { verVal.textContent = v || 'sconosciuta'; });
    verRow.addEventListener('click', () => showNews());
    acc.append(al, row, ...(api.config() ? [cpRow] : []), offRow, verRow, liveStatus(document.createElement('p')));
    body.append(acc);
    const credit = document.createElement('p'); credit.className = 'credits';
    credit.textContent = 'Testo: Riveduta 2020 © ADI-Media, da LaParola.net. Riferimenti: OpenBible.info (CC BY 4.0). Luoghi: OpenBible.info, Bible Geocoding Data.';
    body.append(credit);
  }});
}
/* Dopo un cambio di traduzione (o di confronto): carica i libri montati e ridisegna il testo */
async function transChanged() {
  const shown = [...$('text').querySelectorAll('.chap:not(.chap-missing)')];
  const books = new Set(shown.map(s => +s.dataset.b));
  await Promise.all([...books].map(b => tr.ensure(b)));
  await Promise.all(shown.map(s => titoli.prepare(tr.primary(), +s.dataset.b, +s.dataset.c)));
  redraw();
}
/* Ricostruisce il testo montato senza perdere il versetto in cima */
function redraw() {
  const top = topVerse();
  const keep = top ? Number(top.dataset.n) : S.v;
  const secs = [...$('text').querySelectorAll('.chap')];
  const frag = document.createDocumentFragment();
  for (const s of secs) {
    if (s.classList.contains('chap-missing')) { frag.append(s); continue; }
    const b = +s.dataset.b, c = +s.dataset.c;
    const ns = buildSection(b, c, numsOf(b, c));
    frag.append(ns);
    decorateXref(ns);
  }
  $('text').replaceChildren(frag);
  const target = $('text').querySelector(`.chap .v[data-n="${keep}"]`);
  if (target) target.scrollIntoView({block: 'start'});
  applyLook();
}

/* ---------- Cronologia e capitolo ---------- */
function openHistory() {
  const list = store.getJson(K_HIST, [], 'array').filter(x => Array.isArray(x) && names[x[0]]);
  openSheet({title: 'Cronologia', build: ({body}) => {
    if (!list.length) body.append(sub('Nessuna lettura recente.', true));
    for (const [b, c] of list) {
      const r = rowBtn();
      const span = document.createElement('span'); span.className = 'grow'; span.textContent = names[b] + ' ' + c;
      r.append(span);
      r.addEventListener('click', () => { closeSheet(true); go(b, c, 1); });
      body.append(r);
    }
  }});
}
/* ---------- Movimento: lettore, bordo sinistro, pagine, editor ---------- */
const EASE = 'cubic-bezier(.2,.8,.2,1)';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let swipedAt = -1e9;                    // fine dell'ultimo passaggio di pagina con il dito

/* Lettore: il dito verso sinistra porta al capitolo successivo, verso destra al precedente; il testo segue il dito */
function setupReaderSwipe() {
  const text = $('text');
  let sw = null, busy = false;
  const dirOf = dx => (dx < 0 ? 1 : -1);             // 1 = successivo
  text.addEventListener('pointerdown', e => {
    if (busy || !e.isPrimary || e.button > 0 || wide() || sel.size || sec !== 'bibbia' || sheetOpen() || e.target.closest('input, textarea, button, a, .pw, .xr')) return;
    sw = {id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, on: false, dx: 0};
  });
  text.addEventListener('pointermove', e => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x0, dy = e.clientY - sw.y0;
    if (!sw.on) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; }   // scorrimento verticale: il lettore resta com'è
      if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.45) return;
      sw.on = true;
      text.classList.add('swiping');           // niente setPointerCapture: col dito faceva arrivare un «lostpointercapture» che annullava il gesto
    }
    const ok = Boolean(step(S.b, S.c, dirOf(dx)));
    sw.dx = ok ? dx : dx * 0.25;                       // senza capitolo in quella direzione il testo fa resistenza
    text.style.transform = `translate3d(${sw.dx}px,0,0)`;
  });
  const finish = (e, cancel) => {
    if (!sw || e.pointerId !== sw.id) return;
    const s = sw; sw = null;
    if (!s.on) return;
    text.classList.remove('swiping');
    swipedAt = performance.now();
    const d = dirOf(s.dx), v = s.dx / Math.max(16, e.timeStamp - s.t0);
    const far = Math.abs(s.dx) > Math.min(120, innerWidth * 0.28) || (Math.abs(s.dx) > 38 && Math.abs(v) > 0.65);
    if (!cancel && far && step(S.b, S.c, d)) { busy = true; pageSwipe(d, s.dx).finally(() => { busy = false; }); }
    else rebound(s.dx);
  };
  text.addEventListener('pointerup', e => finish(e, false));
  text.addEventListener('pointercancel', e => finish(e, true));

  async function pageSwipe(d, dx) {
    const start = `${S.b}.${S.c}`, s = step(S.b, S.c, d);
    // Non lasciare la pagina sospesa nella posizione del dito durante una richiesta lenta.
    text.style.transform = '';
    if (s) await loadText(s[0], s[1]).catch(() => null);
    if (sec !== 'bibbia' || `${S.b}.${S.c}` !== start || sheetOpen() || sel.size) return;
    dx = 0;
    if (reduced()) { await turn(d); text.animate([{opacity: 0}, {opacity: 1}], {duration: 160, easing: 'ease-out'}); return; }
    const out = text.animate([{transform: `translate3d(${dx}px,0,0)`, opacity: 1}, {transform: `translate3d(${-d * 100}%,0,0)`, opacity: 0}], {duration: 130, easing: EASE, fill: 'forwards'});
    await out.finished.catch(() => {});
    await turn(d);                                      // il capitolo nuovo arriva mentre il vecchio è uscito
    out.cancel();
    text.style.transform = `translate3d(${d * 100}%,0,0)`;
    const inn = text.animate([{transform: `translate3d(${d * 100}%,0,0)`, opacity: .3}, {transform: 'translate3d(0px,0,0)', opacity: 1}], {duration: 220, easing: EASE});
    text.style.transform = 'translate3d(0px,0,0)';      // inline già sulla posizione finale: nessun salto quando finisce l'animazione
    await inn.finished.catch(() => {});
    text.style.transform = '';
  }
  function rebound(dx) {
    if (!dx || reduced()) { text.style.transform = ''; return; }
    text.style.transform = 'translate3d(0px,0,0)';
    text.animate([{transform: `translate3d(${dx}px,0,0)`}, {transform: 'translate3d(0px,0,0)'}], {duration: 360, easing: 'cubic-bezier(.34,1.3,.64,1)'}).finished.then(() => { text.style.transform = ''; }, () => {});
  }
}

/* Bordo sinistro (20 px): scorrere verso destra torna indietro, come in iOS. Vale per l'editor e per le pagine di Studio */
function setupEdgeBack() {
  const pane = $('pane'), ed = $('editor');
  let edge = null;
  const target = () => {
    if (!ed.hidden) return {el: ed, act: () => $('ed-done').click(), slide: false};
    const back = pane.querySelector('.st-back'), root = pane.querySelector(':scope > .st-root');
    return back && root && !pane.hidden ? {el: root, act: () => back.click(), slide: true} : null;
  };
  document.addEventListener('pointerdown', e => {
    if (edge || e.clientX > 20 || e.button > 0) return;
    const tg = target();
    if (tg) edge = {id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, dx: 0, on: false, tg};
  });
  document.addEventListener('pointermove', e => {
    if (!edge || e.pointerId !== edge.id) return;
    const dx = e.clientX - edge.x0, dy = e.clientY - edge.y0;
    if (!edge.on) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > dx) { edge = null; return; }
      if (dx < 10) return;
      edge.on = true;
    }
    edge.dx = dx;
    edge.tg.el.style.transform = `translate3d(${Math.max(0, dx)}px,0,0)`;
  });
  const end = (e, cancel) => {
    if (!edge || e.pointerId !== edge.id) return;
    const s = edge; edge = null;
    if (!s.on) return;
    const el = s.tg.el, v = s.dx / Math.max(16, e.timeStamp - s.t0);
    const commit = !cancel && (s.dx > innerWidth * 0.35 || v > 0.5);
    if (reduced()) {       // «Riduci movimento»: il gesto resta, ma al rilascio niente scorrimento di 220 ms
      el.style.transform = '';
      if (commit) { if (el === ed) ed.dataset.quietAt = String(performance.now()); s.tg.act(); }
      return;
    }
    const to = commit ? 'translate3d(100%,0,0)' : 'translate3d(0px,0,0)';
    el.style.transform = to;
    const a = el.animate([{transform: `translate3d(${Math.max(0, s.dx)}px,0,0)`}, {transform: to}], {duration: 220, easing: EASE, fill: 'forwards'});
    a.finished.then(() => {
      el.style.transform = '';
      if (commit) { if (el === ed) ed.dataset.quietAt = String(performance.now()); s.tg.act(); }
      a.cancel();
    }, () => { el.style.transform = ''; });
  };
  document.addEventListener('pointerup', e => end(e, false));
  document.addEventListener('pointercancel', e => end(e, true));
}

/* Studio: le pagine scorrono come nello stack di iOS (avanti da destra, indietro da sinistra). Il verso si ricava dai titoli
   della pagina prima e di quella nuova: se il titolo nuovo è il «indietro» della pagina attuale, si va avanti. */
function setupPush() {
  const pane = $('pane');
  let prev = null;
  const read = () => {
    const root = pane.querySelector(':scope > .st-root');
    if (!root) return null;
    const body = root.querySelector(':scope > .st-body');
    return {root, t: body?.querySelector('.st-h1')?.textContent ?? '', bk: root.querySelector(':scope > .st-bar .st-back span:last-child')?.textContent ?? null};
  };
  new MutationObserver(records => {
    const cur = read();
    if (!cur) { prev = null; return; }
    const old = prev;
    prev = {t: cur.t, bk: cur.bk};
    if (!old) return;
    let cls = null;
    if (cur.bk !== null && cur.bk === old.t) cls = 'pg-push';
    else if (old.bk !== null && old.bk === cur.t) cls = 'pg-pop';
    else if (cur.t !== old.t) cls = 'pg-fade';
    if (!cls) return;
    for (const n of cur.root.children) { n.classList.remove('pg-push', 'pg-pop', 'pg-fade'); n.classList.add(cls); }
    if (cls !== 'pg-fade') pageOutGhost(cur.root, records, cls);
  }).observe(pane, {childList: true, subtree: true});
}
/* La pagina uscente (tolta dal DOM) scorre via: avanti verso sinistra di un terzo, indietro verso destra, come iOS */
function pageOutGhost(root, records, cls) {
  if (reduced()) return;
  const olds = records.flatMap(x => [...x.removedNodes]).filter(n => n.nodeType === 1 && (n.classList.contains('st-body') || n.classList.contains('st-bar')));
  if (!olds.length) return;
  const r = root.getBoundingClientRect();
  const wrap = document.createElement('div');
  wrap.className = 'ghost-wrap'; wrap.setAttribute('aria-hidden', 'true');
  const to = cls === 'pg-push' ? 'translate3d(-30%,0,0)' : 'translate3d(100%,0,0)';
  for (const o of olds) {
    const g = o.cloneNode(true);
    g.removeAttribute('id'); g.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    g.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.width}px;`;
    wrap.append(g);
    const a = g.animate([{transform: 'translate3d(0,0,0)', opacity: 1}, {transform: to, opacity: cls === 'pg-push' ? .4 : 0}], {duration: 280, easing: EASE, fill: 'forwards'});
    a.finished.catch(() => {});
  }
  document.body.append(wrap);
  setTimeout(() => wrap.remove(), 320);
}

/* Editor: all'uscita lo schermo scivola via verso destra (l'elemento nascosto non si anima, quindi se ne anima una copia) */
function setupEditorExit() {
  const ed = $('editor');
  new MutationObserver(() => {
    if (!ed.hidden || reduced()) return;
    if (performance.now() - Number(ed.dataset.quietAt || 0) < 600) return;   // già uscito con il gesto
    const g = ed.cloneNode(true);
    g.hidden = false;
    g.removeAttribute('id');
    g.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    const src = ed.querySelectorAll('textarea'), dst = g.querySelectorAll('textarea');
    src.forEach((t, i) => { dst[i].value = t.value; });
    g.setAttribute('aria-hidden', 'true'); g.inert = true;
    g.classList.add('ghost-out');
    document.body.append(g);
    g.addEventListener('animationend', e => { if (e.target === g) g.remove(); });
    setTimeout(() => g.remove(), 400);
  }).observe(ed, {attributes: true, attributeFilter: ['hidden']});
}

/* ---------- Collegamenti dei pulsanti ---------- */
function bind() {
  // tocco: scelta di libro e capitolo; tenendo premuto: traduzione
  let lpTimer = 0, lpFired = false;
  const lpCancel = () => clearTimeout(lpTimer);
  $('ref').addEventListener('pointerdown', () => { lpFired = false; lpCancel(); lpTimer = setTimeout(() => { lpFired = true; tr.openTrans(transChanged); }, 480); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('ref').addEventListener(ev, lpCancel));
  $('ref').addEventListener('contextmenu', e => e.preventDefault());
  $('ref').addEventListener('click', e => { if (lpFired) { lpFired = false; e.stopImmediatePropagation(); e.preventDefault(); return; } openPicker({cur: {b: S.b, c: S.c}, go, library: () => openLibrary({go})}); });
  matchMedia('(min-width: 900px)').addEventListener('change', () => { if (tr.compare()) redraw(); });
  editor.init({
    onClose: () => { repaint(); renderActions(); tryReload(); },
    openRef: (b, c, v) => (sec === 'bibbia' ? goRef(b, c, v) : openFromSection(b, c, v)),
  });
  $('btn-aa').addEventListener('click', openAa);
  $('btn-hist').addEventListener('click', openHistory);
  $('btn-trans').addEventListener('click', () => tr.openTrans(transChanged));
  $('btn-prev').addEventListener('click', () => turn(-1));
  $('btn-next').addEventListener('click', () => turn(1));
  $('back').addEventListener('click', () => { if (returnTo) { const r = returnTo; hideBack(); go(r.b, r.c, r.v); } });

  $('text').addEventListener('click', e => {
    if (performance.now() - swipedAt < 400) return;     // il tocco che chiude un passaggio di pagina non apre nulla
    const t = e.target;
    const word = t.closest('.pw');
    if (word && !sel.size) { openWord(word); return; }          // la parola sottolineata (in ogni modalità) apre la scheda
    const xr = t.closest('.xr');
    if (xr) { const sp = xr.closest('.v'); if (sp) { openRefsSheet(sp); return; } }
    const mark = t.closest('.mn');
    if (mark && mode() === 'studio') {
      // il segno a margine apre le meditazioni di quel versetto
      const sp = mark.closest('.v'), sec = sp.closest('.chap');
      sel = new Set([Number(sp.dataset.n)]); selKey = sec.dataset.b + '.' + sec.dataset.c;
      repaint(); renderActions(); toggleExpand(true);
      return;
    }
    const sp = t.closest('.v');
    if (sp) { tapVerse(sp); return; }
    if (sel.size) { clearSel(); return; }
    setBars(barsOff);
  });

  // selezione: barra azioni
  $('act-cancel').addEventListener('click', () => clearSel());
  $('act-med').addEventListener('click', openEditorForSelection);
  $('act-copy').addEventListener('click', () => copyToClip(copyText()).then(ok => toast(ok ? 'Copiato' : 'Non riesco a copiare')));
  $('act-altro').addEventListener('click', () => toggleExpand());
  // gesto dell'utente (tocco, rotella, tasto): solo allora una lettura aggiorna l'ultima lettura
  ['pointerdown', 'wheel', 'keydown'].forEach(ev => window.addEventListener(ev, () => { userGesture = true; }, {passive: true, capture: true}));

  // Barra del versetto: tutta la riga alta (maniglia e riferimento) si trascina e la barra segue il dito.
  // Giù: chiude la parte espansa, oppure la selezione. Su: espande. Un tocco sulla maniglia espande o richiude.
  const grab = $('act-grab'), bar = $('actions'), top = bar.querySelector('.act-top');
  let drag = null;
  top.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button > 0 || e.target.closest('#act-cancel')) return;
    drag = {id: e.pointerId, y0: e.clientY, t0: e.timeStamp, dy: 0, on: false, fromGrab: Boolean(e.target.closest('#act-grab'))};
    try { top.setPointerCapture(e.pointerId); } catch {}
  });
  top.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dy = e.clientY - drag.y0;
    if (!drag.on && Math.abs(drag.dy) < 6) return;
    drag.on = true;
    bar.classList.add('dragging');
    bar.style.transform = `translate3d(0, ${Math.max(drag.dy, expanded ? 0 : -18)}px, 0)`;   // verso l'alto solo un accenno: l'espansione la fa il rilascio
  });
  const dragEnd = (e, cancel) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    bar.classList.remove('dragging'); bar.style.transform = '';
    if (cancel) return;
    const fast = Math.abs(d.dy) / Math.max(16, e.timeStamp - d.t0) > 0.5;
    if (!d.on) { if (d.fromGrab) toggleExpand(); return; }
    if (d.dy > 40 || (d.dy > 14 && fast)) { if (expanded) toggleExpand(false); else clearSel(); }
    else if (d.dy < -24 || (d.dy < -10 && fast)) toggleExpand(true);
  };
  top.addEventListener('pointerup', e => dragEnd(e, false));
  top.addEventListener('pointercancel', e => dragEnd(e, true));
  grab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleExpand(); } });

  window.addEventListener('scroll', onScroll, {passive: true});
  on('notes:changed', () => { if (!$('editor').hidden) return; repaint(); renderActions(); });
  on('data:changed', () => { repaint(); renderActions(); });
  on('theme:changed', () => applyLook());
  on('config:changed', paintConn);
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-sec]'); if (b) showSection(b.dataset.sec); });
  $('conn').addEventListener('click', openConnect);
  setupReaderSwipe(); setupEdgeBack(); setupEditorExit(); setupVerseKeys();
  // indicatore generale: una riga discreta in cima quando il telefono non ha rete
  const offl = $('offline'), paintOffline = () => { offl.hidden = navigator.onLine !== false; };
  window.addEventListener('online', paintOffline); window.addEventListener('offline', paintOffline); paintOffline();
}

/* ---------- Sezioni: barra in basso (telefono) o colonna a sinistra (PC) ----------
   Ogni sezione è un modulo ./sections/<id>.js con mount(el, ctx, params), caricato al primo uso.
   Se il modulo manca o non si carica, si mostra «In costruzione». Tutte montano in #pane. */
const SECTION_LABEL = {home: 'Home', cerca: 'Cerca', quaderno: 'Quaderno', studio: 'Studio'};
const SECTION_READY = new Set(['home', 'cerca', 'quaderno', 'studio']);
const OLD_APP = '../';                  // la vecchia app non ha indirizzi per schermata: si apre la sua pagina iniziale
let secSeq = 0, mountedSection = null;
const sectionModules = new Map();
function sectionModule(name) {
  if (!sectionModules.has(name)) sectionModules.set(name, import('./sections/' + name + '.js').catch(err => { sectionModules.delete(name); console.error('sezione ' + name, err); return null; }));
  return sectionModules.get(name);
}
/* Apre un passo dal lettore o da una sezione: torna al lettore, scorre al versetto e lo evidenzia */
function openFromSection(b, c, v) {
  if (sec !== 'bibbia') showSection('bibbia');
  return go(b, c, v).then(() => flash(v));
}
function flash(v) {
  const t = $('text').querySelector(`.chap:not(.chap-missing) .v[data-n="${v}"]`);
  if (!t) return;
  t.classList.add('flash');
  setTimeout(() => t.classList.remove('flash'), 1600);
}
/* Copia visiva di un elemento che sfuma via (non interattiva): serve a far uscire la pagina precedente */
function ghostOut(el) {
  if (!el || reduced() || !el.innerText.trim()) return;   // niente copia di una pagina ancora vuota: all'avvio faceva un lampo bianco
  const r = el.getBoundingClientRect();
  if (r.height < 1) return;
  const wrap = document.createElement('div');
  wrap.className = 'ghost-wrap'; wrap.setAttribute('aria-hidden', 'true');
  /* Il lettore può avere molti capitoli montati: si copiano solo quelli a vista (copiare tutto costava un ridisegno intero) */
  const parts = el.querySelector('.chap') ? [...el.querySelectorAll('.chap')].filter(c => { const q = c.getBoundingClientRect(); return q.bottom > -40 && q.top < innerHeight + 40; }) : [el];
  const g = document.createElement('div');
  g.style.cssText = 'position:absolute;inset:0;';
  for (const part of parts) {
    const q = part.getBoundingClientRect();
    const c = part.cloneNode(true);
    c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    c.hidden = false; c.inert = true;
    c.style.cssText = `position:absolute;left:${q.left}px;top:${q.top}px;width:${q.width}px;`;
    g.append(c);
  }
  wrap.append(g); document.body.append(wrap);
  const a = g.animate([{opacity: 1}, {opacity: 0}], {duration: 160, easing: EASE, fill: 'forwards'});
  a.finished.then(() => wrap.remove(), () => wrap.remove());
}
async function showSection(name, params) {
  if (name === sec && !params) return;
  const seq = ++secSeq;
  if (sec === 'bibbia') { readerY = window.scrollY; savePos(); } else secY[sec] = window.scrollY;
  // Sgancia listener e richieste della sezione uscente; non clonare migliaia di nodi per una transizione.
  mountedSection?.unmount?.(); mountedSection = null;
  cancelAnimationFrame(trackRaf); clearTimeout(posTimer);
  const focused = document.activeElement;
  if (focused?.matches('input, textarea, select')) focused.blur();
  sec = name;
  clearSel(); closeSheet(true); editor.close();
  document.body.dataset.sec = name;
  for (const b of $('tabs').querySelectorAll('[data-sec]')) { if (b.dataset.sec === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  setBars(true);
  const pane = $('pane');
  if (name === 'bibbia') {
    pane.hidden = true; pane.removeAttribute('aria-busy'); pane.classList.remove('sec-root', 'fx'); pane.replaceChildren();
    // il versetto da raggiungere è stato cercato mentre il lettore era nascosto: qui si va a lui
    const t = pendingV ? $('text').querySelector(`.v[data-n="${pendingV}"]`) : null;
    pendingV = 0;
    if (t) t.scrollIntoView({block: 'start'}); else window.scrollTo(0, readerY);
    lastY = window.scrollY; readerY = window.scrollY;
    return;
  }
  pane.hidden = false;
  pane.classList.add('sec-root');
  pane.classList.remove('fx', 'sec-cerca', 'sec-quaderno', 'sec');
  pane.replaceChildren();
  pane.setAttribute('aria-busy', 'true');
  const loading = setTimeout(() => { if (seq === secSeq) { const p = document.createElement('p'); p.className = 'pane-loading'; p.textContent = 'Caricamento…'; pane.append(p); } }, 180);
  const mod = SECTION_READY.has(name) ? await sectionModule(name) : null;
  clearTimeout(loading);
  if (seq !== secSeq) return;
  pane.removeAttribute('aria-busy');
  if (mod) { mountedSection = mod.mount(pane, ctx, params) || null; pane.classList.add('fx'); window.scrollTo(0, params ? 0 : (secY[name] ?? 0)); return; }
  window.scrollTo(0, 0);
  const wrap = document.createElement('div'); wrap.className = 'st-root';
  const t = document.createElement('h1'); t.className = 'st-h1'; t.textContent = SECTION_LABEL[name] || name;
  const p = document.createElement('p'); p.className = 'pane-note'; p.textContent = 'In costruzione.';
  wrap.append(t, p);
  pane.replaceChildren(wrap);
}

/* Ciò che le sezioni possono usare: navigazione verso il lettore, fogli, dati del nucleo (sola lettura o tramite le loro funzioni) */
const ctx = {
  openRef: (b, c, v = 1) => openFromSection(b, c, v),
  openNote: id => {
    if (id.startsWith('free.')) { editor.open({id, b: null, c: null, from: 1, to: 1}); return; }
    const [b, c, f] = id.split('.').map(Number), [, t] = notes.bounds(id);
    showSection('bibbia');
    go(b, c, f).then(() => editor.open({id, b, c, from: f, to: t}));
  },
  openStudio: (kind, id) => showSection('studio', {kind, id}),
  openConnect, openAa,
  showSection: name => showSection(name),
  editor, bus: {on},
  notes, store, api, sync, chapters, theme,
  bible: {names, counts, fmtRef, parseRef, SECTIONS},
  ui: {sheet: openSheet, closeSheet, toast, segmented},
};

/* ---------- Collegamento a Google (stessi dati e stessa logica dell'app «A margine») ---------- */
const paintConn = () => { $('conn').hidden = api.isConfigured(); };
function connError(err) {
  return api.isAuthError(err) ? 'La chiave non è accettata. Controlla di averla copiata per intero.'
    : /Web App di Google|chiave non è valida/.test(err.message) ? err.message
    : 'Non riesco a raggiungere il Web App. Controlla l’indirizzo e che sia pubblicato per «Chiunque».';
}
/* Dal link «…#setup=indirizzo|chiave» (della vecchia app o di /v2/) estrae indirizzo e chiave */
/* Ripulisce ciò che si incolla dal telefono: spazi, a capo, virgolette, «CHIAVE:», parametri dopo /exec */
const cleanKey = v => String(v || '').replace(/^\s*chiave\s*:/i, '').replace(/[\s"'«»“”‘’]/g, '');
const cleanUrl = v => { let u = String(v || '').replace(/[\s"'«»“”]/g, '');
  u = u.replace(/\/macros\/u\/\d+\/s\//, '/macros/s/').replace(/(\/(exec|dev))[?#].*$/, '$1');
  return u; };
const cfgFromLink = text => { const i = text.indexOf('setup='); return i < 0 ? null : api.parseSetup(text.slice(i)); };
/* Un solo campo: il link intero «…#setup=indirizzo|chiave», oppure indirizzo e chiave (anche su righe diverse).
   Restituisce {url, key} oppure {error} con il motivo in italiano. */
function cfgFromText(raw) {
  const text = String(raw || '').trim();
  if (text.includes('setup=')) {
    return cfgFromLink(text) || {error: 'Il link non sembra valido: deve contenere «#setup=» seguito dall’indirizzo e dalla chiave.'};
  }
  const m = /https:\/\/script\.google\.com\/[^\s|]+/.exec(text);
  if (!m) return {error: 'Il link non sembra valido: incolla il link di collegamento completo, oppure indirizzo e chiave.'};
  const cfg = {url: cleanUrl(m[0]), key: cleanKey(text.replace(m[0], '').replace(/^[\s|,;:]+/, ''))};
  if (!api.validUrl(cfg.url)) return {error: 'L’indirizzo non sembra quello di un Web App di Google (deve finire con /exec).'};
  if (!cfg.key) return {error: 'Manca la chiave: incolla il link completo, oppure anche la chiave.'};
  if (!api.validKey(cfg.key)) return {error: 'La chiave non sembra valida: copiala per intero, quella scritta nei log di Apps Script.'};
  return cfg;
}
/* Un link completo (con «#setup=» valido) si collega subito, senza altri passaggi */
const readyLink = text => /setup=/.test(text) && Boolean(cfgFromLink(text));
/* «Copia link di collegamento» (Aa › Account): il link #setup=… con indirizzo e chiave già salvati, negli appunti.
   La chiave non compare sullo schermo: solo il toast con l’avviso. */
async function copySetupLink() {
  const link = api.setupLink();
  if (!link) { toast('Prima collega Google: non c’è ancora nulla da copiare.'); return; }
  try {
    await navigator.clipboard.writeText(link);
    toast('Link copiato. Non condividerlo: dà accesso alle tue note.', 4500);
  } catch {
    toast('Non riesco a copiare il link su questo dispositivo.', 4000);
  }
}
/* Dopo il collegamento: sincronizzazione completa e ricarica del capitolo (ora dal servizio) */
async function afterConnect() {
  await sync.synchronize();
  paintConn();
  await go(S.b, S.c, S.v, {restore: true});
}
function openConnect() {
  openSheet({title: 'Collega Google', build: ({body, close}) => {
    const line = (cls, t) => { const e = document.createElement('p'); e.className = cls; e.textContent = t; body.append(e); return e; };
    if (api.mode() === 'cloud') { line('lead', 'Questa pagina è ospitata da Google Apps Script: la sincronizzazione è già attiva.'); return; }
    if (api.config()) {
      line('lead', 'Collegato. Le tue note si sincronizzano con il tuo account Google.');
      const off = document.createElement('button');
      off.className = 'pill'; off.textContent = 'Scollega';
      off.addEventListener('click', () => { api.clearConfig(); close(); toast('Scollegato. Le note restano su questo dispositivo.'); paintConn(); });
      body.append(off);
      return;
    }
    line('lead', 'Le tue meditazioni, i colori e i segnalibri si salvano nel tuo account Google, così li ritrovi su ogni dispositivo.');
    const mk = (type, ph, label) => {
      const i = document.createElement('input');
      i.type = type; i.placeholder = ph; i.setAttribute('aria-label', label);
      i.setAttribute('autocomplete', 'off'); i.setAttribute('autocapitalize', 'none'); i.setAttribute('autocorrect', 'off'); i.spellcheck = false;
      return i;
    };
    const link = mk('text', 'Incolla il link con #setup=…', 'Link di collegamento');
    const url = mk('url', 'https://script.google.com/macros/s/…/exec', 'Indirizzo del Web App');
    const key = mk('password', 'La chiave scritta nei log', 'Chiave');
    key.setAttribute('autocomplete', 'new-password');
    const fld = (label, input) => { const l = document.createElement('label'); l.className = 'fld'; const s = document.createElement('span'); s.textContent = label; l.append(s, input); return l; };
    const form = document.createElement('form');
    form.className = 'connect';
    form.setAttribute('autocomplete', 'off');
    const btn = document.createElement('button');
    btn.type = 'submit'; btn.className = 'pill solid'; btn.textContent = 'Collega';
    const msg = document.createElement('p'); msg.className = 'hint'; msg.setAttribute('role', 'status');
    const or = document.createElement('p'); or.className = 'or'; or.textContent = 'oppure indirizzo e chiave';
    const paste = document.createElement('button');
    paste.type = 'button'; paste.className = 'pill'; paste.textContent = 'Incolla dagli appunti';
    const help = document.createElement('p'); help.className = 'hint';
    help.textContent = 'Copia il link di collegamento dal dispositivo già collegato (Aa › Account › Copia link di collegamento), invialo a te stesso e incollalo qui.';
    body.append(help);
    /* un link intero incollato (campo o «Incolla dagli appunti») si collega da solo */
    const submitFrom = async () => {
      let cfg;
      if (link.value.trim()) {
        cfg = cfgFromText(link.value);
        if (cfg.error) { msg.textContent = cfg.error; return; }
      } else if (url.value.trim() || key.value.trim()) cfg = {url: cleanUrl(url.value), key: cleanKey(key.value)};
      else { msg.textContent = 'Incolla il link di collegamento oppure indirizzo e chiave.'; return; }
      msg.textContent = 'Controllo il collegamento…';
      btn.disabled = true;
      try { await api.checkConfig(cfg.url, cfg.key); }
      catch (err) { msg.textContent = connError(err); btn.disabled = false; return; }
      try { api.setConfig(cfg.url, cfg.key); }
      catch (err) { msg.textContent = err.message; btn.disabled = false; return; }
      link.value = ''; url.value = ''; key.value = '';            // la chiave non resta sullo schermo
      btn.disabled = false;
      close(); toast('Collegato a Google');
      await afterConnect();
    };
    form.append(fld('Link di collegamento', link), paste, or, fld('Indirizzo del Web App', url), fld('Chiave', key), btn, msg);
    form.addEventListener('submit', e => { e.preventDefault(); submitFrom(); });
    /* incolla dagli appunti: legge il link, lo mette nel campo e, se è completo, collega subito */
    paste.addEventListener('click', async () => {
      let text = '';
      try { text = await navigator.clipboard.readText(); }
      catch { msg.textContent = 'Non posso leggere gli appunti: tocca il campo del link e incollalo.'; return; }
      text = String(text || '').trim();
      if (!text) { msg.textContent = 'Negli appunti non c’è nulla: copia prima il link di collegamento.'; return; }
      link.value = text;
      if (readyLink(text)) { form.requestSubmit(); return; }
      msg.textContent = 'Link incollato: tocca Collega.';
    });
    /* incollato direttamente nel campo: se è un link completo si collega senza altri passaggi */
    link.addEventListener('paste', () => setTimeout(() => { if (readyLink(link.value.trim())) form.requestSubmit(); }, 0));
    body.append(form);
  }});
}

/* «#setup=indirizzo|chiave» (link della vecchia app o di /v2/): la chiave si VERIFICA prima di salvarla.
   Se la verifica fallisce non si salva nulla e non si dice «Collegato». Restituisce null o {ok, msg}. */
async function consumeLink() {
  if (!/^#setup=/.test(location.hash)) return null;
  const raw = location.hash;
  try { history.replaceState(history.state, '', location.pathname + location.search); } catch { /* ok */ }
  const cfg = api.parseSetup(raw);
  if (!cfg) return {ok: false, msg: 'Il link di collegamento non è valido'};
  try { await api.checkConfig(cfg.url, cfg.key); }
  catch (err) { return {ok: false, msg: 'Collegamento non riuscito: ' + connError(err)}; }
  try { api.setConfig(cfg.url, cfg.key); } catch (err) { return {ok: false, msg: err.message}; }
  return {ok: true, msg: 'Collegato a Google'};
}

/* ---------- Avvio ---------- */
async function start() {
  theme.initTheme();
  /* accento unico e fisso (--accent in app.css): l'accento per libro (core/accent.js) non viene più applicato */
  const linked = consumeLink();
  chapters.loadPassages();
  /* la sincronizzazione parte dopo la verifica del link (se c'è), così non invia con una chiave non ancora controllata */
  linked.then(r => { paintConn(); if (r) toast(r.msg, r.ok ? 2200 : 4000); sync.init(); });
  on('sync:error', msg => toast('Sincronizzazione: ' + msg, 4000));
  setIcon($('btn-hist'), 'clock', 22);
  document.querySelectorAll('[data-ico]').forEach(n => setIcon(n, n.dataset.ico, n.classList.contains('ti') ? 24 : 18));
  setupLargeTitle();
  buildDots();
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'sections.css';
  document.head.append(css);
  bind();
  $('sync-alert').append(alerts(id => ctx.openNote(id)));
  applyLook();
  paintConn();
  // ultima lettura da meno di 20 minuti (avvio a freddo o ricarica): si riapre il lettore, altrimenti la Home
  // la posizione salvata si legge PRIMA di aprire la Home: uscendo dal lettore showSection salva S, e S deve già essere quella vera
  const [b, c, v] = notes.pos();
  S.b = b; S.c = c; S.v = v;
  if (!recentlyRead()) showSection('home');
  await parole.ensure();
  await go(b, c, v, {restore: true});
  // Warm modules, not datasets: no additional Bible requests or data writes.
  const warm = () => { for (const name of SECTION_READY) sectionModule(name); };
  if ('requestIdleCallback' in window) requestIdleCallback(warm, {timeout: 1500}); else setTimeout(warm, 400);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // nuova versione del servizio: il nuovo worker prende subito il controllo (skipWaiting + clients.claim in sw.js);
    // la pagina si ricarica una sola volta, e non mentre l'utente scrive nell'editor
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || sessionStorage.getItem(K_SW_RELOAD)) return;
      sessionStorage.setItem(K_SW_RELOAD, '1');
      swReloadPending = true;
      tryReload();
    });
    navigator.serviceWorker.register('./sw.js').catch(() => { /* senza service worker si legge lo stesso */ });
    setTimeout(announceUpdate, 2500);
  }
}
/* Versione in uso: dal nome della cache del service worker (bibbia-studio-<versione>) */
async function appVersion() {
  try { const k = (await caches.keys()).filter(x => x.startsWith('bibbia-studio-')).sort().pop(); return k ? k.slice('bibbia-studio-'.length) : ''; } catch { return ''; }
}
async function showNews() {
  const v = await appVersion();
  openSheet({title: 'Novità', build: ({body}) => {
    const p = document.createElement('p'); p.className = 'dim'; p.textContent = 'Versione ' + (v || 'sconosciuta');
    const ul = document.createElement('ul');
    for (const n of NOTES) { const li = document.createElement('li'); li.textContent = n; ul.append(li); }
    body.append(p, ul);
  }});
}
/* Dopo un aggiornamento mostra le novità una volta */
async function announceUpdate() {
  const v = await appVersion(); if (!v) return;
  const seen = store.get('margine.v2.versione');
  store.set('margine.v2.versione', v);
  if (seen !== v) setTimeout(showNews, 900);
}
let swReloadPending = false;
function tryReload() { if (swReloadPending && $('editor').hidden) location.reload(); }
start();

/* Titolo grande che si riduce: nelle sezioni con titolo (Home, Cerca, Quaderno, Studio) la barra compatta in alto mostra il titolo
   solo quando quello grande è uscito dallo schermo. Solo opacità e spostamento, con transizione CSS. */
function setupLargeTitle() {
  const nb = document.getElementById('navbar'), nbt = document.getElementById('nb-t'), pane = document.getElementById('pane');
  if (!nb || !nbt || !pane) return;
  let queued = false;
  const update = () => {
    queued = false;
    if (document.body.dataset.sec === 'bibbia' || pane.hidden) { nb.classList.remove('on'); return; }
    const t = pane.querySelector('.hm-title, .sec-title, .st-entry-title, .st-h1, #pane-title');
    if (!t) { nb.classList.remove('on'); return; }
    if (nbt.textContent !== t.textContent) nbt.textContent = t.textContent;
    const limit = nb.offsetHeight + 6;
    nb.classList.toggle('on', t.getBoundingClientRect().bottom < limit);
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, {passive: true});
  addEventListener('resize', queue);
  new MutationObserver(queue).observe(pane, {childList: true, subtree: true});
  new MutationObserver(queue).observe(document.body, {attributes: true, attributeFilter: ['data-sec']});
  queue();
}
