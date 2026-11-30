// Le briefing du matin — jumeau de noyau/regions/briefing.py. La notification ne contient que des nombres.
import * as T from './ton.js';

export const AVIS_MEDICAL = "Ceci n'est pas un avis médical.";
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const s = (n) => (n > 1 ? 's' : '');

export const de = (mot) => ("aeiouyéèêàâîïôûh".includes((mot[0] || '').toLowerCase()) ? "d'" : 'de ') + mot;
export function pointsAttention(e) {
  const pts = [];
  if (e.preparation) pts.push([0, e.preparation]);
  for (const c of [...(e.controles || [])].sort((a, b) => a.dans_jours - b.dans_jours || cmp(a.matiere, b.matiere)))
    if (c.dans_jours <= 3) pts.push([0, `Contrôle ${de(c.matiere)} dans ${c.dans_jours} jour${s(c.dans_jours)}.`]);
  for (const a of e.alertes || []) pts.push([1, a]);
  if (e.a_valider) pts.push([2, `${e.a_valider} proposition(s) attendent votre validation.`]);
  if (e.a_relire) pts.push([3, `${e.a_relire} passage(s) ⚠ à relire.`]);
  return pts.map((p, i) => [...p, i]).sort((a, b) => a[0] - b[0] || a[2] - b[2]).map((p) => p[1]).slice(0, 3);
}
export function construire(e, ton = 'monsieur') {
  const jour = e.date;
  const lignes = [`# Briefing du ${jour.slice(8, 10)}/${jour.slice(5, 7)}`, '', T.phrase('briefing', ton, jour), ''];
  const agenda = [...(e.agenda || [])].sort((a, b) => cmp(a.debut, b.debut)), seances = [...(e.seances || [])].sort((a, b) => cmp(a.debut, b.debut));
  lignes.push('## Agenda', '', ...(agenda.length ? agenda.map((x) => `- ${x.debut.slice(11, 16)} · ${x.titre}`) : ['- Rien de prévu.']), '');
  lignes.push('## Séances de révision', '', ...(seances.length ? seances.map((x) => `- ${x.debut.slice(11, 16)} · ${x.matiere} (${x.type})`) : ["- Aucune aujourd'hui."]), '');
  const pts = pointsAttention(e);
  lignes.push("## Points d'attention", '', ...(pts.length ? pts.map((p) => `- ${p}`) : ['- ' + T.phrase('rien', ton, jour)]), '');
  const idees = e.idees || [];
  lignes.push('## Idées de la nuit', '', ...(idees.length ? idees.map((i) => `- ${i.projet} : ${i.idee}`) : ["- Pas d'idée gardée cette nuit."]), '');
  if (e.forme) lignes.push('## Forme du jour', '', e.forme.texte, '', `*${AVIS_MEDICAL}*`, '');
  if (e.veille && e.veille.length) lignes.push('## Veille', '', ...e.veille.slice(0, 5).map((v) => `- ${v.theme} : ${v.titre}`), '');
  const na = agenda.length, ns = seances.length, np = pts.length;
  const texte = T.tonValide(ton) === 'monsieur' ? `Votre briefing est prêt, Monsieur : ${na} rendez-vous, ${ns} séance${s(ns)}, ${np} point${s(np)} d'attention.`
    : `Briefing prêt : ${na} rendez-vous, ${ns} séance${s(ns)}, ${np} point${s(np)} d'attention.`;
  const urgent = (e.controles || []).some((c) => c.dans_jours <= 1);
  return { titre: `Briefing ${jour}`, note: lignes.join('\n').replace(/\s+$/, '') + '\n', notification: { niveau: urgent ? 'a_voir' : 'info', texte }, points: pts };
}
