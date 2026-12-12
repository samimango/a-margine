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
import * as chapters from './core/chapters.js';
import {setIcon, toast, confirmDialog} from './ui.js';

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
const el = (tag, cls, props = {}) => Object.assign(Object.assign(document.createElement(tag), cls ? {className: cls} : {}), props);

function build() {
  if (built) return;
  built = true;
  const root = $('editor');
  root.replaceChildren();
  const head = el('header', 'ed-head');
  const ref = el('button', 'ed-ref', {id: 'ed-ref', type: 'button'});
  ref.setAttribute('aria-label', 'Apri il passo nel lettore');
  const more = el('button', 'ed-more', {type: 'button'});
  more.setAttribute('aria-label', 'Altre azioni'); more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false');
  setIcon(more, 'more', 22);
  const done = el('button', 'ed-done', {id: 'ed-done', type: 'button', textContent: 'Fine'});
  head.append(ref, more, done);
  const menu = el('div', 'ed-menu', {hidden: true});
  menu.setAttribute('role', 'menu');
  const mCopy = el('button', '', {type: 'button'}); mCopy.setAttribute('role', 'menuitem');
  mCopy.append(el('span', '', {textContent: 'Copia testo'})); const cI = el('span'); setIcon(cI, 'copy', 20); mCopy.append(cI);
  const mDel = el('button', 'del', {type: 'button'}); mDel.setAttribute('role', 'menuitem');
  mDel.append(el('span', '', {textContent: 'Elimina'})); const dI = el('span'); setIcon(dI, 'trash', 20); mDel.append(dI);
  menu.append(mCopy, mDel);
  const meta = el('div', 'ed-meta');
  const date = el('p', 'ed-date');
  const status = el('p', 'ed-status'); status.setAttribute('aria-live', 'polite');
  meta.append(date, status);
  const notice = el('p', 'ed-notice', {hidden: true}); notice.setAttribute('role', 'alert');
  const scroll = el('div', 'ed-scroll');
  const quote = el('button', 'ed-quote', {type: 'button', hidden: true});
  quote.setAttribute('aria-label', 'Apri il passo nel lettore');
  const qT = el('p', 'eq-t'), qR = el('p', 'eq-r');
  quote.append(qT, qR);
  const ta = el('textarea', 'ed-text', {id: 'ed-text'});
  ta.setAttribute('aria-label', 'Testo della meditazione'); ta.placeholder = 'Scrivi qui. La prima riga diventa il titolo.';
  ta.spellcheck = true; ta.setAttribute('autocapitalize', 'sentences');
  scroll.append(quote, ta);
  const bar = el('div', 'ed-fmt');
  bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Formattazione');
  const keep = e => e.preventDefault();            // il tocco sulla barra non toglie il fuoco (la tastiera resta)
  for (const [label, pre, post, ic] of FORMATS) {
    const b = el('button', '', {type: 'button'});
    b.dataset.pre = pre; b.dataset.post = post; b.setAttribute('aria-label', label); b.title = label;
    setIcon(b, ic, 22);
    b.addEventListener('pointerdown', keep);
    b.addEventListener('click', () => applyFormat(pre, post));
    bar.append(b);
  }
  const undo = el('button', 'ed-undo', {type: 'button'});
  undo.setAttribute('aria-label', 'Annulla'); undo.title = 'Annulla'; setIcon(undo, 'undo', 22);
  undo.addEventListener('pointerdown', keep);
  undo.addEventListener('click', () => { ta.focus(); document.execCommand('undo'); save(); });
  const count = el('p', 'ed-count');
  count.setAttribute('aria-label', 'Dimensione del testo sul limite di 8 KB');
  bar.append(undo, count);
  root.append(head, menu, meta, notice, scroll, bar);
  ui = {ref, more, menu, mCopy, mDel, done, date, notice, quote, qT, qR, bar, ta, count, status};
  ref.addEventListener('click', openPassage);
  quote.addEventListener('click', openPassage);
  more.addEventListener('click', e => { e.stopPropagation(); toggleMenu(); });
  document.addEventListener('click', e => { if (!ui.menu.hidden && !ui.menu.contains(e.target)) toggleMenu(false); });
  mCopy.addEventListener('click', copyText);
  mDel.addEventListener('click', () => { toggleMenu(false); askDelete(); });
  done.addEventListener('click', () => requestClose());
  ta.addEventListener('input', e => { pasted = e?.inputType === 'insertFromPaste'; save(); });
  /* La tastiera: l'editor segue l'area visibile (visualViewport), così né il cursore né la barra restano sotto la tastiera */
  const vv = window.visualViewport;
  if (vv) {
    const fit = () => {
      if (!cur) return;
      root.style.top = vv.offsetTop + 'px';
      root.style.height = vv.height + 'px';
      root.style.bottom = 'auto';
      if (vv.height < window.innerHeight - 80) { ui.bar.classList.add('kb'); if (document.activeElement === ta) requestAnimationFrame(keepCaretVisible); } else ui.bar.classList.remove('kb');
      if (window.scrollY) window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    ta.addEventListener('focus', () => setTimeout(fit, 60));
    ui.fit = fit;
  }
  on('sync:done', refreshNotice); on('sync:state', refreshNotice);
}
let pasted = false;
function keepCaretVisible() {
  const ta = ui.ta, sc = ta.closest('.ed-scroll');
  if (!sc) return;
  // il cursore sta in fondo al testo dopo un invio: si porta in vista scorrendo il contenitore
  if (ta.selectionEnd >= ta.value.length - 1) sc.scrollTop = sc.scrollHeight;
}
function openPassage() { const c = cur; if (!c || c.b == null) return; close(); hooks.openRef(c.b, c.c, c.from); }
function toggleMenu(force) {
  const show = force ?? ui.menu.hidden;
  ui.menu.hidden = !show; ui.more.setAttribute('aria-expanded', String(show));
}
async function copyText() {
  toggleMenu(false);
  const t = ui.ta.value;
  try { await navigator.clipboard.writeText(t); toast('Testo copiato'); }
  catch { ui.ta.focus(); ui.ta.select(); try { document.execCommand('copy'); toast('Testo copiato'); } catch { toast('Non è stato possibile copiare'); } }
}
/* «Elimina»: sempre con conferma; la meditazione scompare solo dopo «Elimina» */
async function askDelete() {
  if (!cur) return;
  const ok = await confirmDialog({title: 'Elimina questa meditazione?', text: 'Il testo verrà eliminato e non si può recuperare.'});
  if (!cur) return;
  if (!ok) {
    /* «Annulla» su un testo svuotato: torna l'ultimo testo salvato, così niente si perde */
    if (!ui.ta.value.trim() && cur.good.trim()) { ui.ta.value = cur.good; ui.status.textContent = 'Salvato'; paintState(cur.good); toast('Testo ripristinato'); }
    return;
  }
  if (cur.id) notes.saveNote(cur.id, {note: ''}, true);
  cur.id = null; cur.good = '';
  ui.ta.value = '';
  close(true);
}

/* Avvolge la selezione con un marcatore (grassetto, corsivo) o mette un prefisso a ogni riga (elenco, citazione).
   Si usa insertText per mantenere «Annulla» del sistema. */
function applyFormat(pre, post) {
  const ta = ui.ta;
  ta.focus();
  const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
  const put = (from, to, text, selFrom, selTo) => {
    ta.setSelectionRange(from, to);
    if (!document.execCommand('insertText', false, text)) ta.setRangeText(text, from, to, 'end');
    ta.setSelectionRange(selFrom, selTo);
  };
  if (post === '') {
    const ls = v.lastIndexOf('\n', s - 1) + 1;
    const le = v.indexOf('\n', e); const end = le < 0 ? v.length : le;
    const block = v.slice(ls, end).split('\n').map(line => (line.startsWith(pre) ? line.slice(pre.length) : pre + line)).join('\n');
    put(ls, end, block, ls, ls + block.length);
  } else {
    const inner = v.slice(s, e) || 'testo';
    put(s, e, pre + inner + post, s + pre.length, s + pre.length + inner.length);
  }
  ta.dispatchEvent(new Event('input', {bubbles: true}));
}

const dateText = t => (t ? new Date(t).toLocaleDateString('it-CH', {day: 'numeric', month: 'long', year: 'numeric'}) : 'Data non registrata');
const kbText = b => (b / 1000).toLocaleString('it-CH', {maximumFractionDigits: 1});

/* Riquadro citazione in cima: il testo dei versetti citati, se è già sul dispositivo (mai testo di esempio) */
const realText = id => { const x = chapters.textOf(id); return x && x !== chapters.sampleText()[id] ? x : ''; };
function quoteOf(b, c, from, to) {
  if (b == null) return '';
  const out = [];
  for (let n = from; n <= Math.min(to, from + 11); n++) { const x = realText(b + '.' + c + '.' + n); if (x) out.push(x); }
  return out.join(' ');
}

/* Apre l'editor a schermo intero. {id} vuoto = nuova meditazione (si crea alla prima lettera). */
export function open({id = null, b = null, c = null, from = 1, to = 1}) {
  build();
  const text = id ? (notes.record(id).note || '') : '';
  cur = {id, b, c, from, to, good: text, caret: text.length};
  lastResult = 'ok'; pasted = false;
  const refText = b == null ? 'Meditazione libera' : fmtRef({book: b, ch: c, v1: from, v2: to});
  ui.ref.textContent = refText;
  if (b != null) { const ic = document.createElement('span'); ic.setAttribute('aria-hidden', 'true'); setIcon(ic, 'right', 14); ui.ref.append(ic); }
  ui.ref.disabled = b == null;
  const q = quoteOf(b, c, from, to);
  ui.quote.hidden = !q; ui.qT.textContent = q; ui.qR.textContent = refText;
  ui.date.textContent = id ? dateText(notes.record(id).t) : dateText(Date.now());
  ui.ta.value = text;
  ui.status.textContent = id ? 'Salvato' : '';
  ui.status.classList.remove('warn');
  toggleMenu(false);
  paintState(text);
  $('editor').hidden = false;
  ui.fit?.();
  requestAnimationFrame(() => { if (!ui.ta.value) ui.ta.focus(); });
}

/* Avviso della nota rifiutata dal servizio (riga in cima all'editor) e contatore sul limite (sempre visibile) */
function paintState(value) {
  const rej = cur?.id ? sync.rejected().find(r => r.id === cur.id) : null;
  ui.notice.hidden = !rej;
  ui.notice.textContent = rej ? 'Questa meditazione non è stata salvata su Google: ' + rej.why + '.' : '';
  const b = noteBytes(value);
  ui.count.textContent = kbText(b) + ' KB di 8';
  ui.count.classList.toggle('near', b >= 7500 && b <= NOTE_LIMIT);
  ui.count.classList.toggle('over', b > NOTE_LIMIT);
  ui.mCopy.disabled = !value;
}
function statusFor(r, value) {
  if (r === 'limit') return pasted ? 'Il testo incollato è troppo lungo: con quello il limite di 8 KB verrebbe superato, quindi non è stato inserito.' : 'Limite di 8 KB raggiunto: l’ultima modifica non è stata aggiunta.';
  if (r !== 'ok') return 'Non salvato sul dispositivo: copia il testo prima di chiudere.';
  if (!api.isConfigured() && noteBytes(value) > NOTE_LIMIT) return 'Oltre 8 KB: collegando Google questa meditazione non sarà accettata.';
  if (navigator.onLine === false) return 'Salvato sul dispositivo · si sincronizza online';
  return 'Salvato';
}
function save() {
  if (!cur) return;
  let value = ui.ta.value;
  if (!cur.id) {
    if (!value.trim()) return;
    if (cur.b == null) cur.id = notes.newFreeId();
    else cur.id = notes.newId(cur.b, cur.c, cur.from, cur.to);
  }
  /* Testo svuotato: non si cancella in silenzio. Resta l'ultimo testo salvato; «Fine» chiede se eliminare. */
  if (!value.trim()) { ui.status.textContent = 'Testo vuoto'; ui.status.classList.remove('warn'); paintState(value); return; }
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
  pasted = false;
}

/* «Fine»: testo vuoto su una meditazione esistente = conferma di eliminazione; testo non salvato = conferma di chiusura */
async function requestClose() {
  if (!cur) return;
  if (cur.id && !ui.ta.value.trim() && cur.good.trim()) { await askDelete(); return; }
  if (cur.id) save();
  if (cur.id && lastResult !== 'ok') {
    const ok = await confirmDialog({title: 'Chiudere senza salvare?', text: 'Il testo non è ancora salvato sul dispositivo.', ok: 'Chiudi', cancel: 'Resta', danger: false});
    if (ok) close(true);
    return;
  }
  close();
}

export function close(skipSave = false) {
  if (!cur) return;
  if (cur.id && !skipSave && ui.ta.value.trim()) save();
  cur = null;
  $('editor').hidden = true;
  toggleMenu(false);
  emit('notes:changed');              // elenchi (Quaderno, lettore) si aggiornano anche dopo un salvataggio silenzioso
  hooks.onClose();
}

/* Gli avvisi di sincronizzazione aggiornano l'editor aperto (nota rifiutata, contatore) */
export function refreshNotice() { if (cur && ui.notice) paintState(ui.ta.value); }
