/* Montre l'interface dans un navigateur, avec une FAUSSE application (essais visuels seulement ; jamais installé).
   La vraie application est essayée sous Windows par app/essais/installee.js. */
const http = require('http'), fs = require('fs'), path = require('path');
const racine = path.join(__dirname, '..', process.env.JARVIS_INTERFACE || 'interface');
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
  const appels = window.__appels = [], abonnes = {}; window.__annoncer = (n, x) => (abonnes[n] || []).forEach((f) => f({ payload: x }));
  const reglages = { modele_local: '', claude_actif: false, modele_claude: 'sonnet', part_forfait: 15, semaine_estimee: 20, reserve_kayd: 85, contexte: 8192 };
  let attente = o.attente || [], arrete = false;
  const pause = (ms) => new Promise((k) => setTimeout(k, ms));
  const notes = o.notes || [];
  const vueNotes = () => {
    const l = notes.map(([c, t], i) => ({ id: i + 1, chemin: c, titre: c.split('/').pop().replace(/\.md$/, ''), branche: c.includes('/') ? c.split('/')[0] : 'Libre', modifie: Date.now() - i * 40000000, extrait: t.slice(0, 280), mots: t.split(' ').length, sensible: false })), liens = [];
    notes.forEach(([, t], i) => { for (const m of t.matchAll(/\[\[([^\]]+)\]\]/g)) { const j = l.findIndex((n) => n.titre === m[1]); if (j >= 0 && j !== i) liens.push([i + 1, j + 1, 0.3, false]); } });
    return { coffre: o.coffre || null, notes: l, liens, attendues: 0, conflits: o.conflits || [], entre_projets: 0, projets: o.projets || [], sans_vecteur: 0 };
  };
  const rep = {
    pret: () => 400, enregistrer: (a) => { window.__enregistre = JSON.parse(JSON.stringify(a.donnees)); }, noter: () => null,
    ia: () => ({ version: o.sansOllama ? null : '0.40', modeles: o.sansOllama ? [] : [{ nom: 'essai:12b', octets: 7e9 }], modele: o.sansOllama ? null : 'essai:12b', examens: [], candidats: ['a:1', 'b:2'], vecteurs: o.sansOllama ? null : 'embeddinggemma:300m', vecteurs_conseille: 'embeddinggemma:300m', epreuves: 14, reglages, claude_installe: true, cle_payante: false, forfait: { pourcent: 12, palier: 0, appels: 2, coupe: false, forfait: { cinq_heures: 10, semaine: 7 } } }),
    ia_regler: (a) => Object.assign(reglages, a.reglages), installation: () => ({ raccourci: true, demarrage_auto: false, version: '0.1.0' }),
    mesure: () => ({ processeur: 14, memoire_utilisee: 12e9, memoire_totale: 34e9, disques: [{ nom: 'C:', total: 1e12, libre: 4e11 }], carte: { nom: 'Carte d’essai', charge: 9, temperature: 42, memoire_utilisee_mo: 1800, memoire_totale_mo: 12227, watts: 30 }, allume_depuis_s: 9000, ouverture_ms: 400 }),
    journal: () => [{ genre: 'ia', modele: 'essai:12b', raison: 'essai', reussi: true, ms: 1200, t: Date.now() }, { genre: 'demarrage', t: Date.now() - 60000 }],
    a_valider: () => attente, annulables: () => o.annulables || [], annuler: () => ({ etat: 'fait', message: 'Annulé.' }),
    valider: (a) => { attente = attente.filter((x) => x.numero !== a.numero); return { etat: 'fait', message: 'Fait.' }; }, refuser: (a) => { attente = attente.filter((x) => x.numero !== a.numero); },
    essai_verrou: () => ({ etat: 'fait', message: 'Essai réussi.' }), demarrage_auto: (a) => a.actif,
    arreter: () => { arrete = true; (abonnes.stop || []).forEach((f) => f({ payload: true })); }, reprendre: () => { arrete = false; },
    memoire: () => vueNotes(), memoire_trouver: (a) => notes.map((n, i) => [n, i + 1]).filter(([n]) => (n[0] + n[1]).toLowerCase().includes(a.mots.toLowerCase())).map((x) => x[1]),
    note_lire: (a) => { const n = notes.find((x) => x[0] === a.chemin); if (!n) throw 'Introuvable.'; return { texte: n[1], avant: 'e' + n[1].length, de_kayd: true, ne_pas_toucher: false }; },
    note_enregistrer: (a) => { const c = a.chemin || (a.branche === 'Libre' ? '' : a.branche + '/') + a.titre + '.md', n = notes.find((x) => x[0] === c); if (n) n[1] = a.texte; else notes.push([c, a.texte]); return { chemin: c, etat: 'fait', message: n ? 'Note modifiée.' : 'Note créée.', annulable: 9 }; },
    note_jeter: (a) => { notes.splice(notes.findIndex((x) => x[0] === a.chemin), 1); return { etat: 'fait', message: 'Note mise à la corbeille.' }; },
    note_versions: () => [{ numero: Date.now() - 3600000, octets: 20 }], note_version: () => 'Ancien texte', note_revenir: () => ({ etat: 'fait', message: 'Note modifiée.' }), coffre_choisir: () => true,
    fichiers: () => o.fichiers || { actif: false, en_cours: false, etat: { fichiers: 0, t: 0, ms: 0 }, disques: ['C:\\', 'D:\\'], applications: 0 }, fichiers_regler: (a) => { o.fichiers = { actif: a.actif, en_cours: false, etat: { fichiers: 48210, t: a.actif ? 1 : 0, ms: 6400 }, disques: ['C:\\', 'D:\\'], applications: 40 }; },
    lecons: () => ({ lecons: o.lecons || [], routines: o.routines || [], attente: 0, liberte: 'proposer' }), routine_trancher: (a) => { const r = o.routines.find((x) => x.phrase === a.phrase); if (a.oui === null) o.routines = o.routines.filter((x) => x !== r); else r.sort = a.oui ? 'active' : 'refusee'; }, corriger: (a) => { (window.__corrections = window.__corrections || []).push(a); }, lecon_regler: (a) => { o.lecons.find((l) => l.id === a.id).sort = a.active ? 'active' : 'coupee'; }, lecon_oublier: (a) => { o.lecons = o.lecons.filter((l) => l.id !== a.id); },
    labo: () => ({ mesures: o.mesures || {}, coupes: reglages.coupes || [] }), labo_mesurer: () => null,
    souris_essai: () => null, profil: () => o.profil || (o.profil = { profil: 'normal', effets: [], taches: false, part_jeu: 70 }), profil_changer: (a) => { const l = [{ quoi: 'Alimentation', fait: true, detail: 'performances élevées' }, { quoi: 'Son', fait: false, detail: 'Aucune sortie de son trouvée.' }, { quoi: 'IA', fait: true, detail: 'en pause' }]; Object.assign(o.profil, { profil: a.profil, effets: l }); return l; }, taches_carte: () => ({ etat: 'fait', message: 'Tâches installées.' }), raccourcis_bureau: () => 4,
    revisions_fiche: () => ({ titre: 'La cuisson', matiere: 'Poterie', fiche: 'L’essentiel\n- Biscuit : première cuisson, à 980 degrés\n- Émail : couche de verre, posée avant la seconde cuisson\nPièges\n- Le biscuit reste poreux.', simple: 'Cuire une pièce, c’est comme faire un pain : la pâte molle devient dure pour toujours.', questions: [['1. À quelle température monte le biscuit ?', '980 degrés.'], ['2. Pourquoi émailler ?', 'Pour rendre la pièce étanche.']], cartes: [['Biscuit', 'Première cuisson, à 980 degrés'], ['Émail', 'Couche de verre']], carte: [[0, 'Le biscuit', 'La première cuisson monte à 980 degrés pendant 8 heures.'], [1, 'La montée', 'Lente.'], [1, 'Le refroidissement', 'Une nuit.'], [0, 'L’émail', 'La seconde cuisson.'], [1, 'La pose au pinceau en trois couches', 'Trois couches.']] }),
    hologramme: (a) => { (window.__ordres = window.__ordres || []).push(a); return o.hologramme || Promise.reject('L’IA n’a rien trouvé à montrer sur ce sujet.'); },
    entreprise: () => o.entreprise || { agents: [], actifs: {}, taches: [], embauches: [], services: {}, mesures: {}, revenir: [], outils: [] },
    entreprise_ordre: (a) => { (window.__ordres = window.__ordres || []).push(a.texte); return o.ordre || []; }, entreprise_geste: (a) => { (window.__ordres = window.__ordres || []).push(a.geste); return ''; }, entreprise_suivre: () => [],
    developpeur: () => o.developpeur || { carnet: { projets: [], fabriques: [], branches: [] }, apparence: null, claude: false },
    developpeur_geste: (a) => { (window.__ordres = window.__ordres || []).push(a.geste); const g = a.geste, f = o.developpeur && o.developpeur.carnet.fabriques.find((x) => x.id === g.id); if (g.quoi === 'activer') { f.active = g.n; o.developpeur.apparence = f.genre === 'apparence' && g.n ? o.feuille : o.developpeur.apparence; } return 1; }, developpeur_feuille: () => o.feuille || null,
    voix: () => o.voix || { reglages: { ecoute: false, lire_tout: false, langue: 'auto', sensibilite: 'normale', clone: false, accord: false }, manifeste: { quoi: '', lit: [], ecrit: [], permissions: [] }, paquets: [{ id: 'ecoute', nom: 'Écouter (Whisper)', licence: 'MIT', octets: 249793112, installe: false }, { id: 'parole', nom: 'Parler (Piper, une voix par langue)', licence: 'voix CC BY-SA 4.0', octets: 139988399, installe: false }, { id: 'fichiers', nom: 'Mieux lire les enregistrements (Whisper turbo)', licence: 'MIT', octets: 574041195, installe: false }], entend: false, parle: false, micro: true, haut_parleur: true, programme: true, clone_installe: false, reference: false },
    voix_regler: (a) => { (window.__ordres = window.__ordres || []).push(a.reglages); if (o.voix) o.voix.reglages = a.reglages; }, voix_dire: (a) => { (window.__dits = window.__dits || []).push(a.texte); }, voix_taire: () => {}, voix_installer: () => {}, voix_reference: () => true,
    revisions_agenda: (a) => { (window.__ordres = window.__ordres || []).push({ quoi: 'agenda', id: a.identifiant, mdp: a.motDePasse.length }); },
    revisions_pronote: (a) => { (window.__ordres = window.__ordres || []).push({ quoi: 'lier', octets: a.image.length, pin: a.pin }); },
    revisions: () => o.revisions || { manifeste: { quoi: '', lit: [], ecrit: [], permissions: [] }, reglages: { actif: false, dossier: '', minutes: [60, 60, 60, 60, 60, 180, 180], cartes: false, consignes: {}, pronote: false, noms: {} }, dossiers: ['Arts'], matieres: [], chapitres: [], controles: [], seances: [], courts: [], contenus: {}, a_classer: [], a_traiter: 0, jour: '2026-12-23', en_cours: null, agenda: { relie: false, calendriers: [], heures: {}, sans_bloc: [], lu: null, panne: null }, pronote: { installe: false, relie: false, cours: [], devoirs: [], notes: [], previsions: [], inconnues: [] } }, revisions_ordre: (a) => { (window.__ordres = window.__ordres || []).push(a.ordre); }, revisions_travail: (a) => { (window.__ordres = window.__ordres || []).push(a.travail); }, revisions_question: () => ({ reponse: 'Elle monte à 1250 degrés [1].', sources: [{ numero: 1, chemin: 'Arts/Poterie/La cuisson.md', titre: 'La cuisson', section: '' }] }), revisions_copie: () => 'Exercice 1 : 8 colombins',
    documents: () => ({ documents: o.documents || [], attente: 0, en_cours: null, depot: 'C:\\Essai\\depot' }), liens_claude: () => ({ logiciels: [{ id: 'claude_desktop', nom: 'Claude Desktop', installe: true, relie: false }, { id: 'claude_code', nom: 'Claude Code', installe: false, relie: false }], partages: o.partages || [] }), partager_avec_claude: (a) => { o.partages = a.dossiers; }, projets_regler: (a) => { o.projets = a.projets; },
    nuit: () => ({ contradictions: o.contradictions || [], idees: o.idees || [], nuits: o.nuits || [], en_cours: null, reglages: { nuit_active: true, nuit_reveil: true } }), nuit_maintenant: () => null, idee_trancher: (a) => { o.idees = o.idees.filter((i) => i.id !== a.id); },
    propositions: () => o.propositions || [], proposition_accepter: () => { o.propositions = []; return { etat: 'fait', message: 'Note modifiée.' }; }, proposition_refuser: () => { o.propositions = []; },
    demander: async (a) => {
      arrete = false; const c = a.canal, t = o.reponse || 'Voici une réponse d’essai, écrite mot par mot par une fausse IA. <b>Texte brut</b>.';
      c.onmessage({ type: 'debut', moteur: 'local', modele: 'essai:12b', raison: 'essai' }); const src = (o.sources || []).map((c, i) => ({ numero: i + 1, chemin: c, titre: c.split('/').pop().replace(/\.md$/, ''), section: '', passage: '', force: 1 - i * 0.2, directe: i < 2 })); if (src.length) c.onmessage({ type: 'sources', sources: src, utilisees: [], fini: false }); await pause(200);
      if (o.action) c.onmessage({ type: 'action', nom: 'créer un dossier', etat: 'fait', message: 'Dossier créé.', annulable: 5 });
      for (const m of t.split(/(?<= )/)) { if (arrete) { c.onmessage({ type: 'panne', message: 'Arrêté par STOP.' }); return; } c.onmessage({ type: 'morceau', texte: m }); await pause(15); }
      if (src.length) c.onmessage({ type: 'sources', sources: src, utilisees: [1, 2], fini: true });
      c.onmessage({ type: 'fin', modele: 'essai:12b', ms: 1234, premier_mot_ms: 200, jetons: 20, vitesse: 40, sensible: false, claude_possible: true });
    },
  };
  window.__TAURI__ = { core: { Channel: class { }, invoke: async (n, a) => { appels.push(n); if (!rep[n]) throw 'Commande inconnue : ' + n; return rep[n](a || {}); } }, event: { listen: async (n, f) => { (abonnes[n] = abonnes[n] || []).push(f); } } };
};
