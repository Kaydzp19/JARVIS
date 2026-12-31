/* Le faux moteur des essais dans un navigateur (jamais installé). Il complète app/essais/serveur.js avec les commandes de la 0.2.
   Vide par défaut : c'est le premier lancement. `o` décrit la scène :
     briques: ['nuit', …] ou 'toutes' · miens: [modèles] · roles · nuages · connexions · automates · clients · suivis · agents
     vie, monde, x, trading, revisions, notes, documents, idees, nuits… : comme dans serveur.js
     refus: 'raison' → la première demande au nuage est refusée ; sansModele se déduit de miens.
     repond: { commande: valeur ou fonction(args, o) } remplace n'importe quelle réponse ; rate: { commande: 'phrase' } la fait échouer.
   Dans la page : __ordres (ordres reçus), __demandes, __appels, __enregistre, __annoncer(événement, contenu), __o (la scène). */
const fs = require('fs'), path = require('path');
const { demarrer, fausseApplication } = require('./serveur.js');
/* Le catalogue vient du vrai moteur : noms, groupes et pages ne peuvent pas s'en écarter. */
const lire = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', ...p), 'utf8');
const PAGES = {}; for (const m of lire('app', 'src', 'briques.rs').split('fn page(')[1].split('_ =>')[0].matchAll(/((?:"[a-z]+"(?: \| )?)+) => "([a-z\/]*)"/g)) for (const x of m[1].matchAll(/"([a-z]+)"/g)) PAGES[x[1]] = m[2];
const CATALOGUE = Array.from(lire('coeur', 'src', 'briques.rs').split('pub const TOUTES')[1].matchAll(/\bb\((?:"([a-z]+)"|([A-Z]+)), "([^"]+)", "([^"]+)", "([^"]+)"/g), (m) => { const id = m[1] || m[2].toLowerCase(); return [id, m[3], m[4], m[5], PAGES[id] || '']; });
exports.CATALOGUE = CATALOGUE;
/* Les commandes que le vrai moteur connaît */
exports.commandes = () => lire('app', 'src', 'commandes.rs').split('generate_handler![')[1].split(']')[0].split(',').map((x) => x.replace(/\/\/.*/g, '').trim().split('::').pop()).filter(Boolean);
exports.demarrer = demarrer;
exports.injecter = async (page, o = {}) => { await page.addInitScript(fausseApplication, Object.assign({ vie: VIE() }, o)); await page.addInitScript(suite, Object.assign({ vie: VIE(), catalogue: CATALOGUE }, o)); };
/* Prêts à l'emploi */
exports.MODELE = (plus) => Object.assign({ cle: 'ollama:essai:4b', nom: 'essai:4b', source: 'ollama', local: true, octets: 3e9, vision: false, present: true, tient: 'oui', reglages: { contexte: 8192, reflexion: 'auto', temperature: 0.7 }, essai: null }, plus);
exports.NUAGE = (plus) => Object.assign({ cle: 'claude:sonnet', nom: 'Claude Sonnet', source: 'claude', local: false, octets: 0, vision: true, present: true, tient: 'inconnu', reglages: {}, essai: null }, plus);
function VIE() {
  const vide = { remplis: 0, tendances: [], liens: [], phrases: [] };
  return { reglages: { dossier_sante: '', note_du_jour: false }, jours: {}, semaine: vide, mois: vide, suivis: [], recuperation: 'inconnue', raisons: [], conseil: null, sport: { semaines: Array.from({ length: 8 }, (_, i) => ({ lundi: new Date(Date.now() - (7 - i) * 6048e5).toISOString().slice(0, 10), seances: 0, minutes: 0 })), charge: null, regularite: 0, records: [] }, seances: [], retours: [], sante: { lu: null, attend: 0, panne: '' }, motra: { relie: false, lu: null, panne: '' }, objectifs: [], radar: [], realisations: [], questions: ['Quel est ton objectif ?', 'Où en es-tu ?', 'Combien de temps par semaine ?', 'Qu’est-ce qui te freine ?', 'Pour quand ?'], domaines: ['Corps', 'Esprit', 'Argent'] };
}
exports.VIE = VIE;
const suite = (o) => {
  window.__o = o;
  const invoquer = window.__TAURI__.core.invoke, ordres = window.__ordres = window.__ordres || [], copie = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x)), pause = (ms) => new Promise((k) => setTimeout(k, ms));
  window.__demandes = [];
  const CATALOGUE = o.catalogue;
  const actives = new Set(o.briques === 'toutes' ? CATALOGUE.map((b) => b[0]) : o.briques || []);
  let miens = copie(o.miens || []), roles = Object.assign({ conversation: miens[0] ? miens[0].cle : '', images: '', recherche: '', nuit: '', relecture: '' }, o.roles), regles = o.regles || [], serveurs = o.serveurs || [];
  let automates = o.automates || [], clients = o.clients || [], suivis = o.suivis || [], prochain = 100, arrete = false, faites = o.annulables || [], examen = o.examen || { questions: [], resultats: [] };
  const connexions = o.connexions || [['claude', 'Claude'], ['chatgpt', 'ChatGPT'], ['gemini', 'Gemini'], ['grok', 'Grok'], ['xai', 'Clé xAI, payante'], ['ollama', 'Ollama'], ['obsidian', 'Obsidian'], ['pronote', 'Pronote'], ['agenda', 'Agenda'], ['mails', 'Mails'], ['x', 'X'], ['youtube', 'YouTube'], ['meteo', 'Météo'], ['sante', 'Santé'], ['github', 'GitHub'], ['micro', 'Micro'], ['claude_desktop', 'Claude Desktop']].map(([id, nom]) => ({ id, nom, etat: 'absent', detail: '', secret: false }));
  const nuages = o.nuages || [['claude', 'Claude'], ['chatgpt', 'ChatGPT'], ['gemini', 'Gemini'], ['grok', 'Grok']].map(([id, nom]) => ({ id, nom, pret: false, pourquoi: 'Pas encore branché.', modeles: [] }));
  const annonce = (n, x) => setTimeout(() => window.__annoncer(n, x === undefined ? null : x), 0), note = (nom, a) => ordres.push(Object.assign({ commande: nom }, copie(a)));
  const agents = () => { o.entreprise = o.entreprise || { agents: o.agents || [], actifs: {}, taches: [], embauches: [], services: {}, mesures: {}, revenir: [], outils: [] }; const e = o.entreprise, base = { consignes: '', renfort: true, web: true, confier: true, commandes: true, proposer: true }; e.orchestre = e.orchestre || copie(base); e.orchestre_origine = base; e.aiguillages = e.aiguillages || []; return e; };
  const seuls = () => { const l = miens.find((m) => m.local), v = miens.find((m) => m.local && m.vision), ou = (r, x) => roles[r] === 'non' ? '' : roles[r] || (x ? x.cle : ''); return { conversation: roles.conversation, images: ou('images', v), recherche: ou('recherche', miens.find((m) => /embed/.test(m.cle))), nuit: ou('nuit', l), relecture: ou('relecture', l) }; };
  async function parler(a, canal) {
    arrete = false; const d = a.demande || {}, cle = d.modele && d.modele !== 'auto' ? d.modele : roles.conversation || (miens[0] || {}).cle, m = miens.find((x) => x.cle === cle);
    if (!miens.length) { canal.onmessage({ type: 'sans_modele', message: 'Aucun modèle n’est branché.' }); return; }
    if (o.refus && m && !m.local && !d.local_force) { canal.onmessage({ type: 'refus_local', raison: o.refus }); return; }
    const r = d.local_force ? miens.find((x) => x.local) || m : m || miens[0];
    canal.onmessage({ type: 'debut', moteur: r.source, modele: r.nom, raison: d.local_force ? 'tu l’as demandé en local' : 'question courte', cle: r.cle, local: r.local });
    const src = (o.sources || []).map((c, i) => ({ numero: i + 1, chemin: c, titre: c.split('/').pop().replace(/\.md$/, ''), section: '', passage: '', force: 1 - i * 0.2, directe: i < 2 }));
    if (src.length) canal.onmessage({ type: 'sources', sources: src, utilisees: [], fini: false });
    for (const e of o.orchestre_dit || []) { canal.onmessage(e); if (e.type === 'commande') { canal.onmessage({ type: 'fin', modele: r.nom, ms: 900, premier_mot_ms: 150, jetons: 20, vitesse: 42, sensible: false, claude_possible: false }); return; } }
    if (o.action) canal.onmessage({ type: 'action', nom: 'créer un dossier', etat: 'fait', message: 'Dossier créé.', annulable: 5 });
    for (const t of (o.reponse || 'Voici une réponse écrite mot par mot. <b>Texte brut</b>.').split(/(?<= )/)) { if (arrete) { canal.onmessage({ type: 'panne', message: 'Arrêté par STOP.' }); return; } canal.onmessage({ type: 'morceau', texte: t }); await pause(o.lenteur || 12); }
    if (src.length) canal.onmessage({ type: 'sources', sources: src, utilisees: src.map((s) => s.numero), fini: true });
    canal.onmessage({ type: 'fin', modele: r.nom, ms: 900, premier_mot_ms: 150, jetons: 20, vitesse: 42, sensible: false, claude_possible: false });
  }
  const rep = {
    modeles: () => ({ ollama: Object.assign({ installe: false, repond: false, version: null, presents: [] }, o.ollama), serveurs, miens, nuages, roles, roles_remplis: seuls(), regles, carte: o.carte || null, examen, occupe: false }),
    modeles_ordre: (a) => { note('modeles', a); const x = a.ordre; if (x.type === 'ajouter') { miens.push({ cle: x.cle, nom: x.cle.split(':').slice(1).join(':'), source: x.cle.split(':')[0] === 'srv' ? 'serveur' : x.cle.split(':')[0], local: /^(ollama|srv):/.test(x.cle), octets: 0, vision: false, present: true, tient: 'inconnu', reglages: { contexte: 8192, reflexion: 'auto', temperature: 0.7 }, essai: null }); } if (x.type === 'retirer') miens = miens.filter((m) => m.cle !== x.cle); if (x.type === 'role') roles[x.role] = x.cle; if (x.type === 'regles') regles = x.regles; if (x.type === 'regler') Object.assign(miens.find((m) => m.cle === x.cle).reglages, x.reglages); if (x.type === 'serveur_ajouter') serveurs.push({ id: 's' + (++prochain), nom: x.nom, adresse: x.adresse, repond: true, modeles: [] }); if (x.type === 'serveur_retirer') serveurs = serveurs.filter((s) => s.id !== x.id); if (x.type === 'examen_questions') examen.questions = x.questions; annonce('modeles'); },
    modele_telecharger: async (a) => { for (const p of [20, 60, 100]) { a.canal.onmessage({ recu: p, total: 100 }); await pause(30); } await rep.modeles_ordre({ ordre: { type: 'ajouter', cle: 'ollama:' + a.modele } }); },
    modele_tester: (a) => { const e = { t: Date.now(), ok: true, ms: 420, vitesse: 38, message: 'Il répond.' }; const m = miens.find((x) => x.cle === a.cle); if (m) m.essai = e; annonce('modeles'); return e; },
    modele_diagnostic: (a) => { note('modele_diagnostic', a); const m = miens.find((x) => x.cle === a.cle), lent = m.reglages.contexte > 8192 || m.reglages.reflexion !== 'non'; return { cle: a.cle, charge: 300, lecture: 120, reflexion: lent ? 90000 : 0, premier_mot: lent ? 91000 : 600, total: lent ? 148000 : 4200, vitesse: lent ? 14 : 52, carte: lent ? 60 : 100, contexte: lent ? 131072 : 16384, bon: !lent, causes: lent ? ['40 % du modèle déborde sur le processeur, bien plus lent.', 'Il réfléchit 90 s avant d\'écrire.'] : [], correction: lent ? { contexte: 0, reflexion: 'non', temperature: m.reglages.temperature } : null }; },
    prechauffer: () => { note('prechauffer', {}); },
    modeles_examiner: async (a) => { for (const c of a.cles) { a.canal.onmessage({ cle: c, fait: 1, total: 2 }); await pause(20); const r = { cle: c, t: Date.now(), reussies: 2, total: 2, vitesse: 40, premier_mot_ms: 200, ratees: [], reponses: [] }; examen.resultats = examen.resultats.filter((x) => x.cle !== c).concat([r]); a.canal.onmessage({ resultat: r }); } },
    briques: () => CATALOGUE.map(([id, nom, groupe, quoi, page]) => ({ id, nom, groupe, quoi, besoins: (o.besoins || {})[id] || [], active: actives.has(id), a_des_donnees: (o.avecDonnees || []).includes(id), page })),
    brique_regler: (a) => { note('brique_regler', a); if (a.active) actives.add(a.id); else actives.delete(a.id); annonce('briques'); }, brique_effacer: (a) => { note('brique_effacer', a); return { message: 'Ce sera effacé à la prochaine ouverture.' }; },
    connexions: () => connexions, connexion_tester: (a) => { note('connexion_tester', a); return { ok: true, message: 'Tout répond.' }; }, connexion_quitter: (a) => { note('connexion_quitter', a); Object.assign(connexions.find((c) => c.id === a.id), { etat: 'absent', secret: false, detail: '' }); annonce('connexions'); },
    connexion_regler: (a) => { ordres.push({ commande: 'connexion_regler', id: a.id, champs: Object.keys(a.champs || {}) }); Object.assign(connexions.find((c) => c.id === a.id), { etat: 'branche', secret: true }); annonce('connexions'); },
    automates: () => ({ liste: automates }), automates_ordre: (a) => { note('automates', a); const x = a.ordre; if (x.type === 'enregistrer') { const y = Object.assign({ journal: [], en_cours: false }, x.automate, { id: x.automate.id || ++prochain }); automates = automates.filter((z) => z.id !== y.id).concat([y]); } if (x.type === 'supprimer') automates = automates.filter((z) => z.id !== x.id); if (x.type === 'activer') automates.find((z) => z.id === x.id).active = x.active; annonce('automates'); },
    mcp_clients: () => clients, mcp_clients_ordre: (a) => { note('mcp_clients', { ordre: Object.assign({}, a.ordre, { secrets: undefined }) }); const x = a.ordre; if (x.type === 'enregistrer') { const y = Object.assign({ outils: [], etat: 'arrete', message: '', active: false }, x.serveur, { id: x.serveur.id || 'm' + ++prochain }); clients = clients.filter((c) => c.id !== y.id).concat([y]); } if (x.type === 'supprimer') clients = clients.filter((c) => c.id !== x.id); if (x.type === 'activer') Object.assign(clients.find((c) => c.id === x.id), { active: x.active, etat: x.active ? 'pret' : 'arrete' }); if (x.type === 'droit') clients.find((c) => c.id === x.id).outils.find((t) => t.nom === x.outil).droit = x.droit; annonce('mcp'); }, mcp_client_tester: () => ({ ok: true, message: 'Il répond.' }),
    systeme_exporter: () => 'C:\\Essai\\systeme.jarvis', systeme_lire: () => o.importation || null, systeme_importer: (a) => { note('systeme_importer', a); return { ajoutes: 1, message: 'Importé, tout est éteint.', interface: o.interface_importee || {} }; },
    ancien: () => o.ancien || { existe: false, taille: 0, depuis: null, reprise: false }, ancien_reprendre: (a) => note('ancien_reprendre', a),
    suivis: () => ({ liste: suivis }), suivis_ordre: (a) => { note('suivis', a); const x = a.ordre; if (x.type === 'enregistrer') { const y = Object.assign({ fait: false, cree: Date.now() }, x.suivi, { id: x.suivi.id || ++prochain }); suivis = suivis.filter((s) => s.id !== y.id).concat([y]); } if (x.type === 'fait') suivis.find((s) => s.id === x.id).fait = x.fait; if (x.type === 'supprimer') suivis = suivis.filter((s) => s.id !== x.id); annonce('suivis'); },
    entreprise: () => agents(), entreprise_geste: (a) => { note('entreprise_geste', a); const g = Object.assign({}, a.geste), e = agents(); g.type = g.type || g.quoi; const tache = (agent, quoi) => { const t = { id: ++prochain, agent, quoi, pourquoi: '', ou: '', comment: '', fin: '', apres: '', par: 'Orchestrateur', ordre: quoi, attend: null, etat: 'en_cours', resultat: '', prive: false, modele: '', ms: 0, gestes: [], cree: '', fini: null }; e.taches.push(t); annonce('entreprise'); return String(t.id); };
      if (g.type === 'orchestre') e.orchestre = g.reglages; if (g.type === 'aiguillage_oublier') e.aiguillages = e.aiguillages.filter((x) => x.phrase !== g.phrase); if (g.type === 'regler') e.agents = e.agents.map((x) => x.nom === g.agent.nom ? g.agent : x);
      if (g.type === 'embauche') { const c = e.embauches.find((x) => x.id === g.id), a = c && e.agents.find((x) => x.nom === c.nom); e.embauches = e.embauches.filter((x) => x !== c); if (g.oui && c.change) Object.assign(e.agents.find((x) => x.nom === c.nom), c.fiche ? { fiche: Object.assign({}, a.fiche, c.fiche) } : { role: c.role, consignes: c.consignes }); }
      if (g.type === 'lancer') e.taches.find((x) => x.id === g.id).etat = 'en_cours'; if (g.type === 'confier') { e.aiguillages.unshift({ phrase: g.phrase, agent: g.agent }); return tache(g.agent, g.phrase); }
      if (g.type === 'aiguiller') { const t = e.taches.find((x) => x.id === g.id); t.etat = 'arretee'; e.aiguillages.unshift({ phrase: t.ordre, agent: g.agent }); return g.agent === 'toi-même' ? '' : tache(g.agent, t.quoi); }
      if (g.type === 'enregistrer') e.agents = e.agents.filter((x) => x.nom !== g.agent.nom).concat([g.agent]); if (g.type === 'supprimer') e.agents = e.agents.filter((x) => x.nom !== g.nom); if (g.type === 'dupliquer') e.agents.push(Object.assign({}, e.agents.find((x) => x.nom === g.nom), { nom: g.nouveau })); if (g.type === 'couper') e.agents.find((x) => x.nom === g.nom).pause = g.pause; annonce('entreprise'); return ''; },
    agent_tester: (a) => parler({ demande: { messages: [{ kayd: true, texte: a.phrase }], modele: 'auto' } }, a.canal),
    demander: (a) => { window.__demandes.push(copie(a.demande)); return parler(a, a.canal); }, arreter: () => { arrete = true; annonce('stop', true); }, reprendre: () => { arrete = false; },
    annulables: () => faites, annuler: (a) => { note('annuler', a); const x = faites.find((f) => f.numero === a.numero); faites = faites.filter((f) => f !== x); return { etat: 'fait', message: x ? 'Annulé : ' + x.titre + '.' : 'Annulé.' }; },
    ia: async () => { const x = await invoquer('ia'); return { version: x.version, modele: x.modele, reglages: x.reglages, claude_installe: x.claude_installe, cle_payante: x.cle_payante, forfait: Object.assign({}, x.forfait, { coupe: !!o.coupe }) }; }, claude_rouvrir: () => { note('claude_rouvrir', {}); o.coupe = false; return null; },
    monde: async () => { const x = await invoquer('monde'); if (!x.veille.proposes) x.veille.proposes = [{ nom: 'Un site proposé', theme: x.veille.themes[0], adresse: 'https://exemple.fr/flux', actif: false, panne: '' }]; return x; },
    youtube: () => o.youtube || { lien: '', titre: '', videos: [], nouvelles: 0, lu: null, panne: '', programme: true }, youtube_lire: () => 0, youtube_marquer: (a) => { note('youtube_marquer', a); o.youtube.videos.find((v) => v.id === a.id).vue = a.vue; annonce('youtube'); }, youtube_video: (a) => { note('youtube_video', a); return { recus: 1, refus: [], conversations: 0 }; },
    chats: () => o.chats || { sources: [], imports: [], reglages: { surveiller: true, joindre: true }, dossier: 'C:\\Essai\\Telechargements', a_digerer: 0 }, chats_regler: (a) => { note('chats_regler', a); o.chats = Object.assign(rep.chats(), { reglages: a.reglages }); }, chats_importer: () => { note('chats_importer', {}); return null; },
    chats_chercher: (a) => { note('chats_chercher', a); return o.trouves || []; }, chat_lire: () => o.lu || [],
    documents_video: (a) => { note('documents_video', a); return { recus: 1, conversations: 0, refus: [] }; }, document_reessayer: (a) => note('document_reessayer', a), document_maintenant: (a) => note('document_maintenant', a), document_original: (a) => note('document_original', a), analyse_faire: (a) => { note('analyse_faire', a); return a.empreinte || 'note-1'; },
    public: () => o.public || { gemini: false, grok: { cle: false, actif: false, plafond: 5, depense: 0, au_plus: 0.6, possible: false, appels: [] }, reprise: null, attente: [], fiches: [], comparaison: null, en_cours: null },
    public_ordre: (a) => note('public_ordre', a), public_comparer: (a) => note('public_comparer', a),
    ouvrir_site: (a) => { note('ouvrir_site', a); return { etat: 'fait', message: 'Ouvert.' }; }, documents_choisir: () => null, relier_claude: (a) => { note('relier_claude', a); return { etat: 'fait', message: 'Branché.' }; },
    vie_importer: () => { note('vie_importer', {}); return { ajoutees: 3 }; },
    voix: async () => { const v = await invoquer('voix'); v.reglages.stop_voix = v.reglages.stop_voix !== false; v.reglages.touche_dictee = v.reglages.touche_dictee || 'Ctrl+Alt+D'; v.dictee = v.dictee || { active: false, touche: 'Ctrl+Alt+D', etat: '' }; return v; },
  };
  window.__TAURI__.core.invoke = async (n, a) => {
    a = a || {}; if (o.rate && o.rate[n]) throw o.rate[n];
    if (o.repond && n in o.repond) { note(n, a || {}); return copie(o.repond[n]); }
    if (rep[n]) { window.__appels.push(n); const r = await rep[n](a); return r === undefined ? null : copie(r); }
    try { return await invoquer(n, a); } catch (e) { if (/^Commande inconnue/.test(e)) (window.__inconnues = window.__inconnues || []).push(n); throw e; }
  };
};
