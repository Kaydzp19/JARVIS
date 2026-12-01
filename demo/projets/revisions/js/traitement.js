// Page TRAITEMENT du projet Révisions : l'agent Réviseur sur des documents FICTIFS à vérité connue.
// Déposer (3 voies) → file d'attente → la nuit, un à la fois (ou « Traiter maintenant ») → transcription fidèle,
// classement (« À classer » si doute), UNE note par chapitre, validation « moyen », relecture des passages « à vérifier ».
// Calculs : moteur/reviseur.js et moteur/depot.js (jumeaux du Python, testés dans Node).
import * as RV from '../moteur/reviseur.js';
import * as DP from '../moteur/depot.js';
import { fnv1a } from '../../../moteur/commun.js';

export const NOMS = ['cours-photosynthese.pdf', 'cours-photosynthese-enregistrement.m4a', 'capture-schema-chloroplaste.png', 'photo-cahier-p1.jpg'];
export const MATIERES = { Biologie: ['photosynthèse', 'chloroplaste', 'cellule', 'lumière'], Histoire: ['guerre', 'révolution', 'roi'], Anglais: ['the', 'present', 'perfect'] };
export const CHAPITRES = { Biologie: ['La photosynthèse', 'La respiration cellulaire'] };
const VOIE_DE = { 'photo-cahier-p1.jpg': ['Biologie/00_Depot/photo-cahier-p1.jpg', 'matiere'], 'cours-photosynthese.pdf': ['Depot/cours-photosynthese.pdf', 'general'] };
const NOM_VOIE = { matiere: '<Matière>/00_Depot/', general: 'dossier de dépôt général', page: 'page « Déposer un cours »' };
const NOM_STATUT = { en_attente: 'en attente (la nuit)', en_cours: 'en cours', traite: 'validée', a_relire: 'à relire', a_classer: 'à classer', erreur: 'erreur' };

/** L'état du Réviseur de démo (pur : testé dans Node). */
export function creerAtelierReviseur(fixtures, r) {
  const etat = { file: [], docs: {}, notes: {}, journal: [], r: RV.reglages(r) };
  etat.deposer = (nom, quand) => {
    const [chemin, voie] = VOIE_DE[nom] || [nom, 'page'];
    const h = fnv1a(nom).toString(16).padStart(8, '0').repeat(8);
    const [file, ok] = RV.ajouter(etat.file, RV.entree(chemin, h, voie, quand));
    etat.file = file;
    if (ok) etat.journal.push(`${quand.slice(11, 16)} · déposé : ${nom} (${NOM_VOIE[voie]})`);
    return ok;
  };
  etat.traiterUn = (id, quand) => {
    const e = etat.file.find((x) => x.id === id), doc = fixtures.docs.find((d) => d.nom === e.nom);
    const lec = DP.lireDocument(doc, DP.contexteLecture(doc, ['La photosynthèse'], [], fixtures.dico), {}, false, true);
    const segs = DP.transcrire(doc, lec);
    const c = RV.classer(e, segs.map((s) => s.brut).join(' '), MATIERES, CHAPITRES, etat.r);
    etat.docs[e.nom] = { nom: e.nom, segs, classement: c };
    let statut = c.a_classer ? 'a_classer' : (RV.validation(segs, etat.r).statut === 'validée' ? 'traite' : 'a_relire');
    if (!c.a_classer) regenerer(c.matiere, c.chapitre);
    etat.file = RV.passer(etat.file, id, statut, quand, { dossier: c.dossier });
    etat.journal.push(`${quand.slice(11, 16)} · ${e.nom} → ${c.dossier} · ${NOM_STATUT[statut]}`);
    return statut;
  };
  function regenerer(matiere, chapitre) {
    const docs = Object.values(etat.docs).filter((d) => d.classement.matiere === matiere && d.classement.chapitre === chapitre);
    const note = RV.restructurerChapitre(matiere, chapitre, docs, etat.r);
    etat.notes[`${matiere}/${chapitre}`] = { note, couverture: RV.couvertureChapitre(docs, note), md: RV.mdChapitre(note) };
  }
  /** Un tour : la nuit (ou « Traiter maintenant »), UN document à la fois. */
  etat.tour = (quand, force = false) => RV.aTraiter(etat.file, quand, etat.r, force).map((id) => etat.traiterUn(id, quand));
  etat.relecture = () => RV.aRelire(Object.values(etat.docs));
  /** Kayd tranche un passage « à vérifier » : la transcription et la note du chapitre se mettent à jour. */
  etat.trancher = (fichier, segment, mot, valeur) => {
    const d = etat.docs[fichier], s = d.segs.find((x) => x.id === segment);
    s.incertitudes = s.incertitudes.filter((i) => i.mot !== mot);
    s.texte = s.texte.replace(/⚠\[[^\]]*\]/, valeur);
    if (!s.incertitudes.length) s.confiance = Math.max(s.confiance, 0.9);
    if (!d.classement.a_classer) regenerer(d.classement.matiere, d.classement.chapitre);
    const e = etat.file.find((x) => x.nom === fichier);
    if (RV.validation(d.segs, etat.r).statut === 'validée' && e.statut === 'a_relire') etat.file = RV.passer(etat.file, e.id, 'traite', '2026-12-02T07:30');
  };
  return etat;
}

let A = null;
export async function chargerFixtures() {
  const lire = async (f) => (await fetch(new URL(`../donnees/depot/${f}`, import.meta.url))).json();
  return { docs: await Promise.all(NOMS.map((n) => lire(`${n}.json`))), dico: await lire('dictionnaire_exemple.json') };
}

/** La page (outils d'affichage prêtés par revisions.js). */
export function pageTraitement({ el, bouton, carte, table, rendre }, fixtures) {
  if (!A) A = creerAtelierReviseur(fixtures);
  const depot = carte('Déposer un cours',
    el('p', '', 'Trois façons de déposer : dans le dossier 00_Depot de la matière, dans le dossier de dépôt général, ou ici. Photos de cahier, PDF, enregistrements, captures, diaporamas, Word, texte.'),
    ...NOMS.map((n) => bouton(`Déposer ${n}`, () => { A.deposer(n, '2026-12-01T18:00'); rendre(); })));
  const file = carte('File d’attente',
    el('p', 'meta', 'Le traitement se fait la nuit, un document à la fois. « Traiter maintenant » seulement si tu le demandes.'),
    A.file.length ? table(['document', 'voie', 'type', 'état', 'rangé dans'], A.file.map((e) => [e.nom, NOM_VOIE[e.voie], e.type, NOM_STATUT[e.statut], e.dossier || '—']))
      : el('p', '', 'File vide : dépose un document.'),
    bouton('Simuler la nuit (01 h 00)', () => { while (A.tour('2026-12-02T01:00').length); rendre(); }),
    bouton('Traiter maintenant', () => { A.tour('2026-12-01T19:00', true); rendre(); }, 'action ok'));
  const rel = A.relecture();
  const relecture = carte(`Relecture · ${rel.length} passage(s) à vérifier`,
    el('p', 'meta', 'Les moins sûrs d’abord. Tu choisis la bonne lecture ; la note du chapitre se met à jour.'),
    ...rel.slice(0, 6).map((x) => {
      const p = el('p', '', `[[!]] à vérifier · ${x.fichier} (${x.segment}) · confiance ${DP.pourcent(x.confiance)} % : `);
      x.options.forEach((o) => p.appendChild(bouton(o, () => { A.trancher(x.fichier, x.segment, x.mot, o); rendre(); })));
      return p;
    }));
  const notes = Object.entries(A.notes).map(([k, n]) => carte(`Note du chapitre · ${k}`,
    el('p', 'message ok', `${n.note.fichiers.length} fichier(s), une seule note · couverture ${Math.round(n.couverture.taux * 100)} % · ${n.note.questions.length} question(s) · langue : ${n.note.langue}`),
    el('pre', 'note', n.md)));
  const journal = carte('Ce qu’a fait le Réviseur', A.journal.length ? el('ul', 'diff') : el('p', '', 'Rien pour l’instant.'));
  if (A.journal.length) A.journal.slice(-8).forEach((l) => journal.lastChild.appendChild(el('li', '', l)));
  return [depot, file, relecture, ...notes, journal];
}
export const atelier = () => A;
