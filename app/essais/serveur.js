/* Montre l'interface dans un navigateur, avec une FAUSSE application (essais visuels seulement ; jamais installé).
   La vraie application est essayée sous Windows par app/essais/installee.js. */
const http = require('http'), fs = require('fs'), path = require('path');
const racine = path.join(__dirname, '..', 'interface');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
exports.demarrer = () => new Promise((ok) => {
  const s = http.createServer((q, r) => {
    const p = decodeURIComponent(q.url.split('?')[0]), f = path.join(racine, p === '/' ? 'index.html' : path.normalize(p));
    if (!f.startsWith(racine) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => ok({ adresse: 'http://127.0.0.1:' + s.address().port, fermer: () => s.close() }));
});
/* Exécuté dans la page avant tout : répond comme l'application */
exports.fausseApplication = (o) => {
  window.__JARVIS__ = { donnees: o.donnees || null, cache: false };
  const appels = window.__appels = [], abonnes = {};
  const reglages = { modele_local: '', claude_actif: false, modele_claude: 'sonnet', part_forfait: 15, semaine_estimee: 20, reserve_kayd: 85, contexte: 8192 };
  let attente = o.attente || [], arrete = false;
  const pause = (ms) => new Promise((k) => setTimeout(k, ms));
  const rep = {
    pret: () => 400, enregistrer: (a) => { window.__enregistre = JSON.parse(JSON.stringify(a.donnees)); }, noter: () => null,
    ia: () => ({ version: o.sansOllama ? null : '0.40', modeles: o.sansOllama ? [] : [{ nom: 'essai:12b', octets: 7e9 }], modele: o.sansOllama ? null : 'essai:12b', examens: [], candidats: ['a:1', 'b:2'], epreuves: 14, reglages, claude_installe: true, cle_payante: false, forfait: { pourcent: 12, palier: 0, appels: 2, coupe: false, forfait: { cinq_heures: 10, semaine: 7 } } }),
    ia_regler: (a) => Object.assign(reglages, a.reglages), installation: () => ({ raccourci: true, demarrage_auto: false, version: '0.1.0' }),
    mesure: () => ({ processeur: 14, memoire_utilisee: 12e9, memoire_totale: 34e9, disques: [{ nom: 'C:', total: 1e12, libre: 4e11 }], carte: { nom: 'Carte d’essai', charge: 9, temperature: 42, memoire_utilisee_mo: 1800, memoire_totale_mo: 12227, watts: 30 }, allume_depuis_s: 9000, ouverture_ms: 400 }),
    journal: () => [{ genre: 'ia', modele: 'essai:12b', raison: 'essai', reussi: true, ms: 1200, t: Date.now() }, { genre: 'demarrage', t: Date.now() - 60000 }],
    a_valider: () => attente, annulables: () => o.annulables || [], annuler: () => ({ etat: 'fait', message: 'Annulé.' }),
    valider: (a) => { attente = attente.filter((x) => x.numero !== a.numero); return { etat: 'fait', message: 'Fait.' }; }, refuser: (a) => { attente = attente.filter((x) => x.numero !== a.numero); },
    essai_verrou: () => ({ etat: 'fait', message: 'Essai réussi.' }), demarrage_auto: (a) => a.actif,
    arreter: () => { arrete = true; (abonnes.stop || []).forEach((f) => f({ payload: true })); }, reprendre: () => { arrete = false; },
    demander: async (a) => {
      arrete = false; const c = a.canal, t = o.reponse || 'Voici une réponse d’essai, écrite mot par mot par une fausse IA. <b>Texte brut</b>.';
      c.onmessage({ type: 'debut', moteur: 'local', modele: 'essai:12b', raison: 'essai' }); await pause(200);
      if (o.action) c.onmessage({ type: 'action', nom: 'créer un dossier', etat: 'fait', message: 'Dossier créé.', annulable: 5 });
      for (const m of t.split(/(?<= )/)) { if (arrete) { c.onmessage({ type: 'panne', message: 'Arrêté par STOP.' }); return; } c.onmessage({ type: 'morceau', texte: m }); await pause(15); }
      c.onmessage({ type: 'fin', modele: 'essai:12b', ms: 1234, premier_mot_ms: 200, jetons: 20, vitesse: 40, sensible: false, claude_possible: true });
    },
  };
  window.__TAURI__ = { core: { Channel: class { }, invoke: async (n, a) => { appels.push(n); if (!rep[n]) throw 'Commande inconnue : ' + n; return rep[n](a || {}); } }, event: { listen: async (n, f) => { (abonnes[n] = abonnes[n] || []).push(f); } } };
};
