/* =====================================================================
   LA COQUE · Atelier, Routines (« Quand … faire … ») et Outils extérieurs (MCP)
   ---------------------------------------------------------------------
   Une routine se lit comme une phrase et se remplit par menus. Ses gestes passent par les mêmes verrous que le reste.
   Un outil extérieur ne s'allume qu'avec un accord dans une fenêtre de Windows, et chacun de ses outils a son droit.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var R = C.source('automates'), E = C.source('entreprise'), T = C.source('mcp');
  var ui = { r: null, journal: null, s: null, outils: null, essai: {} };

  /* =================================================================
     1. ROUTINES
     ================================================================= */
  function ordre(cle, o, ok) { return C.agir(cle, 'automates_ordre', { ordre: o }, { relire: ['automates'], ok: ok }); }
  var CHEMIN = 'C:\\Users\\…\\Documents';
  /* Un geste : [clé du menu, son nom, ses champs [clé, nom, exemple, lignes], comment le dire] */
  var GESTES = [
    ['dire', 'me dire quelque chose', [['texte', 'Ce qu’il dit']], function (g) { return 'me dire « ' + (g.texte || '…') + ' »'; }],
    ['note', 'écrire une note', [['titre', 'Le titre'], ['texte', 'Le texte', '', 3]], function (g) { return 'écrire la note « ' + (g.titre || '…') + ' »'; }],
    ['agent', 'demander à un agent', [['texte', 'Ce que tu lui demandes', '', 2]], function (g) { return 'demander à ' + (g.agent || '…') + ' : « ' + (g.texte || '…') + ' »'; }],
    ['ouvrir_application', 'ouvrir une application', [['nom', 'Son nom, comme dans le menu Démarrer']], function (g) { return 'ouvrir ' + (g.nom || '…'); }],
    ['ouvrir_site', 'ouvrir un site', [['adresse', 'L’adresse', 'https://']], function (g) { return 'ouvrir ' + (g.adresse || '…'); }],
    ['ouvrir_fichier', 'ouvrir un fichier', [['chemin', 'Le fichier', CHEMIN]], function (g) { return 'ouvrir ' + (g.chemin || '…'); }],
    ['creer_dossier', 'créer un dossier', [['chemin', 'Le dossier', CHEMIN]], function (g) { return 'créer le dossier ' + (g.chemin || '…'); }],
    ['copier', 'copier un fichier', [['source', 'Le fichier', CHEMIN], ['destination', 'Où le copier', CHEMIN]], function (g) { return 'copier ' + (g.source || '…'); }],
    ['deplacer', 'déplacer un fichier', [['source', 'Le fichier', CHEMIN], ['destination', 'Où le mettre', CHEMIN]], function (g) { return 'déplacer ' + (g.source || '…'); }],
    ['sauvegarder', 'sauvegarder JARVIS', [], function () { return 'sauvegarder JARVIS'; }]
  ];
  function type(k) { return GESTES.find(function (x) { return x[0] === k; }); }
  /* Le moteur range un geste sur le PC dans { genre: 'action', action: {…} } ; la page le garde à plat */
  function aplat(f) { return f.genre === 'action' ? Object.assign({ k: f.action.action }, f.action) : Object.assign({ k: f.genre }, f); }
  function moteur(g) { var t = type(g.k), x = {}; if (!t) return g; t[2].forEach(function (c) { x[c[0]] = (g[c[0]] || '').trim(); }); if (g.k === 'agent') x.agent = g.agent; return ['dire', 'note', 'agent', 'sauvegarder'].indexOf(g.k) >= 0 ? Object.assign({ genre: g.k }, x) : { genre: 'action', action: Object.assign({ action: g.k }, x) }; }
  function quand(q) { return q.genre === 'heure' ? 'Quand il est ' + (q.heure || '…') + ', ' + C.jours(q.jours) : q.genre === 'fichier' ? 'Quand un fichier ' + (q.extension ? '« .' + q.extension.replace(/^\./, '') + ' » ' : '') + 'arrive dans ' + (q.dossier || '…') : 'Quand j’écris « ' + (q.texte || '…') + ' »'; }
  function phrase(r) { return quand(r.quand) + ' : ' + (r.faire.length ? r.faire.map(function (f) { var g = f.k ? f : aplat(f), t = type(g.k); return t ? t[3](g) : g.k; }).join(', puis ') : '…') + '.'; }
  function editer(r) { ui.r = r ? C.copie(r) : { id: 0, nom: '', quand: { genre: 'heure', heure: '', jours: [], dossier: '', extension: '', texte: '' }, faire: [{ genre: 'dire', texte: '' }], active: true }; ui.r.faire = ui.r.faire.map(aplat); if (!ui.r.quand.jours) ui.r.quand.jours = []; C.redessiner(); }

  C.page({ id: 'coque-routines', vue: function () { return !!ui.r; }, titre: 'Routines', aide: 'Quand il se passe ceci, faire cela.', sources: ['automates'], facultatives: ['entreprise'], dessiner: function (el) {
    if (ui.r) { el.appendChild(form()); return; }
    var l = R.v.liste;
    el.appendChild(h('div', { class: 'etroit' }, l.length ? C.brique(null, [C.lignes(l.map(rang)), C.barre(C.bouton('Nouvelle routine', function () { editer(); }, { cls: 'plein', id: 'routine-neuve' }))])
      : h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucune routine' }), C.dit('Une routine fait un geste toute seule, au moment que tu choisis. Par exemple : quand il est 8 h, ouvrir un site.'), C.barre(C.bouton('Créer une routine', function () { editer(); }, { cls: 'plein', id: 'routine-neuve' })))));
  } });
  function rang(r) {
    var j = r.journal || [], der = j.reduce(function (a, b) { return !a || new Date(b.t) > new Date(a.t) ? b : a; }, null), ouvert = ui.journal === r.id;
    return C.ligne({ titre: r.nom || phrase(r), detail: [r.nom ? phrase(r) : null, r.en_cours ? 'En cours' : der ? (der.ok ? 'Réussie : ' : 'Ratée : ') + C.quand(der.t) : 'Jamais partie'], attention: !!(der && !der.ok), eteinte: !r.active, ouverte: ouvert, cle: 'routine ' + r.id, fin: [
      r.en_cours ? C.bouton('Arrêter', function () { ordre('arr ' + r.id, { type: 'arreter', id: r.id }, 'Arrêtée.'); }, { cls: 'petit', cle: 'arr ' + r.id }) : C.bouton('Essayer', function () { ordre('lan ' + r.id, { type: 'lancer', id: r.id }, 'Lancée. Regarde son journal.'); }, { cls: 'petit', cle: 'lan ' + r.id, pendant: 'En cours…' }),
      C.bouton('Journal', function () { ui.journal = ouvert ? null : r.id; C.redessiner(); }, { cls: 'petit discret', ouvert: ouvert }), C.bouton('Modifier', function () { editer(r); }, { cls: 'petit discret' }),
      C.bascule(r.nom || 'Routine', r.active, function () { ordre('act ' + r.id, { type: 'activer', id: r.id, active: !r.active }, r.active ? 'Routine coupée.' : 'Routine allumée.'); }, { cle: 'act ' + r.id })],
      dessous: ouvert ? h('div', { class: 'coque-dessous' }, j.length ? C.lignes(j.slice().sort(function (a, b) { return new Date(b.t) - new Date(a.t); }).slice(0, 12).map(function (x) { return C.ligne({ titre: (x.ok ? 'Réussie' : 'Ratée') + ', ' + C.quand(x.t).toLowerCase(), detail: x.message, attention: !x.ok }); })) : h('p', { class: 'vide', text: 'Elle n’est jamais partie.' })) : null });
  }
  function form() {
    var r = ui.r, agents = (E.v && E.v.agents || []).filter(function (a) { return a.moteur !== 'interne'; }), dire = h('p', { class: 'coque-apercu', id: 'routine-phrase', 'aria-live': 'polite', text: phrase(r) });
    function maj() { dire.textContent = phrase(r); }
    var quandEl = C.champsQuand(r.quand, 'routine-quand', [['heure', 'À une heure précise'], ['fichier', 'Quand un fichier arrive'], ['phrase', 'Quand j’écris une phrase']]);
    var f = h('div', { class: 'etroit' }, C.barre(C.bouton('Toutes les routines', function () { ui.r = null; C.redessiner(); }, { cls: 'petit discret', id: 'routine-retour' })),
      h('form', { class: 'pile', id: 'routine-form', onsubmit: function (e) { e.preventDefault(); garder(); } },
        C.brique('Quand…', h('div', { class: 'formulaire' }, quandEl, r.quand.genre === 'fichier' ? C.champ('Seulement les fichiers', C.saisie(r.quand, 'extension', { id: 'routine-extension', max: 10, place: 'pdf' }), 'Vide : tous les fichiers.', 'court') : null)),
        C.brique('Faire…', [r.faire.map(function (g, i) { return geste(r, g, i, agents); }), C.barre(r.faire.length < 8 ? C.bouton('Ajouter un geste', function () { r.faire.push({ k: 'dire', texte: '' }); C.redessiner(); }, { cls: 'petit', id: 'routine-geste' }) : null)]),
        C.brique('En une phrase', [dire, h('div', { class: 'formulaire' }, C.champ('Un nom, si tu veux', C.saisie(r, 'nom', { id: 'routine-nom', max: 60 }))),
          C.barre(C.bouton('Garder cette routine', null, { cls: 'plein', envoi: true, cle: 'garder', id: 'routine-garder' }), C.bouton('Annuler', function () { ui.r = null; C.redessiner(); }, { cls: 'discret' }), r.id ? C.confirme('Supprimer', 'Oui, supprimer', function () { ordre('sup', { type: 'supprimer', id: r.id }, 'Routine supprimée.').then(function (x) { if (x) { ui.r = null; C.redessiner(); } }); }, { cle: 'sup', id: 'routine-supprimer' }) : null),
          C.discret('Un geste risqué te demandera toujours ton accord.')])));
    f.addEventListener('input', maj);
    return f;
  }
  function geste(r, g, i, agents) {
    var t = type(g.k), o = { v: g.k }, menu = GESTES.map(function (x) { return [x[0], api.majuscule(x[1])]; }); if (!t) menu.push([g.k, g.k]);
    return h('div', { class: 'coque-geste', 'data-geste': String(i) }, h('div', { class: 'formulaire' }, C.champ(r.faire.length > 1 ? 'Geste ' + (i + 1) : 'Le geste', C.liste(o, 'v', menu, { id: 'geste-' + i, quand: function (v) { g.k = v; C.redessiner(); } })),
      g.k === 'agent' ? C.champ('L’agent', C.liste(g, 'agent', [['', 'Choisis']].concat(agents.map(function (a) { return [a.nom, a.nom]; })), { id: 'geste-agent-' + i }), agents.length ? null : 'Aucun agent : crée-le dans l’onglet Agents.') : null,
      (t ? t[2] : []).map(function (c) { return C.champ(c[1], C.saisie(g, c[0], { id: 'geste-' + c[0] + '-' + i, max: 2000, place: c[2] || null, lignes: c[3] || 0 }), null, c[3] || c[2] ? 'large' : ''); }),
      r.faire.length > 1 ? h('div', { class: 'barre-actions large' }, i ? C.bouton('Monter', function () { var x = r.faire.splice(i, 1)[0]; r.faire.splice(i - 1, 0, x); C.redessiner(); }, { cls: 'petit discret' }) : null, C.bouton('Retirer ce geste', function () { r.faire.splice(i, 1); C.redessiner(); }, { cls: 'petit discret', id: 'geste-retirer-' + i })) : null));
  }
  function garder() {
    var r = ui.r, q = r.quand;
    if (q.genre === 'heure' && !q.heure) { C.rater('Choisis une heure.'); return; } if (q.genre === 'fichier' && !(q.dossier || '').trim()) { C.rater('Dis quel dossier surveiller.'); return; } if (q.genre === 'phrase' && !(q.texte || '').trim()) { C.rater('Écris la phrase qui la lance.'); return; }
    for (var i = 0; i < r.faire.length; i++) { var g = r.faire[i], t = type(g.k), vide = t && t[2].find(function (c) { return !(g[c[0]] || '').trim(); }); if (vide || g.k === 'agent' && !g.agent) { C.rater('Le geste ' + (i + 1) + ' n’est pas complet.'); return; } }
    ordre('garder', { type: 'enregistrer', automate: { id: r.id, nom: r.nom.trim() || api.couper(phrase(r).replace(/\.$/, ''), 60), quand: q, faire: r.faire.map(moteur), active: r.active } }, 'Routine gardée.').then(function (x) { if (x) { ui.r = null; C.redessiner(); } });
  }

  /* =================================================================
     2. OUTILS EXTÉRIEURS (MCP)
     ================================================================= */
  var DROITS = [['demander', 'Me demander'], ['libre', 'Agir seul'], ['jamais', 'Jamais']], ETATS = { arrete: 'Éteint', pret: 'Allumé', panne: 'Problème' };
  function mcp(cle, o, ok) { return C.agir(cle, 'mcp_clients_ordre', { ordre: o }, { relire: ['mcp'], ok: ok }); }
  function editerS(s) { ui.s = s ? Object.assign(C.copie(s), { args: (s.arguments || []).join('\n'), secrets: (s.variables || []).map(function (n) { return { nom: n, valeur: '', gardee: true }; }) }) : { id: '', nom: '', genre: 'programme', commande: '', args: '', adresse: '', variables: [], secrets: [], active: false }; C.redessiner(); }
  C.page({ id: 'coque-mcp', vue: function () { return !!ui.s; }, titre: 'Outils extérieurs', aide: 'Des programmes en plus, pour tes agents.', sources: ['mcp'], dessiner: function (el) {
    if (ui.s) { el.appendChild(formS()); return; }
    var l = T.v;
    el.appendChild(h('div', { class: 'etroit' }, l.length ? C.brique(null, [C.lignes(l.map(rangS)), C.barre(C.bouton('Ajouter un outil', function () { editerS(); }, { cls: 'plein', id: 'mcp-neuf' }))])
      : h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun outil extérieur' }), C.dit('Un outil extérieur est un petit programme fait par quelqu’un d’autre, que tes agents peuvent utiliser. On les appelle « serveurs MCP ».'), C.barre(C.bouton('Ajouter un outil', function () { editerS(); }, { cls: 'plein', id: 'mcp-neuf' }))),
      h('p', { class: 'coque-note forte', text: 'Un outil extérieur peut agir sur ton PC. N’ajoute que ceux dont tu connais l’auteur. Au départ, chacun te demande ton accord.' })));
  } });
  function rangS(s) {
    var ouvert = ui.outils === s.id, e = ui.essai[s.id];
    return C.ligne({ titre: s.nom, detail: [(ETATS[s.etat] || s.etat) + (s.outils.length ? ', ' + api.pluriel(s.outils.length, 'outil', 'outils') : ''), s.message || null, e ? (e.ok ? 'Test réussi. ' : 'Test raté. ') + (e.message || '') : null], attention: s.etat === 'panne' || !!(e && !e.ok), eteinte: !s.active, ouverte: ouvert, cle: 'mcp ' + s.nom, fin: [
      C.bouton('Tester', function () { ui.essai[s.id] = null; C.agir('tst ' + s.id, 'mcp_client_tester', { id: s.id }, { relire: ['mcp'] }).then(function (r) { if (r) { ui.essai[s.id] = r.r; C.redessiner(); } }); }, { cls: 'petit', cle: 'tst ' + s.id, pendant: 'Je teste…', dit: 'Tester ' + s.nom }),
      s.outils.length ? C.bouton('Droits', function () { ui.outils = ouvert ? null : s.id; C.redessiner(); }, { cls: 'petit', ouvert: ouvert, dit: 'Droits de ' + s.nom }) : null, C.bouton('Modifier', function () { editerS(s); }, { cls: 'petit discret', dit: 'Modifier ' + s.nom }),
      C.bascule(s.nom, s.active, function () { mcp('act ' + s.id, { type: 'activer', id: s.id, active: !s.active }, s.active ? s.nom + ' est éteint.' : s.nom + ' est allumé.'); }, { cle: 'act ' + s.id })],
      dessous: ouvert ? h('div', { class: 'coque-dessous' }, C.lignes(s.outils.map(function (o) { return C.ligne({ titre: o.nom, detail: o.description, cle: 'outil ' + o.nom, fin: C.liste({ v: o.droit }, 'v', DROITS, { dit: 'Droit de ' + o.nom, garder: true, cle: 'dr ' + s.id + o.nom, quand: function (d) { mcp('dr ' + s.id + o.nom, { type: 'droit', id: s.id, outil: o.nom, droit: d }, 'C’est noté.'); } }) }); })), C.discret('« Me demander » : une fenêtre à chaque fois. « Agir seul » : sans rien demander. « Jamais » : les agents ne le voient pas.')) : null });
  }
  function formS() {
    var s = ui.s, prog = s.genre === 'programme';
    return h('div', { class: 'etroit' }, C.barre(C.bouton('Tous les outils', function () { ui.s = null; C.redessiner(); }, { cls: 'petit discret', id: 'mcp-retour' })), C.brique(s.id ? s.nom : 'Un nouvel outil', h('form', { class: 'formulaire', id: 'mcp-form', onsubmit: function (e) { e.preventDefault(); garderS(); } },
      C.champ('Son nom', C.saisie(s, 'nom', { id: 'mcp-nom', max: 40, requis: true })), C.champ('C’est', C.liste(s, 'genre', [['programme', 'Un programme sur mon PC'], ['adresse', 'Une adresse sur internet']], { id: 'mcp-genre' })),
      prog ? C.champ('La commande', C.saisie(s, 'commande', { id: 'mcp-commande', max: 400, brut: true, requis: true }), 'Elle est écrite dans le mode d’emploi de l’outil, après « command ».', 'large') : C.champ('L’adresse', C.saisie(s, 'adresse', { id: 'mcp-adresse', max: 400, place: 'https://', brut: true, requis: true }), null, 'large'),
      prog ? C.champ('Ses mots en plus', C.saisie(s, 'args', { id: 'mcp-args', lignes: 3, max: 4000, brut: true }), 'Un par ligne, dans l’ordre du mode d’emploi (après « args »). Souvent vide.', 'large') : null,
      h('div', { class: 'champ large' }, h('span', { text: 'Ses clés secrètes' }), s.secrets.map(function (x, i) {
        var n = C.saisie(x, 'nom', { id: 'mcp-var-' + i, dit: 'Nom de la clé', place: 'NOM_DE_LA_CLE', max: 80, brut: true }); if (x.gardee) n.disabled = true;
        return h('div', { class: 'saisie coque-secret' }, n, C.saisie(x, 'valeur', { id: 'mcp-val-' + i, type: 'password', dit: 'Valeur de la clé', place: x.gardee ? 'Gardée. Écris pour la changer.' : 'Sa valeur', max: 4000 }), C.bouton('Retirer', function () { s.secrets.splice(i, 1); C.redessiner(); }, { cls: 'petit discret', dit: 'Retirer la clé ' + (x.nom || (i + 1)) }));
      }), C.barre(C.bouton('Ajouter une clé', function () { s.secrets.push({ nom: '', valeur: '' }); C.redessiner(); }, { cls: 'petit', id: 'mcp-cle' })), h('span', { class: 'champ-aide', text: 'Elles vont dans le coffre de Windows. JARVIS ne les montre plus jamais.' })),
      h('div', { class: 'barre-actions large' }, C.bouton('Garder', null, { cls: 'plein', envoi: true, cle: 'garderS', id: 'mcp-garder' }), C.bouton('Annuler', function () { ui.s = null; C.redessiner(); }, { cls: 'discret' }), s.id ? C.confirme('Supprimer', 'Oui, supprimer', function () { mcp('supS', { type: 'supprimer', id: s.id }, s.nom + ' est supprimé.').then(function (r) { if (r) { ui.s = null; C.redessiner(); } }); }, { cle: 'supS', id: 'mcp-supprimer' }) : null),
      s.id ? null : h('p', { class: 'discret large', text: 'Il arrive éteint. Quand tu l’allumeras, Windows te demandera ton accord.' }))));
  }
  function garderS() {
    var s = ui.s, noms = [], secrets = {}, mauvais = false;
    s.secrets.forEach(function (x) { var n = x.nom.trim(); if (!n) return; if (!(s.genre === 'adresse' ? /^[A-Za-z0-9-]+$/ : /^[A-Za-z_][A-Za-z0-9_]*$/).test(n)) mauvais = true; noms.push(n); if (x.valeur) secrets[n] = x.valeur; });
    if (mauvais) { C.rater(s.genre === 'adresse' ? 'Le nom d’un en-tête n’a que des lettres, des chiffres et « - ». Exemple : X-Api-Key.' : 'Le nom d’une clé n’a que des lettres, des chiffres et « _ ».'); return; }
    if (s.genre === 'adresse' && !/^https?:\/\//i.test(s.adresse.trim())) { C.rater('L’adresse commence par https://'); return; }
    mcp('garderS', { type: 'enregistrer', serveur: { id: s.id, nom: s.nom.trim(), genre: s.genre, commande: s.genre === 'programme' ? s.commande.trim() : '', arguments: s.genre === 'programme' ? s.args.split('\n').map(function (x) { return x.trim(); }).filter(Boolean) : [], adresse: s.genre === 'adresse' ? s.adresse.trim() : '', variables: noms, active: s.active }, secrets: secrets }, s.nom.trim() + ' est gardé.').then(function (r) { if (r) { var x = s.id && s.active && ((T.v || []).find(function (y) { return y.id === s.id; }) || {}); if (x && !x.active) J.dire(s.nom.trim() + ' a changé : il est éteint. Rallume-le pour redonner ton accord.', 9000); ui.s = null; C.redessiner(); } });
  }
  C.aide('atelier/routines', 'Une routine fait un geste toute seule : à une heure, quand un fichier arrive, ou quand tu écris une phrase.', '« Créer une routine », choisis quand, puis quoi. « Essayer » la lance tout de suite.', ['Elle travaille dès que tu l’as gardée. Son interrupteur la coupe.'], ['ouvre Routines']);
  C.aide('atelier/outils', 'Des programmes faits par d’autres, que tes agents peuvent utiliser (« serveurs MCP »).', 'Recopie la commande écrite dans le mode d’emploi de l’outil. Il arrive éteint, et chaque action te demande ton accord.', ['N’ajoute que des outils que tu connais.'], ['ouvre Outils extérieurs']);
})();
