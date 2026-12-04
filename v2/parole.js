/* Parole spiegate (logica e dati di js/features/parole.js dell'app precedente, senza il sistema delle feature).
   Stesse chiavi di impostazione (margine.parole.*). In più «monete» (le monete sono una parte delle misure). */
import * as store from './core/store.js';

const KEYS = {misure: 'margine.parole.misure', monete: 'margine.parole.monete', luoghi: 'margine.parole.luoghi', personaggi: 'margine.parole.personaggi'};
const DEFAULT = {misure: true, monete: true, luoghi: false, personaggi: false};
export const TYPES = ['misure', 'monete', 'luoghi', 'personaggi'];
export const LABEL = {misure: 'Misure', monete: 'Monete', luoghi: 'Luoghi', personaggi: 'Personaggi'};
const FILE = {measures: 'data/measures.json', places: 'data/places.json', people: 'data/people.json'};
const STOP_RAW = ['giuda', 'maria', 'giovanni', 'giacomo', 'erode', 'giuseppe', 'filippo', 'mare', 'fiume', 'mezzogiorno', 'medi', 'siri', 'ai', 'on',
  'gesù', 'gesù di nazaret', 'cristo', 'messia', 'dito', 'dita', 'braccio', 'braccia', 'tesa', 'tese', 'orgia', 'misura', 'misure', 'sea', 'bat', 'log', 'cab',
  'coro', 'cori', 'espiazione', 'trombe', 'capanne', 'azzimi'];

const raw = {measures: null, places: null, people: null};
const loading = {};
let cache = null;

export const isOn = t => store.get(KEYS[t], DEFAULT[t] ? '1' : '0') === '1';
export function setOn(t, v) { store.set(KEYS[t], v ? '1' : '0'); cache = null; }

async function file(name) {
  if (raw[name]) return raw[name];
  if (!loading[name]) loading[name] = fetch(FILE[name]).then(r => r.json()).then(d => (raw[name] = d)).catch(() => (raw[name] = []));
  return loading[name];
}
/* Carica i dati dei tipi attivi (misure sempre, luoghi e personaggi solo se accesi) */
export async function ensure() {
  const need = ['measures'];
  if (isOn('luoghi')) need.push('places');
  if (isOn('personaggi')) need.push('people');
  await Promise.all(need.map(file));
  cache = null;
}

/* Confronto senza accenti, maiuscole e con l'apostrofo unico: «bekà» = «beka», «Gesù» = «gesu» */
const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '');
const norm = s => fold(s).toLowerCase().replace(/\s+/g, ' ').replace(/[’‘]/g, "'");
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const STOP = new Set(STOP_RAW.map(norm));
/* Plurale regolare di un nome di misura o moneta: -o → -i, -a → -e (solo parole intere di almeno 4 lettere).
   Le forme esplicite nei dati restano; questa regola serve quando un plurale manca. */
const plurale = f => (f.length < 4 || /\s/.test(f) ? null : /o$/.test(f) ? f.slice(0, -1) + 'i' : /a$/.test(f) ? f.slice(0, -1) + 'e' : null);

function forms(type, e) {
  if (type === 'misure' || type === 'monete') {
    const out = new Set();
    const regular = ['peso', 'capacità', 'moneta'].includes(e.categoria);
    for (const f of e.parole || []) {
      if (!f) continue;
      out.add(f);
      if (f.includes('(')) continue;
      const b = fold(f).toLowerCase();
      out.add(b);
      const p = regular ? plurale(b) : null;
      if (p) out.add(p);
    }
    return [...out];
  }
  if (type === 'luoghi') return [...new Set([e.nome_it, ...(e.forme || [])])];
  return [...new Set([e.nome, ...(e.forme || [])])];
}
function compile() {
  if (cache) return cache;
  const map = new Map(), amb = new Set(), list = [];
  const add = (type, entry) => {
    for (const f of forms(type, entry)) {
      if (!f || f.includes('(')) continue;
      const k = norm(f);
      if (!k) continue;
      if (STOP.has(k)) continue;
      if (map.has(k)) { if (map.get(k).entry !== entry) amb.add(k); }
      else map.set(k, {type, entry, form: f});
      list.push(f);                       // anche le forme che coincidono dopo il confronto (bekà/beka) entrano nell'espressione
    }
  };
  if (isOn('misure')) for (const e of raw.measures || []) if (e.categoria !== 'moneta') add('misure', e);
  if (isOn('monete')) for (const e of raw.measures || []) if (e.categoria === 'moneta') add('monete', e);
  if (isOn('luoghi')) for (const e of raw.places || []) add('luoghi', e);
  if (isOn('personaggi')) for (const e of raw.people || []) add('personaggi', e);
  for (const k of amb) map.delete(k);
  list.sort((a, b) => b.length - a.length);
  const re = list.length ? new RegExp('(?<![\\p{L}\\p{N}])(' + list.map(esc).join('|') + ')(?![\\p{L}\\p{N}])', 'giu') : null;
  cache = {re, map};
  return cache;
}
/* Spezza il testo in pezzi di testo semplice e parole spiegate {t, type, entry, form} */
export function segments(text) {
  const {re, map} = compile();
  if (!re) return [text];
  const out = []; let last = 0; re.lastIndex = 0;
  let m;
  while ((m = re.exec(text))) {
    const hit = map.get(norm(m[1]));
    if (!hit) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({t: m[1], type: hit.type, entry: hit.entry});
    last = m.index + m[1].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export const reset = () => { cache = null; };

/* Righe della scheda di una parola spiegata: [etichetta, valore] */
export function cardOf(type, e) {
  const rows = [];
  const add = (k, v) => { if (v) rows.push([k, v]); };
  if (type === 'misure' || type === 'monete') {
    add('Valore', e.valore); add('Intervallo', e.intervallo); add('Equivalenze', e.equivalenze); add('Oggi', e.oggi);
    return {title: (e.parole || [])[0] || '', rows};
  }
  if (type === 'luoghi') {
    add('Tipo', e.tipo); add('Descrizione', e.descrizione); add('Passi chiave', (e.riferimenti_chiave || []).join('; '));
    return {title: e.nome_it, rows};
  }
  add('Ruolo', e.ruolo); add('Periodo', e.periodo); add('Sintesi', e.sintesi); add('Passi chiave', (e.passi_chiave || []).join('; ')); add('Famiglia', e.famiglia);
  return {title: e.nome, rows};
}
