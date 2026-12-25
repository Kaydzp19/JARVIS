/* =====================================================================
   NUIT · Ce matin (V5) : ce que la nuit a trouvé
   Une idée au plus par projet, avec un premier pas et ses sources. Garder ou rejeter.
   Données : d.nuit = { nuits: [{ jour, etudiees, liens, idees, duree }], idees: [{ id, jour, projet, titre, texte, pas, sources, sort }] }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  function nomProjet(id) { var p = api.d.projets.find(function (x) { return x.id === id; }); return p ? p.nom : null; }
  function trancher(i, garder) {
    i.sort = garder ? 'gardee' : 'rejetee';
    if (garder) {
      var p = api.d.projets.find(function (x) { return x.id === i.projet; });
      if (p) { p.taches.push({ id: api.uid(), titre: i.pas.replace(/\.$/, ''), faite: false }); J.noteDansBranche(p.branche, i.titre + '\n' + i.texte + '\n' + i.pas); }
      else api.creerNote({ branche: 'Idées', texte: i.titre + '\n' + i.texte + '\n' + i.pas });
    }
    api.journal('idée', garder ? 'Idée de la nuit gardée' : 'Idée de la nuit rejetée'); api.rafraichir();
    api.dire(garder ? (i.projet ? 'Gardée : son premier pas est dans « ' + nomProjet(i.projet) + ' ».' : 'Gardée dans Idées.') : 'Rejetée.');
  }
  J.widget({ id: 'nuit', titre: 'Ce matin', aide: 'Les idées de la nuit.', page: function (el) {
    var n = api.d.nuit, neuves = n.idees.filter(function (i) { return i.sort === 'nouvelle'; }), triees = n.idees.filter(function (i) { return i.sort !== 'nouvelle'; }), z = n.nuits[0];
    el.appendChild(h('div', { class: 'briques' },
      h('div', { class: 'pile l2' }, neuves.map(function (i) {
        return h('section', { class: 'brique idee', 'data-idee': i.id }, h('p', { class: 'idee-ou', text: i.projet ? nomProjet(i.projet) || 'Projet' : 'Pour toi' }), h('h2', { class: 'grand-titre', text: i.titre }), h('p', { class: 'dit', text: i.texte }), h('p', { class: 'dit' }, h('b', { text: 'Premier pas : ' }), i.pas),
          h('p', { class: 'discret' }, 'D’après ', i.sources.map(function (t, k) { var x = api.d.notes.find(function (y) { return y.titre === t; }); return [k ? ', ' : null, x ? h('button', { class: 'btn-lien', type: 'button', text: t, onclick: function () { J.ouvrirNote(x.id); } }) : t]; })),
          h('div', { class: 'barre-actions' }, h('button', { class: 'btn plein', type: 'button', text: 'Garder', onclick: function () { trancher(i, true); } }), h('button', { class: 'btn', type: 'button', text: 'Rejeter', onclick: function () { trancher(i, false); } })));
      }), neuves.length ? null : h('section', { class: 'brique' }, h('p', { class: 'vide', text: 'Toutes les idées sont triées. La prochaine nuit en cherchera d’autres.' }))),
      h('div', { class: 'pile' }, z ? h('section', { class: 'brique' }, h('h2', { text: 'La nuit dernière' }), h('div', { class: 'gros' }, h('b', { text: String(z.etudiees) }), h('span', { text: 'notes étudiées' })), h('p', { class: 'dit', text: api.pluriel(z.liens, 'lien trouvé', 'liens trouvés') + ', ' + z.duree + ' minutes de travail.' }),
        J.graphe('barres', { unite: 'notes', points: n.nuits.slice().reverse().map(function (x) { return { nom: 'DLMMJVS'[api.versJour(x.jour).getDay()], texte: api.jourMoyen(x.jour), v: x.etudiees }; }) }, 150)) : null,
        triees.length ? h('section', { class: 'brique' }, h('h2', { text: 'Déjà triées' }), h('ul', { class: 'lignes serrees' }, triees.map(function (i) { return h('li', {}, h('div', { class: 'ligne' + (i.sort === 'rejetee' ? ' faite' : '') }, h('span', { class: 'l-texte' }, h('b', { text: i.titre })), h('span', { class: 'l-valeur', text: i.sort === 'gardee' ? 'gardée' : 'rejetée' }))); }))) : null)));
  } });
})();
