// Scène « dépôt » : pour chaque document déposé, les TROIS éléments créés (original archivé,
// transcription complète, note restructurée), la couverture (100 % = rien de perdu), les passages à vérifier et le statut.

import { cadre, COULEURS, couper, fr, rr, tx } from '../../../js/widgets/dessin.js';

const NOM_TYPE = { pdf: 'PDF', audio: 'Audio', capture: 'Capture', photo: 'Photo manuscrite', texte: 'Texte' };

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, zones = [], large = W >= 560;
    const R = cadre(c, W, H, ev.titre, `${d.documents.length} documents · réviseur · ${d.mesure ? `questions : ${d.mesure.avant}/${d.mesure.total} → ${d.mesure.apres}/${d.mesure.total}` : ''}`);
    const n = Math.max(1, d.documents.length);
    const rh = large ? Math.min(78, (R.h - 30) / n) : Math.max(58, (R.h - 24) / n);
    d.documents.forEach((x, i) => {
      const y = R.y + 8 + i * rh;
      rr(c, R.x, y, R.w, rh - 6, 8); c.fillStyle = 'rgba(76,201,255,0.05)'; c.fill();
      c.font = `700 ${large ? 15 : 13}px Rajdhani`;
      tx(c, couper(c, `${NOM_TYPE[x.type] || x.type} · ${x.nom}`, R.w * (large ? 0.6 : 0.68)), R.x + 10, y + 18, large ? 15 : 13, COULEURS.texte, 700);
      tx(c, x.statut, R.x + R.w - 10, y + 18, 10.5, x.statut === 'validée' ? '#7DE3A0' : COULEURS.jaune, 600, 'm', 'right');
      if (large) {
        const el = [['Original', `Sources/${x.nom}`], ['Transcription', `${x.segments} segments`], ['Restructuré', x.sections ? `${x.sections} sections` : '—']];
        const cw = R.w * 0.62 / 3;
        el.forEach(([nom, det], k) => {
          tx(c, 'ok · ' + nom, R.x + 10 + k * cw, y + 40, 12, COULEURS.bleu, 600);
          c.font = '400 9.5px JetBrains Mono'; tx(c, couper(c, det, cw - 10), R.x + 10 + k * cw, y + 55, 9.5, COULEURS.gris, 400, 'm');
        });
        tx(c, `couverture ${x.couverture == null ? '—' : fr(x.couverture * 100, 0) + ' %'}`, R.x + R.w * 0.68, y + 40, 12, x.couverture === 1 ? '#7DE3A0' : COULEURS.jaune, 600, 'm');
        tx(c, `${x.incertains} à vérifier · confiance ${fr(x.confiance * 100, 0)} %`, R.x + R.w * 0.68, y + 56, 11, x.incertains ? COULEURS.jaune : COULEURS.texte2, 500, 'm');
      } else {
        c.font = '600 11px Rajdhani';
        tx(c, couper(c, `original · transcription (${x.segments}) · restructuré`, R.w - 20), R.x + 10, y + 34, 11, COULEURS.bleu, 600);
        tx(c, `couverture ${x.couverture == null ? '—' : fr(x.couverture * 100, 0) + ' %'} · ${x.incertains} à vérifier`, R.x + 10, y + 49, 10, x.couverture === 1 ? '#7DE3A0' : COULEURS.jaune, 600, 'm');
      }
      zones.push({ id: 'd' + i, type: 'ligne', x: R.x, y, w: R.w, h: rh - 6, label: `${x.nom} : couverture ${x.couverture == null ? '—' : fr(x.couverture * 100, 0)} %, ${x.incertains} passages incertains`,
        info: [x.nom, `${x.segments} segments · ${x.incertains} à vérifier · ${x.statut}`] });
    });
    if (large) tx(c, 'Le brut n’est jamais modifié. Chaque segment est repris ou listé dans « Éléments non intégrés ».', R.x, R.y + R.h + 12, 9.5, COULEURS.gris2, 400, 'm');
    return { zones };
  },
};
