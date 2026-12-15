/* =====================================================================
   Modèle 4 · Barres 3D dans le temps
   Une rangée de barres par catégorie, une colonne par période.
   Filtre : une catégorie ; Temps : une période en avant ; clic sur une barre = détail.
   Données : { categories: [noms], periodes: [noms], valeurs: [[nombre par période] par catégorie], unite }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function barre3d(ctx, S, x, z, l, hh, base, coul, alpha) {
    var y0 = base, y1 = base + hh, a = [[x - l, y0, z - l], [x + l, y0, z - l], [x + l, y0, z + l], [x - l, y0, z + l]];
    var pts = a.map(function (p) { return S.proj(p[0], y0, p[2]); }), hauts = a.map(function (p) { return S.proj(p[0], y1, p[2]); });
    ctx.fillStyle = 'rgba(' + coul + ',' + (alpha * 0.22) + ')';
    ctx.beginPath(); hauts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(' + coul + ',' + alpha + ')'; ctx.lineWidth = 1; ctx.beginPath();
    for (var i = 0; i < 4; i++) {
      var j = (i + 1) % 4;
      ctx.moveTo(hauts[i][0], hauts[i][1]); ctx.lineTo(hauts[j][0], hauts[j][1]);
      ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(hauts[i][0], hauts[i][1]);
    }
    ctx.stroke();
    return S.proj(x, y1, z);
  }

  JARVIS.modele({
    id: 'barres', titre: 'Barres 3D', aide: 'Comparer des catégories, période par période.', exemple: 'dépenses',
    interactions: ['rotation', 'zoom', 'filtre', 'temps', 'detail'],
    donneesDemo: function () {
      var cat = ['Chauffage', 'Cuisine', 'Écrans', 'Lumière'], per = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
      return { categories: cat, periodes: per, unite: 'kWh', valeurs: cat.map(function (c, k) { return per.map(function (p, i) { return Math.round((2 + k * 0.8 + Math.sin(i + k) * 1.2 + (i > 4 ? 1 : 0)) * 10) / 10; }); }) };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs;
      var v = d.serie || (d.valeurs ? d.valeurs[0] : []), mx = Math.max.apply(null, v.concat([1])), nb = v.length, pas = (n.W - 8) / Math.max(1, nb);
      v.forEach(function (x, i) {
        var hh = Math.max(2, (n.H - 10) * x / mx), px = 4 + i * pas, w = Math.max(2, pas * 0.62), dern = i === nb - 1;
        ctx.fillStyle = 'rgba(' + (dern ? C.ORANGE : C.BLEU) + ',' + (dern ? .9 : .55) + ')'; ctx.fillRect(px, n.H - 4 - hh, w, hh);
        ctx.fillStyle = 'rgba(' + (dern ? C.ORANGE : C.BLEU) + ',.25)'; ctx.fillRect(px + w, n.H - 4 - hh + 3, Math.min(4, pas - w), hh - 3); // face de côté
      });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, cat = d.categories || [], per = d.periodes || [], val = d.valeurs || [];
      var mx = 0; val.forEach(function (l) { l.forEach(function (x) { mx = Math.max(mx, x); }); });
      var sommets = [];
      function xDe(i) { return -1.4 + 2.8 * i / Math.max(1, per.length - 1); }
      function zDe(k) { return -0.8 + 1.6 * k / Math.max(1, cat.length - 1); }
      return M.scene(conteneur, {
        titre: 'Barres 3D', interactions: this.interactions, lacet: 0.55, tangage: 0.42, echelle: 0.3, decalageY: 30,
        filtres: ['Toutes'].concat(cat),
        temps: { n: per.length, etiquette: function (i) { return per[i]; } },
        dessiner: function (ctx, W, H, e, S) {
          M.sol(ctx, S, -0.8, 1.6, 8, 0.07);
          sommets = []; var noms = [];
          // du fond vers l'avant (ordre fixe suffisant pour des barres fines)
          cat.forEach(function (c, k) {
            per.forEach(function (p, i) {
              var v = val[k][i], hh = 1.6 * v / (mx || 1), garde = e.filtre === 0 || e.filtre === k + 1, actuel = i === e.t;
              var coul = actuel ? C.ORANGE : (k % 2 ? C.TURQ : C.BLEU), choisi = e.choisi === k * per.length + i;
              var s = barre3d(ctx, S, xDe(i), zDe(k), 0.11, hh, -0.8, coul, garde ? (choisi ? 1 : actuel ? .95 : .6) : .1);
              sommets[k * per.length + i] = garde ? s : null;
            });
            var lb = S.proj(1.75, -0.8, zDe(k));
            noms.push({ t: c, x: lb[0], y: lb[1], z: 1, ancre: 'gauche', o: { couleur: 'rgba(' + C.GRIS + ',' + (e.filtre === 0 || e.filtre === k + 1 ? 1 : .4) + ')' } });
          });
          per.forEach(function (p, i) { var q = S.proj(xDe(i), -0.8, -1.15); noms.push({ t: p, x: q[0], y: q[1], z: i === e.t ? 2 : 0, ancre: 'centre', o: i === e.t ? { couleur: 'rgba(' + C.ORANGE + ',1)' } : {} }); });
          // Jours et catégories : jamais l'un sur l'autre, quel que soit l'angle
          M.etiquettes(ctx, noms);
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(sommets, x, y, 22);
          e.choisi = i;
          if (i < 0) return null;
          var k = Math.floor(i / per.length), j = i % per.length, tot = val[k].reduce(function (a, b) { return a + b; }, 0);
          return { titre: cat[k] + ' · ' + per[j], lignes: ['Valeur : ' + J.api.nombre(val[k][j]) + ' ' + (d.unite || ''), 'Total : ' + J.api.nombre(Math.round(tot * 10) / 10) + ' ' + (d.unite || '')] };
        }
      });
    }
  });
})();
