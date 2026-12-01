// Pages « Créneaux », « Prédictions » (rubrique Planification) et « Par matière » (rubrique Progression) du projet
// Révisions, sur l'élève FICTIF (donnees/eleve/). Calculs : moteur/creneaux.js, moteur/prediction.js,
// moteur/progression.js (jumeaux du Python, testés dans Node). Rien n'est créé hors des blocs du calendrier existant.
import * as C from '../moteur/creneaux.js';
import * as PG from '../moteur/progression.js';
import * as PR from '../moteur/prediction.js';

export const MAINTENANT = '2026-11-30T07:00';
const NOM_CAL = 'Révisions';
const jj = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const hh = (iso) => iso.slice(11, 16).replace(':', ' h ');

export async function chargerEleve() {
  const lire = async (f) => (await fetch(new URL(`../donnees/eleve/${f}`, import.meta.url))).json();
  const [pronote, agenda, profils, historique, predictions] = await Promise.all(['pronote.json', 'agenda.json', 'profils.json', 'historique.json', 'predictions.json'].map(lire));
  return { pronote, agenda, profils: profils.profils, historique: historique.seances, predictions };
}

/** L'état du planning de démo (pur : testé dans Node). */
export function creerPlanning(E) {
  const noms = Object.fromEntries(E.agenda.calendriers.map((c) => [c.id, c.nom]));
  const ev = E.agenda.evenements.map((e) => ({ ...e, calendrier_nom: noms[e.calendrier] }));
  const etat = { pronote: E.pronote, creneaux: C.creneauxRevision(ev, NOM_CAL, MAINTENANT), plan: null, avant: null, ligne: null, annulees: new Set() };
  const calculer = (precedent = null) => C.remplir(etat.creneaux, C.besoins(etat.pronote, E.profils, E.historique, MAINTENANT.slice(0, 10)), E.profils, etat.pronote, MAINTENANT, undefined, undefined, precedent);
  etat.plan = calculer();
  /** Un changement arrive (contrôle avancé, créneau supprimé par l'élève) : réorganisation seule, dans les blocs, en UNE ligne. */
  etat.changer = (quoi) => {
    const pAvant = etat.pronote, cAvant = etat.creneaux;
    if (quoi === 'controle') etat.pronote = { ...etat.pronote, evaluations: etat.pronote.evaluations.map((e) => (e.matiere === 'MATHEMATIQUES' ? { ...e, date: '2026-12-02' } : e)) };
    if (quoi === 'creneau') etat.creneaux = etat.creneaux.filter((c) => c.uid !== 'rev-02');
    etat.avant = { plan: etat.plan, pronote: pAvant, creneaux: cAvant };
    const nouveau = calculer(etat.plan);
    const lignes = C.expliquer(etat.plan, nouveau, C.causes(pAvant, etat.pronote, cAvant, etat.creneaux), etat.creneaux);
    etat.plan = nouveau;
    etat.ligne = lignes[0] || 'Rien à changer.';
    return etat.ligne;
  };
  /** « Annuler » : le planning d'avant revient tel quel. */
  etat.annuler = () => { if (etat.avant) { etat.plan = etat.avant.plan; etat.pronote = etat.avant.pronote; etat.creneaux = etat.avant.creneaux; etat.avant = null; etat.ligne = 'Changement annulé.'; } };
  etat.predictions = () => PR.predireTout(E.predictions);
  etat.preparees = () => PR.seancesAPreparer(etat.predictions(), E.predictions.aujourd_hui).filter((s) => !etat.annulees.has(s.matiere));
  etat.progression = () => {
    const m = PG.maitrise(E.historique, E.pronote.chapitres, MAINTENANT.slice(0, 10));
    return { maitrise: m, courbes: PG.courbes(E.pronote), predictions: PG.predictions(E.pronote, m, etat.plan.affectations, MAINTENANT.slice(0, 10)) };
  };
  return etat;
}

function courbe(points, el) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 240 70'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'notes dans le temps');
  if (points.length) {
    const xs = points.map((_, i) => 10 + (220 * i) / Math.max(1, points.length - 1)), ys = points.map((p) => 62 - (54 * p.note) / 20);
    const l = document.createElementNS(NS, 'polyline'); l.setAttribute('points', xs.map((x, i) => `${x},${ys[i]}`).join(' '));
    l.setAttribute('fill', 'none'); l.setAttribute('stroke', 'currentColor'); l.setAttribute('stroke-width', '2'); s.appendChild(l);
  }
  const d = el('div', 'courbe'); d.appendChild(s); return d;
}

export function pagesPlanning({ el, bouton, carte, table, rendre }, P) {
  return {
    creneaux() {
      const a = P.plan.affectations;
      const ligne = P.ligne ? el('p', 'message ' + (P.avant ? 'ko' : 'ok'), P.ligne) : null;
      return [carte('Ton calendrier « Révisions » : JARVIS remplit tes blocs',
        el('p', 'meta', 'Il ne crée rien en dehors de tes blocs et ne touche à aucun autre calendrier. Séance : un sixième de quiz, cinq sixièmes d’exercices.'),
        ligne, P.avant ? bouton('Annuler', () => { P.annuler(); rendre(); }, 'action ko') : null,
        table(['bloc', 'matière', 'chapitre', 'durée', 'déroulé', 'pourquoi'], a.map((x) => [`${jj(x.debut)} ${hh(x.debut)}`, x.matiere, x.chapitre, `${x.duree} min`,
          x.seance.parties.map((p) => `${p.minutes} min ${p.nom.split(' :')[0].toLowerCase()}`).join(' + '), x.raison])),
        el('p', 'meta', 'Essayer un changement :'),
        bouton('Le contrôle de maths est avancé', () => { P.changer('controle'); rendre(); }),
        bouton('Je supprime un bloc', () => { P.changer('creneau'); rendre(); }))];
    },
    predictions() {
      const pr = P.predictions(), prep = P.preparees();
      const frises = pr.map((p) => {
        const ligne = el('div', 'frise');
        ligne.appendChild(el('b', '', p.matiere));
        p.semaines.forEach((s) => { const c = el('span', 'case' + (s.p >= PR.PREDICTION.seuil ? ' probable' : ''), `${jj(s.debut)} · ${Math.round(s.p * 100)} %`); c.style.setProperty('--p', s.p); ligne.appendChild(c); });
        ligne.appendChild(el('small', 'meta', p.date_probable ? `vers le ${jj(p.date_probable)} · ${p.raison}` : 'aucun indice'));
        return ligne;
      });
      return [carte('Contrôles probables (4 semaines)', el('p', 'meta', PR.METHODE), ...frises),
        carte('Séances préparées', ...(prep.length ? prep.map((s) => { const p = el('p', '', s.ligne + ' '); p.appendChild(bouton('Annuler', () => { P.annulees.add(s.matiere); rendre(); }, 'action ko')); return p; })
          : [el('p', '', 'Aucune : rien au-dessus du seuil dans les 14 jours.')]))];
    },
    progression() {
      const g = P.progression();
      const maitrise = Object.entries(g.maitrise).sort().map(([mat, x]) => [mat, x.statut, Object.entries(x.chapitres).map(([c, y]) => `${c} : ${y.statut}`).join(' · ')]);
      const courbes = Object.entries(g.courbes).sort().map(([mat, c]) => { const d = el('div', 'rangee'); d.appendChild(el('b', '', mat)); d.appendChild(courbe(c.points, el)); return d; });
      return [carte('Maîtrise par matière et par chapitre', table(['matière', 'état', 'chapitres'], maitrise)),
        carte('Notes dans le temps', ...courbes),
        carte('Prêt pour le prochain contrôle ?', table(['matière', 'date', 'prêt à', 'à faire'], g.predictions.map((x) => [x.matiere, jj(x.date), `${x.pret} %`, x.a_faire.join(' ; ')])),
          el('p', 'meta', PG.METHODE))];
    },
  };
}
