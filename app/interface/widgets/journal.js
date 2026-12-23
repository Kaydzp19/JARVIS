/* =====================================================================
   WIDGET « Journal » : ce que JARVIS a fait, lu dans le vrai journal de l'application.
   Il ne contient ni texte, ni nom de fichier, ni adresse.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, lignes = [], filtre = 'tout', lu = 0;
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
    Pont.appeler('journal', { max: 1000 }).then(function (l) {
      var change = JSON.stringify(l[0]) !== JSON.stringify(lignes[0]) || l.length !== lignes.length;
      lignes = l; if (change) J.rafraichir();
    }, function () {});
  }
  document.addEventListener('DOMContentLoaded', lire);
  function duJour(api) { var a = api.auj(); return lignes.filter(function (e) { return api.jourDe(e.t) === a; }); }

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
      var h = api.h, liste = h('div', {}), jour = '', n = 0;
      lignes.forEach(function (e) {
        var g = e.genre === 'annulation' || e.genre === 'stop' || e.genre === 'reprise' ? 'action' : e.genre === 'reglage' || e.genre === 'demarrage' ? 'note' : e.genre;
        if ((filtre !== 'tout' && g !== filtre) || n >= 400) return;
        n++;
        var j = api.jourDe(e.t), t = texte(e);
        if (j !== jour) { jour = j; liste.appendChild(h('div', { class: 'etiquette groupe-titre', text: api.jourMoyen(j) })); }
        liste.appendChild(h('div', { class: 'journal-ligne' }, h('span', { class: 'jh', text: api.heure(e.t) }), h('span', {}, h('span', { class: 'jm', text: t[0] }), h('div', { class: 'jx', text: t[1] }))));
      });
      if (!n) liste.appendChild(h('p', { class: 'phrase', text: 'Rien ici.' }));
      var vals = [], noms = [];
      for (var i = 6; i >= 0; i--) {
        var k = api.auj(-i);
        vals.push(lignes.filter(function (e) { return api.jourDe(e.t) === k; }).length);
        noms.push(new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(api.versJour(k)).replace('.', ''));
      }
      api.page(el, {
        scene: api.panneau('Journal', api.pluriel(n, 'ligne', 'lignes'), liste),
        cote: [api.panneau('Filtrer', null, h('div', { class: 'choix' }, FILTRES.map(function (f) { return h('button', { class: 'btn' + (f[0] === filtre ? ' actif' : ''), type: 'button', text: f[1], onclick: function () { filtre = f[0]; J.rafraichir(); } }); }))),
          api.panneau('7 derniers jours', 'lignes', api.barres(vals, noms, { attention: [6] })),
          h('p', { class: 'texte-aide', text: 'Le journal ne garde aucun contenu : ni texte, ni nom de fichier, ni adresse.' })]
      });
    }
  });
})();
