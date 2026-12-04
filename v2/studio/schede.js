/* Studio · schede (luogo, personaggio, misura, libro) e convertitore delle misure (pagina «Misure e monete»).
   Ogni scheda mostra l'affidabilità solo dove il dato la dice (campi già presenti nei file in data/):
   «Nel testo biblico» (passi citati), «Ipotesi (fonte)» (posizione approssimata o ipotesi degli studiosi),
   «Non determinabile» (periodo dichiarato come non datato). Nessuna etichetta dove il dato non dice nulla. */
import {h, noAutofill} from '../core/dom.js';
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

/* ---------- Convertitore delle misure (pagina «Misure e monete») ----------
   Il valore di partenza è quello scritto in «valore» («circa 34 kg»). I rapporti «in altre misure» sono esatti e
   vengono solo dai segmenti di «equivalenze» con «=» (i segmenti con «≈» si scartano). Le giornate di paga vengono
   da «oggi» (anche le frazioni «1/16 di una paga giornaliera»); per una moneta senza dato diretto si risale per
   rapporto esatto (1 asse = 1/16 di denaro, 1 denaro = 1 giornata). I giorni di lavoro all'anno vengono dal dato del talento. */
const CAT_ORDER = [['peso', 'Pesi'], ['lunghezza', 'Lunghezze'], ['capacità', 'Capacità'], ['moneta', 'Monete']];
/* pesi che sono anche monete: il siclo e il bekà si pesano (Ez 4,10; Es 38,26) e si contano come denaro: stanno in entrambe le schede */
const ALSO_PESO = new Set(['siclo', 'beka']);
const CAT_ALL = [...CAT_ORDER, ['tempo', 'Tempo e feste']];
const NUM_WORD = {un: 1, una: 1, uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10};
const UNIT_OF = {g: ['peso', 1], kg: ['peso', 1000], cm: ['lunghezza', 0.01], m: ['lunghezza', 1], km: ['lunghezza', 1000], litri: ['capacità', 1]};
/* plurali per il testo dei risultati (il dato ha spesso varianti ortografiche al posto del plurale) */
const PLUR = {talento: 'talenti', mina: 'mine', siclo: 'sicli', beka: 'bekà', gera: 'ghera', libbra: 'libbre', darico: 'darici',
  denaro: 'denari', dracma: 'dracme', statere: 'stateri', asse: 'assi', quadrante: 'quadranti', lepton: 'lepta', cubito: 'cubiti',
  palmo: 'palmi', spanna: 'spanne', dito: 'dita', canna: 'canne', braccio: 'braccia', stadio: 'stadi', miglio: 'miglia',
  'cammino-di-un-sabato': 'cammini di un sabato', cor: 'cori', bat: 'bati', misura: 'misure'};
/* icone a linea (SVG costante, nessun testo dell'utente) */
const ICON = {
  bottle: '<path d="M9.5 2.5h5v3.2c0 .6.3 1.1.8 1.5 1 .8 1.7 2 1.7 3.4V19a2.5 2.5 0 0 1-2.5 2.5h-4A2.5 2.5 0 0 1 7 19v-8.4c0-1.4.7-2.6 1.7-3.4.5-.4.8-.9.8-1.5z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M7.2 14.5h9.6" stroke="currentColor" stroke-width="1.1"/>',
  disc: '<ellipse cx="12" cy="8" rx="7" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 8v3.5c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V8" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 11.5v3.5c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-3.5" fill="none" stroke="currentColor" stroke-width="1.3"/>',
  coin: '<ellipse cx="12" cy="6.5" rx="7" ry="2.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 6.5v3c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-3" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 9.5v3c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-3" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5 12.5v3c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-3" fill="none" stroke="currentColor" stroke-width="1.3"/>',
  glass: '<path d="M6.5 3h11l-1.4 17.2a1.4 1.4 0 0 1-1.4 1.3h-5.0a1.4 1.4 0 0 1-1.4-1.3z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M7.2 10.5h9.6" stroke="currentColor" stroke-width="1.1"/>',
};

const norm2 = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/’/g, "'").replace(/\s+/g, ' ').trim();
const fmtInt = x => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/* tre cifre significative, migliaia con il punto, decimali con la virgola («6.000», «11,4», «0,57») */
const nf = new Intl.NumberFormat('it-IT', {maximumSignificantDigits: 3, useGrouping: false});
const fmt = v => { const [i, d] = nf.format(v).split(','); const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return d ? g + ',' + d : g; };
/* quantità per il testo del confronto: intero sopra 10, un decimale sotto */
const qty = c => (c >= 10 ? fmtInt(c) : fmt(Math.round(c * 10) / 10));
const lbl = (c, one, many) => (Math.abs(Math.round(c * 10) / 10 - 1) < 1e-9 ? one : many);
const round2 = x => Math.round(x * 100) / 100;

/* numero scritto nei dati: «3.000», «0,5», «1/16», «½», «un», «due» */
function numOf(s) {
  const t = String(s).toLowerCase();
  if (NUM_WORD[t] !== undefined) return NUM_WORD[t];
  if (t === '½') return 0.5;
  if (t === '¼') return 0.25;
  if (t.includes('/')) { const [a, b] = t.split('/').map(Number); return b ? a / b : 0; }
  let v = t;
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, '');
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

/* valore in unità base (g, m, litri) dal «circa …» di «valore»; null se il dato non dà un numero */
export function baseOf(m) {
  if (!m.valore || /^valore variabile/i.test(m.valore)) return null;
  const x = /circa\s+([\d.]+(?:,\d+)?)\s*(kg|g|cm|m|km|litri)\b/i.exec(m.valore);
  if (!x) return null;
  const [cat, f] = UNIT_OF[x[2].toLowerCase()];
  if (!(cat === m.categoria || (m.categoria === 'moneta' && cat === 'peso'))) return null;
  const n = numOf(x[1]);
  return n > 0 ? {cat, base: n * f} : null;
}

/* Modello dei dati: unità convertibili, rapporti esatti (in un solo passo), giornate di paga */
function model(all) {
  const byId = new Map(all.map(m => [m.id, m]));
  const idOf = new Map();
  for (const m of all) for (const p of m.parole || []) idOf.set(norm2(p), m.id);
  const termOf = part => {
    const x = /^(\d+\/\d+|\d[\d.]*(?:,\d+)?|½|¼|una|uno|un)\s+(.+)$/i.exec(part.replace(/\s+/g, ' ').trim());
    if (!x) return null;
    const q = numOf(x[1]);
    if (!(q > 0)) return null;
    for (const alt of x[2].split('/')) { const id = idOf.get(norm2(alt)); if (id) return {q, id}; }
    return null;
  };
  /* rel.get(a).get(b) = k  →  1 a = k b (uguaglianze esatte, tutte le coppie dello stesso segmento) */
  const rel = new Map();
  const put = (a, b, k) => { if (!rel.has(a)) rel.set(a, new Map()); if (!rel.get(a).has(b)) rel.get(a).set(b, k); };
  for (const m of all) for (const seg of String(m.equivalenze || '').split(';')) {
    const exact = seg.split('≈')[0];                       // dopo «≈» il dato è approssimato: si ferma qui
    if (!exact.includes('=')) continue;
    const ts = exact.replace(/\([^)]*\)/g, ' ').split('=').map(termOf).filter(Boolean);
    for (const a of ts) for (const b of ts) if (a.id !== b.id) put(a.id, b.id, b.q / a.q);
  }
  /* giornate di paga scritte nel dato («circa 6.000 giornate di paga», «un mese», «1/16 di una paga giornaliera») */
  const gDirect = new Map();
  for (const m of all) {
    const t = m.oggi || '';
    let x = /(\d[\d.]*|un[oa]?|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\s+giornat[ae]\s+(?:di\s+)?(?:paga|lavoro)/i.exec(t);
    let v = x ? (NUM_WORD[x[1].toLowerCase()] ?? numOf(x[1])) : 0;
    if (!x) { x = /(\d+\/\d+)\s+di\s+una\s+paga\s+giornaliera/i.exec(t); v = x ? numOf(x[1]) : 0; }
    if (v > 0) gDirect.set(m.id, v);
  }
  const giorniAnno = (() => {
    const x = /(\d[\d.]*)\s+giorni lavorativi/i.exec(byId.get('talento')?.oggi || '');
    const n = x ? numOf(x[1]) : 0;
    return n > 0 ? n : 300;
  })();
  /* giornate di paga di 1 unità: dal dato o per rapporto esatto con una moneta che le ha */
  const giornateOf = id => {
    if (gDirect.has(id)) return gDirect.get(id);
    const seen = new Set([id]);
    let front = [[id, 1]];
    while (front.length) {
      const next = [];
      for (const [x, v] of front) for (const [y, k] of rel.get(x) || []) {
        if (seen.has(y) || byId.get(y)?.categoria !== 'moneta') continue;
        seen.add(y);
        if (gDirect.has(y)) return v * k * gDirect.get(y);
        next.push([y, v * k]);
      }
      front = next;
    }
    return null;
  };
  const units = [];
  for (const m of all) {
    if (m.categoria === 'tempo') continue;
    const b = baseOf(m);
    const giorn = giornateOf(m.id);
    if (!b && giorn === null) continue;
    units.push({id: m.id, cat: m.categoria, sing: sing(m), base: b ? b.base : null, giorn});
  }
  return {byId, rel, units, byUnit: new Map(units.map(u => [u.id, u])), giorniAnno};
}

/* nome al singolare: dall'id (dracma, non «dramma»); per tempo e misura variabile la prima parola del dato */
const sing = m => (m.categoria === 'tempo' || m.id === 'misura' ? (m.parole || [])[0] : m.id.replace(/-/g, ' ')) || m.id;
const nameOf = (M, id, amt) => (Math.abs(amt - 1) < 1e-9 ? sing(M.byId.get(id)) : (PLUR[id] || sing(M.byId.get(id))));
/* esatto: intero, decimale corto, oppure frazione 1/n */
function exactOut(x) {
  if (Math.abs(x - Math.round(x)) < 1e-9) return fmtInt(x);
  if (Math.abs(x * 100 - Math.round(x * 100)) < 1e-9) return fmt(x);
  for (let d = 2; d <= 6000; d++) { const k = x * d; if (Math.abs(k - Math.round(k)) < 1e-9) return Math.round(k) + '/' + fmtInt(d); }
  return fmt(x);
}
const fracWord = q => ({0.25: 'un quarto', 0.5: 'la metà', 0.75: 'tre quarti', 1: 'una'}[q] ?? qty(q));
/* quantità in un oggetto di riferimento: intero («come 1,7 pacchi…»), sotto 1 in quarti («circa tre quarti di un pacco…») */
function ofObj(c, art, one, many) {
  if (c >= 1) return `come ${qty(c)} ${lbl(c, one, many)}`;
  const r = Math.max(0.25, Math.round(c * 4) / 4);
  return r >= 1 ? `circa ${art} ${one}` : `circa ${fracWord(r)} di ${art} ${one}`;
}

function iconRow(kind, c) {
  const n = Math.min(10, Math.max(1, Math.round(c)));
  const f = c / n;
  const box = h('div', {class: 'st-mc-icons', role: 'img', 'aria-label': n + (n === 1 ? ' icona' : ' icone')});
  box.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${ICON[kind]}</svg>`.repeat(n);
  if (Math.abs(f - 1) > 0.05) box.append(h('span', {class: 'st-mc-fac', text: '×' + fmt(f)}));
  return box;
}
function bar(frac, label) {
  const p = Math.min(100, Math.max(0, frac * 100));
  return h('div', {}, h('div', {class: 'st-mc-bar', role: 'img', 'aria-label': label}, h('i', {style: {width: p.toFixed(1) + '%'}})),
    h('p', {class: 'st-mc-legend', text: label}));
}
/* righello: misura (oro) e riferimento (grigio) sulla stessa scala */
function ruler(measCm, refCm, refLabel, measLabel) {
  const L = Math.max(measCm, refCm, 1), k = 320 / L;
  const mw = Math.max(2, measCm * k), rw = Math.max(2, refCm * k);
  let ticks = '';
  for (let i = 0; i <= 10; i++) { const x = 10 + i * 32; ticks += `<line x1="${x}" y1="46" x2="${x}" y2="${i % 5 === 0 ? 54 : 50}"/>`; }
  const box = h('div', {});
  box.innerHTML = `<svg class="st-mc-ruler" viewBox="0 0 340 60" aria-hidden="true"><rect class="m" x="10" y="12" width="${mw.toFixed(1)}" height="9" rx="4.5"/><rect class="r" x="10" y="30" width="${rw.toFixed(1)}" height="9" rx="4.5"/><g class="tk">${ticks}</g></svg>`;
  box.append(h('div', {class: 'st-mc-legend'}, h('span', {}, h('i', {class: 'st-mc-dot m'}), measLabel), h('span', {}, h('i', {class: 'st-mc-dot r'}), refLabel)));
  return box;
}

/* confronti concreti: sotto l'unità di riferimento si usa un oggetto più piccolo */
function pesoCmp(g) {
  if (g >= 1000) { const c = g / 1000; return {text: ofObj(c, 'una', 'bottiglia d’acqua da 1 litro', 'bottiglie d’acqua da 1 litro'), ill: iconRow('bottle', c)}; }
  if (g >= 100) { const c = g / 500; return {text: ofObj(c, 'un', 'pacco di pasta da 500 g', 'pacchi di pasta da 500 g'), ill: c >= 1 ? iconRow('disc', c) : bar(c, 'pacco di pasta da 500 g')}; }
  if (g >= 7.5) { const c = g / 7.5; return {text: ofObj(c, 'una', 'moneta da 1 € (7,5 g)', 'monete da 1 € (7,5 g ciascuna)'), ill: iconRow('disc', c)}; }
  if (g >= 1) return {text: ofObj(g, 'una', 'graffetta da 1 g', 'graffette da 1 g'), ill: iconRow('disc', g)};
  const c = g / 2.3;
  return {text: ofObj(c, 'una', 'moneta da 1 centesimo (2,3 g)', 'monete da 1 centesimo (2,3 g)'), ill: bar(c, 'moneta da 1 centesimo')};
}
const lenText = cm => (cm >= 100000 ? `${fmt(cm / 100000)} km` : cm >= 100 ? `${fmt(cm / 100)} m` : `${fmt(cm)} cm`);
function lunCmp(cm) {
  const meas = '≈ ' + lenText(cm);
  if (cm < 5) {
    const c = cm / 1.9;
    if (c < 1.5) return {text: 'circa la larghezza di un dito (1,9 cm)', ill: ruler(cm, 1.9, 'dito · 1,9 cm', meas)};
    return {text: `come ${qty(c)} ${lbl(c, 'dito', 'dita')} in fila (1,9 cm l’uno)`, ill: ruler(cm, 1.9, 'dito · 1,9 cm', meas)};
  }
  if (cm < 12.7) {
    const c = cm / 8.6;
    const ref = ruler(cm, 8.6, 'carta di credito · 8,6 cm', meas);
    if (c < 0.8) return {text: `circa ${fracWord(Math.max(0.25, Math.round(c * 4) / 4))} della larghezza di una carta di credito (8,6 cm)`, ill: ref};
    if (c <= 1.25) return {text: 'circa la larghezza di una carta di credito (8,6 cm)', ill: ref};
    return {text: `come ${qty(c)} carte di credito in fila (8,6 cm l’una)`, ill: ref};
  }
  if (cm < 100) { const c = cm / 12.7; return {text: `come ${qty(c)} ${lbl(c, 'banconota da 10 €', 'banconote da 10 €')} in fila (12,7 cm l’una)`, ill: ruler(cm, 12.7, 'banconota da 10 € · 12,7 cm', meas)}; }
  if (cm < 200) { const c = cm / 100; return {text: `come ${qty(c)} ${lbl(c, 'metro da falegname', 'metri da falegname')} (1 m l’uno)`, ill: ruler(cm, 100, 'metro da falegname · 1 m', meas)}; }
  if (cm < 1050) { const c = cm / 200; return {text: `come ${qty(c)} ${lbl(c, 'anta di porta', 'ante di porta')} alta circa 2 m`, ill: ruler(cm, 200, 'anta di porta · circa 2 m', meas)}; }
  if (cm < 50000) { const c = cm / 10500; return {text: `come ${qty(c)} ${lbl(c, 'campo da calcio', 'campi da calcio')} lungo 105 m`, ill: ruler(cm, 10500, 'campo da calcio · 105 m', meas)}; }
  const min = cm / 100 * 60 / 5000;                       // metri a 5 km/h = 83 m al minuto
  return {text: `come ${qty(min)} ${lbl(min, 'minuto', 'minuti')} a piedi a 5 km/h`, ill: ruler(cm, 10500, 'campo da calcio · 105 m', meas)};
}
function capCmp(l) {
  if (l >= 1.5) { const c = l / 1.5; return {text: `come ${qty(c)} ${lbl(c, 'bottiglia da 1,5 litri', 'bottiglie da 1,5 litri')}`, ill: iconRow('bottle', c)}; }
  const c = l / 0.2;
  return {text: `come ${qty(c)} ${lbl(c, 'bicchiere da 0,2 litri', 'bicchieri da 0,2 litri')}`, ill: iconRow('glass', c)};
}

/* risultato di n unità di u: testo grande, confronto, illustrazione */
function describe(M, u, n, asPeso = false) {
  if (n === 0) return {big: '≈ 0 ' + (PLUR[u.id] || u.sing), cmp: 'Quantità zero.', ill: null};
  if (u.cat === 'moneta' && u.giorn !== null && !asPeso) {
    const t = n * u.giorn, sp = workSpan(t, M.giorniAnno);
    const cmp = sp ? `Paga di un bracciante: ${sp} (${M.giorniAnno} giorni l’anno).` : 'Paga giornaliera di un bracciante.';
    return {
      big: t >= 1 ? `≈ ${fmt(t)} ${t === 1 ? 'giornata di paga' : 'giornate di paga'}` : `≈ ${exactOut(t)} di giornata di paga`,
      cmp,
      ill: t >= 1 ? iconRow('coin', t) : bar(t, `${exactOut(t)} di giornata di paga`),
    };
  }
  if (u.cat === 'peso' || u.cat === 'moneta') {
    const g = n * u.base, c = pesoCmp(g);
    return {big: g >= 1000 ? `≈ ${fmt(g / 1000)} kg` : `≈ ${fmt(g)} g`, cmp: c.text, ill: c.ill};
  }
  if (u.cat === 'lunghezza') { const cm = n * u.base * 100, c = lunCmp(cm); return {big: '≈ ' + lenText(cm), cmp: c.text, ill: c.ill}; }
  const l = n * u.base, c = capCmp(l);
  return {big: `≈ ${fmt(l)} litri`, cmp: c.text, ill: c.ill};
}

/* «circa 20 anni di lavoro» / «circa 4 mesi di lavoro» per un numero di giornate di paga; null sotto un mese */
function workSpan(t, giorniAnno) {
  const anni = t / giorniAnno, mesi = t / (giorniAnno / 12);
  if (anni >= 1) return `circa ${fmt(anni)} ${lbl(anni, 'anno', 'anni')} di lavoro`;
  if (mesi >= 1) return `circa ${fmt(mesi)} ${lbl(mesi, 'mese', 'mesi')} di lavoro`;
  return null;
}

/* «In altre misure bibliche»: rapporti esatti del dato; per le monete anche gli anni di lavoro */
function altreRows(M, u, n) {
  const rows = [];
  const row = (v, t, sub) => h('div', {class: 'st-mc-row2'}, h('span', {class: 'st-mc-v', text: v}),
    h('span', {class: 'st-mc-t'}, t, sub ? h('small', {text: sub}) : null));
  for (const [id, k] of M.rel.get(u.id) || []) {
    const m = M.byId.get(id);
    if (!m || m.categoria === 'tempo') continue;
    const amt = n * k;
    rows.push(row('= ' + exactOut(amt), nameOf(M, id, amt)));
  }
  if (u.giorn !== null) {
    const t = n * u.giorn;
    if (u.cat !== 'moneta') {
      /* per i pesi e le lunghezze la giornata di paga sta qui; per le monete è il risultato principale */
      rows.push(row(t >= 1 ? '≈ ' + fmt(t) : '≈ ' + exactOut(t), t >= 1 ? (t === 1 ? 'giornata di paga di un bracciante' : 'giornate di paga di un bracciante') : 'di giornata di paga di un bracciante', workSpan(t, M.giorniAnno)));
    } else {
      const anni = t / M.giorniAnno, mesi = t / (M.giorniAnno / 12);
      if (anni >= 1) rows.push(row('≈ ' + fmt(anni), lbl(anni, 'anno di lavoro', 'anni di lavoro'), `bracciante, ${M.giorniAnno} giorni l’anno`));
      else if (mesi >= 1) rows.push(row('≈ ' + fmt(mesi), lbl(mesi, 'mese di lavoro', 'mesi di lavoro'), `bracciante, ${M.giorniAnno} giorni l’anno`));
    }
  }
  return rows.length ? rows : [h('div', {class: 'st-mc-row2'}, h('span', {class: 'st-mc-t', text: 'Nessun altro rapporto esatto.'}))];
}

/* «circa …» dal campo valore, per l'elenco */
function modernOf(m) {
  const x = /circa\s+([^(;]+)/i.exec(m.valore || '');
  if (x) return 'circa ' + x[1].trim().replace(/,\s*$/, '');
  return (m.valore || '').split(/[(;]/)[0].trim();
}

/* Numero digitato: cifre con la virgola (0,5) o il punto (0.5); «3.000» è tremila. Null se non è un numero. */
const parseN = s => {
  const t = String(s).trim().replace(/\s/g, '');
  if (!/^\d+(?:[.,]\d+)*$/.test(t)) return null;
  let v;
  if (t.includes(',')) v = parseFloat(t.replace(/\./g, '').replace(',', '.'));
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) v = parseFloat(t.replace(/\./g, ''));   // «3.000», «12.500»
  else v = parseFloat(t);                                                              // «0.5», «3»
  return Number.isFinite(v) ? v : null;
};
const fmtIn = n => String(n).replace('.', ',');

/* Pagina «Misure e monete»: convertitore, poi l'elenco di tutte le misure. st = {id, n} (tenuto dalla pagina) */
export function misureConv(all, {openCard}, st) {
  const M = model(all);
  if (!M.byUnit.has(st.id)) st.id = M.units[0]?.id;
  const numIn = noAutofill(h('input', {class: 'st-mc-n', type: 'text', inputmode: 'decimal', 'aria-label': 'Quantità: tocca per scrivere un numero', enterkeyhint: 'done', placeholder: '0'}), 'quantita');
  const ul = h('span', {class: 'st-mc-ul'});
  const segBox = h('div', {class: 'st-mc-seg', role: 'group', 'aria-label': 'Categoria'});
  const capBox = h('div', {class: 'st-mc-caps', role: 'group', 'aria-label': 'Unità'});
  const big = h('p', {class: 'st-mc-big'});
  const cmp = h('p', {class: 'st-mc-cmp'});
  const ill = h('div', {class: 'st-mc-ill'});
  const rows = h('div', {class: 'st-mc-rows'});
  const minus = h('button', {class: 'st-mc-rb', type: 'button', 'aria-label': 'Diminuisci'}, '−');
  const plus = h('button', {class: 'st-mc-rb', type: 'button', 'aria-label': 'Aumenta'}, '+');

  const choose = id => { st.id = id; paint(false); };
  const load = id => { st.tab = null; choose(id); window.scrollTo(0, 0); };
  const paint = typing => {
    const u = M.byUnit.get(st.id);
    const inTab = (x, t) => x.cat === t || (t === 'peso' && ALSO_PESO.has(x.id));
    const tab = st.tab && inTab(u, st.tab) ? st.tab : u.cat;
    segBox.replaceChildren(...CAT_ORDER.map(([c, label]) => h('button', {type: 'button', 'aria-pressed': String(c === tab), text: label,
      on: {click: () => { st.tab = c; choose(M.units.find(x => inTab(x, c)).id); }}})));
    capBox.replaceChildren(...M.units.filter(x => inTab(x, tab)).map(x => h('button', {class: 'st-mc-pill', type: 'button',
      'aria-pressed': String(x.id === u.id), text: x.sing, on: {click: () => choose(x.id)}})));
    ul.textContent = Math.abs(st.n - 1) < 1e-9 ? u.sing : (PLUR[u.id] || u.sing);
    if (!typing) numIn.value = fmtIn(st.n);
    const r = describe(M, u, st.n, tab === 'peso' && u.cat === 'moneta');
    big.textContent = r.big;
    cmp.textContent = r.cmp;
    ill.replaceChildren(...(r.ill ? [r.ill] : []));
    rows.replaceChildren(...altreRows(M, u, st.n));
  };

  numIn.addEventListener('input', () => {
    const v = parseN(numIn.value);
    if (v === null) { cmp.textContent = 'Scrivi una quantità: cifre, con la virgola o il punto (es. 0,5).'; return; }
    st.n = v; paint(true);
  });
  numIn.addEventListener('focus', () => setTimeout(() => numIn.select(), 0));
  numIn.addEventListener('blur', () => { numIn.value = fmtIn(st.n); });
  minus.addEventListener('click', () => { st.n = Math.max(0, round2(st.n - (st.n > 1 ? 1 : 0.5))); paint(false); });
  plus.addEventListener('click', () => { st.n = round2(st.n + (st.n >= 1 ? 1 : 0.5)); paint(false); });

  /* elenco: tocco = carica l'unità nel convertitore e sale in alto; tocco lungo o freccia = scheda completa */
  const mRow = m => {
    const name = sing(m);
    const convertible = M.byUnit.has(m.id);
    let fired = false, timer = 0;
    const main = h('button', {class: 'st-mc-main', type: 'button'},
      h('span', {class: 'st-li-t', text: name}), h('span', {class: 'st-li-s', text: modernOf(m)}));
    main.addEventListener('pointerdown', () => { fired = false; clearTimeout(timer); timer = setTimeout(() => { fired = true; openCard(m.id); }, 550); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'pointermove']) main.addEventListener(ev, () => clearTimeout(timer));
    main.addEventListener('contextmenu', e => e.preventDefault());
    main.addEventListener('click', () => {
      if (fired) { fired = false; return; }
      if (convertible) load(m.id); else openCard(m.id);
    });
    const more = h('button', {class: 'st-mc-open', type: 'button', 'aria-label': 'Scheda completa: ' + name, on: {click: () => openCard(m.id)}},
      h('span', {class: 'chev', 'aria-hidden': 'true'}));
    return h('div', {class: 'st-li st-mc-row'}, main, more);
  };
  const lista = h('section', {class: 'st-mc-all'});
  for (const [cat, label] of CAT_ALL) {
    const items = all.filter(m => m.categoria === cat);
    if (!items.length) continue;
    lista.append(h('section', {class: 'st-group'}, h('p', {class: 'st-group-l', text: label}),
      h('div', {class: 'st-group-in'}, ...items.map(mRow))));
  }

  const el = h('section', {class: 'st-mc'},
    h('div', {class: 'st-mc-step'}, minus, h('div', {class: 'st-mc-numwrap'}, numIn, ul), plus),
    segBox, capBox,
    h('section', {class: 'st-mc-res', 'aria-live': 'polite'}, h('p', {class: 'st-mc-k', text: 'Circa'}), big, cmp, ill),
    h('section', {class: 'st-mc-other'}, h('p', {class: 'st-mc-k', text: 'In altre misure bibliche'}), rows),
    h('p', {class: 'st-mc-h', text: 'Tutte le misure'}),
    lista,
    h('p', {class: 'st-mc-foot', text: 'Valori approssimativi: nella Bibbia le misure variavano per epoca e luogo.'}));
  paint(false);
  return el;
}
