'use strict';
/* Service worker di Bibbia Studio (v2, scope ./v2/): guscio, icone dei dati e capitoli già letti restano disponibili offline.
   Cache propria («bibbia-studio-…»), separata da quella dell'app «A margine» che sta nella radice del sito. */
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'ui.js', 'parole.js', 'xref.js',
  'core/store.js', 'core/notes.js', 'core/chapters.js', 'core/api.js', 'core/sync.js', 'core/theme.js', 'core/accent.js', 'core/bible.js', 'core/covers.js', 'core/bus.js', 'core/dom.js',
  'editor.js', 'groups.js', 'studio/memoria.js', 'syncui.js', 'picker.js', 'titoli.js', 'offline.js', 'version.js', 'sections.css', 'sections/cerca.js', 'sections/quaderno.js',
  'sections/home.js', 'sections/studio.js', 'studio/dati.js', 'studio/schede.js', 'studio/atlante.js', 'sections-studio.css',
  'traduzioni.js', 'traduzioni.css', 'features/mondo-atlante.js', 'features/mondo-mappa.js', 'features/mondo-geo.js', 'features/mondo-terra.js', 'features/mondo-terra-levante.js',
  'css/f-atlante.css', 'css/f-mondo.css', 'data/books.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'studio/interlineare.js', 'studio/interlineare.css'];
/* Le tavole dell'atlante (img/atlante/*.webp) non stanno nel guscio: entrano nella cache alla prima apertura (vedi «fetch») */
/* Dati caricati al bisogno (parole spiegate e riferimenti incrociati): salvati a riposo, dopo il primo uso */
const LAZY = ['data/measures.json', 'data/places.json', 'data/people.json', 'data/viaggi.json', ...Array.from({length: 66}, (_, i) => 'data/xref/' + i + '.json')];
const CACHE_PREFIX = 'bibbia-studio-';
/* VERSION: data e ora del rilascio. Va aggiornata a ogni pubblicazione: cambia il nome della cache e i telefoni
   scaricano i file nuovi (l'hash di questo file non basta, perché app.js e gli altri moduli cambiano da soli). */
const VERSION = '2026-12-13-4';
const version = () => CACHE_PREFIX + VERSION;
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(version());
    // Il guscio è atomico: se manca una risorsa essenziale, resta attivo il vecchio worker.
    await cache.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})));
    await Promise.allSettled(LAZY.map(u => cache.add(new Request(u, {cache: 'reload'}))));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = version();
    for (const k of await caches.keys()) if (k.startsWith(CACHE_PREFIX) && k !== keep) await caches.delete(k);
    await self.clients.claim();
  })());
});
function fromNetwork(req) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Error('timeout')), 4000);
    fetch(req, {cache: 'no-cache'}).then(res => { clearTimeout(t); resolve(res); }, err => { clearTimeout(t); reject(err); });
  });
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  /* Solo il guscio di questa app: il resto del sito (app «A margine») non passa da qui */
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(version());
    const key = new Request(url.origin + url.pathname);
    const hit = await cache.match(key, {ignoreSearch: true});
    try {
      const res = await fromNetwork(req);
      if (res.ok) { e.waitUntil(cache.put(key, res.clone())); return res; }
      return hit && res.status >= 500 ? hit : res;
    } catch (err) {
      if (hit) return hit;
      if (req.mode === 'navigate') { const idx = await cache.match(new Request(new URL('index.html', self.registration.scope).href)); if (idx) return idx; }
      throw err;
    }
  })());
});
