// Scène « digestion » : 200 conversations → notes utiles. À gauche, ce qui reste après chaque étape
// (gardées, doublons, contradictions, concepts) ; à droite, les bonnes réponses sur 15 questions,
// avant puis après chaque étape (une étape sans gain est marquée « inutile pour l'instant »).

import { cadre, COULEURS, rr, section, tx } from '../dessin.js';

export default {
  disposition: 'pleine',
  dessiner(c, W, H, ev) {
    const d = ev.donnees, s = d.stats, zones = [], large = W >= 560;
    const R = cadre(c, W, H, ev.titre, `${s.conversations} conversations → ${s.notes} notes en quarantaine`);
    const chiffres = [[s.conversations, 'conversations', COULEURS.texte], [s.doublons, 'doublons écartés', COULEURS.gris],
      [s.ignorees, 'publicités', COULEURS.gris], [s.atomes, 'notes atomiques', COULEURS.bleu],
      [s.contradictions, 'contradictions', COULEURS.jaune], [s.archivees, 'fusionnées / archivées', COULEURS.gris],
      [s.concepts, 'concepts', COULEURS.orange], [s.notes, 'notes au final', COULEURS.bleu]];
    const lw = large ? R.w * 0.42 : R.w, rh = large ? 26 : 17;
    chiffres.forEach(([v, nom, coul], i) => {
      const y = R.y + 18 + i * rh;
      tx(c, String(v), R.x, y, large ? 20 : 14, coul, 700);
      tx(c, nom, R.x + (large ? 58 : 44), y, large ? 12 : 11, COULEURS.texte2, 500);
      zones.push({ id: 'c' + i, type: 'ligne', x: R.x - 4, y: y - 18, w: lw, h: rh, label: `${nom} : ${v}`, info: [String(v), nom] });
    });
    const gx = large ? R.x + R.w * 0.48 : R.x, gy = large ? R.y : R.y + 18 + chiffres.length * rh + 10;
    const gw = large ? R.w * 0.52 : R.w, gh = large ? R.h - 30 : Math.max(90, R.y + R.h - gy - 26);
    section(c, `BONNES RÉPONSES SUR ${d.questions} QUESTIONS`, gx, gy + 8);
    const pas = gw / d.etapes.length;
    d.etapes.forEach((e, i) => {
      const h = (gh - 50) * e.justes / d.questions, x = gx + i * pas + pas * 0.18, bas = gy + gh - 22;
      rr(c, x, bas - h, pas * 0.64, Math.max(2, h), 4);
      c.fillStyle = i === 0 ? '#8FA9C2' : e.inutile ? 'rgba(143,169,194,0.45)' : COULEURS.orange; c.fill();
      tx(c, String(e.justes), x + pas * 0.32, bas - h - 6, 12, COULEURS.texte, 700, 'd', 'center');
      const court = ['brut', 'porte', 'atomes', 'liens', 'nuit', 'concepts'][i] || '';
      tx(c, court, x + pas * 0.32, bas + 13, 8.5, COULEURS.gris, 500, 'm', 'center');
      zones.push({ id: 'e' + i, type: 'barre', x: gx + i * pas, y: bas - h - 20, w: pas, h: h + 34, label: `${e.nom} : ${e.justes} sur ${d.questions}`,
        info: [`${e.justes} / ${d.questions}`, `${e.nom} · ${e.notes} notes${e.inutile ? ' · inutile pour l’instant' : ''}`] });
    });
    if (large) tx(c, 'Le brut n’est jamais modifié ; les notes dérivées restent en quarantaine jusqu’à ta validation.', R.x, R.y + R.h + 12, 9.5, COULEURS.gris2, 400, 'm');
    return { zones };
  },
};
