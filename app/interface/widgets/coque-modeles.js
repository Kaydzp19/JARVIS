/* =====================================================================
   LA COQUE · Modèles : mes IA, qui fait quoi, les règles d'Auto, l'examen
   ---------------------------------------------------------------------
   Vide au départ. Rien n'est conseillé, rien n'est choisi à la place de Kayd :
   chaque modèle, chaque rôle et chaque règle vient d'un clic de sa part.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var M = C.source('modeles');
  var ui = { nom: '', serveur: { nom: '', adresse: '', jeton: '' }, tele: null, ouvert: null, reglages: null, effacer: true, regle: null, question: null, choisis: null, avance: null, voir: null };
  var NUAGE = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', grok: 'Grok' };
  function ordre(cle, o, x) { return C.agir(cle, 'modeles_ordre', { ordre: o }, Object.assign({ relire: ['modeles'] }, x || {})); }

  /* ---------------- Dire un modèle en clair ---------------- */
  function local(cle) { return /^(ollama|srv):/.test(cle || ''); }
  function trouver(cle) { return M.v && M.v.miens.find(function (x) { return x.cle === cle; }); }
  function nomDe(cle) { if (cle === 'auto') return 'Auto'; var x = trouver(cle); return x ? x.nom : cle ? cle.replace(/^\w+:/, '') : ''; }
  function ou(x) { return x.source === 'ollama' ? 'Sur mon PC' : x.source === 'serveur' ? 'Sur mon PC, par un serveur' : 'En ligne, avec mon compte ' + (NUAGE[x.source] || x.source); }
  var TIENT = { oui: 'Tient sur ma carte graphique', partie: 'Tient en partie sur ma carte : plus lent', non: 'Trop gros pour ma carte : très lent', inconnu: 'Taille pas encore connue' };
  function vitesse(v) { return v ? api.nombre(v, v < 10 ? 1 : 0) + ' jetons par seconde' : ''; }
  function secondes(ms) { return ms == null ? '' : api.nombre(ms / 1000, 1) + ' s'; }
  function options(o) {
    o = o || {};
    return M.v.miens.filter(function (x) { return (!o.local || x.local) && (!o.vision || x.vision); }).map(function (x) { return [x.cle, x.nom + (x.local ? '' : ' (en ligne)')]; });
  }
  J.coque.modeles = { nom: nomDe, options: function (o) { return M.v ? options(o) : []; }, local: local };

  /* =================================================================
     1. MES MODÈLES
     ================================================================= */
  function monModele(x) {
    var v = M.v, dt = [ou(x) + (x.octets ? ', ' + C.octets(x.octets) : '')];
    if (x.source === 'ollama' && !x.present) dt.push('Plus sur le disque : télécharge-le à nouveau, ou retire-le.');
    else if (x.source === 'ollama') dt.push(TIENT[x.tient] || TIENT.inconnu);
    if (x.essai) dt.push(x.essai.ok ? 'Testé : il répond en ' + secondes(x.essai.ms) + (x.essai.vitesse ? ', ' + vitesse(x.essai.vitesse) : '') : 'Test raté : ' + x.essai.message);
    var reg = ui.ouvert === 'reg ' + x.cle, ret = ui.ouvert === 'ret ' + x.cle, cle = 'test ' + x.cle;
    return C.ligne({ titre: x.nom, detail: dt, cle: x.cle, attention: !!(x.essai && !x.essai.ok) || x.source === 'ollama' && !x.present, ouverte: reg || ret, fin: [
      C.bouton('Tester', function () { C.agir(cle, 'modele_tester', { cle: x.cle }, { relire: ['modeles'], ok: function (r) { return r.ok ? x.nom + ' répond.' : x.nom + ' ne répond pas : ' + r.message; } }); }, { cls: 'petit', cle: cle, pendant: 'Je teste…', eteint: v.occupe }),
      C.bouton('Réglages', function () { ui.ouvert = reg ? null : 'reg ' + x.cle; ui.reglages = C.copie(x.reglages || {}); C.redessiner(); }, { cls: 'petit', ouvert: reg }),
      C.bouton('Retirer', function () { ui.ouvert = ret ? null : 'ret ' + x.cle; ui.effacer = false; C.redessiner(); }, { cls: 'petit discret', ouvert: ret })
    ], dessous: reg ? reglages(x) : ret ? retirer(x) : null });
  }
  function reglages(x) {
    var r = ui.reglages;
    if (r.contexte == null) r.contexte = 8192; if (r.temperature == null) r.temperature = 0.7; if (!r.reflexion) r.reflexion = 'auto';
    var tailles = [[4096, 'Court : quelques pages'], [8192, 'Moyen : une dizaine de pages'], [16384, 'Long : une vingtaine de pages'], [32768, 'Très long : une quarantaine de pages'], [65536, 'Énorme : un petit livre']];
    if (!tailles.some(function (t) { return t[0] === r.contexte; })) tailles.unshift([r.contexte, api.nombre(r.contexte, 0) + ' jetons']);
    var dit = h('span', { class: 'champ-aide', id: 'mod-temp-dit', text: ton(r.temperature) });
    return h('div', { class: 'coque-dessous' }, h('div', { class: 'formulaire' },
      x.local ? C.champ('Ce qu’il garde en tête', C.liste(r, 'contexte', tailles, { id: 'mod-contexte', quand: function (v) { r.contexte = +v; } }), 'Plus long : plus de mémoire prise sur la carte.') : null,
      C.champ('Réfléchir avant de répondre', C.liste(r, 'reflexion', [['auto', 'Il décide'], ['non', 'Jamais'], ['faible', 'Un peu'], ['moyenne', 'Moyen'], ['forte', 'Beaucoup']], { id: 'mod-reflexion' }), 'Plus il réfléchit, plus c’est lent.'),
      x.local ? C.champ('Style', [C.saisie(r, 'temperature', { type: 'range', min: 0, haut: 1.5, pas: 0.1, id: 'mod-temperature', quand: function (v) { r.temperature = +v; dit.textContent = ton(+v); } }), dit]) : null),
      C.barre(C.bouton('Garder', function () { ordre('reg', { type: 'regler', cle: x.cle, reglages: r }, { ok: 'Réglages gardés.' }).then(function (y) { if (y) { ui.ouvert = null; C.redessiner(); } }); }, { cls: 'plein', cle: 'reg', id: 'mod-garder' }), C.bouton('Annuler', function () { ui.ouvert = null; C.redessiner(); }, { cls: 'discret' })));
  }
  function ton(t) { return t < 0.35 ? 'Précis, toujours pareil' : t < 0.95 ? 'Équilibré' : 'Créatif, plus surprenant'; }
  function retirer(x) {
    var disque = x.source === 'ollama' && x.present;
    return h('div', { class: 'coque-dessous' },
      C.dit(disque ? 'Il quitte ta liste. Son fichier peut rester sur le disque, pour plus tard.' : 'Il quitte ta liste. Tu pourras le remettre quand tu veux.'),
      disque ? C.cases(ui.effacer ? ['oui'] : [], [['oui', 'Effacer aussi son fichier', 'Libère ' + (C.octets(x.octets) || 'de la place') + '. Il faudra le télécharger à nouveau.']], { id: 'mod-effacer', quand: function () { ui.effacer = !ui.effacer; } }) : null,
      C.barre(boutonRetirer(x), C.bouton('Garder ce modèle', function () { ui.ouvert = null; C.redessiner(); }, { cls: 'discret' })));
  }
  function boutonRetirer(x) {
    return C.confirme('Retirer', 'Oui, retirer', function () { ordre('ret', { type: 'retirer', cle: x.cle, effacer: ui.effacer }, { ok: x.nom + ' est retiré.' }).then(function (y) { if (y) { ui.ouvert = null; C.redessiner(); } }); }, { cle: 'ret', id: 'mod-retirer' });
  }

  function telecharger(nom) {
    nom = nom.trim(); if (!nom) return;
    ui.tele = { nom: nom, recu: 0, total: 0, arret: false };
    var voir = C.calme(function () { var p = document.getElementById('mod-progres'); if (p && ui.tele) p.replaceWith(barreTele()); });
    C.agir('tele', 'modele_telecharger', { modele: nom }, { relire: ['modeles'], ok: function () { return ui.tele && ui.tele.arret ? 'Téléchargement arrêté.' : nom + ' est prêt.'; }, suivi: function (m) { if (ui.tele) { ui.tele.recu = m.recu || 0; ui.tele.total = m.total || 0; voir(); } } })
      .then(function (x) { if (x && !(ui.tele && ui.tele.arret)) ui.nom = ''; ui.tele = null; C.redessiner(); });
  }
  function barreTele() { return h('div', { id: 'mod-progres' }, C.progres(ui.tele.recu, ui.tele.total, ui.tele.total ? 'Téléchargement de ' + ui.tele.nom + ' :' : 'Je cherche ' + ui.tele.nom + '…')); }

  function parOllama() {
    var o = M.v.ollama, l = o.presents.filter(function (x) { return !x.ajoute; });
    var corps = [C.discret('Ollama est un programme gratuit qui fait tourner les IA sur ton PC. Rien ne part sur internet.')];
    if (!o.installe) corps.push(C.barre(C.bouton('Installer Ollama', function () { C.agir('ollama', 'connecteur_installer', { logiciel: 'ollama' }, { relire: ['modeles'], ok: function (r) { return r && r.message || 'Ollama est installé.'; } }); }, { cls: 'plein', cle: 'ollama', pendant: 'Installation…', id: 'mod-ollama' }), C.occupe('ollama') ? C.bouton('Arrêter', C.arreter, { cls: 'discret' }) : null), C.discret('Windows te demandera ton accord.'));
    else if (!o.repond) corps.push(h('p', { class: 'dit coque-attention', text: 'Ollama est installé, mais il ne répond pas.' }), C.discret('Ouvre « Ollama » depuis le menu Démarrer, puis reviens ici.'), C.barre(C.bouton('Regarder encore', function () { M.lire(); }, { attend: !!M.enCours, id: 'mod-regarder' })));
    else {
      if (l.length) corps.push(h('h3', { text: 'Déjà sur ton disque' }), C.lignes(l.map(function (x) {
        return C.ligne({ titre: x.nom, detail: [C.octets(x.octets) + (x.vision ? ', lit les images' : '')], cle: 'present ' + x.nom, fin: C.bouton('Ajouter', function () { ordre('aj ' + x.nom, { type: 'ajouter', cle: 'ollama:' + x.nom }, { ok: x.nom + ' est ajouté.' }); }, { cls: 'petit', cle: 'aj ' + x.nom }) });
      })));
      corps.push(h('h3', { text: 'En télécharger un' }), h('form', { class: 'saisie', onsubmit: function (e) { e.preventDefault(); telecharger(ui.nom); } },
        C.saisie(ui, 'nom', { id: 'mod-nom', place: 'nom:version', dit: 'Nom du modèle', max: 120, brut: true, requis: true }), C.bouton('Télécharger', null, { envoi: true, cle: 'tele', id: 'mod-telecharger', pendant: 'En cours…', eteint: M.v.occupe })));
      if (ui.tele) corps.push(barreTele(), C.barre(C.bouton('Arrêter', function () { ui.tele.arret = true; C.arreter(); }, { cls: 'discret', id: 'mod-arreter' })));
      corps.push(C.discret('Copie le nom exact depuis le site d’Ollama. JARVIS ne conseille aucun modèle.'), C.barre(C.bouton('Voir la liste sur ollama.com', function () { C.ouvrirSite('https://ollama.com/library'); }, { cls: 'petit discret', cle: 'site' })));
    }
    return C.brique('Sur mon PC, avec Ollama', corps, { id: 'mod-voie-ollama' });
  }
  function parServeur() {
    var s = ui.serveur, l = M.v.serveurs;
    return C.brique('Un serveur sur mon PC', [C.discret('Pour un autre programme d’IA déjà ouvert sur ton PC (« compatible OpenAI »). Seules les adresses de ton PC sont acceptées.'),
      l.length ? C.lignes(l.map(function (x) {
        return C.ligne({ titre: x.nom, cle: 'srv ' + x.id, detail: [x.adresse, x.repond ? api.pluriel(x.modeles.length, 'modèle trouvé', 'modèles trouvés') : 'Ne répond pas : ouvre ce programme.'], attention: !x.repond,
          fin: C.confirme('Retirer', 'Oui, retirer', function () { ordre('srv-ret ' + x.id, { type: 'serveur_retirer', id: x.id }, { ok: 'Serveur retiré.' }); }, { cle: 'srv-ret ' + x.id }),
          dessous: x.modeles.some(function (m) { return !m.ajoute; }) ? h('div', { class: 'coque-dessous' }, C.lignes(x.modeles.filter(function (m) { return !m.ajoute; }).map(function (m) { return C.ligne({ titre: m.nom, cle: 'srvm ' + m.nom, fin: C.bouton('Ajouter', function () { ordre('aj ' + m.nom, { type: 'ajouter', cle: 'srv:' + x.id + ':' + m.nom }, { ok: m.nom + ' est ajouté.' }); }, { cls: 'petit', cle: 'aj ' + m.nom }) }); }))) : null });
      })) : null,
      h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); ordre('srv', { type: 'serveur_ajouter', nom: s.nom.trim(), adresse: s.adresse.trim(), jeton: s.jeton }, { ok: 'Serveur ajouté.' }).then(function (y) { if (y) { ui.serveur = { nom: '', adresse: '', jeton: '' }; C.redessiner(); } }); } },
        C.champ('Son nom', C.saisie(s, 'nom', { id: 'srv-nom', max: 40, requis: true })), C.champ('Son adresse', C.saisie(s, 'adresse', { id: 'srv-adresse', max: 200, place: 'http://127.0.0.1:1234', brut: true, requis: true })), C.champ('Son mot de passe, s’il en a un', C.saisie(s, 'jeton', { id: 'srv-jeton', type: 'password', max: 300 })),
        C.bouton('Ajouter ce serveur', null, { envoi: true, cle: 'srv', id: 'srv-ajouter' }))], { id: 'mod-voie-serveur' });
  }
  function parCompte() {
    return C.brique('Une IA en ligne, avec mon compte', [C.discret('Avec ton abonnement ou une clé gratuite. Le privé ne part jamais : santé, cours, mots de passe et notes sensibles restent sur ton PC.'),
      C.lignes(M.v.nuages.map(function (n) {
        return C.ligne({ titre: n.nom, cle: 'nuage ' + n.id, detail: n.pret ? null : n.pourquoi, fin: n.pret ? null : C.bouton('Connecter', function () { C.ouvrirConnexion(n.id); }, { cls: 'petit', dit: 'Connecter ' + n.nom }),
          dessous: n.pret ? h('div', { class: 'coque-puces' }, n.modeles.map(function (m) { return m.ajoute ? h('span', { class: 'coque-mis', text: m.nom + ' : ajouté' }) : h('button', { class: 'puce', type: 'button', disabled: C.occupe('aj ' + n.id + m.nom), text: 'Ajouter ' + m.nom, onclick: function () { ordre('aj ' + n.id + m.nom, { type: 'ajouter', cle: m.cle || n.id + ':' + m.nom }, { ok: n.nom + ' ' + m.nom + ' est ajouté.' }); } }); })) : null });
      }))], { id: 'mod-voie-compte' });
  }
  /* Personne ne parle encore : on propose, Kayd clique */
  function proposition() {
    var v = M.v; if (v.roles.conversation || !v.miens.length) return null;
    return C.brique('Qui te répond ?', [C.dit('Aucun modèle n’est choisi pour la conversation.'), h('div', { class: 'coque-puces' }, v.miens.slice(0, 6).map(function (x) { return h('button', { class: 'puce', type: 'button', text: x.nom, disabled: C.occupe('role conversation'), onclick: function () { role('conversation', x.cle); } }); }), v.miens.length > 1 ? h('button', { class: 'puce', type: 'button', text: 'Auto : JARVIS choisit', onclick: function () { role('conversation', 'auto'); } }) : null)], { id: 'mod-proposition', cls: 'coque-propose' });
  }
  C.page({ id: 'coque-modeles', titre: 'Mes modèles', aide: 'Ajouter, tester et retirer tes IA.', sources: ['modeles'], dessiner: function (el) {
    var v = M.v, vide = !v.miens.length;
    el.appendChild(h('div', { class: 'coque-pile' },
      vide ? h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun modèle' }), C.dit('Un modèle, c’est une IA. JARVIS en a besoin d’au moins un pour te répondre. Trois façons d’en ajouter :'))
        : C.brique(null, [C.lignes(v.miens.map(monModele)), v.carte ? C.discret('Ta carte : ' + v.carte.nom + ', ' + api.nombre(v.carte.memoire_mo / 1024, 0) + ' Go de mémoire.') : null], { id: 'mod-miens' }),
      proposition(), vide ? null : h('p', { class: 'coque-sous', text: 'Ajouter un modèle' }),
      h('div', { class: 'coque-colonnes' }, parOllama(), h('div', { class: 'pile' }, parCompte(), parServeur()))));
  } });

  /* =================================================================
     2. QUI FAIT QUOI
     ================================================================= */
  function role(r, cle) { return ordre('role ' + r, { type: 'role', role: r, cle: cle }, { ok: 'C’est noté.' }); }
  var ROLES = [
    ['conversation', 'La conversation', 'Il te répond quand tu écris ou quand tu parles.', {}],
    ['images', 'Les images', 'Il regarde les photos et les captures. Il faut un modèle qui lit les images.', { vision: true }],
    ['recherche', 'La recherche dans tes notes', 'Il classe tes notes par sens. Un modèle de ton PC, fait pour ça.', { local: true }],
    ['nuit', 'La nuit', 'Il trie et étudie tes notes pendant que tu dors. Sur ton PC seulement.', { local: true }],
    ['relecture', 'La relecture avant l’envoi', 'Avant qu’une question parte en ligne, il vérifie qu’elle ne contient rien de privé. Sur ton PC seulement.', { local: true }]
  ];
  var E = C.source('entreprise');
  C.page({ id: 'coque-roles', titre: 'Qui fait quoi', aide: 'Quel modèle pour quel travail.', sources: ['modeles'], facultatives: ['entreprise'], dessiner: function (el) {
    var v = M.v;
    if (!v.miens.length) { el.appendChild(sansModele('Ajoute d’abord un modèle. Ensuite, tu choisiras ici qui fait quoi.')); return; }
    function rang(r) {
      var l = options(r[3]), ici = v.roles[r[0]] || '', etat = { v: ici };
      var o = [['', 'Personne']].concat(r[0] === 'conversation' ? [['auto', 'Auto : JARVIS choisit']] : [], l);
      if (ici && !o.some(function (x) { return x[0] === ici; })) o.push([ici, nomDe(ici) + ' (retiré)']);
      return C.ligne({ titre: r[1], detail: l.length || r[0] === 'conversation' ? r[2] : r[2] + ' Tu n’en as pas encore.', cle: 'role ' + r[0], fin: C.liste(etat, 'v', o, { id: 'role-' + r[0], dit: r[1], cle: 'role ' + r[0], garder: true, quand: function (x) { role(r[0], x); } }) });
    }
    var agents = E.v ? E.v.agents.filter(function (a) { return a.moteur !== 'interne'; }) : [];
    el.appendChild(h('div', { class: 'etroit' }, C.brique('JARVIS', [C.lignes(ROLES.map(rang)), C.discret('« Auto » suit tes règles, dans l’onglet « Règles d’Auto ». Le privé reste toujours sur ton PC.')]),
      C.brique('Tes agents', agents.length ? C.lignes(agents.map(function (a) {
        return C.ligne({ titre: a.nom, detail: a.role, cle: 'agent ' + a.nom, fin: C.liste({ v: a.modele || '' }, 'v', [['', 'Comme la conversation']].concat(options()), { id: null, dit: 'Modèle de ' + a.nom, cle: 'agm ' + a.nom, garder: true, quand: function (x) {
          C.agir('agm ' + a.nom, 'entreprise_geste', { geste: { type: 'enregistrer', agent: Object.assign({}, a, { modele: x }), nouveau: false } }, { relire: ['entreprise'], ok: 'C’est noté.' }); } }) });
      })) : [h('p', { class: 'vide', text: E.panne || 'Aucun agent. Crée-les dans l’Atelier.' }), C.barre(C.bouton('Ouvrir l’Atelier', function () { J.naviguer('#a-atelier/agents'); }, { cls: 'petit' }))])));
  } });
  function sansModele(t) { return h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun modèle' }), C.dit(t), C.barre(C.bouton('Ajouter un modèle', function () { J.naviguer('#a-modeles/mes'); }, { cls: 'plein' }))); }

  /* =================================================================
     3. LES RÈGLES D'AUTO
     ================================================================= */
  var GENRES = [['', 'n’importe quoi'], ['code', 'du code'], ['image', 'une image à regarder'], ['action', 'une action sur le PC'], ['courte', 'une question courte'], ['longue', 'un long texte']];
  var EFFORTS = [['', 'n’importe lequel'], ['rapide', 'Rapide'], ['normal', 'Normal'], ['approfondi', 'Approfondi'], ['maximum', 'Maximum']];
  function mot(l, c) { var x = l.find(function (y) { return y[0] === c; }); return x ? x[1] : c; }
  function phrase(r) {
    var l = [];
    if (r.si.genre) l.push('je demande ' + mot(GENRES, r.si.genre));
    if (r.si.mots && r.si.mots.length) l.push('ma phrase contient ' + r.si.mots.map(function (m) { return '« ' + m + ' »'; }).join(' ou '));
    if (r.si.effort) l.push('l’effort est ' + mot(EFFORTS, r.si.effort).toLowerCase());
    if (r.si.sensible === true) l.push('c’est privé'); if (r.si.sensible === false) l.push('rien n’est privé');
    return (l.length ? 'Si ' + l.join(' et ') : 'Dans tous les cas') + ', alors ' + (r.alors ? nomDe(r.alors) : '…') + '.';
  }
  function regles(l, ok) { return ordre('regles', { type: 'regles', regles: l }, { ok: ok }); }
  /* La règle que personne ne peut changer : montrée, jamais envoyée */
  function laFixe() { return h('div', { class: 'coque-fixe', id: 'regle-fixe' }, h('b', { text: 'Santé, cours, mots de passe, notes sensibles : toujours sur ton PC.' }), h('span', { text: 'Cette règle passe avant toutes les autres. Elle est dans le programme : personne ne peut la changer.' })); }
  C.page({ id: 'coque-regles', titre: 'Règles d’Auto', aide: 'Quand JARVIS choisit le modèle à ta place.', sources: ['modeles'], dessiner: function (el) {
    var v = M.v, l = v.regles;
    if (!v.miens.length) { el.appendChild(h('div', { class: 'etroit' }, laFixe(), sansModele('Ajoute d’abord un modèle. Les règles diront lequel prendre.'))); return; }
    function deplacer(i, d) { var n = l.slice(), x = n.splice(i, 1)[0]; n.splice(i + d, 0, x); regles(n); }
    el.appendChild(h('div', { class: 'etroit' },
      C.brique('Dans l’ordre, de haut en bas', [
        laFixe(),
        l.length ? C.lignes(l.map(function (r, i) {
          return C.ligne({ titre: (i + 1) + '. ' + phrase(r), detail: [r.nom, !r.alors || trouver(r.alors) || r.alors === 'auto' ? null : 'Ce modèle n’est plus dans ta liste.', r.active ? null : 'Coupée'], attention: !!(r.alors && !trouver(r.alors)), eteinte: !r.active, cle: 'regle ' + r.id, fin: [
            C.bouton('↑', function () { deplacer(i, -1); }, { cls: 'petit discret coque-fleche', dit: 'Monter la règle ' + (i + 1), eteint: i === 0, cle: 'regles' }), C.bouton('↓', function () { deplacer(i, 1); }, { cls: 'petit discret coque-fleche', dit: 'Descendre la règle ' + (i + 1), eteint: i === l.length - 1, cle: 'regles' }),
            C.bouton('Modifier', function () { ui.regle = C.copie(r); ui.regle.mots = r.si.mots.join(', '); C.redessiner(); C.descendre('regle-form'); }, { cls: 'petit' }),
            C.bascule('Règle ' + (i + 1), r.active, function () { var n = C.copie(l); n[i].active = !r.active; regles(n); }, { cle: 'regles' })] });
        })) : h('p', { class: 'vide', text: 'Aucune règle à toi. JARVIS choisit seul et te dit pourquoi.' }),
        l.length ? C.discret('La première règle qui va décide. Si aucune ne va, JARVIS choisit seul et te dit pourquoi.') : null,
        ui.regle ? null : C.barre(C.bouton('Ajouter une règle', function () { ui.regle = { id: 0, nom: '', mots: '', si: { mots: [], genre: '', effort: '', sensible: null }, alors: '', active: true }; C.redessiner(); C.descendre('regle-form'); }, { cls: 'plein', id: 'regle-neuve' }))]),
      ui.regle ? formRegle(l) : null,
      v.roles.conversation === 'auto' ? null : h('div', { class: 'coque-note' }, C.discret('Ces règles servent seulement quand la conversation est sur « Auto ».'), C.barre(C.bouton('Passer la conversation sur Auto', function () { role('conversation', 'auto'); }, { cls: 'petit', cle: 'role conversation' })))));
  } });
  function formRegle(l) {
    var r = ui.regle, s = { v: r.si.sensible == null ? '' : r.si.sensible ? 'oui' : 'non' };
    var ap = h('p', { class: 'coque-apercu', id: 'regle-phrase', 'aria-live': 'polite' });
    function dire() { r.si.mots = r.mots.split(',').map(function (m) { return m.trim(); }).filter(Boolean).slice(0, 12); ap.textContent = phrase(r); }
    dire();
    return C.brique(r.id ? 'Modifier la règle' : 'Une nouvelle règle', h('form', { class: 'formulaire', onsubmit: function (e) {
      e.preventDefault(); dire();
      if (!r.alors) { C.rater('Choisis le modèle qui doit répondre.'); return; }
      var x = { id: r.id, nom: r.nom.trim(), si: r.si, alors: r.alors, active: r.active }, n = C.copie(l), i = n.findIndex(function (y) { return y.id === r.id; });
      if (r.id && i >= 0) n[i] = x; else n.push(x);
      regles(n, 'Règle gardée.').then(function (y) { if (y) { ui.regle = null; C.redessiner(); } });
    } },
      h('p', { class: 'coque-mot', text: 'Si…' }),
      C.champ('Je demande', C.liste(r.si, 'genre', GENRES, { id: 'regle-genre' })), C.champ('L’effort choisi est', C.liste(r.si, 'effort', EFFORTS, { id: 'regle-effort' })),
      C.champ('Ma phrase contient un de ces mots', C.saisie(r, 'mots', { id: 'regle-mots', max: 200, quand: dire }), 'Sépare-les par des virgules. Vide : tous les mots vont.', 'large'),
      C.champ('Le contenu est', C.liste(s, 'v', [['', 'privé ou non'], ['non', 'sans rien de privé'], ['oui', 'privé']], { id: 'regle-prive', quand: function (x) { r.si.sensible = x === '' ? null : x === 'oui'; if (r.si.sensible && !local(r.alors)) r.alors = ''; C.redessiner(); } })),
      h('p', { class: 'coque-mot', text: 'Alors…' }),
      C.champ('C’est lui qui répond', C.liste(r, 'alors', options({ local: r.si.sensible === true }), { id: 'regle-alors' })), C.champ('Un nom, si tu veux', C.saisie(r, 'nom', { id: 'regle-nom', max: 60 })), ap,
      h('div', { class: 'barre-actions large' }, C.bouton('Garder cette règle', null, { cls: 'plein', envoi: true, cle: 'regles', id: 'regle-garder' }), C.bouton('Annuler', function () { ui.regle = null; C.redessiner(); }, { cls: 'discret' }),
        r.id ? C.confirme('Supprimer', 'Oui, supprimer', function () { regles(l.filter(function (y) { return y.id !== r.id; }), 'Règle supprimée.').then(function (y) { if (y) { ui.regle = null; C.redessiner(); } }); }, { cle: 'regles', id: 'regle-supprimer' }) : null)), { id: 'regle-form' });
  }

  /* =================================================================
     4. L'EXAMEN
     ================================================================= */
  var SORTES = [['contient', 'La réponse contient ce texte'], ['exact', 'La réponse est exactement ce texte'], ['sans', 'La réponse ne contient pas ce texte'], ['relire', 'Je relis moi-même']];
  function questions(l, ok) { return ordre('questions', { type: 'examen_questions', questions: l }, { ok: ok }); }
  C.page({ id: 'coque-examen', titre: 'Examen', aide: 'Comparer tes modèles avec tes propres questions.', sources: ['modeles'], dessiner: function (el) {
    var v = M.v, q = v.examen.questions, res = v.examen.resultats, choisis = ui.choisis = (ui.choisis || v.miens.map(function (x) { return x.cle; })).filter(trouver);
    if (!v.miens.length) { el.appendChild(sansModele('Ajoute d’abord un modèle. L’examen pose tes questions à tous et compare.')); return; }
    var en = C.occupe('examen');
    el.appendChild(h('div', { class: 'coque-pile' }, h('div', { class: 'coque-colonnes' },
      C.brique('Mes questions', [q.length ? C.lignes(q.map(function (x) {
        return C.ligne({ titre: x.question, detail: mot(SORTES, x.sorte) + (x.attendu ? ' : « ' + x.attendu + ' »' : ''), cle: 'question ' + x.id, fin: [C.bouton('Modifier', function () { ui.question = C.copie(x); C.redessiner(); C.descendre('question-form'); }, { cls: 'petit' }), C.confirme('Retirer', 'Oui, retirer', function () { questions(q.filter(function (y) { return y.id !== x.id; })); }, { cle: 'questions' })] });
      })) : h('p', { class: 'vide', text: 'Aucune question. Écris ce que tu demandes vraiment à JARVIS, et ce que tu dois trouver dans une bonne réponse.' }),
        ui.question ? formQuestion(q) : C.barre(C.bouton('Ajouter une question', function () { ui.question = { id: 0, question: '', attendu: '', sorte: 'contient' }; C.redessiner(); C.descendre('question-form'); }, { cls: q.length ? '' : 'plein', id: 'question-neuve' }))]),
      C.brique('Qui passe l’examen', [C.cases(choisis, v.miens.map(function (x) { return [x.cle, x.nom, ou(x)]; }), { id: 'examen-qui', dit: 'Qui passe l’examen', quand: function () { C.redessiner(); } }),
        en && ui.avance ? h('div', { id: 'examen-progres' }, C.progres(ui.avance.fait, ui.avance.total, nomDe(ui.avance.cle) + ' répond :')) : null,
        C.barre(C.bouton('Lancer l’examen', lancer, { cls: 'plein', cle: 'examen', pendant: 'Examen en cours…', eteint: !q.length || !choisis.length || v.occupe, id: 'examen-lancer' }), en ? C.bouton('Arrêter', C.arreter, { cls: 'discret', id: 'examen-arreter' }) : null),
        C.discret(!q.length ? 'Il faut au moins une question.' : choisis.some(function (c) { return !local(c); }) ? 'Les modèles en ligne utilisent ton abonnement.' : 'Tout se passe sur ton PC.')])),
      res.length ? tableau(res) : null));
  } });
  function formQuestion(q) {
    var x = ui.question;
    return h('form', { class: 'formulaire coque-dessous', id: 'question-form', onsubmit: function (e) {
      e.preventDefault(); if (!x.question.trim()) return; if (x.sorte !== 'relire' && !x.attendu.trim()) { C.rater('Écris le texte à chercher, ou choisis « Je relis moi-même ».'); return; }
      var n = C.copie(q), i = n.findIndex(function (y) { return y.id === x.id; }); if (x.id && i >= 0) n[i] = x; else n.push(x);
      questions(n, 'Question gardée.').then(function (y) { if (y) { ui.question = null; C.redessiner(); } });
    } }, C.champ('La question', C.saisie(x, 'question', { id: 'question-texte', lignes: 2, max: 1500, requis: true }), null, 'large'), C.champ('Comment juger', C.liste(x, 'sorte', SORTES, { id: 'question-sorte' })),
      x.sorte === 'relire' ? null : C.champ('Le texte', C.saisie(x, 'attendu', { id: 'question-attendu', max: 300 }), x.sorte === 'contient' ? 'Un mot ou un nombre suffit.' : null), M.v.examen.resultats.length ? h('p', { class: 'discret large', text: 'Changer une question efface les anciens résultats.' }) : null,
      h('div', { class: 'barre-actions large' }, C.bouton('Garder', null, { cls: 'plein', envoi: true, cle: 'questions', id: 'question-garder' }), C.bouton('Annuler', function () { ui.question = null; C.redessiner(); }, { cls: 'discret' })));
  }
  function lancer() {
    ui.avance = { cle: ui.choisis[0], fait: 0, total: ui.choisis.length * M.v.examen.questions.length };
    var voir = C.calme(function () { C.redessiner('modeles'); });
    C.agir('examen', 'modeles_examiner', { cles: ui.choisis.slice() }, { relire: ['modeles'], ok: 'Examen terminé.', suivi: function (m) { if (m.cle && m.total) ui.avance = m; voir(); } }).then(function () { ui.avance = null; C.redessiner(); });
  }
  function tableau(res) {
    var l = res.slice().sort(function (a, b) { return b.reussies / (b.total || 1) - a.reussies / (a.total || 1) || (b.vitesse || 0) - (a.vitesse || 0); }), q = M.v.examen.questions, vu = l.find(function (r) { return r.cle === ui.voir; });
    return C.brique('Résultats', [h('div', { class: 'coque-table' }, h('table', { id: 'examen-table' }, h('thead', {}, h('tr', {}, ['Modèle', 'Réussites', 'Vitesse', 'Premier mot', 'Quand', ''].map(function (t) { return h('th', { scope: 'col', text: t }); }))),
      h('tbody', {}, l.map(function (r) {
        return h('tr', { 'data-ligne': 'res ' + r.cle, class: vu === r ? 'choisi' : null }, h('th', { scope: 'row', text: nomDe(r.cle) }), h('td', {}, r.total ? h('span', { class: 'coque-note-ex' }, h('b', { text: r.reussies + ' sur ' + r.total }), h('i', {}, h('b', { style: 'width:' + Math.round(100 * r.reussies / r.total) + '%' }))) : 'à relire'),
          h('td', { text: r.vitesse ? vitesse(r.vitesse) : 'inconnue' }), h('td', { text: r.premier_mot_ms == null ? 'inconnu' : 'en ' + secondes(r.premier_mot_ms) }), h('td', { text: C.quand(r.t) }),
          h('td', {}, C.bouton('Réponses', function () { ui.voir = vu === r ? null : r.cle; C.redessiner(); C.descendre('examen-reponses'); }, { cls: 'petit', ouvert: vu === r, dit: 'Réponses de ' + nomDe(r.cle) })));
      })))), vu ? h('div', { id: 'examen-reponses', class: 'coque-dessous' }, h('h3', { text: 'Ce que ' + nomDe(vu.cle) + ' a répondu' }), h('ul', { class: 'coque-reponses' }, vu.reponses.map(function (x) {
        var y = q.find(function (z) { return z.id === x.id; }), rate = (vu.ratees || []).indexOf(x.id) >= 0, moi = y && y.sorte === 'relire';
        return h('li', { class: rate ? 'rate' : null }, h('b', { text: (moi ? 'À relire' : rate ? 'Raté' : 'Réussi') + (y ? ' : ' + y.question : '') }), h('p', { text: x.texte || 'Aucune réponse.' }));
      }))) : null], { id: 'examen-resultats' });
  }

  /* ---------------- La mini-app et son aide ---------------- */
  C.fiche({ id: 'modeles', nom: 'Modèles', question: 'Qui réfléchit pour moi ?', entree: true,
    app: { onglets: [{ id: 'mes', nom: 'Mes modèles', module: 'coque-modeles' }, { id: 'roles', nom: 'Qui fait quoi', module: 'coque-roles' }, { id: 'regles', nom: 'Règles d’Auto', module: 'coque-regles' }, { id: 'examen', nom: 'Examen', module: 'coque-examen' }] } });
  C.aide('modeles/mes', 'Un modèle, c’est une IA. Ici, tu ajoutes les tiens, tu les testes et tu les retires.', 'Choisis une des trois façons d’en ajouter un. « Sur mon PC » : rien ne part sur internet.', ['Un jeton est un petit morceau de mot. Plus il y en a par seconde, plus il écrit vite.', 'Si un modèle ne tient pas sur ta carte graphique, il est lent.'], ['ouvre Modèles', 'passe en local']);
  C.aide('modeles/roles', 'Tu dis quel modèle fait quel travail : te répondre, lire une image, chercher dans tes notes.', 'Commence par « La conversation » : choisis un modèle, ou « Auto ».', ['Un agent peut avoir son modèle à lui.'], ['ouvre Qui fait quoi']);
  C.aide('modeles/regles', 'Quand la conversation est sur « Auto », ces règles choisissent le modèle.', '« Ajouter une règle » : dis quand, puis qui répond.', ['La première règle qui va décide : change l’ordre avec les flèches.', 'Ce qui est privé reste sur ton PC, quelle que soit la règle.'], ['passe en auto', 'ouvre Règles d’Auto']);
  C.aide('modeles/examen', 'Tu poses tes propres questions à plusieurs modèles et tu compares leurs réponses.', 'Écris une question et le mot que tu dois trouver dans la réponse, puis « Lancer l’examen ».', ['Lis les réponses : la note ne dit pas tout.'], ['ouvre Examen']);
})();
