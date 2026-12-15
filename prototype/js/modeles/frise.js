/* =====================================================================
   Modèle 13 · Frise d'étapes
   Des étapes sur une ligne qui s'enfonce dans l'espace, avec un repère
   « maintenant ». Faites en bleu plein, en cours en orange, à venir en creux.
   Temps : le curseur promène le repère ; clic sur une étape = sa fiche.
   Données : { etapes: [{ nom, quand, etat: 'fait'|'encours'|'afaire' }], maintenant (0 à n-1, décimal) }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  JARVIS.modele({
    id: 'frise', titre: 'Frise d’étapes', aide: 'Des étapes dans l’ordre, et maintenant.', exemple: 'journée',
    interactions: ['rotation', 'zoom', 'temps', 'detail'],
    donneesDemo: function () {
      return { maintenant: 2.4, etapes: [{ nom: 'Réveil', quand: '07:00', etat: 'fait' }, { nom: 'Révisions', quand: '09:00', etat: 'fait' }, { nom: 'Déjeuner', quand: '12:30', etat: 'fait' },
        { nom: 'Projet', quand: '14:00', etat: 'encours' }, { nom: 'Séance', quand: '18:00', etat: 'afaire' }, { nom: 'Lecture', quand: '22:00', etat: 'afaire' }] };
    },

    mini: function (canvas, d) {
      var M = J.modeleCommun, n = M.mini(canvas), ctx = n.ctx, C = M.couleurs, e = (d.etapes || []).slice(0, 8), nb = e.length;
      if (!nb) return;
      var x0 = 8, x1 = n.W - 8, y = n.H / 2;
      ctx.strokeStyle = 'rgba(' + C.BLEU + ',.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      e.forEach(function (s, i) {
        var x = x0 + (x1 - x0) * (nb === 1 ? 0.5 : i / (nb - 1)), coul = s.etat === 'encours' ? C.ORANGE : C.BLEU;
        if (s.etat === 'afaire') { ctx.strokeStyle = 'rgba(' + C.BLEU + ',.7)'; ctx.strokeRect(x - 3.5, y - 3.5, 7, 7); }
        else { ctx.fillStyle = 'rgba(' + coul + ',1)'; ctx.fillRect(x - 3.5, y - 3.5, 7, 7); }
      });
      if (d.maintenant != null) {
        var xm = x0 + (x1 - x0) * Math.max(0, Math.min(1, d.maintenant / Math.max(1, nb - 1)));
        ctx.strokeStyle = 'rgba(' + C.ORANGE + ',.95)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(xm, 6); ctx.lineTo(xm, n.H - 6); ctx.stroke();
      }
    },

    scene: function (conteneur, d) {
      var M = J.modeleCommun, C = M.couleurs, et = d.etapes || [], nb = et.length, ecran = [];
      var pas = 20, n = Math.max(1, (nb - 1) * pas + 1), depart = d.maintenant == null ? 0 : Math.round(d.maintenant * pas);
      function p3(f) { var t = nb <= 1 ? 0.5 : f / (nb - 1); return [-1.6 + 3.2 * t, Math.sin(t * Math.PI) * 0.15, -0.6 + 1.2 * t]; }
      return M.scene(conteneur, {
        titre: 'Frise d’étapes', interactions: this.interactions, lacet: -0.25, tangage: 0.35, echelle: 0.3,
        temps: { n: n, depart: Math.min(n - 1, depart), etiquette: function (i) { var k = Math.round(i / pas); return 'Vers « ' + (et[Math.min(nb - 1, k)] || {}).nom + ' »'; } },
        dessiner: function (ctx, W, H, e, S) {
          M.sol(ctx, S, -0.5, 1.8, 6, 0.06);
          ctx.strokeStyle = 'rgba(' + C.BLEU + ',.45)'; ctx.lineWidth = 1.5; ctx.beginPath();
          for (var k = 0; k <= 60; k++) { var p = p3(k / 60 * (nb - 1)), q = S.proj(p[0], p[1], p[2]); if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
          ctx.stroke();
          ecran = et.map(function (s, i) {
            var p = p3(i), q = S.proj(p[0], p[1], p[2]), b = S.proj(p[0], -0.5, p[2]), choisi = e.choisi === i;
            var coul = s.etat === 'encours' || choisi ? C.ORANGE : C.BLEU, t = 7 + 3 * (q[2] + 1) / 2;
            ctx.strokeStyle = 'rgba(' + coul + ',.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
            if (s.etat === 'afaire' && !choisi) { ctx.strokeStyle = 'rgba(' + coul + ',.9)'; ctx.strokeRect(q[0] - t / 2, q[1] - t / 2, t, t); }
            else { ctx.fillStyle = 'rgba(' + coul + ',1)'; ctx.fillRect(q[0] - t / 2, q[1] - t / 2, t, t); }
            M.texte(ctx, s.nom.toUpperCase(), q[0], q[1] - 16, { aligne: 'center', couleur: 'rgba(' + (choisi ? C.ORANGE : C.BLANC) + ',.95)' });
            if (s.quand) M.texte(ctx, s.quand, q[0], q[1] + 24, { aligne: 'center' });
            return q;
          });
          // repère « maintenant » (déplacé par le curseur de temps)
          var pm = p3(e.t / pas), qm = S.proj(pm[0], pm[1] + 0.35, pm[2]), qb = S.proj(pm[0], -0.5, pm[2]);
          ctx.strokeStyle = 'rgba(' + C.ORANGE + ',.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(qm[0], qm[1]); ctx.lineTo(qb[0], qb[1]); ctx.stroke();
          M.texte(ctx, e.t === Math.min(n - 1, depart) ? 'MAINTENANT' : 'REPÈRE', qm[0], qm[1] - 8, { aligne: 'center', couleur: 'rgba(' + C.ORANGE + ',1)' });
        },
        toucher: function (x, y, e) {
          var i = M.plusProche(ecran, x, y, 22);
          e.choisi = i;
          if (i < 0) return null;
          var s = et[i];
          return { titre: s.nom, lignes: [s.quand ? 'Quand : ' + s.quand : '', { fait: 'Faite.', encours: 'En cours.', afaire: 'À venir.' }[s.etat] || ''].filter(Boolean) };
        }
      });
    }
  });
})();
