// Scène « à réviser aujourd'hui » (réglage « révisions actives ») : cartes tirées des fiches restructurées,
// répétition espacée (stabilité × 2,5 après une réussite, retour à 1 jour après un oubli).

import { cadre, COULEURS, couper, rr, tx } from '../../../js/widgets/dessin.js';

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, zones = [];
    const R = cadre(c, W, H, ev.titre, `${d.cartes.length} carte(s) · prochaines révisions : ${d.planning.join(', ')} jours`);
    const rh = 52, n = Math.min(d.cartes.length, Math.floor(R.h / rh));
    d.cartes.slice(0, n).forEach((x, i) => {
      const y = R.y + 4 + i * rh;
      rr(c, R.x, y, R.w, rh - 8, 8); c.fillStyle = 'rgba(176,140,255,0.08)'; c.fill();
      c.font = '600 14px Rajdhani'; tx(c, couper(c, x.question, R.w - 20), R.x + 10, y + 18, 14, COULEURS.texte, 600);
      c.font = '400 11px JetBrains Mono'; tx(c, couper(c, '→ ' + x.reponse, R.w - 20), R.x + 10, y + 36, 11, COULEURS.texte2, 400, 'm');
      zones.push({ id: 'c' + i, type: 'ligne', x: R.x, y, w: R.w, h: rh - 8, label: x.question, info: [x.question, x.reponse] });
    });
    return { zones };
  },
};
