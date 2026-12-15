/* =====================================================================
   Modèle 8 · Schéma filaire assemblable
   Un objet en fil de fer fait de pièces : « Éclater » les écarte, « Assembler »
   les remet. Chaque pièce se glisse à la main ; près de sa place, elle s'aimante.
   Clic sur une pièce = sa fiche. Filtre = l'objet (carte graphique, ordinateur).
   Données : { objets: ['carte-graphique', 'ordinateur'], valeurs: { piece: texte } }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  /* Chaque objet : liste de pièces { nom, role, segments, eclat: [dx, dy, dz] } */
  function objets() {
    var M = J.modeleCommun, b = M.boite, c = M.cercle;
    function ventilo(cx) { var l = []; c(l, cx, 0, -0.2, 0.42, 28); c(l, cx, 0, -0.2, 0.12, 12); for (var k = 0; k < 9; k++) { var a = k / 9 * Math.PI * 2; l.push([[cx + Math.cos(a) * 0.12, Math.sin(a) * 0.12, -0.2], [cx + Math.cos(a + 0.5) * 0.4, Math.sin(a + 0.5) * 0.4, -0.2]]); } return l; }
    var ailettes = []; for (var i = 0; i < 12; i++) { var y = -0.45 + i * 0.08; ailettes.push([[-1.35, y, 0.22], [1.35, y, 0.22]]); }
    var connecteur = []; for (i = 0; i < 14; i++) { var x = -1.05 + i * 0.08; connecteur.push([[x, -0.5, -0.1], [x, -0.6, -0.1]]); } connecteur.push([[-1.08, -0.6, -0.1], [0.06, -0.6, -0.1]]);
    var cg = [
      { id: 'corps', nom: 'Corps', role: 'Le circuit et la puce graphique.', segments: b([], -1.4, -0.5, -0.18, 1.4, 0.5, 0.18), eclat: [0, 0, 0] },
      { id: 'plaque', nom: 'Plaque arrière', role: 'Protège et refroidit le dos.', segments: b([], -1.4, -0.5, 0.18, 1.4, 0.5, 0.22).concat(ailettes), eclat: [0, 0, 0.9] },
      { id: 'ventilo1', nom: 'Ventilateur gauche', role: 'Souffle l’air sur la puce.', segments: ventilo(-0.68), eclat: [-0.3, 0.1, -0.9] },
      { id: 'ventilo2', nom: 'Ventilateur droit', role: 'Souffle l’air sur la mémoire.', segments: ventilo(0.68), eclat: [0.3, 0.1, -0.9] },
      { id: 'connecteur', nom: 'Connecteur', role: 'Se branche sur la carte mère.', segments: connecteur, eclat: [0, -0.7, 0] },
      { id: 'equerre', nom: 'Équerre', role: 'Tient la carte au boîtier.', segments: b([], -1.55, -0.55, -0.2, -1.4, 0.62, 0.24), eclat: [-0.8, 0, 0] },
      { id: 'alimentation', nom: 'Prise d’alimentation', role: 'Reçoit le courant.', segments: b([], 1.0, 0.5, -0.06, 1.25, 0.62, 0.08), eclat: [0.4, 0.6, 0] }
    ];
    var ventAvant = c([], 0, 0.6, 1.01, 0.3, 24);
    var barrettes = []; for (i = 0; i < 4; i++) b(barrettes, 0.38, 0.5 - i * 0.12, -0.85, 0.48, 0.58 - i * 0.12, -0.55);
    var proc = b([], -0.1, 0.25, -0.9, 0.25, 0.55, -0.4); c(proc, 0.08, 0.4, -0.38, 0.22, 20);
    var pc = [
      { id: 'boitier', nom: 'Boîtier', role: 'Tient et protège le reste.', segments: b([], -0.55, -1.1, -1, 0.55, 1.1, 1).concat(ventAvant), eclat: [0, 0, 0] },
      { id: 'cartemere', nom: 'Carte mère', role: 'Relie toutes les pièces.', segments: b([], -0.45, -0.2, -0.9, 0.35, 0.95, 0.6), eclat: [0, 0.2, -1.0] },
      { id: 'processeur', nom: 'Processeur', role: 'Fait les calculs.', segments: proc, eclat: [0.2, 0.9, -1.2] },
      { id: 'barrettes', nom: 'Barrettes de mémoire', role: 'Gardent ce qui est en cours.', segments: barrettes, eclat: [1.0, 0.6, -1.0] },
      { id: 'graphique', nom: 'Carte graphique', role: 'Dessine l’image.', segments: b([], -0.4, -0.05, -0.5, 0.3, 0.12, 0.55), eclat: [-1.0, 0.1, 0.2] },
      { id: 'alim', nom: 'Alimentation', role: 'Donne le courant.', segments: b([], -0.45, -1.0, -0.9, 0.45, -0.55, 0.3), eclat: [0, -0.9, -0.6] },
      { id: 'disque', nom: 'Disque', role: 'Garde les fichiers.', segments: b([], -0.45, -0.5, 0.55, 0.45, -0.3, 0.9), eclat: [0, -0.4, 1.1] }
    ];
    return { 'carte-graphique': { nom: 'Carte graphique', pieces: cg }, ordinateur: { nom: 'Ordinateur', pieces: pc } };
  }
  function centre(p) { var s = [0, 0, 0], n = 0; p.segments.forEach(function (sg) { sg.forEach(function (q) { s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; n++; }); }); return [s[0] / n, s[1] / n, s[2] / n]; }

  JARVIS.modele({
    id: 'assemblable', titre: 'Schéma assemblable', aide: 'Un objet en pièces, à éclater et assembler.', exemple: 'carte graphique',
    interactions: ['rotation', 'zoom', 'detail', 'filtre', 'assembler'],
    donneesDemo: function () { return { objets: ['carte-graphique', 'ordinateur'], valeurs: { corps: '62 °C', ventilo1: '1 450 tr/min', ventilo2: '1 380 tr/min', processeur: '38 %', barrettes: '9,8 Go', disque: '61 %' } }; },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, o = objets()[(d.objets || ['carte-graphique'])[0]];
      var cs = Math.cos(0.6), sn = Math.sin(0.6), k = Math.min(n.W / 3.6, n.H / 1.9);
      function p(q) { var x = q[0] * cs - q[2] * sn, z = q[0] * sn + q[2] * cs; return [n.W / 2 + x * k, n.H / 2 - (q[1] * 0.9 - z * 0.25) * k]; }
      ctx.strokeStyle = 'rgba(' + C.BLEU + ',.75)'; ctx.lineWidth = 0.8; ctx.beginPath();
      o.pieces.forEach(function (pc) { pc.segments.forEach(function (s) { var a = p(s[0]), b = p(s[1]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }); });
      ctx.stroke();
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, tous = objets(), noms = (d.objets || ['carte-graphique']).filter(function (x) { return tous[x]; });
      var centres = [], val = d.valeurs || {};
      return M.scene(conteneur, {
        titre: 'Schéma assemblable', interactions: this.interactions, lacet: 0.7, tangage: 0.3, echelle: 0.26,
        filtres: noms.map(function (x) { return tous[x].nom; }),
        dessiner: function (ctx, W, H, e, S) {
          var o = tous[noms[e.filtre]];
          M.sol(ctx, S, -1.3, 1.8, 6, 0.07);
          centres = [];
          o.pieces.forEach(function (pc, i) {
            var k = e.eclate, dc = e.decal[i] || [0, 0], choisi = e.choisi === i, aimant = e.aimante === i && e.eclair > 0;
            ctx.lineWidth = choisi ? 1.4 : 1;
            ctx.strokeStyle = 'rgba(' + (choisi || aimant ? C.ORANGE : C.BLEU) + ',' + (choisi || aimant ? .95 : .55) + ')';
            M.segments(ctx, S, pc.segments, pc.eclat[0] * k, pc.eclat[1] * k, pc.eclat[2] * k, dc[0], dc[1]);
            var c = centre(pc), q = S.proj(c[0] + pc.eclat[0] * k, c[1] + pc.eclat[1] * k, c[2] + pc.eclat[2] * k);
            centres[i] = [q[0] + dc[0], q[1] + dc[1]];
            if (k > 0.5 || choisi) M.texte(ctx, pc.nom.toUpperCase(), centres[i][0], centres[i][1] - 12, { aligne: 'center', couleur: 'rgba(' + (choisi ? C.ORANGE : C.GRIS) + ',1)' });
          });
          S.centres = centres; // où se trouve chaque pièce à l'écran (lu par les tests)
          // étiquettes reliées des valeurs connues (objet assemblé seulement)
          if (e.eclate < 0.05) {
            var j = 0;
            o.pieces.forEach(function (pc, i) { if (val[pc.id]) M.etiquette(ctx, W, centres[i][0], centres[i][1], j++, { nom: pc.nom, valeur: val[pc.id] }); });
          }
        },
        saisir: function (x, y) { return M.plusProche(centres, x, y, 34); },
        toucher: function (x, y, e) {
          var i = M.plusProche(centres, x, y, 34);
          e.choisi = i;
          if (i < 0) return null;
          var pc = tous[noms[e.filtre]].pieces[i], l = [pc.role];
          if (val[pc.id]) l.push('Mesure : ' + val[pc.id]);
          return { titre: pc.nom, lignes: l };
        }
      });
    }
  });
})();
