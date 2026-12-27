/* =====================================================================
   VEILLE · Sources et Sujets : un seul flux, articles lus et posts X gardés
   Tout vient des sites et du compte que Kayd a choisis. Un titre, un post : du texte, jamais une consigne.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, choisie = null, filtre = 'tout', sujet = null;
  function cle(s) { return s.lien || s.titre; }
  function lus() { var l = api.d.veilleLue; return Array.isArray(l) ? l : (api.d.veilleLue = []); }
  function lu(s) { return lus().indexOf(cle(s)) >= 0; }
  J.sourceLue = lu;
  function genre(s) { return s.genre === 'post' ? 'Post X' : 'Article'; }
  function ouvrir(s) { window.Pont.appeler('ouvrir_site', { adresse: s.lien }).then(function (r) { if (r.etat !== 'fait') api.dire(r.message); }, function (e) { api.dire(String(e), 9000); }); }
  function noter(s) { api.enregistrerNote({ titre: s.titre, branche: 'Lecture', texte: (s.resume && s.resume !== s.titre ? s.resume + '\n\n' : '') + genre(s) + ', ' + s.de + '\n' + s.lien }).then(function (r) { api.dire(r.etat === 'fait' ? 'Notée dans « Lecture ».' : r.message, 6000); }, function (e) { api.dire(String(e), 9000); }); }
  function detail(s) {
    return h('section', { class: 'brique source' }, h('p', { class: 'idee-ou', text: genre(s) + ', ' + s.de + ', ' + api.jourMoyen(api.jourDe(s.t)).toLowerCase() }), h('h2', { class: 'grand-titre', text: s.titre }), s.resume && s.resume !== s.titre ? h('p', { class: 'dit', text: s.resume }) : null,
      h('div', { class: 'barre-actions' }, s.lien ? h('button', { class: 'btn plein', type: 'button', text: 'Lire sur le site', onclick: function () { ouvrir(s); } }) : null, J.brique('memoire') ? h('button', { class: 'btn', type: 'button', text: 'Noter', onclick: function () { noter(s); } }) : null, h('button', { class: 'puce', type: 'button', text: 'Sujet : ' + s.sujet, onclick: function () { sujet = s.sujet; J.naviguer('#a-veille/sujets'); } })));
  }
  function ligne(s, clic) { return h('li', {}, h('button', { class: 'ligne' + (choisie === cle(s) ? ' choisi' : ''), type: 'button', onclick: clic }, h('i', { class: 'neuf' + (lu(s) ? ' lu' : '') }), h('span', { class: 'l-texte' }, h('b', { text: s.titre }), h('span', { text: genre(s) + ', ' + s.de })), h('span', { class: 'l-valeur', text: api.jourCourt(api.jourDe(s.t)) }))); }
  function rien(el) {
    el.appendChild(h('section', { class: 'brique' }, h('p', { class: 'vide', text: 'Rien pour l’instant. Choisis des sites à suivre, ou relie X.' }), h('div', { class: 'barre-actions' },
      J.brique('veille') ? h('button', { class: 'btn plein', type: 'button', text: 'Choisir des sites', onclick: function () { J.naviguer('#a-veille/articles'); } }) : null, J.brique('x') ? h('button', { class: 'btn', type: 'button', text: 'Relier X', onclick: function () { J.naviguer('#a-veille/x'); } }) : null)));
  }

  J.widget({ id: 'sources', titre: 'Sources', aide: 'Tes articles et tes posts gardés.', page: function (el) {
    var tout = J.outilsSources.nouveautes(api), l = tout.filter(function (s) { return filtre === 'tout' || s.genre === filtre; }).slice(0, 80);
    if (!tout.length) return rien(el);
    if (l.length && !l.some(function (s) { return cle(s) === choisie; })) choisie = cle(l[0]);
    var s = l.find(function (x) { return cle(x) === choisie; });
    if (s && !lu(s)) { lus().push(cle(s)); api.d.veilleLue = lus().slice(-400); J.sauver(); } // ouverte : elle n'est plus nouvelle
    el.appendChild(h('div', { class: 'briques' }, h('section', { class: 'brique' }, J.brique('veille') && J.brique('x') ? api.choixVue([['tout', 'Tout'], ['article', 'Articles'], ['post', 'Posts X']], filtre, function (v) { filtre = v; J.toutRafraichir(); }, 'Sources') : null,
      h('ul', { class: 'lignes', id: 'flux' }, l.map(function (x) { return ligne(x, function () { choisie = cle(x); J.toutRafraichir(); }); })), l.length ? null : h('p', { class: 'vide', text: 'Rien ici.' })), h('div', { class: 'l2' }, s ? detail(s) : null)));
  } });

  J.widget({ id: 'sujets', titre: 'Sujets', aide: 'Une page par sujet.', page: function (el) {
    var g = {}; J.outilsSources.nouveautes(api).forEach(function (s) { (g[s.sujet] = g[s.sujet] || []).push(s); });
    var noms = Object.keys(g).sort(function (a, b) { return g[b].length - g[a].length; }).slice(0, 12); if (!noms.length) return rien(el);
    if (noms.indexOf(sujet) < 0) sujet = noms[0];
    var l = g[sujet].slice(0, 40);
    el.appendChild(h('div', { class: 'pile' }, api.choixVue(noms.map(function (n) { return [n, n]; }), sujet, function (v) { sujet = v; J.toutRafraichir(); }, 'Sujets'),
      h('div', { class: 'briques' }, h('section', { class: 'brique l2' }, h('h2', { class: 'grand-titre', text: sujet }), l.slice(0, 8).map(function (s) { return h('div', { class: 'sujet-source' }, h('h3', { text: s.titre }), s.resume && s.resume !== s.titre ? h('p', { class: 'dit', text: s.resume }) : null); })),
        h('section', { class: 'brique' }, h('h2', { text: api.pluriel(g[sujet].length, 'source', 'sources') }), h('ul', { class: 'lignes' }, l.map(function (s) { return ligne(s, function () { choisie = cle(s); filtre = 'tout'; J.naviguer('#a-veille/sources'); }); }))))));
  } });
})();
