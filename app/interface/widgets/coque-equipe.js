/* =====================================================================
   LA COQUE · Mon équipe
   ---------------------------------------------------------------------
   L'Orchestrateur en haut, les agents dessous. Une fiche chacun : tout ce qui le concerne s'y règle.
   Rien ne change avant « Garder ». Ce que l'Orchestrateur propose est une carte : Kayd décide.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var E = C.source('entreprise'), M = C.source('modeles'), P = C.source('libres'), T = C.source('mcp');
  var nomDe = C.modeles.nom, options = C.modeles.options, trouver = C.modeles.trouver, local = C.modeles.local, ordre = C.modeles.ordre;
  var OUTILS = {
    notes: ['Lire tes notes', 'Celles qui servent à son travail'], web: ['Chercher sur le web', 'Par ton abonnement Claude. Jamais rien de privé'], lire_fichier: ['Lire un fichier', 'Celui que tu lui montres'], chercher_fichier: ['Chercher un fichier', 'Par son nom, sur ton PC'],
    creer_dossier: ['Créer un dossier'], creer_fichier: ['Créer un fichier'], copier: ['Copier un fichier'], deplacer: ['Déplacer un fichier', 'Annulable'], renommer: ['Renommer un fichier', 'Annulable'], ouvrir_fichier: ['Ouvrir un fichier'], ouvrir_application: ['Ouvrir une application'], ouvrir_site: ['Ouvrir un site']
  };
  var PENSE = 'Il réfléchit…';
  var DROITS = [['demander', 'Me demander avant de commencer'], ['auto', 'Commencer tout seul'], ['jamais', 'Ne reçoit aucun travail']];
  var PROFILS = [['rapide', 'Rapide', 'Court et tout de suite.'], ['normal', 'Équilibré', 'Pour tous les jours.'], ['approfondi', 'Approfondi', 'Il réfléchit avant de répondre : plus lent.']];
  var ui = { a: null, neuf: false, avant: '', orch: null, orchAvant: '', plus: false, quoi: {}, essai: essaiVide(), double: null, regle: null };
  function essaiVide() { return { nom: '', phrase: '', texte: '', etat: '', source: '' }; }
  function geste(cle, g, x) { return C.agir(cle, 'entreprise_geste', { geste: g }, Object.assign({ relire: ['entreprise', 'libres'] }, x || {})); }

  function vierge(x) {
    return Object.assign({ nom: '', service: '', role: '', consignes: '', outils: ['notes'], notes: [], moteur: 'ia', reglage: 'demander', modele: '', profil: 'normal', renfort: false, pause: false, embauche: true, projet: '', declencheur: { genre: 'aucun', heure: '08:00', jours: [], dossier: '', texte: '' }, limites: { par_jour: 10, minutes: 5 } }, x ? C.copie(x) : {});
  }
  function editer(a, neuf) { ui.a = vierge(a); ['declencheur', 'limites'].forEach(function (k) { if (!ui.a[k]) ui.a[k] = vierge()[k]; }); if (!ui.a.notes) ui.a.notes = []; ui.neuf = neuf; ui.avant = JSON.stringify(ui.a); ui.essai = essaiVide(); ui.double = null; ui.orch = null; ui.plus = false; C.redessiner(); }
  C.nouvelAgent = function (x) { editer(x, true); J.naviguer('#a-equipe'); };
  C.ouvrirAgent = function (nom) { return E.lire().then(function () { var a = E.v && E.v.agents.find(function (x) { return x.nom === nom; }); if (a) editer(a, false); J.naviguer('#a-equipe'); }); };
  function quand(d) {
    if (!d || d.genre === 'aucun') return 'Quand on le lui demande';
    if (d.genre === 'heure') return 'À ' + d.heure + ', ' + C.jours(d.jours);
    if (d.genre === 'fichier') return 'Quand un fichier arrive dans ' + (d.dossier || '…');
    return 'Quand j’écris « ' + (d.texte || '…') + ' »';
  }

  /* Un titre avec son « ? » : l'explication s'ouvre dessous */
  function partie(id, titre, aide, enfants) {
    var ouvert = !!ui.quoi[id];
    return h('section', { class: 'brique', id: 'eq-' + id }, h('div', { class: 'equipe-titre' }, h('h2', { text: titre }), h('button', { type: 'button', class: 'equipe-quoi', id: 'quoi-' + id, 'aria-expanded': String(ouvert), 'aria-label': 'C’est quoi, ' + titre + ' ?', text: '?', onclick: function () { ui.quoi[id] = !ouvert; C.redessiner(); } })),
      ouvert ? h('p', { class: 'coque-note forte', text: aide }) : null, enfants);
  }
  function plus(contenu) {
    return h('section', { class: 'brique' }, h('button', { type: 'button', class: 'btn discret equipe-plus', id: 'eq-plus', 'aria-expanded': String(ui.plus), text: ui.plus ? 'Avancé : cacher' : 'Avancé', onclick: function () { ui.plus = !ui.plus; C.redessiner(); } }), ui.plus ? contenu() : null);
  }
  function profil(o, cle, id, change) {
    var ici = o[cle] === 'maximum' ? 'approfondi' : o[cle] || 'normal';
    return h('div', { class: 'champ large' }, h('span', { text: 'Son profil' }), h('div', { class: 'coque-jours', role: 'group', 'aria-label': 'Son profil', id: id }, PROFILS.map(function (p) {
      return h('button', { type: 'button', class: 'puce' + (p[0] === ici ? ' choisie' : ''), 'aria-pressed': String(p[0] === ici), 'data-profil': p[0], text: p[1], onclick: function () { o[cle] = p[0]; if (change) change(); C.redessiner(); } });
    })), h('span', { class: 'champ-aide', text: PROFILS.find(function (p) { return p[0] === ici; })[2] }));
  }
  function ouiNon(o, cle, nom, aide, id) {
    return h('div', { class: 'champ large equipe-oui' }, h('span', { class: 'l-texte' }, h('b', { text: nom }), h('span', { class: 'champ-aide', text: aide })), C.bascule(nom, o[cle], function () { o[cle] = !o[cle]; C.redessiner(); }, { id: id }));
  }

  /* =================================================================
     1. TOUTE L'ÉQUIPE
     ================================================================= */
  C.page({ id: 'coque-equipe', vue: function () { return ui.a ? 'a' + ui.a.nom : ui.orch ? 'o' : ''; }, titre: 'Mon équipe', aide: 'L’Orchestrateur et tes agents.', sources: ['entreprise', 'modeles'], facultatives: ['libres', 'mcp'], dessiner: function (el) {
    if (ui.orch) { el.appendChild(ficheOrchestre()); return; }
    if (ui.a) { el.appendChild(ficheAgent()); return; }
    var l = E.v.agents, o = E.v.orchestre, actif = E.v.actifs || {}, chef = M.v.roles.conversation && M.v.roles.conversation !== 'auto' ? nomDe(M.v.roles.conversation) : 'Modèle choisi tout seul';
    el.appendChild(h('div', { class: 'coque-pile' },
      (E.v.embauches || []).length ? h('div', { class: 'coque-pile', id: 'eq-cartes' }, E.v.embauches.map(J.carteAgent)) : null,
      h('div', { class: 'equipe-chef' }, h('button', { type: 'button', class: 'equipe-carte chef' + (actif.Orchestrateur ? ' travail' : ''), id: 'eq-chef', onclick: function () { ouvrirOrchestre(); } },
        h('b', { text: 'Orchestrateur' }), h('span', { text: 'Il lit chaque message. Il répond, ou il confie le travail à un agent.' }), h('small', { text: chef + (o.renfort ? ', renfort de Claude permis' : ', sans renfort') }))),
      l.length ? h('div', { class: 'equipe-fil', 'aria-hidden': 'true' }) : null,
      l.length ? h('div', { class: 'equipe-grille' }, l.map(carte)) : h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun agent' }), C.dit('L’Orchestrateur répond seul. Un agent est une aide qui a un seul métier, avec tes consignes et tes limites.')),
      C.barre(C.bouton(l.length ? 'Nouvel agent' : 'Créer un agent', function () { editer(null, true); }, { cls: 'plein', id: 'agent-neuf' }), l.length ? C.bouton('Voir qui travaille', function () { J.naviguer('#a-entreprise/direct'); }, { cls: 'discret' }) : null),
      fond()));
  } });
  function etatDe(a) { return (E.v.actifs || {})[a.nom] ? ['travail', 'Au travail'] : a.pause || a.reglage === 'jamais' ? ['coupe', 'Coupé'] : E.v.taches.some(function (t) { return t.agent === a.nom && (t.etat === 'demandee' || t.etat === 'a_valider'); }) ? ['attente', 'Attend ton clic'] : ['', 'Libre']; }
  function carte(a) {
    var s = etatDe(a);
    return h('button', { type: 'button', class: 'equipe-carte ' + s[0], 'data-agent': a.nom, onclick: function () { editer(a, false); } }, h('b', { text: a.nom }), h('span', { text: a.role }), h('small', { text: s[1] + (a.projet ? ', projet ' + a.projet : '') + (a.declencheur && a.declencheur.genre !== 'aucun' ? '. ' + quand(a.declencheur) : '') }));
  }
  /* Les travaux de fond : remplis tout seuls avec ce que Kayd a, modifiables */
  var FOND = [
    ['images', 'Regarder les images', 'Les photos et les captures.', { vision: true, local: true }],
    ['recherche', 'Chercher dans tes notes par le sens', 'Un petit modèle fait pour ça, sur ton PC.', { local: true }],
    ['nuit', 'Le travail de la nuit', 'Trier et étudier tes notes pendant que tu dors.', { local: true }],
    ['relecture', 'Relire avant un envoi en ligne', 'Il vérifie que rien de privé ne part.', { local: true }]
  ];
  function fond() {
    var v = M.v; if (!v.miens.length) return sansModele('Il faut au moins un modèle : c’est lui qui réfléchit.');
    return partie('fond', 'Les travaux de fond', 'Des petits travaux que JARVIS fait sans que tu demandes. Il choisit tout seul parmi tes modèles installés. Change seulement si tu veux un autre modèle.', C.lignes(FOND.map(function (r) {
      var ici = v.roles[r[0]] || '', seul = (v.roles_remplis || {})[r[0]] || '', l = options(r[3]), sans = r[0] === 'recherche' || r[0] === 'relecture';
      var o = [['', seul ? 'Tout seul : ' + nomDe(ici ? seul : seul) : 'Tout seul : aucun modèle ne sait faire']].concat(l, sans ? [['non', 'Personne']] : []);
      if (ici && ici !== 'non' && !o.some(function (x) { return x[0] === ici; })) o.push([ici, nomDe(ici)]);
      return C.ligne({ titre: r[1], detail: [r[2], !seul && ici !== 'non' ? r[0] === 'recherche' ? 'Sans lui, JARVIS cherche par les mots.' : r[0] === 'images' ? 'Il faut un modèle qui lit les images.' : null : null], cle: 'role ' + r[0], fin: C.liste({ v: ici }, 'v', o, { id: 'role-' + r[0], dit: r[1], cle: 'role ' + r[0], garder: true, quand: function (x) { ordre('role ' + r[0], { type: 'role', role: r[0], cle: x }, { ok: 'C’est noté.' }); } }) });
    })));
  }
  function sansModele(t) { return h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun modèle' }), C.dit(t), C.barre(C.bouton('Ajouter un modèle', function () { J.naviguer('#a-modeles/mes'); }, { cls: 'plein', id: 'eq-modeles' }))); }

  /* =================================================================
     2. UNE CARTE « À VALIDER » : un agent proposé ou changé, avant et après
     ================================================================= */
  J.carteAgent = function (e) {
    function cote(titre, x) { return h('div', { class: 'equipe-cote' }, h('b', { text: titre }), h('p', { text: x.role }), x.consignes ? h('p', { class: 'discret', text: x.consignes }) : null); }
    function trancher(oui) { J.entreprise.geste({ quoi: 'embauche', id: e.id, oui: oui }).then(function () { E.lire(); J.rafraichir(); }); }
    return h('section', { class: 'brique coque-propose', 'data-carte': e.id }, h('h2', { text: e.change ? 'Changer « ' + e.nom + ' » ?' : 'Un nouvel agent : « ' + e.nom + ' » ?' }), e.raison ? h('p', { class: 'dit', text: e.raison }) : null,
      h('div', { class: 'equipe-avant' }, e.avant ? cote('Avant', e.avant) : null, cote(e.avant ? 'Après' : 'Son métier', { role: e.role, consignes: e.consignes || (e.avant && e.avant.consignes) })),
      h('p', { class: 'discret', text: e.change ? 'Ses outils, ses droits et ses limites ne changent pas.' : 'Il pourra lire tes notes, et te demandera avant de commencer. Tu régleras le reste dans sa fiche.' }),
      h('div', { class: 'barre-actions' }, h('button', { type: 'button', class: 'btn plein', text: e.change ? 'Accepter le changement' : 'Accepter cet agent', onclick: function () { trancher(true); } }), h('button', { type: 'button', class: 'btn discret', text: 'Refuser', onclick: function () { trancher(false); } })));
  };

  /* =================================================================
     3. LA FICHE DE L'ORCHESTRATEUR
     ================================================================= */
  function ouvrirOrchestre() { ui.orch = C.copie(E.v.orchestre); ui.orch.modele = M.v.roles.conversation || 'auto'; ui.orch.profil = J.ia.reglages().effort; ui.orchAvant = JSON.stringify(ui.orch); ui.a = null; ui.plus = false; ui.regle = null; C.redessiner(); }
  C.ouvrirOrchestre = function () { return Promise.all([E.lire(), M.lire()]).then(function () { if (E.v && M.v) ouvrirOrchestre(); J.naviguer('#a-equipe'); }); };
  function garderOrchestre(o, ok) {
    var r = C.copie(o), modele = r.modele; delete r.modele; delete r.profil;
    return geste('orch', { type: 'orchestre', reglages: r }, {}).then(function (x) {
      if (!x) return null;
      J.ia.reglages().effort = o.profil; J.sauver();
      return ordre('orch', { type: 'role', role: 'conversation', cle: modele }, { ok: ok });
    }).then(function (x) { if (x) { ui.orch = C.copie(o); ui.orchAvant = JSON.stringify(o); C.redessiner(); } return x; });
  }
  function ficheOrchestre() {
    var o = ui.orch, change = JSON.stringify(o) !== ui.orchAvant, l = E.v.aiguillages || [];
    var modeles = [['auto', 'Tout seul : JARVIS choisit']].concat(options()); if (!modeles.some(function (x) { return x[0] === o.modele; })) modeles.push([o.modele, nomDe(o.modele)]);
    return h('div', { class: 'etroit' }, C.barre(C.bouton('Toute l’équipe', function () { ui.orch = null; C.redessiner(); }, { cls: 'petit discret', id: 'agent-retour' }), change ? C.discret('Changements pas encore gardés') : null),
      partie('orch', 'Orchestrateur', 'C’est ton deuxième patron. Il lit chaque message en une fois et décide : répondre lui-même, confier à un agent, ou se servir de JARVIS. Il ne peut donner aucun droit : toi seul le peux.', h('div', { class: 'formulaire' },
        C.champ('Son modèle', C.liste(o, 'modele', modeles, { id: 'orch-modele' }), 'Le privé reste sur ton PC, même avec un modèle en ligne.'), profil(o, 'profil', 'orch-profil'),
        C.champ('Tes consignes', C.saisie(o, 'consignes', { id: 'orch-consignes', lignes: 4, max: 4000 }), 'Comment il doit te parler, et à qui il doit confier quoi.', 'large'),
        ouiNon(o, 'renfort', 'Appeler Claude en renfort', 'Pour un cas difficile, jamais pour du privé. Par ton abonnement, dans ta limite. Limite atteinte : il reste sur ton PC.', 'orch-renfort'),
        C.barre(C.bouton('Régler ma limite pour Claude', function () { C.ouvrirConnexion('claude'); }, { cls: 'petit' })))),
      partie('peut', 'Ce qu’il a le droit de faire', 'Coupe ce que tu ne veux pas. Effacer, envoyer, payer ou changer Windows demande toujours ton accord dans une fenêtre, quoi que tu règles ici.', h('div', { class: 'formulaire' },
        ouiNon(o, 'confier', 'Confier du travail à tes agents', 'Un agent réglé sur « Me demander » attend ton clic.', 'orch-confier'), ouiNon(o, 'commandes', 'Se servir de JARVIS', 'Ouvrir une page, ajouter une tâche, créer un widget, lancer une routine.', 'orch-commandes'),
        ouiNon(o, 'web', 'Chercher sur le web', 'Par ton abonnement Claude. Jamais rien de privé dans la question.', 'orch-web'), ouiNon(o, 'proposer', 'Te proposer un agent', 'Une carte avec l’avant et l’après. Rien ne change sans ton clic.', 'orch-proposer'))),
      partie('appris', 'Ce qu’il a appris de toi', 'Quand tu lui dis « ce n’était pas pour lui », il le retient et fait autrement la fois d’après.', l.length ? C.lignes(l.slice(0, 40).map(function (a) {
        return C.ligne({ titre: '« ' + api.couper(a.phrase, 90) + ' »', detail: a.agent === /* langue:non */'toi-même'/* langue:oui */ ? 'Il répond lui-même.' : 'C’est pour ' + a.agent + '.', cle: 'appris ' + a.phrase, fin: C.bouton('Oublier', function () { geste('oubli', { type: 'aiguillage_oublier', phrase: a.phrase }); }, { cls: 'petit discret', cle: 'oubli' }) });
      })) : h('p', { class: 'vide', text: 'Rien pour l’instant. Sous une réponse, « Confier à » lui apprend à qui donner le travail.' })),
      plus(function () { return h('div', { class: 'pile' }, regles()); }),
      C.barre(C.bouton('Garder', function () { garderOrchestre(o, 'C’est noté.'); }, { cls: 'plein', cle: 'orch', id: 'orch-garder', eteint: !change }), C.bouton('Essayer', function () { J.parler(''); }, { id: 'orch-essayer' }),
        C.confirme('Réglage d’origine', 'Oui, remettre', function () { garderOrchestre(Object.assign(C.copie(E.v.orchestre_origine), { modele: 'auto', profil: 'normal' }), 'L’Orchestrateur a retrouvé son réglage d’origine.'); }, { cle: 'orch', id: 'orch-origine' })));
  }

  /* =================================================================
     4. LA FICHE D'UN AGENT
     ================================================================= */
  function changement() { return ui.neuf || JSON.stringify(ui.a) !== ui.avant; }
  function manque(a) {
    if ((a.nom || '').replace(/[^a-zà-ÿ]/gi, '').length < 3) return 'Il lui faut un nom d’au moins 3 lettres.';
    if ((a.role || '').trim().length < 10) return 'Écris son métier en une phrase.';
    if (a.declencheur.genre === 'fichier' && !a.declencheur.dossier.trim()) return 'Dis quel dossier il doit surveiller.';
    if (a.declencheur.genre === 'phrase' && !a.declencheur.texte.trim()) return 'Écris la phrase qui l’appelle.';
    return null;
  }
  function relire(nom, ok) { return function (r) { if (!r) return null; var a = E.v.agents.find(function (x) { return x.nom === nom; }); if (a) editer(a, false); if (ok) J.dire(ok); return r; }; }
  function garder() {
    var a = ui.a, m = manque(a); if (m) { C.rater(m); return; }
    a.nom = a.nom.trim(); a.service = a.service.trim() || /* langue:non */'Mes agents'/* langue:oui */; a.role = a.role.trim();
    var interne = a.moteur === 'interne';
    geste('garder', interne ? { type: 'regler', agent: a } : { type: 'enregistrer', agent: a, nouveau: ui.neuf }, { ok: a.nom + ' est prêt.' }).then(relire(a.nom));
  }
  function ficheAgent() {
    var a = ui.a, interne = a.moteur === 'interne', change = changement();
    return h('div', { class: 'etroit' }, C.barre(C.bouton('Toute l’équipe', function () { ui.a = null; C.redessiner(); }, { cls: 'petit discret', id: 'agent-retour' }), ui.neuf || !change ? null : C.discret('Changements pas encore gardés')),
      partie('qui', ui.neuf ? 'Un nouvel agent' : a.nom, 'Un agent a un seul métier. Plus sa phrase est précise, mieux l’Orchestrateur sait quand l’appeler.', h('div', { class: 'formulaire', id: 'agent-form' }, qui(a, interne))),
      interne ? partie('avec', 'Ses droits', 'C’est une partie de JARVIS : ses outils sont fixés par son code. Tu choisis s’il commence seul.', h('div', { class: 'formulaire' }, a.nom === /* langue:non */'Développeur'/* langue:oui */ ? sonModele(a) : null, droits(a)))
        : [partie('avec', 'Avec quoi il travaille', 'Son modèle est ce qui réfléchit. Ses outils sont tout ce qu’il peut toucher : rien de coché, il ne fait que répondre.', h('div', { class: 'formulaire' }, avec(a))),
          partie('quand', 'Quand, et jusqu’où', 'Quand il se met au travail, s’il doit te demander, et combien au plus. Les verrous de JARVIS restent dans tous les cas.', h('div', { class: 'formulaire' }, C.champsQuand(a.declencheur, 'agent-quand', [['aucun', 'Quand on le lui demande'], ['heure', 'À une heure précise'], ['fichier', 'Quand un fichier arrive'], ['phrase', 'Quand j’écris une phrase']]), droits(a), limites(a))),
          plus(function () { return h('div', { class: 'formulaire' }, avance(a)); })],
      C.barre(C.bouton(ui.neuf ? 'Créer cet agent' : 'Garder', garder, { cls: 'plein', cle: 'garder', id: 'agent-garder', eteint: !change }),
        ui.neuf ? null : C.bouton(a.pause ? 'Rallumer' : 'Couper', function () { geste('garder', { type: 'couper', nom: a.nom, pause: !a.pause }, { ok: a.nom + (a.pause ? ' reprend.' : ' est coupé.') }).then(relire(a.nom)); }, { cle: 'garder', id: 'agent-pause', eteint: change }),
        ui.neuf || (E.v.revenir || []).indexOf(a.nom) < 0 ? null : C.bouton('Fiche d’avant', function () { geste('garder', { type: 'revenir', nom: a.nom }, { ok: 'La fiche d’avant est remise.' }).then(relire(a.nom)); }, { cls: 'discret', cle: 'garder', id: 'agent-avant' }),
        ui.neuf ? null : C.confirme('Réglage d’origine', 'Oui, remettre', function () { geste('garder', { type: 'origine', nom: a.nom }, { ok: a.nom + ' a retrouvé son réglage d’origine.' }).then(relire(a.nom)); }, { cle: 'garder', id: 'agent-origine' }),
        ui.neuf || interne ? null : C.confirme('Supprimer', 'Oui, supprimer', function () { geste('garder', { type: 'supprimer', nom: a.nom }, { ok: a.nom + ' est supprimé.' }).then(function (r) { if (r) { ui.a = null; C.redessiner(); } }); }, { cle: 'garder', id: 'agent-supprimer' })),
      ui.neuf || interne ? null : essayer(a));
  }
  function qui(a, interne) {
    var nom = C.saisie(a, 'nom', { id: 'agent-nom', max: 40 }); if (!ui.neuf) nom.disabled = true;
    return [C.champ('Son nom', nom), C.champ('Son métier, en une phrase', C.saisie(a, 'role', { id: 'agent-role', max: 400 }), null, 'large'),
      interne ? null : C.champ('Tes consignes', C.saisie(a, 'consignes', { id: 'agent-consignes', lignes: 5, max: 4000 }), 'Comment il doit s’y prendre, ce qu’il ne doit pas faire. Écris comme tu parles.', 'large')];
  }
  function sonModele(a) { return C.champ('Son modèle', C.liste(a, 'modele', [['', 'Comme l’Orchestrateur']].concat(options()), { id: 'agent-modele' }), 'Le privé reste sur ton PC, même avec un modèle en ligne.'); }
  function avec(a) {
    var outils = (E.v.outils || []).map(function (o) { return [o].concat(OUTILS[o] || [o]); }), l = C.dossiers();
    (T.v || []).filter(function (s) { return s.active; }).forEach(function (s) { s.outils.forEach(function (o) { if (o.droit !== 'jamais') outils.push(['mcp:' + s.id + ':' + o.nom, s.nom + ' : ' + o.nom, api.couper(o.description || '', 90)]); }); });
    a.outils.forEach(function (o) { if (!outils.some(function (x) { return x[0] === o; })) outils.push([o, (OUTILS[o] || [o])[0], 'N’est plus là']); });
    a.notes.forEach(function (n) { if (l.indexOf(n) < 0) l.push(n); });
    return [sonModele(a), profil(a, 'profil', 'agent-profil'), ouiNon(a, 'renfort', 'Appeler Claude en renfort', 'Quand son modèle n’y arrive pas. Jamais pour du privé, et dans ta limite.', 'agent-renfort'),
      h('div', { class: 'champ large' }, h('span', { text: 'Ce qu’il sait faire' }), C.cases(a.outils, outils, { id: 'agent-outil', dit: 'Ce qu’il sait faire', quand: C.redessiner })),
      a.projet || a.outils.indexOf('notes') < 0 ? null : h('div', { class: 'champ large' }, h('span', { text: 'Les notes qu’il voit' }), l.length ? C.cases(a.notes, l.map(function (n) { return [n, n]; }), { id: 'agent-dossier', dit: 'Les notes qu’il voit' }) : null, h('span', { class: 'champ-aide', text: l.length ? 'Rien de coché : il lit toutes les notes libres.' : 'Aucun dossier de notes pour l’instant.' }))];
  }
  function droits(a) { return C.champ('Ses droits', C.liste(a, 'reglage', DROITS, { id: 'agent-droits' }), 'Effacer, payer ou envoyer demande toujours ton accord dans une fenêtre de Windows.', 'large'); }
  function limites(a) {
    return [C.champ('Au plus, par jour', C.saisie(a.limites, 'par_jour', { type: 'number', vide: 0, min: 0, haut: 500, id: 'agent-parjour' }), 'Nombre de fois où il travaille. 0 : pas de limite.'), C.champ('Au plus, à chaque fois', C.saisie(a.limites, 'minutes', { type: 'number', vide: 0, min: 0, haut: 120, id: 'agent-minutes' }), 'En minutes. Après, il s’arrête. 0 : pas de limite.')];
  }
  function avance(a) {
    var projets = P.v ? P.v.projets : [], m = (E.v.mesures || {})[a.nom], double = ui.double;
    return [C.champ('Son équipe', C.saisie(a, 'service', { id: 'agent-service', max: 40, place: 'Mes agents' }), 'Pour les ranger, rien d’autre.'),
      C.champ('Son projet', C.liste(a, 'projet', [['', 'Aucun']].concat(projets.map(function (p) { return [p.nom, p.nom]; })), { id: 'agent-projet' }), 'Dans un projet, il ne lit que les notes de ce projet.'),
      m ? h('p', { class: 'discret large', text: 'Cette semaine : ' + api.pluriel(m.appels, 'appel', 'appels') + ' à son modèle, ' + api.nombre(m.ms / 1000, 0) + ' s de travail.' }) : null,
      ui.neuf ? null : h('div', { class: 'champ large' }, h('span', { text: 'En faire une copie' }), h('div', { class: 'saisie' }, C.saisie(double || (ui.double = double = { nouveau: a.nom + ' 2' }), 'nouveau', { id: 'agent-double', dit: 'Nom de la copie', max: 40 }),
        C.bouton('Copier', function () { var n = double.nouveau.trim(); geste('double', { type: 'dupliquer', nom: a.nom, nouveau: n }, { ok: 'Copie créée. Elle est coupée : rallume-la quand elle est prête.' }).then(relire(n)); }, { cle: 'double', id: 'agent-dupliquer' })))];
  }
  C.champsQuand = function (d, id, genres) {
    return [C.champ('Il se met au travail', C.liste(d, 'genre', genres, { id: id + '-genre' })),
      d.genre === 'heure' ? C.champ('À', C.saisie(d, 'heure', { id: id + '-heure', type: 'time', requis: true })) : null, d.genre === 'heure' ? h('div', { class: 'champ large' }, h('span', { text: 'Quels jours' }), C.choixJours(d, 'jours', id + '-jours'), h('span', { class: 'champ-aide', text: d.jours.length ? 'Choisi : ' + C.jours(d.jours) + '.' : 'Rien de choisi : tous les jours.' })) : null,
      d.genre === 'fichier' ? C.champ('Le dossier à surveiller', C.saisie(d, 'dossier', { id: id + '-dossier', max: 400, place: 'C:\\Users\\…\\Documents', brut: true }), 'Dans l’Explorateur, ouvre le dossier et copie son adresse, en haut.', 'large') : null,
      d.genre === 'phrase' ? C.champ('La phrase', C.saisie(d, 'texte', { id: id + '-texte', max: 120 }), 'Tu l’écris ou tu la dis à JARVIS.', 'large') : null];
  };
  /* L'essai : la vraie réponse, avec la fiche gardée */
  function essayer(a) {
    var s = ui.essai; if (s.nom !== a.nom) { s.nom = a.nom; s.texte = ''; s.etat = ''; }
    return C.brique('L’essayer', [h('form', { class: 'saisie', onsubmit: function (e) {
      e.preventDefault(); if (!s.phrase.trim()) return; s.texte = ''; s.etat = PENSE; s.source = '';
      var voir = C.calme(function () { var t = document.getElementById('agent-reponse'); if (t) { t.textContent = s.texte || s.etat; } else C.redessiner(); });
      C.agir('essai', 'agent_tester', { nom: a.nom, phrase: s.phrase.trim() }, { suivi: function (m) {
        var x = m.type || m.quoi; if (x === 'debut') s.source = 'Modèle : ' + (m.cle ? C.modeles.nom(m.cle) : m.modele || '') + (m.local === false ? ', en ligne' : ', sur ton PC'); else if (x === 'morceau') s.texte += m.texte; else if (x === 'panne' || x === 'sans_modele') s.etat = m.message; else if (x === 'refus_local') s.etat = m.raison; voir(); } })
        .then(function (r) { if (!r && !s.texte) s.etat = ''; else if (!s.texte && s.etat === PENSE) s.etat = 'Il n’a rien répondu.'; C.redessiner(); });
    } }, C.saisie(s, 'phrase', { id: 'agent-phrase', place: 'Écris-lui une phrase', dit: 'Phrase d’essai', max: 1000, requis: true }), C.bouton('Essayer', null, { envoi: true, cle: 'essai', pendant: 'Il répond…', id: 'agent-essayer' })),
      changement() ? C.discret('Garde d’abord tes changements : l’essai utilise la fiche gardée.') : null,
      s.texte || s.etat ? h('div', { class: 'coque-reponse', id: 'agent-reponse', 'aria-live': 'polite', text: s.texte || s.etat }) : null, s.source ? C.discret(s.source) : null, C.occupe('essai') ? C.barre(C.bouton('Arrêter', C.arreter, { cls: 'discret' })) : null], { id: 'agent-essai' });
  }

  /* =================================================================
     5. LES RÈGLES : quel modèle, quand JARVIS choisit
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
  function garderRegles(l, ok) { return ordre('regles', { type: 'regles', regles: l }, { ok: ok }); }
  /* La règle que personne ne peut changer : montrée, jamais envoyée */
  function laFixe() { return h('div', { class: 'coque-fixe', id: 'regle-fixe' }, h('b', { text: 'Santé, cours, mots de passe, notes sensibles : toujours sur ton PC.' }), h('span', { text: 'Cette règle passe avant toutes les autres. Elle est dans le programme : personne ne peut la changer.' })); }
  function regles() {
    var l = M.v.regles;
    if (!M.v.miens.length) return [laFixe()];
    function deplacer(i, d) { var n = l.slice(), x = n.splice(i, 1)[0]; n.splice(i + d, 0, x); garderRegles(n); }
    return [C.brique('Quel modèle quand JARVIS choisit', [C.dit('Quand le modèle est sur « Tout seul », ces règles passent d’abord, de haut en bas.'),
        laFixe(),
        l.length ? C.lignes(l.map(function (r, i) {
          return C.ligne({ titre: (i + 1) + '. ' + phrase(r), detail: [r.nom, !r.alors || trouver(r.alors) || r.alors === 'auto' ? null : 'Ce modèle n’est plus dans ta liste.', r.active ? null : 'Coupée'], attention: !!(r.alors && !trouver(r.alors)), eteinte: !r.active, cle: 'regle ' + r.id, fin: [
            C.bouton('↑', function () { deplacer(i, -1); }, { cls: 'petit discret coque-fleche', dit: 'Monter la règle ' + (i + 1), eteint: i === 0, cle: 'regles' }), C.bouton('↓', function () { deplacer(i, 1); }, { cls: 'petit discret coque-fleche', dit: 'Descendre la règle ' + (i + 1), eteint: i === l.length - 1, cle: 'regles' }),
            C.bouton('Modifier', function () { ui.regle = C.copie(r); ui.regle.mots = r.si.mots.join(', '); C.redessiner(); C.descendre('regle-form'); }, { cls: 'petit' }),
            C.bascule('Règle ' + (i + 1), r.active, function () { var n = C.copie(l); n[i].active = !r.active; garderRegles(n); }, { cle: 'regles' })] });
        })) : h('p', { class: 'vide', text: 'Aucune règle à toi. JARVIS choisit seul et te dit pourquoi.' }),
        l.length ? C.discret('La première règle qui va décide. Si aucune ne va, JARVIS choisit seul et te dit pourquoi.') : null,
        ui.regle ? null : C.barre(C.bouton('Ajouter une règle', function () { ui.regle = { id: 0, nom: '', mots: '', si: { mots: [], genre: '', effort: '', sensible: null }, alors: '', active: true }; C.redessiner(); C.descendre('regle-form'); }, { cls: 'plein', id: 'regle-neuve' }))]),
      ui.regle ? formRegle(l) : null];
  }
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
      garderRegles(n, 'Règle gardée.').then(function (y) { if (y) { ui.regle = null; C.redessiner(); } });
    } },
      h('p', { class: 'coque-mot', text: 'Si…' }),
      C.champ('Je demande', C.liste(r.si, 'genre', GENRES, { id: 'regle-genre' })), C.champ('L’effort choisi est', C.liste(r.si, 'effort', EFFORTS, { id: 'regle-effort' })),
      C.champ('Ma phrase contient un de ces mots', C.saisie(r, 'mots', { id: 'regle-mots', max: 200, quand: dire }), 'Sépare-les par des virgules. Vide : tous les mots vont.', 'large'),
      C.champ('Le contenu est', C.liste(s, 'v', [['', 'privé ou non'], ['non', 'sans rien de privé'], ['oui', 'privé']], { id: 'regle-prive', quand: function (x) { r.si.sensible = x === '' ? null : x === 'oui'; if (r.si.sensible && !local(r.alors)) r.alors = ''; C.redessiner(); } })),
      h('p', { class: 'coque-mot', text: 'Alors…' }),
      C.champ('C’est lui qui répond', C.liste(r, 'alors', options({ local: r.si.sensible === true }), { id: 'regle-alors' })), C.champ('Un nom, si tu veux', C.saisie(r, 'nom', { id: 'regle-nom', max: 60 })), ap,
      h('div', { class: 'barre-actions large' }, C.bouton('Garder cette règle', null, { cls: 'plein', envoi: true, cle: 'regles', id: 'regle-garder' }), C.bouton('Annuler', function () { ui.regle = null; C.redessiner(); }, { cls: 'discret' }),
        r.id ? C.confirme('Supprimer', 'Oui, supprimer', function () { garderRegles(l.filter(function (y) { return y.id !== r.id; }), 'Règle supprimée.').then(function (y) { if (y) { ui.regle = null; C.redessiner(); } }); }, { cle: 'regles', id: 'regle-supprimer' }) : null)), { id: 'regle-form' });
  }

  C.fiche({ id: 'equipe', nom: 'Mon équipe', question: 'Qui fait quoi ?', entree: true, app: { onglets: [{ id: 'agents', nom: 'Mon équipe', module: 'coque-equipe' }] } });
  C.aide('equipe/agents', 'L’Orchestrateur lit chaque message. Il répond, ou il confie le travail à un de tes agents. Clique une fiche pour tout régler.', '« Créer un agent » : un nom et son métier suffisent.', ['Essaie-le avec une phrase avant de lui faire confiance.', 'Les « ? » expliquent chaque partie.', 'Effacer, payer ou envoyer demande toujours ton accord.'], ['ouvre Mon équipe', 'qui travaille ?']);
})();
