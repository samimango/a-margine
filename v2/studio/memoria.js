/* A memoria: imparare i versetti con ripetizione dilazionata (intervalli alla Leitner).
   Stessa chiave e stesso formato della vecchia app («A margine»), così i versetti già salvati lì si ritrovano qui:
     margine.memoria.cards = [{id, b, c, from, to, ref, text, added, due (aaaa-mm-gg), iv (giorni), lvl, reps, last}]
   I dati restano su questo dispositivo (non passano dalla sincronizzazione), come nella vecchia app.
   Intervalli: Difficile = domani e si riparte; Bene = 3 giorni poi ×2; Facile = 7 giorni poi ×2,5.
   Nel ripasso alcune parole sono nascoste (di più quando il versetto si sa meglio): un tocco le rivela. */
import {h} from '../core/dom.js';
import * as store from '../core/store.js';
import {setIcon, toast, confirmDialog} from '../ui.js';

const KEY = 'margine.memoria.cards';
export const MAX_VERSES = 8, MAX_CHARS = 900;

/* ---------- dati ---------- */
const pad = n => String(n).padStart(2, '0');
const isoDay = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return isoDay(new Date(y, m - 1, d + n)); };
const diffDays = (a, b) => { const p = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(a) - p(b)) / 86400000); };
export const today = () => isoDay();
export function load() {
  return store.getJson(KEY, [], 'array').filter(c => c && typeof c.id === 'string' && typeof c.text === 'string' && typeof c.due === 'string');
}
const save = list => store.setJson(KEY, list);
export const dueCards = (list = load(), day = today()) => list.filter(c => c.due <= day).sort((a, z) => a.due.localeCompare(z.due) || a.added - z.added);
export const dueCount = () => dueCards().length;
export const has = id => load().some(c => c.id === id);
export const idOf = sel => [sel.book, sel.ch, sel.from, sel.to].join('.');

/* Aggiunge un passo: 'ok' | 'exists' | 'notext' | 'long' | 'full' (memoria del dispositivo piena) */
export function addCard(sel) {
  const list = load(), id = idOf(sel);
  if (list.some(c => c.id === id)) return 'exists';
  const txt = (sel.text || '').replace(/\s+/g, ' ').trim();
  if (!txt) return 'notext';
  if (sel.to - sel.from + 1 > MAX_VERSES || txt.length > MAX_CHARS) return 'long';
  list.push({id, b: sel.book, c: sel.ch, from: sel.from, to: sel.to, ref: sel.ref, text: txt, added: Date.now(), due: today(), iv: 0, lvl: 0, reps: 0, last: 0});
  return save(list) ? 'ok' : 'full';
}
export function removeCard(id) { const list = load(), old = list.find(c => c.id === id); save(list.filter(c => c.id !== id)); return old; }
export function restoreCard(card) { const list = load(); if (!list.some(c => c.id === card.id)) { list.push(card); save(list); } }

export function nextInterval(card, grade) {
  const iv = card.iv || 0;
  if (grade === 'hard') return 1;
  if (grade === 'good') return iv < 3 ? 3 : Math.round(iv * 2);
  return iv < 7 ? 7 : Math.round(iv * 2.5);
}
export function rate(id, grade) {
  const list = load(), c = list.find(x => x.id === id); if (!c) return null;
  const iv = nextInterval(c, grade);
  c.lvl = grade === 'hard' ? 0 : (c.lvl || 0) + 1;
  c.iv = iv; c.due = addDays(today(), iv); c.reps = (c.reps || 0) + 1; c.last = Date.now();
  save(list); return c;
}
const inDays = n => n <= 0 ? 'oggi' : n === 1 ? 'domani' : n > 365 ? 'tra più di un anno' : 'tra ' + n + ' giorni';
export const dueLabel = (card, day = today()) => inDays(diffDays(card.due, day));

/* ---------- parole nascoste ---------- */
const SHORT = new Set('il lo la le gli i un uno una di a da in con su per tra fra e ed o ma che non si ci mi ti vi del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle come anche più quando dove chi cui'.split(' '));
const FRACTIONS = [0.25, 0.4, 0.55, 0.7, 0.85];
export const fractionFor = card => FRACTIONS[Math.min(card.lvl || 0, FRACTIONS.length - 1)];
function rng(seedStr) {
  let a = 2166136261; for (const ch of seedStr) { a ^= ch.charCodeAt(0); a = Math.imul(a, 16777619); }
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/* Spezza il testo in pezzi {pre, word, post, hide}. Parole brevi (<4 lettere) e articoli non si nascondono mai. */
export function pieces(card) {
  const tokens = card.text.split(/\s+/).filter(Boolean).map(tok => {
    const m = /^([^\p{L}\p{N}]*)([\p{L}\p{N}’'-]*[\p{L}\p{N}])?(.*)$/u.exec(tok);
    return m[2] ? {pre: m[1], word: m[2], post: m[3] || '', hide: false} : {pre: '', word: '', post: tok, hide: false};
  });
  const cand = tokens.map((t, i) => i).filter(i => { const w = tokens[i].word; return w.length >= 4 && !SHORT.has(w.toLowerCase()); });
  const want = cand.length ? Math.max(1, Math.round(cand.length * fractionFor(card))) : 0;
  const rand = rng(card.id + ':' + (card.reps || 0));
  for (const i of cand.map(i => [rand(), i]).sort((a, z) => a[0] - z[0]).slice(0, want).map(x => x[1])) tokens[i].hide = true;
  return tokens;
}

/* ---------- messaggi per il lettore ---------- */
export function addMessage(result) {
  return result === 'ok' ? 'Aggiunto ai versetti da imparare'
    : result === 'exists' ? 'È già tra i versetti da imparare'
    : result === 'long' ? 'Troppo lungo: al massimo ' + MAX_VERSES + ' versetti'
    : result === 'full' ? 'Memoria del dispositivo piena: non salvato'
    : 'Il testo di questo versetto non è ancora sul dispositivo';
}

/* ---------- pagina di Studio ---------- */
const ico = (name, size) => { const s = h('span', {'aria-hidden': 'true'}); setIcon(s, name, size); return s; };

/* page(ctx): pagina per la pila di Studio. Dentro: riepilogo del ripasso, elenco dei versetti, e il ripasso stesso. */
export function page(ctx) {
  return {title: 'A memoria', render(body) {
    const box = h('div', {class: 'mem'});
    body.append(box);
    const home = () => {
      const list = load().sort((a, z) => a.due.localeCompare(z.due) || a.b - z.b || a.c - z.c || a.from - z.from), due = dueCards(list);
      box.replaceChildren();
      if (!list.length) {
        box.append(h('div', {class: 'empty-state'}, ico('cards', 44),
          h('p', {class: 'es-t', text: 'Nessun versetto da imparare'}),
          h('p', {class: 'es-s', text: 'Nel lettore tocca un versetto, poi «Altro» e «Impara a memoria».'}),
          h('button', {class: 'btn tinted', type: 'button', text: 'Apri la Bibbia', on: {click: () => ctx.showSection('bibbia')}})));
        return;
      }
      const n = due.length;
      box.append(h('div', {class: 'card mem-today'},
        h('p', {class: 'mem-n', text: n ? String(n) : '✓'}),
        h('p', {class: 'mem-nt', text: n ? (n === 1 ? 'versetto da ripassare oggi' : 'versetti da ripassare oggi') : 'Per oggi hai finito'}),
        h('button', {class: 'btn block' + (n ? '' : ' tinted'), type: 'button', id: 'mem-start', text: n ? 'Inizia il ripasso' : 'Ripassa tutti lo stesso', on: {click: () => review(n ? due : list)}})));
      box.append(h('p', {class: 'list-group-l', text: list.length === 1 ? 'Un versetto' : list.length + ' versetti'}));
      const group = h('div', {class: 'list-group mem-list'});
      for (const c of list) {
        const open = h('button', {class: 'mem-open', type: 'button', 'aria-label': 'Apri ' + c.ref + ' nella Bibbia', on: {click: () => ctx.openRef(c.b, c.c, c.from)}},
          h('span', {class: 'mem-ref', text: c.ref}), h('span', {class: 'mem-prev', text: c.text}),
          h('span', {class: 'mem-meta', text: 'Prossimo ripasso: ' + dueLabel(c) + (c.reps ? ' · ripassato ' + c.reps + (c.reps === 1 ? ' volta' : ' volte') : '')}));
        const del = h('button', {class: 'mem-del', type: 'button', 'aria-label': 'Togli ' + c.ref, on: {click: async () => {
          if (!await confirmDialog({title: 'Togliere ' + c.ref + '?', text: 'Il versetto esce dai ripassi. Il testo nella Bibbia e le tue note restano.', ok: 'Togli'})) return;
          removeCard(c.id); toast('Tolto dai versetti da imparare'); home();
        }}});
        setIcon(del, 'trash', 20);
        group.append(h('div', {class: 'list-row mem-row'}, open, del));
      }
      box.append(group, h('p', {class: 'list-group-f', text: 'I versetti da imparare restano su questo dispositivo.'}));
    };

    function review(queue) {
      let i = 0;
      const total = queue.length;
      const show = () => {
        if (i >= total) {
          box.replaceChildren(h('div', {class: 'empty-state'}, ico('check', 44),
            h('p', {class: 'es-t', text: 'Ripasso finito'}),
            h('p', {class: 'es-s', text: total === 1 ? 'Hai ripassato un versetto.' : 'Hai ripassato ' + total + ' versetti.'}),
            h('button', {class: 'btn tinted', type: 'button', id: 'mem-done', text: 'Torna all’elenco', on: {click: home}})));
          return;
        }
        const card = queue[i], toks = pieces(card);
        const text = h('p', {class: 'mem-text'});
        const gaps = [];
        for (const t of toks) {
          if (t.pre) text.append(t.pre);
          if (t.hide) {
            const g = h('button', {class: 'mem-gap', type: 'button', 'aria-label': 'Parola nascosta: tocca per vederla', style: {'--n': String(Math.max(3, t.word.length))}});
            g.addEventListener('click', () => reveal(g, t.word));
            gaps.push([g, t.word]); text.append(g);
          } else if (t.word) text.append(t.word);
          text.append(t.post + ' ');
        }
        const reveal = (g, w) => { if (g.classList.contains('shown')) return; g.classList.add('shown'); g.textContent = w; g.removeAttribute('aria-label'); g.disabled = true; };
        const grades = h('div', {class: 'mem-grades', hidden: true});
        for (const [grade, label] of [['hard', 'Difficile'], ['good', 'Bene'], ['easy', 'Facile']]) {
          grades.append(h('button', {class: 'mem-grade ' + grade, type: 'button', 'data-grade': grade, on: {click: () => { rate(card.id, grade); i++; show(); }}},
            h('b', {text: label}), h('small', {text: inDays(nextInterval(card, grade))})));
        }
        const showAll = h('button', {class: 'btn block', type: 'button', id: 'mem-show', text: 'Mostra tutto', on: {click: () => {
          for (const [g, w] of gaps) reveal(g, w);
          showAll.hidden = true; grades.hidden = false; hint.textContent = 'Quanto lo sapevi?';
        }}});
        const hint = h('p', {class: 'mem-hint', text: 'Dillo a voce o a mente, poi controlla. Un tocco su uno spazio mostra la parola.'});
        box.replaceChildren(
          h('div', {class: 'mem-top'},
            h('button', {class: 'btn text sm', type: 'button', id: 'mem-quit', text: 'Chiudi', on: {click: home}}),
            h('span', {class: 'mem-count', text: (i + 1) + ' di ' + total})),
          h('div', {class: 'mem-bar', 'aria-hidden': 'true'}, h('span', {style: {width: Math.round(i / total * 100) + '%'}})),
          h('div', {class: 'card mem-card'}, h('p', {class: 'mem-cref', text: card.ref}), text),
          hint, showAll, grades);
        window.scrollTo(0, 0);
      };
      show();
    }
    home();
  }};
}
