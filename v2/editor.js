/* Editor della meditazione: schermo intero, formattazione nascosta dietro «Aa», salvataggio automatico
   (anche offline: notes.saveNote scrive sul dispositivo e sync.stage mette in coda).
   Il testo resta una stringa: la formattazione è markdown semplice (**grassetto**, _corsivo_, «- » elenco, «> » citazione). */
import * as notes from './core/notes.js';
import {fmtRef} from './core/bible.js';
import {emit} from './core/bus.js';

const $ = id => document.getElementById(id);
let cur = null;                       // {id, b, c, from, to, ta, ...} della meditazione aperta
let hooks = {openRef: () => {}, onClose: () => {}};
let built = false, ui = {};

/* Imposta i collegamenti verso il lettore e la chiusura (chiamato una volta da app.js) */
export function init(h) { hooks = {...hooks, ...h}; }
export const isOpen = () => Boolean(cur);
export const currentId = () => cur?.id ?? null;

const FORMATS = [
  ['Grassetto', '**', '**', 'Grassetto'],
  ['Corsivo', '_', '_', 'Corsivo'],
  ['Elenco', '- ', '', 'Elenco'],
  ['Citazione', '> ', '', 'Citazione'],
];

function build() {
  if (built) return;
  built = true;
  const root = $('editor');
  root.replaceChildren();
  const head = document.createElement('header');
  head.className = 'ed-head';
  const ref = document.createElement('button');
  ref.className = 'ed-ref'; ref.id = 'ed-ref'; ref.type = 'button';
  ref.setAttribute('aria-label', 'Apri il passo nel lettore');
  const aa = document.createElement('button');
  aa.className = 'ed-aa'; aa.type = 'button'; aa.textContent = 'Aa';
  aa.setAttribute('aria-label', 'Formattazione'); aa.setAttribute('aria-expanded', 'false');
  const done = document.createElement('button');
  done.className = 'ed-done'; done.id = 'ed-done'; done.type = 'button'; done.textContent = 'Fine';
  head.append(ref, aa, done);
  const date = document.createElement('p');
  date.className = 'ed-date';
  const bar = document.createElement('div');
  bar.className = 'ed-fmt'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Formattazione');
  for (const [label, pre, post] of FORMATS) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label; b.dataset.pre = pre; b.dataset.post = post;
    b.addEventListener('click', () => applyFormat(pre, post));
    bar.append(b);
  }
  const ta = document.createElement('textarea');
  ta.id = 'ed-text'; ta.className = 'ed-text'; ta.setAttribute('aria-label', 'Testo della meditazione');
  ta.spellcheck = true; ta.setAttribute('autocapitalize', 'sentences');
  const status = document.createElement('p');
  status.className = 'ed-status'; status.setAttribute('aria-live', 'polite');
  root.append(head, date, bar, ta, status);
  ui = {ref, aa, done, date, bar, ta, status};
  ref.addEventListener('click', () => { const c = cur; if (!c || c.b == null) return; close(); hooks.openRef(c.b, c.c, c.from); });
  aa.addEventListener('click', () => toggleFmt());
  done.addEventListener('click', () => close());
  ta.addEventListener('input', save);
}

function toggleFmt(force) {
  const show = force ?? ui.bar.hidden;
  ui.bar.hidden = !show;
  ui.aa.setAttribute('aria-expanded', String(show));
  ui.aa.classList.toggle('on', show);
}

/* Avvolge la selezione con un marcatore (grassetto, corsivo) o mette un prefisso a ogni riga (elenco, citazione) */
function applyFormat(pre, post) {
  const ta = ui.ta;
  ta.focus();
  const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
  if (post === '') {
    const ls = v.lastIndexOf('\n', s - 1) + 1;
    const le = v.indexOf('\n', e); const end = le < 0 ? v.length : le;
    const block = v.slice(ls, end).split('\n').map(line => (line.startsWith(pre) ? line.slice(pre.length) : pre + line)).join('\n');
    ta.setRangeText(block, ls, end, 'select');
  } else {
    const inner = v.slice(s, e) || 'testo';
    ta.setRangeText(pre + inner + post, s, e, 'select');
    if (s === e) ta.setSelectionRange(s + pre.length, s + pre.length + inner.length);
  }
  save();
}

const dateText = t => (t ? new Date(t).toLocaleDateString('it-CH', {day: 'numeric', month: 'long', year: 'numeric'}) : 'Data non registrata');

/* Apre l'editor a schermo intero. {id} vuoto = nuova meditazione (si crea alla prima lettera). */
export function open({id = null, b = null, c = null, from = 1, to = 1}) {
  build();
  cur = {id, b, c, from, to};
  ui.ref.textContent = b == null ? 'Meditazione libera' : fmtRef({book: b, ch: c, v1: from, v2: to});
  ui.ref.disabled = b == null;
  ui.date.textContent = id ? dateText(notes.record(id).t) : dateText(Date.now());
  ui.ta.value = id ? (notes.record(id).note || '') : '';
  ui.status.textContent = '';
  toggleFmt(false);
  $('editor').hidden = false;
  requestAnimationFrame(() => { if (!ui.ta.value) ui.ta.focus(); });
}

function statusFor(r) {
  if (r === 'limit') return 'Limite raggiunto (8 KB).';
  if (r !== 'ok') return 'Non riesco a salvare su questo dispositivo.';
  if (navigator.onLine === false) return 'Salvato sul dispositivo · si sincronizza appena torni online';
  return 'Salvato automaticamente';
}
function save() {
  if (!cur) return;
  const value = ui.ta.value;
  if (!cur.id) {
    if (!value.trim()) return;
    if (cur.b == null) cur.id = notes.newFreeId();
    else cur.id = notes.newId(cur.b, cur.c, cur.from, cur.to);
  }
  const r = notes.saveNote(cur.id, {note: value}, true);
  ui.status.textContent = statusFor(r);
}

export function close() {
  if (!cur) return;
  if (cur.id) save();
  cur = null;
  $('editor').hidden = true;
  toggleFmt(false);
  emit('notes:changed');              // elenchi (Quaderno, lettore) si aggiornano anche dopo un salvataggio silenzioso
  hooks.onClose();
}

