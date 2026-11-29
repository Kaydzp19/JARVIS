// Santé — jumeau de noyau/regions/sante.py. Indicateurs de forme, estimations prudentes. Ceci n'est pas un avis médical.
import { absolu, jourNum, isoJour } from './planif.js';

export const AVIS = "Ceci n'est pas un avis médical.";
export const SANTE = { demi_vie_h: 48.0, seuil_fatigue: 30.0, sommeil_cible_h: 8.0, recup_min: 80, recup_repos: 70 };
export const GROUPES = ['jambes', 'pectoraux', 'dos', 'epaules', 'bras', 'abdos'];
export const PROGRAMME = { jambes: ['squats', 'fentes'], pectoraux: ['pompes'], dos: ['tractions ou rowing'], epaules: ['développé épaules'], bras: ['curls', 'dips'], abdos: ['gainage'] };
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const R = (s) => ({ ...SANTE, ...(s || {}) });
const moyenne = (x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
const parDate = (l) => [...l].sort((a, b) => cmp(a.date, b.date));
const pyInt = (x) => Math.trunc(x);

export function recuperation(seances, jours, maintenant, r) {
  r = R(r);
  const fatigue = Object.fromEntries(GROUPES.map((g) => [g, 0.0]));
  for (const s of seances) {
    const h = (absolu(maintenant) - absolu(s.date.length === 10 ? s.date + 'T18:00' : s.date)) / 60.0;
    if (h < 0) continue;
    for (const g of Object.keys(s.groupes).sort()) if (g in fatigue) fatigue[g] += s.groupes[g] * (s.intensite ?? 2) * 0.5 ** (h / r.demi_vie_h);
  }
  let malus = 0;
  const j = parDate(jours);
  if (j.length) {
    const d = j[j.length - 1];
    if (d.sommeil_h != null && d.sommeil_h < r.sommeil_cible_h - 1.5) malus += 10;
    const base = moyenne(j.slice(-8, -1).filter((x) => x.hrv != null).map((x) => x.hrv));
    if (base && d.hrv != null && d.hrv < 0.9 * base) malus += 10;
  }
  return Object.fromEntries(GROUPES.map((g) => [g, Math.max(0, Math.min(100, pyInt(100 * (1 - Math.min(1.0, fatigue[g] / r.seuil_fatigue)) + 0.5) - malus))]));
}

const hm = (h) => { const m = pyInt(h * 60 + 0.5); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };

export function formeDuJour(jours, r) {
  r = R(r);
  const j = parDate(jours);
  if (!j.length) return { score: null, facteur: 1.0, texte: "Pas de données de santé aujourd'hui.", avis: AVIS };
  const d = j[j.length - 1], prec = j.slice(-8, -1);
  let score = 100; const rem = [];
  if (d.sommeil_h != null) {
    const manque = Math.max(0.0, r.sommeil_cible_h - d.sommeil_h);
    score -= pyInt(manque * 12 + 0.5);
    if (manque >= 1) rem.push(`sommeil court (${hm(d.sommeil_h)})`);
  }
  for (const [cle, sens, nom] of [['fc_repos', 1, 'fréquence cardiaque au repos un peu haute'], ['hrv', -1, 'variabilité cardiaque un peu basse']]) {
    const base = moyenne(prec.filter((x) => x[cle] != null).map((x) => x[cle]));
    if (base && d[cle] != null && sens * (d[cle] - base) > 0.1 * base) { score -= 15; rem.push(nom); }
  }
  score = Math.max(0, Math.min(100, score));
  const facteur = score >= 60 ? 1.0 : score >= 40 ? 0.75 : 0.5;
  const etat = score >= 75 ? 'bonne' : score >= 60 ? 'correcte' : score >= 40 ? 'moyenne' : 'basse';
  let texte = `Forme ${etat}` + (rem.length ? ` : ${rem.join(', ')}.` : '.');
  if (facteur < 1) texte += ` Révisions allégées (×${String(facteur).replace('.', ',')}).`;
  return { score, facteur, texte, avis: AVIS };
}

export function seanceDuJour(recup, derniers, r) {
  r = R(r);
  const prets = GROUPES.filter((g) => recup[g] >= r.recup_min)
    .sort((a, b) => cmp(derniers[a] || '', derniers[b] || '') || recup[b] - recup[a] || cmp(a, b));
  if (!prets.length || Math.max(...Object.values(recup)) < r.recup_repos)
    return { type: 'repos actif', groupes: [], exercices: ['marche de 30 minutes', 'étirements doux'], texte: 'Repos actif aujourd\'hui : marche et étirements.', avis: AVIS };
  const choix = prets.slice(0, 2), ex = choix.flatMap((g) => PROGRAMME[g]);
  return { type: 'renforcement', groupes: choix, exercices: ex, texte: `Séance du jour : ${choix.join(' et ')} (${ex.join(', ')}), à votre rythme.`, avis: AVIS };
}

export function progression(seances) {
  const sem = {};
  for (const s of seances) {
    const n = jourNum(s.date.slice(0, 10)), lundi = isoJour(n - ((((n + 3) % 7) + 7) % 7));
    sem[lundi] = (sem[lundi] || 0) + Object.values(s.groupes).reduce((a, v) => a + v * (s.intensite ?? 2), 0);
  }
  return Object.keys(sem).sort().map((k) => ({ semaine: k, volume: sem[k] }));
}
