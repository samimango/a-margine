/* Parole toccabili: nel testo dei versetti le misure, i luoghi e i personaggi noti diventano parole con una sottolineatura
   punteggiata; un tocco apre una scheda (foglio iOS) con spiegazione e rimandi. Dati: data/measures.json, places.json, people.json.
   Impostazioni (localStorage):
   - margine.parole.on: interruttore generale «Parole spiegate» (acceso di serie). Spento: nessuna sottolineatura, nessun tocco.
   - margine.parole.misure (predefinito sì), .luoghi (no), .personaggi (no): quali tipi sottolineare.
   I comandi stanno nel foglio «Aa» (feature «aspetto») e in Impostazioni (questa feature). */
import {registerFeature} from '../core/features.js';

const KEY_ON = 'margine.parole.on';
const KEY = {misure: 'margine.parole.misure', luoghi: 'margine.parole.luoghi', personaggi: 'margine.parole.personaggi'};
const DEFAULT = {misure: true, luoghi: false, personaggi: false};
const FILE = {misure: 'measures.json', luoghi: 'places.json', personaggi: 'people.json'};
const ORDER = ['misure', 'luoghi', 'personaggi'];          // in caso di forma uguale vince il primo tipo
const CLASS = {misure: 'f-parole-misura', luoghi: 'f-parole-luogo', personaggi: 'f-parole-persona'};
const KIND = {misure: 'misura', luoghi: 'luogo', personaggi: 'personaggio'};

/* Parole che nel testo italiano sono anche parole comuni, o nomi che indicano persone o luoghi diversi: non si sottolineano da sole */
const STOP = new Set(['giuda', 'maria', 'giovanni', 'giacomo', 'erode', 'giuseppe', 'filippo', 'mare', 'fiume', 'mezzogiorno', 'medi', 'siri', 'ai', 'on',
  'gesù', 'gesù di nazaret', 'cristo', 'messia', 'dito', 'dita', 'braccio', 'braccia', 'tesa', 'tese', 'orgia', 'misura', 'misure', 'sea', 'bat', 'log', 'cab',
  'coro', 'cori', 'espiazione', 'trombe', 'capanne', 'azzimi']);

let ctxRef = null, cfg = null, compiled = null, geoP = null;
const DATA = {misure: null, luoghi: null, personaggi: null};
const loading = {};
const h = (...a) => ctxRef.dom.h(...a);

const norm = s => s.toLowerCase().replace(/\s+/g, ' ').replace(/’/g, "'");
const isUpper = ch => ch !== ch.toLowerCase();
const masterOn = () => ctxRef.store.get(KEY_ON, '1') !== '0';
const settings = () => cfg || (cfg = Object.fromEntries(ORDER.map(t => { const v = ctxRef.store.get(KEY[t]); return [t, v === null ? DEFAULT[t] : v === '1']; })));

function formsOf(type, e) {
  if (type === 'misure') return e.parole || [];
  if (type === 'luoghi') return [...new Set([e.nome_it, ...(e.forme || [])])];
  return [...new Set([e.nome, ...(e.forme || [])])];
}

/* Una sola espressione regolare per l'insieme dei tipi attivi, compilata una volta (e rifatta solo se cambiano le impostazioni o i dati) */
function compile() {
  if (!masterOn()) return null;
  const cfgNow = settings(), active = ORDER.filter(t => cfgNow[t] && DATA[t]);
  if (!active.length) return null;
  const key = active.join();
  if (compiled && compiled.key === key) return compiled;
  const map = new Map(), amb = new Set(), forms = [];
  for (const t of active) for (const e of DATA[t]) for (const f of formsOf(t, e)) {
    if (!f || f.includes('(')) continue;
    const k = norm(f);
    if (STOP.has(k)) continue;
    const old = map.get(k);
    if (old) { if (old.type === t && old.entry !== e) amb.add(k); continue; }    // lo stesso nome per due persone/luoghi: ambiguo
    map.set(k, {type: t, entry: e, cap: isUpper(f[0])}); forms.push(f);
  }
  for (const k of amb) map.delete(k);
  const src = forms.filter(f => map.has(norm(f))).sort((a, b) => b.length - a.length)
    .map(f => f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+').replace(/['’]/g, "['’]")).join('|');
  compiled = {key, map, re: new RegExp('(?<![\\p{L}\\p{N}_])(?:' + src + ')(?![\\p{L}\\p{N}_])', 'giu')};
  return compiled;
}

function load(type) {
  if (DATA[type]) return Promise.resolve(true);
  if (!loading[type]) loading[type] = fetch(new URL('../../data/' + FILE[type], import.meta.url))
    .then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(d => { if (Array.isArray(d)) DATA[type] = d; compiled = null; return Boolean(DATA[type]); })
    .catch(() => { loading[type] = null; return false; });
  return loading[type];
}
/* Dopo un cambiamento (impostazioni o dati arrivati) si ridisegna il testo del lettore */
async function refresh() {
  cfg = null; compiled = null;
  const need = ORDER.filter(t => settings()[t] && !DATA[t]);
  if (need.length) await Promise.all(need.map(load));
  ctxRef.bus.emit('notes:changed');
}

/* ---------- Numeri nel versetto («300 cubiti», «trecento cubiti», «due talenti») ---------- */
const UNIT_W = {un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12,
  tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19, venti: 20, trenta: 30, quaranta: 40,
  cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90};
const HUND = {cento: 100, duecento: 200, trecento: 300, quattrocento: 400, cinquecento: 500, seicento: 600, settecento: 700, ottocento: 800, novecento: 900};
const THOU_WORD = {duemila: 2000, tremila: 3000, quattromila: 4000, cinquemila: 5000, diecimila: 10000};
const isNumWord = w => /^\d[\d.,]*$/.test(w) || w in UNIT_W || w in HUND || w in THOU_WORD || w === 'mille' || w === 'mila';
/* Legge un numero dalle parole (cifre o parole italiane) di un elenco; null se non è un numero */
export function parseNumber(words) {
  if (!words.length) return null;
  let tot = 0, cur = 0;
  for (const w of words) {
    if (/^\d/.test(w)) { const v = /^\d{1,3}(\.\d{3})+$/.test(w) ? Number(w.replace(/\./g, '')) : Number(w.replace(',', '.')); if (!Number.isFinite(v)) return null; cur += v; }
    else if (w in UNIT_W) cur += UNIT_W[w];
    else if (w in HUND) cur += HUND[w];
    else if (w in THOU_WORD) tot += THOU_WORD[w];
    else if (w === 'mille' || w === 'mila') { tot += (cur || 1) * 1000; cur = 0; }
    else return null;
  }
  return tot + cur;
}
/* Il numero che precede la parola alla posizione idx del testo (al massimo quattro parole) */
function numberBefore(s, idx) {
  const toks = s.slice(0, idx).match(/[\p{L}\d.,]+/gu) || [];
  const run = [];
  for (let i = toks.length - 1; i >= 0 && run.length < 4 && isNumWord(toks[i].toLowerCase()); i--) run.unshift(toks[i].toLowerCase());
  const v = parseNumber(run);
  return v === null || v <= 0 ? null : {value: v, txt: run.join(' ')};
}

/* Valori standard prudenti, sempre «circa». k: lunghezza (f in metri), peso (f in grammi), capacità (f in litri), den (f in denari del NT).
   den: quanti denari del NT vale una misura di peso (1 denaro = una giornata di paga di un bracciante, come in data/measures.json). */
const CONV = {
  cubito: {k: 'len', f: 0.45, cf: 'Circa un avambraccio: dal gomito alla punta del dito medio'},
  palmo: {k: 'len', f: 0.075, cf: 'Circa la larghezza di una mano'},
  spanna: {k: 'len', f: 0.22, cf: 'Circa la mano aperta, dal pollice al mignolo'},
  dito: {k: 'len', f: 0.019, cf: 'Circa la larghezza di un dito'},
  canna: {k: 'len', f: 3, cf: 'Circa due uomini alti in fila'},
  braccio: {k: 'len', f: 1.8, cf: 'Circa l’altezza di un adulto con le braccia aperte'},
  stadio: {k: 'len', f: 185}, miglio: {k: 'len', f: 1480}, 'cammino-di-un-sabato': {k: 'len', f: 900},
  talento: {k: 'peso', f: 34000, den: 6000}, mina: {k: 'peso', f: 570, den: 100}, siclo: {k: 'peso', f: 11.4, den: 4},
  beka: {k: 'peso', f: 5.7, den: 2}, gera: {k: 'peso', f: 0.57}, libbra: {k: 'peso', f: 327},
  efa: {k: 'cap', f: 22}, omer: {k: 'cap', f: 2.2}, bat: {k: 'cap', f: 22}, cor: {k: 'cap', f: 220}, seah: {k: 'cap', f: 7.3},
  hin: {k: 'cap', f: 3.7}, log: {k: 'cap', f: 0.3}, cab: {k: 'cap', f: 1.2},
  denaro: {k: 'den', f: 1}, dracma: {k: 'den', f: 1}, statere: {k: 'den', f: 4},
  asse: {k: 'den', f: 1 / 16}, quadrante: {k: 'den', f: 1 / 64}, lepton: {k: 'den', f: 1 / 128},
};
const REF_LEN = [[1.8, 'un uomo alto', 'uomini alti'], [12, 'un autobus', 'autobus'], [105, 'un campo da calcio', 'campi da calcio']];
const nf = (x, d = 0) => x.toLocaleString('it-IT', {maximumFractionDigits: d});
/* Interi con il punto delle migliaia anche da 1.000 («6.000»), come nei testi di data/measures.json */
const fmtInt = x => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const plural = (n, one, many) => n === 1 ? one : many;
const daysTxt = d => fmtInt(d) + ' ' + plural(Math.round(d), 'giornata', 'giornate') + ' di paga';
const yearsTxt = d => d >= 300 ? 'circa ' + nf(Math.round(d / 300)) + ' ' + plural(Math.round(d / 300), 'anno', 'anni') + ' di lavoro' : null;

function fmtLen(m) {
  if (m >= 1000) return nf(m / 1000, 1) + ' km';
  if (m >= 10) return fmtInt(m) + ' m';
  if (m >= 1) return nf(m, 1) + ' m';
  return fmtInt(m * 100) + ' cm';
}
function fmtPeso(g) {
  if (g >= 1000000) return nf(g / 1000000, 1) + ' t';
  if (g >= 1000) return nf(g / 1000, 1) + ' kg';
  return g < 10 ? nf(g, 1) + ' g' : fmtInt(g) + ' g';
}
function fmtCap(l) {
  if (l >= 1000) return nf(l / 1000, 1) + ' m³';
  return (l >= 10 ? fmtInt(l) : nf(l, 1)) + ' litri';
}
/* Conversione per un numero nel versetto: {main, cmp, bar, money} oppure null.
   main = «300 cubiti ≈ 135 m»; cmp = confronto concreto; bar = scala (solo lunghezze); money = il valore in denari (NT), se c'è */
export function convert(id, n, word) {
  const c = CONV[id];
  if (!c) return null;
  const total = n * c.f;
  if (c.k === 'den') return {main: `${word} ≈ ${daysTxt(total)}`, cmp: yearsTxt(total), bar: null, money: null};
  const money = c.den ? `${daysTxt(n * c.den)}${yearsTxt(n * c.den) ? ' (' + yearsTxt(n * c.den) + ')' : ''}` : null;
  if (c.k !== 'len') {
    const txt = c.k === 'peso' ? fmtPeso(total) : fmtCap(total);
    return {main: `${word} ≈ ${txt}`, cmp: null, bar: null, money};
  }
  let best = null;
  for (const r of REF_LEN) if (total >= r[0]) best = r;
  let cmp = null;
  if (best) { const k = total / best[0]; cmp = k >= 2 ? 'Circa ' + Math.round(k) + ' ' + best[2] : 'Più di ' + best[1]; }
  return {main: `${word} ≈ ${fmtLen(total)}`, cmp, bar: {value: total, valTxt: fmtLen(total), label: word}, money};
}

/* ---------- Disegno nel testo ---------- */
function decorate(textEl) {
  const c = compile();
  if (!c) return;
  const walker = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT), nodes = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('.f-parole-w')) nodes.push(walker.currentNode);
  let any = false;
  for (const node of nodes) {
    const s = node.nodeValue;
    c.re.lastIndex = 0;
    let m, last = 0, frag = null;
    while ((m = c.re.exec(s))) {
      const hit = c.map.get(norm(m[0]));
      if (!hit || (hit.cap && !isUpper(m[0][0]))) continue;
      frag ||= document.createDocumentFragment();
      if (m.index > last) frag.append(s.slice(last, m.index));
      const w = document.createElement('span');
      w.className = 'f-parole-w ' + CLASS[hit.type];
      w.textContent = m[0];
      w.setAttribute('role', 'button'); w.tabIndex = 0; w.setAttribute('aria-haspopup', 'dialog');
      w.setAttribute('aria-label', m[0] + ', ' + KIND[hit.type] + ': apri la scheda');
      w.dataset.t = hit.type; w.dataset.id = hit.entry.id;
      if (hit.type === 'misure') { const num = numberBefore(s, m.index); if (num) { w.dataset.num = String(num.value); w.dataset.numtxt = num.txt; } }
      frag.append(w); last = m.index + m[0].length;
    }
    if (frag) { if (last < s.length) frag.append(s.slice(last)); node.replaceWith(frag); any = true; }
  }
  if (any) {
    /* il tocco sulla parola apre la scheda e NON seleziona il versetto: si ferma qui, prima del gestore del lettore */
    const open = e => {
      const w = e.target.closest?.('.f-parole-w');
      if (!w) return;
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      e.stopPropagation(); e.preventDefault();
      openCard(w);
    };
    textEl.addEventListener('click', open);
    textEl.addEventListener('keydown', open);
  }
}

/* ---------- Scheda (foglio) ---------- */
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const CERT = {alta: 'Alta: confini e sede noti nelle linee generali', media: 'Media: confini indicativi, discussi dagli studiosi', bassa: 'Bassa: confini incerti'};
/* Dati geografici per la mini-mappa e la regione: caricati solo quando si apre una scheda luogo */
const geo = () => geoP ||= import('./mondo-geo.js').catch(() => null);

function refChips(list, api) {
  const {bible, nav} = ctxRef;
  return h('div', {class: 'f-parole-chips'}, (list || []).map(r => {
    const p = bible.parseRef(r);
    if (!p) return h('span', {class: 'f-parole-ref plain', text: r});
    return h('button', {type: 'button', class: 'f-parole-ref', 'aria-label': 'Apri ' + bible.fmtRef(p), text: r, on: {click: () => { api.close(); nav.openRef(p.book, p.ch, p.v1 || 1); }}});
  }));
}
const section = (label, ...kids) => h('section', {class: 'f-parole-sec'}, h('h3', {text: label}), h('div', {class: 'f-parole-group'}, ...kids.filter(Boolean)));
const hero = (big, sub) => h('div', {class: 'f-parole-hero'}, h('p', {class: 'f-parole-hero-big', text: big}), sub ? h('p', {class: 'f-parole-hero-sub', text: sub}) : null);
const row = (k, v) => h('div', {class: 'f-parole-row'}, h('span', {class: 'f-parole-row-k', text: k}), h('span', {class: 'f-parole-row-v', text: v}));
const para = (t, cls) => t ? h('p', {class: cls || 'f-parole-p', text: t}) : null;

/* Barre di confronto sulla stessa scala: ogni riga ha l'etichetta accanto alla barra e il valore a destra */
function cmpBars(rows) {
  const max = Math.max(...rows.map(r => r.v));
  return h('div', {class: 'f-parole-cmp', role: 'img', 'aria-label': rows.map(r => r.label + ' ' + r.val).join(', ')},
    rows.map(r => h('div', {class: 'f-parole-cmp-row'},
      h('span', {class: 'f-parole-cmp-lab', text: r.label}),
      h('span', {class: 'f-parole-track'}, h('i', {class: 'f-parole-fill' + (r.ref ? ' is-ref' : ''), style: {width: (r.v / max * 100).toFixed(1) + '%'}})),
      h('span', {class: 'f-parole-cmp-val', text: r.val}))));
}

function misuraBody(e, api, num) {
  const C = CONV[e.id], out = [], sing = e.parole[0];
  if (num && C) {
    const r = convert(e.id, Number(num.value), `${num.txt} ${num.word}`);
    const rows = r && r.bar ? [{label: r.bar.label, val: r.bar.valTxt, v: r.bar.value}, {label: 'Campo da calcio', val: '105 m', v: 105, ref: true}] : null;
    if (r) out.push(section('Nel versetto', hero(cap1(r.main), r.cmp ? cap1(r.cmp) : null), rows ? cmpBars(rows) : null, r.money ? row('Come denaro (NT)', r.money) : null));
  }
  const eq = e.equivalenze ? e.equivalenze.split(';').map(x => x.trim()).filter(Boolean) : [];
  let head;
  if (C && C.k === 'len') head = hero(`1 ${sing} ≈ ${convert(e.id, 1, '').main.replace(/^\s*≈\s*/, '')}`, C.cf || null);
  else if (C) { const one = convert(e.id, 1, '1 ' + sing); head = hero(one.main, C.den ? 'Nel NT: ' + daysTxt(C.den) : null); }
  else head = hero(e.valore, null);
  const unitBars = C && C.k === 'len' ? cmpBars([{label: '1 ' + sing, val: fmtLen(C.f), v: C.f}, {label: 'Persona adulta', val: '1,75 m', v: 1.75, ref: true}]) : null;
  out.push(section('Equivalenza', head, unitBars, row('Valore', e.valore), e.intervallo ? row('Intervallo', e.intervallo) : null));
  if (eq.length) out.push(section('Relazioni tra le misure', ...eq.map(x => para(x, 'f-parole-p f-parole-li'))));
  out.push(e.oggi ? section('Oggi', para(e.oggi)) : null);
  out.push(e.nota ? section('Incertezza', para(e.nota, 'f-parole-p f-parole-note')) : null);
  if (e.riferimenti?.length) out.push(section('Altri versetti', refChips(e.riferimenti, api)));
  return out;
}

/* Mini-mappa: costa vera (10 m nel Levante, altrimenti 50 m; COSTA_ANTEPRIMA come riserva), Mar Morto e Mar di Galilea con il contorno,
   Giordano, riferimenti fissi (vedi refPlaces), il luogo al centro. Colori come la mappa principale (f-mondo.css). */
/* Riferimenti fissi (coordinate come in data/places.json): il più vicino entro 400 km, poi Gerusalemme entro 150 km */
const REF_FIXED = [
  {id: 'gerusalemme', nome_it: 'Gerusalemme', lat: 31.7767, lon: 35.2342}, {id: 'atene', nome_it: 'Atene', lat: 37.9719, lon: 23.7267},
  {id: 'roma', nome_it: 'Roma', lat: 41.8922, lon: 12.4852}, {id: 'antiochia-di-siria', nome_it: 'Antiochia', lat: 36.2267, lon: 36.1717},
  {id: 'damasco', nome_it: 'Damasco', lat: 33.5111, lon: 36.3064}, {id: 'efeso', nome_it: 'Efeso', lat: 37.9391, lon: 27.3407},
  {id: 'alessandria', nome_it: 'Alessandria', lat: 31.1825, lon: 29.8965}, {id: 'babilonia', nome_it: 'Babilonia', lat: 32.5433, lon: 44.4222},
  {id: 'ninive', nome_it: 'Ninive', lat: 36.3594, lon: 43.1528}, {id: 'tiro', nome_it: 'Tiro', lat: 33.2708, lon: 35.1961},
  {id: 'cesarea', nome_it: 'Cesarea', lat: 32.5, lon: 34.8917},
];
function refPlaces(e) {
  const ger = REF_FIXED[0], near = REF_FIXED.filter(r => r.id !== e.id).map(r => [r, kmDist(e, r)])
    .filter(([, d]) => d <= 400).sort((x, y) => x[1] - y[1])[0];
  const out = [];
  if (near) out.push(near[0]);
  if (e.id !== ger.id && !out.some(r => r.id === ger.id) && kmDist(e, ger) <= 150) out.unshift(ger);   // Gerusalemme ha la priorità
  return out;
}
const SVGNS = 'http://www.w3.org/2000/svg';
const W = 320, H = 200;
let clipSeq = 0;
const mapAssetsP = {p: null};
const mapAssets = () => mapAssetsP.p ||= Promise.all([import('./mondo-terra.js').catch(() => null), import('./mondo-terra-levante.js').catch(() => null)]);
function svgEl(tag, attrs, text) { const el = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); if (text != null) el.textContent = text; return el; }
/* distanza in km (formula dell'haversine) */
function kmDist(a, b) {
  const r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2));
}
/* Vista: contiene i punti, proporzioni della mini-mappa, zoom minimo di 1° di longitudine */
function fitView(g, pts) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { const x = g.nx(p.lon), y = g.ny(p.lat); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let dx = Math.max((x1 - x0) * 1.3, 1 / 360), dy = Math.max((y1 - y0) * 1.3, 1 / 360 * H / W);
  if (dx / dy < W / H) dx = dy * W / H; else dy = dx * H / W;
  return {cx, cy, K: W / dx};
}
const latOf = y => (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * y))) - Math.PI / 2) * 180 / Math.PI;
function viewBounds(v) {
  const x0 = v.cx - (W / 2) / v.K, x1 = v.cx + (W / 2) / v.K, y0 = v.cy - (H / 2) / v.K, y1 = v.cy + (H / 2) / v.K;
  return {lon0: x0 * 360 - 180, lon1: x1 * 360 - 180, latTop: latOf(y0), latBot: latOf(y1)};
}
/* riquadro di anelli [lon, lat]: serve a scartare ciò che è fuori vista */
function bboxOf(rings) {
  let a = 180, b = -180, c = 90, d = -90;
  for (const r of rings) for (const [lo, la] of r) { if (lo < a) a = lo; if (lo > b) b = lo; if (la < c) c = la; if (la > d) d = la; }
  return {a, b, c, d};
}
const hits = (rings, bv) => { const q = bboxOf(rings); return q.a <= bv.lon1 && q.b >= bv.lon0 && q.c <= bv.latTop && q.d >= bv.latBot; };
/* etichette: rettangolo stimato, per non far collidere due nomi (vince quello disegnato prima) */
const labelBox = (x, y, text, end, size) => { const w = text.length * size * 0.58; return {x0: end ? x - w : x, x1: end ? x : x + w, y0: y - size, y1: y + size * 0.3}; };
const boxHit = (p, q) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1;
function miniMap(g, e, area, t50, lev) {
  const refs = refPlaces(e);
  const inIsrael = e.lon >= 34.5 && e.lon <= 37 && e.lat >= 29 && e.lat <= 34.5;
  const fitPts = [e, ...refs];
  if (inIsrael) for (const ring of [g.LAGHI.morto, g.LAGHI.galilea]) for (const [lo, la] of ring) fitPts.push({lon: lo, lat: la});
  const v = fitView(g, fitPts), bv = viewBounds(v);
  const P = (lon, lat) => [((g.nx(lon) - v.cx) * v.K + W / 2).toFixed(1), ((g.ny(lat) - v.cy) * v.K + H / 2).toFixed(1)];
  const inView = (lo, la) => lo >= bv.lon0 && lo <= bv.lon1 && la <= bv.latTop && la >= bv.latBot;
  const pathOf = ring => 'M' + ring.map(([lo, la]) => P(lo, la).join(' ')).join('L') + 'Z';
  const svg = svgEl('svg', {viewBox: `0 0 ${W} ${H}`, class: 'f-parole-mini', role: 'img', 'aria-label': `Mappa: ${e.nome_it}`});
  svg.append(svgEl('rect', {x: 0, y: 0, width: W, height: H, class: 'f-parole-sea'}));
  /* terra: un solo percorso per poligono, con regola evenodd (i buchi restano mare) */
  const lv = lev?.LEV_BOX, within10 = lv && bv.lon0 >= lv.x0 && bv.lon1 <= lv.x1 && bv.latBot >= lv.y0 && bv.latTop <= lv.y1;
  const land = (within10 ? lev.TERRA_LEVANTE : (t50?.TERRA || g.COSTA_ANTEPRIMA)).filter(poly => hits(poly, bv));
  const landD = land.map(poly => poly.map(pathOf).join(''));
  const clipId = 'f-parole-clip-' + (++clipSeq);
  const defs = svgEl('defs', {}), clip = svgEl('clipPath', {id: clipId});
  for (const d of landD) { clip.append(svgEl('path', {d, 'clip-rule': 'evenodd'})); svg.append(svgEl('path', {class: 'f-parole-land', d, 'fill-rule': 'evenodd'})); }
  defs.append(clip); svg.prepend(defs);
  /* regione: solo se almeno circa 20 km, ritagliata sulla terra (il mare non si colora) */
  if (area?.poligono) {
    const los = area.poligono.map(q => q[0]), las = area.poligono.map(q => q[1]);
    const kmW = (Math.max(...los) - Math.min(...los)) * 111 * Math.cos(Math.min(...las) * Math.PI / 180), kmH = (Math.max(...las) - Math.min(...las)) * 111;
    if (Math.max(kmW, kmH) >= 20 && hits([area.poligono], bv)) svg.append(svgEl('path', {class: 'f-parole-area', d: pathOf(area.poligono), 'clip-path': `url(#${clipId})`}));
  }
  /* acque: contorno del bacino, poi il fiume e i nomi */
  for (const k of ['morto', 'galilea']) { const ring = g.LAGHI[k]; if (ring && hits([ring], bv)) svg.append(svgEl('path', {class: 'f-parole-water', d: pathOf(ring)})); }
  if (g.FIUMI.giordano && hits([g.FIUMI.giordano], bv)) svg.append(svgEl('path', {class: 'f-parole-river', d: 'M' + g.FIUMI.giordano.map(([lo, la]) => P(lo, la).join(' ')).join('L')}));
  const boxes = [];
  for (const [lo, la, t] of [[35.5, 31.4, 'Mar Morto'], [35.62, 32.78, 'Mar di Galilea'], [35.62, 32.36, 'Giordano']]) if (inView(lo, la)) {
    const [x, y] = P(lo, la), bx = labelBox(+x, +y, t, false, 11);
    if (!boxes.some(q => boxHit(bx, q))) { boxes.push(bx); svg.append(svgEl('text', {x, y, class: 'f-parole-lbl f-parole-lbl-water'}, t)); }
  }
  /* il luogo: punto evidenziato e nome (prima di tutto: è il primo nome a comparire) */
  const [px, py] = P(e.lon, e.lat), endP = +px > W - 110;
  const pBox = labelBox(+px + (endP ? -14 : 14), +py - 9, e.nome_it, endP, 12.5);
  boxes.push(pBox);
  svg.append(svgEl('circle', {cx: px, cy: py, r: 11, class: 'f-parole-halo'}), svgEl('circle', {cx: px, cy: py, r: 5.5, class: 'f-parole-dot'}),
    svgEl('text', {x: endP ? +px - 14 : +px + 14, y: +py - 9, class: 'f-parole-lbl f-parole-lbl-main', 'text-anchor': endP ? 'end' : 'start'}, e.nome_it));
  /* riferimenti: se l'etichetta collide con un nome già disegnato, si omette (vince il più importante) */
  for (const r of refs) {
    const [x, y] = P(r.lon, r.lat), near = Math.hypot(x - px, y - py) < 40;
    const toLeft = near || +x > W - 80, lx = toLeft ? +x - 6 : +x + 6, ly = near ? +y + 13 : +y + 4, bx = labelBox(lx, ly, r.nome_it, toLeft, 11);
    if (boxes.some(q => boxHit(bx, q))) continue;
    boxes.push(bx);
    svg.append(svgEl('circle', {cx: x, cy: y, r: 3, class: 'f-parole-refdot'}), svgEl('text', {x: lx, y: ly, class: 'f-parole-lbl', 'text-anchor': toLeft ? 'end' : 'start'}, r.nome_it));
  }
  return svg;
}

function luogoBody(e, api) {
  const {router} = ctxRef, out = [];
  const mapBox = h('div', {class: 'f-parole-mapbox'});
  const regRow = row('Regione', '…'), certRow = row('Certezza', '…');
  const grp = h('div', {class: 'f-parole-group'}, e.posizione_approssimata ? para('Posizione approssimata') : null);
  const dettagli = h('section', {class: 'f-parole-sec'}, h('h3', {text: 'Dettagli'}), grp);
  const open = router.hasScreen('mondo') ? h('button', {type: 'button', class: 'f-parole-open', text: 'Vedi nella mappa ›', on: {click: () => { api.close(); try { router.go('mondo', {luogo: e.id}); } catch (err) { console.warn('mondo', err); } }}}) : null;
  out.push(section('Mappa', mapBox, open), dettagli);
  out.push(section('Descrizione', para(e.descrizione)));
  if (e.riferimenti_chiave?.length) out.push(section('Dove compare', refChips(e.riferimenti_chiave, api)));
  /* regione e mappa arrivano dopo: la scheda si apre subito, poi si completa; senza regione le righe non compaiono */
  geo().then(g => {
    if (!g) return;
    const hit = g.AREE.filter(a => a.poligono && g.pointInPoly([e.lon, e.lat], a.poligono));
    const area = hit.find(a => a.livelli?.includes('terra')) || hit[0] || null;
    if (area) { regRow.lastChild.textContent = area.nome; certRow.lastChild.textContent = CERT[area.certezza] || area.certezza; grp.prepend(regRow, certRow); }
    else if (!e.posizione_approssimata) dettagli.remove();
    if (!mapBox.isConnected) return;
    mapAssets().then(([t50, lev]) => { if (mapBox.isConnected) mapBox.append(miniMap(g, e, area, t50, lev)); });
  });
  return out;
}

function personaBody(e, api) {
  const out = [section('Chi è', para(e.sintesi))];
  if (e.famiglia) {
    const rows = e.famiglia.split(/\.\s+/).map(x => x.replace(/\.$/, '').trim()).filter(Boolean).map(x => {
      const i = x.indexOf(':');
      return i > 0 ? row(x.slice(0, i), x.slice(i + 1).trim()) : para(x);
    });
    out.push(section('Famiglia', ...rows));
  }
  if (e.passi_chiave?.length) out.push(section('Primi passi', refChips(e.passi_chiave, api)));
  return out;
}

function openCard(anchor) {
  const type = anchor.dataset.t, e = DATA[type]?.find(x => x.id === anchor.dataset.id);
  if (!e) return;
  const num = anchor.dataset.num ? {value: anchor.dataset.num, txt: anchor.dataset.numtxt, word: anchor.textContent} : null;
  ctxRef.ui.sheet({
    title: '',
    onClose: () => { if (anchor.isConnected) try { anchor.focus({preventScroll: true}); } catch { /* ok */ } },
    build(body, api) {
      const kicker = type === 'misure' ? 'Misura · ' + e.categoria : type === 'luoghi' ? 'Luogo · ' + e.tipo : 'Personaggio';
      const sub = type === 'misure' ? (e.intervallo ? 'Tra ' + e.intervallo.replace(/^circa /, '') : '') : type === 'luoghi' ? '' : [e.ruolo, e.periodo].filter(Boolean).join(' · ');
      body.classList.add('f-parole-sheet', CLASS[type]);
      body.append(h('div', {class: 'f-parole-hd'},
        h('p', {class: 'f-parole-kicker', text: kicker}),
        h('h2', {class: 'f-parole-title', text: type === 'misure' ? cap1(e.parole[0]) : type === 'luoghi' ? e.nome_it : e.nome}),
        sub ? h('p', {class: 'f-parole-subtitle', text: sub}) : null));
      body.append(...(type === 'misure' ? misuraBody(e, api, num) : type === 'luoghi' ? luogoBody(e, api) : personaBody(e, api)));
    },
  });
}

/* ---------- Stile ---------- */
const CSS = `
.f-parole-w { --tone: var(--dim); position: relative; cursor: pointer; border-radius: var(--r-xs); text-decoration: underline dotted; text-decoration-thickness: 1.4px; text-underline-offset: .24em;
  text-decoration-color: color-mix(in srgb, var(--tone) 62%, transparent); -webkit-touch-callout: none; transition: background-color .15s; }
.f-parole-w::after { content: ''; position: absolute; inset: -8px -4px; }
.f-parole-w:hover, .f-parole-w:focus-visible { background-color: color-mix(in srgb, var(--tone) 14%, transparent); }
.f-parole-misura { --tone: var(--d1); } .f-parole-luogo { --tone: var(--accent); } .f-parole-persona { --tone: var(--d2); }
.f-parole-sheet { --tone: var(--d1); padding-top: 2px; }
.f-parole-sheet.f-parole-luogo { --tone: var(--accent-text); } .f-parole-sheet.f-parole-persona { --tone: var(--d2); }
.f-parole-hd { padding: 0 4px 2px; }
.f-parole-kicker { margin: 0; font: 500 13px/1.3 var(--sans); color: var(--dim); }
.f-parole-title { margin: 4px 0 0; font: 600 32px/1.08 var(--serif-head); letter-spacing: -.015em; }
.f-parole-subtitle { margin: 4px 0 0; font: 400 15px/1.35 var(--sans); color: var(--dim); }
.f-parole-sec { margin-top: 20px; }
.f-parole-sec > h3 { margin: 0 16px 7px; font: 500 13px var(--sans); color: var(--dim); }
.f-parole-group { background: var(--card); border-radius: var(--r-md); box-shadow: var(--shadow-card); overflow: hidden; }
.f-parole-group > * + * { border-top: 1px solid var(--line); }
.f-parole-hero { padding: 14px 16px 12px; }
.f-parole-hero-big { margin: 0; font: 600 22px/1.25 var(--serif-head); }
.f-parole-hero-sub { margin: 4px 0 0; font: 400 14px/1.4 var(--sans); color: var(--dim); }
.f-parole-row { display: flex; gap: 12px; align-items: baseline; padding: 11px 16px; }
.f-parole-row-k { flex: none; width: 36%; font: 400 14px/1.35 var(--sans); color: var(--dim); }
.f-parole-row-v { flex: 1; min-width: 0; font: 500 15px/1.4 var(--sans); }
.f-parole-p { margin: 0; padding: 12px 16px; font: 400 16px/1.5 var(--serif-read); }
.f-parole-li { padding: 9px 16px; font: 400 15px/1.4 var(--sans); }
.f-parole-note { font-style: italic; color: var(--dim); font-size: 15px; }
.f-parole-chips { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 16px; }
.f-parole-ref { position: relative; min-height: 34px; padding: 0 13px; border-radius: var(--r-pill); display: inline-flex; align-items: center; background: color-mix(in srgb, var(--tone) 14%, var(--card)); color: var(--ink); font: 600 13px var(--sans); }
.f-parole-ref:not(.plain)::after { content: ''; position: absolute; inset: -5px -2px; }
.f-parole-ref.plain { min-height: 0; padding: 5px 11px; font-weight: 500; }
.f-parole-mapbox { padding: 0; line-height: 0; }
.f-parole-mini { --m-land: #f1ebdc; --m-sea: #bccfd3; --m-sea-line: #6f8890; --m-lake: #b3c8cd; --m-river: #6f9099; }
:root[data-theme="dark"] .f-parole-mini { --m-land: #36332e; --m-sea: #1f2a32; --m-sea-line: #4b5f6b; --m-lake: #1f2a32; --m-river: #6f90a0; }
.f-parole-sea { fill: var(--m-sea); }
.f-parole-land { fill: var(--m-land); stroke: var(--m-sea-line); stroke-width: .6; stroke-linejoin: round; }
.f-parole-area { fill: color-mix(in srgb, var(--accent) 18%, transparent); stroke: var(--accent); stroke-width: 1; stroke-dasharray: 3 2; }
.f-parole-water { fill: var(--m-lake); stroke: var(--m-sea-line); stroke-width: 1; stroke-linejoin: round; }
.f-parole-river { fill: none; stroke: var(--m-river); stroke-width: 1.2; }
.f-parole-halo { fill: color-mix(in srgb, var(--accent) 22%, transparent); }
.f-parole-dot { fill: var(--accent); stroke: var(--card); stroke-width: 1.6; }
.f-parole-refdot { fill: var(--ink); }
.f-parole-lbl { font: 500 11px var(--sans); fill: var(--ink); stroke: var(--card); stroke-width: 3px; paint-order: stroke; stroke-linejoin: round; }
.f-parole-lbl-main { font-size: 12.5px; font-weight: 700; }
.f-parole-lbl-water { font-style: italic; fill: var(--accent-text); }
.f-parole-cmp { padding: 12px 16px 14px; display: flex; flex-direction: column; gap: 10px; }
.f-parole-cmp-row { display: flex; align-items: center; gap: 10px; }
.f-parole-cmp-lab { flex: none; width: 38%; font: 500 13px/1.25 var(--sans); }
.f-parole-track { flex: 1; min-width: 0; height: 10px; border-radius: 5px; background: var(--chip); overflow: hidden; }
.f-parole-fill { display: block; height: 100%; border-radius: 5px; background: var(--tone); }
.f-parole-fill.is-ref { background: var(--dim); opacity: .55; }
.f-parole-cmp-val { flex: none; min-width: 58px; text-align: right; font: 600 13px var(--sans); }
.f-parole-mini { display: block; width: 100%; height: auto; aspect-ratio: 8 / 5; }
.f-parole-open { display: flex; align-items: center; width: 100%; min-height: 48px; padding: 0 16px; font: 600 16px var(--sans); color: var(--accent-text); text-align: left; }
.f-parole-srow { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 8px 16px; text-align: left; }
.f-parole-stext { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.f-parole-slabel { font: 500 16px var(--sans); }
.f-parole-stext small { font: 400 13px/1.3 var(--sans); color: var(--dim); }
.f-parole-sw { position: relative; flex: none; width: 51px; height: 31px; border-radius: var(--r-pill); background: color-mix(in srgb, var(--dim) 38%, transparent); transition: background-color .2s; }
.f-parole-sw::before { content: ''; position: absolute; left: 2px; top: 2px; width: 27px; height: 27px; border-radius: 50%; background: var(--card); box-shadow: 0 0 0 .6px var(--line), 0 2px 4px color-mix(in srgb, var(--ink) 25%, transparent); transition: transform .22s cubic-bezier(.3, 1.4, .5, 1); }
.f-parole-srow[aria-checked="true"] .f-parole-sw { background: var(--accent); }
.f-parole-srow[aria-checked="true"] .f-parole-sw::before { transform: translateX(20px); }
`;
function ensureStyle() { if (!document.getElementById('f-parole-css')) { const s = document.createElement('style'); s.id = 'f-parole-css'; s.textContent = CSS; document.head.append(s); } }

/* Riga «Parole spiegate» in Impostazioni: stesso interruttore del foglio «Aa» */
function settingsRow(rowEl, ctx) {
  const {h: hh} = ctx.dom;
  const btn = hh('button', {type: 'button', class: 'f-parole-srow', role: 'switch', 'aria-checked': String(masterOn()), 'aria-describedby': 'f-parole-ss',
    on: {click: () => {
      const on = btn.getAttribute('aria-checked') !== 'true';
      ctx.store.set(KEY_ON, on ? '1' : '0'); btn.setAttribute('aria-checked', String(on));
      ctx.bus.emit('parole:settings', {id: 'on', on});
    }}},
    hh('span', {class: 'f-parole-stext'}, hh('span', {class: 'f-parole-slabel', text: 'Parole spiegate'}), hh('small', {id: 'f-parole-ss', text: 'Le parole sottolineate aprono la spiegazione'})),
    hh('span', {class: 'f-parole-sw', 'aria-hidden': 'true'}));
  rowEl.append(btn);
}

registerFeature({
  id: 'parole',
  textDecorators: [{id: 'parole', order: 50, decorate: (textEl, info, ctx) => { ctxRef = ctx; decorate(textEl, info); }}],
  settings: [{id: 'parole', section: 'Lettura', order: 10, label: 'Parole spiegate', render: settingsRow}],
  onReady(ctx) {
    ctxRef = ctx; ensureStyle();
    ctx.bus.on('parole:settings', refresh);
    const on = ORDER.filter(t => settings()[t]);
    if (masterOn() && on.length) Promise.all(on.map(load)).then(() => ctx.bus.emit('notes:changed'));
  },
});
ensureStyle();
