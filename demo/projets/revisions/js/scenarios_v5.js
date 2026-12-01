// Scénarios rejouables V5 (données FICTIVES) : chacun montre une règle du Réviseur, des blocs du calendrier ou de la
// prédiction des contrôles, rejouée par les vrais moteurs (les mêmes qu'en Python). Pur : testé dans Node.
import * as RV from '../moteur/reviseur.js';
import * as PR from '../moteur/prediction.js';
import { creerAtelierReviseur, NOMS } from './traitement.js';
import { creerPlanning } from './planning.js';

export function jouerScenariosV5(fix, E) {
  const res = [], jouer = (titre, f) => { try { const [ok, detail] = f(); res.push({ titre, ok: !!ok, detail }); } catch (e) { res.push({ titre, ok: false, detail: e.message }); } };
  const atelier = () => { const a = creerAtelierReviseur(fix); NOMS.forEach((n) => a.deposer(n, '2026-12-01T18:00')); return a; };
  jouer('Réviseur : déposé le soir, rien avant la nuit', () => { const a = atelier(); const r = a.tour('2026-12-01T21:00'); return [r.length === 0, 'file en attente jusqu’à la nuit']; });
  jouer('Réviseur : « Traiter maintenant » = un document', () => { const a = atelier(); return [a.tour('2026-12-01T21:00', true).length === 1, 'un seul gros modèle à la fois']; });
  jouer('Réviseur : déposé deux fois = traité une fois', () => { const a = atelier(); return [a.deposer(NOMS[0], '2026-12-01T19:00') === false, 'reconnu par son empreinte']; });
  jouer('Réviseur : un schéma sans texte va dans « À classer »', () => { const a = atelier(); while (a.tour('2026-12-02T01:00').length); const e = a.file.find((x) => x.type === 'capture'); return [e.statut === 'a_classer', `${e.nom} → ${e.dossier}`]; });
  jouer('Réviseur : 3 fichiers du même chapitre = une seule note', () => { const a = atelier(); while (a.tour('2026-12-02T01:00').length); const n = Object.values(a.notes); return [n.length === 1 && n[0].note.fichiers.length === 3, `${n[0].note.fichiers.length} fichiers, couverture ${Math.round(n[0].couverture.taux * 100)} %`]; });
  jouer('Réviseur : passage illisible → « à relire », jamais validé', () => { const a = atelier(); while (a.tour('2026-12-02T01:00').length); const e = a.file.find((x) => x.type === 'photo'); return [e.statut === 'a_relire', `${a.relecture().length} passage(s) à vérifier`]; });
  jouer('Réviseur : compression jamais avant 30 jours', () => { const a = atelier(); while (a.tour('2026-12-02T01:00').length); const p = RV.planCompression(a.file, '2026-12-10T03:00'); return [p.every((x) => x.etat === 'annulable'), `${p.length} original(aux) encore annulable(s)`]; });
  jouer('Réviseur : séance depuis les sources = 10 + 50 min', () => { const a = atelier(); while (a.tour('2026-12-02T01:00').length); const s = RV.seanceDepuisSources(Object.values(a.notes)[0].note, 60); return [s.quiz === 10 && s.exercices_min === 50, `${s.questions.length} questions, ${s.exercices.length} exercices cités`]; });
  const P = creerPlanning(E);
  jouer('Blocs : rien hors de ton calendrier « Révisions »', () => { const u = new Set(P.creneaux.map((c) => c.uid)); return [P.plan.affectations.every((x) => u.has(x.uid)), `${P.plan.affectations.length} blocs remplis`]; });
  jouer('Blocs : contrôle avancé → une ligne + Annuler', () => { const l = P.changer('controle'); const ok = !l.includes('\n'); P.annuler(); return [ok, l]; });
  jouer('Prédiction : annonce Pronote = quasi certain', () => { const p = PR.predireTout(E.predictions).find((x) => x.matiere === 'Espagnol'); return [p.semaines[0].p >= 0.9, `${Math.round(p.semaines[0].p * 100)} %`]; });
  jouer('Prédiction : meilleure qu’une prédiction naïve', () => { const pr = PR.predireTout(E.predictions), v = PR.veriteSemaines(E.predictions); return [PR.brier(pr, v) < PR.brierReference(v), `Brier ${PR.brier(pr, v)} contre ${PR.brierReference(v)}`]; });
  return res;
}
