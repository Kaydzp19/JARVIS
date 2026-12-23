/* =====================================================================
   Modèle 10 · Galaxie à orbites
   Un cœur, des orbites inclinées, un astre par élément (taille = valeur).
   Temps : le curseur fait avancer les astres sur leurs orbites.
   Clic sur un astre = sa fiche ; filtre = une orbite.
   Données : { centre, corps: [{ nom, valeur, orbite (0, 1, 2…) }] }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  JARVIS.modele({
    id: 'galaxie', titre: 'Galaxie à orbites', aide: 'Des éléments en orbite autour d’un centre.', exemple: 'mémoire',
    interactions: ['rotation', 'zoom', 'temps', 'detail', 'filtre'],
    donneesDemo: function () {
      var n = [['Sport', 22], ['Études', 23], ['Idées', 20], ['Lecture', 19], ['Projets', 21], ['Réflexion', 20], ['Santé', 19], ['Argent', 19], ['X', 18]];
      return { centre: 'Mémoire', corps: n.map(function (x, i) { return { nom: x[0], valeur: x[1], orbite: i % 3 }; }) };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, r = M.graine(5), cx = n.W - 32, cy = n.H / 2;
      for (var i = 0; i < 160; i++) {
        var t = r(), bras = i % 3, a = t * 5.2 + bras * 2.09, rr = 3 + t * 26 + (r() - 0.5) * 4;
        ctx.fillStyle = 'rgba(' + (r() < 0.05 ? C.ORANGE : C.BLEU) + ',' + (0.35 + 0.6 * (1 - t)) + ')';
        ctx.fillRect(cx + Math.cos(a) * rr * 1.1 - .7, cy + Math.sin(a) * rr * 0.62 - .7, 1.4, 1.4);
      }
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 10); g.addColorStop(0, 'rgba(' + C.BLANC + ',.9)'); g.addColorStop(1, 'rgba(' + C.BLEU + ',0)');
      ctx.fillStyle = g; ctx.fillRect(cx - 10, cy - 10, 20, 20);
      (d.corps || []).slice(0, 9).forEach(function (c, k) {
        var a = k / 9 * Math.PI * 2 + 0.3, rr = 12 + (c.orbite || 0) * 7;
        ctx.fillStyle = 'rgba(' + C.BLANC + ',.95)'; ctx.fillRect(cx + Math.cos(a) * rr * 1.15 - 1.5, cy + Math.sin(a) * rr * 0.62 - 1.5, 3, 3);
      });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, corps = d.corps || [], ecran = [], r = M.graine(9);
      var poussiere = []; for (var i = 0; i < 500; i++) { var t = r(), a = t * 6 + (i % 3) * 2.09, rr = 0.1 + t * 1.6; poussiere.push([Math.cos(a) * rr, (r() - 0.5) * 0.08 * (1.7 - rr), Math.sin(a) * rr]); }
      var nbOrbites = corps.reduce(function (m, c) { return Math.max(m, (c.orbite || 0) + 1); }, 1);
      function pos(c, k, t) { var ro = 0.6 + (c.orbite || 0) * 0.42, a = k / corps.length * Math.PI * 2 + t * (0.5 / (1 + (c.orbite || 0))), inc = 0.18 * ((c.orbite || 0) - 1); return [Math.cos(a) * ro, Math.sin(a) * ro * inc, Math.sin(a) * ro]; }
      return M.scene(conteneur, {
        titre: 'Galaxie à orbites', interactions: this.interactions, lacet: 0.2, tangage: 0.5, echelle: 0.34,
        filtres: ['Toutes'].concat(Array.apply(null, Array(nbOrbites)).map(function (x, i) { return 'Orbite ' + (i + 1); })),
        temps: { n: 24, depart: 0, etiquette: function (i) { return i === 0 ? 'Maintenant' : 'Dans ' + i + ' h'; } },
        dessiner: function (ctx, W, H, e, S) {
          var t = e.t * 0.6 + e.temps * 0.05;
          poussiere.forEach(function (p, j) { var q = S.proj(p[0], p[1], p[2]); ctx.fillStyle = 'rgba(' + C.BLEU + ',' + (0.12 + 0.3 * (q[2] + 1) / 2) + ')'; ctx.fillRect(q[0] - .8, q[1] - .8, 1.6, 1.6); });
          var c0 = S.proj(0, 0, 0), g = ctx.createRadialGradient(c0[0], c0[1], 0, c0[0], c0[1], 40);
          g.addColorStop(0, 'rgba(' + C.BLANC + ',.85)'); g.addColorStop(1, 'rgba(' + C.BLEU + ',0)'); ctx.fillStyle = g; ctx.fillRect(c0[0] - 40, c0[1] - 40, 80, 80);
          M.texte(ctx, String(d.centre || '').toUpperCase(), c0[0], c0[1] + 56, { aligne: 'center', couleur: 'rgba(' + C.BLANC + ',.9)' });
          // orbites
          for (var o = 0; o < nbOrbites; o++) {
            var vis = e.filtre === 0 || e.filtre === o + 1, ro = 0.6 + o * 0.42, inc = 0.18 * (o - 1);
            ctx.strokeStyle = 'rgba(' + C.BLEU + ',' + (vis ? .3 : .07) + ')'; ctx.lineWidth = 1; ctx.beginPath();
            for (var k = 0; k <= 72; k++) { var a = k / 72 * Math.PI * 2, q = S.proj(Math.cos(a) * ro, Math.sin(a) * ro * inc, Math.sin(a) * ro); if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
            ctx.stroke();
          }
          ecran = corps.map(function (c, k) {
            var p = pos(c, k, t), q = S.proj(p[0], p[1], p[2]), vis = e.filtre === 0 || e.filtre === (c.orbite || 0) + 1, choisi = e.choisi === k, tl = 3 + Math.sqrt(c.valeur || 1) * 1.2;
            ctx.fillStyle = 'rgba(' + (choisi ? C.ORANGE : C.BLANC) + ',' + (vis ? 1 : .15) + ')'; ctx.fillRect(q[0] - tl / 2, q[1] - tl / 2, tl, tl);
            if (vis) M.texte(ctx, c.nom.toUpperCase(), q[0] + tl, q[1] - tl, { couleur: 'rgba(' + (choisi ? C.ORANGE : C.GRIS) + ',1)' });
            return vis ? q : null;
          });
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(ecran, x, y, 22);
          e.choisi = i;
          if (i < 0) return null;
          var c = corps[i];
          return { titre: c.nom, lignes: ['Valeur : ' + c.valeur, 'Orbite ' + ((c.orbite || 0) + 1)] };
        }
      });
    }
  });
})();
