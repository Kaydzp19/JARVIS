/* =====================================================================
   JARVIS · Forme (V5) : le score, les muscles, la séance du jour, l'import CSV
   ---------------------------------------------------------------------
   TOUT est calculé ici, par du code simple, à partir de tes séances et de tes nuits.
   C'est un repère pour s'organiser, pas un avis médical.
     Fatigue d'un muscle = somme des séances (part du muscle × effort), qui baisse avec les heures.
     Récupération = 100 − fatigue.   85 et plus : récupéré · 60 à 84 : en cours · moins : fatigué.
     Score = 40 % sommeil (3 dernières nuits, sur 8 h) + 40 % muscles + 20 % énergie.
   Aucune application extérieure : les séances sont saisies à la main ou lues dans un fichier CSV.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.couleurs, T = J.trace;

  // muscle : [nom, phrase]
  var MUSCLES = { pectoraux: 'Pectoraux', epaules: 'Épaules', bras: 'Bras', dos: 'Dos', abdos: 'Abdos', lombaires: 'Bas du dos', fessiers: 'Fessiers', cuisses: 'Cuisses', ischios: 'Arrière des cuisses', mollets: 'Mollets' };
  // séance → part de chaque muscle (0 à 1)
  var CHARGES = {
    'course': { cuisses: 0.8, ischios: 0.7, mollets: 1, fessiers: 0.5 }, 'haut du corps': { pectoraux: 1, epaules: 0.8, bras: 0.9, dos: 0.9, abdos: 0.2 }, 'jambes': { cuisses: 1, ischios: 0.9, fessiers: 1, mollets: 0.5, lombaires: 0.3 },
    'gainage': { abdos: 1, lombaires: 0.8, epaules: 0.2 }, 'marche': { mollets: 0.4, cuisses: 0.3 }, 'velo': { cuisses: 0.8, mollets: 0.5, fessiers: 0.4 }, 'natation': { dos: 0.8, epaules: 0.9, bras: 0.5, abdos: 0.3 }
  };
  // ce qu'on peut faire, et les muscles qu'il faut frais
  var SEANCES = [['Haut du corps', ['pectoraux', 'epaules', 'bras', 'dos']], ['Jambes', ['cuisses', 'ischios', 'fessiers', 'mollets']], ['Course', ['cuisses', 'mollets', 'ischios']], ['Gainage', ['abdos', 'lombaires']]];

  function charge(type) { var n = api.normal(type), k = Object.keys(CHARGES).find(function (x) { return n.indexOf(x) >= 0; }); return k ? CHARGES[k] : { cuisses: 0.3, epaules: 0.3, abdos: 0.3 }; }
  function heuresDepuis(jour) { var x = api.versJour(jour); x.setHours(18); return Math.max(1, (Date.now() - x.getTime()) / 3600000); }
  function recuperation() {
    var f = {}; Object.keys(MUSCLES).forEach(function (m) { f[m] = 0; });
    api.d.sport.forEach(function (s) { var hh = heuresDepuis(s.jour), c = charge(s.type); if (hh > 200) return; Object.keys(c).forEach(function (m) { f[m] += c[m] * s.effort / 10 * 1.2 * Math.exp(-hh / 36); }); });
    Object.keys(f).forEach(function (m) { f[m] = Math.round(Math.max(0, 1 - f[m]) * 100); });
    return f;
  }
  function etatDe(r) { return r >= 85 ? ['récupéré', C.BLEU] : r >= 60 ? ['en cours', C.DOUX] : ['fatigué', C.ORANGE]; }
  function moyenne(l) { return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : 0; }
  function nuits(n) { var l = []; for (var i = 0; i < n; i++) { var x = api.d.forme[api.auj(-i)]; if (x) l.push(x.sommeil); } return l; }
  function score(decal) {
    decal = decal || 0;
    var l = [], en = null; for (var i = decal; i < decal + 3; i++) { var x = api.d.forme[api.auj(-i)]; if (x) { l.push(x.sommeil); if (en == null) en = x.energie; } }
    if (!l.length) return null;
    var som = Math.min(100, moyenne(l) / 8 * 100), r = recuperation(), mus = decal ? 85 : moyenne(Object.keys(r).map(function (m) { return r[m]; })), ener = (en || 3) * 20;
    return { score: Math.round(som * 0.4 + mus * 0.4 + ener * 0.2), sommeil: Math.round(som), muscles: Math.round(mus), energie: ener, heures: moyenne(l) };
  }
  /* Quoi faire aujourd'hui : la séance dont les muscles sont les plus frais, la moins récente en cas d'égalité */
  function conseil() {
    var a = api.auj(), faite = api.d.sport.find(function (s) { return s.jour === a; }), s = score(), r = recuperation();
    if (faite) return { titre: 'Séance faite', detail: faite.type + ', ' + faite.minutes + ' min', faite: true };
    if (!s) return { titre: 'À toi', detail: 'Note ta nuit pour commencer' };
    if (s.score < 45) return { titre: 'Repos', detail: 'Marche douce, rien de plus' };
    var l = SEANCES.map(function (x) {
      var der = api.d.sport.filter(function (y) { return api.normal(y.type) === api.normal(x[0]); }).reduce(function (m, y) { return y.jour > m ? y.jour : m; }, '2000-01-01');
      var jours = Math.min(10, Math.round((api.versJour(a) - api.versJour(der)) / 86400000));
      return { nom: x[0], v: moyenne(x[1].map(function (m) { return r[m]; })) + jours * 1.6 };
    }).sort(function (x, y) { return y.v - x.v; });
    var effort = s.score < 65 ? 'effort léger' : s.score < 80 ? 'effort modéré' : 'effort normal';
    return { titre: l[0].nom, detail: effort, minutes: s.score < 65 ? 30 : 45 };
  }
  function explication() {
    var s = score(); if (!s) return 'Note ta nuit : le score se calcule tout seul.';
    var p = [['le sommeil (' + api.nombre(s.heures, 1) + ' h par nuit)', s.sommeil], ['les muscles encore fatigués', s.muscles], ['l’énergie du jour', s.energie]].sort(function (a, b) { return a[1] - b[1]; })[0];
    return p[1] >= 80 ? 'Tout est au vert : sommeil, muscles et énergie.' : 'Ce qui le fait baisser : ' + p[0] + '.';
  }
  function septJours() {
    var pts = []; for (var i = 6; i >= 0; i--) { var j = api.auj(-i), m = api.d.sport.filter(function (s) { return s.jour === j; }); pts.push({ nom: 'DLMMJVS'[api.versJour(j).getDay()], texte: m.length ? m.map(function (x) { return x.type; }).join(', ') : api.jourMoyen(j), v: m.reduce(function (a, x) { return a + x.minutes; }, 0) }); }
    return pts;
  }
  J.forme = { MUSCLES: MUSCLES, recuperation: recuperation, etatDe: etatDe, score: score, conseil: conseil, explication: explication, septJours: septJours, lireCsv: lireCsv };

  /* ---------------- La silhouette (dessinée par le code, une moitié et son reflet) ---------------- */
  var CORPS = 'M100 66 L109 68 C112 77 122 80 134 84 C148 84 157 94 158 110 L161 146 C165 164 169 184 171 206 L173 226 C174 237 164 238 162 228 L156 206 C151 186 147 168 145 150 L137 122 C136 142 130 160 128 178 C127 192 132 204 133 216 C138 240 138 268 133 296 C131 310 134 326 133 344 C132 366 127 386 125 404 L130 420 L110 420 L112 404 C108 384 106 364 108 344 C109 328 108 312 106 298 C103 276 101 252 100 226 Z';
  var DEVANT = { epaules: ['M134 85 C148 85 156 95 157 110 C150 112 142 109 137 101 Z'], pectoraux: ['M102 89 C112 85 126 87 133 95 C136 108 130 118 118 120 C110 121 104 118 102 114 Z'], bras: ['M141 113 C148 115 154 115 158 113 L160 142 C154 148 149 148 146 143 Z'],
    abdos: ['M102 124 L117 124 C121 140 121 170 117 196 L102 214 Z', 'M121 124 L134 121 C134 142 129 160 126 178 L121 192 C124 170 124 144 121 124 Z'], cuisses: ['M105 232 L131 222 C136 244 136 270 130 294 C124 302 114 302 109 294 C105 272 103 250 105 232 Z'], mollets: ['M112 318 C118 312 128 314 131 324 C132 346 128 370 123 388 L115 388 C110 364 109 340 112 318 Z'] };
  var DERRIERE = { epaules: DEVANT.epaules, dos: ['M102 72 L109 74 C113 82 126 85 133 91 L134 118 C132 140 126 154 118 166 L102 158 Z'], bras: DEVANT.bras, lombaires: ['M102 164 L117 171 C120 184 124 194 126 204 L102 208 Z'], fessiers: ['M102 212 L131 208 C138 224 136 244 126 250 C114 254 104 250 102 244 Z'],
    ischios: ['M106 258 C114 260 126 258 133 252 C135 272 132 288 128 300 L110 300 C107 286 105 270 106 258 Z'], mollets: ['M109 316 C116 308 128 308 132 320 C135 342 129 358 124 370 L113 370 C108 352 107 332 109 316 Z'] };
  function moitie(muscles, r, choisi) {
    return '<path d="' + CORPS + '" fill="#0A1C2B" stroke="#25587A" stroke-width="1.2"/>' + Object.keys(muscles).map(function (m) {
      var e = etatDe(r[m]); return muscles[m].map(function (p) { return '<path class="muscle cible" data-muscle="' + m + '" data-i="' + MUSCLES[m] + ' : ' + e[0] + ', ' + r[m] + ' %" d="' + p + '" fill="' + e[1] + '" fill-opacity="' + (choisi && choisi !== m ? 0.35 : 0.92) + '"/>'; }).join('');
    }).join('');
  }
  function figure(muscles, x, y, k, r, choisi) {
    var m = moitie(muscles, r, choisi);
    return '<g transform="translate(' + T.n1(x) + ' ' + T.n1(y) + ') scale(' + k.toFixed(4) + ')"><ellipse cx="100" cy="32" rx="19" ry="24" fill="#0A1C2B" stroke="#25587A" stroke-width="1.2"/><rect x="91" y="53" width="18" height="18" fill="#0A1C2B"/>' + m + '<g transform="translate(200 0) scale(-1 1)">' + m + '</g></g>';
  }
  J.dessins['forme.corps'] = function (w, H, b) {
    var r = recuperation(), deux = w / H > 0.72 && !b.seul, noms = deux && H > 300, base = noms ? 26 : 0, k = Math.min((H - base) / 428, w / (deux ? 320 : 156)), o = '';
    if (!deux) return figure(DEVANT, w / 2 - 100 * k, (H - 428 * k) / 2, k, r);
    var x1 = w / 2 - 80 * k, x2 = w / 2 + 80 * k, y = (H - base - 428 * k) / 2;
    o = figure(DEVANT, x1 - 100 * k, y, k, r, b.choisi) + figure(DERRIERE, x2 - 100 * k, y, k, r, b.choisi);
    if (noms) o += T.txt(x1, H - 6, 'Devant', { a: 'middle' }) + T.txt(x2, H - 6, 'Dos', { a: 'middle' });
    return o;
  };
  /* Widget en grand : la silhouette à gauche, les 7 derniers jours à droite */
  J.dessins['forme.accueil'] = function (w, H) {
    var g = w * 0.36, r = recuperation(), k = Math.min(H / 428, g / 156), pts = septJours(), droite = w - g - 14, bas = H * 0.62;
    return figure(DEVANT, g / 2 - 100 * k, (H - 428 * k) / 2, k, r) + '<g transform="translate(' + T.n1(g + 14) + ' ' + T.n1((H - bas) / 2) + ')">' + J.dessinsBase.barres(droite, bas, { points: pts, unite: 'min' }) + '</g>';
  };

  /* ---------------- Import CSV : jour ; séance ; minutes ; effort (1 à 10) ---------------- */
  function lireCsv(texte) {
    var res = [], refus = 0;
    String(texte).split(/\r?\n/).forEach(function (l, i) {
      if (!l.trim()) return;
      var c = l.split(l.indexOf(';') >= 0 ? ';' : ',').map(function (x) { return x.trim().replace(/^"|"$/g, ''); });
      var m = c[0].match(/^(\d{4})-(\d{2})-(\d{2})/) || (function (x) { return x && [0, x[3], x[2], x[1]]; })(c[0].match(/^(\d{2})\/(\d{2})\/(\d{4})/)), min = parseInt(c[2], 10);
      if (!m || !c[1] || !(min > 0 && min <= 600)) { if (i) refus++; return; } // la première ligne est souvent celle des titres
      res.push({ jour: m[1] + '-' + m[2] + '-' + m[3], type: api.majuscule(api.couper(c[1], 24)), minutes: min, effort: Math.max(1, Math.min(10, parseInt(c[3], 10) || 5)) });
    });
    return { seances: res, refus: refus };
  }
  function importer(texte) {
    var x = lireCsv(texte), n = 0;
    x.seances.forEach(function (s) {
      if (api.d.sport.some(function (y) { return y.jour === s.jour && api.normal(y.type) === api.normal(s.type) && y.minutes === s.minutes; })) return;
      api.d.sport.push({ id: api.uid(), jour: s.jour, type: s.type, minutes: s.minutes, effort: s.effort, ressenti: '' }); n++;
    });
    if (n) { api.journal('sport', api.pluriel(n, 'séance importée', 'séances importées')); api.rafraichir(); }
    api.dire(n ? api.pluriel(n, 'séance importée', 'séances importées') + '.' : 'Aucune nouvelle séance dans ce fichier.');
    return n;
  }
  J.forme.importer = importer;

  /* ---------------- Les onglets de la mini-app ---------------- */
  function legende() { return h('div', { class: 'legende' }, [['Récupéré', C.BLEU], ['En cours', C.DOUX], ['Fatigué', C.ORANGE]].map(function (x) { return h('span', {}, h('i', { style: 'background:' + x[1] }), x[0]); })); }
  J.legendeCorps = legende;
  function formSeance(court) {
    var type = h('select', { 'aria-label': 'Séance' }, ['Haut du corps', 'Jambes', 'Course', 'Gainage', 'Marche rapide', 'Vélo', 'Natation'].map(function (x) { return h('option', { text: x }); })), min = h('input', { type: 'number', min: '1', max: '600', value: '45', 'aria-label': 'Minutes' }), eff = h('input', { type: 'range', min: '1', max: '10', value: '6', 'aria-label': 'Effort sur 10' }), dit = h('output', { text: '6' });
    var c = conseil(); if (!c.faite) type.value = c.titre;
    eff.addEventListener('input', function () { dit.textContent = eff.value; });
    var dit2 = h('input', { type: 'text', maxlength: '80', placeholder: 'Facile, dur…', 'aria-label': 'Ressenti' });
    return h('form', { class: 'formulaire', id: 'forme-seance', onsubmit: function (ev) {
      ev.preventDefault();
      api.d.sport.push({ id: api.uid(), jour: api.auj(), type: type.value || 'Haut du corps', minutes: Math.max(1, Math.min(600, +min.value || 30)), effort: +eff.value, ressenti: api.couper(dit2.value.trim(), 80) });
      api.journal('sport', 'Séance enregistrée : ' + type.value); api.rafraichir(); api.dire('Séance notée. Les muscles sont à jour.');
    } }, api.champ('Séance', type, 'large'), api.champ('Minutes', min, 'court'), h('label', { class: 'champ' }, h('span', {}, 'Effort ', dit), eff), court ? null : api.champ('Ressenti', dit2, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Noter la séance' }));
  }
  function formNuit() {
    var j = api.auj(), x = api.d.forme[j] || { sommeil: 7.5, energie: 3, humeur: 3 }, s = h('input', { type: 'number', step: '0.5', min: '0', max: '14', value: String(x.sommeil), 'aria-label': 'Heures de sommeil' });
    function choix(nom, cle) { return h('div', { class: 'champ' }, h('span', { text: nom }), h('div', { class: 'notes5', role: 'group', 'aria-label': nom }, [1, 2, 3, 4, 5].map(function (v) { return h('button', { type: 'button', class: x[cle] === v ? 'actif' : '', 'aria-pressed': String(x[cle] === v), text: String(v), onclick: function () { x[cle] = v; noter(); } }); }))); }
    function noter() { var v = parseFloat(String(s.value).replace(',', '.')); if (v >= 0 && v <= 14) x.sommeil = v; api.d.forme[j] = x; api.journal('forme', 'Forme du jour enregistrée'); api.rafraichir(); }
    s.addEventListener('change', noter);
    return h('div', { class: 'formulaire' }, api.champ('Sommeil (h)', s, 'court'), choix('Énergie', 'energie'), choix('Humeur', 'humeur'));
  }
  function brique(l, titre) { var el = h('section', { class: 'brique l' + l }, titre ? h('h2', { text: titre }) : null); for (var i = 2; i < arguments.length; i++) if (arguments[i]) [].concat(arguments[i]).forEach(function (x) { if (x) el.appendChild(x); }); return el; }
  J.brique = brique;
  var toile = T.toile, D = J.dessinsBase;

  J.widget({ id: 'forme-jour', titre: 'Aujourd’hui', aide: '', page: function (el) {
    var s = score(), c = conseil(), r = recuperation(), fr = Object.keys(r).filter(function (m) { return r[m] < 85; }).sort(function (a, b) { return r[a] - r[b]; });
    el.appendChild(h('div', { class: 'briques' },
      brique(2, null, h('div', { class: 'forme-jour' }, toile(function (w, H) { return D.anneau(w, H, { valeur: s ? s.score : 0 }); }, 210, 'carre'),
        h('div', { class: 'forme-dit' }, h('p', { class: 'grand-titre', text: c.titre }), h('p', { class: 'dit', text: (c.minutes ? c.minutes + ' min, ' : '') + c.detail }), h('p', { class: 'explique', text: 'Score ' + (s ? s.score : '–') + ' sur 100. ' + explication() }), h('p', { class: 'discret', text: 'Un repère calculé, pas un avis médical.' })))),
      brique(1, 'Muscles', toile(function (w, H) { return J.dessins['forme.corps'](w, H, {}); }, 210), h('p', { class: 'dit', text: fr.length ? 'Encore fatigués : ' + fr.slice(0, 3).map(function (m) { return MUSCLES[m].toLowerCase(); }).join(', ') + '.' : 'Tous récupérés.' })),
      brique(1, 'Sept derniers jours', toile(function (w, H) { return D.barres(w, H, { points: septJours(), unite: 'min' }); }, 180)),
      brique(1, 'Séance', formSeance(true)), brique(1, 'Ma nuit', formNuit())));
  } });

  var muscleChoisi = null, toutes = false;
  J.widget({ id: 'forme-corps', titre: 'Corps', aide: '', page: function (el) {
    var r = recuperation(), l = Object.keys(r).sort(function (a, b) { return r[a] - r[b]; });
    var t = toile(function (w, H) { return J.dessins['forme.corps'](w, H, { choisi: muscleChoisi }); }, 470, 'touchable');
    t.addEventListener('click', function (ev) { var m = ev.target.getAttribute && ev.target.getAttribute('data-muscle'); muscleChoisi = m && m !== muscleChoisi ? m : null; J.rafraichir(); });
    el.appendChild(h('div', { class: 'briques' }, brique(2, null, t, legende()), brique(1, 'Récupération', h('ul', { class: 'lignes serrees' }, l.map(function (m) {
      var e = etatDe(r[m]);
      return h('li', {}, h('button', { class: 'ligne muscle-ligne' + (muscleChoisi === m ? ' choisi' : ''), type: 'button', 'data-m': m, onclick: function () { muscleChoisi = muscleChoisi === m ? null : m; J.rafraichir(); } }, h('i', { style: 'background:' + e[1] }), h('span', { class: 'l-texte' }, h('b', { text: MUSCLES[m] })), h('span', { class: 'l-valeur', text: r[m] + ' %' })));
    })))));
  } });

  /* Quatre semaines : charge (minutes × effort), calculée dans widgets/sport.js */
  function D4() { var a = J.analyseSport(api); return J.graphe('barres', { unite: 'points', points: a.charges.map(function (v, i) { return { nom: i < 3 ? 'S−' + (3 - i) : 'S', texte: i < 3 ? 'Il y a ' + (3 - i) + ' semaine' + (i < 2 ? 's' : '') : 'Cette semaine', v: v }; }) }, 130); }

  J.widget({ id: 'forme-progres', titre: 'Progrès', aide: '', page: function (el) {
    var d = api.d, nuitsPts = []; for (var i = 13; i >= 0; i--) { var x = d.forme[api.auj(-i)]; if (x) nuitsPts.push({ nom: api.jourCourt(api.auj(-i)), v: x.sommeil }); }
    el.appendChild(h('div', { class: 'briques' }, d.progres.map(function (p) {
      var a = p.points[0], z = p.points[p.points.length - 1], mieux = z ? z.v - a.v : 0, v = h('input', { type: 'number', step: 'any', placeholder: p.unite, 'aria-label': 'Nouvelle valeur : ' + p.nom, required: true });
      return brique(1, p.nom, h('div', { class: 'gros petit' }, h('b', { text: z ? api.nombre(z.v, 1) : '–' }), h('span', { text: p.unite })), toile(function (w, H) { return D.courbe(w, H, { points: p.points.map(function (q) { return { nom: api.jourCourt(q.jour), v: q.v }; }), unite: p.unite }); }, 170),
        h('p', { class: 'dit', text: (mieux > 0 ? '+' : '−') + api.nombre(Math.abs(mieux), 1) + ' ' + p.unite + ' en ' + api.pluriel(Math.round((api.versJour(z.jour) - api.versJour(a.jour)) / 604800000), 'semaine', 'semaines') }),
        h('form', { class: 'saisie', onsubmit: function (ev) { ev.preventDefault(); var q = parseFloat(v.value); if (isNaN(q)) return; p.points.push({ jour: api.auj(), v: q }); api.journal('sport', 'Mesure ajoutée : ' + p.nom); api.rafraichir(); } }, v, h('button', { class: 'btn', type: 'submit', text: 'Ajouter' })));
    }), brique(2, 'Sommeil, 14 nuits', toile(function (w, H) { return D.barres(w, H, { points: nuitsPts.map(function (q) { return { nom: q.nom, v: q.v, attention: q.v < 6.5 }; }), unite: 'h', cible: 8 }); }, 170), h('p', { class: 'discret', text: 'La ligne marque 8 heures. En orange : moins de 6 h 30.' })),
      brique(1, 'Quatre semaines', D4(), J.analyseSport(api).phrases.map(function (t, i) { return h('p', { class: 'dit', text: t }); }))));
  } });

  J.widget({ id: 'forme-seances', titre: 'Séances', aide: '', page: function (el) {
    var l = api.d.sport.slice().sort(function (a, b) { return a.jour < b.jour ? 1 : -1; }), js = {}; l.forEach(function (s) { js[s.jour] = s.type; });
    var f = h('input', { type: 'file', accept: '.csv,text/csv', hidden: true, id: 'forme-csv' });
    f.addEventListener('change', function () { var x = f.files && f.files[0]; if (!x) return; var r = new FileReader(); r.onload = function () { importer(r.result); }; r.readAsText(x); });
    el.appendChild(h('div', { class: 'briques' }, brique(1, 'Cinq semaines', toile(function (w, H) { return D.calendrier(w, H, { jours: js, vers: 'avant' }); }, 250), h('button', { class: 'btn', type: 'button', text: 'Importer un fichier CSV', onclick: function () { f.value = ''; f.click(); } }), f, h('p', { class: 'discret', text: 'Une ligne par séance : jour ; séance ; minutes ; effort.' })),
      brique(1, 'Noter une séance', formSeance()), brique(1, api.pluriel(l.length, 'séance', 'séances'), h('ul', { class: 'lignes' }, (toutes ? l : l.slice(0, 6)).map(function (s) {
        return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: s.type }), h('span', { text: api.jourMoyen(s.jour) + (s.ressenti ? ', ' + s.ressenti : '') })), h('span', { class: 'l-valeur', text: s.minutes + ' min' }),
          h('button', { class: 'croix', type: 'button', title: 'Retirer', 'aria-label': 'Retirer cette séance', text: '×', onclick: function () { api.d.sport = api.d.sport.filter(function (y) { return y !== s; }); api.rafraichir(); } })));
      })), l.length > 6 ? h('button', { class: 'btn discret', type: 'button', text: toutes ? 'Voir moins' : 'Voir les ' + l.length, onclick: function () { toutes = !toutes; J.rafraichir(); } }) : null)));
  } });
})();
