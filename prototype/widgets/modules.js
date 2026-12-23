/* =====================================================================
   Les modules de la V4 bis (idées de Kayd, en démo) : les CARTES
   ---------------------------------------------------------------------
   Veille, Sauvegarde, Premier lancement (dossier « Entreprise »),
   Contexte et Laboratoire (dossier « Cerveau et vie »).
   Ici : seulement les cartes de l'accueil (petites). Les pages arrivent à
   l'ouverture : widgets/modules-pages.js et widgets/laboratoire.js.
   Tout est fictif en démo ; en mode réel : « Arrive avec le PC. ».
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, promesses = {};

  /* Les éléments de veille d'exemple (aussi lus par le Brief du matin) : [thème, titre, source] */
  J.VEILLE = [
    ['Crypto et vie privée', 'Un portefeuille matériel expliqué simplement', 'Revue fictive A'], ['Crypto et vie privée', 'Pourquoi chiffrer ses sauvegardes', 'Blog fictif B'],
    ['Crypto et vie privée', 'Les frais de réseau baissent ce mois-ci', 'Lettre fictive C'], ['IA', 'Les petits modèles locaux progressent vite', 'Revue fictive D'],
    ['IA', 'Résumer un cours : ce qui marche', 'Blog fictif E'], ['IA', 'Agents : garder un humain dans la boucle', 'Lettre fictive F'],
    ['Entrepreneuriat et projets', 'Lancer petit, mesurer, recommencer', 'Revue fictive G'], ['Entrepreneuriat et projets', 'Une boutique en ligne en un week-end', 'Blog fictif H'],
    ['Entrepreneuriat et projets', 'Trouver ses dix premiers clients', 'Lettre fictive I']
  ];
  J.AUTORISATIONS = ['Agenda', 'Dossier du coffre', 'Notifications', 'Micro (commande vocale)', 'Dossier des cours', 'Démarrage avec le PC'];
  /* Le contexte d'exemple : version de la machine, et son résumé de nuit (plus court) */
  J.CONTEXTE = {
    global: 'Kayd est lycéen et apprend à construire JARVIS, son assistant personnel. Il veut garder le contrôle : rien ne part, rien ne se supprime et rien ne se paie sans son accord. ' +
      'Il révise six matières, avec des contrôles réguliers, et préfère des séances courtes de soixante minutes. Il fait du sport trois fois par semaine et suit son sommeil. ' +
      'Il s’intéresse à la crypto, à la vie privée, à l’IA locale et aux petits projets en ligne. Il aime les explications simples, en français, sans jargon. ' +
      'Il travaille surtout le soir et le week-end. Il veut voir ce que font les agents, pouvoir les arrêter, et revenir en arrière. Les données restent sur son PC.',
    resume: 'Kayd, lycéen, construit JARVIS. Rien ne part, ne se supprime ni ne se paie sans lui. Six matières, séances de 60 minutes. Sport trois fois par semaine, sommeil suivi. ' +
      'Intérêts : crypto, vie privée, IA locale, petits projets. Explications simples, en français. Il veut voir, arrêter et annuler les agents. Données locales.',
    projets: { 'Sport': 'Trois séances par semaine : haut du corps, bas du corps, gainage. Objectif : courir dix kilomètres. Récupération suivie avec le sommeil.',
      'Études': 'Six matières. Contrôles notés dans Révisions. Séances de soixante minutes : dix minutes de quiz et relecture, cinquante minutes d’exercices.',
      'Boutique d’exemple': 'Projet fictif du service Business. Rôles à choisir. Publications et réponses toujours validées par Kayd, en lot.' }
  };
  J.mots = function (t) { return String(t || '').trim().split(/\s+/).filter(Boolean).length; };
  J.MECANISMES = [['surprise', 'Surprise'], ['oubli', 'Courbe de l’oubli'], ['concepts', 'Concepts'], ['reflexion', 'Réflexion de jour'], ['routines', 'Routines'], ['regions', 'Vue Régions']];

  /* Chargement de la page à l'ouverture (une fois), puis dessin normal */
  function charger(src) {
    if (!promesses[src]) promesses[src] = new Promise(function (ok) {
      var s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok; s.onerror = function () { console.error('Fichier introuvable : ' + src); ok(); };
      document.head.appendChild(s);
    });
    return promesses[src];
  }
  J.chargerFichier = charger;
  J.pagesModules = J.pagesModules || {};
  var TITRES = { veille: 'Veille', sauvegarde: 'Sauvegarde', lancement: 'Premier lancement', contexte: 'Contexte', laboratoire: 'Laboratoire' };
  function pageAuChargement(id, src) {
    return function (el, api) {
      el.classList.add('v4bis');
      if (!api.enDemo()) { api.page(el, { cote: [api.panneau(TITRES[id], null, api.h('p', { class: 'texte-aide', style: 'margin:0', text: 'Arrive avec le PC.' }))] }); return; }
      if (J.pagesModules[id]) { J.pagesModules[id](el, api); return; }
      charger(src).then(function () { if (el.isConnected && J.pagesModules[id]) J.pagesModules[id](el, api); });
    };
  }
  function vide(api) { return api.enDemo() ? null : { vide: { texte: 'Arrive avec le PC.' } }; }
  function etat(api, cle, defaut) { var d = api.d; if (!d[cle]) d[cle] = defaut; return d[cle]; }
  J.etatModule = etat;

  J.widget({
    id: 'veille', titre: 'Veille', aide: 'Trois thèmes suivis, à garder ou ignorer.',
    info: function (api) { return api.enDemo() ? '3 thèmes' : 'avec le PC'; },
    carte: function (api) {
      var v = vide(api); if (v) return v;
      var e = etat(api, 'veille', { gardes: [], ignores: [] }), reste = J.VEILLE.length - e.gardes.length - e.ignores.length;
      return { valeur: reste, unite: reste > 1 ? 'à trier' : 'à trier', ligne: 'Exemple : ' + J.VEILLE[0][1],
        visuel: api.mini('points', { points: J.VEILLE.map(function (x, i) { var g = e.gardes.indexOf(i) >= 0, ig = e.ignores.indexOf(i) >= 0; return { couleur: g ? 'turq' : ig ? 'gris' : 'bleu', plein: !ig }; }) }, { cle: 'carte-veille' }) };
    },
    page: pageAuChargement('veille', 'widgets/modules-pages.js')
  });

  J.widget({
    id: 'sauvegarde', titre: 'Sauvegarde', aide: 'Dernière sauvegarde et essai de restauration.',
    info: function (api) { return api.enDemo() ? 'chaque semaine' : 'avec le PC'; },
    carte: function (api) {
      var v = vide(api); if (v) return v;
      var e = etat(api, 'sauvegarde', { essai: Date.now() - 5 * 86400000 }), jours = Math.floor((Date.now() - e.essai) / 86400000);
      return { valeur: jours, unite: jours > 1 ? 'jours depuis l’essai' : 'jour depuis l’essai', attention: jours > 7, ligne: 'Dernière sauvegarde cette nuit (exemple).',
        visuel: api.mini('barres', { serie: [100, 100, 100, 100] }, { cle: 'carte-sauvegarde' }) };
    },
    page: pageAuChargement('sauvegarde', 'widgets/modules-pages.js')
  });

  J.widget({
    id: 'lancement', titre: 'Premier lancement', aide: 'Les autorisations à donner une seule fois.',
    info: function (api) { return api.enDemo() ? 'assistant' : 'avec le PC'; },
    carte: function (api) {
      var v = vide(api); if (v) return v;
      var e = etat(api, 'lancement', { testes: [] }), n = e.testes.length;
      return { valeur: n + ' / ' + J.AUTORISATIONS.length, unite: 'testées', ligne: 'Rien n’est demandé au navigateur.',
        visuel: api.mini('points', { points: J.AUTORISATIONS.map(function (x, i) { return { couleur: e.testes.indexOf(i) >= 0 ? 'turq' : 'gris', plein: e.testes.indexOf(i) >= 0 }; }) }, { cle: 'carte-lancement' }) };
    },
    page: pageAuChargement('lancement', 'widgets/modules-pages.js')
  });

  J.widget({
    id: 'contexte', titre: 'Contexte', aide: 'Ce que JARVIS sait de toi et de tes projets.',
    info: function (api) { return api.enDemo() ? 'ta version prime' : 'avec le PC'; },
    carte: function (api) {
      var v = vide(api); if (v) return v;
      var e = etat(api, 'contexte', { global: null, projets: {}, resume: false }), avant = J.mots(J.CONTEXTE.global), mots = J.mots(e.global || (e.resume ? J.CONTEXTE.resume : J.CONTEXTE.global));
      return { valeur: mots, unite: 'mots', ligne: e.global ? 'Ta version prime.' : e.resume ? 'Raccourci par le résumé de nuit.' : 'Contexte global et par projet.',
        visuel: api.mini('barres', { serie: [avant, mots] }, { cle: 'carte-contexte' }) };
    },
    page: pageAuChargement('contexte', 'widgets/modules-pages.js')
  });

  J.widget({
    id: 'laboratoire', titre: 'Laboratoire', aide: 'Mode Expert : les mécanismes du cerveau.',
    info: function (api) { return api.enDemo() ? 'mode Expert' : 'avec le PC'; },
    carte: function (api) {
      var v = vide(api); if (v) return v;
      var e = etat(api, 'laboratoire', {}), n = J.MECANISMES.filter(function (m) { return e[m[0]]; }).length;
      return { valeur: n, unite: n > 1 ? 'mécanismes actifs' : 'mécanisme actif', ligne: 'Tous désactivés par défaut.',
        visuel: api.mini('points', { points: J.MECANISMES.map(function (m) { return { couleur: e[m[0]] ? 'orange' : 'gris', plein: !!e[m[0]] }; }) }, { cle: 'carte-laboratoire' }) };
    },
    page: pageAuChargement('laboratoire', 'widgets/laboratoire.js')
  });
})();
