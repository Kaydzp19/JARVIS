// Scène « dépôt » : pour chaque document déposé, les TROIS éléments créés (original archivé,
// transcription complète, note restructurée), la couverture (100 % = rien de perdu), les ⚠ et le statut.

import { cadre, COULEURS, couper, fr, rr, tx } from '../dessin.js';

const NOM_TYPE = { pdf: 'PDF', audio: 'Audio', capture: 'Capture', photo: 'Photo manuscrite', texte: 'Texte' };

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, zones = [], large = W >= 560;
    const R = cadre(c, W, H, ev.titre, `${d.documents.length} documents · réviseur · ${d.mesure ? `questions : ${d.mesure.avant}/${d.mesure.total} → ${d.mesure.apres}/${d.mesure.total}` : ''}`);
    const rh = Math.min(large ? 78 : 92, (R.h - 30) / Math.max(1, d.documents.length));
    d.documents.forEach((x, i) => {
      const y = R.y + 8 + i * rh;
      rr(c, R.x, y, R.w, rh - 8, 8); c.fillStyle = 'rgba(76,201,255,0.05)'; c.fill();
      c.font = '700 15px Rajdhani';
      tx(c, couper(c, `${NOM_TYPE[x.type] || x.type} · ${x.nom}`, R.w * 0.6), R.x + 10, y + 20, 15, COULEURS.texte, 700);
      tx(c, x.statut, R.x + R.w - 10, y + 20, 11, x.statut === 'validée' ? '#7DE3A0' : COULEURS.jaune, 600, 'm', 'right');
      const el = [['Original', `Sources/${x.nom}`], ['Transcription', `${x.segments} segments`], ['Restructuré', x.sections ? `${x.sections} sections` : '—']];
      const cw = (large ? R.w * 0.62 : R.w - 20) / 3;
      el.forEach(([nom, det], k) => {
        tx(c, '✓ ' + nom, R.x + 10 + k * cw, y + 42, 12, COULEURS.bleu, 600);
        c.font = '400 9.5px JetBrains Mono'; tx(c, couper(c, det, cw - 10), R.x + 10 + k * cw, y + 57, 9.5, COULEURS.gris, 400, 'm');
      });
      const ax = large ? R.x + R.w * 0.68 : R.x + 10, ay = large ? y + 42 : y + 76;
      tx(c, `couverture ${x.couverture == null ? '—' : fr(x.couverture * 100, 0) + ' %'}`, ax, ay, 12, x.couverture === 1 ? '#7DE3A0' : COULEURS.jaune, 600, 'm');
      tx(c, `${x.incertains} ⚠ · confiance ${fr(x.confiance * 100, 0)} %`, large ? ax : ax + 150, large ? ay + 16 : ay, 11, x.incertains ? COULEURS.jaune : COULEURS.texte2, 500, 'm');
      zones.push({ id: 'd' + i, type: 'ligne', x: R.x, y, w: R.w, h: rh - 8, label: `${x.nom} : couverture ${x.couverture == null ? '—' : fr(x.couverture * 100, 0)} %, ${x.incertains} passages incertains`,
        info: [x.nom, `${x.segments} segments · ${x.incertains} ⚠ · ${x.statut} · rangé dans ${x.rangement}`] });
    });
    tx(c, 'Le brut n’est jamais modifié. Chaque segment est repris ou listé dans « Éléments non intégrés ».', R.x, R.y + R.h + 12, 9.5, COULEURS.gris2, 400, 'm');
    return { zones };
  },
};
