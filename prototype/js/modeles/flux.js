/* =====================================================================
   Modèle 14 · Flux de carrés vers des dossiers
   Une grille de petits carrés (les éléments) se vide : chaque carré vole
   vers son dossier, qui se remplit. Filtre = un seul dossier ; clic = détail.
   Données : { source, dossiers: [{ nom, n }] }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  JARVIS.modele({
    id: 'flux', titre: 'Flux de rangement', aide: 'Des éléments qui partent dans leurs dossiers.', exemple: 'images',
    interactions: ['rotation', 'zoom', 'filtre', 'detail'],
    donneesDemo: function () { return { source: 'Créations', dossiers: [{ nom: 'Paysages', n: 18 }, { nom: 'Motifs', n: 12 }, { nom: 'Villes', n: 9 }, { nom: 'Divers', n: 6 }] }; },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, r = M.graine(8), nb = 4, w = (n.W - 8 - 3 * 5) / nb, hh = n.H - 14;
      for (var k = 0; k < nb; k++) {
        var x = 4 + k * (w + 5), plein = (k + 1) / nb;
        ctx.strokeStyle = 'rgba(' + C.BLEU + ',.5)'; ctx.strokeRect(x + .5, 7.5, w - 1, hh - 1);
        for (var gx = 0; gx < 5; gx++) for (var gy = 0; gy < 5; gy++) {
          if ((gy * 5 + gx) / 25 > plein) continue;
          ctx.fillStyle = 'rgba(' + (r() < 0.1 ? C.ORANGE : C.BLEU) + ',' + (0.35 + r() * 0.55) + ')';
          ctx.fillRect(x + 2 + gx * (w - 4) / 5, 9 + gy * (hh - 4) / 5, (w - 4) / 5 - 1, (hh - 4) / 5 - 1);
        }
      }
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, dos = d.dossiers || [], ecran = [];
      var elements = []; dos.forEach(function (x, k) { for (var i = 0; i < x.n; i++) elements.push(k); });
      var r = M.graine(13); elements.sort(function () { return r() - 0.5; });
      var cote = Math.ceil(Math.sqrt(elements.length));
      function dossier3(k) { var t = dos.length <= 1 ? 0.5 : k / (dos.length - 1); return [-1.4 + 2.8 * t, -0.2, 1.0]; }
      return M.scene(conteneur, {
        titre: 'Flux de rangement', interactions: this.interactions, lacet: 0.15, tangage: 0.55, echelle: 0.34, anime: !M.reduit, auto: false,
        filtres: ['Tous'].concat(dos.map(function (x) { return x.nom; })),
        dessiner: function (ctx, W, H, e, S) {
          var cycle = M.reduit ? 1 : (e.temps % 9) / 7; // 7 s de vol, 2 s de pause
          M.sol(ctx, S, -0.2, 1.7, 7, 0.05);
          M.texte(ctx, String(d.source || '').toUpperCase(), S.proj(0, -0.2, -1.25)[0], S.proj(0, -0.2, -1.25)[1] + 22, { aligne: 'center' });
          var remplis = dos.map(function () { return 0; });
          elements.forEach(function (k, i) {
            var gx = i % cote, gy = Math.floor(i / cote), depart = [-0.7 + 1.4 * gx / Math.max(1, cote - 1), -0.2, -1.1 + 0.9 * gy / Math.max(1, cote - 1)];
            var t = Math.max(0, Math.min(1, cycle * 1.4 - i / elements.length * 0.8)), arr = dossier3(k), vis = e.filtre === 0 || e.filtre === k + 1;
            if (t >= 1) remplis[k]++;
            var x = depart[0] + (arr[0] - depart[0]) * t, z = depart[2] + (arr[2] - depart[2]) * t, y = depart[1] + Math.sin(t * Math.PI) * 0.6;
            var q = S.proj(x, y, z), s = 5 * (1 - 0.35 * t);
            ctx.fillStyle = 'rgba(' + (t > 0 && t < 1 ? C.ORANGE : C.BLEU) + ',' + (vis ? (t >= 1 ? 0 : 0.85) : 0.1) + ')';
            ctx.fillRect(q[0] - s / 2, q[1] - s / 2, s, s);
          });
          ecran = dos.map(function (x, k) {
            var p = dossier3(k), l = M.boite([], p[0] - 0.28, p[1], p[2] - 0.16, p[0] + 0.28, p[1] + 0.32, p[2] + 0.16), vis = e.filtre === 0 || e.filtre === k + 1, choisi = e.choisi === k;
            ctx.strokeStyle = 'rgba(' + (choisi ? C.ORANGE : C.BLEU) + ',' + (vis ? .8 : .15) + ')'; ctx.lineWidth = 1; M.segments(ctx, S, l);
            var niv = Math.min(1, remplis[k] / x.n), a = S.proj(p[0] - 0.26, p[1] + 0.02, p[2]), b = S.proj(p[0] + 0.26, p[1] + 0.02 + 0.28 * niv, p[2]);
            ctx.fillStyle = 'rgba(' + C.BLEU + ',' + (vis ? .3 : .06) + ')'; ctx.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
            var q = S.proj(p[0], p[1] + 0.45, p[2]);
            M.texte(ctx, x.nom.toUpperCase(), q[0], q[1], { aligne: 'center', couleur: 'rgba(' + (vis ? C.BLANC : C.GRIS) + ',' + (vis ? .95 : .4) + ')' });
            M.texte(ctx, remplis[k] + ' / ' + x.n, q[0], q[1] + 17, { aligne: 'center' });
            return S.proj(p[0], p[1] + 0.16, p[2]);
          });
        },
        toucher: function (x, y, e) {
          var k = M.plusProche(ecran, x, y, 40);
          e.choisi = k;
          if (k < 0) return null;
          var tot = dos.reduce(function (s, x) { return s + x.n; }, 0);
          return { titre: dos[k].nom, lignes: [dos[k].n + ' éléments', Math.round(dos[k].n / tot * 100) + ' % du total'] };
        }
      });
    }
  });
})();
