// Option « Vue régions » (désactivée par défaut) : la sphère se colore par régions du cerveau,
// avec une légende ; toucher une région ouvre sa fiche (rôle, module, mesures).
// Simple calque coloré par-dessus la sphère (mélange « color ») : aucun calcul 3D en plus.

import { $, el } from './outils.js';

export function installerRegions({ source, afficher }) {
  // Le choix se fait dans Réglages (préférence « jarvis-vue-regions ») ; un ancien bouton reste possible.
  const bouton = $('vue-regions'), calque = $('calque-regions'), legende = $('legende-regions');
  if (!calque || !legende) return null;
  const regions = source.regions;
  const pas = 360 / regions.length;
  calque.style.background = `conic-gradient(from -90deg, ${regions.map((g, i) => `${g.couleur} ${i * pas}deg ${(i + 1) * pas}deg`).join(', ')})`;
  regions.forEach((g) => {
    const b = el('button');
    b.type = 'button'; b.dataset.region = g.id;
    const pastille = el('i'); pastille.style.background = g.couleur; pastille.style.color = g.couleur;
    b.appendChild(pastille); b.appendChild(document.createTextNode(g.nom));
    b.setAttribute('aria-label', `${g.nom} : ${g.role}`);
    b.addEventListener('click', async () => {
      const ev = await source.demander('Carte des régions', null);
      ev.affichage.donnees.focus = g.id;
      afficher(ev.affichage);
    });
    legende.appendChild(b);
  });
  let actif = (() => { try { return localStorage.getItem('jarvis-vue-regions') === '1'; } catch { return false; } })();
  const appliquer = () => {
    calque.hidden = !actif; legende.hidden = !actif;
    if (bouton) { bouton.setAttribute('aria-pressed', actif ? 'true' : 'false'); bouton.textContent = actif ? 'Vue régions : oui' : 'Vue régions : non'; }
  };
  if (bouton) { bouton.hidden = false; bouton.addEventListener('click', () => { actif = !actif; appliquer(); }); }
  appliquer();
  return { get actif() { return actif; } };
}
