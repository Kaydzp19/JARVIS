// Icônes SVG des projets (traits de 1,6 px, aucune couleur imposée).
const P = {
  dossier: 'M3 7h6l2 2h10v10H3z', etoile: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  livre: 'M4 5h7v14H4zM13 5h7v14h-7z', coeur: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  outil: 'M14 4a4 4 0 0 0 5 5L10 18l-4-4 9-9zM5 19l2-2', graphe: 'M4 19V5M4 19h16M7 15l4-5 3 3 5-6',
  maison: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', eclair: 'M13 3L5 13h6l-1 8 8-10h-6z',
};
export function icone(nom, couleur = 'currentColor') {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icone'); s.setAttribute('aria-hidden', 'true');
  s.style.color = couleur;
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', P[nom] || P.dossier); s.appendChild(p);
  return s;
}
export const ICONES = Object.keys(P);
