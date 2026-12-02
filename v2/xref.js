/* Riferimenti incrociati: OpenBible.info «Bible Cross References» (CC BY 4.0), file per libro in data/xref/<n>.json.
   Formato del file: {"<cap>.<vers>": [[libro, cap, vers, versEnd], …]} con voti ≥ 10, al massimo 5 per versetto. */
const cache = {};
function book(b) {
  if (!cache[b]) cache[b] = fetch('data/xref/' + b + '.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  return cache[b];
}
export async function refsOf(b, c, n) {
  const d = await book(b);
  return d[c + '.' + n] || [];
}
/* Versetti con riferimenti: serve a sapere dove mettere l'apice senza leggere i file a ogni tocco */
export async function verseNumbersWithRefs(b, c) {
  const d = await book(b);
  const prefix = c + '.';
  return Object.keys(d).filter(k => k.startsWith(prefix)).map(k => Number(k.slice(prefix.length)));
}
