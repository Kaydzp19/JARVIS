// Scène « mémoire de travail » : ce que JARVIS garde en tête pendant la conversation
// (capacité 5 par défaut ; chaque tour affaiblit tout ; sous 0,2 l'élément est oublié).

import { cadre, COULEURS, couper, fr, rr, tx } from '../dessin.js';

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, zones = [];
    const R = cadre(c, W, H, ev.titre, `tour ${d.tour} · capacité ${d.capacite}`);
    const n = d.capacite, w = (R.w - (n - 1) * 10) / n, h = Math.min(120, R.h * 0.55);
    for (let i = 0; i < n; i++) {
      const e = d.elements[i], x = R.x + i * (w + 10), y = R.y + 20;
      rr(c, x, y, w, h, 10);
      c.fillStyle = e ? `rgba(255,138,61,${0.12 + 0.5 * e.force})` : 'rgba(76,201,255,0.05)'; c.fill();
      c.strokeStyle = e ? COULEURS.orange : 'rgba(76,201,255,0.25)'; c.stroke();
      if (e) {
        c.font = '600 14px Rajdhani';
        tx(c, couper(c, e.libelle, w - 16), x + 8, y + 26, 14, COULEURS.texte, 600);
        tx(c, e.cle.startsWith('note:') ? 'note' : e.cle, x + 8, y + 44, 9.5, COULEURS.gris, 500, 'm');
        rr(c, x + 8, y + h - 22, (w - 16) * e.force, 8, 4); c.fillStyle = COULEURS.orange; c.fill();
        tx(c, 'force ' + fr(e.force, 2), x + 8, y + h - 28, 9.5, COULEURS.texte2, 500, 'm');
        zones.push({ id: 'm' + i, type: 'point', x, y, w, h, label: `${e.libelle} : force ${fr(e.force, 2)}`, info: [e.libelle, `force ${fr(e.force, 2)} · depuis le tour ${e.depuis}`] });
      } else tx(c, 'libre', x + 8, y + 26, 12, COULEURS.gris, 500);
    }
    tx(c, 'Chaque tour multiplie la force par 0,7 ; sous 0,2, l’élément est oublié. Trop plein : le plus faible sort.', R.x, R.y + h + 50, 12, COULEURS.texte2, 500);
    return { zones };
  },
};
