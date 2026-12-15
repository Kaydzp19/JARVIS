/* =====================================================================
   WIDGET « Trading papier » : s'entraîner sans argent réel
   ---------------------------------------------------------------------
   « L'IA propose, le code décide, je signe. »
   Le MUR DE RISQUE est appliqué par le code, sans exception :
     - 0,5 % du capital au plus par trade ;
     - 2 % du capital au plus de pertes par jour ;
     - un stop obligatoire.
   Un trade passe en deux temps : Proposer (le code vérifie), puis Signer.
   Cinq paliers mesurent la régularité (nombre de trades clôturés).
   Papier, saisie à la main. Aucun ordre réel, aucune clé.
   Données : api.d.trading = { capital, trades: [{ id, t, actif, sens, entree, stop, cible, risque, statut, resultat, raison }] }
   ===================================================================== */
(function () {
  'use strict';
  var RISQUE_MAX = 0.5, PERTE_JOUR_MAX = 2;
  var PALIERS = [['Observer', 0], ['Apprenti', 5], ['Régulier', 15], ['Discipliné', 30], ['Prêt à juger', 60]];
  var enAttente = null; // proposition acceptée par le code, en attente de signature

  function clos(d) { return d.trading.trades.filter(function (t) { return t.statut === 'gagne' || t.statut === 'perdu'; }); }
  function capitalActuel(d) { return d.trading.capital + clos(d).reduce(function (a, t) { return a + t.resultat; }, 0); }
  function pertesDuJour(api) { var a = api.auj(); return -api.d.trading.trades.filter(function (t) { return api.jourDe(t.t) === a && t.resultat < 0; }).reduce(function (s, t) { return s + t.resultat; }, 0); }
  function palier(d) { var n = clos(d).length, p = 0; PALIERS.forEach(function (x, i) { if (n >= x[1]) p = i; }); return p; }
  function euros(api, x) { return (x < 0 ? '−' : '') + api.nombre(Math.abs(x), 0) + ' €'; }

  /* Le code décide : renvoie la raison du refus, ou null si tout est bon */
  function verifier(api, o) {
    var cap = capitalActuel(api.d);
    if (!(o.risque > 0)) return 'Indique un risque en %.';
    if (o.risque > RISQUE_MAX) return 'Refusé : risque au-dessus de 0,5 %.';
    if (!(o.stop > 0) || o.stop === o.entree) return 'Refusé : il faut un stop.';
    if ((o.sens === 'achat' && o.stop > o.entree) || (o.sens === 'vente' && o.stop < o.entree)) return 'Refusé : stop du mauvais côté.';
    if (pertesDuJour(api) + cap * o.risque / 100 > cap * PERTE_JOUR_MAX / 100) return 'Refusé : limite de 2 % du jour.';
    return null;
  }

  /* V4 bis : le scénario K passe ses idées par le même mur de risque (le code décide) */
  JARVIS.tradingVerifier = function (o) { return verifier(JARVIS.api, o); };
  JARVIS.tradingPalier = function () { return { n: palier(JARVIS.api.d), noms: PALIERS.map(function (x) { return x[0]; }) }; };

  JARVIS.widget({
    id: 'trading',
    titre: 'Trading papier',
    aide: 'S’entraîner, sans argent réel.',

    info: function (api) { return 'palier ' + (palier(api.d) + 1) + ' / 5'; },

    carte: function (api) {
      var d = api.d, c = clos(d);
      if (!d.trading.trades.length) return { vide: { texte: 'Aucun trade papier.', action: 'Proposer' } };
      var cap = capitalActuel(d), perf = (cap - d.trading.capital) / d.trading.capital * 100;
      var serie = [d.trading.capital]; c.forEach(function (t) { serie.push(serie[serie.length - 1] + t.resultat); });
      return { valeur: euros(api, cap), attention: perf < 0, ligne: (perf >= 0 ? '+' : '−') + api.nombre(Math.abs(perf), 2) + ' % · ' + api.pluriel(c.length, 'trade clos', 'trades clos'), visuel: api.mini('filament', { series: [{ valeurs: serie }] }, { cle: 'carte-trading' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, tr = d.trading.trades, c = clos(d), cap = capitalActuel(d), p = palier(d);
      var ouverts = tr.filter(function (t) { return t.statut === 'ouvert'; });

      /* --- Scène : courbe du capital et le mur de risque --- */
      var serie = [d.trading.capital]; c.forEach(function (t) { serie.push(serie[serie.length - 1] + t.resultat); });
      var mn = Math.min.apply(null, serie), mx = Math.max.apply(null, serie); if (mx - mn < 50) { mx += 25; mn -= 25; }
      function px(i) { return 40 + i * 520 / Math.max(1, serie.length - 1); }
      function py(v) { return 300 - (v - mn) / (mx - mn) * 220; }
      var s = '<line x1="40" y1="' + py(d.trading.capital).toFixed(1) + '" x2="560" y2="' + py(d.trading.capital).toFixed(1) + '" stroke="#86A3BF" stroke-opacity=".4" stroke-dasharray="3 4"/>';
      s += '<polyline points="' + serie.map(function (v, i) { return px(i).toFixed(1) + ',' + py(v).toFixed(1); }).join(' ') + '" fill="none" stroke="#4CC9FF" stroke-width="1.8"/>';
      c.forEach(function (t, i) { s += '<rect x="' + (px(i + 1) - 3).toFixed(1) + '" y="' + (py(serie[i + 1]) - 3).toFixed(1) + '" width="6" height="6" fill="' + (t.resultat < 0 ? '#FF8A3D' : '#4CC9FF') + '"/>'; });
      // Mur de risque : une barre de 2 %, remplie par les pertes du jour
      var pj = pertesDuJour(api), lim = cap * PERTE_JOUR_MAX / 100, k = Math.min(1, pj / lim);
      s += '<rect x="40" y="340" width="520" height="10" fill="none" stroke="#4CC9FF" stroke-opacity=".4"/><rect x="40" y="340" width="' + (520 * k).toFixed(1) + '" height="10" fill="' + (k > 0.75 ? '#FF8A3D' : '#4CC9FF') + '" fill-opacity=".7"/>';
      s += '<text x="40" y="372" fill="#86A3BF" font-family="JetBrains Mono, monospace">MUR DU JOUR : ' + api.echapper(euros(api, pj)) + ' / ' + api.echapper(euros(api, lim)) + '</text>';
      var scene = api.holo('Trading', api.scene(s, [
        { x: px(serie.length - 1), y: py(serie[serie.length - 1]), cote: 'd', nom: 'Capital papier', valeur: euros(api, cap), attention: cap < d.trading.capital },
        { x: 40, y: py(d.trading.capital), cote: 'g', nom: 'Départ', valeur: euros(api, d.trading.capital) }
      ]), { vue: 'Capital papier' });

      /* --- Paliers --- */
      var paliers = h('ol', { class: 'liste', id: 'trading-paliers' }, PALIERS.map(function (x, i) {
        return h('li', { class: i === p ? 'actif' : '' }, h('span', { class: 'lt' }, h('b', { text: (i + 1) + '. ' + x[0] }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x[1] ? 'Dès ' + x[1] + ' trades clos' : 'Au départ' })),
          h('span', { class: 'lh' + (i === p ? ' etiquette-orange' : ''), text: i < p ? 'atteint' : i === p ? 'actuel' : '' }));
      }));

      /* --- Proposer, puis signer --- */
      var fActif = h('input', { type: 'text', maxlength: '20', placeholder: 'Indice A', id: 'trade-actif' });
      var sens = 'achat';
      var choixSens = api.choixVue([['achat', 'Achat'], ['vente', 'Vente']], sens, function (v) { sens = v; }, 'Sens');
      var fEntree = h('input', { type: 'number', step: 'any', min: '0', inputmode: 'decimal', id: 'trade-entree', placeholder: '100' });
      var fStop = h('input', { type: 'number', step: 'any', min: '0', inputmode: 'decimal', id: 'trade-stop', placeholder: '98' });
      var fCible = h('input', { type: 'number', step: 'any', min: '0', inputmode: 'decimal', id: 'trade-cible', placeholder: '104' });
      var fRisque = h('input', { type: 'number', step: '0.1', min: '0', max: '5', value: '0.5', inputmode: 'decimal', id: 'trade-risque' });
      var fRaison = h('input', { type: 'text', maxlength: '60', placeholder: 'Rebond sur support' });
      var msg = h('div', { class: 'message-ok', 'aria-live': 'polite', id: 'trade-message' });
      var signature = h('div', { id: 'trade-signature' });
      function montrerSignature() {
        signature.innerHTML = '';
        if (!enAttente) return;
        var mise = capitalActuel(d) * enAttente.risque / 100;
        signature.appendChild(h('div', { class: 'alerte-boite', style: 'margin-top:12px' },
          h('span', { class: 'txt', text: 'Le code accepte. Tu risques ' + euros(api, mise) + ' sur ' + enAttente.actif + '. Signer ?' })));
        signature.appendChild(h('div', { class: 'formulaire', style: 'margin-top:10px' },
          h('button', { class: 'btn plein', type: 'button', text: 'Signer', id: 'trade-signer', onclick: function () {
            enAttente.statut = 'ouvert'; enAttente.t = Date.now(); tr.push(enAttente);
            api.journal('trading', 'Trade papier signé : ' + enAttente.actif); enAttente = null; api.rafraichir();
          } }),
          h('button', { class: 'btn discret', type: 'button', text: 'Annuler', onclick: function () { enAttente = null; montrerSignature(); } })));
      }
      var form = h('form', { class: 'formulaire', id: 'trade-form', onsubmit: function (e) {
        e.preventDefault();
        var o = { id: api.uid(), t: Date.now(), actif: api.couper(fActif.value.trim(), 20) || 'Actif', sens: sens, entree: +fEntree.value, stop: +fStop.value, cible: +fCible.value || 0, risque: +String(fRisque.value).replace(',', '.'), raison: api.couper(fRaison.value.trim(), 60), resultat: 0 };
        if (!(o.entree > 0)) { fEntree.focus(); return; }
        var refus = verifier(api, o);
        if (refus) {
          enAttente = null;
          if (/^Refusé/.test(refus)) { o.statut = 'refuse'; tr.push(o); api.journal('trading', 'Trade papier refusé : ' + refus.replace('Refusé : ', '')); api.rafraichir(); }
          var m = document.getElementById('trade-message'); if (m) { m.className = 'message-attention'; m.textContent = refus; }
          return;
        }
        enAttente = o; msg.className = 'message-ok'; msg.textContent = ''; montrerSignature();
      } }, api.champ('Actif', fActif), h('div', { class: 'champ' }, h('span', { text: 'Sens' }), choixSens), api.champ('Entrée', fEntree, 'court'), api.champ('Stop', fStop, 'court'), api.champ('Cible', fCible, 'court'),
        api.champ('Risque %', fRisque, 'court'), api.champ('Raison', fRaison, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Proposer' }));
      montrerSignature();

      /* --- Trades ouverts : clôturer --- */
      function clore(t, gagne) {
        var mise = capitalActuel(d) * t.risque / 100, r = t.cible && t.stop && t.entree !== t.stop ? Math.abs(t.cible - t.entree) / Math.abs(t.entree - t.stop) : 1.5;
        t.statut = gagne ? 'gagne' : 'perdu'; t.resultat = Math.round(gagne ? mise * r : -mise);
        api.journal('trading', 'Trade papier clos : ' + (gagne ? 'cible' : 'stop')); api.rafraichir();
      }
      var listeOuverts = h('ul', { class: 'liste' }, ouverts.map(function (t) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: t.actif + ' · ' + t.sens }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: 'Entrée ' + api.nombre(t.entree, 2) + ' · risque ' + api.nombre(t.risque, 1) + ' %' })),
          h('button', { class: 'btn petit', type: 'button', text: 'Cible', onclick: function () { clore(t, true); } }),
          h('button', { class: 'btn petit danger', type: 'button', text: 'Stop', onclick: function () { clore(t, false); } }));
      }));
      var refuses = tr.filter(function (t) { return t.statut === 'refuse'; }).length;
      var gagnes = c.filter(function (t) { return t.resultat > 0; }).length;

      api.page(el, {
        scene: h('div', { class: 'page-cote' }, scene, h('p', { class: 'phrase', style: 'margin:0;text-align:center', text: "L'IA propose, le code décide, je signe." })),
        cote: [api.panneau('Mur de risque', 'appliqué par le code', api.chiffres([['Par trade', '0,5 %'], ['Par jour', '2 %'], ['Refusés', refuses]])),
          api.panneau('Paliers', 'palier ' + (p + 1) + ' / 5', paliers),
          api.panneau('Chiffres clés', null, api.chiffres([['Trades clos', c.length], ['Réussite', c.length ? Math.round(gagnes / c.length * 100) : '–', false, c.length ? '%' : ''], ['Ouverts', ouverts.length]]))],
        bas: [api.panneau('Proposer un trade', 'deux temps', form, msg, signature),
          api.panneau('Trades ouverts', api.pluriel(ouverts.length, 'trade', 'trades'), ouverts.length ? listeOuverts : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun trade ouvert.' })),
          h('p', { class: 'texte-aide', text: 'Papier, saisie à la main. Aucun ordre réel, aucune clé.' })]
      });
    }
  });
})();
