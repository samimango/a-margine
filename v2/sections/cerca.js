/* Sezione Cerca. Campo in alto; riconosce i riferimenti («Rm 8,28» → «Vai a Romani 8,28»);
   cerca parole e frasi in tre posti: testo dei capitoli in cache e importati (locale), servizio Google
   (wordSearch, come la vecchia app: serve il collegamento) e, se attivato nei filtri, le meditazioni.
   Sotto il campo: pillole «Tutta la Bibbia», «Antico Testamento», «Nuovo Testamento», «Libro…». Il servizio
   non filtra per libro né per testamento: il filtro si applica anche ai risultati online ricevuti.
   I risultati della Bibbia sono raggruppati per libro, in ordine biblico; ogni gruppo si comprime al tocco.
   Tocco su un risultato → lettore al versetto, evidenziato. Stato vuoto con due righe di spiegazione. */
import * as api from '../core/api.js';
import * as chapters from '../core/chapters.js';
import * as notes from '../core/notes.js';
import * as offline from '../offline.js';
import {names, parseRef, fmtRef, norm, bounds} from '../core/bible.js';
import {h} from '../core/dom.js';
import {openSheet, closeSheet, segmented, setIcon, emptyState} from '../ui.js';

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

/* Ambito: testamento ('all' | 'ot' | 'nt') e libro (-1 = nessuno). Il libro prevale sul testamento. */
export function inScopeOf(b, scope) {
  if (scope.book >= 0) return b === scope.book;
  if (scope.testament === 'ot') return b < 39;
  if (scope.testament === 'nt') return b >= 39;
  return true;
}

/* Risultati raggruppati per libro, in ordine biblico; dentro il gruppo per capitolo e versetto.
   Ogni voce ha b (libro), c (capitolo), v (versetto). Il gruppo porta il nome del libro e le sue voci. */
export function groupByBook(list) {
  const byBook = new Map();
  for (const x of list) {
    if (!byBook.has(x.b)) byBook.set(x.b, []);
    byBook.get(x.b).push(x);
  }
  return [...byBook.keys()].sort((a, b) => a - b).map(b => ({
    b, name: names[b], items: byBook.get(b).slice().sort((x, y) => x.c - y.c || x.v - y.v),
  }));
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

let savedSearch = null;
export function mount(el, ctx) {
  el.replaceChildren();
  el.classList.add('sec', 'sec-cerca');
  const st = {tab: 'bible', testament: 'all', book: -1, notes: false, run: 0, term: '', start: 1, recent: false,
    seen: null, collapsed: new Set(), localCount: 0, noteCount: 0, total: 0};
  if (savedSearch) Object.assign(st, savedSearch.filters);
  const inScope = b => inScopeOf(b, st);
  let items = [];   // risultati della Bibbia per la ricerca in corso: {b, c, v, ref, text, tap}

  const input = h('input', {class: 'sec-input', type: 'search', placeholder: 'Parola, frase o riferimento', 'aria-label': 'Cerca nella Bibbia', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', name: 'cerca-testo', 'data-form-type': 'other', 'data-lpignore': 'true', 'data-1p-ignore': ''});
  const filterBtn = h('button', {class: 'sec-filter', type: 'button', 'aria-label': 'Filtri avanzati'});
  filterBtn.innerHTML = '<svg class="svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>';
  const form = h('form', {class: 'sec-search', role: 'search'}, h('span', {class: 'sec-lens', 'aria-hidden': 'true'}), input, filterBtn);
  const pills = h('div', {class: 'sec-scope', role: 'group', 'aria-label': 'Ambito della ricerca'});
  const jump = h('div', {class: 'sec-jump'});
  const status = h('p', {class: 'sec-status', role: 'status'});
  const hits = h('div', {class: 'sec-hits'});
  const more = h('button', {class: 'sec-more', type: 'button', text: 'Altri risultati', hidden: true});
  const help = h('div', {class: 'sec-help'});
  const recentBox = h('div', {class: 'sec-recent'});
  const scope = h('div', {class: 'segwrap'});
  const body = h('div', {class: 'sec-col'}, h('h1', {class: 'sec-title', text: 'Cerca'}), form, pills, jump, scope, status, hits, more, help, recentBox);
  el.append(body);
  let timer = 0;

  function drawScope() {
    scope.replaceChildren(segmented([['bible', 'Bibbia'], ['notes', 'Le mie note']], st.tab, v => {
      st.tab = v; st.run++; hits.replaceChildren(); status.textContent = ''; more.hidden = true;
      drawScope(); drawPills(); if (input.value.trim()) run(); else renderEmpty();
    }, 'Dove cercare'));
  }

  /* Pillole sotto il campo: una sola attiva. «Libro…» apre il foglio con l'elenco dei libri */
  function drawPills() {
    const pill = (text, on, onTap, ic) => {
      const b = h('button', {class: 'chip chip-text sec-pill' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), on: {click: onTap}});
      if (ic) { const s = h('span', {class: 'sec-pill-ic', 'aria-hidden': 'true'}); setIcon(s, ic, 16); b.append(s); }
      b.append(h('span', {text}));
      return b;
    };
    const setScope = (testament, book) => {
      st.testament = testament; st.book = book;
      drawPills();
      if (input.value.trim()) run();
    };
    pills.replaceChildren(
      pill('Tutta', st.testament === 'all' && st.book < 0, () => setScope('all', -1)),
      pill('Antico', st.testament === 'ot' && st.book < 0, () => setScope('ot', -1)),
      pill('Nuovo', st.testament === 'nt' && st.book < 0, () => setScope('nt', -1)),
      pill(st.book >= 0 ? names[st.book] : 'Libro…', st.book >= 0, () => openBookSheet(), 'book'));
  }

  function renderEmpty() {
    help.replaceChildren(); recentBox.replaceChildren();
    if (input.value.trim()) return;
    const what = st.tab === 'bible'
      ? 'Cerca una parola o una frase nel testo della Bibbia.'
      : 'Cerca nelle tue meditazioni: una parola o una frase nel testo.';
    const how = 'Puoi anche scrivere un riferimento, per esempio «Rm 8,28».';
    help.append(emptyState({icon: 'search', title: st.tab === 'bible' ? 'Cerca nella Bibbia' : 'Cerca nelle meditazioni', text: what + ' ' + how}));
    const recent = notes.recentSearches();
    if (recent.length) recentBox.append(h('p', {class: 'sec-sub', text: 'Ricerche recenti'}), h('div', {class: 'chips'}, ...recent.map(t => h('button', {class: 'chip chip-text', type: 'button', text: t, on: {click: () => { input.value = t; submit(); }}}))));
  }

  function renderJump(q) {
    jump.replaceChildren();
    const r = parseRef(q);
    if (!r) return;
    const b = h('button', {class: 'sec-row sec-goto', type: 'button'});
    const ic = h('span', {class: 'sec-row-ic', 'aria-hidden': 'true'}); setIcon(ic, 'ref', 18);
    b.append(ic, h('strong', {text: 'Vai a ' + fmtRef(r)}), h('span', {class: 'dim', text: 'Apri il passo nel lettore'}));
    b.addEventListener('click', () => ctx.openRef(r.book, r.ch, r.v1 ?? 1));
    jump.append(b);
  }

  function resultRow(ref, snippet, onTap, extra) {
    const r = h('button', {class: 'sec-row', type: 'button'});
    const bk = h('span', {class: 'sec-row-ic', 'aria-hidden': 'true'}); setIcon(bk, 'book', 16);
    r.append(h('span', {class: 'sec-ref-l'}, bk, h('strong', {class: 'sec-ref', text: ref})), h('span', {class: 'sec-snip'}, snippet));
    if (extra) r.append(extra);
    r.addEventListener('click', onTap);
    return r;
  }

  /* Risultati della Bibbia raggruppati per libro; ogni gruppo si comprime e si espande al tocco */
  function paintHits() {
    hits.replaceChildren();
    for (const g of groupByBook(items)) {
      const open = !st.collapsed.has(g.b);
      const head = h('button', {class: 'sec-gh', type: 'button', 'aria-expanded': String(open)},
        h('span', {class: 'sec-gh-t', text: g.name + ' · ' + g.items.length}),
        h('span', {class: 'chev', 'aria-hidden': 'true'}));
      head.addEventListener('click', () => {
        if (st.collapsed.has(g.b)) st.collapsed.delete(g.b); else st.collapsed.add(g.b);
        paintHits();
      });
      const box = h('div', {class: 'sec-grp'}, head);
      if (open) for (const x of g.items) box.append(resultRow(x.ref, snippetOf(x.text, st.term), x.tap));
      hits.append(box);
    }
  }

  function localNotes(term) {
    const re = termRegex(term);
    return notes.noteIds().filter(id => {
      if (id.startsWith('free.')) { re.lastIndex = 0; return st.tab === 'notes' && re.test(notes.record(id).note || ''); }
      const [b] = idParts(id);
      if (!inScope(b)) return false;
      re.lastIndex = 0;
      return re.test(notes.record(id).note || '');
    });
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

  async function run(append = false) {
    const token = ++st.run;
    const term = append ? st.term : input.value.trim();
    if (!term) { status.textContent = ''; hits.replaceChildren(); more.hidden = true; renderEmpty(); return; }
    if (!append) { st.term = term; st.start = 1; items = []; st.collapsed = new Set(); hits.replaceChildren(); notes.rememberSearch(term); }
    help.replaceChildren(); recentBox.replaceChildren();
    more.hidden = true;
    if (st.tab === 'notes') {
      const ids = localNotes(term);
      if (token !== st.run) return;
      status.textContent = ids.length ? ids.length + ' meditazioni trovate' : 'Nessuna meditazione trovata.';
      for (const id of ids) {
        const [b, c, v] = idParts(id);
        hits.append(resultRow(id.startsWith('free.') ? 'Meditazione libera' : notes.ref(id), snippetOf(notes.record(id).note, term), () => ctx.openNote(id)));
      }
      return;
    }
    status.textContent = 'Ricerca in corso…';
    if (!append) {
      const local = await localBible(term);
      if (token !== st.run) return;
      st.seen = new Set();
      items = [];
      for (const x of local) {
        st.seen.add(x.b + '.' + x.c + '.' + x.v);
        items.push({b: x.b, c: x.c, v: x.v, ref: fmtRef({book: x.b, ch: x.c, v1: x.v}), text: x.text, tap: () => ctx.openRef(x.b, x.c, x.v)});
      }
      st.localCount = local.length;
      st.noteCount = 0;
      if (st.notes) {
        const ids = localNotes(term);
        for (const id of ids) {
          const [b, c, v] = idParts(id);
          items.push({b, c, v, ref: notes.ref(id) + ' · meditazione', text: notes.record(id).note, tap: () => ctx.openNote(id)});
        }
        st.noteCount = ids.length;
      }
      paintHits();
    }
    const extra = st.noteCount ? ' · ' + st.noteCount + ' nelle meditazioni' : '';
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

  /* Ricerca nel testo completo tramite il servizio (wordSearch, come la vecchia app).
     Il servizio non accetta libro né testamento: il filtro si applica ai risultati ricevuti. */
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
      if (book < 0 || !inScope(book)) continue;
      const ch = Number(m[2] || 1), v = Number(m[3]);
      const key = book + '.' + ch + '.' + v;
      if (st.seen?.has(key)) continue;          // già tra i versetti del dispositivo o già mostrato
      st.seen?.add(key);
      items.push({b: book, c: ch, v, ref: reference, text: snippet, tap: () => ctx.openRef(book, ch, v)});
    }
    paintHits();
    st.start += headings.length;
    st.total = total;
    status.textContent = (st.localCount ? st.localCount + ' sul dispositivo · ' : '') + (total ? total + ' nella Bibbia' : 'nessun versetto in più nella Bibbia');
    more.hidden = !headings.length || (total ? st.start > total : headings.length < 20);
  }

  /* Foglio «Libro…»: i 66 libri in ordine biblico, con i due testamenti */
  function openBookSheet() {
    openSheet({title: 'Libro', dir: 'bottom tall', build: ({body}) => {
      const pick = b => () => {
        st.book = b;
        if (b >= 0) st.testament = 'all';
        closeSheet(true);
        drawPills();
        if (input.value.trim()) run();
      };
      const row = (b, text) => {
        const r = h('button', {class: 'row' + (st.book === b ? ' on' : ''), type: 'button', 'aria-pressed': String(st.book === b), on: {click: pick(b)}});
        r.append(h('span', {class: 'grow', text}));
        return r;
      };
      const list = h('div', {class: 'sec-books'}, row(-1, 'Tutti i libri'));
      names.forEach((n, i) => {
        if (i === 0) list.append(h('p', {class: 'pk-sep', text: 'Antico Testamento'}));
        if (i === 39) list.append(h('p', {class: 'pk-sep', text: 'Nuovo Testamento'}));
        list.append(row(i, n));
      });
      body.append(list);
    }});
  }

  function submit() { clearTimeout(timer); run(); }
  input.addEventListener('input', () => {
    ++st.run; // invalida subito le risposte della ricerca precedente, anche durante il debounce
    renderJump(input.value);
    clearTimeout(timer);
    timer = setTimeout(() => { if (input.value.trim()) run(); else { hits.replaceChildren(); status.textContent = ''; more.hidden = true; renderEmpty(); } }, 300);
    if (!input.value.trim()) renderEmpty();
  });
  form.addEventListener('submit', e => { e.preventDefault(); submit(); input.blur(); });
  more.addEventListener('click', () => run(true));
  filterBtn.addEventListener('click', () => openFilters());

  /* Foglio «Filtri»: l'interruttore per includere le meditazioni (testamento e libro sono nelle pillole) */
  function openFilters() {
    openSheet({title: 'Filtri', build: ({body}) => {
      const sw = h('button', {class: 'row sw', type: 'button', role: 'switch', 'aria-checked': String(st.notes)});
      sw.append(h('span', {class: 'grow', text: 'Anche nelle mie meditazioni'}), h('span', {class: 'knob'}));
      sw.addEventListener('click', () => { st.notes = !st.notes; sw.setAttribute('aria-checked', String(st.notes)); });
      body.append(h('div', {class: 'grp'}, sw));
      body.append(h('button', {class: 'pill solid sec-apply', type: 'button', text: 'Applica', on: {click: () => { closeSheet(true); filterBtn.classList.toggle('on', st.notes); if (input.value.trim()) run(); }}}));
    }});
  }

  drawScope();
  drawPills();
  renderEmpty();
  /* tornando a Cerca si ritrovano il testo e i filtri di prima (senza aprire la tastiera) */
  if (savedSearch?.query) { input.value = savedSearch.query; filterBtn.classList.toggle('on', st.notes); run(); }
  return {unmount() { clearTimeout(timer); st.run++; savedSearch = {query: input.value, filters: {tab: st.tab, testament: st.testament, book: st.book, notes: st.notes}}; }};
}
