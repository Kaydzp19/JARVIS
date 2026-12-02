// EXTENSION de démo du projet Révisions : tout ce que la démo générale montrait du projet (dépôt de cours, relecture,
// correction, révisions du jour, cartes du Laboratoire, scénarios, contribution au briefing de « Réglages ») vit ici.
// La démo générale ne l'importe jamais : elle la charge à la demande (js/extensions.js, d'après donnees/projets.json)
// et lui passe ses outils publics (ctx). Données FICTIVES uniquement.

import * as A from '../../moteur/amygdale.js';
import * as DG from '../../moteur/digestion.js';
import * as L from '../../moteur/langage.js';
import * as N from '../../moteur/neocortex.js';
import { normaliser } from '../../js/outils.js';
import { creerMonde } from '../../js/monde.js';
import * as DP from './moteur/depot.js';
import * as BRR from './moteur/briefing_revisions.js';
import * as LR from './js/labo_revisions.js';
import depot from './scenes/depot.js';
import relecture from './scenes/relecture.js';
import correction from './scenes/correction.js';
import reviser from './scenes/reviser.js';

export const id = 'revisions';
export const projet = 'Révisions';
export const PROJET_REVISIONS = projet;
/** Réglages propres au projet (ajoutés aux réglages généraux, jamais écrits dans le noyau). */
export const reglages = { revisions_actives: false };
export const scenes = { depot, relecture, correction, reviser };
export const NOMS_DEPOT = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];

const lireJson = async (f) => (await fetch(new URL(`./donnees/${f}`, import.meta.url))).json();
let cacheFix = null;
/** Les 4 documents fictifs à vérité connue, le dictionnaire d'exemple et les 10 questions. */
export async function fixturesDepot() {
  if (!cacheFix) {
    cacheFix = { docs: await Promise.all(NOMS_DEPOT.map((n) => lireJson(`depot/${n}.json`))), dico: await lireJson('depot/dictionnaire_exemple.json'),
      questions: (await lireJson('depot/questions.json')).questions };
  }
  return cacheFix;
}

// ------------------------------------------------------------------ le monde : dépôt de documents (agent « Réviseur »)
/** ctx : { r, modele, aujourdHui, etat (lecture/écriture), parId, noter } — les outils publics du monde général. */
export function etendreMonde(ctx) {
  const { r, modele, aujourdHui, parId, noter } = ctx;
  const documents = [];
  const dictionnaire = { abreviations: {}, corrections: [] };
  let consentement = {};
  const motsCles = () => new Set(documents.flatMap((d) => (d.rs ? d.rs.glossaire.map((g) => DP.cle(g.terme)) : [])));
  function prochesDe(texte, p) {
    const v = modele.vecteur(texte);
    return ctx.etat.notes.filter((n) => n.projet === p && !n.quarantaine)
      .map((n) => [n, L.cosinus(v, modele.vecteur(n.titre + ' ' + n.texte))]).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id).slice(0, 3).map((x) => x[0].titre);
  }
  function deposer(docs, dico = null) {
    if (dico) Object.assign(dictionnaire.abreviations, dico.abreviations || {});
    const p = PROJET_REVISIONS, lus = {};
    const valides = ctx.etat.notes.filter((n) => n.projet === p && !n.quarantaine);
    const vocab = valides.map((n) => n.titre).concat([...new Set(docs.map((d) => d.chapitre))]);
    const cree = [];
    for (const doc of docs.slice().sort((a, b) => (DP.ORDRE_TYPES[a.type] - DP.ORDRE_TYPES[b.type]) || (a.nom < b.nom ? -1 : 1))) {
      if (documents.some((d) => d.doc.nom === doc.nom)) continue;                     // empreinte connue : doublon
      const cours = doc.matiere + '|' + doc.chapitre;
      const lc = DP.contexteLecture(doc, vocab, lus[cours] || [], dictionnaire);
      const lecture = DP.lireDocument(doc, lc, r, false, !!consentement[doc.matiere]);
      (lus[cours] = lus[cours] || []).push(DP.texteLu(lecture));
      const segs = DP.transcrire(doc, lecture);
      const proches = prochesDe(segs.map((s) => s.brut).join(' '), p);
      const rs = r.dep_restructurer ? DP.restructurer(doc, segs, proches, r) : null;
      const cov = rs && r.dep_couverture ? DP.couverture(segs, rs) : null;
      const statut = DP.validationAuto(segs, r) ? 'validée' : 'à relire';
      const etat = ctx.etat;
      const base = Math.max(...etat.notes.map((n) => n.id)) + 1;
      const nT = { id: base, projet: p, titre: DP.titreTranscription(doc), texte: segs.map((s) => DP.nettoyerMarques(s.texte)).join('\n'),
        date: doc.date, origine: 'agent', importance: null, sensible: false, quarantaine: statut !== 'validée', echeance: null, liens: [], nature: 'transcription' };
      const nouvelles = [nT];
      let nR = null;
      if (rs) {
        nR = { id: base + 1, projet: p, titre: DP.titreRestructure(doc), texte: [...rs.fiche, ...rs.glossaire.map((g) => `${g.terme} : ${g.definition}`)].map(DP.nettoyerMarques).join('\n'),
          date: doc.date, origine: 'agent', importance: 0.6, sensible: false, quarantaine: statut !== 'validée', echeance: null,
          liens: proches.concat([nT.titre]), nature: 'restructure' };
        nouvelles.push(nR);
      }
      const md_t = DP.mdTranscription(doc, segs, DP.titreRestructure(doc), statut), md_r = rs ? DP.mdRestructure(doc, rs, segs, statut) : null;
      const sid = Math.max(0, ...etat.synapses.map((s) => s.id));
      const syn = r.dep_integrer && nR ? [nT.id, ...proches.map((t) => etat.notes.find((n) => n.titre === t && n.projet === p).id)]
        .map((b, k) => ({ id: sid + 1 + k, a: nR.id, b, poids: r.poids_initial * r.poids_synapse_quarantaine, epinglee: false, archivee: false, projet: p })) : [];
      if (r.dep_integrer) {
        ctx.etat = { ...etat, notes: etat.notes.concat(nouvelles), synapses: etat.synapses.concat(syn) };
        nouvelles.forEach((n) => parId.set(n.id, n));
      }
      const d = { doc, lecture, segs, rs, couverture: cov, statut, md_t, md_r, versions: [], modifiee_t: false, modifiee_r: false,
        notes: nouvelles.map((n) => n.id), mesure: DP.mesureLecture(lecture), source: `Sources/${doc.nom}` };
      documents.push(d); cree.push(d);
      noter(p, 'réviseur', `${doc.nom} → original + transcription + restructuré · couverture ${cov ? DP.pourcent(cov.taux) : '—'} % · ${d.mesure.incertains} [[!]]`);
    }
    return cree;
  }
  /** Les « à vérifier » à relire, les plus importants d'abord (mots-clés), puis les moins sûrs. */
  function aRelire() {
    const cles = motsCles(), liste = [];
    for (const d of documents) for (const s of d.segs) for (const i of s.incertitudes) {
      const vrai = d.lecture.find((x) => x.seg.id === s.id).mots[i.mot].vrai;
      liste.push({ doc: d.doc.nom, type: d.doc.type, seg: s.id, mot: i.mot, lu: i.lu, options: i.options, confiance: i.confiance,
        zone: s.zone, ligne: s.brut, image: vrai, important: cles.has(DP.cle(i.lu)) || i.options.some((o) => cles.has(DP.cle(o))) });
    }
    return liste.sort((a, b) => (b.important - a.important) || (a.confiance - b.confiance) || (a.doc < b.doc ? -1 : 1));
  }
  function regenerer(d) {
    d.segs = DP.transcrire(d.doc, d.lecture);
    if (d.rs) d.rs = DP.restructurer(d.doc, d.segs, d.rs.proches, r);
    if (d.rs) d.couverture = DP.couverture(d.segs, d.rs);
  }
  /** Relecture : Kayd choisit une option (ou écrit la bonne lecture). Transcription mise à jour, dictionnaire nourri. */
  function corriger(nomDoc, segId, motIndex, valeur) {
    const d = documents.find((x) => x.doc.nom === nomDoc);
    const mot = d.lecture.find((x) => x.seg.id === segId).mots[motIndex];
    const avant = d.md_t;
    d.versions.push({ role: 'transcription', md: avant, quand: 'avant relecture' });
    dictionnaire.corrections.push({ lu: mot.lu, correct: valeur, segment: segId, zone: d.segs.find((s) => s.id === segId).zone, image: d.source, matiere: d.doc.matiere });
    Object.assign(mot, { lu: valeur, incertain: false, options: [valeur], confiance: 1.0 });
    const rsAvant = d.rs;
    regenerer(d);
    d.md_t = DP.mdTranscription(d.doc, d.segs, DP.titreRestructure(d.doc), d.statut);
    const diffs = DP.differences(avant, d.md_t);
    const maj = rsAvant ? DP.miseAJourProposee(rsAvant, diffs, d.modifiee_r) : null;
    noter(PROJET_REVISIONS, 'kayd', `relecture : « ${valeur} » (${segId}, ${nomDoc}) · ajouté au dictionnaire`);
    if (aRelire().filter((x) => x.doc === nomDoc).length === 0 && d.statut !== 'validée') d.statut = 'validée';
    return { diffs, maj, dictionnaire: dictionnaire.corrections.length };
  }
  /** Kayd modifie lui-même une ligne de la Transcription dans Obsidian (scénario 11). */
  function modifierTranscription(nomDoc, segId, nouveauTexte) {
    const d = documents.find((x) => x.doc.nom === nomDoc);
    const avant = d.md_t;
    const apres = avant.split('\n').map((l) => (l.endsWith(` ^${segId}`) ? `${nouveauTexte} ^${segId}` : l)).join('\n')
      .replace('modifiee_par_kayd: non', 'modifiee_par_kayd: oui').replace('statut: à relire', 'statut: validée');
    d.versions.push({ role: 'transcription', md: avant, quand: 'version de JARVIS, gardée dans _jarvis/.versions/' });
    d.md_t = apres; d.modifiee_t = true; d.statut = 'validée';
    const diffs = DP.differences(avant, apres), apprises = DP.correctionsApprises(diffs);
    apprises.forEach((a) => dictionnaire.corrections.push({ ...a, zone: d.segs.find((s) => s.id === a.segment)?.zone ?? null, image: d.source, matiere: d.doc.matiere }));
    const maj = d.rs ? DP.miseAJourProposee(d.rs, diffs, d.modifiee_r) : null;
    let prop = null;
    if (maj && maj.changements.length) {
      const etat = ctx.etat;
      prop = { projet: PROJET_REVISIONS, id: etat.prochain_id, titre: `Mettre à jour le Restructuré de ${nomDoc}`, statut: 'en attente',
        notes: d.notes.slice(), raison: `transcription corrigée par Kayd (${maj.mode})`, acteur: 'agent:reviseur', jaune: true, details: maj.changements };
      ctx.etat = { ...etat, prochain_id: etat.prochain_id + 1, propositions: etat.propositions.concat([prop]) };
    }
    noter(PROJET_REVISIONS, 'kayd', `transcription modifiée (${segId}) : version précédente gardée, ${apprises.length} mot(s) appris`);
    return { avant: avant.split('\n').find((l) => l.endsWith(` ^${segId}`)), apres: `${nouveauTexte} ^${segId}`, diffs, apprises, maj, proposition: prop, versions: d.versions.length };
  }
  /** Les 10 questions à réponse connue : avant (sans les documents) et après intégration. */
  function mesurerDocuments(questions) {
    const etat = ctx.etat;
    const imp = A.importances(etat.notes, aujourdHui, undefined, r);
    const score = (notes) => {
      const vecs = N.vecteurs(notes, modele), par = new Map(notes.map((n) => [n.id, n]));
      return questions.filter((q) => DG.juste(q, DG.repondre(q, notes, etat.synapses, modele, aujourdHui, vecs, imp, r), par)).length;
    };
    const ids = new Set(documents.flatMap((d) => d.notes));
    return { avant: score(etat.notes.filter((n) => !ids.has(n.id))), apres: score(etat.notes), total: questions.length };
  }
  return Object.defineProperties({ deposer, aRelire, corriger, modifierTranscription, mesurerDocuments, dictionnaire }, {
    documents: { get: () => documents, enumerable: true },
    consentement: { set: (c) => { consentement = { ...c }; }, enumerable: true },
  });
}

// ------------------------------------------------------------------ la conversation de la démo (source)
const ROUTES = [['relecture', /relecture|a relire|relire/], ['reviser', /reviser|revision du jour|a reviser/]];
/** La route du projet pour une phrase (ou null) : testée juste après les routes « nuit » et « note privée ». */
export function router(texte) {
  const t = normaliser(texte);
  for (const [nom, rx] of ROUTES) if (rx.test(t)) return nom;
  return null;
}

/** ctx : { monde, afficher, affichages, rep } — les outils publics de la source générale. */
export function etendreSource(ctx) {
  const { monde, afficher, affichages, rep } = ctx;
  const itemsRelecture = () => monde.aRelire().map((x) => ({ doc: x.doc, type: x.type, seg: x.seg, mot: x.mot, lu: x.lu, options: x.options,
    confiance: x.confiance, ligne: x.ligne, image: x.image, important: x.important }));
  const evenementRelecture = () => afficher({ scene: 'relecture', titre: 'Relecture', projet: PROJET_REVISIONS, fermeture: 0,
    donnees: { items: itemsRelecture() } });
  const evenementDepot = (mesure) => afficher({ scene: 'depot', titre: 'Dépôt de documents', projet: PROJET_REVISIONS, fermeture: 0,
    donnees: { mesure, documents: monde.documents.map((d) => ({ nom: d.doc.nom, type: d.doc.type, segments: d.segs.length,
      sections: d.rs ? Object.values(d.rs.sections).filter((x) => x.length).length + 2 : null, couverture: d.couverture ? d.couverture.taux : null,
      incertains: d.segs.reduce((s, x) => s + x.incertitudes.length, 0), confiance: Math.min(...d.segs.map((x) => x.confiance)), statut: d.statut,
      rangement: `_jarvis/Revisions/${d.doc.matiere}/${d.doc.chapitre}/` })) },
    actions: [{ id: 'relecture', libelle: 'Relecture' }] });

  async function deposer() {
    const { docs, dico, questions } = await fixturesDepot();
    const cree = monde.deposer(docs, dico);
    const mesure = monde.mesurerDocuments(questions);
    return { cree, mesure, affichage: evenementDepot(mesure) };
  }
  return {
    router,
    repondre(route) {
      if (route === 'relecture') {
        if (!monde.documents.length) return rep('relecture', 'relecture()', 'Rien à relire : dépose d’abord des documents (scénario « Dépôt de 4 fichiers »).');
        const ev = evenementRelecture();
        return rep('relecture', 'relecture()', `${ev.donnees.items.length} passage(s) incertain(s) à relire, les mots-clés d’abord.`, ev);
      }
      if (route === 'reviser') {
        if (!monde.r.revisions_actives) return rep('reviser', 'revisions()', 'Les révisions actives sont désactivées : active-les dans le Laboratoire (carte « Révisions actives »).');
        if (!monde.documents.length) return rep('reviser', 'revisions()', 'Aucune fiche restructurée pour l’instant : dépose d’abord des documents.');
        const cartes = monde.documents.filter((d) => d.rs).flatMap((d) => DP.cartes(d.doc, d.rs));
        let s = 1; const planning = [];
        for (let k = 0; k < 5; k++) { planning.push(s); s = DP.prochaineRevision(s, true); }
        const ev = afficher({ scene: 'reviser', titre: 'À réviser aujourd’hui', projet: PROJET_REVISIONS, donnees: { cartes, planning } });
        return rep('reviser', 'revisions.aujourdhui()', `${cartes.length} carte(s) à revoir aujourd’hui, tirées de tes fiches restructurées.`, ev);
      }
      return null;
    },
    /** Scénario 10 : dépôt de 4 fichiers de révisions (PDF, enregistrement, capture, photo de cahier). */
    deposer,
    async modifierTranscription(doc, seg, texte) {
      if (!monde.documents.length) await deposer();
      const res = monde.modifierTranscription(doc, seg, texte);
      const ev = afficher({ scene: 'correction', titre: 'Ta correction de la transcription', projet: PROJET_REVISIONS, donnees: { document: doc,
        avant: res.avant, apres: res.apres, apprises: res.apprises, mode: res.maj ? res.maj.mode : '—',
        changements: res.maj ? res.maj.changements : [], versions: res.versions } });
      return { ...res, affichage: ev };
    },
    /** Les actions d'un hologramme du projet ; null si l'action ne le concerne pas. */
    action(ev, action, params = {}) {
      if (action === 'relecture') return { type: 'mise_a_jour', affichage: evenementRelecture() };
      if (action === 'corriger' && ev.scene === 'relecture') {
        monde.corriger(params.doc, params.seg, Number(params.mot), String(params.valeur));
        const maj = { ...ev, donnees: { items: itemsRelecture() }, version: ev.version + 1 };
        affichages.set(maj.id, maj);
        return { type: 'mise_a_jour', affichage: maj };
      }
      return null;
    },
  };
}

// ------------------------------------------------------------------ scénarios rejouables (panneau Scénarios)
export const scenarios = [
  { id: 'depot', titre: 'Dépôt de 4 fichiers de révisions', regle: 'PDF, enregistrement, capture, photo de cahier : original + transcription complète + restructuré, couverture 100 %, relecture des [[!]].',
    async jouer({ source, conv, recharger, tableau }) {
      conv.verrouiller(true); conv.etat('ANALYSE');
      try {
        const res = await source.deposer();
        res.cree.forEach((d) => conv.outil(`réviseur · ${d.doc.nom}`, `original → Sources/ · transcription ${d.segs.length} segments · restructuré · couverture ${Math.round((d.couverture ? d.couverture.taux : 0) * 100)} % · ${d.mesure.incertains} [[!]]`));
        await recharger(); tableau.journal();
        if (window.__JARVIS.holo) window.__JARVIS.holo.appliquer(res.affichage);
        conv.verrouiller(false);
        const inc = res.cree.reduce((s, d) => s + d.mesure.incertains, 0);
        await conv.dire(`${res.cree.length} documents déposés : chacun a son original archivé, sa transcription complète et sa note restructurée, couverture 100 %. ${inc} passage(s) incertain(s) à relire (bouton « Relecture des [[!]] »). Questions sur le cours : ${res.mesure.avant} sur 10 avant, ${res.mesure.apres} après.`);
      } finally { conv.verrouiller(false); }
    } },
  { id: 'correction', titre: 'Je corrige la transcription', regle: 'Ta correction prime, la version précédente est gardée, la mise à jour du Restructuré est proposée (en jaune).',
    async jouer({ source, conv, recharger, tableau }) {
      conv.verrouiller(true);
      try {
        const res = await source.modifierTranscription('photo-cahier-p1.jpg', 'p1-l3', 'dans les chloroplastes des feuilles');
        conv.outil('obsidian · tu modifies la transcription', `^p1-l3 → « dans les chloroplastes des feuilles » · version précédente gardée`);
        await recharger(); tableau.journal();
        if (window.__JARVIS.holo) window.__JARVIS.holo.appliquer(res.affichage);
        conv.verrouiller(false);
        await conv.dire(`Ta correction prime : la transcription est « validée » et marquée modifiée par toi ; l’ancienne version est gardée. ${res.apprises.length} mot(s) appris pour ton dictionnaire. ${res.proposition ? 'La mise à jour du Restructuré t’attend en jaune, à valider.' : ''}`);
      } finally { conv.verrouiller(false); }
    } },
];

// ------------------------------------------------------------------ page Réglages (simulation d'une journée)
/** Les données du projet pour la page Réglages (Pronote FICTIF). */
export async function donneesJournee() {
  return { pronote: await lireJson('revisions/pronote.json') };
}
/** Contribution au briefing de la journée : les contrôles à venir (lus dans le faux Pronote). */
export function contributionJournee(dp, jour) {
  const controles = ((dp && dp.pronote && dp.pronote.evaluations) || []).filter((e) => e.date >= jour)
    .map((e) => ({ matiere: e.matiere, dans_jours: Math.round((Date.parse(e.date) - Date.parse(jour)) / 864e5) }));
  return BRR.contribution([], controles);
}

// ------------------------------------------------------------------ cartes du Laboratoire
/** Les cartes du projet pour la page Laboratoire ; outils : les petites fonctions d'affichage de la page générale. */
export function cartesLabo({ el, b, fr, barres, verdict, AV, AP, JA }) {
  return [
  { id: 'lecture', titre: 'Lecture du manuscrit : les 7 leviers', lourd: true,
    explique: '4 documents fictifs à vérité connue (dont une page manuscrite). Taux d’erreur, erreurs SILENCIEUSES (les pires) et passages [[!]], avec tous les leviers, sans chacun, sans aucun.',
    ctrl: DP.LEVIERS.map((k) => ({ cle: k, type: 'bool', nom: DP.NOMS_LEVIERS[k] })).concat([{ cle: '__accord_biologie', type: 'bool', nom: 'accord « modèle plus fort » pour la Biologie' }]),
    async rendre(d, r) {
      const { docs, dico } = await fixturesDepot();
      const x = LR.lecture(docs, dico, r, !!r.__accord_biologie);
      const t = el('table'), h = el('tr');
      ['réglage', 'erreurs (page manuscrite)', 'silencieuses', '[[!]]', 'zones envoyées'].forEach((c) => h.appendChild(el('th', '', c))); t.appendChild(h);
      [{ nom: '[[>]] ton réglage', ...x.choisi }].concat(x.lignes).forEach((l) => {
        const tr = el('tr'), p = l.photo;
        tr.appendChild(el('td', l.nom.startsWith('[[>]]') ? 'proposer' : '', l.nom));
        tr.appendChild(el('td', '', `${p.erreurs}/${p.mots} (${fr(100 * p.taux_erreur, 0)} %)`));
        tr.appendChild(el('td', p.silencieuses ? 'ko' : 'ok', String(p.silencieuses)));
        tr.appendChild(el('td', '', `${p.incertains} (${fr(100 * p.taux_incertains, 0)} %)`));
        tr.appendChild(el('td', '', String(p.cloud)));
        t.appendChild(tr);
      });
      return [barres(x.lignes.slice(0, 2).concat([{ nom: 'ton réglage', ...x.choisi }]).map((l, i) => ({ nom: l.nom.replace('les 7 leviers', '7 leviers'),
        valeurs: [{ v: l.photo.erreurs, c: i === 2 ? AP : AV }, { v: l.photo.silencieuses, c: JA }] })), { label: 'erreurs et erreurs silencieuses' }),
        t, verdict(['Objectif : ', b('zéro erreur silencieuse'), '. Un passage [[!]] n’est pas une faute : tu le tranches en un clic dans la Relecture. Lecteurs FAUX, calibrés à la main : les vrais chiffres viendront du PC (projets/revisions/docs/JOUR1_REVISIONS.md).'])];
    } },
  { id: 'pipeline', titre: 'Dépôt de documents : les étapes', lourd: true,
    explique: 'Original, transcription, restructuration, contrôle de couverture, intégration au cerveau. 10 questions à réponse connue sur le cours fictif.',
    ctrl: [{ cle: 'dep_restructurer', type: 'bool', nom: 'restructurer' }, { cle: 'dep_couverture', type: 'bool', nom: 'contrôle de couverture' },
      { cle: 'dep_integrer', type: 'bool', nom: 'intégrer au cerveau' }, { cle: 'validation_auto', type: 'bool', nom: 'validation auto si zéro [[!]]' }],
    async rendre(d, r) {
      const { docs, dico, questions } = await fixturesDepot();
      const x = LR.pipeline(d, docs, dico, questions, r);
      const t = el('table'), h = el('tr');
      ['document', 'couverture', '[[!]]', 'restructuré', 'statut'].forEach((c) => h.appendChild(el('th', '', c))); t.appendChild(h);
      x.documents.forEach((l) => { const tr = el('tr');
        [l.nom, l.couverture == null ? 'non contrôlée' : `${fr(100 * l.couverture, 0)} %`, String(l.incertains), l.restructure ? 'oui' : 'non', l.statut]
          .forEach((v, i) => tr.appendChild(el('td', i === 1 && l.couverture === 1 ? 'ok' : '', v))); t.appendChild(tr); });
      return [barres([{ nom: 'questions justes', valeurs: [{ v: x.questions.avant, c: AV }, { v: x.questions.apres, c: AP }] }], { label: 'questions avant et après' }),
        t, verdict(['Questions sur le cours : ', b(`${x.questions.avant}/10 avant`), ' → ', b(`${x.questions.apres}/10 après`), '. La couverture doit rester à 100 % : rien ne se perd.'])];
    } },
  { id: 'revisions', titre: 'Révisions actives', explique: 'Cartes tirées des fiches restructurées et répétition espacée (stabilité × 2,5 à chaque réussite). Active-le : la question « Qu’est-ce que je révise aujourd’hui ? » marche alors dans la démo.',
    ctrl: [{ cle: 'revisions_actives', type: 'bool', nom: 'révisions actives' }], lourd: true,
    async rendre(d, r) {
      const { docs, dico } = await fixturesDepot();
      const x = LR.revisions(docs, dico);
      const o = el('ol'); x.cartes.slice(0, 6).forEach((c) => o.appendChild(el('li', '', `${c.question} → ${c.reponse}`)));
      return [verdict([b(r.revisions_actives ? 'Activées' : 'Désactivées (par défaut)'), ` · ${x.cartes.length} cartes · révisions aux jours ${x.calendrier.join(', ')} si tout est réussi.`]), o];
    } }
  ];
}
/** Après un changement de réglage dans le Laboratoire : l'accord « modèle plus fort » par matière (propre au projet). */
export function apresReglage(r, ecrire) {
  ecrire('jarvis-labo-consentement', JSON.stringify({ Biologie: !!r.__accord_biologie }));
}

/** Le scénario « un document déposé » de la page Réglages (calcul pur, testé dans Node). */
export function scenarioDocument(demo, docs, dico) {
  const m = creerMonde(demo, { heure: '16:00', extensions: [{ reglages, etendreMonde }] }), cree = m.deposer(docs, dico), etapes = [];
  for (const x of cree) {
    etapes.push({ heure: '16:0' + etapes.length, titre: `Déposé : ${x.doc.nom}`,
      detail: `lu (${x.doc.type}), ${x.segs.length} passage(s), ${x.mesure ? x.mesure.incertains : 0} incertain(s) [[!]] ; ${x.couverture ? 'couverture ' + Math.round(x.couverture.taux * 100) + ' %' : 'pas de fiche'} ; statut « ${x.statut} »`, ok: true });
  }
  etapes.push({ heure: '16:10', titre: 'Rangé dans le coffre', detail: 'transcription fidèle + fiche restructurée, liées au chapitre ; les passages incertains attendent votre relecture', ok: true });
  return { etapes, documents: cree.map((x) => ({ nom: x.doc.nom, statut: x.statut })) };
}
/** Pour la page Réglages : un scénario en plus (titre + calcul à partir des données générales). */
export const scenarioJournee = { titre: 'Un document déposé', async calculer(demo) { const f = await fixturesDepot(); return scenarioDocument(demo, f.docs, f.dico); } };

// ------------------------------------------------------------------ widgets du projet pour l'accueil général
/** Résumé du projet pour l'accueil (titre court, un chiffre, une ligne) ; désactivable dans Réglages. Données FICTIVES. */
export async function widgetsAccueil() {
  const PR = await import('./moteur/prediction.js');
  const lire = async (f) => (await fetch(new URL(`./donnees/${f}`, import.meta.url))).json();
  const d = await lire('eleve/predictions.json');
  const pr = PR.predireTout(d), jour = d.aujourd_hui;
  const annonce = pr.filter((p) => p.raison === 'annonce Pronote' && p.date_probable).sort((a, b) => (a.date_probable < b.date_probable ? -1 : 1))[0];
  const probable = pr.filter((p) => p.raison !== 'annonce Pronote' && p.probabilite >= PR.PREDICTION.seuil).sort((a, b) => b.probabilite - a.probabilite)[0];
  const prep = PR.seancesAPreparer(pr, jour);
  const res = [];
  if (annonce) res.push({ titre: 'Prochain contrôle', valeur: PR.jj(annonce.date_probable), ligne: `${annonce.matiere} · annoncé` });
  if (probable) res.push({ titre: 'Contrôle probable', valeur: `${Math.round(probable.probabilite * 100)} %`, ligne: `${probable.matiere} · vers le ${PR.jj(probable.date_probable)}` });
  res.push({ titre: 'Séances préparées', valeur: prep.length, ligne: prep.length ? 'Charge à 75 %, annulables' : 'Aucune pour l’instant' });
  return res;
}
