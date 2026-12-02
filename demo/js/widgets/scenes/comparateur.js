// Scène « comparateur d'options » : 2 à 4 options notées sur les mêmes critères (0 à 5),
// la meilleure en orange. Le choix reste à Kayd.

import { cadre, COULEURS, couper, fr, rr, tx } from '../dessin.js';

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, zones = [];
    const R = cadre(c, W, H, ev.titre, `${d.options.length} options · ${d.criteres.length} critères`);
    const col0 = Math.min(170, R.w * 0.32), cw = (R.w - col0) / d.options.length, rh = Math.min(34, (R.h - 70) / (d.criteres.length + 1));
    const totaux = d.options.map((o) => o.notes.reduce((s, v) => s + v, 0));
    const meilleure = totaux.indexOf(Math.max(...totaux));
    d.options.forEach((o, j) => {
      c.font = '600 14px Rajdhani';
      tx(c, couper(c, o.nom, cw - 10), R.x + col0 + j * cw, R.y + 16, 14, j === meilleure ? COULEURS.orange : COULEURS.texte, 700);
    });
    d.criteres.forEach((cr, i) => {
      const y = R.y + 44 + i * rh;
      tx(c, cr, R.x, y, 13, COULEURS.texte2, 500);
      d.options.forEach((o, j) => {
        const v = o.notes[i], x = R.x + col0 + j * cw;
        rr(c, x, y - 10, (cw - 24) * v / 5 + 2, 10, 5); c.fillStyle = j === meilleure ? COULEURS.orange : COULEURS.bleu; c.fill();
        tx(c, fr(v, 0), x + cw - 16, y, 12, COULEURS.texte, 600, 'd', 'right');
        zones.push({ id: `c${i}-${j}`, type: 'ligne', x: x - 2, y: y - 16, w: cw - 4, h: rh, label: `${o.nom}, ${cr} : ${v} sur 5`, info: [`${v} / 5`, `${o.nom} · ${cr}`] });
      });
    });
    const yt = R.y + 44 + d.criteres.length * rh + 8;
    tx(c, 'Total', R.x, yt, 12, COULEURS.gris, 600, 'm');
    totaux.forEach((t, j) => tx(c, `${t} / ${5 * d.criteres.length}`, R.x + col0 + j * cw, yt, 15, j === meilleure ? COULEURS.orange : COULEURS.texte, 700));
    tx(c, d.source || 'Notes tirées des notes du projet ; le choix reste à toi.', R.x, R.y + R.h + 12, 9.5, COULEURS.gris2, 400, 'm');
    return { zones };
  },
};
