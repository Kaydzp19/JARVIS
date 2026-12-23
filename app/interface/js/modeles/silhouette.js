/* =====================================================================
   Modèle 11 · Tête et silhouette filaires
   Une tête et un buste DESSINÉS PAR LE CODE (nuage de points calculé, jamais
   une photo, jamais une caméra). Méridiens, ligne de balayage, crochets de visée.
   Filtre = 3 vues (face, profil, trois-quarts) ; clic sur une zone = sa fiche.
   Données : { zones: [{ nom, texte }] } (ex. « Front », « Mâchoire »)
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  var VUES = [0, Math.PI / 2, Math.PI / 4];

  /* Le nuage : une tête (ellipsoïde déformée : menton, nez, oreilles) puis cou et épaules */
  function nuage() {
    var r = J.modeleCommun.graine(23), pts = [];
    for (var i = 0; i < 1400; i++) {
      var u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), x = s * Math.cos(a), y = u, z = s * Math.sin(a);
      var rx = 0.42, ry = 0.56, rz = 0.5;
      if (y < -0.2) { rx *= 1 - (-0.2 - y) * 0.55; rz *= 1 - (-0.2 - y) * 0.35; }          // mâchoire plus fine
      var px = x * rx, py = 0.95 + y * ry, pz = z * rz;
      if (z < -0.75 && Math.abs(x) < 0.18 && y > -0.35 && y < 0.15) pz -= (0.2 - Math.abs(x)) * 0.5 * (1 - Math.abs(y + 0.1) * 2); // nez (vers -z = devant)
      if (Math.abs(x) > 0.93 && y > -0.2 && y < 0.25) px *= 1.08;                            // oreilles
      pts.push([px, py, pz]);
    }
    for (i = 0; i < 260; i++) { var t = r(), b = r() * Math.PI * 2; pts.push([Math.cos(b) * 0.18, 0.4 - t * 0.35, Math.sin(b) * 0.17]); } // cou
    for (i = 0; i < 900; i++) {                                                               // épaules et buste
      var v = r(), c = r() * Math.PI * 2, larg = 0.2 + Math.min(1, v * 3) * 0.75;
      pts.push([Math.cos(c) * larg, 0.05 - v * 0.75, Math.sin(c) * (0.22 + v * 0.1)]);
    }
    return pts;
  }
  var ZONES = [['Front', [0, 1.3, -0.42]], ['Yeux', [0, 1.02, -0.48]], ['Bouche', [0, 0.68, -0.42]], ['Mâchoire', [0.28, 0.66, -0.2]], ['Oreille', [0.45, 1.0, 0]], ['Épaules', [0.7, -0.05, 0]]];

  JARVIS.modele({
    nuage: nuage, // partagé avec « Mon dossier » (widgets/dossier.js)
    id: 'silhouette', titre: 'Tête filaire', aide: 'Une tête en points, calculée par le code.', exemple: 'mon dossier',
    interactions: ['rotation', 'zoom', 'filtre', 'detail'],

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, pts = nuage(), k = n.H / 2.4, cx = n.W - 34, cy = n.H * 0.08;
      pts.forEach(function (p, i) { if (i % 3) return; ctx.fillStyle = 'rgba(' + C.BLEU + ',' + (0.3 + 0.5 * (p[2] < 0 ? 1 : 0.3)) + ')'; ctx.fillRect(cx + p[0] * k, cy + (1.55 - p[1]) * k * 0.95, 1.2, 1.2); });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, pts = nuage(), dits = {}, zones = ZONES.filter(function (z) { return (d.zones || []).some(function (x) { var a = J.api.normal(x.nom), b = J.api.normal(z[0]); if (a.indexOf(b) >= 0 || b.indexOf(a) >= 0) { dits[z[0]] = x; return true; } return false; }); }), ecran = [];
      return M.scene(conteneur, {
        titre: 'Tête filaire', interactions: this.interactions, lacet: 0, tangage: 0.05, echelle: 0.46, decalageK: 0.06, auto: false, anime: !M.reduit,
        filtres: ['Face', 'Profil', 'Trois-quarts'],
        dessiner: function (ctx, W, H, e, S) {
          if (e._filtre !== e.filtre) { e._filtre = e.filtre; e.lacet = VUES[e.filtre]; }
          // points (profondeur = luminosité)
          for (var i = 0; i < pts.length; i++) {
            var p = pts[i], q = S.proj(p[0], p[1] - 0.45, p[2]), l = 0.18 + 0.6 * (1 - (q[2] + 1) / 2);
            ctx.fillStyle = 'rgba(' + C.BLEU + ',' + l.toFixed(2) + ')'; ctx.fillRect(q[0] - .8, q[1] - .8, 1.6, 1.6);
          }
          // méridiens de la tête
          ctx.strokeStyle = 'rgba(' + C.BLEU + ',.2)'; ctx.lineWidth = 1;
          for (var m = 0; m < 6; m++) {
            ctx.beginPath();
            for (var k = 0; k <= 30; k++) { var a = -Math.PI / 2 + k / 30 * Math.PI, b = m / 6 * Math.PI * 2, q = S.proj(Math.cos(a) * Math.cos(b) * 0.43, 0.95 - 0.45 + Math.sin(a) * 0.57, Math.cos(a) * Math.sin(b) * 0.5); if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
            ctx.stroke();
          }
          // ligne de balayage qui descend + crochets de visée
          var haut = S.proj(0, 1.55 - 0.45, 0)[1], bas = S.proj(0, -0.7 - 0.45, 0)[1], yb = haut + ((e.temps * 0.25) % 1) * (bas - haut);
          var g = ctx.createLinearGradient(0, yb - 14, 0, yb + 14); g.addColorStop(0, 'rgba(' + C.TURQ + ',0)'); g.addColorStop(0.5, 'rgba(' + C.TURQ + ',.22)'); g.addColorStop(1, 'rgba(' + C.TURQ + ',0)');
          ctx.fillStyle = g; ctx.fillRect(W * 0.2, yb - 14, W * 0.6, 28);
          var c = S.proj(0, 0.95 - 0.45, 0), rx = 0.62 * S.echelle(), ry = 0.72 * S.echelle();
          ctx.strokeStyle = 'rgba(' + C.ORANGE + ',.85)'; ctx.lineWidth = 1.5; ctx.beginPath();
          [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) { var x = c[0] + s[0] * rx, y = c[1] + s[1] * ry; ctx.moveTo(x, y + -s[1] * 16); ctx.lineTo(x, y); ctx.lineTo(x + -s[0] * 16, y); });
          ctx.stroke();
          ecran = zones.map(function (z, i) {
            var q = S.proj(z[1][0], z[1][1] - 0.45, z[1][2]), devant = q[2] < 0.2, choisi = e.choisi === i;
            if (devant || choisi) { ctx.fillStyle = 'rgba(' + (choisi ? C.ORANGE : C.TURQ) + ',1)'; ctx.fillRect(q[0] - 3, q[1] - 3, 6, 6); }
            return devant || choisi ? q : null;
          });
          M.texte(ctx, 'VUE : ' + ['FACE', 'PROFIL', 'TROIS-QUARTS'][e.filtre], 14, H - 14);
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(ecran, x, y, 22);
          e.choisi = i;
          if (i < 0) return null;
          var z = dits[zones[i][0]];
          return { titre: z.nom, lignes: z.texte ? [z.texte] : [] };
        }
      });
    }
  });
})();
