// Le rêve du coffre de révisions — jumeau de projets/revisions/seances/reve_revisions.py (code seul, aucune IA).
import { TITRE_CHAPITRE, chapitresExistants, estConflit, norm } from './seance.js';

const DEF = /^([^:\n]{2,40}?) : (.+)$/;
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const nomSans = (ch) => ch.slice(ch.lastIndexOf('/') + 1).slice(0, -3);

export function pointsFaibles(historique, notes, matieres) {
  const res = new Map();
  for (const h of historique) if (!h.fait || h.ressenti === 'difficile') {
    const k = JSON.stringify([h.matiere, h.chapitre]);
    if (!res.has(k)) res.set(k, []);
    res.get(k).push(!h.fait ? 'séance pas faite' : 'ressenti difficile');
  }
  const faibles = [...res.entries()].sort((a, b) => cmp(a[0], b[0])).map(([k, r]) => { const [m, c] = JSON.parse(k); return { matiere: m, chapitre: c, raisons: [...new Set(r)].sort(cmp) }; });
  for (const [pronote, dossier] of Object.entries(matieres).sort((a, b) => cmp(a[0], b[0]))) {
    const ns = notes.filter((n) => n.matiere === pronote);
    if (!ns.length) continue;
    const el = ns.reduce((s, n) => s + n.note * 20.0 / n.sur, 0) / ns.length, cl = ns.reduce((s, n) => s + n.moyenne_classe * 20.0 / n.sur, 0) / ns.length;
    if (el < cl) faibles.push({ matiere: dossier, chapitre: null, raisons: ['résultats sous la moyenne de la classe'] });
  }
  return faibles;
}
function definitions(texte) {
  const res = {};
  for (const l of texte.split('\n')) {
    const t = l.trim().replace(/^[> ]+/, '').replace(/\s\^[pt][\w-]+$/, ''), m = DEF.exec(t);
    if (m && m[1].split(/\s+/).filter(Boolean).length <= 4 && !/^(exemple|attention|méthode|règle|formule|données)/i.test(m[1])) res[norm(m[1])] = [m[1], m[2].trim()];
  }
  return res;
}
export function doublonsContradictions(fichiers, matiere) {
  const chemins = new Set(fichiers.map((f) => f.chemin));
  const cours = [...fichiers].sort((a, b) => cmp(a.chemin, b.chemin)).filter((f) => f.chemin.startsWith(matiere + '/') && !f.marqueur_icloud
    && !estConflit(f.chemin, chemins) && !TITRE_CHAPITRE.test(nomSans(f.chemin)));
  const vus = {}, res = [];
  for (const f of cours) {
    const defs = definitions(f.texte);
    for (const k of Object.keys(defs).sort(cmp)) {
      const [terme, d] = defs[k];
      if (k in vus && vus[k][0] !== f.chemin) { const a = new Set(norm(d).split(' ')), b = new Set(norm(vus[k][1]).split(' ')), inter = [...a].filter((x) => b.has(x)).length, uni = new Set([...a, ...b]).size;
        res.push({ terme, fichiers: [vus[k][0], f.chemin], genre: inter / Math.max(1, uni) >= 0.6 ? 'doublon' : 'contradiction (à vérifier)' }); }
      else vus[k] = [f.chemin, d];
    }
  }
  return res;
}
const corps = (t) => { if (t.startsWith('---\n')) { const f = t.indexOf('\n---', 4); if (f > 0) return t.slice(f + 4); } return t; };
export function liensManquants(fichiers, matiere, minCommuns = 2) {
  const ex = chapitresExistants(fichiers, matiere);
  const parTitre = Object.fromEntries(fichiers.filter((f) => f.chemin.startsWith(matiere + '/')).map((f) => [nomSans(f.chemin), f]));
  let mots = Object.fromEntries(ex.filter((t) => t in parTitre).map((t) => [t, new Set(norm(corps(parTitre[t].texte)).split(' ').filter((w) => w.length >= 6))]));
  const vals = Object.values(mots);
  if (vals.length >= 3) {
    const partout = new Set([...vals[0]].filter((w) => vals.every((m) => m.has(w))));
    mots = Object.fromEntries(Object.entries(mots).map(([t, m]) => [t, new Set([...m].filter((w) => !partout.has(w)))]));
  }
  const res = [];
  ex.forEach((a, i) => ex.slice(i + 1).forEach((b) => {
    if (!(a in mots) || !(b in mots)) return;
    const communs = [...mots[a]].filter((w) => mots[b].has(w)).sort(cmp);
    const lie = parTitre[a].texte.includes(`[[${b}]]`) || parTitre[b].texte.includes(`[[${a}]]`);
    if (communs.length >= minCommuns && !lie) res.push({ a, b, communs: communs.slice(0, 5) });
  }));
  return res;
}
export function rever(plan, historique, fichiers, pronote, matieres, demain) {
  const dossiers = [...new Set(Object.values(matieres))].sort(cmp);
  return { points_faibles: pointsFaibles(historique, pronote.notes || [], matieres),
    liens_manquants: dossiers.flatMap((d) => liensManquants(fichiers, d)),
    doublons_contradictions: dossiers.flatMap((d) => doublonsContradictions(fichiers, d).map((x) => ({ ...x, matiere: d }))),
    a_preparer: (plan.seances || []).filter((s) => s.debut.startsWith(demain) && s.statut === 'prevue').map((s) => s.id) };
}
