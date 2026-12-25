/* =====================================================================
   JARVIS · L'accueil (V5) : la sphère au centre, des widgets de chaque côté
   ---------------------------------------------------------------------
   Une grille de cases carrées : 2 colonnes à gauche, 2 à droite, 5 rangées. Rien ne défile.
   Petit = 1 case, moyen = 2 cases côte à côte, grand = 4 cases.
   Les widgets se rangent tout seuls, dans l'ordre de d.v5.accueil (le premier en haut à gauche).
   Trop de widgets : une deuxième page, comme sur un téléphone (points, molette, flèches).
   Rien ne se déplace à la souris : on demande dans la barre (js/entretien.js).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var RANGS = 5, page = 0, nbPages = 1, els = {}, places = [], M = null;

  /* ---------------- Les mesures : une seule règle pour toutes les tailles d'écran ---------------- */
  function mesurer() {
    var W = innerWidth, H = innerHeight, ecart = H >= 1000 ? 16 : 14, marge = 24, haut = 84, bas = 20;
    var c = Math.floor(Math.min((H - haut - bas - (RANGS - 1) * ecart) / RANGS, (W * 0.24 - ecart) / 2));
    var b = $('bas'), occupe = b ? b.offsetHeight : 120;
    M = { c: c, ecart: ecart, marge: marge, haut: haut, cote: marge + 2 * c + ecart, resume: H - bas - occupe - 8, W: W, H: H };
    return M;
  }
  J.mesures = function () { return M || mesurer(); };
  function placer() {
    if (!$('grille')) return;
    mesurer();
    var r = document.documentElement.style;
    r.setProperty('--c', M.c + 'px'); r.setProperty('--ecart', M.ecart + 'px'); r.setProperty('--cote', M.cote + 'px');
    if (J.vue()) rendre(true);
  }

  /* ---------------- Ranger : première place libre ---------------- */
  var TAILLES = { petit: [1, 1], moyen: [2, 1], grand: [2, 2] };
  function ranger(liste) {
    var blocs = [], res = [];
    function bloc(i) { while (blocs.length <= i) blocs.push(new Array(RANGS * 2).fill(false)); return blocs[i]; }
    liste.forEach(function (x) {
      var t = TAILLES[x.taille] || TAILLES.petit;
      for (var i = 0; i < 40; i++) {
        if (x.cote && (i % 2 ? 'd' : 'g') !== x.cote) continue;
        var g = bloc(i);
        for (var y = 0; y <= RANGS - t[1]; y++) for (var col = 0; col <= 2 - t[0]; col++) {
          var libre = true;
          for (var a = 0; a < t[1] && libre; a++) for (var b = 0; b < t[0]; b++) if (g[(y + a) * 2 + col + b]) { libre = false; break; }
          if (!libre) continue;
          for (a = 0; a < t[1]; a++) for (b = 0; b < t[0]; b++) g[(y + a) * 2 + col + b] = true;
          res.push({ id: x.id, taille: x.taille, page: i >> 1, cote: i % 2, x: col, y: y, l: t[0], h: t[1] });
          return;
        }
      }
    });
    return res;
  }

  /* ---------------- Un widget ---------------- */
  function lire(source, f, b) { var s = J.sources[source]; try { return (s && s.lire(api, f, b || {})) || {}; } catch (e) { console.error(e); return {}; } }
  function donneeDe(b, f) { return b.type === 'dessin' ? null : J.donnees_brique(b, f); }
  /* Un widget sans données prend peu de place : il se fait petit tout seul */
  function tailleReelle(x) { var f = J.fiche(x.id); if (!f) return null; var c = lire(f.widget.chiffre, f); return c.rien ? 'petit' : x.taille; }
  function nombreTxt(v) { return typeof v === 'number' ? api.nombre(v, v % 1 ? 1 : 0) : String(v == null ? '–' : v); }
  function lignes(d, n, attente) {
    var l = (d.lignes || []).filter(function (x) { return !attente || !x.faite; }); if (attente === 'suite') l = l.slice(1);
    return h('ul', { class: 'w-lignes' }, l.slice(0, n).map(function (x) { return h('li', { class: x.attention ? 'attention' : null }, h('b', { text: x.texte }), x.valeur != null || attente && x.detail ? h('span', { text: x.valeur != null ? x.valeur : x.detail }) : null); }));
  }
  function visuel(b, f, taille) {
    if (b.type === 'liste' || b.type === 'cases') return Object.assign(lignes(donneeDe(b, f), b.max || 6, b.attente), { dataset2: 1 });
    if (b.type === 'bandeau') { var m = donneeDe(b, f); return h('p', { class: 'w-bandeau' }, h('b', { text: nombreTxt(m.valeur) }), h('span', { text: m.texte || '' })); }
    var d = donneeDe(b, f), fn = b.type === 'dessin' ? function (w, H) { return J.dessins[b.dessin](w, H, b); } : function (w, H) { return J.dessinsBase[b.type](w, H, d); };
    return J.trace.toile(fn);
  }
  function widget(f, taille) {
    var c = lire(taille === 'petit' && f.widget.petit || f.widget.chiffre, f), v = nombreTxt(c.valeur);
    var el = h('button', { class: 'w w-' + taille + (c.attention ? ' attention' : '') + (c.rien ? ' rien' : ''), type: 'button', 'data-widget': f.id, 'aria-label': f.nom + '. ' + f.question + ' ' + v + ' ' + (c.unite || '') + '. ' + (c.texte || ''), title: f.question,
      onclick: function () { J.appli.partirDe(el); J.naviguer('#a-' + f.id); } });
    var tete = h('span', { class: 'w-nom', text: f.nom });
    var gros = h('span', { class: 'w-gros' + (/^[\d\s.,\/:°%+−-]+$/.test(v) ? '' : ' mot'), text: v }), unite = c.unite ? h('span', { class: 'w-unite', text: c.unite }) : null, phrase = c.texte ? h('span', { class: 'w-phrase', text: c.texte }) : null;
    if (c.rien) { el.appendChild(tete); el.appendChild(h('span', { class: 'w-phrase', text: c.texte || 'Rien' })); }
    else if (taille === 'petit') [tete, h('span', { class: 'w-bas' }, gros, unite || (gros.classList.contains('mot') ? phrase : null))].forEach(function (x) { el.appendChild(x); });
    else if (taille === 'moyen') { if (f.widget.moyen && /^(anneau|jauge)$/.test(f.widget.moyen.type) && f.widget.moyen.source === f.widget.chiffre) gros = unite = null; /* le dessin dit déjà le chiffre */
      el.appendChild(h('span', { class: 'w-dit' }, tete, h('span', { class: 'w-bas' }, h('span', { class: 'w-ligne' }, gros, unite), phrase))); if (f.widget.moyen) el.appendChild(h('span', { class: 'w-dessin' }, visuel(f.widget.moyen, f, taille))); }
    else {
      el.appendChild(h('span', { class: 'w-tete' }, tete, h('span', { class: 'w-ligne' }, gros, unite), phrase));
      (f.widget.grand || (f.widget.moyen ? [f.widget.moyen] : [])).forEach(function (b) { el.appendChild(h('span', { class: 'w-dessin' + (b.type === 'bandeau' ? ' fixe' : ''), style: b.type === 'bandeau' ? null : 'flex-grow:' + (b.part || 1) }, visuel(b, f, taille))); });
    }
    return el;
  }
  /* Ce qui change un widget : ses données, sa taille. Identique : on n'y touche pas. */
  function signature(f, taille) {
    var w = f.widget, l = [w.chiffre, w.petit, taille === 'moyen' && w.moyen && w.moyen.source].concat(taille === 'grand' ? (w.grand || []).map(function (b) { return b.source; }) : []), s = f.nom + f.question + taille + M.c + JSON.stringify(taille === 'moyen' ? w.moyen : w.grand);
    l.forEach(function (x) { if (x) s += JSON.stringify(lire(x, f, { source: x }), function (k, v) { return k === 't' || k === 'r' ? undefined : v; }); });
    [].concat(w.moyen || [], w.grand || []).forEach(function (b) { if (b.dessin) s += J.dessins[b.dessin] ? J.dessins[b.dessin](120, 120, b).length + ':' + hachage(J.dessins[b.dessin](120, 120, b)) : ''; if (b.suivi) s += JSON.stringify(J.donneesSuivi(b)); });
    return s;
  }
  function hachage(t) { var x = 5381; for (var i = 0; i < t.length; i++) x = ((x << 5) + x + t.charCodeAt(i)) | 0; return x; }

  function rendre(force) {
    if (!M) mesurer();
    if (J.modeActuel() !== 'accueil' && !force) return; // redessiné au retour
    var g = $('grille'), vus = {}, liste = J.v5().accueil.map(function (x) { var t = tailleReelle(x); return t ? { id: x.id, taille: t, cote: x.cote } : null; }).filter(Boolean);
    places = ranger(liste); nbPages = Math.max(1, places.reduce(function (m, p) { return Math.max(m, p.page + 1); }, 1));
    if (page >= nbPages) page = nbPages - 1;
    var pas = M.c + M.ecart;
    places.forEach(function (p, i) {
      var f = J.fiche(p.id), sig = signature(f, p.taille), e = els[p.id];
      if (!e || e.sig !== sig) { var n = widget(f, p.taille); if (e) e.el.replaceWith(n); else g.appendChild(n); e = els[p.id] = { el: n, sig: sig }; e.nouveau = true; }
      var x = p.cote ? M.W - M.cote + p.x * pas : M.marge + p.x * pas, y = M.haut + p.y * pas, st = e.el.style;
      st.left = x + 'px'; st.top = y + 'px'; st.width = p.l * M.c + (p.l - 1) * M.ecart + 'px'; st.height = p.h * M.c + (p.h - 1) * M.ecart + 'px'; st.order = i;
      e.el.hidden = p.page !== page; e.el.tabIndex = 0;
      e.el.classList.toggle('apercu', !!(J.entretien && J.entretien.montre(p.id)));
      vus[p.id] = true;
    });
    Object.keys(els).forEach(function (id) { if (!vus[id]) { els[id].el.remove(); delete els[id]; } });
    // Dessins : la taille est connue, on dessine tout de suite (pas d'image vide)
    places.forEach(function (p) { var e = els[p.id]; if (e.nouveau && !e.el.hidden) { Array.prototype.forEach.call(e.el.querySelectorAll('.toile'), function (t) { t.dessiner(); }); ajuster(e.el); e.nouveau = false; } });
    rendrePoints(); resume();
  }
  /* Rien de tronqué : une ligne de liste qui ne tient pas en entier disparaît, une phrase trop longue aussi */
  function ajuster(el) {
    Array.prototype.forEach.call(el.querySelectorAll('.w-lignes'), function (ul) { var bas = ul.parentNode.clientHeight; Array.prototype.forEach.call(ul.children, function (li) { li.hidden = false; }); while (ul.lastElementChild && ul.scrollHeight > bas + 1 && ul.children.length > 1) ul.removeChild(ul.lastElementChild); });
    var p = el.querySelector('.w-dit .w-phrase'); if (p && el.scrollHeight > el.clientHeight + 1) p.remove();
    var g = el.querySelector('.w-gros'); if (g) { g.style.fontSize = ''; for (var k = 0, t = parseFloat(getComputedStyle(g).fontSize); k < 14 && g.parentNode.scrollWidth > g.parentNode.clientWidth + 1; k++) { t *= 0.93; g.style.fontSize = Math.max(18, t) + 'px'; } }
  }

  /* ---------------- Les pages ---------------- */
  function rendrePoints() {
    var n = $('points'); n.hidden = nbPages < 2; if (n.children.length !== nbPages) { n.textContent = ''; for (var i = 0; i < nbPages; i++) (function (k) { n.appendChild(h('button', { type: 'button', 'aria-label': 'Page ' + (k + 1), title: 'Page ' + (k + 1), onclick: function () { aller(k); } })); })(i); }
    Array.prototype.forEach.call(n.children, function (b, k) { b.classList.toggle('actif', k === page); if (k === page) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  function aller(k) {
    k = Math.max(0, Math.min(nbPages - 1, k)); if (k === page) return;
    var sens = k > page ? 1 : -1; page = k; rendre();
    if ($('grille').animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) $('grille').animate([{ opacity: 0, transform: 'translateY(' + sens * 14 + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
  }

  /* ---------------- Le résumé : ma journée en une phrase (le résumé du matin contient la veille) ---------------- */
  function phraseDuJour() {
    var O = J.outilsSources, l = [], s = O.suite(api), c = O.controles(api)[0], v = O.nouvelles(api), mails = J.sources['mails.urgent'].lire(api).valeur, i = O.idees(api).length;
    if (s.t) l.push(s.t.titre + (s.t.heure && /^\d/.test(s.quand) ? ' à ' + s.t.heure.replace(':', ' h ').replace(' h 00', ' h') : s.quand.indexOf('Demain') === 0 ? ' demain' : ' à faire'));
    if (c) { var n = O.jours(api, c.jour); l.push('contrôle d’' + c.matiere.toLowerCase() + ' ' + J.dansJours(n)); }
    if (mails) l.push(api.pluriel(mails, 'mail important', 'mails importants'));
    if (l.length && c) l = l.map(function (x) { return x.replace(/contrôle d’([^aeiouhéè])/, 'contrôle de $1'); });
    var t = l.length ? api.majuscule(l.join(', ')) + '.' : 'Rien d’urgent.';
    t = t.replace(/(\d) /g, '$1\u00a0');
    if (new Date().getHours() < 12 && i) t += ' ' + api.majuscule(api.pluriel(i, 'idée', 'idées')) + ' de la nuit.';
    if (v.length) t += ' Veille : ' + v[0].titre.replace(/\s*:.*$/, '') + (v.length > 1 ? ' et ' + (v.length - 1) + ' de plus' : '') + '.';
    return t;
  }
  function resume() { var r = $('resume'); if (!r) return; var t = J.messageEtat && J.messageEtat() || phraseDuJour(); if (r.textContent !== t) r.textContent = t; }

  J.accueil = {
    rendre: function () { rendre(); }, placer: placer, resume: resume, aller: aller, page: function () { return page; }, pages: function () { return nbPages; },
    places: function () { return places; }, phraseDuJour: phraseDuJour,
    /* Chaque seconde : seuls les widgets « en direct » (machine) et l'heure de la journée changent */
    direct: (function () { var n = 0; return function () { if (++n % 3 === 0) rendre(); }; })(),
    /* Montrer la page où se trouve un widget */
    montrer: function (id) { rendre(true); var p = places.find(function (x) { return x.id === id; }); if (p) aller(p.page); return p; }
  };

  document.addEventListener('DOMContentLoaded', function () {
    var attente = 0;
    $('accueil').addEventListener('wheel', function (e) { var t = Date.now(); if (t < attente || Math.abs(e.deltaY) < 8) return; attente = t + 350; aller(page + (e.deltaY > 0 ? 1 : -1)); }, { passive: true });
    document.addEventListener('keydown', function (e) { if (J.modeActuel() !== 'accueil' || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.value) return; if (e.key === 'PageDown' || e.key === 'ArrowRight') { aller(page + 1); } else if (e.key === 'PageUp' || e.key === 'ArrowLeft') { aller(page - 1); } });
    // La hauteur du bas (résumé ou réponse) décide de la place de la sphère : jamais recouverte
    if (window.ResizeObserver) new ResizeObserver(function () { mesurer(); document.documentElement.style.setProperty('--bas-h', $('bas').offsetHeight + 'px'); }).observe($('bas'));
  });
})();
