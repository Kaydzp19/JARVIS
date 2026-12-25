/* =====================================================================
   WIDGET « Journal » : ce que JARVIS a fait, lu dans le vrai journal de l'application.
   Il ne contient ni texte, ni nom de fichier, ni adresse.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, lignes = [], filtre = 'tout', lu = 0, ecart = 0, vise = null;
  var FILTRES = [['tout', 'Tout'], ['action', 'Actions'], ['ia', 'IA'], ['note', 'Interface']];
  var ETATS = { fait: 'fait', refuse: 'refusé par toi', en_attente: 'à valider', interdit: 'interdit', echec: 'raté', arrete: 'arrêté' };
  function texte(e) {
    switch (e.genre) {
      case 'demarrage': return ['JARVIS', 'Ouverture'];
      case 'stop': return ['STOP', 'Tout arrêté'];
      case 'reprise': return ['STOP', 'Reprise'];
      case 'action': return ['Action', J.api.majuscule(e.nom) + (e.extension ? ' (.' + e.extension + ')' : '') + ' : ' + ETATS[e.etat] + (e.verrou ? ', avec verrou' : '') + (e.origine && e.origine.agent ? ', ' + e.origine.agent : '')];
      case 'annulation': return ['Action', 'Annulation : ' + ETATS[e.etat]];
      case 'ia': return ['IA', e.modele + ' : ' + (e.reussi ? 'répondu' : 'raté') + ' en ' + J.api.nombre(e.ms / 1000, 1) + ' s, ' + e.raison];
      case 'reglage': return ['Réglage', e.nom];
      default: return ['Interface', J.api.majuscule(e.quoi || '')];
    }
  }
  /* Relu au plus une fois par seconde, quand on le regarde */
  function lire() {
    if (Date.now() - lu < 1000) return;
    lu = Date.now();
    Pont.appeler('journal', { max: 5000 }).then(function (l) {
      var change = JSON.stringify(l[0]) !== JSON.stringify(lignes[0]) || l.length !== lignes.length;
      lignes = l; if (change) J.rafraichir();
    }, function () {});
  }
  document.addEventListener('DOMContentLoaded', lire);
  function duJour(api) { var a = api.auj(); return lignes.filter(function (e) { return api.jourDe(e.t) === a; }); }

  function groupe(e) { return e.genre === 'annulation' || e.genre === 'stop' || e.genre === 'reprise' ? 'action' : e.genre === 'reglage' || e.genre === 'demarrage' ? 'note' : e.genre; }
  /* La journée en frise : une rangée par genre, un trait par ligne du journal. Clic = la ligne. */
  function frise(api, l) {
    var rangs = FILTRES.slice(1).filter(function (f) { return filtre === 'tout' || filtre === f[0]; }), G = 110, W = 780, H = rangs.length * 34 + 30, s = '';
    function x(t) { var d = new Date(t); return G + (d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600) / 24 * (W - G - 10); }
    for (var i = 0; i <= 24; i += 3) { var g = G + i / 24 * (W - G - 10); s += '<line x1="' + g + '" x2="' + g + '" y1="4" y2="' + (H - 26) + '" stroke="' + TEINTE.hex.bleu + '" stroke-opacity=".16"/><text x="' + g + '" y="' + (H - 6) + '" text-anchor="middle" font-size="16" fill="#8FA9C2" font-family="JetBrains Mono, monospace">' + i + 'h</text>'; }
    rangs.forEach(function (f, k) { s += '<text x="0" y="' + (k * 34 + 27) + '" font-size="16" fill="#8FA9C2" font-family="Rajdhani, sans-serif">' + f[1] + '</text>'; });
    l.slice().reverse().forEach(function (y) {
      var k = rangs.findIndex(function (f) { return f[0] === y[1]; }), rate = y[0].genre === 'stop' || y[0].etat === 'echec' || y[0].reussi === false;
      s += '<rect data-t="' + (+y[0].t || api.echapper(y[0].t)) + '" x="' + (x(y[0].t) - 1.5).toFixed(1) + '" y="' + (k * 34 + 8) + '" width="' + (vise === y[0].t ? 6 : 3) + '" height="26" fill="' + (vise === y[0].t ? TEINTE.hex.orange : rate ? TEINTE.hex.jaune : TEINTE.hex.bleu) + '" fill-opacity=".8"/>';
    });
    var el = api.svg('<svg class="journal-frise" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Frise de la journée">' + s + '</svg>');
    el.addEventListener('click', function (e) {
      var r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W, rang = Math.floor((e.clientY - r.top) / r.height * H / 34), mieux = null, d = 14;
      l.forEach(function (y) { if (rangs[rang] && rangs[rang][0] === y[1] && Math.abs(x(y[0].t) - px) < d) { d = Math.abs(x(y[0].t) - px); mieux = y[0].t; } });
      vise = mieux; J.rafraichir();
      var c = document.querySelector('.journal-ligne.vise'); if (c) c.scrollIntoView({ block: 'nearest' });
    });
    return el;
  }

  JARVIS.widget({
    id: 'journal', titre: 'Journal', aide: 'Ce que JARVIS a fait.',
    info: function () { return 'aujourd’hui'; },
    carte: function (api) {
      lire();
      var l = duJour(api); if (!l.length) return { vide: { texte: 'Rien aujourd’hui.' } };
      return { valeur: l.length, unite: l.length > 1 ? 'lignes' : 'ligne', ligne: api.heure(l[0].t) + ' ' + texte(l[0])[1],
        visuel: api.mini('frise', { maintenant: Math.min(6, l.length) - 1, etapes: l.slice(0, 6).reverse().map(function (e) { return { nom: e.genre, quand: api.heure(e.t), etat: 'fait' }; }) }, { cle: 'carte-journal' }) };
    },
    page: function (el, api) {
      lire();
      var h = api.h, liste = h('div', {}), n = 0, a = api.auj(-ecart), dujour = [];
      lignes.forEach(function (e) {
        if (api.jourDe(e.t) !== a) return;
        var g = groupe(e); if (filtre !== 'tout' && g !== filtre) return;
        dujour.push([e, g]);
      });
      dujour.slice(0, 400).forEach(function (x) {
        n++;
        var t = texte(x[0]);
        liste.appendChild(h('div', { class: 'journal-ligne' + (vise === x[0].t ? ' vise' : ''), 'data-t': x[0].t }, h('span', { class: 'jh', text: api.heure(x[0].t) }), h('span', {}, h('span', { class: 'jm', text: t[0] }), h('div', { class: 'jx', text: t[1] }))));
      });
      if (!n) liste.appendChild(h('p', { class: 'phrase', text: 'Rien ce jour-là.' }));
      function aller(k) { ecart = Math.max(0, ecart + k); vise = null; J.rafraichir(); }
      var tete = h('div', { class: 'choix' }, h('button', { class: 'btn petit', type: 'button', text: 'Jour d’avant', onclick: function () { aller(1); } }), h('button', { class: 'btn petit', type: 'button', disabled: !ecart, text: 'Jour d’après', onclick: function () { aller(-1); } }), ecart ? h('button', { class: 'btn petit discret', type: 'button', text: 'Aujourd’hui', onclick: function () { aller(-ecart); } }) : null);
      var vals = [], noms = [];
      for (var i = 6; i >= 0; i--) {
        var k = api.auj(-i);
        vals.push(lignes.filter(function (e) { return api.jourDe(e.t) === k; }).length);
        noms.push(new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(api.versJour(k)).replace('.', ''));
      }
      api.page(el, {
        scene: h('div', { class: 'pile' }, api.panneau(api.majuscule(api.jourMoyen(a)), api.pluriel(dujour.length, 'ligne', 'lignes'), tete, frise(api, dujour)), api.panneau('Dans l’ordre', dujour.length > n ? 'les ' + n + ' dernières' : null, liste)),
        cote: [api.panneau('Filtrer', null, h('div', { class: 'choix' }, FILTRES.map(function (f) { return h('button', { class: 'btn' + (f[0] === filtre ? ' actif' : ''), type: 'button', text: f[1], onclick: function () { filtre = f[0]; J.rafraichir(); } }); }))),
          api.panneau('7 derniers jours', 'lignes', api.barres(vals, noms, { attention: [6] })),
          h('p', { class: 'texte-aide', text: 'Le journal ne garde aucun contenu : ni texte, ni nom de fichier, ni adresse.' })]
      });
    }
  });
})();
