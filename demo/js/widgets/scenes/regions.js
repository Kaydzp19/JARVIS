// Scène « carte des régions » : les modules du cerveau de JARVIS, leur rôle, leur fichier et
// une mesure vivante. Toucher une région la détaille.

import { cadre, COULEURS, couper, rr, tx } from '../dessin.js';

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev, ui) {
    const d = ev.donnees, zones = [], large = W >= 560;
    const R = cadre(c, W, H, ev.titre, 'touche une région pour la détailler');
    const cols = large ? 2 : 1, rh = Math.max(34, Math.min(52, R.h / Math.ceil(d.regions.length / cols) - 4));
    const cw = (R.w - (cols - 1) * 14) / cols;
    const choisie = (ui.selection && d.regions.find((x) => 'r-' + x.id === ui.selection.id)) || d.regions.find((x) => x.id === d.focus);
    d.regions.forEach((g, i) => {
      const x = R.x + (i % cols) * (cw + 14), y = R.y + 6 + Math.floor(i / cols) * (rh + 4);
      rr(c, x, y, cw, rh, 8);
      c.fillStyle = choisie && choisie.id === g.id ? 'rgba(255,138,61,0.18)' : 'rgba(76,201,255,0.06)'; c.fill();
      c.fillStyle = g.couleur; c.beginPath(); c.arc(x + 14, y + rh / 2, 6, 0, 7); c.fill();
      c.font = '600 14px Rajdhani';
      tx(c, g.nom, x + 28, y + rh / 2 - 2, 14, COULEURS.texte, 600);
      c.font = '400 10px JetBrains Mono';
      tx(c, couper(c, g.mesure, cw - 40), x + 28, y + rh / 2 + 13, 10, COULEURS.texte2, 400, 'm');
      zones.push({ id: 'r-' + g.id, type: 'ligne', x, y, w: cw, h: rh, label: `${g.nom} : ${g.role}`, info: [g.nom, `${g.role} · ${g.module} · ${g.mesure}`] });
    });
    if (choisie) {
      c.font = '400 11px JetBrains Mono';
      tx(c, couper(c, `${choisie.nom} — ${choisie.role} (${choisie.module})`, R.w), R.x, R.y + R.h + 12, 10.5, COULEURS.orange, 500, 'm');
    }
    return { zones };
  },
};
