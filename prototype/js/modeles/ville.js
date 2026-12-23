/* =====================================================================
   Modèle 9 · Carte 3D nocturne
   Une ville imaginaire (graine fixe, aucune vraie carte) : immeubles en fil
   de fer, fenêtres allumées, rues, lieux marqués. Filtre = vue du dessus ou piéton.
   Clic sur un lieu = sa fiche.
   Données : { lieux: [{ nom, type, x, y }] (x, y de 0 à 100), graine }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function immeubles(graine) {
    var r = J.modeleCommun.graine(graine || 11), l = [];
    for (var i = -4; i <= 4; i++) for (var k = -4; k <= 4; k++) {
      if (i === 0 || k === 0 || r() < 0.18) continue; // rues principales et places
      var x = i * 0.34 + (r() - 0.5) * 0.04, z = k * 0.34 + (r() - 0.5) * 0.04, w = 0.09 + r() * 0.05, hh = 0.1 + Math.pow(r(), 2) * (0.9 - Math.hypot(i, k) * 0.06);
      l.push({ x: x, z: z, w: w, h: Math.max(0.08, hh), fen: r() });
    }
    return l;
  }

  JARVIS.modele({
    id: 'ville', titre: 'Ville de nuit', aide: 'Une ville imaginaire, de haut ou de près.', exemple: 'carte',
    interactions: ['rotation', 'zoom', 'filtre', 'detail'],
    donneesDemo: function () { return { graine: 11, lieux: [{ nom: 'Maison', type: 'maison', x: 42, y: 58 }, { nom: 'Salle de sport', type: 'sport', x: 63, y: 40 }, { nom: 'Bibliothèque', type: 'etude', x: 30, y: 30 }, { nom: 'Parc', type: 'parc', x: 70, y: 70 }] }; },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, r = M.graine(d.graine || 11), x = 2;
      while (x < n.W - 4) {
        var w = 6 + r() * 9, hh = 8 + r() * (n.H - 18);
        ctx.strokeStyle = 'rgba(' + C.BLEU + ',.5)'; ctx.strokeRect(x + .5, n.H - hh + .5, w - 1, hh - 1);
        for (var y = n.H - hh + 4; y < n.H - 3; y += 5) for (var fx = x + 2; fx < x + w - 2; fx += 3) if (r() < 0.32) { ctx.fillStyle = r() < 0.12 ? 'rgba(' + C.ORANGE + ',.9)' : 'rgba(' + C.BLEU + ',.8)'; ctx.fillRect(fx, y, 1.5, 1.5); }
        x += w + 2;
      }
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, bat = immeubles(d.graine), lieux = d.lieux || [], marques = [];
      function lieu3(l) { return [(l.x - 50) / 50 * 1.45, 0, (l.y - 50) / 50 * 1.45]; }
      var S0 = M.scene(conteneur, {
        titre: 'Ville de nuit', interactions: this.interactions, lacet: 0.5, tangage: 0.75, echelle: 0.34,
        filtres: ['Vue du dessus', 'Vue piéton'],
        dessiner: function (ctx, W, H, e, S) {
          // la vue piéton baisse la caméra et rapproche (le filtre choisit la vue)
          if (e._vue !== e.filtre) { e._vue = e.filtre; e._cible = e.filtre === 1 ? [0.1, 1.7] : [0.75, 1]; }
          if (e._cible) {
            e.tangage += (e._cible[0] - e.tangage) * 0.25; e.zoom += (e._cible[1] - e.zoom) * 0.25;
            if (Math.abs(e.tangage - e._cible[0]) < 0.005) e._cible = null; else S.redessiner();
          }
          M.sol(ctx, S, 0, 1.6, 9, 0.06);
          // rues principales
          ctx.strokeStyle = 'rgba(' + C.TURQ + ',.35)'; ctx.lineWidth = 1.2; ctx.beginPath();
          [[-1.6, 0, 1.6, 0], [0, -1.6, 0, 1.6]].forEach(function (r) { var a = S.proj(r[0], 0, r[1]), b = S.proj(r[2], 0, r[3]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); });
          ctx.stroke();
          // immeubles (du fond vers l'avant)
          var proj = bat.map(function (b) { return { b: b, z: S.proj(b.x, 0, b.z)[2] }; }).sort(function (a, b) { return a.z - b.z; });
          proj.forEach(function (o) {
            var b = o.b, l = M.boite([], b.x - b.w, 0, b.z - b.w, b.x + b.w, b.h, b.z + b.w);
            ctx.strokeStyle = 'rgba(' + C.BLEU + ',' + (0.2 + 0.3 * (o.z + 1) / 2) + ')'; ctx.lineWidth = 1;
            M.segments(ctx, S, l);
            // fenêtres
            var nb = Math.floor(b.h / 0.06);
            for (var k = 1; k < nb; k++) {
              if ((k * 7 + Math.floor(b.fen * 10)) % 3 === 0) continue;
              var p = S.proj(b.x - b.w, k * 0.06, b.z - b.w * 0.2), q = S.proj(b.x + b.w * 0.2, k * 0.06, b.z - b.w);
              ctx.fillStyle = (k + Math.floor(b.fen * 7)) % 11 === 0 ? 'rgba(' + C.ORANGE + ',.85)' : 'rgba(' + C.BLEU + ',.7)';
              ctx.fillRect(p[0] - 1, p[1] - 1, 2, 2); ctx.fillRect(q[0] - 1, q[1] - 1, 2, 2);
            }
          });
          // lieux : colonne de lumière + nom
          marques = lieux.map(function (l, i) {
            var p = lieu3(l), a = S.proj(p[0], 0, p[2]), b = S.proj(p[0], 0.55, p[2]), choisi = e.choisi === i;
            ctx.strokeStyle = 'rgba(' + C.ORANGE + ',' + (choisi ? 1 : .75) + ')'; ctx.lineWidth = choisi ? 2 : 1.2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            ctx.fillStyle = 'rgba(' + C.ORANGE + ',1)'; ctx.fillRect(b[0] - 4, b[1] - 4, 8, 8);
            M.texte(ctx, l.nom.toUpperCase(), b[0] + 9, b[1] + 4, { couleur: 'rgba(' + C.BLANC + ',.95)' });
            return b;
          });
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(marques, x, y, 26);
          e.choisi = i;
          if (i < 0) return null;
          var l = lieux[i], m = lieux.filter(function (x) { return x.type === 'maison'; })[0];
          var lignes = ['Lieu imaginaire.'];
          if (m && m !== l) lignes.push('À ' + Math.round(Math.hypot(l.x - m.x, l.y - m.y) * 12) + ' m de la maison');
          return { titre: l.nom, lignes: lignes };
        }
      });
      return S0;
    }
  });
})();
