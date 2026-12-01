// La page MA JOURNÉE : briefing, santé, sommeil, notifications, garde d'écriture, premier lancement et les 3 scénarios
// (« une journée », « une nuit de rêve », « un document déposé »). Calculs PURS avec les vrais moteurs (jumeaux du Python),
// testés dans Node (demo/tests/journee.test.mjs). Données FICTIVES uniquement.

import * as S from '../moteur/sante.js';
import * as Z from '../moteur/sommeil.js';
import * as BR from '../moteur/briefing.js';
import * as BRR from '../projets/revisions/moteur/briefing_revisions.js';
import * as P from '../moteur/prefrontal.js';
import * as R from '../moteur/reve.js';
import * as N from '../moteur/neocortex.js';
import * as L from '../moteur/langage.js';
import { reglages } from '../moteur/commun.js';
import { creerMonde } from './monde.js';

export const AUJOURDHUI = '2026-11-29';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------- santé
export function santeDuJour(sante, jour = AUJOURDHUI) {
  const jours = sante.jours.filter((j) => j.date <= jour), maintenant = jour + 'T07:30';
  const rec = S.recuperation(sante.seances, jours, maintenant), derniers = {};
  for (const s of sante.seances) for (const g of Object.keys(s.groupes)) if (!derniers[g] || s.date > derniers[g]) derniers[g] = s.date;
  return { forme: S.formeDuJour(jours), recuperation: rec, seance: S.seanceDuJour(rec, derniers), progression: S.progression(sante.seances), avis: S.AVIS, jours };
}

// ---------------------------------------------------------------- mails (tri local, même règles que modules/messagerie)
const IMPORTANTS = ['urgent', 'convocation', 'rendez-vous', 'contrôle', 'examen', 'facture', 'paiement', 'sécurité', 'code', 'inscription'];
const BRUIT = ['newsletter', 'promo', 'soldes', '%', 'désinscri', 'unsubscribe', 'offre'];
export function trierMails(mails, expediteurs = []) {
  const r = { important: [], a_voir: [], reste: [] };
  for (const m of [...mails].sort((a, b) => a.uid - b.uid)) {
    const t = `${m.sujet} ${m.extrait || ''}`.toLowerCase(), de = m.de.toLowerCase();
    if (expediteurs.some((e) => e && de.includes(e.toLowerCase())) || IMPORTANTS.some((w) => t.includes(w))) r.important.push(m);
    else if (BRUIT.some((w) => t.includes(w))) r.reste.push(m);
    else r.a_voir.push(m);
  }
  return r;
}
export const veilleDuJour = (veille) => {
  const par = {};
  for (const a of veille.articles) (par[a.theme] = par[a.theme] || []).push(a);
  return Object.keys(par).sort(cmp).map((t) => ({ theme: t, articles: par[t].slice(0, 3) }));
};

// ---------------------------------------------------------------- briefing
export function briefingDuJour(d, ton = 'monsieur', jour = AUJOURDHUI) {
  const sa = santeDuJour(d.sante, jour), tri = trierMails(d.mails.mails);
  const controles = (d.pronote.evaluations || []).filter((e) => e.date >= jour)
    .map((e) => ({ matiere: e.matiere, dans_jours: Math.round((Date.parse(e.date) - Date.parse(jour)) / 864e5) }));
  const e = { date: jour, agenda: [], seances: [], controles, alertes: tri.important.length ? [`${tri.important.length} mail(s) important(s) à lire`] : [],
    a_valider: 0, a_relire: 0, idees: [], forme: sa.forme, veille: veilleDuJour(d.veille).map((v) => ({ theme: v.theme, titre: v.articles[0].titre })) };
  return { ...BR.construire(BRR.entree(e), ton), sante: sa, mails: { important: tri.important.length, a_voir: tri.a_voir.length, reste: tri.reste.length } };
}

// ---------------------------------------------------------------- notifications (jumeau simplifié de modules/notifications/notifieur.py)
export const CANAUX = { info: ['pwa'], a_voir: ['pwa', 'ntfy'], urgent: ['pwa', 'ntfy', 'factice'] };
export const TEXTE_SENSIBLE = 'Nouvelle information à voir dans JARVIS.';
const NIV = ['info', 'a_voir', 'urgent'];
export const notifieur = () => ({ recus: [], attente: [], journal: [] });
export function notifier(n, titre, texte, niveau = 'info', { sensible = false, marqueurs = [], quand = '' } = {}) {
  texte = sensible ? TEXTE_SENSIBLE : String(texte).split(/\s+/).join(' ').slice(0, 180);
  titre = sensible ? 'JARVIS' : String(titre).slice(0, 60);
  if (Z.enSommeil(marqueurs)) { n.attente.push({ titre, texte, niveau }); n.journal.push({ quand, niveau, canal: null, statut: 'en attente (mode Sommeil)' }); return 'en_attente'; }
  for (const c of CANAUX[niveau]) { n.recus.push({ canal: c, titre, texte, niveau, quand }); n.journal.push({ quand, niveau, canal: c, statut: 'envoyé' }); }
  return 'envoye';
}
export function reveil(n, quand = '') {
  if (!n.attente.length) return 'rien';
  const niveau = n.attente.map((a) => a.niveau).sort((a, b) => NIV.indexOf(b) - NIV.indexOf(a))[0];
  const texte = `${n.attente.length} notification(s) pendant la nuit : ` + [...new Set(n.attente.map((a) => a.texte))].join(' · ');
  n.attente = [];
  return notifier(n, 'JARVIS · pendant la nuit', texte, niveau, { quand });
}

// ---------------------------------------------------------------- garde d'écriture
export const NIVEAUX_GARDE = { 1: 'tout en proposition', 2: 'écrit dans _jarvis/', 3: 'libre sauf vos notes', 4: 'écrit, revu le matin', 5: 'maximum (par défaut)' };
export const ACTIONS_TYPE = [
  { nom: "créer une note de séance dans _jarvis/", action: { acteur: 'agent', geste: 'creer', zone: '_jarvis', origine_note: 'agent' } },
  { nom: 'compléter une note écrite par vous', action: { acteur: 'agent', geste: 'modifier', zone: 'coffre', origine_note: 'humain' } },
  { nom: 'supprimer un doublon', action: { acteur: 'agent', geste: 'supprimer', zone: 'coffre', origine_note: 'agent' } },
  { nom: 'modifier une note marquée « ne-pas-toucher »', action: { acteur: 'agent', geste: 'modifier', zone: 'coffre', origine_note: 'humain', ne_pas_toucher: true } },
];
export const decisions = (niveau) => ACTIONS_TYPE.map((a) => ({ nom: a.nom, ...P.garde(a.action, { autonomie: niveau }) }));

/** Journal d'écritures (garde) : chaque écriture garde la version précédente ; « annuler » la restaure en un clic. */
export const journalGarde = () => ({ notes: {}, versions: [], journal: [] });
export function ecrire(g, chemin, texte, qui, pourquoi, niveau = 5, { nePasToucher = false } = {}) {
  const d = P.garde({ acteur: qui === 'vous' ? 'kayd' : qui, geste: g.notes[chemin] != null ? 'modifier' : 'creer', zone: chemin.startsWith('_jarvis/') ? '_jarvis' : 'coffre',
    origine_note: 'humain', ne_pas_toucher: nePasToucher }, { autonomie: niveau });
  const id = g.journal.length + 1;
  if (d.decision === 'refuser' || d.decision === 'proposer') { g.journal.push({ id, qui, quoi: chemin, pourquoi, decision: d.decision, annulable: false }); return d; }
  g.versions.push({ id, chemin, avant: g.notes[chemin] ?? null });
  g.notes[chemin] = texte;
  g.journal.push({ id, qui, quoi: chemin, pourquoi, decision: d.decision, annulable: true });
  return d;
}
export function annuler(g, id) {
  const v = g.versions.find((x) => x.id === id), j = g.journal.find((x) => x.id === id);
  if (!v || !j || !j.annulable) return false;
  if (v.avant === null) { g.notes['_jarvis/archives/' + v.chemin] = g.notes[v.chemin]; delete g.notes[v.chemin]; }   // jamais de suppression sèche : archivé
  else g.notes[v.chemin] = v.avant;
  j.annulable = false; j.annulee = true;
  g.journal.push({ id: g.journal.length + 1, qui: 'vous', quoi: v.chemin, pourquoi: `annulation de l'écriture n° ${id}`, decision: 'ecrire', annulable: false });
  return true;
}
export const revueDuMatin = (g) => g.journal.filter((j) => j.decision === 'ecrire_revue' && !j.annulee);

// ---------------------------------------------------------------- premier lancement (autorisations uniques)
export function assistant(liste, coches = {}, essais = {}) {
  const etapes = [...liste].sort((a, b) => a.ordre - b.ordre).map((a) => ({ ...a, coche: !!coches[a.id], essai: essais[a.id] || null }));
  const suivante = etapes.find((e) => !e.coche || !(e.essai && e.essai.ok));
  return { etapes, suivante: suivante ? suivante.id : null, faites: etapes.filter((e) => e.coche && e.essai && e.essai.ok).length, total: etapes.length };
}
/** Démo : le test automatique est SIMULÉ (réussit si la case est cochée). Sur le PC, la commande indiquée est lancée. */
export const testerFactice = (a, coche) => ({ ok: !!coche, message: coche ? `[[ok]] ${a.attendu} (simulé)` : '[[!]] cochez d\'abord l\'étape, puis relancez le test' });

// ---------------------------------------------------------------- les 3 scénarios
export function scenarioJournee(d) {
  const n = notifieur(), m = d.sante.marqueurs.map(Z.lireMarqueur), etapes = [];
  const pas = (heure, titre, detail, ok = true) => etapes.push({ heure, titre, detail, ok });
  const nuit = [...m.filter((x) => x && x.quand < '2026-11-28T12:00'), { type: 'coucher', quand: '2026-11-28T23:05' }];
  pas('03:12', 'Pronote change une note (pendant le sommeil)', notifier(n, 'Pronote', 'Nouvelle note en maths', 'a_voir', { sensible: true, marqueurs: nuit, quand: '03:12' }) === 'en_attente' ? 'gardée : silence pendant le mode Sommeil' : 'envoyée ?!', true);
  const reveilM = [...nuit, { type: 'sortie_sommeil', quand: '2026-11-29T07:05' }];
  pas('07:05', "L'iPhone sort du mode Sommeil (bus iCloud)", Z.enSommeil(reveilM) ? 'toujours en sommeil ?!' : 'sortie détectée → résumé de la nuit puis briefing');
  reveil(n, '07:05');
  const b = briefingDuJour(d);
  notifier(n, 'JARVIS · briefing', b.notification.texte, b.notification.niveau, { quand: '07:05' });
  pas('07:05', 'Briefing envoyé', b.notification.texte);
  pas('07:06', 'Forme du jour', `${b.sante.forme.texte} ${S.AVIS}`);
  pas('07:06', 'Séance de sport proposée', b.sante.seance.texte);
  pas('12:30', 'Mails triés en local', `${b.mails.important} important(s), ${b.mails.a_voir} à voir, ${b.mails.reste} sans intérêt — rien n'est parti en ligne`);
  pas('17:00', 'Révisions', b.sante.forme.facteur < 1 ? `charge réduite ×${String(b.sante.forme.facteur).replace('.', ',')} : 45 min au lieu d'1 h` : 'charge normale : 1 h');
  const f = Z.fenetreReve(m);
  pas('23:05', 'Coucher : JARVIS se tait', `fenêtre du rêve ${f.debut} → ${f.fin}, réveil du PC à ${f.reveil_pc}`);
  return { etapes, notifications: n.recus, briefing: b };
}

export function scenarioNuit(d, demo) {
  const m = d.sante.marqueurs.map(Z.lireMarqueur), f = Z.fenetreReve(m), etapes = [];
  etapes.push({ heure: f.reveil_pc, titre: 'Le PC se réveille (horloge du BIOS)', detail: 'tâche planifiée « JARVIS - nuit », la veille reprend après', ok: true });
  const modele = new L.FauxModele(), vecs = N.vecteurs(demo.notes, modele);
  const cr = R.nuitComplete(demo.notes, demo.synapses, modele, demo.aujourd_hui, [], demo.rejetees, reglages(), vecs).compte_rendu;
  etapes.push({ heure: f.debut, titre: 'Tri des souvenirs', detail: `${cr.tri.renforcees} liens renforcés, ${cr.tri.archivees} archivés (rien de supprimé), ${cr.tri.doublons.length} doublon(s) repéré(s)`, ok: true });
  etapes.push({ heure: '02:30', titre: 'Rêve', detail: `${cr.reve.candidates} rapprochements essayés entre notes d'un même projet (projets étanches)`, ok: true });
  etapes.push({ heure: '04:50', titre: 'Idées gardées pour le matin', detail: cr.reveil.idees.map((i) => `${i.projet} : ${i.idee}`).join(' · ') || 'aucune idée assez solide cette nuit', ok: true });
  etapes.push({ heure: f.fin, titre: 'Arrêt strict', detail: `fin du rêve à ${f.fin} (jamais après 05 h 45 ni après le réveil probable ${f.reveil_habituel}) ; le PC se rendort`, ok: f.fin <= '05:45' });
  return { etapes, fenetre: f, compte_rendu: cr };
}

export function scenarioDocument(demo, docs, dico) {
  const m = creerMonde(demo, { heure: '16:00' }), cree = m.deposer(docs, dico), etapes = [];
  for (const x of cree) {
    etapes.push({ heure: '16:0' + etapes.length, titre: `Déposé : ${x.doc.nom}`,
      detail: `lu (${x.doc.type}), ${x.segs.length} passage(s), ${x.mesure ? x.mesure.incertains : 0} incertain(s) [[!]] ; ${x.couverture ? 'couverture ' + Math.round(x.couverture.taux * 100) + ' %' : 'pas de fiche'} ; statut « ${x.statut} »`, ok: true });
  }
  etapes.push({ heure: '16:10', titre: 'Rangé dans le coffre', detail: 'transcription fidèle + fiche restructurée, liées au chapitre ; les passages incertains attendent votre relecture', ok: true });
  return { etapes, documents: cree.map((x) => ({ nom: x.doc.nom, statut: x.statut })) };
}
