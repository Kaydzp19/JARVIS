/* =====================================================================
   JARVIS · Ce que le moteur annonce de lui-même
   ---------------------------------------------------------------------
   Une routine qui parle, un suivi arrivé à sa date, la dictée : un mot discret, jamais une fenêtre.
   Les autres événements (automates, connexions, briques, youtube…) relisent seulement leur page :
   voir js/moteur.js et widgets/coque-outils.js.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, Pont = window.Pont;

  /* Une ligne de JARVIS dans la conversation, sans question. L'IA ne la relit pas. */
  function ecrire(texte, plus) {
    J.api.d.conversation.push(Object.assign({ qui: 'jarvis', t: Date.now(), texte: texte, commande: true, prive: true }, plus));
    J.sauver(); J.dialogue.rendreFil(); J.redessinerDoux();
  }
  Pont.ecouter('dire', function (t) { t = String(t || '').trim(); if (!t) return; ecrire(t); J.dire(api.couper(t, 140), 9000); });
  Pont.ecouter('suivis', function (x) {
    var l = x && x.echeances || []; if (!l.length) return;
    ecrire(l.map(function (e) { return e.texte; }).join('\n'), { actions: [{ texte: 'Ouvrir Suivis', aller: '#a-suivis' }] });
    J.dire(l.length > 1 ? api.pluriel(l.length, 'suivi arrive à sa date', 'suivis arrivent à leur date') + '.' : l[0].texte, 9000);
  });

  /* La dictée : l'état pendant qu'on parle ; un texte qui n'a pas pu s'écrire ailleurs se copie d'ici */
  Pont.ecouter('dictee', function (x) {
    if (x.etat === 'ecoute') { J.etat('ecoute', 60000); J.dire('J’écoute…', 60000); }
    else if (x.etat === 'ecrit') { J.etat('recherche', 60000); J.dire('J’écris…', 60000); }
    else { J.etat('veille', 10); J.dire(x.message || 'Dictée finie.', x.message ? 9000 : 1500); if (x.texte) ecrire((x.message ? x.message + '\n' : '') + '« ' + x.texte + ' »', { actions: [{ texte: 'Copier', copie: x.texte }] }); }
  });
  /* Dicté pendant que JARVIS est devant : le texte s'ajoute au champ, sans partir tout seul */
  window.addEventListener('jarvis-dictee', function (e) {
    var t = typeof e.detail === 'string' ? e.detail.trim() : ''; if (!t) return;
    var c = document.getElementById('chat-champ'), avant = c.value.replace(/\s+$/, '');
    J.parler((avant ? avant + ' ' : '') + t); c.dispatchEvent(new Event('input'));
  });
})();
