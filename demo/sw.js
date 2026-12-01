// Démo HORS LIGNE : après la première visite, tous les fichiers de la démo sont gardés dans le
// navigateur (aucune donnée personnelle : la démo n'a que des données fictives). Jamais /api/.
// La liste est régénérée par : python3 outils/liste_hors_ligne.py
const VERSION = '7a9b37a4a3a9';
const FICHIERS = ["./", "banc/scenarios.json", "contrat/evenements.json", "contrat/exemples.json", "css/jarvis.css", "css/journee.css", "css/laboratoire.css", "css/lisible.css", "css/revisions.css", "css/sobre.css", "donnees/autorisations.json", "donnees/conversations.json", "donnees/demo.json", "donnees/depot/capture-schema-chloroplaste.png.json", "donnees/depot/cours-photosynthese-enregistrement.m4a.json", "donnees/depot/cours-photosynthese.pdf.json", "donnees/depot/dictionnaire_exemple.json", "donnees/depot/photo-cahier-p1.jpg.json", "donnees/depot/questions.json", "donnees/mails.json", "donnees/projets.json", "donnees/revisions/agenda.json", "donnees/revisions/coffre.json", "donnees/revisions/comparaison_notebooklm.json", "donnees/revisions/gabarit_seance.md", "donnees/revisions/mesures_python.json", "donnees/revisions/pronote.json", "donnees/sante.json", "donnees/veille.json", "donnees/vocabulaire.json", "icones/jarvis.svg", "index.html", "journal.html", "js/conversation.js", "js/coquille.js", "js/donnees.js", "js/donnees_demo.js", "js/editeur.js", "js/formulaire_tache.js", "js/hors_ligne.js", "js/icones.js", "js/journee.js", "js/journee_calculs.js", "js/labo_calculs.js", "js/laboratoire.js", "js/main.js", "js/monde.js", "js/nuit.js", "js/outils.js", "js/pages_generales.js", "js/parole.js", "js/planification.js", "js/principal_v5.js", "js/regions_vue.js", "js/revisions.js", "js/revisions_calculs.js", "js/scenarios.js", "js/source_moteur.js", "js/sphere.js", "js/tableau.js", "js/vague.js", "js/widgets/contrat.js", "js/widgets/dessin.js", "js/widgets/heros.js", "js/widgets/hologramme.js", "js/widgets/registre.js", "js/widgets/scenes/comparateur.js", "js/widgets/scenes/correction.js", "js/widgets/scenes/depense.js", "js/widgets/scenes/depot.js", "js/widgets/scenes/digestion.js", "js/widgets/scenes/generique.js", "js/widgets/scenes/graphique.js", "js/widgets/scenes/index.js", "js/widgets/scenes/machine.js", "js/widgets/scenes/memoire_travail.js", "js/widgets/scenes/meteo.js", "js/widgets/scenes/note_privee.js", "js/widgets/scenes/notes_retenues.js", "js/widgets/scenes/planification.js", "js/widgets/scenes/progression.js", "js/widgets/scenes/regions.js", "js/widgets/scenes/relecture.js", "js/widgets/scenes/resume_nuit.js", "js/widgets/scenes/reviser.js", "js/widgets/scenes/systeme.js", "laboratoire.html", "manifest.webmanifest", "memoire.html", "moteur/amygdale.js", "moteur/atelier.js", "moteur/banc.js", "moteur/briefing.js", "moteur/cervelet.js", "moteur/commun.js", "moteur/copies.js", "moteur/depot.js", "moteur/digestion.js", "moteur/evenements.js", "moteur/ganglions.js", "moteur/hippocampe.js", "moteur/langage.js", "moteur/memoire.js", "moteur/neocortex.js", "moteur/orchestrateur.js", "moteur/planif.js", "moteur/prefrontal.js", "moteur/pronote.js", "moteur/reve.js", "moteur/reve_revisions.js", "moteur/sante.js", "moteur/seance.js", "moteur/sensoriel.js", "moteur/sommeil.js", "moteur/thalamus.js", "moteur/ton.js", "moteur/vocabulaire.js", "polices/jetbrains-mono-latin-400-normal.woff2", "polices/jetbrains-mono-latin-500-normal.woff2", "polices/jetbrains-mono-latin-700-normal.woff2", "polices/rajdhani-latin-500-normal.woff2", "polices/rajdhani-latin-600-normal.woff2", "polices/rajdhani-latin-700-normal.woff2", "projets/revisions/moteur/briefing_revisions.js", "reglages.html", "reve.html", "revisions.html", "vendor/three.module.js"];
const NOM = 'jarvis-demo-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(NOM).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((k) => k.startsWith('jarvis-demo-') && k !== NOM).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  // Réseau d'abord (toujours la dernière version), copie gardée en secours hors ligne.
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copie = r.clone(); caches.open(NOM).then((c) => c.put(e.request, copie)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r
    || caches.match(u.pathname.endsWith('/') ? 'index.html' : u.pathname.replace(/^.*\//, '') + '.html'))));
});
