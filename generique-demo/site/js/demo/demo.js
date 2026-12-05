// DÉMO de JARVIS générique : à la première visite, le navigateur est rempli de DONNÉES FICTIVES
// (donnees/fictif.json, construites par js/demo/fictif.js avec les vraies opérations), puis l'interface normale démarre.
// - « Données fictives » est affiché en haut (lien vers « Tout effacer ») ;
// - « Tout effacer » repart de zéro POUR DE BON (une marque empêche le retour des données fictives) ;
// - rien n'est envoyé ailleurs : tout reste dans le navigateur, comme la version générique.
import { installer } from '../noyau/donnees.js';
import { construireFictif } from './fictif.js';

const CLE = 'jarvis-generique', VIDE = 'jarvis-demo-vide';
const json = (u) => fetch(u).then((r) => r.json());
let F = null;

async function remplir() {
  try { if (localStorage.getItem(CLE) || localStorage.getItem(VIDE)) return; } catch { return; }
  const [schemas, editeurs, intentions, index, fictif] = await Promise.all([json('./donnees/schemas.json'), json('./donnees/editeurs.json'),
    json('./donnees/intentions.json'), json('./modules/index.json'), json('./donnees/fictif.json')]);
  F = fictif;
  const modules = {};
  await Promise.all(index.modules.map(async (m) => { modules[m] = await json(`./modules/${m}/module.json`); }));
  installer({ schemas, editeurs: editeurs.editeurs, intentions, modules });
  const r = construireFictif(F, new Date());
  if (!r.erreurs.length) localStorage.setItem(CLE, JSON.stringify({ cfg: r.cfg, don: r.don }));
}

/** L'étiquette « Données fictives », tant que les données sont celles de la démo. */
async function etiquette() {
  while (!(window.__jarvis && window.__jarvis.pret)) await new Promise((ok) => setTimeout(ok, 30));
  if (!F) F = await json('./donnees/fictif.json').catch(() => null);
  const etat = window.__jarvis.etat, a = document.createElement('a');
  a.id = 'fictif'; a.className = 'fictif'; a.href = '#/reglages?ouvrir=echange';
  document.getElementById('heure').before(a);
  const maj = () => {
    let enregistre = true;
    try { enregistre = !!localStorage.getItem(CLE); if (!enregistre) localStorage.setItem(VIDE, '1'); } catch { /* navigation privée */ }
    const fictif = !!etat.don().fictif && enregistre;
    const txt = (F && F.textes[etat.cfg().reglages.langue.langue]) || (F && F.textes.fr) || { etiquette: '', aria: '' };
    a.textContent = txt.etiquette; a.setAttribute('aria-label', txt.aria);
    a.hidden = !fictif; document.body.classList.toggle('demo-fictif', fictif);
  };
  etat.abonner(maj); maj();
}

await remplir().catch(() => {});
await import('../app.js');
etiquette();
