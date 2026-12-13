/* =====================================================================
   JARVIS · La sphère (dessin en canvas 2D)
   ---------------------------------------------------------------------
   - Une coque de points fins (spirale de Fibonacci) + des points intérieurs.
   - Chaque branche de la mémoire = un gros nœud bleu nommé.
   - Chaque note = un neurone blanc-bleu près de sa branche.
   - Des anneaux HUD autour, qui tournent lentement.
   Utilisation : const s = Sphere.creer(canvas); s.donnees(branches, notes, liens);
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

  /* Couleurs (reprises du CSS pour rester cohérent) */
  var C = { bleu: '76,201,255', orange: '255,138,61', jaune: '255,216,74', blanc: '221,238,255', texte: '#F1F8FF' };

  /* Réglages des états : contraction, halo, vitesse des arcs */
  var ETATS = {
    veille:    { taille: 1,    halo: .32, arcs: 1 },
    ecoute:    { taille: .965, halo: .62, arcs: 1.3 },
    recherche: { taille: 1,    halo: .45, arcs: 4.2 },
    reponse:   { taille: 1,    halo: .5,  arcs: 1.8 },
    alerte:    { taille: 1,    halo: .45, arcs: 2.2 }
  };

  function creer(canvas) {
    var ctx = canvas.getContext('2d');
    var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // --- Taille et netteté ---
    var L = 0, H = 0, dpr = 1, cx = 0, cy = 0, Rbase = 100;
    function redimensionner() {
      var r = canvas.getBoundingClientRect();
      L = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(L * dpr); canvas.height = Math.round(H * dpr);
      cx = L / 2; cy = H / 2;
      var m = Math.min(L, H);
      // Rayon = 37 % du plus petit côté, réduit si besoin pour que l'anneau extérieur (1,42 R) tienne.
      Rbase = Math.max(10, Math.min(0.37 * m, (m / 2 - 12) / 1.46));
      dessinDemande = true;
    }
    if (window.ResizeObserver) new ResizeObserver(redimensionner).observe(canvas);
    window.addEventListener('resize', redimensionner);

    // --- Points de structure (coque + intérieur) ---
    var densite = 'normale', qualite = 0; // qualité 0 = pleine, 1 = moyenne, 2 = basse
    var coque = [], interieur = [];
    function construireStructure() {
      var nCoque = densite === 'legere' ? 460 : 820;
      var nInt = densite === 'legere' ? 80 : 150;
      if (qualite === 1) { nCoque = Math.round(nCoque * .62); nInt = Math.round(nInt * .6); }
      if (qualite === 2) { nCoque = Math.round(nCoque * .38); nInt = Math.round(nInt * .35); }
      coque = [];
      var or = Math.PI * (3 - Math.sqrt(5));
      for (var i = 0; i < nCoque; i++) {
        var y = 1 - (i / (nCoque - 1)) * 2, r = Math.sqrt(1 - y * y), th = or * i;
        coque.push([Math.cos(th) * r, y, Math.sin(th) * r]);
      }
      interieur = [];
      var hasard = alea(7);
      for (var j = 0; j < nInt; j++) {
        var v = normaliser([hasard() * 2 - 1, hasard() * 2 - 1, hasard() * 2 - 1]);
        var k = 0.25 + 0.6 * Math.cbrt(hasard());
        interieur.push([v[0] * k, v[1] * k, v[2] * k]);
      }
      dessinDemande = true;
    }

    // --- Données de la mémoire ---
    var branches = [], notes = [], liens = [], parId = {};
    function donnees(listeBranches, listeNotes, listeLiens) {
      branches = []; notes = []; liens = []; parId = {};
      var maintenant = Date.now();
      (listeBranches || []).forEach(function (b) {
        // Position stable sur la sphère, calculée depuis le nom, écartée des autres branches.
        var essai = 0, v;
        do {
          var h1 = hachage(b.nom.toLowerCase() + '#' + essai), h2 = hachage('φ' + b.nom.toLowerCase() + '#' + essai);
          var th = (h1 / 4294967296) * TAU, ph = Math.acos(0.86 * (2 * (h2 / 4294967296) - 1));
          v = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
          essai++;
        } while (essai < 24 && branches.some(function (o) { return o.v[0] * v[0] + o.v[1] * v[1] + o.v[2] * v[2] > 0.72; }));
        var o = { id: b.id, nom: b.nom, v: v, type: 'branche', p: null };
        branches.push(o); parId[b.id] = o;
      });
      (listeNotes || []).forEach(function (n) {
        var br = parId[n.branche];
        var base = br ? br.v : [0, 0, 1];
        var h = alea(hachage(n.id));
        // Décalage dans le plan tangent : les notes forment une grappe autour de leur branche.
        var a = normaliser([base[1] * 0.3 - base[2], base[0] + base[2] * 0.2, base[0] * 0.5 + base[1]]);
        var bvec = [base[1] * a[2] - base[2] * a[1], base[2] * a[0] - base[0] * a[2], base[0] * a[1] - base[1] * a[0]];
        var ang = h() * TAU, dist = 0.16 + 0.3 * Math.sqrt(h());
        var v = normaliser([
          base[0] + (a[0] * Math.cos(ang) + bvec[0] * Math.sin(ang)) * dist,
          base[1] + (a[1] * Math.cos(ang) + bvec[1] * Math.sin(ang)) * dist,
          base[2] + (a[2] * Math.cos(ang) + bvec[2] * Math.sin(ang)) * dist
        ]);
        var k = 0.9 + 0.08 * h();
        var o = { id: n.id, titre: n.titre, branche: n.branche, v: [v[0] * k, v[1] * k, v[2] * k], type: 'note', recente: maintenant - (n.modifie || 0) < 86400000, p: null, decal: h() };
        notes.push(o); parId[n.id] = o;
      });
      (listeLiens || []).forEach(function (l) {
        if (parId[l[0]] && parId[l[1]]) liens.push({ a: parId[l[0]], b: parId[l[1]], decal: (hachage(l[0] + l[1]) % 1000) / 1000 });
      });
      dessinDemande = true;
    }

    // --- Rotation et interactions ---
    var lacet = 0.6, tangage = -0.25;      // angles actuels
    var vLacet = 0, vTangage = 0;          // inertie
    var cibleRot = null;                   // rotation animée vers un neurone
    var zoomFacteur = 1, zoomCible = 1;
    var modeActuel = 'accueil';
    var survolId = null, choisiId = null;
    var trouves = {}, trouvesFin = 0, allumes = {}, allumesFin = 0;
    var rappelSurvol = null, rappelClic = null;

    function tourner(v) {
      var cl = Math.cos(lacet), sl = Math.sin(lacet), ct = Math.cos(tangage), st = Math.sin(tangage);
      var x1 = v[0] * cl + v[2] * sl, z1 = -v[0] * sl + v[2] * cl;
      var y2 = v[1] * ct - z1 * st, z2 = v[1] * st + z1 * ct;
      return [x1, y2, z2];
    }
    var echelle = 1; // rayon courant en pixels (mis à jour à chaque image)
    function projeter(v) {
      var r = tourner(v), p = 1 + r[2] * 0.12;
      return { x: cx + r[0] * echelle * p, y: cy - r[1] * echelle * p, z: r[2], p: p };
    }

    var glisse = null;
    canvas.addEventListener('pointerdown', function (e) {
      glisse = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), bouge: 0, id: e.pointerId };
      vLacet = 0; vTangage = 0; cibleRot = null;
    });
    canvas.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      var mx = e.clientX - r.left, my = e.clientY - r.top;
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
      var id = chercherPoint(mx, my);
      if (id !== survolId) {
        survolId = id; dessinDemande = true;
        canvas.style.cursor = id ? 'pointer' : '';
        if (rappelSurvol) rappelSurvol(id);
      }
    });
    function finGlisse(e) {
      if (!glisse || glisse.id !== e.pointerId) return;
      var clic = glisse.bouge <= 6 && e.type === 'pointerup';
      if (!glisse.capture || performance.now() - glisse.t > 90) { vLacet = 0; vTangage = 0; }
      canvas.classList.remove('glisse');
      glisse = null;
      if (clic && rappelClic) {
        var r = canvas.getBoundingClientRect();
        rappelClic(chercherPoint(e.clientX - r.left, e.clientY - r.top));
      }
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

    // --- État (veille, écoute, recherche, réponse, alerte) ---
    var etatNom = 'veille', etatDepuis = 0;
    var lisse = { taille: 1, halo: .32, arcs: 1, jaune: 0 };
    var vagueDebut = -10;
    function etat(nom) {
      if (!ETATS[nom]) nom = 'veille';
      if (nom === etatNom) return;
      etatNom = nom; etatDepuis = temps;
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

    /* Tourne la sphère pour amener un neurone (ou une branche) devant. Renvoie sa future position à l'écran. */
    function selectionner(id) {
      choisiId = id || null; dessinDemande = true;
      var o = id && parId[id];
      if (!o) return null;
      var v = o.v, cibleL = Math.atan2(-v[0], v[2]);
      var z1 = -v[0] * Math.sin(cibleL) + v[2] * Math.cos(cibleL);
      var cibleT = Math.atan2(v[1], z1);
      cibleRot = { l: lacet + angleCourt(cibleL - lacet), t: tangage + angleCourt(cibleT - tangage) };
      vLacet = 0; vTangage = 0;
      var r = canvas.getBoundingClientRect();
      return { x: r.left + cx, y: r.top + cy };
    }
    function positionEcran(id) {
      var o = parId[id];
      if (!o || !o.p) return null;
      var r = canvas.getBoundingClientRect();
      return { x: r.left + o.p.x, y: r.top + o.p.y, devant: o.p.z > -0.1 };
    }
    function voisins(id) {
      var res = [];
      liens.forEach(function (l) { if (l.a.id === id) res.push(l.b.id); else if (l.b.id === id) res.push(l.a.id); });
      return res;
    }
    function zoom(f) { zoomCible = Math.max(0.6, Math.min(2.4, zoomCible * f)); dessinDemande = true; }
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
      // Mouvement réduit : on ne redessine que si quelque chose change (au plus 4 fois par seconde sinon)
      if (reduit && !dessinDemande && !glisse && !cibleRot && t - dernierDessin < 250) return;
      dernierDessin = t;
      mettreAJour(dt);
      dessiner();
      dessinDemande = false;
      // Mesure des images par seconde + qualité automatique
      images++; chrono += dt;
      if (chrono >= 1) {
        fpsMesure = Math.round(images / chrono); images = 0; chrono = 0;
        historiqueFps.push(fpsMesure); if (historiqueFps.length > 60) historiqueFps.shift();
        var n = historiqueFps.length;
        if (!reduit && n >= 3 && qualite < 2 && historiqueFps[n - 1] < 45 && historiqueFps[n - 2] < 45 && historiqueFps[n - 3] < 45) {
          qualite++; construireStructure(); historiqueFps.length = 0;
        }
      }
    }

    function mettreAJour(dt) {
      var e = ETATS[etatNom];
      lisse.taille = lisser(lisse.taille, e.taille, 6, dt);
      lisse.halo = lisser(lisse.halo, e.halo, 4, dt);
      lisse.arcs = lisser(lisse.arcs, e.arcs, 3, dt);
      lisse.jaune = lisser(lisse.jaune, etatNom === 'alerte' ? 1 : 0, 5, dt);
      zoomFacteur = lisser(zoomFacteur, zoomCible, 8, dt);
      if (cibleRot) {
        lacet = lisser(lacet, cibleRot.l, 5, dt); tangage = lisser(tangage, cibleRot.t, 5, dt);
        if (Math.abs(lacet - cibleRot.l) < 0.002 && Math.abs(tangage - cibleRot.t) < 0.002) cibleRot = null;
      } else if (!glisse) {
        lacet += vLacet * dt; tangage += vTangage * dt;
        vLacet *= Math.exp(-2.6 * dt); vTangage *= Math.exp(-2.6 * dt);
        // Rotation lente automatique (arrêtée quand un neurone est choisi)
        if (!reduit && !choisiId) lacet += 0.07 * dt;
      }
      // Le tangage revient doucement vers une inclinaison agréable
      if (!glisse && !cibleRot && !choisiId) tangage = lisser(tangage, Math.max(-0.9, Math.min(0.9, tangage)), 2, dt);
    }

    function rgba(c, a) { return 'rgba(' + c + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
    function couleurAnneau() { return lisse.jaune > 0.5 ? C.jaune : C.bleu; }

    function dessiner() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, L, H);
      var respiration = reduit ? 1 : 1 + 0.012 * Math.sin(temps * 1.3);
      var pulse = etatNom === 'reponse' && !reduit ? 0.025 * Math.sin(temps * 6) : 0;
      echelle = Rbase * zoomFacteur * lisse.taille * (respiration + pulse);
      var R = Rbase * zoomFacteur;
      var petit = Rbase < 70; // sphère réduite (pages) : moins de détails

      // Halo bleu doux
      var g = ctx.createRadialGradient(cx, cy, echelle * 0.2, cx, cy, echelle * 1.75);
      var ch = couleurAnneau();
      g.addColorStop(0, rgba(ch, 0.16 * lisse.halo / .32));
      g.addColorStop(0.55, rgba(ch, 0.07 * lisse.halo / .32));
      g.addColorStop(1, rgba(ch, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, L, H);

      // Cœur lumineux doux, à l'intérieur de la sphère
      var g2 = ctx.createRadialGradient(cx - echelle * 0.15, cy - echelle * 0.2, 0, cx, cy, echelle);
      g2.addColorStop(0, rgba(ch, 0.10)); g2.addColorStop(0.7, rgba(ch, 0.035)); g2.addColorStop(1, rgba(ch, 0.0));
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(cx, cy, echelle, 0, TAU); ctx.fill();

      // Vague orange (recherche) : un plan qui traverse la sphère en 1,6 s
      var vague = (temps - vagueDebut) / 1.6, yVague = !reduit && vague >= 0 && vague <= 1 ? 1.15 - vague * 2.3 : 99;

      // Points de structure, regroupés par luminosité pour aller vite
      var seaux = [[], [], [], []], orange = [];
      function placer(v, base) {
        var r = tourner(v), p = 1 + r[2] * 0.12;
        var x = cx + r[0] * echelle * p, y = cy - r[1] * echelle * p;
        if (Math.abs(r[1] - yVague) < 0.09) { orange.push(x, y); return; }
        var prof = (r[2] + 1) / 2, k = Math.min(3, Math.floor(prof * prof * 4 * base));
        seaux[k].push(x, y);
      }
      for (var i = 0; i < coque.length; i++) placer(coque[i], 1);
      for (var j = 0; j < interieur.length; j++) placer(interieur[j], 0.75);
      var alphas = [0.12, 0.26, 0.5, 0.85], tailles = [1, 1.2, 1.5, 1.9];
      for (var s = 0; s < 4; s++) {
        var pts = seaux[s]; if (!pts.length) continue;
        ctx.fillStyle = rgba(C.bleu, alphas[s]);
        ctx.beginPath();
        var t2 = tailles[s] * (petit ? 0.8 : 1);
        for (var q = 0; q < pts.length; q += 2) ctx.rect(pts[q] - t2 / 2, pts[q + 1] - t2 / 2, t2, t2);
        ctx.fill();
      }
      if (orange.length) {
        ctx.fillStyle = rgba(C.orange, 0.95); ctx.beginPath();
        for (var o2 = 0; o2 < orange.length; o2 += 2) ctx.rect(orange[o2] - 1, orange[o2 + 1] - 1, 2, 2);
        ctx.fill();
      }

      // Contour fin à 1,02 R
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(ch, 0.38);
      ctx.beginPath(); ctx.arc(cx, cy, echelle * 1.02, 0, TAU); ctx.stroke();

      // Projection des neurones et des branches
      for (var a = 0; a < branches.length; a++) branches[a].p = projeter(branches[a].v);
      for (var b = 0; b < notes.length; b++) notes[b].p = projeter(notes[b].v);
      var rechercheActive = temps < trouvesFin, allumageActif = temps < allumesFin;

      // Filaments note → branche (courbe légère)
      ctx.lineWidth = 0.8;
      for (var f = 0; f < notes.length; f++) {
        var n = notes[f], br = parId[n.branche];
        if (!br) continue;
        var prof2 = (Math.min(n.p.z, br.p.z) + 1) / 2;
        var chaud = (rechercheActive && trouves[n.id]) || (allumageActif && (allumes[n.id] || allumes[br.id]));
        ctx.strokeStyle = chaud ? rgba(C.orange, 0.75) : rgba(C.bleu, 0.05 + 0.22 * prof2 * prof2);
        courbe(n, br, 1.04);
      }
      // Liens [[Titre]] entre notes, avec une impulsion de lumière qui court dessus
      for (var l = 0; l < liens.length; l++) {
        var li = liens[l], pz = (Math.min(li.a.p.z, li.b.p.z) + 1) / 2;
        var chaud2 = (rechercheActive && (trouves[li.a.id] || trouves[li.b.id])) || choisiId === li.a.id || choisiId === li.b.id;
        ctx.lineWidth = 1;
        ctx.strokeStyle = chaud2 ? rgba(C.orange, 0.8) : rgba(C.bleu, 0.12 + 0.4 * pz * pz);
        var ctrl = courbe(li.a, li.b, 1.16);
        if (!reduit && pz > 0.3) {
          var u = (temps * 0.28 + li.decal) % 1, w = 1 - u;
          var px = w * w * li.a.p.x + 2 * w * u * ctrl[0] + u * u * li.b.p.x;
          var py = w * w * li.a.p.y + 2 * w * u * ctrl[1] + u * u * li.b.p.y;
          ctx.fillStyle = rgba(chaud2 ? C.orange : '200,240,255', 0.9 * pz);
          ctx.beginPath(); ctx.arc(px, py, 1.6, 0, TAU); ctx.fill();
        }
      }

      // Neurones (notes) : de l'arrière vers l'avant
      var tri = notes.slice().sort(function (x, y) { return x.p.z - y.p.z; });
      for (var m = 0; m < tri.length; m++) {
        var nn = tri[m], pr = (nn.p.z + 1) / 2;
        var enOrange = nn.recente || (rechercheActive && trouves[nn.id]) || (allumageActif && (allumes[nn.id] || allumes[nn.branche]));
        var coul = enOrange ? C.orange : C.blanc;
        var rayon = (petit ? 1.6 : 3) * nn.p.p * zoomFacteur;
        ctx.fillStyle = rgba(coul, 0.18 * pr);
        ctx.beginPath(); ctx.arc(nn.p.x, nn.p.y, rayon * 3, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(coul, 0.25 + 0.75 * pr * pr);
        ctx.beginPath(); ctx.arc(nn.p.x, nn.p.y, rayon, 0, TAU); ctx.fill();
        if (nn.id === choisiId || nn.id === survolId) {
          ctx.strokeStyle = rgba(enOrange ? C.orange : C.bleu, 0.95); ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(nn.p.x, nn.p.y, rayon + 5, 0, TAU); ctx.stroke();
        }
      }
      // Branches : gros nœuds bleus
      for (var k2 = 0; k2 < branches.length; k2++) {
        var bb = branches[k2], pb = (bb.p.z + 1) / 2;
        var rb = (petit ? 3.2 : 6.5) * bb.p.p * zoomFacteur;
        var allume = allumageActif && allumes[bb.id];
        var cb = allume ? C.orange : C.bleu;
        ctx.fillStyle = rgba(cb, 0.14 * pb);
        ctx.beginPath(); ctx.arc(bb.p.x, bb.p.y, rb * 3, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(cb, 0.3 + 0.7 * pb);
        ctx.beginPath(); ctx.arc(bb.p.x, bb.p.y, rb, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba('235,250,255', 0.8 * pb);
        ctx.beginPath(); ctx.arc(bb.p.x, bb.p.y, rb * 0.45, 0, TAU); ctx.fill();
      }

      // Anneaux HUD
      if (!petit || Rbase > 30) dessinerAnneaux(R, ch, petit);

      // Étiquettes : branches devant, neurone survolé ou choisi, notes trouvées
      if (!petit) {
        ctx.textBaseline = 'middle';
        for (var e = 0; e < branches.length; e++) {
          var be = branches[e];
          if (be.p.z > 0.25) texte(be.nom.toUpperCase(), be.p.x, be.p.y - 16, rgba(C.bleu, 0.35 + 0.65 * be.p.z), '600 12px Rajdhani, sans-serif', true, 2);
        }
        var titres = [];
        if (rechercheActive) notes.forEach(function (x) { if (trouves[x.id] && x.p.z > -0.2) titres.push(x); });
        titres = titres.slice(0, 8);
        if (choisiId && parId[choisiId] && parId[choisiId].type === 'note') titres.push(parId[choisiId]);
        if (survolId && parId[survolId]) titres.push(parId[survolId]);
        titres.forEach(function (x) {
          var nom = x.type === 'branche' ? x.nom.toUpperCase() : x.titre;
          var orangeT = x.type === 'note' && rechercheActive && trouves[x.id];
          bulle(nom, x.p.x, x.p.y, orangeT);
        });
      }
    }

    // Courbe légère entre deux points (le point de contrôle est poussé vers l'extérieur)
    function courbe(a, b, pousse) {
      var mv = [(a.v[0] + b.v[0]) / 2 * pousse, (a.v[1] + b.v[1]) / 2 * pousse, (a.v[2] + b.v[2]) / 2 * pousse];
      var pc = projeter(mv);
      ctx.beginPath(); ctx.moveTo(a.p.x, a.p.y); ctx.quadraticCurveTo(pc.x, pc.y, b.p.x, b.p.y); ctx.stroke();
      return [pc.x, pc.y];
    }

    function texte(t, x, y, couleur, police, centre, espace) {
      ctx.font = police;
      if ('letterSpacing' in ctx) ctx.letterSpacing = (espace || 0) + 'px';
      var w = ctx.measureText(t).width;
      var gx = centre ? x - w / 2 : x;
      gx = Math.max(4, Math.min(L - w - 4, gx)); // jamais coupé par le bord
      var gy = Math.max(10, Math.min(H - 10, y));
      ctx.fillStyle = 'rgba(1,4,9,.55)';
      ctx.fillRect(gx - 3, gy - 8, w + 6, 16);
      ctx.fillStyle = couleur;
      ctx.textAlign = 'left';
      ctx.fillText(t, gx, gy);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
    function bulle(t, x, y, orangeT) {
      if (t.length > 42) t = t.slice(0, 40) + '…';
      ctx.font = '600 15px Rajdhani, sans-serif';
      var w = ctx.measureText(t).width + 16, h = 26;
      var bx = x + 12, by = y - h - 8;
      if (bx + w > L - 4) bx = x - 12 - w;
      bx = Math.max(4, Math.min(L - w - 4, bx));
      by = Math.max(4, Math.min(H - h - 4, by));
      ctx.fillStyle = 'rgba(4,12,22,.92)';
      ctx.fillRect(bx, by, w, h);
      ctx.strokeStyle = orangeT ? rgba(C.orange, .8) : rgba(C.bleu, .7); ctx.lineWidth = 1;
      ctx.strokeRect(bx + .5, by + .5, w - 1, h - 1);
      ctx.fillStyle = C.texte; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(t, bx + 8, by + h / 2 + 1);
    }

    function dessinerAnneaux(R, ch, petit) {
      var t = reduit ? 0 : temps, vit = lisse.arcs;
      ctx.lineCap = 'butt';
      // Anneau à 1,13 R avec graduations tous les 6° (longues tous les 30°)
      var r1 = R * 1.13, rot1 = t * 0.03;
      ctx.strokeStyle = rgba(ch, 0.16); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, r1, 0, TAU); ctx.stroke();
      ctx.beginPath();
      for (var i = 0; i < 60; i++) {
        var a = rot1 + i * TAU / 60, long = i % 5 === 0, l = long ? (petit ? 5 : 9) : (petit ? 2 : 4);
        ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        ctx.lineTo(cx + Math.cos(a) * (r1 + l), cy + Math.sin(a) * (r1 + l));
      }
      ctx.strokeStyle = rgba(ch, 0.42); ctx.stroke();
      // Anneau faible à 1,22 R + 4 arcs orange épais
      var r2 = R * 1.22, rot2 = -t * 0.12 * vit;
      ctx.strokeStyle = rgba(ch, 0.08); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, r2, 0, TAU); ctx.stroke();
      ctx.lineWidth = petit ? 2 : 3;
      ctx.strokeStyle = rgba(lisse.jaune > 0.5 ? C.jaune : C.orange, 0.85);
      for (var k = 0; k < 4; k++) {
        var d = rot2 + k * TAU / 4;
        ctx.beginPath(); ctx.arc(cx, cy, r2, d, d + 0.16); ctx.stroke();
      }
      // 4 arcs bleus lumineux à 1,3 R
      var r3 = R * 1.3, rot3 = t * 0.05 * vit;
      for (var m = 0; m < 4; m++) {
        var e = rot3 + m * TAU / 4 + 0.4;
        ctx.lineWidth = 6; ctx.strokeStyle = rgba(ch, 0.1);
        ctx.beginPath(); ctx.arc(cx, cy, r3, e, e + 0.5); ctx.stroke();
        ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(ch, 0.75);
        ctx.beginPath(); ctx.arc(cx, cy, r3, e, e + 0.5); ctx.stroke();
      }
      // Anneau extérieur très fin à 1,42 R avec 4 repères chiffrés discrets
      var r4 = R * 1.42;
      ctx.lineWidth = 1; ctx.strokeStyle = rgba(ch, 0.12);
      ctx.beginPath(); ctx.arc(cx, cy, r4, 0, TAU); ctx.stroke();
      if (!petit) {
        var reperes = ['000', '090', '180', '270'];
        ctx.font = '400 10px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (var q = 0; q < 4; q++) {
          var ang = -Math.PI / 2 + q * Math.PI / 2 + Math.PI / 4;
          var x = cx + Math.cos(ang) * r4, y = cy + Math.sin(ang) * r4;
          ctx.fillStyle = 'rgba(1,4,9,.9)'; ctx.fillRect(x - 14, y - 7, 28, 14);
          ctx.fillStyle = rgba(ch, 0.5); ctx.fillText(reperes[q], x, y + 0.5);
        }
      }
    }

    // Pause quand l'onglet est caché
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(idAnim); actif = false; }
      else if (!actif) { actif = true; dernier = 0; idAnim = requestAnimationFrame(boucle); }
    });

    construireStructure();
    redimensionner();
    idAnim = requestAnimationFrame(boucle);

    return {
      donnees: donnees,
      voisins: voisins,
      etat: etat,
      recherche: recherche,
      allumer: allumer,
      selectionner: selectionner,
      positionEcran: positionEcran,
      zoom: zoom,
      mode: mode,
      densite: function (nom) { if (nom !== densite) { densite = nom; construireStructure(); } },
      fps: function () { return fpsMesure; },
      historiqueFps: function () { return historiqueFps.slice(); },
      redimensionner: redimensionner,
      rayon: function () { return Rbase; },
      surNeurone: function (fn) { rappelSurvol = fn; },
      surClic: function (fn) { rappelClic = fn; }
    };
  }

  window.Sphere = { creer: creer, hachage: hachage, alea: alea };
})();
