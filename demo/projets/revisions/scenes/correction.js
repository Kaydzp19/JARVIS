// Scène « correction » : Kayd a corrigé la transcription dans Obsidian. Sa correction prime ; la
// version précédente est gardée ; la mise à jour du Restructuré est PROPOSÉE (en jaune), jamais imposée.

import { cadre, COULEURS, couper, section, tx } from '../../../js/widgets/dessin.js';

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, zones = [];
    const R = cadre(c, W, H, ev.titre, `${d.document} · modifiee_par_kayd : oui`);
    c.font = '500 14px Rajdhani';
    section(c, 'AVANT (VERSION DE JARVIS, GARDÉE)', R.x, R.y + 10);
    tx(c, couper(c, d.avant, R.w), R.x, R.y + 30, 14, COULEURS.gris, 500);
    section(c, 'APRÈS (TA CORRECTION)', R.x, R.y + 58);
    tx(c, couper(c, d.apres, R.w), R.x, R.y + 78, 14, '#7DE3A0', 600);
    section(c, `APPRIS POUR TON DICTIONNAIRE (${d.apprises.length})`, R.x, R.y + 108);
    d.apprises.slice(0, 3).forEach((a, i) => tx(c, `« ${a.lu} » → « ${a.correct} »`, R.x, R.y + 128 + i * 18, 13, COULEURS.texte2, 500));
    const y0 = R.y + 140 + Math.min(3, d.apprises.length) * 18;
    c.font = '500 9.5px JetBrains Mono';
    section(c, couper(c, `PROPOSÉ POUR LE RESTRUCTURÉ · ${d.mode}`, R.w), R.x, y0);
    d.changements.slice(0, 4).forEach((x, i) => {
      c.font = '500 13px Rajdhani';
      tx(c, couper(c, `${x.section} · ^${x.id} : ${x.apres}`, R.w), R.x, y0 + 20 + i * 18, 13, COULEURS.jaune, 500);
      zones.push({ id: 'p' + i, type: 'ligne', x: R.x, y: y0 + 6 + i * 18, w: R.w, h: 18, label: `${x.section} : ${x.avant} → ${x.apres}`, info: [x.apres, `avant : ${x.avant}`] });
    });
    c.font = '400 9.5px JetBrains Mono';
    tx(c, couper(c, `${d.versions} version(s) précédente(s) dans _jarvis/.versions/ · rien n’est écrasé.`, R.w), R.x, R.y + R.h + 12, 9.5, COULEURS.gris2, 400, 'm');
    return { zones };
  },
};
