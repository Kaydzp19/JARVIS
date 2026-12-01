// Les calculs du Laboratoire propres au projet Révisions (lecture du manuscrit, étapes du dépôt, révisions actives).
// Le vrai moteur, testé dans Node ; la page générale du Laboratoire les reçoit par l'extension du projet.
import * as DP from '../moteur/depot.js';
import { creerMonde } from '../../../js/monde.js';
import { reglages } from '../../../moteur/commun.js';
import * as EXT from '../extension.js';

/** 15. Lecture : taux d'erreur, erreurs silencieuses et « à vérifier », avec tous les leviers, sans chacun, sans aucun. */
export function lecture(docs, dico, r, consentement = true) {
  const mesurer = (rr) => {
    const autres = [], tot = { mots: 0, erreurs: 0, silencieuses: 0, incertains: 0, cloud: 0 }, photo = {};
    for (const doc of docs.slice().sort((a, b) => DP.ORDRE_TYPES[a.type] - DP.ORDRE_TYPES[b.type])) {
      const ctx = DP.contexteLecture(doc, ['La photosynthèse', 'Biologie cellule respiration'], autres, dico);
      const lec = DP.lireDocument(doc, ctx, rr, false, consentement);
      autres.push(DP.texteLu(lec));
      const m = DP.mesureLecture(lec);
      for (const k of Object.keys(tot)) tot[k] += m[k];
      if (doc.type === 'photo') Object.assign(photo, m);
    }
    return { tous_docs: { ...tot, taux_erreur: tot.erreurs / tot.mots, taux_incertains: tot.incertains / tot.mots }, photo };
  };
  const tous = Object.fromEntries(DP.LEVIERS.map((k) => [k, true]));
  return {
    lignes: [{ nom: 'les 7 leviers', ...mesurer(reglages(tous)) }, { nom: 'aucun levier', ...mesurer(reglages(Object.fromEntries(DP.LEVIERS.map((k) => [k, false])))) },
      ...DP.LEVIERS.map((k) => ({ nom: `sans ${DP.NOMS_LEVIERS[k]}`, ...mesurer(reglages({ ...tous, [k]: false })) })),
      ...DP.LEVIERS.map((k) => ({ nom: `seulement ${DP.NOMS_LEVIERS[k]}`, ...mesurer(reglages({ ...Object.fromEntries(DP.LEVIERS.map((x) => [x, false])), [k]: true })) }))],
    choisi: mesurer(r),
  };
}

/** 16. Les étapes du dépôt : couverture, statut, questions à réponse connue avant / après. */
export function pipeline(d, docs, dico, questions, r) {
  const m = creerMonde(d, { heure: '09:00', reglages: r, extensions: [EXT] });
  const cree = m.deposer(docs, dico);
  return { documents: cree.map((x) => ({ nom: x.doc.nom, couverture: x.couverture ? x.couverture.taux : null, statut: x.statut,
    incertains: x.mesure.incertains, restructure: !!x.rs })), questions: m.mesurerDocuments(questions) };
}

/** 17. Révisions actives : cartes tirées des fiches, et calendrier de répétition espacée. */
export function revisions(docs, dico) {
  const autres = [], cartes = [];
  for (const doc of docs.slice().sort((a, b) => DP.ORDRE_TYPES[a.type] - DP.ORDRE_TYPES[b.type])) {
    const lec = DP.lireDocument(doc, DP.contexteLecture(doc, ['La photosynthèse'], autres, dico), {}, false, true);
    autres.push(DP.texteLu(lec));
    const segs = DP.transcrire(doc, lec);
    cartes.push(...DP.cartes(doc, DP.restructurer(doc, segs)));
  }
  const calendrier = [];
  let s = 1, jour = 0;
  for (let k = 0; k < 6; k++) { jour += s; calendrier.push(Math.round(jour * 10) / 10); s = DP.prochaineRevision(s, true); }
  return { cartes, calendrier };
}
