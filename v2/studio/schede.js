/* Studio · schede (luogo, personaggio, misura, libro) e convertitore delle misure.
   Ogni scheda mostra l'affidabilità solo dove il dato la dice (campi già presenti nei file in data/):
   «Nel testo biblico» (passi citati), «Ipotesi (fonte)» (posizione approssimata o ipotesi degli studiosi),
   «Non determinabile» (periodo dichiarato come non datato). Nessuna etichetta dove il dato non dice nulla. */
import {h} from '../core/dom.js';
import {fmtRef, parseRef} from '../core/bible.js';

export const LABEL = {
  biblico: 'Nel testo biblico',
  storico: 'Documentato storicamente',
  ipotesi: 'Ipotesi (fonte)',
  ignoto: 'Non determinabile',
};

/* Etichetta di affidabilità con una nota sobria accanto */
export function tag(kind, note) {
  return h('p', {class: 'st-tag st-tag-' + kind},
    h('span', {class: 'st-tag-k', text: LABEL[kind]}),
    note ? h('span', {class: 'st-tag-n', text: note}) : null);
}

/* Riga «etichetta: valore» di una scheda; la nota di affidabilità (se c'è) sta sotto al valore */
function row(label, value, extra) {
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return null;
  return h('div', {class: 'st-row'},
    h('p', {class: 'st-row-k', text: label}),
    typeof value === 'string' ? h('p', {class: 'st-row-v', text: value}) : value,
    extra || null);
}

/* Passi citati: ogni riferimento che si legge diventa un pulsante che apre il lettore */
export function refsList(refs, ctx) {
  const box = h('div', {class: 'st-refs'});
  for (const r of refs || []) {
    const p = parseRef(r);
    if (p && ctx) {
      box.append(h('button', {class: 'st-ref', type: 'button', text: fmtRef(p), on: {click: () => ctx.openRef(p.book, p.ch, p.v1 ?? 1)}}));
    } else {
      box.append(h('span', {class: 'st-ref st-ref-plain', text: r}));
    }
  }
  return box;
}

const titleOf = (text, kind) => h('header', {class: 'st-entry-head'},
  h('p', {class: 'st-kicker', text: kind}),
  h('h1', {class: 'st-entry-title', text}));

/* ---------- Luogo ---------- */
export function luogoPage(p, ctx, {onMap} = {}) {
  const approx = Boolean(p.posizione_approssimata);
  const page = h('article', {class: 'st-entry'},
    titleOf(p.nome_it, p.tipo ? p.tipo.charAt(0).toUpperCase() + p.tipo.slice(1) : 'Luogo'),
    approx ? tag('ipotesi', 'Posizione approssimata. Fonte: OpenBible.info, Bible Geocoding Data (CC BY 4.0).')
      : (p.riferimenti_chiave || []).length ? tag('biblico') : null,
    p.descrizione ? h('p', {class: 'st-desc', text: p.descrizione}) : null,
    row('Passi principali', refsList(p.riferimenti_chiave, ctx)),
    row('Anche chiamato', (p.forme || []).filter(f => f !== p.nome_it).join(', ')));
  if (onMap) page.append(h('button', {class: 'st-action', type: 'button', text: 'Vedi sulla mappa', on: {click: onMap}}));
  return page;
}

/* ---------- Personaggio (nessuna immagine) ---------- */
export function personaggioPage(p, ctx) {
  const ignoto = /non datato/i.test(p.periodo || '');
  return h('article', {class: 'st-entry'},
    titleOf(p.nome, p.ruolo || 'Personaggio'),
    row('Periodo', p.periodo, ignoto ? tag('ignoto') : null),
    p.sintesi ? h('p', {class: 'st-desc', text: p.sintesi}) : null,
    row('Famiglia', p.famiglia),
    row('Passi principali', refsList(p.passi_chiave, ctx), (p.passi_chiave || []).length ? tag('biblico') : null));
}

/* ---------- Misura o moneta ---------- */
export function misuraPage(m, ctx) {
  const moneta = m.categoria === 'moneta';
  return h('article', {class: 'st-entry'},
    titleOf((m.parole || [])[0] || m.id, moneta ? 'Moneta' : 'Misura · ' + m.categoria),
    row('Valore', m.valore),
    row('Intervallo', m.intervallo),
    row('Equivalenze', m.equivalenze),
    row('Oggi', m.oggi),
    m.nota ? h('p', {class: 'st-desc', text: m.nota}) : null,
    row('Passi principali', refsList(m.riferimenti, ctx), (m.riferimenti || []).length ? tag('biblico') : null));
}

/* ---------- Libro: contesto storico (dal file books.json della vecchia app) ---------- */
export function libroPage(b, ctx) {
  const page = h('article', {class: 'st-entry'},
    titleOf(b.nome, b.sottotitolo || b.sezione),
    b.intro ? h('p', {class: 'st-desc', text: b.intro}) : null,
    row('Autore', b.autore?.tradizione ? 'Tradizione: ' + b.autore.tradizione : ''),
    b.autore?.studiosi ? row('Studiosi', b.autore.studiosi, tag('ipotesi', 'Fonte: ipotesi degli studiosi')) : null,
    b.periodo?.tradizione ? row('Periodo (tradizione)', b.periodo.tradizione) : null,
    b.periodo?.studiosi ? row('Periodo (studiosi)', b.periodo.studiosi, tag('ipotesi', 'Fonte: ipotesi degli studiosi')) : null,
    row('Destinatari', b.destinatari),
    row('Luoghi', b.luoghi),
    row('Tema', b.tema));
  if (b.versetto_chiave) {
    const p = parseRef(b.nome + ' ' + b.versetto_chiave);
    page.append(row('Versetto chiave', p ? h('button', {class: 'st-ref', type: 'button', text: fmtRef(p), on: {click: () => ctx.openRef(p.book, p.ch, p.v1 ?? 1)}}) : b.versetto_chiave));
  }
  return page;
}

/* ---------- Convertitore ----------
   Le misure hanno un valore scritto in testo («circa 45 cm», «circa 22 litri»). Il convertitore usa solo quel
   numero, nella stessa categoria (peso, lunghezza, capacità). Le misure a valore variabile non entrano. */
const UNIT = {
  g: ['peso', 1], kg: ['peso', 1000],
  cm: ['lunghezza', 0.01], m: ['lunghezza', 1], km: ['lunghezza', 1000],
  litri: ['capacità', 1],
};
export function baseOf(m) {
  if (!m.valore || /^valore variabile/i.test(m.valore)) return null;
  const x = /circa\s+([\d.]+(?:,\d+)?)\s*(kg|g|cm|m|km|litri)\b/i.exec(m.valore);
  if (!x) return null;
  const [cat, f] = UNIT[x[2].toLowerCase()] || [];
  if (cat !== m.categoria) return null;
  const n = parseFloat(x[1].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? {cat, base: n * f} : null;
}
const nf = new Intl.NumberFormat('it-IT', {maximumSignificantDigits: 3});

export function convertitore(measures) {
  const usable = measures.map(m => ({m, b: baseOf(m)})).filter(x => x.b);
  const box = h('section', {class: 'st-conv', 'aria-label': 'Convertitore'});
  const sel = h('select', {class: 'st-input', 'aria-label': 'Misura di partenza'});
  for (const {m, b} of usable) sel.append(h('option', {value: m.id, text: (m.parole || [])[0] + ' · ' + b.cat}));
  const qty = h('input', {class: 'st-input', type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: '1', 'aria-label': 'Quantità'});
  const out = h('div', {class: 'st-conv-out', 'aria-live': 'polite'});
  const run = () => {
    out.replaceChildren();
    const from = usable.find(x => x.m.id === sel.value);
    const q = parseFloat(String(qty.value).replace(',', '.'));
    if (!from || !Number.isFinite(q) || q < 0) { out.append(h('p', {class: 'st-hint', text: 'Scrivi una quantità positiva.'})); return; }
    for (const {m, b} of usable) {
      if (m.id === from.m.id || b.cat !== from.b.cat) continue;
      const v = q * from.b.base / b.base;
      out.append(h('div', {class: 'st-conv-row'},
        h('span', {class: 'st-conv-n', text: '≈ ' + nf.format(v)}),
        h('span', {class: 'st-conv-u', text: (m.parole || [])[0]})));
    }
  };
  sel.addEventListener('change', run);
  qty.addEventListener('input', run);
  box.append(
    h('p', {class: 'st-conv-t', text: 'Convertitore'}),
    h('div', {class: 'st-conv-form'}, qty, sel),
    h('p', {class: 'st-hint', text: 'Valori approssimati: ogni misura porta il suo valore «circa» in data/measures.json.'}),
    out);
  queueMicrotask(run);
  return box;
}
