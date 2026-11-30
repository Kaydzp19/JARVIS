// Cortex préfrontal : fiche de tâche, contrat d'action, garde d'écriture — jumeau de noyau/regions/prefrontal.py.
import * as L from './langage.js';
import { reglages } from './commun.js';

const TYPES = [['resume', ['résume', 'resume', 'synthese', 'synthèse']], ['planifier', ['planifi', 'agenda', 'demain', 'semaine']],
  ['comparer', ['compar', 'versus', 'choisir', 'option']], ['rediger', ['redig', 'écris', 'ecris', 'brouillon']],
  ['verifier', ['verifi', 'contrôle', 'controle']], ['chercher', ['trouve', 'cherche', 'sais', 'quoi', 'ou en']]];
const BASE = { chercher: 1, planifier: 2, verifier: 2, comparer: 3, resume: 3, rediger: 3 };

export function fiche(demande, projet, notesConcernees = [], jetonsContexte = 0) {
  const n = L.normaliser(demande);
  const trouve = TYPES.find(([, motifs]) => motifs.some((m) => n.includes(L.normaliser(m))));
  const type = trouve ? trouve[0] : 'chercher';
  let base = BASE[type];
  if (jetonsContexte > 6000) base = Math.max(base, 4);
  if (jetonsContexte > 30000) base = Math.max(base, 5);
  if (jetonsContexte > 60000) base = 6;
  return { demande, projet, type, difficulte: base, sensible: notesConcernees.some((x) => !!x.sensible), contexte_jetons: jetonsContexte };
}

export function contrat(f, niveau, ids) {
  return { quoi: f.demande, pourquoi: `tâche « ${f.type} » du projet ${f.projet}`, ou: f.projet,
    comment: `niveau ${niveau} avec ${ids.length} note(s) en contexte`, fin: 'réponse donnée et notes utilisées renforcées',
    apres: 'journal + proposition si une note est à écrire' };
}

export function garde(action, r, quotaRestant = null) {
  r = reglages(r);
  const niveau = r.autonomie, quota = quotaRestant === null ? r.quota_ecritures : quotaRestant;
  const d = (decision, raison) => ({ decision, raison });
  if (action.acteur === 'kayd') return d('ecrire', 'action de Kayd');
  if (action.ne_pas_toucher) return d('refuser', "« jarvis: ne-pas-toucher » : aucun agent n'écrit ici");
  if (niveau === 5) return action.geste === 'supprimer' ? d('archiver', 'maximum : jamais de suppression sèche, la note est archivée (restaurable)')
    : d('ecrire_revue', 'maximum : écrit (version gardée, journal, annulable, revue du matin)');
  if (action.origine_note === 'humain' && (action.geste === 'modifier' || action.geste === 'supprimer'))
    return d('proposer', 'note écrite par Kayd : l\'agent propose, il ne modifie jamais');
  if (action.geste === 'supprimer') return d('proposer', 'une suppression passe toujours par Kayd');
  if (niveau === 1) return d('proposer', 'autonomie 1 : tout en proposition');
  if (quota <= 0) return d('proposer', 'quota d\'écritures du jour épuisé');
  if (niveau === 2) return action.zone === '_jarvis' ? d('ecrire', 'autonomie 2 : note dans _jarvis/, journalisée')
    : d('proposer', 'autonomie 2 : hors _jarvis/, en proposition');
  if (niveau === 3) return d('ecrire', 'autonomie 3 : libre, sauf les notes humaines');
  return action.zone === '_jarvis' ? d('ecrire_revue', 'autonomie 4 : écrit dans _jarvis/, à revoir le matin')
    : d('proposer', 'autonomie 4 : hors _jarvis/, en proposition');
}
