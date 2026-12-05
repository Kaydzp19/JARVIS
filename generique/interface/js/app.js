// Démarrage : langue, schémas, modules (données), état ; puis la page (plateau, voies, sections, conversation),
// les pages sous la sphère et la sphère elle-même. Tout est là tout de suite : aucune séquence de démarrage.
import { chargerLangue, traduire, t, langueActuelle } from './i18n.js';
import { installer, D } from './noyau/donnees.js';
import { charger, cfg, abonner } from './etat.js';
import { dessinerAccueil } from './accueil.js';
import { calculer } from './base.js';
import { rendrePage, installerCouche, majAnnuler } from './pages.js';
import { installerConversation, dessinerSuggestions, demarrerEntretien, demarrerObjectif } from './conversation.js';
import { appliquerPalette } from './formulaire.js';
import { sphere as relaisSphere, reverSiLHeure } from './actions.js';
import { installerPlateau, placer } from './plateau.js';
import { installerExploration } from './exploration.js';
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
  installerCouche(); installerConversation(); installerPlateau();
  window.__jarvis.conversation = { demarrerEntretien, demarrerObjectif };
  window.__jarvis.exploration = installerExploration();
  let langue = langueActuelle(), cleSphere = '';
  const tout = async () => {
    const c = cfg();
    if (c.reglages.langue.langue !== langue) { langue = c.reglages.langue.langue; await chargerLangue(langue); traduire(); dessinerSuggestions(); }
    appliquerPalette(c.reglages.apparence);
    document.getElementById('nom-assistant').textContent = c.reglages.apparence.nom_assistant;
    document.getElementById('fictif').hidden = !etat.estFictif();
    document.title = c.reglages.apparence.nom_assistant;
    document.getElementById('champ').placeholder = t('conv.ecrire_a', { nom: c.reglages.apparence.nom_assistant });
    dessinerAccueil(); majAnnuler();
    window.__jarvis.exploration.rafraichir();
    const s = window.__jarvis.sphere, d = etat.don();
    // seuls l'identifiant, le projet et le TITRE des notes vont à la sphère, jamais leur contenu
    const notes = d.notes.map((n) => ({ id: n.id, projet: n.projet, titre: n.titre }));
    const cle = JSON.stringify([c.reglages.apparence, c.projets.map((p) => [p.id, p.couleur]), notes, d.liens]);
    if (s && cle !== cleSphere) { cleSphere = cle; s.construire(c.reglages.apparence, c.projets, notes, d.liens.map((l) => [l[0], l[1]])); }
    // anneaux jaunes seulement si un widget dépasse VRAIMENT son seuil (aucune alerte inventée)
    const alerte = c.widgets.some((w) => !w.base && w.seuil != null && calculer(w).alerte);
    if (s && alerte) s.mettreEtat('alerte');
    else if (s && s.etat().etat === 'alerte') s.mettreEtat('veille');
  };
  abonner(() => { tout().then(() => { if (!document.getElementById('couche').hidden) majAnnuler(); }); });
  addEventListener('hashchange', () => {
    if (location.hash.length > 2 && !(history.state && history.state.jarvis)) history.replaceState({ jarvis: true }, '', location.hash);
    rendrePage();
  });
  await tout();
  placer(false);
  rendrePage();
  document.body.classList.add('pret'); // le contenu apparaît une fois dessiné, à sa place : rien ne saute
  reverSiLHeure();
  const heure = () => { document.getElementById('heure').textContent = new Date().toTimeString().slice(0, 5); };
  setInterval(heure, 1000); heure();
  document.getElementById('ouvrir-valider').onclick = () => { location.hash = '#/a_valider'; };
  document.getElementById('basculer-edition').onclick = () => import('./accueil.js').then((m) => m.basculerEdition());
  // tout en bas : la flèche vers la conversation n'a plus de raison d'être
  const def = document.getElementById('defilement');
  const bas = () => document.body.classList.toggle('en-bas', def.scrollHeight - def.scrollTop - def.clientHeight < 80);
  def.addEventListener('scroll', bas, { passive: true }); bas();
  // PC : la flèche (en bas au centre) disparaît dès que la case de la sphère du bas entre dans l'écran
  new IntersectionObserver((e) => document.body.classList.toggle('bas-visible', e[e.length - 1].isIntersecting)).observe(document.getElementById('nid-bas'));
  window.__jarvis.pret = true;
  // la sphère se construit juste après le premier affichage (la page est déjà là, utilisable)
  const plusTard = window.requestIdleCallback || ((f) => setTimeout(f, 50));
  plusTard(async () => {
    const { creerSphere } = await import('./sphere.js');
    const s = creerSphere(document.getElementById('plateau'), { capture: new URLSearchParams(location.search).has('capture') });
    if (!s) return;
    window.__jarvis.sphere = s; relaisSphere.activer = (d) => s.activer(d);
    s.surClic((x, y) => window.__jarvis.exploration.clic(x, y));
    s.mode(document.body.dataset.mode === 'exploration' ? 'exploration' : (innerWidth >= 1024 ? 'flux' : 'fixe'));
    cleSphere = ''; await tout();
  }, { timeout: 400 });
  // hors ligne après la première visite (https, ou localhost pour les tests) ; le cache ne garde QUE les fichiers de l'application
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
}
demarrer();
