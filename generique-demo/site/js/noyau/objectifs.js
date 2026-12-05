// Jumeau JS de noyau/objectifs.py : score, scénario unique avec jalons, radar automatique.
import { arrondi } from './outils.js';

export function score(o) {
  const { depart: d, actuel: a, cible: c } = o;
  if (c === d) return 100;
  return arrondi(Math.max(0, Math.min(1, (a - d) / (c - d))) * 100);
}
export function scenario(o, court = 3, moyen = 3, long = 6) {
  const restant = Math.abs(o.cible - o.actuel), sens = o.cible >= o.actuel ? 1 : -1;
  const sem = o.rythme > 0 ? restant / o.rythme : 0;
  const jalons = [['court', court], ['moyen', moyen * 4], ['long', long * 4]].map(([horizon, s]) =>
    ({ horizon, semaines: s, valeur: arrondi(o.actuel + sens * Math.min(o.rythme * s, restant), 2) }));
  return { fourchette_semaines: [Math.floor(sem * 0.8), Math.ceil(sem * 1.25)], jalons, score: score(o) };
}
export function radar(objectifs) {
  const par = new Map();
  for (const o of objectifs) { if (!par.has(o.domaine)) par.set(o.domaine, []); par.get(o.domaine).push(score(o)); }
  return [...par.keys()].sort().map((d) => ({ domaine: d, score: arrondi(par.get(d).reduce((a, b) => a + b, 0) / par.get(d).length) })).slice(0, 8);
}
