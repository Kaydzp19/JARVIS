/* =====================================================================
   Modèle 12 · Calendrier de chaleur (30 jours)
   Une case par jour (5 semaines), plus haute et plus vive quand la valeur
   est forte. Temps : le curseur choisit un jour ; clic sur une case = détail.
   Données : { jours: [{ jour: 'AAAA-MM-JJ', valeur (0 à 1), texte }], unite }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function jourCourt(j) { var x = new Date(j + 'T12:00:00'); return isNaN(x) ? j : x.getDate() + '/' + (x.getMonth() + 1); }
  function colonnes(jours) { // semaine (colonne) et jour de la semaine (ligne)
    return jours.map(function (j, i) { var x = new Date(j.jour + 'T12:00:00'), lj = (x.getDay() + 6) % 7; return { col: Math.floor((i + ((new Date(jours[0].jour + 'T12:00:00').getDay() + 6) % 7)) / 7), lig: lj }; });
  }

  JARVIS.modele({
    id: 'chaleur', titre: 'Calendrier de chaleur', aide: 'Trente jours, un coup d’œil.', exemple: 'carnet',
    interactions: ['rotation', 'zoom', 'temps', 'detail'],
    donneesDemo: function () {
      var l = [], r = J.modeleCommun ? J.modeleCommun.graine(4) : Math.random;
      for (var i = 29; i >= 0; i--) { var v = Math.round(r() * 10) / 10; l.push({ jour: J.api.auj(-i), valeur: v, texte: v > 0.6 ? 'Bonne journée.' : v > 0.3 ? 'Journée moyenne.' : 'Journée calme.' }); }
      return { jours: l, unite: '' };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, jours = d.jours || [];
      if (!jours.length) return;
      var pos = colonnes(jours), cols = pos[pos.length - 1].col + 1, t = Math.min((n.H - 4) / 7, (n.W - 8) / cols) - 1;
      var x0 = n.W - 4 - cols * (t + 1);
      jours.forEach(function (j, i) {
        var v = Math.max(0, Math.min(1, j.valeur || 0)), p = pos[i];
        ctx.fillStyle = v > 0 ? 'rgba(' + (v > 0.85 ? C.ORANGE : C.BLEU) + ',' + (0.18 + 0.8 * v) + ')' : 'rgba(' + C.BLEU + ',.08)';
        ctx.fillRect(x0 + p.col * (t + 1), 2 + p.lig * (t + 1), t, t);
      });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, jours = d.jours || [], pos = colonnes(jours), sommets = [];
      var cols = jours.length ? pos[pos.length - 1].col + 1 : 1;
      function xz(p) { return [-1.2 + 2.4 * p.col / Math.max(1, cols - 1), -0.9 + 1.8 * p.lig / 6]; }
      return M.scene(conteneur, {
        titre: 'Calendrier de chaleur', interactions: this.interactions, lacet: 0.35, tangage: 0.7, echelle: 0.32,
        temps: { n: Math.max(1, jours.length), etiquette: function (i) { return jours[i] ? jourCourt(jours[i].jour) : ''; } },
        dessiner: function (ctx, W, H, e, S) {
          sommets = [];
          ['L', 'M', 'M', 'J', 'V', 'S', 'D'].forEach(function (l, k) { var q = S.proj(-1.55, 0, -0.9 + 1.8 * k / 6); M.texte(ctx, l, q[0], q[1] + 4, { aligne: 'center' }); });
          var ordre = jours.map(function (j, i) { var c = xz(pos[i]); return { i: i, z: S.proj(c[0], 0, c[1])[2] }; }).sort(function (a, b) { return a.z - b.z; });
          ordre.forEach(function (o) {
            var i = o.i, j = jours[i], c = xz(pos[i]), v = Math.max(0, Math.min(1, j.valeur || 0)), hh = 0.04 + v * 0.6, actuel = i === e.t, t = 0.13;
            var coul = actuel ? C.ORANGE : (v > 0.85 ? C.ORANGE : C.BLEU);
            var hauts = [[-t, -t], [t, -t], [t, t], [-t, t]].map(function (s) { return S.proj(c[0] + s[0], hh, c[1] + s[1]); });
            var bas = [[-t, -t], [t, -t], [t, t], [-t, t]].map(function (s) { return S.proj(c[0] + s[0], 0, c[1] + s[1]); });
            ctx.fillStyle = 'rgba(' + coul + ',' + (0.1 + 0.5 * v + (actuel ? .2 : 0)) + ')';
            ctx.beginPath(); hauts.forEach(function (p, k) { if (k) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(' + coul + ',' + (actuel ? 1 : 0.25 + 0.6 * v) + ')'; ctx.lineWidth = 1; ctx.stroke();
            ctx.beginPath(); for (var k = 0; k < 4; k++) { ctx.moveTo(bas[k][0], bas[k][1]); ctx.lineTo(hauts[k][0], hauts[k][1]); } ctx.stroke();
            sommets[i] = S.proj(c[0], hh, c[1]);
          });
          var j = jours[e.t];
          if (j) M.etiquette(ctx, W, sommets[e.t][0], sommets[e.t][1], 1, { nom: jourCourt(j.jour), valeur: j.texte || Math.round(j.valeur * 100) + ' %' });
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(sommets, x, y, 18);
          if (i < 0) return null;
          e.t = i;
          var j = jours[i];
          return { titre: jourCourt(j.jour), lignes: [j.texte || '', 'Intensité : ' + Math.round((j.valeur || 0) * 100) + ' %'] };
        }
      });
    }
  });
})();
