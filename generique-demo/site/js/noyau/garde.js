// Jumeau JS de noyau/garde.py : les 4 VERROUS (jamais modifiables) et les droits des assistants.
import { erreur } from './schemas.js';

export const VERROUS = ['supprimer_definitivement', 'envoyer_exterieur', 'argent', 'systeme'];
export function autoriser(action, acteur, confirmation = false) {
  if (VERROUS.includes(action)) {
    if (acteur !== 'personne') return [false, erreur('verrou_ia', action)];
    if (!confirmation) return [false, erreur('confirmation', action)];
  }
  return [true, null];
}
export const modifierVerrous = () => [false, erreur('verrou_fixe', 'verrous')];
export function outilsPermis(assistant, projet) {
  const o = [...(assistant.outils || [])];
  return projet && projet.ecriture ? o : o.filter((x) => x !== 'ecrire_notes');
}
export const peutEcrire = (a, p) => !!(p && p.ecriture) && a.ecriture === 'ecrire_projet';
