/* =====================================================================
   WIDGET « Mon dossier » : ton profil, en hologramme
   ---------------------------------------------------------------------
   Commande : « hologramme : mon dossier » (ou « ouvre mon dossier »).
   À gauche : une tête et un buste DESSINÉS PAR LE CODE, en 3 vues (face,
   profil, trois-quarts), avec une ligne de balayage et des crochets.
   C'est un nuage de points calculé (modèle 11, js/modeles/silhouette.js) :
   jamais une photo, jamais la caméra, aucune reconnaissance.
   Dessous, 3 blocs : Empreinte, Signature vocale, Modèle 3D (dessins d'exemple).
   À droite : le profil « Toi » (fictif en données d'exemple) : rôle, projets,
   compétences (celles du Radar), objectifs, chiffres. Les éléments privés
   sont masqués (« contenu privé ») tant qu'on n'appuie pas sur « Tout afficher ».
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var VUES = [['Face', 0], ['Profil', Math.PI / 2], ['Trois-quarts', Math.PI / 4]];
  var BLEU = '76,201,255', TURQ = '63,214,198', ORANGE = '255,138,61';
  // Éléments privés du profil d'exemple (inventés, génériques)
  var PRIVES_DEMO = [['Ville', 'Ville d’exemple'], ['Anniversaire', '1er janvier'], ['Taille', '1,75 m']];
  var montrerPrive = false; // « Tout afficher » (oublié à chaque ouverture de la page)
  if (J.activite) J.activite.sur(function (type, x) { if (type === 'module' && x.id === 'dossier' && !x.survol) montrerPrive = false; });

  function domaines(api) {
    return (api.d.objectifs || []).map(function (x) {
      var s = J.scoresObjectif ? J.scoresObjectif(x) : { actuel: 0, cible: 0 };
      return { nom: J.nomObjectif ? J.nomObjectif(x) : x.nom, actuel: s.actuel, cible: s.cible, projets: x.projets || [] };
    });
  }
  function moyenne(l) { return l.length ? Math.round(l.reduce(function (a, x) { return a + x.actuel; }, 0) / l.length) : 0; }

  /* --- Les 3 têtes : les points sont projetés une fois, seule la ligne de balayage bouge --- */
  function tetes(api) {
    var canvas = api.h('canvas', { class: 'dossier-tetes', role: 'img', 'aria-label': 'Tête et buste en points, 3 vues, dessinés par le code' });
    var fond = document.createElement('canvas');      // couche fixe (points, crochets, noms des vues)
    var proj = [], W = 0, H = 0, dpr = 1, actif = true, visible = true, t0 = performance.now(), raf = 0;

    function preparer(pts) {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      if (!W || !H) return false;
      canvas.width = fond.width = Math.round(W * dpr); canvas.height = fond.height = Math.round(H * dpr);
      var ctx = fond.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      var tiers = W / 3, m = window.Proj3D.matrice(), out = [0, 0, 0, 0];
      proj = VUES.map(function (v, i) {
        window.Proj3D.rotation(m, v[1], 0.06);
        // Tout tient dans son tiers : du haut des crochets (1,3) au bas du buste (-1,1), noms des vues en dessous
        var E = Math.min((H - 46) / 2.45, tiers / 2.3), cam = { cx: tiers * i + tiers / 2, cy: 10 + 1.32 * E, E: E, persp: 0.14 };
        ctx.save(); ctx.beginPath(); ctx.rect(tiers * i + 4, 0, tiers - 8, H); ctx.clip();
        var l = new Float32Array(pts.length * 3);
        pts.forEach(function (p, k) {
          window.Proj3D.projeter(m, p[0], p[1] - 0.4, p[2], cam, out);
          l[k * 3] = out[0]; l[k * 3 + 1] = out[1]; l[k * 3 + 2] = out[2];
          var a = 0.16 + 0.55 * (1 - (out[2] + 1) / 2);   // devant = plus lumineux
          ctx.fillStyle = 'rgba(' + BLEU + ',' + a.toFixed(2) + ')'; ctx.fillRect(out[0] - 0.8, out[1] - 0.8, 1.6, 1.6);
        });
        // Crochets de visée orange autour de la tête
        var c = window.Proj3D.projeter(m, 0, 0.95 - 0.4, 0, cam, [0, 0, 0, 0]), rx = 0.6 * cam.E, ry = 0.72 * cam.E;
        ctx.strokeStyle = 'rgba(' + ORANGE + ',.85)'; ctx.lineWidth = 1.5; ctx.beginPath();
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (s) { var x = c[0] + s[0] * rx, y = c[1] + s[1] * ry; ctx.moveTo(x, y - s[1] * 14); ctx.lineTo(x, y); ctx.lineTo(x - s[0] * 14, y); });
        ctx.stroke();
        ctx.restore();
        // Nom de la vue
        ctx.font = '13px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(134,163,191,1)';
        ctx.fillText(v[0].toUpperCase(), cam.cx, Math.min(H - 12, cam.cy + 1.1 * E + 26));
        return { l: l, haut: c[1] - ry, bas: Math.min(H - 34, cam.cy + 1.1 * E) };
      });
      return true;
    }
    function image(t) {
      raf = 0;
      if (!canvas.isConnected) { actif = false; return; }
      var ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.drawImage(fond, 0, 0, W, H);
      var k = reduit ? 0.35 : ((t - t0) / 4000) % 1;   // la ligne descend en 4 s
      proj.forEach(function (v, i) {
        var yb = v.haut + k * (v.bas - v.haut), x0 = W / 3 * i + 10, w = W / 3 - 20;
        var g = ctx.createLinearGradient(0, yb - 12, 0, yb + 12);
        g.addColorStop(0, 'rgba(' + TURQ + ',0)'); g.addColorStop(0.5, 'rgba(' + TURQ + ',.2)'); g.addColorStop(1, 'rgba(' + TURQ + ',0)');
        ctx.fillStyle = g; ctx.fillRect(x0, yb - 12, w, 24);
        ctx.fillStyle = 'rgba(' + TURQ + ',.95)';
        for (var q = 0, l = v.l; q < l.length; q += 3) if (Math.abs(l[q + 1] - yb) < 3) ctx.fillRect(l[q] - 1, l[q + 1] - 1, 2, 2);
      });
      if (!reduit && actif && visible && !document.hidden) raf = requestAnimationFrame(image);
    }
    function lancer() { if (!raf && actif) raf = requestAnimationFrame(image); }

    J.chargerModele('silhouette').then(function (def) {
      var pts = def.nuage();
      canvas._points = pts.length;
      requestAnimationFrame(function () { if (preparer(pts)) lancer(); });
      if (window.ResizeObserver) new ResizeObserver(function () { if (canvas.isConnected && canvas.clientWidth !== W && preparer(pts)) lancer(); }).observe(canvas);
    });
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) lancer(); }).observe(canvas);
    canvas._arreter = function () { actif = false; if (raf) cancelAnimationFrame(raf); raf = 0; };
    return canvas;
  }

  /* --- Les 3 blocs (dessins d'exemple, calculés) --- */
  function empreinte() {
    var s = '';
    for (var k = 1; k <= 9; k++) {
      var d = '', rx = 4 + k * 3.6, ry = 6 + k * 4.4;
      for (var a = 0.35; a <= Math.PI * 2 - 0.35; a += 0.12) {
        var w = 1 + 0.06 * Math.sin(a * 5 + k), x = 50 + Math.cos(a - Math.PI / 2) * rx * w, y = 50 + Math.sin(a - Math.PI / 2) * ry * w;
        d += (d ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1);
      }
      s += '<path d="' + d + '" fill="none" stroke="#4CC9FF" stroke-opacity="' + (0.35 + k * 0.05).toFixed(2) + '" stroke-width="1.2"/>';
    }
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' + s + '</svg>';
  }
  function signature() {
    var s = '';
    for (var i = 0; i < 36; i++) {
      var v = Math.abs(Math.sin(i * 0.55) * 0.6 + Math.sin(i * 1.7) * 0.3 + Math.sin(i * 0.21) * 0.25), hh = 8 + v * 70;
      s += '<rect x="' + (4 + i * 2.6).toFixed(1) + '" y="' + (50 - hh / 2).toFixed(1) + '" width="1.6" height="' + hh.toFixed(1) + '" fill="' + (i === 22 ? '#FF8A3D' : '#4CC9FF') + '" fill-opacity=".8"/>';
    }
    return '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + s + '</svg>';
  }
  function modele3d() {
    var s = '';
    for (var m = 0; m < 6; m++) { var rx = Math.abs(Math.cos(m / 6 * Math.PI)) * 26 + 1; s += '<ellipse cx="50" cy="44" rx="' + rx.toFixed(1) + '" ry="34" fill="none" stroke="#4CC9FF" stroke-opacity=".45"/>'; }
    for (var p = 1; p < 5; p++) { var y = 44 - 34 + p * 13.6, r = Math.sqrt(Math.max(0, 1 - Math.pow((y - 44) / 34, 2))) * 27; s += '<ellipse cx="50" cy="' + y.toFixed(1) + '" rx="' + r.toFixed(1) + '" ry="3" fill="none" stroke="#4CC9FF" stroke-opacity=".35"/>'; }
    s += '<path d="M14,98 Q50,70 86,98" fill="none" stroke="#4CC9FF" stroke-opacity=".5"/>';
    return '<svg viewBox="0 0 100 100" aria-hidden="true">' + s + '</svg>';
  }

  JARVIS.widget({
    id: 'dossier',
    titre: 'Mon dossier',
    aide: 'Ton profil, dessiné par le code.',

    info: function (api) { return api.enDemo() ? 'fictif' : 'ton profil'; },

    carte: function (api) {
      var l = domaines(api);
      return { valeur: l.length ? moyenne(l) : 'Toi', unite: l.length ? 'sur 100' : null, ligne: (api.enDemo() ? 'Profil fictif' : 'Ton profil') + ' · 3 vues',
        visuel: api.mini('silhouette', {}, { cle: 'carte-dossier' }) };
    },

    page: function (el, api) {
      var h = api.h, demo = api.enDemo(), d = api.d, l = domaines(api);
      api.surQuitter(function () { if (canvas._arreter) canvas._arreter(); });

      /* --- À gauche : les 3 vues et les 3 blocs --- */
      var canvas = tetes(api);
      var nbPoints = h('span', { text: 'Nuage de points calculé.' });
      J.chargerModele('silhouette').then(function (def) { nbPoints.textContent = api.nombre(def.nuage().length) + ' points calculés.'; });
      function bloc(nom, dessin, texte) {
        var b = h('div', { class: 'dossier-bloc', 'data-bloc': nom });
        b.appendChild(h('div', { class: 'etiquette', text: nom }));
        b.appendChild(api.svg(dessin));
        b.appendChild(typeof texte === 'string' ? h('p', { class: 'texte-aide', text: texte }) : h('p', { class: 'texte-aide' }, texte));
        return b;
      }
      var blocs = h('div', { class: 'dossier-blocs' },
        bloc('Empreinte', empreinte(), 'Dessin d’exemple. Aucun capteur lu.'),
        bloc('Signature vocale', signature(), 'Onde d’exemple. Aucun micro utilisé.'),
        bloc('Modèle 3D', modele3d(), nbPoints));
      var gris = h('p', { class: 'texte-aide dossier-gris', text: demo ? 'Données fictives. Ton vrai visage ne quitte jamais ton PC.' : 'Tête dessinée par le code. Ton vrai visage ne quitte jamais ton PC.' });
      var scene = api.holo('Mon dossier', h('div', { class: 'dossier-gauche' }, canvas, blocs, gris), { vue: 'Toi · 3 vues' });

      /* --- À droite : le profil --- */
      var nom = demo ? 'Toi' : (d.prenom || 'Toi');
      var projets = [].concat.apply([], l.map(function (x) { return x.projets.map(function (p) { return p; }); })).sort(function (a, b) { return a.fait - b.fait; }).slice(0, 4);
      var pProfil = api.panneau('Profil', demo ? 'fictif' : null,
        h('div', { class: 'dossier-nom', text: nom }),
        demo ? h('p', { class: 'phrase', style: 'margin:0 0 12px', text: 'Étudiant et créateur de projets.' }) : null,
        h('div', { class: 'etiquette', style: 'margin-bottom:4px', text: 'Projets' }),
        projets.length ? h('ul', { class: 'liste' }, projets.map(function (p) { return h('li', {}, h('span', { class: 'lt' + (p.fait ? ' fait' : ''), text: p.nom })); }))
          : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun projet pour le moment.' }));
      var pComp = api.panneau('Compétences', 'du radar', l.length
        ? api.jauges(l.map(function (x) { return [x.nom, x.actuel, x.actuel + ' / ' + x.cible]; }))
        : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Crée des domaines dans le Radar.' }));
      var pObj = api.panneau('Objectifs', api.pluriel(l.length, 'domaine', 'domaines'), l.length
        ? h('ul', { class: 'liste' }, l.map(function (x) { return h('li', {}, h('span', { class: 'lt', text: x.nom }), h('span', { class: 'lh', text: 'vise ' + x.cible })); }))
        : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun objectif.' }));
      var pChiffres = api.panneau('Chiffres', null, api.chiffres([
        ['Notes', d.notes.length], ['Séances', (d.sport || []).length],
        ['Jours suivis', Object.keys(d.forme || {}).length], ['Tâches faites', (d.taches || []).filter(function (t) { return t.faite; }).length]]));
      // Privé : masqué par défaut
      var prives = demo ? PRIVES_DEMO : [];
      var listePrive = h('ul', { class: 'liste dossier-prive' }, prives.map(function (x) {
        return h('li', { 'data-prive': x[0] }, h('span', { class: 'lt', text: x[0] }), h('span', { class: 'lh' + (montrerPrive ? '' : ' masque'), text: montrerPrive ? x[1] : 'contenu privé' }));
      }));
      var pPrive = api.panneau('Privé', montrerPrive ? 'affiché' : 'masqué',
        prives.length ? listePrive : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Rien de privé saisi.' }),
        prives.length ? h('button', { class: 'btn', type: 'button', id: 'tout-afficher', style: 'margin-top:12px', text: montrerPrive ? 'Tout masquer' : 'Tout afficher',
          onclick: function () { montrerPrive = !montrerPrive; api.rafraichir(); } }) : null);

      api.page(el, { scene: scene, cote: [pProfil, pComp, pObj, pChiffres, pPrive] });
    }
  });
})();
