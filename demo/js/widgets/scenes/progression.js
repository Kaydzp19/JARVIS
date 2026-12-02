// Scène « progression » : notes écrites et synapses actives au fil des semaines, par projet.

import { cadre, COULEURS, fr, section, tx } from '../dessin.js';

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, zones = [];
    const R = cadre(c, W, H, ev.titre, `${d.semaines.length} semaines · notes écrites par projet`);
    const max = Math.max(1, ...d.series.flatMap((s) => s.valeurs)), gx = R.x + 30, gw = R.w - 40, gy = R.y + 16, gh = R.h - 70;
    c.strokeStyle = 'rgba(143,169,194,0.25)';
    for (let k = 0; k <= 4; k++) { const y = gy + gh * k / 4; c.beginPath(); c.moveTo(gx, y); c.lineTo(gx + gw, y); c.stroke();
      tx(c, fr(max * (1 - k / 4), 0), gx - 6, y + 4, 9, COULEURS.gris, 500, 'm', 'right'); }
    d.series.forEach((s) => {
      c.strokeStyle = s.couleur; c.lineWidth = 2; c.beginPath();
      s.valeurs.forEach((v, i) => { const x = gx + gw * i / Math.max(1, s.valeurs.length - 1), y = gy + gh * (1 - v / max); i ? c.lineTo(x, y) : c.moveTo(x, y); });
      c.stroke(); c.lineWidth = 1;
      s.valeurs.forEach((v, i) => {
        const x = gx + gw * i / Math.max(1, s.valeurs.length - 1), y = gy + gh * (1 - v / max);
        zones.push({ id: `${s.projet}-${i}`, type: 'point', x: x - 5, y: y - 5, w: 10, h: 10, label: `${s.projet}, ${d.semaines[i]} : ${v} notes`, info: [`${v} notes`, `${s.projet} · ${d.semaines[i]}`] });
      });
    });
    [0, Math.floor(d.semaines.length / 2), d.semaines.length - 1].forEach((i) => tx(c, d.semaines[i], gx + gw * i / Math.max(1, d.semaines.length - 1), gy + gh + 16, 9, COULEURS.gris, 500, 'm', 'center'));
    section(c, 'Légende', R.x, gy + gh + 38);
    d.series.forEach((s, i) => {
      const x = R.x + 70 + i * Math.min(170, R.w / 3.4);
      c.fillStyle = s.couleur; c.fillRect(x, gy + gh + 30, 12, 4);
      tx(c, `${s.projet} · ${s.valeurs[s.valeurs.length - 1]} notes · ${s.synapses} synapses`, x + 18, gy + gh + 36, 11, COULEURS.texte2, 500);
    });
    return { zones };
  },
};
