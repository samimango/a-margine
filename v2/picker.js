/* Selettore libro e capitolo: si apre dal basso, quasi a schermo intero, toccando il riferimento. 66 libri in ordine canonico con
   separatori; un libro si espande nella griglia dei capitoli; «gv 3» o «Giovanni 3,16» vanno diretti.
   Libreria visuale (copertine) raggiungibile dal selettore: ordine biblico o per categorie. */
import {names, counts, parseRef, findBook, matchBooks, fmtRef, testamentLabel} from './core/bible.js';
import {GENRES} from './core/covers.js';
import {groupOf, GROUPS, bookCover} from './groups.js';
import {openSheet, closeSheet, segmented, setIcon} from './ui.js';
import {h} from './core/dom.js';

/* «libro capitolo[,versetto]» in fondo al testo: il libro è il gruppo a sinistra (gv 3 → «gv», 1 cor 13 → «1 cor») */
const REF_TAIL = /^\s*(.*?[^\d\s])\s*(\d{1,3})(?:\s*[,:.]\s*(\d{1,3}))?\s*$/;
/* Tutti i passi che il testo può indicare: il primo è quello che parseRef sceglie; «Gio 3» dà anche Giobbe 3, Giovanni 3… */
function refCandidates(term) {
  const out = [];
  const push = r => { if (r && !out.some(o => o.book === r.book && o.ch === r.ch && o.v1 === r.v1)) out.push(r); };
  push(parseRef(term));
  const m = REF_TAIL.exec(term);
  if (m) for (const b of matchBooks(m[1], 8)) push(parseRef(names[b] + ' ' + m[2] + (m[3] !== undefined ? ',' + m[3] : '')));
  return out.slice(0, 5);
}

/* Apre il selettore. cur = {b, c} della lettura; go(b, c, v) apre il passo; library() apre la libreria. */
export function openPicker({cur, go, library}) {
  openSheet({title: 'Scegli capitolo', dir: 'bottom', build: ({body}) => {
    body.parentElement.classList.add('tall');        // foglio dal basso, quasi a schermo intero
    const input = h('input', {class: 'pk-input', type: 'search', placeholder: 'Libro o riferimento, per esempio gv 3', 'aria-label': 'Cerca libro o riferimento', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'go', name: 'libro-cerca', 'data-form-type': 'other', 'data-lpignore': 'true', 'data-1p-ignore': ''});
    const direct = h('div', {class: 'pk-direct'});
    const list = h('div', {class: 'pk-list', role: 'list'});
    const libBtn = h('button', {class: 'pk-lib', type: 'button', text: 'Libreria'});
    libBtn.addEventListener('click', () => { closeSheet(true); library(); });
    body.classList.add('pk');
    body.append(h('div', {class: 'pk-top'}, input, direct), list, h('div', {class: 'pk-foot'}, libBtn));

    let open = cur.b;                                // libro espanso
    const rowEl = (b) => list.querySelector(`[data-book="${b}"]`);

    function jump(b, c, v) { closeSheet(true); go(b, c, v); }
    function chaptersGrid(b) {
      const grid = h('div', {class: 'chips pk-chips', role: 'group', 'aria-label': 'Capitoli di ' + names[b]});
      for (let c = 1; c <= counts[b]; c++) {
        const chip = h('button', {class: 'chip', type: 'button', text: String(c), 'aria-label': names[b] + ' ' + c});
        if (b === cur.b && c === cur.c) chip.setAttribute('aria-current', 'true');
        chip.addEventListener('click', () => jump(b, c, 1));
        grid.append(chip);
      }
      return grid;
    }
    function bookRow(b) {
      const isOpen = open === b;
      const r = h('button', {class: 'row pk-book' + (b === cur.b ? ' on' : ''), type: 'button', dataset: {book: String(b)}, role: 'listitem'});
      r.setAttribute('aria-expanded', String(isOpen));
      const bi = h('span', {class: 'pk-ic g-' + groupOf(b).id, 'aria-hidden': 'true'}); setIcon(bi, 'book', 18);
      r.append(bi, h('span', {class: 'grow', text: names[b]}), h('span', {class: 'dim', text: String(counts[b])}), h('span', {class: 'chev' + (isOpen ? ' up' : ''), 'aria-hidden': 'true'}));
      r.addEventListener('click', () => { open = open === b ? null : b; render(input.value); if (open === b) rowEl(b)?.scrollIntoView({block: 'start'}); });
      return r;
    }
    function render(q) {
      list.replaceChildren();
      direct.replaceChildren();
      const term = q.trim();
      for (const ref of refCandidates(term)) {
        const btn = h('button', {class: 'pk-go', type: 'button', text: 'Vai a ' + fmtRef(ref)});
        btn.addEventListener('click', () => jump(ref.book, ref.ch, ref.v1 ?? 1));
        direct.append(btn);
      }
      const filtering = term.length > 0;
      const tail = REF_TAIL.exec(term);
      const ids = filtering ? matchBooks(tail ? tail[1] : term, 66) : names.map((_, i) => i);
      if (filtering && !ids.length) { list.append(h('p', {class: 'pk-empty', text: 'Nessun libro trovato'})); return; }
      const sorted = [...ids].sort((a, z) => a - z);
      for (const b of sorted) {
        if (!filtering) {
          if (b === 0) list.append(h('p', {class: 'pk-sep', role: 'presentation', text: testamentLabel(0)}));
          if (b === 39) list.append(h('p', {class: 'pk-sep', role: 'presentation', text: testamentLabel(1)}));
        }
        list.append(bookRow(b));
        if (open === b) list.append(chaptersGrid(b));
      }
    }
    input.addEventListener('input', () => { const t = input.value.trim(); const b = findBook(t); if (b >= 0 && t.length) open = b; render(input.value); });
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const ref = refCandidates(input.value.trim())[0];
      if (ref) jump(ref.book, ref.ch, ref.v1 ?? 1);
    });
    render('');
    // all'apertura: libro attuale espanso, capitolo corrente evidenziato, scorrimento fino al libro
    setTimeout(() => { const r = rowEl(cur.b); r?.scrollIntoView({block: 'center'}); }, 0);
  }});
}

/* Libreria: 66 copertine, in ordine biblico o per categorie (generi). Tocco su una copertina → primo capitolo. */
export function openLibrary({go}) {
  openSheet({title: 'Libreria', dir: 'bottom', build: ({body}) => {
    body.classList.add('lib');
    const grid = h('div', {class: 'lib-grid'});
    const draw = mode => {
      grid.replaceChildren();
      const tile = b => {
        const t = h('button', {class: 'lib-tile', type: 'button', 'aria-label': names[b]});
        t.append(bookCover(b));
        t.append(h('span', {class: 'lib-name', text: names[b]}));
        t.addEventListener('click', () => { closeSheet(true); go(b, 1, 1); });
        return t;
      };
      if (mode === 'biblico') {
        for (let b = 0; b < names.length; b++) {
          if (b === 0) grid.append(h('p', {class: 'lib-sep', text: testamentLabel(0)}));
          if (b === 39) grid.append(h('p', {class: 'lib-sep', text: testamentLabel(1)}));
          grid.append(tile(b));
        }
      } else {
        for (const g of GROUPS) {
          grid.append(h('p', {class: 'lib-sep', text: g.label}));
          for (let b = g.from; b <= g.to; b++) grid.append(tile(b));
        }
      }
    };
    body.append(segmented([['biblico', 'Ordine biblico'], ['categorie', 'Categorie']], 'biblico', draw, 'Ordine della libreria'), grid);
    draw('biblico');
  }});
}
