// Option « Vue régions » (désactivée par défaut, réglée dans Réglages) : la sphère se colore par régions du cerveau.
// Simple calque coloré par-dessus la sphère (mélange « color ») : aucun calcul 3D en plus. V7 : plus de légende posée
// sur la sphère (elle cachait les hologrammes) ; le détail des régions s'ouvre avec « Carte des régions ».

import { $ } from './outils.js';

export function installerRegions({ source }) {
  const calque = $('calque-regions');
  if (!calque) return null;
  const regions = source.regions;
  const pas = 360 / regions.length;
  calque.style.background = `conic-gradient(from -90deg, ${regions.map((g, i) => `${g.couleur} ${i * pas}deg ${(i + 1) * pas}deg`).join(', ')})`;
  const actif = (() => { try { return localStorage.getItem('jarvis-vue-regions') === '1'; } catch { return false; } })();
  calque.hidden = !actif;
  return { actif };
}
