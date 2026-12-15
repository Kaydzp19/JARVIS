/* =====================================================================
   WIDGET « Équipe » : les agents de JARVIS, rangés en 9 services
   ---------------------------------------------------------------------
   - Organigramme : JARVIS → services → agents.
   - Chaque service est ouvert ou fermé, avec un budget par mois.
     Au départ, seuls « Documents » et « Qualité » sont ouverts.
   - Fiche agent complète : rôle, modèle, effort, 7 outils (Auto, Demander, Jamais),
     entraide, garde-fous. Les 4 outils IRRÉVERSIBLES sont verrouillés sur « Demander ».
   Rien n'est exécuté : c'est la configuration de la future équipe.
   Réglages : api.d.equipe = { services: { id: { ouvert, budget } }, agents: { id: fiche }, usage: { nom: € } }
   ===================================================================== */
(function () {
  'use strict';

  var SERVICES = [
    { id: 'memoire', nom: 'Mémoire', agents: [['archiviste', 'Archiviste', 'Range les notes et les liens.'], ['relieur', 'Relieur', 'Trouve les notes à relier.']] },
    { id: 'documents', nom: 'Documents', agents: [['redacteur', 'Rédacteur', 'Écrit des brouillons clairs.'], ['classeur', 'Classeur', 'Classe et renomme les fichiers.']] },
    { id: 'qualite', nom: 'Qualité', agents: [['relecteur', 'Relecteur', 'Relit et corrige les textes.'], ['testeur', 'Testeur', 'Vérifie que tout marche.']] },
    { id: 'dev', nom: 'Développeur', agents: [['developpeur', 'Développeur', 'Crée les nouveaux widgets.']] },
    { id: 'recherche', nom: 'Recherche', agents: [['chercheur', 'Chercheur', 'Résume des sources choisies.'], ['veilleur', 'Veilleur', 'Surveille les sujets suivis.']] },
    { id: 'trading', nom: 'Trading', agents: [['analyste', 'Analyste', 'Propose des idées de trade papier.'], ['gardien', 'Gardien du risque', 'Applique le mur de risque.']] },
    { id: 'reseaux', nom: 'Réseaux', agents: [['plume', 'Plume X', 'Prépare des brouillons de posts.'], ['statisticien', 'Statisticien', 'Mesure ce qui marche.']] },
    { id: 'sante', nom: 'Santé', agents: [['coach', 'Coach', 'Suit le sport et le sommeil.']] },
    { id: 'etudes', nom: 'Études', agents: [['tuteur', 'Tuteur', 'Prépare les révisions.'], ['interrogateur', 'Interrogateur', 'Pose des questions de révision.']] }
  ];
  var OUVERTS = ['documents', 'qualite'];
  var OUTILS = [
    ['lire', 'Lire la mémoire', false], ['noter', 'Écrire une note', false], ['brouillon', 'Créer un brouillon', false],
    ['supprimer', 'Supprimer un fichier', true], ['envoyer', 'Envoyer un message', true], ['publier', 'Publier en ligne', true], ['depenser', 'Dépenser de l’argent', true]
  ];
  var GARDE_FOUS = ['Aucune donnée personnelle dans le dépôt public.', 'Respecter le budget du service.', 'Demander avant toute action irréversible.'];
  var choisi = 'redacteur';

  function tousLesAgents() { var l = []; SERVICES.forEach(function (s) { s.agents.forEach(function (a) { l.push({ id: a[0], nom: a[1], role: a[2], service: s }); }); }); return l; }
  JARVIS.equipeServices = function () { return SERVICES.slice(); };
  JARVIS.equipeAgents = tousLesAgents;
  function service(api, s) { var r = api.d.equipe.services[s.id] || {}; return { ouvert: r.ouvert != null ? r.ouvert : OUVERTS.indexOf(s.id) >= 0, budget: r.budget != null ? r.budget : 5 }; }
  function usage(api, s) { return (api.d.equipe.usage || {})[s.nom] || 0; }
  /* Fiche d'un agent : réglages enregistrés, sinon valeurs par défaut */
  function fiche(api, a) {
    var r = api.d.equipe.agents[a.id] || {}, f = { modele: r.modele || 'claude', effort: r.effort || 'moyen', outils: {}, entraide: r.entraide || [], gardeFous: r.gardeFous || GARDE_FOUS.slice() };
    OUTILS.forEach(function (o) { var v = (r.outils || {})[o[0]]; f.outils[o[0]] = o[2] ? 'demander' : (v || (o[0] === 'lire' ? 'auto' : 'demander')); });
    return f;
  }
  function texteFiche(a, f) {
    return ['Agent : ' + a.nom, 'Service : ' + a.service.nom, 'Rôle : ' + a.role, 'Modèle : ' + (f.modele === 'local' ? 'Local' : 'Claude') + ', effort ' + f.effort,
      'Outils :'].concat(OUTILS.map(function (o) { return '- ' + o[1] + ' : ' + { auto: 'Auto', demander: 'Demander', jamais: 'Jamais' }[f.outils[o[0]]] + (o[2] ? ' (irréversible, verrouillé)' : ''); }),
      ['Entraide : ' + (f.entraide.length ? f.entraide.join(', ') : 'aucune'), 'Garde-fous :'], f.gardeFous.map(function (g) { return '- ' + g; })).join('\n');
  }

  JARVIS.widget({
    id: 'equipe',
    titre: 'Équipe',
    aide: 'Tes agents, service par service.',

    info: function (api) { return SERVICES.filter(function (s) { return service(api, s).ouvert; }).length + ' / 9 ouverts'; },

    carte: function (api) {
      var ouverts = SERVICES.filter(function (s) { return service(api, s).ouvert; });
      var total = SERVICES.reduce(function (a, s) { return a + usage(api, s); }, 0);
      return { valeur: tousLesAgents().length, unite: 'agents', ligne: ouverts.map(function (s) { return s.nom; }).join(', ') + ' · ' + api.nombre(total, 2) + ' € ce mois',
        visuel: api.mini('organigramme', { groupes: SERVICES.map(function (s) { return { nom: s.nom, ouvert: service(api, s).ouvert, enfants: s.agents.map(function (a) { return { nom: a[1] }; }) }; }) }, { cle: 'carte-equipe' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, agents = tousLesAgents();
      var a = agents.find(function (x) { return x.id === choisi; }) || agents[0];

      /* --- Organigramme (SVG) --- */
      var s = '', n = SERVICES.length;
      s += '<rect x="250" y="18" width="100" height="34" fill="rgba(76,201,255,.12)" stroke="#4CC9FF"/><text x="300" y="40" text-anchor="middle" fill="#EAF5FF" font-size="14" font-family="JetBrains Mono, monospace" letter-spacing="3">JARVIS</text>';
      s += '<line x1="300" y1="52" x2="300" y2="84" stroke="#4CC9FF" stroke-opacity=".5"/><line x1="' + (40) + '" y1="84" x2="' + (560) + '" y2="84" stroke="#4CC9FF" stroke-opacity=".5"/>';
      SERVICES.forEach(function (sv, i) {
        var x = 40 + i * 520 / (n - 1), st = service(api, sv), op = st.ouvert ? 1 : 0.4;
        s += '<g opacity="' + op + '"><line x1="' + x + '" y1="84" x2="' + x + '" y2="112" stroke="#4CC9FF" stroke-opacity=".5"/>';
        s += '<rect x="' + (x - 26) + '" y="112" width="52" height="22" fill="rgba(76,201,255,' + (st.ouvert ? '.16' : '.04') + ')" stroke="' + (st.ouvert ? '#4CC9FF' : '#86A3BF') + '"/>';
        s += '<text x="' + x + '" y="127" text-anchor="middle" fill="#EAF5FF" font-size="8" font-family="JetBrains Mono, monospace">' + api.echapper(sv.nom.slice(0, 9).toUpperCase()) + '</text>';
        sv.agents.forEach(function (ag, k) {
          var y = 170 + k * 56, sel = ag[0] === a.id;
          s += '<line x1="' + x + '" y1="134" x2="' + x + '" y2="' + (y - 7) + '" stroke="#4CC9FF" stroke-opacity=".3"/>';
          s += '<rect x="' + (x - 7) + '" y="' + (y - 7) + '" width="14" height="14" fill="' + (sel ? '#FF8A3D' : 'rgba(76,201,255,.5)') + '"/>';
          s += '<text x="' + x + '" y="' + (y + 22) + '" text-anchor="middle" fill="' + (sel ? '#FF8A3D' : '#86A3BF') + '" font-size="8" font-family="JetBrains Mono, monospace">' + api.echapper(ag[1].split(' ')[0].slice(0, 10)) + '</text>';
        });
        s += '</g>';
      });
      s += '<text x="300" y="320" text-anchor="middle" fill="#86A3BF" font-size="11" font-family="JetBrains Mono, monospace">ORANGE : AGENT CHOISI · PÂLE : SERVICE FERMÉ</text>';
      var organigramme = api.svg('<svg class="graphe" viewBox="0 0 600 330" style="height:auto" role="img" aria-label="Organigramme : JARVIS, 9 services, ' + agents.length + ' agents">' + s + '</svg>');
      var scene = api.holo('Équipe', organigramme, { vue: 'Organigramme' });

      /* --- Services : ouvert / fermé et budget --- */
      var services = h('ul', { class: 'liste', id: 'equipe-services' }, SERVICES.map(function (sv) {
        var st = service(api, sv);
        var budget = h('input', { type: 'number', min: '0', max: '500', step: '1', value: String(st.budget), inputmode: 'numeric', 'aria-label': 'Budget du service ' + sv.nom, style: 'width:5.5em' });
        budget.addEventListener('change', function () { (d.equipe.services[sv.id] = d.equipe.services[sv.id] || {}).budget = Math.max(0, Math.round(+budget.value) || 0); api.journal('équipe', 'Budget changé : ' + sv.nom); api.rafraichir(); });
        return h('li', { 'data-service': sv.id },
          h('span', { class: 'lt' }, h('b', { text: sv.nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.nombre(usage(api, sv), 2) + ' € sur ' + st.budget + ' € ce mois' })),
          budget,
          h('button', { class: 'btn petit' + (st.ouvert ? ' actif' : ''), type: 'button', 'aria-pressed': String(st.ouvert), text: st.ouvert ? 'Ouvert' : 'Fermé', onclick: function () {
            (d.equipe.services[sv.id] = d.equipe.services[sv.id] || {}).ouvert = !st.ouvert; api.journal('équipe', 'Service ' + (st.ouvert ? 'fermé' : 'ouvert') + ' : ' + sv.nom); api.rafraichir();
          } }));
      }));

      /* --- Choix de l'agent --- */
      var choixAgent = h('div', { class: 'choix', role: 'group', 'aria-label': 'Agent', style: 'flex-wrap:wrap' }, agents.map(function (x) {
        return h('button', { class: 'btn petit' + (x.id === a.id ? ' actif' : ''), type: 'button', text: x.nom, 'aria-pressed': String(x.id === a.id), 'data-agent': x.id, onclick: function () { choisi = x.id; api.rafraichir(); } });
      }));

      /* --- Fiche agent complète --- */
      var f = fiche(api, a);
      function boutons(nom, options, actuel, rappel, verrou) {
        var b = h('div', { class: 'choix', role: 'group', 'aria-label': nom });
        options.forEach(function (o) {
          b.appendChild(h('button', { class: 'btn petit' + (o[0] === actuel ? ' actif' : ''), type: 'button', text: o[1], 'aria-pressed': String(o[0] === actuel), disabled: verrou && o[0] !== actuel, 'data-valeur': o[0], onclick: function () {
            Array.prototype.forEach.call(b.children, function (x) { var on = x.getAttribute('data-valeur') === o[0]; x.classList.toggle('actif', on); x.setAttribute('aria-pressed', String(on)); });
            rappel(o[0]);
          } }));
        });
        return b;
      }
      var outils = h('ul', { class: 'liste', id: 'fiche-outils' }, OUTILS.map(function (o) {
        return h('li', { 'data-outil': o[0] }, h('span', { class: 'lt' }, h('b', { text: o[1] }), o[2] ? h('span', { class: 'texte-aide etiquette-orange', style: 'display:block;margin:0', text: 'Irréversible · verrouillé' }) : null),
          boutons(o[1], [['auto', 'Auto'], ['demander', 'Demander'], ['jamais', 'Jamais']], f.outils[o[0]], function (v) { if (!o[2]) f.outils[o[0]] = v; }, o[2]));
      }));
      var entraide = h('div', { class: 'choix', role: 'group', 'aria-label': 'Entraide', style: 'flex-wrap:wrap' }, agents.filter(function (x) { return x.id !== a.id; }).map(function (x) {
        var on = f.entraide.indexOf(x.nom) >= 0;
        var b = h('button', { class: 'btn petit' + (on ? ' actif' : ''), type: 'button', text: x.nom, 'aria-pressed': String(on), onclick: function () {
          var i = f.entraide.indexOf(x.nom); if (i >= 0) f.entraide.splice(i, 1); else f.entraide.push(x.nom);
          var v = f.entraide.indexOf(x.nom) >= 0; b.classList.toggle('actif', v); b.setAttribute('aria-pressed', String(v));
        } });
        return b;
      }));
      var gardeFous = h('textarea', { rows: '3', maxlength: '600', id: 'fiche-garde-fous', 'aria-label': 'Garde-fous, un par ligne' });
      gardeFous.value = f.gardeFous.join('\n');
      var msg = h('div', { class: 'message-ok', 'aria-live': 'polite', id: 'fiche-message' });
      function lireFiche() { f.gardeFous = gardeFous.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 8); return f; }
      function verifier() {
        lireFiche();
        var pb = [];
        OUTILS.forEach(function (o) { if (o[2] && f.outils[o[0]] !== 'demander') pb.push(o[1] + ' doit rester sur Demander.'); });
        if (!f.gardeFous.length) pb.push('Ajoute au moins un garde-fou.');
        if (!service(api, a.service).ouvert) pb.push('Le service ' + a.service.nom + ' est fermé.');
        return pb;
      }
      var actions = h('div', { class: 'formulaire', style: 'margin-top:14px' },
        h('button', { class: 'btn', type: 'button', text: 'Valider', id: 'fiche-valider', onclick: function () {
          var pb = verifier(); msg.className = pb.length ? 'message-attention' : 'message-ok'; msg.textContent = pb.length ? pb[0] : 'Fiche valide.';
        } }),
        h('button', { class: 'btn plein', type: 'button', text: 'Enregistrer', id: 'fiche-enregistrer', onclick: function () {
          lireFiche(); d.equipe.agents[a.id] = JSON.parse(JSON.stringify(f)); api.journal('équipe', 'Fiche enregistrée : ' + a.nom); api.rafraichir();
          var m = document.getElementById('fiche-message'); if (m) { m.className = 'message-ok'; m.textContent = 'Fiche enregistrée.'; }
        } }),
        h('button', { class: 'btn', type: 'button', text: 'Copier la fiche', onclick: function () {
          lireFiche(); (window.JARVIS.copier ? window.JARVIS.copier(texteFiche(a, f)) : Promise.resolve(false)).then(function (ok) { msg.className = ok ? 'message-ok' : 'message-attention'; msg.textContent = ok ? 'Fiche copiée.' : 'Copie impossible ici.'; });
        } }));
      var st = service(api, a.service);
      var pFiche = api.panneau('Fiche agent', a.nom, h('div', { id: 'fiche-agent' },
        api.chiffres([['Service', a.service.nom], ['État', st.ouvert ? 'Ouvert' : 'Fermé', !st.ouvert], ['Budget', st.budget, false, '€/mois']]),
        h('p', { class: 'phrase', style: 'margin:12px 0', text: a.role }),
        h('div', { class: 'formulaire' },
          h('div', { class: 'champ' }, h('span', { text: 'Modèle' }), boutons('Modèle', [['claude', 'Claude'], ['local', 'Local']], f.modele, function (v) { f.modele = v; })),
          h('div', { class: 'champ' }, h('span', { text: 'Effort' }), boutons('Effort', [['leger', 'léger'], ['moyen', 'moyen'], ['fort', 'fort']], f.effort, function (v) { f.effort = v; }))),
        h('p', { class: 'etiquette', style: 'margin:16px 0 6px', text: 'Outils' }), outils,
        h('p', { class: 'etiquette', style: 'margin:16px 0 6px', text: 'Entraide' }), entraide,
        h('p', { class: 'etiquette', style: 'margin:16px 0 6px', text: 'Garde-fous' }), gardeFous,
        actions, msg));

      api.page(el, {
        scene: h('div', { class: 'page-cote' }, scene, api.panneau('Agents', api.pluriel(agents.length, 'agent', 'agents'), choixAgent)),
        cote: [api.panneau('Services', SERVICES.filter(function (x) { return service(api, x).ouvert; }).length + ' / 9 ouverts', services), api.analyse('Rien n’est exécuté : c’est la configuration.', 'ok')],
        bas: [pFiche]
      });
    }
  });
})();
