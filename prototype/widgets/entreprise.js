/* =====================================================================
   WIDGET « Entreprise » (V4 bis) : la salle de contrôle des agents
   ---------------------------------------------------------------------
   Carte de l'accueil : combien d'agents travaillent (une rangée de points :
   orange = au travail, bleu = au repos, jaune = attend ton tap).
   Scène, en zones :
     1. le lecteur du scénario (Lecture, Pause, Rejouer, ×1 ×4 ×16, barre de progression) ;
     2. l'organigramme vivant (Toi → Orchestrateur → services avec chefs → agents), qui reprend
        les services et les agents de l'Équipe (widgets/equipe.js) ;
     3. le choix du scénario (une carte chacun, badge décidé / proposé / à vérifier, « Lancer ») ;
     4. le tableau des tâches (À faire, En cours, À valider, Fait), le panneau du scénario, le bilan
        et le journal du scénario.
   Tout passe par le moteur js/scenarios.js, chargé à l'ouverture seulement.
   Simulation fictive : aucune IA ne tourne ici. Mode réel : « Arrivera avec l’application. »
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  var HONNETE = 'Simulation fictive : aucune IA ne tourne ici. C’est la façon dont les agents travailleront dans l’application.';
  /* Fichiers des scénarios (chargés à la demande, dans cet ordre) */
  var FICHIERS = ['js/scenarios.js', 'js/scenarios/agents.js', 'widgets/revisions-reviseur.js'];
  var COLONNES = [['afaire', 'À faire'], ['encours', 'En cours'], ['avalider', 'À valider'], ['fait', 'Fait']];
  var ETATS = { travail: 'au travail', repos: 'au repos', attente: 'attend ton tap', bloque: 'bloqué' };
  var promesse = null;
  var ui = { deplie: null, agent: null, fiche: null, confirmer: null };

  J.chargerScenarios = function () {
    if (promesse) return promesse;
    promesse = FICHIERS.reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (ok) {
          var s = document.createElement('script');
          s.src = src; s.async = false; s.onload = ok; s.onerror = function () { console.error('Fichier introuvable : ' + src); ok(); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve()).then(function () { return J.scenarios; });
    return promesse;
  };
  /* Le catalogue : connu avant le chargement des scénarios (commandes, saisie assistée).
     Un test vérifie qu'il correspond aux scénarios chargés. */
  var CATALOGUE = [
    { id: 'youtube', lettre: 'A', titre: 'Un lien YouTube arrive', commande: 'lien YouTube', mots: ['youtube', 'lien', 'video'] },
    { id: 'orchestrateur', lettre: 'B', titre: 'L’orchestrateur choisit', commande: 'l’orchestrateur', mots: ['orchestrat', 'forfait', 'choisit'] },
    { id: 'evaluateur', lettre: 'C', titre: 'L’Évaluateur et «\u00a0J’ai appris\u00a0»', commande: 'l’évaluateur', mots: ['evaluat', 'appris', 'lecon'] },
    { id: 'nuit', lettre: 'D', titre: 'La nuit et le Rêveur', commande: 'la nuit', mots: ['nuit', 'reve', 'dodo', 'sommeil de'] },
    { id: 'garde', lettre: 'E', titre: 'La garde d’écriture', commande: 'la garde d’écriture', mots: ['garde', 'ecriture', 'verrou'] },
    { id: 'controles', lettre: 'F', titre: 'Les contrôles directs', commande: 'tes contrôles', mots: ['controle', 'stop', 'relier'] },
    { id: 'developpeur', lettre: 'G', titre: 'Le Développeur construit', commande: 'un widget', mots: ['widget', 'developpeur', 'abonnement'] },
    { id: 'regions', lettre: 'H', titre: 'Les régions du cerveau', commande: 'les régions', mots: ['region', 'cerveau', 'thalamus'] },
    { id: 'digestion', lettre: 'I', titre: 'La digestion du contexte', commande: 'la digestion', mots: ['digestion', 'contexte', 'conversations'] },
    { id: 'business', lettre: 'J', titre: 'Le service Business', commande: 'le business', mots: ['business', 'boutique', 'grok'] },
    { id: 'trading', lettre: 'K', titre: 'Le service Trading', commande: 'le trading', mots: ['trading', 'backtest', 'risque'] },
    { id: 'vie', lettre: 'L', titre: 'Journal de vie et Réflexion', commande: 'le journal de vie', mots: ['journal de vie', 'carnet', 'pensee', 'reflexion'] },
    { id: 'plume', lettre: 'X', titre: 'La Plume X', commande: 'la Plume X', mots: ['plume', 'post', ' x'] },
    { id: 'reviseur', lettre: 'R', titre: 'Le Réviseur en action', commande: 'le Réviseur', mots: ['revis', 'cours'] }
  ];
  J.catalogueScenarios = CATALOGUE;
  function trouver(texte) {
    var n = ' ' + J.api.normal(texte).replace(/[’']/g, ' ');
    return CATALOGUE.find(function (c) { return c.id === n.trim(); }) ||
      CATALOGUE.find(function (c) { return n.indexOf(J.api.normal(c.commande).replace(/[’']/g, ' ')) >= 0; }) ||
      CATALOGUE.find(function (c) { return c.mots.some(function (m) { return n.indexOf(m) >= 0; }); });
  }
  /* Lancer un scénario depuis le fil (commande « lance : … ») : ses étapes s'écrivent dans le fil, la sphère réagit */
  /* V4 bis (lot 6) : visite guidée, chargée au premier clic (widgets/visite.js) */
  J.lancerVisite = function () {
    if (!J.api.enDemo()) return 'Arrivera avec l’application. La visite se joue avec les données d’exemple.';
    J.chargerFichier('widgets/visite.js').then(function () { if (J.visite) J.visite.lancer(); });
    return 'Visite de la démo : 6 écrans, 90 secondes. Simulation fictive.';
  };
  J.lancerScenario = function (texte, o) {
    if (!J.api.enDemo()) return 'Arrivera avec l’application. Les scénarios se jouent avec les données d’exemple.';
    var c = trouver(texte);
    if (!c) return 'Scénario inconnu. Ouvre l’entreprise pour voir la liste.';
    J.chargerScenarios().then(function (S) { if (S && S.def(c.id)) S.lancer(c.id, { fil: !(o && o.scene) }); });
    return 'Je lance « ' + c.titre + ' ». Simulation fictive.';
  };

  function agentsEtats() { return J.scenarios ? J.scenarios.etatAgents() : {}; }
  function nbTravail() { var e = agentsEtats(); return Object.keys(e).filter(function (k) { return e[k] === 'travail'; }).length; }
  function tousAgents() { return J.equipeAgents ? J.equipeAgents() : []; }

  /* Mini de la carte : un point par agent, en 3 rangées (canvas, dessiné seulement si un état change) */
  function miniPoints(api) {
    var e = agentsEtats();
    return api.mini('agents', { agents: tousAgents().map(function (a) { return e[a.id] || 'repos'; }) }, { cle: 'carte-entreprise' });
  }

  J.widget({
    id: 'entreprise',
    titre: 'Entreprise',
    aide: 'Tes agents au travail, en simulation.',
    info: function (api) { return api.enDemo() ? 'simulation' : 'plus tard'; },
    carte: function (api) {
      if (!api.enDemo()) return { vide: { texte: 'Arrivera avec l’application.' } };
      var n = nbTravail(), r = J.scenarios && J.scenarios.etat();
      return { valeur: n, unite: n > 1 ? 'agents au travail' : 'agent au travail', attention: n > 0,
        ligne: (r && !r.fini ? r.def.titre + '. ' : '') + 'Simulation fictive. Arrivera avec l’application.', visuel: miniPoints(api) };
    },
    page: function (el, api) {
      var h = api.h;
      el.classList.add('v4bis', 'ent');
      if (!api.enDemo()) {
        api.page(el, { cote: [api.panneau('Entreprise', null, h('p', { class: 'texte-aide', text: 'Arrivera avec l’application. Les scénarios de démonstration se jouent avec les données d’exemple (Personnaliser).' }))] });
        return;
      }
      var zones = {
        lecteur: h('div', { class: 'ent-lecteur', id: 'ent-lecteur' }),
        org: h('div', { class: 'org-vivant', id: 'ent-org' }),
        liste: h('ul', { class: 'liste ent-liste', id: 'ent-liste' }),
        tableau: h('div', { class: 'ent-tableau', id: 'ent-tableau' }),
        special: h('div', { id: 'ent-special' }),
        journal: h('div', { class: 'ent-journal', id: 'ent-journal' })
      };
      el.appendChild(h('div', { class: 'briques' },
        h('section', { class: 'brique l2' }, zones.lecteur, zones.org),
        h('section', { class: 'brique' }, h('h2', { text: 'Les voir travailler' }), h('button', { class: 'btn plein ent-visite', type: 'button', id: 'ent-visite', text: 'Visite en 90 secondes', onclick: function () { J.lancerVisite(); } }), zones.liste),
        h('div', { class: 'l3 pile', id: 'ent-suite' }, h('section', { class: 'brique' }, h('h2', { text: 'Tâches' }), zones.tableau), zones.special, h('section', { class: 'brique' }, h('h2', { text: 'Journal' }), zones.journal)),
        h('p', { class: 'discret l3', text: HONNETE })));
      zones.liste.appendChild(h('li', { class: 'texte-aide', text: 'Chargement des scénarios.' }));
      var t0 = performance.now();
      J.chargerScenarios().then(function (S) {
        if (!S || !zones.lecteur.isConnected) return;
        var stop = S.sur(function () { if (zones.lecteur.isConnected) remplir(api, zones); });
        api.surQuitter(stop);
        remplir(api, zones);
        J.ouvertureEntreprise = performance.now() - t0; // mesure (tests)
      });
    }
  });

  /* ---------------- Remplissage des zones (à chaque changement du moteur) ---------------- */
  function remplir(api, z) {
    var S = J.scenarios, r = S.etat();
    var suite = document.getElementById('ent-suite'); if (suite) suite.hidden = !r;
    lecteur(api, z.lecteur, S, r);
    organigramme(api, z.org, S, r);
    liste(api, z.liste, S, r);
    tableau(api, z.tableau, r);
    special(api, z.special, r);
    journal(api, z.journal, r);
  }

  function lecteur(api, el, S, r) {
    var h = api.h;
    el.textContent = '';
    if (!r) { var n = nbTravail(); el.appendChild(h('p', { class: 'grand-titre', text: n ? api.pluriel(n, 'agent au travail', 'agents au travail') : 'Personne ne travaille' })); return; }
    var def = r.def, pos = S.position(), pct = Math.min(100, pos / def.duree * 100), n = def.etapes.length, k = Math.max(0, r.i - 1), e = def.etapes[k];
    el.appendChild(h('p', { class: 'grand-titre', text: def.titre }));
    var etape = r.fini ? 'Terminé : ' + n + ' étapes.' : r.attente ? 'En attente : ' + r.attente + ' est en pause.' : r.i ? 'Étape ' + r.i + ' / ' + n + ' : ' + S.agentInfo(e.agent).nom + ' ' + e.action + '.' : 'Départ.';
    el.appendChild(h('p', { class: 'ent-etape', id: 'ent-etape', 'aria-live': 'polite', text: etape }));
    var barre = h('div', { class: 'ent-barre', role: 'slider', tabindex: '0', 'aria-label': 'Progression du scénario', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct)), title: 'Cliquer pour aller à ce moment' });
    var plein = h('i'); plein.style.width = pct.toFixed(1) + '%';
    // La barre avance seule (transition CSS) jusqu'à la fin : aucune boucle de dessin
    if (r.lecture && !r.fini) requestAnimationFrame(function () { plein.style.transition = 'width ' + ((def.duree - pos) / r.vitesse / 1000).toFixed(2) + 's linear'; plein.style.width = '100%'; });
    barre.appendChild(plein);
    def.etapes.forEach(function (x) { var m = h('span', { class: 'ent-cran' }); m.style.left = (x.debut / def.duree * 100).toFixed(1) + '%'; barre.appendChild(m); });
    barre.addEventListener('click', function (ev) { var b = barre.getBoundingClientRect(); S.aller((ev.clientX - b.left) / b.width); });
    barre.addEventListener('keydown', function (ev) { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); S.aller(pos / def.duree + (ev.key === 'ArrowRight' ? 0.1 : -0.1)); } });
    el.appendChild(barre);
    var boutons = h('div', { class: 'ent-boutons' },
      h('button', { class: 'btn petit plein', type: 'button', id: 'ent-lecture', text: r.lecture && !r.fini ? 'Pause' : r.fini ? 'Rejouer' : 'Lecture', onclick: function () { if (r.lecture && !r.fini) S.pause(); else S.lecture(); } }),
      r.fini ? null : h('button', { class: 'btn petit', type: 'button', id: 'ent-rejouer', text: 'Rejouer', onclick: function () { S.rejouer(); } }),
      h('div', { class: 'choix', role: 'group', 'aria-label': 'Vitesse' }, S.VITESSES.map(function (v) {
        return h('button', { class: 'btn petit' + (r.vitesse === v ? ' actif' : ''), type: 'button', 'aria-pressed': String(r.vitesse === v), 'data-vitesse': v, text: '×' + v, onclick: function () { S.vitesse(v); } });
      })),
      r.fini ? null : h('button', { class: 'btn petit discret', type: 'button', text: 'Arrêter', onclick: function () { S.arreter(); } }));
    el.appendChild(boutons);
    if (r.fini && def.bilan) {
      el.appendChild(h('div', { class: 'ent-bilan', id: 'ent-bilan' },
        [['Ce qui s’est passé', def.bilan[0]], ['Ce qui t’est demandé', def.bilan[1]], ['Ce qui a été appris', def.bilan[2]]].map(function (b) {
          return h('p', {}, h('span', { class: 'etiquette', text: b[0] }), h('span', { text: b[1] }));
        })));
    }
  }

  function badge(api, statut) { return api.h('span', { class: 'ent-badge ' + api.normal(statut || '').replace(/[^a-z]/g, ''), text: statut || 'proposé' }); }

  /* Organigramme vivant : Toi → Orchestrateur, les services (chefs) en deux rangées, puis les agents du service déplié */
  function organigramme(api, el, S, r) {
    var h = api.h, etats = S.etatAgents(), services = J.equipeServices ? J.equipeServices() : [];
    var actif = r && r.actif, svcActif = actif && actif.service !== 'direction' ? actif.service : null;
    var deplie = ui.deplie || svcActif || (services[0] && services[0].id);
    if (r && r.lecture && !r.fini && svcActif && !ui.choisiMain) deplie = svcActif;
    el.textContent = '';
    function etatSvc(sv) {
      var e = sv.agents.map(function (a) { return etats[a[0]]; });
      if (etats['chef-' + sv.id] === 'travail' || e.indexOf('travail') >= 0) return 'travail';
      if (e.indexOf('attente') >= 0) return 'attente';
      if (e.indexOf('bloque') >= 0) return 'bloque';
      return 'repos';
    }
    var orch = etats.orchestrateur || 'repos';
    el.appendChild(h('div', { class: 'org-haut' },
      h('span', { class: 'org-noeud ' + (etats.toi || 'repos'), 'data-agent': 'toi', text: 'Toi' }), h('span', { class: 'org-fleche', 'aria-hidden': 'true' }),
      h('span', { class: 'org-noeud ' + orch, 'data-agent': 'orchestrateur', text: 'Orchestrateur' })));
    el.appendChild(h('div', { class: 'org-services', role: 'group', 'aria-label': 'Services' }, services.map(function (sv) {
      var st = etatSvc(sv), ctrl = S.controles()['service:' + sv.id];
      return h('button', { class: 'org-service ' + st + (sv.id === deplie ? ' deplie' : '') + (ctrl ? ' controle' : ''), type: 'button', 'data-service': sv.id, 'aria-expanded': String(sv.id === deplie),
        title: 'Chef ' + sv.nom, onclick: function () { ui.deplie = sv.id; ui.choisiMain = true; ui.agent = null; remplir(api, zonesDe(el)); } },
        h('span', { text: sv.nom }), null);
    })));
    var sv = services.find(function (x) { return x.id === deplie; });
    if (sv) {
      var chefSt = etats['chef-' + sv.id] || 'repos';
      el.appendChild(h('div', { class: 'org-agents' },
        h('button', { class: 'org-agent chef ' + chefSt, type: 'button', 'data-agent': 'chef-' + sv.id, onclick: function () { ui.agent = 'chef-' + sv.id; remplir(api, zonesDe(el)); } }, h('i'), h('span', { text: 'Chef ' + sv.nom }), h('small', { text: ETATS[chefSt] })),
        sv.agents.map(function (a) {
          var st = etats[a[0]] || 'repos';
          return h('button', { class: 'org-agent ' + st + (ui.agent === a[0] ? ' choisi' : ''), type: 'button', 'data-agent': a[0], onclick: function () { ui.agent = a[0]; remplir(api, zonesDe(el)); } },
            h('i'), h('span', { text: a[1] }), h('small', { text: (S.controles()[a[0]] ? 'en ' + S.controles()[a[0]] + ', ' : '') + ETATS[st] }));
        })));
    }
    // Contrôles directs : l'agent choisi, son service, le retour arrière
    var choisi = ui.agent ? S.agentInfo(ui.agent) : null, c = S.controles();
    var ctrl = h('div', { class: 'org-controles' });
    if (choisi) {
      ctrl.appendChild(h('span', { class: 'org-ctrl-nom', text: choisi.nom + ' :' }));
      [['pause', 'Pause'], ['stop', 'Stop'], ['reprendre', 'Reprendre']].forEach(function (x) {
        ctrl.appendChild(h('button', { class: 'btn petit' + (c[choisi.id] === x[0] ? ' actif' : ''), type: 'button', 'data-controle': x[0], text: x[1], onclick: function () { S.controle(choisi.id, x[0]); } }));
      });
    }
    if (sv && r) ctrl.appendChild(h('button', { class: 'btn petit discret', type: 'button', id: 'ent-stop-service', text: c['service:' + sv.id] ? 'Reprendre le service' : 'Stop du service ' + sv.nom, onclick: function () { S.controle('service:' + sv.id, c['service:' + sv.id] ? 'reprendre' : 'stop'); } }));
    if (r) ctrl.appendChild(h('button', { class: 'btn petit discret', type: 'button', id: 'ent-annuler-lot', text: 'Annuler le dernier lot', onclick: function () { var t = S.annulerLot(); api.dire(t ? 'Retour arrière : « ' + t + ' » annulé.' : 'Rien à annuler.'); } }));
    el.appendChild(ctrl);
    if (r) el.appendChild(h('p', { class: 'texte-aide org-legende', text: 'Orange : au travail. Jaune : attend ton accord. Gris : arrêté.' }));
    // Trait fin orange : de l'agent au travail vers celui qui lui a donné l'ordre (posé une fois la mise en page faite)
    if (actif) requestAnimationFrame(function () { traits(el, actif); });
  }
  function zonesDe(el) {
    var $ = function (id) { return document.getElementById(id); };
    return { lecteur: $('ent-lecteur'), org: $('ent-org') || el, liste: $('ent-liste'), tableau: $('ent-tableau'), special: $('ent-special'), journal: $('ent-journal') };
  }
  function traits(el, actif) {
    if (!el.isConnected) return;
    var de = el.querySelector('[data-agent="' + actif.agent + '"]'), versSel = actif.ordre === 'toi' ? '[data-agent="toi"]' : actif.ordre === 'orchestrateur' ? '[data-agent="orchestrateur"]' : '[data-service="' + String(actif.ordre).replace('chef:', '') + '"]';
    if (actif.agent === 'orchestrateur') versSel = '[data-agent="toi"]';
    if (/^chef-/.test(actif.agent)) { de = el.querySelector('[data-service="' + actif.service + '"]'); versSel = '[data-agent="orchestrateur"]'; }
    var vers = el.querySelector(versSel);
    if (!de || !vers) return;
    var b = el.getBoundingClientRect(), a1 = de.getBoundingClientRect(), a2 = vers.getBoundingClientRect(), grille = el.querySelector('.org-services').getBoundingClientRect();
    // Le trait passe dans les espaces entre les cases (jamais sur un nom) : sous la grille des services,
    // puis dans la gouttière à droite de la case visée
    var x1 = a1.left + a1.width / 2 - b.left, y1 = a1.top - b.top, xg = a2.right + 4 - b.left, yc = a2.top + a2.height / 2 - b.top, d;
    if (/^chef-/.test(actif.agent) || actif.agent === 'orchestrateur') {
      // Chef (sa case de service) → Orchestrateur, ou Orchestrateur → Toi : au-dessus de la grille
      var xs = a1.right + 4 - b.left, ys = a1.top + a1.height / 2 - b.top, yh = grille.top - 6 - b.top, xv = a2.left + a2.width / 2 - b.left;
      d = actif.agent === 'orchestrateur' ? 'M' + (a1.left - b.left).toFixed(1) + ',' + (a1.bottom - b.top + 4).toFixed(1) + ' H' + xv.toFixed(1) + ' V' + (a2.bottom - b.top).toFixed(1)
        : 'M' + (a1.right - b.left).toFixed(1) + ',' + ys.toFixed(1) + ' H' + xs.toFixed(1) + ' V' + yh.toFixed(1) + ' H' + xv.toFixed(1) + ' V' + (a2.bottom - b.top).toFixed(1);
    } else if (vers.hasAttribute('data-service')) {
      var ybas = grille.bottom + 6 - b.top;
      d = 'M' + x1.toFixed(1) + ',' + y1.toFixed(1) + ' V' + ybas.toFixed(1) + ' H' + xg.toFixed(1) + ' V' + yc.toFixed(1) + ' H' + (a2.right - b.left).toFixed(1);
    } else {
      d = 'M' + x1.toFixed(1) + ',' + y1.toFixed(1) + ' V' + (grille.top - 6 - b.top).toFixed(1) + ' H' + (a2.left + a2.width / 2 - b.left).toFixed(1) + ' V' + (a2.bottom - b.top).toFixed(1);
    }
    var svg = el.querySelector('svg.org-traits');
    if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'org-traits'); svg.setAttribute('aria-hidden', 'true'); el.appendChild(svg); }
    svg.setAttribute('viewBox', '0 0 ' + b.width.toFixed(1) + ' ' + b.height.toFixed(1)); // juste aussi quand la page est agrandie
    svg.innerHTML = '<path d="' + d + '" fill="none" stroke="#FF8A3D" stroke-width="1.2" stroke-opacity=".85"/>';
  }

  function liste(api, el, S, r) {
    var h = api.h;
    el.textContent = '';
    S.liste().forEach(function (def) {
      var enCours = r && r.id === def.id && !r.fini;
      var bouton;
      if (ui.confirmer === def.id) {
        bouton = h('span', { class: 'ent-confirmer' }, h('span', { class: 'texte-aide', text: 'Arrêter celui en cours ?' }),
          h('button', { class: 'btn petit plein', type: 'button', text: 'Oui, lancer', onclick: function () { ui.confirmer = null; ui.choisiMain = false; ui.deplie = null; S.lancer(def.id); } }),
          h('button', { class: 'btn petit discret', type: 'button', text: 'Non', onclick: function () { ui.confirmer = null; remplir(api, zonesDe(el)); } }));
      } else {
        bouton = h('button', { class: 'btn petit' + (enCours ? ' actif' : ''), type: 'button', 'data-lancer': def.id, text: enCours ? 'En cours' : 'Lancer', disabled: enCours, onclick: function () {
          if (r && !r.fini && r.id !== def.id) { ui.confirmer = def.id; remplir(api, zonesDe(el)); return; }
          ui.choisiMain = false; ui.deplie = null; ui.fiche = null; S.lancer(def.id);
        } });
      }
      el.appendChild(h('li', { 'data-scenario': def.id, class: enCours ? 'en-cours' : '', title: def.resume }, h('span', { class: 'lt' }, h('b', { text: def.titre }), def.statut === 'décidé' ? null : h('span', { class: 'texte-aide', text: def.statut })), bouton));
    });
  }

  function tableau(api, el, r) {
    var h = api.h, taches = r ? r.taches : [];
    el.textContent = '';
    var grille = h('div', { class: 'ent-colonnes' }, COLONNES.map(function (c) {
      var l = taches.filter(function (t) { return (t.col || 'afaire') === c[0]; });
      return h('div', { class: 'ent-colonne', 'data-colonne': c[0] }, h('div', { class: 'etiquette', text: c[1] + ', ' + l.length }),
        l.map(function (t) {
          return h('button', { class: 'ent-fiche' + (ui.fiche === t.id ? ' choisie' : '') + (t.arretee ? ' arretee' : ''), type: 'button', 'data-tache': t.id, onclick: function () { ui.fiche = ui.fiche === t.id ? null : t.id; tableau(api, el, J.scenarios.etat()); } },
            h('b', { text: t.titre || 'Tâche' }), h('span', { text: t.agent + ', ' + t.service }), h('span', { class: 'ent-fiche-modele', text: (t.modele || 'local') + (t.part ? ', ' + t.part : '') + (t.arretee ? ' · arrêtée' : '') }));
        }));
    }));
    el.appendChild(grille);
    if (!taches.length) el.appendChild(h('p', { class: 'texte-aide', text: 'Aucune tâche : lance un scénario.' }));
    var t = taches.find(function (x) { return x.id === ui.fiche; });
    if (t) {
      var f = t.fiche || {};
      el.appendChild(h('div', { class: 'ent-detail', id: 'ent-detail' },
        h('div', { class: 'etiquette', text: 'Fiche de tâche de l’Orchestrateur' }),
        h('dl', {}, [['Demandée par', t.par], ['Agent', t.agent], ['Service', t.service], ['Modèle', t.modele || 'local'], ['Contexte', t.contexte || 'petit'], ['Part du forfait', t.part || '0 %'],
          ['Quoi', f.quoi], ['Pourquoi', f.pourquoi], ['Où', f.ou], ['Comment', f.comment], ['Fin', f.fin], ['Après', f.apres]].filter(function (x) { return x[1]; }).map(function (x) { return [h('dt', { text: x[0] }), h('dd', { text: x[1] })]; }))));
    }
  }

  function special(api, el, r) {
    el.textContent = '';
    if (!r || !r.def.panneau) return;
    var p;
    try { p = r.def.panneau(api, r, J.scenarios); } catch (e) { console.error(e); }
    if (p) el.appendChild(p);
  }

  function journal(api, el, r) {
    var h = api.h;
    el.textContent = '';
    if (!r || !r.lignes.length) { el.appendChild(h('p', { class: 'texte-aide', text: 'Le journal du scénario s’écrit ici, ligne par ligne.' })); return; }
    r.lignes.forEach(function (l) {
      el.appendChild(h('div', { class: 'ent-ligne' }, h('span', { class: 'jh', text: l.h }), h('span', {}, h('b', { class: 'ent-agent', text: l.agent }), ' ', l.action, l.detail ? h('span', { class: 'ent-detail-ligne', text: ', ' + l.detail }) : null)));
    });
    el.scrollTop = el.scrollHeight;
  }

  J.entrepriseBadge = badge;
  J.HONNETE = HONNETE;
})();
