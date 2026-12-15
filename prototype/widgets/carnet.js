/* =====================================================================
   WIDGET « Carnet » : le bilan du matin et le bilan du soir
   ---------------------------------------------------------------------
   Matin : sommeil, énergie, intention. Soir : note sur 10, bilan, fierté.
   La partie « Privé » reste dans le carnet : elle n'est JAMAIS copiée
   dans le journal, ni ailleurs.
   Données : api.d.carnet = [{ id, jour, moment: 'matin' | 'soir', … }]
   ===================================================================== */
(function () {
  'use strict';

  function duJour(api, moment) { var a = api.auj(); return api.d.carnet.filter(function (x) { return x.jour === a && x.moment === moment; })[0] || null; }
  function soirs(api) { return api.d.carnet.filter(function (x) { return x.moment === 'soir' && typeof x.score === 'number'; }).sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }); }

  /* Enregistre (ou remplace) le bilan du jour */
  function enregistrer(api, moment, o) {
    var a = api.auj(), ancien = duJour(api, moment);
    if (ancien) api.d.carnet = api.d.carnet.filter(function (x) { return x !== ancien; });
    o.id = api.uid(); o.jour = a; o.moment = moment;
    api.d.carnet.push(o);
    // Le matin remplit aussi « Forme du jour » (sommeil et énergie)
    if (moment === 'matin') {
      var f = api.d.forme[a] || (api.d.forme[a] = {});
      if (typeof o.sommeil === 'number') f.sommeil = o.sommeil;
      if (o.energie) f.energie = o.energie;
    }
    api.journal('carnet', moment === 'matin' ? 'Bilan du matin enregistré' : 'Bilan du soir enregistré'); // jamais le contenu
    api.rafraichir();
  }
  window.JARVIS.carnet = { enregistrer: function (moment, o) { enregistrer(window.JARVIS.api, moment, o); } };

  JARVIS.widget({
    id: 'carnet',
    titre: 'Carnet',
    aide: 'Bilan du matin et du soir.',

    info: function (api) { return api.pluriel(soirs(api).length, 'soir', 'soirs'); },

    carte: function (api) {
      var m = duJour(api, 'matin'), s = duJour(api, 'soir'), l = soirs(api);
      if (!m && !s && !l.length) return { vide: { texte: 'Aucun bilan.', action: 'Écrire' } };
      var der = l[l.length - 1];
      return { valeur: der ? der.score : '–', unite: '/10 dernier soir', ligne: 'Matin ' + (m ? 'fait' : 'à faire') + ' · soir ' + (s ? 'fait' : 'à faire'),
        visuel: api.mini('chaleur', { jours: (function () { var r = []; for (var i = 29; i >= 0; i--) { var j = api.auj(-i), x = l.filter(function (y) { return y.jour === j; })[0]; r.push({ jour: j, valeur: x && typeof x.score === 'number' ? x.score / 10 : 0 }); } return r; })() }, { cle: 'carte-carnet' }) };
    },

    page: function (el, api) {
      var h = api.h, m = duJour(api, 'matin') || {}, so = duJour(api, 'soir') || {}, l = soirs(api);

      /* --- Matin --- */
      var fSommeil = h('input', { type: 'number', min: '0', max: '24', step: '0.5', inputmode: 'decimal', id: 'carnet-sommeil', value: m.sommeil != null ? String(m.sommeil) : '' });
      var energie = m.energie || 0;
      var boutonsE = h('div', { class: 'choix', role: 'group', 'aria-label': 'Énergie' });
      [1, 2, 3, 4, 5].forEach(function (v) {
        boutonsE.appendChild(h('button', { class: 'btn' + (v === energie ? ' actif' : ''), type: 'button', text: String(v), 'aria-pressed': String(v === energie), onclick: function () {
          energie = v; Array.prototype.forEach.call(boutonsE.children, function (b, k) { b.classList.toggle('actif', k + 1 === v); b.setAttribute('aria-pressed', String(k + 1 === v)); });
        } }));
      });
      var fIntention = h('input', { type: 'text', maxlength: '80', placeholder: 'Finir la séance', id: 'carnet-intention', value: m.intention || '' });
      var matin = h('form', { class: 'formulaire', id: 'carnet-matin', onsubmit: function (e) {
        e.preventDefault();
        var s = fSommeil.value === '' ? null : Math.max(0, Math.min(24, +fSommeil.value));
        enregistrer(api, 'matin', { sommeil: s, energie: energie || null, intention: api.couper(fIntention.value.trim(), 80) });
      } }, api.champ('Sommeil (h)', fSommeil, 'court'), h('div', { class: 'champ' }, h('span', { text: 'Énergie' }), boutonsE), api.champ('Intention', fIntention, 'large'),
        h('button', { class: 'btn plein', type: 'submit', text: 'Enregistrer' }));

      /* --- Soir --- */
      var fScore = h('input', { type: 'range', min: '1', max: '10', step: '1', value: String(so.score || 6), 'aria-label': 'Note du jour sur 10', style: 'accent-color:#4CC9FF;min-height:44px', id: 'carnet-score' });
      var vScore = h('span', { class: 'lh', text: (so.score || 6) + ' / 10' });
      fScore.addEventListener('input', function () { vScore.textContent = fScore.value + ' / 10'; });
      var fBilan = h('input', { type: 'text', maxlength: '100', placeholder: 'Journée correcte', id: 'carnet-bilan', value: so.bilan || '' });
      var fFierte = h('input', { type: 'text', maxlength: '80', placeholder: 'Séance faite', value: so.fierte || '' });
      var fPrive = h('textarea', { rows: '3', maxlength: '600', id: 'carnet-prive', placeholder: 'Rien ne sort du carnet.' });
      fPrive.value = so.prive || '';
      var soir = h('form', { class: 'formulaire', id: 'carnet-soir', onsubmit: function (e) {
        e.preventDefault();
        enregistrer(api, 'soir', { score: +fScore.value, bilan: api.couper(fBilan.value.trim(), 100), fierte: api.couper(fFierte.value.trim(), 80), prive: fPrive.value.slice(0, 600) });
      } }, h('div', { class: 'champ large' }, h('span', { text: 'Note du jour' }), h('div', { style: 'display:flex;gap:12px;align-items:center' }, fScore, vScore)),
        api.champ('Bilan', fBilan, 'large'), api.champ('Fierté', fFierte, 'large'), api.champ('Privé', fPrive, 'large'),
        h('button', { class: 'btn plein', type: 'submit', text: 'Enregistrer' }));

      /* --- Scène : les notes des soirs --- */
      var courbe = l.length >= 2 ? api.courbe(l.slice(-21).map(function (x) { return x.score; }), { min: 0, max: 10 }) : h('p', { class: 'texte-aide', text: 'Deux soirs pour voir la courbe.' });
      var scene = api.holo('Carnet', courbe, { vue: 'Notes du soir' });
      var moy = l.length ? l.slice(-7).reduce(function (a, b) { return a + b.score; }, 0) / Math.min(7, l.length) : 0;

      api.page(el, {
        scene: h('div', { class: 'page-cote' }, scene, api.panneau('Bilan du matin', m.id ? 'fait' : 'à faire', matin)),
        cote: [api.panneau('Chiffres clés', null, api.chiffres([['Moyenne 7 soirs', l.length ? Math.round(moy * 10) / 10 : '–', false, l.length ? '/10' : ''], ['Soirs notés', l.length]])),
          api.panneau('Bilan du soir', so.id ? 'fait' : 'à faire', soir),
          h('p', { class: 'texte-aide', text: "Ceci n'est pas un avis médical." })]
      });
    }
  });
})();
