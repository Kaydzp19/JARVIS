// Démarrage : langue, schémas, modules (données), état ; puis la page, la couche des pages, la conversation, la sphère.
import { chargerLangue, traduire, t, langueActuelle } from './i18n.js';
import { installer, D } from './noyau/donnees.js';
import { charger, cfg, abonner } from './etat.js';
import { dessinerAccueil } from './accueil.js';
import { rendrePage, installerCouche, majAnnuler, routeActuelle } from './pages.js';
import { installerConversation, dessinerSuggestions, demarrerEntretien, demarrerObjectif } from './conversation.js';
import { appliquerPalette } from './formulaire.js';
import { sphere as relaisSphere, reverSiLHeure } from './actions.js';
import * as etat from './etat.js';

const json = (u) => fetch(u).then((r) => r.json());
window.__jarvis = { pret: false };

async function demarrer() {
  const [schemas, editeurs, intentions, index] = await Promise.all([json('./donnees/schemas.json'), json('./donnees/editeurs.json'),
    json('./donnees/intentions.json'), json('./modules/index.json')]);
  const modules = {};
  await Promise.all(index.modules.map(async (m) => { modules[m] = await json(`./modules/${m}/module.json`); }));
  installer({ schemas, editeurs: editeurs.editeurs, intentions, modules });
  await charger();
  await chargerLangue(cfg().reglages.langue.langue);
  Object.assign(window.__jarvis, { modules, etat, D });
  traduire();
  installerCouche(); installerConversation();
  window.__jarvis.conversation = { demarrerEntretien, demarrerObjectif };
  let langue = langueActuelle(), cleSphere = '';
  const tout = async () => {
    const c = cfg();
    if (c.reglages.langue.langue !== langue) { langue = c.reglages.langue.langue; await chargerLangue(langue); traduire(); dessinerSuggestions(); }
    appliquerPalette(c.reglages.apparence);
    document.getElementById('nom-assistant').textContent = c.reglages.apparence.nom_assistant;
    document.title = c.reglages.apparence.nom_assistant;
    document.getElementById('champ').placeholder = t('conv.ecrire_a', { nom: c.reglages.apparence.nom_assistant });
    dessinerAccueil(); majAnnuler();
    const s = window.__jarvis.sphere, d = etat.don();
    const cle = JSON.stringify([c.reglages.apparence, c.projets.map((p) => [p.id, p.couleur]), d.notes.length, d.liens.length]);
    if (s && cle !== cleSphere) { cleSphere = cle; s.construire(c.reglages.apparence, c.projets, d.notes, d.liens); }
  };
  abonner(() => { tout().then(() => { if (routeActuelle().chemin && !document.getElementById('couche').hidden) majAnnuler(); }); });
  addEventListener('hashchange', () => {
    if (location.hash.length > 2 && !(history.state && history.state.jarvis)) history.replaceState({ jarvis: true }, '', location.hash);
    rendrePage();
  });
  await tout();
  rendrePage();
  reverSiLHeure();
  setInterval(() => { document.getElementById('heure').textContent = new Date().toTimeString().slice(0, 5); }, 1000);
  document.getElementById('heure').textContent = new Date().toTimeString().slice(0, 5);
  document.getElementById('ouvrir-reglages').onclick = () => { location.hash = '#/reglages'; };
  document.getElementById('ouvrir-valider').onclick = () => { location.hash = '#/a_valider'; };
  document.getElementById('basculer-edition').onclick = () => import('./accueil.js').then((m) => m.basculerEdition());
  window.__jarvis.pret = true;
  // la sphère se construit APRÈS le premier affichage
  const plusTard = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  plusTard(async () => {
    const { creerSphere } = await import('./sphere.js');
    const s = creerSphere(document.getElementById('sphere'));
    if (!s) return;
    window.__jarvis.sphere = s; relaisSphere.activer = (d) => s.activer(d);
    cleSphere = ''; await tout();
    if (routeActuelle().chemin) s.pause(true);
  });
  // hors ligne après la première visite (https, ou localhost pour les tests) ; le cache ne garde QUE les fichiers de l'application
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
}
demarrer();
