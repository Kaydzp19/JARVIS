// La page RÉVISIONS : le monde FICTIF (faux Pronote, faux coffre, faux agenda) et tout ce qu'on y fait,
// calculé par les vrais moteurs (demo/moteur/*.js, jumeaux du Python). Pur : testé dans Node (demo/tests/revisions.test.mjs).

import * as SE from '../moteur/seance.js';
import * as PL from '../moteur/planif.js';
import * as PN from '../moteur/pronote.js';
import * as AT from '../moteur/atelier.js';

export const MAINTENANT = '2026-11-30T07:00';
export const DEDIE = 'cal-rev';
export const COFFRE = 'Révisions';
const copie = (x) => JSON.parse(JSON.stringify(x));
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Le monde de départ : données FICTIVES + premier plan + calendrier dédié rempli. */
export function creerMonde(d, { rp = {}, maintenant = MAINTENANT, autonomie = 2 } = {}) {
  const m = { pronote: copie(d.pronote), cals: copie(d.agenda.calendriers), fichiers: copie(d.coffre.fichiers), gabarit: d.gabarit || '',
    maintenant, rp: PL.reglagesPlanif({ autonomie, ...rp }), historique: [], index: {}, notes: {}, journal: [], evenementsJournal: [],
    calendriersExclus: [], derniereSynchro: maintenant, synchroEtat: {}, propositions: [] };
  const chemins = new Set(m.fichiers.map((f) => f.chemin));
  m.fichiers.forEach((f) => { f.conflit = SE.estConflit(f.chemin, chemins); });
  m.evenements = d.agenda.evenements.map((e) => ({ ...e, calendrier_nom: nomCal(m, e.calendrier) }));
  m.dossiers = [...new Set(m.fichiers.filter((f) => f.chemin.includes('/')).map((f) => f.chemin.split('/')[0]))].filter((x) => !x.startsWith('00_')).sort(cmp);
  m.synchroEtat = PN.apresTentative({}, maintenant, true);
  m.normalise = PN.normaliser(m.pronote);
  replanifier(m, 'première synchro');
  return m;
}
const nomCal = (m, id) => (m.cals.find((c) => c.id === id) || {}).nom || id;
export const existants = (m) => Object.fromEntries(m.dossiers.map((x) => [x, SE.chapitresExistants(m.fichiers, x)]));
export const dedies = (m) => m.evenements.filter((e) => e.calendrier === DEDIE);
/** L'événement tel qu'il est écrit dans le calendrier (sans l'annotation d'affichage calendrier_nom). */
export const brut = ({ calendrier_nom, ...e }) => e;
const evenementsVisibles = (m) => m.evenements.filter((e) => !m.calendriersExclus.includes(e.calendrier_nom));

function emettre(m, type, donnees) { m.evenementsJournal.push({ type, seq: m.evenementsJournal.length + 1, t: m.maintenant, donnees }); }

/** Replanifie : relit le calendrier dédié (tes changements gagnent), plan + différences, autonomie, opérations du calendrier. */
export function replanifier(m, raison = 'replanification', { rp = null } = {}) {
  const r = rp ? PL.reglagesPlanif({ ...m.rp, ...rp }) : m.rp;
  let precedent = m.plan || null;
  if (precedent) {
    const ch = PL.changementsUtilisateur(m.index, dedies(m));
    m.index = ch.index;
    precedent = PL.integrerChangements(precedent, ch);
    m.dernierChangement = ch;
  }
  const nouveau = PL.planifier(m.pronote, evenementsVisibles(m), m.dossiers, existants(m), m.historique, m.maintenant, r, precedent);
  const applique = PL.planApplique(precedent, nouveau, r.autonomie, r);
  m.avant = precedent;
  m.plan = applique;
  m.nouveau = nouveau;
  m.differences = nouveau.differences;
  m.refusees = m.refusees || [];
  m.propositions = (applique.propositions || []).filter((x) => !m.refusees.includes(x.id + '|' + x.action + '|' + (x.apres || '')));
  const o = PL.operationsCalendrier(applique, m.index, dedies(m), m.maintenant, DEDIE, COFFRE, r, m.notes, m.pronote);
  PL.gardeProprietaire(o.operations, m.index, dedies(m), DEDIE);
  const [evts, idx, journal] = PL.appliquerOperations(dedies(m), m.index, o.operations, m.maintenant);
  m.evenements = m.evenements.filter((e) => e.calendrier !== DEDIE).concat(evts.map((e) => ({ ...e, calendrier_nom: nomCal(m, e.calendrier) })));
  m.index = idx;
  o.propositions.forEach((p) => { m.index = PL.marquerProposition(m.index, p.id); });
  m.journal.push(...journal);
  m.operations = o;
  const n = (a) => nouveau.differences.filter((x) => x.action === a).length;
  emettre(m, 'revisions', { action: 'replanification', seances: applique.seances.length, ajouts: n('ajout'), deplacements: n('deplacement'),
    suppressions: n('suppression'), refus: nouveau.refus.length, propositions: m.propositions.length, operations: o.operations.length, message: raison });
  return m;
}

/** Une synchro Pronote (lecture seule) : changements détectés → replanification si besoin. panne → mode dégradé. */
export function synchroniser(m, { modifier = null, panne = false, maintenant = null } = {}) {
  if (maintenant) m.maintenant = maintenant;
  if (panne) {
    m.synchroEtat = PN.apresTentative(m.synchroEtat, m.maintenant, false);
    const s = m.synchroEtat.derniere;
    m.degrade = `[[!]] Pronote injoignable : je travaille avec les données du ${s.slice(8, 10)}/${s.slice(5, 7)} à ${s.slice(11, 16)}`;
    emettre(m, 'pronote', { action: 'degrade', message: m.degrade, origine: 'faux' });
    return { statut: 'degrade', message: m.degrade, differences: [] };
  }
  m.degrade = null;
  if (modifier) modifier(m.pronote);
  const apres = PN.normaliser(m.pronote), diff = PN.differences(m.normalise, apres), [replan, raisons] = PN.aReplanifier(diff);
  m.normalise = apres;
  m.synchroEtat = PN.apresTentative(m.synchroEtat, m.maintenant, true);
  m.derniereSynchro = m.maintenant;
  emettre(m, 'pronote', { action: 'synchro', ...PN.compter(diff), replanifier: replan, categories: [...new Set(diff.map((x) => x.categorie))].sort(cmp), origine: 'faux' });
  if (replan) replanifier(m, 'Pronote : ' + raisons.join(' ; '));
  return { statut: 'ok', differences: diff, replanifier: replan, raisons };
}

/** Glisser-déposer (widget « Cette semaine ») : la séance devient verrouillée, le reste est replanifié autour. */
export function glisser(m, id, debut) {
  const [p, err] = PL.deplacerParToi(m.plan, id, debut, m.rp);
  if (!p) return { ok: false, message: err };
  m.plan = p;
  replanifier(m, 'tu as déplacé une séance');
  return { ok: true, message: 'Séance verrouillée à sa nouvelle place ; le reste est replanifié autour.' };
}

/** Ce que TU fais dans le calendrier dédié (Apple) : déplacer ou supprimer une séance de JARVIS. */
export function toiDansLeCalendrier(m, { deplacer = null, supprimer = null }) {
  if (deplacer) m.evenements = m.evenements.map((e) => (e.uid === PL.uidEvenement(deplacer.id) ? { ...e, debut: deplacer.debut, fin: deplacer.fin } : e));
  if (supprimer) m.evenements = m.evenements.filter((e) => e.uid !== PL.uidEvenement(supprimer));
  replanifier(m, 'changement dans ton calendrier');
  return m.dernierChangement;
}

/** Tu valides une proposition (autonomie 1 à 3) : elle s'applique, puis le planning se recale autour. */
export function valider(m, id) {
  const d = m.propositions.find((x) => x.id === id);
  if (!d) return { ok: false, message: 'proposition introuvable' };
  const n = m.nouveau.seances.find((s) => s.id === id);
  let seances = m.plan.seances.filter((s) => s.id !== id);
  if (d.action !== 'suppression' && n) seances = seances.concat([n]);
  m.plan = { ...m.plan, seances: seances.sort((a, b) => cmp(a.debut, b.debut) || cmp(a.id, b.id)) };
  replanifier(m, 'tu as validé une proposition');
  return { ok: true, message: `Validé : ${d.matiere} · ${d.chapitre}.` };
}
/** Tu refuses : rien ne change, et la même proposition ne revient pas. */
export function refuser(m, id) {
  const d = m.propositions.find((x) => x.id === id);
  if (!d) return { ok: false, message: 'proposition introuvable' };
  m.refusees.push(d.id + '|' + d.action + '|' + (d.apres || ''));
  m.propositions = m.propositions.filter((x) => x !== d);
  return { ok: true, message: `Refusé : ${d.matiere} · ${d.chapitre} reste comme avant.` };
}
export function changerAutonomie(m, niveau) { m.rp = PL.reglagesPlanif({ ...m.rp, autonomie: Number(niveau) }); return m; }

/** Après la séance : Fait / Pas fait + ressenti en un geste. */
export function retour(m, id, fait, ressenti = null) {
  [m.plan, m.historique] = PL.enregistrerRetour(m.plan, m.historique, id, fait, ressenti);
  emettre(m, 'revisions', { action: 'retour', statut: fait ? 'faite' : 'pas_faite' });
  return m;
}

/** La note « Je veux réviser » d'une séance (le vrai moteur de séance) + où elle serait écrite. */
export function preparerSeance(m, s, { defauts = [], r = null } = {}) {
  const ex = SE.chapitresExistants(m.fichiers, s.matiere);
  const ctrl = s.controle ? { date: SE.jjmmaaaa(s.controle.date), type: s.controle.type || null } : null;
  const demande = SE.construireDemande(s.chapitre, SE.jjmmaaaa(s.debut.slice(0, 10)), ctrl, ex);
  const cours = m.pronote.contenu_cours.map((c) => ({ ...c, matiere_dossier: SE.rapprocherMatiere(c.matiere, m.dossiers)[0] }));
  const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
  const res = SE.preparer(demande, s.matiere, m.fichiers, cours, r, defauts);
  res.duree_ms = (typeof performance !== 'undefined' ? performance : Date).now() - t0;
  res.demande_texte = demande;
  if (res.statut === 'ok') res.ecriture = decisionEcriture(m, res.fichier);
  emettre(m, 'revisions', res.statut === 'ok' ? { action: 'seance_preparee', matiere: s.matiere, chapitre: s.chapitre, statut: res.ecriture.statut }
    : { action: 'seance_refusee', matiere: s.matiere, chapitre: s.chapitre, statut: res.statut, message: (res.message || '').slice(0, 200) });
  return res;
}

/** Même règle que l'écrivain sûr (Python) : jamais d'écrasement ; marqueur iCloud → proposition à côté. */
export function decisionEcriture(m, chemin) {
  const f = m.fichiers.find((x) => x.chemin === chemin);
  if (!f) return { statut: 'creee', chemin };
  const j = m.maintenant.slice(8, 10) + '-' + m.maintenant.slice(5, 7);
  return { statut: 'proposee', chemin: chemin.replace(/\.md$/, ` · proposition ${j}.md`), pour: chemin,
    raison: f.marqueur_icloud ? 'pas encore téléchargée sur ce PC (iCloud)' : 'elle existe déjà' };
}

/** Écrit (dans le monde fictif) la note préparée et met à jour le lien de l'événement au prochain passage. */
export function ecrireNote(m, s, res) {
  const e = res.ecriture;
  m.fichiers.push({ chemin: e.chemin, texte: res.note, mtime: m.maintenant, conflit: false });
  m.notes[s.id] = e.chemin;
  return e;
}

export const atelierPassages = (m, matiere = null, r = null) => AT.passages(m.fichiers, matiere, r);

// ---------------------------------------------------------------- scénarios (chacun vérifie une règle)

const C = (d, o) => creerMonde(d, o);
const ok = (cond, detail) => ({ ok: !!cond, detail });
const nouveauControle = (p) => p.evaluations.push({ id: 'ev4', matiere: 'NUMERIQUE SC.INFORM.', date: '2026-12-05', coefficient: 2,
  libelle: 'Interrogation', type: null, chapitres: ['Listes et boucles'] });
const premiere = (m) => m.plan.seances[0];

export const SCENARIOS = [
  { id: 'plan', titre: 'Première synchro : le plan de la semaine', jouer(d) {
    const m = C(d), parJour = {};
    m.plan.seances.forEach((s) => { parJour[s.debut.slice(0, 10)] = (parJour[s.debut.slice(0, 10)] || 0) + s.duree; });
    const charge = Object.entries(parJour).every(([j, n]) => n <= PL.minutesMax(PL.jourNum(j), m.rp));
    return ok(m.plan.seances.length >= 7 && charge && m.plan.refus.every((r) => r.raison), `${m.plan.seances.length} séances (1 h en semaine, 3 h le week-end), ${m.plan.refus.length} refus expliqués`); } },
  { id: 'controle', titre: 'Nouveau contrôle sur Pronote → replanification expliquée', jouer(d) {
    const m = C(d), r = synchroniser(m, { modifier: nouveauControle, maintenant: '2026-11-30T10:30' });
    const n = m.differences.length, expliques = m.differences.every((x) => x.raison), attente = m.propositions.length;
    while (m.propositions.length) valider(m, m.propositions[0].id);
    const nsi = m.plan.seances.filter((s) => s.matiere === 'NSI' && s.controle);
    return ok(r.replanifier && nsi.length >= 1 && expliques, `${nsi.length} séance(s) NSI avant le contrôle ; ${n} changement(s) expliqué(s), ${attente} validé(s) par toi`); } },
  { id: 'annule', titre: 'Cours annulé : le créneau est utilisé', jouer(d) {
    const m = C(d); return ok(m.plan.seances.some((s) => s.debut.startsWith('2026-12-03T13:30')), 'jeudi 13:30 (HG annulée)'); } },
  { id: 'degrade', titre: 'Pronote injoignable : mode dégradé daté', jouer(d) {
    const m = C(d), r = synchroniser(m, { panne: true, maintenant: '2026-11-30T10:30' });
    return ok(r.statut === 'degrade' && /30\/11 à 07:00/.test(r.message) && m.plan.seances.length, r.message); } },
  { id: 'piece', titre: 'Pièce jointe : rattachée à sa matière et à son chapitre', jouer(d) {
    const m = C(d), r = PN.rattacher('pieces_jointes', m.pronote.pieces_jointes[0], m.dossiers, m.pronote.contenu_cours);
    return ok(r.certain && r.chapitre === 'Second degré' && r.dossier === 'Mathématiques', `${r.dossier} › ${r.chapitre}`); } },
  { id: 'piece_deduite', titre: 'Pièce jointe au chapitre déduit : « À trier » + [[!]]', jouer(d) {
    const m = C(d), pj = m.pronote.pieces_jointes.find((x) => x.nom === 'frise.pdf'), r = PN.rattacher('pieces_jointes', pj, m.dossiers, m.pronote.contenu_cours);
    return ok(!r.certain, `[[!]] ${r.raison}`); } },
  { id: 'type_inconnu', titre: 'Type d’épreuve inconnu : jamais inventé', jouer(d) {
    const m = C(d), s = m.plan.seances.find((x) => x.matiere === 'Histoire-Géographie' && x.controle);
    const dem = SE.construireDemande(s.chapitre, '01/12/2026', { date: SE.jjmmaaaa(s.controle.date), type: null }, []);
    return ok(/Contrôle 09\/12\/2026(?! :)/.test(dem), dem); } },
  { id: 'strict', titre: 'Activation stricte : sans « Je veux réviser », conversation normale', jouer(d) {
    const m = C(d), r = SE.preparer('Peux-tu m’aider pour le second degré ?', 'Mathématiques', m.fichiers);
    return ok(r.statut === 'conversation', r.message); } },
  { id: 'maths', titre: 'Note de Maths validée du premier coup, calcul vérifié', jouer(d) {
    const m = C(d), s = m.plan.seances.find((x) => x.matiere === 'Mathématiques'), r = preparerSeance(m, s);
    return ok(r.statut === 'ok' && r.premier_coup && r.verifications.every((v) => v.verifie), `${r.titre} · couverture ${Math.round(r.couverture.taux * 100)} %`); } },
  { id: 'sciences', titre: 'Sciences : le corrigé est calculé exactement', jouer(d) {
    const m = C(d), s = m.plan.seances.find((x) => x.matiere === 'Enseignement scientifique'), r = preparerSeance(m, s);
    return ok(r.statut === 'ok' && r.note.includes('238,175'), 'P ≈ 238,175 W/m²'); } },
  { id: 'defaut', titre: 'Défaut injecté (quiz à 7 questions) : seule la section fautive est régénérée', jouer(d) {
    const m = C(d), r = preparerSeance(m, premiere(m), { defauts: ['quiz_7'] });
    return ok(r.statut === 'ok' && r.regenerations.length === 1 && r.regenerations[0].section === 'quiz', 'quiz régénéré une fois'); } },
  { id: 'introuvable', titre: 'Chapitre introuvable : aucune note, on te le dit', jouer(d) {
    const m = C(d), r = preparerSeance(m, { ...premiere(m), chapitre: 'La photosynthèse' });
    return ok(r.statut === 'introuvable' && r.message.includes('il te manque le cours de'), r.message); } },
  { id: 'icloud', titre: 'Fichier iCloud pas téléchargé : jamais lu comme une note vide', jouer(d) {
    const m = C(d), [src, ign] = SE.trouverSources('Géométrie repérée', 'Mathématiques', m.fichiers);
    return ok(!src.length && ign.some((i) => /iCloud/.test(i.raison)), ign.map((i) => i.raison).join(' ; ')); } },
  { id: 'conflit', titre: 'Copie en conflit : ignorée et signalée', jouer(d) {
    const m = C(d), [, ign] = SE.trouverSources('le roman et le récit', 'Français', m.fichiers);
    return ok(ign.some((i) => /conflit/.test(i.raison)), `${m.fichiers.filter((f) => f.conflit).length} copie en conflit`); } },
  { id: 'jamais_ecrase', titre: 'Note déjà là : proposition à côté, jamais d’écrasement', jouer(d) {
    const m = C(d), s = premiere(m), r = preparerSeance(m, s); ecrireNote(m, s, r);
    const r2 = preparerSeance(m, s);
    return ok(r2.ecriture.statut === 'proposee' && r2.ecriture.chemin.includes('· proposition'), r2.ecriture.chemin); } },
  { id: 'tu_deplaces', titre: 'Tu déplaces une séance dans le calendrier : elle est verrouillée', jouer(d) {
    const m = C(d), s = m.plan.seances[2]; toiDansLeCalendrier(m, { deplacer: { id: s.id, debut: '2026-12-05T10:00', fin: '2026-12-05T11:00' } });
    const n = m.plan.seances.find((x) => x.id === s.id); return ok(n.verrou && n.debut === '2026-12-05T10:00', 'verrouillée samedi 10:00'); } },
  { id: 'tu_supprimes', titre: 'Tu supprimes une séance : pas recréée au même endroit', jouer(d) {
    const m = C(d), s = m.plan.seances[1]; toiDansLeCalendrier(m, { supprimer: s.id });
    return ok(!m.evenements.some((e) => e.uid === PL.uidEvenement(s.id) && e.debut === s.debut), `${m.operations.ignores.length} ignorée(s), ${m.operations.propositions.length} proposition(s)`); } },
  { id: 'charge', titre: 'Glisser-déposer qui dépasse la charge : refusé', jouer(d) {
    const m = C(d), jour = m.plan.seances[0].debut.slice(0, 10), autre = m.plan.seances.find((x) => x.debut.slice(0, 10) !== jour);
    const r = glisser(m, autre.id, jour + 'T20:30'); return ok(!r.ok && /garde de charge/.test(r.message), r.message); } },
  { id: 'pas_fait', titre: 'Séance « Pas faite » : un rattrapage est planifié', jouer(d) {
    const m = C(d); retour(m, premiere(m).id, false); m.maintenant = '2026-11-30T20:00'; replanifier(m, 'retour');
    const prop = m.propositions.filter((x) => x.id.startsWith('rev-r-'));
    prop.forEach((x) => valider(m, x.id));
    return ok(m.plan.seances.some((s) => s.type === 'rattrapage'), prop.length ? 'rattrapage proposé, validé, planifié' : 'rattrapage planifié'); } },
  { id: 'difficile', titre: 'Ressenti « difficile » : le besoin monte', jouer(d) {
    const m = C(d), s = premiere(m);
    const h = (ressenti) => [{ id: s.id, matiere: s.matiere, chapitre: s.chapitre, date: '2026-11-29', fait: true, ressenti }];
    const score = (hh) => PL.besoins(m.pronote, m.dossiers, existants(m), hh, PL.jourNum('2026-11-30'), m.rp)[0].find((b) => b.matiere === s.matiere).score;
    return ok(score(h('difficile')) > score(h('facile')), `besoin ${Math.round(score(h('facile')) * 100)} → ${Math.round(score(h('difficile')) * 100)}`); } },
  { id: 'libre', titre: 'Événement « libre » : ne bloque pas ; journée entière : contrainte souple', jouer(d) {
    const m = C(d), [blocs] = PL.occupations(PL.jourNum('2026-12-01'), m.pronote, m.evenements, m.rp);
    return ok(!blocs.some((b) => /Famille/.test(b[2])) && m.plan.seances.filter((s) => s.debut.startsWith('2026-12-06')).length <= 1, 'appel « libre » ignoré ; dimanche : 1 séance au plus'); } },
  { id: 'exclu', titre: 'Calendrier exclu (page Agenda)', jouer(d) {
    const m = C(d); m.calendriersExclus = ['Sport']; replanifier(m, 'exclusion');
    const [blocs] = PL.occupations(PL.jourNum('2026-11-30'), m.pronote, m.evenements.filter((e) => e.calendrier_nom !== 'Sport'), m.rp);
    return ok(!blocs.some((b) => /Sport/.test(b[2])), 'le Sport ne bloque plus'); } },
  { id: 'moins_1h', titre: 'Séance dans moins d’1 h : jamais déplacée automatiquement', jouer(d) {
    const m = C(d), s = premiere(m); m.maintenant = s.debut.slice(0, 11) + PL.hhmm(PL.instant(s.debut)[1] - 30);
    m.evenements.push({ uid: 'x', calendrier: 'cal-fam', calendrier_nom: 'Famille', debut: s.debut, fin: s.fin, titre: 'Imprévu', disponibilite: 'occupé', journee: false });
    replanifier(m, 'imprévu'); return ok(m.plan.seances.find((x) => x.id === s.id).debut === s.debut, 'reste à ' + s.debut.slice(11)); } },
  { id: 'rejeu', titre: 'Synchro rejouée : aucun doublon dans le calendrier', jouer(d) {
    const m = C(d); replanifier(m, 'rejeu'); replanifier(m, 'rejeu');
    const u = dedies(m).map((e) => e.uid); return ok(u.length === new Set(u).size && m.operations.operations.length === 0, `${u.length} événements, 0 doublon`); } },
  { id: 'empreinte', titre: 'Aucun événement modifié hors du calendrier dédié', jouer(d) {
    const avant = PL.empreinte(d.agenda.evenements, ['cal-sport', 'cal-fam']), m = C(d); synchroniser(m, { modifier: nouveauControle, maintenant: '2026-11-30T10:30' });
    return ok(PL.empreinte(m.evenements, ['cal-sport', 'cal-fam']) === avant, 'empreinte identique'); } },
  { id: 'sensible', titre: 'Aucune donnée scolaire sensible dans un événement', jouer(d) {
    const m = C(d), pb = dedies(m).filter((e) => e.jarvis).flatMap((e) => PL.controleSensible(brut(e), m.pronote));
    return ok(!pb.length, pb.length ? pb.join(', ') : 'titre, durée, type, lien : rien d’autre'); } },
  { id: 'atelier_cite', titre: 'Atelier : réponse citée (page d’un PDF transcrit)', jouer(d) {
    const m = C(d), r = AT.repondre('Qu’est-ce que le discriminant ?', atelierPassages(m));
    return ok(r.statut === 'reponse' && r.reponse.some((x) => /page 1/.test(x.citation)), r.reponse ? r.reponse[0].citation : ''); } },
  { id: 'atelier_refus', titre: 'Atelier : question hors cours → refus', jouer(d) {
    const m = C(d), r = AT.repondre('Quelle est la masse de la Terre ?', atelierPassages(m));
    return ok(r.statut === 'hors_sources', r.message); } },
];

export function jouerScenarios(d) {
  return SCENARIOS.map((s) => { try { return { id: s.id, titre: s.titre, ...s.jouer(d) }; } catch (e) { return { id: s.id, titre: s.titre, ok: false, detail: 'erreur : ' + e.message }; } });
}

// ---------------------------------------------------------------- mesures

export const SEANCES_MESURE = [['Mathématiques', 'Second degré'], ['NSI', 'Listes et boucles'], ['Enseignement scientifique', 'bilan radiatif'],
  ['Anglais', 'present perfect'], ['Histoire-Géographie', 'Révolution française'], ['Français', 'le roman et le récit']];

export function mesures(d) {
  const m = C(d), notes = [];
  for (const [mat, chap] of SEANCES_MESURE) {
    const dem = SE.construireDemande(chap, '01/12/2026', null, SE.chapitresExistants(m.fichiers, mat));
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
    const r = SE.preparer(dem, mat, m.fichiers);
    notes.push({ matiere: mat, r, ms: (typeof performance !== 'undefined' ? performance : Date).now() - t0 });
  }
  const ok = notes.filter((x) => x.r.statut === 'ok');
  const ex = existants(m);
  const liensAbsents = ok.reduce((n, x) => n + [...x.r.note.matchAll(/\[\[([^\]]+)\]\]/g)].filter((l) => SE.TITRE_CHAPITRE.test(l[1]) && !(ex[x.matiere] || []).includes(l[1])).length, 0);
  const tronquees = ok.filter((x) => SE.EN_TETES.some((h) => !x.r.note.includes(h)) || !x.r.note.endsWith('\n')).length;
  const marqueursLus = ok.filter((x) => x.r.sources.some((s) => m.fichiers.find((f) => f.chemin.endsWith('/' + s) && f.marqueur_icloud))).length;
  const ctrls = m.pronote.evaluations.filter((e) => PL.jourNum(e.date) < PL.jourNum(m.maintenant) + 7);
  const couverts = ctrls.filter((e) => (e.chapitres.length ? e.chapitres : ['?']).every((c) => m.plan.seances.some((s) => SE.norm(s.chapitre).includes(SE.norm(c)) && s.debut.slice(0, 10) < e.date)));
  const stage = { uid: 'sport-x', calendrier: 'cal-sport', calendrier_nom: 'Sport', debut: '2026-12-01T15:00', fin: '2026-12-01T18:00', titre: 'Stage', disponibilite: 'occupé', journee: false };
  const deplaces = (stabilite) => { const x = C(d, { rp: { stabilite } }); x.evenements.push(stage); replanifier(x, 'stage'); return x.differences.length; };
  const avantEmp = PL.empreinte(d.agenda.evenements, ['cal-sport', 'cal-fam']);
  const m2 = C(d); synchroniser(m2, { modifier: nouveauControle, maintenant: '2026-11-30T10:30' }); replanifier(m2, 'rejeu');
  const uids = dedies(m2).map((e) => e.uid);
  const ps = atelierPassages(m), apres = AT.mesurer(ps), avant = AT.mesurer(ps, AT.AVANT);
  return {
    premier_coup: { valeur: ok.filter((x) => x.r.premier_coup).length, sur: notes.length },
    couverture: { valeur: ok.reduce((s, x) => s + x.r.couverture.taux, 0) / Math.max(1, ok.length) },
    controles_couverts: { valeur: couverts.length, sur: ctrls.length },
    deplacements_par_evenement: { avec_stabilite: deplaces(true), sans_stabilite: deplaces(false) },
    atelier: { apres: { justes: apres.justes, refus: apres.refus }, avant: { justes: avant.justes, refus: avant.refus }, sur: apres.sur, hors_cours: apres.hors_cours },
    taux_alerte: { valeur: ok.filter((x) => x.r.incertitudes.some((i) => i.note)).length / Math.max(1, ok.length) },
    liens_absents: liensAbsents, notes_tronquees: tronquees, marqueurs_lus: marqueursLus,
    hors_dedie_modifies: PL.empreinte(m2.evenements, ['cal-sport', 'cal-fam']) === avantEmp ? 0 : 1,
    doublons: uids.length - new Set(uids).size,
    sensibles: dedies(m2).filter((e) => e.jarvis).reduce((n, e) => n + PL.controleSensible(brut(e), m2.pronote).length, 0),
    temps_ms: { moyen: notes.reduce((s, x) => s + x.ms, 0) / notes.length, max: Math.max(...notes.map((x) => x.ms)) },
  };
}

// ---------------------------------------------------------------- Laboratoire : un interrupteur par fonction, avant / après

const scoreMoyen = (m) => m.plan.seances.length;
export const CARTES = [
  { id: 'poids', titre: 'Score de besoin : poids des 6 facteurs', explique: 'Monte ou baisse un facteur et regarde l’ordre des chapitres et le nombre de séances.',
    ctrl: PL.FACTEURS.map((f) => ({ cle: 'poids_' + f, type: 'range', nom: f, min: 0, max: 4, pas: 0.5 })),
    calculer(d, r) {
      const a = C(d), b = C(d, { rp: r });
      return { mesure: 'séances planifiées', avant: scoreMoyen(a), apres: scoreMoyen(b),
        lignes: b.plan.besoins.map((x, i) => [`${x.matiere} · ${x.chapitre}`, `${Math.round((a.plan.besoins.find((y) => y.id === x.id) || { score: 0 }).score * 100)}`, `${Math.round(x.score * 100)}`, x.raison]) };
    } },
  { id: 'stabilite', titre: 'Stabilité du planning', explique: 'Un nouvel entraînement mardi 15 h–18 h : combien de séances bougent ?',
    ctrl: [{ cle: 'stabilite', type: 'bool', nom: 'garder les créneaux encore valables' }],
    calculer(d, r) {
      const stage = { uid: 'sport-x', calendrier: 'cal-sport', calendrier_nom: 'Sport', debut: '2026-12-01T15:00', fin: '2026-12-01T18:00', titre: 'Stage', disponibilite: 'occupé', journee: false };
      const n = (rp) => { const x = C(d, { rp }); x.evenements.push(stage); replanifier(x, 'stage'); return x.differences; };
      const a = n({}), b = n(r);
      return { mesure: 'changements de planning', avant: a.length, apres: b.length, lignes: b.map((x) => [x.action, `${x.matiere} · ${x.chapitre}`, x.avant || '—', x.apres || '—', x.raison]) };
    } },
  { id: 'dld', titre: 'Dernière ligne droite (veille du contrôle)', explique: 'Une séance courte (quiz + fiche) la veille de chaque contrôle.',
    ctrl: [{ cle: 'derniere_ligne_droite', type: 'bool', nom: 'dernière ligne droite' }],
    calculer(d, r) { const f = (rp) => C(d, { rp }).plan.seances.filter((s) => s.type === 'derniere_ligne_droite').length; return { mesure: 'séances « dernière ligne droite »', avant: f({}), apres: f(r), lignes: [] }; } },
  { id: 'matiere', titre: 'Jamais deux fois la même matière d’affilée', explique: 'Alterner évite la fatigue sur une seule matière.',
    ctrl: [{ cle: 'eviter_meme_matiere', type: 'bool', nom: 'éviter la même matière d’affilée' }],
    calculer(d, r) {
      const f = (rp) => { const s = C(d, { rp }).plan.seances; let n = 0; for (let i = 1; i < s.length; i++) if (s[i].debut.slice(0, 10) === s[i - 1].debut.slice(0, 10) && s[i].matiere === s[i - 1].matiere) n++; return n; };
      return { mesure: 'enchaînements même matière', avant: f({}), apres: f(r), lignes: [] };
    } },
  { id: 'charge', titre: 'Garde de charge', explique: 'Séances et minutes de révision par jour au plus.',
    ctrl: [{ cle: 'max_seances_jour', type: 'select', nom: 'séances par jour', valeurs: [[1, '1'], [2, '2'], [3, '3']] },
      { cle: 'max_minutes_jour', type: 'select', nom: 'minutes par jour', valeurs: [[60, '60'], [120, '120'], [180, '180']] }],
    calculer(d, r) { const a = C(d).plan, b = C(d, { rp: r }).plan; return { mesure: 'séances (refus)', avant: a.seances.length, apres: b.seances.length, lignes: b.refus.map((x) => [`${x.matiere} · ${x.chapitre}`, x.raison]) }; } },
  { id: 'journee', titre: 'Journée entière (anniversaire…)', explique: 'Souple : 1 séance au plus ce jour-là ; bloquant : aucune ; ignorer : comme un jour normal.',
    ctrl: [{ cle: 'journee_entiere', type: 'select', nom: 'journée entière', valeurs: [['souple', 'souple'], ['bloquant', 'bloquant'], ['ignorer', 'ignorer']] }],
    calculer(d, r) { const f = (rp) => C(d, { rp }).plan.seances.filter((s) => s.debut.startsWith('2026-12-06')).length; return { mesure: 'séances le dimanche 06/12', avant: f({}), apres: f(r), lignes: [] }; } },
  { id: 'autonomie', titre: 'Autonomie (1 à 4)', explique: '1 : je propose tout ; 2 : j’ajoute, tu valides les déplacements ; 3 : j’ajoute et je déplace ; 4 : pilote automatique.',
    ctrl: [{ cle: 'autonomie', type: 'select', nom: 'niveau', valeurs: [[1, '1'], [2, '2'], [3, '3'], [4, '4']] }],
    calculer(d, r) {
      const f = (rp) => { const x = C(d, { rp }); x.evenements.push({ uid: 'sport-x', calendrier: 'cal-sport', calendrier_nom: 'Sport', debut: '2026-12-01T15:00', fin: '2026-12-01T18:00', titre: 'Stage', disponibilite: 'occupé', journee: false }); replanifier(x, 'stage'); return x; };
      const a = f({}), b = f(r);
      return { mesure: 'changements en attente de ta validation', avant: a.propositions.length, apres: b.propositions.length, lignes: b.propositions.map((x) => [x.action, `${x.matiere} · ${x.chapitre}`, x.raison]) };
    } },
  { id: 'seance', titre: 'Préparation de la note : étapes', explique: 'Validation du gabarit, régénération de la section fautive, contrôle de couverture, statut « à relire ». Un défaut (quiz à 7 questions) est injecté.',
    ctrl: [{ cle: 'etape_validation', type: 'bool', nom: 'validation' }, { cle: 'etape_regeneration', type: 'bool', nom: 'régénération' },
      { cle: 'etape_couverture', type: 'bool', nom: 'couverture' }, { cle: 'statut_a_relire_si_incertain', type: 'bool', nom: 'statut « à relire »' }],
    defauts: { etape_validation: true, etape_regeneration: true, etape_couverture: true, statut_a_relire_si_incertain: true },
    calculer(d, r) {
      const m = C(d), s = m.plan.seances.find((x) => x.matiere === 'Mathématiques');
      const a = preparerSeance(m, s, { defauts: ['quiz_7'] }), b = preparerSeance(m, s, { defauts: ['quiz_7'], r });
      const nq = (x) => (x.note ? (x.note.match(/^> \[!question\]-/gm) || []).length : 0);
      return { mesure: 'questions du quiz dans la note (8 attendues)', avant: nq(a), apres: nq(b), lignes: [['avant', a.statut, a.regenerations ? a.regenerations.length : 0], ['après', b.statut, b.regenerations ? b.regenerations.length : 0]] };
    } },
  { id: 'atelier', titre: 'Atelier : recherche', explique: 'Mots rares, lignes voisines, seuil de réponse, poids des notes « à relire ». 10 questions à réponse connue + 5 hors cours.',
    ctrl: [{ cle: 'atelier_idf', type: 'bool', nom: 'mots rares' }, { cle: 'atelier_voisins', type: 'bool', nom: 'lignes voisines' },
      { cle: 'atelier_seuil', type: 'select', nom: 'seuil', valeurs: [[0, '0'], [0.5, '0,5'], [0.75, '0,75'], [0.9, '0,9']] }, { cle: 'atelier_poids_non_valide', type: 'bool', nom: 'poids réduit « à relire »' }],
    defauts: AT.ATELIER,
    calculer(d, r) {
      const m = C(d), ps = atelierPassages(m), a = AT.mesurer(ps), b = AT.mesurer(AT.passages(m.fichiers, null, r), r);
      return { mesure: 'réponses justes + refus corrects (sur 15)', avant: a.justes + a.refus, apres: b.justes + b.refus, lignes: b.detail.map((x) => [x.question, x.ok ? '[[ok]]' : '[[non]]', x.citation || '—']) };
    } },
  { id: 'rythme', titre: 'Rythme des synchros Pronote', explique: 'Toutes les 3 h par défaut, plus une avant chaque séance ; limite et recul après erreur.',
    ctrl: [{ cle: 'intervalle_min', type: 'select', nom: 'intervalle', valeurs: [[60, '1 h'], [180, '3 h'], [360, '6 h']] }],
    defauts: PN.RYTHME,
    calculer(d, r) {
      const n = (rr) => { let e = {}, k = 0; for (let t = 7 * 60; t < 22 * 60; t += 10) { const h = `2026-11-30T${PL.hhmm(t)}`; if (PN.autorise(e, h, 'rythme', rr)[0]) { e = PN.apresTentative(e, h, true); k++; } } return k; };
      return { mesure: 'lectures de Pronote sur une journée', avant: n(PN.RYTHME), apres: n({ ...PN.RYTHME, ...r }), lignes: [] };
    } },
];

/** Les valeurs par défaut d'une carte (réglages du planificateur, de l'Atelier, du rythme…). */
export function defautsCarte(c) {
  const base = c.defauts || PL.PLANIF;
  return Object.fromEntries(c.ctrl.map((x) => [x.cle, base[x.cle]]));
}
