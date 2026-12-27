/* =====================================================================
   JARVIS · Vue « Galaxie » de la mémoire (canvas 2D)
   ---------------------------------------------------------------------
   Au centre : le noyau. Chaque branche tourne lentement sur son orbite
   (une ellipse inclinée), entourée de ses notes en petit nuage spiralé.
   Chaque branche porte une boîte : « SPORT · 8 NOTES · ACTIF ».
   Une branche sans note depuis 7 jours est « EN ATTENTE », en orange.
   Glisser = déplacer. Molette ou + / − = zoomer. Clic = choisir.
   Même interface que la vue Réseau (donnees, actif, selectionner…).
   ===================================================================== */
(function () {
  'use strict';
  var TAU = Math.PI * 2, SEPT_JOURS = 7 * 86400000;

  function creer(canvas) {
    var ctx = canvas.getContext('2d');
    var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var L = 1, H = 1, dpr = 1, actif = false, idAnim = 0, temps = 0, dernier = 0;
    var systemes = [], parId = {}, liens = [], points = [];
    var cam = { x: 0, y: 0, z: 1 }, camCible = { x: 0, y: 0, z: 1 };
    var choisiId = null, trouves = {}, trouvesFin = 0, allumes = {}, allumesFin = 0, survolId = null;
    var rappelClic = null, rappelSurvol = null;
    var etoiles = [];
    for (var i = 0; i < 260; i++) etoiles.push([Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random()]);

    function redimensionner() {
      var r = canvas.getBoundingClientRect();
      L = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(L * dpr); canvas.height = Math.round(H * dpr);
    }
    if (window.ResizeObserver) new ResizeObserver(function () { if (actif) redimensionner(); }).observe(canvas);

    /* Chaque branche reçoit une orbite ; ses notes, un petit nuage autour d'elle */
    function donnees(lb, ln, ll) {
      var maintenant = Date.now(), parBranche = {};
      systemes = []; parId = {}; liens = ll || [];
      (ln || []).forEach(function (n) { (parBranche[n.branche] = parBranche[n.branche] || []).push(n); });
      (lb || []).forEach(function (b, k) {
        var ns = parBranche[b.id] || [];
        var derniere = ns.reduce(function (m, n) { return Math.max(m, n.modifie || 0); }, 0);
        var s = { id: b.id, nom: b.nom, notes: [], rayon: 1 + k * 0.55, phase: k * 2.39996, // angle d'or : branches bien réparties
          vitesse: 0.06 / Math.sqrt(1 + k * 0.55), enAttente: !derniere || maintenant - derniere > SEPT_JOURS };
        ns.forEach(function (n, j) {
          var a = j * 2.399, r = 0.12 + Math.sqrt(j + 1) * 0.085; // spirale (angle d'or)
          var o = { id: n.id, titre: n.titre, branche: s, dx: Math.cos(a) * r, dy: Math.sin(a) * r * 0.6, recente: maintenant - (n.modifie || 0) < 86400000 };
          s.notes.push(o); parId[n.id] = o;
        });
        systemes.push(s); parId[b.id] = s;
      });
      maxR = systemes.length ? systemes[systemes.length - 1].rayon + 0.35 : 1;
    }
    var maxR = 1, APLATI = 0.52; // orbites vues un peu de côté

    /* Position d'une branche sur son orbite (repère galaxie), puis à l'écran */
    function posBranche(s) {
      var a = s.phase + temps * s.vitesse;
      return { x: Math.cos(a) * s.rayon, y: Math.sin(a) * s.rayon * APLATI, a: a };
    }
    function facteur() { return Math.min(L * 0.46 / maxR, (H * 0.44 - 20) / (maxR * APLATI)) * cam.z; }
    function versEcran(x, y) {
      var k = facteur();
      return { x: L / 2 + (x - cam.x) * k, y: H / 2 + (y - cam.y) * k };
    }
    function posNote(o) { var p = posBranche(o.branche); return versEcran(p.x + o.dx, p.y + o.dy); }

    function boucle(t) {
      idAnim = requestAnimationFrame(boucle);
      var dt = dernier ? Math.min(0.1, (t - dernier) / 1000) : 0; dernier = t;
      if (!reduit) temps += dt;
      var k = 1 - Math.exp(-7.7 * dt); // temps écoulé : même vitesse à 60 et à 240 Hz
      cam.x += (camCible.x - cam.x) * k; cam.y += (camCible.y - cam.y) * k; cam.z += (camCible.z - cam.z) * k;
      dessiner();
    }

    function dessiner() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, L, H);
      points = [];
      // Étoiles lointaines
      etoiles.forEach(function (e) { ctx.fillStyle = 'rgba(134,163,191,' + (0.15 + e[2] * 0.3).toFixed(2) + ')'; ctx.fillRect(L / 2 + e[0] * L / 2, H / 2 + e[1] * H / 2, 1, 1); });
      // Noyau : petites lueurs carrées empilées (pas de cercle)
      var c = versEcran(0, 0);
      for (var g = 6; g >= 1; g--) { var tt = g * 7 * cam.z; ctx.fillStyle = 'rgba(' + TEINTE.bleu + ',' + (0.05 + (6 - g) * 0.025).toFixed(3) + ')'; ctx.fillRect(c.x - tt, c.y - tt * 0.5, tt * 2, tt); }
      ctx.fillStyle = '#EAF5FF'; ctx.fillRect(c.x - 2, c.y - 2, 4, 4);
      // Orbites : ellipses en pointillés (polylignes)
      systemes.forEach(function (s) {
        ctx.strokeStyle = s.enAttente ? 'rgba(' + TEINTE.orange + ',.32)' : 'rgba(' + TEINTE.bleu + ',.28)';
        ctx.setLineDash([2, 5]); ctx.beginPath();
        for (var k = 0; k <= 96; k++) { var a = k / 96 * TAU, p = versEcran(Math.cos(a) * s.rayon, Math.sin(a) * s.rayon * APLATI); if (k) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
        ctx.stroke(); ctx.setLineDash([]);
      });
      // Liens entre notes : traits fins turquoise
      ctx.strokeStyle = 'rgba(63,214,198,.22)'; ctx.beginPath();
      liens.forEach(function (l) { var a = parId[l[0]], b = parId[l[1]]; if (!a || !b || !a.branche || !b.branche) return; var p = posNote(a), q = posNote(b); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); });
      ctx.stroke();
      // Branches et leurs notes
      var maintenantT = temps, places = []; // boîtes déjà posées (pour éviter les chevauchements)
      systemes.forEach(function (s) {
        var pb = posBranche(s), e = versEcran(pb.x, pb.y), allume = allumes[s.id] && maintenantT < allumesFin;
        s.notes.forEach(function (o) {
          var p = posNote(o), sel = o.id === choisiId, trouve = trouves[o.id] && maintenantT < trouvesFin, al = allumes[o.id] && maintenantT < allumesFin;
          var taille = sel ? 6 : trouve || al ? 4.5 : 2.6;
          ctx.fillStyle = sel ? '#FFFFFF' : trouve ? TEINTE.hex.orange : o.recente ? TEINTE.hex.orange : al ? '#BFEFFF' : 'rgba(234,245,255,.85)';
          ctx.fillRect(p.x - taille / 2, p.y - taille / 2, taille, taille);
          points.push({ id: o.id, x: p.x, y: p.y, titre: o.titre });
        });
        // Le soleil de la branche
        var col = s.enAttente ? TEINTE.orange : TEINTE.bleu, tb = s.id === choisiId || allume ? 9 : 7;
        ctx.fillStyle = 'rgba(' + col + ',.25)'; ctx.fillRect(e.x - tb, e.y - tb, tb * 2, tb * 2);
        ctx.fillStyle = 'rgba(' + col + ',1)'; ctx.fillRect(e.x - 3.5, e.y - 3.5, 7, 7);
        points.push({ id: s.id, x: e.x, y: e.y, titre: s.nom, branche: true });
        // Boîte d'étiquette : « SPORT · 8 NOTES · ACTIF »
        // Écran étroit : l'état se lit à la couleur (orange = en attente), l'étiquette reste courte
        var etroit = L < 560;
        var texte = s.nom.toUpperCase() + ' · ' + s.notes.length + (s.notes.length > 1 ? ' NOTES' : ' NOTE') + (etroit ? '' : ' · ' + (s.enAttente ? 'EN ATTENTE' : 'ACTIF'));
        ctx.font = '500 17px Rajdhani, sans-serif';
        var w = ctx.measureText(texte).width + 14, bx, by;
        // On essaie plusieurs places (à droite puis à gauche, plus haut ou plus bas) jusqu'à en trouver une libre
        function libre(x, y) { return !places.some(function (r) { return x < r[0] + r[2] + 4 && x + w + 4 > r[0] && y < r[1] + 23 && y + 23 > r[1]; }); }
        var trouvee = false;
        for (var essai = 0; essai < 25 && !trouvee; essai++) {
          var dy = (essai % 2 ? -1 : 1) * Math.ceil(essai / 2) * 24;
          for (var cote = 0; cote < 2 && !trouvee; cote++) {
            var x0 = (cote === 0) === (e.x < L * 0.6) ? e.x + 16 : e.x - 16 - w;
            x0 = Math.max(4, Math.min(L - w - 4, x0));
            var y0 = Math.max(4, Math.min(H - 24, e.y - 34 + dy));
            if (libre(x0, y0)) { bx = x0; by = y0; trouvee = true; }
          }
        }
        if (!trouvee) { bx = Math.max(4, Math.min(L - w - 4, e.x + 16)); by = Math.max(4, Math.min(H - 24, e.y - 34)); }
        places.push([bx, by, w]);
        ctx.fillStyle = 'rgba(2,10,22,.82)'; ctx.fillRect(bx, by, w, 20);
        ctx.strokeStyle = 'rgba(' + col + ',.7)'; ctx.strokeRect(bx + 0.5, by + 0.5, w - 1, 19);
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(bx + (bx > e.x ? 0 : w), by + 20); ctx.stroke();
        ctx.fillStyle = s.enAttente ? TEINTE.hex.orange : '#EAF5FF'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(texte, bx + 7, by + 10.5);
      });
      if (survolId && parId[survolId] && parId[survolId].branche) { var ps = posNote(parId[survolId]); bulle(parId[survolId].titre, ps.x, ps.y); }
    }
    function bulle(t, x, y) {
      t = String(t); if (t.length > 44) t = t.slice(0, 44).replace(/\s+\S*$/, '');
      ctx.font = '600 17px Rajdhani, sans-serif';
      var w = ctx.measureText(t).width + 16, h = 26, bx = Math.max(4, Math.min(L - w - 4, x + 12)), by = Math.max(4, y - h - 8);
      ctx.fillStyle = 'rgba(4,12,22,.92)'; ctx.fillRect(bx, by, w, h);
      ctx.strokeStyle = 'rgba(' + TEINTE.bleu + ',.7)'; ctx.strokeRect(bx + .5, by + .5, w - 1, h - 1);
      ctx.fillStyle = '#F1F8FF'; ctx.textBaseline = 'middle'; ctx.fillText(t, bx + 8, by + h / 2 + 1);
    }

    /* --- Souris et doigt --- */
    function proche(x, y) {
      var r = canvas.getBoundingClientRect(), mx = x - r.left, my = y - r.top, best = null, bd = 14 * 14;
      points.forEach(function (p) { var dd = (p.x - mx) * (p.x - mx) + (p.y - my) * (p.y - my); if (dd < bd) { bd = dd; best = p; } });
      return best;
    }
    var glisse = null;
    canvas.addEventListener('pointerdown', function (e) { glisse = { x: e.clientX, y: e.clientY, cx: camCible.x, cy: camCible.y, bouge: false }; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (glisse) {
        var dx = e.clientX - glisse.x, dy = e.clientY - glisse.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) glisse.bouge = true;
        var k = facteur();
        camCible.x = glisse.cx - dx / k; camCible.y = glisse.cy - dy / k; cam.x = camCible.x; cam.y = camCible.y;
        return;
      }
      var p = proche(e.clientX, e.clientY), id = p ? p.id : null;
      if (id !== survolId) { survolId = id; canvas.style.cursor = id ? 'pointer' : 'grab'; if (rappelSurvol) rappelSurvol(id); }
    });
    canvas.addEventListener('pointerup', function (e) {
      if (glisse && !glisse.bouge) { var p = proche(e.clientX, e.clientY); if (p && rappelClic) rappelClic(p.id); }
      glisse = null;
    });
    canvas.addEventListener('pointercancel', function () { glisse = null; });
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); camCible.z = Math.max(0.4, Math.min(4, camCible.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); }, { passive: false });

    function positionEcran(id) {
      var o = parId[id]; if (!o) return null;
      var p = o.branche ? posNote(o) : versEcran(posBranche(o).x, posBranche(o).y), r = canvas.getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y, devant: p.x >= 0 && p.x <= L && p.y >= 0 && p.y <= H };
    }

    return {
      donnees: donnees,
      actif: function (oui) {
        if (oui === actif) return;
        actif = oui;
        if (oui) { redimensionner(); dernier = 0; idAnim = requestAnimationFrame(boucle); } else cancelAnimationFrame(idAnim);
      },
      recadrer: function () { camCible = { x: 0, y: 0, z: 1 }; },
      recherche: function (ids) { trouves = {}; (ids || []).forEach(function (id) { trouves[id] = true; }); trouvesFin = temps + 9; if (reduit) trouvesFin = Infinity; },
      allumer: function (ids, duree) { allumes = {}; (ids || []).forEach(function (id) { allumes[id] = true; }); allumesFin = reduit ? Infinity : temps + (duree || 6); },
      selectionner: function (id) { choisiId = id || null; return id ? positionEcran(id) : null; },
      positionEcran: positionEcran,
      zoom: function (f) { camCible.z = Math.max(0.4, Math.min(4, camCible.z * f)); },
      surClic: function (fn) { rappelClic = fn; },
      surNeurone: function (fn) { rappelSurvol = fn; },
      // Combien de branches et de notes sont dessinées (pour vérifier que les 4 vues montrent la même chose)
      compte: function () { var n = 0; systemes.forEach(function (s) { n += s.notes.length; }); return { branches: systemes.length, notes: n }; }
    };
  }

  window.Galaxie = { creer: creer };
})();
