/* Sezione Quaderno: tre schede (Meditazioni, Evidenziati, Segnalibri) con controllo segmentato.
   Le meditazioni nascono solo dalla selezione dei versetti nel lettore: qui si aprono e si ordinano.
   Ordinamento: per data e per libro (campi che esistono già); per colore, cioè i gruppi personali che la
   vecchia app ha già (colore + significato in label.<i>). Non esistono altre categorie: nessun campo nuovo. */
import * as notes from '../core/notes.js';
import * as chapters from '../core/chapters.js';
import {names, colorNames, bmRef} from '../core/bible.js';
import {on} from '../core/bus.js';
import {h, shortText} from '../core/dom.js';
import {segmented, openSheet, closeSheet, toast} from '../ui.js';
import * as editor from '../editor.js';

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
const byBook = (x, y) => (x.b ?? 999) - (y.b ?? 999) || (x.c ?? 0) - (y.c ?? 0) || (x.f ?? 0) - (y.f ?? 0);

let offs = [];
let lastEl = null;

export function mount(el, ctx) {
  for (const off of offs) off();
  offs = [];
  el.replaceChildren();
  el.classList.add('sec', 'sec-quaderno');
  lastEl = el;
  const st = {tab: 'med', sort: 'date', edit: false};
  const tabs = h('div', {class: 'segwrap'});
  const body = h('div', {class: 'sec-body'});
  el.append(h('div', {class: 'sec-col'}, h('h1', {class: 'sec-title', text: 'Quaderno'}), tabs, body));

  const openNote = (id) => {
    const [b, c, f, t] = id.startsWith('free.') ? [null, null, 1, 1] : [...idParts(id).slice(0, 4)];
    editor.open({id, b, c, from: f, to: t ?? f});
  };

  function drawTabs() {
    tabs.replaceChildren(segmented([['med', 'Meditazioni'], ['col', 'Evidenziati'], ['bm', 'Segnalibri']], st.tab, v => { st.tab = v; st.edit = false; draw(); drawTabs(); }, 'Quaderno'));
  }

  /* ---- Meditazioni ---- */
  function medRow(id) {
    const rec = notes.record(id);
    const [b, c, f] = id.startsWith('free.') ? [null, null, 0] : idParts(id);
    const r = h('button', {class: 'row q-row', type: 'button'});
    const txt = h('span', {class: 'grow'}, h('span', {class: 'q-title', text: firstLine(rec.note)}), h('span', {class: 'q-meta', text: [notes.ref(id), dayFmt(rec.t)].filter(Boolean).join(' · ')}));
    // il segno del colore occupa sempre lo stesso spazio, così i titoli restano allineati
    r.append(rec.color != null ? h('span', {class: 'dot k' + rec.color, 'aria-hidden': 'true'}) : h('span', {class: 'dot dot-none', 'aria-hidden': 'true'}), txt);
    r.addEventListener('click', () => openNote(id));
    return {node: r, b, c, f, t: rec.t || 0, color: rec.color ?? 9};
  }
  function drawMed() {
    const ids = notes.noteIds();
    body.append(segmented([['date', 'Per data'], ['book', 'Per libro'], ['color', 'Per colore']], st.sort, v => { st.sort = v; draw(); }, 'Ordina le meditazioni'));
    if (!ids.length) { body.append(h('p', {class: 'q-empty', text: 'Nessuna meditazione ancora.'}), h('p', {class: 'q-empty dim', text: 'Per scriverne una, seleziona uno o più versetti nel lettore e tocca «Nota».'})); return; }
    const rows = ids.map(medRow);
    if (st.sort === 'date') {
      rows.sort((x, y) => y.t - x.t);
      body.append(h('div', {class: 'q-list'}, ...rows.map(x => x.node)));
      return;
    }
    if (st.sort === 'book') {
      rows.sort(byBook);
      const groups = new Map();
      for (const x of rows) { const key = x.b ?? 'free'; if (!groups.has(key)) groups.set(key, {title: x.b == null ? 'Meditazioni libere' : names[x.b], items: []}); groups.get(key).items.push(x.node); }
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
    if (!list.length) { body.append(h('p', {class: 'q-empty', text: 'Nessun segnalibro.'}), h('p', {class: 'q-empty dim', text: 'Seleziona un versetto nel lettore e tocca «Segnalibro».'})); return; }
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
    if (st.tab === 'med') drawMed();
    else if (st.tab === 'col') drawCol();
    else drawBm();
  }

  drawTabs();
  draw();
  offs = [on('notes:changed', draw), on('data:changed', draw)];
  return {unmount() { for (const off of offs) off(); offs = []; }};
}
