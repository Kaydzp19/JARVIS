/* =====================================================================
   WIDGET « Équipe » : les agents de JARVIS, rangés en 10 services (V4 bis : Business, à vérifier)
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

  /* V4 bis : agents ajoutés pour les scénarios (Rêveur, Analyseur, Rédacteur de pensée, Évaluateur, Quant,
     Rapporteur, Réviseur) et service Business (à vérifier : abonnement Grok, rôles non fixés).
     Chaque service a un chef (« Chef Documents ») qui reçoit les ordres de l'Orchestrateur. */
  var SERVICES = [
    { id: 'memoire', nom: 'Mémoire', agents: [['archiviste', 'Archiviste', 'Range les notes et les liens.'], ['relieur', 'Relieur', 'Trouve les notes à relier.'], ['reveur', 'Rêveur', 'Rapproche des notes la nuit.']] },
    { id: 'documents', nom: 'Documents', agents: [['analyseur', 'Analyseur', 'Lit vidéos, cours et fichiers.'], ['redacteur', 'Rédacteur', 'Écrit des brouillons clairs.'], ['classeur', 'Classeur', 'Classe et renomme les fichiers.'], ['penseur', 'Rédacteur de pensée', 'Met tes pensées au propre.']] },
    { id: 'qualite', nom: 'Qualité', agents: [['evaluateur', 'Évaluateur', 'Note les erreurs, garde les leçons.'], ['relecteur', 'Relecteur', 'Relit et corrige les textes.'], ['testeur', 'Testeur', 'Vérifie que tout marche.']] },
    { id: 'dev', nom: 'Développeur', agents: [['developpeur', 'Développeur', 'Crée les nouveaux widgets.']] },
    { id: 'recherche', nom: 'Recherche', agents: [['chercheur', 'Chercheur', 'Résume des sources choisies.'], ['veilleur', 'Veilleur', 'Surveille les sujets suivis.']] },
    { id: 'trading', nom: 'Trading', agents: [['analyste', 'Analyste', 'Propose des idées de trade papier.'], ['quant', 'Quant', 'Teste une idée sur le passé.'], ['gardien', 'Gardien du risque', 'Applique le mur de risque.'], ['rapporteur', 'Rapporteur', 'Écrit le rapport du matin.']] },
    { id: 'reseaux', nom: 'Réseaux', agents: [['plume', 'Plume X', 'Prépare des brouillons de posts.'], ['statisticien', 'Statisticien', 'Mesure ce qui marche.']] },
    { id: 'sante', nom: 'Santé', agents: [['coach', 'Coach', 'Suit le sport et le sommeil.']] },
    { id: 'etudes', nom: 'Études', agents: [['tuteur', 'Tuteur', 'Prépare les révisions.'], ['interrogateur', 'Interrogateur', 'Pose des questions de révision.'], ['reviseur', 'Réviseur', 'Transforme un cours en fiches.']] },
    { id: 'business', nom: 'Business', verifier: true, agents: [['chef-business', 'Chef de business', 'Dirige l’équipe du business.'], ['veille-business', 'Veille', 'Suit le marché du business.'], ['contenu', 'Contenu', 'Prépare les publications.'], ['support', 'Support', 'Prépare les réponses aux clients.']] }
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
  JARVIS.equipeService = function (api, s) { return service(api, s); };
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

    info: function (api) { return SERVICES.filter(function (s) { return service(api, s).ouvert; }).length + ' / ' + SERVICES.length + ' ouverts'; },

    carte: function (api) {
      var ouverts = SERVICES.filter(function (s) { return service(api, s).ouvert; });
      var total = SERVICES.reduce(function (a, s) { return a + usage(api, s); }, 0);
      return { valeur: tousLesAgents().length, unite: 'agents', ligne: ouverts.map(function (s) { return s.nom; }).join(', ') + ' · ' + api.nombre(total, 2) + ' € ce mois',
        visuel: api.mini('organigramme', { groupes: SERVICES.map(function (s) { return { nom: s.nom, ouvert: service(api, s).ouvert, enfants: s.agents.map(function (a) { return { nom: a[1] }; }) }; }) }, { cle: 'carte-equipe' }) };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, agents = tousLesAgents();
      var a = agents.find(function (x) { return x.id === choisi; }) || agents[0];

      /* --- Les services : une ligne chacun, ses agents, son budget, son interrupteur --- */
      var services = h('ul', { class: 'lignes', id: 'equipe-services' }, SERVICES.map(function (sv) {
        var st = service(api, sv);
        function regler(cle, v, texte) { (d.equipe.services[sv.id] = d.equipe.services[sv.id] || {})[cle] = v; api.journal('équipe', texte + ' : ' + sv.nom); api.rafraichir(); }
        var budget = h('input', { type: 'number', min: '0', max: '500', step: '1', value: String(st.budget), inputmode: 'numeric', 'aria-label': 'Budget du service ' + sv.nom + ', en euros par mois' });
        budget.addEventListener('change', function () { regler('budget', Math.max(0, Math.round(+budget.value) || 0), 'Budget changé'); });
        return h('li', { 'data-service': sv.id }, h('div', { class: 'ligne equipe-ligne' + (st.ouvert ? '' : ' ferme') }, h('b', { text: sv.nom }),
          h('span', { class: 'equipe-agents' }, sv.agents.map(function (x) { return h('button', { type: 'button', class: 'puce' + (x[0] === a.id ? ' choisie' : ''), 'aria-pressed': String(x[0] === a.id), 'data-agent': x[0], text: x[1], onclick: function () { choisi = x[0]; api.rafraichir(); } }); })),
          h('label', { class: 'equipe-budget', title: api.nombre(usage(api, sv), 2) + ' € dépensés ce mois' }, budget, ' €'),
          h('button', { type: 'button', class: 'bascule' + (st.ouvert ? ' oui' : ''), role: 'switch', 'aria-checked': String(st.ouvert), 'aria-label': 'Service ' + sv.nom, onclick: function () { regler('ouvert', !st.ouvert, 'Service ' + (st.ouvert ? 'fermé' : 'ouvert')); } }, h('i'))));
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
        return h('li', { 'data-outil': o[0] }, h('span', { class: 'lt' }, h('b', { text: o[1] }), o[2] ? h('span', { class: 'texte-aide etiquette-orange', style: 'display:block;margin:0', text: 'irréversible, verrouillé' }) : null),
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
      var pFiche = h('section', { class: 'brique', id: 'fiche-agent' }, h('p', { class: 'idee-ou', text: a.service.nom + (service(api, a.service).ouvert ? '' : ', service fermé') }), h('h2', { class: 'grand-titre', text: a.nom }), h('p', { class: 'dit', text: a.role }),
        h('div', { class: 'formulaire' },
          h('div', { class: 'champ' }, h('span', { text: 'Modèle' }), boutons('Modèle', [['claude', 'Claude'], ['local', 'Local']], f.modele, function (v) { f.modele = v; })),
          h('div', { class: 'champ' }, h('span', { text: 'Effort' }), boutons('Effort', [['leger', 'Léger'], ['moyen', 'Moyen'], ['fort', 'Fort']], f.effort, function (v) { f.effort = v; }))),
        api.replie('Ce qu’il a le droit de faire', null, outils), api.replie('Qui peut l’aider', null, entraide), api.replie('Ses garde-fous', null, gardeFous), actions, msg);
      el.appendChild(h('div', { class: 'briques' }, h('section', { class: 'brique l2' }, services, h('p', { class: 'discret', text: 'Budget par mois. Rien n’est exécuté ni dépensé : c’est la future équipe.' })), pFiche));
    }
  });
})();
