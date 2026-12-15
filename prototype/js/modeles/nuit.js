/* =====================================================================
   Modèle 15 · Cycle de nuit
   Les heures de la nuit sur un arc, une colonne par heure : la charge du
   travail de nuit (tri, rêve, digestion). L'heure choisie est en orange.
   Temps : le curseur avance heure par heure ; clic sur une colonne = sa fiche.
   Données : { heures: [noms], charge: [0 à 1 par heure], phases: [{ nom, de, a }] (indices d'heures) }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function phaseDe(d, i) { var p = (d.phases || []).find(function (x) { return i >= x.de && i <= x.a; }); return p ? p.nom : 'Repos'; }

  JARVIS.modele({
    id: 'nuit', titre: 'Cycle de nuit', aide: 'Ce que la machine fait pendant ton sommeil.', exemple: 'nuit',
    interactions: ['rotation', 'zoom', 'temps', 'detail'],
    donneesDemo: function () {
      return { heures: ['22 h', '23 h', '0 h', '1 h', '2 h', '3 h', '4 h', '5 h', '6 h', '7 h'],
        charge: [0.1, 0.55, 0.8, 0.75, 0.9, 0.85, 0.6, 0.4, 0.15, 0.05],
        phases: [{ nom: 'Tri', de: 1, a: 2 }, { nom: 'Rêve', de: 3, a: 5 }, { nom: 'Digestion', de: 6, a: 7 }] };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, c = d.charge || [], nb = c.length;
      if (!nb) return;
      var pas = (n.W - 8) / nb, haut = c.indexOf(Math.max.apply(null, c));
      c.forEach(function (v, i) {
        var hh = Math.max(2, (n.H - 12) * v), px = 4 + i * pas, w = Math.max(2, pas * 0.6);
        ctx.fillStyle = 'rgba(' + (i === haut ? C.ORANGE : C.BLEU) + ',' + (i === haut ? .95 : .6) + ')';
        ctx.fillRect(px, n.H - 4 - hh, w, hh);
      });
      ctx.strokeStyle = 'rgba(' + C.BLEU + ',.35)'; ctx.beginPath(); ctx.moveTo(4, n.H - 3.5); ctx.lineTo(n.W - 4, n.H - 3.5); ctx.stroke();
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, hs = d.heures || [], c = d.charge || [], nb = hs.length, sommets = [];
      function pos(i) { var a = Math.PI * (0.1 + 0.8 * i / Math.max(1, nb - 1)); return [-Math.cos(a) * 1.5, -0.6, -Math.sin(a) * 1.1 + 0.4]; }
      return M.scene(conteneur, {
        titre: 'Cycle de nuit', interactions: this.interactions, lacet: 0, tangage: 0.45, echelle: 0.3, decalageY: 20,
        temps: { n: Math.max(1, nb), depart: c.indexOf(Math.max.apply(null, c.concat([0]))), etiquette: function (i) { return hs[i] + ' · ' + phaseDe(d, i); } },
        dessiner: function (ctx, W, H, e, S) {
          M.sol(ctx, S, -0.6, 1.8, 6, 0.06);
          // l'arc de la nuit
          ctx.strokeStyle = 'rgba(' + C.BLEU + ',.4)'; ctx.lineWidth = 1.2; ctx.beginPath();
          for (var k = 0; k <= 40; k++) { var p = pos(k / 40 * (nb - 1)), q = S.proj(p[0], p[1], p[2]); if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
          ctx.stroke();
          sommets = []; var noms = [];
          hs.forEach(function (nom, i) {
            var p = pos(i), hh = 1.4 * (c[i] || 0), actuel = i === e.t, choisi = e.choisi === i, coul = actuel || choisi ? C.ORANGE : C.BLEU;
            var b = S.proj(p[0], p[1], p[2]), t = S.proj(p[0], p[1] + hh, p[2]), l = 5 + 3 * (b[2] + 1) / 2;
            ctx.fillStyle = 'rgba(' + coul + ',' + (actuel ? .35 : .18) + ')'; ctx.fillRect(t[0] - l, t[1], l * 2, b[1] - t[1]);
            ctx.strokeStyle = 'rgba(' + coul + ',' + (actuel ? 1 : .7) + ')'; ctx.lineWidth = 1; ctx.strokeRect(t[0] - l, t[1], l * 2, Math.max(1, b[1] - t[1]));
            sommets[i] = t;
            var lb = S.proj(p[0], p[1], p[2] + 0.32);
            noms.push({ t: nom, x: lb[0], y: lb[1] + 18, z: actuel ? 2 : 0, ancre: 'centre', o: actuel ? { couleur: 'rgba(' + C.ORANGE + ',1)' } : {} });
          });
          // les phases, au-dessus de leurs heures
          (d.phases || []).forEach(function (ph) {
            var m = pos((ph.de + ph.a) / 2), q = S.proj(m[0], m[1] + 1.65, m[2]);
            noms.push({ t: ph.nom.toUpperCase(), x: q[0], y: q[1], z: 1, ancre: 'centre', o: { couleur: 'rgba(' + C.BLANC + ',.9)' } });
          });
          M.etiquettes(ctx, noms);
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(sommets, x, y, 24);
          e.choisi = i;
          if (i < 0) return null;
          return { titre: hs[i], lignes: ['Phase : ' + phaseDe(d, i) + '.', 'Charge : ' + Math.round((c[i] || 0) * 100) + ' %.'] };
        }
      });
    }
  });
})();
