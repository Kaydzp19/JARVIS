/* =====================================================================
   Modèle 5 · Radar
   Un polygone par série (actuel en bleu, cible en pointillé orange),
   légèrement en relief. Chaque sommet se clique : sa fiche.
   Données : { axes: [noms], valeurs: [0 à 100], cible: [0 à 100] }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  JARVIS.modele({
    id: 'radar', titre: 'Radar', aide: 'Plusieurs domaines d’un coup d’œil.', exemple: 'objectifs',
    interactions: ['rotation', 'zoom', 'detail'],
    donneesDemo: function () { return { axes: ['Sport', 'Études', 'Argent', 'Sommeil', 'Projets'], valeurs: [52, 61, 37, 57, 49], cible: [75, 80, 60, 80, 70] }; },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, ax = d.axes || [], r = n.H / 2 - 4, cx = n.W - r - 8, cy = n.H / 2;
      function poly(v, coul, plein) {
        ctx.beginPath();
        ax.forEach(function (a, i) { var ang = -Math.PI / 2 + i / ax.length * Math.PI * 2, rr = r * (v[i] || 0) / 100; var x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.closePath(); if (plein) { ctx.fillStyle = 'rgba(' + coul + ',.2)'; ctx.fill(); } ctx.strokeStyle = 'rgba(' + coul + ',1)'; ctx.lineWidth = 1.3; ctx.stroke();
      }
      poly(ax.map(function () { return 100; }), C.BLEU, false); ctx.globalAlpha = 0.35; ctx.globalAlpha = 1;
      if (d.cible) { ctx.setLineDash([3, 3]); poly(d.cible, C.ORANGE, false); ctx.setLineDash([]); }
      poly(d.valeurs || [], C.BLEU, true);
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, ax = d.axes || [], val = d.valeurs || [], cib = d.cible || null, sommets = [];
      function p3(i, v, z) { var a = -Math.PI / 2 + i / ax.length * Math.PI * 2; return [Math.cos(a) * v / 100, -Math.sin(a) * v / 100, z]; }
      function poly(ctx, S, v, z) {
        ctx.beginPath();
        ax.forEach(function (a, i) { var p = p3(i, v[i], z), q = S.proj(p[0], p[1], p[2]); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); });
        ctx.closePath();
      }
      return M.scene(conteneur, {
        titre: 'Radar', interactions: this.interactions, lacet: 0.3, tangage: 0.25, echelle: 0.4,
        dessiner: function (ctx, W, H, e, S) {
          // toile : 4 anneaux et les rayons
          ctx.lineWidth = 1;
          [25, 50, 75, 100].forEach(function (k) { ctx.strokeStyle = 'rgba(' + C.BLEU + ',' + (k === 100 ? .35 : .14) + ')'; poly(ctx, S, ax.map(function () { return k; }), 0); ctx.stroke(); });
          ctx.beginPath(); ax.forEach(function (a, i) { var o = S.proj(0, 0, 0), p = p3(i, 100, 0), q = S.proj(p[0], p[1], p[2]); ctx.moveTo(o[0], o[1]); ctx.lineTo(q[0], q[1]); }); ctx.stroke();
          if (cib) { ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(' + C.ORANGE + ',.8)'; poly(ctx, S, cib, 0.06); ctx.stroke(); ctx.setLineDash([]); }
          // valeur actuelle en relief : deux couches reliées
          ctx.fillStyle = 'rgba(' + C.BLEU + ',.16)'; poly(ctx, S, val, -0.08); ctx.fill();
          ctx.strokeStyle = 'rgba(' + C.BLEU + ',.95)'; ctx.lineWidth = 1.8; poly(ctx, S, val, -0.08); ctx.stroke();
          ctx.strokeStyle = 'rgba(' + C.BLEU + ',.3)'; ctx.lineWidth = 1; poly(ctx, S, val, 0.04); ctx.stroke();
          sommets = [];
          ax.forEach(function (a, i) {
            var p = p3(i, val[i], -0.08), q = S.proj(p[0], p[1], p[2]), lbl = p3(i, 122, 0), ql = S.proj(lbl[0], lbl[1], lbl[2]);
            sommets.push(q);
            var choisi = e.choisi === i, bas = cib && val[i] < cib[i] * 0.6;
            ctx.fillStyle = 'rgba(' + (choisi || bas ? C.ORANGE : C.BLEU) + ',1)'; ctx.fillRect(q[0] - (choisi ? 5 : 3.5), q[1] - (choisi ? 5 : 3.5), choisi ? 10 : 7, choisi ? 10 : 7);
            M.texte(ctx, a.toUpperCase(), ql[0], ql[1] - 4, { aligne: 'center' });
            M.texte(ctx, String(val[i]), ql[0], ql[1] + 14, { aligne: 'center', taille: 15, couleur: 'rgba(' + (bas ? C.ORANGE : C.BLEU) + ',1)' });
          });
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(sommets, x, y, 24);
          e.choisi = i;
          if (i < 0) return null;
          var l = ['Aujourd’hui : ' + val[i] + ' sur 100'];
          if (cib) l.push('Cible : ' + cib[i] + ', reste ' + Math.max(0, cib[i] - val[i]));
          return { titre: ax[i], lignes: l };
        }
      });
    }
  });
})();
