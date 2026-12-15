/* =====================================================================
   WIDGET « X » : tes posts, par thème, et tes signets
   ---------------------------------------------------------------------
   Les vrais posts arriveront avec la synchro du PC. En mode données
   d'exemple, 340 posts inventés sur 6 thèmes montrent le rendu.
   Écrire un post ici crée une note dans la branche « X » de la mémoire
   (un brouillon : rien n'est publié).
   Données : api.d.x = { posts: [{ id, jour, theme, texte, vues, likes, reponses }], signets: [ids] }
   ===================================================================== */
(function () {
  'use strict';
  var filtre = 'tous';

  function parTheme(posts) {
    var t = {};
    posts.forEach(function (p) { var x = t[p.theme] || (t[p.theme] = { theme: p.theme, n: 0, vues: 0, likes: 0 }); x.n++; x.vues += p.vues; x.likes += p.likes; });
    return Object.keys(t).map(function (k) { var x = t[k]; x.moy = Math.round(x.vues / x.n); return x; }).sort(function (a, b) { return b.moy - a.moy; });
  }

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
      var h = api.h, d = api.d, tous = d.x.posts;
      var themes = parTheme(tous);
      var posts = filtre === 'tous' ? tous : tous.filter(function (p) { return p.theme === filtre; });

      /* --- Scène : vues moyennes par thème --- */
      var s = '', etiquettes = [], max = themes.length ? themes[0].moy : 1;
      themes.forEach(function (t, i) {
        var y = 50 + i * 50, w = t.moy / max * 330;
        s += '<rect x="135" y="' + (y - 9) + '" width="' + w.toFixed(1) + '" height="18" fill="' + (i === 0 ? '#FF8A3D' : '#4CC9FF') + '" fill-opacity="' + (filtre === 'tous' || filtre === t.theme ? .7 : .2) + '"/>';
        etiquettes.push({ x: 135, y: y, cote: 'g', nom: t.theme, valeur: api.nombre(t.moy, 0), faible: filtre !== 'tous' && filtre !== t.theme });
      });
      var scene = api.holo('X', api.scene(s, etiquettes, { vide: tous.length ? null : 'Aucun post. La synchro arrive avec le PC.' }), { vue: 'Vues moyennes' });

      var choix = api.choixVue([['tous', 'Tous']].concat(themes.map(function (t) { return [t.theme, t.theme]; })), filtre, function (v) { filtre = v; api.rafraichir(); }, 'Thème');
      choix.style.flexWrap = 'wrap';

      function ligne(p) {
        var on = d.x.signets.indexOf(p.id) >= 0;
        return h('li', { 'data-post': p.id }, h('span', { class: 'lt' }, h('b', { text: p.texte }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: p.theme + ' · ' + api.nombre(p.vues, 0) + ' vues · ' + api.nombre(p.likes, 0) + ' j’aime' })),
          h('button', { class: 'btn petit' + (on ? ' actif' : ''), type: 'button', 'aria-pressed': String(on), text: on ? 'Signet' : 'Garder', onclick: function () {
            var i = d.x.signets.indexOf(p.id); if (i >= 0) d.x.signets.splice(i, 1); else d.x.signets.push(p.id);
            api.journal('x', i >= 0 ? 'Signet retiré' : 'Signet ajouté'); api.rafraichir();
          } }));
      }
      var top = posts.slice().sort(function (a, b) { return b.vues - a.vues; }).slice(0, 6);
      var signets = tous.filter(function (p) { return d.x.signets.indexOf(p.id) >= 0; });

      var champ = h('textarea', { rows: '3', maxlength: '280', id: 'x-texte', placeholder: 'Une astuce courte et utile' });
      var compteur = h('span', { class: 'p-info', text: '0 / 280' });
      champ.addEventListener('input', function () { compteur.textContent = champ.value.length + ' / 280'; });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var t = champ.value.trim(); if (!t) { champ.focus(); return; }
        api.creerNote({ branche: 'X', texte: t }); api.rafraichir();
      } }, api.champ('Brouillon de post', champ, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Noter' }));
      var pEcrire = api.panneau('Écrire un post', null, form, h('p', { class: 'texte-aide', text: 'Il devient une note X. Rien n’est publié.' }));
      pEcrire.querySelector('.p-tete').appendChild(compteur);

      api.page(el, {
        scene: h('div', { class: 'page-cote' }, scene, tous.length ? choix : null),
        cote: [api.panneau('Chiffres clés', null, api.chiffres([['Posts', posts.length], ['Vues', api.nombre(posts.reduce(function (a, p) { return a + p.vues; }, 0), 0)], ['Signets', signets.length]])), pEcrire],
        bas: [api.panneau('Les plus vus', filtre === 'tous' ? 'tous thèmes' : filtre, top.length ? h('ul', { class: 'liste', id: 'x-top' }, top.map(ligne)) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun post.' })),
          api.panneau('Signets', api.pluriel(signets.length, 'signet', 'signets'), signets.length ? h('ul', { class: 'liste' }, signets.map(ligne)) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun signet.' }))]
      });
    }
  });
})();
