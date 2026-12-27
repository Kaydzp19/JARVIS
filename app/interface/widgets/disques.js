/* =====================================================================
   MACHINE · Fichiers : la liste des noms de fichiers du PC, pour les retrouver vite
   JARVIS ne retient que les noms et les endroits, jamais ce qu'il y a dedans.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, x = null, erreur = '';
  function lire() { return Pont.appeler('fichiers').then(function (r) { x = r; erreur = ''; if (J.moduleVisible('disques')) J.redessinerDoux(); }, function (e) { erreur = String(e); if (J.moduleVisible('disques')) J.redessinerDoux(); }); }
  Pont.ecouter('fichiers', function () { if (x || J.moduleVisible('disques')) lire(); });
  J.widget({ id: 'disques', titre: 'Fichiers', aide: 'Retrouver un fichier par son nom.', page: function (el, api) {
    var h = api.h;
    if (!x) { el.appendChild(h('p', { class: 'vide', text: erreur || 'Lecture en cours.' })); if (!erreur) lire(); return; }
    var e = x.etat;
    el.appendChild(h('div', { class: 'briques' },
      h('section', { class: 'brique l2' }, h('h2', { text: 'Retrouver tes fichiers' }), x.actif && e.t ? h('div', { class: 'gros' }, h('b', { text: api.nombre(e.fichiers, 0) }), h('span', { text: 'noms retenus' })) : null,
        h('p', { class: 'dit', text: x.en_cours ? 'Lecture des disques en cours.' : x.actif && e.t ? 'Lus en ' + api.nombre(e.ms / 1000, 1) + ' secondes. Refait tout seul de temps en temps.' : 'JARVIS peut lire les noms de tous tes fichiers, pour répondre à « où est mon devis ? ».' }),
        h('p', { class: 'discret', text: 'Seulement les noms et les dossiers, jamais le contenu. La liste reste sur ton PC.' }),
        h('div', { class: 'barre-actions' }, h('button', { class: 'btn' + (x.actif ? '' : ' plein'), type: 'button', id: 'disques-regler', disabled: x.en_cours, text: x.actif ? 'Couper et effacer la liste' : 'Permettre', onclick: function () { var a = !x.actif; if (a) x.en_cours = true; J.toutRafraichir(); Pont.appeler('fichiers_regler', { actif: a }).catch(function (r) { api.dire(String(r), 9000); }).then(lire); } }))),
      h('section', { class: 'brique' }, h('h2', { text: 'Tes disques' }), h('ul', { class: 'lignes serrees' }, x.disques.map(function (d) { return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: d })))); })), x.actif ? h('p', { class: 'dit', text: api.pluriel(x.applications, 'application trouvée', 'applications trouvées') + '.' }) : null)));
  } });
})();
