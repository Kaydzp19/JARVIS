// Cervelet : routines — jumeau de noyau/regions/cervelet.py.
import { reglages } from './commun.js';

export function routines(historique, deja = [], r) {
  r = reglages(r);
  const suite = {}, props = [];
  for (const h of historique) {
    const a = h.action;
    suite[a] = h.reussi ? (suite[a] || 0) + 1 : 0;
    if (suite[a] >= r.seuil_routine && !deja.includes(a) && !props.some((p) => p.action === a))
      props.push({ action: a, reussites: suite[a], raison: `réussie ${suite[a]} fois de suite : routine proposée (à valider)` });
  }
  return props;
}
