/* =====================================================================
   JARVIS · La sphère (dessin en canvas 2D) · version V3
   ---------------------------------------------------------------------
   AUCUN ANNEAU : la sphère se lit seulement par sa matière.
   - Trois couches de points (coque à relief de cortex, couche à 72 %, noyau à 35 %).
   - Une trame très fine de méridiens et de parallèles (5 %), effacée vers le bord.
   - Une lueur interne : dégradé bleu profond, noyau qui respire, bord plus clair, reflet.
   - 80 particules qui dérivent lentement, dedans et autour.
   - Chaque branche (dossier de notes) = une calotte de points plus dense, teintée.
   - Chaque note = un neurone ; filaments courbes qui passent À L'INTÉRIEUR.
   - Option « onde » : un trait fin pleine largeur pendant l'écoute et la réponse,
     dessiné derrière la sphère (et derrière les widgets, posés au-dessus du canvas).
   Utilisation : const s = Sphere.creer(canvas, { cadre: fn, onde: true });
                 s.donnees(branches, notes, liens);
   cadre() renvoie { cx, cy, R } en pixels du canvas : où dessiner la sphère.
   ===================================================================== */
(function () {
  'use strict';

  var TAU = Math.PI * 2;

  /* Petit « hachage » : transforme un texte en nombre stable. */
  function hachage(texte) {
    var h = 2166136261;
    texte = String(texte);
    for (var i = 0; i < texte.length; i++) { h ^= texte.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  /* Générateur de nombres « au hasard » mais toujours les mêmes pour une même graine. */
  function alea(graine) {
    return function () {
      graine = (graine + 0x6D2B79F5) | 0;
      var t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normaliser(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function lisser(actuel, cible, vitesse, dt) { return actuel + (cible - actuel) * (1 - Math.exp(-vitesse * dt)); }
  function angleCourt(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  /* Bruit doux et stable sur la sphère (sert au relief du cortex) : entre -1 et 1 environ */
  function bruit(x, y, z) {
    return (Math.sin(3.1 * x + 1.3 * y + 0.4) + Math.sin(2.7 * y + 2.1 * z + 0.7) + Math.sin(3.7 * z - 1.9 * x + 2.1) +
      0.6 * Math.sin(7.3 * x + 5.1 * y - 3.2 * z) + 0.4 * Math.sin(-6.1 * y + 8.3 * z + 1.1 * x)) / 3.2;
  }

  /* Couleurs (reprises du CSS) */
  var C = { bleu: '76,201,255', profond: '31,120,200', turquoise: '63,214,198', orange: '255,138,61', jaune: '255,216,74', blanc: '226,242,255', texte: '#EAF5FF' };
  /* Nuance d'une branche : de bleu profond à turquoise, en passant par le bleu glacé (jamais arc-en-ciel) */
  function couleurBranche(i, n) {
    var t = n <= 1 ? 0.5 : i / (n - 1), a, b, k;
    var p = [[31, 120, 200], [76, 201, 255], [63, 214, 198]];
    if (t < 0.5) { a = p[0]; b = p[1]; k = t * 2; } else { a = p[1]; b = p[2]; k = (t - 0.5) * 2; }
    return Math.round(a[0] + (b[0] - a[0]) * k) + ',' + Math.round(a[1] + (b[1] - a[1]) * k) + ',' + Math.round(a[2] + (b[2] - a[2]) * k);
  }

  /* Réglages des états */
  var ETATS = {
    veille:    { taille: 1,    halo: .32, vitesse: 1,   impulsions: 3 },
    ecoute:    { taille: .955, halo: .66, vitesse: 1,   impulsions: 3 },
    recherche: { taille: 1,    halo: .45, vitesse: 1.4, impulsions: 9 },
    reponse:   { taille: 1,    halo: .52, vitesse: 1.2, impulsions: 8 },
    alerte:    { taille: 1,    halo: .5,  vitesse: 1,   impulsions: 3 },
    action:    { taille: .98,  halo: .58, vitesse: 3,   impulsions: 10 }
  };

  /* Petites images floues (lueurs), préparées une fois : bien plus rapide qu'un dégradé par point */
  var sprites = {};
  function sprite(rgb, dur) {
    var cle = rgb + (dur ? 'd' : '');
    if (sprites[cle]) return sprites[cle];
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (dur) { g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(' + rgb + ',1)'); g.addColorStop(0.42, 'rgba(' + rgb + ',.35)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); }
    else { g.addColorStop(0, 'rgba(' + rgb + ',.9)'); g.addColorStop(0.25, 'rgba(' + rgb + ',.45)'); g.addColorStop(0.6, 'rgba(' + rgb + ',.1)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); }
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    sprites[cle] = c;
    return c;
  }

  function creer(canvas, options) {
    options = options || {};
    var ctx = canvas.getContext('2d');
    var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // --- Taille et netteté du canvas ---
    var L = 1, H = 1, dpr = 1;
    function redimensionner() {
      var r = canvas.getBoundingClientRect();
      L = Math.max(1, r.width); H = Math.max(1, r.height);
      // Qualité allégée : moins de pixels à dessiner (niveau 1 : 85 %, niveau 2 : 75 %)
      dpr = Math.min(2, window.devicePixelRatio || 1) * (niveau === 2 ? 0.75 : niveau === 1 ? 0.85 : 1);
      canvas.width = Math.round(L * dpr); canvas.height = Math.round(H * dpr);
      dessinDemande = true;
    }
    if (window.ResizeObserver) new ResizeObserver(redimensionner).observe(canvas);
    window.addEventListener('resize', redimensionner);

    // --- Où dessiner : centre et rayon (cible), lissés pour les changements de mode ---
    function cadreDefaut() { return { cx: L / 2, cy: H / 2, R: Math.max(10, Math.min(L, H) * 0.42) }; }
    var cadreFn = options.cadre || cadreDefaut;
    var pos = null; // { cx, cy, R } affiché
    function cadreCible() { var c = cadreFn(); return c && c.R > 0 ? c : cadreDefaut(); }

    // --- Points de structure ---
    var qualiteChoisie = 'auto', niveau = 0; // niveau 0 = pleine, 1 = moyenne, 2 = légère
    var px = [], py = [], pz = [], pl = [], pc = []; // position, luminosité de la couche, couleur (0 = bleu, 1.. = branche)
    var trame = [];      // segments de méridiens et parallèles : [x1,y1,z1,x2,y2,z2,...]
    var particules = [];
    var nbCoque = 0;
    function construireStructure() {
      var facteur = niveau === 0 ? 1 : niveau === 1 ? 0.62 : 0.4;
      var n1 = Math.round(1400 * facteur), n2 = Math.round(600 * facteur), n3 = Math.round(200 * facteur);
      px = []; py = []; pz = []; pl = []; pc = [];
      var or = Math.PI * (3 - Math.sqrt(5));
      function couche(n, rayon, lum, relief) {
        for (var i = 0; i < n; i++) {
          var y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), th = or * i;
          var x = Math.cos(th) * r, z = Math.sin(th) * r;
          var k = rayon * (relief ? 1 + 0.04 * bruit(x, y, z) : 1);
          px.push(x * k); py.push(y * k); pz.push(z * k); pl.push(lum); pc.push(0);
        }
      }
      couche(n1, 1, 1, true);
      nbCoque = n1;
      couche(n2, 0.72, 0.55, false);
      couche(n3, 0.35, 0.85, false);
      // Trame : 12 méridiens et 7 parallèles, découpés en petits segments
      trame = [];
      var seg = niveau === 2 ? 24 : 40;
      for (var m = 0; m < 12; m++) {
        var a = m * Math.PI / 12;
        for (var s = 0; s < seg; s++) {
          var t1 = s / seg * TAU, t2 = (s + 1) / seg * TAU;
          trame.push(Math.cos(a) * Math.sin(t1), Math.cos(t1), Math.sin(a) * Math.sin(t1), Math.cos(a) * Math.sin(t2), Math.cos(t2), Math.sin(a) * Math.sin(t2));
        }
      }
      for (var p = 1; p <= 7; p++) {
        var lat = -Math.PI / 2 + p * Math.PI / 8, yy = Math.sin(lat), rr = Math.cos(lat);
        for (var s2 = 0; s2 < seg; s2++) {
          var u1 = s2 / seg * TAU, u2 = (s2 + 1) / seg * TAU;
          trame.push(Math.cos(u1) * rr, yy, Math.sin(u1) * rr, Math.cos(u2) * rr, yy, Math.sin(u2) * rr);
        }
      }
      // 80 particules (moins en qualité légère), qui dérivent lentement
      particules = [];
      var hasard = alea(42), np = niveau === 2 ? 40 : 80;
      for (var q = 0; q < np; q++) {
        var v = normaliser([hasard() * 2 - 1, hasard() * 2 - 1, hasard() * 2 - 1]), d = 0.25 + 1.1 * Math.sqrt(hasard());
        particules.push({ x: v[0] * d, y: v[1] * d, z: v[2] * d, vx: (hasard() - .5) * .05, vy: (hasard() - .5) * .05, vz: (hasard() - .5) * .05, ph: hasard() * TAU });
      }
      teinterCalottes();
      dessinDemande = true;
    }

    // --- Données de la mémoire ---
    var branches = [], notes = [], liens = [], filaments = [], parId = {};
    var calotte = []; // points en plus, plus denses, dans la calotte de chaque branche
    function donnees(listeBranches, listeNotes, listeLiens) {
      branches = []; notes = []; liens = []; filaments = []; parId = {};
      var maintenant = Date.now();
      var nb = (listeBranches || []).length;
      var compte = {};
      (listeNotes || []).forEach(function (n) { compte[n.branche] = (compte[n.branche] || 0) + 1; });
      (listeBranches || []).forEach(function (b, i) {
        // Position stable sur la sphère, calculée depuis le nom, écartée des autres branches.
        var essai = 0, v;
        do {
          var h1 = hachage(b.nom.toLowerCase() + '#' + essai), h2 = hachage('φ' + b.nom.toLowerCase() + '#' + essai);
          var th = (h1 / 4294967296) * TAU, ph = Math.acos(0.86 * (2 * (h2 / 4294967296) - 1));
          v = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
          essai++;
        } while (essai < 30 && branches.some(function (o) { return o.v[0] * v[0] + o.v[1] * v[1] + o.v[2] * v[2] > 0.62; }));
        var o = { id: b.id, nom: b.nom, v: v, type: 'branche', p: null, couleur: couleurBranche(i, nb), ic: i + 1, nbNotes: compte[b.id] || 0 };
        branches.push(o); parId[b.id] = o;
      });
      (listeNotes || []).forEach(function (n) {
        var br = parId[n.branche];
        var base = br ? br.v : [0, 0, 1];
        var h = alea(hachage(n.id));
        // Décalage dans le plan tangent : les notes forment une grappe autour de leur branche.
        var a = normaliser([base[1] * 0.3 - base[2], base[0] + base[2] * 0.2, base[0] * 0.5 + base[1]]);
        var bv = [base[1] * a[2] - base[2] * a[1], base[2] * a[0] - base[0] * a[2], base[0] * a[1] - base[1] * a[0]];
        var ang = h() * TAU, dist = 0.14 + 0.28 * Math.sqrt(h());
        var v = normaliser([
          base[0] + (a[0] * Math.cos(ang) + bv[0] * Math.sin(ang)) * dist,
          base[1] + (a[1] * Math.cos(ang) + bv[1] * Math.sin(ang)) * dist,
          base[2] + (a[2] * Math.cos(ang) + bv[2] * Math.sin(ang)) * dist
        ]);
        var k = 0.9 + 0.08 * h();
        var o = { id: n.id, titre: n.titre, branche: n.branche, v: [v[0] * k, v[1] * k, v[2] * k], type: 'note', recente: maintenant - (n.modifie || 0) < 86400000, p: null, nbLiens: 0 };
        notes.push(o); parId[n.id] = o;
        if (br) filaments.push({ a: o, b: br, creux: 0.55, lien: false });
      });
      (listeLiens || []).forEach(function (l) {
        var a = parId[l[0]], b = parId[l[1]];
        if (!a || !b) return;
        a.nbLiens++; b.nbLiens++;
        var f = { a: a, b: b, creux: 0.3, lien: true };
        liens.push(f); filaments.push(f);
      });
      teinterCalottes();
      dessinDemande = true;
    }
    /* Les points de la coque proches d'une branche prennent sa nuance ; on ajoute des points dans sa calotte. */
    function teinterCalottes() {
      for (var i = 0; i < nbCoque; i++) {
        pc[i] = 0;
        var l = Math.hypot(px[i], py[i], pz[i]) || 1, meilleur = 0.84;
        for (var j = 0; j < branches.length; j++) {
          var v = branches[j].v, c = (px[i] * v[0] + py[i] * v[1] + pz[i] * v[2]) / l;
          if (c > meilleur) { meilleur = c; pc[i] = branches[j].ic; }
        }
      }
      calotte = [];
      var parCalotte = niveau === 0 ? 80 : niveau === 1 ? 50 : 30;
      branches.forEach(function (b) {
        var h = alea(hachage('calotte' + b.id));
        var a = normaliser([b.v[1] - b.v[2], b.v[2] - b.v[0], b.v[0] - b.v[1] + 0.01]);
        var bv = [b.v[1] * a[2] - b.v[2] * a[1], b.v[2] * a[0] - b.v[0] * a[2], b.v[0] * a[1] - b.v[1] * a[0]];
        for (var k = 0; k < parCalotte; k++) {
          var ang = h() * TAU, dist = 0.55 * Math.sqrt(h());
          var v = normaliser([b.v[0] + (a[0] * Math.cos(ang) + bv[0] * Math.sin(ang)) * dist, b.v[1] + (a[1] * Math.cos(ang) + bv[1] * Math.sin(ang)) * dist, b.v[2] + (a[2] * Math.cos(ang) + bv[2] * Math.sin(ang)) * dist]);
          var r = 0.97 + 0.06 * h();
          calotte.push(v[0] * r, v[1] * r, v[2] * r, b.ic);
        }
      });
    }

    // --- Rotation et interactions ---
    var lacet = 0.6, tangage = -0.22;
    var vLacet = 0, vTangage = 0, cibleRot = null;
    var zoomFacteur = 1, zoomCible = 1;
    var modeActuel = 'accueil';
    var survolId = null, choisiId = null;
    var trouves = {}, trouvesFin = 0, allumes = {}, allumesFin = 0;
    var rappelSurvol = null, rappelClic = null;
    var cl = 1, sl = 0, ct = 1, st = 0; // cosinus et sinus de la rotation, mis à jour à chaque image

    var E = 1, ECX = 0, ECY = 0; // rayon affiché et centre (pixels du canvas)
    function projeterXYZ(x, y, z, out) {
      var x1 = x * cl + z * sl, z1 = -x * sl + z * cl;
      var y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
      var p = 1 + z2 * 0.12;
      out.x = ECX + x1 * E * p; out.y = ECY - y2 * E * p; out.z = z2; out.p = p;
      return out;
    }
    function projeter(v) { return projeterXYZ(v[0], v[1], v[2], {}); }

    function dansSphere(mx, my, marge) {
      if (!pos) return false;
      var dx = mx - pos.cx, dy = my - pos.cy;
      return dx * dx + dy * dy < Math.pow(pos.R * zoomFacteur * (marge || 1.1), 2);
    }
    function pointLocal(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

    var glisse = null;
    canvas.addEventListener('pointerdown', function (e) {
      var m = pointLocal(e);
      if (!dansSphere(m.x, m.y, 1.12) && !chercherPoint(m.x, m.y)) return; // en dehors de la sphère : on laisse faire la page
      glisse = { x: e.clientX, y: e.clientY, t: performance.now(), bouge: 0, id: e.pointerId };
      vLacet = 0; vTangage = 0; cibleRot = null;
    });
    canvas.addEventListener('pointermove', function (e) {
      var m = pointLocal(e);
      if (glisse && glisse.id === e.pointerId) {
        var dx = e.clientX - glisse.x, dy = e.clientY - glisse.y;
        glisse.bouge += Math.abs(dx) + Math.abs(dy);
        if (glisse.bouge > 6 && !glisse.capture) { glisse.capture = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} canvas.classList.add('glisse'); }
        if (glisse.capture) {
          var now = performance.now(), dt = Math.max(8, now - glisse.t);
          lacet += dx * 0.006; tangage += dy * 0.006;
          vLacet = dx * 0.006 / (dt / 1000); vTangage = dy * 0.006 / (dt / 1000);
          glisse.t = now; dessinDemande = true;
        }
        glisse.x = e.clientX; glisse.y = e.clientY;
        return;
      }
      var id = chercherPoint(m.x, m.y);
      canvas.style.cursor = id ? 'pointer' : dansSphere(m.x, m.y) ? 'grab' : '';
      if (id !== survolId) {
        survolId = id; dessinDemande = true;
        if (rappelSurvol) rappelSurvol(id);
      }
    });
    function finGlisse(e) {
      if (!glisse || glisse.id !== e.pointerId) return;
      var clic = glisse.bouge <= 6 && e.type === 'pointerup';
      if (!glisse.capture || performance.now() - glisse.t > 90) { vLacet = 0; vTangage = 0; }
      canvas.classList.remove('glisse');
      glisse = null;
      if (clic && rappelClic) { var m = pointLocal(e); rappelClic(chercherPoint(m.x, m.y)); }
    }
    canvas.addEventListener('pointerup', finGlisse);
    canvas.addEventListener('pointercancel', finGlisse);
    canvas.addEventListener('pointerleave', function () { if (survolId) { survolId = null; dessinDemande = true; if (rappelSurvol) rappelSurvol(null); } });
    canvas.addEventListener('wheel', function (e) {
      if (modeActuel !== 'memoire') return; // la molette ne zoome que dans la Mémoire
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });

    function chercherPoint(mx, my) {
      var meilleur = null, dMin = 14 * 14;
      var tous = notes.concat(branches);
      for (var i = 0; i < tous.length; i++) {
        var o = tous[i];
        if (!o.p || o.p.z < -0.15) continue;
        var dx = o.p.x - mx, dy = o.p.y - my, dd = dx * dx + dy * dy;
        if (dd < dMin) { dMin = dd; meilleur = o.id; }
      }
      return meilleur;
    }

    // --- État (veille, écoute, recherche, réponse, alerte, action) ---
    var etatNom = 'veille';
    var lisse = { taille: 1, halo: .32, vitesse: 1, jaune: 0, onde: 0 };
    var vagueDebut = -10;
    function etat(nom) {
      if (!ETATS[nom]) nom = 'veille';
      if (nom === etatNom) return;
      etatNom = nom;
      if (nom === 'recherche') vagueDebut = temps;
      dessinDemande = true;
    }
    function recherche(ids) {
      trouves = {}; (ids || []).forEach(function (id) { trouves[id] = true; });
      trouvesFin = temps + 9; vagueDebut = temps; dessinDemande = true;
    }
    function allumer(ids, duree) {
      allumes = {}; (ids || []).forEach(function (id) { allumes[id] = true; });
      allumesFin = temps + (duree || 6); dessinDemande = true;
    }
    /* Tourne la sphère pour amener un neurone (ou une branche) devant. */
    function selectionner(id) {
      choisiId = id || null; dessinDemande = true;
      var o = id && parId[id];
      if (!o) return null;
      var v = o.v, cibleL = Math.atan2(-v[0], v[2]);
      var z1 = -v[0] * Math.sin(cibleL) + v[2] * Math.cos(cibleL);
      var cibleT = Math.atan2(v[1], z1);
      cibleRot = { l: lacet + angleCourt(cibleL - lacet), t: tangage + angleCourt(cibleT - tangage) };
      vLacet = 0; vTangage = 0;
      return position();
    }
    function positionEcran(id) {
      var o = parId[id];
      if (!o || !o.p) return null;
      var r = canvas.getBoundingClientRect();
      return { x: r.left + o.p.x, y: r.top + o.p.y, devant: o.p.z > -0.1 };
    }
    /* Centre et rayon affichés, en coordonnées de l'écran */
    function position() {
      if (!pos) return null;
      var r = canvas.getBoundingClientRect();
      return { x: r.left + pos.cx, y: r.top + pos.cy, R: pos.R };
    }
    function voisins(id) {
      var res = [];
      liens.forEach(function (l) { if (l.a.id === id) res.push(l.b.id); else if (l.b.id === id) res.push(l.a.id); });
      return res;
    }
    function zoom(f) { zoomCible = Math.max(0.6, Math.min(2.2, zoomCible * f)); dessinDemande = true; }
    function mode(nom) {
      modeActuel = nom;
      canvas.style.touchAction = nom === 'memoire' ? 'none' : 'pan-y';
      if (nom !== 'memoire') { zoomCible = 1; choisiId = null; }
      dessinDemande = true;
    }

    // --- Boucle d'animation ---
    var temps = 0, dernier = 0, actif = true, dessinDemande = true, idAnim = 0;
    var images = 0, chrono = 0, fpsMesure = 60, historiqueFps = [];
    var dernierDessin = 0;
    function boucle(t) {
      idAnim = requestAnimationFrame(boucle);
      var dt = dernier ? Math.min(0.05, (t - dernier) / 1000) : 0.016;
      dernier = t;
      temps += dt;
      var cible = cadreCible();
      var bouge = !pos || Math.abs(pos.cx - cible.cx) > 0.3 || Math.abs(pos.cy - cible.cy) > 0.3 || Math.abs(pos.R - cible.R) > 0.3;
      // Mouvement réduit : on ne redessine que si quelque chose change (au plus 4 fois par seconde sinon)
      if (reduit && !dessinDemande && !glisse && !cibleRot && !bouge && t - dernierDessin < 250) return;
      dernierDessin = t;
      mettreAJour(dt, cible);
      dessiner();
      dessinDemande = false;
      // Images par seconde + qualité automatique
      images++; chrono += dt;
      if (chrono >= 1) {
        fpsMesure = Math.round(images / chrono); images = 0; chrono = 0;
        historiqueFps.push(fpsMesure); if (historiqueFps.length > 60) historiqueFps.shift();
        var n = historiqueFps.length;
        if (qualiteChoisie === 'auto' && !reduit && n >= 3 && niveau < 2 && historiqueFps[n - 1] < 45 && historiqueFps[n - 2] < 45 && historiqueFps[n - 3] < 45) {
          niveau++; construireStructure(); redimensionner(); historiqueFps.length = 0;
        }
      }
    }

    function mettreAJour(dt, cible) {
      // Le cadre glisse doucement vers sa cible (la sphère rapetisse ou grandit sans saut)
      if (!pos || reduit || options.sansTransition) pos = { cx: cible.cx, cy: cible.cy, R: cible.R };
      else {
        pos.cx = lisser(pos.cx, cible.cx, 7, dt); pos.cy = lisser(pos.cy, cible.cy, 7, dt); pos.R = lisser(pos.R, cible.R, 7, dt);
        if (Math.abs(pos.cx - cible.cx) < 0.25) pos.cx = cible.cx;
        if (Math.abs(pos.cy - cible.cy) < 0.25) pos.cy = cible.cy;
        if (Math.abs(pos.R - cible.R) < 0.25) pos.R = cible.R;
      }
      var e = ETATS[etatNom];
      lisse.taille = lisser(lisse.taille, e.taille, 6, dt);
      lisse.halo = lisser(lisse.halo, e.halo, 4, dt);
      lisse.vitesse = lisser(lisse.vitesse, e.vitesse, 3, dt);
      lisse.jaune = lisser(lisse.jaune, etatNom === 'alerte' ? 1 : 0, 5, dt);
      var ondeCible = options.onde && modeActuel === 'accueil' && (etatNom === 'ecoute' || etatNom === 'reponse') ? 1 : 0;
      lisse.onde = reduit ? ondeCible : lisser(lisse.onde, ondeCible, ondeCible ? 5 : 2.2, dt);
      if (lisse.onde < 0.004) lisse.onde = 0;
      zoomFacteur = lisser(zoomFacteur, zoomCible, 8, dt);
      if (cibleRot) {
        lacet = lisser(lacet, cibleRot.l, 5, dt); tangage = lisser(tangage, cibleRot.t, 5, dt);
        if (Math.abs(lacet - cibleRot.l) < 0.002 && Math.abs(tangage - cibleRot.t) < 0.002) cibleRot = null;
      } else if (!glisse) {
        lacet += vLacet * dt; tangage += vTangage * dt;
        vLacet *= Math.exp(-2.6 * dt); vTangage *= Math.exp(-2.6 * dt);
        if (!reduit && !choisiId) lacet += 0.07 * lisse.vitesse * dt; // rotation lente automatique
      }
      if (!glisse && !cibleRot && !choisiId) tangage = lisser(tangage, Math.max(-0.9, Math.min(0.9, tangage)), 2, dt);
      // Particules : dérive lente, ramenées doucement vers l'intérieur
      if (!reduit) particules.forEach(function (q) {
        q.vx += Math.sin(temps * 0.3 + q.ph) * 0.004 * dt; q.vy += Math.cos(temps * 0.27 + q.ph * 1.7) * 0.004 * dt; q.vz += Math.sin(temps * 0.21 + q.ph * 2.3) * 0.004 * dt;
        var d = Math.hypot(q.x, q.y, q.z);
        if (d > 1.35) { q.vx -= q.x * 0.02 * dt; q.vy -= q.y * 0.02 * dt; q.vz -= q.z * 0.02 * dt; }
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      });
    }

    function rgba(c, a) { return 'rgba(' + c + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
    /* Dégradé radial remplissant un carré (pas de cercle dessiné : seulement de la lumière) */
    function lueur(x, y, r, stops) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    function tache(img, x, y, taille, alpha) {
      if (alpha <= 0.003) return;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(img, x - taille, y - taille, taille * 2, taille * 2);
    }

    /* Image des lueurs, refaite seulement si la taille, la couleur ou l'intensité changent */
    var lueurs = { toile: null, cle: '' };
    function dessinerLueurs(E0, echelle, ch) {
      var cle = Math.round(E0) + '|' + ch + '|' + Math.round(lisse.halo * 60) + '|' + dpr;
      var demi = Math.ceil(E0 * 1.75) + 2;
      if (cle !== lueurs.cle) {
        lueurs.cle = cle;
        var t = lueurs.toile || (lueurs.toile = document.createElement('canvas'));
        t.width = t.height = Math.ceil(demi * 2 * dpr);
        var c = t.getContext('2d'), sauve = ctx;
        ctx = c; // les fonctions lueur() dessinent dans l'image
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, demi * 2, demi * 2);
        ctx.globalCompositeOperation = 'lighter';
        var x = demi, y = demi, E = E0;
        lueur(x, y, E * 1.75, [[0, rgba(ch, 0.12 * lisse.halo / .32)], [0.5, rgba(ch, 0.05 * lisse.halo / .32)], [1, rgba(ch, 0)]]);
        lueur(x, y, E * 1.02, [[0, rgba(C.profond, 0.22)], [0.55, rgba(C.profond, 0.09)], [1, rgba(C.profond, 0)]]);
        lueur(x, y, E * 0.42, [[0, 'rgba(205,240,255,.32)'], [0.3, rgba(C.bleu, 0.16)], [1, rgba(C.bleu, 0)]]);
        lueur(x, y, E * 1.1, [[0, rgba(ch, 0)], [0.7, rgba(ch, 0)], [0.86, rgba(ch, 0.05)], [0.91, rgba(ch, 0.085)], [0.96, rgba(ch, 0.03)], [1, rgba(ch, 0)]]);
        lueur(x - E * 0.38, y - E * 0.42, E * 0.62, [[0, 'rgba(210,240,255,.07)'], [1, 'rgba(210,240,255,0)']]);
        ctx = sauve;
      }
      var cote = demi * 2 * echelle;
      ctx.globalAlpha = 1;
      ctx.drawImage(lueurs.toile, ECX - cote / 2, ECY - cote / 2, cote, cote);
    }

    var seaux = [], tmp = { x: 0, y: 0, z: 0, p: 1 };
    var impulsions = [];

    function dessiner() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, L, H);
      if (!pos) return;
      var respiration = reduit ? 1 : 1 + 0.012 * Math.sin(temps * 1.3);
      var pulse = etatNom === 'reponse' && !reduit ? 0.025 * Math.sin(temps * 6) : 0;
      E = pos.R * zoomFacteur * lisse.taille * (respiration + pulse);
      ECX = pos.cx; ECY = pos.cy;
      cl = Math.cos(lacet); sl = Math.sin(lacet); ct = Math.cos(tangage); st = Math.sin(tangage);
      var petit = pos.R < 90; // sphère réduite (pages) : moins de détails
      var ch = lisse.jaune > 0.5 ? C.jaune : C.bleu;
      var echPts = Math.max(0.7, Math.min(1.6, pos.R / 260));

      // 0. Onde audio pleine largeur, DERRIÈRE la sphère (interrompue à l'intérieur du disque)
      if (lisse.onde > 0) dessinerOnde();

      ctx.globalCompositeOperation = 'lighter';
      // 1 et 2. Halo extérieur, lueur interne, noyau, bord clair, reflet : préparés une fois dans une image
      //         (dessiner 5 grands dégradés à chaque image coûte cher), puis recopiés à la bonne taille
      dessinerLueurs(E / (respiration + pulse), respiration + pulse, ch);

      // 3. Trame très fine (5 %), effacée vers le bord pour ne jamais dessiner de cercle net
      if (!petit) dessinerTrame();

      // 4. Points de structure, regroupés par couleur et profondeur
      var vague = (temps - vagueDebut) / 1.6, yVague = !reduit && vague >= 0 && vague <= 1 ? 1.15 - vague * 2.3 : 99;
      var nbCouleurs = branches.length + 1;
      for (var s = 0; s < nbCouleurs * 5 + 1; s++) { if (!seaux[s]) seaux[s] = []; seaux[s].length = 0; }
      var iOrange = nbCouleurs * 5;
      function placer(x, y, z, lum, ic) {
        projeterXYZ(x, y, z, tmp);
        if (yVague < 9 && Math.abs((ECY - tmp.y) / E - yVague) < 0.07) { seaux[iOrange].push(tmp.x, tmp.y, 1.6); return; }
        var prof = (tmp.z + 1) / 2;
        var k = Math.max(0, Math.min(4, Math.floor(prof * 5 * (0.55 + 0.45 * lum)))) || 0;
        if (!(ic < nbCouleurs)) ic = 0; // une branche vient de disparaître : couleur de base
        seaux[ic * 5 + k].push(tmp.x, tmp.y, (0.7 + 1.25 * prof * lum) * echPts * (petit ? 0.8 : 1));
      }
      for (var i = 0; i < px.length; i++) placer(px[i], py[i], pz[i], pl[i], i < nbCoque ? (pc[i] || 0) : 0);
      for (var c2 = 0; c2 < calotte.length; c2 += 4) placer(calotte[c2], calotte[c2 + 1], calotte[c2 + 2], 1, calotte[c2 + 3]);
      var alphas = [0.16, 0.26, 0.4, 0.6, 0.85]; // le dos de la sphère reste vers 25 % de l'avant
      for (var ic = 0; ic < nbCouleurs; ic++) {
        var coul = ic === 0 ? C.bleu : branches[ic - 1].couleur;
        for (var k = 0; k < 5; k++) {
          var pts = seaux[ic * 5 + k]; if (!pts.length) continue;
          ctx.fillStyle = rgba(coul, alphas[k] * (ic ? 1.1 : 1));
          ctx.beginPath();
          for (var q = 0; q < pts.length; q += 3) { var t2 = pts[q + 2]; ctx.rect(pts[q] - t2 / 2, pts[q + 1] - t2 / 2, t2, t2); }
          ctx.fill();
        }
      }
      if (seaux[iOrange].length) {
        ctx.fillStyle = rgba(C.orange, 0.95); ctx.beginPath();
        for (var o2 = 0; o2 < seaux[iOrange].length; o2 += 3) ctx.rect(seaux[iOrange][o2] - 1, seaux[iOrange][o2 + 1] - 1, 2, 2);
        ctx.fill();
      }

      // 5. Particules qui dérivent (jamais en cercle)
      var sp = sprite(C.bleu);
      for (var pp = 0; pp < particules.length; pp++) {
        var pa = particules[pp]; projeterXYZ(pa.x, pa.y, pa.z, tmp);
        var scint = reduit ? 0.7 : 0.55 + 0.45 * Math.sin(temps * 1.7 + pa.ph);
        tache(sp, tmp.x, tmp.y, 3.2 * echPts, 0.28 * scint * (0.4 + 0.6 * (tmp.z + 1) / 2));
      }
      ctx.globalAlpha = 1;

      // 6. Neurones, branches, filaments
      for (var a = 0; a < branches.length; a++) branches[a].p = projeter(branches[a].v);
      for (var b = 0; b < notes.length; b++) notes[b].p = projeter(notes[b].v);
      var rechercheActive = temps < trouvesFin, allumageActif = temps < allumesFin;
      dessinerFilaments(rechercheActive, allumageActif);
      dessinerImpulsions();

      var tri = notes.slice().sort(function (x, y) { return x.p.z - y.p.z; });
      var spBlanc = sprite(C.blanc), spOrange = sprite(C.orange), coeurBlanc = sprite(C.blanc, true), coeurOrange = sprite(C.orange, true);
      for (var m = 0; m < tri.length; m++) {
        var nn = tri[m], pr = (nn.p.z + 1) / 2;
        var enOrange = nn.recente || (rechercheActive && trouves[nn.id]) || (allumageActif && (allumes[nn.id] || allumes[nn.branche]));
        var fort = nn.id === choisiId || nn.id === survolId;
        var rayon = (petit ? 1.5 : 2.3 + 0.75 * Math.sqrt(nn.nbLiens)) * nn.p.p * zoomFacteur * Math.max(0.8, echPts);
        if (fort) rayon *= 1.5;
        tache(enOrange ? spOrange : spBlanc, nn.p.x, nn.p.y, rayon * 4, 0.35 + 0.5 * pr);
        tache(enOrange ? coeurOrange : coeurBlanc, nn.p.x, nn.p.y, rayon * 1.6, 0.3 + 0.7 * pr * pr);
      }
      for (var k2 = 0; k2 < branches.length; k2++) {
        var bb = branches[k2], pb = (bb.p.z + 1) / 2;
        var rb = (petit ? 3 : 5.5) * bb.p.p * zoomFacteur * Math.max(0.85, echPts);
        var allume = allumageActif && allumes[bb.id];
        var cb = allume ? C.orange : bb.couleur;
        tache(sprite(cb), bb.p.x, bb.p.y, rb * 5, 0.25 + 0.55 * pb);
        tache(sprite(cb, true), bb.p.x, bb.p.y, rb * 1.8, 0.35 + 0.65 * pb);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // 7. Étiquettes : branches devant (« SPORT · 8 NOTES »), neurone survolé, notes trouvées
      if (!petit) {
        for (var e2 = 0; e2 < branches.length; e2++) {
          var be = branches[e2];
          if (be.p.z > 0.2) texteBranche(be.nom.toUpperCase() + ' · ' + be.nbNotes + ' NOTE' + (be.nbNotes > 1 ? 'S' : ''), be.p.x, be.p.y - 18, Math.min(1, (be.p.z - 0.2) * 2.5));
        }
        var titres = [];
        if (rechercheActive) notes.forEach(function (x) { if (trouves[x.id] && x.p.z > -0.2) titres.push(x); });
        titres = titres.slice(0, 8);
        if (survolId && parId[survolId] && survolId !== choisiId) titres.push(parId[survolId]);
        titres.forEach(function (x) {
          var nom = x.type === 'branche' ? x.nom.toUpperCase() : x.titre;
          bulle(nom, x.p.x, x.p.y, x.type === 'note' && rechercheActive && trouves[x.id]);
        });
      }
    }

    /* Trait fin pleine largeur qui ondule comme une onde sonore (écoute, réponse) */
    function dessinerOnde() {
      var y0 = ECY, amp = etatNom === 'reponse' ? 9 : 3.5, R = E * 1.04;
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(C.bleu, 0.3 * lisse.onde);
      function cote(debut, fin, sens) {
        ctx.beginPath();
        for (var x = debut; sens > 0 ? x <= fin : x >= fin; x += 4 * sens) {
          var bord = Math.min(1, Math.min(x, L - x) / (L * 0.12));
          var pres = Math.abs(x - ECX) / R - 1; // s'efface juste avant le disque
          var env = Math.max(0, bord) * Math.max(0, Math.min(1, pres * 4));
          var y = reduit ? y0 : y0 + amp * env * lisse.onde * (Math.sin(x * 0.045 - temps * 7) * 0.6 + Math.sin(x * 0.013 + temps * 3.1) * 0.4);
          if (x === debut) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      cote(0, Math.max(0, ECX - R), 1);
      cote(L, Math.min(L, ECX + R), -1);
    }

    function dessinerTrame() {
      var front = [], dos = [];
      var a = {}, b = {};
      for (var i = 0; i < trame.length; i += 6) {
        projeterXYZ(trame[i], trame[i + 1], trame[i + 2], a); var ax = a.x, ay = a.y, az = a.z;
        projeterXYZ(trame[i + 3], trame[i + 4], trame[i + 5], b);
        var z = (az + b.z) / 2;
        if (Math.abs(z) < 0.18) continue; // près du bord : rien (aucun cercle net)
        (z > 0 ? front : dos).push(ax, ay, b.x, b.y);
      }
      ctx.lineWidth = 0.7;
      [[front, 0.05], [dos, 0.022]].forEach(function (g) {
        if (!g[0].length) return;
        ctx.strokeStyle = rgba(C.bleu, g[1]); ctx.beginPath();
        for (var k = 0; k < g[0].length; k += 4) { ctx.moveTo(g[0][k], g[0][k + 1]); ctx.lineTo(g[0][k + 2], g[0][k + 3]); }
        ctx.stroke();
      });
    }

    /* Filaments courbes : le point de contrôle est tiré vers le CENTRE (ils passent à l'intérieur) */
    function controle(f) {
      var k = f.creux;
      return projeterXYZ((f.a.v[0] + f.b.v[0]) / 2 * k, (f.a.v[1] + f.b.v[1]) / 2 * k, (f.a.v[2] + f.b.v[2]) / 2 * k, {});
    }
    function dessinerFilaments(rech, allu) {
      for (var i = 0; i < filaments.length; i++) {
        var f = filaments[i], pz = (Math.min(f.a.p.z, f.b.p.z) + 1) / 2;
        var chaud = (rech && (trouves[f.a.id] || trouves[f.b.id])) || (allu && (allumes[f.a.id] || allumes[f.b.id] || allumes[f.a.branche])) || (f.lien && (choisiId === f.a.id || choisiId === f.b.id));
        var c = controle(f); f.c = c;
        ctx.lineWidth = f.lien ? 0.9 : 0.7;
        ctx.strokeStyle = chaud ? rgba(C.orange, 0.7) : rgba(f.lien ? C.bleu : (f.b.couleur || C.bleu), (f.lien ? 0.1 : 0.06) + (f.lien ? 0.32 : 0.2) * pz * pz);
        ctx.beginPath(); ctx.moveTo(f.a.p.x, f.a.p.y); ctx.quadraticCurveTo(c.x, c.y, f.b.p.x, f.b.p.y); ctx.stroke();
      }
    }
    /* Impulsions de lumière qui courent sur les filaments (plus nombreuses pendant la recherche et la réponse) */
    function dessinerImpulsions() {
      if (reduit || !filaments.length) { impulsions.length = 0; return; }
      var voulu = ETATS[etatNom].impulsions;
      while (impulsions.length < voulu) impulsions.push({ f: filaments[Math.floor(Math.random() * filaments.length)], u: 0, v: 0.25 + Math.random() * 0.35 });
      if (impulsions.length > voulu) impulsions.length = voulu;
      var sp = sprite('210,245,255', true);
      for (var i = 0; i < impulsions.length; i++) {
        var im = impulsions[i];
        im.u += im.v * 0.016 * lisse.vitesse;
        if (im.u >= 1 || !im.f.c || filaments.indexOf(im.f) < 0) { im.f = filaments[Math.floor(Math.random() * filaments.length)]; im.u = 0; continue; }
        var f = im.f, u = im.u, w = 1 - u, c = f.c;
        var x = w * w * f.a.p.x + 2 * w * u * c.x + u * u * f.b.p.x, y = w * w * f.a.p.y + 2 * w * u * c.y + u * u * f.b.p.y;
        var z = (f.a.p.z * w + f.b.p.z * u + 1) / 2;
        tache(sp, x, y, 4.5, (0.35 + 0.65 * z) * Math.sin(Math.PI * u));
      }
      ctx.globalAlpha = 1;
    }

    function texteBranche(t, x, y, force) {
      ctx.font = '600 12px Rajdhani, sans-serif';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
      var w = ctx.measureText(t).width;
      var gx = Math.max(4, Math.min(L - w - 4, x - w / 2)), gy = Math.max(10, Math.min(H - 10, y));
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(0,3,10,' + (0.5 * force).toFixed(2) + ')';
      ctx.fillRect(gx - 4, gy - 8, w + 8, 16);
      ctx.fillStyle = rgba('170,226,255', 0.35 + 0.65 * force);
      ctx.fillText(t, gx, gy + 0.5);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
    /* Bulle de titre : passe à la ligne (3 lignes au plus), jamais coupée par le bord */
    function bulle(t, x, y, orangeT) {
      ctx.font = '600 15px Rajdhani, sans-serif';
      var mots = String(t).split(/\s+/), lignes = [], ligne = '', max = 260;
      mots.forEach(function (m) {
        var essai = ligne ? ligne + ' ' + m : m;
        if (ctx.measureText(essai).width > max && ligne) { lignes.push(ligne); ligne = m; } else ligne = essai;
      });
      if (ligne) lignes.push(ligne);
      lignes = lignes.slice(0, 3);
      var w = Math.max.apply(null, lignes.map(function (l) { return ctx.measureText(l).width; })) + 18, h = lignes.length * 18 + 10;
      var bx = x + 14, by = y - h - 10;
      if (bx + w > L - 4) bx = x - 14 - w;
      bx = Math.max(4, Math.min(L - w - 4, bx)); by = Math.max(4, Math.min(H - h - 4, by));
      ctx.fillStyle = 'rgba(2,10,22,.88)'; ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = orangeT ? rgba(C.orange, .9) : rgba(C.bleu, .9);
      ctx.fillRect(bx, by, 2, h); // trait lumineux à gauche
      ctx.fillStyle = C.texte; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      lignes.forEach(function (l, i) { ctx.fillText(l, bx + 10, by + 14 + i * 18); });
    }

    // Pause quand l'onglet est caché
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(idAnim); actif = false; }
      else if (!actif) { actif = true; dernier = 0; idAnim = requestAnimationFrame(boucle); }
    });

    redimensionner();
    construireStructure();
    idAnim = requestAnimationFrame(boucle);

    function qualite(nom) {
      qualiteChoisie = nom === 'legere' || nom === 'pleine' ? nom : 'auto';
      var n = qualiteChoisie === 'legere' ? 2 : 0;
      if (n !== niveau) { niveau = n; construireStructure(); redimensionner(); }
      historiqueFps.length = 0;
    }

    return {
      compte: function () { return { branches: branches.length, notes: notes.length }; },
      donnees: donnees,
      voisins: voisins,
      etat: etat,
      recherche: recherche,
      allumer: allumer,
      selectionner: selectionner,
      positionEcran: positionEcran,
      position: position,
      zoom: zoom,
      mode: mode,
      qualite: qualite,
      densite: function (nom) { qualite(nom === 'legere' ? 'legere' : 'auto'); },
      niveau: function () { return niveau; },
      fps: function () { return fpsMesure; },
      historiqueFps: function () { return historiqueFps.slice(); },
      redimensionner: redimensionner,
      rayon: function () { return pos ? pos.R : cadreCible().R; },
      /* Onde pleine largeur : intensité (0 = rien de dessiné) et hauteur à l'écran */
      onde: function () { var r = canvas.getBoundingClientRect(); return { intensite: lisse.onde, y: r.top + (pos ? pos.cy : 0) }; },
      surNeurone: function (fn) { rappelSurvol = fn; },
      surClic: function (fn) { rappelClic = fn; }
    };
  }

  window.Sphere = { creer: creer, hachage: hachage, alea: alea, couleurBranche: couleurBranche };
})();
