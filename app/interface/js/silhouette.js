/* =====================================================================
   JARVIS · Vue « Silhouette » de la mémoire (canvas 2D)
   ---------------------------------------------------------------------
   Un corps en nuage de points, dessiné par le code (aucune image).
   Six régions : tête, poitrine, ventre, bras gauche, bras droit, jambes.
   Chaque branche est rangée dans une région (« Région du corps »,
   modifiable dans la colonne de gauche) : ses notes s'y allument.
   Le corps se balance doucement ; glisser = le tourner. Clic = choisir.
   Même interface que la vue Réseau (donnees, actif, selectionner…).
   ===================================================================== */
(function () {
  'use strict';

  var REGIONS = [['tete', 'Tête'], ['poitrine', 'Poitrine'], ['ventre', 'Ventre'], ['brasG', 'Bras gauche'], ['brasD', 'Bras droit'], ['jambes', 'Jambes']];
  /* Région par défaut d'une branche (si elle n'en a pas encore) */
  var PAR_NOM = { sport: 'jambes', sante: 'ventre', etudes: 'tete', lecture: 'tete', idees: 'tete', reflexion: 'poitrine', argent: 'brasG', projets: 'brasD', x: 'brasD' };
  function regionDe(b) {
    if (b.region && REGIONS.some(function (r) { return r[0] === b.region; })) return b.region;
    var n = String(b.nom || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    return PAR_NOM[n] || REGIONS[(window.Sphere ? window.Sphere.hachage(n) : n.length) % REGIONS.length][0];
  }

  /* Petit tirage à graine fixe (le corps est toujours le même) */
  function tirage(graine) { var a = graine >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  /* Construit le nuage de points du corps : [{ x, y, z, region }] */
  function corps() {
    var r = tirage(31), pts = [];
    function dir() { var u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); return [s * Math.cos(a), u, s * Math.sin(a)]; }
    function ellipsoide(region, c, rad, n) {
      for (var i = 0; i < n; i++) { var d = dir(), k = r() < 0.8 ? 1 : 0.4 + r() * 0.6; pts.push({ x: c[0] + d[0] * rad[0] * k, y: c[1] + d[1] * rad[1] * k, z: c[2] + d[2] * rad[2] * k, region: region }); }
    }
    function membre(region, a, b, ray, n) {
      for (var i = 0; i < n; i++) {
        var t = r(), d = dir(), k = r() < 0.8 ? 1 : 0.5;
        var rr = ray * (1 - t * 0.35);
        pts.push({ x: a[0] + (b[0] - a[0]) * t + d[0] * rr * k, y: a[1] + (b[1] - a[1]) * t + d[1] * rr * 0.4 * k, z: a[2] + (b[2] - a[2]) * t + d[2] * rr * k, region: region });
      }
    }
    ellipsoide('tete', [0, 1.63, 0], [0.105, 0.13, 0.115], 260);
    membre('tete', [0, 1.5, 0], [0, 1.44, 0], 0.05, 30);                 // cou
    ellipsoide('poitrine', [0, 1.29, 0], [0.2, 0.16, 0.11], 330);
    ellipsoide('ventre', [0, 1.02, 0], [0.165, 0.14, 0.1], 230);
    ellipsoide('ventre', [0, 0.88, 0], [0.18, 0.07, 0.105], 90);
    membre('brasG', [0.23, 1.41, 0], [0.32, 1.08, 0.02], 0.055, 150);  // bras gauche de la personne (à droite à l'écran)
    membre('brasG', [0.32, 1.08, 0.02], [0.36, 0.8, 0.06], 0.045, 120);
    membre('brasD', [-0.23, 1.41, 0], [-0.32, 1.08, 0.02], 0.055, 150);
    membre('brasD', [-0.32, 1.08, 0.02], [-0.36, 0.8, 0.06], 0.045, 120);
    membre('jambes', [0.1, 0.84, 0], [0.12, 0.46, 0.01], 0.075, 200);
    membre('jambes', [0.12, 0.46, 0.01], [0.13, 0.07, 0], 0.055, 160);
    membre('jambes', [-0.1, 0.84, 0], [-0.12, 0.46, 0.01], 0.075, 200);
    membre('jambes', [-0.12, 0.46, 0.01], [-0.13, 0.07, 0], 0.055, 160);
    return pts;
  }

  function creer(canvas) {
    var ctx = canvas.getContext('2d');
    var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var L = 1, H = 1, dpr = 1, actif = false, idAnim = 0, temps = 0, dernier = 0;
    var nuage = corps(), parRegion = {};
    nuage.forEach(function (p, i) { (parRegion[p.region] = parRegion[p.region] || []).push(i); });
    var centres = {};
    REGIONS.forEach(function (r) { var l = parRegion[r[0]], c = [0, 0, 0]; l.forEach(function (i) { c[0] += nuage[i].x; c[1] += nuage[i].y; c[2] += nuage[i].z; }); centres[r[0]] = [c[0] / l.length, c[1] / l.length, c[2] / l.length]; });
    var branches = [], parId = {}, points = [], liens = [];
    var choisiId = null, trouves = {}, trouvesFin = 0, allumes = {}, allumesFin = 0, survolId = null;
    var rappelClic = null, rappelSurvol = null, angle = 0, zoom = 1;
    // Le corps dans un tableau typé, projeté d'un coup par js/proj3d.js (une matrice par image)
    var P3 = window.Proj3D, mat = P3.matrice(), cam = { cx: 0, cy: 0, E: 1, persp: -0.25 }, un = new Float32Array(4);
    var corpsXYZ = new Float32Array(nuage.length * 3), corpsProj = new Float32Array(nuage.length * 4);
    nuage.forEach(function (p, i) { corpsXYZ[i * 3] = p.x; corpsXYZ[i * 3 + 1] = p.y; corpsXYZ[i * 3 + 2] = p.z; });
    var NIV_CORPS = ['rgba(' + TEINTE.bleu + ',.12)', 'rgba(' + TEINTE.bleu + ',.25)', 'rgba(' + TEINTE.bleu + ',.4)', 'rgba(' + TEINTE.bleu + ',.55)'];

    function redimensionner() {
      var r = canvas.getBoundingClientRect();
      L = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(L * dpr); canvas.height = Math.round(H * dpr);
    }
    if (window.ResizeObserver) new ResizeObserver(function () { if (actif) redimensionner(); }).observe(canvas);

    function donnees(lb, ln, ll) {
      var maintenant = Date.now(), parBranche = {};
      branches = []; parId = {}; liens = ll || [];
      (ln || []).forEach(function (n) { (parBranche[n.branche] = parBranche[n.branche] || []).push(n); });
      (lb || []).forEach(function (b) {
        var reg = regionDe(b), l = parRegion[reg], s = { id: b.id, nom: b.nom, region: reg, notes: [] };
        (parBranche[b.id] || []).forEach(function (n, j) {
          // Chaque note se pose sur un point de la région (toujours le même pour une même note)
          var i = l[((window.Sphere ? window.Sphere.hachage(n.id) : j * 97) + j * 37) % l.length];
          var o = { id: n.id, titre: n.titre, branche: s, p: nuage[i], recente: maintenant - (n.modifie || 0) < 86400000 };
          s.notes.push(o); parId[n.id] = o;
        });
        branches.push(s); parId[b.id] = s;
      });
    }

    /* Projection : rotation autour de l'axe vertical, légère perspective (js/proj3d.js) */
    function regler() {
      P3.rotation(mat, angle + (reduit ? 0 : Math.sin(temps * 0.3) * 0.55), 0);
      cam.cx = L / 2; cam.cy = H * 0.96; cam.E = H * 0.5 * zoom;
    }
    function proj(p) {
      P3.projeter(mat, p.x, p.y, p.z, cam, un);
      return { x: un[0], y: un[1], z: un[2] };
    }

    function boucle(t) {
      idAnim = requestAnimationFrame(boucle);
      var dt = dernier ? Math.min(0.05, (t - dernier) / 1000) : 0; dernier = t;
      temps += dt;
      dessiner();
    }
    function dessiner() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, L, H);
      points = [];
      regler();
      // Le corps : petits points bleus, plus pâles à l'arrière (4 tracés, un par niveau d'opacité)
      P3.projeterTableau(mat, corpsXYZ, nuage.length, cam, corpsProj);
      for (var niv = 0; niv < 4; niv++) {
        ctx.fillStyle = NIV_CORPS[niv]; ctx.beginPath();
        for (var i = 0; i < nuage.length; i++) {
          var al = 0.18 + (0.5 - corpsProj[i * 4 + 2]) * 0.35, k = al < 0.19 ? 0 : al < 0.32 ? 1 : al < 0.47 ? 2 : 3;
          if (k === niv) ctx.rect(corpsProj[i * 4], corpsProj[i * 4 + 1], 1.4, 1.4);
        }
        ctx.fill();
      }
      // Ligne de balayage horizontale
      if (!reduit) { var yb = (temps * 50) % (H + 60) - 30; ctx.fillStyle = 'rgba(' + TEINTE.bleu + ',.06)'; ctx.fillRect(0, yb - 1, L, 2); }
      // Liens entre notes
      ctx.strokeStyle = 'rgba(63,214,198,.12)'; ctx.beginPath();
      liens.forEach(function (l) { var a = parId[l[0]], b = parId[l[1]]; if (!a || !b || !a.p || !b.p) return; var p = proj(a.p), qq = proj(b.p); ctx.moveTo(p.x, p.y); ctx.lineTo(qq.x, qq.y); });
      ctx.stroke();
      // Notes allumées dans leur région
      branches.forEach(function (s) {
        var allumeB = allumes[s.id] && temps < allumesFin;
        s.notes.forEach(function (o) {
          var p = proj(o.p), sel = o.id === choisiId, trouve = trouves[o.id] && temps < trouvesFin, al = allumeB || (allumes[o.id] && temps < allumesFin);
          var tl = sel ? 7 : trouve || al ? 5 : 3.4;
          ctx.fillStyle = sel ? '#FFFFFF' : trouve || o.recente ? TEINTE.hex.orange : al ? '#BFEFFF' : '#EAF5FF';
          ctx.fillRect(p.x - tl / 2, p.y - tl / 2, tl, tl);
          points.push({ id: o.id, x: p.x, y: p.y, titre: o.titre });
        });
      });
      // Étiquettes des branches : colonne de gauche (côté droit du corps) et colonne de droite
      ctx.font = '600 13px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle';
      var gauche = [], droite = [];
      branches.forEach(function (s) { var c = proj({ x: centres[s.region][0], y: centres[s.region][1], z: centres[s.region][2] }); s.ancre = c; (c.x < L / 2 || s.region === 'brasD' ? gauche : droite).push(s); });
      [[gauche, 'g'], [droite, 'd']].forEach(function (col) {
        col[0].sort(function (a, b) { return a.ancre.y - b.ancre.y; });
        var bas = 8;
        col[0].forEach(function (s) {
          var texte = s.nom.toUpperCase() + ' · ' + s.notes.length + (s.notes.length > 1 ? ' NOTES' : ' NOTE');
          var w = ctx.measureText(texte).width + 14, y = Math.max(bas, Math.min(H - 26, s.ancre.y - 10)); bas = y + 26;
          var x = col[1] === 'g' ? 8 : L - 8 - w;
          var sel = s.id === choisiId || (allumes[s.id] && temps < allumesFin);
          ctx.strokeStyle = sel ? 'rgba(' + TEINTE.orange + ',.8)' : 'rgba(' + TEINTE.bleu + ',.5)';
          ctx.beginPath(); ctx.moveTo(s.ancre.x, s.ancre.y); ctx.lineTo(col[1] === 'g' ? x + w : x, y + 10); ctx.stroke();
          ctx.fillStyle = 'rgba(2,10,22,.82)'; ctx.fillRect(x, y, w, 20); ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 19);
          ctx.fillStyle = sel ? TEINTE.hex.orange : '#EAF5FF'; ctx.textAlign = 'left'; ctx.fillText(texte, x + 7, y + 10.5);
          ctx.fillStyle = sel ? TEINTE.hex.orange : TEINTE.hex.bleu; ctx.fillRect(s.ancre.x - 3, s.ancre.y - 3, 6, 6);
          points.push({ id: s.id, x: x + w / 2, y: y + 10, titre: s.nom, branche: true });
        });
      });
      if (survolId && parId[survolId] && parId[survolId].p) { var ps = proj(parId[survolId].p); bulle(parId[survolId].titre, ps.x, ps.y); }
    }
    function bulle(t, x, y) {
      t = String(t); if (t.length > 44) t = t.slice(0, 44).replace(/\s+\S*$/, '');
      ctx.font = '600 15px Rajdhani, sans-serif';
      var w = ctx.measureText(t).width + 16, h = 26, bx = Math.max(4, Math.min(L - w - 4, x + 12)), by = Math.max(4, y - h - 8);
      ctx.fillStyle = 'rgba(4,12,22,.92)'; ctx.fillRect(bx, by, w, h);
      ctx.strokeStyle = 'rgba(' + TEINTE.bleu + ',.7)'; ctx.strokeRect(bx + .5, by + .5, w - 1, h - 1);
      ctx.fillStyle = '#F1F8FF'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(t, bx + 8, by + h / 2 + 1);
    }

    function proche(x, y) {
      var r = canvas.getBoundingClientRect(), mx = x - r.left, my = y - r.top, best = null, bd = 14 * 14;
      points.forEach(function (p) { var dd = (p.x - mx) * (p.x - mx) + (p.y - my) * (p.y - my); if (dd < bd) { bd = dd; best = p; } });
      return best;
    }
    var glisse = null;
    canvas.addEventListener('pointerdown', function (e) { glisse = { x: e.clientX, a: angle, bouge: false }; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (glisse) { var dx = e.clientX - glisse.x; if (Math.abs(dx) > 4) glisse.bouge = true; angle = glisse.a + dx * 0.01; return; }
      var p = proche(e.clientX, e.clientY), id = p ? p.id : null;
      if (id !== survolId) { survolId = id; canvas.style.cursor = id ? 'pointer' : 'grab'; if (rappelSurvol) rappelSurvol(id); }
    });
    canvas.addEventListener('pointerup', function (e) {
      if (glisse && !glisse.bouge) { var p = proche(e.clientX, e.clientY); if (p && rappelClic) rappelClic(p.id); }
      glisse = null;
    });
    canvas.addEventListener('pointercancel', function () { glisse = null; });
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); zoom = Math.max(0.6, Math.min(1.6, zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); }, { passive: false });

    function positionEcran(id) {
      var o = parId[id]; if (!o) return null;
      regler();
      var p = o.p ? proj(o.p) : proj({ x: centres[o.region][0], y: centres[o.region][1], z: centres[o.region][2] }), r = canvas.getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y, devant: p.x >= 0 && p.x <= L && p.y >= 0 && p.y <= H };
    }

    return {
      donnees: donnees,
      actif: function (oui) {
        if (oui === actif) return;
        actif = oui;
        if (oui) { redimensionner(); dernier = 0; idAnim = requestAnimationFrame(boucle); } else cancelAnimationFrame(idAnim);
      },
      recadrer: function () { angle = 0; zoom = 1; },
      recherche: function (ids) { trouves = {}; (ids || []).forEach(function (id) { trouves[id] = true; }); trouvesFin = reduit ? Infinity : temps + 9; },
      allumer: function (ids, duree) { allumes = {}; (ids || []).forEach(function (id) { allumes[id] = true; }); allumesFin = reduit ? Infinity : temps + (duree || 6); },
      selectionner: function (id) { choisiId = id || null; return id ? positionEcran(id) : null; },
      positionEcran: positionEcran,
      zoom: function (f) { zoom = Math.max(0.6, Math.min(1.6, zoom * f)); },
      surClic: function (fn) { rappelClic = fn; },
      surNeurone: function (fn) { rappelSurvol = fn; },
      compte: function () { var n = 0; branches.forEach(function (s) { n += s.notes.length; }); return { branches: branches.length, notes: n }; }
    };
  }

  window.Silhouette = { creer: creer, REGIONS: REGIONS, regionDe: regionDe };
})();
