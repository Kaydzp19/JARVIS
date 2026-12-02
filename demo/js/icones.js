// Icônes FINES MONOCHROMES (traits SVG, couleur du texte), embarquées : aucun emoji, aucun pictogramme en couleur, aucun CDN.
// Dans le code de l'interface, une icône s'écrit avec un jeton texte : [[!]] attention, [[ok]], [[non]], [[+]], [[>]] lecture,
// [[o]] point, [[lune]], [[soleil]], [[*]] étoile, [[x]] fermer, [[micro]], [[envoyer]]. La coquille (coquille.js) les dessine.
const T = (d, extra = '') => `<svg class="ico" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;

export const ICONES = {
  // navigation générale (V6)
  accueil: T('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2"/>'),
  conversation: T('<path d="M4 5.5h16v10H9.5L5 19.5v-4H4z"/>'),
  projets: T('<rect x="3.5" y="4.5" width="7" height="6" rx="1.5"/><rect x="13.5" y="4.5" width="7" height="6" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="6" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="6" rx="1.5"/>'),
  memoire: T('<circle cx="6" cy="7" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="13" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M7.7 8.2l2.7 3.4M16.4 7.4l-3 4M10.4 14.4l-3 2.6M13.6 14.4l3 2.6"/>'),
  journal: T('<path d="M6 3.5h12v17H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>'),
  reglages: T('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>'),
  '!': T('<path d="M12 3 2.5 20h19L12 3z"/><path d="M12 10v4.5M12 17.5v.01"/>'),
  ok: T('<path d="M4.5 12.5 9.5 17.5 19.5 6.5"/>'),
  non: T('<path d="M6 6l12 12M18 6 6 18"/>'),
  '+': T('<path d="M12 5v14M5 12h14"/>'),
  '>': T('<path d="M8 5l10 7-10 7z"/>'),
  o: T('<circle cx="12" cy="12" r="4"/>'),
  lune: T('<path d="M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.5 9.5z"/>'),
  soleil: T('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  '*': T('<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.2 6.1-.8z"/>'),
  x: T('<path d="M6 6l12 12M18 6 6 18"/>'),
  micro: T('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
  envoyer: T('<path d="M5 12h13M13 6l6 6-6 6"/>'),
  projet: T('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17"/>'),
};
/** Correspondance des anciens pictogrammes (sortie des moteurs) vers les icônes. « ⚠ » s'affiche avec « à vérifier ». */
export const PICTOS = { '⚠': '!', '✓': 'ok', '✅': 'ok', '✗': 'non', '✕': 'x', '＋': '+', '▶': '>', '●': 'o', '🌙': 'lune', '☀': 'soleil', '★': '*' };
export const icone = (nom, libelle = '') => (ICONES[nom] || '') + (libelle ? `<span class="sr">${libelle}</span>` : '');
