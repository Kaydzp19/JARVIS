/* =====================================================================
   JARVIS · L'accueil (V5.5) : une seule page qui défile
   ---------------------------------------------------------------------
   La sphère et le résumé du jour, puis TOUS les widgets, puis la conversation (js/dialogue.js).
   Les widgets : une grille de cases carrées. Petit = 1 case, moyen = 2 côte à côte, grand = 4.
   Le nombre de colonnes se choisit tout seul selon la largeur de la fenêtre (4 à 16), en gardant
   celui qui laisse le moins de trous. Les textes grandissent un peu sur les très grands écrans (--grand).
   Rien ne se déplace à la souris : on demande à JARVIS (js/entretien.js).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var els = {}, places = [], M = null, liste = [];

  /* ---------------- Les mesures : une seule règle pour toutes les tailles d'écran ---------------- */
  function mesurer() {
    var e = J.ecran(), W = e.W, H = e.H;
    var k = Math.max(1, Math.min(1.6, 0.5 + 0.5 * Math.min(W / 1800, H / 1010))); // très grand écran : tout grandit un peu
    var tete = Math.round((H < 700 ? 66 : 84) * k), marge = W < 1200 ? 20 : Math.round(24 * k), ecart = Math.round((W < 1200 ? 12 : 14) * k);
    var large = W - 2 * marge, pas = choisirColonnes(large, ecart, k);
    M = Object.assign(M || {}, { W: W, H: H, k: k, tete: tete, marge: marge, ecart: ecart, cols: pas.cols, c: pas.c });
    var r = document.documentElement.style;
    [['--grand', k.toFixed(3)], ['--tete', tete + 'px'], ['--marge-page', marge + 'px'], ['--ecart', ecart + 'px'], ['--c', M.c + 'px'], ['--cols', M.cols], ['--haut-ecran', H + 'px']].forEach(function (x) { if (r.getPropertyValue(x[0]) !== String(x[1])) r.setProperty(x[0], x[1]); });
    document.documentElement.classList.toggle('tres-grand', k >= 1.12); r.setProperty('--zoom', k.toFixed(3));
    // La conversation : sphère à gauche, ou au-dessus quand la fenêtre est étroite et haute
    document.body.classList.toggle('dlg-haut', W < 1240 && H > W * 0.82);
    return M;
  }
  /* Une case fait 150 à 215 px (plus sur un très grand écran). On essaie chaque nombre de colonnes possible. */
  function choisirColonnes(large, ecart, k) {
    var mini = large < 1150 ? 148 : 152 * k, maxi = 218 * k, ideal = 182 * k, mieux = null;
    for (var n = 3; n <= 20; n++) {
      var c = Math.floor((large - (n - 1) * ecart) / n);
      if (c < mini || c > maxi) continue;
      var p = ranger(liste, n), rangs = p.rangs, trous = n * rangs - p.cases, note = trous / Math.max(1, p.cases) * 100 + Math.abs(c - ideal) / ideal * 18;
      if (!mieux || note < mieux.note) mieux = { note: note, cols: n, c: c };
    }
    return mieux || { cols: 4, c: Math.floor((large - 3 * ecart) / 4) };
  }
  /* Où commencent les morceaux de la page (en pixels, depuis le haut) : lu par la sphère à chaque image */
  function mesurerPage() {
    var haut = $('accueil').offsetTop, dlg = $('dialogue'), z = $('dlg-zone');
    M.resume = haut + $('resume').offsetTop; M.grille = haut + $('grille').offsetTop; M.finGrille = M.grille + $('grille').offsetHeight; M.conv = haut + dlg.offsetTop;
    M.zone = { l: dlg.offsetLeft + z.offsetLeft, t: z.offsetTop, w: z.offsetWidth, h: z.offsetHeight };
    return M;
  }
  J.mesures = function () { if (!M) mesurer(); if (!M.zone) mesurerPage(); return M; };
  function placer() {
    if (!$('grille')) return;
    mesurer();
    if (J.vue()) rendre(true); else mesurerPage();
  }

  /* ---------------- Ranger : première place libre, dans l'ordre ---------------- */
  var TAILLES = { petit: [1, 1], moyen: [2, 1], grand: [2, 2] };
  function ranger(l, cols) {
    var g = [], res = [], cases = 0, rangs = 0;
    function libre(x, y, w, h) { for (var a = y; a < y + h; a++) for (var b = x; b < x + w; b++) if (g[a] && g[a][b]) return false; return true; }
    l.forEach(function (q) {
      var t = TAILLES[q.taille] || TAILLES.petit, moitie = Math.floor(cols / 2);
      // « à gauche », « à droite » : la moitié demandée de la grille
      var x0 = q.cote === 'd' ? moitie : 0, x1 = (q.cote === 'g' ? moitie : cols) - t[0]; if (x1 < x0) { x0 = 0; x1 = cols - t[0]; }
      for (var y = 0; y < 200; y++) for (var i = 0; i <= x1 - x0; i++) {
        var x = q.cote === 'd' ? x1 - i : x0 + i; // « à droite » : contre le bord droit
        if (!libre(x, y, t[0], t[1])) continue;
        for (var a = y; a < y + t[1]; a++) { g[a] = g[a] || []; for (var b = x; b < x + t[0]; b++) g[a][b] = true; }
        cases += t[0] * t[1]; rangs = Math.max(rangs, y + t[1]);
        res.push({ id: q.id, taille: q.taille, x: x, y: y, l: t[0], h: t[1] });
        return;
      }
    });
    return { places: res, cases: cases, rangs: rangs };
  }

  /* ---------------- Un widget ---------------- */
  function lire(source, f, b) { var s = J.sources[source]; try { return (s && s.lire(api, f, b || {})) || {}; } catch (e) { console.error(e); return {}; } }
  /* Le chiffre d'un widget : une source nommée, ou une brique (un suivi à la main). Sa source est éteinte : on le dit. */
  function chiffreDe(f, taille) {
    var c = taille === 'petit' && f.widget.petit || f.widget.chiffre;
    if (!c) return { valeur: '', rien: true, texte: f.question };
    if (typeof c === 'object') return J.donnees_brique(c, f);
    if (!J.sources[c]) return { rien: true, texte: 'Sa donnée est éteinte. Rallume sa brique dans le Catalogue.' };
    return lire(c, f);
  }
  function donneeDe(b, f) { return b.type === 'dessin' ? null : J.donnees_brique(b, f); }
  /* Un widget sans données prend peu de place : il se fait petit tout seul */
  function tailleReelle(x) { var f = J.fiche(x.id); if (!f || !f.widget || !J.widgetPossible(x.id)) return null; var c = chiffreDe(f); return c.rien ? 'petit' : x.taille; }
  function nombreTxt(v) { return typeof v === 'number' ? api.nombre(v, v % 1 ? 1 : 0) : String(v == null ? '–' : v); }
  function lignes(d, n, attente) {
    var l = (d.lignes || []).filter(function (x) { return !attente || !x.faite; }); if (attente === 'suite') l = l.slice(1);
    return h('ul', { class: 'w-lignes' }, l.slice(0, n).map(function (x) { return h('li', { class: x.attention ? 'attention' : null }, h('b', { text: x.texte }), x.valeur != null || attente && x.detail ? h('span', { text: x.valeur != null ? x.valeur : x.detail }) : null); }));
  }
  /* Ce que montre chaque dessin, en quelques mots (V5.5) : un texte, ou des [mot, couleur, forme] */
  var C = J.couleurs, LEGENDES = {
    'journee.ligne': [['Fait', C.DOUX, 'rond'], ['À venir', C.BLEU, 'rond'], ['Maintenant', C.TEXTE]], 'forme.accueil': [['Reposé', C.BLEU], ['En cours', C.DOUX], ['Fatigué', C.ORANGE]], 'forme.semaine': 'Minutes de sport par jour', 'forme.sommeil': 'Heures de sommeil par nuit', 'forme.seances': 'Jours avec du sport',
    'nuit.notes': 'Notes étudiées par jour', 'carnet.humeur': 'Humeur du jour, sur 5', 'maxxing.radar': [['Aujourd’hui', C.BLEU], ['Au départ', C.SECOND, 'trait']], 'maxxing.domaines': 'Points par domaine', 'revisions.calendrier': [['Révision', C.BLEU], ['Contrôles', C.JAUNE]], 'revisions.maitrise': 'Maîtrise sur 100',
    'entreprise.agents': [['Repos', C.DOUX, 'rond'], ['Travail', C.ORANGE, 'rond'], ['Fini', C.BLEU, 'rond']], 'veille.sujets': [['Nouveau', C.BLEU, 'rond'], ['Déjà lu', C.DOUX, 'creux']], 'trading.capital': 'Argent fictif, en €', 'machine.charges': 'Occupé, en %',
    'memoire.reseau': 'Des notes et leurs liens', 'memoire.semaine': 'Notes entrées par jour', 'projet.avancement': 'Tâches faites, en %', 'compteur.serie': 'Dernières valeurs'
  };
  function legende(b) {
    var x = LEGENDES[b.dessin || b.source]; if (x === '') return null;
    if (!x) { if (b.suivi) return null; x = J.sources[b.source] ? api.majuscule(J.sources[b.source].nom) : null; if (!x) return null; }
    return h('span', { class: 'w-legende' }, typeof x === 'string' ? h('span', { text: x }) : x.map(function (y) { return h('span', {}, h('i', { class: y[2] === 'creux' ? 'creux rond' : y[2] || null, style: '--teinte:' + y[1] }), y[0]); }));
  }
  function visuel(b, f, taille) {
    if (b.type === 'module') { var w = api.trouverWidget(f.module), v = w && w.dessin && w.dessin(); return v || h('span'); }
    if (b.type === 'liste' || b.type === 'cases') return Object.assign(lignes(donneeDe(b, f), b.max || 6, b.attente), { dataset2: 1 });
    if (b.type === 'bandeau') { var m = donneeDe(b, f); return h('p', { class: 'w-bandeau' }, h('b', { text: nombreTxt(m.valeur) }), h('span', { text: m.texte || '' })); }
    var d = donneeDe(b, f), fn = b.type === 'dessin' ? function (w, H) { return J.dessins[b.dessin](w, H, b); } : function (w, H) { return J.dessinsBase[b.type](w, H, d); };
    return J.trace.toile(fn);
  }
  function dessin(b, f, taille) {
    var v = visuel(b, f, taille), l = v.classList.contains('toile') ? legende(b) : null;
    return h('span', { class: 'w-dessin' + (b.type === 'bandeau' ? ' fixe' : '') + (l ? ' legende-dessous' : ''), style: b.type === 'bandeau' || taille === 'moyen' ? null : 'flex-grow:' + (b.part || 1) }, v, l);
  }
  function widget(f, taille) {
    var c = chiffreDe(f, taille), v = nombreTxt(c.valeur);
    var el = h('button', { class: 'w w-' + taille + (c.attention ? ' attention' : '') + (c.rien ? ' rien' : ''), type: 'button', 'data-widget': f.id, 'aria-label': f.nom + '. ' + f.question + ' ' + v + ' ' + (c.unite || '') + '. ' + (c.texte || ''), title: f.question,
      onclick: function () { J.appli.partirDe(el); J.naviguer('#a-' + f.id); } });
    var tete = h('span', { class: 'w-nom', text: f.nom });
    var gros = h('span', { class: 'w-gros' + (/^[\d\s.,\/:°%+−-]+$/.test(v) ? '' : ' mot'), text: v }), unite = c.unite ? h('span', { class: 'w-unite', text: c.unite }) : null, phrase = c.texte ? h('span', { class: 'w-phrase', text: c.texte }) : null;
    if (c.rien) { el.appendChild(tete); el.appendChild(h('span', { class: 'w-phrase', text: c.texte || 'Rien' })); }
    else if (taille === 'petit') [tete, h('span', { class: 'w-bas' }, gros, unite || (gros.classList.contains('mot') ? phrase : null))].forEach(function (x) { el.appendChild(x); });
    else if (taille === 'moyen') { if (f.widget.moyen && /^(anneau|jauge)$/.test(f.widget.moyen.type) && f.widget.moyen.source === f.widget.chiffre) gros = unite = null; /* le dessin dit déjà le chiffre */
      el.appendChild(h('span', { class: 'w-dit' }, tete, h('span', { class: 'w-bas' }, h('span', { class: 'w-ligne' }, gros, unite), phrase))); if (f.widget.moyen) el.appendChild(dessin(f.widget.moyen, f, taille)); }
    else {
      el.appendChild(h('span', { class: 'w-tete' }, tete, h('span', { class: 'w-ligne' }, gros, unite), phrase));
      (f.widget.grand || (f.widget.moyen ? [f.widget.moyen] : [])).forEach(function (b) { el.appendChild(dessin(b, f, taille)); });
    }
    return el;
  }
  /* Ce qui change un widget : ses données, sa taille. Identique : on n'y touche pas. */
  function signature(f, taille) {
    var w = f.widget, l = [w.chiffre, w.petit, taille === 'moyen' && w.moyen && w.moyen.source].concat(taille === 'grand' ? (w.grand || []).map(function (b) { return b.source; }) : []), s = f.nom + f.question + taille + M.c + '|' + M.k + JSON.stringify(taille === 'moyen' ? w.moyen : w.grand);
    s += JSON.stringify(chiffreDe(f, taille), function (k, v) { return k === 't' || k === 'r' ? undefined : v; });
    l.forEach(function (x) { if (x && typeof x === 'string') s += JSON.stringify(lire(x, f, { source: x }), function (k, v) { return k === 't' || k === 'r' ? undefined : v; }); });
    if (f.module && w.moyen) { var mod = api.trouverWidget(f.module); s += mod && mod.marque ? mod.marque() : ''; }
    [].concat(w.moyen || [], w.grand || []).forEach(function (b) { if (b.dessin) s += J.dessins[b.dessin] ? J.dessins[b.dessin](120, 120, b).length + ':' + hachage(J.dessins[b.dessin](120, 120, b)) : ''; if (b.suivi) s += JSON.stringify(J.donneesSuivi(b)); });
    return s;
  }
  function hachage(t) { var x = 5381; for (var i = 0; i < t.length; i++) x = ((x << 5) + x + t.charCodeAt(i)) | 0; return x; }

  function lireListe() { liste = J.v5().accueil.map(function (x) { var t = tailleReelle(x); return t ? { id: x.id, taille: t, cote: x.cote } : null; }).filter(Boolean); }
  function rendre(force) {
    if (J.modeActuel() !== 'accueil' && !force) return; // redessiné au retour
    var avant = liste.map(function (x) { return x.id + x.taille + x.cote; }).join(); lireListe();
    if (!M || liste.map(function (x) { return x.id + x.taille + x.cote; }).join() !== avant) mesurer();
    var g = $('grille'), vus = {};
    places = ranger(liste, M.cols).places;
    places.forEach(function (p, i) {
      var f = J.fiche(p.id), sig = signature(f, p.taille), e = els[p.id];
      if (!e || e.sig !== sig) { var n = widget(f, p.taille); if (e) e.el.replaceWith(n); else g.appendChild(n); e = els[p.id] = { el: n, sig: sig }; e.nouveau = true; }
      var st = e.el.style, cl = p.x + 1 + ' / span ' + p.l, rg = p.y + 1 + ' / span ' + p.h;
      if (st.gridColumn !== cl) st.gridColumn = cl; if (st.gridRow !== rg) st.gridRow = rg;
      e.el.classList.toggle('apercu', !!(J.entretien && J.entretien.montre(p.id)));
      vus[p.id] = true;
    });
    // Au clavier, on passe d'un widget à l'autre dans l'ordre de l'écran
    var ordre = places.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }).map(function (p) { return els[p.id].el; });
    if (ordre.some(function (el, i) { return g.children[i] !== el; })) { var actif = document.activeElement; ordre.forEach(function (el) { g.appendChild(el); }); if (actif && g.contains(actif)) actif.focus({ preventScroll: true }); }
    Object.keys(els).forEach(function (id) { if (!vus[id]) { els[id].el.remove(); delete els[id]; } });
    // Dessins : la taille est connue, on dessine tout de suite (pas d'image vide)
    places.forEach(function (p) { var e = els[p.id]; if (e.nouveau) { Array.prototype.forEach.call(e.el.querySelectorAll('.toile'), function (t) { t.dessiner(); }); ajuster(e.el); e.nouveau = false; } });
    resume(); mesurerPage();
  }
  /* Rien de tronqué : une ligne de liste qui ne tient pas en entier disparaît, une phrase trop longue aussi */
  function ajuster(el) {
    Array.prototype.forEach.call(el.querySelectorAll('.w-lignes'), function (ul) { var bas = ul.parentNode.clientHeight; Array.prototype.forEach.call(ul.children, function (li) { li.hidden = false; }); while (ul.lastElementChild && ul.scrollHeight > bas + 1 && ul.children.length > 1) ul.removeChild(ul.lastElementChild); });
    for (var ul = el.querySelector('.w-lignes'); ul && ul.children.length > 1 && el.scrollHeight > el.clientHeight + 1;) ul.removeChild(ul.lastElementChild);
    var p = el.querySelector('.w-dit .w-phrase'); if (p && el.scrollHeight > el.clientHeight + 1) p.remove();
    var g = el.querySelector('.w-gros'); if (g) { g.style.fontSize = ''; for (var k = 0, t = parseFloat(getComputedStyle(g).fontSize); k < 14 && g.parentNode.scrollWidth > g.parentNode.clientWidth + 1; k++) { t *= 0.93; g.style.fontSize = Math.max(18, t) + 'px'; } }
  }

  /* ---------------- Le résumé : ma journée en une phrase (le résumé du matin contient la veille) ---------------- */
  function phraseDuJour() {
    if (J.modelesLus && J.modelesLus() && !J.aUnModele()) return J.etatBriques().some(function (b) { return b.active; }) ? 'JARVIS est prêt. Il lui manque un modèle pour te répondre.' : 'JARVIS est prêt, et vide. Branche un modèle pour lui parler, ou allume ce dont tu as besoin dans l’Atelier.';
    var O = J.outilsSources, l = [], s = O.suite(api), c = J.brique('revisions') ? O.controles(api)[0] : null, v = J.brique('veille') || J.brique('x') ? O.nouvelles(api) : [], mails = J.sources['mails.urgent'] ? J.sources['mails.urgent'].lire(api).valeur : 0, i = J.brique('nuit') ? O.idees(api).length : 0;
    if (s.t) l.push(s.t.titre + (s.t.heure && /^\d/.test(s.quand) ? ' à ' + s.t.heure.replace(':', ' h ').replace(' h 00', ' h') : s.quand.indexOf('Demain') === 0 ? ' demain' : ' à faire'));
    if (c) { var n = O.jours(api, c.jour); l.push('contrôle d’' + c.matiere.toLowerCase() + ' ' + J.dansJours(n)); }
    /* Autour des cours, et seulement cela : ce qui est à rendre demain, un cours changé, une séance */
    if (J.brique('revisions') && J.moteur.v.revisions && J.moteur.v.revisions.sortie) {
      var R = J.moteur.v.revisions.sortie, inf = O.sorties(api), rendre = inf.filter(function (i) { return i.genre === /* langue:non */'devoir'/* langue:oui */ && O.jours(api, i.jour) === 1; }), bouge = inf.filter(function (i) { return /^(annule|change)$/.test(i.genre) && O.jours(api, i.jour) <= 1; })[0];
      if (rendre.length) l.push(api.pluriel(rendre.length, 'devoir pour demain', 'devoirs pour demain'));
      if (bouge) l.push(bouge.matiere + ' ' + bouge.heure + ' ' + (bouge.genre === /* langue:non */'annule'/* langue:oui */ ? 'annulé' : 'changé') + ' ' + J.dansJours(O.jours(api, bouge.jour)));
      if (R.seances_du_jour) l.push(api.pluriel(R.seances_du_jour, 'séance de révision', 'séances de révision'));
      if (R.informations + R.messages) l.push(api.pluriel(R.informations + R.messages, 'message non lu sur Pronote', 'messages non lus sur Pronote'));
    }
    if (mails) l.push(api.pluriel(mails, 'mail important', 'mails importants'));
    if (l.length && c) l = l.map(function (x) { return x.replace(/contrôle d’([^aeiouhéè])/, 'contrôle de $1'); });
    var t = l.length ? api.majuscule(l.slice(0, 4).join(', ')) + '.' : J.etatBriques().some(function (b) { return b.active; }) ? 'Rien d’urgent.' : 'JARVIS est prêt. Allume ce dont tu as besoin dans l’Atelier.';
    t = t.replace(/(\d) /g, '$1\u00a0');
    if (i) t += ' ' + api.majuscule(api.pluriel(i, 'idée t’attend', 'idées t’attendent')) + '.';
    if (v.length) t += ' Veille : ' + v[0].titre.replace(/\s*:.*$/, '') + (v.length > 1 ? ' et ' + (v.length - 1) + ' de plus' : '') + '.';
    return t;
  }
  function resume() { var r = $('resume'); if (!r) return; var t = J.messageEtat && J.messageEtat() || phraseDuJour(); if (r.textContent !== t) { var hh = r.offsetHeight; r.textContent = t; if (M && r.offsetHeight !== hh) mesurerPage(); } }

  document.addEventListener('DOMContentLoaded', function () {
    Array.prototype.forEach.call(document.querySelectorAll('[data-entree]'), function (b) { b.addEventListener('click', function () { J.appli.partirDe(b); J.naviguer('#a-' + b.getAttribute('data-entree')); }); });
  });

  J.accueil = {
    rendre: function () { rendre(); }, placer: placer, resume: resume, mesurerPage: function () { if (M) mesurerPage(); },
    places: function () { return places; }, phraseDuJour: phraseDuJour, ranger: ranger,
    /* Un widget à part (l'aperçu de l'agent d'entretien, dans la conversation) */
    widget: function (id, taille) { var f = typeof id === 'string' ? J.fiche(id) : id; return f && f.widget ? { el: widget(f, taille), l: (TAILLES[taille] || [1, 1])[0], h: (TAILLES[taille] || [1, 1])[1], ajuster: ajuster } : null; },
    taille: function (id) { var p = places.find(function (x) { return x.id === id; }); return p ? p.taille : null; },
    /* Toutes les 3 secondes : seuls les widgets dont la donnée a changé sont refaits (et rien si on ne les voit pas) */
    direct: (function () { var n = 0; return function () { if (++n % 3 === 0 && J.zone() === 'haut') rendre(); }; })()
  };
})();
