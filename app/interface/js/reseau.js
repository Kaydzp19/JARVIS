/* =====================================================================
   JARVIS · Vue « Réseau » de la mémoire (canvas 2D)
   ---------------------------------------------------------------------
   Chaque branche = un gros point bleu nommé. Ses notes = de petits
   points blancs en anneaux autour d'elle, reliés par des filaments
   turquoise. Les notes récentes (moins de 24 h) sont orange.
   Glisser = déplacer la vue. Molette ou + / − = zoomer.
   ===================================================================== */
(function () {
  'use strict';

  var TAU = Math.PI * 2;

  function creer(canvas) {
    var ctx = canvas.getContext('2d');
    var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var L = 1, H = 1, dpr = 1;
    var noeuds = [], parId = {}, liens = [], branches = [], notes = [];
    var cam = { x: 0, y: 0, z: 1 }, camCible = { x: 0, y: 0, z: 1 };
    var survolId = null, choisiId = null, trouves = {}, trouvesFin = 0, allumes = {}, allumesFin = 0;
    var rappelClic = null, rappelSurvol = null;
    var actif = false, idAnim = 0, temps = 0, dernier = 0, ajuste = false;

    function redimensionner() {
      var r = canvas.getBoundingClientRect();
      L = Math.max(1, r.width); H = Math.max(1, r.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(L * dpr); canvas.height = Math.round(H * dpr);
      if (!ajuste) cadrer();
    }
    if (window.ResizeObserver) new ResizeObserver(function () { if (actif) redimensionner(); }).observe(canvas);

    /* Place les branches en cercle et leurs notes en anneaux autour d'elles */
    function donnees(lb, ln, ll) {
      var maintenant = Date.now();
      noeuds = []; parId = {}; liens = []; branches = []; notes = [];
      var parBranche = {};
      (ln || []).forEach(function (n) { (parBranche[n.branche] = parBranche[n.branche] || []).push(n); });
      var rayons = (lb || []).map(function (b) {
        var n = (parBranche[b.id] || []).length, r = 34, cap, reste = n;
        while (reste > 0) { cap = Math.max(6, Math.floor(TAU * r / 16)); reste -= cap; if (reste > 0) r += 20; }
        return r + 30;
      });
      var nb = (lb || []).length;
      var somme = rayons.reduce(function (a, b) { return a + b * 2 + 50; }, 0);
      var Rc = nb <= 1 ? 0 : Math.max(somme / TAU, Math.max.apply(null, rayons) * 1.1);
      (lb || []).forEach(function (b, i) {
        var a = -Math.PI / 2 + i * TAU / Math.max(1, nb);
        var o = { id: b.id, nom: b.nom, type: 'branche', x: Math.cos(a) * Rc, y: Math.sin(a) * Rc, phase: i * 1.3 };
        branches.push(o); noeuds.push(o); parId[b.id] = o;
        var liste = (parBranche[b.id] || []).slice().sort(function (p, q) { return (p.cree || 0) - (q.cree || 0); });
        var r = 34, k = 0, cap = Math.max(6, Math.floor(TAU * r / 16)), j = 0;
        liste.forEach(function (n) {
          if (j >= cap) { r += 20; cap = Math.max(6, Math.floor(TAU * r / 16)); j = 0; k++; }
          var an = j * TAU / Math.min(cap, liste.length - (liste.indexOf(n) - j)) + k * 0.4;
          var no = { id: n.id, titre: n.titre, type: 'note', branche: b.id, x: o.x + Math.cos(an) * r, y: o.y + Math.sin(an) * r, recente: maintenant - (n.modifie || 0) < 86400000, phase: (j * 0.7 + k) };
          notes.push(no); noeuds.push(no); parId[n.id] = no; j++;
        });
      });
      (ll || []).forEach(function (l) { if (parId[l[0]] && parId[l[1]]) liens.push([parId[l[0]], parId[l[1]]]); });
      ajuste = false;
      if (actif) cadrer();
    }
    /* Ajuste le zoom pour que tout tienne à l'écran */
    function cadrer() {
      if (!noeuds.length) { camCible = { x: 0, y: 0, z: 1 }; cam = { x: 0, y: 0, z: 1 }; return; }
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      noeuds.forEach(function (n) { minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x); minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y); });
      var w = maxX - minX + 140, hh = maxY - minY + 140;
      var z = Math.max(0.25, Math.min(2.2, Math.min(L / w, H / hh)));
      camCible = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: z };
      cam = { x: camCible.x, y: camCible.y, z: z };
      ajuste = true;
    }
    function ecran(n) {
      var dx = reduit ? 0 : Math.sin(temps * 0.6 + n.phase) * 2.2, dy = reduit ? 0 : Math.cos(temps * 0.5 + n.phase * 1.3) * 2.2;
      return { x: L / 2 + (n.x + dx - cam.x) * cam.z, y: H / 2 + (n.y + dy - cam.y) * cam.z };
    }

    // --- Interactions ---
    var glisse = null;
    canvas.addEventListener('pointerdown', function (e) { glisse = { x: e.clientX, y: e.clientY, bouge: 0, id: e.pointerId }; });
    canvas.addEventListener('pointermove', function (e) {
      if (glisse && glisse.id === e.pointerId) {
        var dx = e.clientX - glisse.x, dy = e.clientY - glisse.y;
        glisse.bouge += Math.abs(dx) + Math.abs(dy);
        if (glisse.bouge > 6) {
          if (!glisse.capture) { glisse.capture = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} }
          camCible.x -= dx / cam.z; camCible.y -= dy / cam.z; cam.x = camCible.x; cam.y = camCible.y;
        }
        glisse.x = e.clientX; glisse.y = e.clientY;
        return;
      }
      var r = canvas.getBoundingClientRect();
      var id = chercher(e.clientX - r.left, e.clientY - r.top);
      if (id !== survolId) { survolId = id; canvas.style.cursor = id ? 'pointer' : ''; if (rappelSurvol) rappelSurvol(id); }
    });
    function fin(e) {
      if (!glisse || glisse.id !== e.pointerId) return;
      var clic = glisse.bouge <= 6 && e.type === 'pointerup';
      glisse = null;
      if (clic && rappelClic) { var r = canvas.getBoundingClientRect(); rappelClic(chercher(e.clientX - r.left, e.clientY - r.top)); }
    }
    canvas.addEventListener('pointerup', fin);
    canvas.addEventListener('pointercancel', fin);
    canvas.addEventListener('pointerleave', function () { survolId = null; });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      var f = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      var wx = cam.x + (mx - L / 2) / cam.z, wy = cam.y + (my - H / 2) / cam.z;
      var z = Math.max(0.2, Math.min(4, camCible.z * f));
      camCible.z = z; camCible.x = wx - (mx - L / 2) / z; camCible.y = wy - (my - H / 2) / z;
    }, { passive: false });

    function chercher(mx, my) {
      var meilleur = null, dMin = 13 * 13;
      noeuds.forEach(function (n) {
        var p = ecran(n), dx = p.x - mx, dy = p.y - my, dd = dx * dx + dy * dy;
        if (dd < dMin) { dMin = dd; meilleur = n.id; }
      });
      return meilleur;
    }

    // --- Dessin ---
    function boucle(t) {
      if (!actif) return;
      idAnim = requestAnimationFrame(boucle);
      var dt = dernier ? Math.min(0.05, (t - dernier) / 1000) : 0.016; dernier = t; temps += dt;
      var k = 1 - Math.exp(-8 * dt);
      cam.x += (camCible.x - cam.x) * k; cam.y += (camCible.y - cam.y) * k; cam.z += (camCible.z - cam.z) * k;
      dessiner();
    }
    function rgba(c, a) { return 'rgba(' + c + ',' + a.toFixed(3) + ')'; }
    function dessiner() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, L, H);
      var pos = {};
      noeuds.forEach(function (n) { pos[n.id] = ecran(n); });
      var rech = temps < trouvesFin, allu = temps < allumesFin;
      // Filaments note → branche
      ctx.lineWidth = 0.8;
      notes.forEach(function (n) {
        var a = pos[n.id], b = pos[n.branche];
        var chaud = (rech && trouves[n.id]) || (allu && (allumes[n.branche] || allumes[n.id]));
        ctx.strokeStyle = chaud ? rgba(TEINTE.orange, 0.7) : rgba('63,214,198', 0.22);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });
      // Liens entre notes (courbes)
      ctx.lineWidth = 1;
      liens.forEach(function (l, i) {
        var a = pos[l[0].id], b = pos[l[1].id];
        var chaud = choisiId === l[0].id || choisiId === l[1].id || (rech && (trouves[l[0].id] || trouves[l[1].id]));
        ctx.strokeStyle = chaud ? rgba(TEINTE.orange, 0.85) : rgba('63,214,198', 0.55);
        var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, nx = -(b.y - a.y) * 0.15, ny = (b.x - a.x) * 0.15;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx + nx, my + ny, b.x, b.y); ctx.stroke();
        if (!reduit) {
          var u = (temps * 0.25 + i * 0.37) % 1, w = 1 - u;
          var px = w * w * a.x + 2 * w * u * (mx + nx) + u * u * b.x, py = w * w * a.y + 2 * w * u * (my + ny) + u * u * b.y;
          ctx.fillStyle = 'rgba(200,255,248,.9)'; ctx.beginPath(); ctx.arc(px, py, 1.6, 0, TAU); ctx.fill();
        }
      });
      // Notes
      var rn = Math.max(2.2, Math.min(5, 3.2 * Math.sqrt(cam.z)));
      notes.forEach(function (n) {
        var p = pos[n.id];
        var orange = n.recente || (rech && trouves[n.id]) || (allu && (allumes[n.branche] || allumes[n.id]));
        ctx.fillStyle = orange ? 'rgba(' + TEINTE.orange + ',.18)' : 'rgba(241,248,255,.1)';
        ctx.beginPath(); ctx.arc(p.x, p.y, rn * 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = orange ? TEINTE.hex.orange : '#F1F8FF';
        ctx.beginPath(); ctx.arc(p.x, p.y, rn, 0, TAU); ctx.fill();
        if (n.id === choisiId || n.id === survolId) {
          ctx.strokeStyle = orange ? TEINTE.hex.orange : TEINTE.hex.bleu; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(p.x, p.y, rn + 5, 0, TAU); ctx.stroke();
        }
      });
      // Rayon de chaque grappe (sa note la plus éloignée) : le nom de la branche s'écrit dessous, hors des points
      var rayonGrappe = {};
      notes.forEach(function (n) { var p = pos[n.id], c = pos[n.branche]; if (!c) return; var d = Math.hypot(p.x - c.x, p.y - c.y); if (!(rayonGrappe[n.branche] >= d)) rayonGrappe[n.branche] = d; });
      // Branches
      branches.forEach(function (b) {
        var p = pos[b.id], allume = allu && allumes[b.id];
        var c = allume ? TEINTE.orange : TEINTE.bleu;
        var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26);
        g.addColorStop(0, rgba(c, 0.55)); g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(c, 1); ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(240,252,255,.9)'; ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, TAU); ctx.fill();
        etiquette(b.nom.toUpperCase(), p.x, p.y + Math.max(24, Math.min(70, (rayonGrappe[b.id] || 0) + rn + 12)), allume ? TEINTE.hex.orange : '#F1F8FF');
      });
      // Titres : survol, choix, notes trouvées
      var titres = [];
      if (rech) notes.forEach(function (n) { if (trouves[n.id]) titres.push(n); });
      titres = titres.slice(0, 8);
      if (choisiId && parId[choisiId] && parId[choisiId].type === 'note') titres.push(parId[choisiId]);
      if (survolId && parId[survolId] && parId[survolId].type === 'note') titres.push(parId[survolId]);
      titres.forEach(function (n) { bulle(n.titre, pos[n.id].x, pos[n.id].y, rech && trouves[n.id]); });
    }
    function etiquette(t, x, y, couleur) {
      ctx.font = '600 13px Rajdhani, sans-serif';
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
      var w = ctx.measureText(t).width;
      var gx = Math.max(4, Math.min(L - w - 4, x - w / 2)), gy = Math.max(10, Math.min(H - 10, y));
      // Petit fond sombre : le nom reste lisible même si un lien passe dessous
      ctx.fillStyle = 'rgba(3,8,16,.82)'; ctx.fillRect(gx - 5, gy - 9, w + 8, 18);
      ctx.fillStyle = couleur; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(t, gx, gy);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    }
    function bulle(t, x, y, orange) {
      // Titre long : sur deux lignes (jamais coupé par « … »)
      var lignes = [t];
      if (t.length > 42) { var c = t.lastIndexOf(' ', Math.ceil(t.length / 2) + 6); if (c < 8) c = t.indexOf(' ', 8); if (c > 0) lignes = [t.slice(0, c), t.slice(c + 1)]; }
      ctx.font = '600 15px Rajdhani, sans-serif';
      var w = Math.max.apply(null, lignes.map(function (l) { return ctx.measureText(l).width; })) + 16, h = 8 + lignes.length * 18;
      var bx = x + 12, by = y - h - 8;
      if (bx + w > L - 4) bx = x - 12 - w;
      bx = Math.max(4, Math.min(L - w - 4, bx)); by = Math.max(4, Math.min(H - h - 4, by));
      ctx.fillStyle = 'rgba(4,12,22,.92)'; ctx.fillRect(bx, by, w, h);
      ctx.strokeStyle = orange ? 'rgba(' + TEINTE.orange + ',.8)' : 'rgba(' + TEINTE.bleu + ',.7)'; ctx.lineWidth = 1; ctx.strokeRect(bx + .5, by + .5, w - 1, h - 1);
      ctx.fillStyle = '#F1F8FF'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      lignes.forEach(function (l, i) { ctx.fillText(l, bx + 8, by + 4 + 9 + i * 18 + 1); });
    }

    return {
      compte: function () { return { branches: branches.length, notes: notes.length }; },
      donnees: donnees,
      actif: function (oui) {
        if (oui === actif) return;
        actif = oui;
        if (oui) { redimensionner(); dernier = 0; idAnim = requestAnimationFrame(boucle); }
        else cancelAnimationFrame(idAnim);
      },
      recadrer: function () { ajuste = false; cadrer(); },
      recherche: function (ids) { trouves = {}; (ids || []).forEach(function (id) { trouves[id] = true; }); trouvesFin = temps + 9; },
      allumer: function (ids, duree) { allumes = {}; (ids || []).forEach(function (id) { allumes[id] = true; }); allumesFin = temps + (duree || 6); },
      selectionner: function (id) {
        choisiId = id || null;
        var n = id && parId[id];
        if (n) {
          // On ne déplace la vue que si le point sort de la zone centrale
          var sx = (n.x - camCible.x) * camCible.z, sy = (n.y - camCible.y) * camCible.z;
          if (Math.abs(sx) > L * 0.35 || Math.abs(sy) > H * 0.35) { camCible.x = n.x; camCible.y = n.y; }
        }
        return n ? positionEcran(id) : null;
      },
      positionEcran: positionEcran,
      zoom: function (f) { camCible.z = Math.max(0.2, Math.min(4, camCible.z * f)); },
      surClic: function (fn) { rappelClic = fn; },
      surNeurone: function (fn) { rappelSurvol = fn; }
    };
    function positionEcran(id) {
      var n = parId[id]; if (!n) return null;
      var r = canvas.getBoundingClientRect(), p = ecran(n);
      return { x: r.left + p.x, y: r.top + p.y, devant: p.x >= 0 && p.x <= L && p.y >= 0 && p.y <= H };
    }
  }

  window.Reseau = { creer: creer };
})();
