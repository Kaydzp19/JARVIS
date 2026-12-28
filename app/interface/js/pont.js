/* =====================================================================
   JARVIS · Le pont entre la page et l'application Windows
   ---------------------------------------------------------------------
   La page ne touche à rien toute seule : elle demande, l'application décide
   (liste des demandes possibles : app/src/commandes.rs).
   ===================================================================== */
(function () {
  'use strict';
  var T = window.__TAURI__, initial = window.__JARVIS__ || {};
  var cachee = !!initial.cache;

  /* Fenêtre réduite ou rangée : la page se croit cachée, donc plus aucune animation */
  try { Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return cachee; } }); } catch (e) { console.error(e); }
  function visible(oui) {
    if (cachee === !oui) return;
    cachee = !oui;
    document.dispatchEvent(new Event('visibilitychange'));
  }

  window.Pont = {
    dansLApplication: !!T,
    donnees: initial.donnees || null,
    /* `entetes` : seulement quand `args` est un paquet d'octets (une image collée) */
    appeler: function (nom, args, entetes) {
      return T ? T.core.invoke(nom, args || {}, entetes ? { headers: entetes } : undefined) : Promise.reject('Ouvre JARVIS avec son application Windows.');
    },
    /* Pareil, avec des nouvelles pendant le travail : suivi(message) */
    suivre: function (nom, args, suivi) {
      if (!T) return this.appeler(nom);
      var c = new T.core.Channel(); c.onmessage = suivi;
      var a = {}; Object.keys(args || {}).forEach(function (k) { a[k] = args[k]; }); a.canal = c;
      return T.core.invoke(nom, a);
    },
    ecouter: function (nom, fn) { if (T) T.event.listen(nom, function (e) { fn(e.payload); }); },
    pret: function () { this.appeler('pret').then(function (ms) { window.Pont.ouvertureMs = ms; }, function () {}); }
  };
  window.Pont.ecouter('visible', visible);
})();
