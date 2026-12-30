/* =====================================================================
   « Ce que j'ai appris » : tout ce que JARVIS a retenu de toi, agent par agent
   Une correction sert tout de suite, pour les demandes qui lui ressemblent.
   Si elle vaut en général, l'Évaluateur en tire une règle, l'essaie sans puis avec,
   et ne la garde que si elle améliore. Tout se récrit et s'efface.
   Elle ne touche jamais aux droits, au budget ni aux verrous.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etat = null, espace = '', retouche = null, ouvert = null, combien = {}, nouvelle = { agent: '', regle: '' }, aEffacer = null;
  var NOMS = { quarantaine: 'à l’essai', proposee: 'à décider', active: 'active', ecartee: 'écartée', coupee: 'coupée' };
  var LIBERTES = [['observer', 'Observer', 'Il note et essaie, sans rien changer.'], ['proposer', 'Proposer', 'Tu décides de chaque règle.'], ['appliquer', 'Appliquer', 'Il applique une règle quand son essai est meilleur, et la retire si tu la corriges.']];
  var NIVEAUX = { essai: ['Essai', 'tu valides chaque résultat'], confirme: ['Confirmé', 'il agit seul, tout est relu'], autonome: ['Autonome', 'il agit seul, un travail sur cinq est relu'] };
  var TYPES = { chercher: 'Chercher', resumer: 'Résumer', ecrire: 'Écrire', calculer: 'Calculer', organiser: 'Organiser', ranger: 'Ranger des fichiers', coder: 'Écrire du code', repondre: 'Répondre', rassembler: 'Rassembler le travail des autres', juger: 'Juger un travail', idee: 'Trouver une idée', lire: 'Lire un document' };
  J.niveaux = NIVEAUX; J.typeDeTache = function (g) { return TYPES[g] || g; };

  function lire() {
    var e = espace;
    return (e ? Pont.appeler('lecons', { espace: e }).catch(function (p) { J.dire(String(p), 9000); return null; }) : J.moteur.lire('lecons')).then(function (x) { if (x && e === espace) { etat = x; J.redessinerDoux(); } return x; });
  }
  J.moteur.suivre('lecons', function (x) { if (!espace) etat = x; });
  function agir(nom, args, ok) { retouche = null; if (espace) args.espace = espace; return Pont.appeler(nom, args).then(function () { if (ok) J.dire(ok); }, function (e) { J.dire(String(e), 9000); }).then(lire); }

  /* =================================================================
     « Corriger » : le même geste sous tout travail d'un agent
     cle : ce que Kayd corrige. x : { agent, source, genre, demande, contexte, reponse, espace }.
     o : { redessiner, envoi(correction, bonne), apres, nom }
     ================================================================= */
  var ecrits = {}, faits = {};
  J.corriger = function (cle, x, o) {
    o = o || {}; var h = J.api.h, voir = o.redessiner || J.rafraichir, e = ecrits[cle];
    if (!J.brique('appris')) return null;
    if (faits[cle]) return h('p', { class: 'message-ok corrige-ok', text: 'Corrigé. J’en tiens compte dès maintenant.' });
    if (!e) return h('button', { class: 'btn petit discret', type: 'button', 'data-corriger': cle, text: o.nom || 'Corriger', onclick: function () { ecrits[cle] = { quoi: '', bonne: '' }; voir(); setTimeout(function () { var c = document.querySelector('[data-corrige="' + cle + '"] textarea'); if (c) c.focus(); }, 0); } });
    function zone(champ, dit, aide) { var t = h('textarea', { rows: '2', maxlength: champ === 'quoi' ? '400' : '6000', 'aria-label': dit, placeholder: aide, oninput: function () { e[champ] = t.value; } }); t.value = e[champ]; return h('label', { class: 'champ large' }, h('span', { text: dit }), t); }
    return h('form', { class: 'corriger', 'data-corrige': cle, onsubmit: function (ev) {
      ev.preventDefault(); if (e.envoi) return; e.envoi = true;
      (o.envoi ? o.envoi(e.quoi, e.bonne) : Pont.appeler('corriger', { correction: Object.assign({}, x, { correction: e.quoi, bonne: e.bonne }) })).then(function () {
        delete ecrits[cle]; faits[cle] = true; if (o.apres) o.apres(); voir(); lire();
      }, function (p) { e.envoi = false; J.dire(String(p), 9000); });
    } }, zone('quoi', 'Ce qui n’allait pas', 'Trop long, une erreur, un oubli…'), zone('bonne', 'La bonne réponse, si tu veux', 'Elle servira de modèle.'),
      h('div', { class: 'choix' }, h('button', { class: 'btn petit plein', type: 'submit', text: 'Noter' }), h('button', { class: 'btn petit discret', type: 'button', text: 'Fermer', onclick: function () { delete ecrits[cle]; voir(); } })));
  };
  J.corrigeOuvert = function (cle) { return !!ecrits[cle]; };

  function b(t, fn, plein) { return J.api.h('button', { class: 'btn petit' + (plein ? ' plein' : ' discret'), type: 'button', text: t, onclick: fn }); }
  function ligne(l, api) {
    var h = api.h, m = l.mesure;
    var details = [NOMS[l.sort] || l.sort, l.cas.length ? api.pluriel(l.cas.length, 'correction', 'corrections') : 'écrite par toi', m ? 'essai : ' + m[0] + ' puis ' + m[1] + ' sur ' + m[2] : null, l.dans_la_fiche ? 'dans sa fiche de poste' : null, l.raison || null].filter(Boolean).join(' · ');
    if (retouche === l.id) {
      var champ = h('input', { type: 'text', maxlength: '240', value: l.regle, 'aria-label': 'La règle' });
      return h('li', {}, h('form', { class: 'fil-corriger', onsubmit: function (e) { e.preventDefault(); agir('lecon_regler', { id: l.id, active: true, regle: champ.value }); } }, champ, h('button', { class: 'btn petit plein', type: 'submit', text: 'Garder' })));
    }
    return h('li', { 'data-lecon': l.id }, h('span', { class: 'lt' }, h('b', { text: l.regle }), h('span', { class: l.sort === 'proposee' ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: details })),
      l.sort === 'active' ? b('Couper', function () { agir('lecon_regler', { id: l.id, active: false }); }) : b('Activer', function () { agir('lecon_regler', { id: l.id, active: true }); }, l.sort === 'proposee'),
      b('Récrire', function () { retouche = l.id; J.rafraichir(); }), b('Effacer', function () { agir('lecon_oublier', { id: l.id }, 'Règle effacée.'); }));
  }
  /* Un souvenir : la demande, ce qui n'allait pas, et à quoi il sert */
  function souvenir(s, api) {
    var h = api.h, deplie = ouvert === s.id;
    var sert = s.reserve ? 'gardé pour l’examen' : s.exercice ? 'peut servir à l’entraînement' : 'sert d’exemple';
    return h('li', { 'data-souvenir': s.id }, h('span', { class: 'lt' }, h('b', { text: api.couper(s.demande || 'Sans demande', 110) }),
      h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: (s.correction ? 'Tu as dit : ' + s.correction : 'Tu as dit que c’était bon') + ' · ' + sert }),
      deplie ? h('dl', { class: 'souvenir' }, [['Sa réponse', s.reponse], ['La bonne réponse', s.bonne && s.bonne !== s.reponse ? s.bonne : ''], ['Agent', s.agent]].filter(function (x) { return x[1]; }).map(function (x) { return [h('dt', { text: x[0] }), h('dd', { text: x[1] })]; })) : null),
      b(deplie ? 'Replier' : 'Voir', function () { ouvert = deplie ? null : s.id; J.rafraichir(); }),
      aEffacer === s.id ? b('Oui, effacer', function () { aEffacer = null; agir('souvenir_oublier', { id: s.id }, 'Effacé partout : exemples, exercices et prochain entraînement.'); }, true) : b('Effacer', function () { aEffacer = s.id; J.rafraichir(); }));
  }
  /* Une habitude : la même phrase, les mêmes gestes, réussis 3 fois */
  function routine(r, api) {
    var h = api.h;
    function c(t, oui, plein) { return b(t, function () { agir('routine_trancher', { phrase: r.phrase, oui: oui }); }, plein); }
    return h('li', {}, h('span', { class: 'lt' }, h('b', { text: '« ' + r.phrase + ' »' }), h('span', { class: r.sort === 'proposee' ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: { proposee: 'à décider', active: 'active', refusee: 'refusée' }[r.sort] + ' · ' + r.gestes.join(' · ') })),
      r.sort === 'active' ? c('Couper', false) : c('Accepter', true, r.sort === 'proposee'), r.sort === 'proposee' ? c('Non', false) : null, c('Oublier', null));
  }
  /* Le niveau d'un agent, type de tâche par type de tâche */
  J.lignesNiveaux = function (p, api) {
    var h = api.h, l = Object.keys(p || {}); if (!l.length) return null;
    return h('ul', { class: 'liste niveaux' }, l.map(function (g) {
      var x = p[g], n = NIVEAUX[x.niveau], fin = x.histoire && x.histoire[x.histoire.length - 1];
      return h('li', { 'data-genre': g }, h('span', { class: 'lt' }, h('b', { text: g === '*' ? 'Depuis la 0.3' : J.typeDeTache(g) }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: n[0] + ' : ' + n[1] + (x.niveau !== 'autonome' && g !== '*' ? '. ' + api.pluriel(x.suite, 'réussite', 'réussites') + ' d’affilée sur 10' : '') + (fin && fin[2] ? '. ' + fin[2] : '') + '.' })), h('span', { class: 'niveau ' + x.niveau, text: n[0] }));
    }));
  };

  function carnet(a, api) {
    var h = api.h, l = etat.lecons.filter(function (x) { return x.agent === a; }), s = etat.souvenirs.filter(function (x) { return x.agent === a; }), n = combien[a] || 5;
    var ordre = ['proposee', 'active', 'quarantaine', 'coupee', 'ecartee'];
    l.sort(function (x, y) { return ordre.indexOf(x.sort) - ordre.indexOf(y.sort) || y.id - x.id; });
    return api.panneau('Carnet : ' + a, api.pluriel(l.length, 'règle', 'règles') + ', ' + api.pluriel(s.length, 'souvenir', 'souvenirs'),
      l.length ? h('ul', { class: 'liste' }, l.map(function (x) { return ligne(x, api); })) : null, J.lignesNiveaux(etat.paliers[a], api),
      s.length ? h('details', { open: s.some(function (x) { return x.id === ouvert || x.id === aEffacer; }) || n > 5 || null }, h('summary', { text: 'Tes corrections et tes accords' }), h('ul', { class: 'liste' }, s.slice(0, n).map(function (x) { return souvenir(x, api); })), s.length > n ? b('En voir plus', function () { combien[a] = n + 30; J.rafraichir(); }) : null) : null);
  }

  /* `ou` : la page d'un projet étanche montre son carnet à elle */
  J.pageAppris = function (el, api, ou) {
    var h = api.h; ou = ou || '';
    if (espace !== ou && (ou || !etat || etat.espaces.indexOf(espace) < 0)) { espace = ou; etat = null; }
    if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
    var agents = etat.lecons.map(function (x) { return x.agent; }).concat(etat.souvenirs.map(function (x) { return x.agent; }), Object.keys(etat.paliers)).filter(function (a, i, t) { return t.indexOf(a) === i; }).sort();
    var choixAgent = h('input', { type: 'text', list: 'appris-agents', maxlength: '40', id: 'regle-agent', value: nouvelle.agent, 'aria-label': 'Pour quel agent', placeholder: 'Conversation', oninput: function () { nouvelle.agent = choixAgent.value; } });
    var regle = h('input', { type: 'text', maxlength: '240', id: 'regle-texte', value: nouvelle.regle, 'aria-label': 'La règle', placeholder: 'Une règle, en une phrase', oninput: function () { nouvelle.regle = regle.value; } });
    var E = J.entreprise && J.entreprise.etat();
    api.page(el, {
      scene: h('div', { class: 'pile' },
        !ou && etat.espaces.length > 1 ? h('div', { class: 'choix', role: 'group', 'aria-label': 'Quel carnet' }, etat.espaces.map(function (e) { return h('button', { class: 'btn petit' + (e === espace ? ' actif' : ''), type: 'button', 'aria-pressed': String(e === espace), text: e ? 'Projet ' + e : 'Commun', onclick: function () { espace = e; lire(); } }); })) : null,
        !espace && etat.routines.length ? api.panneau('Tes habitudes', null, h('ul', { class: 'liste' }, etat.routines.map(function (r) { return routine(r, api); })), h('p', { class: 'texte-aide', text: 'Acceptée, la même phrase refait ces gestes sans IA. Ton accord reste demandé pour les 4 actions protégées.' })) : null,
        agents.length ? agents.map(function (a) { return carnet(a, api); }) : api.panneau('Rien pour l’instant', null, h('p', { class: 'texte-aide', text: 'Sous un travail, touche « Corriger » et dis ce qui n’allait pas. J’en tiendrai compte dès la demande suivante.' }))),
      cote: [
        api.panneau('Écrire une règle', null, h('form', { class: 'formulaire', id: 'regle-form', onsubmit: function (e) { e.preventDefault(); agir('lecon_ecrire', { agent: nouvelle.agent.trim() || /* langue:non */'Conversation'/* langue:oui */, regle: nouvelle.regle }, 'Règle notée.').then(function () { nouvelle.regle = ''; J.rafraichir(); }); } },
          api.champ('Pour', choixAgent, 'large'), h('datalist', { id: 'appris-agents' }, [/* langue:non */'Conversation'/* langue:oui */].concat(E ? E.agents.map(function (a) { return a.nom; }) : []).map(function (a) { return h('option', { value: a }); })), api.champ('La règle', regle, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }))),
        espace ? null : api.panneau('L’Évaluateur', etat.attente ? api.pluriel(etat.attente, 'correction à lire', 'corrections à lire') : null, h('div', { class: 'choix', id: 'choix-liberte' }, LIBERTES.map(function (x) {
          return h('button', { class: 'btn petit' + (etat.liberte === x[0] ? ' actif' : ''), type: 'button', 'aria-pressed': String(etat.liberte === x[0]), text: x[1], onclick: function () { J.reglerIa({ liberte: x[0] }).then(lire); } });
        })), h('p', { class: 'texte-aide', text: LIBERTES.find(function (x) { return x[0] === etat.liberte; })[2] })),
        api.panneau('Comment ça marche', null, h('p', { class: 'texte-aide', text: 'Ta correction sert tout de suite. Quand le PC est libre, une règle est essayée sans puis avec, et gardée si elle améliore. Elle ne change jamais les droits, le budget ni les verrous.' }))
      ].filter(Boolean)
    });
  };
  JARVIS.widget({ id: 'appris', titre: 'Ce que j’ai appris', aide: 'Tes corrections, et les règles que j’en tire.', page: function (el, api) { J.pageAppris(el, api); } });
  Pont.ecouter('nuit', function (x) { if (!x) lire(); });
  document.addEventListener('DOMContentLoaded', lire);
})();
