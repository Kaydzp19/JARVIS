// Hors ligne après la première visite : garde UNIQUEMENT les fichiers de l'application (liste ci-dessous, vérifiée
// par tests/test_publication.py). Les données de la personne restent dans le navigateur (localStorage, IndexedDB) :
// elles ne passent jamais par ce cache ni par le réseau.
const CACHE = 'jarvis-generique-demo-18';
const FICHIERS = [
  './',
  'css/app.css',
  'css/demo.css',
  'css/jetons.css',
  'donnees/editeurs.json',
  'donnees/fictif.json',
  'donnees/intentions.json',
  'donnees/scene.schema.json',
  'donnees/schemas.json',
  'i18n/en.json',
  'i18n/fr.json',
  'icones/jarvis.svg',
  'index.html',
  'js/accueil.js',
  'js/actions.js',
  'js/app.js',
  'js/avis.js',
  'js/base.js',
  'js/cartes.js',
  'js/conversation.js',
  'js/demo/demo.js',
  'js/demo/fictif.js',
  'js/dessins.js',
  'js/etat.js',
  'js/exploration.js',
  'js/fichiers.js',
  'js/formulaire.js',
  'js/holo.js',
  'js/i18n.js',
  'js/icones.js',
  'js/modules_ui.js',
  'js/noyau/cerveau.js',
  'js/noyau/donnees.js',
  'js/noyau/entretien.js',
  'js/noyau/garde.js',
  'js/noyau/intentions.js',
  'js/noyau/modeles.js',
  'js/noyau/objectifs.js',
  'js/noyau/operations.js',
  'js/noyau/outils.js',
  'js/noyau/planificateur.js',
  'js/noyau/scenes.js',
  'js/noyau/schemas.js',
  'js/noyau/traitement.js',
  'js/noyau/widgets.js',
  'js/pages.js',
  'js/pas_a_pas.js',
  'js/plateau.js',
  'js/qualite.js',
  'js/sauvegarde.js',
  'js/sphere.js',
  'js/transitions.js',
  'manifest.webmanifest',
  'modules/agenda/module.json',
  'modules/briefing/module.json',
  'modules/cerveau/module.json',
  'modules/controle_pc/module.json',
  'modules/index.json',
  'modules/mails/module.json',
  'modules/objectifs/module.json',
  'modules/planificateur/module.json',
  'modules/sante/module.json',
  'modules/veille/module.json',
  'modules/voix/module.json',
  'polices/jetbrains-mono-latin-400-normal.woff2',
  'polices/jetbrains-mono-latin-500-normal.woff2',
  'polices/jetbrains-mono-latin-700-normal.woff2',
  'polices/rajdhani-latin-500-normal.woff2',
  'polices/rajdhani-latin-600-normal.woff2',
  'polices/rajdhani-latin-700-normal.woff2',
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // réseau d'abord (toujours la dernière version), le cache seulement hors ligne
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
