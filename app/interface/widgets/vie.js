/* =====================================================================
   WIDGETS « Carnet », « Sport », « Maxxing », « Réflexion », « Mon dossier »
   Tout vient du module Vie de l'application : rien n'est inventé ici.
   Une mesure qui manque n'est pas dessinée. Rien de tout cela ne quitte le PC.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, v = null, dossier = null;
  var PAGES = ['carnet', 'sport', 'maxxing', 'reflexion', 'dossier'];
  var ui = { moment: null, matin: {}, soir: {}, libre: '', periode: 'semaine', occupe: '', questions: null, objectif: null, brouillon: null, comp: null, pensee: '', clair: null, garder: {}, montre: false };

  function ici() { return PAGES.some(function (p) { return J.vue() === 'w-' + p; }) || J.vue() === 'accueil'; }
  function lire() {
    return Pont.appeler('vie').then(function (x) {
      v = x;
      if (Object.keys(x.jours).some(function (j) { return x.jours[j].matin || x.jours[j].soir || x.jours[j].libre.length; })) J.api.ajouterWidget('carnet', true);
      if (x.seances.length) J.api.ajouterWidget('sport', true);
      if (x.objectifs.length) J.api.ajouterWidget('maxxing', true);
      if (ici()) J.rafraichir();
    }, function () {});
  }
  function rate(e) { J.dire(String(e), 12000); }
  function ordre(o) { return Pont.appeler('vie_ordre', { ordre: o }).then(function () { return lire().then(function () { return true; }); }, function (e) { rate(e); return false; }); }
  function travail(nom, t) {
    if (ui.occupe) return Promise.resolve(null);
    ui.occupe = nom; J.rafraichir();
    return Pont.appeler('vie_travail', { travail: t }).then(function (r) { ui.occupe = ''; return lire().then(function () { return { valeur: r }; }); }, function (e) { ui.occupe = ''; rate(e); return lire().then(function () { return null; }); });
  }
  J.vie = { lire: lire, etat: function () { return v; }, travail: travail };
  document.addEventListener('DOMContentLoaded', lire);
  Pont.ecouter('vie', lire);

  var h = function () { return J.api.h.apply(null, arguments); };
  function b(t, f, c, id) { return h('button', { class: 'btn petit ' + (c || ''), type: 'button', id: id || null, disabled: !!ui.occupe && /plein/.test(c || ''), text: t, onclick: f }); }
  function un(x, u) { return J.api.nombre(x, Math.abs(x) >= 100 ? 0 : 1) + (u ? (u[0] === '/' ? u : ' ' + u) : ''); }
  function attendre(el) { if (v) return false; el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return true; }
  function liste(l, vide) { return l.length ? h('ul', { class: 'liste' }, l) : h('p', { class: 'texte-aide', text: vide }); }
  /* De 1 à 5, en un clic */
  function echelle(nom, valeur, change) {
    return h('div', { class: 'champ' }, h('span', { text: nom }), h('div', { class: 'segment cinq', role: 'group', 'aria-label': nom + ', de 1 à 5' }, [1, 2, 3, 4, 5].map(function (n) {
      return h('button', { type: 'button', class: valeur === n ? 'actif' : '', 'aria-pressed': String(valeur === n), 'data-n': nom + n, text: String(n), onclick: function () { change(n); J.rafraichir(); } });
    })));
  }
  function zone(id, aide, valeur, change, lignes) { var t = h('textarea', { id: id, rows: String(lignes || 2), placeholder: aide, 'aria-label': aide, oninput: function () { change(t.value); } }); t.value = valeur || ''; return t; }

  /* ================= CARNET ================= */
  function jourDe(k) { return (v && v.jours[k]) || { matin: null, soir: null, libre: [], auto: {} }; }
  function tendance(cle, r) { return r.tendances.find(function (t) { return t.cle === cle; }); }
  JARVIS.widget({
    id: 'carnet', titre: 'Carnet', aide: 'Un point le matin, un le soir.',
    info: function (api) { return v ? api.pluriel(v.semaine.remplis, 'jour sur 7', 'jours sur 7') : ''; },
    carte: function (api) {
      if (!v) return { vide: { texte: 'Lecture en cours.' } };
      var j = jourDe(api.auj()), e = tendance('energie', v.semaine), soir = new Date().getHours() >= 18;
      var manque = !j.matin && !soir ? 'Point du matin' : soir && !j.soir ? 'Point du soir' : '';
      if (!e) return { vide: { texte: manque ? manque + ' à faire.' : 'Point fait.', action: manque ? 'Remplir' : 'Ouvrir' } };
      return { valeur: api.nombre(e.moyenne, 1), unite: 'énergie sur 5', attention: !!manque, ligne: manque ? manque + ' à faire' : 'Fait pour aujourd’hui', visuel: api.onde(e.serie) };
    },
    page: function (el, api) {
      if (attendre(el)) return;
      var a = api.auj(), j = jourDe(a), heure = new Date().getHours();
      if (!ui.moment) ui.moment = heure >= 17 || heure < 4 ? 'soir' : 'matin';
      function onglet(n, t) { return h('button', { type: 'button', class: ui.moment === n ? 'actif' : '', 'aria-pressed': String(ui.moment === n), text: t, onclick: function () { ui.moment = n; J.rafraichir(); } }); }
      var x = ui.moment === 'matin' ? Object.assign({}, j.matin, ui.matin) : Object.assign({}, j.soir, ui.soir), corps;
      if (ui.moment === 'matin') {
        var montre = j.auto.sommeil, som = h('input', { type: 'number', id: 'carnet-sommeil', min: '0', max: '24', step: '0.25', value: x.sommeil == null ? '' : String(x.sommeil), oninput: function () { ui.matin.sommeil = som.value === '' ? null : +som.value; } });
        corps = [h('div', { class: 'formulaire' }, echelle('Énergie', x.energie, function (n) { ui.matin.energie = n; }), echelle('Humeur', x.humeur, function (n) { ui.matin.humeur = n; }), montre ? null : api.champ('Heures dormies', som, 'court')),
          montre ? h('p', { class: 'texte-aide', text: 'Sommeil lu dans Apple Santé : ' + un(montre, 'h') + '.' }) : null,
          zone('carnet-intention', 'Ce qui compte aujourd’hui (facultatif)', x.intention, function (t) { ui.matin.intention = t; })];
      } else if (ui.moment === 'soir') {
        corps = [h('div', { class: 'formulaire' }, echelle('Énergie', x.energie, function (n) { ui.soir.energie = n; }), echelle('Humeur', x.humeur, function (n) { ui.soir.humeur = n; })),
          zone('carnet-bien', 'Ce qui s’est bien passé', x.bien, function (t) { ui.soir.bien = t; }), zone('carnet-dur', 'Ce qui a été difficile', x.dur, function (t) { ui.soir.dur = t; }), zone('carnet-demain', 'Pour demain', x.demain, function (t) { ui.soir.demain = t; })];
      } else corps = [zone('carnet-libre', 'Écris ce que tu veux', ui.libre, function (t) { ui.libre = t; }, 7)];
      function garder() {
        if (ui.moment === 'libre') return ordre({ quoi: 'ecrire', texte: ui.libre }).then(function (ok) { if (ok) { ui.libre = ''; J.rafraichir(); } });
        if (!x.energie || !x.humeur) return rate('Choisis ton énergie et ton humeur.');
        var m = ui.moment, p = Object.assign({}, m === 'matin' ? j.matin : j.soir, ui[m]), o = { quoi: m };
        o[m] = m === 'matin' ? { energie: p.energie, humeur: p.humeur, sommeil: p.sommeil == null ? null : p.sommeil, intention: p.intention || '' } : { energie: p.energie, humeur: p.humeur, bien: p.bien || '', dur: p.dur || '', demain: p.demain || '' };
        ordre(o).then(function (ok) { if (ok) { ui[m] = {}; J.dire('Gardé.'); J.rafraichir(); } });
      }
      var point = api.panneau('Aujourd’hui', null, h('div', { class: 'segment', role: 'group', 'aria-label': 'Moment' }, onglet('matin', 'Matin'), onglet('soir', 'Soir'), onglet('libre', 'Texte libre')), h('div', { class: 'pile carnet-point' }, corps),
        h('div', { class: 'choix' }, b(ui.moment !== 'libre' && j[ui.moment] ? 'Changer' : 'Garder', garder, 'plein', 'carnet-garder')));

      /* Ce qui se remplit seul : seulement ce qui est vraiment mesuré */
      var auto = v.suivis.filter(function (s) { return j.auto[s[0]] != null; }).map(function (s) { return [s[1], un(j.auto[s[0]], ''), false, s[2] && s[2][0] !== '/' ? s[2] : null]; });
      var r = v[ui.periode], couleurs = { energie: TEINTE.hex.orange };
      var rapport = api.panneau(ui.periode === 'semaine' ? '7 derniers jours' : '30 derniers jours', api.pluriel(r.remplis, 'jour noté', 'jours notés'),
        h('div', { class: 'segment', role: 'group', 'aria-label': 'Période' }, [['semaine', 'Semaine'], ['mois', 'Mois']].map(function (p) { return h('button', { type: 'button', class: ui.periode === p[0] ? 'actif' : '', 'aria-pressed': String(ui.periode === p[0]), text: p[1], onclick: function () { ui.periode = p[0]; J.rafraichir(); } }); })),
        r.tendances.length ? h('div', { class: 'tendances' }, r.tendances.map(function (t) {
          var e = t.avant == null || !t.avant ? null : Math.round((t.moyenne / t.avant - 1) * 100), g = h('div', { class: 'tend-courbe' }); g.innerHTML = api.onde(t.serie, couleurs[t.cle]);
          return h('div', { class: 'tendance' }, h('span', { class: 'etiquette', text: t.nom }), h('span', { class: 'tend-v', text: un(t.moyenne, t.unite) }), g, h('span', { class: 'texte-aide', text: e == null ? api.pluriel(t.n, 'jour', 'jours') : Math.abs(e) < 5 ? 'stable' : (e > 0 ? '+' : '−') + Math.abs(e) + ' %' }));
        })) : h('p', { class: 'texte-aide', text: 'Il faut 3 jours remplis pour une moyenne.' }),
        r.liens.map(function (l) { return h('p', { text: l.phrase }); }), h('p', { class: 'texte-aide', text: 'Calculé par du code. Ce n’est pas un avis médical.' }));

      var jours = Object.keys(v.jours).sort().reverse().filter(function (k) { var y = v.jours[k]; return y.matin || y.soir || y.libre.length; }).slice(0, 30);
      var frise = api.panneau('Le fil', null, jours.length ? jours.map(function (k) {
        var y = v.jours[k];
        return h('div', { class: 'carnet-jour' }, h('div', { class: 'etiquette groupe-titre', text: api.jourMoyen(k) }),
          y.matin ? h('p', {}, h('span', { class: 'jm', text: 'Matin ' }), 'énergie ' + y.matin.energie + ', humeur ' + y.matin.humeur + (y.matin.intention ? '. ' + y.matin.intention : '')) : null,
          y.libre.map(function (l, i) { return h('div', { class: 'carnet-libre' }, h('p', {}, h('span', { class: 'jm', text: api.heure(new Date(l.t).getTime()) + ' ' }), l.texte), api.boutonConfirme('Effacer', 'Oui, effacer', function () { ordre({ quoi: 'libre_retirer', jour: k, numero: i }); })); }),
          y.soir ? h('p', {}, h('span', { class: 'jm', text: 'Soir ' }), 'énergie ' + y.soir.energie + ', humeur ' + y.soir.humeur + [['bien', 'Bien'], ['dur', 'Difficile'], ['demain', 'Demain']].filter(function (c) { return y.soir[c[0]]; }).map(function (c) { return '. ' + c[1] + ' : ' + y.soir[c[0]]; }).join('')) : null);
      }) : h('p', { class: 'texte-aide', text: 'Rien pour l’instant.' }));

      var g = v.reglages;
      api.page(el, { scene: h('div', { class: 'pile' }, point, rapport), cote: [
        v.conseil ? api.panneau('Conseil du jour', null, h('p', { class: 'phrase', text: v.conseil }), v.raisons.map(function (t) { return h('p', { class: 'texte-aide', text: api.majuscule(t) + '.' }); })) : null,
        api.panneau('Rempli tout seul', null, auto.length ? api.chiffres(auto) : h('p', { class: 'texte-aide', text: 'Tâches, notes, sport et santé s’ajoutent ici dès qu’il y en a.' })),
        frise,
        api.panneau('Réglage', null, b('Une note par jour dans « Carnet » : ' + (g.note_du_jour ? 'oui' : 'non'), function () { ordre({ quoi: 'regler', reglages: Object.assign({}, g, { note_du_jour: !g.note_du_jour }) }); }, g.note_du_jour ? 'plein' : ''),
          h('p', { class: 'texte-aide', text: 'Coupé, ton carnet reste seulement dans JARVIS. Allumé, il est aussi dans ton coffre, donc dans iCloud.' }))
      ].filter(Boolean) });
    }
  });

  /* ================= SPORT ET SANTÉ ================= */
  var RECUP = { inconnue: 'Pas assez de mesures', basse: 'Basse', normale: 'Normale', haute: 'Haute' };
  JARVIS.widget({
    id: 'sport', titre: 'Sport et santé', aide: 'Séances, charge, récupération.',
    info: function () { return ''; },
    carte: function (api) {
      if (!v) return { vide: { texte: 'Lecture en cours.' } };
      if (!v.seances.length) return { vide: { texte: 'Aucune séance.', action: 'Ajouter' } };
      var s = v.sport.semaines;
      return { valeur: s[7].seances, unite: s[7].seances > 1 ? 'séances cette semaine' : 'séance cette semaine', attention: v.recuperation === 'basse', ligne: v.recuperation === 'inconnue' ? api.nombre(s[7].minutes, 0) + ' minutes' : 'Récupération ' + RECUP[v.recuperation].toLowerCase(), visuel: api.onde(s.map(function (x) { return x.minutes; })) };
    },
    page: function (el, api) {
      if (attendre(el)) return;
      var s = v.sport, m = v.motra, sa = v.sante, g = v.reglages;
      var nom = h('input', { type: 'text', maxlength: '80', id: 'sport-nom', placeholder: 'Course, musculation…' }), min = h('input', { type: 'number', min: '1', max: '600', id: 'sport-minutes' }), jour = h('input', { type: 'date', value: api.auj(), max: api.auj(), id: 'sport-jour' });
      var dates = s.semaines.map(function (x) { var d = api.versJour(x.lundi); return d.getDate() + '/' + (d.getMonth() + 1); });
      function quand(t) { return t ? api.jourMoyen(api.jourDe(new Date(t).getTime())) + ' à ' + api.heure(new Date(t).getTime()) : 'jamais'; }
      api.page(el, { scene: h('div', { class: 'pile' },
        api.panneau('8 dernières semaines', 'minutes', api.barres(s.semaines.map(function (x) { return Math.round(x.minutes); }), dates, { attention: [7] }),
          api.chiffres([['Récupération', RECUP[v.recuperation], v.recuperation === 'basse'], ['Charge', s.charge == null ? 'Il faut 4 semaines' : '× ' + api.nombre(s.charge, 1), s.charge >= 1.5], ['Semaines actives', s.regularite + '/8']]),
          v.conseil ? h('p', { class: 'phrase', text: v.conseil }) : null, h('p', { class: 'texte-aide', text: 'Charge : tes 7 derniers jours comparés à ta moyenne des 4 semaines d’avant. Récupération : comparée à toi-même. Pas un avis médical.' })),
        v.retours.length ? api.panneau('Après tes séances', null, liste(v.retours.slice(0, 5).map(function (r) { return h('li', {}, h('span', { class: 'lh', text: api.jourCourt(api.jourDe(r.t)) }), h('span', { class: 'lt', text: r.texte })); }))) : null,
        s.records.length ? api.panneau('Tes meilleures charges', 'force estimée', h('div', { class: 'tendances' }, s.records.slice(0, 12).map(function (r) { var c = h('div', { class: 'tend-courbe' }); c.innerHTML = api.onde(r.courbe.map(function (p) { return p[1]; }));
          return h('div', { class: 'tendance' }, h('span', { class: 'etiquette', text: r.exercice }), h('span', { class: 'tend-v', text: api.nombre(r.kg, 1) + ' kg × ' + api.nombre(r.reps, 0) }), c, h('span', { class: 'texte-aide', text: api.jourCourt(r.jour) })); }))) : null,
        api.panneau('Séances', api.pluriel(v.seances.length, 'séance', 'séances'), liste(v.seances.map(function (x) {
          return h('li', {}, h('span', { class: 'lh', text: api.jourCourt(api.jourDe(x.debut)) }), h('span', { class: 'lt', text: x.nom + ' · ' + api.nombre(x.minutes, 0) + ' min' + (x.volume ? ' · ' + api.nombre(x.volume, 0) + ' kg' : '') }),
            x.source === 'main' ? b('Retirer', function () { ordre({ quoi: 'seance_retirer', id: x.id }); }, 'discret') : h('span', { class: 'texte-aide', text: x.source === 'motra' ? 'Motra' : 'Apple Santé' })); }), 'Aucune séance.'))),
      cote: [
        api.panneau('Ajouter une séance', null, h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); ordre({ quoi: 'seance_ajouter', nom: nom.value, minutes: +min.value, jour: jour.value }).then(function (ok) { if (ok) ['sport-nom', 'sport-minutes'].forEach(function (i) { var c = document.getElementById(i); if (c) c.value = ''; }); }); } },
          api.champ('Sport', nom), api.champ('Minutes', min, 'court'), api.champ('Jour', jour, 'court'), h('button', { class: 'btn plein', type: 'submit', id: 'sport-ajouter', text: 'Ajouter' }))),
        api.panneau('Motra', m.relie ? 'relié' : 'pas relié', h('p', { class: 'texte-aide', text: m.relie ? 'Lu : ' + quand(m.lu) + '. Une fois par nuit, en lecture seule.' : 'Tes séances détaillées, en lecture seule. Motra demande son abonnement Pro pour cela.' }), m.panne ? h('p', { class: 'alerte', text: m.panne }) : null,
          h('div', { class: 'choix' }, m.relie ? [b(ui.occupe === 'motra' ? 'Lecture…' : 'Lire maintenant', function () { travail('motra', { quoi: 'motra' }); }, 'plein'), api.boutonConfirme('Oublier', 'Oui, oublier', function () { ordre({ quoi: 'motra_oublier' }); })]
            : b(ui.occupe === 'motra' ? 'Connecte-toi dans ton navigateur…' : 'Relier Motra', function () { travail('motra', { quoi: 'motra_relier' }); }, 'plein', 'motra-relier')),
          b('Poids sans unité lus en ' + (g.motra_livres ? 'livres' : 'kilos'), function () { ordre({ quoi: 'regler', reglages: Object.assign({}, g, { motra_livres: !g.motra_livres }) }); }, 'discret')),
        api.panneau('Apple Santé', g.dossier_sante ? 'allumé' : 'coupé', h('p', { class: 'texte-aide', text: g.dossier_sante ? 'Lu : ' + quand(sa.lu) + '. Dossier : ' + g.dossier_sante : 'Sur l’iPhone : Santé, ta photo, « Exporter toutes les données ». Enregistre le fichier dans un dossier d’iCloud Drive, puis choisis ce dossier ici.' }),
          sa.attend ? h('p', { class: 'texte-aide', text: api.pluriel(sa.attend, 'fichier pas encore descendu', 'fichiers pas encore descendus') + ' d’iCloud.' }) : null, sa.panne ? h('p', { class: 'alerte', text: sa.panne }) : null,
          h('div', { class: 'choix' }, b(g.dossier_sante ? 'Changer de dossier' : 'Choisir le dossier', function () { Pont.appeler('vie_dossier').then(function (d) { if (d) ordre({ quoi: 'regler', reglages: Object.assign({}, g, { dossier_sante: d }) }).then(function () { travail('sante', { quoi: 'sante' }); }); }, rate); }, g.dossier_sante ? '' : 'plein'),
            g.dossier_sante ? [b(ui.occupe === 'sante' ? 'Lecture…' : 'Lire maintenant', function () { travail('sante', { quoi: 'sante' }); }), b('Couper', function () { ordre({ quoi: 'regler', reglages: Object.assign({}, g, { dossier_sante: '' }) }); }, 'discret')] : null))
      ] });
    }
  });

  /* ================= MAXXING ================= */
  function valides() { return v.objectifs.filter(function (o) { return o.valide; }); }
  function ouvrirObjectif(o) { ui.objectif = o.id; ui.brouillon = o.valide ? null : JSON.parse(JSON.stringify(o)); J.rafraichir(); }
  var TERMES = { court: 'Court terme', moyen: 'Moyen terme', long: 'Long terme' };
  JARVIS.widget({
    id: 'maxxing', titre: 'Maxxing', aide: 'Tes objectifs et tes compétences.',
    info: function (api) { return v ? api.pluriel(valides().length, 'objectif', 'objectifs') : ''; },
    carte: function (api) {
      if (!v) return { vide: { texte: 'Lecture en cours.' } };
      var att = v.objectifs.length - valides().length, r = v.radar;
      if (!r.length) return { vide: { texte: att ? 'Un scénario attend ton accord.' : 'Aucun objectif.', action: att ? 'Lire' : 'Commencer' } };
      var moy = Math.round(r.reduce(function (a, x) { return a + x.maintenant; }, 0) / r.length);
      return { valeur: moy, unite: '%', attention: att > 0, ligne: att ? 'Un scénario attend ton accord' : api.pluriel(r.length, 'compétence', 'compétences'), visuel: r.length >= 3 ? api.radar(r.map(function (x) { return { nom: x.nom, pct: x.maintenant }; })) : '' };
    },
    page: function (el, api) {
      if (attendre(el)) return;
      var gauche = [], cote = [];
      /* L'entretien */
      if (ui.questions) {
        var q = ui.questions, n = q.n, champ = zone('max-reponse', 'Ta réponse', q.r[n], function (t) { q.r[n] = t; }, 4);
        gauche.push(api.panneau('Question ' + (n + 1) + ' sur ' + v.questions.length, q.domaine, h('p', { class: 'phrase', text: v.questions[n] }), champ, h('div', { class: 'choix' },
          n ? b('Retour', function () { q.n--; J.rafraichir(); }) : null,
          n < v.questions.length - 1 ? b('Suivant', function () { if (!n && !(q.r[0] || '').trim()) return rate('Dis d’abord quel est ton objectif.'); q.n++; J.rafraichir(); }, 'plein', 'max-suivant')
            : b(ui.occupe === 'objectif' ? 'L’IA écrit ton scénario…' : 'Écrire le scénario', function () { travail('objectif', { quoi: 'objectif', domaine: q.domaine, reponses: v.questions.map(function (_, i) { return q.r[i] || ''; }) }).then(function (r) { if (r) { ui.questions = null; ouvrirObjectif(v.objectifs.find(function (o) { return o.id === r.valeur; })); } }); }, 'plein', 'max-ecrire'),
          b('Abandonner', function () { ui.questions = null; J.rafraichir(); }, 'discret')), h('p', { class: 'texte-aide', text: 'Tes réponses restent sur ce PC.' })));
      } else cote.push(api.panneau('Nouvel objectif', '5 questions', h('div', { class: 'choix' }, v.domaines.map(function (d) { return b(d, function () { ui.questions = { domaine: d, n: 0, r: [] }; ui.objectif = null; J.rafraichir(); }); }))));

      var o = v.objectifs.find(function (x) { return x.id === ui.objectif; });
      if (o && !o.valide) {
        /* La proposition : tout se corrige avant de dire oui */
        var p = ui.brouillon && ui.brouillon.id === o.id ? ui.brouillon : (ui.brouillon = JSON.parse(JSON.stringify(o)));
        var texte = function (objet, cle, id, aide) { var i = h('input', { type: 'text', maxlength: '160', id: id, 'aria-label': aide, oninput: function () { objet[cle] = i.value; } }); i.value = objet[cle]; return i; };
        gauche.push(api.panneau('Scénario proposé', o.domaine, h('div', { class: 'formulaire' }, api.champ('Objectif', texte(p, 'titre', 'max-titre', 'Objectif')), api.champ('Projet', texte(p, 'projet', 'max-projet', 'Projet'))), zone('max-scenario', 'Scénario', p.scenario, function (t) { p.scenario = t; }, 4),
          h('div', { class: 'etiquette groupe-titre', text: 'Jalons' }), p.jalons.map(function (j, i) { return h('div', { class: 'ligne-champ' }, h('span', { class: 'texte-aide', text: TERMES[j.terme] }), texte(j, 'quoi', 'max-j' + i, 'Jalon'), b('Retirer', function () { p.jalons.splice(i, 1); J.rafraichir(); }, 'discret')); }),
          p.competences.map(function (c, i) { return h('div', {}, h('div', { class: 'ligne-champ' }, h('span', { class: 'etiquette', text: 'Compétence' }), texte(c, 'nom', 'max-c' + i, 'Compétence'), b('Retirer', function () { p.competences.splice(i, 1); J.rafraichir(); }, 'discret')),
            c.paliers.map(function (x, k) { return h('div', { class: 'ligne-champ' }, h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', checked: x.depart, onchange: function () { x.depart = this.checked; } }), 'déjà acquis'), texte(x, 'quoi', 'max-p' + i + '-' + k, 'Palier')); })); }),
          h('div', { class: 'choix' }, b('Valider', function () { ordre({ quoi: 'objectif_garder', objectif: p }).then(function (ok) { if (ok) { ui.brouillon = null; J.rafraichir(); } }); }, 'plein', 'max-valider'), api.boutonConfirme('Jeter', 'Oui, jeter', function () { ui.objectif = null; ordre({ quoi: 'objectif_retirer', id: o.id }); })),
          h('p', { class: 'texte-aide', text: 'Écrit par l’IA du PC, d’après tes réponses. Rien ne compte avant ton clic.' })));
      } else if (o) {
        gauche.push(api.panneau(o.titre, o.projet || o.domaine, h('p', { text: o.scenario }), ['court', 'moyen', 'long'].map(function (t) {
          var l = o.jalons.map(function (j, i) { return [j, i]; }).filter(function (x) { return x[0].terme === t; });
          return l.length ? h('div', {}, h('div', { class: 'etiquette groupe-titre', text: TERMES[t] }), l.map(function (x) { return h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', checked: !!x[0].fait, onchange: function () { ordre({ quoi: 'jalon', id: o.id, numero: x[1], fait: this.checked }); } }), x[0].quoi); })) : null;
        }), h('div', { class: 'choix' }, b('Fermer', function () { ui.objectif = null; J.rafraichir(); }, 'discret'), api.boutonConfirme('Supprimer', 'Oui, supprimer', function () { ui.objectif = null; ordre({ quoi: 'objectif_retirer', id: o.id }); }))));
        o.competences.forEach(function (c) {
          var r = v.radar.find(function (x) { return x.id === c.id; });
          gauche.push(api.panneau(r.nom, r.maintenant + ' %', api.jauges([['Départ', r.depart], ['Aujourd’hui', r.maintenant]]), c.paliers.map(function (x, i) { return h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', checked: !!x.fait || x.depart, onchange: function () { ordre({ quoi: 'palier', id: c.id, numero: i, fait: this.checked }); } }), x.quoi); }),
            h('div', { class: 'choix' }, h('span', { class: 'texte-aide', text: 'Pratique : ' + (r.minutes >= 60 ? api.nombre(r.minutes / 60, 1) + ' h' : r.minutes + ' min') }), [15, 30, 60].map(function (m) { return b('+ ' + m + ' min', function () { ordre({ quoi: 'pratique', id: c.id, minutes: m }); }); }),
              c.pratique.some(function (x) { return x.jour === api.auj(); }) ? b('Retirer la dernière', function () { ordre({ quoi: 'pratique_retirer', id: c.id }); }, 'discret') : null)));
        });
      } else if (!ui.questions) {
        var R = v.radar;
        if (R.length >= 3) { var sc = h('div', {}); gauche.push(api.panneau('Radar', 'orange : ton départ', sc)); J.sceneModele(sc, 'radar', { axes: R.map(function (x) { return x.nom.replace(/ maxxing$/i, ''); }), valeurs: R.map(function (x) { return x.maintenant; }), cible: R.map(function (x) { return x.depart; }) }, { hauteur: 420 }); }
        gauche.push(R.length ? api.panneau('Compétences', 'chemin parcouru', v.domaines.filter(function (d) { return R.some(function (x) { return x.domaine === d; }); }).map(function (d) {
          return h('div', {}, h('div', { class: 'etiquette groupe-titre', text: d }), api.jauges(R.filter(function (x) { return x.domaine === d; }).map(function (x) { return [x.nom, x.maintenant, x.maintenant + ' % (+' + Math.max(0, x.maintenant - x.depart) + ')']; }))); }))
          : api.panneau('Commencer', null, h('p', { class: 'phrase', text: 'Choisis un domaine à droite.' }), h('p', { class: 'texte-aide', text: '5 questions, puis un seul scénario réaliste. Tu corriges et tu valides.' })));
      }
      cote.unshift(v.objectifs.length ? api.panneau('Tes objectifs', null, liste(v.objectifs.map(function (x) { return h('li', {}, h('span', { class: 'lt', text: x.titre }), b(x.valide ? 'Ouvrir' : 'À valider', function () { ui.questions = null; ouvrirObjectif(x); }, x.valide ? '' : 'attention')); }))) : null);
      if (v.conseil) cote.push(api.panneau('Aujourd’hui', null, h('p', { text: v.conseil })));
      if (v.realisations.length) cote.push(api.panneau('Réalisations', api.pluriel(v.realisations.length, 'réussite', 'réussites'), liste(v.realisations.slice(0, 15).map(function (x) { return h('li', {}, h('span', { class: 'lh', text: api.jourCourt(x.jour) }), h('span', { class: 'lt', text: x.quoi })); }))));
      api.page(el, { scene: h('div', { class: 'pile' }, gauche), cote: cote.filter(Boolean) });
    }
  });

  /* ================= RÉFLEXION ================= */
  JARVIS.widget({
    id: 'reflexion', titre: 'Réflexion', aide: 'Tes pensées, mises au clair.',
    info: function (api) { return api.pluriel(notesDe(api).length, 'pensée', 'pensées'); },
    carte: function (api) { var l = notesDe(api); return l.length ? { valeur: l.length, unite: l.length > 1 ? 'pensées' : 'pensée', ligne: l[0].titre } : { vide: { texte: 'Aucune pensée gardée.', action: 'Écrire' } }; },
    page: function (el, api) {
      var c = ui.clair, champ = zone('pensee', 'Écris comme ça vient', ui.pensee, function (t) { ui.pensee = t; }, 9);
      function garder(avec) {
        Pont.appeler('pensee_garder', { titre: c ? c.titre : ui.pensee.trim().split(/\s+/).slice(0, 6).join(' '), depart: ui.pensee, clair: avec && c ? c.clair : '', critiques: avec && c ? c.critiques : [], liens: avec && c ? c.liens.filter(function (l) { return ui.garder[l[0]] !== false; }).map(function (l) { return l[1]; }) : [] })
          .then(function () { ui.pensee = ''; ui.clair = null; ui.garder = {}; J.dire('Pensée gardée dans « Réflexions ».'); J.rafraichir(); }, rate);
      }
      var gauche = [api.panneau('Ta pensée', 'tes mots restent tels quels', champ, h('div', { class: 'choix' }, b(ui.occupe === 'pensee' ? 'L’IA du PC relit…' : 'Mettre au clair', function () {
        ui.occupe = 'pensee'; J.rafraichir();
        Pont.appeler('pensee_eclaircir', { texte: ui.pensee }).then(function (x) { ui.clair = x; }, rate).then(function () { ui.occupe = ''; J.rafraichir(); });
      }, 'plein', 'pensee-clair'), b('Garder telle quelle', function () { garder(false); }, '', 'pensee-garder')))];
      if (c) gauche.push(api.panneau(c.titre, 'version claire', h('p', { class: 'texte-brut', text: c.clair }), c.ajouts.length ? h('p', { class: 'alerte', text: 'Mots que tu n’avais pas écrits : ' + c.ajouts.slice(0, 15).join(', ') + '.' }) : null,
        h('div', { class: 'choix' }, b('Garder les deux', function () { garder(true); }, 'plein', 'pensee-deux'), b('Oublier cette version', function () { ui.clair = null; J.rafraichir(); }, 'discret'))));
      var l = notesDe(api);
      api.page(el, { scene: h('div', { class: 'pile' }, gauche), cote: [
        c && c.critiques.length ? api.panneau('Critiques', 'à part', liste(c.critiques.map(function (t) { return h('li', {}, h('span', { class: 'lt', text: t })); }))) : null,
        c && c.liens.length ? api.panneau('Notes proches', 'à relier', c.liens.map(function (x) { return h('div', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', 'aria-label': 'Relier ' + x[1], checked: ui.garder[x[0]] !== false, onchange: function () { ui.garder[x[0]] = this.checked; } }), b(x[1], function () { J.voirNote(x[0]); }, 'discret')); })) : null,
        api.panneau('Pensées gardées', null, liste(l.slice(0, 30).map(function (n) { return h('li', {}, h('span', { class: 'lh', text: api.jourCourt(api.jourDe(n.modifie)) }), b(n.titre, function () { J.voirNote(n.id); }, 'discret')); }), 'Rien pour l’instant.'))
      ].filter(Boolean) });
    }
  });
  function notesDe(api) { return api.d.notes.filter(function (n) { return /^Réflexions\//.test(n.id || ''); }).sort(function (a, b) { return b.modifie - a.modifie; }); }

  /* ================= MON DOSSIER ================= */
  /* En arrivant sur la page : relu, et le privé masqué de nouveau */
  window.addEventListener('hashchange', function () { ui.montre = false; if (location.hash === '#w-dossier') lireDossier(); });
  function lireDossier() { return Pont.appeler('mon_dossier').then(function (x) { dossier = x; if (J.vue() === 'w-dossier' || J.vue() === 'accueil') J.rafraichir(); }, function () {}); }
  JARVIS.widget({
    id: 'dossier', titre: 'Mon dossier', aide: 'Ce que JARVIS sait de toi.',
    info: function () { return 'privé masqué'; },
    carte: function (api) { if (!dossier) { lireDossier(); return { vide: { texte: 'Lecture en cours.' } }; } var n = dossier.slice(0, 4).reduce(function (a, s) { return a + s.lignes.length; }, 0); return n ? { valeur: n, unite: n > 1 ? 'choses sues' : 'chose sue', ligne: 'Le privé est masqué' } : { vide: { texte: 'Il ne sait encore rien.', action: 'Ouvrir' } }; },
    page: function (el, api) {
      if (!dossier) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lireDossier(); return; }
      var caches = dossier.some(function (s) { return s.lignes.some(function (l) { return l.prive; }); });
      function bloc(s) { return api.panneau(s.titre, s.source, liste(s.lignes.map(function (l) { return h('li', {}, h('span', { class: 'lt' + (l.prive && !ui.montre ? ' masque' : ''), text: l.prive && !ui.montre ? 'Privé, masqué' : l.texte })); }), 'Rien.')); }
      api.page(el, { scene: h('div', { class: 'pile' }, dossier.slice(0, 2).map(bloc)), cote: [caches ? api.panneau('Le privé', null, h('p', { class: 'texte-aide', text: 'Masqué à chaque ouverture. Rien ici ne quitte le PC.' }), b(ui.montre ? 'Masquer' : 'Montrer', function () { ui.montre = !ui.montre; J.rafraichir(); }, 'plein', 'dossier-montrer')) : null].concat(dossier.slice(2).map(bloc)).filter(Boolean) });
    }
  });
})();
