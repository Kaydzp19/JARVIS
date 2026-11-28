// L'orchestrateur — jumeau de noyau/regions/orchestrateur.py (mêmes événements, mêmes nombres).
import * as A from './amygdale.js';
import * as G from './ganglions.js';
import * as L from './langage.js';
import * as M from './memoire.js';
import * as N from './neocortex.js';
import * as P from './prefrontal.js';
import * as R from './reve.js';
import { reglages } from './commun.js';

export const AGENTS = { chercher: null, planifier: 'planifier', rediger: 'proposer', resume: 'proposer',
  comparer: 'comparer', verifier: 'verifier' };
export const AGENTS_EN_PLUS = ['chercheur', 'developpeur', 'secretaire', 'archiviste', 'reveur'];
const MOTS_COMPLET = ['tout le projet', 'complet', 'complete', 'toutes les notes', "l'ensemble"];

export function etatInitial(notes, synapses, r) {
  return { notes, synapses: synapses ?? N.synapsesDeDepart(notes, r), budget: { api_eur: 0.0, abonnement: 0.0 },
    scores: {}, memoire: M.vide(r), servies: [], journal: [], propositions: [], ecritures_jour: 0, rejetees: [],
    prochain_id: 1 };
}

export const longueur = (n) => L.jetons(n.titre + '\n' + n.texte);
const ev = (type, donnees) => ({ type, donnees });
const refusTries = (refus) => Object.entries(refus).map(([k, v]) => [Number(k), v]).sort((a, b) => a[0] - b[0]);

function proposition(e, projet, titre, notes, raison, acteur) {
  const p = { projet, id: e.prochain_id, titre, statut: 'en attente', notes: [...notes], raison, acteur };
  e.propositions.push(p);
  e.prochain_id += 1;
  return p;
}

export function traiter(etat, demande, projet, modele, aujourdHui, r, options) {
  r = reglages(r);
  const o = options || {};
  const e = { ...etat, budget: { ...etat.budget }, scores: { ...etat.scores }, servies: [...etat.servies],
    journal: [...etat.journal], propositions: [...etat.propositions] };
  const evs = [ev('etat', { etat: 'ECOUTE' }), ev('etat', { etat: 'ANALYSE' })];
  let [mem] = M.tour(e.memoire, r);
  [mem] = M.retenir(mem, 'projet', projet, r);
  [mem] = M.retenir(mem, 'demande', demande, r);
  e.memoire = mem;

  const imp = A.importances(e.notes, aujourdHui, undefined, r);
  const trace = N.solliciter(e.notes, demande, e.synapses, modele, projet, imp, r);
  const parId = new Map(e.notes.map((n) => [n.id, n]));
  let ids = trace.retenues.map((x) => x.id);
  for (const i of ids.slice(0, 2)) [mem] = M.retenir(mem, `note:${i}`, parId.get(i).titre, r);
  e.memoire = mem;
  const duProjet = e.notes.filter((n) => n.projet === projet && !n.quarantaine);
  const dn = L.normaliser(demande);
  if (MOTS_COMPLET.some((m) => dn.includes(m))) {
    ids = ids.concat([...duProjet].sort((a, b) => a.id - b.id).map((n) => n.id).filter((i) => !ids.includes(i)));
  }
  const concernees = ids.map((i) => parId.get(i));
  const longueurs = Object.fromEntries(ids.map((i) => [i, longueur(parId.get(i))]));
  const pj = Math.trunc(o.pieces_jointes_jetons ?? 0);
  const fiche = P.fiche(demande, projet, concernees, ids.reduce((s, i) => s + longueurs[i], 0) + pj);
  const agent = AGENTS[fiche.type] ?? null;
  const budget = { ...e.budget, nuit: Boolean(o.nuit) };
  const choix = G.choisir(fiche, budget, e.scores, r);
  const bilan = { fiche, agent, choix, essais: [], garde: null, contrat: null };

  if (choix.niveau === null) {
    const part = e.budget.api_eur / r.budget_api_eur;
    evs.push(ev('trace', { ...trace, niveau: 0 }));
    evs.push(ev('depense', { niveau: 0, cout_eur: 0.0, api_eur: e.budget.api_eur, plafond_eur: r.budget_api_eur,
      palier: G.palier(part), abonnement: e.budget.abonnement / r.part_abonnement, bloque: true, raison: 'aucun niveau permis' }));
    const motif = refusTries(choix.refus).filter(([k]) => k >= fiche.difficulte).map(([k, v]) => `niveau ${k} : ${v}`).join('; ');
    evs.push(ev('etat', { etat: 'REPONSE' }), ev('parole', { texte: `Je bloque cette demande : ${motif}.`, fin: true, projet }),
      ev('etat', { etat: 'VEILLE' }));
    e.journal.push({ evenement: 'demande bloquée', raison: motif, projet });
    return [e, evs, bilan];
  }

  const reelle = o.difficulte_reelle ?? fiche.difficulte;
  let niveau = choix.niveau, ok = false;
  const essais = [];
  for (let tentative = 0; tentative < 2; tentative++) {
    const ctx = G.contexte(ids, niveau, longueurs);
    ok = niveau >= reelle;
    const jetons = 200 + ctx.jetons + pj;
    let alerte;
    [e.budget, alerte] = G.depense(e.budget, niveau, jetons, r);
    e.scores = G.apprendre(e.scores, fiche.type, niveau, ok);
    essais.push({ niveau, ok, jetons, contexte_ids: ctx.ids, alerte });
    evs.push(ev('depense', { niveau, cout_eur: G.cout(niveau, jetons), api_eur: e.budget.api_eur, plafond_eur: r.budget_api_eur,
      palier: G.palier(e.budget.api_eur / r.budget_api_eur), abonnement: e.budget.abonnement / r.part_abonnement, bloque: false }));
    if (ok || tentative === 1) break;
    const suivant = G.escalader({ ...choix, niveau });
    const [permis] = G.niveauxPermis(fiche, { ...e.budget, nuit: budget.nuit }, r);
    if (suivant === null || !permis.includes(suivant)) break;
    e.journal.push({ evenement: `escalade ${niveau} → ${suivant}`, raison: 'échec au premier essai', projet });
    niveau = suivant;
  }
  bilan.essais = essais;
  const utilises = niveau >= 2 ? essais[essais.length - 1].contexte_ids : trace.retenues.map((x) => x.id);
  bilan.contrat = P.contrat(fiche, niveau, utilises);
  evs.splice(2, 0, ev('trace', { ...trace, niveau, appel_ia: niveau >= 2, modele: modele.nom }));

  let action = o.action ?? null;
  if (action === null && agent === 'proposer' && ok) action = { geste: 'creer', zone: '_jarvis', origine_note: null };
  if (action !== null) {
    const acteur = `agent:${agent || 'orchestrateur'}`;
    const g = P.garde({ ...action, acteur }, r, r.quota_ecritures - e.ecritures_jour);
    bilan.garde = g;
    if (g.decision === 'proposer') {
      const cible = action.note;
      const connue = cible !== undefined && parId.has(cible);
      const titre = connue ? `Modifier « ${parId.get(cible).titre} »` : `Synthèse : ${[...demande].slice(0, 60).join('')}`;
      evs.push(ev('proposition', proposition(e, projet, titre, connue ? [cible] : utilises, g.raison, acteur)));
    } else e.ecritures_jour += 1;
    e.journal.push({ evenement: `garde : ${g.decision}`, raison: g.raison, projet });
  }

  const titres = utilises.slice(0, 3).map((i) => parId.get(i).titre);
  let texte;
  if (ok) {
    texte = utilises.length
      ? `D'après ${utilises.length} note(s) du projet ${projet} : ` + titres.map((t) => `« ${t} »`).join(', ')
        + `. (niveau ${niveau} — ${G.NIVEAUX[niveau - 1].nom})`
      : `Je n'ai rien trouvé dans le projet ${projet}. (niveau ${niveau})`;
    if (fiche.sensible) texte += ' Note sensible : tout est resté sur la machine.';
  } else {
    const plusHaut = refusTries(choix.refus).filter(([k]) => k > niveau).map(([, v]) => v);
    texte = `Je n'y arrive pas au niveau ${niveau}`
      + (essais.length > 1 ? ', même après une escalade' : (plusHaut.length ? `, et je ne peux pas monter plus haut (${plusHaut[0]})` : ''))
      + '. Je le note pour la nuit.';
  }
  evs.push(ev('etat', { etat: 'REPONSE' }), ev('parole', { texte, fin: true, projet }), ev('etat', { etat: 'VEILLE' }));
  if (ok && utilises.length) e.servies.push(utilises);
  e.journal.push({ evenement: `demande traitée (${fiche.type}, niveau ${niveau})`, raison: choix.raison, projet });
  return [e, evs, bilan];
}

export function dormir(etat, modele, aujourdHui, r) {
  r = reglages(r);
  const e = { ...etat, propositions: [...etat.propositions], journal: [...etat.journal] };
  const evs = [ev('nuit', { phase: 'debut' })];
  const res = R.nuitComplete(e.notes, e.synapses, modele, aujourdHui, e.servies, e.rejetees, r);
  const cr = res.compte_rendu;
  evs.push(ev('nuit', { phase: 'tri', progression: 0.25 }), ev('nuit', { phase: 'analyse', progression: 0.5 }),
    ev('nuit', { phase: 'reve', progression: 0.75 }), ev('nuit', { phase: 'reveil', progression: 1.0 }));
  for (const idee of cr.reveil.idees) {
    evs.push(ev('proposition', proposition(e, idee.projet, idee.idee, idee.sources, 'idée du rêve', 'agent:reveur')));
  }
  const resume = { renforcees: cr.tri.renforcees, archivees: cr.tri.archivees, rejouees: cr.tri.rejouees,
    candidates: cr.reve.candidates, idees: cr.reveil.idees.length };
  evs.push(ev('nuit', { phase: 'fin', compte_rendu: resume }));
  e.synapses = res.synapses; e.servies = [];
  e.journal.push({ evenement: 'nuit terminée', raison: `${resume.renforcees} renforcée(s), ${resume.idees} idée(s)`, projet: null });
  return [e, evs, cr];
}

export function decider(etat, propositionId, garder, raison = '') {
  const e = { ...etat, propositions: etat.propositions.map((p) => ({ ...p })), rejetees: [...etat.rejetees] };
  const p = e.propositions.find((x) => x.id === propositionId);
  p.statut = garder ? 'validée' : 'refusée';
  if (!garder && raison) p.raison = raison;
  if (!garder && p.acteur === 'agent:reveur' && p.notes.length === 2) {
    e.rejetees.push({ projet: p.projet, a: p.notes[0], b: p.notes[1], raison: raison || 'refusée' });
  }
  return [e, [ev('proposition', p)]];
}
