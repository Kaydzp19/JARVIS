/* =====================================================================
   LA COQUE · Connexions : une ligne par service, et sa fiche pas à pas
   ---------------------------------------------------------------------
   Rien n'est branché au départ. Un mot de passe ou une clé part droit dans le coffre de Windows :
   cette page ne le reçoit jamais en retour et ne le garde pas une fois envoyé.
   Étapes vérifiées dans les documentations officielles (Anthropic, OpenAI, Google, xAI, Apple, YouTube, Index Éducation).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var X = C.source('connexions'), IA = C.source('ia'), VOIX = C.source('voix'), LIENS = C.source('liens'), PUBLIC = C.source('public', { evenements: ['public'] }), VIE = C.source('vie'), MONDE = C.source('monde');
  var ui = { ici: null, champs: {}, villes: null, image: null, avance: null, essai: {} };
  var ETATS = { absent: 'Pas connecté', a_finir: 'À finir', branche: 'Connecté', panne: 'Problème' };
  var GROUPES = [['Mes IA', ['claude', 'chatgpt', 'gemini', 'grok', 'xai', 'ollama']], ['Mes notes et mes cours', ['obsidian', 'pronote']], ['Mes comptes', ['agenda', 'mails', 'x', 'youtube', 'github']], ['Autour de moi', ['meteo', 'sante', 'micro', 'claude_desktop']]];
  var POWERSHELL = 'Ouvre le menu Démarrer, écris « PowerShell » et ouvre-le.';
  function site(t, adresse) { return { t: t, lien: adresse }; }
  function commande(t, x) { return { t: t, copie: x }; }
  var APPLE = [site('Va sur account.apple.com et connecte-toi. Ton compte doit avoir l’identification à deux facteurs.', 'https://account.apple.com'), 'Dans « Connexion et sécurité », choisis « Mots de passe pour applications ».', 'Choisis « Générer un mot de passe pour application » et nomme-le JARVIS.', 'Copie le mot de passe affiché et colle-le ici, avec ton adresse iCloud. Jamais ton vrai mot de passe Apple.'];

  /* Ce que chaque service permet, et comment le brancher */
  var S = {
    claude: { permet: 'Répondre aux questions difficiles et écrire tes widgets, avec ton abonnement Claude.', guide: [POWERSHELL, commande('Installe Claude Code : copie cette ligne, colle-la, puis Entrée.', 'irm https://claude.ai/install.ps1 | iex'), 'Attends la fin, ferme PowerShell, puis reviens ici et clique sur « Se connecter ».', 'Ton navigateur s’ouvre : connecte-toi avec ton compte Claude.', 'Allume Claude juste en dessous, puis « Tester ».'], note: 'Il faut un abonnement Claude Pro ou Max. JARVIS refuse les clés payantes : rien n’est facturé en plus.', allumer: true },
    chatgpt: { permet: 'Demander à ChatGPT, avec ton abonnement ChatGPT.', guide: [POWERSHELL, commande('Installe Codex, le programme d’OpenAI : copie cette ligne, colle-la, puis Entrée.', 'irm https://chatgpt.com/codex/install.ps1 | iex'), commande('Ferme PowerShell, rouvre-le, écris cette ligne, puis Entrée.', 'codex login'), 'Ton navigateur s’ouvre : choisis de te connecter avec ton compte ChatGPT, pas avec une clé.', 'Reviens ici, allume ChatGPT, puis « Tester ».'], note: 'JARVIS lui envoie seulement du texte. Il ne peut rien faire sur ton PC.', allumer: true },
    gemini: { permet: 'Demander à Gemini, gratuitement, pour ce qui est public.', guide: [site('Va sur Google AI Studio et connecte-toi à ton compte Google.', 'https://aistudio.google.com/apikey'), 'Accepte les conditions, puis crée une clé dans un projet SANS facturation. C’est le cas du projet créé au départ.', 'N’ajoute jamais de carte bancaire à ce projet : il doit rester « Gratuit ».', 'Copie la clé, colle-la ici, puis « Connecter ».'], note: 'Dans l’offre gratuite, Google peut lire tes questions pour améliorer ses produits. JARVIS ne lui envoie donc que du public.', attention: true, champs: [['cle', 'Ta clé Gemini', 'password']] },
    grok: { permet: 'Demander à Grok, avec ton abonnement X ou SuperGrok.', guide: [POWERSHELL, commande('Installe Grok : copie cette ligne, colle-la, puis Entrée.', 'irm https://x.ai/cli/unified/install.ps1 | iex'), commande('Ferme PowerShell, rouvre-le, écris ce mot, puis Entrée.', 'grok'), 'Ton navigateur s’ouvre : connecte-toi à ton compte.', 'Reviens ici, allume Grok, puis « Tester ».'], note: 'Il faut un abonnement qui comprend Grok. JARVIS lui envoie seulement du texte.', allumer: true },
    xai: { permet: 'Faire regarder par Grok les vidéos des posts X que tu as enregistrés. Payant, à l’usage.', attention: true, guide: [site('Va sur la console de xAI et connecte-toi. Ce compte est à part de ton abonnement X.', 'https://console.x.ai'), 'Mets un petit crédit. Laisse la recharge automatique éteinte.', 'Crée une clé, puis colle-la ici.', 'Choisis ton plafond, puis allume.'], note: 'Avant chaque vidéo, JARVIS compte le prix le plus haut possible. S’il dépasse ton plafond du mois, il ne demande rien. Aucune IA ne peut changer ce plafond.' },
    ollama: { permet: 'Faire tourner des IA sur ton PC, sans internet.', guide: ['Va dans Modèles, puis « Installer Ollama ». Windows te demandera ton accord.', 'Toujours dans Modèles, ajoute le modèle que tu veux.'], vers: ['Ouvrir Modèles', '#a-modeles/mes'] },
    obsidian: { permet: 'Lire et ranger tes notes, dans ton dossier Obsidian.', guide: ['Ferme les autres programmes qui changent ce dossier.', 'Clique sur « Choisir mon dossier » et montre le dossier de ton coffre Obsidian.', 'JARVIS lit tes notes sur ton PC. Il garde une copie avant chaque changement.'], note: 'Sans Obsidian, JARVIS range tes notes dans son propre dossier. Tout marche pareil.' },
    pronote: { permet: 'Voir tes cours, tes devoirs et tes contrôles dans Révisions.', guide: ['Sur l’ordinateur, ouvre ton espace Pronote dans le navigateur.', 'En haut, près de ton nom, clique sur l’icône de QR code.', 'Choisis un code à 4 chiffres : Pronote affiche un QR code. Il ne sert qu’une fois et pas longtemps.', 'Fais-en une capture (touches Windows, Maj et S), puis colle-la ici avec Ctrl et V.', 'Écris le même code à 4 chiffres, puis « Connecter ».'], note: 'Tes cours restent sur ton PC, toujours.' },
    agenda: { permet: 'Voir ton agenda Apple et y ajouter tes séances de révision.', guide: APPLE, note: 'JARVIS ne touche jamais aux événements que tu as écrits.', champs: [['identifiant', 'Ton adresse iCloud', 'email'], ['mot_de_passe', 'Le mot de passe pour application', 'password']] },
    mails: { permet: 'Lire et trier tes mails iCloud. Il ne peut ni répondre ni effacer.', guide: APPLE, note: 'Tes mails sont lus par une IA de ton PC, jamais en ligne.', champs: [['adresse', 'Ton adresse iCloud', 'email'], ['mot_de_passe', 'Le mot de passe pour application', 'password']] },
    x: { permet: 'Relire tes signets et tes posts X, en lecture seule.', guide: ['Lis bien le risque, juste en dessous.', 'Clique sur « Ouvrir la fenêtre » et connecte-toi toi-même : JARVIS ne voit pas ton mot de passe.', 'La fenêtre se ferme quand c’est fait.'], note: 'X interdit la lecture automatique, même de ton propre compte. X peut limiter ou suspendre ton compte. À toi de décider.', attention: true },
    youtube: { permet: 'Suivre une playlist : chaque vidéo que tu y ajoutes est résumée.', guide: [site('Va sur YouTube et ouvre la vidéo de ton choix.', 'https://www.youtube.com'), 'Sous la vidéo : « Enregistrer », puis « Nouvelle playlist ».', 'Choisis « Non répertoriée » : seuls ceux qui ont le lien peuvent la voir.', 'Ouvre la playlist, copie son lien et colle-le ici.'], note: '« Privée » ne marche pas : JARVIS ne pourrait pas la lire. Il n’a besoin d’aucun compte Google.', champs: [['liste', 'Le lien de ta playlist', 'url', 'https://www.youtube.com/playlist?list=…']] },
    meteo: { permet: 'Voir le temps dans ta ville.', guide: ['Écris le nom de ta ville, puis « Chercher ».', 'Clique sur la bonne ville.'], note: 'Le service s’appelle Open-Meteo. Il reçoit le nom de la ville, rien d’autre. Gratuit, sans compte.' },
    sante: { permet: 'Voir ton sommeil, ton sport et tes pas, lus sur ton PC.', guide: ['Sur l’iPhone, ouvre Santé et touche ta photo ou tes initiales, en haut à droite.', 'Tout en bas : « Exporter toutes les données Santé ». Attends un peu.', 'Choisis « Enregistrer dans Fichiers », puis un dossier d’iCloud Drive.', 'Sur ton PC, clique sur « Choisir le dossier » et montre ce même dossier.'], note: 'Ta santé reste sur ton PC, toujours. Refais l’export quand tu veux des chiffres neufs.' },
    github: { permet: 'Chercher les nouvelles versions de JARVIS.', guide: ['Allume la recherche ici. Il n’y a pas de compte à créer.', 'Rien ne s’installe sans ton accord : regarde dans Machine, puis Sauvegardes.'], note: 'JARVIS lit seulement la page publique de ses versions.' },
    micro: { permet: 'Dire « Jarvis », dicter et lui répondre à voix haute.', guide: ['Télécharge l’écoute : elle marche ensuite sans internet.', 'Allume le micro.', 'Si rien ne se passe : dans Windows, ouvre Paramètres, « Confidentialité et sécurité », « Microphone », et autorise les applications de bureau.'], note: 'Ta voix est comprise sur ton PC. Rien n’est enregistré.' },
    claude_desktop: { permet: 'Laisser l’application Claude chercher dans les notes que TU choisis.', guide: ['Installe l’application Claude pour Windows et connecte-toi.', 'Ici, clique sur « Brancher ». Windows te demande ton accord.', 'Coche les dossiers de notes que Claude a le droit de lire.', 'Ferme Claude complètement, puis rouvre-le.'], note: 'Santé, cours, mots de passe et notes sensibles ne sont jamais donnés, même dans un dossier coché.' }
  };

  function service(id) { return X.v.find(function (x) { return x.id === id; }); }
  function choisir(id) { ui.ici = id; ui.champs = {}; ui.villes = null; ui.image = null; if (id === 'claude') IA.lire(); if (id === 'micro') VOIX.lire(); if (id === 'claude_desktop') LIENS.lire(); if (id === 'sante') VIE.lire(); }
  C.ouvrirConnexion = function (id) { choisir(id); if (/^a-connexions/.test(J.vue())) C.redessiner(); else J.naviguer('#a-connexions/services'); };

  /* ---------------- La liste, à gauche ---------------- */
  function signe(x) { return h('i', { class: 'coque-etat ' + x.etat, 'aria-hidden': 'true' }); }
  function rang(x) {
    var ici = ui.ici === x.id;
    return h('li', {}, h('button', { class: 'ligne coque-service' + (ici ? ' choisi' : ''), type: 'button', 'data-service': x.id, 'aria-pressed': String(ici), onclick: function () { choisir(x.id); C.redessiner(); C.descendre('connexion-fiche'); } }, signe(x), h('span', { class: 'l-texte' }, h('b', { text: x.nom }), h('span', { text: ETATS[x.etat] || x.etat }))));
  }
  C.page({ id: 'coque-connexions', titre: 'Mes connexions', aide: 'Brancher tes comptes et tes services.', sources: ['connexions'], facultatives: ['ia', 'voix', 'liens', 'vie', 'monde', 'public'], quitter: function () { ui.champs = {}; ui.image = null; }, dessiner: function (el) {
    var l = X.v, n = l.filter(function (x) { return x.etat === 'branche'; }).length, vus = {};
    var groupes = GROUPES.map(function (g) { return [g[0], g[1].map(function (id) { vus[id] = true; return service(id); }).filter(Boolean)]; });
    var reste = l.filter(function (x) { return !vus[x.id]; }); if (reste.length) groupes.push(['Autres', reste]);
    var x = ui.ici && service(ui.ici);
    el.appendChild(h('div', { class: 'coque-deux' + (x ? ' ouverte' : '') },
      h('nav', { class: 'brique coque-liste', 'aria-label': 'Services' }, h('p', { class: 'coque-compte', text: n ? api.pluriel(n, 'service connecté', 'services connectés') : 'Rien n’est connecté' }), groupes.filter(function (g) { return g[1].length; }).map(function (g) { return [h('h2', { text: g[0] }), h('ul', { class: 'lignes serrees' }, g[1].map(rang))]; })),
      h('div', { class: 'coque-fiche', id: 'connexion-fiche' }, x ? fiche(x) : C.brique('Choisis un service dans la liste', [C.dit('Chaque service a son guide, étape par étape. Rien ne se branche sans toi.'), C.discret('Tes mots de passe et tes clés vont dans le coffre de Windows. Une fois envoyés, JARVIS ne les montre plus jamais.')]))));
  } });

  /* ---------------- La fiche, à droite ---------------- */
  function etape(x, i) {
    if (typeof x === 'string') return h('li', {}, h('p', { text: x }));
    return h('li', {}, h('p', { text: x.t }), x.lien ? C.bouton('Ouvrir cette page', function () { C.ouvrirSite(x.lien); }, { cls: 'petit', cle: 'site' }) : null,
      x.copie ? h('div', { class: 'coque-commande' }, h('code', { text: x.copie }), C.bouton('Copier', function () { copier(x.copie); }, { cls: 'petit', dit: 'Copier : ' + x.copie })) : null);
  }
  function copier(t) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { J.dire('Copié. Colle-le avec un clic droit dans PowerShell.', 6000); }, function () { C.rater('Copie impossible : sélectionne le texte à la main.'); }); }
  function fiche(x) {
    var s = S[x.id] || { permet: '', guide: [] }, ok = x.etat === 'branche', e = ui.essai[x.id];
    return [
      C.brique(x.nom, [h('p', { class: 'coque-gros-etat ' + x.etat, id: 'connexion-etat' }, signe(x), h('b', { text: ETATS[x.etat] || x.etat })), x.detail ? C.dit(x.detail) : null, C.dit(s.permet),
        e ? h('p', { class: 'dit' + (e.ok ? ' coque-ok' : ' coque-attention'), id: 'connexion-essai', text: e.message || (e.ok ? 'Ça marche.' : 'Ça ne marche pas.') }) : null,
        x.etat === 'absent' ? null : C.barre(C.bouton('Tester', function () { ui.essai[x.id] = null; C.agir('test ' + x.id, 'connexion_tester', { id: x.id }, { relire: ['connexions'] }).then(function (r) { if (r) { ui.essai[x.id] = r.r; C.redessiner(); } }); }, { cle: 'test ' + x.id, pendant: 'Je teste…', id: 'connexion-tester' }),
          C.confirme('Déconnecter', 'Oui, tout effacer', function () { C.agir('quit ' + x.id, x.id === 'obsidian' ? 'coffre_quitter' : x.id === 'x' ? 'x_oublier' : 'connexion_quitter', x.id === 'obsidian' || x.id === 'x' ? {} : { id: x.id }, { relire: ['connexions', 'modeles'], ok: x.nom + ' est déconnecté.' }).then(function (r) { if (r) { ui.essai[x.id] = null; ui.champs = {}; C.redessiner(); } }); }, { cle: 'quit ' + x.id, id: 'connexion-quitter' })),
        x.etat === 'absent' ? null : C.discret(x.secret ? 'Déconnecter efface aussi son mot de passe ou sa clé du coffre de Windows.' : 'Déconnecter efface ce que JARVIS a retenu de ce service.')]),
      C.brique(ok ? 'Refaire le branchement' : 'Pas à pas', [s.guide.length ? h('ol', { class: 'coque-guide' }, s.guide.map(etape)) : null, s.note ? h('p', { class: 'coque-note' + (s.attention ? ' forte' : ''), text: s.note }) : null, geste(x, s)], { id: 'connexion-guide' }),
      x.id === 'gemini' && x.etat !== 'absent' ? rechercheWeb(x) : null
    ].filter(Boolean);
  }
  function regler(x, champs, ok) { return C.agir('regler', 'connexion_regler', { id: x.id, champs: champs }, { relire: ['connexions', 'modeles'], ok: ok || 'C’est noté.' }).then(function (r) { ui.essai[x.id] = null; if (r) { ui.champs = {}; C.redessiner(); } return r; }); }
  /* Certains services ont besoin d'une brique : on l'allume ici, sans aller au Catalogue */
  var BRIQUE = { x: 'x', meteo: 'meteo' };
  function geste(x, s) {
    if (BRIQUE[x.id] && !J.brique(BRIQUE[x.id])) return h('div', { class: 'pile' }, C.dit('D’abord, allume sa brique.'), C.barre(C.bouton('Allumer « ' + x.nom + ' »', function () { C.agir('regler', 'brique_regler', { id: BRIQUE[x.id], active: true }, { relire: ['connexions'], ok: x.nom + ' est allumé.' }).then(function () { J.relireBriques().then(function () { C.redessiner(); }); }); }, { cls: 'plein', cle: 'regler', id: 'cx-brique' })));
    if (s.champs) return h('form', { class: 'formulaire', id: 'connexion-form', onsubmit: function (e) { e.preventDefault(); regler(x, Object.assign({}, ui.champs), x.nom + ' : reçu.'); } },
      s.champs.map(function (c) { return C.champ(c[1], C.saisie(ui.champs, c[0], { id: 'cx-' + c[0], type: c[2], max: 400, place: c[3], brut: true, requis: true })); }), C.bouton(x.etat === 'absent' ? 'Connecter' : 'Remplacer', null, { cls: 'plein', envoi: true, cle: 'regler', pendant: 'Un instant…', id: 'connexion-envoyer' }));
    return ({ claude: claude, xai: xai, chatgpt: allumer, grok: allumer, obsidian: obsidian, pronote: pronote, x: fenetreX, meteo: meteo, sante: sante, micro: micro, github: versions, claude_desktop: bureau, ollama: function () { return C.barre(C.bouton(s.vers[0], function () { J.naviguer(s.vers[1]); }, { cls: 'plein' })); } }[x.id] || function () { return null; })(x);
  }
  function allumer(x) { var on = x.etat === 'branche' || x.etat === 'panne'; return C.lignes([C.ligne({ titre: 'Utiliser ' + x.nom, detail: on ? 'JARVIS peut lui demander.' : 'Coupé : rien ne part.', fin: C.bascule('Utiliser ' + x.nom, on, function () { regler(x, { actif: !on }, on ? x.nom + ' est coupé.' : x.nom + ' est allumé.'); }, { cle: 'regler', id: 'cx-actif' }) })]); }
  /* Chercher sur le web : Gemini gratuit s'il réussit un vrai essai, sinon ce que Kayd a choisi */
  function rechercheWeb(x) {
    var w = PUBLIC.v && PUBLIC.v.web; if (!w) { if (!PUBLIC.lu) PUBLIC.lire(); return C.brique('Recherche web', [C.discret(PUBLIC.panne || 'Lecture en cours.')]); }
    var e = ui.essai.web;
    function garder(champs, ok) { return C.agir('web', 'connexion_regler', { id: 'gemini', champs: champs }, { ok: ok }).then(function (r) { if (r) PUBLIC.lire(); }); }
    return C.brique('Recherche web', [
      C.dit(!w.gemini ? 'Aujourd’hui, JARVIS cherche avec ton abonnement Claude. Un essai réussi fait passer les recherches par ta clé gratuite.' : w.reprise ? w.pourquoi + ' Nouvel essai ' + C.quand(w.reprise) + '.' : 'JARVIS cherche avec ta clé gratuite. Recherches aujourd’hui : ' + w.faites + '.'),
      e ? h('p', { class: 'dit' + (e.ok ? ' coque-ok' : ' coque-attention'), id: 'web-essai', text: e.message }) : null,
      C.barre(C.bouton(w.gemini ? 'Refaire l’essai' : 'Essayer la recherche', function () { ui.essai.web = null; C.agir('web', 'connexion_tester', { id: 'web' }).then(function (r) { if (r) { ui.essai.web = r.r; PUBLIC.lire(); C.redessiner(); } }); }, { cls: w.gemini ? 'petit' : 'plein', cle: 'web', pendant: 'Je cherche…', id: 'web-essayer' }),
        w.gemini ? C.bouton('Couper', function () { ui.essai.web = null; garder({ web: false }, 'Les recherches repassent par Claude.'); }, { cls: 'petit', cle: 'web', id: 'web-couper' }) : null),
      C.champ('Si Gemini ne peut pas chercher', C.liste({ v: w.sinon }, 'v', [['attendre', 'Attendre qu’il revienne'], ['claude', 'Passer par Claude']], { id: 'web-sinon', cle: 'web', quand: function (v) { garder({ sinon: v }, 'C’est noté.'); } })),
      h('p', { class: 'coque-note', text: 'Google garde et relit ce que reçoit une clé gratuite : seules des questions sans rien de toi partent. Ses conditions demandent d’avoir 18 ans, et l’offre payante pour les applications proposées en Europe. Lis-les avant d’allumer.' }),
      C.barre(C.bouton('Lire les conditions', function () { C.ouvrirSite('https://ai.google.dev/gemini-api/terms'); }, { cls: 'petit', cle: 'site' }))
    ], { id: 'connexion-web' });
  }
  /* La seule IA payée à l'usage : la clé, la bascule et le plafond sont trois gestes de Kayd */
  function xai(x) {
    var g = PUBLIC.v && PUBLIC.v.grok; if (!g) { if (!PUBLIC.lu) PUBLIC.lire(); return C.discret(PUBLIC.panne || 'Lecture en cours.'); }
    var c = ui.champs; if (c.plafond == null) c.plafond = g.plafond;
    function puis() { return function (r) { if (r) PUBLIC.lire(); return r; }; }
    return h('div', { class: 'pile' }, g.cle ? C.lignes([C.ligne({ titre: 'Utiliser Grok payant', attention: g.actif && !g.possible, detail: [g.actif ? g.possible ? 'Allumé.' : 'Plafond atteint : il s’arrête.' : 'Éteint : rien ne part, rien n’est payé.', api.nombre(g.depense, 2) + ' $ dépensés sur ' + api.nombre(g.plafond, 2) + ' $ ce mois-ci.'], fin: C.bascule('Utiliser Grok payant', g.actif, function () { regler(x, { actif: !g.actif }, g.actif ? 'Grok payant est éteint.' : 'Grok payant est allumé.').then(puis()); }, { cle: 'regler', id: 'cx-xai-actif' }) })]) : null,
      g.cle ? h('form', { class: 'formulaire', id: 'cx-xai-form', onsubmit: function (e) { e.preventDefault(); regler(x, { plafond: +c.plafond || 0 }, 'Plafond noté.').then(puis()); } }, C.champ('Plafond par mois, en dollars', C.saisie(c, 'plafond', { type: 'number', min: 0, haut: 200, id: 'cx-plafond' }), 'Une vidéo coûte ' + api.nombre(g.au_plus, 2) + ' $ au plus. Le prix réel est compté après.'), C.bouton('Garder', null, { envoi: true, cle: 'regler', id: 'cx-plafond-garder' })) : null,
      h('form', { class: 'formulaire', id: 'connexion-form', onsubmit: function (e) { e.preventDefault(); regler(x, { cle: c.cle }, 'Clé reçue. Il reste à l’allumer.').then(puis()); } }, C.champ(g.cle ? 'Une autre clé' : 'Ta clé xAI', C.saisie(c, 'cle', { id: 'cx-cle', type: 'password', max: 400, brut: true, requis: true })), C.bouton(g.cle ? 'Remplacer' : 'Garder la clé', null, { cls: g.cle ? '' : 'plein', envoi: true, cle: 'regler', pendant: 'Un instant…', id: 'connexion-envoyer' })),
      g.appels.length ? h('div', { class: 'pile' }, h('h3', { text: 'Derniers paiements' }), C.lignes(g.appels.slice(0, 6).map(function (a) { return C.ligne({ titre: api.nombre(a.cout, 3) + ' $' + (a.exact ? '' : ', au plus'), detail: C.quand(a.t) }); }))) : null);
  }
  function versions(x) {
    var on = x.etat === 'branche';
    return C.lignes([C.ligne({ titre: 'Chercher les nouvelles versions', detail: on ? 'JARVIS regarde de temps en temps.' : 'Coupé : rien ne part.', fin: C.bascule('Chercher les nouvelles versions', on, function () { C.agir('regler', 'brique_regler', { id: 'maj', active: !on }, { relire: ['connexions', 'briques'], ok: on ? 'C’est coupé.' : 'C’est allumé.' }).then(J.relireBriques); }, { cle: 'regler', id: 'cx-actif' }) })]);
  }
  function claude(x) {
    var r = IA.v && IA.v.reglages, on = r ? r.claude_actif : x.etat === 'branche', c = ui.champs;
    if (c.part_forfait == null) c.part_forfait = r ? r.part_forfait : ''; if (c.reserve_kayd == null) c.reserve_kayd = r ? r.reserve_kayd : '';
    // Coupure de sécurité du moteur (crédits payants) : lui seul la pose, un clic de Kayd la lève
    var coupe = IA.v && IA.v.forfait && IA.v.forfait.coupe ? h('div', { class: 'pile', id: 'cx-claude-coupe' }, h('p', { class: 'message-attention', text: 'Claude est coupé : des crédits payants semblaient utilisés.' }), C.barre(C.bouton('J’ai vérifié, réactiver', function () { C.agir('rouvrir', 'claude_rouvrir', {}, { relire: ['connexions'], ok: 'Claude est allumé.' }).then(function () { IA.lire(); }); }, { cls: 'plein', cle: 'rouvrir', id: 'cx-rouvrir' }))) : null;
    var lien = x.etat === 'absent' ? null : C.barre(C.bouton('Se connecter', function () { regler(x, { connecter: true }, 'Claude est relié à ton compte.').then(function () { IA.lire(); }); }, { cls: x.etat === 'a_finir' && !on ? 'plein' : 'petit', cle: 'connecter', pendant: 'Finis dans ton navigateur…', id: 'cx-claude-lien' }));
    return h('div', { class: 'pile' }, coupe, lien, C.lignes([C.ligne({ titre: 'Utiliser Claude', detail: on ? 'JARVIS peut lui demander.' : 'Coupé : rien ne part.', fin: C.bascule('Utiliser Claude', on, function () { regler(x, { actif: !on }, on ? 'Claude est coupé.' : 'Claude est allumé.').then(function () { IA.lire(); }); }, { cle: 'regler', id: 'cx-actif' }) })]),
      on ? h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); regler(x, { part_forfait: +c.part_forfait || 0, reserve_kayd: +c.reserve_kayd || 0 }).then(function () { IA.lire(); }); } },
        C.champ('Part de ton forfait pour JARVIS, en %', C.saisie(c, 'part_forfait', { type: 'number', min: 0, haut: 100, id: 'cx-part' })), C.champ('JARVIS s’arrête quand le forfait est utilisé à, en %', C.saisie(c, 'reserve_kayd', { type: 'number', min: 0, haut: 100, id: 'cx-reserve' }), 'Le reste est gardé pour toi.'), C.bouton('Garder', null, { envoi: true, cle: 'regler', id: 'cx-garder' })) : null);
  }
  function obsidian(x) { return C.barre(C.bouton(x.etat === 'branche' ? 'Changer de dossier' : 'Choisir mon dossier', function () { C.agir('coffre', 'coffre_choisir', {}, { relire: ['connexions'], ok: function (r) { return r ? 'Dossier choisi. Je lis tes notes.' : 'Rien n’a changé.'; } }); }, { cls: 'plein', cle: 'coffre', pendant: 'Choisis dans la fenêtre…', id: 'cx-coffre' })); }
  function pronote() {
    var c = ui.champs, f = h('input', { type: 'file', accept: 'image/*', hidden: true, id: 'cx-image', onchange: function () { if (f.files[0]) recevoir(f.files[0]); } });
    return h('form', { class: 'pile', onsubmit: function (e) {
      e.preventDefault(); if (!ui.image) { C.rater('Colle d’abord l’image du QR code.'); return; } if (!/^\d{4}$/.test(c.pin || '')) { C.rater('Le code a 4 chiffres.'); return; }
      C.agir('regler', 'revisions_pronote', { image: ui.image, pin: c.pin }, { relire: ['connexions'], ok: 'Pronote est connecté.' }).then(function (r) { ui.image = null; if (r) ui.champs = {}; C.redessiner(); });
    } }, h('div', { class: 'depot' + (ui.image ? ' plein' : ''), id: 'cx-depot' }, h('p', { class: 'dit', text: ui.image ? 'Image reçue.' : 'Colle ici ta capture : Ctrl et V' }), f, C.bouton(ui.image ? 'Changer d’image' : 'Ou choisir un fichier', function () { f.click(); }, { cls: 'petit' })),
      h('div', { class: 'formulaire' }, C.champ('Le code à 4 chiffres', C.saisie(c, 'pin', { id: 'cx-pin', max: 4, mode: 'numeric', requis: true }), null, 'court'), C.bouton('Connecter', null, { cls: 'plein', envoi: true, cle: 'regler', pendant: 'Je lis le QR code…', id: 'connexion-envoyer' })));
  }
  function recevoir(f) { f.arrayBuffer().then(function (b) { ui.image = Array.from(new Uint8Array(b)); C.redessiner(); }, function () { C.rater('Image illisible.'); }); }
  document.addEventListener('paste', function (e) {
    if (ui.ici !== 'pronote' || !C.visible('coque-connexions')) return;
    var f = Array.prototype.find.call(e.clipboardData && e.clipboardData.files || [], function (y) { return /^image\//.test(y.type); }); if (f) { e.preventDefault(); recevoir(f); }
  });
  function fenetreX() { return C.barre(C.bouton('J’accepte le risque : ouvrir la fenêtre', function () { C.agir('regler', 'x_connexion', {}, { relire: ['connexions'], ok: 'X est connecté.' }); }, { cls: 'plein', cle: 'regler', pendant: 'Connecte-toi dans la fenêtre…', id: 'cx-x' })); }
  function meteo() {
    var c = ui.champs, v = MONDE.v && MONDE.v.meteo && MONDE.v.meteo.ville;
    return h('div', { class: 'pile' }, v ? C.dit('Ta ville : ' + v.nom + '.') : null, h('form', { class: 'saisie', onsubmit: function (e) { e.preventDefault(); C.agir('villes', 'monde_villes', { nom: c.ville }).then(function (r) { if (r) { ui.villes = r.r; C.redessiner(); } }); } }, C.saisie(c, 'ville', { id: 'cx-ville', place: 'Nom de la ville', dit: 'Nom de la ville', max: 80, requis: true }), C.bouton('Chercher', null, { envoi: true, cle: 'villes', pendant: 'Je cherche…', id: 'cx-chercher' })),
      ui.villes ? ui.villes.length ? C.lignes(ui.villes.map(function (y) { return C.ligne({ titre: y.nom, detail: y.pays, fin: C.bouton('Choisir', function () { C.agir('regler', 'monde_ordre', { ordre: { quoi: 'meteo', active: true, ville: y } }, { relire: ['connexions', 'monde'], ok: 'Météo : ' + y.nom + '.' }).then(function (r) { if (r) { ui.villes = null; ui.champs = {}; C.redessiner(); } }); }, { cls: 'petit', cle: 'regler', dit: 'Choisir ' + y.nom + (y.pays ? ', ' + y.pays : '') }) }); })) : h('p', { class: 'vide', text: 'Aucune ville trouvée. Vérifie le nom.' }) : null);
  }
  function sante() {
    var g = VIE.v && VIE.v.reglages;
    return h('div', { class: 'pile' }, g && g.dossier_sante ? C.dit('Dossier lu : ' + g.dossier_sante) : null, C.barre(C.bouton(g && g.dossier_sante ? 'Changer de dossier' : 'Choisir le dossier', function () {
      C.agir('dossier', 'vie_dossier', {}).then(function (r) { if (!r || !r.r) return null; return VIE.lire().then(function () { return C.agir('regler', 'vie_ordre', { ordre: { quoi: 'regler', reglages: Object.assign({}, VIE.v && VIE.v.reglages, { dossier_sante: r.r }) } }, { relire: ['connexions', 'vie'], ok: 'Dossier choisi. JARVIS le lira.' }); }); });
    }, { cls: 'plein', cle: 'dossier', pendant: 'Choisis dans la fenêtre…', id: 'cx-sante' })));
  }
  function micro() {
    var v = VOIX.v; if (!v) return C.discret(VOIX.panne || 'Lecture en cours.');
    var p = v.paquets.find(function (y) { return y.id === 'ecoute'; }), on = v.reglages.ecoute;
    return h('div', { class: 'pile' }, C.lignes([
      p ? C.ligne({ titre: 'L’écoute', detail: p.installe ? 'Installée' : C.octets(p.octets) + ' à télécharger, une seule fois', cle: 'ecoute', fin: p.installe ? null : C.bouton('Télécharger', function () { var voir = C.calme(function () { C.redessiner('voix'); }); ui.avance = { recu: 0, total: 0 }; C.agir('voix', 'voix_installer', { id: 'ecoute' }, { relire: ['voix', 'connexions'], ok: 'L’écoute est installée.', suivi: function (m) { ui.avance = m; voir(); } }).then(function () { ui.avance = null; C.redessiner(); }); }, { cls: 'petit', cle: 'voix', pendant: 'En cours…', id: 'cx-ecoute' }),
        dessous: ui.avance ? C.progres(ui.avance.recu, ui.avance.total, 'Téléchargement :') : null }) : null,
      C.ligne({ titre: 'Écouter le micro', detail: !v.micro ? 'Aucun micro trouvé. Branche-en un.' : on ? 'Dis « Jarvis », puis ta demande.' : 'Coupé', attention: !v.micro, fin: C.bascule('Écouter le micro', on, function () { C.agir('regler', 'voix_regler', { reglages: Object.assign({}, v.reglages, { ecoute: !on }) }, { relire: ['voix', 'connexions'], ok: on ? 'Micro coupé.' : 'Micro allumé.' }); }, { cle: 'regler', id: 'cx-micro', eteint: !on && (!v.micro || !(p && p.installe)) }) })]));
  }
  function bureau() {
    var l = LIENS.v; if (!l) return C.discret(LIENS.panne || 'Lecture en cours.');
    var dossiers = C.dossiers();
    l.partages.forEach(function (d) { if (dossiers.indexOf(d) < 0) dossiers.push(d); });
    var coches = l.partages.slice();
    return h('div', { class: 'pile' }, C.lignes(l.logiciels.map(function (y) {
      return C.ligne({ titre: y.nom, detail: !y.installe ? 'Pas installé sur ce PC' : y.relie ? 'Branché' : 'Pas branché', cle: 'lien ' + y.id, fin: y.installe ? C.bouton(y.relie ? 'Débrancher' : 'Brancher', function () { C.agir('lien ' + y.id, 'relier_claude', { logiciel: y.id, actif: !y.relie }, { relire: ['liens', 'connexions'], ok: function (r) { return r && r.message || 'C’est fait.'; } }); }, { cls: 'petit', cle: 'lien ' + y.id, pendant: 'Réponds dans la fenêtre…', dit: (y.relie ? 'Débrancher ' : 'Brancher ') + y.nom }) : null });
    })), h('h3', { text: 'Les dossiers qu’il a le droit de lire' }), dossiers.length ? C.cases(coches, dossiers.map(function (d) { return [d, d]; }), { id: 'cx-partage', dit: 'Les dossiers qu’il a le droit de lire', quand: function () { C.agir('partage', 'partager_avec_claude', { dossiers: coches }, { relire: ['liens', 'connexions'], ok: 'C’est noté.' }); } }) : h('p', { class: 'vide', text: 'Aucun dossier de notes pour l’instant.' }), l.partages.length ? null : C.discret('Rien n’est partagé.'));
  }

  C.fiche({ id: 'connexions', nom: 'Connexions', question: 'À quoi JARVIS est-il relié ?', entree: true, app: { onglets: [{ id: 'services', nom: 'Services', module: 'coque-connexions' }] } });
  C.aide('connexions', 'Ici, tu relies JARVIS à tes comptes et à tes services. Tout est coupé au départ.', 'Choisis un service dans la liste : son guide s’ouvre, étape par étape.', ['« Tester » vérifie que ça marche vraiment.', '« Déconnecter » efface tout, mot de passe compris.', 'Tes mots de passe vont dans le coffre de Windows. JARVIS ne les montre plus jamais.'], ['ouvre Connexions']);
})();
