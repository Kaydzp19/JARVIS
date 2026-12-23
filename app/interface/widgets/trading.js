/* =====================================================================
   WIDGETS « Trading en papier » et « Business »
   Trading : des prix publics, des règles d'une phrase, aucun argent réel.
   Business : la structure seulement, éteinte.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, t = null, a = null;
  var ui = { occupe: '', idee: null, lecture: '', regle: { famille: 'plus_haut', n: 48, m: 200, seuil: 5, stop: 4, objectif: 12, duree: 72 }, business: null };
  function ici(l) { return l.indexOf(J.vue()) >= 0 || J.vue() === 'accueil'; }
  function lire() { return Pont.appeler('trading').then(function (x) { t = x; if (x.actif) J.api.ajouterWidget('trading', true); if (ici(['w-trading'])) J.rafraichir(); }, function () {}); }
  function lireB() { return Pont.appeler('business').then(function (x) { a = x; if (x.liste.length) J.api.ajouterWidget('business', true); if (ici(['w-business'])) J.rafraichir(); }, function () {}); }
  document.addEventListener('DOMContentLoaded', function () { lire(); lireB(); });
  Pont.ecouter('trading', lire);
  Pont.ecouter('trading-prix', function (x) { ui.lecture = x.paire + ' : ' + J.api.nombre(x.heures, 0) + ' heures lues'; var e = document.getElementById('trading-lecture'); if (e) e.textContent = ui.lecture; });
  function rate(e) { J.dire(String(e), 12000); }
  function faire(nom, cmd, args) {
    if (ui.occupe) return Promise.resolve(null);
    ui.occupe = nom; J.rafraichir();
    return Pont.appeler(cmd, args).then(function (r) { return { r: r }; }, function (e) { rate(e); return null; }).then(function (r) { ui.occupe = ''; ui.lecture = ''; return lire().then(function () { return r; }); });
  }
  function ordre(o) { return Pont.appeler('trading_ordre', { ordre: o }).then(lire, function (e) { rate(e); return lire(); }); }
  var FAMILLES = { moyennes: 'Deux moyennes se croisent', plus_haut: 'Nouveau plus haut', chute: 'Après une chute', hausse: 'Après une hausse', epuise: 'Marché épuisé', volume: 'Volume soudain' };
  function euros(x) { return J.api.nombre(x, 0) + ' €'; }
  function pct(x, n) { return (x > 0 ? '+' : x < 0 ? '−' : '') + J.api.nombre(Math.abs(x) * 100, n == null ? 1 : n) + ' %'; }

  JARVIS.widget({
    id: 'trading', titre: 'Trading en papier', aide: 'Des règles essayées, sans argent réel.',
    info: function () { return t && t.actif ? 'papier' : ''; },
    carte: function (api) {
      if (!t) return { vide: { texte: 'Lecture en cours.' } };
      if (!t.actif) return { vide: { texte: 'Service fermé.', action: 'Ouvrir' } };
      var p = t.idees.filter(function (i) { return i.en_papier; })[0];
      if (p) return { valeur: euros(p.en_papier.capital), unite: 'en papier', ligne: 'Jour ' + p.en_papier.jours + ' sur ' + t.jours, visuel: api.onde(p.en_papier.courbe) };
      return { valeur: t.idees.length, unite: t.idees.length > 1 ? 'règles essayées' : 'règle essayée', ligne: t.panne || 'Aucune acceptée pour l’instant' };
    },
    page: function (el, api) {
      var h = api.h;
      if (!t) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      function b(x, f, c, id) { return h('button', { class: 'btn petit ' + (c || ''), type: 'button', id: id || null, disabled: !!ui.occupe && /plein/.test(c || ''), text: x, onclick: f }); }
      var regles = h('ul', { class: 'liste' }, ['Aucun argent réel : JARVIS n’a ni clé, ni compte, ni bouton d’achat.', 'Risque : ' + api.nombre(t.mur.trade * 100, 1) + ' % par trade, arrêt à −' + api.nombre(t.mur.jour * 100, 0) + ' % par jour. Écrit dans le code.', 'Réglage sur 70 % du passé. Les 30 % restants servent une seule fois.', 'Accepté seulement avec ' + t.verif.trades + ' trades et t > ' + t.verif.t + '.'].map(function (x) { return h('li', {}, h('span', { class: 'lt', text: x })); }));
      if (!t.actif) {
        api.page(el, { scene: api.panneau('Service fermé', null, h('p', { text: 'Ouvert, il lit les prix publics de Coinbase toutes les heures et essaie 5 règles par nuit.' }), h('p', { class: 'texte-aide', text: 'En l’ouvrant, tu acceptes les conditions des données de marché de Coinbase. Je n’ai pas pu les lire à ta place.' }), h('div', { class: 'choix' }, b('Lire les conditions', function () { Pont.appeler('ouvrir_site', { adresse: 'https://www.coinbase.com/legal/market_data' }).then(function (r) { if (r.etat !== 'fait') J.dire(r.message); }, rate); }), b('Ouvrir le service', function () { ordre({ quoi: 'actif', actif: true }); }, 'plein', 'trading-ouvrir'))), cote: [api.panneau('Les règles du jeu', null, regles)] });
        return;
      }
      var lus = t.marches.filter(function (m) { return m.heures; }), gauche = [], R = ui.regle;
      if (!lus.length) gauche.push(api.panneau('Pour commencer', null, h('p', { class: 'phrase', text: 'Il faut 3 ans de prix. Compte environ une minute par paire.' }), h('p', { class: 'texte-aide', id: 'trading-lecture', text: ui.lecture }), h('div', { class: 'choix' }, b(ui.occupe === 'prix' ? 'Lecture…' : 'Lire les prix', function () { faire('prix', 'trading_prix'); }, 'plein', 'trading-prix'))));
      var vue = t.idees.find(function (i) { return i.id === ui.idee; });
      if (vue) {
        var p = vue.en_papier;
        gauche.push(api.panneau('Règle ' + vue.id, vue.intouche.accepte ? 'acceptée' : 'refusée', h('p', { class: 'phrase', text: vue.phrase }), vue.pourquoi ? h('p', { class: 'texte-aide', text: vue.pourquoi }) : null,
          h('div', { class: 'tendances' }, [['Réglage (70 %)', vue.reglage], ['Intouché (30 %)', vue.intouche]].map(function (x) { return h('div', { class: 'tendance' }, h('span', { class: 'etiquette', text: x[0] }), h('span', { class: 'tend-v', text: api.pluriel(x[1].trades, 'trade', 'trades') }), h('span', { class: 'tend-v', text: 't = ' + api.nombre(x[1].t, 1) }), h('span', { class: 'texte-aide', text: pct(x[1].moyenne, 2) })); })),
          vue.intouche.raisons.length ? h('p', { class: 'alerte', text: 'Refusée : ' + vue.intouche.raisons.join(', ') + '.' }) : null, h('p', { class: 'texte-aide', text: api.pluriel(vue.essais, 'réglage voisin essayé', 'réglages voisins essayés') + '. t mesure si le gain moyen peut venir du hasard.' }),
          p ? h('div', {}, h('div', { class: 'etiquette groupe-titre', text: 'En papier, jour ' + p.jours + ' sur ' + t.jours }), api.chiffres([['Capital fictif', euros(p.capital)], ['Résultat', pct(p.capital / t.capital - 1)], ['Trades', p.nombre], ['Refusés par le mur', p.refus]]), p.courbe.length > 2 ? api.courbe(p.courbe) : null, p.ouvertes.map(function (o) { return h('p', { class: 'texte-aide', text: 'Ouverte : ' + o.paire + ', ' + euros(o.montant) + '.' }); }), p.fini ? h('p', { class: 'phrase', text: 'Les 30 jours sont finis. Le résultat est figé.' }) : null) : null,
          h('div', { class: 'choix' }, vue.intouche.accepte && !p ? b('Lancer 30 jours en papier', function () { ordre({ quoi: 'papier', id: vue.id }); }, 'plein') : null, b('Fermer', function () { ui.idee = null; J.rafraichir(); }), api.boutonConfirme('Retirer', 'Oui, retirer', function () { ui.idee = null; ordre({ quoi: 'retirer', id: vue.id }); }))));
      }
      gauche.push(api.panneau('Règles essayées', api.pluriel(t.essais, 'essai en tout', 'essais en tout'), t.idees.length ? h('ul', { class: 'liste' }, t.idees.map(function (i) { return h('li', {}, h('span', { class: 'lt', text: i.phrase }), h('span', { class: i.intouche.accepte ? 'tend-v' : 'texte-aide', text: i.intouche.accepte ? 'acceptée' : 'refusée' }), b('Voir', function () { ui.idee = i.id; J.rafraichir(); })); })) : h('p', { class: 'texte-aide', text: 'Aucune. Presque toutes les règles échouent : c’est normal, et c’est le but.' }),
        lus.length ? h('div', { class: 'choix' }, b(ui.occupe === 'chercher' ? 'Recherche en cours…' : 'Chercher 5 règles maintenant', function () { faire('chercher', 'trading_chercher').then(function (r) { if (r) J.dire(J.api.pluriel(r.r, 'règle essayée', 'règles essayées') + '.'); }); }, 'plein', 'trading-chercher')) : null));
      function champ(nom, cle, pas) { var i = h('input', { type: 'number', step: String(pas || 1), min: '1', id: 'regle-' + cle, value: String(R[cle]), onchange: function () { R[cle] = +i.value; } }); return api.champ(nom, i, 'court'); }
      var f = h('select', { id: 'regle-famille', onchange: function () { R.famille = f.value; J.rafraichir(); } }, t.familles.map(function (k) { return h('option', { value: k, selected: R.famille === k, text: FAMILLES[k] }); }));
      if (lus.length) gauche.push(api.panneau('Ta règle', 'heures et %', h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); faire('essai', 'trading_essayer', { regle: Object.assign({}, R, { n: Math.round(R.n), m: Math.round(R.m), duree: Math.round(R.duree) }) }).then(function (r) { if (r) { ui.idee = r.r; J.rafraichir(); } }); } },
        api.champ('Quand', f), champ('Heures', 'n'), R.famille === 'moyennes' ? champ('Moyenne longue', 'm') : null, ['chute', 'hausse', 'epuise', 'volume'].indexOf(R.famille) >= 0 ? champ('Seuil', 'seuil', 0.5) : null, champ('Stop %', 'stop', 0.5), champ('Objectif %', 'objectif', 0.5), champ('Durée h', 'duree'), h('button', { class: 'btn plein', type: 'submit', disabled: !!ui.occupe, text: ui.occupe === 'essai' ? 'Essai…' : 'Essayer' }))));
      var fr = t.frais;
      function frais(cle, nom) { var i = h('input', { type: 'number', step: '0.05', min: '0.01', value: String(fr[cle]), onchange: function () { var x = Object.assign({}, fr); x[cle] = +i.value; ordre({ quoi: 'frais', frais: x }); } }); return api.champ(nom, i, 'court'); }
      api.page(el, { scene: h('div', { class: 'pile' }, gauche), cote: [
        api.panneau('Les prix', t.lu ? 'lus à ' + api.heure(new Date(t.lu).getTime()) : null, t.panne ? h('p', { class: 'alerte', text: t.panne }) : null, lus.map(function (m) { var g = h('div', { class: 'tend-courbe' }); g.innerHTML = api.onde(m.courbe); return h('div', { class: 'tendance prix' }, h('span', { class: 'etiquette', text: m.paire }), h('span', { class: 'tend-v', text: api.nombre(m.dernier, m.dernier < 10 ? 3 : 0) + ' €' }), g, h('span', { class: m.trous ? 'alerte' : 'texte-aide', text: m.trous ? api.pluriel(m.manquantes, 'heure absente', 'heures absentes') : 'complet' })); }), h('p', { class: 'texte-aide', text: 'Une heure absente n’est jamais inventée : la règle se tait.' })),
        api.panneau('Les règles du jeu', null, regles),
        api.panneau('Réglages', null, h('div', { class: 'choix' }, t.paires.map(function (x) { return h('button', { class: 'btn petit' + (x.active ? ' plein' : ''), type: 'button', 'aria-pressed': String(x.active), text: x.nom, onclick: function () { ordre({ quoi: 'paire', paire: x.nom, active: !x.active }); } }); })), h('div', { class: 'formulaire' }, frais('frais', 'Frais %'), frais('glissement', 'Glissement %')), h('div', { class: 'choix' }, api.boutonConfirme('Fermer le service', 'Oui, fermer', function () { ordre({ quoi: 'actif', actif: false }); })))
      ] });
    }
  });

  JARVIS.widget({
    id: 'business', titre: 'Business', aide: 'Une équipe par business. Éteint.',
    info: function () { return 'éteint'; },
    carte: function (api) { return !a ? { vide: { texte: 'Lecture en cours.' } } : a.liste.length ? { valeur: a.liste.length, unite: 'business', ligne: 'Préparé, éteint' } : { vide: { texte: 'Aucun business.', action: 'Préparer' } }; },
    page: function (el, api) {
      var h = api.h;
      if (!a) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lireB(); return; }
      function agir(o) { return Pont.appeler('business_ordre', { ordre: o }).then(function () { return lireB().then(function () { return true; }); }, function (e) { rate(e); return false; }); }
      var nom = h('input', { type: 'text', maxlength: '60', id: 'business-nom' }), but = h('input', { type: 'text', maxlength: '400', id: 'business-but', placeholder: 'Ce qu’il vend, à qui' });
      var x = a.liste.find(function (y) { return y.id === ui.business; }) || a.liste[0], gauche = [];
      if (x) {
        var c = h('textarea', { id: 'business-contexte', rows: '10', 'aria-label': 'Contexte' }); c.value = x.contexte;
        gauche.push(api.panneau(x.nom, x.but || null, h('p', { class: 'texte-aide', text: 'Son équipe ne connaîtra que ce texte. Rien des autres business, ni de tes notes.' }), c, h('div', { class: 'choix' }, h('button', { class: 'btn plein', type: 'button', text: 'Garder', onclick: function () { agir({ quoi: 'contexte', id: x.id, texte: c.value }).then(function (ok) { if (ok) J.dire('Gardé.'); }); } }))));
        if (x.envois.length) gauche.push(api.panneau('À envoyer', api.pluriel(x.envois.length, 'message', 'messages'), x.envois.map(function (e) { return h('div', { class: 'mail' }, h('div', { class: 'texte-aide', text: e.vers }), h('p', { class: 'texte-brut', text: e.texte })); }), h('div', { class: 'choix' }, [['Accepter le lot', true, 'btn plein'], ['Refuser le lot', false, 'btn']].map(function (k) { return h('button', { class: k[2], type: 'button', text: k[0], onclick: function () { agir({ quoi: 'lot', id: x.id, envois: x.envois.map(function (e) { return e.id; }), oui: k[1] }); } }); }))));
      }
      gauche.push(api.panneau('Préparer un business', null, h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); agir({ quoi: 'creer', nom: nom.value, but: but.value }).then(function (ok) { if (ok) { ui.business = a.liste[a.liste.length - 1].id; J.rafraichir(); } }); } }, api.champ('Nom', nom), api.champ('But', but), h('button', { class: 'btn', type: 'submit', id: 'business-creer', text: 'Créer' }))));
      api.page(el, { scene: h('div', { class: 'pile' }, gauche), cote: [
        api.panneau('État', 'éteint', h('p', { class: 'alerte', text: a.pourquoi }), h('p', { class: 'texte-aide', text: 'Tu peux préparer les textes. Aucun agent ne travaille.' })),
        a.liste.length > 1 ? api.panneau('Tes business', null, h('div', { class: 'choix' }, a.liste.map(function (y) { return h('button', { class: 'btn petit' + (y === x ? ' plein' : ''), type: 'button', text: y.nom, onclick: function () { ui.business = y.id; J.rafraichir(); } }); }))) : null,
        api.panneau('L’équipe prévue', 'par business', h('ul', { class: 'liste' }, a.equipe.map(function (e) { return h('li', {}, h('span', { class: 'lt', text: e.nom + ' : ' + e.role })); })))
      ].filter(Boolean) });
    }
  });
})();
