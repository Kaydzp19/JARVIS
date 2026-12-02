// Scène « dépense IA » : le compteur du mois face au plafond de 10 €, les paliers 50 / 80 / 100 %
// (alerte, alerte, blocage), la part réservée de l'abonnement, et les appels par niveau.

import { cadre, COULEURS, fr, rr, section, tx } from '../dessin.js';

const NOMS = ['code seul', 'local 7-8 B', 'local 14 B', 'local ~30 B (nuit)', 'abonnement', 'API payante'];

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, large = W >= 560, zones = [];
    const R = cadre(c, W, H, ev.titre, `ce mois-ci · palier ${d.palier} %`);
    tx(c, fr(d.mois, 2) + ' €', R.x, R.y + 44, large ? 44 : 32, d.palier >= 100 ? COULEURS.jaune : COULEURS.texte, 700);
    tx(c, `sur ${fr(d.plafond, 0)} € d’API payante`, R.x, R.y + 64, 10, COULEURS.gris, 500, 'm');
    const bx = R.x, by = R.y + 84, bw = large ? R.w * 0.6 : R.w, bh = 16;
    rr(c, bx, by, bw, bh, 8); c.fillStyle = 'rgba(76,201,255,0.10)'; c.fill();
    const part = Math.min(1, d.part);
    if (part > 0) { rr(c, bx, by, Math.max(10, bw * part), bh, 8); c.fillStyle = d.palier >= 80 ? COULEURS.jaune : d.palier >= 50 ? COULEURS.orange : COULEURS.bleu; c.fill(); }
    [[0.5, '50 %'], [0.8, '80 %'], [1, '100 %']].forEach(([p, nom], i) => {
      const x = bx + bw * p;
      c.strokeStyle = 'rgba(241,248,255,0.7)'; c.beginPath(); c.moveTo(x, by - 4); c.lineTo(x, by + bh + 4); c.stroke();
      tx(c, nom, x, by + bh + 18, 9.5, d.palier >= p * 100 ? COULEURS.jaune : COULEURS.gris, 600, 'm', i === 2 ? 'right' : 'center');
      zones.push({ id: 'p' + i, type: 'point', x: x - 20, y: by - 6, w: 40, h: bh + 30, label: nom, info: [nom, i === 2 ? 'bloqué : les grosses tâches payantes sont refusées' : 'alerte : Kayd est prévenu'] });
    });
    tx(c, 'alerte à 50 % et 80 % · blocage à 100 %', bx, by + bh + 34, 9.5, COULEURS.gris, 500, 'm');
    const ay = by + bh + 58;
    tx(c, `Abonnement : ${fr((d.abonnement || 0) * 100, 1)} % de la part réservée (15 %)`, R.x, ay, 12, COULEURS.texte2, 500);
    section(c, 'Appels ce mois-ci, par niveau', R.x, ay + 26);
    const max = Math.max(1, ...Object.values(d.par_niveau || {}));
    const lw = large ? R.w * 0.6 : R.w, rh = Math.max(16, Math.min(24, (R.y + R.h - ay - 40) / 6));
    NOMS.forEach((nom, i) => {
      const n = (d.par_niveau || {})[String(i + 1)] || 0, y = ay + 46 + i * rh;
      tx(c, `${i + 1} · ${nom}`, R.x, y, 12, COULEURS.texte2, 500);
      if (n > 0) { rr(c, R.x + lw * 0.45, y - 9, Math.max(9, (lw * 0.45) * n / max), 9, 4); c.fillStyle = i === 5 ? COULEURS.orange : COULEURS.bleu; c.fill(); }
      tx(c, String(n), R.x + lw, y, 12, COULEURS.texte, 600, 'd', 'right');
      zones.push({ id: 'n' + i, type: 'ligne', x: R.x - 4, y: y - 14, w: lw + 8, h: rh, label: `niveau ${i + 1} : ${n} appels`, info: [`${n} appels`, nom] });
    });
    if (large && d.serie) {
      const sx = R.x + R.w * 0.66, sw = R.w * 0.34, sh = Math.min(150, R.h * 0.5), smax = Math.max(d.plafond, ...d.serie.map((s) => s.montant));
      section(c, '6 derniers mois', sx, R.y + 8);
      const pas = sw / d.serie.length;
      d.serie.forEach((s, i) => {
        const h = sh * s.montant / smax, x = sx + i * pas + pas * 0.2, bas = R.y + 22 + sh;
        rr(c, x, bas - h, pas * 0.6, Math.max(2, h), 3); c.fillStyle = i === d.serie.length - 1 ? COULEURS.orange : 'rgba(76,201,255,0.6)'; c.fill();
        tx(c, s.mois, x + pas * 0.3, bas + 14, 9, COULEURS.gris, 500, 'm', 'center');
        zones.push({ id: 's' + i, type: 'barre', x: sx + i * pas, y: bas - h - 4, w: pas, h: h + 24, label: `${s.mois} : ${fr(s.montant, 2)} €`, info: [fr(s.montant, 2) + ' €', s.mois] });
      });
    }
    tx(c, 'Local d’abord. L’API payante ne sert qu’aux grosses tâches, jamais aux notes sensibles.', R.x, R.y + R.h + 12, 9.5, COULEURS.gris2, 400, 'm');
    return { zones };
  },
};
