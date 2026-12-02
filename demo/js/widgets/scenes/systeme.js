// Scène « système » : CPU, GPU, VRAM, RAM et températures du PC (PC cible fictif en démo).
// Lecture seule. Alerte en jaune au-delà des seuils (GPU 83 °C, CPU 85 °C, VRAM 95 %).

import { cadre, COULEURS, courbe, fr, jauge, section, tx } from '../dessin.js';

export default {
  disposition: 'pleine',
  vivant: true,
  dessiner(c, W, H, ev, ui) {
    const m = (ui.vivant && ui.vivant.gpu !== undefined) ? ui.vivant : ev.donnees, large = W >= 560, zones = [];
    const R = cadre(c, W, H, ev.titre, `${m.machine || 'machine'} · ${m.source === 'demo' ? 'valeurs fictives' : m.source || ''}`);
    const g = m.gpu || {};
    const v = [
      [m.cpu / 100, fr(m.cpu, 0) + '%', 'CPU', m.cpu_nom],
      [g.charge == null ? null : g.charge / 100, g.charge == null ? '—' : fr(g.charge, 0) + '%', 'GPU', g.nom],
      [g.vram_totale_go ? g.vram_utilisee_go / g.vram_totale_go : null, g.vram_totale_go ? fr(g.vram_utilisee_go, 1) : '—', `VRAM / ${fr(g.vram_totale_go || 0, 0)} GO`],
      [m.ram ? m.ram.pourcent / 100 : null, m.ram ? fr(m.ram.utilisee_go, 0) : '—', `RAM / ${fr((m.ram || {}).totale_go || 0, 0)} GO`],
    ];
    const gw = large ? R.w * 0.62 : R.w, gr = Math.min(large ? 34 : 27, gw / 8.4);
    v.forEach((x, i) => {
      const cx = R.x + gw * (i + 0.5) / 4, cy = R.y + gr + 6;
      jauge(c, cx, cy, gr, x[0], x[1], x[2], x[0] != null && x[0] >= 0.95 ? COULEURS.jaune : undefined);
      zones.push({ id: 'j' + i, type: 'point', x: cx - gr - 4, y: cy - gr - 4, w: gr * 2 + 8, h: gr * 2 + 24,
        label: `${x[2]} : ${x[1]}`, info: [x[1], x[3] || x[2]] });
    });
    const ty = R.y + gr * 2 + 50;
    section(c, 'Températures', R.x, ty);
    const temps = [['Processeur', m.temperatures?.cpu, 85], ['Carte graphique', m.temperatures?.gpu, 83]];
    temps.forEach(([nom, t, seuil], i) => {
      const y = ty + 26 + i * 26, chaud = t != null && t >= seuil;
      tx(c, nom, R.x, y, 14, COULEURS.texte2, 500);
      tx(c, t == null ? 'indisponible' : `${t} °C`, R.x + gw - 12, y, 15, chaud ? COULEURS.jaune : COULEURS.bleu, 700, 'd', 'right');
      zones.push({ id: 't' + i, type: 'ligne', x: R.x - 4, y: y - 17, w: gw, h: 24, label: `${nom} : ${t ?? '—'} °C`, info: [`${t ?? '—'} °C`, `alerte à ${seuil} °C`] });
    });
    (m.alertes || []).slice(0, 2).forEach((a, i) => tx(c, 'À vérifier : ' + a, R.x, ty + 86 + i * 18, 12, COULEURS.jaune, 600));
    const hist = (m.historique || []).map((h) => h.gpu);
    if (large && hist.length > 1) {
      const sx = R.x + gw + 22, sw = R.w - gw - 22;
      section(c, 'GPU · dernières mesures', sx, R.y + 8);
      courbe(c, sx, R.y + 18, sw, Math.min(130, R.h * 0.45), hist, 100);
    }
    tx(c, 'Lecture seule. Un modèle local qui tourne fait monter GPU et VRAM.', R.x, R.y + R.h + 12, 9.5, COULEURS.gris2, 400, 'm');
    return { zones, heros: large ? { type: 'puce', x: R.x + gw + 22, y: R.y + R.h * 0.55, w: R.w - gw - 22, h: Math.min(100, R.h * 0.4) } : null };
  },
};
