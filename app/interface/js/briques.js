/* =====================================================================
   JARVIS · Les briques (V5) : les morceaux tout prêts d'un widget ou d'une mini-app
   ---------------------------------------------------------------------
   Une fiche (js/fiches.js) ne contient que des données : elle dit QUELLE brique
   montrer et AVEC QUELLE source (js/sources.js). Ici : comment chaque brique se dessine.
   Format complet, avec exemples : docs/FICHES.md.
     chiffre, jauge, anneau, courbe, barres, liste, cases, calendrier, notes, bouton
     + dessin (js/dessins.js) et module (une page de widgets/*.js)
   Une donnée a une forme simple :
     valeur : { valeur, unite, max, texte, attention }
     série  : { points: [{ nom, v, texte }], unite, actuel, cible }
     liste  : { lignes: [{ texte, detail, aller, attention, faite }], vide }
     jours  : { jours: { '2026-12-25': 'texte' }, vers: 'avant' | 'apres' }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, e = api.echapper;
  var BLEU = TEINTE.hex.bleu, DOUX = '#2B6E96', FIN = '#17384F', ORANGE = TEINTE.hex.orange, JAUNE = TEINTE.hex.jaune, TEXTE = '#EAF5FF', SECOND = '#A9C4DC';
  J.couleurs = { BLEU: BLEU, DOUX: DOUX, FIN: FIN, ORANGE: ORANGE, JAUNE: JAUNE, TEXTE: TEXTE, SECOND: SECOND };

  /* Une zone de dessin : fn(largeur, hauteur) → texte SVG. Elle se redessine si la taille change.
     Le texte garde donc toujours sa vraie taille (16 px au moins), jamais étiré. */
  function toile(fn, hauteur, classe) {
    var el = h('div', { class: 'toile' + (classe ? ' ' + classe : '') }), avant = '';
    if (hauteur) el.style.height = hauteur + 'px';
    el.dessiner = function () {
      var w = Math.floor(el.clientWidth), H = Math.floor(el.clientHeight);
      var k = J.mesures ? J.mesures().k : 1; if (k >= 1.12 && el.closest('#page')) k = 1; // là, toute la page grandit déjà
      var cle = w + 'x' + H + 'x' + k, lw = Math.floor(w / k), lH = Math.floor(H / k); // sur l'accueil, le dessin grandit comme les textes
      if (w < 8 || H < 8 || avant === cle) return;
      avant = cle;
      el.innerHTML = '<svg width="' + w + '" height="' + H + '" viewBox="0 0 ' + lw + ' ' + lH + '" aria-hidden="true">' + fn(lw, lH) + '</svg>';
    };
    if (window.ResizeObserver) { var o = new ResizeObserver(function () { if (!el.isConnected) { o.disconnect(); return; } el.dessiner(); }); o.observe(el); }
    return el;
  }
  function n1(x) { return x.toFixed(1); }
  function txt(x, y, t, o) {
    o = o || {};
    return '<text x="' + n1(x) + '" y="' + n1(y) + '" fill="' + (o.c || SECOND) + '" font-size="' + (o.t || 16) + '"' + (o.a ? ' text-anchor="' + o.a + '"' : '') + (o.mono ? ' font-family="JetBrains Mono, monospace"' : '') + (o.g ? ' font-weight="' + o.g + '"' : '') + '>' + e(t) + '</text>';
  }
  var dizaine = function (v) { return api.nombre(v, Math.abs(v) < 100 && v % 1 ? 1 : 0); };
  J.trace = { toile: toile, txt: txt, n1: n1, nombre: dizaine };

  /* ---------------- Dessins de base (texte SVG) ---------------- */
  var D = J.dessinsBase = {
    anneau: function (w, H, s) {
      var ep = Math.max(7, Math.min(w, H) * 0.075), R = Math.min(w, H) / 2 - ep / 2 - 2, cx = w / 2, cy = H / 2, C = 2 * Math.PI * R;
      var max = s.max || 100, k = Math.max(0, Math.min(1, (+s.valeur || 0) / max)), t = Math.min(R * 0.72, 64);
      return '<g fill="none" stroke-width="' + n1(ep) + '"><circle cx="' + cx + '" cy="' + cy + '" r="' + n1(R) + '" stroke="' + FIN + '"/>' +
        (k > 0 ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + n1(R) + '" stroke="' + (s.attention ? ORANGE : BLEU) + '" stroke-linecap="round" stroke-dasharray="' + n1(C * k) + ' ' + n1(C) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>' : '') + '</g>' +
        (s.sansTexte ? '' : txt(cx, cy + t * 0.35, dizaine(+s.valeur || 0), { a: 'middle', c: TEXTE, t: Math.max(18, t), g: 600 }));
    },
    jauge: function (w, H, s) {
      var y = H / 2, k = Math.max(0, Math.min(1, (+s.valeur || 0) / (s.max || 100)));
      return '<rect x="0" y="' + (y - 4) + '" width="' + w + '" height="8" rx="4" fill="' + FIN + '"/><rect x="0" y="' + (y - 4) + '" width="' + n1(Math.max(k ? 8 : 0, w * k)) + '" height="8" rx="4" fill="' + (s.attention ? ORANGE : BLEU) + '"/>';
    },
    courbe: function (w, H, s) {
      var p = s.points || []; if (!p.length) return '';
      var vs = p.map(function (x) { return x.v; }), min = s.min != null ? s.min : Math.min.apply(null, vs), max = s.max != null ? s.max : Math.max.apply(null, vs.concat(s.cible != null ? [s.cible] : []));
      if (max === min) { max += 1; min -= 1; }
      var axe = H >= 130, bas = axe ? H - 26 : H - 8, haut = 12, g = axe ? 44 : 6, d = w - 10;
      function X(i) { return p.length < 2 ? (g + d) / 2 : g + i * (d - g) / (p.length - 1); }
      function Y(v) { return bas - (v - min) / (max - min) * (bas - haut); }
      var pts = p.map(function (x, i) { return n1(X(i)) + ',' + n1(Y(x.v)); }).join(' '), der = p.length - 1, o = '';
      if (axe) {
        [min, max].forEach(function (v) { o += '<line x1="' + g + '" x2="' + d + '" y1="' + n1(Y(v)) + '" y2="' + n1(Y(v)) + '" stroke="' + FIN + '"/>' + txt(g - 8, Y(v) + 5, dizaine(v), { a: 'end' }); });
        o += txt(g, H - 4, p[0].nom || '') + (p.length > 1 ? txt(d, H - 4, p[der].nom || '', { a: 'end' }) : '');
      }
      if (s.cible != null) o += '<line x1="' + g + '" x2="' + d + '" y1="' + n1(Y(s.cible)) + '" y2="' + n1(Y(s.cible)) + '" stroke="' + SECOND + '" stroke-dasharray="4 5"/>';
      o += '<polygon points="' + n1(X(0)) + ',' + bas + ' ' + pts + ' ' + n1(X(der)) + ',' + bas + '" fill="' + BLEU + '" fill-opacity=".10"/><polyline points="' + pts + '" fill="none" stroke="' + BLEU + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
        '<circle cx="' + n1(X(der)) + '" cy="' + n1(Y(p[der].v)) + '" r="4.5" fill="' + TEXTE + '"/>';
      var pas = p.length > 1 ? (d - g) / (p.length - 1) : d - g;
      p.forEach(function (x, i) { var x1 = Math.max(0, X(i) - pas / 2), x2 = Math.min(w, X(i) + pas / 2); o += '<rect class="cible" x="' + n1(x1) + '" y="0" width="' + n1(x2 - x1) + '" height="' + H + '" fill="transparent" data-i="' + e((x.nom ? x.nom + ' : ' : '') + dizaine(x.v) + (s.unite ? ' ' + s.unite : '')) + '"/>'; });
      return o;
    },
    barres: function (w, H, s) {
      var p = s.points || []; if (!p.length) return '';
      var noms = p.some(function (x) { return x.nom; }) && w / p.length >= 17 && H >= 70, bas = noms ? H - 24 : H - 2, valeurs = H >= 130 && w / p.length >= 34, haut = valeurs ? 24 : 4;
      var max = Math.max.apply(null, p.map(function (x) { return x.v; }).concat([s.cible || 0, 0.0001])), pas = w / p.length, l = Math.min(26, pas - Math.max(2, pas * 0.3)), act = s.actuel == null ? p.length - 1 : s.actuel, o = '';
      if (s.cible) o += '<line x1="0" x2="' + w + '" y1="' + n1(bas - s.cible / max * (bas - haut)) + '" y2="' + n1(bas - s.cible / max * (bas - haut)) + '" stroke="' + SECOND + '" stroke-dasharray="4 5"/>';
      p.forEach(function (x, i) {
        var hh = Math.max(x.v > 0 ? 4 : 2, x.v / max * (bas - haut)), cx = pas * (i + 0.5), r = Math.min(4, hh, l / 2), c = x.attention ? ORANGE : i === act ? BLEU : DOUX;
        o += x.v > 0 ? '<path d="M' + n1(cx - l / 2) + ' ' + bas + 'V' + n1(bas - hh + r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'H' + n1(cx + l / 2 - r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + bas + 'Z" fill="' + c + '"/>' : '<rect x="' + n1(cx - l / 2) + '" y="' + (bas - 2) + '" width="' + n1(l) + '" height="2" fill="' + FIN + '"/>';
        if (valeurs && x.v > 0) o += txt(cx, bas - hh - 7, dizaine(x.v), { a: 'middle', c: i === act ? TEXTE : SECOND });
        if (noms) o += txt(cx, H - 5, x.nom, { a: 'middle', c: i === act ? TEXTE : SECOND });
        o += '<rect class="cible" x="' + n1(pas * i) + '" y="0" width="' + n1(pas) + '" height="' + H + '" fill="transparent" data-i="' + e((x.texte || x.nom ? (x.texte || x.nom) + ' : ' : '') + dizaine(x.v) + (s.unite ? ' ' + s.unite : '')) + '"/>';
      });
      return o;
    },
    /* Cinq semaines : les 28 derniers jours (vers: 'avant') ou les 4 semaines à venir (vers: 'apres') */
    calendrier: function (w, H, s) {
      var a = api.versJour(api.auj()), decal = (a.getDay() + 6) % 7, sem = s.semaines || (H < 140 ? 3 : 5), debut = s.vers === 'avant' ? -decal - 7 * (sem - 1) : -decal, tete = H >= 110 ? 22 : 0;
      var c = Math.min(w / 7, (H - tete) / sem), x0 = (w - c * 7) / 2, o = '', g = Math.max(2, c * 0.08), num = c >= 26;
      if (tete) 'LMMJVSD'.split('').forEach(function (l, i) { o += txt(x0 + c * (i + 0.5), 15, l, { a: 'middle' }); });
      for (var i = 0; i < sem * 7; i++) {
        var j = api.auj(debut + i), x = x0 + (i % 7) * c + g / 2, y = tete + Math.floor(i / 7) * c + g / 2, m = s.jours && s.jours[j], auj = debut + i === 0, l = c - g;
        o += '<rect x="' + n1(x) + '" y="' + n1(y) + '" width="' + n1(l) + '" height="' + n1(l) + '" rx="' + n1(Math.min(8, l * 0.24)) + '" fill="' + (m ? (s.alerte && s.alerte[j] ? JAUNE : BLEU) : '#0A1B29') + '"' + (auj ? ' stroke="' + TEXTE + '" stroke-width="1.5"' : '') + (m || s.toucher ? ' class="cible" data-i="' + e(api.jourMoyen(j) + (m && m !== 1 ? ' : ' + m : '')) + '"' : '') + ' data-jour="' + j + '"/>';
        if (num) o += '<g pointer-events="none">' + txt(x + l / 2, y + l / 2 + 6, String(+j.slice(8)), { a: 'middle', c: m ? '#03121D' : debut + i < 0 && s.vers !== 'avant' ? '#5C7A92' : SECOND, g: m ? 700 : 500 }) + '</g>';
      }
      return o;
    }
  };

  /* Le même graphique, pour la page d'un module : J.graphe('barres', { points: […] }, 190) */
  J.graphe = function (type, donnees, hauteur) { return toile(function (w, H) { return D[type](w, H, donnees); }, hauteur || 190); };

  /* ---------------- Les briques ---------------- */
  function vide(t) { return h('p', { class: 'vide', text: t || 'Rien pour le moment.' }); }
  function ligneListe(x) {
    var c = [h('span', { class: 'l-texte' }, h('b', { text: x.texte }), x.detail ? h('span', { text: x.detail }) : null), x.valeur != null ? h('span', { class: 'l-valeur', text: x.valeur }) : null];
    var cl = 'ligne' + (x.attention ? ' attention' : '') + (x.faite ? ' faite' : '');
    return h('li', {}, x.aller || x.clic ? h('button', { class: cl, type: 'button', onclick: x.clic || function () { J.naviguer(x.aller); } }, c) : h('div', { class: cl }, c));
  }
  /* Saisie directe d'un nombre (une brique « suivi » : dépenses, poids, pages lues…) */
  function saisieSuivi(b) {
    var s = J.suivi(b), v = h('input', { type: 'number', step: 'any', inputmode: 'decimal', placeholder: s.unite || 'Nombre', 'aria-label': 'Valeur' + (s.unite ? ' (' + s.unite + ')' : ''), required: true }), t = h('input', { type: 'text', maxlength: '40', placeholder: 'Quoi ?', 'aria-label': 'Quoi' });
    return h('form', { class: 'saisie', onsubmit: function (ev) {
      ev.preventDefault();
      var x = parseFloat(String(v.value).replace(',', '.')); if (isNaN(x)) return;
      s.valeurs.push({ id: api.uid(), t: Date.now(), v: x, texte: t.value.trim() });
      api.journal('suivi', 'Valeur ajoutée : ' + b.titre); api.rafraichir();
    } }, v, t, h('button', { class: 'btn', type: 'submit', text: 'Ajouter' }));
  }
  /* Une série à la main montre aussi ses dernières lignes (à corriger d'un clic) */
  function lignesSuivi(b, n) {
    var s = J.suivi(b);
    return h('ul', { class: 'lignes' }, s.valeurs.slice(-(n || 4)).reverse().map(function (x) {
      return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: x.texte || api.jourMoyen(api.jourDe(x.t)) }), x.texte ? h('span', { text: api.jourMoyen(api.jourDe(x.t)) }) : null),
        h('span', { class: 'l-valeur', text: api.nombre(x.v, 2) + (s.unite ? ' ' + s.unite : '') }),
        h('button', { class: 'croix', type: 'button', title: 'Retirer', 'aria-label': 'Retirer cette valeur', text: '×', onclick: function () { s.valeurs = s.valeurs.filter(function (y) { return y !== x; }); api.rafraichir(); } })));
    }));
  }
  function graphique(type, hauteur) {
    return function (b, s) {
      var corps = [], vals = s.points || [];
      if (b.suivi) corps.push(vals.length ? h('div', { class: 'total' }, h('b', { text: api.nombre(s.total, 2) }), h('span', { text: (s.unite ? s.unite + ' ' : '') + (s.mesure || 'ce mois') })) : h('p', { class: 'discret', text: 'Rien encore.' }));
      corps.push(vals.length ? toile(function (w, H) { return D[type](w, H, s); }, b.hauteur || hauteur) : b.suivi ? null : vide(s.vide));
      if (b.suivi) corps.push(saisieSuivi(b), lignesSuivi(b));
      return corps;
    };
  }
  var B = J.briques = {
    chiffre: { nom: 'Chiffre', dit: 'un chiffre', forme: 'valeur', rendre: function (b, s) {
      return [h('div', { class: 'gros' + (s.attention ? ' attention' : '') }, h('b', { text: String(s.valeur == null ? '–' : typeof s.valeur === 'number' ? api.nombre(s.valeur, s.valeur % 1 ? 1 : 0) : s.valeur) }), s.unite ? h('span', { text: s.unite }) : null), s.texte ? h('p', { class: 'dit', text: s.texte }) : null, b.suivi ? saisieSuivi(b) : null, b.suivi ? lignesSuivi(b, 3) : null];
    } },
    jauge: { nom: 'Jauge', dit: 'une jauge', forme: 'valeur', rendre: function (b, s) {
      return [h('div', { class: 'gros petit' }, h('b', { text: api.nombre(+s.valeur || 0, 0) }), h('span', { text: s.unite || (s.max && s.max !== 100 ? 'sur ' + api.nombre(s.max, 0) : '%') })), toile(function (w, H) { return D.jauge(w, H, s); }, 18), s.texte ? h('p', { class: 'dit', text: s.texte }) : null, b.suivi ? saisieSuivi(b) : null];
    } },
    anneau: { nom: 'Anneau', dit: 'un anneau', forme: 'valeur', rendre: function (b, s) {
      return [toile(function (w, H) { return D.anneau(w, H, s); }, b.hauteur || 170), s.texte ? h('p', { class: 'dit centre', text: s.texte }) : null, b.suivi ? saisieSuivi(b) : null];
    } },
    courbe: { nom: 'Courbe', dit: 'une courbe', forme: 'serie', rendre: graphique('courbe', 190) },
    barres: { nom: 'Barres', dit: 'des barres', forme: 'serie', rendre: graphique('barres', 190) },
    liste: { nom: 'Liste', dit: 'une liste', forme: 'liste', rendre: function (b, s) {
      return [s.lignes && s.lignes.length ? h('ul', { class: 'lignes' }, s.lignes.slice(0, b.max || 30).map(ligneListe)) : vide(s.vide), b.libre ? ajoutSimple(b, 'Ajouter une ligne') : null];
    } },
    cases: { nom: 'Cases à cocher', dit: 'des cases à cocher', forme: 'cases', rendre: function (b, s) {
      return [s.lignes.length ? h('ul', { class: 'lignes cases' }, s.lignes.map(function (x) {
        return h('li', {}, h('label', { class: 'ligne' + (x.faite ? ' faite' : '') + (x.attention ? ' attention' : '') }, h('input', { type: 'checkbox', checked: !!x.faite, onchange: function () { s.cocher(x); } }), h('span', { class: 'l-texte' }, h('b', { text: x.texte }), x.detail ? h('span', { text: x.detail }) : null),
          s.retirer ? h('button', { class: 'croix', type: 'button', title: 'Retirer', 'aria-label': 'Retirer : ' + x.texte, text: '×', onclick: function (ev) { ev.preventDefault(); s.retirer(x); } }) : null));
      })) : vide(s.vide || 'Rien à faire.'), s.ajouter ? h('form', { class: 'saisie', onsubmit: function (ev) {
        ev.preventDefault(); var c = ev.target.elements[0], v = c.value.trim(); if (!v) return; c.value = ''; s.ajouter(v);
        var id = ev.target.id; setTimeout(function () { var f = id && document.getElementById(id); if (f) f.elements[0].focus({ preventScroll: true }); }, 0);
      }, id: 'ajout-' + b.id }, h('input', { type: 'text', maxlength: '120', placeholder: s.invite || 'Ajouter', 'aria-label': s.invite || 'Ajouter' }), h('button', { class: 'btn', type: 'submit', text: 'Ajouter' })) : null];
    } },
    calendrier: { nom: 'Calendrier', dit: 'un calendrier', forme: 'jours', rendre: function (b, s) {
      if (b.suivi) s.toucher = true;
      var t = toile(function (w, H) { return D.calendrier(w, H, s); }, b.hauteur || 236);
      if (b.suivi) { t.classList.add('touchable'); t.addEventListener('click', function (ev) { var j = ev.target.getAttribute && ev.target.getAttribute('data-jour'); if (j && j <= api.auj()) { J.basculerJour(b, j); api.rafraichir(); } }); }
      return [t, s.texte ? h('p', { class: 'dit', text: s.texte }) : null];
    } },
    notes: { nom: 'Notes', dit: 'des notes', forme: 'notes', rendre: function (b, s) {
      return [s.lignes.length ? h('ul', { class: 'lignes' }, s.lignes.slice(0, b.max || 8).map(ligneListe)) : vide('Aucune note.'), s.ajouter ? h('form', { class: 'saisie', onsubmit: function (ev) { ev.preventDefault(); var v = ev.target.elements[0].value.trim(); if (v) s.ajouter(v); } },
        h('input', { type: 'text', maxlength: '300', placeholder: 'Écrire une note', 'aria-label': 'Écrire une note' }), h('button', { class: 'btn', type: 'submit', text: 'Noter' })) : null];
    } },
    bouton: { nom: 'Bouton', dit: 'un bouton', forme: 'action', rendre: function (b) {
      return [h('button', { class: 'btn plein', type: 'button', text: b.texte || b.titre, onclick: function () { if (b.phrase) J.envoyer(b.phrase); else if (b.aller) J.naviguer(b.aller); } })];
    } },
    dessin: { nom: 'Dessin', dit: 'un dessin', forme: 'dessin', rendre: function (b) { return [toile(function (w, H) { return J.dessins[b.dessin](w, H, b); }, b.hauteur || 220, b.dessin)]; } }
  };
  function ajoutSimple(b, invite) {
    return h('form', { class: 'saisie', onsubmit: function (ev) { ev.preventDefault(); var v = ev.target.elements[0].value.trim(); if (!v) return; J.suivi(b).valeurs.push({ id: api.uid(), t: Date.now(), v: 0, texte: v }); api.rafraichir(); } }, h('input', { type: 'text', maxlength: '120', placeholder: invite, 'aria-label': invite }), h('button', { class: 'btn', type: 'submit', text: 'Ajouter' }));
  }

  /* --- Les nombres saisis à la main : d.suivis[idBrique] = { unite, valeurs: [{ id, t, v, texte }] } --- */
  J.suivi = function (b) { var d = api.d; if (!d.suivis[b.id]) d.suivis[b.id] = { unite: b.unite || '', valeurs: [] }; return d.suivis[b.id]; };
  J.basculerJour = function (b, jour) {
    var s = J.suivi(b), deja = s.valeurs.filter(function (x) { return api.jourDe(x.t) === jour; });
    if (deja.length) s.valeurs = s.valeurs.filter(function (x) { return deja.indexOf(x) < 0; }); else { var q = api.versJour(jour); q.setHours(12); s.valeurs.push({ id: api.uid(), t: q.getTime(), v: 1, texte: '' }); }
  };
  /* Un suivi, vu comme une série, une valeur, une liste ou un calendrier */
  J.donneesSuivi = function (b) {
    var s = J.suivi(b), t = b.type, v = s.valeurs, u = s.unite;
    if (t === 'calendrier') { var js = {}; v.forEach(function (x) { js[api.jourDe(x.t)] = 1; }); return { jours: js, vers: 'avant', texte: 'Touche un jour pour le cocher.' }; }
    if (t === 'liste') return { lignes: v.map(function (x) { return { texte: x.texte || api.nombre(x.v, 2) }; }), vide: 'Aucune ligne.' };
    if (t === 'cases') return { lignes: v.map(function (x) { return { id: x.id, texte: x.texte, faite: !!x.v }; }), cocher: function (x) { var y = v.find(function (z) { return z.id === x.id; }); y.v = y.v ? 0 : 1; api.rafraichir(); }, retirer: function (x) { s.valeurs = v.filter(function (z) { return z.id !== x.id; }); api.rafraichir(); }, ajouter: function (q) { v.push({ id: api.uid(), t: Date.now(), v: 0, texte: q }); api.rafraichir(); } };
    var mois = api.auj().slice(0, 7), total = v.filter(function (x) { return api.jourDe(x.t).slice(0, 7) === mois; }).reduce(function (a, x) { return a + x.v; }, 0), der = v[v.length - 1];
    if (t === 'chiffre' || t === 'jauge' || t === 'anneau') return { valeur: b.mesure === 'dernier' ? (der ? der.v : 0) : total, unite: u, max: b.max, texte: b.mesure === 'dernier' ? 'Dernière valeur' : 'Ce mois' };
    if (b.mesure === 'dernier' || t === 'courbe') return { points: v.slice(-20).map(function (x) { return { nom: api.jourCourt(api.jourDe(x.t)), v: x.v }; }), unite: u, total: der ? der.v : 0, mesure: 'dernière valeur' };
    // Barres : une par semaine, les 6 dernières
    var pts = [], lundi = (api.versJour(api.auj()).getDay() + 6) % 7;
    for (var k = 5; k >= 0; k--) { var a = api.auj(-lundi - 7 * k), z = api.auj(-lundi - 7 * k + 6); pts.push({ nom: k ? 'S−' + k : 'S', texte: k ? api.pluriel(k, 'semaine plus tôt', 'semaines plus tôt') : 'Cette semaine', v: Math.round(v.filter(function (x) { var j = api.jourDe(x.t); return j >= a && j <= z; }).reduce(function (q, x) { return q + x.v; }, 0) * 100) / 100 }); }
    return { points: v.length ? pts : [], unite: u, total: total };
  };

  /* La donnée d'une brique : sa source nommée, son suivi à la main, ou une donnée écrite dans la fiche */
  J.donnees_brique = function (b, fiche) {
    if (b.suivi) return J.donneesSuivi(b);
    if (b.source) { var s = J.sources[b.source]; return s ? s.lire(api, fiche, b) || {} : { vide: 'Cette donnée est éteinte. Rallume sa brique dans le Catalogue.', valeur: '–', texte: 'Donnée éteinte', lignes: [], points: [], jours: {} }; }
    return b.donnees || {};
  };
  /* Une brique complète, dans une mini-app */
  J.rendreBrique = function (b, fiche) {
    var T = B[b.type]; if (!T) return h('section', { class: 'brique' }, vide('Brique inconnue : ' + b.type));
    var el = h('section', { class: 'brique l' + (b.largeur || 1) + (b.nu ? ' nue' : ''), 'data-brique': b.id });
    if (b.titre) el.appendChild(h('h2', { text: b.titre }));
    var corps; try { corps = T.rendre(b, b.type === 'dessin' || b.type === 'bouton' ? null : J.donnees_brique(b, fiche)); } catch (err) { console.error(err); corps = [vide('Cette brique a un problème.')]; }
    (corps || []).forEach(function (x) { if (x) el.appendChild(x); });
    return el;
  };

  /* ---------------- Briques posées comme un mur : une brique basse ne laisse pas de trou sous elle ---------------- */
  var vues = window.ResizeObserver ? new ResizeObserver(function (l) { l.forEach(function (x) { poser(x.target); }); }) : null;
  function poser(b) { if (!b.isConnected) { vues.unobserve(b); return; } var r = 'span ' + (Math.ceil(b.offsetHeight) + 16); if (b.style.gridRowEnd !== r) b.style.gridRowEnd = r; }
  function maconner() { Array.prototype.forEach.call(document.querySelectorAll('#page .briques > *'), function (b) { if (b._pose) return; b._pose = true; poser(b); vues.observe(b); }); }
  document.addEventListener('DOMContentLoaded', function () { if (vues) new MutationObserver(maconner).observe(document.getElementById('page'), { childList: true, subtree: true }); });

  /* ---------------- Une bulle pour tous les dessins (attribut data-i) ---------------- */
  document.addEventListener('pointermove', function (ev) {
    var b = document.getElementById('infobulle'), c = ev.target.getAttribute && ev.target.getAttribute('data-i');
    if (!c) { if (!b.hidden) b.hidden = true; return; }
    if (b.textContent !== c) b.textContent = c;
    b.hidden = false;
    b.style.transform = 'translate(' + Math.round(Math.max(8, Math.min(innerWidth - b.offsetWidth - 8, ev.clientX - b.offsetWidth / 2))) + 'px,' + Math.round(Math.max(8, ev.clientY - b.offsetHeight - 14)) + 'px)';
  }, { passive: true });
})();
