// Sorgt dafür, dass die App ohne Internet startet.
const CACHE = 'training-v31';
const DATEIEN = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'motiv.jpg'];

self.addEventListener('install', (ereignis) => {
  ereignis.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ereignis) => {
  ereignis.waitUntil(caches.keys()
    .then((namen) => Promise.all(namen.filter((n) => n.startsWith('training-') && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Erst aus dem Speicher antworten, im Hintergrund die neue Version holen.
self.addEventListener('fetch', (ereignis) => {
  const anfrage = ereignis.request;
  if (anfrage.method !== 'GET' || new URL(anfrage.url).origin !== location.origin) return;
  ereignis.respondWith(caches.open(CACHE).then(async (cache) => {
    const gespeichert = await cache.match(anfrage, { ignoreSearch: true });
    const netz = fetch(anfrage, { cache: 'no-cache' }).then((antwort) => {
      if (antwort.ok) cache.put(anfrage, antwort.clone());
      return antwort;
    });
    if (gespeichert) {
      ereignis.waitUntil(netz.catch(() => {}));
      return gespeichert;
    }
    return netz;
  }));
});
