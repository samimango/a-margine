/* Editor della meditazione: schermo intero, formattazione nascosta dietro «Aa», salvataggio automatico
   (anche offline: notes.saveNote scrive sul dispositivo e sync.stage mette in coda).
   Il testo resta una stringa: la formattazione è markdown semplice (**grassetto**, _corsivo_, «- » elenco, «> » citazione).
   Limite di 8 KB (quello del servizio, quando si è collegati): oltre il limite l'inserimento è bloccato, il testo
   già scritto resta, un avviso lo dice; «Fine» con testo non salvato chiede conferma. */
import * as notes from './core/notes.js';
import * as sync from './core/sync.js';
import {NOTE_LIMIT, noteBytes} from './core/sync.js';
import * as api from './core/api.js';
import {fmtRef} from './core/bible.js';
import {emit, on} from './core/bus.js';
import {setIcon} from './ui.js';

const $ = id => document.getElementById(id);
let cur = null;                       // {id, b, c, from, to, good, caret} della meditazione aperta
let hooks = {openRef: () => {}, onClose: () => {}};
let built = false, ui = {};
let lastResult = 'ok';                // esito dell'ultimo salvataggio: ok | limit | storage

/* Imposta i collegamenti verso il lettore e la chiusura (chiamato una volta da app.js) */
export function init(h) { hooks = {...hooks, ...h}; }
export const isOpen = () => Boolean(cur);
export const currentId = () => cur?.id ?? null;

const FORMATS = [
  ['Grassetto', '**', '**', 'bold'],
  ['Corsivo', '_', '_', 'italic'],
  ['Elenco', '- ', '', 'list'],
  ['Citazione', '> ', '', 'quote'],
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
  const notice = document.createElement('p');
  notice.className = 'ed-notice'; notice.setAttribute('role', 'alert'); notice.hidden = true;
  const bar = document.createElement('div');
  bar.className = 'ed-fmt'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Formattazione');
  for (const [label, pre, post, ic] of FORMATS) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.pre = pre; b.dataset.post = post;
    const gl = document.createElement('span'); gl.className = 'ed-fmt-ic'; setIcon(gl, ic, 20);
    b.append(gl, document.createTextNode(label));
    b.addEventListener('click', () => applyFormat(pre, post));
    bar.append(b);
  }
  const ta = document.createElement('textarea');
  ta.id = 'ed-text'; ta.className = 'ed-text'; ta.setAttribute('aria-label', 'Testo della meditazione');
  ta.spellcheck = true; ta.setAttribute('autocapitalize', 'sentences');
  const count = document.createElement('p');
  count.className = 'ed-count'; count.hidden = true;
  const status = document.createElement('p');
  status.className = 'ed-status'; status.setAttribute('aria-live', 'polite');
  const confirm = document.createElement('div');
  confirm.className = 'ed-confirm'; confirm.hidden = true;
  const cText = document.createElement('p');
  cText.textContent = 'Il testo non è ancora salvato sul dispositivo. Chiudere lo stesso?';
  const cStay = document.createElement('button');
  cStay.type = 'button'; cStay.className = 'pill'; cStay.textContent = 'Resta';
  const cGo = document.createElement('button');
  cGo.type = 'button'; cGo.className = 'pill solid'; cGo.textContent = 'Chiudi';
  confirm.append(cText, cStay, cGo);
  root.append(head, date, notice, bar, ta, count, status, confirm);
  ui = {ref, aa, done, date, notice, bar, ta, count, status, confirm, cStay, cGo};
  ref.addEventListener('click', () => { const c = cur; if (!c || c.b == null) return; close(); hooks.openRef(c.b, c.c, c.from); });
  aa.addEventListener('click', () => toggleFmt());
  done.addEventListener('click', () => requestClose());
  cStay.addEventListener('click', () => { ui.confirm.hidden = true; ui.ta.focus(); });
  cGo.addEventListener('click', () => close());
  ta.addEventListener('input', save);
  /* Sincronizzazione: l'avviso di una nota rifiutata compare anche mentre l'editor è aperto */
  on('sync:done', refreshNotice); on('sync:state', refreshNotice);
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
const kbText = b => (b / 1000).toLocaleString('it-CH', {maximumFractionDigits: 1});

/* Apre l'editor a schermo intero. {id} vuoto = nuova meditazione (si crea alla prima lettera). */
export function open({id = null, b = null, c = null, from = 1, to = 1}) {
  build();
  const text = id ? (notes.record(id).note || '') : '';
  cur = {id, b, c, from, to, good: text, caret: text.length};
  lastResult = 'ok';
  ui.ref.textContent = b == null ? 'Meditazione libera' : fmtRef({book: b, ch: c, v1: from, v2: to});
  ui.ref.disabled = b == null;
  ui.date.textContent = id ? dateText(notes.record(id).t) : dateText(Date.now());
  ui.ta.value = text;
  ui.status.textContent = '';
  ui.confirm.hidden = true;
  paintState(text);
  toggleFmt(false);
  $('editor').hidden = false;
  requestAnimationFrame(() => { if (!ui.ta.value) ui.ta.focus(); });
}

/* Avviso della nota rifiutata dal servizio (riga in cima all'editor) e contatore vicino al limite */
function paintState(value) {
  const rej = cur?.id ? sync.rejected().find(r => r.id === cur.id) : null;
  ui.notice.hidden = !rej;
  ui.notice.textContent = rej ? 'Questa meditazione non è stata salvata su Google: ' + rej.why + '.' : '';
  const b = noteBytes(value);
  ui.count.hidden = b < 7500;
  ui.count.textContent = b >= 7500 ? kbText(b) + ' KB di 8' : '';
  ui.count.classList.toggle('near', b >= 7500 && b <= NOTE_LIMIT);
}
function statusFor(r, value) {
  if (r === 'limit') return 'Limite raggiunto (8 KB): il testo oltre questo punto non è stato aggiunto.';
  if (r !== 'ok') return 'Non salvato sul dispositivo: copia il testo prima di chiudere.';
  if (!api.isConfigured() && noteBytes(value) > NOTE_LIMIT) return 'Oltre 8 KB: collegando Google questa meditazione non sarà accettata.';
  if (navigator.onLine === false) return 'Salvato sul dispositivo · si sincronizza appena torni online';
  return 'Salvato automaticamente';
}
function save() {
  if (!cur) return;
  let value = ui.ta.value;
  if (!cur.id) {
    if (!value.trim()) return;
    if (cur.b == null) cur.id = notes.newFreeId();
    else cur.id = notes.newId(cur.b, cur.c, cur.from, cur.to);
  }
  let r = notes.saveNote(cur.id, {note: value}, true);
  if (r === 'limit') {
    /* l'ultimo inserimento non passa: il testo torna a quello salvato e il cursore resta dov'era */
    value = cur.good;
    ui.ta.value = value;
    ui.ta.setSelectionRange(Math.min(cur.caret, value.length), Math.min(cur.caret, value.length));
  } else if (r === 'ok') { cur.good = value; cur.caret = ui.ta.selectionEnd; }
  lastResult = r;
  ui.status.textContent = statusFor(r, value);
  ui.status.classList.toggle('warn', r !== 'ok');
  paintState(value);
}

/* «Fine»: se il testo non è salvato sul dispositivo chiede conferma prima di chiudere */
function requestClose() {
  if (!cur) return;
  if (cur.id) save();
  if (cur.id && lastResult !== 'ok') { ui.confirm.hidden = false; ui.cGo.focus(); return; }
  close();
}

export function close() {
  if (!cur) return;
  if (cur.id) save();
  cur = null;
  $('editor').hidden = true;
  ui.confirm.hidden = true;
  toggleFmt(false);
  emit('notes:changed');              // elenchi (Quaderno, lettore) si aggiornano anche dopo un salvataggio silenzioso
  hooks.onClose();
}

/* Gli avvisi di sincronizzazione aggiornano l'editor aperto (nota rifiutata, contatore) */
export function refreshNotice() { if (cur && ui.notice) paintState(ui.ta.value); }
