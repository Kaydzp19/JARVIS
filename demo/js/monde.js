// Le MONDE de la démo : les données fictives (donnees/demo.json) + le vrai moteur (moteur/*.js).
// Toutes les décisions viennent du moteur (le même qu'en Python) ; ce fichier ne fait que les
// mettre au format de l'interface. Pur (aucun accès au DOM) : testé dans Node.

import * as A from '../moteur/amygdale.js';
import * as DG from '../moteur/digestion.js';
import * as G from '../moteur/ganglions.js';
import * as L from '../moteur/langage.js';
import * as N from '../moteur/neocortex.js';
import * as O from '../moteur/orchestrateur.js';
import * as T from '../moteur/thalamus.js';
import { reglages } from '../moteur/commun.js';

export const REGIONS = [
  { id: 'prefrontal', nom: 'Cortex préfrontal', couleur: '#FF8A3D', role: 'Orchestrateur, mémoire de travail, frein (garde d’écriture).', module: 'moteur/orchestrateur.js · prefrontal.js · memoire.js' },
  { id: 'hippocampe', nom: 'Hippocampe', couleur: '#B08CFF', role: 'Mémoire récente ; rejoue la journée pendant la nuit.', module: 'moteur/hippocampe.js' },
  { id: 'neocortex', nom: 'Néocortex', couleur: '#4CC9FF', role: 'Les notes (neurones) et les synapses ; notation, propagation, sélection.', module: 'moteur/neocortex.js' },
  { id: 'amygdale', nom: 'Amygdale', couleur: '#FF5A6E', role: 'Importance de 0 à 1 (urgence, échéance, enjeu, répétition) ; ralentit l’oubli.', module: 'moteur/amygdale.js' },
  { id: 'thalamus', nom: 'Thalamus', couleur: '#FFD84A', role: 'Filtre d’entrée : ignorer, archiver, quarantaine ou transmettre.', module: 'moteur/thalamus.js' },
  { id: 'sensoriel', nom: 'Cortex sensoriels', couleur: '#7DE3A0', role: 'Format standard des entrées (voix, agenda, mails, fichiers, machine).', module: 'moteur/sensoriel.js' },
  { id: 'ganglions', nom: 'Ganglions de la base', couleur: '#5BE0D0', role: 'Routeur de modèles à 6 niveaux ; apprend de ses résultats.', module: 'moteur/ganglions.js' },
  { id: 'cervelet', nom: 'Cervelet', couleur: '#E59CFF', role: 'Routines : une action réussie 3 fois de suite est proposée en automatique.', module: 'moteur/cervelet.js' },
  { id: 'langage', nom: 'Aires du langage', couleur: '#F1F8FF', role: 'Adaptateur de modèle (faux modèle ici) et voix du navigateur.', module: 'moteur/langage.js · js/parole.js' },
  { id: 'calleux', nom: 'Corps calleux', couleur: '#8FA9C2', role: 'Le pont MCP : se_souvenir, proposer, activer, journal.', module: 'noyau/serveur_mcp.py (mode réel)' },
];

const deux = (n) => String(n).padStart(2, '0');
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function creerMonde(donnees, options = {}) {
  const extensions = options.extensions || [];          // les extensions des projets séparés (voir js/extensions.js)
  const r = reglages({ ...Object.assign({}, ...extensions.map((x) => x.reglages || {})), ...(options.reglages || {}) });
  const modele = new L.FauxModele();
  const aujourdHui = donnees.aujourd_hui;
  const notes = donnees.notes.map((n) => ({ ...n }));
  const parId = new Map(notes.map((n) => [n.id, n]));
  let etat = O.etatInitial(notes, donnees.synapses.map((s) => ({ ...s })), r);
  etat = { ...etat, budget: { ...donnees.budget }, scores: { ...donnees.scores },
    propositions: donnees.propositions.map((p) => ({ ...p, jaune: false })),
    rejetees: donnees.rejetees.map((x) => ({ projet: x.projet, a: x.a, b: x.b, raison: x.raison })),
    prochain_id: Math.max(0, ...donnees.propositions.map((p) => p.id)) + 1 };
  const session = { cout: 0, appels: 0, demandes: 0, nuits: 0 };
  const journal = [];
  const derniereNuit = donnees.historique.nuits[donnees.historique.nuits.length - 1];
  let resumeNuit = { renforcees: derniereNuit.renforcees, archivees: derniereNuit.archivees, idees: 0, date: derniereNuit.date };
  const heure = () => options.heure || (() => { const d = new Date(); return deux(d.getHours()) + ':' + deux(d.getMinutes()); })();
  const noter = (projet, acteur, evenement, prive = false) => {
    journal.unshift({ heure: heure(), projet: projet || '—', acteur, evenement, prive });
    journal.length = Math.min(journal.length, 40);
  };
  noter('tous', 'sommeil', `nuit du ${derniereNuit.date} : ${derniereNuit.renforcees} synapse(s) renforcée(s), ${derniereNuit.archivees} archivée(s)`);

  const projets = donnees.projets.map((p) => p.nom);
  const imp = () => A.importances(etat.notes, aujourdHui, undefined, r);

  function vueSphere() {
    const importances = imp();
    return {
      demo: true, mode_ia: 'simule',
      projets: donnees.projets.map((p) => {
        const du = etat.notes.filter((n) => n.projet === p.nom);
        const ids = new Set(du.map((n) => n.id));
        return { nom: p.nom, couleur: p.couleur, description: p.description, demo: true, sensible: false,
          neurones: du.map((n) => ({ id: n.id, titre: n.titre, validee: !n.quarantaine, sensible: !!n.sensible,
            quarantaine: !!n.quarantaine, origine: n.origine, importance: Math.round((importances[n.id] || 0) * 1000) / 1000 })),
          synapses: etat.synapses.filter((s) => !s.archivee && ids.has(s.a)).map((s) => ({ a: s.a, b: s.b, poids: s.poids })),
          propositions: etat.propositions.filter((x) => x.projet === p.nom && x.statut === 'en attente'), reves: [] };
      }),
    };
  }

  /** La trace du moteur au format de la vague (titres en plus : l'interface est locale). */
  function traceVague(t) {
    const notation = new Map(t.notation.map((x) => [x.id, x]));
    return { projet: t.projet, requete: t.requete, notees: t.notation.length, appel_ia: !!t.appel_ia, graines: t.graines,
      retenues: t.retenues.map((x) => ({ id: x.id, titre: parId.get(x.id).titre, score: Math.round(x.score * 1e4) / 1e4,
        pertinence: Math.round((notation.get(x.id)?.sens || 0) * 1e4) / 1e4, force: Math.round((notation.get(x.id)?.force || 0) * 1e3) / 1e3,
        sensible: !!parId.get(x.id).sensible, rang: x.rang })),
      intermediaires: t.intermediaires,
      synapses: t.synapses_traversees.map((s) => ({ a: Math.min(s.de, s.vers), b: Math.max(s.de, s.vers), poids: s.poids })) };
  }

  function demander(texte, projet, opts = {}) {
    const [e2, evs, bilan] = O.traiter(etat, texte, projet, modele, aujourdHui, r, opts);
    etat = e2;
    session.demandes++;
    const depenses = evs.filter((x) => x.type === 'depense').map((x) => x.donnees);
    depenses.forEach((d) => { session.cout += d.cout_eur; if (d.niveau) session.appels++; });
    const trace = evs.find((x) => x.type === 'trace')?.donnees;
    const parole = evs.filter((x) => x.type === 'parole').map((x) => x.donnees.texte).join(' ');
    const nouvelles = evs.filter((x) => x.type === 'proposition').map((x) => x.donnees);
    nouvelles.forEach((p) => { const q = etat.propositions.find((y) => y.id === p.id); if (q) q.jaune = true; });
    const niveau = bilan.essais.length ? bilan.essais[bilan.essais.length - 1].niveau : null;
    noter(projet, 'orchestrateur', niveau == null ? `bloqué : « ${texte} »` : `« ${texte} » · niveau ${niveau}${bilan.essais.length > 1 ? ' (escalade)' : ''}`,
      !!bilan.fiche.sensible);
    if (bilan.garde) noter(projet, 'garde_écriture', `${bilan.garde.decision} · ${bilan.garde.raison}`);
    return { evenements: evs, bilan, parole, nouvelles, depenses, trace: trace ? traceVague(trace) : null, niveau };
  }

  function dormir() {
    const avant = new Map(etat.synapses.map((s) => [s.id, s]));
    const [e2, evs, cr] = O.dormir(etat, modele, aujourdHui, r);
    etat = e2;
    session.nuits++;
    const bilan = { projets: [], renforcees: [], archivees: [], propositions: [] };
    const projetDe = (s) => parId.get(s.a).projet;
    etat.synapses.forEach((s) => {
      const a = avant.get(s.id);
      if (!a) return;
      if (cr.ids_renforcees.includes(s.id)) bilan.renforcees.push({ projet: projetDe(s), a: s.a, b: s.b });
      if (s.archivee && !a.archivee) bilan.archivees.push({ projet: projetDe(s), a: s.a, b: s.b });
    });
    evs.filter((x) => x.type === 'proposition').forEach((x) => {
      const p = etat.propositions.find((y) => y.id === x.donnees.id);
      p.jaune = true;
      bilan.propositions.push({ ...p, type: 'synthese' });
    });
    projets.forEach((nom) => bilan.projets.push({ projet: nom, renforcees: bilan.renforcees.filter((x) => x.projet === nom).length,
      archivees: bilan.archivees.filter((x) => x.projet === nom).length,
      idee: (bilan.propositions.find((p) => p.projet === nom) || {}).titre || null }));
    resumeNuit = { renforcees: bilan.renforcees.length, archivees: bilan.archivees.length, idees: bilan.propositions.length,
      date: `${aujourdHui.slice(8, 10)}/${aujourdHui.slice(5, 7)} (simulée)` };
    noter('tous', 'sommeil', `${bilan.renforcees.length} renforcée(s), ${bilan.archivees.length} archivée(s), ${bilan.propositions.length} idée(s)`);
    return { bilan, evenements: evs, compte_rendu: cr };
  }

  function decider(id, garder, raison = '') {
    const [e2, evs] = O.decider(etat, id, garder, raison);
    etat = e2;
    const p = evs[0].donnees;
    noter(p.projet, 'kayd', `${garder ? 'validée' : 'refusée'} : ${p.titre}${!garder && raison ? ' (' + raison + ')' : ''}`);
    return p;
  }

  /** Un élément qui arrive (mail, import…) : le thalamus décide. Un import entre en quarantaine. */
  function recevoir(element) {
    const du = etat.notes.filter((n) => n.projet === element.projet && !n.quarantaine);
    const v = T.verdict(element, du, modele, r);
    let note = null;
    if (v.verdict === 'quarantaine' || v.verdict === 'transmettre') {
      note = { id: Math.max(...etat.notes.map((n) => n.id)) + 1, projet: element.projet, titre: element.titre, texte: element.texte,
        date: aujourdHui, origine: v.verdict === 'quarantaine' ? 'import' : 'humain', importance: null, sensible: false,
        quarantaine: v.verdict === 'quarantaine', echeance: null, liens: [] };
      etat = { ...etat, notes: etat.notes.concat([note]) };
      parId.set(note.id, note);
    }
    noter(element.projet, 'thalamus', `« ${element.titre} » : ${v.verdict} (${v.raison})`);
    return { ...v, note };
  }

  /** Digestion de conversations importées : notes dérivées (quarantaine), mesures avant / après. */
  function digerer(lot) {
    const base = etat.notes.filter((n) => n.id < DG.BASE_ID);
    const d = DG.digerer(lot.conversations, base, etat.synapses, modele, r);
    const etapes = DG.mesurerEtapes(lot.conversations, base, etat.synapses, lot.questions, modele, aujourdHui, r);
    etat = { ...etat, notes: base.concat(d.derivees), synapses: etat.synapses.filter((s) => s.a < DG.BASE_ID).concat(d.synapses) };
    d.derivees.forEach((n) => parId.set(n.id, n));
    const nouvelles = d.propositions.map((p) => {
      const prop = { projet: parId.get(p.notes[0]).projet, id: etat.prochain_id, titre: `À vérifier : « ${parId.get(p.notes[0]).titre} »`,
        statut: 'en attente', notes: p.notes, raison: p.raison, acteur: 'agent:hippocampe', jaune: true };
      etat = { ...etat, prochain_id: etat.prochain_id + 1, propositions: etat.propositions.concat([prop]) };
      return prop;
    });
    noter('tous', 'hippocampe', `digestion : ${d.stats.conversations} conversations → ${d.stats.notes} notes (${d.stats.doublons} doublons, ${d.stats.contradictions} contradictions)`);
    return { stats: d.stats, etapes, propositions: nouvelles, verdicts: d.verdicts };
  }

  function depense() {
    const mois = donnees.historique.mois.map((m, i, l) => ({ mois: MOIS[Number(m.mois.slice(5, 7)) - 1],
      montant: Math.round((i === l.length - 1 ? etat.budget.api_eur : m.api_eur) * 100) / 100 }));
    const part = etat.budget.api_eur / r.budget_api_eur;
    return { session: session.cout, aujourd_hui: session.cout, mois: etat.budget.api_eur, plafond: r.budget_api_eur,
      palier: G.palier(part), part, abonnement: etat.budget.abonnement / r.part_abonnement, mode_ia: 'simule',
      appels_session: session.appels, serie: mois, par_niveau: donnees.historique.mois[donnees.historique.mois.length - 1].appels };
  }

  const monde = {
    r, modele, aujourdHui, projets, regions: REGIONS,
    get etat() { return etat; },
    set budget(b) { etat = { ...etat, budget: { ...etat.budget, ...b } }; },
    vueSphere, demander, dormir, decider, recevoir, depense, digerer,
    aValider: () => etat.propositions.filter((p) => p.statut === 'en attente').map((p) => ({ ...p, type: p.acteur === 'agent:reveur' ? 'synthese' : 'note' })),
    journal: () => journal.map((l) => ({ ...l })),
    note: (id) => parId.get(id),
    resumeNuit: () => ({ ...resumeNuit }),
    session: () => ({ ...session }),
    entreProjets: () => N.synapsesEntreProjets(etat.notes, etat.synapses),
    memoire: () => etat.memoire,
    importances: imp,
  };
  // Outils publics donnés aux extensions de projet : réglages, modèle, état (lecture et écriture), journal.
  const ctx = { r, modele, aujourdHui, parId, noter, get etat() { return etat; }, set etat(e) { etat = e; } };
  for (const x of extensions) if (x.etendreMonde) Object.defineProperties(monde, Object.getOwnPropertyDescriptors(x.etendreMonde(ctx)));
  return monde;
}
