/* =====================================================================
   LA COQUE · Outils communs aux pages Modèles, Connexions, Atelier et Suivis
   ---------------------------------------------------------------------
   À charger avant les autres coque-*.js. Ici, aucune page : seulement
   - des « sources » : ce que dit le moteur, relu quand il change, avec un vrai message s'il ne répond pas ;
   - des morceaux d'écran (ligne, bouton, champ…) dans le style de la V5.5 ;
   - `agir` : une demande au moteur. Un double clic ne la fait partir qu'une fois.
   Chaque page garde ce que Kayd écrit dans un objet : elle peut se redessiner sans rien perdre.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var vivante = null;           // la page affichée : { boite, def }
  var occupe = {}, sources = {};
  var panne = null;             // le dernier raté, montré en haut de la page
  function pont() { return J.pont || window.Pont; }
  function mots(e) { return String(e && e.message || e || 'Le moteur n’a pas répondu.'); }

  /* ---------------- Ce que dit le moteur ---------------- */
  /* source('modeles', { cle: 'suivis', evenements: ['suivis'] }) : lue à l'ouverture d'une page, puis à chaque événement */
  function source(nom, o) {
    if (sources[nom]) return sources[nom];
    o = o || {};
    var s = sources[nom] = { nom: nom, v: null, panne: '', lu: 0, enCours: null, encore: false };
    s.lire = function () {
      if (s.enCours) { s.encore = true; return s.enCours; }
      s.enCours = pont().appeler(o.commande || nom, o.args || {}).then(function (v) { s.v = v; s.panne = ''; s.lu = Date.now(); if (o.apres) o.apres(v); }, function (e) { s.panne = mots(e); s.lu = Date.now(); }).then(function () {
        s.enCours = null;
        if (s.encore) { s.encore = false; return s.lire(); }
        redessiner(nom); return s.v;
      });
      return s.enCours;
    };
    (o.evenements || []).forEach(function (n) { pont().ecouter(n, function () { if (s.lu) s.lire(); }); });
    return s;
  }

  /* ---------------- Une page ---------------- */
  /* page({ id, titre, aide, sources: ['modeles'], dessiner: function (el) {}, vue: function () {} }) ; vue : ce qui est ouvert (liste, formulaire…) */
  function page(def) {
    J.widget({ id: def.id, titre: def.titre, aide: def.aide, page: function (el) {
      var boite = h('div', { class: 'coque', 'data-coque': def.id }), neuve = !vivante || vivante.def !== def;
      el.appendChild(boite);
      if (neuve) panne = null;
      vivante = { boite: boite, def: def, vue: def.vue ? def.vue() : '' };
      api.surQuitter(function (encore) { if (def.quitter && !encore) def.quitter(); }); // refaite sur place : on ne quitte pas
      def.sources.concat(def.facultatives || []).forEach(function (n) { var s = source(n); if (!s.lu || Date.now() - s.lu > 3000) s.lire(); });
      remplir();
    } });
  }
  function remplir() {
    var def = vivante.def, b = vivante.boite;
    b.textContent = '';
    var manque = def.sources.map(function (n) { return source(n); }).filter(function (s) { return s.v == null; });
    var enPanne = def.sources.map(function (n) { return source(n); }).find(function (s) { return s.panne; });
    if (enPanne) b.appendChild(h('div', { class: 'brique coque-panne', role: 'alert' }, h('h2', { text: 'JARVIS n’arrive pas à lire cette page' }), h('p', { class: 'dit', text: enPanne.panne }),
      h('div', { class: 'barre-actions' }, bouton('Réessayer', function () { def.sources.forEach(function (n) { source(n).lire(); }); redessiner(); }, { cls: 'plein', id: 'coque-reessayer', attend: !!enPanne.enCours }))));
    if (panne) b.appendChild(h('div', { class: 'brique coque-panne', role: 'alert' }, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: panne })), bouton('Compris', function () { panne = null; redessiner(); }, { cls: 'petit' }))));
    if (manque.length) { if (!enPanne) b.appendChild(h('p', { class: 'vide coque-attente', text: 'Lecture en cours.' })); return; }
    try { def.dessiner(b); } catch (e) { console.error(e); b.appendChild(h('p', { class: 'vide', text: 'Cette page a un problème.' })); }
  }
  /* Refaire la page affichée : le curseur, la sélection et la hauteur de la page restent où ils étaient */
  function redessiner(nom) {
    if (!vivante || !vivante.boite.isConnected) return;
    if (vivante.boite.querySelector('.btn.confirmer')) { J.redessinerDoux(); return; } // un « Oui, retirer » attend : la page se redessine juste après
    var d = vivante.def; if (nom && d.sources.concat(d.facultatives || []).indexOf(nom) < 0) return;
    var a = document.activeElement, id = a && vivante.boite.contains(a) ? a.id : '', deb = null, fin = null;
    try { deb = a.selectionStart; fin = a.selectionEnd; } catch (e) { /* un champ sans sélection */ }
    var p = document.getElementById('page'), vue = d.vue ? d.vue() : '', haut = p && vue === vivante.vue ? p.scrollTop : 0; // une autre vue commence en haut
    vivante.vue = vue; remplir();
    if (p) p.scrollTop = haut;
    var n = id && document.getElementById(id);
    if (n) { n.focus({ preventScroll: true }); if (deb != null) { try { n.setSelectionRange(deb, fin); } catch (e2) { /* nombre, liste… */ } } }
  }
  function visible(id) { return !!(vivante && vivante.boite.isConnected && vivante.def.id === id); }

  /* ---------------- Une demande au moteur ---------------- */
  /* agir('cle', 'commande', args, { ok: 'Fait.', relire: ['modeles'], suivi: fn }) → { r } ou null si raté */
  function agir(cle, nom, args, o) {
    o = o || {};
    if (occupe[cle]) return Promise.resolve(null);
    occupe[cle] = true; panne = null; redessiner();
    var p; try { p = o.suivi ? pont().suivre(nom, args || {}, o.suivi) : pont().appeler(nom, args || {}); } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(function (r) {
      // Les gestes gardés par une fenêtre de Windows répondent « refusé » sans se tromper : on le dit.
      if (r && r.etat && r.message && r.etat !== 'fait') { panne = r.message; return null; }
      if (o.ok) J.dire(typeof o.ok === 'function' ? o.ok(r) : o.ok, 6000);
      return { r: r };
    }, function (e) { panne = mots(e); return null; }).then(function (x) {
      delete occupe[cle];
      var l = (o.relire || []).map(function (n) { return source(n).lire(); });
      return Promise.all(l).then(function () { redessiner(); if (!x && panne) montrer(); return x; });
    });
  }
  function rater(t) { panne = t; redessiner(); montrer(); }
  /* Un raté se voit, même quand la page est défilée */
  function montrer() { var e = vivante && vivante.boite.querySelector('.coque-panne'); if (e) e.scrollIntoView({ block: 'nearest' }); }

  /* ---------------- Morceaux d'écran ---------------- */
  function bouton(texte, clic, o) {
    o = o || {};
    var pris = o.attend || (o.cle && occupe[o.cle]);
    return h('button', { class: 'btn ' + (o.cls == null ? '' : o.cls), type: o.envoi ? 'submit' : 'button', id: o.id || null, disabled: !!(pris || o.eteint), title: o.titre || null, 'aria-label': o.dit || null, 'aria-busy': pris ? 'true' : null, 'aria-expanded': o.ouvert == null ? null : String(!!o.ouvert), text: pris && o.pendant ? o.pendant : texte, onclick: clic || null });
  }
  function confirme(texte, sur, action, o) {
    o = o || {};
    var b = api.boutonConfirme(texte, sur, action);
    b.className += ' petit'; if (o.id) b.id = o.id; if (o.dit) b.setAttribute('aria-label', o.dit);
    if (o.cle && occupe[o.cle]) b.disabled = true;
    return b;
  }
  function bascule(nom, actif, clic, o) {
    o = o || {};
    return h('button', { type: 'button', class: 'bascule' + (actif ? ' oui' : ''), role: 'switch', id: o.id || null, 'aria-checked': String(!!actif), 'aria-label': nom, disabled: !!(o.eteint || o.cle && occupe[o.cle]), onclick: clic }, h('i'));
  }
  /* ligne({ titre, detail, fin: [boutons], attention, dessous: élément, cle }) */
  function ligne(o) {
    var fin = [].concat(o.fin || []).filter(Boolean);
    return h('li', { 'data-ligne': o.cle || null, class: o.ouverte ? 'ouverte' : null }, h('div', { class: 'ligne coque-ligne' + (o.attention ? ' attention' : '') + (o.eteinte ? ' eteinte' : '') },
      h('span', { class: 'l-texte' }, h('b', { text: o.titre }), [].concat(o.detail || []).filter(Boolean).map(function (d) { return typeof d === 'string' ? h('span', { text: d }) : d; })),
      fin.length ? h('span', { class: 'coque-fin' }, fin) : null), o.dessous || null);
  }
  function lignes(l) { return h('ul', { class: 'lignes' }, l); }
  function brique(titre, enfants, o) {
    o = o || {};
    return h('section', { class: 'brique' + (o.cls ? ' ' + o.cls : ''), id: o.id || null }, titre ? h('h2', { text: titre }) : null, enfants);
  }
  function dit(t) { return h('p', { class: 'dit', text: t }); }
  function discret(t, id) { return h('p', { class: 'discret', text: t, id: id || null }); }
  function barre() { return h('div', { class: 'barre-actions' }, Array.prototype.slice.call(arguments).filter(Boolean)); }

  /* Un champ relié à un objet : la page peut se refaire, ce qui est écrit reste */
  function champ(nom, el, aide, cls) { return h('label', { class: 'champ' + (cls ? ' ' + cls : '') }, h('span', { text: nom }), el, aide ? h('span', { class: 'champ-aide', text: aide }) : null); }
  function saisie(o, cle, x) {
    x = x || {};
    var e = h(x.lignes ? 'textarea' : 'input', { type: x.lignes ? null : x.type || 'text', id: x.id || null, rows: x.lignes ? String(x.lignes) : null, maxlength: x.max ? String(x.max) : null, min: x.min == null ? null : String(x.min), max: x.haut == null ? null : String(x.haut), step: x.pas == null ? null : String(x.pas),
      placeholder: x.place || null, autocomplete: 'off', spellcheck: x.brut ? 'false' : null, 'aria-label': x.dit || null, required: !!x.requis, inputmode: x.mode || null });
    e.value = o[cle] == null ? '' : o[cle];
    e.addEventListener('input', function () { o[cle] = x.type === 'number' ? (e.value === '' ? null : +e.value) : e.value; if (x.quand) x.quand(o[cle]); });
    if (x.vide != null) e.addEventListener('change', function () { if (e.value === '') o[cle] = x.vide; });
    return e;
  }
  function liste(o, cle, options, x) {
    x = x || {};
    var ici = o[cle] == null ? '' : String(o[cle]);
    var e = h('select', { id: x.id || null, 'aria-label': x.dit || null, disabled: !!(x.cle && occupe[x.cle]) }, options.map(function (y) { return h('option', { value: String(y[0]), text: y[1], selected: String(y[0]) === ici }); }));
    if (!options.some(function (y) { return String(y[0]) === ici; }) && options.length) e.selectedIndex = -1;
    e.addEventListener('change', function () { var v = options[e.selectedIndex][0]; if (!x.garder) o[cle] = v; if (x.quand) x.quand(v); else redessiner(); });
    return e;
  }
  /* Des cases à cocher reliées à un tableau de mots */
  function cases(tableau, options, x) {
    x = x || {};
    return h('div', { class: 'coque-cases', role: 'group', 'aria-label': x.dit || null }, options.map(function (o, i) {
      var c = h('input', { type: 'checkbox', checked: tableau.indexOf(o[0]) >= 0, id: x.id ? x.id + '-' + i : null, value: String(o[0]) });
      c.addEventListener('change', function () { var k = tableau.indexOf(o[0]); if (c.checked && k < 0) tableau.push(o[0]); if (!c.checked && k >= 0) tableau.splice(k, 1); if (x.quand) x.quand(); });
      return h('label', { class: 'coque-case' }, c, h('span', {}, h('b', { text: o[1] }), o[2] ? h('span', { text: o[2] }) : null));
    }));
  }
  function progres(fait, total, texte) {
    var p = total ? Math.max(0, Math.min(100, Math.round(100 * fait / total))) : 0;
    return h('div', { class: 'coque-progres', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(p), 'aria-label': texte }, h('span', { text: texte + (total ? ' ' + p + ' %' : '') }), h('i', {}, h('b', { style: 'width:' + p + '%' })));
  }
  /* Avancement sans refaire la page à chaque nouvelle : au plus 4 fois par seconde */
  function calme(fn) { var t = 0, m = 0; return function () { var n = Date.now(); clearTimeout(m); if (n - t > 250) { t = n; fn(); } else m = setTimeout(function () { t = Date.now(); fn(); }, 250); }; }
  function octets(n) { return n ? (n >= 1e9 ? api.nombre(n / 1e9, 1) + ' Go' : api.nombre(Math.max(1, Math.round(n / 1e6)), 0) + ' Mo') : ''; }
  function quand(t) { if (!t) return ''; if (typeof t !== 'number') t = new Date(t).getTime(); var j = api.jourDe(t); return (j === api.auj() ? 'Aujourd’hui' : api.jourMoyen(j)) + ', ' + api.heure(t); }
  function ouvrirSite(adresse) { return agir('site', 'ouvrir_site', { adresse: adresse }); }
  function copie(x) { return JSON.parse(JSON.stringify(x)); }
  function descendre(id) { setTimeout(function () { var e = document.getElementById(id); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }, 0); }
  /* Les dossiers de notes, comme la Mémoire les connaît */
  function dossiers() {
    var m = null; try { m = J.memoire && J.memoire(); } catch (e) { /* la Mémoire n'est pas encore lue */ }
    var l = (m && m.branches || api.d.branches || []).map(function (b) { return b.nom; });
    return l.filter(function (n, i) { return n && n !== /* langue:non */'Libre'/* langue:oui */ && l.indexOf(n) === i; });
  }
  /* « Arrêter » : le même geste que le bouton Stop de l'en-tête */
  function arreter() { return pont().appeler('arreter').then(function () { J.dire('Arrêté.'); }, function (e) { rater(mots(e)); }); }

  /* ---------------- Les fiches (mini-apps) de la coque ---------------- */
  function fiche(f) {
    var l = J.fichesDepart;
    if (l) { var i = l.findIndex(function (x) { return x.id === f.id; }); if (i < 0) l.push(f); else l[i] = f; }
  }

  /* aide(où, ce que c'est, par où commencer, [bon à savoir], [phrases à dire à JARVIS]) : le « ? » de la page */
  function aide(ou, quoi, debut, savoir, phrases) { J.aideDe = J.aideDe || {}; J.aideDe[ou] = { quoi: [quoi].concat(savoir || []).join(' '), debut: debut, phrases: phrases || [] }; }

  J.coque = { source: source, page: page, redessiner: redessiner, visible: visible, agir: agir, rater: rater, pont: pont, mots: mots, fiche: fiche, aide: aide,
    bouton: bouton, confirme: confirme, bascule: bascule, ligne: ligne, lignes: lignes, brique: brique, dit: dit, discret: discret, barre: barre, champ: champ, saisie: saisie, liste: liste, cases: cases,
    progres: progres, calme: calme, octets: octets, quand: quand, ouvrirSite: ouvrirSite, copie: copie, descendre: descendre, arreter: arreter, dossiers: dossiers, occupe: function (c) { return !!occupe[c]; } };

  /* Les sources, déclarées une fois : quelle commande, quels événements la rafraîchissent */
  source('modeles', { evenements: ['modeles'] });
  source('connexions', { evenements: ['connexions'] });
  source('briques', { evenements: ['briques'] });
  source('entreprise', { evenements: ['entreprise'] });
  source('libres', { evenements: ['libres', 'memoire'] });
  source('automates', { evenements: ['automates'] });
  source('mcp', { commande: 'mcp_clients', evenements: ['mcp'] });
  source('suivis', { evenements: ['suivis'] });
  source('ancien');
  source('ia');
  source('voix');
  source('vie');
  source('monde');
  source('liens', { commande: 'liens_claude' });
  source('developpeur', { evenements: ['entreprise'] });
})();
