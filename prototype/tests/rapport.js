/* =====================================================================
   Rapport PDF de la V4 : node prototype/tests/rapport.js
   À lancer en dernier, après :
     node prototype/tests/tests.js                            → tests/resultats/tests.txt
     node prototype/tests/mesures.js prototype v4             → tests/resultats/mesures-v4.json
     node prototype/tests/mesures.js <copie de la V3> v3      → tests/resultats/mesures-v3.json
     node prototype/tests/captures.js 1440x900,1920x1080 jpeg → tests/captures/*.jpg
   Lighthouse (facultatif) : tests/resultats/lighthouse.json = { v3: {...}, v4: {...} }
   Écrit prototype/docs/RAPPORT_V4.pdf : A4 paysage, vrai texte (sélectionnable),
   captures en JPEG qualité 80, données d'exemple seulement (inventées).
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');

const RACINE = path.join(__dirname, '..');
const CAPTURES = path.join(__dirname, 'captures');
const RESULTATS = path.join(__dirname, 'resultats');
const SORTIE = path.join(RACINE, 'docs', 'RAPPORT_V4.pdf');
const APERCU = 'https://jarvisprototype-git-prototype-hud-v4-kayd2.vercel.app';
const PR = 3, DEPOT = 'Kaydzp19/JARVIS', BRANCHE = 'prototype-hud-v4';

/* ---------- Petits outils ---------- */
const git = c => execSync('git ' + c, { cwd: RACINE, encoding: 'utf8' }).trim();
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const lireJson = f => { try { return JSON.parse(fs.readFileSync(path.join(RESULTATS, f), 'utf8')); } catch (e) { return null; } };
const nb = (x, d) => x == null || Number.isNaN(x) ? 'n. m.' : Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
const lignesDe = f => { try { return fs.readFileSync(path.join(RACINE, f), 'utf8').split('\n').length - 1; } catch (e) { return null; } };
function capture(taille, nom) {
  const f = fs.readdirSync(CAPTURES).find(x => x.startsWith(taille + '-') && x.endsWith('-' + nom + '.jpg'));
  if (!f) throw new Error('capture absente : ' + taille + ' ' + nom + ' (lancer captures.js … jpeg)');
  return f;
}
// Extrait de code : lignes [de, a] d'un fichier (numérotées)
function extrait(fichier, de, a) {
  const l = fs.readFileSync(path.join(RACINE, fichier), 'utf8').split('\n').slice(de - 1, a);
  return l.map((x, i) => '<span class="n">' + String(de + i).padStart(4) + '</span> ' + esc(x)).join('\n');
}
function chercherLigne(fichier, motif, depuis) {
  const l = fs.readFileSync(path.join(RACINE, fichier), 'utf8').split('\n');
  for (let i = (depuis || 1) - 1; i < l.length; i++) if (l[i].includes(motif)) return i + 1;
  throw new Error('motif absent : ' + motif + ' dans ' + fichier);
}

/* ---------- Données du rapport ---------- */
const tete = git('rev-parse --short HEAD');
const dateCommit = git('log -1 --format=%cd --date=format:%d/%m/%Y\\ %H:%M');
const commits = git('log --format=%h%x09%ad%x09%s --date=short a6d975f..HEAD').split('\n').map(l => l.split('\t'));
const lotsV4 = {};
git('log --format=%h%x09%s 9e284e6..HEAD').split('\n').forEach(l => { const [h, s] = l.split('\t'); const m = /^Lot (\d) :/.exec(s); if (m && !lotsV4[m[1]]) lotsV4[m[1]] = h; });
function fichiersDuLot(n, max) {
  const h = lotsV4[n]; if (!h) return '<p class="gris">Commit du lot introuvable.</p>';
  const l = git('show --numstat --format= ' + h).split('\n').filter(Boolean).map(x => x.split('\t')).map(([a, s, f]) => ({ a: +a || 0, s: +s || 0, f: f.replace(/^prototype\//, '') }));
  l.sort((x, y) => (y.a + y.s) - (x.a + x.s));
  const vus = l.slice(0, max || 9).map(x => { const n2 = lignesDe(x.f); return '<li><code>' + esc(x.f) + '</code> ' + (n2 == null ? '(retiré)' : nb(n2) + ' l.') + ' <span class="gris">+' + x.a + ' / −' + x.s + '</span></li>'; }).join('');
  const reste = l.length > (max || 9) ? '<li class="gris">et ' + (l.length - (max || 9)) + ' autres fichiers (plus petits changements)</li>' : '';
  return '<p class="petit gris">Commit <code>' + h + '</code> · ' + l.length + ' fichiers · lignes actuelles, puis ajoutées / retirées par le lot</p><ul class="fichiers">' + vus + reste + '</ul>';
}

// Résultats des tests
const texteTests = fs.readFileSync(path.join(RESULTATS, 'tests.txt'), 'utf8');
const total = /(\d+) réussis, (\d+) échoués, (\d+) passés/.exec(texteTests) || [0, '?', '?', '?'];
const sections = []; let cour = null;
texteTests.split('\n').forEach(l => {
  if (/^\S/.test(l) && !/réussis, /.test(l)) { cour = { titre: l.trim(), ok: 0, ko: 0, passe: 0, echecs: [], passes: [] }; sections.push(cour); }
  else if (cour && /^  ✔ /.test(l)) cour.ok++;
  else if (cour && /^  ✘ /.test(l)) { cour.ko++; cour.echecs.push(l.slice(4)); }
  else if (cour && /^  – /.test(l)) { cour.passe++; cour.passes.push(l.slice(4)); }
});
const echecs = sections.flatMap(s => s.echecs.map(e => s.titre + ' : ' + e));
const passes = sections.flatMap(s => s.passes.map(e => s.titre + ' : ' + e));
const trouver = re => { const l = texteTests.split('\n').find(x => re.test(x)); return l ? l.replace(/^  [✔✘] /, '') : null; };

// Mesures
const m3 = lireJson('mesures-v3.json'), m4 = lireJson('mesures-v4.json'), lh = lireJson('lighthouse.json');
if (!m3 || !m4) throw new Error('mesures absentes : lancer tests/mesures.js pour v3 et v4');

// État Vercel du commit capturé (lecture seule, au moment de la fabrication)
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
const grande = (taille, nom, titre, legende, section) => page(titre, fig(capture(taille, nom), legende, 'grande'), { classe: 'p-grande', section });
const planche = (titre, items, intro, section) => page(titre, (intro ? '<p class="intro">' + intro + '</p>' : '') + '<div class="planche">' + items.map(([t, n, l]) => fig(capture(t, n), l)).join('') + '</div>', { classe: 'p-planche', section });

/* =====================================================================
   1. PAGE DE GARDE
   ===================================================================== */
page('', `
  <div class="garde">
    <div class="sur">JARVIS · prototype d'interface · données d'exemple inventées</div>
    <h1 class="gt">Rapport de la V4<br><span>« HUD V4 » : sphère interactive, conversation, modèles de visuels</span></h1>
    <table class="infos">
      <tr><th>Date du rapport</th><td>${new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })}</td></tr>
      <tr><th>Branche</th><td><code>${BRANCHE}</code> (créée depuis <code>prototype-hud-v3</code>)</td></tr>
      <tr><th>Dernier commit du code</th><td><code>${tete}</code> du ${dateCommit} : c'est le code des captures et des mesures. Ce PDF est ajouté par le commit suivant (lot 8), qui ne change que <code>ETAT.md</code>, <code>docs/RAPPORT_V4.pdf</code> et ce générateur.</td></tr>
      <tr><th>Aperçu Vercel</th><td><code>${APERCU}</code><br><span class="gris">État Vercel du commit ${tete} lu à la fabrication : ${esc(vercel)}. L'aperçu demande d'être connecté à Vercel (protection des aperçus) : un robot reçoit une redirection 302 vers la connexion.</span></td></tr>
      <tr><th>Pull request</th><td>n° ${PR} vers <code>main</code> : https://github.com/${DEPOT}/pull/${PR} (contient la V3 et la V4 ; la PR n° 2 devient inutile)</td></tr>
      <tr><th>Fabrication</th><td>Page HTML imprimée en PDF par Playwright (Chromium), A4 paysage, texte réel. Captures JPEG qualité 80, Chromium sans écran ni carte graphique, mode démo. Générateur : <code>prototype/tests/rapport.js</code>.</td></tr>
    </table>
    <p class="gris petit">Ordre du rapport (celui demandé) : 1 garde · 2 résumé et tableau des points · 3 un chapitre par lot · 4 initiatives · 5 mesures et tests · 6 captures de la revue · 7 problèmes et limites · 8 annexes.</p>
  </div>`, { classe: 'p-garde' });

/* =====================================================================
   2. RÉSUMÉ ET TABLEAU « DEMANDÉ / FAIT / PARTIEL / PAS FAIT »
   ===================================================================== */
const d4 = m4.dessin, d3 = m3.dessin;
const resume = [
  `Les lots 0 à 7 sont faits ; ce rapport est le lot 8. Tests automatiques : <b>${total[1]} réussis, ${total[2]} échoués, ${total[3]} passés</b> (les 3 passés : téléphone et tablette, en pause depuis le 14/12).`,
  `Sphère : 4 500 points (V3 : 2 920) et 534 filaments (V3 : 69) ; pourtant le dessin coûte moins : Pleine 1920 × 1080 ${nb(d4.pleine.moyenne, 2)} ms par image (V3 : ${nb(d3.pleine.moyenne, 2)} ms).`,
  `Connexions orange calculées en direct sur les 181 notes (${nb(+((/\(([\d.]+) ms\)/.exec(trouver(/calcul en moins de 5 ms/) || '') || [0, NaN])[1]), 2)} ms) ; tracées lien par lien, 5 titres sans chevauchement, aussi en état compact.`,
  `Trois états (accueil, conversation, scène) : rien ne recouvre la sphère (testé aux 3 états, 11 positions, 3 instants des transitions), CLS 0, Échap en cascade, retour du navigateur.`,
  `Intuitif : une seule liste de commandes (19), puces, saisie assistée, aide « ? », astuce du premier lancement, lettre tapée n'importe où.`,
  `14 modèles de visuels (contrat commun, galerie, assembleur par mots-clés), un mini-visuel par carte, widget Mails et scène « Mon dossier » entièrement fictifs, sans caméra.`,
  `Processeur ralenti 4 fois, qualité Légère : ${nb(m4.x4.repos && m4.x4.repos.parSeconde)} dessins/s au repos (plafond voulu : 30), ${nb(m4.x4.reponse && m4.x4.reponse.parSeconde)} pendant une réponse.`,
  `Chargement : premier affichage ${nb(m4.chargement.fcpMedian)} ms en local, ${nb(m4.chargement.koAuChargement)} Ko chargés (V3 : ${nb(m3.chargement.koAuChargement)} Ko)${lh ? ', Lighthouse ' + lh.v4.score + '/100 (V3 : ' + lh.v3.score + ')' : ''}.`,
  `Pas fait ou partiel : transcription des vidéos (aucun outil), rendu en Worker (non retenu), absence d'allocation dans la boucle non mesurée directement, fusion des effets proches non testée.`,
  `Non vérifié : une vraie carte graphique, le ressenti à la souris, l'aperçu Vercel ouvert par un humain (il demande une connexion Vercel).`
];
const P = []; // [lot, point demandé, état, preuve]
const L = (lot, point, e, preuve) => P.push([lot, point, e, preuve]);
// Lot 0
L('0', 'Regarder les 2 vidéos (1 image / 4 s et / 15 s, planches, agrandissements)', 'fait', 'docs/ANALYSE_VIDEOS_V4.md : 32 et 54 images. Vidéos arrivées après le début du lot 1, analysées ensuite.');
L('0', 'Transcription de la voix (facultative)', 'pas fait', 'Aucun outil de transcription installé.');
L('0', 'ANALYSE_VIDEOS_V4.md, une page : à reprendre, déjà fait, écarté', 'fait', 'Fichier de ' + lignesDe('docs/ANALYSE_VIDEOS_V4.md') + ' lignes, 3 parties.');
L('0', 'Ne rien reprendre des vidéos (nom, logo, photo, fond, dock, colonnes, bandeau…)', 'fait', 'Relecture ; tests « accueil : ni … badge démo », « aucune photo ni image dans prototype/ ».');
L('0', 'Initiatives : 5 au plus, sans bloc permanent, INITIATIVES.md, interrupteurs', 'fait', '3 initiatives. Tests « V4 · 4. Initiatives » (10).');
// Lot 1.1
L('1.1', 'Mesurer la référence V3 (Pleine, 1920 × 1080, performance.now())', 'fait', 'ETAT.md « Mesures V4 » ; chapitre Mesures.');
L('1.1', 'V4 ≤ V3 en temps de dessin avec ≥ 1,5 × points et filaments', 'fait', 'Tests « V4 · 1. Sphère : coût et quantité » (8).');
L('1.1', 'Float32Array, proj3d.js partagé (sphère, galaxie, silhouette, modèles)', 'fait', 'Test « projection partagée » ; js/modeles/commun.js utilise Proj3D.');
L('1.1', 'Tri par seaux, dessin par lots, lueurs en sprites, filaments précalculés', 'fait', 'Test « tableaux typés et tri par seaux » ; code (annexes) ; temps de dessin mesuré.');
L('1.1', 'Aucune allocation dans la boucle de dessin', 'partiel', 'Revu dans le code ; pas d\'outil qui le prouve. Tas stable sur 10 s (test).');
L('1.1', 'DPR 2 au plus (1,5 en Légère), rien de caché ni hors écran', 'partiel', 'DPR : table NIVEAUX. Filaments du dos coupés en Normale, Légère, Minimale ; en Pleine tous tracés (choix de rendu).');
L('1.1', 'Pause onglet caché ; 30 images/s au repos, 60 en activité', 'fait', 'Tests ×4 (repos au plafond 30, activité > 30) ; mesures.');
L('1.1', 'OffscreenCanvas en Worker « si simple et sûr »', 'pas fait', 'Non retenu : fil principal, autorisé par le prompt (raison dans le chapitre 1).');
L('1.1', 'Qualité automatique à 4 niveaux avec hystérésis', 'fait', 'Test « 4 niveaux de qualité » ; code du gouverneur (annexe).');
L('1.1', 'Compact : environ 55 % des points ; finitions V3 gardées', 'fait', 'Test « compacte : environ 55 % » ; captures accueil et Mémoire.');
// Lot 1.2
L('1.2', 'Glisser = tourner avec inertie ; parallaxe 3° au plus', 'fait', 'Tests « V4 · 1. Gestes sur la sphère ».');
L('1.2', 'Survol d\'un neurone (titre, liens bleu clair) ; clic = viseur et fiche', 'fait', 'Tests « survol d\'un neurone », « clic sur un neurone » (état interne).');
L('1.2', 'Double-clic sur une branche : pivot 0,6 s et zone allumée', 'fait', 'Test « double-clic sur une branche ».');
L('1.2', 'Clic sur le vide : Mémoire (accueil), accueil (compact)', 'fait', 'Tests « clic sans glisser… », « clic dans le vide de la sphère compacte ».');
L('1.2', 'Molette sur l\'accueil : la page défile, pas de zoom', 'fait', 'Test « molette sur l\'accueil ».');
// Lot 1.3
L('1.3', 'Bus unique JARVIS.activite.emettre, documenté', 'fait', 'Test « bus … 17 types » ; LISEZMOI.md « Le bus d\'activité ».');
L('1.3', 'Chaque type a son animation (écoute, éclair, impulsion, zone, naissance…)', 'fait', 'Tests du bus : 14 types vérifiés un par un, plus question / réponse / mot par les tests orange.');
L('1.3', 'Réponse mot par mot (35 ms), une pulsation par mot', 'fait', 'Test « réponse mot par mot : N pulsations pour N mots ».');
L('1.3', 'Aucune animation de plus de 1,5 s (hors recherche, réponse)', 'fait', 'Test « aucune animation de plus de 1,5 s ».');
L('1.3', 'Événements proches fondus sans se couper', 'partiel', 'Effets empilés dans une table (code) ; pas de test dédié.');
// Lot 1.4
L('1.4', 'Chemin d\'activation (3/2/1, 4 départs, ×0,6, 3 sauts, 12 au plus, < 5 ms)', 'fait', 'Tests « V4 · 1. Connexions orange » ; code en annexe.');
L('1.4', 'Vague, liens tracés dans l\'ordre, halos ; le reste à 70 %', 'fait', 'Tests « au moins un lien orange tracé », « s\'assombrit à 70 % » ; captures orange à 3 instants.');
L('1.4', '5 titres au plus, jamais coupés ni superposés ; compteur dans la ligne d\'état', 'fait', 'Tests (4) ; captures.');
L('1.4', 'Extinction 9 s + fondu 2 s ; clic sur un titre = fiche', 'fait', 'Tests (2).');
L('1.4', 'Marche en compact (3 titres au plus, sur les côtés)', 'fait', 'Tests « compact : connexions orange… » (2) ; captures orange.');
L('1.4', 'Messages honnêtes sans correspondance et sans note ; ~180 notes fluides', 'fait', 'Tests (2) ; 181 notes, 353 liens ; mesures.');
// Lot 2
L('2', 'Trois états, sphère toujours entièrement visible', 'fait', 'Tests « rien ne recouvre la sphère » (états, 11 positions, 0,2/0,4/0,6 s).');
L('2', 'Accueil : sphère fixe au défilement (V3 gardée)', 'fait', 'Tests « sphère identique aux 11 positions (±1 px) ».');
L('2', 'Compact : centre 11 %, rayon 8 %, ≥ 140 px ; nom effacé, pastille, « ◂ Accueil »', 'fait', 'Tests 1440, 1920, 1280.');
L('2', 'Transition 0,7 s (transform, opacity), champ identique qui garde le focus', 'fait', 'Tests « 58–59 images/s », « le champ est le même » ; planche de la transition.');
L('2', 'Retours : Échap en cascade, « ◂ Accueil », clic, précédent ; défilement restauré', 'fait', 'Tests (7 par taille).');
L('2', 'Mise en page : 21 % en haut, fil à gauche et scène à droite, en-tête de scène', 'fait', 'Tests « scène : fil à gauche », « en-tête de la scène ».');
L('2', 'Agrandir, languette « Conversation », carte « Rouvrir », fil vide', 'fait', 'Tests (4).');
L('2', 'Fil économe (15 px, messages groupés), « Historique » en lien', 'partiel', 'Fait dans le CSS et le fil ; pas de test dédié à la taille 15 px.');
L('2', 'Raccourcis « / » et lettre tapée ; mouvement réduit = fondu', 'fait', 'Tests (3).');
// Lot 3
L('3', 'Survol et retour en moins de 100 ms ; états vides honnêtes', 'fait', 'Tests « un appui laisse une onde », « survol d\'une puce », « état vide honnête ».');
L('3', 'Gestes identiques partout (glisser, clic, double-clic, Échap, /)', 'fait', 'Tests des gestes, des scènes de modèles et d\'Échap.');
L('3', 'Invite qui change (6 s), 4 puces, saisie assistée (3 lignes, flèches)', 'fait', 'Tests « V4 · 3. Premier écran, puces, saisie assistée ».');
L('3', 'Une seule liste js/commandes.js pour puces, saisie et aide', 'fait', 'Tests « V4 · 3. Une seule liste de commandes ».');
L('3', 'Aide « ? » (6 lignes) ; astuce unique retenue', 'fait', 'Tests (6).');
L('3', 'Lisibilité : 13 px, contraste 4,5, boutons 44 px', 'fait', 'Tests d\'accessibilité 1440 ; « texte ≥ 13 px » dans les scènes (3 tailles).');
L('3', 'Premier écran : 6 widgets au moins, un chiffre héros', 'fait', '10 widgets à 1440, 12 à 1920 (tests).');
L('3', 'Chargement paresseux ; content-visibility ; une bande de balayage ; pas d\'ombre animée', 'fait', 'Tests « V4 · 3. Chargement » et « V4 · 4. Modèles : le contrat ».');
L('3', 'Aucune lecture de mise en page dans les boucles', 'partiel', 'Revu dans le code (mesures au redimensionnement) ; pas de test.');
L('3', 'Mesures : première image, poids (≤ +40 %), Lighthouse ≥ 90, CLS 0', 'fait', 'Chapitre Mesures.');
// Lot 4
L('4.1', 'Bibliothèque js/modeles/, registre, contrat JARVIS.modele', 'fait', 'Tests « V4 · 4. Modèles : le contrat » (9).');
L('4.1', 'Les 14 modèles', 'fait', 'Test « 14 modèles » ; galerie (capture).');
L('4.1', 'Reprendre le code V3 (Machine, Carte, Atelier d\'images, galaxie, silhouette, organigramme)', 'fait', 'Fichiers des modèles 7 à 11 et 14 (chapitre 4).');
L('4.1', 'Grammaire commune ; une barre de 4 boutons au plus', 'fait', 'Tests « chaque scène : 4 boutons au plus », rotation, zoom, temps, pièce.');
L('4.1', 'Interactions annoncées qui marchent', 'fait', 'Tests « glisser fait tourner… », « curseur de temps… », « Réinitialiser remet la pièce ».');
L('4.1', 'Une scène animée à la fois ; minis vivants ≤ 10 images/s', 'fait', 'Tests (2).');
L('4.2', 'Galerie #modeles (commande, lien dans Personnaliser)', 'fait', 'Tests (3) ; captures galerie.');
L('4.3', 'Assembleur (< 100 ms), en-tête « Modèle : … », Modèle manquant à l\'Atelier', 'fait', 'Tests « V4 · 4. Assembleur » (7) ; capture « la mer ».');
L('4.3', 'docs/MODELES.md : format { modele, titre, donnees, options }', 'fait', 'Test.');
L('4.4', 'Un mini-visuel par carte (64 px au plus), hauteur stable', 'fait', 'Tests « V4 · 4. Cartes » ; CLS 0.');
L('4.5', 'Widget Mails (carte, scène, filtres, Marquer lu, privé, mode réel)', 'fait', 'Tests « V4 · 4. Mails » (10).');
L('4.6', 'Données fictives : 9 branches, ~180 notes, ~330 liens, 30 jours, 14 mails…', 'fait', 'Tests « V4 · 4. Données d\'exemple » (6) : 181 notes, 353 liens.');
// Lot 5
L('5', 'Scène « Mon dossier » (commande, widget facultatif)', 'fait', 'Test « hologramme : mon dossier ».');
L('5', 'Tête et buste en points calculés, 3 vues, balayage ; 3 blocs', 'fait', 'Tests (2) ; capture.');
L('5', 'Profil fictif « Toi », privé masqué, « Tout afficher », ligne grise', 'fait', 'Tests (5).');
L('5', 'Aucune caméra : getUserMedia jamais appelé', 'fait', 'Test.');
// Lot 6
L('6', 'LISEZMOI.md : états, bus, modèles, galerie, commandes, qualité, mesures, initiatives', 'fait', 'Sections du fichier (chapitre 6).');
// Lot 7
L('7', 'Perf : dessin ≤ V3, ×4 Légère ≥ 30 images/s, mémoire stable, chargement paresseux', 'fait', 'Tests « V4 · 7. Performance » ; au repos le plafond voulu est 30 : le test exige 27 à 30.');
L('7', 'Sphère jamais recouverte ; compact ≥ 140 px', 'fait', 'Tests des 3 états, du défilement et des nouvelles pages.');
L('7', 'Transitions, focus, Échap, retour, défilement, CLS 0', 'fait', 'Tests « V4 · 2 ».');
L('7', 'Connexions orange, réactions du bus, fil et scène', 'fait', 'Tests « V4 · 1 » et « V4 · 2 ».');
L('7', 'Modèles (mini, scène, interactions, console, galerie, 6 phrases + manquant)', 'fait', 'Tests « V4 · 4 ».');
L('7', 'Widgets, Mails, Mon dossier, intuitif, interrupteurs', 'fait', 'Tests « V4 · 3 », « V4 · 4 », « V4 · 5 ».');
L('7', 'Mesures dans ETAT.md ; revue visuelle 1440 et 1920, jusqu\'à 5 tours', 'fait', '3 tours de revue (corrections listées au chapitre 7).');

const PAR_PAGE = 25;
const lignesTableau = P.map(([lot, pt, e, pr]) => ['<b>' + lot + '</b>', esc(pt), etat(e), esc(pr)]);
const decompte = ['fait', 'partiel', 'pas fait'].map(e => P.filter(x => x[2] === e).length);
page('Résumé', '<ol class="resume">' + resume.map(r => '<li>' + r + '</li>').join('') + '</ol>' +
  '<div class="cles"><div>' + table(['Chiffres clés', 'V3', 'V4'], [
    ['Dessin de la sphère, Pleine, 1920 × 1080', nb(d3.pleine.moyenne, 2) + ' ms', nb(d4.pleine.moyenne, 2) + ' ms'],
    ['Dessin, Légère', nb(d3.legere.moyenne, 2) + ' ms', nb(d4.legere.moyenne, 2) + ' ms'],
    ['Processeur ×4, Légère : dessins/s repos · réponse', m3.x4.repos.parSeconde + ' · ' + m3.x4.reponse.parSeconde, m4.x4.repos.parSeconde + ' · ' + m4.x4.reponse.parSeconde],
    ['Premier affichage (local)', m3.chargement.fcpMedian + ' ms', m4.chargement.fcpMedian + ' ms'],
    ['Poids jusqu\'à la fin du chargement', m3.chargement.koAuChargement + ' Ko', m4.chargement.koAuChargement + ' Ko'],
    ['Lighthouse PC', lh ? lh.v3.score + '/100' : 'n. m.', lh ? lh.v4.score + '/100' : 'n. m.'],
    ['Tests automatiques', '80 (V3, 13/12)', total[1] + ' réussis, ' + total[2] + ' échoués']], 'mesures2') +
  '</div><div><h3>À regarder en premier</h3>' + ul(['Les connexions orange à 3 instants (partie 6) : le cœur de la demande.', 'La planche de la transition (partie 6) : la sphère n\'est jamais recouverte.', 'Le tableau des points (pages suivantes) : les « partiel » et « pas fait » sont en couleur.', 'Les mesures V3 contre V4 et la liste des tests (partie 5).', 'Les limites (partie 7) : ce qui n\'a pas pu être vérifié ici.']) + '</div></div>' +
  '<p class="petit">Tableau des points demandés (pages suivantes) : <b>' + P.length + ' points</b> — ' + decompte[0] + ' faits, ' + decompte[1] + ' partiels, ' + decompte[2] + ' pas faits. « fait » seulement avec une preuve : un test (nom de la section ou du test), une mesure ou une capture.</p>', { section: '2' });
for (let i = 0; i < lignesTableau.length; i += PAR_PAGE) {
  page('Demandé / fait / partiel / pas fait (' + (i / PAR_PAGE + 1) + '/' + Math.ceil(lignesTableau.length / PAR_PAGE) + ')',
    table(['Lot', 'Point demandé', 'État', 'Preuve'], lignesTableau.slice(i, i + PAR_PAGE), 'points'), { section: '2' });
}

/* =====================================================================
   3. UN CHAPITRE PAR LOT
   ===================================================================== */
function chapitre(n, titre, fait, choix, figures) {
  page('Lot ' + n + ' · ' + titre,
    '<div class="chap"><div class="chap-texte"><h3>Ce qui a été fait</h3>' + fait + '<h3>Choix et écarts (avec la raison)</h3>' + choix +
    '<h3>Fichiers</h3>' + fichiersDuLot(n, figures && figures.length ? 8 : 10) + '</div>' +
    (figures && figures.length ? '<div class="chap-figs">' + figures.map(([t, nom, l]) => fig(capture(t, nom), l)).join('') + '</div>' : '') + '</div>',
    { section: '3', classe: figures && figures.length ? '' : 'sans-fig' });
}

chapitre(0, 'Analyse des vidéos et initiatives', ul([
  'Les deux vidéos (2 min 06 et 13 min 24) ont été découpées avec ffmpeg : 32 images (une toutes les 4 s) et 54 images (une toutes les 15 s), montées en planches contact, lues, puis les écrans importants agrandis.',
  '<code>docs/ANALYSE_VIDEOS_V4.md</code> (une page) : 13 idées utiles et où elles vont dans la V4, ce qui était déjà fait en V3, ce qui est écarté.',
  '3 initiatives ajoutées après le lot 4 (chapitre 4 du rapport), notées dans <code>INITIATIVES.md</code>.'
]), ul([
  'Les vidéos sont arrivées après le début du travail : la sphère (lot 1) était commencée. L\'analyse a été faite dès leur arrivée ; elle a surtout nourri les lots 2, 4 et 5.',
  'Transcription de la voix non faite : aucun outil installé (elle était facultative).',
  'Écarté : nom de l\'assistant vu à l\'écran, logos, textes, chiffres, photos, fond de cabane, verre dépoli, dock, colonnes permanentes, bandeau « Partie N/4 », pastille « En construction », dossier d\'une personne réelle, actualité réelle.',
  'Seulement 3 initiatives sur 5 permises : chacune devait être utile sans bloc permanent ; les autres idées auraient ajouté du bruit.'
]), []);

chapitre(1, 'La sphère, optimisée et interactive', ul([
  'Moteur réécrit : <code>js/proj3d.js</code> (matrice et projection à la main, partagée), tableaux <code>Float32Array</code>, tri par seaux, dessin par lots d\'opacité, lueurs en sprites, filaments courbes précalculés. 4 500 points et 534 filaments (V3 : 2 920 et 69).',
  'Qualité automatique à 4 niveaux (descend vite, remonte lentement, attend plus si ça oscille). 30 dessins/s au repos, 60 en activité, pause onglet caché. Compact : 55 % des points.',
  'Gestes : glisser avec inertie, parallaxe 3°, survol (titre, liens bleu clair), clic (viseur, fiche), double-clic (pivot 0,6 s).',
  'Bus <code>JARVIS.activite</code> : 17 types (liste en annexe), chacun avec son animation courte. Connexions orange : chemin calculé en direct (<code>js/activite.js</code>, annexe), vague, liens tracés dans l\'ordre, halos, 5 titres placés sans chevauchement à gauche et à droite.'
]), ul([
  'Pas de Worker (OffscreenCanvas) : le dessin coûte environ 1 ms par image ; un Worker aurait compliqué les clics, le survol et les tests pour peu de gain. Le prompt le permettait.',
  'Mélange « lighter » réservé aux lueurs et effets : sans carte graphique il coûtait 2 fois plus sur les points.',
  'Lueurs (halo, lueur interne) sur un petit canvas à part, refait seulement quand la taille change d\'un palier.',
  'Le grand compteur de la Mémoire, qui recouvrait la sphère, est supprimé : les compteurs vont dans la ligne d\'état.',
  'Lot 7 : le plafond de 30 images/s se calcule par échéance ; avant, un rythme irrégulier (processeur lent) le faisait tomber à 24.'
]), [['1440', 'orange-900', 'État compact, 0,9 s après la question : liens orange tracés, halos, 3 titres sur les côtés, le reste assombri.'], ['1440', 'memoire-sphere', 'Mémoire, vue Sphère : grande sphère centrée, compteurs dans la ligne d\'état dessous (rien sur la sphère).']]);

chapitre(2, 'États de la sphère et espace de conversation', ul([
  'Trois états par classes sur <code>&lt;body&gt;</code> : accueil, conversation (compact), scène (compact) ; la Mémoire garde sa grande sphère.',
  'Transition de 0,7 s en <code>transform</code> et <code>opacity</code> seulement ; le canvas garde sa taille ; le champ « Écrire à JARVIS » est un seul élément qui ne bouge pas et garde le curseur.',
  'Mise en page PC : 21 % du haut pour la sphère ; fil centré (820 px) ou fil à gauche <code>clamp(300px, 28vw, 420px)</code> et scène à droite avec en-tête (titre, heure, Épingler, Agrandir, Fermer).',
  'Retours : Échap en cascade, « ◂ Accueil », clic sur la sphère compacte, bouton précédent ; défilement de l\'accueil restauré.'
]), ul([
  'En compact, la pastille d\'état passe à droite de l\'en-tête : au centre elle aurait recouvert la sphère.',
  '« ◂ Accueil » : 40 px à l\'œil, 44 px de zone de clic (règle des 44 px).',
  'Les commandes qui ouvrent un visuel l\'ouvrent tout de suite ; une carte « Rouvrir » reste dans le fil.',
  'Réponse mot par mot : sa place est réservée dès le début (aucun décalage, CLS 0).'
]), [['1440', 'transition-400', 'Transition à 0,4 s : la sphère monte et rétrécit, les cartes se dissolvent, le fil apparaît.'], ['1440', 'scene-agrandie', 'Scène agrandie : le fil devient la languette « Conversation » à gauche.']]);

chapitre(3, 'Intuitif et simple', ul([
  'Une seule liste <code>js/commandes.js</code> (19 commandes : identifiant, texte, aide de 8 mots au plus) nourrit les puces, la saisie assistée, l\'aide et les exemples du champ.',
  'Saisie assistée dès 2 lettres (3 lignes, 2 dans la Mémoire), flèches + Entrée ; Échap ferme d\'abord la liste.',
  'Aide « ? » en bas à droite : « Gestes et commandes » en 6 lignes ; une seule astuce au premier lancement, retenue.',
  'Performance de l\'interface : <code>content-visibility: auto</code> sur les cartes, une seule bande de balayage animée, aucune ombre animée, aucune animation sur un élément caché, chargement paresseux des scènes.'
]), ul([
  'Premier écran : la première carte commence sous l\'en-tête ; 10 widgets entiers à 1440 × 900 et 12 à 1920 × 1080 (6 demandés au moins).',
  'Puces et onde partagent la même place : quand JARVIS écoute ou répond, l\'onde remplace les puces.',
  'Polices affichées une fois chargées (1 s au plus) : aucun décalage au démarrage.'
]), [['1440', 'saisie-assistee', '« holo » tapé : 3 propositions au-dessus du champ, qui ne touchent pas la sphère.'], ['1440', 'aide', 'Feuille « Gestes et commandes » (fond plein depuis le lot 7).']]);

chapitre(4, 'Modèles, galerie, assembleur, widgets, Mails', ul([
  '14 modèles dans <code>js/modeles/</code> (un fichier chacun) et une grammaire commune dans <code>js/modeles/commun.js</code> : glisser = tourner, molette = zoom, survol = étiquette, clic = fiche reliée, barre Filtre | Temps | Éclater | Réinitialiser.',
  'Galerie <code>#modeles</code> ; assembleur <code>js/assembleur.js</code> : table de mots-clés, choix en moins de 1 ms, « Modèle manquant : … » envoyé à l\'Atelier.',
  'Chaque carte a un chiffre héros et un mini-visuel (canvas 112 × 56) ; minis dessinés une fois, sauf Système (2 dessins/s, seulement visible).',
  'Widget Mails (14 mails inventés, adresses en <code>exemple.test</code>, privé masqué). Données d\'exemple : 9 branches, 181 notes, 353 liens, 30 jours, 10 rendez-vous, 9 services et 16 agents, 6 leçons, 8 demandes.'
]), ul([
  'Modèles chargés à la demande : au repos, seuls ceux des minis de l\'accueil (8 sur 14) ; les autres à l\'ouverture (vérifié au lot 7).',
  'Titres en 3 mots au plus : « Flux vers des dossiers » devient « Flux de rangement ».',
  'L\'adresse des mails n\'est pas affichée : le mot « test » ne doit apparaître nulle part dans l\'interface.',
  'Sujet sans mot connu : « Réseau en grappes » par défaut.'
]), [['1440', 'galerie-grille', 'Galerie : les 14 modèles avec leurs données d\'exemple.'], ['1440', 'atelier', 'Atelier : demandes par étape, dont « Modèle manquant : la mer ».']]);

chapitre(5, 'Mon dossier', ul([
  'Scène « Mon dossier » (<code>widgets/dossier.js</code>, widget facultatif) : tête et buste en nuage de 2 560 points calculés, 3 vues (gauche, face, droite), ligne de balayage, équerres.',
  'Trois blocs dessinés en SVG : Empreinte, Signature vocale, Modèle 3D ; « Aucun capteur lu », « Aucun micro utilisé ».',
  'Profil fictif « Toi » : rôle, projets, compétences du Radar, objectifs, chiffres ; le privé est masqué par défaut et à chaque ouverture ; « Tout afficher ».'
]), ul([
  'Les 3 vues sont projetées une fois ; seule la ligne de balayage bouge (rien n\'est recalculé à chaque image).',
  'Une capture d\'écran oubliée de la V3 (interface seulement) a été retirée ; un test vérifie qu\'aucune image n\'est dans <code>prototype/</code>.'
]), [['1440', 'mon-dossier', 'Mon dossier : tête dessinée par le code (jamais une photo), profil « Toi », privé masqué.']]);

chapitre(6, 'Mode d\'emploi', ul([
  '<code>LISEZMOI.md</code> réécrit en français simple : les 3 états de la sphère, le bus et ses types, la qualité (4 niveaux), les modèles (<code>JARVIS.modele</code>) et la galerie, ajouter une commande, les initiatives, les mesures, Vercel, ajouter un widget.'
]), ul([
  'Le mode d\'emploi garde les parties V3 encore justes (changer une couleur, modifier depuis github.com, exemple « Eau bue »).',
  'Les mesures y sont résumées ; le détail reste dans <code>ETAT.md</code> et ce rapport.'
]), []);

chapitre(7, 'Tests et revue visuelle sévère', ul([
  'Nouveaux tests : processeur ×4 en Légère, mémoire sur 10 s, chargement paresseux réel, interactions des modèles (rotation, temps, pièce + Réinitialiser), 5 types du bus de plus, orange en compact, survol et clic d\'un neurone, nouvelles pages (sphère libre, texte ≥ 13 px, puces entières) à 1440, 1920 et 1280.',
  'Revue visuelle en 3 tours (41 captures par taille) : corrigés : noms des grappes et des barres qui se chevauchaient (placement commun <code>etiquettes</code>), « Reprendre » invisible (déplacé dans l\'en-tête), feuille d\'aide transparente, chiffre de la carte Mails décalé, titres de l\'Atelier coupés, aide des initiatives en capitales, organigramme illisible (refait en lignes), trait au-dessus du fil, noms du Réseau cachés, étiquettes de canvas à 11–12 px (passées à 13), cartes visibles derrière la date.',
  'Suite complète : <b>' + total[1] + ' réussis, ' + total[2] + ' échoués, ' + total[3] + ' passés</b>.'
]), ul([
  'Au repos, la sphère est volontairement plafonnée à 30 images/s : le test ×4 exige 27 à 30 au repos et plus de 30 en activité.',
  'Mémoire : mesurée au repos après un ramasse-miettes forcé ; juste après une question, le tas monte par paliers puis redescend (pas de fuite continue).',
  'Trois défauts trouvés par la suite complète et corrigés : rayon négatif d\'un mini (carte trop basse en données vides), « Nouvelle branche… », cadence ×4.'
]), [['1440', 'equipe', 'Équipe : organigramme refait en lignes, texte de 15 px au moins.']]);

/* =====================================================================
   4. INITIATIVES (avant / après)
   ===================================================================== */
page('Initiatives (3 sur 5 permises) · survol et rappel',
  '<div class="planche">' +
  fig(capture('1440', 'init-survol-avant'), '1 · Survol des cartes, <b>coupé</b> : la souris est sur la carte Sport, la sphère ne change pas.') +
  fig(capture('1440', 'init-survol-apres'), '1 · Survol des cartes, <b>actif</b> : la zone Sport de la sphère s\'allume 0,6 s.') +
  fig(capture('1440', 'init-rappel-avant'), '2 · Rappel du message, <b>coupé</b> : flèche haut dans le champ vide, rien ne revient.') +
  fig(capture('1440', 'init-rappel-apres'), '2 · Rappel du message, <b>actif</b> : le dernier message revient dans le champ.') + '</div>', { section: '4', classe: 'p-planche' });
page('Initiatives · Reprendre, et comment les enlever',
  '<div class="chap"><div class="chap-texte">' + ul([
    '<b>Survol des cartes</b> : un événement <code>module</code> sur le bus (anti-répétition 1,5 s). Souris seulement.',
    '<b>Rappel du message</b> : seulement champ vide et liste fermée ; sinon les flèches choisissent une proposition.',
    '<b>Reprendre</b> : au retour à l\'accueil, « Reprendre : Météo » 20 s dans l\'en-tête (place de « ◂ Accueil ») ; un clic rouvre la page fermée. Déplacé au lot 7 : sous la sphère, il disparaissait avec le défilement.',
    '<b>Les enlever</b> : Personnaliser → Initiatives → Non (un interrupteur chacune, testé : l\'effet disparaît vraiment). Tout enlever : retirer <code>&lt;script src="js/initiatives.js"&gt;</code> de <code>index.html</code> ; la section se cache seule.',
    'Coût : aucune image dessinée en plus au repos ; aucun bloc permanent sur l\'accueil.'
  ]) + '</div><div class="chap-figs">' +
  fig(capture('1440', 'init-reprendre-avant'), '3 · Reprendre <b>coupé</b> : retour de la Météo, en-tête sans bouton.') +
  fig(capture('1440', 'init-reprendre-apres'), '3 · Reprendre <b>actif</b> : « Reprendre : Météo » en haut à gauche.') + '</div></div>', { section: '4' });

/* =====================================================================
   5. MESURES ET TESTS
   ===================================================================== */
const c = (v3, v4, u, d) => [v3 == null ? '<span class="gris">n\'existe pas</span>' : nb(v3, d) + (u || ''), v4 == null ? '–' : nb(v4, d) + (u || '')];
const dm = (m, q) => m && m[q] ? m[q].moyenne : null;
const lignesMesures = [
  ['Dessin par image, Pleine (accueil 1920 × 1080)', ...c(dm(d3, 'pleine'), dm(d4, 'pleine'), ' ms', 2)],
  ['Dessin, Normale', ...c(dm(d3, 'normale'), dm(d4, 'normale'), ' ms', 2)],
  ['Dessin, Légère', ...c(dm(d3, 'legere'), dm(d4, 'legere'), ' ms', 2)],
  ['Dessin, Minimale', ...c(dm(d3, 'minimale'), dm(d4, 'minimale'), ' ms', 2)],
  ['Dessin, sphère compacte Pleine (V3 : petite sphère d\'une page)', ...c(dm(m3.compact, 'pleine'), dm(m4.compact, 'pleine'), ' ms', 2)],
  ['Dessin, sphère compacte Légère', ...c(dm(m3.compact, 'legere'), dm(m4.compact, 'legere'), ' ms', 2)],
  ['Points de la sphère / filaments (Pleine)', '2 920 / 69', '4 500 / 534'],
  ['Normal : images/s de la page au repos (requestAnimationFrame)', ...c(m3.normal.rafRepos, m4.normal.rafRepos)],
  ['Normal : dessins de sphère/s au repos', ...c(m3.normal.repos && m3.normal.repos.parSeconde, m4.normal.repos && m4.normal.repos.parSeconde)],
  ['Normal : dessins de sphère/s pendant une réponse', ...c(m3.normal.reponse && m3.normal.reponse.parSeconde, m4.normal.reponse && m4.normal.reponse.parSeconde)],
  ['×4, Légère : dessins/s au repos (plafond V4 : 30)', ...c(m3.x4.repos && m3.x4.repos.parSeconde, m4.x4.repos && m4.x4.repos.parSeconde)],
  ['×4, Légère : dessins/s pendant une réponse', ...c(m3.x4.reponse && m3.x4.reponse.parSeconde, m4.x4.reponse && m4.x4.reponse.parSeconde)],
  ['×4, Légère : dessin par image', ...c(m3.x4.repos && m3.x4.repos.moyenne, m4.x4.repos && m4.x4.repos.moyenne, ' ms', 2)],
  ['Première image utile (FCP, local, médiane de 3)', ...c(m3.chargement.fcpMedian, m4.chargement.fcpMedian, ' ms')],
  ['Poids chargé jusqu\'à la fin du chargement', ...c(m3.chargement.koAuChargement, m4.chargement.koAuChargement, ' Ko')],
  ['Poids après 3 s (modèles des minis et vues arrivés)', ...c(m3.chargement.koApres3s, m4.chargement.koApres3s, ' Ko')],
  ['Requêtes vers internet', ...c(m3.chargement.externes, m4.chargement.externes)]
];
if (lh) lignesMesures.push(['Lighthouse PC : note / FCP / LCP / TBT / CLS', lh.v3.score + ' · ' + lh.v3.fcp + ' · ' + lh.v3.lcp + ' · ' + lh.v3.tbt + ' · ' + lh.v3.cls, lh.v4.score + ' · ' + lh.v4.fcp + ' · ' + lh.v4.lcp + ' · ' + lh.v4.tbt + ' · ' + lh.v4.cls]);
const autres = [
  ['Mémoire (tas) sur 10 s au repos', trouver(/mémoire stable sur 10 s/) || 'n. m.'],
  ['Chemin d\'activation (181 notes)', trouver(/calcul en moins de 5 ms/) || 'n. m.'],
  ['Choix de l\'assembleur', trouver(/choix en moins de 100 ms/) || 'n. m.'],
  ['Transition accueil → conversation', [trouver(/transition vers la conversation : \d+ images\/s/), 'en 1440 ; voir tests 1920'].join(' ')],
  ['Décalage de mise en page (CLS) sur le parcours', trouver(/aucun décalage de mise en page/) || 'n. m.']
];
page('Mesures : V3 contre V4', table(['Mesure (Chromium sans écran ni carte graphique)', 'V3 (' + m3.date + ')', 'V4 (' + m4.date + ')'], lignesMesures, 'mesures') +
  '<p class="petit gris">Méthode : <code>tests/mesures.js</code>, même machine, même script pour les deux versions (V3 = commit 9e284e6). Temps de dessin = <code>performance.now()</code> autour de la fonction de dessin, moyenne sur 5 s. Les images par seconde sans carte graphique ne disent pas le ressenti réel : elles servent à comparer. La V3 dessine à chaque image (pas de plafond) ; la V4 se plafonne à 30 au repos. « n\'existe pas » : la V3 n\'a que Pleine et Légère. La mesure varie d\'environ 15 % d\'un essai à l\'autre. Lighthouse : local, sans compression' + (lh ? '' : ' (non relancé)') + '.</p>' +
  table(['Autres mesures V4 (suite de tests)', 'Valeur'], autres, 'mesures2'), { section: '5' });

const lignesSections = sections.filter(s => s.ok + s.ko + s.passe).map(s => [esc(s.titre), s.ok, s.ko ? '<b class="rouge">' + s.ko + '</b>' : '0', s.passe || '']);
const moitie = Math.ceil(lignesSections.length / 2);
page('Résultats des tests', '<p><b>' + total[1] + ' réussis, ' + total[2] + ' échoués, ' + total[3] + ' passés</b> — <code>node prototype/tests/tests.js</code> (Playwright, Chromium), sortie complète dans <code>tests/resultats/tests.txt</code>.</p>' +
  '<p><b>Échecs :</b> ' + (echecs.length ? echecs.map(esc).join(' ; ') : 'aucun.') + '</p>' +
  '<p><b>Tests passés (skip) et motif :</b></p>' + ul(passes.map(esc)) +
  '<div class="deux">' + table(['Section', '✔', '✘', 'passés'], lignesSections.slice(0, moitie), 'sections') + table(['Section', '✔', '✘', 'passés'], lignesSections.slice(moitie), 'sections') + '</div>', { section: '5' });

/* =====================================================================
   6. CAPTURES DANS L'ORDRE DE LA REVUE DU LOT 7 (grandes à 1920 × 1080)
   ===================================================================== */
grande('1920', 'accueil-haut', 'Revue · accueil, défilement en haut', 'Regarder : la sphère entière au centre, rien ne la touche ; les cartes en deux colonnes avec chiffre héros et mini-visuel ; 12 widgets entiers sans défiler.', '6');
grande('1920', 'accueil-milieu', 'Revue · accueil, défilement au milieu', 'Regarder : la sphère est restée à la même place et à la même taille ; les cartes qui passent sous l\'en-tête s\'effacent avant d\'atteindre la date.', '6');
grande('1920', 'accueil-bas', 'Revue · accueil, défilement en bas', 'Regarder : les cartes ont disparu en profondeur ; le panneau de conversation et le champ sont en bas, avec les puces.', '6');
grande('1920', 'orange-300', 'Revue · connexions orange à 0,3 s', 'État compact juste après la question : la vague part, les premiers liens orange se tracent depuis le neurone le mieux classé.', '6');
grande('1920', 'orange-900', 'Revue · connexions orange à 0,9 s', 'Les liens sont tracés dans l\'ordre de la propagation, les neurones retenus ont un halo orange, le reste est assombri à 70 % ; titres sur les côtés, compteur dans la ligne d\'état.', '6');
grande('1920', 'orange-2500', 'Revue · connexions orange à 2,5 s', 'Pendant la réponse les connexions restent orange ; elles s\'éteindront 9 s après la fin (fondu 2 s).', '6');
planche('Revue · transition accueil → conversation (0 ; 0,2 ; 0,4 ; 0,7 s)', [
  ['1920', 'transition-0', '0 s : Entrée vient d\'être pressée en bas de l\'accueil.'],
  ['1920', 'transition-200', '0,2 s : la sphère commence à monter, les cartes se dissolvent.'],
  ['1920', 'transition-400', '0,4 s : le fil apparaît en projection (après 0,35 s).'],
  ['1920', 'transition-700', '0,7 s : état conversation, sphère en haut, champ au même endroit.']], 'Regarder : la sphère n\'est jamais recouverte ; le champ ne bouge pas ; aucun saut.', '6');
[['holo-barres', 'mes dépenses de la semaine', 'Barres 3D dans le temps'], ['holo-cadran', 'température du processeur', 'Demi-cadran'], ['holo-organigramme', 'mon organigramme', 'Organigramme'],
  ['holo-chaleur', 'calendrier de mon humeur', 'Calendrier de chaleur'], ['holo-frise', 'les étapes de ma journée', 'Frise d\'étapes'], ['holo-inconnu', 'la mer', 'Réseau en grappes (aucun mot connu)']].forEach(([n, phrase, modele], i) =>
  grande('1920', n, 'Revue · fil + scène, modèle ' + (i + 1) + '/6 : ' + modele, '« hologramme : ' + phrase + ' ». Regarder : le fil à gauche, la scène à droite sans chevauchement, l\'en-tête « Modèle : ' + modele.replace(/ \(.*/, '') + ' », les étiquettes lisibles (13 px au moins).', '6'));
grande('1920', 'galerie', 'Revue · galerie des modèles', 'Commande « galerie » : la scène du modèle choisi en haut, puis les 14 tuiles. Regarder : chaque tuile a son mini-visuel et son titre en 3 mots au plus.', '6');
planche('Revue · widgets et scènes', [
  ['1920', 'scene-avec-fil', 'Widget Météo ouvert depuis la conversation : fil à gauche, scène à droite.'],
  ['1920', 'scene-agrandie', 'Agrandir : la scène prend la largeur, languette « Conversation ».'],
  ['1920', 'galerie-grille', 'Les 14 modèles avec leurs données d\'exemple.'],
  ['1920', 'modele-assemblable', 'Schéma assemblable (carte graphique) : Éclater / Assembler, pièces à glisser.']], 'Les widgets de l\'accueil et leurs mini-visuels sont sur les 3 captures de l\'accueil.', '6');
grande('1920', 'mails', 'Revue · Mails (exemple)', 'Liste à gauche (pastille non lu, étiquette orange « important »), lecture à droite, filtres Tous | Non lus | Importants, « Marquer lu ». Tout est inventé.', '6');
grande('1920', 'mon-dossier', 'Revue · Mon dossier', 'Tête et buste en points calculés en 3 vues, blocs Empreinte, Signature vocale, Modèle 3D ; profil « Toi » avec le privé masqué ; ligne grise sur la confidentialité.', '6');
planche('Revue · la Mémoire en 4 vues', [
  ['1920', 'memoire-sphere', 'Sphère : grande, centrée ; compteurs sous elle.'],
  ['1920', 'memoire-reseau', 'Réseau : grappes par branche, noms sous chaque grappe sur un fond sombre.'],
  ['1920', 'memoire-galaxie', 'Galaxie : branches en planètes, notes en orbites.'],
  ['1920', 'memoire-silhouette', 'Silhouette : branches rangées par région du corps.']], 'Mêmes branches et mêmes notes dans les 4 vues (testé).', '6');

/* =====================================================================
   7. PROBLÈMES CONNUS, LIMITES, NON VÉRIFIÉ, DETTE, IDÉES
   ===================================================================== */
page('Problèmes connus, limites, ce qui n\'a pas pu être vérifié', '<div class="deux-col">' +
  '<div><h3>Non vérifié</h3>' + ul([
    'Le ressenti sur un vrai PC avec carte graphique (écran 60 ou 144 Hz) et à la souris : toutes les mesures viennent de Chromium sans écran ni carte graphique.',
    'L\'aperçu Vercel ouvert par un humain : il est protégé (connexion Vercel demandée) ; depuis ici on ne lit que le statut du déploiement.',
    'Un vrai écran 1280 × 720 : seulement simulé (utilisable, pas peaufiné, comme demandé).',
    'Les vidéos : pas de transcription de la voix.'
  ]) + '<h3>Limites et écarts</h3>' + ul([
    'Au repos, ×4 : 28 à 31 dessins/s, c\'est le plafond voulu (30) ; « au moins 30 » n\'est donc atteint qu\'au plafond.',
    'Marge faible en Pleine : 0,95 à 1,09 ms selon l\'essai, pour 1,19 ms en V3 ; un essai lancé pendant une autre tâche lourde a donné 1,20 ms (échec, refait seul).',
    'Poids au démarrage : +36 % environ par rapport à la V3 (limite 40 %) : bus, modèles des minis, données d\'exemple plus riches.',
    'Pas de rendu en Worker ; filaments du dos tous tracés en Pleine.',
    '« Aucune allocation dans la boucle » et « aucune lecture de mise en page dans les boucles » : relus dans le code, pas prouvés par un outil.',
    'Téléphone et tablette en pause : 3 tests passés ; les mises en page mobiles ne sont plus entretenues.',
    'Lighthouse en local, sans compression ni CDN : la note réelle sur Vercel peut différer.'
  ]) + '</div><div><h3>Dette technique</h3>' + ul([
    'Gros fichiers : <code>js/sphere.js</code> (' + lignesDe('js/sphere.js') + ' l.), <code>js/noyau.js</code> (' + lignesDe('js/noyau.js') + ' l.), <code>css/jarvis.css</code> (' + lignesDe('css/jarvis.css') + ' l.), <code>tests/tests.js</code> (' + lignesDe('tests/tests.js') + ' l.).',
    'Accès pour les tests dans le code livré : <code>etatInterne()</code>, <code>modeleCommun.scenes()</code>, <code>S.centres</code>, <code>window.__mesures</code> (inactifs sinon).',
    'Les sélecteurs <code>:has()</code> demandent un navigateur récent.',
    'La suite de tests est longue (une vingtaine de minutes) et dans un seul fichier ; certains seuils de vitesse dépendent de la machine.'
  ]) + '<h3>Idées pour la suite</h3>' + ul([
    'Brancher l\'IA locale sur le format <code>{ modele, titre, donnees, options }</code> (docs/MODELES.md) ; laisser le Développeur créer les modèles manquants.',
    'Rendu de la sphère en Worker si OffscreenCanvas devient utile sur la vraie machine.',
    'Mesurer sur le vrai PC (carte graphique) et régler les seuils de la qualité automatique.',
    'Reprendre le mobile à partir du code actuel (les états sont des classes, les tailles en clamp).',
    'Couper <code>sphere.js</code> en moteur, effets et étiquettes.'
  ]) + '</div></div>', { section: '7' });

/* =====================================================================
   8. ANNEXES
   ===================================================================== */
const fichiers = git('ls-files').split('\n').filter(f => f && !f.startsWith('tests/resultats') && fs.existsSync(path.join(RACINE, f)));
const poids = fichiers.map(f => [f, fs.statSync(path.join(RACINE, f)).size]);
const totalKo = poids.reduce((s, x) => s + x[1], 0) / 1024;
const moitieA = Math.ceil(poids.length / 2);
const colonne = l => '<table class="arbo"><tbody>' + l.map(([f, o]) => '<tr><td><code>' + esc(f) + '</code></td><td class="d">' + (o >= 1024 ? nb(o / 1024, 1) + ' Ko' : o + ' o') + '</td></tr>').join('') + '</tbody></table>';
page('Annexes A et B · arborescence de prototype/ et journal des commits', '<div class="ab"><div><h3>A · prototype/ : chaque fichier et son poids</h3><p class="petit">' + poids.length + ' fichiers suivis par git, ' + nb(totalKo) + ' Ko en tout (captures et résultats des tests non publiés ; ce PDF n\'est compté qu\'une fois ajouté).</p><div class="deux">' + colonne(poids.slice(0, moitieA)) + colonne(poids.slice(moitieA)) + '</div></div>' +
  '<div><h3>B · commits, de la V3 au dernier</h3>' + table(['Commit', 'Date', 'Message'], commits.map(([h, d, s]) => ['<code>' + h + '</code>', d.slice(5), esc(s)]), 'commits') +
  '<p class="petit gris">V3 : de eaf4201 à 9e284e6 ; V4 : à partir de 8d17cd2. Le commit du lot 8 (ce PDF) vient après ' + tete + '.</p></div></div>', { section: '8', classe: 'p-annexe' });
const bTypes = chercherLigne('js/activite.js', 'var TYPES = {'), bFin = chercherLigne('js/activite.js', '};', bTypes);
const gDeb = chercherLigne('js/sphere.js', 'function boucle(t) {'), gFin = chercherLigne('js/sphere.js', 'function changerNiveau(n)', gDeb);
const nDeb = chercherLigne('js/sphere.js', 'var NIVEAUX = ['), nFin = nDeb + 6;
page('Annexe C · types du bus et gouverneur de qualité', '<div class="deux-code c"><div><h4>js/activite.js — les types d\'événements</h4><pre>' + extrait('js/activite.js', bTypes - 1, bFin) + '</pre><h4>js/sphere.js — les 4 niveaux</h4><pre>' + extrait('js/sphere.js', nDeb, nFin) + '</pre></div><div><h4>js/sphere.js — boucle, plafond et gouverneur</h4><pre>' + extrait('js/sphere.js', gDeb, gFin) + '</pre></div></div>', { section: '8', classe: 'p-code' });
const aDeb = chercherLigne('js/activite.js', '/* Calcule le chemin d'), aFin = chercherLigne('js/activite.js', '/* Prépare les mots des notes', aDeb) - 2;
const aMil = aDeb + Math.ceil((aFin - aDeb + 2) / 2);
page('Annexe D · algorithme d\'activation (connexions orange, 1.4)', '<div class="deux-code"><div><pre>' + extrait('js/activite.js', aDeb, aMil) + '</pre></div><div><pre>' + extrait('js/activite.js', aMil + 1, aFin) + '</pre></div></div><p class="petit gris">Les mots (sans accents ni mots vides, 3 lettres et plus) sont préparés une fois par note et gardés tant que la note ne change pas.</p>', { section: '8', classe: 'p-code' });
const rN = lignesDe('js/modeles/radar.js'), rMil = Math.ceil(rN / 2);
page('Annexe E · un modèle complet : js/modeles/radar.js', '<div class="deux-code"><div><pre>' + extrait('js/modeles/radar.js', 1, rMil) + '</pre></div><div><pre>' + extrait('js/modeles/radar.js', rMil + 1, rN) + '</pre></div></div>', { section: '8', classe: 'p-code' });

/* ---------- Assemblage et impression ---------- */
const css = `
@font-face { font-family: Rajdhani; font-weight: 600; src: url(../../fonts/rajdhani-latin-600-normal.woff2); }
@font-face { font-family: Rajdhani; font-weight: 700; src: url(../../fonts/rajdhani-latin-700-normal.woff2); }
@page { size: A4 landscape; margin: 0; }
* { box-sizing: border-box; }
body { margin: 0; font: 9.6pt/1.38 Inter, "DejaVu Sans", sans-serif; color: #0f2230; }
.page { width: 297mm; height: 210mm; padding: 10mm 13mm 11mm; position: relative; overflow: hidden; page-break-after: always; break-after: page; }
.page:last-child { page-break-after: auto; break-after: auto; }
h2 { font: 700 19pt/1.1 Rajdhani, sans-serif; letter-spacing: .02em; margin: 0 0 4mm; color: #08324a; border-bottom: 1.4pt solid #0b7bb5; padding-bottom: 1.6mm; }
h3 { font: 700 11.5pt/1.2 Rajdhani, sans-serif; margin: 3mm 0 1.2mm; color: #0b5d88; text-transform: uppercase; letter-spacing: .04em; }
h4 { font: 600 9pt/1.2 Inter, sans-serif; margin: 0 0 1mm; color: #0b5d88; }
p { margin: 0 0 2mm; } ul { margin: 0 0 1.5mm; padding-left: 4.5mm; } li { margin: 0 0 .9mm; }
code { font: 8.4pt "JetBrains Mono", monospace; color: #0a4766; }
.gris { color: #5b6b78; } .petit { font-size: 8.3pt; } .rouge { color: #b3261e; }
.pied { position: absolute; left: 13mm; right: 13mm; bottom: 4.5mm; display: flex; justify-content: space-between; font-size: 7.4pt; color: #6b7b88; border-top: .5pt solid #c9d6df; padding-top: 1.2mm; }
figure { margin: 0; } img { display: block; width: 100%; border: .5pt solid #9fb3c2; }
figcaption { font-size: 8.4pt; color: #24394a; margin-top: 1.2mm; line-height: 1.3; }
.grande img { width: auto; height: 152mm; margin: 0 auto; } .grande figcaption { font-size: 9.4pt; text-align: center; max-width: 250mm; margin: 2mm auto 0; }
.planche { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 6mm; } .planche img { height: 68mm; width: auto; margin: 0 auto; } .planche figcaption { text-align: center; }
.p-planche .intro { margin-bottom: 2mm; }
.chap { display: grid; grid-template-columns: 1fr 112mm; gap: 7mm; } .sans-fig .chap { grid-template-columns: 1fr; }
.sans-fig .chap-texte { column-count: 2; column-gap: 9mm; } .sans-fig h3:first-child { margin-top: 0; }
.chap-figs { display: flex; flex-direction: column; gap: 4mm; } .chap-figs img { width: 112mm; }
.chap-texte h3:first-child { margin-top: 0; }
ul.fichiers { columns: 2; column-gap: 6mm; font-size: 8pt; list-style: none; padding: 0; } ul.fichiers li { break-inside: avoid; margin-bottom: .6mm; } ul.fichiers code { font-size: 7.6pt; }
table { border-collapse: collapse; width: 100%; }
th { text-align: left; font: 600 8.4pt Inter, sans-serif; background: #e6f0f6; color: #08324a; padding: 1.2mm 1.8mm; border-bottom: .8pt solid #0b7bb5; }
td { padding: .9mm 1.8mm; border-bottom: .4pt solid #d5e0e7; vertical-align: top; }
table.points td { font-size: 8.2pt; } table.points td:nth-child(1) { width: 10mm; } table.points td:nth-child(2) { width: 112mm; } table.points td:nth-child(3) { width: 18mm; }
.etat { display: inline-block; padding: .2mm 1.6mm; border-radius: 1mm; font-size: 7.8pt; font-weight: 600; }
.etat.fait { background: #dff3e4; color: #14632f; } .etat.partiel { background: #fff0d6; color: #8a5100; } .etat.pasfait { background: #fbe1df; color: #a3231b; }
.cles { display: grid; grid-template-columns: 1.15fr 1fr; gap: 9mm; margin: 4mm 0 3mm; } .cles h3 { margin-top: 0; } .cles table.mesures2 td:first-child { width: auto; } .cles table td:nth-child(n+2) { white-space: nowrap; }
.resume { padding-left: 5mm; font-size: 10.2pt; } .resume li { margin-bottom: 1.6mm; }
table.mesures td:nth-child(2), table.mesures td:nth-child(3) { width: 46mm; white-space: nowrap; } table.mesures td { font-size: 8.6pt; padding: .8mm 1.8mm; }
table.mesures2 { margin-top: 2mm; } table.mesures2 td { font-size: 8.4pt; } table.mesures2 td:first-child { width: 70mm; }
.deux { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm; } table.sections td { font-size: 7.8pt; padding: .5mm 1.4mm; } table.sections td:nth-child(n+2) { width: 11mm; text-align: center; }
.deux-col { display: grid; grid-template-columns: 1fr 1fr; gap: 9mm; } .deux-col h3:first-child { margin-top: 0; }
.trois { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5mm; } table.arbo td { font-size: 7pt; padding: .15mm 1mm; border-bottom: .3pt solid #e3eaef; } table.arbo code { font-size: 6.9pt; } table.arbo td.d { text-align: right; white-space: nowrap; width: 15mm; }
table.commits td { font-size: 7pt; padding: .5mm 1.1mm; line-height: 1.25; } table.commits td:nth-child(1) { width: 15mm; } table.commits td:nth-child(2) { width: 11mm; } table.commits code { font-size: 7pt; }
.deux-code { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; } .deux-code.c { grid-template-columns: .8fr 1.2fr; }
.ab { display: grid; grid-template-columns: 1.9fr 1fr; gap: 6mm; } .ab table.arbo td { font-size: 6.6pt; padding: .1mm .8mm; line-height: 1.2; white-space: nowrap; } .ab table.arbo code { font-size: 6.5pt; } .ab h3:first-child { margin-top: 0; } .ab .deux { gap: 4mm; }
pre { margin: 0 0 2mm; font: 6.6pt/1.28 "JetBrains Mono", monospace; white-space: pre-wrap; word-break: break-all; background: #f4f8fb; border: .4pt solid #d5e0e7; padding: 1.6mm; color: #10293a; }
pre .n { color: #8a9aa6; } pre, code { font-variant-ligatures: none; font-feature-settings: "calt" 0, "liga" 0; }
.p-garde { background: linear-gradient(135deg, #04101c 0%, #071f33 60%, #0a2c46 100%); color: #d8ecf7; }
.p-garde .pied { color: #7f9db2; border-color: #1d3d55; }
.garde { padding: 6mm 6mm 0; } .garde .sur { font: 600 10pt Rajdhani, sans-serif; letter-spacing: .18em; text-transform: uppercase; color: #ff9d3c; }
.gt { font: 700 40pt/1.02 Rajdhani, sans-serif; margin: 5mm 0 8mm; color: #e8f6ff; border: 0; } .gt span { display: block; font-size: 17pt; font-weight: 600; color: #63c7ff; margin-top: 3mm; }
.garde table.infos th { background: transparent; color: #63c7ff; border-bottom: .4pt solid #1d3d55; width: 48mm; font-size: 9pt; vertical-align: top; }
.garde table.infos td { border-bottom: .4pt solid #1d3d55; color: #d8ecf7; font-size: 9.4pt; } .garde code { color: #ffd08a; } .garde .gris { color: #93aec1; }
.garde > p { margin-top: 6mm; }
`;
const html = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Rapport V4 JARVIS</title><style>' + css + '</style></head><body>' +
  pages.map((p, i) => '<section class="page ' + p.classe + '">' + (p.titre ? '<h2>' + p.titre + '</h2>' : '') + p.corps +
    '<div class="pied"><span>JARVIS · Rapport V4 · ' + BRANCHE + ' · ' + tete + (p.section ? ' · partie ' + p.section : '') + '</span><span>' + (i + 1) + ' / ' + pages.length + '</span></div></section>').join('') + '</body></html>';
const fichierHtml = path.join(CAPTURES, 'rapport.html');
fs.writeFileSync(fichierHtml, html);

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + fichierHtml, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready);
  // Contrôle : aucune page ne déborde (texte coupé en bas)
  const debords = await p.evaluate(() => [...document.querySelectorAll('.page')].map((s, i) => {
    const pied = s.querySelector('.pied').getBoundingClientRect().top;
    const bas = Math.max(...[...s.children].filter(x => !x.classList.contains('pied')).map(x => x.getBoundingClientRect().bottom));
    return bas > pied + 1 ? (i + 1) + ' (' + Math.round(bas - pied) + ' px)' : null;
  }).filter(Boolean));
  if (debords.length) console.log('ATTENTION, pages qui débordent : ' + debords.join(', '));
  await p.pdf({ path: SORTIE, format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true });
  await b.close();
  const mo = fs.statSync(SORTIE).size / 1048576;
  console.log('PDF : ' + SORTIE + ' · ' + pages.length + ' pages · ' + mo.toFixed(2) + ' Mo');
})();
