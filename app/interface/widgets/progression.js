/* =====================================================================
   PROGRESSION : ce que chaque agent sait faire, et ce qui le fait progresser
   ---------------------------------------------------------------------
   L'Entraîneur prépare des exercices vérifiés ; l'atelier entraîne le modèle sur la carte graphique ;
   un examen gardé secret décide si la nouvelle version sert. Tout se fait seul quand le PC est libre.
   Un projet étanche montre sa progression chez lui : J.pageProgression(el, api, 'Nom du projet').
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etats = {}, courant = null, choisi = {}, aRevenir = null, tous = {}, reponses = {}, attend = '', dit = {};
  var lu = {}, textes = {};
  function relire(ou) {
    lu[ou] = Date.now();
    return Pont.appeler('progression', { espace: ou }).then(function (x) { var t = JSON.stringify(x); if (t !== textes[ou] || !etats[ou] || etats[ou].erreur) { textes[ou] = t; etats[ou] = x; } J.redessinerDoux(); return x; }, function (p) { etats[ou] = etats[ou] || { erreur: String(p) }; J.redessinerDoux(); });
  }
  function agir(cle, nom, args, ou, ok) {
    if (attend) return Promise.resolve(); attend = cle; delete dit[cle]; J.rafraichir();
    return Pont.appeler(nom, args || {}).then(function (r) { attend = ''; if (ok || typeof r === 'string') dit[cle] = [true, ok || r]; return relire(ou).then(function () { return r; }); }, function (p) { attend = ''; dit[cle] = [false, String(p)]; return relire(ou); });
  }
  function message(cle) { var m = dit[cle]; return m ? J.api.h('p', { class: m[0] ? 'message-ok' : 'message-attention', role: 'status', text: m[1] }) : null; }
  function b(cle, t, fn, plein, off) { return J.api.h('button', { class: 'btn petit' + (plein ? ' plein' : ' discret'), type: 'button', 'data-prog': cle, disabled: off || !!attend || null, text: attend === cle ? 'En cours…' : t, onclick: fn }); }
  function go(o) { return J.api.nombre(o / 1e9, o < 1e10 ? 1 : 0) + ' Go'; }
  function pc(x) { return Math.round(x * 100); }

  /* ---------------- Un agent ---------------- */
  function agent(a, x, api, ou) {
    var h = api.h, p = a.pret, r = x.reglages, ouvert = choisi[ou + a.nom], score = a.examen ? pc(a.examen.apres.bons / Math.max(1, a.examen.apres.total)) : null;
    var points = a.versions.slice().reverse().filter(function (v) { return v.etat !== 'rejetee'; }).map(function (v) { return { nom: 'v' + v.n, v: pc(v.apres.bons / Math.max(1, v.apres.total)) }; });
    // Pas encore de version : la courbe montre les exercices.
    var parLots = points.length < 2; if (parLots) points = a.lots.slice(-30).map(function (l) { return { nom: api.jourCourt(l.t.slice(0, 10)), v: pc(l.part) }; });
    var niveaux = Object.keys(a.paliers || {}).map(function (g) { return a.paliers[g].niveau; }), rang = ['essai', 'confirme', 'autonome'], n = niveaux.sort(function (y, z) { return rang.indexOf(z) - rang.indexOf(y); })[0];
    return h('section', { class: 'prog-agent', 'data-eleve': a.nom },
      h('div', { class: 'prog-tete' }, h('h3', { text: a.nom }), h('span', { class: 'texte-aide', text: [n ? 'Niveau : ' + J.niveaux[n][0] : '', a.active ? 'version ' + a.active : a.modele ? 'modèle d’origine' : ''].filter(Boolean).join(' · ') }),
        b('voir' + a.nom, ouvert ? 'Replier' : 'Voir', function () { choisi[ou + a.nom] = !ouvert; J.rafraichir(); })),
      h('div', { class: 'prog-chiffres' },
        chiffre(h, score == null ? '–' : score + ' %', score == null ? 'pas encore d’examen' : 'à l’examen'),
        chiffre(h, p.exemples + ' / ' + r.seuil, 'exemples vérifiés'), chiffre(h, p.examen + ' / ' + r.examen, 'cas d’examen')),
      h('p', { class: 'texte-aide', text: a.prochain }),
      ouvert ? h('div', { class: 'pile' },
        points.length > 1 ? h('div', {}, h('p', { class: 'texte-aide', text: parLots ? 'Exercices réussis du premier coup, en %' : 'Score à l’examen, version après version, en %' }), J.graphe('courbe', { points: points, min: 0, max: 100, unite: '%' }, 150)) : null,
        h('p', { class: 'texte-aide', text: api.pluriel(p.de_kayd, 'exemple vient de toi', 'exemples viennent de toi') + ', ' + api.pluriel(p.exercices, 'exercice vérifié', 'exercices vérifiés') + ', ' + api.pluriel(a.exercices.ecarte, 'écarté', 'écartés') + '.' + (a.sans_exercice ? ' ' + a.sans_exercice : '') }),
        J.lignesNiveaux(a.paliers, api), a.versions.length ? versions(a, api, ou) : null) : null,
      a.modele ? h('div', { class: 'choix' }, b('go' + a.nom, 'Entraîner maintenant', function () { agir('go' + a.nom, 'entrainer_maintenant', { espace: ou, agent: a.nom }, ou, 'Lancé. Tu peux continuer à te servir de ton PC : je m’arrête si tu en as besoin.'); }, false, !x.atelier || !x.atelier.installe || !!x.atelier.travail),
        a.active ? (aRevenir === a.nom ? b('ret' + a.nom, 'Oui, revenir', function () { aRevenir = null; agir('ret' + a.nom, 'version_revenir', { espace: ou, agent: a.nom }, ou); }, true) : b('ret' + a.nom, 'Revenir à la version d’avant', function () { aRevenir = a.nom; J.rafraichir(); })) : null) : null,
      message('go' + a.nom), message('ret' + a.nom));
  }
  function chiffre(h, v, t) { return h('div', { class: 'prog-chiffre' }, h('b', { text: v }), h('span', { text: t })); }
  var ETATS = { active: 'sert en ce moment', gardee: 'gardée', rejetee: 'rejetée', partie: 'effacée' };
  function versions(a, api, ou) {
    var h = api.h;
    return h('div', {}, h('p', { class: 'texte-aide', text: 'Historique' }), h('ul', { class: 'liste' }, a.versions.map(function (v) {
      return h('li', { 'data-version': v.n }, h('span', { class: 'lt' }, h('b', { text: 'Version ' + v.n + ' : ' + ETATS[v.etat] }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.jourMoyen(v.t.slice(0, 10)) + ' · ' + v.raison + (v.souvenir_efface ? ' Elle a peut-être appris un souvenir que tu as effacé : le prochain entraînement repart sans lui.' : '') })),
        v.etat === 'gardee' ? b('choix' + a.nom + v.n, 'Remettre', function () { agir('choix' + a.nom + v.n, 'version_choisir', { espace: ou, agent: a.nom, n: v.n }, ou); }) : null);
    })));
  }

  /* ---------------- L'atelier d'entraînement ---------------- */
  function atelier(x, api, ou) {
    var h = api.h, t = x.atelier; if (!t) return null;
    var w = t.travail, place = h('p', { class: 'texte-aide', text: 'Place libre : ' + go(t.libre) + '.' + (t.voulue && t.libre < t.voulue ? ' Il en faut ' + go(t.voulue) + ' pour installer.' : '') }), prise = t.morceaux.reduce(function (s, m) { return s + (m.present ? 0 : m.octets); }, 0);
    return api.panneau('L’atelier d’entraînement', t.installe ? 'prêt' : 'à installer',
      w ? h('div', { class: 'prog-travail', id: 'prog-travail', role: 'status' }, h('b', { text: w.nom }), h('p', { class: 'texte-aide', text: w.detail || '' }), w.sur ? h('progress', { max: w.sur, value: w.fait, 'aria-label': w.nom }) : null, b('arreter', 'Arrêter', function () { agir('arreter', 'entrainement_arreter', {}, ou); })) : t.dernier ? h('p', { class: t.dernier.ok ? 'message-ok' : 'message-attention', id: 'prog-dernier', role: 'status', text: t.dernier.texte }) : null,
      !w && t.attente ? h('p', { class: 'texte-aide', id: 'prog-attente', text: t.attente }) : null,
      h('p', { class: 'texte-aide', text: t.carte ? 'Ta carte : ' + t.carte.nom + ', ' + go(t.carte.totale) + ' dont ' + go(t.carte.libre) + ' libres.' : t.sans_carte || 'Aucune carte NVIDIA vue.' }), t.carte && t.empeche ? h('p', { class: 'message-attention', id: 'prog-empeche', text: t.empeche }) : null,
      t.installe ? null : h('div', { class: 'pile' }, h('ul', { class: 'liste' }, t.morceaux.map(function (m) { return h('li', {}, h('span', { class: 'lt', text: m.nom }), h('b', { text: m.present ? 'là' : go(m.octets) })); })), place,
        b('installer', 'Installer l’atelier (' + go(prise) + ')', function () { agir('installer', 'atelier_installer', {}, ou); }, true, !!w || !!t.empeche || !t.carte && !!t.sans_carte || t.libre < (t.voulue || prise * 1.2)), message('installer')),
      t.installe ? h('div', { class: 'pile' }, t.poids.length ? h('ul', { class: 'liste', id: 'prog-poids' }, t.poids.map(function (p) {
        return h('li', { 'data-poids': p.modele }, h('span', { class: 'lt' }, h('b', { text: p.modele }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: p.present ? 'Ses poids d’origine sont là.' : p.pourquoi || 'Il faut ses poids d’origine : ' + go(p.octets) + '. ' + (p.avertissement || '') })),
          p.present || p.pourquoi ? null : b('poids' + p.modele, 'Télécharger', function () { agir('poids' + p.modele, 'atelier_poids', { modele: p.modele }, ou); }, false, !!w || t.libre < p.octets * 1.1), message('poids' + p.modele));
      })) : null, place, b('essai', 'Essai d’entraînement', function () { agir('essai', 'atelier_essai', {}, ou); }, false, !!w), h('p', { class: 'texte-aide', text: 'Quelques pas sur ta carte, puis tout est jeté : juste pour savoir si ça passe.' }), t.essai ? h('p', { class: t.essai.ok ? 'message-ok' : 'message-attention', id: 'prog-essai', text: t.essai.texte }) : null, message('essai'),
        b('effacer', 'Effacer l’atelier', function () { agir('effacer', 'atelier_effacer', {}, ou); }, false, !!w), message('effacer')) : null);
  }
  /* ---------------- À vérifier, réglages, semaines ---------------- */
  function doutes(x, api, ou) {
    var h = api.h, l = x.doutes, n = tous[ou] ? 100 : 3; if (!l.length) return null;
    return api.panneau('À vérifier', l.length + ', facultatif', h('p', { class: 'texte-aide', text: 'Sans toi, ces exercices sont écartés au bout de 7 jours.' }), h('ul', { class: 'liste' }, l.slice(0, n).map(function (d) {
      function t(bon, bonne) { return function () { agir('doute' + d.id, 'exercice_trancher', { espace: ou, id: d.id, bon: bon, bonne: bonne ? reponse.value : '' }, ou).then(function () { if (dit['doute' + d.id] && dit['doute' + d.id][0] === false) return; delete reponses[d.id]; }); }; }
      var reponse = h('textarea', { rows: '2', maxlength: '6000', 'aria-label': 'La bonne réponse', oninput: function () { reponses[d.id] = reponse.value; } }); reponse.value = reponses[d.id] || '';
      return h('li', { class: 'prog-doute', 'data-doute': d.id }, h('span', { class: 'lt' }, h('b', { text: d.demande }), d.contexte ? h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.couper(d.contexte, 300) }) : null, h('span', { style: 'display:block', text: 'Réponse : ' + d.reponse }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: d.agent + ' · ' + d.raison })),
        reponses[d.id] != null ? h('div', { class: 'corriger' }, reponse, h('div', { class: 'choix' }, b('doute' + d.id, 'Garder ma réponse', t(true, true), true))) : h('div', { class: 'choix' }, b('doute' + d.id, 'Juste', t(true)), b('faux' + d.id, 'Faux', t(false)), b('mienne' + d.id, 'Écrire la bonne', function () { reponses[d.id] = ''; J.rafraichir(); })), message('doute' + d.id));
    })), l.length > n ? b('tous', 'Voir les ' + l.length, function () { tous[ou] = true; J.rafraichir(); }) : null);
  }
  function reglages(x, api, ou) {
    var h = api.h, r = x.reglages;
    function envoyer(k, v) { var y = Object.assign({}, r); y[k] = v; return agir('regles', 'progression_regler', { reglages: y }, ou); }
    function nombre(k, t, min, max) { var c = h('input', { type: 'number', min: min, max: max, value: r[k], id: 'prog-' + k, disabled: !!attend || null, onchange: function () { envoyer(k, Math.max(min, Math.min(max, parseInt(c.value, 10) || min))); } }); return api.champ(t, c); }
    return api.panneau('Réglages', null, h('div', { class: 'choix' }, h('button', { class: 'btn' + (r.actif ? ' plein' : ''), type: 'button', role: 'switch', 'aria-checked': String(r.actif), id: 'prog-actif', disabled: !!attend || null, text: r.actif ? 'Entraînement permis' : 'Entraînement coupé', onclick: function () { envoyer('actif', !r.actif); } })),
      h('div', { class: 'formulaire' }, nombre('seuil', 'Exemples avant d’entraîner', 20, 20000), nombre('examen', 'Cas d’examen au moins', 5, 1000), nombre('web', 'Recherches par jour', 0, 200)),
      h('p', { class: 'texte-aide', text: x.web.permis ? 'L’Entraîneur lit des sites libres (Wikipédia, Vikidia, Wikiversité) avec des recherches générales écrites d’avance. Rien de toi ne part. Aujourd’hui : ' + x.web.faites + '.' : 'Ici, l’Entraîneur ne va jamais sur le web.' }), message('regles'));
  }
  function semaines(x, api) {
    var h = api.h; if (!x.semaines.length) return null;
    return api.panneau('Chaque semaine', null, x.semaines.slice(0, 8).map(function (s, i) { return h('details', { open: i === 0 || null }, h('summary', { text: 'Semaine du ' + api.jourMoyen(s.lundi) }), h('ul', { class: 'liste' }, s.lignes.map(function (l) { return h('li', {}, h('span', { class: 'lt', text: l })); }))); }));
  }

  J.pageProgression = function (el, api, ou) {
    var h = api.h, x = etats[ou = ou || '']; courant = ou;
    if (!x) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); relire(ou); return; }
    if (Date.now() - lu[ou] > 15000) relire(ou);   // la page se rouvre : ses chiffres sont relus
    if (x.erreur) { el.appendChild(h('p', { class: 'message-attention', text: x.erreur })); return; }
    var l = x.agents.slice().sort(function (a, z) { return (z.pret.exemples + z.pret.examen) - (a.pret.exemples + a.pret.examen) || a.nom.localeCompare(z.nom); }), actifs = l.filter(function (a) { return a.modele && (a.pret.exemples || a.pret.examen || a.lots.length || a.versions.length); }), autres = l.filter(function (a) { return actifs.indexOf(a) < 0; });
    api.page(el, {
      scene: h('div', { class: 'pile', id: 'progression' },
        x.entraineur.modele ? null : h('p', { class: 'message-attention', id: 'prog-eteint', text: x.entraineur.pourquoi }),
        x.entraineur.modele ? null : h('div', { class: 'choix' }, h('button', { class: 'btn', type: 'button', text: 'Choisir son modèle', onclick: function () { J.naviguer('#a-equipe/agents'); } })),
        actifs.length ? actifs.map(function (a) { return agent(a, x, api, ou); }) : api.panneau('Rien à entraîner pour l’instant', null, h('p', { class: 'texte-aide', text: 'Sers-toi de JARVIS, corrige-le, dis-lui quand c’est bon. C’est avec tes vraies demandes qu’il s’exerce.' })),
        autres.length ? h('details', { class: 'prog-autres' }, h('summary', { text: api.pluriel(autres.length, 'autre agent', 'autres agents') }), h('ul', { class: 'liste' }, autres.map(function (a) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: a.nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: a.modele ? 'Pas encore de vraie tâche notée.' : a.prochain }))); }))) : null),
      cote: [atelier(x, api, ou), doutes(x, api, ou), reglages(x, api, ou), semaines(x, api)].filter(Boolean)
    });
  };
  JARVIS.widget({ id: 'progression', titre: 'Progression', aide: 'Ce que tes agents savent faire, et ce qui les fait progresser.', page: function (el, api) { J.pageProgression(el, api, ''); } });
  /* Une nouvelle de l'atelier : seulement si la page est ouverte */
  Pont.ecouter('entrainement', function (n) { var x = etats[courant]; if (x && x.atelier && document.getElementById('progression')) { if (n && n.nom) { x.atelier.travail = n; J.redessinerDoux(); } else relire(courant); } else etats = {}; });
})();
