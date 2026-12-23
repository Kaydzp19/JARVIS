/* =====================================================================
   Modèle 2 · Demi-cadran
   Un cadran en demi-cercle avec aiguille, la zone haute en orange.
   Temps : le curseur fait revenir l'aiguille sur les valeurs passées.
   Données : { nom, unite, max, seuil, valeurs: [nombres] (la dernière = maintenant), etiquettes: [textes] }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function pointDe(S, v, max, r, z) { var a = Math.PI - Math.PI * Math.max(0, Math.min(1, v / max)); return S.proj(Math.cos(a) * r, Math.sin(a) * r, z || 0); }

  JARVIS.modele({
    id: 'cadran', titre: 'Demi-cadran', aide: 'Une valeur, son seuil et son passé.', exemple: 'température',
    interactions: ['rotation', 'zoom', 'temps', 'detail'],
    donneesDemo: function () {
      var v = []; for (var i = 0; i < 24; i++) v.push(Math.round(48 + 22 * Math.sin(i / 3.2) + (i % 5) * 2));
      return { nom: 'Température', unite: '°C', max: 100, seuil: 80, valeurs: v, etiquettes: v.map(function (x, i) { return 'il y a ' + (23 - i) + ' min'; }) };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs;
      var r = Math.min(n.H - 8, n.W / 2 - 6), cx = n.W - r - 6, cy = n.H - 4, max = d.max || 100, v = (d.valeurs || [0]).slice(-1)[0], seuil = d.seuil || max;
      if (r < 2) return; // carte trop basse : rien à dessiner
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(' + C.BLEU + ',.15)'; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + C.ORANGE + ',.45)'; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI + Math.PI * seuil / max, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + (v >= seuil ? C.ORANGE : C.BLEU) + ',1)'; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, Math.PI + Math.PI * Math.min(1, v / max)); ctx.stroke();
      var a = Math.PI + Math.PI * Math.min(1, v / max);
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(' + C.BLANC + ',.9)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8)); ctx.stroke();
      if (d.jauges) d.jauges.slice(0, 3).forEach(function (g, i) {
        var y = 10 + i * 15, w = Math.max(0, n.W - 2 * r - 22);
        ctx.fillStyle = 'rgba(' + C.BLEU + ',.15)'; ctx.fillRect(4, y, w, 5);
        ctx.fillStyle = 'rgba(' + (g[3] ? C.ORANGE : C.BLEU) + ',1)'; ctx.fillRect(4, y, w * Math.min(100, g[1]) / 100, 5);
      });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, vals = d.valeurs || [0], max = d.max || 100, seuil = d.seuil == null ? max : d.seuil;
      var aiguille = null;
      return M.scene(conteneur, {
        titre: d.nom || 'Demi-cadran', interactions: this.interactions, lacet: 0.25, tangage: 0.15, echelle: 0.42, decalageY: 50,
        temps: { n: vals.length, etiquette: function (i) { return (d.etiquettes && d.etiquettes[i]) || ('Point ' + (i + 1)); } },
        dessiner: function (ctx, W, H, e, S) {
          var v = vals[e.t], alerte = v >= seuil;
          // Arc de fond, zone d'alerte, graduations (3 épaisseurs : on voit la profondeur)
          [0, -0.08, -0.16].forEach(function (z, k) {
            ctx.lineWidth = k ? 1 : 6;
            ctx.strokeStyle = 'rgba(' + C.BLEU + ',' + (k ? .18 : .14) + ')'; ctx.beginPath();
            for (var i = 0; i <= 60; i++) { var p = pointDe(S, max * i / 60, max, 1, z); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
            ctx.stroke();
          });
          ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(' + C.ORANGE + ',.5)'; ctx.beginPath();
          for (var i = 0; i <= 20; i++) { var p = pointDe(S, seuil + (max - seuil) * i / 20, max, 1, 0); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
          ctx.stroke();
          ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(' + (alerte ? C.ORANGE : C.BLEU) + ',.95)'; ctx.beginPath();
          for (i = 0; i <= 40; i++) { p = pointDe(S, v * i / 40, max, 1, 0); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }
          ctx.stroke();
          ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(' + C.BLEU + ',.45)'; ctx.beginPath();
          for (i = 0; i <= 10; i++) { var a1 = pointDe(S, max * i / 10, max, 1.08, 0), b1 = pointDe(S, max * i / 10, max, 1.16, 0); ctx.moveTo(a1[0], a1[1]); ctx.lineTo(b1[0], b1[1]); }
          ctx.stroke();
          for (i = 0; i <= 4; i++) { var t = pointDe(S, max * i / 4, max, 1.3, 0); M.texte(ctx, Math.round(max * i / 4), t[0], t[1] + 4, { aligne: 'center' }); }
          // Aiguille
          var c = S.proj(0, 0, 0.02), bout = pointDe(S, v, max, 0.86, 0.02);
          aiguille = bout;
          ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(' + C.BLANC + ',.95)'; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(bout[0], bout[1]); ctx.stroke();
          ctx.fillStyle = 'rgba(' + C.BLANC + ',1)'; ctx.fillRect(c[0] - 4, c[1] - 4, 8, 8);
          M.texte(ctx, v + ' ' + (d.unite || ''), c[0], c[1] + 40, { aligne: 'center', taille: 30, couleur: 'rgba(' + (alerte ? C.ORANGE : C.BLEU) + ',1)' });
          M.texte(ctx, String(d.nom || '').toUpperCase() + ' · ' + ((d.etiquettes && d.etiquettes[e.t]) || ''), c[0], c[1] + 64, { aligne: 'center' });
        },
        toucher: function (x, y, e) {
          if (!aiguille || Math.hypot(aiguille[0] - x, aiguille[1] - y) > 40) return null;
          var v = vals[e.t], mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
          return { titre: d.nom || 'Valeur', lignes: ['Maintenant : ' + v + ' ' + (d.unite || ''), 'Plus bas : ' + mn + ', plus haut : ' + mx, 'Seuil : ' + seuil + ' ' + (d.unite || '')] };
        }
      });
    }
  });
})();
