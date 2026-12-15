/* =====================================================================
   WIDGET « X » : tes posts, par thème, et tes signets
   ---------------------------------------------------------------------
   Les vrais posts arriveront avec la synchro du PC. En mode données
   d'exemple, 340 posts inventés sur 6 thèmes montrent le rendu.
   Écrire un post ici crée une note dans la branche « X » de la mémoire
   (un brouillon : rien n'est publié).
   Données : api.d.x = { posts: [{ id, jour, theme, texte, vues, likes, reponses }], signets: [ids] }
   V4 bis : tendances (30 jours contre les 30 d'avant, calculées par le code),
   nuage de thèmes interactif (canvas 2D, 400 points au plus), état de la session,
   « Simuler une capture » (12 posts fictifs), analyse calculée + exemple d'IA
   étiqueté fictif ; les brouillons passent par « À valider » (rien n'est publié).
   ===================================================================== */
(function () {
  'use strict';
  function parTheme(posts) {
    var t = {};
    posts.forEach(function (p) { var x = t[p.theme] || (t[p.theme] = { theme: p.theme, n: 0, vues: 0, likes: 0 }); x.n++; x.vues += p.vues; x.likes += p.likes; });
    return Object.keys(t).map(function (k) { var x = t[k]; x.moy = Math.round(x.vues / x.n); return x; }).sort(function (a, b) { return b.moy - a.moy; });
  }

  JARVIS.xOutils = { parTheme: parTheme };

  JARVIS.widget({
    id: 'x',
    titre: 'X',
    aide: 'Tes posts, thèmes et signets.',

    info: function (api) { return api.pluriel(api.d.x.signets.length, 'signet', 'signets'); },

    carte: function (api) {
      var p = api.d.x.posts;
      if (!p.length) return { vide: { texte: 'Aucun post. Synchro avec le PC.', action: 'Écrire' } };
      var t = parTheme(p)[0];
      return { valeur: p.length, unite: 'posts', ligne: 'Meilleur thème : ' + t.theme + ' · ' + api.nombre(t.moy, 0) + ' vues',
        visuel: api.mini('grappes', { grappes: parTheme(p).slice(0, 6).map(function (x, i) { return { nom: x.theme, fort: i === 0, noeuds: new Array(Math.min(6, Math.max(1, Math.round(x.n / 12)))).fill({ nom: x.theme }) }; }) }, { cle: 'carte-x' }) };
    },

    page: function (el, api) {
      el.classList.add('v4bis');
      // V4 bis : le code de la page arrive à la première ouverture (moins de poids au démarrage)
      if (JARVIS.pagesModules && JARVIS.pagesModules.x) { JARVIS.pagesModules.x(el, api); return; }
      JARVIS.chargerFichier('widgets/x-page.js').then(function () { if (el.isConnected && JARVIS.pagesModules.x) JARVIS.pagesModules.x(el, api); });
    }
  });
})();
