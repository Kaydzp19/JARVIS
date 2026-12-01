// Source de DÉMONSTRATION « prototype maximal » : les données fictives de donnees/demo.json et le
// VRAI moteur (moteur/*.js, identique au Python). Même interface que la source réelle
// (js/donnees.js), pour que l'interface ne fasse aucune différence. Rien n'est enregistré.

import * as N from '../moteur/neocortex.js';
import * as A from '../moteur/amygdale.js';
import { normaliser as normaliserEv, valider } from './widgets/contrat.js';
import { creerMonde, REGIONS } from './monde.js';
import * as DP from '../moteur/depot.js';
import { normaliser } from './outils.js';
import * as PL from './planification.js';

const deux = (n) => String(n).padStart(2, '0');

/** Routage par code (aucune IA) : quel hologramme, ou une question à la mémoire. */
export function router(texte) {
  const t = normaliser(texte);
  if (/(simule|simuler|lance)/.test(t) && /(nuit|reve|sommeil)/.test(t)) return 'nuit';
  if (/(ouvre|ouvrir|montre).*(sensible|privee|secrete)/.test(t)) return 'note_privee';
  if (/relecture|a relire|relire/.test(t)) return 'relecture';
  if (/reviser|revision du jour|a reviser/.test(t)) return 'reviser';
  if (/memoire de travail|en tete|tu retiens/.test(t)) return 'memoire_travail';
  if (/\bregions?\b|cerveau|modules du/.test(t)) return 'regions';
  if (/\bmachine\b|systeme|\bpc\b|\bgpu\b|vram|\bcpu\b|\bram\b|processeur|temperature/.test(t)) return 'systeme';
  if (/meteo|pluie|pleuvoir/.test(t)) return 'meteo';
  if (/depense|budget ia|\bcouts?\b|plafond|combien .*(coute|depense)/.test(t)) return 'depense';
  if (/progression|avancement|avance des projets|graphique/.test(t)) return 'progression';
  if (/planification|planning|agenda|\btaches?\b|demain|aujourd.hui|semaine|rendez/.test(t) && !/planifie/.test(t)) return 'planification';
  if (/(resume|bilan).*(nuit)|derniere nuit/.test(t)) return 'resume_nuit';
  return 'se_souvenir';
}

export function projetDemande(texte, choisi, projets) {
  const t = normaliser(texte);
  for (const p of projets) if (new RegExp(`\\b${normaliser(p)}\\b`).test(t)) return p;
  if (/\b(tous|toutes|mes projets|ensemble|transversal)\b/.test(t)) return '*';
  return choisi;
}

export function mesureMachine(t, chargeIa = 0) {
  const onde = (Math.sin(t / 60) + 1) / 2;
  const m = { source: 'demo', machine: 'PC cible (fictif) · Windows', systeme: 'Windows', cpu_nom: 'AMD Ryzen 7 5700X',
    cpu: Math.round((8 + 14 * onde + 50 * chargeIa) * 10) / 10,
    gpu: { nom: 'NVIDIA GeForce RTX 5070', charge: Math.round((3 + 6 * onde + 85 * chargeIa) * 10) / 10,
      vram_utilisee_go: Math.round((0.9 + 0.3 * onde + 8.6 * chargeIa) * 100) / 100, vram_totale_go: 12 },
    ram: { utilisee_go: Math.round((9.5 + 2 * onde + 6 * chargeIa) * 10) / 10, totale_go: 32 },
    temperatures: { cpu: Math.round(38 + 10 * onde + 30 * chargeIa), gpu: Math.round(34 + 6 * onde + 38 * chargeIa) } };
  m.ram.pourcent = Math.round(m.ram.utilisee_go / 32 * 1000) / 10;
  m.alertes = [];
  if (m.temperatures.gpu >= 83) m.alertes.push(`GPU chaud : ${m.temperatures.gpu} °C`);
  if (m.temperatures.cpu >= 85) m.alertes.push(`CPU chaud : ${m.temperatures.cpu} °C`);
  if (m.gpu.vram_utilisee_go / 12 >= 0.95) m.alertes.push('VRAM presque pleine');
  return m;
}

export async function chargerDonnees() {
  const r = await fetch(new URL('../donnees/demo.json', import.meta.url));
  if (!r.ok) throw new Error('données de démo introuvables');
  return r.json();
}

/** Les réglages choisis dans le Laboratoire (gardés dans ce navigateur) s'appliquent aussi à la démo. */
export function reglagesDuLabo() {
  try { return JSON.parse(localStorage.getItem('jarvis-labo-reglages') || '{}'); } catch (e) { return {}; }
}
const NOMS_DEPOT = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];

export function creerSourceMoteur(donnees, options = {}) {
  const monde = creerMonde(donnees, { ...options, reglages: { ...(options.reglages || (typeof localStorage !== 'undefined' ? reglagesDuLabo() : {})) } });
  try { monde.consentement = JSON.parse(localStorage.getItem('jarvis-labo-consentement') || '{}'); } catch (e) { /* aucun accord */ }
  // Le planning suit la vraie date (tâches fictives placées autour d'aujourd'hui) ; l'historique reste daté.
  const auj = options.aujourdhui || (() => { const d = new Date(); return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`; })();
  const projets = monde.projets;
  const affichages = new Map();
  let idAffichage = 0, chargeIa = 0, horlogeMachine = options.t0 ?? 0;
  const histMachine = [];

  function afficher(ev) {
    const e = valider(ev);
    if (e.length) throw new Error('Affichage invalide : ' + e.join('; '));
    idAffichage++;
    const n = { ...normaliserEv(ev), id: idAffichage, version: 1 };
    affichages.set(n.id, n);
    return n;
  }
  const rep = (route, outil, reponse, affichage = null, recherche = null, extra = {}) =>
    ({ route, outil, routeur: 'routeur : aucun appel IA', reponse, affichage, recherche, renforcement: null, ...extra });

  // ---- machine (valeurs fictives du PC cible ; un modèle qui tourne fait monter le GPU) ----
  function machine() {
    horlogeMachine += 5;
    chargeIa = Math.max(0, chargeIa * 0.6);
    const m = mesureMachine(horlogeMachine, chargeIa);
    histMachine.push({ heure: '', cpu: m.cpu, gpu: m.gpu.charge });
    if (histMachine.length > 24) histMachine.shift();
    return { ...m, historique: histMachine.slice() };
  }

  // ---- planification (fausses tâches des trois projets) ----
  const notesDe = (p) => monde.etat.notes.filter((n) => n.projet === p && !n.quarantaine);
  const titresNotes = Object.fromEntries(projets.map((p) => [p, Object.fromEntries(notesDe(p).map((n) => [n.id, n.titre]))]));
  const taches = Object.fromEntries(projets.map((p) => [p, []]));
  let idTache = 0;
  const ajouterTache = (projet, champs) => {
    const t = PL.validerChamps(champs, { notes: notesDe(projet) });
    idTache++;
    taches[projet].push({ id: idTache, statut: 'à faire', echeance: null, heure: null, rappel: null, note_id: null, ...t,
      ancre: t.recurrence !== 'aucune' ? t.echeance : null });
    return idTache;
  };
  const idNote = (p, titre) => (notesDe(p).find((n) => n.titre === titre) || {}).id ?? null;
  [['Atelier', [['Recevoir l’émail', 0, '10:00', 30, 'haute', 'aucune', 'Commande d’émail de novembre'],
    ['Photos de la collection d’hiver', 1, '09:00', 120, 'haute', 'aucune', 'Séance photo'],
    ['Préparer le stand du salon', 4, '14:00', 90, 'normale', 'aucune', 'Préparation du salon de Noël'],
    ['Expédition des commandes', 0, '16:00', 60, 'normale', 'hebdomadaire', 'Expédition des commandes']]],
   ['Veille', [['Trier les sources', 2, '08:30', 60, 'normale', 'hebdomadaire', 'Méthode de tri'],
    ['Rédiger le numéro spécial fêtes', 1, '14:00', 120, 'haute', 'aucune', 'Numéro spécial fêtes']]],
   ['Coach', [['Tester le mode sombre', 2, '11:00', 45, 'normale', 'aucune', 'Plan de l’hiver'],
    ['Répondre aux testeurs', 3, '17:00', 30, 'basse', 'aucune', 'Retours des testeurs']]],
  ].forEach(([projet, liste]) => liste.forEach(([titre, j, heure, duree, priorite, recurrence, note]) => {
    ajouterTache(projet, { titre, date: PL.plusJours(auj, j), heure, duree, priorite, recurrence, rappel: j === 0 ? 10 : null,
      note_id: note ? idNote(projet, note.replace('’', "'")) : null });
  }));
  const trouverTache = (projet, id) => {
    const t = (taches[projet] || []).find((x) => x.id === Number(id));
    if (!t) throw new Error('Tâche introuvable.');
    return t;
  };
  function donneesPlanif(projet, debut = auj, vue = 'semaine') {
    let jours = 7;
    if (vue === 'semaine') debut = PL.lundi(debut); else if (vue === 'jour') jours = 1;
    const l = PL.lister(taches, projet, debut, jours, titresNotes);
    return { projet, lecture_seule: projet === '*', vue, debut, jours, aujourd_hui: auj, projets,
      taches: l.taches, sans_date: l.sans_date, notes: projet === '*' ? [] : notesDe(projet).map((n) => ({ id: n.id, titre: n.titre })),
      externes: { disponible: true, evenements: [], source: 'démo', masque: false, modifiable: false },
      priorites: PL.PRIORITES, recurrences: PL.RECURRENCES };
  }
  const evenementPlanif = (projet, debut, vue) => afficher({ scene: 'planification', titre: 'Planification', projet, fermeture: 0,
    donnees: donneesPlanif(projet, debut, vue),
    controles: { onglets: ['liste', 'jour', 'semaine'], filtres: projets.concat(['tous']) },
    actions: [{ id: 'precedent', libelle: 'Précédent' }, { id: 'aujourdhui', libelle: 'Aujourd’hui' }, { id: 'suivant', libelle: 'Suivant' }] });

  // ---- données des hologrammes ----
  function progression() {
    const semaines = [], series = donnees.projets.map((p) => ({ projet: p.nom, couleur: p.couleur, valeurs: [],
      synapses: monde.etat.synapses.filter((s) => !s.archivee && monde.note(s.a).projet === p.nom).length }));
    let d = PL.lundi('2026-06-01');
    while (d <= auj) {
      semaines.push(d.slice(8, 10) + '/' + d.slice(5, 7));
      series.forEach((s) => s.valeurs.push(monde.etat.notes.filter((n) => n.projet === s.projet && !n.quarantaine && n.date <= PL.plusJours(d, 6)).length));
      d = PL.plusJours(d, 7);
    }
    return { semaines, series };
  }
  function regions(focus) {
    const e = monde.etat, dep = monde.depense(), mem = monde.memoire();
    const q = e.notes.filter((n) => n.quarantaine).length;
    const imp = monde.importances(), fortes = Object.values(imp).filter((v) => v >= 0.6).length;
    const mesures = {
      prefrontal: `${monde.session().demandes} demande(s) · autonomie ${monde.r.autonomie} · ${e.propositions.filter((p) => p.statut === 'en attente').length} à valider`,
      hippocampe: `${e.servies.length} groupe(s) de notes servies aujourd’hui, rejouées cette nuit`,
      neocortex: `${e.notes.length - q} notes · ${e.synapses.filter((s) => !s.archivee).length} synapses actives · ${e.synapses.filter((s) => s.archivee).length} archivées`,
      amygdale: `${fortes} note(s) d’importance ≥ 0,6`,
      thalamus: `${q} note(s) en quarantaine · sévérité ${monde.r.severite_thalamus}`,
      sensoriel: '5 sources standard : voix, agenda, mail, fichier, machine',
      ganglions: `${dep.mois.toFixed(2).replace('.', ',')} € ce mois-ci · palier ${dep.palier} %`,
      cervelet: `seuil de routine : ${monde.r.seuil_routine} succès de suite`,
      langage: `faux modèle ${monde.modele.nom} · voix du navigateur`,
      calleux: '4 messages : se_souvenir, proposer, activer, journal',
    };
    return { focus: focus || null, memoire: mem.elements.length,
      regions: REGIONS.map((g) => ({ ...g, mesure: mesures[g.id] })) };
  }
  function comparateur(projet) {
    const jeux = {
      Coach: { options: [{ nom: 'Programme 5 km', notes: [5, 3, 4, 2] }, { nom: 'Programme 10 km', notes: [3, 4, 3, 5] }],
        criteres: ['Accessible aux débutants', 'Durée raisonnable', 'Risque de blessure faible', 'Objectif motivant'],
        source: 'D’après « Programme 5 km » et « Programme débutant 10 km ».' },
      Atelier: { options: [{ nom: 'Fournisseur d’émail', notes: [5, 4, 3, 4] }, { nom: 'Second fournisseur', notes: [3, 2, 5, 3] }],
        criteres: ['Rendu des couleurs', 'Délai', 'Prix', 'Fiabilité'], source: 'D’après « Comparatif des fournisseurs ».' },
      Veille: { options: [{ nom: 'Outil A (gratuit)', notes: [5, 3, 3] }, { nom: 'Outil B (payant)', notes: [2, 5, 4] }],
        criteres: ['Coût', 'Statistiques', 'Simplicité'], source: 'D’après « Outil d’envoi ».' },
    };
    return jeux[projet] || jeux.Atelier;
  }
  function meteo() {
    const pts = [6, 6, 7, 8, 9, 10, 10, 9, 8, 7, 7, 6, 6, 5, 5, 6, 7, 8, 9, 9, 8, 7, 7, 6];
    const jours = ['sam', 'dim', 'lun', 'mar', 'mer', 'jeu', 'ven'], codes = [3, 61, 61, 3, 0, 0, 3], hauts = [9, 8, 7, 9, 11, 12, 10];
    return { disponible: true, lieu: 'Ville fictive', actuelle: { temperature: 7, code: 3 },
      heures: pts.map((v, i) => ({ heure: deux((8 + i) % 24) + ':00', temperature: v, pluie: i > 9 && i < 15 ? 70 : 10 })),
      jours: jours.map((j, i) => ({ date: j, code: codes[i], max: hauts[i], min: hauts[i] - 5 })) };
  }
  const euros = (x) => x.toFixed(2).replace('.', ',') + ' €';
  const itemsRelecture = () => monde.aRelire().map((x) => ({ doc: x.doc, type: x.type, seg: x.seg, mot: x.mot, lu: x.lu, options: x.options,
    confiance: x.confiance, ligne: x.ligne, image: x.image, important: x.important }));
  const evenementRelecture = () => afficher({ scene: 'relecture', titre: 'Relecture', projet: 'Révisions', fermeture: 0,
    donnees: { items: itemsRelecture() } });
  const evenementDepot = (mesure) => afficher({ scene: 'depot', titre: 'Dépôt de documents', projet: 'Révisions', fermeture: 0,
    donnees: { mesure, documents: monde.documents.map((d) => ({ nom: d.doc.nom, type: d.doc.type, segments: d.segs.length,
      sections: d.rs ? Object.values(d.rs.sections).filter((x) => x.length).length + 2 : null, couverture: d.couverture ? d.couverture.taux : null,
      incertains: d.segs.reduce((s, x) => s + x.incertitudes.length, 0), confiance: Math.min(...d.segs.map((x) => x.confiance)), statut: d.statut,
      rangement: `_jarvis/Revisions/${d.doc.matiere}/${d.doc.chapitre}/` })) },
    actions: [{ id: 'relecture', libelle: 'Relecture' }] });

  // ---- vue croisée : lecture seule, pour Kayd (jamais pour un agent), aucune synapse entre projets ----
  function vueCroisee(texte) {
    const e = monde.etat, imp = A.importances(e.notes, auj, undefined, monde.r);
    return projets.map((p) => {
      const t = N.solliciter(e.notes, texte, e.synapses, monde.modele, p, imp, { ...monde.r, limite: 4 });
      const notation = new Map(t.notation.map((x) => [x.id, x]));
      return { projet: p, requete: texte, notees: t.notation.length, appel_ia: false, graines: t.graines,
        retenues: t.retenues.map((x) => ({ id: x.id, titre: monde.note(x.id).titre, score: Math.round(x.score * 1e4) / 1e4,
          pertinence: Math.round((notation.get(x.id)?.sens || 0) * 1e4) / 1e4, force: 0, sensible: !!monde.note(x.id).sensible, rang: x.rang })),
        intermediaires: t.intermediaires,
        synapses: t.synapses_traversees.map((s) => ({ a: Math.min(s.de, s.vers), b: Math.max(s.de, s.vers), poids: s.poids })) };
    });
  }

  const source = {
    mode: 'demo', moteur: true, peutSimulerNuit: true, monde, regions: REGIONS,
    async sphere() { return monde.vueSphere(); },
    preparer(avant) { if (avant && avant.budget) monde.budget = avant.budget; },
    async recevoir(element) { return monde.recevoir(element); },
    async demander(texte, choisi, opts = {}) {
      texte = (texte || '').trim();
      if (!texte) throw new Error('Message vide.');
      const route = router(texte), projet = projetDemande(texte, choisi, projets);
      const cible = projet === '*' || !projets.includes(projet) ? projets[0] : projet;
      if (route === 'nuit') return rep('nuit', 'sommeil.nuit_complete()', '');
      if (route === 'se_souvenir' && projet === '*') {
        const traces = vueCroisee(texte), ret = traces.flatMap((t) => t.retenues.map((x) => ({ ...x, projet: t.projet })));
        const ev = afficher({ scene: 'notes_retenues', titre: 'Vue croisée · lecture seule', projet: '*',
          donnees: { requete: texte, notes: ret.map((x) => ({ id: x.id, titre: x.titre, projet: x.projet, score: x.score, rang: x.rang, sensible: x.sensible })) },
          controles: { tri: ['rang', 'score', 'titre'] }, actions: [{ id: 'ouvrir_note', libelle: 'Ouvrir la note' }] });
        const n = monde.entreProjets().length;
        return rep('se_souvenir', `vue_croisee(requête="${texte.replace(/"/g, "'")}")`,
          `Vue croisée, en lecture seule et pour toi seul : ${ret.length} notes dans les trois projets. ${n} synapse entre projets : chaque projet reste scellé, et aucun agent n’a cette vue.`,
          ev, { projet: '*', traces });
      }
      if (route === 'se_souvenir') {
        const o = { ...(opts || {}) };
        if (o.note && typeof o.note === 'string') {     // un agent veut modifier une note de Kayd
          const n = notesDe(cible).find((x) => x.titre === o.note);
          o.action = { geste: 'modifier', zone: 'coffre', origine_note: n.origine, note: n.id };
          delete o.note;
        }
        const r = monde.demander(texte, cible, o);
        chargeIa = Math.max(chargeIa, r.niveau >= 2 && r.niveau <= 4 ? 0.3 * r.niveau : 0);
        const cout = r.depenses.reduce((s, d) => s + d.cout_eur, 0);
        const routeur = r.niveau == null ? 'routeur : BLOQUÉ (aucun niveau permis)'
          : `routeur : niveau ${r.bilan.essais.map((x) => x.niveau).join(' → ')}${r.bilan.fiche.sensible ? ' · sensible, local' : ''} · ${euros(cout)}`;
        let ev = null;
        if (r.trace && r.trace.retenues.length) {
          ev = afficher({ scene: 'notes_retenues', titre: 'Notes retenues', projet: cible,
            donnees: { requete: texte, notes: r.trace.retenues.map((x) => ({ id: x.id, titre: x.titre, projet: cible, score: x.score, rang: x.rang, sensible: x.sensible })) },
            controles: { tri: ['rang', 'score', 'titre'] }, actions: [{ id: 'ouvrir_note', libelle: 'Ouvrir la note' }] });
        }
        if (r.bilan.fiche.type === 'comparer' && r.niveau != null) {
          ev = afficher({ scene: 'comparateur', titre: 'Comparateur d’options', projet: cible, donnees: comparateur(cible) });
        }
        return rep('se_souvenir', `se_souvenir(projet="${cible}", requête="${texte.replace(/"/g, "'")}")`, r.parole, ev,
          r.trace ? { projet: cible, traces: [r.trace] } : null,
          { routeur, evenements: r.evenements, bilan: r.bilan, niveau: r.niveau, nouvelles: r.nouvelles });
      }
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
        const ev = afficher({ scene: 'reviser', titre: 'À réviser aujourd’hui', projet: 'Révisions', donnees: { cartes, planning } });
        return rep('reviser', 'revisions.aujourdhui()', `${cartes.length} carte(s) à revoir aujourd’hui, tirées de tes fiches restructurées.`, ev);
      }
      if (route === 'planification') {
        const tn = normaliser(texte), demain = /demain/.test(tn), jour = demain || /aujourd.hui/.test(tn);
        const ev = evenementPlanif(projet === '*' ? '*' : cible, demain ? PL.plusJours(auj, 1) : auj, jour ? 'jour' : 'semaine');
        const n = ev.donnees.taches.filter((t) => t.statut !== 'fait').length;
        return rep('planification', `planification(projet="${ev.donnees.projet}", vue="${ev.donnees.vue}")`,
          `${n} tâche(s) à faire ${demain ? 'demain' : jour ? 'aujourd’hui' : 'cette semaine'}${projet === '*' ? ' dans tous tes projets (lecture seule)' : ` dans « ${cible} »`}.`, ev);
      }
      if (route === 'note_privee') {
        const privee = monde.etat.notes.find((n) => n.sensible && (projet === '*' || n.projet === cible)) || monde.etat.notes.find((n) => n.sensible);
        const ev = afficher({ scene: 'note_privee', titre: 'Note sensible', projet: privee.projet,
          donnees: { titre: privee.titre, id: privee.id, caracteres: privee.texte.length },
          actions: [{ id: 'ouvrir_note_locale', libelle: 'Ouvrir dans l’éditeur local' }] });
        return rep('ouvrir_note', `ouvrir_note(projet="${privee.projet}", titre="${privee.titre}")`,
          'Cette note est marquée sensible : je ne l’affiche pas ici et elle ne part jamais vers une IA en ligne.', ev);
      }
      if (route === 'systeme') {
        const m = machine();
        const ev = afficher({ scene: 'systeme', titre: 'Système', donnees: m, actions: [{ id: 'rafraichir', libelle: 'Actualiser' }] });
        return rep('systeme', 'machine.mesurer(mode="DEMO")', `Le PC (fictif) : processeur à ${String(m.cpu).replace('.', ',')} %, carte graphique à ${m.temperatures.gpu} °C, ${String(m.gpu.vram_utilisee_go).replace('.', ',')} Go de VRAM sur 12. Valeurs de démonstration.`, ev);
      }
      if (route === 'meteo') {
        const ev = afficher({ scene: 'meteo', titre: 'Météo', donnees: meteo(), actions: [{ id: 'rafraichir', libelle: 'Actualiser' }] });
        return rep('meteo', 'meteo()', 'Ville fictive : 7 °C, nuageux, de la pluie ce soir. Données de démonstration.', ev);
      }
      if (route === 'depense') {
        const d = monde.depense();
        const ev = afficher({ scene: 'depense', titre: 'Dépense IA', donnees: d });
        return rep('depense', 'routeur.bilan()', `Ce mois-ci : ${euros(d.mois)} sur ${euros(d.plafond)} d’API payante (palier ${d.palier} %). Le reste passe par le code et les modèles locaux, gratuits.`, ev);
      }
      if (route === 'progression') {
        const d = progression();
        const ev = afficher({ scene: 'progression', titre: 'Progression des projets', projet: '*', donnees: d });
        return rep('progression', 'progression(projets="*")', `En six mois : ${d.series.map((s) => `${s.projet} ${s.valeurs[s.valeurs.length - 1]} notes`).join(', ')}.`, ev);
      }
      if (route === 'memoire_travail') {
        const m = monde.memoire();
        const ev = afficher({ scene: 'memoire_travail', titre: 'Mémoire de travail', donnees: { tour: m.tour, capacite: m.capacite,
          elements: m.elements.map((e) => ({ cle: e.cle, libelle: String(e.valeur).slice(0, 60), force: Math.round(e.force * 1000) / 1000, depuis: e.depuis })) } });
        return rep('memoire_travail', 'memoire.lire()', m.elements.length ? `J’ai ${m.elements.length} élément(s) en tête sur ${m.capacite}.` : 'Rien en tête pour l’instant : pose-moi une question.', ev);
      }
      if (route === 'regions') {
        const ev = afficher({ scene: 'regions', titre: 'Carte des régions', donnees: regions() });
        return rep('regions', 'regions()', 'Voici les dix régions de mon cerveau, chacune avec son rôle, son fichier et une mesure. Active « Vue régions » pour les voir sur la sphère.', ev);
      }
      if (route === 'resume_nuit') {
        const n = monde.resumeNuit(), d = monde.depense();
        const ev = afficher({ scene: 'resume_nuit', titre: 'Résumé de la nuit', projet: cible, donnees: { projet: cible, date: n.date,
          renforcees: n.renforcees, archivees: n.archivees, syntheses: n.idees, idees_en_attente: n.idees,
          propositions_en_attente: monde.aValider().length, depense_mois: Math.round(d.mois * 100) / 100, plafond: d.plafond } });
        return rep('resume_nuit', 'resume_nuit()', `Dernière nuit (${n.date}) : ${n.renforcees} synapses renforcées, ${n.archivees} archivées. ${monde.aValider().length} proposition(s) à valider.`, ev);
      }
      return rep('generique', '—', 'Je n’ai pas compris.');
    },
    regionsDonnees: regions,
    /** Scénario 10 : dépôt de 4 fichiers de révisions (PDF, enregistrement, capture, photo de cahier). */
    async deposer() {
      const lire = async (f) => (await fetch(new URL(`../donnees/depot/${f}`, import.meta.url))).json();
      const docs = await Promise.all(NOMS_DEPOT.map((n) => lire(`${n}.json`)));
      const cree = monde.deposer(docs, await lire('dictionnaire_exemple.json'));
      const mesure = monde.mesurerDocuments((await lire('questions.json')).questions);
      return { cree, mesure, affichage: evenementDepot(mesure) };
    },
    async modifierTranscription(doc, seg, texte) {
      if (!monde.documents.length) await source.deposer();
      const res = monde.modifierTranscription(doc, seg, texte);
      const ev = afficher({ scene: 'correction', titre: 'Ta correction de la transcription', projet: 'Révisions', donnees: { document: doc,
        avant: res.avant, apres: res.apres, apprises: res.apprises, mode: res.maj ? res.maj.mode : '—',
        changements: res.maj ? res.maj.changements : [], versions: res.versions } });
      return { ...res, affichage: ev };
    },
    async action(widget, action, params = {}) {
      const ev = affichages.get(Number(widget));
      if (!ev) throw new Error('Affichage inconnu.');
      const declaree = ev.actions.find((a) => a.id === action);
      if (!declaree && !['periode', 'onglet', 'filtre', 'tri', 'rafraichir', 'corriger'].includes(action)) throw new Error('Action non déclarée.');
      let d = null;
      if (action === 'relecture') return { type: 'mise_a_jour', affichage: evenementRelecture() };
      if (action === 'corriger' && ev.scene === 'relecture') {
        monde.corriger(params.doc, params.seg, Number(params.mot), String(params.valeur));
        const maj = { ...ev, donnees: { items: itemsRelecture() }, version: ev.version + 1 };
        affichages.set(maj.id, maj);
        return { type: 'mise_a_jour', affichage: maj };
      }
      if (ev.scene === 'planification') {
        const vue = params.vue || ev.donnees.vue;
        let projet = params.projet || ev.donnees.projet;
        if (projet === 'tous') projet = '*';
        let debut = params.debut || ev.donnees.debut;
        const pas = vue === 'jour' ? 1 : 7;
        if (action === 'precedent') debut = PL.plusJours(debut, -pas);
        else if (action === 'suivant') debut = PL.plusJours(debut, pas);
        else if (action === 'aujourdhui') debut = auj;
        d = donneesPlanif(projet, debut, vue);
      } else if (ev.scene === 'systeme') d = machine();
      else if (ev.scene === 'meteo') d = meteo();
      if (!d) return { type: 'inchange', affichage: ev };
      const maj = { ...ev, donnees: d, version: ev.version + 1 };
      affichages.set(maj.id, maj);
      return { type: 'mise_a_jour', affichage: maj };
    },
    async systeme() { return machine(); },
    async taches(action, projet, { id, champs = {}, fait } = {}) {
      if (projet === '*' || !taches[projet]) throw new Error('La vue « tous les projets » est en lecture seule : choisis un projet.');
      if (action === 'creer') return { ok: true, id: ajouterTache(projet, champs) };
      const t = trouverTache(projet, id);
      if (action === 'modifier') { Object.assign(t, PL.validerChamps(champs, { partiel: true, notes: notesDe(projet) })); return { ok: true }; }
      if (action === 'supprimer') { taches[projet].splice(taches[projet].indexOf(t), 1); return { ok: true }; }
      if (action === 'terminer') {
        const statut = fait ? 'fait' : 'pas fait';
        if (t.recurrence !== 'aucune' && t.echeance) { t.echeance = PL.prochaineDate(t.echeance, t.recurrence, t.ancre); return { ok: true, statut, prochaine: t.echeance }; }
        t.statut = statut; return { ok: true, statut, prochaine: null };
      }
      throw new Error('Action inconnue.');
    },
    async prochaines(nombre = 3) {
      const l = PL.lister(taches, '*', auj, 120, titresNotes).taches.filter((t) => t.statut !== 'fait');
      const vus = new Set(), r = [];
      for (const t of l) { const k = t.projet + t.id; if (vus.has(k)) continue; vus.add(k); r.push(t); if (r.length >= nombre) break; }
      return r;
    },
    async ouvrirPlanification(projet = '*', debut = auj, vue = 'semaine') { return evenementPlanif(projet, debut, vue); },
    async depenses() { return monde.depense(); },
    async aValider() { return monde.aValider(); },
    async decider(projet, id, oui, raison) { monde.decider(id, oui, raison || (oui ? '' : 'refusée par Kayd')); return { ok: true }; },
    async journalDuJour() { return monde.journal(); },
    async note(projet, id) {
      const n = monde.note(Number(id));
      if (!n) throw new Error('Note introuvable.');
      return { projet: n.projet, id: n.id, titre: n.titre, demo: true, sensible: n.sensible,
        contenu: n.sensible ? '(Note sensible : son texte reste dans ton coffre, il ne s’affiche pas dans la démo.)'
          : (n.quarantaine ? '[[!]] Import à vérifier : cherchable, sans effet sur les synapses tant que tu ne l’as pas validé.\n\n' : '') + n.texte,
        liens: n.liens || [], retroliens: monde.etat.notes.filter((x) => (x.liens || []).includes(n.titre)).map((x) => x.titre) };
    },
    async enregistrerNote() { throw new Error('Démo : rien n’est enregistré.'); },
    async simulerNuit() { return monde.dormir().bilan; },
    /** Scénario « 200 conversations » : la digestion complète, puis l'hologramme avant / après. */
    async digerer() {
      const lot = await (await fetch(new URL('../donnees/conversations.json', import.meta.url))).json();
      const res = monde.digerer(lot);
      const ev = afficher({ scene: 'digestion', titre: 'Digestion de 200 conversations', projet: '*', fermeture: 0,
        donnees: { stats: res.stats, etapes: res.etapes.map((e) => ({ nom: e.nom, justes: e.justes, inutile: e.inutile, notes: e.stats.notes })),
          questions: lot.questions.length } });
      return { ...res, affichage: ev };
    },
  };
  return source;
}
