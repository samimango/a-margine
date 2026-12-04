'use strict';
/* Service worker di Bibbia Studio (v2, scope ./v2/): guscio, icone dei dati e capitoli già letti restano disponibili offline.
   Cache propria («bibbia-studio-…»), separata da quella dell'app «A margine» che sta nella radice del sito. */
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'ui.js', 'parole.js', 'xref.js',
  'core/store.js', 'core/notes.js', 'core/chapters.js', 'core/api.js', 'core/sync.js', 'core/theme.js', 'core/accent.js', 'core/bible.js', 'core/covers.js', 'core/bus.js', 'core/dom.js',
  'editor.js', 'syncui.js', 'picker.js', 'sections.css', 'sections/cerca.js', 'sections/quaderno.js',
  'sections/home.js', 'sections/studio.js', 'studio/dati.js', 'studio/schede.js', 'studio/atlante.js', 'sections-studio.css',
  'traduzioni.js', 'traduzioni.css', 'features/mondo-atlante.js', 'features/mondo-mappa.js', 'features/mondo-geo.js', 'features/mondo-terra.js', 'features/mondo-terra-levante.js',
  'css/f-atlante.css', 'css/f-mondo.css', 'data/books.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'studio/interlineare.js', 'studio/interlineare.css'];
/* Le tavole dell'atlante (img/atlante/*.webp) non stanno nel guscio: entrano nella cache alla prima apertura (vedi «fetch») */
/* Dati caricati al bisogno (parole spiegate e riferimenti incrociati): salvati a riposo, dopo il primo uso */
const LAZY = ['data/measures.json', 'data/places.json', 'data/people.json', ...Array.from({length: 66}, (_, i) => 'data/xref/' + i + '.json')];
const CACHE_PREFIX = 'bibbia-studio-';
let versionPromise;
function version() {
  return versionPromise || (versionPromise = (async () => {
    try {
      const res = await fetch(self.location.href, {cache: 'no-store'});
      const buf = await crypto.subtle.digest('SHA-1', await res.arrayBuffer());
      return CACHE_PREFIX + [...new Uint8Array(buf)].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch { return CACHE_PREFIX + 'v1'; }
  })());
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(await version());
    await Promise.allSettled([...SHELL, ...LAZY].map(u => cache.add(new Request(u, {cache: 'reload'}))));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = await version();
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
    const cache = await caches.open(await version());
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
