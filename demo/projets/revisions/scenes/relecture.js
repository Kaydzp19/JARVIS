// Scène « relecture » : chaque passage incertain (à vérifier), le morceau d'image (ou l'extrait audio), et ses
// lectures possibles. Un clic choisit ; « autre… » permet d'écrire. Les mots-clés d'abord.
// L'image est FICTIVE : le mot est dessiné à la main par le programme (aucune écriture réelle).

import { cadre, COULEURS, couper, fr, rr, tx } from '../../../js/widgets/dessin.js';

function griffonner(c, mot, x, y, w, h, graine) {
  c.save();
  rr(c, x, y, w, h, 6); c.fillStyle = '#E9E4D6'; c.fill();
  c.strokeStyle = 'rgba(70,110,170,0.35)';
  for (let k = 1; k < 3; k++) { c.beginPath(); c.moveTo(x + 4, y + (h * k) / 3); c.lineTo(x + w - 4, y + (h * k) / 3); c.stroke(); }
  c.fillStyle = '#1B2A55';
  let px = x + 10;
  [...mot].forEach((ch, i) => {
    const s = Math.sin(graine * 7.3 + i * 2.1);
    c.save(); c.translate(px, y + h * 0.66 + s * 2.5); c.rotate(-0.18 + s * 0.12); c.scale(1, 0.82 + 0.12 * Math.cos(i + graine));
    c.font = `italic 600 ${Math.min(22, h * 0.6)}px Rajdhani`; c.fillText(ch, 0, 0); c.restore();
    px += c.measureText(ch).width * 0.9 + 1;
  });
  c.filter = 'none';
  c.restore();
}
function onde(c, x, y, w, h, graine) {
  rr(c, x, y, w, h, 6); c.fillStyle = 'rgba(76,201,255,0.08)'; c.fill();
  c.strokeStyle = COULEURS.bleu; c.beginPath();
  for (let i = 0; i < w - 8; i += 3) { const a = Math.abs(Math.sin(i * 0.21 + graine) * Math.sin(i * 0.05)) * (h * 0.4); c.moveTo(x + 4 + i, y + h / 2 - a); c.lineTo(x + 4 + i, y + h / 2 + a); }
  c.stroke();
}

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, zones = [], large = W >= 560;
    const R = cadre(c, W, H, ev.titre, d.items.length ? `${d.items.length} passage(s) à relire · un clic pour choisir` : 'tout est relu');
    if (!d.items.length) { tx(c, 'Plus rien à relire : la transcription est validée.', R.x, R.y + 30, 15, '#7DE3A0', 600); return { zones }; }
    const rh = large ? 74 : 96, n = Math.max(1, Math.min(d.items.length, Math.floor((R.h - 10) / rh)));
    d.items.slice(0, n).forEach((x, i) => {
      const y = R.y + 4 + i * rh, iw = large ? 150 : 120, ih = 40;
      if (x.type === 'audio') onde(c, R.x, y + 4, iw, ih, i + 1); else griffonner(c, x.image, R.x, y + 4, iw, ih, i + 1);
      c.font = '400 10px JetBrains Mono';
      tx(c, couper(c, `${x.important ? 'Important · ' : ''}${x.doc} · ^${x.seg}${x.type === 'audio' ? ' (extrait audio)' : ''}`, R.w - iw - 20), R.x + iw + 12, y + 14, 10, x.important ? COULEURS.orange : COULEURS.gris, 500, 'm');
      c.font = '400 12px Rajdhani';
      tx(c, couper(c, `« ${x.ligne} » · confiance ${fr(x.confiance * 100, 0)} %`, R.w - iw - 20), R.x + iw + 12, y + 31, 12, COULEURS.texte2, 500);
      let bx = large ? R.x + iw + 12 : R.x;
      const by = large ? y + 40 : y + 52;
      x.options.concat(['autre…']).forEach((o, k) => {
        c.font = '600 13px Rajdhani';
        const bw = c.measureText(o).width + 22;
        rr(c, bx, by, bw, 24, 12); c.fillStyle = k === 0 ? 'rgba(255,216,74,0.18)' : 'rgba(76,201,255,0.08)'; c.fill();
        c.strokeStyle = k === 0 ? COULEURS.jaune : 'rgba(76,201,255,0.4)'; c.stroke();
        tx(c, o, bx + 11, by + 16, 13, COULEURS.texte, 600);
        zones.push({ id: `o${i}-${k}`, type: 'choix', x: bx, y: by, w: bw, h: 24, libre: o === 'autre…',
          params: { doc: x.doc, seg: x.seg, mot: x.mot, valeur: o === 'autre…' ? x.lu : o },
          label: o === 'autre…' ? `Écrire la bonne lecture pour ${x.lu}` : `Choisir « ${o} » pour ^${x.seg}`, info: [o, `^${x.seg}`] });
        bx += bw + 8;
      });
    });
    if (d.items.length > n) tx(c, `… et ${d.items.length - n} autre(s)`, R.x, R.y + R.h + 12, 10, COULEURS.gris2, 400, 'm');
    else tx(c, 'Chaque choix met à jour la transcription et entre dans ton dictionnaire personnel (hors dépôt).', R.x, R.y + R.h + 12, 9.5, COULEURS.gris2, 400, 'm');
    return { zones };
  },
};
