/* =====================================================================
   Captures pour la revue visuelle (V4, PC seulement) :
     node prototype/tests/captures.js            → 1440 × 900 et 1920 × 1080
     node prototype/tests/captures.js 1440x900   → une seule taille
     node prototype/tests/captures.js 1440x900,1920x1080 jpeg → en JPEG qualité 80 (pour le rapport PDF)
   Les images vont dans prototype/tests/captures/ (non publiées), numérotées
   dans l'ordre de la revue du lot 7. Données d'exemple (inventées).
   Le téléphone et la tablette sont en pause (14/12) : plus de captures pour eux.
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const demarrer = require('./serveur.js');
const PORT = 8128, ADRESSE = 'http://127.0.0.1:' + PORT + '/';
const DOSSIER = path.join(__dirname, 'captures');
const TAILLES = (process.argv[2] ? process.argv[2].split(',') : ['1440x900', '1920x1080']).map(t => t.split('x').map(Number));
const JPEG = process.argv[3] === 'jpeg';   // JPEG qualité 80 : images légères pour le rapport

/* Petits gestes communs */
const attendre = (p, ms) => p.waitForTimeout(ms);
async function versAccueilBas(p) {
  await p.evaluate(() => JARVIS.allerAccueil()); await attendre(p, 1300);
  await p.evaluate(() => window.scrollTo(0, 1e6)); await attendre(p, 1000);
}
// Envoi d'un message depuis l'accueil (Entrée dans le champ), puis capture après « ms » millisecondes
function transition(ms) {
  return async p => { await versAccueilBas(p); await p.fill('#chat-champ', 'bonjour'); await p.press('#chat-champ', 'Enter'); if (ms) await attendre(p, ms); };
}
// Une question qui allume des connexions orange, capture après « ms » millisecondes
function orange(ms) {
  return async p => { await p.evaluate(() => JARVIS.naviguer('#conversation')); await attendre(p, 900); await p.evaluate(() => JARVIS.envoyer('mes séances de sport')); await attendre(p, ms); };
}
function hologramme(texte) {
  return async p => { await p.evaluate(t => JARVIS.envoyer('hologramme : ' + t), texte); await attendre(p, 1800); };
}
function initiative(id, oui) {
  return p => p.evaluate(([i, o]) => JARVIS.changerInitiative(i, o), [id, oui]);
}
async function survol(p, oui) {
  await p.evaluate(() => JARVIS.allerAccueil()); await attendre(p, 1200);
  await p.evaluate(() => window.scrollTo(0, 0)); await attendre(p, 700);
  await initiative('survol-zone', oui)(p);
  // La carte Sport doit être à l'écran avant le survol (sinon le survol fait défiler la page)
  await p.evaluate(() => document.querySelector('.carte[data-widget="sport"]').scrollIntoView({ block: 'center' })); await attendre(p, 900);
  // La branche Sport tourne vers nous (comme un double-clic), pour voir la zone s'allumer
  await p.evaluate(() => { const b = JARVIS.donnees().branches.find(x => x.nom === 'Sport'); JARVIS.sphereVue.selectionner(b.id); });
  await attendre(p, 900); await p.evaluate(() => JARVIS.sphereVue.selectionner(null));
  await p.mouse.move(720, 5); await attendre(p, 1700);   // l'anti-répétition (1,5 s) est passée
  await p.hover('.carte[data-widget="sport"]'); await attendre(p, 300);
}
async function rappel(p, oui) {
  await p.evaluate(() => JARVIS.naviguer('#conversation')); await attendre(p, 900);
  await initiative('rappel-message', oui)(p);
  await p.fill('#chat-champ', ''); await p.focus('#chat-champ'); await p.keyboard.press('ArrowUp'); await attendre(p, 300);
}
async function reprendre(p, oui) {
  await p.fill('#chat-champ', '');
  await initiative('reprendre', oui)(p);
  await p.evaluate(() => JARVIS.naviguer('#w-forme')); await attendre(p, 1000);
  await p.evaluate(() => JARVIS.allerAccueil()); await attendre(p, 1400);
}

/* L'ordre de la revue du lot 7 : [nom, ce qu'on fait avant la capture] */
const ETAPES = [
  // Accueil : défilement en haut, au milieu, en bas (widgets et mini-visuels)
  ['accueil-haut', async p => {}],
  ['accueil-milieu', async p => { const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight); await p.evaluate(y => window.scrollTo(0, y), Math.round(max * 0.4)); await attendre(p, 900); }],
  ['accueil-bas', async p => { await p.evaluate(() => window.scrollTo(0, 1e6)); await attendre(p, 1000); }],
  // Transition accueil → conversation (Entrée) : 0 ; 0,2 ; 0,4 ; 0,7 s
  ['transition-0', transition(0)],
  ['transition-200', transition(200)],
  ['transition-400', transition(400)],
  ['transition-700', transition(700)],
  // État compact avec les connexions orange à 3 instants
  ['orange-300', orange(300)],
  ['orange-900', orange(900)],
  ['orange-2500', orange(2500)],
  // Intuitif : saisie assistée
  ['saisie-assistee', async p => { await p.fill('#chat-champ', ''); await p.focus('#chat-champ'); await p.keyboard.type('holo'); await attendre(p, 400); }],
  // Fil + scène : un widget, puis agrandi
  ['scene-avec-fil', async p => { await p.fill('#chat-champ', ''); await p.evaluate(() => JARVIS.envoyer('ouvre météo')); await attendre(p, 1600); }],
  ['scene-agrandie', async p => { await p.click('#btn-agrandir'); await attendre(p, 700); }],
  // Fil + scène avec 6 modèles différents (hologrammes)
  ['holo-barres', async p => { await p.keyboard.press('Escape'); await attendre(p, 500); await hologramme('mes dépenses de la semaine')(p); }],
  ['holo-cadran', hologramme('température du processeur')],
  ['holo-organigramme', hologramme('mon organigramme')],
  ['holo-chaleur', hologramme('calendrier de mon humeur')],
  ['holo-frise', hologramme('les étapes de ma journée')],
  ['holo-inconnu', hologramme('la mer')],
  // Galerie des 14 modèles
  ['galerie', async p => { await p.evaluate(() => JARVIS.envoyer('galerie')); await attendre(p, 1600); }],
  ['galerie-grille', async p => { await p.evaluate(() => document.getElementById('page').scrollTo(0, 1e5)); await attendre(p, 700); }],
  ['modele-assemblable', async p => { await p.click('.galerie-tuile[data-modele="assemblable"]'); await attendre(p, 1300); }],
  ['modele-ville', async p => { await p.click('.galerie-tuile[data-modele="ville"]'); await attendre(p, 1300); }],
  // Mails, Mon dossier
  ['mails', async p => { await p.evaluate(() => JARVIS.envoyer('mes mails')); await attendre(p, 1300); }],
  ['mon-dossier', async p => { await p.evaluate(() => JARVIS.envoyer('hologramme : mon dossier')); await attendre(p, 1900); }],
  // La Mémoire dans ses 4 vues
  ['memoire-sphere', async p => { await p.evaluate(() => { JARVIS.vues.memoire.vue('sphere'); JARVIS.naviguer('#memoire'); }); await attendre(p, 1600); }],
  ['memoire-reseau', async p => { await p.evaluate(() => JARVIS.vues.memoire.vue('reseau')); await attendre(p, 1600); }],
  ['memoire-galaxie', async p => { await p.evaluate(() => JARVIS.vues.memoire.vue('galaxie')); await attendre(p, 1400); }],
  ['memoire-silhouette', async p => { await p.evaluate(() => JARVIS.vues.memoire.vue('silhouette')); await attendre(p, 1600); }],
  // Autres pages revues
  ['atelier', async p => { await p.evaluate(() => { JARVIS.vues.memoire.vue('sphere'); JARVIS.naviguer('#w-developpeur'); }); await attendre(p, 1200); await p.evaluate(() => document.getElementById('page').scrollTo(0, 1e5)); await attendre(p, 500); }],
  ['equipe', async p => { await p.evaluate(() => JARVIS.naviguer('#w-equipe')); await attendre(p, 1400); }],
  ['machine', async p => { await p.evaluate(() => JARVIS.naviguer('#w-machine')); await attendre(p, 1400); }],
  ['personnaliser-initiatives', async p => { await p.evaluate(() => JARVIS.naviguer('#reglages')); await attendre(p, 1000); await p.evaluate(() => { const x = document.querySelector('[data-initiative]'); if (x) x.scrollIntoView({ block: 'center' }); }); await attendre(p, 500); }],
  ['aide', async p => { await p.evaluate(() => JARVIS.allerAccueil()); await attendre(p, 1300); await p.click('#btn-aide'); await attendre(p, 500); }],
  ['action', async p => { await p.click('#btn-aide'); await p.evaluate(() => JARVIS.demoAction()); await attendre(p, 3000); }],
  // Initiatives : avant (coupée) / après (active)
  ['init-survol-avant', async p => { await p.evaluate(() => JARVIS.finAction && JARVIS.finAction()); await attendre(p, 800); await survol(p, false); }],
  ['init-survol-apres', p => survol(p, true)],
  ['init-rappel-avant', p => rappel(p, false)],
  ['init-rappel-apres', p => rappel(p, true)],
  ['init-reprendre-avant', p => reprendre(p, false)],
  ['init-reprendre-apres', p => reprendre(p, true)]
];

(async () => {
  fs.mkdirSync(DOSSIER, { recursive: true });
  const srv = await demarrer(PORT);
  const b = await chromium.launch();
  for (const [l, h] of TAILLES) {
    const ctx = await b.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('erreur : ' + e.message));
    await p.goto(ADRESSE); await p.waitForTimeout(2500);
    let i = 0;
    for (const [nom, avant] of ETAPES) {
      i++;
      await avant(p);
      const fichier = path.join(DOSSIER, l + '-' + String(i).padStart(2, '0') + '-' + nom + (JPEG ? '.jpg' : '.png'));
      await p.screenshot(JPEG ? { path: fichier, type: 'jpeg', quality: 80 } : { path: fichier });
    }
    await p.evaluate(() => JARVIS.finAction && JARVIS.finAction());
    await ctx.close();
    console.log('captures ' + l + ' × ' + h + ' : ' + i);
  }
  await b.close(); srv.close();
})();
