/* Sezione Cerca. Campo in alto; riconosce i riferimenti («Rm 8,28» → «Vai a Romani 8,28»);
   cerca parole e frasi in tre posti: testo dei capitoli in cache e importati (locale), servizio Google
   (wordSearch, come la vecchia app: serve il collegamento) e, se attivato nei filtri, le meditazioni.
   Tocco su un risultato → lettore al versetto, evidenziato. Stato vuoto con due righe di spiegazione. */
import * as api from '../core/api.js';
import * as chapters from '../core/chapters.js';
import * as notes from '../core/notes.js';
import * as offline from '../offline.js';
import {names, parseRef, fmtRef, norm, bounds} from '../core/bible.js';
import {h} from '../core/dom.js';
import {openSheet, closeSheet, segmented} from '../ui.js';

const MAX_LOCAL = 200;

/* Espressione che trova il termine anche senza accenti e senza distinguere maiuscole */
export function termRegex(term) {
  const parts = term.trim().split(/\s+/).map(w => [...w].map(ch => {
    const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const alts = {a: 'aàáâ', e: 'eèéê', i: 'iìíî', o: 'oòóô', u: 'uùúû'}[base];
    if (alts) return '[' + alts + alts.toUpperCase() + ']';
    return base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join(''));
  return new RegExp(parts.join('\\s+'), 'giu');
}

/* Frase con il termine evidenziato (nodi di testo e <mark>, mai innerHTML) */
export function snippetOf(text, term, width = 150) {
  const s = String(text || '');
  const re = termRegex(term);
  const m = re.exec(s);
  const at = m ? m.index : 0;
  const from = Math.max(0, at - 60), to = Math.min(s.length, at + width);
  const body = (from > 0 ? '…' : '') + s.slice(from, to) + (to < s.length ? '…' : '');
  const out = [];
  let last = 0;
  const local = termRegex(term);
  for (const hit of body.matchAll(local)) {
    if (hit.index > last) out.push(body.slice(last, hit.index));
    out.push(h('mark', {class: 'hit-mark', text: hit[0]}));
    last = hit.index + hit[0].length;
  }
  if (last < body.length) out.push(body.slice(last));
  return out.length ? out : [body];
}

const idParts = id => id.split('.').map(Number);

/* Tutti i versetti disponibili localmente: capitoli in cache, testo importato, di prova */
async function localVerses() {
  const map = new Map();
  for (const [id, t] of Object.entries({...chapters.sampleText(), ...chapters.passages})) map.set(id, t);
  let keys = [];
  try { keys = await chapters.cachedSections(); } catch { keys = []; }
  for (const k of keys) {
    const row = await chapters.cacheGet(k);
    if (row) for (const [id, t] of Object.entries(row)) map.set(id, t);
  }
  return map;
}

export function mount(el, ctx) {
  el.replaceChildren();
  el.classList.add('sec', 'sec-cerca');
  const st = {tab: 'bible', testament: 'all', book: -1, notes: false, run: 0, term: '', start: 1, recent: false};

  const input = h('input', {class: 'sec-input', type: 'search', placeholder: 'Parola, frase o riferimento', 'aria-label': 'Cerca nella Bibbia', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', name: 'cerca-testo', 'data-form-type': 'other', 'data-lpignore': 'true', 'data-1p-ignore': ''});
  const filterBtn = h('button', {class: 'sec-filter', type: 'button', 'aria-label': 'Filtri avanzati'});
  filterBtn.innerHTML = '<svg class="svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>';
  const form = h('form', {class: 'sec-search', role: 'search'}, h('span', {class: 'sec-lens', 'aria-hidden': 'true'}), input, filterBtn);
  const jump = h('div', {class: 'sec-jump'});
  const status = h('p', {class: 'sec-status', role: 'status'});
  const hits = h('div', {class: 'sec-hits'});
  const more = h('button', {class: 'sec-more', type: 'button', text: 'Altri risultati', hidden: true});
  const help = h('div', {class: 'sec-help'});
  const recentBox = h('div', {class: 'sec-recent'});
  const scope = h('div', {class: 'segwrap'});
  const body = h('div', {class: 'sec-col'}, h('h1', {class: 'sec-title', text: 'Cerca'}), form, jump, scope, status, hits, more, help, recentBox);
  el.append(body);
  let timer = 0;

  function drawScope() {
    scope.replaceChildren(segmented([['bible', 'Bibbia'], ['notes', 'Le mie note']], st.tab, v => {
      st.tab = v; st.run++; hits.replaceChildren(); status.textContent = ''; more.hidden = true;
      drawScope(); if (input.value.trim()) run(); else renderEmpty();
    }, 'Dove cercare'));
  }

  function renderEmpty() {
    help.replaceChildren(); recentBox.replaceChildren();
    if (input.value.trim()) return;
    const what = st.tab === 'bible'
      ? 'Cerca una parola o una frase nel testo della Bibbia.'
      : 'Cerca nelle tue meditazioni: una parola o una frase nel testo.';
    const how = 'Puoi anche scrivere un riferimento, per esempio «Rm 8,28».';
    help.append(h('p', {class: 'sec-what', text: what}), h('p', {class: 'sec-what dim', text: how}));
    const recent = notes.recentSearches();
    if (recent.length) recentBox.append(h('p', {class: 'sec-sub', text: 'Ricerche recenti'}), h('div', {class: 'chips'}, ...recent.map(t => h('button', {class: 'chip chip-text', type: 'button', text: t, on: {click: () => { input.value = t; submit(); }}}))));
  }

  function renderJump(q) {
    jump.replaceChildren();
    const r = parseRef(q);
    if (!r) return;
    const b = h('button', {class: 'sec-row sec-goto', type: 'button'});
    b.append(h('strong', {text: 'Vai a ' + fmtRef(r)}), h('span', {class: 'dim', text: 'Apri il passo nel lettore'}));
    b.addEventListener('click', () => ctx.openRef(r.book, r.ch, r.v1 ?? 1));
    jump.append(b);
  }

  function resultRow(ref, snippet, onTap, extra) {
    const r = h('button', {class: 'sec-row', type: 'button'});
    r.append(h('strong', {class: 'sec-ref', text: ref}), h('span', {class: 'sec-snip'}, snippet));
    if (extra) r.append(extra);
    r.addEventListener('click', onTap);
    return r;
  }

  function inScope(b) {
    if (st.book >= 0) return b === st.book;
    if (st.testament === 'ot') return b < 39;
    if (st.testament === 'nt') return b >= 39;
    return true;
  }

  async function localBible(term) {
    const map = await localVerses();
    const re = termRegex(term);
    const found = [];
    for (const [id, text] of map) {
      const [b, c, v] = idParts(id);
      if (!names[b] || !inScope(b)) continue;
      re.lastIndex = 0;
      if (re.test(text)) found.push({id, b, c, v, text});
    }
    found.sort((x, y) => x.b - y.b || x.c - y.c || x.v - y.v);
    return found.slice(0, offline.isComplete() ? 1000 : MAX_LOCAL);
  }

  function localNotes(term) {
    const re = termRegex(term);
    return notes.noteIds().filter(id => {
      if (id.startsWith('free.')) return false;
      const [b] = idParts(id);
      if (!inScope(b)) return false;
      re.lastIndex = 0;
      return re.test(notes.record(id).note || '');
    });
  }

  async function run(append = false) {
    const term = append ? st.term : input.value.trim();
    if (!term) { status.textContent = ''; hits.replaceChildren(); more.hidden = true; renderEmpty(); return; }
    const token = ++st.run;
    if (!append) { st.term = term; st.start = 1; hits.replaceChildren(); notes.rememberSearch(term); }
    help.replaceChildren(); recentBox.replaceChildren();
    more.hidden = true;
    if (st.tab === 'notes') {
      const ids = localNotes(term);
      if (token !== st.run) return;
      status.textContent = ids.length ? ids.length + ' meditazioni trovate' : 'Nessuna meditazione trovata.';
      for (const id of ids) {
        const [b, c, v] = idParts(id);
        hits.append(resultRow(notes.ref(id), snippetOf(notes.record(id).note, term), () => ctx.openRef(b, c, v)));
      }
      return;
    }
    status.textContent = 'Ricerca in corso…';
    if (!append) {
      const local = await localBible(term);
      if (token !== st.run) return;
      const seen = new Set();
      for (const x of local) {
        seen.add(x.b + '.' + x.c + '.' + x.v);
        hits.append(resultRow(fmtRef({book: x.b, ch: x.c, v1: x.v}), snippetOf(x.text, term), () => ctx.openRef(x.b, x.c, x.v)));
      }
      st.seen = seen;
      st.localCount = local.length;
    }
    let extra = '';
    if (st.notes) {
      const ids = localNotes(term);
      for (const id of ids) {
        const [b, c, v] = idParts(id);
        hits.append(resultRow(notes.ref(id) + ' · meditazione', snippetOf(notes.record(id).note, term), () => ctx.openRef(b, c, v)));
      }
      extra = ids.length ? ' · ' + ids.length + ' nelle meditazioni' : '';
    }
    const localLine = (st.localCount ? st.localCount + ' versetti sul dispositivo' : 'Nessun versetto sul dispositivo') + extra;
    if (offline.isComplete()) {
      status.textContent = localLine + ' · cercato in tutta la Bibbia, senza Google.';
    } else if (api.isConfigured()) {
      status.textContent = localLine + ' · ricerca in tutta la Bibbia…';
      try {
        await onlineBible(term, token, append);
      } catch {
        if (token !== st.run) return;
        status.textContent = localLine + ' · la ricerca in tutta la Bibbia non è disponibile adesso.';
      }
    } else {
      status.textContent = localLine + ' · collega Google per cercare in tutta la Bibbia.';
    }
  }

  /* Ricerca nel testo completo tramite il servizio (wordSearch, come la vecchia app) */
  async function onlineBible(term, token, append) {
    const html = await api.call('wordSearch', {term, start: st.start});
    if (token !== st.run) return;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const headings = [...doc.querySelectorAll('#brano h1')];
    const summary = doc.querySelector('h3 + p')?.textContent || '';
    const total = Number(summary.match(/in (\d+) versett/i)?.[1]) || 0;
    for (const hd of headings) {
      const reference = hd.textContent.trim(), snippet = hd.nextElementSibling?.textContent || '';
      const m = reference.match(/^(.+?)\s+(?:(\d+):)?(\d+)$/);
      const book = m ? names.findIndex(n => norm(n) === norm(m[1])) : -1;
      if (book < 0) continue;
      const ch = Number(m[2] || 1), v = Number(m[3]);
      if (st.seen?.has(book + '.' + ch + '.' + v)) continue;          // già tra i versetti del dispositivo
      hits.append(resultRow(reference, snippetOf(snippet, term), () => ctx.openRef(book, ch, v)));
    }
    st.start += headings.length;
    st.total = total;
    status.textContent = (st.localCount ? st.localCount + ' sul dispositivo · ' : '') + (total ? total + ' nella Bibbia' : 'nessun versetto in più nella Bibbia');
    more.hidden = !headings.length || (total ? st.start > total : headings.length < 20);
  }

  function submit() { clearTimeout(timer); run(); }
  input.addEventListener('input', () => {
    renderJump(input.value);
    clearTimeout(timer);
    timer = setTimeout(() => { if (input.value.trim()) run(); else { hits.replaceChildren(); status.textContent = ''; more.hidden = true; renderEmpty(); } }, 300);
    if (!input.value.trim()) renderEmpty();
  });
  form.addEventListener('submit', e => { e.preventDefault(); submit(); input.blur(); });
  more.addEventListener('click', () => run(true));
  filterBtn.addEventListener('click', () => openFilters());

  function openFilters() {
    openSheet({title: 'Filtri', build: ({body}) => {
      const grp = (label, control) => { const g = h('div', {class: 'grp'}, h('p', {class: 'grp-l', text: label}), control); body.append(g); };
      grp('Testamento', segmented([['all', 'Tutti'], ['ot', 'Antico'], ['nt', 'Nuovo']], st.testament, v => { st.testament = v; if (v !== 'all') { /* il libro scelto resta valido solo nel suo testamento */ } }, 'Testamento'));
      const sel = h('select', {class: 'sec-select', 'aria-label': 'Libro'});
      sel.append(h('option', {value: '-1', text: 'Tutti i libri'}));
      names.forEach((n, i) => sel.append(h('option', {value: String(i), text: n})));
      sel.value = String(st.book);
      sel.addEventListener('change', () => { st.book = Number(sel.value); });
      grp('Libro', sel);
      const sw = h('button', {class: 'row sw', type: 'button', role: 'switch', 'aria-checked': String(st.notes)});
      sw.append(h('span', {class: 'grow', text: 'Anche nelle mie meditazioni'}), h('span', {class: 'knob'}));
      sw.addEventListener('click', () => { st.notes = !st.notes; sw.setAttribute('aria-checked', String(st.notes)); });
      body.append(h('div', {class: 'grp'}, sw));
      body.append(h('button', {class: 'pill solid sec-apply', type: 'button', text: 'Applica', on: {click: () => { closeSheet(true); filterBtn.classList.toggle('on', st.book >= 0 || st.testament !== 'all' || st.notes); if (input.value.trim()) run(); }}}));
    }});
  }

  drawScope();
  renderEmpty();
  setTimeout(() => { if (!el.hidden && !input.value) input.focus({preventScroll: true}); }, 0);
  /* se la sezione cambia da fuori, lo stato vuoto resta corretto */
  return {unmount() { clearTimeout(timer); st.run++; }};
}
