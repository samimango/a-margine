/* Sezione Quaderno: tre schede (Meditazioni, Evidenziati, Segnalibri) con controllo segmentato.
   Le meditazioni nascono solo dalla selezione dei versetti nel lettore: qui si aprono e si ordinano.
   Ordinamento: per data e per libro (campi che esistono già); per colore, cioè i gruppi personali che la
   vecchia app ha già (colore + significato in label.<i>). Non esistono altre categorie: nessun campo nuovo. */
import * as notes from '../core/notes.js';
import * as chapters from '../core/chapters.js';
import {names, colorNames, bmRef, parseRef} from '../core/bible.js';
import {on} from '../core/bus.js';
import {h, shortText} from '../core/dom.js';
import {segmented, openSheet, closeSheet, toast, setIcon, emptyState, confirmDialog} from '../ui.js';
import * as editor from '../editor.js';
import {alerts} from '../syncui.js';

const dayFmt = t => (t ? new Date(t).toLocaleDateString('it-CH', {day: 'numeric', month: 'short', year: 'numeric'}) : '');
const idParts = id => id.split('.').map(Number);
const firstLine = t => shortText(String(t || '').split('\n').map(s => s.replace(/^[#>\-\s*_]+/, '').replace(/\*\*|__/g, '').trim()).find(Boolean) || 'Meditazione senza testo', 80);
/* Testo dei versetti di una nota (dalla cache o dal testo importato); vuoto se non è ancora sul dispositivo */
const textOfNote = id => {
  const [b, c, f, t] = idParts(id);
  if (!Number.isInteger(b) || id.startsWith('free.')) return '';
  const out = [];
  for (let n = f; n <= (t ?? f); n++) { const x = chapters.textOf(b + '.' + c + '.' + n); if (x) out.push(x); }
  return out.join(' ');
};
/* Anteprima: il testo dopo il titolo (prima riga), senza segni di formattazione */
const cleanLine = t => t.replace(/^[#>\-\s*_]+/, '').replace(/\*\*|__/g, '').trim();
const previewOf = t => { const ls = String(t || '').split('\n').map(cleanLine).filter(Boolean); return ls.slice(1).join(' · '); };
const byBook = (x, y) => (x.b ?? 999) - (y.b ?? 999) || (x.c ?? 0) - (y.c ?? 0) || (x.f ?? 0) - (y.f ?? 0);

let offs = [];
let lastEl = null;
let notebookView = {tab: 'med', sort: 'date'};

export function mount(el, ctx) {
  for (const off of offs) off();
  offs = [];
  el.replaceChildren();
  el.classList.add('sec', 'sec-quaderno');
  lastEl = el;
  const st = {tab: 'med', sort: 'date', edit: false, q: ''};
  const tabs = h('div', {class: 'segwrap'});
  const body = h('div', {class: 'sec-body'});
  const search = h('input', {class: 'q-search', type: 'search', placeholder: 'Cerca nelle meditazioni', 'aria-label': 'Cerca nelle meditazioni', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'search', name: 'q-cerca', 'data-form-type': 'other', 'data-lpignore': 'true'});
  const searchWrap = h('div', {class: 'q-searchwrap'}, search);
  search.addEventListener('input', () => { st.q = search.value.trim().toLowerCase(); draw(); });
  const add = h('button', {class: 'q-add', type: 'button', 'aria-label': 'Nuova meditazione', text: '+', on: {click: newMeditation}});
  /* Avvisi di sincronizzazione: conflitti da confrontare e meditazioni non salvate su Google (sparisce da sé) */
  const notice = alerts(id => openNote(id));
  el.append(h('div', {class: 'sec-col'}, h('div', {class: 'q-head'}, h('h1', {class: 'sec-title', text: 'Quaderno'}), add), notice, tabs, searchWrap, body));

  const openNote = (id) => {
    const [b, c, f, t] = id.startsWith('free.') ? [null, null, 1, 1] : [...idParts(id).slice(0, 4)];
    editor.open({id, b, c, from: f, to: t ?? f});
  };

  function drawTabs() {
    tabs.replaceChildren(segmented([['med', 'Meditazioni'], ['col', 'Evidenziati'], ['bm', 'Segnalibri']], st.tab, v => { st.tab = v; st.edit = false; draw(); drawTabs(); }, 'Quaderno'));
    add.hidden = st.tab !== 'med';
  }
  const syncSearch = () => { searchWrap.hidden = st.tab !== 'med' || !notes.noteIds().length; };
  /* Eliminare una meditazione: dal menu «…» della riga, sempre con conferma */
  async function removeNote(id, title) {
    const ok = await confirmDialog({title: 'Elimina questa meditazione?', text: '«' + title + '» verrà eliminata e non si può recuperare.'});
    if (!ok) return;
    notes.saveNote(id, {note: ''});
    toast('Meditazione eliminata');
  }

  /* «+»: una meditazione su un passo (riferimento scritto come nel selettore) oppure libera.
     L'editor crea l'id alla prima lettera (notes.newId / notes.newFreeId), come nel lettore: niente note vuote. */
  function newMeditation() {
    openSheet({title: 'Nuova meditazione', build: ({body: sb, close}) => {
      const free = h('button', {class: 'row sw', type: 'button', text: 'Meditazione libera'});
      free.addEventListener('click', () => { close(true); editor.open({id: null, b: null, c: null, from: 1, to: 1}); });
      const hint = h('p', {class: 'hint', text: 'Su un passo: scrivi il riferimento, per esempio Gv 3,16 o Rm 8,28-30.'});
      const onPasso = h('button', {class: 'row sw', type: 'button', text: 'Su un passo'});
      const form = h('form', {class: 'fld', 'aria-label': 'Riferimento del passo'});
      const input = h('input', {type: 'text', placeholder: 'Gv 3,16', 'aria-label': 'Riferimento', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', name: 'passo', 'data-form-type': 'other', 'data-lpignore': 'true'});
      const msg = h('p', {class: 'hint', role: 'status'});
      const go = h('button', {class: 'pill solid', type: 'submit', text: 'Apri l’editor'});
      form.append(input, msg, go);
      form.hidden = true;
      onPasso.addEventListener('click', () => { form.hidden = false; input.focus(); });
      form.addEventListener('submit', e => {
        e.preventDefault();
        const r = parseRef(input.value);
        if (!r || r.v1 == null) { msg.textContent = 'Scrivi il libro, il capitolo e il versetto, per esempio Gv 3,16.'; return; }
        close(true);
        editor.open({id: null, b: r.book, c: r.ch, from: r.v1, to: r.v2 ?? r.v1});
      });
      sb.append(hint, free, onPasso, form);
    }});
  }

  /* ---- Meditazioni ---- */
  function medRow(id) {
    const rec = notes.record(id);
    const [b, c, f] = id.startsWith('free.') ? [null, null, 0] : idParts(id);
    const title = firstLine(rec.note), prev = previewOf(rec.note);
    const item = h('div', {class: 'q-item'});
    const r = h('button', {class: 'row q-row', type: 'button'});
    const meta = [notes.ref(id) || 'Libera', dayFmt(rec.t)].filter(Boolean).join(' · ');
    const metaEl = h('span', {class: 'q-meta'}, rec.color != null ? h('span', {class: 'dot k' + rec.color, 'aria-hidden': 'true'}) : null, meta);
    const txt = h('span', {class: 'grow'}, h('span', {class: 'q-title', text: title}), ...(prev ? [h('span', {class: 'q-prev', text: prev})] : []), metaEl);
    r.append(txt);
    r.addEventListener('click', () => openNote(id));
    const more = h('button', {class: 'q-more', type: 'button', 'aria-label': 'Altre azioni: ' + title});
    setIcon(more, 'more', 20);
    more.addEventListener('click', () => openSheet({title: 'Meditazione', build: ({body: sb, close}) => {
      const del = h('button', {class: 'row sw q-danger', type: 'button', text: 'Elimina…'});
      del.addEventListener('click', () => { close(true); removeNote(id, title); });
      sb.append(h('p', {class: 'hint', text: title}), del);
    }}));
    item.append(r, more);
    return {node: item, b, c, f, t: rec.t || 0, color: rec.color ?? 9, hay: (rec.note + ' ' + meta).toLowerCase()};
  }
  function drawMed() {
    const all = notes.noteIds();
    syncSearch();
    if (!all.length) { body.append(emptyState({icon: 'notebook', title: 'Nessuna meditazione', text: 'Nel lettore seleziona un versetto e tocca «Nota», oppure scrivi una meditazione libera.', action: 'Scrivi una meditazione', onAction: newMeditation})); return; }
    body.append(segmented([['date', 'Per data'], ['book', 'Per libro'], ['color', 'Per colore']], st.sort, v => { st.sort = v; draw(); }, 'Ordina le meditazioni'));
    let rows = all.map(medRow);
    if (st.q) rows = rows.filter(x => x.hay.includes(st.q));
    if (!rows.length) { body.append(emptyState({icon: 'search', title: 'Nessun risultato', text: 'Nessuna meditazione contiene «' + search.value.trim() + '».'})); return; }
    if (st.sort === 'date') {
      rows.sort((x, y) => y.t - x.t);
      body.append(h('div', {class: 'q-list'}, ...rows.map(x => x.node)));
      return;
    }
    if (st.sort === 'book') {
      rows.sort(byBook);
      const groups = new Map();
      for (const x of rows) { const key = x.b ?? 'free'; if (!groups.has(key)) groups.set(key, {title: x.b == null ? 'Libere' : names[x.b], items: []}); groups.get(key).items.push(x.node); }
      for (const g of groups.values()) body.append(h('p', {class: 'sub', text: g.title}), h('div', {class: 'q-list'}, ...g.items));
      return;
    }
    rows.sort((x, y) => x.color - y.color || y.t - x.t);
    const labels = notes.labels();
    let cur = null, list = null;
    for (const x of rows) {
      const key = x.color;
      if (key !== cur) { cur = key; body.append(h('p', {class: 'sub', text: key === 9 ? 'Senza colore' : colorNames[key] + ' · ' + labels[key]})); list = h('div', {class: 'q-list'}); body.append(list); }
      list.append(x.node);
    }
  }

  /* ---- Evidenziati: per colore, con il significato personalizzabile ---- */
  const missingTexts = new Set();
  function colorRow(i) {
    const ids = notes.annotated().filter(id => notes.record(id).color === i).sort((a, z) => { const [x, y] = [idParts(a), idParts(z)]; return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
    const head = h('div', {class: 'q-colhead'}, h('span', {class: 'dot k' + i, 'aria-hidden': 'true'}), h('div', {class: 'grow'}, h('p', {class: 'q-title', text: notes.labels()[i]}), h('p', {class: 'q-meta', text: colorNames[i] + ' · ' + ids.length + (ids.length === 1 ? ' versetto' : ' versetti')})));
    const ren = h('button', {class: 'link q-rename', type: 'button', text: 'Rinomina'});
    ren.addEventListener('click', () => renameLabel(i));
    head.append(ren);
    body.append(head);
    if (!ids.length) { body.append(h('p', {class: 'q-empty dim', text: 'Nessun versetto con questo colore.'})); return; }
    const list = h('div', {class: 'q-list'});
    for (const id of ids) {
      const [b, c, v] = idParts(id);
      const text = textOfNote(id);
      if (!text && b != null && !missingTexts.has(b + '.' + c)) {
        missingTexts.add(b + '.' + c);
        chapters.cached(b, c).then(() => { if (lastEl?.isConnected && !lastEl.hidden) draw(); }).catch(() => {});
      }
      const r = h('button', {class: 'row q-row', type: 'button'});
      r.append(h('span', {class: 'grow'}, h('span', {class: 'q-meta strong', text: notes.ref(id)}), h('span', {class: 'q-snip', text: text ? shortText(text, 160) : 'Testo non ancora sul dispositivo'})));
      r.addEventListener('click', () => { if (b != null) ctx.openRef(b, c, v); });
      list.append(r);
    }
    body.append(list);
  }
  function renameLabel(i) {
    openSheet({title: 'Significato del colore', build: ({body: sb}) => {
      sb.append(h('p', {class: 'hint', text: colorNames[i] + ': come vuoi chiamarlo?'}));
      const input = h('input', {class: 'sec-input', type: 'text', maxlength: '40', value: notes.labels()[i], 'aria-label': 'Significato del colore', autocomplete: 'off', name: 'colore-nome', 'data-form-type': 'other', 'data-lpignore': 'true'});
      const save = h('button', {class: 'pill solid', type: 'button', text: 'Salva'});
      save.addEventListener('click', () => {
        const v = input.value.trim();
        if (!v) { toast('Scrivi un nome'); return; }
        const all = [...notes.labels()]; all[i] = v;
        notes.setLabels(all);
        closeSheet(true); draw();
      });
      sb.append(h('div', {class: 'fld'}, input), save);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') save.click(); });
    }});
  }
  function drawCol() {
    body.append(h('p', {class: 'sec-sub dim', text: 'I colori dei versetti nel lettore. Tocca un versetto per aprirlo.'}));
    for (let i = 0; i < 5; i++) colorRow(i);
  }

  /* ---- Segnalibri ---- */
  function drawBm() {
    const list = notes.bookmarks().slice().sort((x, y) => (y[3] || 0) - (x[3] || 0));
    const bar = h('div', {class: 'q-bar'}, h('span', {class: 'dim', text: list.length ? list.length + (list.length === 1 ? ' segnalibro' : ' segnalibri') : ''}));
    if (list.length) {
      const mod = h('button', {class: 'link', type: 'button', text: st.edit ? 'Fine' : 'Modifica'});
      mod.addEventListener('click', () => { st.edit = !st.edit; draw(); });
      bar.append(mod);
    }
    body.append(bar);
    if (!list.length) { body.append(emptyState({icon: 'bm', title: 'Nessun segnalibro', text: 'Seleziona un versetto nel lettore e tocca «Segnalibro».'})); return; }
    const box = h('div', {class: 'q-list'});
    for (const m of list) {
      const [b, c, v] = m;
      const row = h('div', {class: 'q-row-wrap'});
      const main = h('button', {class: 'row q-row', type: 'button'});
      main.append(h('span', {class: 'grow'}, h('span', {class: 'q-title', text: bmRef(m)}), h('span', {class: 'q-meta', text: dayFmt(m[3])})));
      main.addEventListener('click', () => { if (!st.edit) ctx.openRef(b, c, v); });
      row.append(main);
      if (st.edit) {
        const del = h('button', {class: 'q-del', type: 'button', text: 'Elimina', 'aria-label': 'Elimina il segnalibro ' + bmRef(m)});
        del.addEventListener('click', () => notes.toggleBm(b, c, v));
        row.append(del);
      }
      box.append(row);
    }
    body.append(box);
  }

  function draw() {
    if (!el.isConnected || el.hidden) return;
    body.replaceChildren();
    syncSearch();
    if (st.tab === 'med') drawMed();
    else if (st.tab === 'col') drawCol();
    else drawBm();
  }

  drawTabs();
  draw();
  offs = [on('notes:changed', draw), on('data:changed', draw)];
  return {unmount() { notebookView = {tab: st.tab, sort: st.sort}; for (const off of offs) off(); offs = []; }};
}
