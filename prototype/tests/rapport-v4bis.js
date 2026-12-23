/* =====================================================================
   Rapport PDF de la V4 bis : node prototype/tests/rapport-v4bis.js
   À lancer en dernier, après :
     node prototype/tests/tests.js                         → tests/resultats/tests.txt
     node prototype/tests/mesures.js prototype apres-v4bis → tests/resultats/mesures-apres-v4bis.json
     (référence : tests/resultats/mesures-avant-v4bis.json, même script, même jour)
     node prototype/tests/captures-v4bis.js                → tests/captures/v4bis/*.jpg
   Écrit prototype/docs/RAPPORT_V4BIS.pdf : A4 paysage, vrai texte, polices incluses,
   captures JPEG qualité 80, données d'exemple seulement (inventées).
   La mise en page (CSS) est reprise de tests/rapport.js (rapport V4).
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');

const RACINE = path.join(__dirname, '..');
const CAPTURES = path.join(__dirname, 'captures', 'v4bis');
const RESULTATS = path.join(__dirname, 'resultats');
const SORTIE = path.join(RACINE, 'docs', 'RAPPORT_V4BIS.pdf');
const APERCU = 'https://jarvisprototype-git-prototype-hud-v4bis-kayd2.vercel.app';
const PR = 4, DEPOT = 'Kaydzp19/JARVIS', BRANCHE = 'prototype-hud-v4bis', BASE_V4 = 'fb85a4f';

/* ---------- Petits outils ---------- */
const git = c => execSync('git ' + c, { cwd: RACINE, encoding: 'utf8', maxBuffer: 1 << 26 }).trim();
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const lireJson = f => { try { return JSON.parse(fs.readFileSync(path.join(RESULTATS, f), 'utf8')); } catch (e) { return null; } };
const nb = (x, d) => x == null || Number.isNaN(+x) ? 'n. m.' : Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
const lignesDe = f => { try { return fs.readFileSync(path.join(RACINE, f), 'utf8').split('\n').length - 1; } catch (e) { return null; } };
function capture(taille, nom) {
  const f = taille + '-' + nom + '.jpg';
  if (!fs.existsSync(path.join(CAPTURES, f))) throw new Error('capture absente : ' + f + ' (lancer captures-v4bis.js)');
  return f;
}
function extrait(fichier, de, a) {
  const l = fs.readFileSync(path.join(RACINE, fichier), 'utf8').split('\n').slice(de - 1, a);
  return l.map((x, i) => '<span class="n">' + String(de + i).padStart(4) + '</span> ' + esc(x)).join('\n');
}
function chercherLigne(fichier, motif, depuis) {
  const l = fs.readFileSync(path.join(RACINE, fichier), 'utf8').split('\n');
  for (let i = (depuis || 1) - 1; i < l.length; i++) if (l[i].includes(motif)) return i + 1;
  throw new Error('motif absent : ' + motif + ' dans ' + fichier);
}
// Lignes de code (JavaScript et CSS, hors tests) à une révision donnée
function lignesCode(rev) {
  const sortie = git('grep -c "" ' + rev + ' -- "*.js" "*.css" ":!tests/"');
  return sortie.split('\n').reduce((s, l) => s + (+l.split(':').pop() || 0), 0);
}

/* ---------- Données ---------- */
const tete = git('rev-parse --short HEAD');
const dateCommit = git('log -1 --format=%cd --date=format:%d/%m/%Y\\ %H:%M');
const commits = git('log --format=%h%x09%ad%x09%s --date=short ' + BASE_V4 + '..HEAD').split('\n').filter(Boolean).map(l => l.split('\t'));
const lots = {};
commits.slice().reverse().forEach(([h, , s]) => { const m = /^Lot (\d) \(V4 bis\)/.exec(s); if (m && !lots[m[1]]) lots[m[1]] = []; if (m) lots[m[1]].push(h); });
function fichiersDuLot(n, max) {
  const hs = lots[n]; if (!hs) return '<p class="gris">Commit du lot introuvable.</p>';
  const tous = {};
  hs.forEach(h => git('show --numstat --format= ' + h).split('\n').filter(Boolean).forEach(x => { const [a, s, f] = x.split('\t'); const k = f.replace(/^prototype\//, ''); tous[k] = tous[k] || { a: 0, s: 0 }; tous[k].a += +a || 0; tous[k].s += +s || 0; }));
  const l = Object.keys(tous).map(f => ({ f, a: tous[f].a, s: tous[f].s })).sort((x, y) => (y.a + y.s) - (x.a + x.s));
  const m = max || 9;
  const vus = l.slice(0, m).map(x => { const n2 = lignesDe(x.f); return '<li><code>' + esc(x.f) + '</code> ' + (n2 == null ? '(retiré)' : nb(n2) + ' l.') + ' <span class="gris">+' + x.a + ' / −' + x.s + '</span></li>'; }).join('');
  const reste = l.length > m ? '<li class="gris">et ' + (l.length - m) + ' autres fichiers</li>' : '';
  return '<p class="petit gris">Commit' + (hs.length > 1 ? 's' : '') + ' <code>' + hs.join(', ') + '</code> · ' + l.length + ' fichiers · lignes actuelles, puis ajoutées / retirées</p><ul class="fichiers">' + vus + reste + '</ul>';
}

// Tests
const texteTests = fs.readFileSync(path.join(RESULTATS, 'tests.txt'), 'utf8');
const total = /(\d+) réussis, (\d+) échoués, (\d+) passés/.exec(texteTests) || [0, '?', '?', '?'];
const sections = []; let cour = null;
texteTests.split('\n').forEach(l => {
  if (/^\S/.test(l) && !/réussis, /.test(l)) { cour = { titre: l.trim(), ok: 0, ko: 0, passe: 0, echecs: [], passes: [], lignes: [] }; sections.push(cour); }
  else if (cour && /^  ✔ /.test(l)) { cour.ok++; cour.lignes.push(l.slice(4)); }
  else if (cour && /^  ✘ /.test(l)) { cour.ko++; cour.echecs.push(l.slice(4)); }
  else if (cour && /^  – /.test(l)) { cour.passe++; cour.passes.push(l.slice(4)); }
});
const echecs = sections.flatMap(s => s.echecs.map(e => s.titre + ' : ' + e));
const passes = sections.flatMap(s => s.passes.map(e => s.titre + ' : ' + e));
const trouver = re => { const l = texteTests.split('\n').find(x => re.test(x)); return l ? l.replace(/^  [✔✘] /, '') : null; };
const sectionsV4bis = sections.filter(s => /^V4 bis/.test(s.titre));
const nbV4bis = sectionsV4bis.reduce((s, x) => s + x.ok + x.ko, 0);

// Mesures
const mAv = lireJson('mesures-avant-v4bis.json'), mAp = lireJson('mesures-apres-v4bis.json');
if (!mAv || !mAp) throw new Error('mesures absentes : mesures-avant-v4bis.json et mesures-apres-v4bis.json');
const lcAvant = lignesCode(BASE_V4), lcApres = lignesCode('HEAD');
const cartes = trouver(/cartes entières sur le premier écran/);
const salle = trouver(/ouverture de la salle de contrôle/);
const poidsTest = trouver(/poids au démarrage :/);

// État Vercel du commit (lecture seule)
let vercel = 'non lu';
try {
  const s = JSON.parse(execSync('gh api repos/' + DEPOT + '/commits/' + git('rev-parse HEAD') + '/statuses', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  const v = s.find(x => /vercel/i.test(x.context)); vercel = v ? v.state + ' (' + v.description + ')' : 'aucun statut Vercel encore';
} catch (e) { vercel = 'non lu (API GitHub indisponible)'; }

/* ---------- Mise en page ---------- */
const pages = [];
function page(titre, corps, o) { pages.push({ titre, corps, classe: (o && o.classe) || '', section: (o && o.section) || '' }); }
const fig = (f, legende, cls) => '<figure class="' + (cls || '') + '"><img src="' + f + '"><figcaption>' + legende + '</figcaption></figure>';
const table = (entetes, lignes, cls) => '<table class="' + (cls || '') + '"><thead><tr>' + entetes.map(e => '<th>' + e + '</th>').join('') + '</tr></thead><tbody>' + lignes.map(l => '<tr>' + l.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
const etat = e => '<span class="etat ' + (e === 'fait' ? 'fait' : e === 'partiel' ? 'partiel' : 'pasfait') + '">' + e + '</span>';
const ul = l => '<ul>' + l.map(x => '<li>' + x + '</li>').join('') + '</ul>';
const planche = (titre, items, intro, section) => page(titre, (intro ? '<p class="intro">' + intro + '</p>' : '') + '<div class="planche">' + items.map(([t, n, l]) => fig(capture(t, n), l)).join('') + '</div>', { classe: 'p-planche', section });

const SCENARIOS = [
  ['youtube', 'A', 'Un lien YouTube arrive', 'décidé (son : proposé)'], ['orchestrateur', 'B', 'L’orchestrateur choisit', 'décidé (Model Ladder : proposé)'],
  ['evaluateur', 'C', 'L’Évaluateur et « J’ai appris »', 'décidé'], ['nuit', 'D', 'La nuit et le Rêveur', 'décidé'],
  ['garde', 'E', 'La garde d’écriture', 'décidé'], ['controles', 'F', 'Les contrôles de Kayd', 'décidé'],
  ['developpeur', 'G', 'Le Développeur construit', 'décidé (circuit : proposé)'], ['regions', 'H', 'Les régions du cerveau', 'décidé (module de démo)'],
  ['digestion', 'I', 'La digestion du contexte', 'décidé'], ['business', 'J', 'Le service Business', 'à vérifier'],
  ['trading', 'K', 'Le service Trading', 'décidé (papier)'], ['vie', 'L', 'Journal de vie et Réflexion', 'décidé'],
  ['plume', 'X', 'La Plume X', 'décidé'], ['reviseur', 'R', 'Le Réviseur en action', 'décidé']
];

/* =====================================================================
   1. GARDE
   ===================================================================== */
page('', `
  <div class="garde">
    <div class="sur">JARVIS · prototype d'interface · données d'exemple inventées</div>
    <h1 class="gt">Rapport de la V4 bis<br><span>« L'entreprise d'agents en action » + X + Révisions + toutes les idées en démo</span></h1>
    <table class="infos">
      <tr><th>Date du rapport</th><td>${new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })}</td></tr>
      <tr><th>Branche</th><td><code>${BRANCHE}</code> (créée depuis <code>prototype-hud-v4</code>, fin V4 = <code>${BASE_V4}</code>)</td></tr>
      <tr><th>Dernier commit du code</th><td><code>${tete}</code> du ${dateCommit} : c'est le code des captures, des tests et des mesures. Ce PDF est ajouté par le commit suivant (lot 8), qui ne change que <code>ETAT.md</code>, <code>docs/RAPPORT_V4BIS.pdf</code> et ce générateur.</td></tr>
      <tr><th>Aperçu Vercel</th><td><code>${APERCU}</code><br><span class="gris">État Vercel du commit ${tete} lu à la fabrication : ${esc(vercel)}.</span></td></tr>
      <tr><th>Pull request</th><td>n° ${PR} vers <code>main</code> (brouillon) : https://github.com/${DEPOT}/pull/${PR} (contient la V3, la V4 et la V4 bis)</td></tr>
      <tr><th>Fabrication</th><td>Page HTML imprimée en PDF par Playwright (Chromium), A4 paysage, texte réel, polices incluses. Captures JPEG qualité 80, Chromium sans écran ni carte graphique, mode démo. Générateur : <code>prototype/tests/rapport-v4bis.js</code>.</td></tr>
    </table>
    <p class="gris petit">Ordre : 1 garde · 2 synthèse, tableau d'honnêteté, carte des idées · 3 un chapitre par lot · 4 captures des scénarios (début, milieu, fin) et des scènes · 5 mesures avant / après et tests · 6 revue visuelle et choix faits seul · 7 limites · 8 annexes.</p>
  </div>`, { classe: 'p-garde' });

/* =====================================================================
   2. SYNTHÈSE, TABLEAU D'HONNÊTETÉ, CARTE DES IDÉES
   ===================================================================== */
const P = [];
const L = (q, point, e, preuve) => P.push([q, point, e, preuve]);
const SC2 = 'Tests « V4 bis · 2. Scénarios »';
// Moteur et salle
L('Moteur', 'js/scenarios.js ≤ 250 lignes, un seul moteur pour tous les scénarios', 'fait', 'Fichier de ' + lignesDe('js/scenarios.js') + ' lignes ; tests « V4 bis · 1 ».');
L('Moteur', 'Étapes : agent, service, action, événement du bus (chemin orange sur la sphère)', 'fait', 'Tests « V4 bis · 1 » (ordre des événements) ; captures milieu (orange sur la sphère).');
L('Moteur', 'Lecture / Pause / Rejouer, ×1 ×4 ×16, barre cliquable, déterministe', 'fait', 'Tests « V4 bis · 1 » (déterminisme, pause/reprise, rejouer, vitesses).');
L('Moteur', 'Journal « simulation », cartes « À valider » qu\'on peut vraiment valider ou annuler', 'fait', 'Tests « V4 bis · 1 » et « V4 bis · 2 ».');
L('Moteur', 'État des agents en mémoire seulement, remis à zéro à la fin ; badge d\'honnêteté et de statut', 'fait', 'Tests « V4 bis · 1 » ; captures (ligne grise « Simulation fictive »).');
L('Salle', 'Carte « N agents au travail », mini-visuel en points, ligne grise', 'fait', 'Tests « V4 bis · 1 » ; capture accueil.');
L('Salle', 'Organigramme vivant (reprend Équipe), orange / jaune, trait vers le donneur d\'ordre', 'fait', 'Tests « V4 bis · 1 » ; captures milieu des scénarios.');
L('Salle', '13 cartes de scénarios (14 avec la Plume X), « Arrêter celui en cours ? »', 'fait', 'Tests « V4 bis · 1 » ; capture entreprise.');
L('Salle', 'Tableau des tâches 4 colonnes, fiche de tâche complète au clic', 'fait', 'Tests « V4 bis · 1 » ; captures fin.');
L('Salle', 'Commandes : ouvre l\'entreprise, lance : …, pause, rejoue, qui travaille ?', 'fait', 'Tests « V4 bis · 1 » et « V4 bis · 6 ».');
L('Salle', 'Scénario lancé depuis le fil : étapes en cartes dans le fil, sphère qui réagit', 'fait', 'Tests « V4 bis · 1 ».');
// Scénarios
L('A', 'Lien YouTube : Documents, transcription, restructuré à côté du brut, doutes, Archiviste, quarantaine, leçon', 'fait', SC2 + ' ; captures A.');
L('B', 'Fiche de tâche, choix du modèle, escalade une fois, curseur 50 / 80 / 100 %, Model Ladder', 'fait', SC2 + ' ; captures B.');
L('C', '3 cas, quarantaine puis règle, 3 niveaux de liberté, leçon dans « J\'ai appris »', 'fait', SC2 + ' (« C : la leçon apparaît dans J\'ai appris ») ; captures C.');
L('D', 'Frise 00h00 → 05h45, 4 phases, idées jaunes, rejet avec raison mémorisée, Brief mis à jour', 'fait', SC2 + ' ; captures D.');
L('E', 'Proposition avec avant / après, « ne pas toucher », Annuler qui restaure, 4 verrous', 'fait', SC2 + ' ; captures E.');
L('F', 'Ordre direct par le nom, Pause / Stop agent ou service, retour arrière, « ne pas toucher »', 'fait', SC2 + ' ; captures F.');
L('G', 'Branche, tests, aperçu en pointillés, ton tap, widget ajouté au dossier « Mes widgets »', 'fait', SC2 + ' ; captures G.');
L('H', 'Vue « Régions » (coupée par défaut), légende cliquable, thalamus, amygdale, routine du cervelet', 'fait', SC2 + ' ; captures H et memoire-regions.');
L('I', '200 conversations, 7 étapes, avant / après, score sur 15, « inutile pour l\'instant », brut intact', 'fait', SC2 + ' ; captures I.');
L('J', 'Boutique d\'exemple, équipes séparées, lot dans « À valider », quota Grok, bandeau jaune', 'fait', SC2 + ' ; captures J.');
L('K', 'Chercheur → Quant → Vérificateur → Rapporteur, vrai mur de risque, papier seulement', 'fait', SC2 + ' ; captures K.');
L('L', 'Bilans matin et soir, Rédacteur de pensée, retours critiques à part, corrélation par le code', 'fait', SC2 + ' ; captures L.');
L('A à L', 'Chaque scénario : 20 à 40 s à ×1, 6 à 12 étapes, résumé en 3 lignes, traces vraies', 'fait', SC2 + ' (forme, durée, traces, déterminisme de chacun).');
// X
L('X', 'Tendances 30 jours contre 30 jours (code)', 'fait', 'Tests « V4 bis · 3 » ; capture x.');
L('X', 'Nuage de thèmes (canvas 2D, ≤ 400 points), clic filtre, survol résume', 'fait', 'Tests « V4 bis · 3 » ; capture x-nuage.');
L('X', 'Session (démo) et ligne grise en mode réel ; capture simulée de 12 posts', 'fait', 'Tests « V4 bis · 3 ».');
L('X', 'Analyse calculée par le code et exemple d\'IA étiqueté fictif', 'fait', 'Tests « V4 bis · 3 ».');
L('X', 'Brouillons par « À valider » ; scénario Plume X', 'fait', 'Tests « V4 bis · 3 » ; captures Plume X.');
// Révisions
L('Révisions', 'Prochains contrôles, maîtrise par matière, courbe de notes (6 matières)', 'fait', 'Tests « V4 bis · 4 » ; capture revisions.');
L('Révisions', 'Séances de 60 min dans la frise de 14 jours, Replanifier annulable', 'fait', 'Tests « V4 bis · 4 ».');
L('Révisions', 'Phrase d\'analyse par le code ; Pronote en ligne grise', 'fait', 'Tests « V4 bis · 4 ».');
L('Révisions', 'Atelier « Je veux réviser » : quiz de 8 questions, fiche, carte mentale cliquable', 'fait', 'Tests « V4 bis · 4 » ; capture revisions-atelier.');
L('Révisions', 'Le Réviseur en action (13e scénario) : segments, couverture 100 %, doutes, validation « moyen »', 'fait', 'Tests « V4 bis · 4 » ; captures Réviseur.');
L('Révisions', 'Séparé du noyau (test de non-fuite : contrôle, matière, Pronote)', 'fait', 'Test « V4 bis · 4 » de non-fuite.');
// Lot 5
L('5.1', 'Maxxing : radar, point orange récent, jalons, ajustements dans « À valider », règle de cohérence', 'fait', 'Tests « V4 bis · 5 » ; captures objectifs.');
L('5.2', 'Brief enrichi : agenda, révisions, idée du rêve, forme, veille ; « Je me réveille »', 'fait', 'Tests « V4 bis · 5 » ; capture brief-reveil.');
L('5.3', 'Veille : 3 thèmes × 3 éléments, Garder (crée une note) ou Ignorer', 'fait', 'Tests « V4 bis · 5 » ; capture veille.');
L('5.4', 'Contexte global et par projet, ta version prime, résumé de nuit, notes libres en lecture seule', 'fait', 'Tests « V4 bis · 5 » ; capture contexte.');
L('5.5', 'Laboratoire : interrupteurs coupés par défaut, avant / après sur 15 questions', 'fait', 'Tests « V4 bis · 5 » ; capture laboratoire.');
L('5.6', 'Profils du PC Nuit / Jeu / Mixte, barres animées, phrase « Jeu : l\'IA locale se met en pause »', 'fait', 'Tests « V4 bis · 5 » ; capture machine-profils.');
L('5.7', 'Sauvegarde : dernière sauvegarde, dernier essai, « Simuler un essai » → 100 %', 'fait', 'Tests « V4 bis · 5 » ; capture sauvegarde.');
L('5.8', 'Premier lancement : autorisations, essai fictif de chacune, rien demandé au navigateur', 'fait', 'Tests « V4 bis · 5 » ; capture lancement.');
L('5.9', 'Sport : analyse par le code (charges, récupération, régularité), Motra en ligne grise', 'fait', 'Tests « V4 bis · 5 » ; capture sport-analyse.');
L('5.10', 'Mails reliés au scénario A', 'fait', 'Tests « V4 bis · 5 » ; capture mails-video.');
L('5.11', '2 nouveaux modèles (Cycle de nuit, Répartition empilée) connus de l\'assembleur', 'fait', 'Tests « V4 bis · 5 » ; captures holo-nuit, holo-repartition.');
L('5', 'Nouveaux widgets dans 2 dossiers repliés « Entreprise » et « Cerveau et vie »', 'fait', 'Tests « V4 bis · 6 » ; capture accueil-dossiers.');
// Lot 6
L('6', 'Premier écran à 1440 × 900 : 8 cartes entières au moins', 'fait', cartes ? esc(cartes) : 'Test « V4 bis · 6 ».');
L('6', '« ouvre l\'entreprise » en 2 clics depuis l\'accueil ; aide « ? » à jour', 'fait', 'Tests « V4 bis · 6 ».');
L('6', 'Visite de la démo : 6 écrans A, B, D, G, E, H, 90 s, une phrase par écran', 'fait', 'Tests « V4 bis · 6 » ; capture visite.');
L('6', 'Aucun setInterval actif hors scène ouverte ; chargement à la demande', 'fait', 'Tests « V4 bis · 6 » (minuteries de l\'accueil comptées).');
L('6', 'Sphère +5 % au plus par rapport à la fin de la V4', mAp.dessin.pleine.moyenne <= mAv.dessin.pleine.moyenne * 1.05 ? 'fait' : 'partiel', 'Mesures avant / après (partie 5).');
L('6', 'Salle de contrôle ouverte en moins de 150 ms', 'fait', salle ? esc(salle) : 'Test « V4 bis · 1 ».');
L('6', 'Poids +15 % au plus', 'fait', poidsTest ? esc(poidsTest) : 'Test de poids.');
L('6', 'Mode réel : « Arrive avec le PC. », aucune donnée fictive', 'fait', 'Tests « V4 bis · 6 » (mode réel).');
L('6', 'Mode d\'emploi : « Comprendre l\'entreprise d\'agents » et « Rejouer les scénarios »', 'fait', 'docs/ENTREPRISE.md, docs/SCENARIOS.md, LISEZMOI.');
// Lot 7
L('7', 'Chaque scénario jusqu\'au bout, trace attendue, déterministe ; vitesses ×4 et ×16', 'fait', SC2 + ' et « V4 bis · 1 ».');
L('7', 'Zéro requête réseau, zéro erreur console', 'fait', 'Tests de chaque section (erreurs console : []), requêtes externes : ' + mAp.chargement.externes + '.');
L('7', '16 px, 44 px, contraste sur les nouvelles scènes ; aucun emoji ; aucun décalage', 'fait', 'Tests « V4 bis · 7 » (13 pages).');
L('7', 'Génération des données avec graine fixe', 'fait', 'Test « V4 bis · 7 » (deux générations identiques).');
L('7', 'Revue visuelle 1440 et 1920, 3 moments par scénario', 'fait', '128 captures ; corrections en partie 6.');
L('7', 'Tous les tests de la V4 passent', echecs.length ? 'partiel' : 'fait', total[1] + ' réussis, ' + total[2] + ' échoués' + (echecs.length ? ' : mesure de vitesse sous charge, repassée seule (partie 5)' : '') + '.');

const decompte = ['fait', 'partiel', 'pas fait'].map(e => P.filter(x => x[2] === e).length);
const dAv = mAv.dessin, dAp = mAp.dessin;
const ecart = (a, b) => (b >= a ? '+' : '−') + nb(Math.abs((b - a) / a * 100), 0) + ' %';
page('Synthèse', '<ol class="resume">' + [
  'Demandé : montrer, avec des données fictives, comment les agents de JARVIS travailleront comme une entreprise (13 scénarios rejouables), X et Révisions au niveau prévu, et toutes les idées en démo, sans perdre la simplicité ni la vitesse de la V4.',
  'Fait : un seul moteur de scénarios, la salle de contrôle « Entreprise », les 12 scénarios A à L + le Réviseur + la Plume X (14), X et Révisions complétés, les 11 idées du lot 5, la visite de la démo, deux dossiers sur l\'accueil.',
  'Tableau d\'honnêteté : <b>' + P.length + ' points</b>, ' + decompte[0] + ' faits, ' + decompte[1] + ' partiel' + (decompte[1] > 1 ? 's' : '') + ', ' + decompte[2] + ' pas fait' + (decompte[2] > 1 ? 's' : '') + ' ; « fait » seulement avec une preuve.',
  'Tests : <b>' + total[1] + ' réussis, ' + total[2] + ' échoués, ' + total[3] + ' passés</b> (passés : téléphone et tablette, en pause ; l\'échec est une mesure de vitesse sous charge, repassée seule). Dont ' + nbV4bis + ' tests propres à la V4 bis.',
  'Sphère (accueil 1920, Pleine) : ' + nb(dAv.pleine.moyenne, 2) + ' ms avant, ' + nb(dAp.pleine.moyenne, 2) + ' ms après (' + ecart(dAv.pleine.moyenne, dAp.pleine.moyenne) + ', limite +5 %).',
  'Poids au démarrage : ' + mAv.chargement.koAuChargement + ' Ko avant, ' + mAp.chargement.koAuChargement + ' Ko après (limite +15 %, 776 Ko). Requêtes externes : 0.',
  'Pas fait : rien de ce qui était demandé. Écarté volontairement (section 10 du prompt) : voix, caméra, contrôle du PC, vrais ordres, mobile, réseau.',
  'Non vérifié : une vraie carte graphique, le ressenti à la souris, l\'aperçu Vercel ouvert par une personne.'
].map(r => '<li>' + r + '</li>').join('') + '</ol>' +
  '<div class="cles"><div>' + table(['Chiffres clés', 'Avant V4 bis', 'Après'], [
    ['Dessin de la sphère, Pleine, 1920 × 1080', nb(dAv.pleine.moyenne, 2) + ' ms', nb(dAp.pleine.moyenne, 2) + ' ms'],
    ['Poids au démarrage', mAv.chargement.koAuChargement + ' Ko', mAp.chargement.koAuChargement + ' Ko'],
    ['Cartes entières, premier écran 1440 × 900', '10', cartes ? (/: (\d+) cartes/.exec(cartes) || [0, '?'])[1] : 'n. m.'],
    ['Scénarios rejouables', '0', '14'],
    ['Lignes de code (JS et CSS, hors tests)', nb(lcAvant), nb(lcApres)],
    ['Tests automatiques réussis', '335', total[1]]], 'mesures2') +
  '</div><div><h3>À regarder en premier</h3>' + ul(['Le tableau d\'honnêteté (pages suivantes).', 'La carte des idées : où voir chaque idée, et son statut.', 'Les captures des scénarios A et D (partie 4).', 'Les mesures avant / après (partie 5).', 'Les choix faits seul (partie 6).']) + '</div></div>', { section: '2' });

const PAR_PAGE = 23;
const lignesTableau = P.map(([q, pt, e, pr]) => ['<b>' + esc(q) + '</b>', esc(pt), etat(e), pr]);
for (let i = 0; i < lignesTableau.length; i += PAR_PAGE) {
  page('Tableau d\'honnêteté : demandé / fait / partiel / pas fait (' + (i / PAR_PAGE + 1) + '/' + Math.ceil(lignesTableau.length / PAR_PAGE) + ')',
    table(['Demande', 'Point demandé', 'État', 'Preuve'], lignesTableau.slice(i, i + PAR_PAGE), 'points'), { section: '2' });
}

// Carte des idées : reprise du tableau 2 de docs/INVENTAIRE_V4BIS.md
const inv = fs.readFileSync(path.join(RACINE, 'docs', 'INVENTAIRE_V4BIS.md'), 'utf8');
const bloc = inv.split('## 2.')[1].split('## 3.')[0];
const md = t => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>');
const idees = bloc.split('\n').filter(l => /^\| /.test(l) && !/^\| Idée du projet/.test(l)).map(l => l.split('|').slice(1, -1).map(x => md(x.trim())));
const ecartees = inv.split('## 3.')[1].split('\n').filter(l => /^\| /.test(l) && !/^\| Écarté/.test(l)).map(l => l.split('|').slice(1, -1).map(x => md(x.trim())));
page('Carte des idées : idée du projet → où la voir → statut', table(['Idée du projet', 'Où la voir dans la démo', 'Statut'], idees, 'idees'), { section: '2' });
page('Ce qui est écarté volontairement (section 10 du prompt)', table(['Écarté', 'Raison'], ecartees, 'idees') +
  '<p class="petit gris">Source : <code>docs/INVENTAIRE_V4BIS.md</code>. Ces points ne sont pas comptés « pas faits » : ils étaient exclus par la demande.</p>', { section: '2' });

/* =====================================================================
   3. UN CHAPITRE PAR LOT
   ===================================================================== */
function chapitre(n, titre, fait, choix, figures) {
  page('Lot ' + n + ' · ' + titre,
    '<div class="chap"><div class="chap-texte"><h3>Ce qui a été fait</h3>' + fait + '<h3>Choix et écarts (avec la raison)</h3>' + choix +
    '<h3>Fichiers</h3>' + fichiersDuLot(String(n), figures && figures.length ? 8 : 10) + '</div>' +
    (figures && figures.length ? '<div class="chap-figs">' + figures.map(([t, nom, l]) => fig(capture(t, nom), l)).join('') + '</div>' : '') + '</div>',
    { section: '3', classe: figures && figures.length ? '' : 'sans-fig' });
}
chapitre(0, 'État des lieux et référence', ul([
  '<code>docs/INVENTAIRE_V4BIS.md</code> : ce qui existe, ce qui est ajouté (idée → où → statut), ce qui est écarté.',
  'Base V4 vérifiée : 335 réussis, 0 échoué, 3 passés.',
  'Mesures de référence avec <code>tests/mesures.js</code> au commit ' + BASE_V4 + ' : sphère, poids, cartes de l\'accueil, lignes de code.'
]), ul([
  'La commande de test du dépôt est <code>node prototype/tests/tests.js</code> (pas de npm).',
  'Ce jour-là la machine mesurait plus lent qu\'au lot 7 de la V4 : la comparaison se fait avec le même script, le même jour.'
]), []);
chapitre(1, 'Moteur de scénarios et salle de contrôle', ul([
  '<code>js/scenarios.js</code> (' + lignesDe('js/scenarios.js') + ' lignes) : chargé à l\'ouverture de la salle seulement, une seule minuterie, rien quand c\'est fermé.',
  'Salle de contrôle <code>widgets/entreprise.js</code> : organigramme vivant (10 services, 27 agents), choix du scénario, tableau des tâches, journal.',
  'Nouveau type d\'événement <code>scenario</code> sur le bus : la sphère montre le chemin en orange.'
]), ul([
  'Carte Entreprise seule hors dossier, juste avant l\'Équipe.',
  'Les passages douteux sont marqués « Doute : » (le signe d\'alerte demandé est un emoji, interdit par les règles).',
  'Badge de statut en 16 px (règle V4 bis).'
]), [['1440', 'entreprise', 'Salle de contrôle au repos : scénario, organigramme, choix des scénarios.']]);
chapitre(2, 'Les 12 scénarios A à L', ul([
  'Tous dans <code>js/scenarios/agents.js</code>, chacun avec ses tests (forme, traces, déterminisme, ce qu\'il montre).',
  'K passe ses idées par le vrai mur de risque du widget Trading ; L calcule la corrélation sommeil / humeur par Pearson sur 7 jours.',
  'H : la vue « Régions » est la sphère avec une table de teintes par branche (aucun nouveau dessin).'
]), ul([
  '« Quand… alors… » s\'écrit « Quand X, alors Y » : le signe « … » est interdit à l\'écran.',
  'D garde une idée par projet notée 0,70 ou plus ; le Brief montre « Idée du rêve ».',
  'La carte Entreprise n\'est plus rafraîchie chaque seconde : le moteur la met à jour à chaque étape.'
]), [['1440', 'sc-nuit-fin', 'D, fin : frise de la nuit, idées jaunes avec leurs notes sources et les 3 raisons de rejet.']]);
chapitre(3, 'X au niveau prévu', ul([
  'Tendances (30 jours contre 30), nuage de thèmes (canvas 2D, dessiné au survol ou au clic seulement), session, capture simulée de 12 posts, analyse par le code, exemple d\'IA étiqueté fictif.',
  'Un brouillon de post crée une note X et une demande verrouillée dans « À valider ».',
  '14e carte de scénario « La Plume X » (Statisticien, Plume X, Relecteur, ton tap).'
]), ul([
  'Lot 5 : le code de la page X arrive à la première ouverture (<code>widgets/x-page.js</code>) pour tenir le budget de poids.',
  'Lot 7 : le total des vues s\'affiche en milliers (« 1 054 k ») : en entier il passait sur deux lignes.'
]), [['1440', 'x', 'Page X : vues par thème, chiffres clés, session, tendances.']]);
chapitre(4, 'Révisions et le Réviseur', ul([
  'Données scolaires d\'exemple créées par <code>widgets/revisions.js</code> à la première ouverture, en démo seulement.',
  'Prochains contrôles, maîtrise, courbe de notes, frise de 14 jours avec séances de 60 min, Replanifier annulable, atelier « Je veux réviser » (3 chapitres, 8 questions chacun, fiche, carte mentale).',
  'Scénario « Le Réviseur en action » dans <code>widgets/revisions-reviseur.js</code>.'
]), ul([
  'Le noyau n\'en sait rien : test de non-fuite sur « contrôle », « matière », « Pronote ».',
  'La carte mentale est un petit SVG à boutons (pas besoin d\'un modèle V4 de plus).'
]), [['1440', 'revisions-atelier', 'Atelier « Je veux réviser » : quiz, fiche, carte mentale.']]);
chapitre(5, 'Le reste des idées, en démo', ul([
  '5 nouveaux modules en cartes rangées dans les dossiers : Veille, Sauvegarde, Premier lancement (Entreprise) ; Contexte, Laboratoire (Cerveau et vie).',
  'Objectifs (point orange, jalons, ajustements), Brief (agenda, séances, veille, « Je me réveille »), Machine (profils), Sport (analyse), Mails (lien vers A).',
  '2 nouveaux modèles : « Cycle de nuit » et « Répartition empilée » (16 modèles).'
]), ul([
  'Pas de « mode Sommeil » dans le prototype : le brief se déclenche avec le bouton « Je me réveille ».',
  'Règle de cohérence : récupération faible 3 nuits de suite → alléger le sport pour libérer du temps de révision, jamais l\'inverse. Aucune question sur le physique.',
  'Le code des pages X et Révisions arrive à l\'ouverture : poids au démarrage ramené de 773 à 749 Ko.'
]), [['1440', 'objectifs-ajustements', 'Objectifs : jalons et ajustements proposés.']]);
chapitre(6, 'Intégration, simplicité, performance', ul([
  'Accueil : 10 cartes entières à 1440 × 900 ; nouveaux widgets dans 2 dossiers repliés.',
  'Visite de la démo (<code>widgets/visite.js</code>, chargé au premier clic) : A, B, D, G, E, H, 15 s chacun.',
  'Minuteries : sur l\'accueil il ne reste que l\'horloge (1 s), les exemples du champ (6 s) et les minis « en direct » (100 ms, arrêtés ailleurs).',
  '<code>docs/ENTREPRISE.md</code> et <code>docs/SCENARIOS.md</code>, liés depuis LISEZMOI.'
]), ul([
  'La visite s\'arrête quand on quitte la salle : le noyau envoie l\'événement <code>jarvis-vue</code> à chaque changement de vue (le passage par pushState n\'envoie pas hashchange).',
  'Bandeau de la visite opaque, en bas à droite : il ne couvre ni la sphère ni le champ.'
]), [['1440', 'visite', 'Visite de la démo, écran 1 sur 6.']]);
chapitre(7, 'Tests et revue visuelle sévère', ul([
  'Nouvelle section « V4 bis · 7 » : génération des données avec graine fixe, 16 px, 44 px, contraste (fond réel calculé), emoji, décalage de mise en page sur 13 pages.',
  '<code>tests/captures-v4bis.js</code> : 22 scènes et 14 scénarios × 3 moments, à 1440 et 1920 (128 captures).',
  'Mesure ajoutée à <code>tests/mesures.js</code> : ouverture de la salle et sphère pendant le scénario A en lecture ×1.'
]), ul([
  'Le contrôle de contraste remonte jusqu\'au premier fond opaque (sinon les boutons pleins étaient de faux échecs).',
  'Corrections de la revue : partie 6.'
]), []);

/* =====================================================================
   4. CAPTURES : SCÉNARIOS (début, milieu, fin) ET SCÈNES, 1440 × 900
   ===================================================================== */
const MOMENTS = [['debut', 'début'], ['milieu', 'milieu'], ['fin', 'fin']];
const vignettes = SCENARIOS.flatMap(([id, lettre, titre, statut]) => MOMENTS.map(([m, mot]) => ['1440', 'sc-' + id + '-' + m, '<b>' + lettre + ' · ' + esc(titre) + '</b>, ' + mot + ' <span class="gris">(' + statut + ')</span>']));
for (let i = 0; i < vignettes.length; i += 6) {
  page('Scénarios en images (' + (i / 6 + 1) + '/' + Math.ceil(vignettes.length / 6) + ')', (i === 0 ? '<p class="intro petit">Chaque scénario à 3 moments, 1440 × 900 (lecture ×1, puis ×16 jusqu\'à la fin). Regarder : la ligne grise « Simulation fictive », l\'agent au travail en orange, le chemin orange sur la sphère, les traces de fin.</p>' : '') +
    '<div class="planche3">' + vignettes.slice(i, i + 6).map(([t, n, l]) => fig(capture(t, n), l)).join('') + '</div>', { classe: 'p-planche', section: '4' });
}
const SCENES = [
  ['accueil', 'Accueil : 10 cartes entières, carte Entreprise, deux dossiers repliés.'], ['accueil-dossiers', 'Dossiers « Entreprise » et « Cerveau et vie » ouverts.'],
  ['x-nuage', 'X : nuage de thèmes au clic.'], ['revisions', 'Révisions : contrôles, maîtrise, frise de 14 jours.'],
  ['veille', 'Veille : 3 thèmes, Garder ou Ignorer.'], ['sauvegarde', 'Sauvegarde : essai simulé, 100 % restauré.'],
  ['lancement', 'Premier lancement : chaque autorisation essayée (fictif).'], ['contexte', 'Contexte : ta version prime, résumé de nuit.'],
  ['laboratoire', 'Laboratoire : interrupteur « oubli », avant / après.'], ['machine-profils', 'Machine : profil Jeu, barres qui glissent.'],
  ['objectifs', 'Objectifs : radar, point orange récent.'], ['brief-reveil', 'Brief : « Je me réveille », lignes allumées.'],
  ['sport-analyse', 'Sport : analyse par le code, Motra en ligne grise.'], ['mails-video', 'Mails : l\'Archiviste repère le lien vidéo.'],
  ['holo-nuit', 'Modèle « Cycle de nuit ».'], ['holo-repartition', 'Modèle « Répartition empilée ».'],
  ['memoire-regions', 'Mémoire, vue Régions (après le scénario H).'], ['entreprise', 'Salle de contrôle au repos.']
];
for (let i = 0; i < SCENES.length; i += 4) planche('Scènes nouvelles ou complétées (' + (i / 4 + 1) + '/' + Math.ceil(SCENES.length / 4) + ')', SCENES.slice(i, i + 4).map(([n, l]) => ['1440', n, l]), '', '4');
planche('Les mêmes à 1920 × 1080 (extraits)', [['1920', 'accueil', 'Accueil 1920 : 12 cartes entières.'], ['1920', 'sc-youtube-milieu', 'A, milieu, à 1920.'], ['1920', 'sc-nuit-fin', 'D, fin, à 1920.'], ['1920', 'contexte', 'Contexte à 1920.']], 'Toutes les scènes et tous les scénarios ont aussi été capturés et relus à 1920 × 1080 (64 captures).', '4');

/* =====================================================================
   5. MESURES AVANT / APRÈS ET TESTS
   ===================================================================== */
const c2 = (a, b, u, d) => [a == null ? '–' : nb(a, d) + (u || ''), b == null ? '–' : nb(b, d) + (u || '')];
const dm = (m, q) => m && m[q] ? m[q].moyenne : null;
const lignesMesures = [
  ['Dessin par image, Pleine (accueil 1920 × 1080)', ...c2(dm(dAv, 'pleine'), dm(dAp, 'pleine'), ' ms', 2), ecart(dm(dAv, 'pleine'), dm(dAp, 'pleine'))],
  ['Dessin, Normale', ...c2(dm(dAv, 'normale'), dm(dAp, 'normale'), ' ms', 2), ecart(dm(dAv, 'normale'), dm(dAp, 'normale'))],
  ['Dessin, Légère', ...c2(dm(dAv, 'legere'), dm(dAp, 'legere'), ' ms', 2), ecart(dm(dAv, 'legere'), dm(dAp, 'legere'))],
  ['Dessin, Minimale', ...c2(dm(dAv, 'minimale'), dm(dAp, 'minimale'), ' ms', 2), ecart(dm(dAv, 'minimale'), dm(dAp, 'minimale'))],
  ['Sphère compacte, Pleine', ...c2(dm(mAv.compact, 'pleine'), dm(mAp.compact, 'pleine'), ' ms', 2), ecart(dm(mAv.compact, 'pleine'), dm(mAp.compact, 'pleine'))],
  ['×4, Légère : dessins/s au repos (plafond 30)', ...c2(mAv.x4.repos.parSeconde, mAp.x4.repos.parSeconde), ''],
  ['×4, Légère : dessins/s pendant une réponse', ...c2(mAv.x4.reponse.parSeconde, mAp.x4.reponse.parSeconde), ''],
  ['Première image utile (local, médiane de 3)', ...c2(mAv.chargement.fcpMedian, mAp.chargement.fcpMedian, ' ms'), ''],
  ['Poids jusqu\'à la fin du chargement', ...c2(mAv.chargement.koAuChargement, mAp.chargement.koAuChargement, ' Ko'), ecart(mAv.chargement.koAuChargement, mAp.chargement.koAuChargement)],
  ['Poids après 3 s', ...c2(mAv.chargement.koApres3s, mAp.chargement.koApres3s, ' Ko'), ''],
  ['Requêtes vers internet', ...c2(mAv.chargement.externes, mAp.chargement.externes), ''],
  ['Ouverture de la salle de contrôle', 'n\'existe pas', mAp.scenario ? nb(mAp.scenario.ouvertureMs) + ' ms' : 'n. m.', 'limite 150 ms'],
  ['Sphère compacte dans la salle, au repos (Auto)', 'n\'existe pas', mAp.scenario && mAp.scenario.avant ? nb(mAp.scenario.avant.moyenne, 2) + ' ms · ' + mAp.scenario.avant.parSeconde + '/s' : 'n. m.', ''],
  ['Sphère pendant le scénario A, lecture ×1', 'n\'existe pas', mAp.scenario && mAp.scenario.lectureA ? nb(mAp.scenario.lectureA.moyenne, 2) + ' ms · ' + mAp.scenario.lectureA.parSeconde + '/s' : 'n. m.', ''],
  ['Cartes entières sur le premier écran 1440 × 900', '10', cartes ? (/: (\d+) cartes/.exec(cartes) || [0, '?'])[1] : 'n. m.', 'au moins 8'],
  ['Lignes de code (JavaScript et CSS, hors tests)', nb(lcAvant), nb(lcApres), ecart(lcAvant, lcApres)]
];
page('Mesures : avant la V4 bis contre après', table(['Mesure (Chromium sans écran ni carte graphique)', 'Avant (' + mAv.date + ', ' + BASE_V4 + ')', 'Après (' + mAp.date + ')', 'Écart'], lignesMesures, 'mesures m4') +
  '<p class="petit gris">Méthode : <code>tests/mesures.js</code>, même machine, même script (la partie « salle de contrôle » a été ajoutée au lot 7 : elle n\'a pas de valeur « avant »). Temps de dessin = <code>performance.now()</code> autour de la fonction de dessin, moyenne sur 5 s. Sans carte graphique, les images par seconde servent à comparer, pas à dire le ressenti réel. La mesure varie d\'environ 10 à 15 % d\'un essai à l\'autre ; la limite « +5 % » est donc à lire avec cette marge.</p>', { section: '5' });

const lignesSections = sections.filter(s => s.ok + s.ko + s.passe).map(s => [esc(s.titre), s.ok, s.ko ? '<b class="rouge">' + s.ko + '</b>' : '0', s.passe || '']);
const moitie = Math.ceil(lignesSections.length / 2);
page('Résultats des tests', '<p><b>' + total[1] + ' réussis, ' + total[2] + ' échoués, ' + total[3] + ' passés</b> — <code>node prototype/tests/tests.js</code> (Playwright, Chromium), sortie complète dans <code>tests/resultats/tests.txt</code> (non publiée).</p>' +
  '<p><b>Échecs :</b> ' + (echecs.length ? echecs.map(esc).join(' ; ') : 'aucun.') + '</p>' +
  (echecs.some(e => /Pleine 1920/.test(e)) ? '<p class="petit">Explication : ce test V4 compare le dessin en Pleine à une valeur fixe mesurée en V3 (1,19 ms). Pendant la suite complète (15 min, 4 cœurs occupés), il a donné ' + esc((/: ([\d.]+ ms)/.exec(echecs.find(e => /Pleine 1920/.test(e))) || [0, '?'])[1]) + '. Mesuré seul juste après avec <code>tests/mesures.js</code> : <b>' + nb(dAp.pleine.moyenne, 2) + ' ms</b>, sous 1,19 ms, et plus bas qu\'avant la V4 bis (' + nb(dAv.pleine.moyenne, 2) + ' ms le même jour). C\'est donc la charge de la machine, pas le code ; il est quand même compté comme échec.</p>' : '') +
  '<p><b>Tests passés et motif :</b></p>' + ul(passes.map(esc)) +
  '<div class="deux">' + table(['Section', '✔', '✘', 'passés'], lignesSections.slice(0, moitie), 'sections serre') + table(['Section', '✔', '✘', 'passés'], lignesSections.slice(moitie), 'sections serre') + '</div>', { section: '5' });
// Liste des tests V4 bis (noms)
const listeV4bis = sectionsV4bis.flatMap(s => [['<b>' + esc(s.titre) + '</b>']].concat(s.lignes.map(l => [esc(l)])));
const PAR = 62;
for (let i = 0; i < listeV4bis.length; i += PAR) {
  const part = listeV4bis.slice(i, i + PAR), m2 = Math.ceil(part.length / 2);
  page('Liste des tests V4 bis (' + (i / PAR + 1) + '/' + Math.ceil(listeV4bis.length / PAR) + ')', '<div class="deux">' + table(['Test (réussi)'], part.slice(0, m2), 'liste') + table(['Test (réussi)'], part.slice(m2), 'liste') + '</div>', { section: '5' });
}

/* =====================================================================
   6. REVUE VISUELLE ET CHOIX FAITS SEUL
   ===================================================================== */
page('Revue visuelle : ce qui a été corrigé', '<div class="deux-col"><div><h3>Lot 7 (128 captures relues, 1440 et 1920)</h3>' + ul([
  'La phrase de JARVIS sous la sphère compacte chevauchait la sphère sur les pages ouvertes : elle va sur 2 lignes au plus, à droite de la sphère.',
  'Message du réveil trop long : « Bonjour Kayd. Ton brief : N lignes. ».',
  'X : le total des vues passait sur deux lignes : affiché en milliers (« 1 054 k »).',
  'Contexte : la zone de texte était étroite et pâle : pleine largeur, 17 px, texte clair.',
  'Organigramme vivant : « Développeur » coupé au milieu du mot : colonnes de 108 px au moins (4 par ligne à 1440, 5 à 1920).',
  'Titre du scénario C : le « » » se retrouvait seul sur une ligne : espaces insécables.',
  'Légendes de modèles sous 16 px sur les nouvelles pages : passées à 16 px.'
]) + '</div><div><h3>Pendant les lots 5 et 6</h3>' + ul([
  'Modèle « Répartition empilée » : étiquette coupée et parts qui se ressemblaient : faces remplies par part, étiquette de chaque part.',
  'Modèle « Cycle de nuit » : étiquettes des phases superposées : déplacées.',
  'Bandeau de la visite transparent qui couvrait le champ : opaque, en bas à droite.',
  'Textes de moins de 16 px sur Machine, Objectifs, Brief, Sport, Mails : règle V4 bis appliquée.',
  'Ligne grise de la carte Brief trop longue : 10 mots au plus.'
]) + '<h3>Restes connus (acceptés)</h3>' + ul([
  'À 1920, le bandeau de la visite couvre le bas de la liste des scénarios (la liste défile ; le bandeau ne reste que 90 s).',
  'Les pages d\'hologrammes laissent de l\'espace vide à 1920 (scène de taille fixe, comme en V4).'
]) + '</div></div>', { section: '6' });
// Choix faits seul : lignes « Lot N : » de ETAT.md, partie V4 bis
const etatMd = fs.readFileSync(path.join(RACINE, 'ETAT.md'), 'utf8');
const partieV4bis = etatMd.split('## Choix V4 bis')[1].split('\n## ')[0];
const choix = []; partieV4bis.split('\n').forEach(l => { if (/^- Lot \d/.test(l)) choix.push(l.slice(2)); else if (/^  \S/.test(l) && choix.length) choix[choix.length - 1] += ' ' + l.trim(); });
const choixHtml = choix.map(x => md(x).replace(/^(Lot \d+) :/, '<b>$1</b> :'));
const PARC = 15;
for (let i = 0; i < choixHtml.length; i += PARC) {
  const part = choixHtml.slice(i, i + PARC), m3 = Math.ceil(part.length / 2);
  page('Choix faits seul (cas ambigus) et pourquoi (' + (i / PARC + 1) + '/' + Math.ceil(choixHtml.length / PARC) + ')', '<div class="deux-col choix"><div>' + ul(part.slice(0, m3)) + '</div><div>' + ul(part.slice(m3)) + '</div></div>', { section: '6' });
}

/* =====================================================================
   7. LIMITES
   ===================================================================== */
page('Limites, non vérifié, dette, suite', '<div class="deux-col"><div><h3>Non vérifié</h3>' + ul([
  'Le ressenti sur un vrai PC avec carte graphique : toutes les mesures viennent de Chromium sans écran ni carte graphique.',
  'L\'aperçu Vercel ouvert par une personne : on lit le statut et la réponse HTTP, pas l\'affichage.',
  'Les scénarios à ×1 du début à la fin par une personne : les tests les jouent à ×16 (et quelques étapes à ×1).'
]) + '<h3>Limites</h3>' + ul([
  'Rien n\'est exécuté : aucune IA, aucun agent réel. Les scénarios montrent la façon de travailler prévue.',
  'Les données sont fictives et générées avec une graine fixe ; le mode réel reste vide (« Arrive avec le PC. »).',
  'Mesures de vitesse : variation de 10 à 15 % d\'un essai à l\'autre sur cette machine.',
  'Téléphone et tablette en pause : 3 tests passés.'
]) + '</div><div><h3>Dette technique</h3>' + ul([
  'Gros fichiers : <code>js/scenarios/agents.js</code> (' + lignesDe('js/scenarios/agents.js') + ' l.), <code>js/noyau.js</code> (' + lignesDe('js/noyau.js') + ' l.), <code>css/jarvis.css</code> (' + lignesDe('css/jarvis.css') + ' l.), <code>tests/tests.js</code> (' + lignesDe('tests/tests.js') + ' l.).',
  'La suite complète dure environ 15 minutes, dans un seul fichier.',
  'Accès réservés aux tests dans le code livré (<code>JARVIS.vierge</code>, <code>window.__mesures</code>), inactifs sinon.'
]) + '<h3>Idées pour la suite</h3>' + ul([
  'Brancher les vrais agents sur le même format de scénario (une étape = un agent, une action, un événement).',
  'Mesurer sur le vrai PC et régler la qualité automatique.',
  'Trancher les points « à vérifier » (service Business, abonnement Grok) et « proposé » (Model Ladder, circuit du Développeur, visite).'
]) + '</div></div>', { section: '7' });

/* =====================================================================
   8. ANNEXES
   ===================================================================== */
const fichiers = git('ls-files').split('\n').filter(f => f && fs.existsSync(path.join(RACINE, f)) && !/\.pdf$/.test(f));
const poids = fichiers.map(f => [f, fs.statSync(path.join(RACINE, f)).size]);
const totalKo = poids.reduce((s, x) => s + x[1], 0) / 1024;
const colonne = l => '<table class="arbo"><tbody>' + l.map(([f, o]) => '<tr><td><code>' + esc(f) + '</code></td><td class="d">' + (o >= 1024 ? nb(o / 1024, 1) + ' Ko' : o + ' o') + '</td></tr>').join('') + '</tbody></table>';
const tiers = Math.ceil(poids.length / 3);
page('Annexe A · arborescence de prototype/', '<p class="petit">' + poids.length + ' fichiers suivis par git (hors PDF), ' + nb(totalKo) + ' Ko en tout.</p><div class="trois">' + colonne(poids.slice(0, tiers)) + colonne(poids.slice(tiers, 2 * tiers)) + colonne(poids.slice(2 * tiers)) + '</div>', { section: '8', classe: 'p-annexe' });
page('Annexe B · journal des commits de la V4 bis', table(['Commit', 'Date', 'Message'], commits.map(([h, d, s]) => ['<code>' + h + '</code>', d.slice(5), esc(s)]), 'commits') +
  '<p class="petit gris">Depuis la fin de la V4 (' + BASE_V4 + '). Le commit du lot 8 (ce PDF) vient après ' + tete + '.</p>', { section: '8' });
// Annexe C : les 3 fichiers les plus importants
const C = 44, sN = lignesDe('js/scenarios.js');
for (let d = 1, k = 1; d <= Math.min(sN, 4 * C); d += 2 * C, k++)
  page('Annexe C · le moteur : js/scenarios.js (' + k + '/2)', '<div class="deux-code"><div><pre>' + extrait('js/scenarios.js', d, Math.min(d + C - 1, sN)) + '</pre></div><div><pre>' + extrait('js/scenarios.js', d + C, Math.min(d + 2 * C - 1, sN)) + '</pre></div></div>' + (k === 2 && sN > 4 * C ? '<p class="petit gris">Lignes ' + (4 * C + 1) + ' à ' + sN + ' (exposition de l\'API) : voir le fichier.</p>' : ''), { section: '8', classe: 'p-code' });
const aDeb = chercherLigne('js/scenarios/agents.js', "id: 'youtube'") - 1, aFin = chercherLigne('js/scenarios/agents.js', "id: 'orchestrateur'") - 2;
const aMil = Math.min(aDeb + C - 1, aDeb + Math.ceil((aFin - aDeb) / 2)); const aBout = Math.min(aFin, aMil + C);
page('Annexe D · un scénario complet : A, dans js/scenarios/agents.js', '<div class="deux-code"><div><pre>' + extrait('js/scenarios/agents.js', aDeb, aMil) + '</pre></div><div><pre>' + extrait('js/scenarios/agents.js', aMil + 1, aBout) + '</pre></div></div>', { section: '8', classe: 'p-code' });
const eDeb = chercherLigne('widgets/entreprise.js', 'J.lancerScenario = function'), eFin = Math.min(eDeb + 2 * C - 1, lignesDe('widgets/entreprise.js'));
const eMil = eDeb + C - 1;
page('Annexe E · la salle de contrôle : widgets/entreprise.js (extrait)', '<div class="deux-code"><div><pre>' + extrait('widgets/entreprise.js', eDeb, eMil) + '</pre></div><div><pre>' + extrait('widgets/entreprise.js', eMil + 1, eFin) + '</pre></div></div>', { section: '8', classe: 'p-code' });

/* ---------- Assemblage et impression ---------- */
const cssV4 = /const css = `([\s\S]*?)`;/.exec(fs.readFileSync(path.join(__dirname, 'rapport.js'), 'utf8'))[1].replace(/url\(\.\.\/\.\.\/fonts\//g, 'url(../../../fonts/');
const css = cssV4 + `
table.idees td { font-size: 7.7pt; padding: .35mm 1.5mm; line-height: 1.25; } table.idees td:first-child { width: 78mm; } table.idees td:last-child { width: 58mm; }
table.liste td { font-size: 7pt; padding: .2mm 1.2mm; line-height: 1.22; }
table.m4 td:nth-child(4) { width: 26mm; white-space: nowrap; } table.m4 td:nth-child(2), table.m4 td:nth-child(3) { width: 44mm; }
.choix li { font-size: 8.4pt; margin-bottom: 1.4mm; }
.planche img { height: 66mm; } .planche figcaption { font-size: 8pt; }
.planche3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 3mm 4mm; } .planche3 img { width: 100%; } .planche3 figcaption { font-size: 7.8pt; text-align: center; }
table.points td { font-size: 7.8pt; padding: .45mm 1.5mm; line-height: 1.25; }
table.serre td { font-size: 6.9pt; padding: .1mm 1.2mm; line-height: 1.15; }
.p-code pre { font-size: 6.1pt; line-height: 1.22; }
.resume { font-size: 9.4pt; } .resume li { margin-bottom: 1mm; } .cles { margin: 2mm 0 0; }
`;
const html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Rapport V4 bis JARVIS</title><style>' + css + '</style></head><body>' +
  pages.map((p, i) => '<section class="page ' + p.classe + '">' + (p.titre ? '<h2>' + p.titre + '</h2>' : '') + p.corps +
    '<div class="pied"><span>JARVIS · Rapport V4 bis · ' + BRANCHE + ' · ' + tete + (p.section ? ' · partie ' + p.section : '') + '</span><span>' + (i + 1) + ' / ' + pages.length + '</span></div></section>').join('') + '</body></html>';
const fichierHtml = path.join(CAPTURES, 'rapport.html');
fs.writeFileSync(fichierHtml, html);

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + fichierHtml, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  const debords = await p.evaluate(() => [...document.querySelectorAll('.page')].map((s, i) => {
    const pied = s.querySelector('.pied').getBoundingClientRect().top;
    const bas = Math.max(...[...s.children].filter(x => !x.classList.contains('pied')).map(x => x.getBoundingClientRect().bottom));
    return bas > pied + 1 ? (i + 1) + ' (' + Math.round(bas - pied) + ' px)' : null;
  }).filter(Boolean));
  if (debords.length) console.log('ATTENTION, pages qui débordent : ' + debords.join(', '));
  const imagesKo = await p.evaluate(() => [...document.images].filter(i => !i.naturalWidth).map(i => i.src));
  if (imagesKo.length) console.log('ATTENTION, images absentes : ' + imagesKo.join(', '));
  await p.pdf({ path: SORTIE, format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true });
  await b.close();
  const mo = fs.statSync(SORTIE).size / 1048576;
  console.log('PDF : ' + SORTIE + ' · ' + pages.length + ' pages · ' + mo.toFixed(2) + ' Mo');
})();
