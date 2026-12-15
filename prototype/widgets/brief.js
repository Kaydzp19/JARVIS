/* =====================================================================
   WIDGET « Brief du matin » : le résumé de ta journée, en un coup d'œil
   Il lit les autres données (tâches, météo, forme, rappels, révisions, idées).
   Il n'invente rien : une ligne absente veut dire « pas de donnée ».
   ===================================================================== */
(function () {
  'use strict';

  /* V4 bis : agenda inventé (mode démonstration seulement) */
  var AGENDA = [['8 h 10', 'Cours de maths'], ['12 h 30', 'Déjeuner avec la classe'], ['17 h 30', 'Séance de sport']];

  /* Les lignes du brief : [étiquette, texte, attention?, widget à ouvrir] */
  function lignes(api) {
    var d = api.d, a = api.auj(), res = [];
    if (api.enDemo()) res.push(['Agenda', AGENDA.map(function (x) { return x[0] + ' ' + x[1].toLowerCase(); }).join(', ') + '.', false, 'taches']);
    var taches = d.taches.filter(function (t) { return t.jour === a; }), reste = taches.filter(function (t) { return !t.faite; });
    res.push(['Tâches', taches.length ? reste.length + ' à faire sur ' + taches.length : 'Aucune tâche aujourd’hui.', false, 'taches']);
    if (d.meteo && d.meteo.jours.length) { var m = d.meteo.jours[0]; res.push(['Météo', m.ciel + ', ' + m.min + ' à ' + m.max + ' °C.', m.pluie >= 60, 'meteo']); }
    var f = d.forme[a];
    if (f && typeof f.sommeil === 'number') res.push(['Sommeil', api.nombre(f.sommeil) + ' h cette nuit.', f.sommeil < 6, 'forme']);
    var rappels = d.minuteurs.filter(function (x) { return x.type === 'rappel' && x.fin > Date.now(); }).sort(function (x, y) { return x.fin - y.fin; });
    if (rappels.length) res.push(['Rappel', api.heure(rappels[0].fin) + ' ' + rappels[0].texte, false, 'minuteurs']);
    if (JARVIS.preparerRevisions) JARVIS.preparerRevisions(api);
    var seances = (d.seancesRevision || []).filter(function (x) { return x.jour >= a; }).sort(function (x, y) { return x.jour < y.jour ? -1 : 1; });
    var rev = d.revisions.filter(function (r) { return !r.faite && r.jour >= a; }).sort(function (x, y) { return x.jour < y.jour ? -1 : 1; });
    if (!seances.length && rev.length) res.push(['Révision', rev[0].matiere + ', ' + api.jourMoyen(rev[0].jour).toLowerCase() + '.', false, 'revisions']);
    if (seances.length) {
      var duJour = seances.filter(function (x) { return x.jour === a; });
      res.push(['Séance de révision', duJour.length ? duJour.map(function (x) { return x.matiere + ' (' + x.chapitre + ')'; }).join(', ') + ' aujourd’hui.' : 'Prochaine : ' + seances[0].matiere + ', ' + api.jourMoyen(seances[0].jour).toLowerCase() + '.', false, 'revisions']);
    }
    if (d.aValider.length) res.push(['À valider', api.pluriel(d.aValider.length, 'demande', 'demandes') + ' en attente.', d.aValider.some(function (x) { return x.irreversible; }), 'avalider']);
    // V4 bis : l'idée du rêve de la nuit passe devant (scénario D)
    var idee = d.idees.filter(function (x) { return x.jour === a; }).sort(function (x, y) { return (y.reve ? 1 : 0) - (x.reve ? 1 : 0); })[0];
    if (idee) res.push([idee.reve ? 'Idée du rêve' : 'Idée', idee.texte, false, 'idee']);
    if (api.enDemo() && JARVIS.VEILLE) res.push(['Veille', JARVIS.VEILLE.slice(3, 5).map(function (x) { return x[1]; }).join(' · ') + '.', false, 'veille']);
    return res;
  }

  JARVIS.widget({
    id: 'brief',
    titre: 'Brief du matin',
    aide: 'Ta journée en un coup d’œil.',

    info: function (api) { return api.jourCourt(api.auj()); },

    carte: function (api) {
      var l = lignes(api), a = api.auj();
      var reste = api.d.taches.filter(function (t) { return t.jour === a && !t.faite; }).length;
      // Trois puces de couleur : les trois premiers points du brief (orange = à surveiller)
      var pts = l.slice(0, 3).map(function (x, i) { return { couleur: x[2] ? 'orange' : (i === 1 ? 'turq' : 'bleu') }; });
      return { valeur: reste, unite: reste > 1 ? 'tâches à faire' : 'tâche à faire', ligne: l.filter(function (x) { return x[0] !== 'Agenda' && x[0] !== 'Tâches'; }).slice(0, 2).map(function (x) { return x[1].replace(/\.$/, ''); }).join(' · ') || 'Journée calme.',
        visuel: api.mini('points', { points: pts }, { cle: 'carte-brief' }) };
    },

    page: function (el, api) {
      el.classList.add('v4bis'); // V4 bis : textes de 16 px, boutons de 46 px
      var h = api.h, l = lignes(api);
      /* --- Scène : les lignes reliées à un axe, comme un tableau de bord --- */
      var s = '<line x1="300" y1="30" x2="300" y2="370" stroke="#4CC9FF" stroke-opacity=".2"/>', etiquettes = [];
      l.forEach(function (x, i) {
        var y = 50 + i * (300 / Math.max(1, l.length - 1));
        s += '<rect x="295" y="' + (y - 5) + '" width="10" height="10" fill="' + (x[2] ? '#FF8A3D' : '#4CC9FF') + '"/>';
        etiquettes.push({ x: 300, y: y, cote: i % 2 ? 'd' : 'g', nom: x[0], valeur: x[1].replace(/\.$/, ''), texte: true, attention: x[2] });
      });
      var scene = api.holo('Brief du matin', api.scene(s, etiquettes), { vue: api.dateLongue() });
      var liste = h('ul', { class: 'liste brief-liste' }, l.map(function (x) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x[0] }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x[1] })),
          h('button', { class: 'btn petit discret', type: 'button', text: 'Ouvrir', onclick: function () { api.ouvrir(x[3]); } }));
      }));
      var lire = h('button', { class: 'btn plein', type: 'button', text: 'Résumer', onclick: function () {
        api.dire(l.slice(0, 2).map(function (x) { return x[0] + ' : ' + x[1].replace(/\.$/, ''); }).join('. ') + '.', 8000);
      } });
      /* V4 bis : « Je me réveille » (démonstration) : les lignes s'allument une à une et Jarvis lit le brief */
      var minuteries = [];
      api.surQuitter(function () { minuteries.forEach(clearTimeout); });
      var reveil = api.enDemo() ? h('button', { class: 'btn', type: 'button', id: 'brief-reveil', text: 'Je me réveille', onclick: function () {
        minuteries.forEach(clearTimeout); minuteries = [];
        var items = liste.querySelectorAll('li');
        Array.prototype.forEach.call(items, function (li) { li.classList.remove('allume'); });
        Array.prototype.forEach.call(items, function (li, i) { minuteries.push(setTimeout(function () { li.classList.add('allume'); }, 250 + i * 300)); });
        if (JARVIS.activite) JARVIS.activite.emettre('module', { zone: 'brief' });
        api.dire('Bonjour Kayd. ' + l.slice(0, 3).map(function (x) { return x[0] + ' : ' + x[1].replace(/\.$/, ''); }).join('. ') + '.', 9000);
        api.journal('brief', 'Réveil : brief lu (exemple)');
      } }) : null;
      api.page(el, {
        scene: scene,
        cote: [api.panneau('Ce matin', api.pluriel(l.length, 'ligne', 'lignes'), liste, h('div', { class: 'formulaire', style: 'margin-top:12px' }, lire, reveil))]
      });
    }
  });
})();
