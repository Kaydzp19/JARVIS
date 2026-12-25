/* =====================================================================
   VEILLE · Sources et Sujets (V5) : un seul flux, posts X et vidéos YouTube enregistrés
   Chaque source : un résumé, ses idées clés (avec la minute pour une vidéo), les projets liés.
   Les sources se regroupent en pages par sujet. Tout est inventé ; aucun appel réseau.
   Données : d.sources = [{ id, t, type: 'x' | 'video', titre, auteur, sujet, resume, idees: [{ texte, min }], projets, minutes, lu }]
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, choisie = null, filtre = 'tout', sujet = null;
  function genre(s) { return s.type === 'video' ? 'YouTube, ' + s.minutes + ' min' : 'X'; }
  function tri() { return api.d.sources.slice().sort(function (a, b) { return b.t - a.t; }); }
  function versNote(s, i) {
    var p = api.d.projets.find(function (x) { return s.projets.indexOf(x.id) >= 0; }), t = i.texte + '\n' + s.titre + ', ' + s.auteur + (i.min ? ', à ' + i.min + ' min' : '') + '.';
    if (p) J.noteDansBranche(p.branche, t); else { api.creerNote({ branche: 'Lecture', texte: t }); api.rafraichir(); }
    i.note = true; J.rafraichir(); api.dire('Notée dans « ' + (p ? p.nom : 'Lecture') + ' ».');
  }
  function analyse(s) {
    return h('section', { class: 'brique source', 'data-source': s.id }, h('p', { class: 'idee-ou', text: genre(s) + ', ' + s.auteur }), h('h2', { class: 'grand-titre', text: s.titre }), h('p', { class: 'dit', text: s.resume }),
      h('h3', { text: 'Idées clés' }), h('ul', { class: 'lignes' }, s.idees.map(function (i) { return h('li', {}, h('div', { class: 'ligne' }, s.type === 'video' ? h('span', { class: 'minute', text: i.min + ' min' }) : null, h('span', { class: 'l-texte' }, h('b', { text: i.texte })), i.note ? h('span', { class: 'l-valeur', text: 'notée' }) : h('button', { class: 'btn petit', type: 'button', text: 'Noter', onclick: function () { versNote(s, i); } }))); })),
      h('div', { class: 'barre-actions' }, h('button', { class: 'puce', type: 'button', text: 'Sujet : ' + s.sujet, onclick: function () { sujet = s.sujet; J.naviguer('#a-veille/sujets'); } }), s.projets.map(function (id) { var p = api.d.projets.find(function (x) { return x.id === id; }); return p ? h('button', { class: 'puce', type: 'button', text: 'Projet : ' + p.nom, onclick: function () { J.naviguer('#a-' + id); } }) : null; })));
  }
  function ligne(s, clic) { return h('li', {}, h('button', { class: 'ligne' + (choisie === s.id ? ' choisi' : ''), type: 'button', 'data-ouvre': s.id, onclick: clic }, h('i', { class: 'neuf' + (s.lu ? ' lu' : '') }), h('span', { class: 'l-texte' }, h('b', { text: s.titre }), h('span', { text: genre(s) + ', ' + s.auteur })), h('span', { class: 'l-valeur', text: api.jourCourt(api.jourDe(s.t)) }))); }

  J.widget({ id: 'sources', titre: 'Sources', aide: 'Tes posts X et tes vidéos, analysés.', page: function (el) {
    var l = tri().filter(function (s) { return filtre === 'tout' || s.type === filtre; });
    if (!l.length) { el.appendChild(h('p', { class: 'vide', text: 'Aucune source enregistrée.' })); return; }
    if (!l.some(function (s) { return s.id === choisie; })) choisie = l[0].id;
    var s = l.find(function (x) { return x.id === choisie; });
    if (!s.lu) { s.lu = true; J.sauver(); } // ouverte : elle n'est plus nouvelle
    el.appendChild(h('div', { class: 'briques' }, h('section', { class: 'brique' }, api.choixVue([['tout', 'Tout'], ['video', 'YouTube'], ['x', 'X']], filtre, function (v) { filtre = v; J.rafraichir(); }, 'Sources'), h('ul', { class: 'lignes', id: 'flux' }, l.map(function (x) { return ligne(x, function () { choisie = x.id; J.rafraichir(); }); }))), h('div', { class: 'l2' }, analyse(s))));
  } });

  J.widget({ id: 'sujets', titre: 'Sujets', aide: 'Une page par sujet.', page: function (el) {
    var g = {}; tri().forEach(function (s) { (g[s.sujet] = g[s.sujet] || []).push(s); });
    var noms = Object.keys(g).sort(function (a, b) { return g[b].length - g[a].length; }); if (!noms.length) { el.appendChild(h('p', { class: 'vide', text: 'Aucun sujet.' })); return; }
    if (noms.indexOf(sujet) < 0) sujet = noms[0];
    el.appendChild(h('div', { class: 'pile' }, api.choixVue(noms.map(function (n) { return [n, n]; }), sujet, function (v) { sujet = v; J.rafraichir(); }, 'Sujets'),
      h('div', { class: 'briques' }, h('section', { class: 'brique l2' }, h('h2', { class: 'grand-titre', text: sujet }), g[sujet].map(function (s) { return h('div', { class: 'sujet-source' }, h('p', { class: 'dit', text: s.resume }), h('ul', {}, s.idees.map(function (i) { return h('li', { text: i.texte }); }))); })),
        h('section', { class: 'brique' }, h('h2', { text: api.pluriel(g[sujet].length, 'source', 'sources') }), h('ul', { class: 'lignes' }, g[sujet].map(function (s) { return ligne(s, function () { choisie = s.id; filtre = 'tout'; J.naviguer('#a-veille/sources'); }); }))))));
  } });
})();
