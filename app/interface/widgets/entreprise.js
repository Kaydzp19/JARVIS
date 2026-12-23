/* =====================================================================
   WIDGET « Entreprise » : la salle de contrôle des agents.
   Tout est réel : qui travaille maintenant, les fiches de tâche, la part de forfait.
   Un agent n'apparaît ici que s'il sait vraiment travailler.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, etat = null, modeles = [];
  var ui = { service: null, agent: null, tache: null, ordre: '', envoi: false, fiche: null, embaucher: null };
  var COLONNES = [['afaire', 'À faire', ['demandee', 'a_faire']], ['encours', 'En cours', ['en_cours']], ['avalider', 'À valider', ['a_valider']], ['fait', 'Fait', ['faite', 'ratee', 'arretee']]];
  var ETATS = { demandee: 'attend ton accord', a_faire: 'attend son tour', en_cours: 'en cours', a_valider: 'à regarder', faite: 'faite', ratee: 'ratée', arretee: 'arrêtée' };
  var OUTILS = { notes: 'Lire les notes utiles', chercher_fichier: 'Chercher un fichier', lire_fichier: 'Lire un fichier', creer_dossier: 'Créer un dossier', creer_fichier: 'Créer un fichier', copier: 'Copier', deplacer: 'Déplacer', renommer: 'Renommer', ouvrir_fichier: 'Ouvrir un fichier', ouvrir_application: 'Ouvrir une application', ouvrir_site: 'Ouvrir un site' };
  var REGLAGES = [['auto', 'Auto'], ['demander', 'Demander'], ['jamais', 'Jamais']];

  function voir() { if (J.vue() === 'w-entreprise' || J.vue() === 'accueil') J.rafraichir(); }
  function lire() { return Pont.appeler('entreprise').then(function (x) { etat = x; if (x.taches.length) J.api.ajouterWidget('entreprise', true); voir(); }, function () {}); }
  function rate(e) { J.dire(String(e), 12000); return lire(); }
  function geste(g) { return Pont.appeler('entreprise_geste', { geste: g }).then(function (m) { if (m) J.dire(m, 6000); return lire(); }, rate); }
  J.entreprise = { lire: lire, geste: geste, etat: function () { return etat; } };
  function actif(n) { return etat.actifs[n]; }
  function duree(s) { return s < 60 ? s + ' s' : Math.round(s / 60) + ' min'; }

  /* Un ordre donné dans la conversation : « Secrétaire, crée… », « équipe : … » */
  J.ordreEquipe = function (texte) {
    if (!etat) return null;
    var n = J.api.normal(texte), noms = etat.agents.map(function (a) { return J.api.normal(a.nom); }).concat(['orchestrateur']), equipe = texte.match(/^\s*[ée]quipe\s*[,:]\s*([\s\S]+)$/i);
    var trouve = noms.some(function (x) { return new RegExp('^\\s*' + x + '\\s*[,:]').test(n) || new RegExp("^\\s*(demande|dis) (a la |au |a l['’]|a )" + x + "\\s*(de |d['’]|que |[,:])").test(n); });
    if (!equipe && !trouve) return null;
    return Pont.appeler('entreprise_ordre', { texte: equipe ? equipe[1] : texte }).then(function (l) {
      lire(); suivis.push(l.map(function (t) { return t.id; }));
      var attend = l.some(function (t) { return t.etat === 'demandee'; });
      return l.map(function (t) { return t.agent + ' : ' + t.quoi; }).join('\n') + (attend ? '\nOuvre « Entreprise » pour dire oui.' : '');
    });
  };
  var suivis = [];
  function suivre() {
    suivis = suivis.filter(function (ids) {
      var l = etat.taches.filter(function (t) { return ids.indexOf(t.id) >= 0; });
      if (l.some(function (t) { return ['demandee', 'a_faire', 'en_cours'].indexOf(t.etat) >= 0; })) return true;
      l.reverse().forEach(function (t) { J.api.d.conversation.push({ qui: 'jarvis', t: Date.now(), texte: t.agent + ' · ' + ETATS[t.etat] + '\n' + t.resultat, commande: true, prive: true, ia: t.modele ? t.modele + ' · ' + duree(Math.round(t.ms / 1000)) : '' }); });
      J.rafraichir();
      return false;
    });
  }
  Pont.ecouter('entreprise', function () { lire().then(function () { if (suivis.length && etat) suivre(); }); });
  // Le travail de la nuit et des autres pages se voit aussi : relu seulement quand la page est regardée.
  setInterval(function () { if (!document.hidden && J.vue() === 'w-entreprise' && !ui.fiche) lire(); }, 5000);
  document.addEventListener('DOMContentLoaded', lire);

  JARVIS.widget({
    id: 'entreprise', titre: 'Entreprise', aide: 'Tes agents au travail.',
    info: function (api) { var n = etat ? Object.keys(etat.actifs).length : 0; return n ? api.pluriel(n, 'au travail', 'au travail') : ''; },
    carte: function (api) {
      if (!etat) return { vide: { texte: 'Lecture en cours.' } };
      var n = Object.keys(etat.actifs), v = etat.taches.filter(function (t) { return t.etat === 'a_valider' || t.etat === 'demandee'; }).length + etat.embauches.length;
      return { valeur: n.length, unite: n.length > 1 ? 'agents au travail' : 'agent au travail', attention: v > 0, ligne: v ? api.pluriel(v, 'chose t’attend', 'choses t’attendent') : n.length ? n.join(', ') : 'Tout le monde est libre',
        visuel: api.mini('agents', { agents: etat.agents.map(function (a) { return actif(a.nom) ? 'travail' : a.pause || a.reglage === 'jamais' ? 'bloque' : 'repos'; }) }, { cle: 'carte-entreprise' }) };
    },
    page: function (el, api) {
      var h = api.h;
      if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      function b(t, f, c) { return h('button', { class: 'btn petit ' + (c || ''), type: 'button', text: t, onclick: f }); }

      /* 1. Donner un ordre */
      var champ = h('textarea', { rows: '2', id: 'ent-ordre', 'aria-label': 'Ton ordre', placeholder: 'Ton ordre. Ou un agent par son nom : « Secrétaire, crée un dossier Voyage ».', oninput: function () { ui.ordre = champ.value; } });
      champ.value = ui.ordre;
      function envoyer() {
        if (!ui.ordre.trim() || ui.envoi) return;
        ui.envoi = true; J.rafraichir();
        Pont.appeler('entreprise_ordre', { texte: ui.ordre }).then(function (l) { ui.ordre = ''; ui.tache = l.length ? l[0].id : null; }, rate).then(function () { ui.envoi = false; return lire(); });
      }
      var ordre = api.panneau('Donner un ordre', null, champ, h('div', { class: 'choix', style: 'margin-top:10px' }, h('button', { class: 'btn plein', type: 'button', id: 'ent-envoyer', disabled: ui.envoi, text: ui.envoi ? 'L’Orchestrateur répartit…' : 'Envoyer', onclick: envoyer })));

      /* 2. L'organigramme */
      var services = [], par = {};
      etat.agents.forEach(function (a) { if (!par[a.service]) { par[a.service] = []; services.push(a.service); } par[a.service].push(a); });
      function classe(a) { return actif(a.nom) ? 'travail' : etat.taches.some(function (t) { return t.agent === a.nom && (t.etat === 'demandee' || t.etat === 'a_valider'); }) ? 'attente' : a.pause || a.reglage === 'jamais' ? 'bloque' : 'repos'; }
      function dit(a) { var x = actif(a.nom); return x ? 'au travail, ' + duree(x.secondes) : a.pause ? 'en pause' : a.reglage === 'jamais' ? 'coupé' : classe(a) === 'attente' ? 'attend ton clic' : 'libre'; }
      function classeService(s) { var l = par[s].map(classe); return ['travail', 'attente'].find(function (x) { return l.indexOf(x) >= 0; }) || (l.every(function (x) { return x === 'bloque'; }) ? 'bloque' : 'repos'); }
      if (!ui.service || !par[ui.service]) ui.service = services.find(function (s) { return classeService(s) === 'travail'; }) || services[0];
      var org = api.panneau('L’équipe', 'clique un service', h('div', { class: 'org-vivant', id: 'ent-org' },
        h('div', { class: 'org-haut' }, h('span', { class: 'org-noeud', text: 'Toi' }), h('span', { class: 'org-fleche', 'aria-hidden': 'true' }), h('span', { class: 'org-noeud ' + (actif('Orchestrateur') || ui.envoi ? 'travail' : ''), text: 'Orchestrateur' })),
        h('div', { class: 'org-services', role: 'group', 'aria-label': 'Services' }, services.map(function (s) {
          return h('button', { class: 'org-service ' + classeService(s) + (s === ui.service ? ' deplie' : ''), type: 'button', 'data-service': s, 'aria-expanded': String(s === ui.service), onclick: function () { ui.service = s; J.rafraichir(); } }, h('span', { text: s }));
        })),
        h('div', { class: 'org-agents' }, par[ui.service].map(function (a) {
          return h('button', { class: 'org-agent ' + classe(a) + (ui.agent === a.nom ? ' choisi' : ''), type: 'button', 'data-agent': a.nom, onclick: function () { ui.agent = ui.agent === a.nom ? null : a.nom; ui.fiche = null; J.rafraichir(); } }, h('i'), h('span', { text: a.nom }), h('small', { text: dit(a) }));
        })),
        h('p', { class: 'texte-aide org-legende', text: 'Orange : au travail. Jaune : attend ton clic. Gris : en pause ou coupé.' })));

      /* 3. À droite : la fiche de l'agent choisi, sinon les parts et l'embauche */
      var cote = etat.embauches.map(function (e) {
        return api.panneau('Embauche proposée', e.service, h('p', { class: 'phrase', text: e.nom }), h('p', { text: e.role }), e.raison ? h('p', { class: 'texte-aide', text: e.raison }) : null,
          h('div', { class: 'choix' }, b('Embaucher', function () { geste({ quoi: 'embauche', id: e.id, oui: true }); }, 'plein'), b('Non', function () { geste({ quoi: 'embauche', id: e.id, oui: false }); }, 'discret')));
      });
      var a = etat.agents.find(function (x) { return x.nom === ui.agent; });
      cote.push(a ? fiche(a) : parts(), a ? null : embaucher());

      function fiche(a) {
        var f = ui.fiche || a, ia = a.moteur === 'ia', m = etat.mesures[a.nom];
        function change(x) { ui.fiche = Object.assign({}, f, x); J.rafraichir(); }
        var role = h('textarea', { rows: '3', id: 'agent-role', 'aria-label': 'Son rôle', oninput: function () { f = ui.fiche = Object.assign({}, ui.fiche || a, { role: role.value }); var s = document.getElementById('agent-garder'); if (s) s.disabled = false; } });
        role.value = f.role;
        function choix(cle, l) { return h('select', { onchange: function () { var x = {}; x[cle] = this.value; change(x); } }, l.map(function (o) { return h('option', { value: o[0], text: o[1], selected: f[cle] === o[0] }); })); }
        return api.panneau(a.nom, a.service,
          h('div', { class: 'segment', role: 'group', 'aria-label': 'Ses droits' }, REGLAGES.map(function (r) { return h('button', { type: 'button', class: f.reglage === r[0] ? 'actif' : '', 'aria-pressed': String(f.reglage === r[0]), 'data-reglage': r[0], text: r[1], onclick: function () { change({ reglage: r[0] }); } }); })),
          h('p', { class: 'texte-aide', text: { auto: 'Il commence dès qu’il reçoit une tâche.', demander: 'Il attend ton clic avant chaque tâche.', jamais: 'Il ne reçoit aucune tâche.' }[f.reglage] + ' Les 4 verrous restent dans tous les cas.' }),
          api.champ('Fiche de poste', role),
          ia ? h('div', {}, h('div', { class: 'etiquette', text: 'Outils' }), h('div', { class: 'deux-colonnes' }, etat.outils.map(function (o) {
            var on = f.outils.indexOf(o) >= 0;
            return h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', checked: on, onchange: function () { change({ outils: on ? f.outils.filter(function (x) { return x !== o; }) : f.outils.concat([o]) }); } }), OUTILS[o] || o);
          })), h('div', { class: 'formulaire' }, api.champ('IA du PC', choix('modele', [['', 'La même que JARVIS']].concat(modeles.map(function (m) { return [m, m]; })))))) : h('p', { class: 'texte-aide', text: 'Une partie de JARVIS : ses outils sont fixés par son code.' }),
          ia || a.nom === 'Développeur' ? h('div', {}, h('div', { class: 'formulaire' }, api.champ('IA en ligne', choix('modele_web', [['', a.nom === 'Développeur' ? 'Celle de tes réglages' : 'Aucune'], ['haiku', 'Claude Haiku'], ['sonnet', 'Claude Sonnet'], ['opus', 'Claude Opus']]))), h('p', { class: 'texte-aide', text: 'Seulement sans rien de privé, et dans la part de forfait de JARVIS.' })) : null,
          m ? h('p', { class: 'texte-aide', text: 'Cette semaine : ' + api.pluriel(m.appels, 'appel', 'appels') + ' à l’IA, ' + duree(Math.round(m.ms / 1000)) + ' de travail.' }) : null,
          h('div', { class: 'choix' }, h('button', { class: 'btn petit plein', type: 'button', id: 'agent-garder', disabled: !ui.fiche, text: 'Garder', onclick: function () { var x = ui.fiche; ui.fiche = null; geste({ quoi: 'regler', agent: x }); } }),
            b(a.pause ? 'Reprendre' : 'Mettre en pause', function () { ui.fiche = null; geste({ quoi: 'regler', agent: Object.assign({}, a, { pause: !a.pause }) }); }),
            etat.revenir.indexOf(a.nom) >= 0 ? b('Fiche d’avant', function () { ui.fiche = null; geste({ quoi: 'revenir', nom: a.nom }); }, 'discret') : null,
            a.embauche ? api.boutonConfirme('Renvoyer', 'Oui, renvoyer', function () { ui.agent = null; geste({ quoi: 'renvoyer', nom: a.nom }); }) : null,
            b('Fermer', function () { ui.agent = null; ui.fiche = null; J.rafraichir(); }, 'discret')));
      }
      function parts() {
        var l = services.map(function (s) { return [s, etat.services[s] || { appels: 0, ms: 0, forfait: 0 }]; }).filter(function (x) { return x[1].appels; }), total = l.reduce(function (n, x) { return n + x[1].ms; }, 0);
        return api.panneau('Cette semaine', 'par service', l.length ? api.jauges(l.map(function (x) { return [x[0], 100 * x[1].ms / Math.max(1, total), duree(Math.round(x[1].ms / 1000)) + (x[1].forfait ? ' · forfait ' + api.nombre(x[1].forfait, 1) + ' %' : '')]; })) : h('p', { class: 'texte-aide', text: 'Pas encore de travail cette semaine.' }));
      }
      function embaucher() {
        var x = ui.embaucher;
        if (!x) return api.panneau('Embaucher', null, h('p', { class: 'texte-aide', text: 'Un agent de plus, avec un métier à lui. L’Orchestrateur peut aussi t’en proposer.' }), b('Créer un agent', function () { ui.embaucher = { nom: '', service: '', role: '' }; J.rafraichir(); }));
        function c(cle, nom, aide) { var i = h('input', { type: 'text', id: 'emb-' + cle, placeholder: aide, oninput: function () { x[cle] = i.value; } }); i.value = x[cle]; return api.champ(nom, i, 'large'); }
        return api.panneau('Embaucher', null, h('div', { class: 'formulaire' }, c('nom', 'Nom', 'Jardinier'), c('service', 'Service', 'Vie'), c('role', 'Son métier, en une phrase', 'Dit quand arroser les plantes.')),
          h('div', { class: 'choix', style: 'margin-top:12px' }, b('Embaucher', function () { geste({ quoi: 'creer', nom: x.nom, service: x.service, role: x.role }).then(function () { if (etat.agents.some(function (a) { return a.nom === x.nom.trim(); })) { ui.embaucher = null; ui.service = x.service.trim(); ui.agent = x.nom.trim(); J.rafraichir(); } }); }, 'plein'), b('Annuler', function () { ui.embaucher = null; J.rafraichir(); }, 'discret')));
      }

      /* 4. Le tableau des tâches */
      var t = etat.taches.find(function (x) { return x.id === ui.tache; });
      var tableau = api.panneau('Les tâches', 'clique une fiche', h('div', { class: 'ent-colonnes' }, COLONNES.map(function (c) {
        var l = etat.taches.filter(function (x) { return c[2].indexOf(x.etat) >= 0; });
        return h('div', { class: 'ent-colonne', 'data-colonne': c[0] }, h('div', { class: 'etiquette', text: c[1] + ' · ' + l.length }), l.slice(0, 8).map(function (x) {
          return h('button', { class: 'ent-fiche' + (ui.tache === x.id ? ' choisie' : '') + (x.etat === 'arretee' || x.etat === 'ratee' ? ' arretee' : ''), type: 'button', 'data-tache': x.id, onclick: function () { ui.tache = ui.tache === x.id ? null : x.id; J.rafraichir(); } },
            h('b', { text: api.couper(x.quoi, 70) }), h('span', { text: x.agent + ' · ' + ETATS[x.etat] }));
        }));
      })), etat.taches.length ? null : h('p', { class: 'texte-aide', text: 'Aucune tâche pour l’instant.' }), t ? detail(t) : null);
      function detail(t) {
        var annulables = t.gestes.some(function (g) { return g[1] != null; }), suite = etat.taches.find(function (x) { return x.id === t.attend; });
        return h('div', { class: 'ent-detail', id: 'ent-detail' },
          h('dl', {}, [['Quoi', t.quoi], ['Pourquoi', t.pourquoi], ['Où', t.ou], ['Comment', t.comment], ['Fini quand', t.fin], ['Après', t.apres], ['Agent', t.agent], ['Donnée par', t.par], ['Attend', suite ? suite.agent + ' : ' + api.couper(suite.quoi, 60) : ''], ['IA', t.modele ? t.modele + ', ' + duree(Math.round(t.ms / 1000)) : '']].filter(function (x) { return x[1]; }).map(function (x) { return [h('dt', { text: x[0] }), h('dd', { text: x[1] })]; })),
          t.gestes.length ? h('ul', { class: 'liste' }, t.gestes.map(function (g) { return h('li', {}, h('span', { class: 'lt', text: g[0] })); })) : null,
          t.resultat ? h('p', { class: 'enonce', id: 'ent-resultat', style: 'margin-top:12px', text: t.resultat }) : null,
          h('div', { class: 'choix' },
            t.etat === 'demandee' ? b('Lancer', function () { geste({ quoi: 'lancer', id: t.id }); }, 'plein') : null,
            ['demandee', 'a_faire', 'en_cours'].indexOf(t.etat) >= 0 ? b(t.etat === 'demandee' ? 'Non' : 'Arrêter', function () { geste({ quoi: 'arreter', id: t.id }); }, 'discret') : null,
            t.agent === 'Développeur' && t.etat === 'a_valider' ? b('Voir le travail', function () { api.ouvrir('developpeur'); }, 'plein') : null,
            t.etat === 'a_valider' && t.agent !== 'Développeur' ? [b('C’est bon', function () { geste({ quoi: 'valider', id: t.id, bon: true }); }, 'plein'), b('Refuser', function () { geste({ quoi: 'valider', id: t.id, bon: false }); }, 'discret')] : null,
            annulables ? b('Défaire', function () { geste({ quoi: 'annuler', id: t.id }); }) : null,
            ['faite', 'ratee', 'arretee'].indexOf(t.etat) >= 0 ? b('Refaire', function () { geste({ quoi: 'lancer', id: t.id }); }, 'discret') : null,
            t.resultat ? b('Copier', function () { navigator.clipboard.writeText(t.resultat).then(function () { J.dire('Copié.'); }, function () {}); }, 'discret') : null));
      }
      api.page(el, { scene: h('div', { class: 'pile' }, ordre, org), cote: cote.filter(Boolean), bas: [tableau] });
      if (!modeles.length) Pont.appeler('ia').then(function (x) { modeles = x.modeles.map(function (m) { return m.nom; }); if (ui.agent) voir(); }, function () {});
    }
  });
})();
