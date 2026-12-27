/* =====================================================================
   JARVIS · Forme (V5) : la récupération, les muscles, les progrès, les séances
   ---------------------------------------------------------------------
   Les séances et les nuits viennent du moteur (module Vie). La récupération et le conseil aussi.
   Ici, une seule estimation, par du code simple : la fatigue de chaque muscle, d'après tes séances
   (part du muscle × durée, 1 h = effort plein), qui baisse avec les heures.
     Frais = 100 − fatigue.   85 et plus : récupéré · 60 à 84 : en cours · moins : fatigué.
   Un repère pour s'organiser, pas un avis médical. Sans séance, rien n'est coloré.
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
  function charge(type) { var n = api.normal(type), k = Object.keys(CHARGES).find(function (x) { return n.indexOf(x) >= 0; }); return k ? CHARGES[k] : { cuisses: 0.3, epaules: 0.3, abdos: 0.3 }; }
  function vie() { return J.moteur.v.vie; }
  function ms(t) { return typeof t === 'number' ? t : new Date(t).getTime(); }
  function seances() { var v = vie(); return v ? v.seances : []; }
  function jourDe(s) { return api.jourDe(ms(s.debut)); }
  function recentes() { return seances().filter(function (s) { return Date.now() - ms(s.debut) < 14 * 86400000; }); }
  /* null : aucune séance ces 14 derniers jours, donc rien à estimer */
  function recuperation() {
    var l = recentes(); if (!l.length) return null;
    var f = {}; Object.keys(MUSCLES).forEach(function (m) { f[m] = 0; });
    l.forEach(function (s) { var hh = Math.max(1, (Date.now() - ms(s.debut)) / 3600000), c = charge(s.nom); if (hh > 200) return; Object.keys(c).forEach(function (m) { f[m] += c[m] * Math.min(1, (s.minutes || 30) / 60) * Math.exp(-hh / 36); }); });
    Object.keys(f).forEach(function (m) { f[m] = Math.round(Math.max(0, 1 - f[m]) * 100); });
    return f;
  }
  /* Les heures dormies : la montre d'abord, sinon ce que tu as noté le matin */
  function sommeil(jour) { var v = vie(), j = v && v.jours[jour]; return j ? j.auto.sommeil || (j.matin && j.matin.sommeil) || 0 : 0; }
  function etatDe(r) { return r == null ? ['pas de séance', '#12344A'] : r >= 85 ? ['récupéré', C.BLEU] : r >= 60 ? ['en cours', C.DOUX] : ['fatigué', C.ORANGE]; }
  function septJours() {
    var pts = []; for (var i = 6; i >= 0; i--) { var j = api.auj(-i), m = seances().filter(function (s) { return jourDe(s) === j; }); pts.push({ nom: 'DLMMJVS'[api.versJour(j).getDay()], texte: m.length ? m.map(function (x) { return x.nom; }).join(', ') : api.jourMoyen(j), v: m.reduce(function (a, x) { return a + (x.minutes || 0); }, 0) }); }
    return pts;
  }
  J.forme = { MUSCLES: MUSCLES, recuperation: recuperation, etatDe: etatDe, septJours: septJours, sommeil: sommeil };

  /* ---------------- La silhouette (dessinée par le code, une moitié et son reflet) ---------------- */
  var CORPS = 'M100 66 L109 68 C112 77 122 80 134 84 C148 84 157 94 158 110 L161 146 C165 164 169 184 171 206 L173 226 C174 237 164 238 162 228 L156 206 C151 186 147 168 145 150 L137 122 C136 142 130 160 128 178 C127 192 132 204 133 216 C138 240 138 268 133 296 C131 310 134 326 133 344 C132 366 127 386 125 404 L130 420 L110 420 L112 404 C108 384 106 364 108 344 C109 328 108 312 106 298 C103 276 101 252 100 226 Z';
  var DEVANT = { epaules: ['M134 85 C148 85 156 95 157 110 C150 112 142 109 137 101 Z'], pectoraux: ['M102 89 C112 85 126 87 133 95 C136 108 130 118 118 120 C110 121 104 118 102 114 Z'], bras: ['M141 113 C148 115 154 115 158 113 L160 142 C154 148 149 148 146 143 Z'],
    abdos: ['M102 124 L117 124 C121 140 121 170 117 196 L102 214 Z', 'M121 124 L134 121 C134 142 129 160 126 178 L121 192 C124 170 124 144 121 124 Z'], cuisses: ['M105 232 L131 222 C136 244 136 270 130 294 C124 302 114 302 109 294 C105 272 103 250 105 232 Z'], mollets: ['M112 318 C118 312 128 314 131 324 C132 346 128 370 123 388 L115 388 C110 364 109 340 112 318 Z'] };
  var DERRIERE = { epaules: DEVANT.epaules, dos: ['M102 72 L109 74 C113 82 126 85 133 91 L134 118 C132 140 126 154 118 166 L102 158 Z'], bras: DEVANT.bras, lombaires: ['M102 164 L117 171 C120 184 124 194 126 204 L102 208 Z'], fessiers: ['M102 212 L131 208 C138 224 136 244 126 250 C114 254 104 250 102 244 Z'],
    ischios: ['M106 258 C114 260 126 258 133 252 C135 272 132 288 128 300 L110 300 C107 286 105 270 106 258 Z'], mollets: ['M109 316 C116 308 128 308 132 320 C135 342 129 358 124 370 L113 370 C108 352 107 332 109 316 Z'] };
  function moitie(muscles, r, choisi) {
    return '<path d="' + CORPS + '" fill="#0A1C2B" stroke="#25587A" stroke-width="1.2"/>' + Object.keys(muscles).map(function (m) {
      var e = etatDe(r && r[m]); return muscles[m].map(function (p) { return '<path class="muscle cible" data-muscle="' + m + '" data-i="' + MUSCLES[m] + ' : ' + e[0] + (r ? ', ' + r[m] + ' %' : '') + '" d="' + p + '" fill="' + e[1] + '" fill-opacity="' + (choisi && choisi !== m ? 0.35 : 0.92) + '"/>'; }).join('');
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

  /* ---------------- Les onglets de la mini-app ---------------- */
  function legende() { return h('div', { class: 'legende' }, [['Récupéré', C.BLEU], ['En cours', C.DOUX], ['Fatigué', C.ORANGE]].map(function (x) { return h('span', {}, h('i', { style: 'background:' + x[1] }), x[0]); })); }
  J.legendeCorps = legende;
  function formSeance() {
    var type = h('select', { 'aria-label': 'Séance', id: 'forme-type' }, ['Haut du corps', 'Jambes', 'Course', 'Gainage', 'Marche', 'Vélo', 'Natation'].map(function (x) { return h('option', { text: x }); })), min = h('input', { type: 'number', min: '1', max: '600', value: '45', 'aria-label': 'Minutes', id: 'forme-minutes' });
    return h('form', { class: 'formulaire', id: 'forme-seance', onsubmit: function (ev) {
      ev.preventDefault();
      J.vie.ordre({ quoi: 'seance_ajouter', nom: type.value, minutes: Math.max(1, Math.min(600, +min.value || 30)), jour: api.auj() }).then(function (ok) { if (ok) J.dire('Séance notée.'); });
    } }, api.champ('Séance', type, 'large'), api.champ('Minutes', min, 'court'), h('button', { class: 'btn plein', type: 'submit', text: 'Noter la séance' }));
  }
  function boutonImport() { return h('button', { class: 'btn', type: 'button', id: 'forme-import', text: 'Importer un fichier de séances', onclick: function () { J.vie.importer(); } }); }
  function attendre(el) { if (vie()) return false; el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); J.moteur.lire('vie').then(function (x) { if (x) J.redessinerDoux(); }); return true; }
  function brique(l, titre) { var el = h('section', { class: 'brique l' + l }, titre ? h('h2', { text: titre }) : null); for (var i = 2; i < arguments.length; i++) if (arguments[i]) [].concat(arguments[i]).forEach(function (x) { if (x) el.appendChild(x); }); return el; }
  var toile = T.toile, D = J.dessinsBase;

  J.widget({ id: 'forme-jour', titre: 'Aujourd’hui', aide: '', page: function (el) {
    if (attendre(el)) return;
    var v = vie(), x = J.sources['forme.recuperation'].lire(api), r = recuperation(), fr = r ? Object.keys(r).filter(function (m) { return r[m] < 85; }).sort(function (a, b) { return r[a] - r[b]; }) : [], nuit = sommeil(api.auj());
    var faites = seances().filter(function (s) { return jourDe(s) === api.auj(); });
    el.appendChild(h('div', { class: 'briques' },
      brique(2, null, h('div', { class: 'forme-dit' }, h('p', { class: 'grand-titre', text: faites.length ? 'Séance faite' : x.rien ? 'À toi' : 'Récupération ' + String(x.valeur).toLowerCase() }),
        h('p', { class: 'dit', text: faites.length ? faites.map(function (s) { return s.nom + (s.minutes ? ', ' + Math.round(s.minutes) + ' min' : ''); }).join(' ; ') : v.conseil || 'Note tes séances et tes nuits : le conseil arrive après quelques jours.' }),
        faites.length && v.conseil ? h('p', { class: 'dit', text: v.conseil }) : null, v.raisons.map(function (t) { return h('p', { class: 'explique', text: api.majuscule(t) + '.' }); }), h('p', { class: 'discret', text: 'Un repère calculé, pas un avis médical.' }))),
      brique(1, 'Muscles', toile(function (w, H) { return J.dessins['forme.corps'](w, H, {}); }, 210), h('p', { class: 'dit', text: !r ? 'Aucune séance ces deux dernières semaines.' : fr.length ? 'Encore fatigués : ' + fr.slice(0, 3).map(function (m) { return MUSCLES[m].toLowerCase(); }).join(', ') + '.' : 'Tous récupérés.' })),
      brique(1, 'Sept derniers jours', toile(function (w, H) { return D.barres(w, H, { points: septJours(), unite: 'min' }); }, 180)),
      brique(1, 'Séance', formSeance()), brique(1, 'Ma nuit', h('div', { class: 'gros petit' }, h('b', { text: nuit ? api.nombre(nuit, 1) : '–' }), h('span', { text: 'h' })), J.brique('carnet') ? h('button', { class: 'btn', type: 'button', text: nuit ? 'Voir le bilan' : 'Noter ma nuit', onclick: function () { J.envoyer('bilan du matin'); } }) : h('p', { class: 'discret', text: 'Les nuits viennent d’Apple Santé, ou du Carnet.' }))));
  } });

  var muscleChoisi = null, toutes = false;
  J.widget({ id: 'forme-corps', titre: 'Corps', aide: '', page: function (el) {
    if (attendre(el)) return;
    var r = recuperation(), l = Object.keys(MUSCLES); if (r) l.sort(function (a, b) { return r[a] - r[b]; });
    var t = toile(function (w, H) { return J.dessins['forme.corps'](w, H, { choisi: muscleChoisi }); }, 470, 'touchable');
    t.addEventListener('click', function (ev) { var m = ev.target.getAttribute && ev.target.getAttribute('data-muscle'); muscleChoisi = m && m !== muscleChoisi ? m : null; J.rafraichir(); });
    el.appendChild(h('div', { class: 'briques' }, brique(2, null, t, legende(), h('p', { class: 'discret', text: 'Estimé d’après tes séances et leur durée.' })), brique(1, 'Récupération', r ? h('ul', { class: 'lignes serrees' }, l.map(function (m) {
      var e = etatDe(r[m]);
      return h('li', {}, h('button', { class: 'ligne muscle-ligne' + (muscleChoisi === m ? ' choisi' : ''), type: 'button', 'data-m': m, onclick: function () { muscleChoisi = muscleChoisi === m ? null : m; J.rafraichir(); } }, h('i', { style: 'background:' + e[1] }), h('span', { class: 'l-texte' }, h('b', { text: MUSCLES[m] })), h('span', { class: 'l-valeur', text: r[m] + ' %' })));
    })) : [h('p', { class: 'dit', text: 'Aucune séance ces deux dernières semaines.' }), formSeance()])));
  } });

  J.widget({ id: 'forme-progres', titre: 'Progrès', aide: '', page: function (el) {
    if (attendre(el)) return;
    var v = vie(), nuitsPts = []; for (var i = 13; i >= 0; i--) { var x = sommeil(api.auj(-i)); if (x) nuitsPts.push({ nom: api.jourCourt(api.auj(-i)), v: x }); }
    el.appendChild(h('div', { class: 'briques' }, v.sport.records.slice(0, 6).map(function (p) {
      var a = p.courbe[0], z = p.courbe[p.courbe.length - 1], mieux = z ? z[1] - a[1] : 0;
      return brique(1, p.exercice, h('div', { class: 'gros petit' }, h('b', { text: api.nombre(p.kg, 1) }), h('span', { text: 'kg × ' + api.nombre(p.reps, 0) })), p.courbe.length > 1 ? toile(function (w, H) { return D.courbe(w, H, { points: p.courbe.map(function (q) { return { nom: api.jourCourt(q[0]), v: Math.round(q[1] * 10) / 10 }; }), unite: 'kg' }); }, 170) : null,
        h('p', { class: 'dit', text: p.courbe.length > 1 ? (mieux >= 0 ? '+' : '−') + api.nombre(Math.abs(mieux), 1) + ' kg de force estimée' : 'Une seule mesure pour l’instant.' }));
    }), v.sport.records.length ? null : brique(1, 'Tes charges', h('p', { class: 'dit', text: 'Elles arrivent avec un fichier de séances de musculation.' }), boutonImport()),
      brique(2, 'Sommeil, 14 nuits', nuitsPts.length ? toile(function (w, H) { return D.barres(w, H, { points: nuitsPts.map(function (q) { return { nom: q.nom, v: q.v, attention: q.v < 6.5 }; }), unite: 'h', cible: 8 }); }, 170) : h('p', { class: 'dit', text: 'Aucune nuit mesurée.' }), nuitsPts.length ? h('p', { class: 'discret', text: 'La ligne marque 8 heures. En orange : moins de 6 h 30.' }) : null),
      brique(1, 'Huit semaines', J.graphe('barres', { unite: 'min', points: v.sport.semaines.map(function (s) { var d = api.versJour(s.lundi); return { nom: d.getDate() + '/' + (d.getMonth() + 1), texte: 'Semaine du ' + api.jourCourt(s.lundi), v: Math.round(s.minutes) }; }) }, 150), h('p', { class: 'dit', text: v.sport.charge == null ? 'Il faut 4 semaines pour comparer.' : 'Cette semaine : × ' + api.nombre(v.sport.charge, 1) + ' par rapport au mois d’avant.' }))));
  } });

  J.widget({ id: 'forme-seances', titre: 'Séances', aide: '', page: function (el) {
    if (attendre(el)) return;
    var l = seances().slice().sort(function (a, b) { return ms(b.debut) - ms(a.debut); }), js = {}; l.forEach(function (s) { js[jourDe(s)] = s.nom; });
    el.appendChild(h('div', { class: 'briques' }, brique(1, 'Cinq semaines', toile(function (w, H) { return D.calendrier(w, H, { jours: js, vers: 'avant' }); }, 250), boutonImport(), h('p', { class: 'discret', text: 'Un fichier CSV ou JSON exporté de ton application de sport.' })),
      brique(1, 'Noter une séance', formSeance()), brique(1, api.pluriel(l.length, 'séance', 'séances'), l.length ? h('ul', { class: 'lignes' }, (toutes ? l.slice(0, 200) : l.slice(0, 6)).map(function (s) {
        return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: s.nom }), h('span', { text: api.jourMoyen(jourDe(s)) })), h('span', { class: 'l-valeur', text: Math.round(s.minutes || 0) + ' min' }),
          h('button', { class: 'croix', type: 'button', title: 'Retirer', 'aria-label': 'Retirer cette séance', text: '×', onclick: function () { J.vie.ordre({ quoi: 'seance_retirer', id: s.id }); } })));
      })) : h('p', { class: 'dit', text: 'Aucune séance.' }), l.length > 6 ? h('button', { class: 'btn discret', type: 'button', text: toutes ? 'Voir moins' : 'Voir les ' + l.length, onclick: function () { toutes = !toutes; J.rafraichir(); } }) : null)));
  } });
})();
