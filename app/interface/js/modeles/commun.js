/* =====================================================================
   JARVIS · Modèles de visuels : la grammaire d'interaction commune
   ---------------------------------------------------------------------
   Tous les modèles (js/modeles/*.js) s'en servent : mêmes gestes partout.
     - rotation  : glisser sur la scène pour la faire tourner (flèches au clavier) ;
     - zoom      : molette (ou + et - au clavier) ;
     - détail    : un clic sur un élément ouvre sa petite fiche ;
     - filtre    : bouton « Filtre : … » (fait défiler les filtres) ;
     - temps     : bouton « Temps » puis un curseur (jour, heure…) ;
     - assembler : « Éclater » / « Assembler », et on peut glisser une pièce
                   (près de sa place, elle s'aimante).
   Barre du bas : Filtre | Temps | Éclater | Réinitialiser (4 boutons au plus).
   Une seule scène animée à la fois : en ouvrir une met l'autre en pause.
   Une scène hors de l'écran, ou d'une page quittée, ne dessine plus rien.
   Mouvement réduit : pas de rotation automatique, une image par geste.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var C = { BLEU: TEINTE.bleu, TURQ: '63,214,198', ORANGE: TEINTE.orange, GRIS: '134,163,191', BLANC: '225,242,255', JAUNE: '255,206,92' };
  var actif = null;     // la scène animée en ce moment (une seule)
  var toutes = [];      // les scènes ouvertes (pour compter les images dessinées)
  var nbScenes = 0;

  /* Canvas net : taille CSS × densité de l'écran (2 au plus). Renvoie { ctx, W, H } */
  function net(canvas) {
    var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = r.width || parseFloat(canvas.style.width) || 112, H = r.height || parseFloat(canvas.style.height) || 56;
    var lw = Math.round(W * dpr), lh = Math.round(H * dpr);
    if (canvas.width !== lw || canvas.height !== lh) { canvas.width = lw; canvas.height = lh; }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    return { ctx: ctx, W: W, H: H };
  }

  /* Hasard reproductible (graine fixe) */
  function graine(n) { var s = n >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* Géométrie en fil de fer : segments [[x,y,z],[x,y,z]] */
  function boite(l, x0, y0, z0, x1, y1, z1) {
    var p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(function (s) { l.push([p[s[0]], p[s[1]]]); });
    return l;
  }
  function cercle(l, cx, cy, z, r, n) {
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2;
      l.push([[cx + Math.cos(a) * r, cy + Math.sin(a) * r, z], [cx + Math.cos(b) * r, cy + Math.sin(b) * r, z]]);
    }
    return l;
  }

  /* Petit texte de scène (13 px au moins, police des chiffres) */
  function texte(ctx, t, x, y, o) {
    o = o || {};
    ctx.font = '500 ' + (o.taille || 17) + 'px Rajdhani, sans-serif';
    ctx.textAlign = o.aligne || 'left'; ctx.textBaseline = o.base || 'alphabetic';
    ctx.fillStyle = o.couleur || 'rgba(' + C.GRIS + ',1)';
    ctx.fillText(String(t), x, y);
  }

  /* Plusieurs étiquettes libres SANS chevauchement (ex. : noms des grappes pendant la rotation).
     liste = [{ t, x, y, z, ancre, o }] ; les plus proches (z grand) sont placées d'abord.
     ancre : absente = un point (6 places autour), 'gauche' ou 'centre' = un repère d'axe
     (le texte part du repère ou est centré dessus, puis se décale d'une ligne si besoin).
     Si aucune place n'est libre, l'étiquette est sautée (elle revient dès que la rotation
     lui laisse de la place). o = options de texte (couleur…). */
  function etiquettes(ctx, liste, o) {
    o = o || {};
    var taille = o.taille || 17, prises = [];
    ctx.font = '500 ' + taille + 'px Rajdhani, sans-serif';
    liste.slice().sort(function (a, b) { return (b.z || 0) - (a.z || 0); }).forEach(function (e) {
      var l = ctx.measureText(e.t).width, saut = taille + 4, d0 = e.ancre === 'centre' ? -l / 2 : 0;
      var essais = e.ancre ? [[d0, 4], [d0, 4 + saut], [d0, 4 - saut]]
        : [[10, -8], [10, 8 + taille], [-10 - l, -8], [-10 - l, 8 + taille], [10, -8 - saut], [10, 8 + taille + saut]];
      for (var i = 0; i < essais.length; i++) {
        var x = e.x + essais[i][0], y = e.y + essais[i][1], r = [x - 3, y - taille, x + l + 3, y + 4];
        var libre = prises.every(function (q) { return r[2] <= q[0] || r[0] >= q[2] || r[3] <= q[1] || r[1] >= q[3]; });
        if (libre) { prises.push(r); texte(ctx, e.t, x, y, e.o || o); return; }
      }
    });
    return prises.length;
  }

  /* Étiquette reliée (à gauche ou à droite de la scène) : nom en gris, valeur en couleur */
  function etiquette(ctx, W, px, py, i, e) {
    var gauche = i % 2 === 0, ligne = 26 + Math.floor(i / 2) * 56, xe = gauche ? 14 : W - 14, coul = e.attention ? C.ORANGE : C.BLEU;
    ctx.strokeStyle = 'rgba(' + coul + ',.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(gauche ? 160 : W - 160, ligne + 22); ctx.lineTo(xe, ligne + 22); ctx.stroke();
    ctx.fillStyle = 'rgba(' + coul + ',1)'; ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
    texte(ctx, String(e.nom), xe, ligne, { aligne: gauche ? 'left' : 'right' });
    texte(ctx, e.valeur, xe, ligne + 18, { aligne: gauche ? 'left' : 'right', taille: 17, couleur: 'rgba(' + coul + ',1)' });
  }

  /* ---------------------------------------------------------------
     La scène : un canvas, sa fiche, sa barre du bas.
     o : {
       titre, interactions: ['rotation','zoom','detail','filtre','temps','assembler'],
       hauteur (px), lacet, tangage, auto (rotation lente, vrai par défaut si « rotation »),
       filtres: ['Tous', …], temps: { n, depart, etiquette(i) },
       dessiner(ctx, W, H, etat, S)        → dessine une image ;
       toucher(x, y, etat, S)             → { titre, lignes: [...] } ou null (pour « détail ») ;
       pieces: n (nombre de pièces glissables), saisir(x, y, etat, S) → indice de pièce ou -1
     }
     etat : { lacet, tangage, zoom, filtre, t, eclate (0 à 1), decal: [[dx,dy],…], temps (secondes), choisi }
     S.proj(x, y, z) → [sx, sy, z, p] (avec la rotation et le zoom de l'image en cours)
     --------------------------------------------------------------- */
  function scene(conteneur, o) {
    // Options d'une description { modele, titre, donnees, options } (voir docs/MODELES.md)
    var extra = J.modeleCommun.optionsSuivantes; J.modeleCommun.optionsSuivantes = null;
    if (extra) ['titre', 'hauteur', 'lacet', 'tangage', 'echelle', 'auto'].forEach(function (k) { if (extra[k] !== undefined) o[k] = extra[k]; });
    var inter = o.interactions || [];
    var a = function (n) { return inter.indexOf(n) >= 0; };
    var id = 'modele-' + (++nbScenes);
    var canvas = h('canvas', { class: 'modele-canvas', tabindex: '0', role: 'img', 'aria-label': o.titre || 'Modèle', id: id });
    canvas.style.height = (o.hauteur || 400) + 'px';
    var fiche = h('div', { class: 'modele-fiche', hidden: true, 'aria-live': 'polite' });
    var barre = h('div', { class: 'modele-barre' });
    var curseur = null, texteTemps = null, ligneTemps = null;
    var boite = h('div', { class: 'modele-scene' }, h('div', { class: 'modele-cadre' }, canvas, fiche), barre);
    conteneur.appendChild(boite);

    var etat0 = function () {
      return { lacet: o.lacet == null ? 0.6 : o.lacet, tangage: o.tangage == null ? 0.28 : o.tangage, zoom: 1, filtre: 0,
        t: o.temps ? (o.temps.depart == null ? o.temps.n - 1 : o.temps.depart) : 0, eclate: 0, eclateCible: 0,
        decal: [], temps: 0, choisi: -1, aimante: -1, eclair: 0 };
    };
    var etat = etat0();
    var m = window.Proj3D.matrice(), out = [0, 0, 0, 0], cam = { cx: 0, cy: 0, E: 100, persp: 0.14 };
    var S = {
      canvas: canvas, etat: etat, couleurs: C,
      proj: function (x, y, z) { window.Proj3D.projeter(m, x, y, z, cam, out); return [out[0], out[1], out[2], out[3]]; },
      echelle: function () { return cam.E; },
      redessiner: function () { demander(); },
      fiche: montrerFiche,
      boite: boite
    };

    /* --- Boucle : seulement quand il y a quelque chose qui bouge, et une seule scène à la fois --- */
    var enCours = false, arret = false, visible = true, vu = false, dernier = 0, pauseAuto = 0;
    var auto = a('rotation') && o.auto !== false && !reduit;
    function bouge() {
      return auto || Math.abs(etat.eclate - etat.eclateCible) > 0.002 || etat.decal.some(function (d) { return d && d.retour; }) || etat.eclair > 0 || glisse || o.anime;
    }
    function demander() { if (!enCours && !arret) { enCours = true; requestAnimationFrame(image); } }
    function image(t) {
      enCours = false;
      if (arret) return;
      S.images = (S.images || 0) + 1;
      if (canvas.isConnected) vu = true; else { if (vu) arreter(); return; }
      if (actif && actif !== S && bouge()) actif.pause(); // une seule scène animée
      if (bouge()) actif = S;
      var dt = dernier ? Math.min(0.1, (t - dernier) / 1000) : 0.016; dernier = t;
      etat.temps += reduit ? 0 : dt;
      if (auto && t > pauseAuto && !glisse) etat.lacet += dt * 0.18;
      etat.eclate += (etat.eclateCible - etat.eclate) * (1 - Math.exp(-7 * dt));
      var retour = Math.exp(-13.4 * dt); // temps écoulé : même vitesse à 60 et à 240 Hz
      if (Math.abs(etat.eclate - etat.eclateCible) < 0.002) etat.eclate = etat.eclateCible;
      etat.decal.forEach(function (d) { if (d && d.retour) { d[0] *= retour; d[1] *= retour; if (Math.abs(d[0]) + Math.abs(d[1]) < 0.5) { d[0] = d[1] = 0; d.retour = false; } } });
      if (etat.eclair > 0) etat.eclair = Math.max(0, etat.eclair - dt * 2.5);
      var n = net(canvas), W = n.W, H = n.H;
      cam.cx = W / 2; cam.cy = H / 2 + (o.decalageY || 0) + (o.decalageK || 0) * Math.min(W, H); cam.E = Math.min(W, H) * (o.echelle || 0.3) * etat.zoom;
      window.Proj3D.rotation(m, etat.lacet, etat.tangage);
      try { o.dessiner(n.ctx, W, H, etat, S); } catch (e) { console.error(e); arreter(); return; }
      if (bouge() && visible && !document.hidden && actif === S) demander();
    }
    function arreter() { arret = true; if (actif === S) actif = null; if (io) io.disconnect(); toutes = toutes.filter(function (x) { return x !== S; }); }
    S.pause = function () { if (actif === S) actif = null; auto = false; };
    S.arreter = arreter;
    toutes.push(S);
    var io = window.IntersectionObserver ? new IntersectionObserver(function (l) { visible = l[0].isIntersecting; if (visible) demander(); }) : null;
    if (io) io.observe(canvas);

    /* --- La fiche (détail) --- */
    function montrerFiche(f) {
      fiche.textContent = '';
      if (!f) { fiche.hidden = true; return; }
      fiche.appendChild(h('div', { class: 'etiquette', text: f.titre }));
      (f.lignes || []).forEach(function (l) { fiche.appendChild(h('div', { class: 'mf-ligne', text: l })); });
      fiche.appendChild(h('button', { class: 'btn discret petit', type: 'button', text: 'Fermer', onclick: function () { montrerFiche(null); etat.choisi = -1; demander(); canvas.focus({ preventScroll: true }); } }));
      fiche.hidden = false;
    }

    /* --- Gestes --- */
    var x0 = 0, y0 = 0, xd = 0, yd = 0, glisse = null, piece = -1;
    function pos(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    canvas.addEventListener('pointerdown', function (e) {
      var p = pos(e); x0 = xd = p[0]; y0 = yd = p[1]; piece = -1;
      if (o.saisir) piece = o.saisir(p[0], p[1], etat, S);
      glisse = piece >= 0 ? 'piece' : (a('rotation') ? 'rotation' : 'clic');
      if (piece >= 0) { etat.decal[piece] = etat.decal[piece] || [0, 0]; etat.decal[piece].retour = false; etat.choisi = piece; }
      pauseAuto = performance.now() + 5000;
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      actif = S; demander();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!glisse) { if (o.survol) { var q = pos(e); if (o.survol(q[0], q[1], etat, S)) demander(); } return; }
      var p = pos(e), dx = p[0] - xd, dy = p[1] - yd; xd = p[0]; yd = p[1];
      if (glisse === 'rotation') { etat.lacet += dx * 0.01; etat.tangage = Math.max(-1.25, Math.min(1.25, etat.tangage + dy * 0.006)); }
      else if (glisse === 'piece') { etat.decal[piece][0] += dx; etat.decal[piece][1] += dy; }
      demander();
    });
    function fin(e) {
      if (!glisse) return;
      var p = pos(e), court = Math.abs(p[0] - x0) + Math.abs(p[1] - y0) < 5;
      if (glisse === 'piece' && !court) {
        var d = etat.decal[piece];
        // Aimant : près de sa place, la pièce y retourne et s'allume
        if (Math.hypot(d[0], d[1]) < 40 && etat.eclateCible === 0) { d.retour = true; etat.aimante = piece; etat.eclair = 1; }
      }
      if (court && a('detail') && o.toucher) {
        var f = o.toucher(p[0], p[1], etat, S);
        montrerFiche(f || null);
      }
      glisse = null; demander();
    }
    canvas.addEventListener('pointerup', fin);
    canvas.addEventListener('pointercancel', function () { glisse = null; });
    if (a('zoom')) canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      etat.zoom = Math.max(0.6, Math.min(2.6, etat.zoom * Math.exp(-e.deltaY * 0.0012)));
      pauseAuto = performance.now() + 5000; demander();
    }, { passive: false });
    canvas.addEventListener('keydown', function (e) {
      var k = e.key, fait = true;
      if (a('rotation') && k === 'ArrowLeft') etat.lacet -= 0.15;
      else if (a('rotation') && k === 'ArrowRight') etat.lacet += 0.15;
      else if (a('rotation') && k === 'ArrowUp') etat.tangage = Math.max(-1.25, etat.tangage - 0.1);
      else if (a('rotation') && k === 'ArrowDown') etat.tangage = Math.min(1.25, etat.tangage + 0.1);
      else if (a('zoom') && (k === '+' || k === '=')) etat.zoom = Math.min(2.6, etat.zoom * 1.15);
      else if (a('zoom') && k === '-') etat.zoom = Math.max(0.6, etat.zoom / 1.15);
      else fait = false;
      if (fait) { e.preventDefault(); e.stopPropagation(); pauseAuto = performance.now() + 5000; demander(); }
    });

    /* --- Barre du bas : 4 boutons au plus --- */
    function bouton(t, fn, idb) { var b = h('button', { class: 'btn petit', type: 'button', text: t, 'data-geste': idb }); b.addEventListener('click', fn); barre.appendChild(b); return b; }
    if (a('filtre') && o.filtres && o.filtres.length > 1) {
      var bf = bouton('Filtre : ' + o.filtres[0], function () {
        etat.filtre = (etat.filtre + 1) % o.filtres.length; etat.decal = []; etat.choisi = -1; bf.textContent = 'Filtre : ' + o.filtres[etat.filtre]; montrerFiche(null); demander();
      }, 'filtre');
    }
    if (a('temps') && o.temps) {
      curseur = h('input', { type: 'range', min: '0', max: String(o.temps.n - 1), step: '1', value: String(etat.t), 'aria-label': 'Temps' });
      texteTemps = h('span', { class: 'mt-texte', text: o.temps.etiquette(etat.t) });
      ligneTemps = h('div', { class: 'modele-temps', hidden: true }, curseur, texteTemps);
      boite.insertBefore(ligneTemps, barre);
      curseur.addEventListener('input', function () { etat.t = +curseur.value; texteTemps.textContent = o.temps.etiquette(etat.t); demander(); });
      var bt = bouton('Temps', function () { ligneTemps.hidden = !ligneTemps.hidden; bt.setAttribute('aria-pressed', String(!ligneTemps.hidden)); if (!ligneTemps.hidden) curseur.focus(); }, 'temps');
      bt.setAttribute('aria-pressed', 'false');
    }
    if (a('assembler')) {
      var ba = bouton('Éclater', function () {
        etat.eclateCible = etat.eclateCible ? 0 : 1;
        etat.decal.forEach(function (d) { if (d) d.retour = true; });
        ba.textContent = etat.eclateCible ? 'Assembler' : 'Éclater'; demander();
      }, 'assembler');
    }
    if (inter.length) bouton('Réinitialiser', function () {
      var nv = etat0(); Object.keys(nv).forEach(function (k) { etat[k] = nv[k]; });
      if (curseur) { curseur.value = String(etat.t); texteTemps.textContent = o.temps.etiquette(etat.t); }
      if (bf) bf.textContent = 'Filtre : ' + o.filtres[0];
      if (ba) ba.textContent = 'Éclater';
      auto = a('rotation') && o.auto !== false && !reduit; montrerFiche(null); demander();
    }, 'reinitialiser');
    // Aide en une ligne : les gestes de cette scène
    var gestes = [];
    if (a('rotation')) gestes.push('glisser : tourner');
    if (a('zoom')) gestes.push('molette : zoom');
    if (a('detail')) gestes.push('clic : détail');
    if (a('assembler')) gestes.push('pièces déplaçables');
    if (gestes.length) boite.appendChild(h('p', { class: 'texte-aide modele-gestes', text: api.majuscule(gestes.join(' · ')) + '.' }));

    demander();
    return S;
  }

  /* Sol de projection : une grille au niveau y (quelques lignes, pas de cercle) */
  function sol(ctx, S, y, r, n, alpha) {
    ctx.strokeStyle = 'rgba(' + C.BLEU + ',' + (alpha || 0.1) + ')'; ctx.lineWidth = 1; ctx.beginPath();
    for (var k = -n; k <= n; k++) {
      var v = k / n * r, a1 = S.proj(v, y, -r), b1 = S.proj(v, y, r), a2 = S.proj(-r, y, v), b2 = S.proj(r, y, v);
      ctx.moveTo(a1[0], a1[1]); ctx.lineTo(b1[0], b1[1]); ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]);
    }
    ctx.stroke();
  }
  /* Trace une liste de segments 3D (avec un décalage x, y, z et un décalage écran dx, dy) */
  function segments(ctx, S, l, ox, oy, oz, dx, dy) {
    ox = ox || 0; oy = oy || 0; oz = oz || 0; dx = dx || 0; dy = dy || 0;
    ctx.beginPath();
    for (var i = 0; i < l.length; i++) {
      var a = S.proj(l[i][0][0] + ox, l[i][0][1] + oy, l[i][0][2] + oz), b = S.proj(l[i][1][0] + ox, l[i][1][1] + oy, l[i][1][2] + oz);
      ctx.moveTo(a[0] + dx, a[1] + dy); ctx.lineTo(b[0] + dx, b[1] + dy);
    }
    ctx.stroke();
  }
  /* Le point projeté le plus proche de (x, y) parmi une liste [[sx, sy], …] : indice ou -1 */
  function plusProche(liste, x, y, rayon) {
    var best = -1, dmin = (rayon || 18) * (rayon || 18);
    liste.forEach(function (p, i) { if (!p) return; var d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (d < dmin) { dmin = d; best = i; } });
    return best;
  }

  /* Mini-visuel : prépare le canvas (taille fixée par l'appelant) → { ctx, W, H } */
  function mini(canvas) { return net(canvas); }

  /* Courbe simple dans un rectangle (pour les minis) : serie de nombres */
  function courbe(ctx, serie, x, y, w, hh, coul, o) {
    o = o || {};
    if (!serie || serie.length < 2) return;
    var min = o.min != null ? o.min : Math.min.apply(null, serie), max = o.max != null ? o.max : Math.max.apply(null, serie);
    if (max - min < 1e-9) { max = min + 1; }
    ctx.beginPath();
    serie.forEach(function (v, i) { var px = x + i / (serie.length - 1) * w, py = y + hh - (v - min) / (max - min) * hh; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.strokeStyle = 'rgba(' + (coul || C.BLEU) + ',' + (o.alpha || 0.95) + ')'; ctx.lineWidth = o.epais || 1.5; ctx.stroke();
    if (o.remplir) { ctx.lineTo(x + w, y + hh); ctx.lineTo(x, y + hh); ctx.closePath(); ctx.fillStyle = 'rgba(' + (coul || C.BLEU) + ',.12)'; ctx.fill(); }
    if (o.point !== false) { var dv = serie[serie.length - 1]; ctx.fillStyle = 'rgba(' + (coul || C.BLEU) + ',1)'; ctx.fillRect(x + w - 2, y + hh - (dv - min) / (max - min) * hh - 2, 4, 4); }
  }

  /* Images dessinées par chaque scène ouverte (les tests vérifient qu'une seule est animée) */
  function compteurs() { toutes = toutes.filter(function (x) { return x.canvas && x.canvas.isConnected; }); return toutes.map(function (x) { return x.images || 0; }); }
  // scenes() : les scènes ouvertes et leur état (lu par les tests)
  function scenes() { return toutes.slice(); }
  J.modeleCommun = { compteurs: compteurs, scenes: scenes, scene: scene, mini: mini, net: net, sol: sol, segments: segments, plusProche: plusProche, graine: graine, boite: boite, cercle: cercle, texte: texte, etiquettes: etiquettes, etiquette: etiquette, courbe: courbe, couleurs: C, reduit: reduit };
})();
