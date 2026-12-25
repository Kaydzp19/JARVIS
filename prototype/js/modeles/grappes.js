/* =====================================================================
   Modèle 6 · Réseau en grappes
   Des grappes de nœuds (un thème chacune) reliées entre elles.
   Les nœuds se déplacent à la main (glisser) ; clic = fiche ; filtre = une grappe.
   Données : { grappes: [{ nom, noeuds: [{ nom, valeur }] }], liens: [[grappeA, grappeB]] }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function construire(d) {
    var r = J.modeleCommun.graine(7), noeuds = [];
    (d.grappes || []).forEach(function (g, k) {
      var a = k / d.grappes.length * Math.PI * 2, cx = Math.cos(a) * 1.0, cz = Math.sin(a) * 1.0, cy = (k % 2 ? 0.25 : -0.2);
      noeuds.push({ x: cx, y: cy, z: cz, g: k, centre: true, nom: g.nom, valeur: g.noeuds.reduce(function (s, x) { return s + (x.valeur || 1); }, 0) });
      g.noeuds.forEach(function (n) {
        var u = r() * Math.PI * 2, v = (r() - 0.5) * Math.PI, rr = 0.22 + r() * 0.22;
        noeuds.push({ x: cx + Math.cos(u) * Math.cos(v) * rr, y: cy + Math.sin(v) * rr, z: cz + Math.sin(u) * Math.cos(v) * rr, g: k, nom: n.nom, valeur: n.valeur || 1 });
      });
    });
    return noeuds;
  }

  JARVIS.modele({
    id: 'grappes', titre: 'Réseau en grappes', aide: 'Des thèmes et leurs liens, à déplacer.', exemple: 'thèmes',
    interactions: ['rotation', 'zoom', 'detail', 'filtre'],
    donneesDemo: function () {
      var t = [['Sport', ['Course', 'Force', 'Souplesse', 'Récupération']], ['Études', ['Astronomie', 'Botanique', 'Méthode']], ['Projets', ['Code', 'Design', 'Écriture', 'Idées']], ['Argent', ['Budget', 'Épargne']], ['Sommeil', ['Horaires', 'Écrans', 'Durée']]];
      return { grappes: t.map(function (g, k) { return { nom: g[0], noeuds: g[1].map(function (n, i) { return { nom: n, valeur: 1 + ((i + k) % 4) }; }) }; }), liens: [[0, 4], [1, 2], [2, 3], [0, 1], [3, 4]] };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, r = M.graine(3), g = (d.grappes || []).slice(0, 6);
      var centres = g.map(function (x, k) { return [14 + (k + 0.5) * (n.W - 24) / g.length, n.H / 2 + (k % 2 ? 9 : -9)]; });
      ctx.strokeStyle = 'rgba(' + C.BLEU + ',.3)'; ctx.lineWidth = 1; ctx.beginPath();
      centres.forEach(function (c, k) { if (k) { ctx.moveTo(centres[k - 1][0], centres[k - 1][1]); ctx.lineTo(c[0], c[1]); } }); ctx.stroke();
      g.forEach(function (x, k) {
        var c = centres[k], nb = Math.min(8, x.noeuds.length + 2), fort = x.fort;
        for (var i = 0; i < nb; i++) { var a = r() * Math.PI * 2, rr = 4 + r() * 7; ctx.fillStyle = 'rgba(' + (fort ? C.ORANGE : C.BLEU) + ',.7)'; ctx.fillRect(c[0] + Math.cos(a) * rr - 1, c[1] + Math.sin(a) * rr - 1, 2, 2); }
        ctx.fillStyle = 'rgba(' + (fort ? C.ORANGE : C.BLEU) + ',1)'; ctx.fillRect(c[0] - 2.5, c[1] - 2.5, 5, 5);
      });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, noeuds = construire(d), ecran = [], grappes = d.grappes || [];
      return M.scene(conteneur, {
        titre: 'Réseau en grappes', interactions: this.interactions, lacet: 0.2, tangage: 0.35, echelle: 0.36,
        filtres: ['Toutes'].concat(grappes.map(function (g) { return g.nom; })),
        dessiner: function (ctx, W, H, e, S) {
          ecran = noeuds.map(function (n, i) { var p = S.proj(n.x, n.y, n.z), dc = e.decal[i]; return dc ? [p[0] + dc[0], p[1] + dc[1], p[2]] : p; });
          function garde(n) { return e.filtre === 0 || e.filtre === n.g + 1; }
          // liens : chaque nœud à son centre ; centres reliés entre eux
          ctx.lineWidth = 1;
          noeuds.forEach(function (n, i) {
            if (n.centre) return;
            var c = noeuds.findIndex(function (m) { return m.centre && m.g === n.g; });
            ctx.strokeStyle = 'rgba(' + C.BLEU + ',' + (garde(n) ? .28 : .05) + ')'; ctx.beginPath(); ctx.moveTo(ecran[i][0], ecran[i][1]); ctx.lineTo(ecran[c][0], ecran[c][1]); ctx.stroke();
          });
          (d.liens || []).forEach(function (l) {
            var a = noeuds.findIndex(function (m) { return m.centre && m.g === l[0]; }), b = noeuds.findIndex(function (m) { return m.centre && m.g === l[1]; });
            if (a < 0 || b < 0) return;
            var vif = e.filtre === 0 || e.filtre === l[0] + 1 || e.filtre === l[1] + 1;
            ctx.strokeStyle = 'rgba(' + C.TURQ + ',' + (vif ? .5 : .08) + ')'; ctx.beginPath(); ctx.moveTo(ecran[a][0], ecran[a][1]); ctx.lineTo(ecran[b][0], ecran[b][1]); ctx.stroke();
          });
          var noms = [];
          noeuds.forEach(function (n, i) {
            var p = ecran[i], vis = garde(n), choisi = e.choisi === i, t = n.centre ? 4 + Math.sqrt(n.valeur) : 2 + n.valeur * 0.6;
            ctx.fillStyle = 'rgba(' + (choisi ? C.ORANGE : n.centre ? C.BLANC : C.BLEU) + ',' + (vis ? (0.55 + 0.45 * (p[2] + 1) / 2) : .12) + ')';
            ctx.fillRect(p[0] - t / 2, p[1] - t / 2, t, t);
            if (n.centre && vis) noms.push({ t: n.nom.toUpperCase(), x: p[0], y: p[1], z: p[2] });
          });
          // Les noms des grappes ne se chevauchent jamais, même pendant la rotation
          M.etiquettes(ctx, noms);
        },
        saisir: function (x, y) { return M.plusProche(ecran, x, y, 14); },
        toucher: function (x, y, e) {
          var i = M.plusProche(ecran, x, y, 16);
          e.choisi = i;
          if (i < 0) return null;
          var n = noeuds[i], g = grappes[n.g];
          return n.centre ? { titre: n.nom, lignes: [g.noeuds.length + ' éléments', 'Poids total : ' + n.valeur] } : { titre: n.nom, lignes: ['Grappe : ' + g.nom, 'Poids : ' + n.valeur] };
        }
      });
    }
  });
})();
