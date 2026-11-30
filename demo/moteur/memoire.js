// Mémoire de travail — jumeau de noyau/regions/memoire.py.
import { q, reglages } from './commun.js';

export function vide(r) { r = reglages(r); return { capacite: r.memoire_capacite, elements: [], tour: 0 }; }

export function tour(etat, r) {
  r = reglages(r);
  const elements = etat.elements.map((e) => ({ ...e, force: e.force * r.memoire_declin }));
  const oublies = elements.filter((e) => e.force < r.memoire_seuil).map((e) => e.cle);
  return [{ ...etat, tour: etat.tour + 1, elements: elements.filter((e) => e.force >= r.memoire_seuil) }, oublies];
}

export function retenir(etat, cle, valeur) {
  const elements = etat.elements.filter((e) => e.cle !== cle);
  elements.push({ cle, valeur, force: 1.0, depuis: etat.tour });
  const sortis = [];
  while (elements.length > etat.capacite) {
    let faible = elements[0];
    for (const e of elements) {
      if (q(e.force) < q(faible.force) || (q(e.force) === q(faible.force) && e.depuis < faible.depuis)) faible = e;
    }
    elements.splice(elements.indexOf(faible), 1);
    sortis.push(faible.cle);
  }
  return [{ ...etat, elements }, sortis];
}

export function rappeler(etat, cle) {
  const trouve = etat.elements.find((e) => e.cle === cle);
  if (!trouve) return [etat, false];
  return [retenir(etat, cle, trouve.valeur)[0], true];
}

export function simuler(conversation, capacite, r) {
  r = reglages({ ...(r || {}), memoire_capacite: capacite });
  let etat = vide(r), reussis = 0, rappels = 0;
  for (const [geste, cle] of conversation) {
    [etat] = tour(etat, r);
    if (geste === 'retenir') [etat] = retenir(etat, cle, cle, r);
    else { rappels++; let ok; [etat, ok] = rappeler(etat, cle); reussis += ok ? 1 : 0; }
  }
  return { rappels, reussis, taux: rappels ? reussis / rappels : 0.0 };
}
