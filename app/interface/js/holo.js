/* =====================================================================
   JARVIS · Outils hologramme communs à tous les widgets
   ---------------------------------------------------------------------
   Ajoute à la boîte à outils « api » :
     api.holo(sujet, contenu, o)    → cadre de scène « JARVIS · SUJET », heure, vue, viseur
     api.anneauJauges(liste, o)     → jauges en arcs concentriques (SVG)
     api.cadran(valeur, max, o)     → cadran à aiguille (SVG)
     api.filaire(o)                 → objet 3D en fil de fer qui tourne (canvas 2D)
     api.carte3d(o)                 → ville imaginaire en 3D : vue du dessus ou piéton (canvas 2D)
     api.fluxCarres(o)              → image qui se construit en 300 carrés en 5 secondes (canvas 2D)
   Chaque animation s'arrête seule quand sa page est quittée.
   Mouvement réduit : une seule image fixe.
   Aucune image externe : tout est dessiné par le code.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var BLEU = TEINTE.bleu, TURQ = '63,214,198', ORANGE = TEINTE.orange, GRIS = '134,163,191';

  function deux(n) { return (n < 10 ? '0' : '') + n; }
  function heureCourte() { var x = new Date(); return deux(x.getHours()) + ':' + deux(x.getMinutes()); }

  /* ---------------- Cadre de scène hologramme ----------------
     contenu : un élément ; o.vue : petit texte (« Vue du dessus ») ; o.info : texte à droite */
  function holo(sujet, contenu, o) {
    o = o || {};
    var heure = h('span', { class: 'holo-heure', text: heureCourte() });
    var vue = h('span', { class: 'holo-vue', text: o.vue || '' });
    var p = api.panneau('JARVIS · ' + String(sujet).toUpperCase(), null,
      h('div', { class: 'holo-barre' }, vue, heure),
      h('div', { class: 'holo-corps' }, contenu));
    p.classList.add('scene-holo');
    var minuterie = setInterval(function () { if (!p.isConnected) { clearInterval(minuterie); return; } heure.textContent = heureCourte(); }, 15000);
    if (api.surQuitter) api.surQuitter(function () { clearInterval(minuterie); }); // V4 bis : arrêtée en quittant la page
    p.vue = function (t) { vue.textContent = t || ''; };
    return p;
  }

  /* ---------------- Jauges en arcs concentriques ----------------
     liste : [[nom, pourcentage, texte, attention?], …] (4 au plus) */
  function arc(cx, cy, r, a0, a1) {
    var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    return 'M' + x0.toFixed(1) + ',' + y0.toFixed(1) + ' A' + r + ',' + r + ' 0 ' + (a1 - a0 > Math.PI ? 1 : 0) + ' 1 ' + x1.toFixed(1) + ',' + y1.toFixed(1);
  }
  function anneauJauges(liste, o) {
    o = o || {};
    var t = o.taille || 250, c = t / 2, s = '', debut = -Math.PI / 2, plein = Math.PI * 1.5;
    liste.slice(0, 4).forEach(function (j, i) {
      var r = c - 12 - i * 20, pct = Math.max(0, Math.min(100, +j[1] || 0)), coul = j[3] ? TEINTE.hex.orange : TEINTE.hex.bleu;
      s += '<path d="' + arc(c, c, r, debut, debut + plein) + '" fill="none" stroke="rgba(' + TEINTE.bleu + ',.13)" stroke-width="9"/>';
      if (pct > 0) s += '<path d="' + arc(c, c, r, debut, debut + plein * pct / 100) + '" fill="none" stroke="' + coul + '" stroke-width="9" stroke-linecap="butt"/>';
      s += '<text x="' + (c - 8) + '" y="' + (c - r + 4) + '" text-anchor="end" font-size="10" fill="#86A3BF" font-family="JetBrains Mono, monospace">' + api.echapper(String(j[0]).toUpperCase()) + ' ' + api.echapper(j[2] == null ? Math.round(pct) + ' %' : String(j[2])) + '</text>';
    });
    return api.svg('<svg class="anneau-jauges" viewBox="0 0 ' + t + ' ' + t + '" role="img" aria-label="' + api.echapper(liste.map(function (j) { return j[0] + ' ' + (j[2] || Math.round(j[1]) + ' %'); }).join(', ')) + '">' + s + '</svg>');
  }

  /* ---------------- Cadran à aiguille ----------------
     o : { nom, unite, attention (seuil au-delà duquel l'aiguille est orange), texte } */
  function cadran(valeur, max, o) {
    o = o || {};
    var v = Math.max(0, Math.min(max, +valeur || 0)), W = 200, cx = 100, cy = 104, r = 80, s = '';
    var a0 = Math.PI * 0.8, a1 = Math.PI * 2.2, a = a0 + (a1 - a0) * v / max;
    var alerte = o.attention != null && v >= o.attention;
    s += '<path d="' + arc(cx, cy, r, a0, a1) + '" fill="none" stroke="rgba(' + TEINTE.bleu + ',.18)" stroke-width="2"/>';
    s += '<path d="' + arc(cx, cy, r, a0, a) + '" fill="none" stroke="' + (alerte ? TEINTE.hex.orange : TEINTE.hex.bleu) + '" stroke-width="4"/>';
    for (var k = 0; k <= 20; k++) {
      var b = a0 + (a1 - a0) * k / 20, l = k % 5 === 0 ? 10 : 5;
      s += '<line x1="' + (cx + (r - 8) * Math.cos(b)).toFixed(1) + '" y1="' + (cy + (r - 8) * Math.sin(b)).toFixed(1) + '" x2="' + (cx + (r - 8 - l) * Math.cos(b)).toFixed(1) + '" y2="' + (cy + (r - 8 - l) * Math.sin(b)).toFixed(1) + '" stroke="rgba(' + TEINTE.bleu + ',' + (k % 5 === 0 ? '.6' : '.3') + ')"/>';
    }
    s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + (r - 14) * Math.cos(a)).toFixed(1) + '" y2="' + (cy + (r - 14) * Math.sin(a)).toFixed(1) + '" stroke="' + (alerte ? TEINTE.hex.orange : '#EAF5FF') + '" stroke-width="1.6"/>';
    s += '<rect x="' + (cx - 3) + '" y="' + (cy - 3) + '" width="6" height="6" fill="' + TEINTE.hex.bleu + '"/>';
    s += '<text x="' + cx + '" y="' + (cy + 40) + '" text-anchor="middle" font-size="24" fill="' + (alerte ? TEINTE.hex.orange : TEINTE.hex.bleu) + '" font-family="JetBrains Mono, monospace">' + api.echapper(o.texte != null ? o.texte : api.nombre(v)) + '</text>';
    if (o.unite) s += '<text x="' + cx + '" y="' + (cy + 56) + '" text-anchor="middle" font-size="11" fill="#86A3BF" font-family="JetBrains Mono, monospace">' + api.echapper(o.unite) + '</text>';
    var boite = h('div', { class: 'cadran' });
    boite.appendChild(api.svg('<svg viewBox="0 0 ' + W + ' 170" role="img" aria-label="' + api.echapper((o.nom || '') + ' ' + (o.texte != null ? o.texte : v)) + '">' + s + '</svg>'));
    if (o.nom) boite.appendChild(h('div', { class: 'etiquette', text: o.nom }));
    return boite;
  }

  /* ---------------- Moteur 3D minuscule (lignes seulement) ---------------- */
  /* Une caméra : position (x, y, z), cap (lacet), inclinaison, focale */
  function projeteur(cam, W, H) {
    var cy = Math.cos(cam.cap), sy = Math.sin(cam.cap), cp = Math.cos(cam.incl), sp = Math.sin(cam.incl), f = cam.focale * H;
    function vue(p) {
      var x = p[0] - cam.x, y = p[1] - cam.y, z = p[2] - cam.z;
      var x1 = x * cy - z * sy, z1 = x * sy + z * cy;         // tourne autour de l'axe vertical
      var y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;        // incline
      return [x1, y2, z2];
    }
    function ecran(v) { return [W / 2 + v[0] / v[2] * f, H / 2 - v[1] / v[2] * f]; }
    return {
      // Trace un segment (coupé s'il passe derrière la caméra) ; renvoie false s'il est invisible
      segment: function (ctx, a, b) {
        var va = vue(a), vb = vue(b), pres = 0.15;
        if (va[2] < pres && vb[2] < pres) return false;
        if (va[2] < pres) { var t = (pres - va[2]) / (vb[2] - va[2]); va = [va[0] + (vb[0] - va[0]) * t, va[1] + (vb[1] - va[1]) * t, pres]; }
        if (vb[2] < pres) { var u = (pres - vb[2]) / (va[2] - vb[2]); vb = [vb[0] + (va[0] - vb[0]) * u, vb[1] + (va[1] - vb[1]) * u, pres]; }
        var e1 = ecran(va), e2 = ecran(vb);
        ctx.moveTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]);
        return true;
      },
      point: function (p) { var v = vue(p); return v[2] < 0.15 ? null : { x: ecran(v)[0], y: ecran(v)[1], z: v[2] }; }
    };
  }

  /* Prépare un canvas à la bonne taille (écran net) et une boucle d'animation
     qui s'arrête quand le canvas quitte la page. dessiner(ctx, W, H, temps) */
  function animer(canvas, dessiner, o) {
    o = o || {};
    var ctx = canvas.getContext('2d'), W = 0, H = 0, vu = false, arret = false;
    function taille() {
      var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!r.width) return false;
      W = r.width; H = r.height;
      var lw = Math.round(W * dpr), lh = Math.round(H * dpr);
      if (canvas.width !== lw || canvas.height !== lh) { canvas.width = lw; canvas.height = lh; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    }
    var debut = performance.now(), pause = false;
    function image(t) {
      if (arret) return;
      if (canvas.isConnected) vu = true; else if (vu) { arret = true; return; } // page quittée : fin
      var fige = reduit && !o.toujours && !canvas._interaction;            // mouvement réduit : image fixe
      if (!document.hidden && canvas.isConnected && taille()) {
        ctx.clearRect(0, 0, W, H);
        dessiner(ctx, W, H, reduit && !o.toujours ? 0 : (t - debut) / 1000);
        if (fige) { pause = true; return; }
      }
      requestAnimationFrame(image);
    }
    function reprendre() { if (pause && !arret) { pause = false; requestAnimationFrame(image); } }
    canvas._redessiner = reprendre;
    requestAnimationFrame(image);
    return { relancer: function () { debut = performance.now(); reprendre(); } };
  }

  /* Glisser pour tourner (souris ou doigt) : modifie etat.angle */
  function glisser(canvas, etat) {
    var x0 = null;
    canvas.addEventListener('pointerdown', function (e) { x0 = e.clientX; canvas._interaction = true; if (canvas._redessiner) canvas._redessiner(); canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) { if (x0 == null) return; etat.angle += (e.clientX - x0) * 0.01; x0 = e.clientX; });
    function fin() { x0 = null; canvas._interaction = false; if (canvas._redessiner) canvas._redessiner(); }
    canvas.addEventListener('pointerup', fin); canvas.addEventListener('pointercancel', fin);
  }

  /* ---------------- Modèles en fil de fer ----------------
     Un modèle = liste de segments [[x,y,z],[x,y,z]] et de points nommés. */
  function boite(l, x0, y0, z0, x1, y1, z1) {
    var p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(function (s) { l.push([p[s[0]], p[s[1]]]); });
  }
  function cercle(l, cx, cy, z, r, n) {
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2;
      l.push([[cx + Math.cos(a) * r, cy + Math.sin(a) * r, z], [cx + Math.cos(b) * r, cy + Math.sin(b) * r, z]]);
    }
  }
  var MODELES = {
    // Carte graphique : corps, deux ventilateurs, connecteur, équerre, plaque arrière
    'carte-graphique': function () {
      var l = [];
      boite(l, -1.4, -0.5, -0.18, 1.4, 0.5, 0.18);                 // corps
      boite(l, -1.4, -0.5, 0.18, 1.4, 0.5, 0.22);                  // plaque arrière
      [-0.68, 0.68].forEach(function (cx) {                          // deux ventilateurs
        cercle(l, cx, 0, -0.19, 0.42, 28); cercle(l, cx, 0, -0.19, 0.12, 12);
        for (var k = 0; k < 9; k++) { var a = k / 9 * Math.PI * 2; l.push([[cx + Math.cos(a) * 0.12, Math.sin(a) * 0.12, -0.19], [cx + Math.cos(a + 0.5) * 0.4, Math.sin(a + 0.5) * 0.4, -0.19]]); }
      });
      for (var i = 0; i < 14; i++) { var x = -1.05 + i * 0.08; l.push([[x, -0.5, -0.1], [x, -0.6, -0.1]]); } // connecteur
      l.push([[-1.08, -0.6, -0.1], [0.06, -0.6, -0.1]]);
      boite(l, -1.55, -0.55, -0.2, -1.4, 0.62, 0.24);              // équerre
      for (i = 0; i < 5; i++) l.push([[-1.56, -0.4 + i * 0.2, -0.12], [-1.56, -0.3 + i * 0.2, 0.16]]);
      boite(l, 1.0, 0.5, -0.06, 1.25, 0.62, 0.08);                 // prise d'alimentation
      for (i = 0; i < 12; i++) { var y = -0.45 + i * 0.08; l.push([[-1.35, y, 0.22], [1.35, y, 0.22]]); } // ailettes
      return { segments: l, points: { coeur: [0, 0, 0], memoire: [-0.9, -0.3, 0.1], ventilateurs: [0.68, 0.3, -0.2], alimentation: [1.12, 0.6, 0], connecteur: [-0.5, -0.6, -0.1] } };
    },
    // Boîtier de PC : tour, carte mère, alimentation, disques
    'machine': function () {
      var l = [];
      boite(l, -0.55, -1.1, -1, 0.55, 1.1, 1);
      boite(l, -0.45, -0.2, -0.9, 0.35, 0.95, 0.6);                // carte mère
      boite(l, -0.45, -1.0, -0.9, 0.45, -0.55, 0.3);               // alimentation
      boite(l, -0.1, 0.25, -0.9, 0.25, 0.55, -0.4);                // processeur
      cercle(l, 0.08, 0.4, -0.38, 0.22, 20);
      boite(l, -0.4, -0.05, -0.5, 0.3, 0.12, 0.55);                // carte graphique
      for (var i = 0; i < 4; i++) boite(l, 0.38, 0.5 - i * 0.12, -0.85, 0.48, 0.58 - i * 0.12, -0.55); // barrettes
      boite(l, -0.45, -0.5, 0.55, 0.45, -0.3, 0.9);                // disque
      cercle(l, 0, 0.6, 1.01, 0.3, 24);                            // ventilateur avant
      return { segments: l, points: { processeur: [0.08, 0.4, -0.5], memoire: [0.43, 0.3, -0.7], disque: [0, -0.4, 0.75], graphique: [0, 0.03, 0.2], alimentation: [0, -0.8, -0.3] } };
    }
  };

  /* Objet 3D en fil de fer.
     o : { modele: 'carte-graphique' | 'machine', etiquettes: [{ point, nom, valeur, attention }], hauteur } */
  function filaire(o) {
    o = o || {};
    var m = MODELES[o.modele || 'machine']();
    var canvas = h('canvas', { class: 'filaire', 'aria-hidden': 'true' });
    canvas.style.height = (o.hauteur || 340) + 'px';
    var etat = { angle: o.modele === 'machine' ? 0.6 : 0.15 };
    glisser(canvas, etat);
    var etiq = o.etiquettes || [];
    animer(canvas, function (ctx, W, H, t) {
      // Balancement lent de face (glisser change l'angle de base)
      var a = etat.angle + Math.sin(t * 0.35) * 0.75;
      var dist = 3.6, cam = { x: Math.sin(a) * dist, y: 0.9, z: -Math.cos(a) * dist, cap: -a, incl: -0.2, focale: 0.9 };
      var p = projeteur(cam, W, H);
      // Lignes du modèle
      ctx.strokeStyle = 'rgba(' + BLEU + ',.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); m.segments.forEach(function (s) { p.segment(ctx, s[0], s[1]); }); ctx.stroke();
      // Socle de projection : quelques lignes au sol (pas de cercle)
      ctx.strokeStyle = 'rgba(' + BLEU + ',.12)'; ctx.beginPath();
      for (var k = -3; k <= 3; k++) { p.segment(ctx, [k * 0.5, -1.25, -1.5], [k * 0.5, -1.25, 1.5]); p.segment(ctx, [-1.5, -1.25, k * 0.5], [1.5, -1.25, k * 0.5]); }
      ctx.stroke();
      // Balayage horizontal lent
      var yb = (t * 40) % (H + 40) - 20;
      var g = ctx.createLinearGradient(0, yb - 18, 0, yb + 18);
      g.addColorStop(0, 'rgba(' + BLEU + ',0)'); g.addColorStop(0.5, 'rgba(' + BLEU + ',.07)'); g.addColorStop(1, 'rgba(' + BLEU + ',0)');
      ctx.fillStyle = g; ctx.fillRect(0, yb - 18, W, 36);
      // Étiquettes reliées : moitié à gauche, moitié à droite
      ctx.font = '16px "JetBrains Mono", monospace';
      etiq.forEach(function (e, i) {
        var pt = p.point(m.points[e.point] || [0, 0, 0]); if (!pt) return;
        var gauche = i % 2 === 0, ligne = 26 + Math.floor(i / 2) * 58, xe = gauche ? 12 : W - 12;
        var coul = e.attention ? ORANGE : BLEU;
        ctx.strokeStyle = 'rgba(' + coul + ',.5)'; ctx.beginPath(); ctx.moveTo(pt.x, pt.y); ctx.lineTo(gauche ? 150 : W - 150, ligne + 22); ctx.lineTo(xe, ligne + 22); ctx.stroke();
        ctx.fillStyle = 'rgba(' + coul + ',1)'; ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
        ctx.textAlign = gauche ? 'left' : 'right';
        ctx.fillStyle = 'rgba(' + GRIS + ',1)'; ctx.fillText(String(e.nom).toUpperCase(), xe, ligne);
        ctx.fillStyle = e.attention ? TEINTE.hex.orange : TEINTE.hex.bleu; ctx.font = '17px "JetBrains Mono", monospace';
        ctx.fillText(String(e.valeur), xe, ligne + 17); ctx.font = '16px "JetBrains Mono", monospace';
      });
    });
    var boiteEl = h('div', { class: 'filaire-boite' }, canvas, h('p', { class: 'texte-aide', text: 'Glisse pour tourner.' }));
    boiteEl.etiquettes = function (l) { etiq = l; };
    return boiteEl;
  }

  /* ---------------- Ville imaginaire en 3D ----------------
     Générée par le code (graine fixe) : aucune vraie carte.
     o : { lieux: [{ nom, x, y, type }] (0 à 100), vue: 'dessus' | 'pieton', hauteur } */
  function tirage(graine) {
    var a = graine >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  var VILLE = null;
  function ville() {
    if (VILLE) return VILLE;
    var r = tirage(77), N = 10, PAS = 10, l = [], sol = [];
    // Rues : quadrillage de N × N îlots de 10 unités (rue de 2 unités)
    for (var i = 0; i <= N; i++) { sol.push([[i * PAS, 0, 0], [i * PAS, 0, N * PAS]]); sol.push([[0, 0, i * PAS], [N * PAS, 0, i * PAS]]); }
    for (var bx = 0; bx < N; bx++) for (var bz = 0; bz < N; bz++) {
      var parc = (bx === 6 && bz === 6) || (bx === 7 && bz === 6);
      if (parc) continue;
      var n = 1 + Math.floor(r() * 3);
      for (var k = 0; k < n; k++) {
        var x0 = bx * PAS + 1.5 + (k % 2) * 4, z0 = bz * PAS + 1.5 + Math.floor(k / 2) * 4;
        var lx = 2.5 + r() * 1.2, lz = 2.5 + r() * 1.2;
        var centre = 1 - Math.hypot(bx - 4.5, bz - 4.5) / 7;
        var hh = 1.5 + r() * 4 + Math.max(0, centre) * 9 * r();
        boite(l, x0, 0, z0, x0 + lx, hh, z0 + lz);
      }
    }
    VILLE = { segments: l, sol: sol, taille: N * PAS };
    return VILLE;
  }
  function carte3d(o) {
    o = o || {};
    var V = ville(), T = V.taille;
    var canvas = h('canvas', { class: 'carte3d', 'aria-hidden': 'true' });
    canvas.style.height = (o.hauteur || 380) + 'px';
    var etat = { angle: 0.7, vue: o.vue === 'pieton' ? 'pieton' : 'dessus' };
    glisser(canvas, etat);
    var lieux = o.lieux || [];
    animer(canvas, function (ctx, W, H, t) {
      var cam;
      if (etat.vue === 'dessus') {
        if (!canvas._interaction) etat.angle += Math.max(0, t - (etat.t || 0)) * 0.05;
        var a = etat.angle, dist = 78;
        cam = { x: T / 2 + Math.sin(a) * dist, y: 66, z: T / 2 - Math.cos(a) * dist, cap: -a, incl: -0.66, focale: 1.3 };
      } else {
        // Piéton : on avance dans une rue (z = 50), à 1,7 m du sol
        var avance = (t * 2.2) % T;
        cam = { x: avance, y: 1.7, z: 50, cap: Math.PI / 2 + (etat.angle - 0.7), incl: 0.04, focale: 0.75 };
      }
      etat.t = t;
      var p = projeteur(cam, W, H);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(' + BLEU + ',.16)'; ctx.beginPath(); V.sol.forEach(function (s) { p.segment(ctx, s[0], s[1]); }); ctx.stroke();
      ctx.strokeStyle = 'rgba(' + BLEU + ',.5)'; ctx.beginPath(); V.segments.forEach(function (s) { p.segment(ctx, s[0], s[1]); }); ctx.stroke();
      // Lieux : une balise verticale et une étiquette
      ctx.font = '16px "JetBrains Mono", monospace'; ctx.textAlign = 'center';
      lieux.forEach(function (li, i) {
        var x = li.x / 100 * T, z = li.y / 100 * T;
        var bas = p.point([x, 0, z]), haut = p.point([x, 14, z]);
        if (!bas || !haut) return;
        var coul = i === 0 ? ORANGE : TURQ;
        ctx.strokeStyle = 'rgba(' + coul + ',.85)'; ctx.beginPath(); ctx.moveTo(bas.x, bas.y); ctx.lineTo(haut.x, haut.y); ctx.stroke();
        ctx.fillStyle = 'rgba(' + coul + ',1)'; ctx.fillRect(haut.x - 3, haut.y - 3, 6, 6);
        ctx.fillStyle = '#EAF5FF'; ctx.fillText(String(li.nom).toUpperCase(), haut.x, haut.y - 9);
      });
      // Repère de vue
      ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(' + GRIS + ',1)'; ctx.font = '16px "JetBrains Mono", monospace';
      ctx.fillText(etat.vue === 'dessus' ? 'VUE DU DESSUS' : 'VUE PIÉTON', 12, H - 12);
    });
    var boiteEl = h('div', { class: 'carte3d-boite' }, canvas);
    boiteEl.vue = function (v) { etat.vue = v === 'pieton' ? 'pieton' : 'dessus'; etat.angle = 0.7; if (canvas._redessiner) canvas._redessiner(); };
    return boiteEl;
  }

  /* ---------------- Image en 300 carrés ----------------
     o : { graine, duree (5 s), hauteur } ; l'élément a une méthode rejouer() */
  function couleurPixel(motif, x, y, r) {
    var v;
    if (motif === 0) v = 0.5 + 0.5 * Math.sin(x * 0.6 + Math.sin(y * 0.5) * 2);
    else if (motif === 1) v = 0.5 + 0.5 * Math.cos(Math.hypot(x - 10, y - 7) * 0.9);
    else if (motif === 2) v = ((x + y) % 4 === 0 ? 1 : 0.25) * (0.5 + 0.5 * Math.sin(y * 0.4));
    else if (motif === 3) v = y > 9 - Math.abs(Math.sin(x * 0.45)) * 6 ? 0.85 : 0.15;
    else v = 0.5 + 0.5 * Math.sin(Math.atan2(y - 7, x - 10) * 3 + Math.hypot(x - 10, y - 7) * 0.5);
    v = Math.max(0, Math.min(1, v * 0.85 + r * 0.15));
    return v > 0.86 ? 'rgba(' + ORANGE + ',' + (0.6 + v * 0.4).toFixed(2) + ')' : v > 0.55 ? 'rgba(' + TURQ + ',' + (0.35 + v * 0.5).toFixed(2) + ')' : 'rgba(' + BLEU + ',' + (0.12 + v * 0.6).toFixed(2) + ')';
  }
  function fluxCarres(o) {
    o = o || {};
    var COL = 20, LIG = 15, N = COL * LIG, duree = o.duree || 5;
    var r = tirage(o.graine || 1), motif = (o.graine || 1) % 5;
    var ordre = [], couleurs = [];
    for (var i = 0; i < N; i++) { ordre.push(i); couleurs.push(couleurPixel(motif, i % COL, Math.floor(i / COL), r())); }
    for (i = N - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), x = ordre[i]; ordre[i] = ordre[j]; ordre[j] = x; }
    var rang = []; ordre.forEach(function (c, k) { rang[c] = k; });
    var canvas = h('canvas', { class: 'flux-carres', 'aria-hidden': 'true' });
    canvas.style.height = (o.hauteur || 300) + 'px';
    var compteur = h('span', { class: 'p-info', text: '0 / ' + N });
    var anim = animer(canvas, function (ctx, W, H, t) {
      var cote = Math.min(W / COL, H / LIG), ox = (W - cote * COL) / 2, oy = (H - cote * LIG) / 2;
      var faits = reduit ? N : Math.min(N, Math.floor(t / duree * N));
      for (var c = 0; c < N; c++) {
        var x = ox + (c % COL) * cote, y = oy + Math.floor(c / COL) * cote;
        ctx.strokeStyle = 'rgba(' + BLEU + ',.07)'; ctx.strokeRect(x + 0.5, y + 0.5, cote - 1, cote - 1);
        if (rang[c] < faits) {
          var age = reduit ? 1 : Math.min(1, (t - rang[c] / N * duree) / 0.35);
          ctx.globalAlpha = age; ctx.fillStyle = couleurs[c]; ctx.fillRect(x + 1, y + 1, cote - 2, cote - 2); ctx.globalAlpha = 1;
          if (age < 1) { ctx.strokeStyle = 'rgba(234,245,255,' + (1 - age).toFixed(2) + ')'; ctx.strokeRect(x + 0.5, y + 0.5, cote - 1, cote - 1); }
        }
      }
      compteur.textContent = faits + ' / ' + N;
    }, { continuer: true });
    var boiteEl = h('div', { class: 'flux-boite' }, canvas);
    boiteEl.compteur = compteur;
    boiteEl.rejouer = function () { anim.relancer(); };
    return boiteEl;
  }
  /* Petite vignette fixe de la même image (pour les listes) : texte SVG */
  function vignette(graine, taille) {
    var COL = 20, LIG = 15, r = tirage(graine || 1), motif = (graine || 1) % 5, s = '', c = (taille || 80) / COL;
    for (var i = 0; i < COL * LIG; i++) s += '<rect x="' + ((i % COL) * c).toFixed(1) + '" y="' + (Math.floor(i / COL) * c).toFixed(1) + '" width="' + (c - 0.6).toFixed(1) + '" height="' + (c - 0.6).toFixed(1) + '" fill="' + couleurPixel(motif, i % COL, Math.floor(i / COL), r()) + '"/>';
    return '<svg viewBox="0 0 ' + (COL * c).toFixed(0) + ' ' + (LIG * c).toFixed(0) + '" aria-hidden="true">' + s + '</svg>';
  }

  /* Choix de vue (boutons) : options [[valeur, texte], …] */
  function choixVue(options, actuel, rappel, nom) {
    var boite = h('div', { class: 'choix', role: 'group', 'aria-label': nom || 'Vue' });
    options.forEach(function (o) {
      boite.appendChild(h('button', { class: 'btn petit' + (o[0] === actuel ? ' actif' : ''), type: 'button', text: o[1], 'aria-pressed': String(o[0] === actuel), 'data-vue': o[0], onclick: function () {
        Array.prototype.forEach.call(boite.children, function (b) { var on = b.getAttribute('data-vue') === o[0]; b.classList.toggle('actif', on); b.setAttribute('aria-pressed', String(on)); });
        rappel(o[0]);
      } }));
    });
    return boite;
  }

  api.holo = holo;
  api.anneauJauges = anneauJauges;
  api.cadran = cadran;
  api.filaire = filaire;
  api.carte3d = carte3d;
  api.fluxCarres = fluxCarres;
  api.vignette = vignette;
  api.choixVue = choixVue;
  api.tirage = tirage;
})();
