/* =====================================================================
   Modèle 7 · Organigramme
   Trois étages dans l'espace : la tête, les groupes en cercle, les membres dessous.
   Clic sur une case = sa fiche ; filtre = tous les groupes ou seulement les ouverts.
   Données : { racine, groupes: [{ nom, ouvert, enfants: [{ nom, role }] }] }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  JARVIS.modele({
    id: 'organigramme', titre: 'Organigramme', aide: 'Qui fait quoi, groupe par groupe.', exemple: 'équipe',
    interactions: ['rotation', 'zoom', 'detail', 'filtre'],
    donneesDemo: function () {
      return { racine: 'JARVIS', groupes: [
        { nom: 'Mémoire', ouvert: true, enfants: [{ nom: 'Archiviste', role: 'Range les notes.' }, { nom: 'Relieur', role: 'Trouve les liens.' }] },
        { nom: 'Documents', ouvert: true, enfants: [{ nom: 'Rédacteur', role: 'Écrit des brouillons.' }, { nom: 'Classeur', role: 'Range les fichiers.' }] },
        { nom: 'Qualité', ouvert: false, enfants: [{ nom: 'Relecteur', role: 'Relit les textes.' }] },
        { nom: 'Recherche', ouvert: false, enfants: [{ nom: 'Chercheur', role: 'Résume des sources.' }] },
        { nom: 'Santé', ouvert: false, enfants: [{ nom: 'Coach', role: 'Suit le sport.' }] }
      ] };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, g = (d.groupes || []).slice(0, 7);
      var rx = n.W - 50, ry = 9;
      ctx.strokeStyle = 'rgba(' + C.BLEU + ',.45)'; ctx.lineWidth = 1;
      g.forEach(function (x, k) {
        var gx = 8 + (k + 0.5) * (n.W - 16) / g.length, gy = n.H / 2 + 2;
        ctx.beginPath(); ctx.moveTo(rx, ry + 4); ctx.lineTo(gx, gy - 4); ctx.stroke();
        ctx.fillStyle = 'rgba(' + (x.ouvert ? C.BLEU : C.GRIS) + ',' + (x.ouvert ? 1 : .5) + ')'; ctx.fillRect(gx - 4, gy - 4, 8, 8);
        (x.enfants || []).slice(0, 3).forEach(function (e, i) { ctx.fillStyle = 'rgba(' + C.BLEU + ',' + (x.ouvert ? .7 : .25) + ')'; ctx.fillRect(gx - 1.5 + (i - 1) * 5, n.H - 9, 3, 3); });
      });
      ctx.fillStyle = 'rgba(' + C.BLANC + ',1)'; ctx.fillRect(rx - 5, ry - 4, 10, 8);
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, g = d.groupes || [], cases = [], infos = [];
      // positions : racine en haut, groupes sur un cercle, membres dessous en éventail
      var pos = [{ p: [0, 1.0, 0], nom: d.racine || 'JARVIS', type: 'racine' }];
      g.forEach(function (x, k) {
        var a = k / g.length * Math.PI * 2, gp = [Math.cos(a) * 1.2, 0.15, Math.sin(a) * 1.2];
        var ig = pos.length; pos.push({ p: gp, nom: x.nom, type: 'groupe', ouvert: x.ouvert, parent: 0, groupe: x });
        (x.enfants || []).forEach(function (e, i) {
          var b = a + (i - ((x.enfants.length - 1) / 2)) * 0.32;
          pos.push({ p: [Math.cos(b) * 1.55, -0.75, Math.sin(b) * 1.55], nom: e.nom, role: e.role, type: 'membre', ouvert: x.ouvert, parent: ig, groupe: x });
        });
      });
      return M.scene(conteneur, {
        titre: 'Organigramme', interactions: this.interactions, lacet: 0.4, tangage: 0.3, echelle: 0.3,
        filtres: ['Tous', 'Ouverts'],
        dessiner: function (ctx, W, H, e, S) {
          cases = pos.map(function (x) { return S.proj(x.p[0], x.p[1], x.p[2]); });
          ctx.lineWidth = 1;
          pos.forEach(function (x, i) {
            if (x.parent == null) return;
            var vis = e.filtre === 0 || x.ouvert, a = cases[i], b = cases[x.parent];
            ctx.strokeStyle = 'rgba(' + C.BLEU + ',' + (vis ? .4 : .07) + ')'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[0], (a[1] + b[1]) / 2); ctx.lineTo(b[0], (a[1] + b[1]) / 2); ctx.lineTo(b[0], b[1]); ctx.stroke();
          });
          // du fond vers l'avant
          var ordre = pos.map(function (x, i) { return i; }).sort(function (i, j) { return cases[i][2] - cases[j][2]; });
          ordre.forEach(function (i) {
            var x = pos[i], q = cases[i], vis = x.type === 'racine' || e.filtre === 0 || x.ouvert, choisi = e.choisi === i;
            var w = x.type === 'racine' ? 78 : x.type === 'groupe' ? 64 : 10, hh = x.type === 'membre' ? 10 : 22, k = 0.75 + 0.25 * (q[2] + 1) / 2;
            var coul = choisi ? C.ORANGE : x.type === 'racine' ? C.BLANC : (x.ouvert ? C.BLEU : C.GRIS);
            ctx.globalAlpha = vis ? k : 0.15;
            ctx.fillStyle = 'rgba(' + coul + ',.12)'; ctx.fillRect(q[0] - w / 2, q[1] - hh / 2, w, hh);
            ctx.strokeStyle = 'rgba(' + coul + ',.95)'; ctx.strokeRect(q[0] - w / 2 + .5, q[1] - hh / 2 + .5, w - 1, hh - 1);
            if (x.type !== 'membre') M.texte(ctx, x.nom.toUpperCase().slice(0, 9), q[0], q[1] + 5, { aligne: 'center', couleur: 'rgba(' + coul + ',1)' });
            else if (choisi || q[2] > 0.55) M.texte(ctx, x.nom, q[0], q[1] + 22, { aligne: 'center' });
            ctx.globalAlpha = 1;
          });
          infos = cases;
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(infos, x, y, 30);
          e.choisi = i;
          if (i < 0) return null;
          var p = pos[i];
          if (p.type === 'racine') return { titre: p.nom, lignes: [g.length + ' groupes', g.filter(function (x) { return x.ouvert; }).length + ' ouverts'] };
          if (p.type === 'groupe') return { titre: p.nom, lignes: [(p.groupe.enfants || []).length + ' membres', p.ouvert ? 'Ouvert.' : 'Fermé.'] };
          return { titre: p.nom, lignes: [p.role || '', 'Groupe : ' + p.groupe.nom] };
        }
      });
    }
  });
})();
