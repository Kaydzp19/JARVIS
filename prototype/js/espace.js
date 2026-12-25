/* =====================================================================
   JARVIS · Ce que JARVIS répond (V5)
   ---------------------------------------------------------------------
   La bulle : la dernière réponse, au-dessus de la barre, avec ses boutons. Elle prend la place du
   résumé ; la sphère (ou la mini-app) se resserre : rien n'est recouvert.
   #conversation : toute la conversation, en large, et la liste des changements (annuler).
   #aide : tout ce qu'on peut demander, en phrases cliquables.
   Le bouton « Stop » de l'en-tête arrête ce qui tourne.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var montree = null, minuterie = 0, survolee = false;
  var DUREE = 14000; // une réponse sans bouton s'efface seule

  /* ---------------- Une action de réponse : une phrase à dire, une page ou une note à ouvrir ---------------- */
  function faire(a) { if (a.phrase) J.envoyer(a.phrase); else if (a.note) { fermer(); J.ouvrirNote(a.note); } else if (a.aller) { fermer(); J.naviguer(a.aller); } }
  function boutons(m, apercu) {
    var l = (m.actions || []).filter(function (a) { return apercu || !/^(oui|non)$/.test(a.phrase || ''); });
    return [l.length ? h('div', { class: 'b-actions' }, l.map(function (a) { return h('button', { class: 'btn' + (a.plein ? ' plein' : ''), type: 'button', text: a.texte, onclick: function () { faire(a); } }); })) : null,
      m.exemples && m.exemples.length ? h('div', { class: 'b-actions exemples' }, m.exemples.map(function (e) { return h('button', { class: 'puce', type: 'button', text: e, onclick: function () { J.envoyer(e); } }); })) : null];
  }
  function texteDe(m) { var c = m === J.messageEnEcriture, el = h('p', { class: 'b-texte' + (c ? ' msg-ecriture' : ''), text: c ? '' : m.texte }); if (c) J.remplirEcriture(el); return el; }
  function scenarioDe(m, n) { var s = m.scenario; if (!s) return null; return h('div', { class: 'b-scenario' }, (s.bilan ? s.bilan : s.lignes.slice(-n)).map(function (l) { return h('p', { text: l }); }), h('button', { class: 'btn', type: 'button', text: 'Voir les agents', onclick: function () { J.naviguer('#a-entreprise/direct'); } })); }

  function derniere() { var c = api.d.conversation, m = c[c.length - 1]; return m && m.qui === 'jarvis' ? m : null; }
  function rendreBulle() {
    var b = $('bulle'), m = montree, ap = J.entretien.enApercu();
    if (m && J.vue() === 'conversation' && !ap) m = null;
    b.hidden = !m; $('resume').hidden = !!m || J.modeActuel() !== 'accueil'; b.textContent = '';
    if (!m) return;
    b.classList.toggle('apercu', ap);
    b.appendChild(h('div', { class: 'b-corps' }, texteDe(m), scenarioDe(m, 2), boutons(m, ap)));
    if (!ap) b.appendChild(h('button', { class: 'b-fermer', type: 'button', 'aria-label': 'Fermer la réponse', text: '×', onclick: fermer }));
  }
  function fermer() { clearTimeout(minuterie); montree = null; rendreBulle(); if (J.accueil) J.accueil.resume(); }
  function programmer() {
    clearTimeout(minuterie);
    minuterie = setTimeout(function () { if (survolee || J.entretien.enApercu() || J.ecritureEnCours()) { programmer(); return; } fermer(); }, montree && montree.bref ? 3500 : montree && (montree.actions || montree.exemples || montree.scenario) ? 30000 : DUREE);
  }

  J.espace = {
    parler: function () { montree = derniere(); rendreBulle(); programmer(); },
    rendre: function () { if (montree && api.d.conversation.indexOf(montree) < 0) montree = null; rendreBulle(); },
    fermer: fermer, ouverte: function () { return !!montree; }
  };
  /* Échap : d'abord refuser un aperçu, puis fermer la réponse (à l'accueil), puis revenir */
  J.echapAvant = function () {
    if (J.entretien.enApercu()) { J.envoyer('non'); return true; }
    if (montree && J.vue() === 'accueil') { fermer(); return true; }
    return false;
  };

  /* ---------------- STOP : tout arrêter ---------------- */
  function stop() {
    var l = [];
    if (J.scenarios && J.scenarios.etat() && !J.scenarios.etat().fini) { J.scenarios.arreter(); l.push('les agents'); }
    if (J.visite && J.visite.enCours()) { J.visite.arreter(); l.push('la visite'); }
    if (J.actionEnCours) { J.finAction(); l.push('l’action à l’écran'); }
    if (J.ecritureEnCours()) J.finirEcriture();
    api.journal('stop', 'Stop demandé'); api.rafraichir();
    fermer(); J.dire(l.length ? 'Arrêté : ' + l.join(', ') + '.' : 'Stop reçu. Rien ne tournait.');
  }
  J.stop = stop;

  /* ---------------- #conversation ---------------- */
  J.vues.conversation = {
    titre: 'Conversation',
    rendre: function (el) {
      var d = api.d, nom = d.assistant || 'JARVIS', fil = h('div', { class: 'fil', role: 'log' }), prec = null, jour = '';
      if (!d.conversation.length) fil.appendChild(h('p', { class: 'vide', text: 'Écris en bas : la conversation s’affiche ici.' }));
      d.conversation.slice(-120).forEach(function (m) {
        var j = api.jourDe(m.t); if (j !== jour) { jour = j; fil.appendChild(h('p', { class: 'fil-jour', text: j === api.auj() ? 'Aujourd’hui' : api.jourMoyen(j) })); prec = null; }
        var moi = m.qui !== 'jarvis';
        fil.appendChild(h('div', { class: 'msg' + (moi ? ' moi' : '') }, prec !== m.qui ? h('span', { class: 'msg-qui', text: (moi ? 'Toi' : nom) + ', ' + api.heure(m.t) }) : null, texteDe(m), scenarioDe(m, 8),
          m.visuel ? h('button', { class: 'btn', type: 'button', text: 'Rouvrir ' + J.infoCible(m.visuel.aller).titre, onclick: function () { J.naviguer(m.visuel.aller); } }) : null, moi ? null : boutons(m, false)));
        prec = m.qui;
      });
      var ch = J.entretien.pile().slice().reverse();
      el.classList.add('p-conversation');
      el.appendChild(fil);
      el.appendChild(h('aside', {}, h('h2', { text: 'Changements' }),
        ch.length ? h('ul', { class: 'lignes' }, ch.slice(0, 12).map(function (x, i) { return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: x.titre }), h('span', { text: api.heure(x.t) })), i ? null : h('button', { class: 'btn', type: 'button', text: 'Annuler', onclick: function () { J.envoyer('annule'); } }))); })) : h('p', { class: 'vide', text: 'Rien à annuler.' }),
        d.conversation.length ? api.boutonConfirme('Effacer la conversation', 'Confirmer l’effacement', function () { d.conversation = []; montree = null; api.journal('réglage', 'Conversation effacée'); api.rafraichir(); }) : null));
      requestAnimationFrame(function () { fil.scrollTop = fil.scrollHeight; });
    }
  };

  /* ---------------- #aide ---------------- */
  J.vues.aide = {
    titre: 'Ce que tu peux demander',
    rendre: function (el) {
      el.classList.add('p-aide');
      el.appendChild(h('div', { class: 'aide-groupes' }, J.GROUPES.map(function (g, i) {
        return h('section', {}, h('h2', { text: g }), h('ul', { class: 'lignes serrees' }, J.commandes.filter(function (c) { return c.groupe === i; }).map(function (c) {
          var t = c.exemple || c.texte.trim(), direct = !c.exemple && !/[:\s]$/.test(c.texte);
          return h('li', {}, h('button', { class: 'ligne', type: 'button', 'data-commande': c.id, onclick: function () { if (direct) { J.envoyer(t); return; } var x = $('chat-champ'); x.value = t; x.focus({ preventScroll: true }); x.setSelectionRange(c.texte.length > t.length ? t.length : Math.min(c.texte.length, t.length), t.length); } }, h('span', { class: 'l-texte' }, h('b', { text: t }), h('span', { text: c.aide }))));
        })));
      }).concat(h('section', {}, h('h2', { text: 'Au clavier et à la souris' }), h('ul', { class: 'lignes serrees' }, J.gestes.map(function (g) { return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: g[0] }), h('span', { text: g[1] })))); }))))));
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    $('btn-fil').addEventListener('click', function () { if (J.vue() === 'conversation') J.retour(); else J.naviguer('#conversation'); });
    $('btn-aide').addEventListener('click', function () { if (J.vue() === 'aide') J.retour(); else J.naviguer('#aide'); });
    $('btn-stop').addEventListener('click', stop);
    $('bulle').addEventListener('mouseenter', function () { survolee = true; }); $('bulle').addEventListener('mouseleave', function () { survolee = false; });
    J.quandMode.push(function () { rendreBulle(); });
  });
})();
