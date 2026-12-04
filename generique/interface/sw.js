// Hors ligne : garde la page et ses fichiers après la première visite (données de l'utilisateur jamais mises en cache).
const CACHE = 'jarvis-generique-v1';
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['index.html', 'css/jetons.css', 'css/app.css', 'js/app.js']))));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || e.request.url.includes('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
