/* =====================================================================
   Modèle 1 · Anneau de jauges
   Plusieurs jauges en arcs concentriques, posées les unes devant les autres
   (on voit l'épaisseur en tournant). Clic sur un anneau = sa fiche.
   Filtre : toutes les jauges, ou seulement celles en alerte (orange).
   Données : { jauges: [[nom, pourcentage, texte, attention?], …] (4 au plus), serie: [nombres] (mini) }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  var DEBUT = -Math.PI * 0.75, PLEIN = Math.PI * 1.5; // 270° ouverts vers le bas

  function arc3d(ctx, S, r, z, a0, a1) {
    var n = Math.max(4, Math.round((a1 - a0) / 0.06));
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var a = a0 + (a1 - a0) * i / n, p = S.proj(Math.cos(a) * r, Math.sin(a) * r, z);
      if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
    }
    ctx.stroke();
  }

  JARVIS.modele({
    id: 'anneau', titre: 'Anneau de jauges', aide: 'Plusieurs jauges en anneaux, une alerte en orange.', exemple: 'diagnostic',
    interactions: ['rotation', 'zoom', 'detail', 'filtre'],
    donneesDemo: function () { return { jauges: [['Processeur', 62, '62 %'], ['Mémoire', 48, '48 %'], ['Disque', 86, '86 %', true], ['Réseau', 23, '23 %']], serie: [5, 6, 7, 6.5, 7.5, 6, 8, 7] }; },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, j = (d.jauges || []).slice(0, 3);
      var cx = n.H / 2 + 2, cy = n.H / 2, avecCourbe = d.serie && d.serie.length > 1;
      if (!avecCourbe) cx = n.W - n.H / 2 - 2;
      j.forEach(function (g, i) {
        var r = n.H / 2 - 4 - i * 7, pct = Math.max(0, Math.min(100, +g[1] || 0));
        if (r < 2) return; // carte trop basse (état vide) : l'anneau ne tient pas, on ne le dessine pas
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(' + C.BLEU + ',.14)'; ctx.beginPath(); ctx.arc(cx, cy, r, DEBUT - Math.PI / 2, DEBUT - Math.PI / 2 + PLEIN); ctx.stroke();
        ctx.strokeStyle = 'rgba(' + (g[3] ? C.ORANGE : C.BLEU) + ',1)'; ctx.beginPath(); ctx.arc(cx, cy, r, DEBUT - Math.PI / 2, DEBUT - Math.PI / 2 + PLEIN * pct / 100); ctx.stroke();
      });
      if (avecCourbe) M.courbe(ctx, d.serie, n.H + 10, 8, n.W - n.H - 12, n.H - 16, C.BLEU, { remplir: true });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, j = (d.jauges || []).slice(0, 4);
      var pointes = [];
      return M.scene(conteneur, {
        titre: 'Anneau de jauges', interactions: this.interactions, lacet: 0.35, tangage: 0.2, echelle: 0.36,
        filtres: ['Toutes', 'En alerte'],
        dessiner: function (ctx, W, H, e, S) {
          pointes = [];
          j.forEach(function (g, i) {
            var r = 1 - i * 0.2, z = -0.12 * i, pct = Math.max(0, Math.min(100, +g[1] || 0)), alerte = !!g[3];
            var eteint = e.filtre === 1 && !alerte, coul = alerte ? C.ORANGE : C.BLEU, choisi = e.choisi === i;
            ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(' + C.BLEU + ',.1)'; arc3d(ctx, S, r, z, DEBUT, DEBUT + PLEIN);
            ctx.lineWidth = choisi ? 9 : 7; ctx.strokeStyle = 'rgba(' + coul + ',' + (eteint ? .2 : .95) + ')'; arc3d(ctx, S, r, z, DEBUT, DEBUT + PLEIN * pct / 100);
            // graduations fines
            ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(' + C.BLEU + ',.25)'; ctx.beginPath();
            for (var k = 0; k <= 10; k++) { var a = DEBUT + PLEIN * k / 10, p1 = S.proj(Math.cos(a) * (r + 0.06), Math.sin(a) * (r + 0.06), z), p2 = S.proj(Math.cos(a) * (r + 0.09), Math.sin(a) * (r + 0.09), z); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); }
            ctx.stroke();
            var aFin = DEBUT + PLEIN * pct / 100, pt = S.proj(Math.cos(aFin) * r, Math.sin(aFin) * r, z);
            pointes.push(pt);
            if (!eteint) M.etiquette(ctx, W, pt[0], pt[1], i, { nom: g[0], valeur: g[2] == null ? Math.round(pct) + ' %' : g[2], attention: alerte });
          });
          var c = S.proj(0, 0, 0);
          M.texte(ctx, 'DIAGNOSTIC', c[0], c[1] + 5, { aligne: 'center', couleur: 'rgba(' + C.BLEU + ',.8)' });
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(pointes, x, y, 26);
          e.choisi = i;
          if (i < 0) return null;
          var g = j[i];
          return { titre: g[0], lignes: ['Valeur : ' + (g[2] == null ? Math.round(g[1]) + ' %' : g[2]), g[3] ? 'En alerte.' : 'Normal.'] };
        }
      });
    }
  });
})();
