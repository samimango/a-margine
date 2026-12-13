/* Sezione Home (si apre all'avvio): Riprendi la lettura, ultime meditazioni, libreria, ultimi approfondimenti, impostazioni.
   mount(el, ctx). Niente versetto del giorno né suggerimenti. */
import {h} from '../core/dom.js';
import * as notes from '../core/notes.js';
import * as chapters from '../core/chapters.js';
import * as api from '../core/api.js';
import * as theme from '../core/theme.js';
import {names, counts, SECTIONS, fmtRef} from '../core/bible.js';
import {bookCover} from '../groups.js';
import {segmented, closeSheet, setIcon} from '../ui.js';
import * as dati from '../studio/dati.js';
import {alerts, liveStatus, homeLine, openConflicts, openSyncStatus} from '../syncui.js';
import * as offline from '../offline.js';
import * as memoria from '../studio/memoria.js';

const THEME_OPTIONS = [['light', 'Chiaro'], ['paper', 'Seppia'], ['dark', 'Scuro']];
const loaded = new Set();
function css() {
  const href = new URL('../sections-studio.css', import.meta.url).href;
  if (loaded.has(href)) return;
  loaded.add(href);
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.append(l);
}

export function mount(el, ctx) {
  css();
  el.replaceChildren(build(ctx));
  offline.resume();   // un download di Bibbia offline interrotto riprende quando si torna qui
}

function build(ctx) {
  const root = h('div', {class: 'st-root hm'});
  const today = new Date().toLocaleDateString('it-IT', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
  const gear = h('button', {class: 'hm-settings-btn', type: 'button', 'aria-label': 'Impostazioni', on: {click: () => ctx.ui.sheet({title: 'Impostazioni', build: ({body}) => body.append(settings(ctx))})}});
  setIcon(gear, 'gear', 22);
  root.append(
    h('header', {class: 'hm-head'},
      h('div', {}, h('p', {class: 'hm-date', text: today}), h('h1', {class: 'hm-title', text: 'Home'})), gear),
    syncRow(ctx),
    alerts(id => ctx.openNote(id)),            // avvisi di sincronizzazione (nota non salvata, conflitti): sempre in Home, non dentro le impostazioni
    section('Riprendi la lettura', resume(ctx)),
    ...(memoria.dueCount() ? [section('A memoria', memRow(ctx))] : []),
    section('Ultime meditazioni', meditations(ctx)),
    section('Libreria', library(ctx)),
    section('Ultimi approfondimenti', recentStudy(ctx)),
    liveStatus(h('p', {class: 'hm-sync hm-foot', 'aria-live': 'polite'})));   // stato preciso della sincronizzazione, in fondo
  return root;
}

const section = (title, body) => h('section', {class: 'hm-sec'}, h('h2', {class: 'hm-sec-t', text: title}), body);
const group = items => h('div', {class: 'hm-group list-group'}, items);
function row(title, sub, onTap, value, ic) {
  const box = ic ? h('span', {class: 'hm-row-ic lr-ic', 'aria-hidden': 'true'}) : null;
  if (box) setIcon(box, ic, 20);
  return h('button', {class: 'hm-row list-row nav', type: 'button', on: {click: onTap}},
    box,
    h('span', {class: 'hm-row-main lr-main'}, h('span', {class: 'hm-row-t lr-t', text: title}), sub ? h('span', {class: 'hm-row-s lr-s', text: sub}) : null),
    value ? h('span', {class: 'hm-row-v lr-v', text: value}) : null);
}
const quiet = text => h('p', {class: 'hm-quiet', text});

/* ---------- Stato di sincronizzazione, sempre in alto. Toccarla apre il foglio giusto:
   collega (non collegato), conflitti (da risolvere), stato (sincronizzato, in attesa, errore) ---------- */
/* Versetti da ripassare oggi: la riga compare solo quando ce ne sono */
function memRow(ctx) {
  const n = memoria.dueCount(), ic = h('span', {class: 'hm-all-ic mem', 'aria-hidden': 'true'});
  setIcon(ic, 'cards', 18);
  return h('button', {class: 'hm-all hm-mem', type: 'button', on: {click: () => ctx.openStudio('memoria')}},
    ic, h('span', {text: n === 1 ? 'Un versetto da ripassare' : n + ' versetti da ripassare'}), h('span', {class: 'chev', 'aria-hidden': 'true'}));
}
function syncRow(ctx) {
  const el = h('button', {class: 'hm-syncrow', type: 'button', on: {click: () => {
    const kind = el.dataset.kind;
    if (kind === 'local') ctx.openConnect();
    else if (kind === 'conflict') openConflicts();
    else openSyncStatus();
  }}});
  return liveStatus(el, homeLine);
}

const verseSeen = new Map();
/* ---------- Riprendi la lettura: capitolo e versetto dell'ultima posizione (margine.pos), un tocco apre il lettore lì ---------- */
function resume(ctx) {
  const [b, c, v] = notes.pos();
  const ref = names[b] + ' ' + c + ',' + v;
  const card = h('button', {class: 'hm-resume', type: 'button', 'aria-label': 'Riprendi da ' + ref, on: {click: () => ctx.openRef(b, c, v)}});
  const title = h('span', {class: 'hm-resume-t', text: ref});
  const verse = h('span', {class: 'hm-resume-v', hidden: true});
  const readSoFar = Object.keys(notes.readMap()).filter(k => k.startsWith(b + '.')).length;
  const pct = Math.min(100, Math.round(readSoFar / counts[b] * 100));
  const bar = h('span', {class: 'hm-bar', role: 'progressbar', 'aria-label': 'Avanzamento del libro', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct)},
    h('span', {class: 'hm-bar-in', style: {width: pct + '%'}}));
  const count = h('span', {class: 'hm-resume-s', text: readSoFar + ' di ' + counts[b] + ' capitoli letti'});
  card.append(title, verse, bar, count);
  const key = b + '.' + c + '.' + v;
  const show = t => { verse.textContent = t.length > 120 ? t.slice(0, 120) + '…' : t; verse.hidden = false; };
  if (verseSeen.has(key)) show(verseSeen.get(key));    // già visto: la carta ha subito l'altezza giusta (lo scorrimento resta com'era)
  chapters.cached(b, c).then(m => {
    const t = m && m[key];                              // il versetto di quella posizione; se manca, la carta resta stretta
    if (t) { verseSeen.set(key, t); show(t); }
  }).catch(() => {});
  return card;
}

/* ---------- Ultime meditazioni (le tre più recenti) ---------- */
function meditations(ctx) {
  const [book] = notes.pos();
  const all = notes.noteIds().map(id => ({id, rec: notes.record(id)})).sort((x, y) => (y.rec.t || 0) - (x.rec.t || 0));
  const related = all.filter(x => x.id.startsWith(book + '.'));
  const list = [...related, ...all.filter(x => !x.id.startsWith(book + '.'))].slice(0, 3);
  if (!list.length) return quiet('Nessuna meditazione ancora. Nel lettore tocca un versetto e scegli «Meditazione».');
  return group(list.map(({id, rec}) => {
    const [bk, ch] = id.split('.').map(Number);
    const [f, t] = notes.bounds(id);
    const txt = rec.note || '';
    return h('button', {class: 'hm-row list-row nav', type: 'button', on: {click: () => ctx.openNote(id)}},
      h('span', {class: 'hm-row-main lr-main'},
        h('span', {class: 'hm-row-t lr-t', text: id.startsWith('free.') ? 'Meditazione libera' : fmtRef({book: bk, ch, v1: f, v2: t})}),
        h('span', {class: 'hm-row-s lr-s', text: txt.length > 90 ? txt.slice(0, 90) + '…' : txt})));
  }));
}

/* ---------- Libreria: fila di copertine, poi tutti i libri ---------- */
function library(ctx) {
  const strip = h('div', {class: 'hm-covers'});
  for (let b = 0; b < names.length; b++) {
    strip.append(h('button', {class: 'hm-cov', type: 'button', 'aria-label': names[b], on: {click: () => ctx.openRef(b, 1, 1)}},
      bookCover(b)));
  }
  const allIc = h('span', {class: 'hm-all-ic', 'aria-hidden': 'true'});
  setIcon(allIc, 'list', 18);
  const all = h('button', {class: 'hm-all', type: 'button', on: {click: () => allBooks(ctx)}}, allIc, h('span', {text: 'Tutti i libri'}), h('span', {class: 'chev', 'aria-hidden': 'true'}));
  return h('div', {}, strip, all);
}
function allBooks(ctx) {
  ctx.ui.sheet({title: 'Tutti i libri', build: ({body}) => {
    for (const s of SECTIONS) {
      const items = [];
      for (let b = s.from; b <= s.to; b++) items.push(row(names[b], counts[b] + ' capitoli', () => { closeSheet(true); ctx.openRef(b, 1, 1); }));
      body.append(h('p', {class: 'hm-group-l', text: s.label}), group(items));
    }
  }});
}

/* ---------- Ultimi approfondimenti (da margine.v2.studio.recenti) ---------- */
const KIND_LABEL = {luogo: 'Luogo', personaggio: 'Personaggio', misura: 'Misura', libro: 'Libro'};
const KIND_ICON = {luogo: 'pin', personaggio: 'person', misura: 'ruler', libro: 'book'};
function recentStudy(ctx) {
  const list = dati.recents();
  if (!list.length) return quiet('Le schede che apri in Studio compaiono qui.');
  return group(list.map(r => row(r.title, KIND_LABEL[r.kind] || '', () => ctx.openStudio(r.kind, r.id), '', KIND_ICON[r.kind])));
}

/* ---------- Impostazioni: tema, account Google, aspetto della lettura, crediti ---------- */
function settings(ctx) {
  const themeName = THEME_OPTIONS.find(([k]) => k === theme.currentTheme())?.[1] || 'Chiaro';
  const themeRow = row('Tema', '', () => {
    ctx.ui.sheet({title: 'Tema', build: ({body}) => {
      body.append(segmented(THEME_OPTIONS, theme.currentTheme(), v => theme.setTheme(v), 'Tema'));
    }});
  }, themeName, 'theme');
  const account = row('Account Google', api.isConfigured() ? 'Le note si sincronizzano' : 'Le note restano su questo dispositivo', () => ctx.openConnect(),
    api.isConfigured() ? 'Collegato' : 'Non collegato', 'person');
  const offRow = row('Bibbia offline', 'Per leggere e cercare senza rete', () => offline.openSheet(ctx.ui.sheet), offline.statusText(), 'download');
  offline.bindStatus(offRow.querySelector('.hm-row-v'));
  const aspetto = row('Aspetto della lettura', 'Carattere, dimensione, margini', () => ctx.openAa(), '', 'type');
  const credits = h('p', {class: 'hm-credits', text: 'Testo: Riveduta 2020 © ADI-Media, da LaParola.net. Riferimenti: OpenBible.info (CC BY 4.0). Luoghi: OpenBible.info, Bible Geocoding Data. Mappe: Biblica, CC BY-SA 4.0.'});
  /* stato di sincronizzazione sotto l’account (riga discreta) e avvisi di conflitti / note non salvate */
  const status = liveStatus(h('p', {class: 'hm-sync', 'aria-live': 'polite'}));
  return h('div', {}, group([themeRow, account, offRow, aspetto]), status, alerts(id => ctx.openNote(id)), credits);
}
