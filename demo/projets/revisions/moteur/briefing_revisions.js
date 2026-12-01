// Contribution du projet Révisions au briefing général — jumeau de projets/revisions/planification/briefing_revisions.py.
// Le briefing du noyau ne connaît ni les séances ni les contrôles : le projet lui donne section, points, compteur, urgence.
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const s = (n) => (n > 1 ? 's' : '');

export const de = (mot) => ("aeiouyéèêàâîïôûh".includes((mot[0] || '').toLowerCase()) ? "d'" : 'de ') + mot;
export function contribution(seances, controles) {
  const se = [...(seances || [])].sort((a, b) => cmp(a.debut, b.debut));
  const co = [...(controles || [])].sort((a, b) => a.dans_jours - b.dans_jours || cmp(a.matiere, b.matiere));
  return {
    sections: [{ titre: 'Séances de révision', vide: "Aucune aujourd'hui.", lignes: se.map((x) => `${x.debut.slice(11, 16)} · ${x.matiere} (${x.type})`) }],
    points: co.filter((c) => c.dans_jours <= 3).map((c) => [0, `Contrôle ${de(c.matiere)} dans ${c.dans_jours} jour${s(c.dans_jours)}.`]),
    resume: [{ n: se.length, mot: 'séance' }],
    urgent: co.some((c) => c.dans_jours <= 1),
  };
}
export function entree(e) {
  const reste = Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'seances' && k !== 'controles'));
  return { ...reste, projets: [contribution(e.seances, e.controles), ...(reste.projets || [])] };
}
