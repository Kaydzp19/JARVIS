/* =====================================================================
   Modèle 16 · Répartition empilée
   Une colonne 3D par ressource (carte graphique, mémoire vive…), coupée
   en parts empilées. La part choisie par le filtre est en orange.
   Filtre : une part ; clic sur un étage = sa fiche.
   Données : { groupes: [{ nom, parts: [{ nom, pct }] }] } (les pct d'un groupe font 100 au plus)
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  function nomsParts(d) { var l = []; (d.groupes || []).forEach(function (g) { g.parts.forEach(function (p) { if (l.indexOf(p.nom) < 0) l.push(p.nom); }); }); return l; }

  JARVIS.modele({
    id: 'repartition', titre: 'Répartition empilée', aide: 'Qui prend quelle part d’une ressource.', exemple: 'profil du PC',
    interactions: ['rotation', 'zoom', 'filtre', 'detail'],
    donneesDemo: function () {
      return { groupes: [{ nom: 'Carte graphique', parts: [{ nom: 'IA locale', pct: 40 }, { nom: 'Jeu', pct: 45 }, { nom: 'Système', pct: 15 }] },
        { nom: 'Mémoire vive', parts: [{ nom: 'IA locale', pct: 35 }, { nom: 'Jeu', pct: 40 }, { nom: 'Système', pct: 20 }] },
        { nom: 'Processeur', parts: [{ nom: 'IA locale', pct: 25 }, { nom: 'Jeu', pct: 50 }, { nom: 'Système', pct: 15 }] }] };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, g = (d.groupes || []).slice(0, 4), nb = g.length;
      if (!nb) return;
      var pas = (n.W - 8) / nb;
      g.forEach(function (x, i) {
        var y = n.H - 4, px = 4 + i * pas + pas * 0.15, w = pas * 0.7;
        x.parts.forEach(function (p, k) {
          var hh = (n.H - 10) * p.pct / 100;
          ctx.fillStyle = 'rgba(' + (k === 0 ? C.ORANGE : C.BLEU) + ',' + (k === 0 ? .9 : k === 1 ? .6 : .3) + ')';
          ctx.fillRect(px, y - hh, w, Math.max(1, hh - 1)); y -= hh;
        });
      });
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, g = d.groupes || [], nb = g.length, parts = nomsParts(d), etages = [], infos = [];
      function xDe(i) { return nb === 1 ? 0 : -1.2 + 2.4 * i / (nb - 1); }
      return M.scene(conteneur, {
        titre: 'Répartition empilée', interactions: this.interactions, lacet: 0.35, tangage: 0.3, echelle: 0.3, decalageY: 0,
        filtres: ['Toutes'].concat(parts),
        dessiner: function (ctx, W, H, e, S) {
          M.sol(ctx, S, -0.6, 1.6, 8, 0.07);
          etages = []; infos = []; var noms = [];
          g.forEach(function (x, i) {
            var y = -0.6, l = 0.22;
            x.parts.forEach(function (p, k0) {
              var hh = 1.5 * p.pct / 100, k = parts.indexOf(p.nom), garde = e.filtre === 0 || e.filtre === k + 1, choisi = e.choisi === etages.length;
              var coul = (e.filtre !== 0 && garde) || choisi ? C.ORANGE : C.BLEU, alpha = garde ? (choisi ? 1 : .8) : .15;
              // face avant pleine (plus claire pour la première part), arêtes en fil de fer
              var f = [[-l, y, l], [l, y, l], [l, y + hh, l], [-l, y + hh, l]].map(function (q) { return S.proj(xDe(i) + q[0], q[1], q[2]); });
              ctx.fillStyle = 'rgba(' + coul + ',' + (alpha * [0.5, 0.28, 0.12, 0.06][k % 4]) + ')';
              ctx.beginPath(); f.forEach(function (q, j) { if (j) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fill();
              ctx.strokeStyle = 'rgba(' + coul + ',' + alpha + ')'; ctx.lineWidth = 1; M.segments(ctx, S, M.boite([], xDe(i) - l, y, -l, xDe(i) + l, y + hh, l));
              etages.push(garde ? S.proj(xDe(i), y + hh / 2, l) : null); infos.push([x.nom, p]);
              if (i === nb - 1 && hh > 0.08) { var q = S.proj(xDe(i) + l + 0.12, y + hh / 2, l); noms.push({ t: p.nom + ' ' + p.pct + ' %', x: q[0], y: q[1], z: 2, ancre: 'gauche', o: garde && e.filtre !== 0 ? { couleur: 'rgba(' + C.ORANGE + ',1)' } : {} }); }
              y += hh;
            });
            var lb = S.proj(xDe(i), -0.6, 0.5);
            noms.push({ t: x.nom, x: lb[0], y: lb[1] + 16, z: 1, ancre: 'centre' });
          });
          M.etiquettes(ctx, noms);
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(etages, x, y, 26);
          e.choisi = i;
          if (i < 0) return null;
          return { titre: infos[i][0] + ' · ' + infos[i][1].nom, lignes: ['Part : ' + infos[i][1].pct + ' %.'] };
        }
      });
    }
  });
})();
