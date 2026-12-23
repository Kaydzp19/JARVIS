/* =====================================================================
   Modèle 3 · Courbe en filament
   Une ou plusieurs séries tracées comme des filaments lumineux dans l'espace,
   avec des fils jusqu'au sol. Le curseur de temps promène un repère sur la courbe.
   Filtre : toutes les séries ou une seule.
   Données : { series: [{ nom, valeurs: [nombres], unite }], etiquettes: [textes] } ; mini : { icone: 'pluie'|'soleil'|'nuage' }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function icone(ctx, type, x, y, C) {
    ctx.strokeStyle = 'rgba(' + C.BLEU + ',1)'; ctx.lineWidth = 1.4;
    if (type === 'soleil') {
      ctx.strokeRect(x - 5, y - 5, 10, 10);
      ctx.beginPath(); for (var k = 0; k < 8; k++) { var a = k / 8 * Math.PI * 2; ctx.moveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); ctx.lineTo(x + Math.cos(a) * 13, y + Math.sin(a) * 13); } ctx.stroke();
      return;
    }
    ctx.beginPath(); ctx.moveTo(x - 12, y + 4); ctx.lineTo(x + 12, y + 4); ctx.lineTo(x + 10, y - 2); ctx.lineTo(x + 4, y - 3); ctx.lineTo(x, y - 8); ctx.lineTo(x - 6, y - 6); ctx.lineTo(x - 9, y - 1); ctx.closePath(); ctx.stroke();
    if (type === 'pluie') { ctx.beginPath(); for (k = 0; k < 4; k++) { ctx.moveTo(x - 8 + k * 5, y + 8); ctx.lineTo(x - 10 + k * 5, y + 13); } ctx.stroke(); }
  }

  JARVIS.modele({
    id: 'filament', titre: 'Courbe en filament', aide: 'Une évolution dans le temps, curseur compris.', exemple: 'électricité',
    interactions: ['rotation', 'zoom', 'temps', 'filtre', 'detail'],
    donneesDemo: function () {
      var a = [], b = [];
      for (var i = 0; i < 24; i++) { a.push(Math.round((0.3 + (i >= 7 && i <= 9 ? 0.7 : 0) + (i >= 18 && i <= 22 ? 1.1 : 0) + (i % 3) * 0.05) * 100) / 100); b.push(Math.round((0.25 + 0.2 * Math.sin(i / 4)) * 100) / 100 + 0.3); }
      return { series: [{ nom: 'Aujourd’hui', valeurs: a, unite: 'kWh' }, { nom: 'Moyenne', valeurs: b, unite: 'kWh' }], etiquettes: a.map(function (x, i) { return i + ' h'; }) };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, series = d.series || [], x0 = d.icone ? 34 : 4;
      if (d.icone) icone(ctx, d.icone, 16, n.H / 2, C);
      var tout = []; series.forEach(function (s) { tout = tout.concat(s.valeurs); });
      var mn = Math.min.apply(null, tout), mx = Math.max.apply(null, tout);
      series.slice(0, 2).forEach(function (s, i) { M.courbe(ctx, s.valeurs, x0, 6, n.W - x0 - 4, n.H - 12, i ? C.TURQ : C.BLEU, { min: mn, max: mx, remplir: i === 0, alpha: i ? .7 : .95, point: i === 0 }); });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, series = d.series || [];
      var n = series.reduce(function (m, s) { return Math.max(m, s.valeurs.length); }, 0);
      var tout = []; series.forEach(function (s) { tout = tout.concat(s.valeurs); });
      var mn = Math.min.apply(null, tout.concat([0])), mx = Math.max.apply(null, tout.concat([1]));
      var reperes = [];
      function pos(i, v, k) { return [-1.5 + 3 * i / Math.max(1, n - 1), -0.7 + 1.5 * (v - mn) / (mx - mn || 1), -0.3 + k * 0.45]; }
      return M.scene(conteneur, {
        titre: 'Courbe en filament', interactions: this.interactions, lacet: 0.45, tangage: 0.32, echelle: 0.3,
        filtres: ['Toutes'].concat(series.map(function (s) { return s.nom; })),
        temps: { n: n, etiquette: function (i) { return (d.etiquettes && d.etiquettes[i]) || String(i + 1); } },
        dessiner: function (ctx, W, H, e, S) {
          M.sol(ctx, S, -0.7, 1.6, 6, 0.08);
          reperes = [];
          series.forEach(function (s, k) {
            var garde = e.filtre === 0 || e.filtre === k + 1, coul = k ? C.TURQ : C.BLEU;
            // fils jusqu'au sol
            ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(' + coul + ',' + (garde ? .16 : .05) + ')'; ctx.beginPath();
            s.valeurs.forEach(function (v, i) { var p = pos(i, v, k), a = S.proj(p[0], p[1], p[2]), b = S.proj(p[0], -0.7, p[2]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); });
            ctx.stroke();
            // filament (trait épais pâle + trait fin vif)
            [[5, garde ? .15 : .04], [1.6, garde ? .95 : .2]].forEach(function (tr) {
              ctx.lineWidth = tr[0]; ctx.strokeStyle = 'rgba(' + coul + ',' + tr[1] + ')'; ctx.beginPath();
              s.valeurs.forEach(function (v, i) { var p = pos(i, v, k), a = S.proj(p[0], p[1], p[2]); if (i) ctx.lineTo(a[0], a[1]); else ctx.moveTo(a[0], a[1]); });
              ctx.stroke();
            });
            var v = s.valeurs[Math.min(e.t, s.valeurs.length - 1)], p = pos(Math.min(e.t, s.valeurs.length - 1), v, k), q = S.proj(p[0], p[1], p[2]);
            reperes[k] = q;
            if (garde) {
              ctx.fillStyle = 'rgba(' + C.ORANGE + ',1)'; ctx.fillRect(q[0] - 4, q[1] - 4, 8, 8);
              M.etiquette(ctx, W, q[0], q[1], k, { nom: s.nom, valeur: api0.nombre(v) + ' ' + (s.unite || '') });
            }
          });
          // plan du curseur de temps
          var tx = -1.5 + 3 * e.t / Math.max(1, n - 1), a1 = S.proj(tx, -0.7, -0.5), b1 = S.proj(tx, -0.7, 0.5 + 0.45 * (series.length - 1)), c1 = S.proj(tx, 0.85, -0.5);
          ctx.strokeStyle = 'rgba(' + C.ORANGE + ',.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a1[0], a1[1]); ctx.lineTo(b1[0], b1[1]); ctx.moveTo(a1[0], a1[1]); ctx.lineTo(c1[0], c1[1]); ctx.stroke();
          M.texte(ctx, (d.etiquettes && d.etiquettes[e.t]) || '', c1[0], c1[1] - 8, { aligne: 'center', couleur: 'rgba(' + C.ORANGE + ',1)' });
        },
        toucher: function (x, y, e) {
          var k = M.plusProche(reperes, x, y, 30);
          if (k < 0) return null;
          var s = series[k], v = s.valeurs, i = Math.min(e.t, v.length - 1);
          var moy = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
          return { titre: s.nom, lignes: [((d.etiquettes && d.etiquettes[i]) || '') + ' : ' + api0.nombre(v[i]) + ' ' + (s.unite || ''), 'Moyenne : ' + api0.nombre(Math.round(moy * 100) / 100) + ' ' + (s.unite || '')] };
        }
      });
    }
  });
  var api0 = J.api;
})();
