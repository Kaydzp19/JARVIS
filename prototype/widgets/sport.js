/* =====================================================================
   WIDGET « Sport » : tes séances, saisies à la main
   ---------------------------------------------------------------------
   Après chaque séance, un retour en 3 lignes.
   Dans le chat : « séance : course 30 min » (voir JARVIS.sport.ajouter).
   Données : api.d.sport = [{ id, jour, type, minutes, effort (1 à 10), ressenti }]
   ===================================================================== */
(function () {
  'use strict';
  var dernierRetour = null; // les 3 lignes affichées après la dernière saisie

  function semaine(api) { var lim = api.auj(-6); return api.d.sport.filter(function (s) { return s.jour >= lim; }); }

  /* Ajoute une séance et renvoie le retour en 3 lignes */
  function ajouter(api, o) {
    var s = { id: api.uid(), jour: o.jour || api.auj(), type: api.majuscule(api.couper(o.type || 'Séance', 24)), minutes: Math.max(1, Math.min(600, Math.round(+o.minutes) || 30)), effort: Math.max(1, Math.min(10, Math.round(+o.effort) || 5)), ressenti: api.couper(o.ressenti || '', 80) };
    api.d.sport.push(s);
    api.journal('sport', 'Séance enregistrée : ' + s.type);
    var sem = semaine(api), effort = sem.reduce(function (a, b) { return a + b.effort; }, 0) / sem.length;
    dernierRetour = [
      s.type + ' de ' + s.minutes + ' min enregistrée.',
      api.pluriel(sem.length, 'séance', 'séances') + ' sur sept jours.',
      'Effort moyen : ' + api.nombre(effort, 1) + '/10.'
    ];
    api.ajouterWidget('sport', true);
    api.rafraichir();
    return dernierRetour;
  }
  /* Lit « course 30 min » ou « gainage 15 » → { type, minutes } */
  function lire(texte) {
    var m = String(texte || '').match(/(\d+)\s*(min|minutes|mn)?/i);
    var type = String(texte || '').replace(/(\d+)\s*(min|minutes|mn)?/i, '').replace(/\s+/g, ' ').trim();
    return { type: type || 'Séance', minutes: m ? +m[1] : 30 };
  }
  window.JARVIS.sport = { ajouter: function (texte) { var api = window.JARVIS.api; return ajouter(api, lire(texte)); } };

  /* V4 bis : analyse calculée (aucune IA) : charge = minutes × effort, par semaine ;
     récupération = sommeil des 3 dernières nuits ; régularité = semaines avec 2 séances ou plus. */
  function analyser(api) {
    var s = api.d.sport, charges = [], regul = 0;
    for (var w = 3; w >= 0; w--) {
      var de = api.auj(-(w * 7 + 6)), a = api.auj(-w * 7), sem = s.filter(function (x) { return x.jour >= de && x.jour <= a; });
      charges.push(sem.reduce(function (t, x) { return t + x.minutes * x.effort; }, 0));
      if (sem.length >= 2) regul++;
    }
    var nuits = [0, 1, 2].map(function (i) { var f = api.d.forme[api.auj(-i)]; return f && typeof f.sommeil === 'number' ? f.sommeil : null; }).filter(function (v) { return v != null; });
    var sommeil = nuits.length ? nuits.reduce(function (t, v) { return t + v; }, 0) / nuits.length : null;
    var avant = (charges[0] + charges[1] + charges[2]) / 3, hausse = avant ? Math.round((charges[3] - avant) / avant * 100) : 0;
    var phrases = [
      !avant ? 'Pas assez de semaines pour mesurer la progression.' : hausse > 25 ? 'Charge en hausse de ' + hausse + ' % : monte moins vite (10 % par semaine au plus).' : hausse < -25 ? 'Charge en baisse de ' + Math.abs(hausse) + ' % par rapport aux 3 semaines d’avant.' : 'Charge stable (' + (hausse >= 0 ? '+' : '') + hausse + ' %) : bonne progression.',
      sommeil == null ? 'Pas de sommeil noté : récupération inconnue.' : sommeil < 7 ? 'Récupération faible : ' + api.nombre(sommeil, 1) + ' h de sommeil en moyenne sur 3 nuits. Séance légère conseillée.' : 'Récupération correcte : ' + api.nombre(sommeil, 1) + ' h en moyenne sur 3 nuits.',
      regul >= 3 ? 'Régulier : ' + regul + ' semaines sur 4 avec au moins 2 séances.' : 'Peu régulier : ' + regul + ' semaine' + (regul > 1 ? 's' : '') + ' sur 4 avec au moins 2 séances.'
    ];
    return { charges: charges, hausse: hausse, sommeil: sommeil, regul: regul, phrases: phrases, attention: [hausse > 25, sommeil != null && sommeil < 7, regul < 3] };
  }
  JARVIS.analyseSport = analyser;

  JARVIS.widget({
    id: 'sport',
    titre: 'Sport',
    aide: 'Tes séances et ton effort.',

    info: function (api) { return api.pluriel(semaine(api).length, 'séance', 'séances') + ' / 7 j'; },

    carte: function (api) {
      var s = api.d.sport;
      if (!s.length) return { vide: { texte: 'Aucune séance.', action: 'Saisir' } };
      var der = s[s.length - 1], sem = semaine(api);
      var min = sem.reduce(function (a, b) { return a + b.minutes; }, 0);
      return { valeur: min, unite: 'min', ligne: 'Cette semaine · dernière : ' + der.type,
        visuel: api.mini('barres', { serie: (function () { var r = []; for (var i = 13; i >= 0; i--) { var j = api.auj(-i); r.push(s.filter(function (x) { return x.jour === j; }).reduce(function (a, x) { return a + x.minutes; }, 0)); } return r; })() }, { cle: 'carte-sport' }) };
    },

    page: function (el, api) {
      el.classList.add('v4bis'); // V4 bis : textes de 16 px, boutons de 46 px
      var h = api.h, s = api.d.sport;
      /* --- Scène : minutes par jour sur 28 jours, effort en orange au-dessus de 7 --- */
      var parJour = [], efforts = [];
      for (var i = 27; i >= 0; i--) {
        var j = api.auj(-i), du = s.filter(function (x) { return x.jour === j; });
        parJour.push(du.reduce(function (a, b) { return a + b.minutes; }, 0));
        efforts.push(du.length ? Math.max.apply(null, du.map(function (x) { return x.effort; })) : 0);
      }
      var max = Math.max(30, Math.max.apply(null, parJour)), svg = '', etiquettes = [];
      parJour.forEach(function (m, k) {
        var x = 40 + k * 19, hh = m / max * 250;
        svg += '<rect x="' + x + '" y="' + (320 - hh).toFixed(1) + '" width="12" height="' + Math.max(1, hh).toFixed(1) + '" fill="' + (efforts[k] >= 8 ? '#FF8A3D' : '#4CC9FF') + '" fill-opacity="' + (m ? .75 : .15) + '"/>';
      });
      svg += '<text x="40" y="344" fill="#86A3BF" font-family="JetBrains Mono, monospace">−28 j</text><text x="560" y="344" text-anchor="end" fill="#86A3BF" font-family="JetBrains Mono, monospace">aujourd’hui</text>';
      var pire = parJour.indexOf(Math.max.apply(null, parJour));
      if (parJour[pire]) etiquettes.push({ x: 46 + pire * 19, y: 320 - parJour[pire] / max * 250, cote: pire < 14 ? 'g' : 'd', nom: 'Plus longue', valeur: parJour[pire] + ' min' });
      var scene = api.holo('Sport', api.scene(svg, etiquettes, { vide: s.length ? null : 'Aucune séance.' }), { vue: '28 jours' });

      /* --- Saisie --- */
      var fType = h('input', { type: 'text', maxlength: '24', placeholder: 'Course', id: 'sport-type', list: 'sport-types' });
      var types = h('datalist', { id: 'sport-types' }, ['Course', 'Marche rapide', 'Haut du corps', 'Jambes', 'Gainage', 'Vélo', 'Natation'].map(function (t) { return h('option', { value: t }); }));
      var fMin = h('input', { type: 'number', min: '1', max: '600', value: '30', inputmode: 'numeric', id: 'sport-minutes' });
      var fEffort = h('input', { type: 'number', min: '1', max: '10', value: '6', inputmode: 'numeric', id: 'sport-effort' });
      var fRessenti = h('input', { type: 'text', maxlength: '80', placeholder: 'Bonne séance' });
      var form = h('form', { class: 'formulaire', id: 'sport-form', onsubmit: function (e) {
        e.preventDefault();
        if (!fType.value.trim()) { fType.focus(); return; }
        ajouter(api, { type: fType.value.trim(), minutes: fMin.value, effort: fEffort.value, ressenti: fRessenti.value.trim() });
      } }, api.champ('Type', fType), types, api.champ('Minutes', fMin, 'court'), api.champ('Effort /10', fEffort, 'court'), api.champ('Ressenti', fRessenti, 'large'),
        h('button', { class: 'btn plein', type: 'submit', text: 'Enregistrer' }));
      var retour = dernierRetour ? api.panneau('Retour', 'dernière séance', h('div', { id: 'sport-retour' }, dernierRetour.map(function (l) { return h('p', { class: 'phrase', style: 'margin:0 0 4px', text: l }); }))) : null;

      var sem = semaine(api), an = analyser(api);
      var analyse = s.length ? api.panneau('Analyse', '4 semaines', h('div', { id: 'sport-analyse' },
        api.chiffres([['Charge 7 j', an.charges[3], an.attention[0], 'pts'], ['Sommeil 3 nuits', an.sommeil == null ? '–' : api.nombre(an.sommeil, 1), an.attention[1], an.sommeil == null ? '' : 'h'], ['Régularité', an.regul + '/4', an.attention[2]]]),
        an.phrases.map(function (t, i) { return h('p', { class: 'phrase' + (an.attention[i] ? ' attention' : ''), style: 'margin:8px 0 0', text: t }); }))) : null;
      var liste = h('ul', { class: 'liste' }, s.slice(-8).reverse().map(function (x) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x.type }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.jourMoyen(x.jour) + (x.ressenti ? ' · ' + x.ressenti : '') })), h('span', { class: 'lh', text: x.minutes + ' min · ' + x.effort + '/10' }));
      }));
      api.page(el, {
        scene: scene,
        cote: [retour, api.panneau('Chiffres clés', null, api.chiffres([
            ['Séances 7 j', sem.length], ['Minutes 7 j', sem.reduce(function (a, b) { return a + b.minutes; }, 0)], ['Total', s.length]
          ])), api.panneau('Nouvelle séance', null, form, h('p', { class: 'texte-aide', text: 'Saisie à la main.' }), h('p', { class: 'texte-aide', id: 'sport-motra', text: 'La synchro Motra arrive avec le PC.' }))].filter(Boolean),
        bas: [analyse, api.panneau('Dernières séances', null, s.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune séance.' }))].filter(Boolean)
      });
    }
  });
})();
