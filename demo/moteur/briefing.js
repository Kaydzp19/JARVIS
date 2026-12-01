// Le briefing du matin — jumeau de noyau/regions/briefing.py. La notification ne contient que des nombres.
// Les projets (paquets) ajoutent leurs sections, points et compteurs : le briefing reste général.
import * as T from './ton.js';

export const AVIS_MEDICAL = "Ceci n'est pas un avis médical.";
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const s = (n) => (n > 1 ? 's' : '');

export function pointsAttention(e) {
  const pts = (e.projets || []).flatMap((p) => (p.points || []).map((x) => [x[0], x[1]]));
  for (const a of e.alertes || []) pts.push([1, a]);
  if (e.a_valider) pts.push([2, `${e.a_valider} proposition(s) attendent votre validation.`]);
  if (e.a_relire) pts.push([3, `${e.a_relire} passage(s) ⚠ à relire.`]);
  return pts.map((p, i) => [...p, i]).sort((a, b) => a[0] - b[0] || a[2] - b[2]).map((p) => p[1]).slice(0, 3);
}
export function construire(e, ton = 'monsieur') {
  const jour = e.date;
  const lignes = [`# Briefing du ${jour.slice(8, 10)}/${jour.slice(5, 7)}`, '', T.phrase('briefing', ton, jour), ''];
  const agenda = [...(e.agenda || [])].sort((a, b) => cmp(a.debut, b.debut)), projets = e.projets || [];
  lignes.push('## Agenda', '', ...(agenda.length ? agenda.map((x) => `- ${x.debut.slice(11, 16)} · ${x.titre}`) : ['- Rien de prévu.']), '');
  for (const sec of projets.flatMap((p) => p.sections || [])) lignes.push(`## ${sec.titre}`, '', ...(sec.lignes.length ? sec.lignes.map((x) => `- ${x}`) : [`- ${sec.vide}`]), '');
  const pts = pointsAttention(e);
  lignes.push("## Points d'attention", '', ...(pts.length ? pts.map((p) => `- ${p}`) : ['- ' + T.phrase('rien', ton, jour)]), '');
  const idees = e.idees || [];
  lignes.push('## Idées de la nuit', '', ...(idees.length ? idees.map((i) => `- ${i.projet} : ${i.idee}`) : ["- Pas d'idée gardée cette nuit."]), '');
  if (e.forme) lignes.push('## Forme du jour', '', e.forme.texte, '', `*${AVIS_MEDICAL}*`, '');
  if (e.veille && e.veille.length) lignes.push('## Veille', '', ...e.veille.slice(0, 5).map((v) => `- ${v.theme} : ${v.titre}`), '');
  const na = agenda.length, np = pts.length;
  const comptes = projets.flatMap((p) => p.resume || []).map((r) => `${r.n} ${r.mot}${s(r.n)}, `).join('');
  const fin = `${na} rendez-vous, ${comptes}${np} point${s(np)} d'attention.`;
  const texte = T.tonValide(ton) === 'monsieur' ? `Votre briefing est prêt, Monsieur : ${fin}` : `Briefing prêt : ${fin}`;
  const urgent = projets.some((p) => p.urgent);
  return { titre: `Briefing ${jour}`, note: lignes.join('\n').replace(/\s+$/, '') + '\n', notification: { niveau: urgent ? 'a_voir' : 'info', texte }, points: pts };
}
