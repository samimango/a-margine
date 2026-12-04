/* Bibbia Studio · interlineare greco (PROTOTIPO, solo Giovanni 1, non collegato alla lettura).
   Dati: data/interlineare/jhn-1.json (STEPBible.org, TAGNT Mat-Jhn, CC BY 4.0): per versetto, parole come
   [greco, traslitterazione, glossa inglese, Strong, morfologia, lemma]. NON c'è una traduzione letterale italiana:
   la glossa è quella inglese della fonte. Da fare: altri capitoli, Antico Testamento (OSHB, CC BY 4.0), collegamento a Studio. */
const base = new URL('../data/interlineare/', import.meta.url);

export async function loadInterlinear(file = 'jhn-1.json') {
  const res = await fetch(new URL(file, base));
  if (!res.ok) throw Error('Interlineare non disponibile.');
  return res.json();
}

/* Costruisce l'interlineare (nodo DOM). opts.translit: mostra la traslitterazione; opts.strong: mostra il numero Strong. */
export function buildInterlinear(data, {translit = true, strong = true, onWord} = {}) {
  const root = document.createElement('section');
  root.className = 'il';
  const head = document.createElement('p');
  head.className = 'il-head';
  head.textContent = data.libro + ' ' + data.cap + ' · greco · glossa inglese (STEPBible, CC BY 4.0)';
  root.append(head);
  for (const v of Object.keys(data.versetti).map(Number).sort((a, b) => a - b)) {
    const row = document.createElement('div');
    row.className = 'il-verse';
    const n = document.createElement('span');
    n.className = 'il-n';
    n.textContent = String(v);
    row.append(n);
    for (const [greek, tr, gloss, code, morph] of data.versetti[v]) {
      const w = document.createElement('span');
      w.className = 'il-w';
      w.dataset.strong = code || '';
      const g = document.createElement('span'); g.className = 'il-gr'; g.lang = 'el'; g.textContent = greek;
      w.append(g);
      if (translit && tr) { const t = document.createElement('span'); t.className = 'il-tr'; t.textContent = tr; w.append(t); }
      const e = document.createElement('span'); e.className = 'il-gl'; e.textContent = gloss;
      w.append(e);
      if (strong && code) { const s = document.createElement('span'); s.className = 'il-st'; s.textContent = code + (morph ? ' · ' + morph : ''); w.append(s); }
      if (onWord) w.addEventListener('click', () => onWord({verse: v, greek, tr, gloss, code, morph}));
      row.append(w);
    }
    root.append(row);
  }
  return root;
}

/* Foglio di stile del prototipo, caricato una volta sola */
export function injectCss() {
  if (document.getElementById('il-css')) return;
  const l = document.createElement('link'); l.id = 'il-css'; l.rel = 'stylesheet';
  l.href = new URL('./interlineare.css', import.meta.url).href;
  document.head.append(l);
}
