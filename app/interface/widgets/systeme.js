/* =====================================================================
   WIDGET « Système » : l'état réel du PC, lu par l'application toutes les 5 secondes
   (jamais quand la fenêtre est cachée). Une valeur illisible n'est pas affichée.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, mesure = null, courbeCpu = [], enCours = false;
  function lire() {
    if (document.hidden || enCours) return;
    enCours = true;
    window.Pont.appeler('mesure').then(function (m) {
      mesure = m; courbeCpu.push(m.processeur); if (courbeCpu.length > 60) courbeCpu.shift();
      if (J.vue && J.vue() === 'w-systeme') J.rafraichir();
    }, function () { mesure = null; }).then(function () { enCours = false; });
  }
  lire(); setInterval(lire, 5000);
  document.addEventListener('visibilitychange', lire);

  /* --- Les profils du PC --- */
  var PROFILS = [['normal', 'Normal'], ['nuit', 'Nuit'], ['jeu', 'Jeu'], ['mixte', 'Mixte']], profil = null, change = false;
  function lireProfil() { return window.Pont.appeler('profil').then(function (x) { profil = x; if (J.vue && J.vue() === 'w-systeme') J.rafraichir(); }, function () {}); }
  J.direProfil = function (p, l) {
    var rates = l.filter(function (x) { return !x.fait; });
    return 'Profil ' + PROFILS.find(function (x) { return x[0] === p; })[1] + ' actif.' + (rates.length ? ' Pas fait : ' + rates.map(function (x) { return x.quoi.toLowerCase() + ' (' + x.detail.replace(/\.$/, '') + ')'; }).join(', ') + '.' : '');
  };
  window.Pont.ecouter('profil', lireProfil); lireProfil();
  function panneauProfil(api) {
    var h = api.h;
    if (!profil) return null;
    function rate(e) { J.dire(String(e), 9000); }
    var part = h('input', { type: 'number', min: '10', max: '95', step: '5', id: 'part-jeu', value: String(profil.part_jeu), onchange: function () { J.reglerIa({ part_jeu: Math.max(10, Math.min(95, parseInt(part.value, 10) || 70)) }).then(lireProfil); } });
    return api.panneau('Profil du PC', null,
      h('div', { class: 'choix', role: 'group', 'aria-label': 'Profil du PC', id: 'choix-profil' }, PROFILS.map(function (p) {
        var on = profil.profil === p[0];
        return h('button', { class: 'btn' + (on ? ' actif' : ''), type: 'button', 'aria-pressed': String(on), disabled: change, text: p[1], onclick: function () {
          change = true; J.rafraichir();
          window.Pont.appeler('profil_changer', { profil: p[0] }).then(function () { J.dire('Profil ' + p[1] + ' actif.'); }, rate).then(function () { change = false; return lireProfil(); });
        } });
      })),
      h('p', { class: 'texte-aide', text: { normal: 'Le PC est réglé comme tu l’as laissé.', nuit: 'Son coupé, consommation au plus bas.', jeu: 'L’IA est en pause et rend la mémoire graphique.', mixte: 'Le jeu garde ' + profil.part_jeu + ' % du PC, l’IA le reste.' }[profil.profil] }),
      profil.effets.length ? h('ul', { class: 'liste' }, profil.effets.map(function (x) { return h('li', {}, h('span', { class: 'lt', text: x.quoi }), h('span', { class: x.fait ? 'texte-aide' : 'message-attention', style: 'margin:0', text: x.detail })); })) : null,
      h('div', { class: 'formulaire', style: 'margin-top:12px' }, api.champ('Part du jeu en Mixte (%)', part, 'court'),
        h('button', { class: 'btn', type: 'button', text: 'Raccourcis sur le Bureau', onclick: function () { window.Pont.appeler('raccourcis_bureau').then(function (n) { J.dire(n ? api.pluriel(n, 'raccourci créé.', 'raccourcis créés.') : 'Ils y sont déjà.'); }, rate); } }),
        mesure && mesure.carte ? h('button', { class: 'btn', type: 'button', text: profil.taches ? 'Ne plus brider la carte la nuit' : 'Brider la carte la nuit', onclick: function () { window.Pont.appeler('taches_carte', { actif: !profil.taches }).then(function (r) { J.dire(r.message, 9000); return lireProfil(); }, rate); } }) : null));
  }

  function go(o) { return J.api.nombre(o / 1073741824, 1) + ' Go'; }
  function pct(a, b) { return b ? a / b * 100 : 0; }
  function temps(s) { var j = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return j ? j + ' j ' + h + ' h' : h + ' h ' + (m < 10 ? '0' : '') + m; }

  JARVIS.widget({
    id: 'systeme', titre: 'Système', aide: 'L’état de ton PC.', direct: true,
    info: function () { return 'toutes les 5 s'; },
    carte: function (api) {
      if (!mesure) return { vide: { texte: 'Pas encore de mesure.' } };
      var c = mesure.carte, ram = pct(mesure.memoire_utilisee, mesure.memoire_totale);
      var chaud = c && c.temperature >= 83;
      return { valeur: Math.round(mesure.processeur), unite: '%', attention: mesure.processeur > 90 || chaud,
        ligne: 'Processeur · mémoire ' + Math.round(ram) + ' %' + (c && c.temperature != null ? ' · carte ' + Math.round(c.temperature) + ' °C' : ''),
        visuel: api.mini('cadran', function () {
          return { valeurs: [mesure ? mesure.processeur : 0], max: 100, seuil: 90, jauges: [['Mémoire', ram]].concat(c && c.charge != null ? [['Carte', c.charge]] : []) };
        }, { cle: 'carte-systeme', direct: true }) };
    },
    page: function (el, api) {
      if (!mesure) { el.appendChild(api.h('p', { class: 'phrase', text: 'Pas encore de mesure.' })); return; }
      var m = mesure, c = m.carte, ram = pct(m.memoire_utilisee, m.memoire_totale), j = [
        ['Processeur', m.processeur, Math.round(m.processeur) + ' %', m.processeur > 90],
        ['Mémoire vive', ram, go(m.memoire_utilisee) + ' sur ' + go(m.memoire_totale), ram > 90]];
      var g = c ? [] : null;
      if (c) {
        if (c.charge != null) g.push(['Charge', c.charge, Math.round(c.charge) + ' %']);
        if (c.memoire_totale_mo) g.push(['Mémoire graphique', pct(c.memoire_utilisee_mo, c.memoire_totale_mo), api.nombre(c.memoire_utilisee_mo / 1024, 1) + ' sur ' + api.nombre(c.memoire_totale_mo / 1024, 1) + ' Go']);
        if (c.temperature != null) g.push(['Température', c.temperature, Math.round(c.temperature) + ' °C', c.temperature >= 83]);
      }
      var fps = J.sphereVue ? J.sphereVue.fps() : 0;
      api.page(el, {
        scene: api.panneau('Processeur', '5 dernières minutes', courbeCpu.length > 1 ? api.courbe(courbeCpu, { min: 0, max: 100 }) : api.h('p', { class: 'texte-aide', text: 'La courbe arrive.' }), api.jauges(j)),
        cote: [panneauProfil(api), g ? api.panneau('Carte graphique', c.nom, api.jauges(g)) : null,
          api.panneau('Disques', null, api.jauges(m.disques.map(function (x) { var u = pct(x.total - x.libre, x.total); return [x.nom || 'Disque', u, go(x.libre) + ' libres', u > 90]; }))),
          api.panneau('JARVIS', null, api.chiffres([['Ouverture', m.ouverture_ms == null ? '–' : m.ouverture_ms, false, 'ms'], ['Images', fps || '–', fps > 0 && fps < 30, '/s'], ['PC allumé', temps(m.allume_depuis_s)]]))].filter(Boolean)
      });
    }
  });
})();
