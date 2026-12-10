/* Sezione Studio: elenco iOS degli strumenti, ricerca in alto, una pagina per strumento.
   mount(el, ctx, params): params {kind, id} apre direttamente una scheda (es. «Approfondisci in Studio» dal lettore);
   kind 'misura' apre il convertitore già impostato su quell'unità (params.n: il numero del versetto, se c'è).
   La pila delle pagine resta tra un passaggio e l'altro nelle altre sezioni. */
import {h} from '../core/dom.js';
import {norm} from '../core/bible.js';
import * as dati from '../studio/dati.js';
import * as S from '../studio/schede.js';
import * as A from '../studio/atlante.js';

let root = null, ctx = null, stack = [];

export function mount(el, c, params) {
  ctx = c;
  A.css('../sections-studio.css');
  root = h('div', {class: 'st-root'});
  el.replaceChildren(root);
  if (params?.kind === 'misura') {
    stack = [listPage(), misurePage({id: params.id, n: params.n})];
    draw();
    return {unmount() { rememberPage(); stack[stack.length - 1]?.dispose?.(); }};
  }
  if (params?.kind) {
    stack = [listPage()];
    draw();
    openEntry(params.kind, params.id);
    return {unmount() { rememberPage(); stack[stack.length - 1]?.dispose?.(); }};
  }
  if (!stack.length) stack = [listPage()];
  draw();
  return {unmount() { rememberPage(); stack[stack.length - 1]?.dispose?.(); }};
}

/* ---------- pila delle pagine ---------- */
function rememberPage() {
  const page = stack[stack.length - 1]; if (!page || !root?.isConnected) return;
  page.scrollY = window.scrollY;
  page.query = root.querySelector('input[type="search"]')?.value || '';
}
function push(page) { rememberPage(); stack[stack.length - 1]?.dispose?.(); stack.push(page); draw('forward'); window.scrollTo(0, 0); }
function pop() {
  const p = stack.pop();
  p?.dispose?.();
  if (!stack.length) stack = [listPage()];
  draw('back');
  const current = stack[stack.length - 1];
  window.scrollTo(0, current.scrollY || 0);
}
function draw(direction = '') {
  const top = stack[stack.length - 1], parent = stack[stack.length - 2];
  root.replaceChildren();
  if (parent) {
    root.append(h('header', {class: 'st-bar'},
      h('button', {class: 'st-back', type: 'button', 'aria-label': 'Indietro, ' + parent.title, on: {click: pop}},
        h('span', {class: 'chev l', 'aria-hidden': 'true'}), h('span', {text: parent.title}))));
  }
  const body = h('div', {class: 'st-body' + (direction ? ' st-enter-' + direction : '')});
  if (!top.noTitle) body.append(h('h1', {class: 'st-h1', text: top.title}));
  root.append(body);
  top.render(body);
  const input = body.querySelector('input[type="search"]');
  if (input && top.query) { input.value = top.query; input.dispatchEvent(new Event('input')); }
}

/* ---------- elementi di elenco ---------- */
function li(title, sub, onTap) {
  return h('button', {class: 'st-li', type: 'button', on: {click: onTap}},
    h('span', {class: 'st-li-main'}, h('span', {class: 'st-li-t', text: title}), sub ? h('span', {class: 'st-li-s', text: sub}) : null),
    h('span', {class: 'chev', 'aria-hidden': 'true'}));
}
const group = (label, items) => h('section', {class: 'st-group'}, label ? h('p', {class: 'st-group-l', text: label}) : null,
  h('div', {class: 'st-group-in'}, items));
const byName = (a, b) => a.localeCompare(b, 'it');

/* ---------- pagine ---------- */
const tavolePage = () => ({title: 'Atlante tradizionale', render(body) { A.tavole(body); }});
function mappaPage(luogo) {
  const page = {title: 'Atlante interattivo', dispose: null, render(body) {
    page.dispose = A.mappa(body, ctx, {luogo});
  }};
  return page;
}
const libreriaPage = (title, load, rowOf) => ({title, render(body) {
  const page = stack[stack.length - 1];
  const box = h('div', {}, h('p', {class: 'st-hint', text: 'Caricamento…'}));
  body.append(box);
  load().then(list => {
    if (!body.isConnected) return;
    box.replaceChildren(searchBox(list, rowOf));
    const input = box.querySelector('input');
    if (page.query) { input.value = page.query; input.dispatchEvent(new Event('input')); }
    if (page.scrollY) window.scrollTo(0, page.scrollY);
  })
    .catch(() => box.replaceChildren(h('p', {class: 'st-hint', text: 'Non riesco a leggere questi dati. Riprova con la rete attiva.'})));
}});

/* Campo di ricerca in una lista: filtra le voci mentre si scrive */
function searchBox(list, rowOf) {
  const box = h('div', {class: 'st-list-box'});
  const input = h('input', {class: 'st-input', type: 'search', placeholder: 'Cerca', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, 'aria-label': 'Cerca in questa lista'});
  const out = h('div');
  const paint = () => {
    const q = norm(input.value);
    out.replaceChildren();
    const hits = q ? list.filter(x => x.key.includes(q)) : list;
    if (!hits.length) { out.append(h('p', {class: 'st-hint', text: 'Nessuna voce.'})); return; }
    out.append(group('', hits.map(rowOf)));
  };
  input.addEventListener('input', paint);
  box.append(input, out);
  paint();
  return box;
}

const luoghiPage = () => libreriaPage('Luoghi',
  () => dati.places().then(all => all.map(p => ({key: norm([p.nome_it, ...(p.forme || [])].join(' ')), node: p}))
    .sort((a, b) => byName(a.node.nome_it, b.node.nome_it))),
  x => li(x.node.nome_it, x.node.tipo, () => openEntry('luogo', x.node.id)));

const personaggiPage = () => libreriaPage('Personaggi',
  () => dati.people().then(all => all.map(p => ({key: norm([p.nome, ...(p.forme || [])].join(' ')), node: p}))
    .sort((a, b) => byName(a.node.nome, b.node.nome))),
  x => li(x.node.nome, x.node.ruolo, () => openEntry('personaggio', x.node.id)));

/* Il convertitore tiene l'unità e il numero nella pagina: restano quando si apre una scheda e si torna indietro */
function misurePage(preset) {
  const n = Number(preset?.n);
  const st = {id: preset?.id || 'talento', n: Number.isFinite(n) && n > 0 ? n : 1};
  return {title: 'Misure e monete', render(body) {
    const box = h('div', {}, h('p', {class: 'st-hint', text: 'Caricamento…'}));
    body.append(box);
    dati.measures().then(all => box.replaceChildren(S.misureConv(all, {openCard: id => openEntry('misura', id)}, st)))
      .catch(() => box.replaceChildren(h('p', {class: 'st-hint', text: 'Non riesco a leggere le misure. Riprova con la rete attiva.'})));
  }};
}

const libriPage = () => libreriaPage('Contesto dei libri',
  () => dati.books().then(all => all.map(b => ({key: norm(b.nome + ' ' + (b.sottotitolo || '')), node: b}))),
  x => li(x.node.nome, x.node.sottotitolo, () => openEntry('libro', String(x.node.i))));

/* Voci senza contenuto: il codice resta, ma l'elenco le mostra solo quando hanno una fonte da cui leggere.
   Per riattivarne una basta mettere true. */
export const VOCI_IN_PREPARAZIONE = {dizionario: false};

function dizionarioPage() {
  return {title: 'Dizionario biblico', render(body) {
    body.append(
      h('p', {class: 'st-pre', text: 'In preparazione'}),
      h('p', {class: 'st-desc', text: 'Ancora non c’è una fonte da cui ricavare le voci: il progetto non include un dizionario verificato. Le voci non verranno scritte a mano.'}));
  }};
}

/* Elenco principale: ricerca, poi i gruppi di strumenti */
function listPage() {
  return {title: 'Studio', render(body) {
    const results = h('div', {class: 'st-results'});
    const lists = h('div');
    const input = h('input', {class: 'st-input st-search', type: 'search', placeholder: 'Cerca luoghi, persone, misure, libri', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, enterkeyhint: 'search', 'aria-label': 'Cerca nello Studio'});
    let all = null;
    const paint = async () => {
      const q = norm(input.value);
      lists.hidden = Boolean(q);
      results.replaceChildren();
      if (!q) return;
      all ??= await Promise.all([dati.places(), dati.people(), dati.measures(), dati.books()]).catch(() => null);
      if (norm(input.value) !== q) return;
      if (!all) { results.append(h('p', {class: 'st-hint', text: 'Non riesco a leggere i dati. Riprova con la rete attiva.'})); return; }
      const [pl, pe, me, bo] = all;
      const hits = [];
      for (const p of pl) if (norm([p.nome_it, ...(p.forme || [])].join(' ')).includes(q)) hits.push(['luogo', p.id, p.nome_it, 'Luogo']);
      for (const p of pe) if (norm([p.nome, ...(p.forme || [])].join(' ')).includes(q)) hits.push(['personaggio', p.id, p.nome, 'Personaggio']);
      for (const m of me) if (norm((m.parole || []).join(' ')).includes(q)) hits.push(['misura', m.id, (m.parole || [])[0], m.categoria === 'moneta' ? 'Moneta' : 'Misura']);
      for (const b of bo) if (norm(b.nome).includes(q)) hits.push(['libro', String(b.i), b.nome, 'Libro']);
      if (!hits.length) { results.append(h('p', {class: 'st-hint', text: 'Nessun risultato per «' + input.value.trim() + '».'})); return; }
      results.append(group('Risultati', hits.slice(0, 40).map(([k, id, t, s]) => li(t, s, () => openEntry(k, id)))));
    };
    input.addEventListener('input', paint);
    body.append(input, results);
    body.append(lists);
    const open = (page) => () => push(page);
    const recent = dati.recents()[0];
    if (recent) lists.append(h('section', {class: 'st-recent'}, h('p', {class: 'st-group-l', text: 'Riprendi lo studio'}), li(recent.title, 'Ultimo approfondimento', () => openEntry(recent.kind, recent.id))));
    const tile = (title, subtitle, page, symbol, color) => {
      const item = li(title, subtitle, open(page));
      item.classList.add('st-tool');
      const glyph = h('span', {class: 'st-tool-icon', style: {color}, 'aria-hidden': 'true'});
      item.prepend(glyph);
      return item;
    };
    const symbols = {
      atlas: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>',
      map: '<circle cx="12" cy="10" r="2.5"/><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z"/>',
      pin: '<circle cx="12" cy="9" r="2"/><path d="M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0z"/>',
      people: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v2"/>',
      scale: '<path d="M12 3v18M5 21h14M3 7h18M6 7l-4 8h8zM18 7l-4 8h8z"/>',
      book: '<path d="M12 6c-3-3-7-3-10-2v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-7-1-10 2zM12 6v15"/>'
    };
    const tiles = [
      ['Atlante tradizionale', 'Dodici tavole, con zoom', tavolePage(), 'atlas', '#267BFF'],
      ['Atlante interattivo', 'Luoghi sulla mappa', mappaPage(null), 'map', '#00C974'],
      ['Luoghi', 'Dove accadono le cose', luoghiPage(), 'pin', '#00C974'],
      ['Personaggi', 'Chi è chi', personaggiPage(), 'people', '#A565FF'],
      ['Misure e monete', 'Con convertitore', misurePage(), 'scale', '#FFAA00'],
      ['Contesto dei libri', 'Autore, periodo, tema', libriPage(), 'book', '#FF5376']
    ];
    const cards = tiles.map(([title, sub, page, symbol, color]) => {
      const item = tile(title, sub, page, symbol, color);
      item.querySelector('.st-tool-icon').innerHTML = '<svg class="svg" viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + symbols[symbol] + '</svg>';
      return item;
    });
    lists.append(h('section', {class: 'st-group'}, h('p', {class: 'st-group-l', text: 'Strumenti di studio'}), h('div', {class: 'st-tool-grid'}, cards)));
    if (VOCI_IN_PREPARAZIONE.dizionario) lists.append(group('Libri', [li('Dizionario biblico', 'In preparazione', open(dizionarioPage()))]));
  }};
}

/* Apre una scheda (luogo, personaggio, misura, libro) e la ricorda per la Home */
async function openEntry(kind, id) {
  const origin = root, originPage = stack[stack.length - 1];
  let page = null, title = '';
  try {
    if (kind === 'luogo') {
      const p = (await dati.places()).find(x => x.id === id);
      if (p) { title = p.nome_it; page = {title, noTitle: true, render: body => body.append(S.luogoPage(p, ctx, {onMap: () => push(mappaPage(p.id))}))}; }
    } else if (kind === 'personaggio') {
      const p = (await dati.people()).find(x => x.id === id);
      if (p) { title = p.nome; page = {title, noTitle: true, render: body => body.append(S.personaggioPage(p, ctx))}; }
    } else if (kind === 'misura') {
      const m = (await dati.measures()).find(x => x.id === id);
      if (m) { title = (m.parole || [])[0] || m.id; page = {title, noTitle: true, render: body => body.append(S.misuraPage(m, ctx))}; }
    } else if (kind === 'libro') {
      const b = (await dati.books()).find(x => String(x.i) === id);
      if (b) { title = b.nome; page = {title, noTitle: true, render: body => body.append(S.libroPage(b, ctx))}; }
    }
  } catch (err) {
    console.error('studio', err);
    ctx.ui.toast('Non riesco a leggere questa scheda.');
    return;
  }
  if (!page) { ctx.ui.toast('Scheda non trovata.'); return; }
  if (root !== origin || !origin?.isConnected || stack[stack.length - 1] !== originPage) return;
  dati.remember(kind, id, title);
  push(page);
}
