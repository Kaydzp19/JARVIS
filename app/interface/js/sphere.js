/* =====================================================================
   JARVIS · La sphère (canvas 2D) · version V4
   ---------------------------------------------------------------------
   AUCUN ANNEAU : la sphère se lit seulement par sa matière (points, filaments, lueurs).
   - Trois couches de points (coque à relief de cortex, couche intermédiaire, noyau),
     plus une calotte plus dense et teintée par branche (dossier de notes).
   - Une trame très fine, effacée vers le bord ; une lueur interne ; des particules.
   - Chaque note = un neurone ; filaments courbes qui passent À L'INTÉRIEUR.
   - Connexions neuronales en ORANGE, en temps réel : activation(chemin) (voir js/activite.js).
   - Réactions courtes aux actions : effet('eclair' | 'impulsion' | 'zone' | 'mot' …).

   OPTIMISATION (le budget compte autant que le rendu) :
   - tous les points dans des Float32Array ; une matrice de rotation par image (js/proj3d.js) ;
   - tri en profondeur par SEAUX (aucun tri d'objets) ; dessin par lots (un tracé par couleur
     et par niveau d'opacité) ; lueurs = petites images préparées une fois (drawImage) ;
   - filaments : point de contrôle 3D calculé une fois, seulement projeté ensuite ;
   - aucune allocation dans la boucle de dessin ; on n'efface que la zone dessinée ;
   - V5.5 : AUCUNE limite d'images par seconde. Une image par rafraîchissement de l'écran (60, 144, 240 Hz),
     même au repos. Tout avance avec le temps écoulé : même vitesse sur tous les écrans. Pause si l'onglet est caché ;
   - qualité automatique à 4 niveaux (Pleine, Normale, Légère, Minimale) : descend vite, remonte lentement,
     et chaque changement est un fondu (les points apparaissent ou s'effacent peu à peu : rien ne clignote).

   Utilisation : const s = Sphere.creer(canvas, { cadre: fn, onde: fn, zonesLibres: fn, echelle: fn });
                 s.donnees(branches, notes, liens);
   cadre() renvoie { cx, cy, R } en pixels du canvas : où dessiner la sphère.
   ===================================================================== */
(function () {
  'use strict';

  var TAU = Math.PI * 2, P3 = window.Proj3D;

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
  function douce(u) { return u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; } // sans rebond
  function borne(x, a, b) { return x < a ? a : x > b ? b : x; }
  /* Bruit doux et stable sur la sphère (relief du cortex) : entre -1 et 1 environ */
  function bruit(x, y, z) {
    return (Math.sin(3.1 * x + 1.3 * y + 0.4) + Math.sin(2.7 * y + 2.1 * z + 0.7) + Math.sin(3.7 * z - 1.9 * x + 2.1) +
      0.6 * Math.sin(7.3 * x + 5.1 * y - 3.2 * z) + 0.4 * Math.sin(-6.1 * y + 8.3 * z + 1.1 * x)) / 3.2;
  }
  function pgcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }

  /* Couleurs (reprises du CSS) */
  /* Le style choisi : taille des points, force des filaments, force des lueurs */
  var S = TEINTE.sphere;
  var C = { bleu: TEINTE.bleu, profond: TEINTE.profond, turquoise: '63,214,198', orange: TEINTE.orange, jaune: TEINTE.jaune, blanc: '226,242,255', clair: '190,236,255', texte: '#EAF5FF' };
  /* Nuance d'une branche : de bleu profond à turquoise, en passant par le bleu glacé (jamais arc-en-ciel) */
  function couleurBranche(i, n) {
    var t = n <= 1 ? 0.5 : i / (n - 1), a, b, k;
    var p = [TEINTE.rvb.profond, TEINTE.rvb.bleu, [63, 214, 198]];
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

  /* Les 4 niveaux de qualité. En état compact, la sphère dessine environ 55 % de ces points. */
  // dosFil : en dessous de cette profondeur, les filaments du dos (très pâles) ne sont pas tracés
  var NIVEAUX = [
    { nom: 'pleine',   coque: 2400, inter: 900, noyau: 300, calotte: 100, particules: 80, dprMax: 2,   pixels: 8.4e6, pasTrame: 1, dosFil: -1.1, lueur: 1 },
    { nom: 'normale',  coque: 1600, inter: 600, noyau: 200, calotte: 70,  particules: 60, dprMax: 2,   pixels: 5e6,   pasTrame: 1, dosFil: -0.6, lueur: 0.9 },
    { nom: 'legere',   coque: 900,  inter: 350, noyau: 120, calotte: 45,  particules: 40, dprMax: 1.5, pixels: 2.6e6, pasTrame: 2, dosFil: -0.25, lueur: 0.6 },
    { nom: 'minimale', coque: 400,  inter: 150, noyau: 60,  calotte: 25,  particules: 20, dprMax: 1,   pixels: 1.3e6, pasTrame: 4, dosFil: 0.1, lueur: 0.25 }
  ];
  /* L'effort demandé à JARVIS (page de conversation) se voit sur la sphère pendant qu'il réfléchit */
  var EFFORTS = { rapide: { v: 1.4, h: 0, n: 0 }, normal: { v: 2, h: .06, n: 1 }, approfondi: { v: 3.2, h: .16, n: 3 }, maximum: { v: 5, h: .3, n: 6 } };
  var PART_COMPACT = 0.55;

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
  /* Chaînes de couleur rgba() gardées en mémoire (pas de nouvelle chaîne à chaque image) */
  var styles = {};
  function rgba(c, a) {
    var q = Math.round(borne(a, 0, 1) * 200);
    var cle = c + '|' + q;
    return styles[cle] || (styles[cle] = 'rgba(' + c + ',' + (q / 200).toFixed(3) + ')');
  }

  var EFFET = { eclair: 1, impulsion: 2, zone: 3, naissance: 4, dissolution: 5, halo: 6, mot: 7 };
  var EFFET_DUREE = [0, 0.55, 1.2, 0.9, 1.45, 0.9, 0.8, 0.28];
  var NOMS_EFFETS = ['', 'eclair', 'impulsion', 'zone', 'naissance', 'dissolution', 'halo', 'mot'];

  function creer(canvas, options) {
    options = options || {};
    var ctx = canvas.getContext('2d');
    var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ================= Taille et netteté du canvas ================= */
    var L = 1, H = 1, dpr = 1, niveau = 0, qualiteChoisie = 'auto';
    var boitePrec = null; // zone dessinée à l'image d'avant (on n'efface qu'elle)
    function redimensionner() {
      var r = canvas.getBoundingClientRect();
      L = Math.max(1, r.width); H = Math.max(1, r.height);
      // Netteté : celle de l'écran, plafonnée par le niveau (et par le nombre de pixels : utile en 4K)
      dpr = Math.min(2, window.devicePixelRatio || 1, NIVEAUX[niveau].dprMax, Math.max(0.6, Math.sqrt(NIVEAUX[niveau].pixels / (L * H))));
      var lw = Math.round(L * dpr), lh = Math.round(H * dpr);
      if (canvas.width !== lw || canvas.height !== lh) { canvas.width = lw; canvas.height = lh; }
      boitePrec = null; dessinDemande = true; aRetailler = false;
    }
    // La taille change juste avant le dessin suivant (jamais une image vide entre les deux)
    var aRetailler = false;
    function retailler() { aRetailler = true; dessinDemande = true; }
    if (window.ResizeObserver) new ResizeObserver(retailler).observe(canvas);
    window.addEventListener('resize', retailler);

    /* ================= Où dessiner : centre et rayon, avec transition douce ================= */
    function cadreDefaut() { return { cx: L / 2, cy: H / 2, R: Math.max(10, Math.min(L, H) * 0.42) }; }
    var cadreFn = options.cadre || cadreDefaut;
    var pos = null, transPos = null; // transPos = { de, vers, t0, duree }
    function cadreCible() { var c = cadreFn(); return c && c.R > 0 ? c : cadreDefaut(); }
    var cleCadre = null;
    /* V5.5 : un cadre peut porter une « clé ». Tant qu'elle ne change pas (défilement, fenêtre étirée),
       la sphère suit tout de suite ; quand elle change (autre page), elle glisse en 0,6 s vers sa nouvelle place. */
    function majPos(cible) {
      if (cible.compact != null) compact(cible.compact);
      if (cible.cle != null && pos && !reduit && !options.sansTransition) {
        if (cible.cle !== cleCadre && cleCadre != null) transPos = { de: { cx: pos.cx, cy: pos.cy, R: pos.R }, vers: cible, t0: temps, duree: 0.6 };
        cleCadre = cible.cle;
        var ue = transPos ? (temps - transPos.t0) / transPos.duree : 1;
        if (ue >= 1) { transPos = null; pos.cx = cible.cx; pos.cy = cible.cy; pos.R = cible.R; return; }
        var ee = douce(ue), d0 = transPos.de;
        pos.cx = d0.cx + (cible.cx - d0.cx) * ee; pos.cy = d0.cy + (cible.cy - d0.cy) * ee; pos.R = d0.R + (cible.R - d0.R) * ee;
        return;
      }
      cleCadre = cible.cle != null ? cible.cle : null;
      if (!pos || reduit || options.sansTransition) { pos = { cx: cible.cx, cy: cible.cy, R: cible.R }; transPos = null; return; }
      var dest = transPos ? transPos.vers : pos;
      var ecart = Math.max(Math.abs(dest.cx - cible.cx), Math.abs(dest.cy - cible.cy), Math.abs(dest.R - cible.R));
      if (ecart > 0.5) {
        if (ecart < 3 && !transPos) { pos.cx = cible.cx; pos.cy = cible.cy; pos.R = cible.R; return; }
        transPos = { de: { cx: pos.cx, cy: pos.cy, R: pos.R }, vers: { cx: cible.cx, cy: cible.cy, R: cible.R }, t0: temps, duree: ecart > 40 ? 0.7 : 0.35 };
      }
      if (transPos) {
        var u = (temps - transPos.t0) / transPos.duree, e = douce(u), a = transPos.de, b = transPos.vers;
        if (u >= 1) { pos.cx = b.cx; pos.cy = b.cy; pos.R = b.R; transPos = null; }
        else { pos.cx = a.cx + (b.cx - a.cx) * e; pos.cy = a.cy + (b.cy - a.cy) * e; pos.R = a.R + (b.R - a.R) * e; }
      }
    }

    /* ================= Points de structure (tableaux typés) ================= */
    // Ordre dans les tableaux : [coque | intermédiaire | noyau | calottes des branches]
    var N = 0, pts = new Float32Array(0), lum = new Float32Array(0), coul = new Uint8Array(0), invLong = new Float32Array(0);
    var proj = new Float32Array(0), seau = new Uint16Array(0), ordre = new Uint32Array(0);
    var plages = [[0, 0], [0, 0], [0, 0], [0, 0]]; // [début, nombre] de chaque couche
    var comptes = new Uint32Array(512), parCalotte = 100;
    // Parts dessinées de chaque couche (0 à 1) : elles glissent vers celles du niveau (fondu, pas de saut)
    var part4 = [1, 1, 1, 1], partParticules = 1, dosFil = -1.1, qLueur = 1;
    var trame = new Float32Array(0), trameProj = new Float32Array(0), trameLignes = 0, trameSeg = 0;
    var nbPart = 0, part = new Float32Array(0), partV = new Float32Array(0), partPh = new Float32Array(0), partProj = new Float32Array(0);
    var signatureBranches = '';

    /* Couche de n points en spirale de Fibonacci, rangés dans un ordre « mélangé » :
       n'importe quel début de la couche couvre toute la sphère (utile en compact). */
    function couche(debut, n, rayon, lumV, relief) {
      var or = Math.PI * (3 - Math.sqrt(5)), pas = Math.max(1, Math.round(n * 0.381966));
      while (pgcd(pas, n) !== 1) pas++;
      for (var k = 0; k < n; k++) {
        var i = (k * pas) % n, j = debut + k;
        var y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), th = or * i;
        var x = Math.cos(th) * r, z = Math.sin(th) * r;
        var f = rayon * (relief ? 1 + 0.04 * bruit(x, y, z) : 1);
        pts[j * 3] = x * f; pts[j * 3 + 1] = y * f; pts[j * 3 + 2] = z * f;
        lum[j] = lumV; coul[j] = 0; invLong[j] = 1 / f;
      }
    }
    /* Construit toute la structure pour le niveau de qualité et les branches actuels */
    function batir() {
      // Toujours la structure complète : le niveau de qualité règle seulement COMBIEN de points on dessine
      var nv = NIVEAUX[0], nb = nbB;
      var n1 = nv.coque, n2 = nv.inter, n3 = nv.noyau, n4 = nv.calotte * nb;
      N = n1 + n2 + n3 + n4;
      pts = new Float32Array(N * 3); lum = new Float32Array(N); coul = new Uint8Array(N); invLong = new Float32Array(N);
      proj = new Float32Array(N * 4); seau = new Uint16Array(N); ordre = new Uint32Array(N); parCalotte = nv.calotte;
      plages = [[0, n1], [n1, n2], [n1 + n2, n3], [n1 + n2 + n3, n4]];
      couche(0, n1, 1, 1, true);
      couche(n1, n2, 0.72, 0.55, false);
      couche(n1 + n2, n3, 0.35, 0.85, false);
      // La coque prend la nuance de la branche la plus proche
      for (var i = 0; i < n1; i++) {
        var meilleur = 0.84, il = invLong[i];
        for (var b = 0; b < nb; b++) {
          var c = (pts[i * 3] * bVec[b * 3] + pts[i * 3 + 1] * bVec[b * 3 + 1] + pts[i * 3 + 2] * bVec[b * 3 + 2]) * il;
          if (c > meilleur) { meilleur = c; coul[i] = b + 1; }
        }
      }
      // Calotte : des points en plus, plus denses, autour de chaque branche
      var j = n1 + n2 + n3;
      for (var bb = 0; bb < nb; bb++) {
        var v = [bVec[bb * 3], bVec[bb * 3 + 1], bVec[bb * 3 + 2]], h = alea(hachage('calotte' + bId[bb]));
        var a = normaliser([v[1] - v[2], v[2] - v[0], v[0] - v[1] + 0.01]);
        var w = [v[1] * a[2] - v[2] * a[1], v[2] * a[0] - v[0] * a[2], v[0] * a[1] - v[1] * a[0]];
        for (var k = 0; k < nv.calotte; k++, j++) {
          var ang = h() * TAU, dist = 0.55 * Math.sqrt(h());
          var q = normaliser([v[0] + (a[0] * Math.cos(ang) + w[0] * Math.sin(ang)) * dist, v[1] + (a[1] * Math.cos(ang) + w[1] * Math.sin(ang)) * dist, v[2] + (a[2] * Math.cos(ang) + w[2] * Math.sin(ang)) * dist]);
          var rr = 0.97 + 0.06 * h();
          pts[j * 3] = q[0] * rr; pts[j * 3 + 1] = q[1] * rr; pts[j * 3 + 2] = q[2] * rr;
          lum[j] = 1; coul[j] = bb + 1; invLong[j] = 1 / rr;
        }
      }
      // Trame : 12 méridiens et 7 parallèles (sommets partagés)
      trameSeg = 40; trameLignes = 19;
      trame = new Float32Array(trameLignes * (trameSeg + 1) * 3); trameProj = new Float32Array(trameLignes * (trameSeg + 1) * 4);
      var t = 0;
      for (var m = 0; m < 12; m++) {
        var am = m * Math.PI / 12;
        for (var s = 0; s <= trameSeg; s++, t += 3) { var u = s / trameSeg * TAU; trame[t] = Math.cos(am) * Math.sin(u); trame[t + 1] = Math.cos(u); trame[t + 2] = Math.sin(am) * Math.sin(u); }
      }
      for (var p = 1; p <= 7; p++) {
        var lat = -Math.PI / 2 + p * Math.PI / 8, yy = Math.sin(lat), rp = Math.cos(lat);
        for (var s2 = 0; s2 <= trameSeg; s2++, t += 3) { var u2 = s2 / trameSeg * TAU; trame[t] = Math.cos(u2) * rp; trame[t + 1] = yy; trame[t + 2] = Math.sin(u2) * rp; }
      }
      // Particules qui dérivent lentement
      nbPart = nv.particules;
      part = new Float32Array(nbPart * 3); partV = new Float32Array(nbPart * 3); partPh = new Float32Array(nbPart); partProj = new Float32Array(nbPart * 4);
      var ha = alea(42);
      for (var q2 = 0; q2 < nbPart; q2++) {
        var vv = normaliser([ha() * 2 - 1, ha() * 2 - 1, ha() * 2 - 1]), d = 0.25 + 1.1 * Math.sqrt(ha());
        part[q2 * 3] = vv[0] * d; part[q2 * 3 + 1] = vv[1] * d; part[q2 * 3 + 2] = vv[2] * d;
        partV[q2 * 3] = (ha() - .5) * .05; partV[q2 * 3 + 1] = (ha() - .5) * .05; partV[q2 * 3 + 2] = (ha() - .5) * .05; partPh[q2] = ha() * TAU;
      }
      if (comptes.length < (nb + 1) * 5 + 4) comptes = new Uint32Array((nb + 1) * 5 + 64);
      dessinDemande = true;
    }

    /* ================= Données de la mémoire ================= */
    var nbB = 0, bVec = new Float32Array(0), bProj = new Float32Array(0), bId = [], bNom = [], bNb = [], bCouleur = [], bEtiq = [];
    var nbN = 0, nVec = new Float32Array(0), nProj = new Float32Array(0), nId = [], nTitre = [], nBr = new Int16Array(0), nRecente = new Uint8Array(0), nDeg = new Uint16Array(0);
    var nOrdre = new Uint16Array(0), nComptes = new Uint32Array(17);
    var nbF = 0, fA = new Int32Array(0), fB = new Int32Array(0), fCtrl = new Float32Array(0), fCtrlProj = new Float32Array(0), fLien = new Uint8Array(0), fGroupe = new Uint8Array(0), fSeau = new Uint16Array(0), fOrdre = new Uint32Array(0);
    var voisDebut = new Uint32Array(1), voisListe = new Int32Array(0); // liens de chaque note (format compact)
    var indexNote = {}, indexBranche = {};
    var naissancesEnAttente = {};
    /* V4 bis : teintes par branche (vue « Régions » de la Mémoire) ; une table, aucun nouveau dessin */
    var teinteFn = null;
    function appliquerTeintes() { for (var i = 0; i < nbB; i++) bCouleur[i] = (teinteFn && teinteFn(bId[i], bNom[i])) || couleurBranche(i, nbB); }
    var premiereFois = true;

    function donnees(listeBranches, listeNotes, listeLiens) {
      listeBranches = listeBranches || []; listeNotes = listeNotes || []; listeLiens = listeLiens || [];
      var ancienIndex = indexNote, ancienVec = nVec;
      var maintenant = Date.now();
      // --- Branches : position stable calculée depuis le nom, écartée des autres
      var compte = {};
      listeNotes.forEach(function (n) { compte[n.branche] = (compte[n.branche] || 0) + 1; });
      nbB = listeBranches.length;
      bVec = new Float32Array(nbB * 3); bProj = new Float32Array(nbB * 4); bId = []; bNom = []; bNb = []; bCouleur = []; bEtiq = []; indexBranche = {};
      // V5 : les dossiers sont répartis également sur la sphère (spirale de Fibonacci) : plus rien n'est tassé en haut.
      // L'ordre vient du nom : un dossier garde sa place tant que la liste ne change pas.
      var rang = {};
      listeBranches.map(function (b) { return b.nom; }).sort(function (a, b) { return hachage(a) - hachage(b); }).forEach(function (n, i) { rang[n] = i; });
      listeBranches.forEach(function (b, i) {
        var k = rang[b.nom], yb = nbB < 2 ? 0 : 0.8 * (1 - 2 * (k + 0.5) / nbB), rb = Math.sqrt(1 - yb * yb), tb = k * Math.PI * (3 - Math.sqrt(5));
        var v = [Math.cos(tb) * rb, yb, Math.sin(tb) * rb];
        bVec[i * 3] = v[0]; bVec[i * 3 + 1] = v[1]; bVec[i * 3 + 2] = v[2];
        bId.push(b.id); bNom.push(b.nom); bNb.push(compte[b.id] || 0); bCouleur.push(couleurBranche(i, nbB));
        bEtiq.push(b.nom);
        indexBranche[b.id] = i;
      });
      if (teinteFn) appliquerTeintes();
      // --- Notes : grappe autour de leur branche
      nbN = listeNotes.length;
      nVec = new Float32Array(nbN * 3); nProj = new Float32Array(nbN * 4); nId = []; nTitre = []; nBr = new Int16Array(nbN); nRecente = new Uint8Array(nbN); nDeg = new Uint16Array(nbN); nOrdre = new Uint16Array(nbN);
      indexNote = {};
      var rangNote = {};
      listeNotes.forEach(function (n, i) {
        var ib = indexBranche[n.branche], base = ib != null ? [bVec[ib * 3], bVec[ib * 3 + 1], bVec[ib * 3 + 2]] : [0, 0, 1];
        var h = alea(hachage(n.id));
        var a = normaliser([base[1] * 0.3 - base[2], base[0] + base[2] * 0.2, base[0] * 0.5 + base[1]]);
        var w = [base[1] * a[2] - base[2] * a[1], base[2] * a[0] - base[0] * a[2], base[0] * a[1] - base[1] * a[0]];
        // V5 : tournesol autour du dossier (place régulière), avec un petit tirage pour rester vivant
        var rn = rangNote[n.branche] = (rangNote[n.branche] || 0) + 1, nn = Math.max(4, compte[n.branche] || 4);
        var ang = rn * 2.39996 + h() * 0.5, dist = 0.1 + 0.62 * Math.sqrt((rn - 0.5 + (h() - 0.5) * 0.6) / nn);
        var v = normaliser([base[0] + (a[0] * Math.cos(ang) + w[0] * Math.sin(ang)) * dist, base[1] + (a[1] * Math.cos(ang) + w[1] * Math.sin(ang)) * dist, base[2] + (a[2] * Math.cos(ang) + w[2] * Math.sin(ang)) * dist]);
        var k = 0.88 + 0.1 * h();
        nVec[i * 3] = v[0] * k; nVec[i * 3 + 1] = v[1] * k; nVec[i * 3 + 2] = v[2] * k;
        nId.push(n.id); nTitre.push(n.titre); nBr[i] = ib != null ? ib : -1;
        nRecente[i] = maintenant - (n.modifie || 0) < 86400000 ? 1 : 0;
        indexNote[n.id] = i;
      });
      // --- Filaments : note → branche (creux 0,55) et note ↔ note (creux 0,3)
      var liensOk = listeLiens.filter(function (l) { return indexNote[l[0]] != null && indexNote[l[1]] != null; });
      var nbNB = 0;
      for (var i2 = 0; i2 < nbN; i2++) if (nBr[i2] >= 0) nbNB++;
      nbF = nbNB + liensOk.length;
      fA = new Int32Array(nbF); fB = new Int32Array(nbF); fCtrl = new Float32Array(nbF * 3); fCtrlProj = new Float32Array(nbF * 4);
      fLien = new Uint8Array(nbF); fGroupe = new Uint8Array(nbF); fSeau = new Uint16Array(nbF); fOrdre = new Uint32Array(nbF);
      var f = 0;
      for (var n2 = 0; n2 < nbN; n2++) {
        if (nBr[n2] < 0) continue;
        fA[f] = n2; fB[f] = -(nBr[n2] + 1); fLien[f] = 0; fGroupe[f] = nBr[n2] + 1;
        controle(f, n2 * 3, nVec, nBr[n2] * 3, bVec, 0.55); f++;
      }
      var parNote = [];
      liensOk.forEach(function (l) {
        var a = indexNote[l[0]], b = indexNote[l[1]];
        fA[f] = a; fB[f] = b; fLien[f] = 1; fGroupe[f] = 0;
        controle(f, a * 3, nVec, b * 3, nVec, 0.3);
        nDeg[a]++; nDeg[b]++;
        (parNote[a] = parNote[a] || []).push(f); (parNote[b] = parNote[b] || []).push(f);
        f++;
      });
      voisDebut = new Uint32Array(nbN + 1);
      var tous = [];
      for (var n3 = 0; n3 < nbN; n3++) { voisDebut[n3] = tous.length; if (parNote[n3]) tous.push.apply(tous, parNote[n3]); }
      voisDebut[nbN] = tous.length; voisListe = Int32Array.from(tous);
      // --- La structure ne se refait que si les branches changent
      var sig = bId.join('|');
      if (sig !== signatureBranches || !N) { signatureBranches = sig; batir(); }
      // --- Naissances et dissolutions (seulement de petits changements : pas lors d'un changement de mode)
      if (!premiereFois) {
        var nouvelles = nId.filter(function (id) { return ancienIndex[id] == null; });
        var parties = Object.keys(ancienIndex).filter(function (id) { return indexNote[id] == null; });
        nouvelles.forEach(function (id) {
          if (nouvelles.length > 3 && naissancesEnAttente[id] == null) return; // beaucoup d'un coup (changement de mode) : pas d'animation
          compteurs.naissances++; ajouterEffet(EFFET.naissance, 1, indexNote[id]); delete naissancesEnAttente[id];
        });
        parties.forEach(function (id) {
          if (parties.length > 3 || (dissoutes[id] != null && temps - dissoutes[id] < 2)) return; // déjà dissoute par le bus
          var k = ancienIndex[id]; compteurs.dissolutions++; ajouterEffet(EFFET.dissolution, 1, -1, ancienVec[k * 3], ancienVec[k * 3 + 1], ancienVec[k * 3 + 2]);
        });
      }
      premiereFois = false;
      // Les indices ont changé : on oublie ce qui pointait vers les anciens
      survolI = -1; choisiI = choisiId != null && indexNote[choisiId] != null ? indexNote[choisiId] : -1;
      if (activ) relierActivation();
      dessinDemande = true;
    }
    /* Point de contrôle d'un filament : milieu tiré vers le CENTRE (il passe à l'intérieur) */
    function controle(f, ia, va, ib, vb, creux) {
      fCtrl[f * 3] = (va[ia] + vb[ib]) / 2 * creux; fCtrl[f * 3 + 1] = (va[ia + 1] + vb[ib + 1]) / 2 * creux; fCtrl[f * 3 + 2] = (va[ia + 2] + vb[ib + 2]) / 2 * creux;
    }

    /* ================= Rotation, caméra, interactions ================= */
    var lacet = 0.6, tangage = -0.22, vLacet = 0, vTangage = 0, rotAnim = null; // rotAnim : pivot doux en 0,6 s
    var parX = 0, parY = 0, parCibleX = 0, parCibleY = 0; // légère parallaxe (3° au plus)
    var zoomFacteur = 1, zoomCible = 1, modeActuel = 'accueil', compactActif = false;
    var survolI = -1, choisiId = null, choisiI = -1, survolBranche = -1, survolAccueil = false, sourisX = 0, sourisY = 0;
    var trouves = {}, trouvesFin = 0, allumes = {}, allumesFin = 0;
    var rappelSurvol = null, rappelClic = null, rappelEtiquette = null, rappelDouble = null;
    var mat = P3.matrice(), cam = { cx: 0, cy: 0, E: 1, persp: 0.12 }, un = new Float32Array(4);
    var E = 1;

    function dansSphere(mx, my, marge) {
      if (!pos) return false;
      var dx = mx - pos.cx, dy = my - pos.cy;
      return dx * dx + dy * dy < Math.pow(pos.R * zoomFacteur * (marge || 1.1), 2);
    }
    function pointLocal(e) { var r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function chercherNeurone(mx, my) {
      var meilleur = -1, dMin = 14 * 14;
      for (var i = 0; i < nbN; i++) {
        if (nProj[i * 4 + 2] < -0.15) continue;
        var dx = nProj[i * 4] - mx, dy = nProj[i * 4 + 1] - my, dd = dx * dx + dy * dy;
        if (dd < dMin) { dMin = dd; meilleur = i; }
      }
      return meilleur;
    }
    function chercherBranche(mx, my, rayon) {
      var meilleur = -1, dMin = rayon * rayon;
      for (var b = 0; b < nbB; b++) {
        if (bProj[b * 4 + 2] < -0.2) continue;
        var dx = bProj[b * 4] - mx, dy = bProj[b * 4 + 1] - my, dd = dx * dx + dy * dy;
        if (dd < dMin) { dMin = dd; meilleur = b; }
      }
      return meilleur;
    }
    function etiquetteSous(mx, my) {
      for (var i = 0; i < etiq.length; i++) { var e = etiq[i]; if (mx >= e.x && mx <= e.x + e.w && my >= e.y && my <= e.y + e.h) return e.id; }
      return null;
    }

    var glisse = null, clicEnAttente = null;
    canvas.addEventListener('pointerdown', function (e) {
      var m = pointLocal(e);
      if (etiquetteSous(m.x, m.y)) return;
      if (!dansSphere(m.x, m.y, 1.12) && chercherNeurone(m.x, m.y) < 0) return; // en dehors : on laisse faire la page
      glisse = { x: e.clientX, y: e.clientY, t: performance.now(), bouge: 0, id: e.pointerId };
      vLacet = 0; vTangage = 0; rotAnim = null;
    });
    canvas.addEventListener('pointermove', function (e) {
      var m = pointLocal(e);
      if (glisse && glisse.id === e.pointerId) {
        var dx = e.clientX - glisse.x, dy = e.clientY - glisse.y;
        glisse.bouge += Math.abs(dx) + Math.abs(dy);
        if (glisse.bouge > 6 && !glisse.capture) { glisse.capture = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* rien */ } canvas.classList.add('glisse'); }
        if (glisse.capture) {
          var now = performance.now(), dt = Math.max(8, now - glisse.t);
          lacet += dx * 0.006; tangage += dy * 0.006;
          vLacet = dx * 0.006 / (dt / 1000); vTangage = dy * 0.006 / (dt / 1000);
          glisse.t = now; dessinDemande = true;
        }
        glisse.x = e.clientX; glisse.y = e.clientY;
        return;
      }
      survoler(m.x, m.y);
    });
    function survoler(mx, my) {
      sourisX = mx; sourisY = my;
      var i = chercherNeurone(mx, my), lab = etiquetteSous(mx, my);
      var dedans = dansSphere(mx, my);
      survolAccueil = compactActif && dedans; if (compactActif) i = -1; // sphère-repère : elle ramène à l'accueil
      canvas.style.cursor = lab || i >= 0 ? 'pointer' : compactActif && dedans ? 'pointer' : dedans ? 'grab' : '';
      if (i !== survolI) {
        survolI = i; dessinDemande = true;
        if (rappelSurvol) rappelSurvol(i >= 0 ? nId[i] : null);
      }
    }
    function finGlisse(e) {
      if (!glisse || glisse.id !== e.pointerId) return;
      var clic = glisse.bouge <= 6 && e.type === 'pointerup';
      if (!glisse.capture || performance.now() - glisse.t > 90) { vLacet = 0; vTangage = 0; }
      canvas.classList.remove('glisse');
      glisse = null;
      if (!clic) return;
      var m = pointLocal(e), i = chercherNeurone(m.x, m.y), id = i >= 0 ? nId[i] : null;
      ajouterEffet(EFFET.impulsion, 0.35, -1); // réponse visible tout de suite (moins de 100 ms)
      if (etiquetteSous(m.x, m.y)) return; // un titre orange : géré par l'événement « click »
      // Double-clic : un second clic proche dans les 280 ms → la branche vient en face
      if (clicEnAttente && performance.now() - clicEnAttente.t < 280 && Math.abs(m.x - clicEnAttente.x) + Math.abs(m.y - clicEnAttente.y) < 16) {
        clearTimeout(clicEnAttente.minuterie); clicEnAttente = null;
        var b = chercherBranche(m.x, m.y, 70);
        if (b < 0 && i >= 0) b = nBr[i];
        if (b >= 0) { pivoterVers(bVec[b * 3], bVec[b * 3 + 1], bVec[b * 3 + 2], 0.6); ajouterEffet(EFFET.zone, 1, b); }
        if (rappelDouble) rappelDouble(b >= 0 ? bId[b] : null, id);
        return;
      }
      if (clicEnAttente) clearTimeout(clicEnAttente.minuterie);
      clicEnAttente = { t: performance.now(), x: m.x, y: m.y, minuterie: setTimeout(function () { clicEnAttente = null; if (rappelClic) rappelClic(id); }, 260) };
    }
    canvas.addEventListener('pointerup', finGlisse);
    canvas.addEventListener('pointercancel', finGlisse);
    canvas.addEventListener('click', function (e) {
      var m = pointLocal(e), id = etiquetteSous(m.x, m.y);
      if (id && rappelEtiquette) rappelEtiquette(id);
    });
    canvas.addEventListener('pointerleave', function () { if (survolI >= 0 || survolAccueil) { survolI = -1; survolAccueil = false; dessinDemande = true; if (rappelSurvol) rappelSurvol(null); } });
    canvas.addEventListener('wheel', function (e) {
      if (modeActuel !== 'memoire') return; // la molette ne zoome que dans la Mémoire (sur l'accueil : la page défile)
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });
    // Parallaxe : la sphère s'incline de 3° au plus vers la souris (coupée en mouvement réduit)
    window.addEventListener('pointermove', function (e) {
      if (reduit || !pos || e.pointerType === 'touch') return;
      parCibleX = borne((e.clientX - pos.cx) / Math.max(200, L / 2), -1, 1) * 0.052;
      parCibleY = borne((e.clientY - pos.cy) / Math.max(200, H / 2), -1, 1) * 0.052;
    }, { passive: true });

    /* Pivot doux (0,6 s) pour amener un point (coordonnées du modèle) en face */
    function pivoterVers(x, y, z, duree) {
      var cibleL = Math.atan2(-x, z);
      var z1 = -x * Math.sin(cibleL) + z * Math.cos(cibleL);
      var cibleT = Math.atan2(y, z1);
      vLacet = 0; vTangage = 0;
      if (reduit) { lacet += angleCourt(cibleL - lacet); tangage += angleCourt(cibleT - tangage); dessinDemande = true; return; }
      rotAnim = { l0: lacet, t0r: tangage, l1: lacet + angleCourt(cibleL - lacet), t1: tangage + angleCourt(cibleT - tangage), debut: temps, duree: duree || 0.6 };
    }

    /* ================= États, effets, activation ================= */
    var etatNom = 'veille';
    var lisse = { taille: 1, halo: .32, vitesse: 1, jaune: 0, onde: 0, fond: 1 };
    var ecouteJusqua = -1;
    function etat(nom) {
      if (!ETATS[nom]) nom = 'veille';
      if (nom === etatNom) return;
      etatNom = nom; dessinDemande = true;
    }

    // Effets courts : réserve fixe (aucune allocation pendant l'animation)
    var EFF_MAX = 32, effType = new Uint8Array(EFF_MAX), effT0 = new Float32Array(EFF_MAX), effForce = new Float32Array(EFF_MAX), effCible = new Int32Array(EFF_MAX), effPos = new Float32Array(EFF_MAX * 3);
    var compteurs = { pulsations: 0, naissances: 0, dissolutions: 0, eclairs: 0, impulsions: 0, zones: 0, halos: 0 };
    function ajouterEffet(type, force, cible, x, y, z) {
      // Place libre (ou la plus ancienne)
      var k = -1, plusVieux = 0, tv = Infinity;
      for (var i = 0; i < EFF_MAX; i++) {
        if (!effType[i]) { k = i; break; }
        if (effT0[i] < tv) { tv = effT0[i]; plusVieux = i; }
      }
      if (k < 0) k = plusVieux;
      effType[k] = type; effT0[k] = temps; effForce[k] = force == null ? 1 : force; effCible[k] = cible == null ? -1 : cible;
      effPos[k * 3] = x || 0; effPos[k * 3 + 1] = y || 0; effPos[k * 3 + 2] = z || 0;
      dessinDemande = true;
    }
    function effetRecent(type, cible) {
      for (var i = 0; i < EFF_MAX; i++) if (effType[i] === type && effCible[i] === cible && temps - effT0[i] < 0.5) return true;
      return false;
    }
    var dissoutes = {};
    function effetsActifs() { for (var i = 0; i < EFF_MAX; i++) if (effType[i]) return true; return false; }
    /* Somme des enveloppes des effets globaux (les effets proches se fondent sans se couper) */
    var env = { eclair: 0, impulsion: 0, mot: 0 }, forceVoix = 0;
    function calculerEnveloppes() {
      env.eclair = 0; env.impulsion = 0; env.mot = 0;
      for (var i = 0; i < EFF_MAX; i++) {
        var ty = effType[i]; if (!ty) continue;
        var u = (temps - effT0[i]) / EFFET_DUREE[ty];
        if (u >= 1) { effType[i] = 0; continue; }
        var s = Math.sin(Math.PI * Math.min(1, u * (ty === EFFET.mot ? 1 : 1.15))) * effForce[i];
        if (ty === EFFET.eclair) env.eclair += s * (1 - u);
        else if (ty === EFFET.impulsion) env.impulsion += s;
        else if (ty === EFFET.mot) env.mot += s;
      }
      env.eclair = Math.min(1.2, env.eclair); env.impulsion = Math.min(1.2, env.impulsion); env.mot = Math.min(1.5, Math.max(env.mot, forceVoix));
    }
    /* Effet public : appelé par le noyau quand le bus d'activité annonce quelque chose */
    function effet(nom, details) {
      details = details || {};
      if (nom === 'eclair') { compteurs.eclairs++; ajouterEffet(EFFET.eclair, 1, -1); }
      else if (nom === 'impulsion') { compteurs.impulsions++; ajouterEffet(EFFET.impulsion, details.force || 0.8, -1); }
      else if (nom === 'mot') { compteurs.pulsations++; ajouterEffet(EFFET.mot, borne(0.25 + (details.longueur || 4) / 11, 0.25, 1), -1); }
      else if (nom === 'zone') {
        var b = details.branche != null ? indexBranche[details.branche] : -1;
        if (b == null || b < 0) { var nomB = String(details.nom || '').toLowerCase(); b = bNom.findIndex(function (x) { return x.toLowerCase() === nomB; }); }
        compteurs.zones++;
        if (b >= 0) ajouterEffet(EFFET.zone, 1, b); else ajouterEffet(EFFET.impulsion, 0.7, -1);
      }
      else if (nom === 'naissance') {
        // La note est déjà dans la sphère : naissance tout de suite (sauf si elle vient d'avoir lieu) ;
        // sinon, elle aura lieu à l'arrivée des données
        var ki = indexNote[details.id];
        if (ki == null) naissancesEnAttente[details.id] = temps;
        else if (!effetRecent(EFFET.naissance, ki)) { compteurs.naissances++; ajouterEffet(EFFET.naissance, 1, ki); }
      }
      else if (nom === 'dissolution') {
        var k = indexNote[details.id];
        if (k != null) { compteurs.dissolutions++; dissoutes[details.id] = temps; ajouterEffet(EFFET.dissolution, 1, -1, nVec[k * 3], nVec[k * 3 + 1], nVec[k * 3 + 2]); }
      }
      else if (nom === 'halo') { var h = indexNote[details.id]; compteurs.halos++; if (h != null) ajouterEffet(EFFET.halo, 1, h); else ajouterEffet(EFFET.impulsion, 0.5, -1); }
      else if (nom === 'ecoute') { ecouteJusqua = temps + 1.0; dessinDemande = true; }
    }

    /* --- Connexions orange : le chemin d'activation calculé par js/activite.js --- */
    var activ = null;   // { t0, source (x,y,z), neurones, liens, top, finT, dureeTrace }
    var etiq = [];      // étiquettes orange placées : { id, titre, lignes, x, y, w, h, nx, ny }
    function activation(res) {
      if (!res) { activ = null; etiq = []; return; }
      activ = { t0: temps, res: res, neurones: [], liens: [], top: [], finT: -1, zonesEtiq: {}, vide: res.vide, aucun: res.aucun || !res.neurones.length, sx: 0, sy: 0, sz: 1 };
      relierActivation();
      var maxEt = compactActif ? 3 : 5;
      activ.top = activ.neurones.slice().sort(function (a, b) { return b.score - a.score; }).slice(0, maxEt);
      // Source de la vague : le neurone le mieux classé (sinon le devant de la sphère)
      if (activ.neurones.length) {
        var meilleur = activ.top[0].i;
        activ.sx = nVec[meilleur * 3]; activ.sy = nVec[meilleur * 3 + 1]; activ.sz = nVec[meilleur * 3 + 2];
        if (!glisse) pivoterVers(activ.sx * 0.6 + bVecMoyen(0), activ.sy * 0.6 + bVecMoyen(1), activ.sz * 0.6 + bVecMoyen(2), 0.6);
      } else {
        // Le devant actuel de la sphère, en coordonnées du modèle (transposée de la rotation)
        activ.sx = mat[6]; activ.sy = mat[7]; activ.sz = mat[8];
        if (activ.vide) ajouterEffet(EFFET.impulsion, 0.9, -1);
      }
      dessinDemande = true;
    }
    // Moyenne des neurones activés (pour bien cadrer l'ensemble en face)
    function bVecMoyen(axe) {
      if (!activ || !activ.neurones.length) return 0;
      var s = 0; activ.neurones.forEach(function (n) { s += nVec[n.i * 3 + axe]; });
      return s / activ.neurones.length * 0.4;
    }
    /* Relie le chemin (identifiants) aux indices actuels des neurones */
    function relierActivation() {
      if (!activ) return;
      activ.neurones = []; activ.liens = [];
      var arrivee = {};
      activ.res.liens.forEach(function (l) {
        var a = indexNote[l.a], b = indexNote[l.b];
        if (a == null || b == null) return;
        var debut = 0.3 + l.ordre * 0.07; // l'orange apparaît dans l'ordre de la propagation (70 ms par saut)
        activ.liens.push({ a: a, b: b, debut: debut, ctrl: trouverFilament(a, b) });
        arrivee[l.b] = debut + 0.28;
      });
      activ.res.neurones.forEach(function (n) {
        var i = indexNote[n.id];
        if (i == null) return;
        activ.neurones.push({ i: i, id: n.id, score: n.score, allume: n.saut === 0 ? 0.12 + n.ordre * 0.07 : (arrivee[n.id] || 0.4) });
      });
      if (activ.top && activ.top.length) activ.top = activ.top.map(function (t) { return activ.neurones.find(function (n) { return n.id === t.id; }); }).filter(Boolean);
    }
    function trouverFilament(a, b) {
      for (var k = voisDebut[a]; k < voisDebut[a + 1]; k++) { var f = voisListe[k]; if ((fA[f] === a && fB[f] === b) || (fA[f] === b && fB[f] === a)) return f; }
      return -1;
    }
    /* Effort de réflexion (rapide, normal, approfondi, maximum) : visible pendant l'état « recherche » */
    var effortNom = 'normal';
    function effort(nom) { if (EFFORTS[nom]) effortNom = nom; }
    function finReponse() { if (activ && activ.finT < 0) activ.finT = temps; }
    /* Intensité de l'orange (1 = plein, 0 = éteint) : s'éteint en fondu 2 s, 9 s après la fin de la réponse */
    function forceActivation() {
      if (!activ) return 0;
      var t = temps - activ.t0, fin = activ.finT >= 0 ? activ.finT + 9 : activ.t0 + 30;
      if (temps < fin) return Math.min(1, t / 0.15);
      var f = 1 - (temps - fin) / 2;
      if (f <= 0) { activ = null; etiq = []; return 0; }
      return f;
    }

    /* ================= Recherche, allumage, sélection (Mémoire) ================= */
    function recherche(ids) {
      trouves = {}; (ids || []).forEach(function (id) { trouves[id] = true; });
      trouvesFin = temps + 9; dessinDemande = true;
    }
    function allumer(ids, duree) {
      allumes = {}; (ids || []).forEach(function (id) { allumes[id] = true; });
      allumesFin = temps + (duree || 6); dessinDemande = true;
    }
    function selectionner(id) {
      choisiId = id || null; choisiI = id && indexNote[id] != null ? indexNote[id] : -1;
      dessinDemande = true;
      var k = choisiI, b = id != null ? indexBranche[id] : null;
      if (k >= 0) pivoterVers(nVec[k * 3], nVec[k * 3 + 1], nVec[k * 3 + 2], 0.6);
      else if (b != null) pivoterVers(bVec[b * 3], bVec[b * 3 + 1], bVec[b * 3 + 2], 0.6);
      else return null;
      return position();
    }
    function positionEcran(id) {
      var r = canvas.getBoundingClientRect(), k = indexNote[id], b = indexBranche[id];
      if (k != null) return { x: r.left + nProj[k * 4], y: r.top + nProj[k * 4 + 1], devant: nProj[k * 4 + 2] > -0.1 };
      if (b != null) return { x: r.left + bProj[b * 4], y: r.top + bProj[b * 4 + 1], devant: bProj[b * 4 + 2] > -0.1 };
      return null;
    }
    function position() {
      if (!pos) return null;
      var r = canvas.getBoundingClientRect();
      return { x: r.left + pos.cx, y: r.top + pos.cy, R: pos.R };
    }
    function voisins(id) {
      var k = indexNote[id], res = [];
      if (k == null) return res;
      for (var j = voisDebut[k]; j < voisDebut[k + 1]; j++) { var f = voisListe[j], o = fA[f] === k ? fB[f] : fA[f]; if (o >= 0) res.push(nId[o]); }
      return res;
    }
    function zoom(f) { zoomCible = Math.max(0.6, Math.min(2.2, zoomCible * f)); dessinDemande = true; }
    function mode(nom) {
      modeActuel = nom;
      canvas.style.touchAction = nom === 'memoire' ? 'none' : 'pan-y';
      if (nom !== 'memoire') { zoomCible = 1; choisiId = null; choisiI = -1; }
      dessinDemande = true;
    }
    function compact(oui) {
      oui = !!oui;
      if (oui === compactActif) return;
      compactActif = oui; dessinDemande = true;
      if (!oui) survolAccueil = false;
    }

    /* ================= Boucle d'animation ================= */
    var temps = 0, dernierDessin = 0, actifBoucle = true, dessinDemande = true, idAnim = 0;
    var images = 0, fpsMesure = 60, historiqueFps = [], sommeDessin = 0, imagesActives = 0;
    var tempsDessins = new Float32Array(240), iDessin = 0, nbDessins = 0, dernierTempsDessin = 0, pointsDessines = 0, filamentsDessines = 0;
    var gouv = { mauvais: 0, bons: 0, attente: 8, derniereMontee: -1e9 };

    /* Y a-t-il quelque chose qui bouge vite ? (information pour les tests ; le rythme n'en dépend plus) */
    function estActif() {
      return !!(glisse || rotAnim || transPos || activ || etatNom !== 'veille' || temps < ecouteJusqua ||
        Math.abs(vLacet) + Math.abs(vTangage) > 0.02 || effetsActifs() || survolI >= 0 || temps < trouvesFin || temps < allumesFin ||
        Math.abs(zoomFacteur - zoomCible) > 0.002 || lisse.onde > 0 || Math.abs(parX - parCibleX) + Math.abs(parY - parCibleY) > 0.002);
    }

    function boucle(t) {
      idAnim = requestAnimationFrame(boucle);
      compterImage(t);
      // Animations coupées dans Windows (« mouvement réduit ») : l'image est fixe, on la refait 4 fois par seconde
      // ou dès que quelque chose change. Sinon : une image à chaque rafraîchissement de l'écran, sans limite.
      if (reduit && !(dessinDemande || glisse || rotAnim) && dernierDessin && t - dernierDessin < 250) return;
      var dt = dernierDessin ? Math.min(0.1, Math.max(0, (t - dernierDessin) / 1000)) : 0.016;
      dernierDessin = t;
      temps += dt;
      if (aRetailler) redimensionner();
      mettreAJour(dt, cadreCible());
      var t0 = performance.now();
      dessiner();
      var duree = performance.now() - t0;
      dessinDemande = false;
      tempsDessins[iDessin] = duree; iDessin = (iDessin + 1) % tempsDessins.length; nbDessins++; dernierTempsDessin = duree;
      if (window.__mesures) window.__mesures.push(duree); // mesures (outil de test, inactif sinon)
      sommeDessin += duree; imagesActives++;
    }

    /* ----- Images par seconde, fréquence de l'écran, qualité automatique (une décision par seconde) ----- */
    var tAvant = 0, tChrono = 0, intervalles = new Float32Array(400), nbInt = 0, frequence = 60, plusLente = 0;
    var remplacementTest = null; // tests : on peut simuler un ordinateur lent ou un écran rapide
    function compterImage(t) {
      if (tAvant) { var d = t - tAvant; if (d > 400) { images = 0; nbInt = 0; tChrono = t; } else if (nbInt < intervalles.length) intervalles[nbInt++] = d; }
      else tChrono = t;
      tAvant = t; images++;
      if (t - tChrono < 1000) return;
      var m = { fps: (images - 1) / ((t - tChrono) / 1000), dessin: imagesActives ? sommeDessin / imagesActives : 0 };
      if (nbInt > 8) { var l = Array.prototype.slice.call(intervalles, 0, nbInt).sort(function (a, b) { return a - b; }); m.court = l[(nbInt * 0.1) | 0]; m.long = l[(nbInt * 0.9) | 0]; }
      images = 1; nbInt = 0; tChrono = t; sommeDessin = 0; imagesActives = 0;
      decider(m);
    }
    /* La fréquence de l'écran se devine : le plus petit écart régulier entre deux images. Elle monte tout de suite ;
       elle ne redescend (fenêtre passée sur un écran plus lent) que si le rythme reste régulier alors que dessiner coûte peu. */
    function devinerFrequence(m) {
      if (!m.court) return;
      var f = Math.max(50, 1000 / m.court);
      if (f > frequence * 1.06) { frequence = f; plusLente = 0; }
      else if (f < frequence * 0.9 && m.long < m.court * 1.35 && m.dessin < m.court * 0.5) { if (++plusLente >= 5) { frequence = f; plusLente = 0; } }
      else plusLente = 0;
    }
    function decider(m) {
      if (remplacementTest) m = remplacementTest(niveau) || m;
      if (m.frequence) frequence = m.frequence; else devinerFrequence(m);
      fpsMesure = Math.round(m.fps);
      historiqueFps.push(fpsMesure); if (historiqueFps.length > 60) historiqueFps.shift();
      if (qualiteChoisie !== 'auto' || reduit || document.hidden) return;
      var budget = 1000 / frequence;
      var mauvais = m.fps < frequence * 0.85 || m.dessin > budget * 0.75, bon = m.fps >= frequence * 0.93 && m.dessin < budget * 0.45;
      // Déjà au-dessus de 90 images par seconde : on ne sacrifie pas la beauté de la sphère plus bas que « normale »
      var plancher = m.fps >= 90 ? 1 : 3;
      if (mauvais) {
        gouv.bons = 0;
        if (++gouv.mauvais >= 2 && niveau < plancher) {
          if (temps - gouv.derniereMontee < 30) gouv.attente = Math.min(120, gouv.attente * 4); // ça oscille : on attend plus avant de remonter
          changerNiveau(niveau + 1); gouv.mauvais = 0;
        }
      } else if (bon) {
        gouv.mauvais = 0;
        if (++gouv.bons >= gouv.attente && niveau > 0) { changerNiveau(niveau - 1); gouv.bons = 0; gouv.derniereMontee = temps; }
      } else { gouv.mauvais = 0; gouv.bons = 0; }
    }
    var rappelNiveau = null;
    function changerNiveau(n) { if (n === niveau) return; niveau = n; aRetailler = true; dessinDemande = true; if (rappelNiveau) rappelNiveau(n, NIVEAUX[n].nom); }

    var dtImage = 0.016;
    function mettreAJour(dt, cible) {
      dtImage = dt;
      majPos(cible);
      var e = ETATS[etatNom];
      var ecoute = temps < ecouteJusqua;
      lisse.taille = lisser(lisse.taille, ecoute ? Math.min(e.taille, 0.965) : e.taille, 6, dt);
      var ef = etatNom === 'recherche' ? EFFORTS[effortNom] : null;
      lisse.halo = lisser(lisse.halo, ecoute ? Math.max(e.halo, 0.6) : e.halo + (ef ? ef.h : 0), 4, dt);
      lisse.vitesse = lisser(lisse.vitesse, ef ? ef.v : e.vitesse, 3, dt);
      // Qualité : les parts dessinées glissent vers celles du niveau (environ 1 s)
      var nq = NIVEAUX[niveau], n0 = NIVEAUX[0], petitR = borne((pos.R - 31) / 150, 0, 1), partR = PART_COMPACT + (1 - PART_COMPACT) * petitR;
      part4[0] = lisser(part4[0], nq.coque / n0.coque * partR, 3, dt); part4[1] = lisser(part4[1], nq.inter / n0.inter * partR, 3, dt);
      part4[2] = lisser(part4[2], nq.noyau / n0.noyau * partR, 3, dt); part4[3] = lisser(part4[3], nq.calotte / n0.calotte * partR, 3, dt);
      partParticules = lisser(partParticules, nq.particules / n0.particules, 3, dt); dosFil = lisser(dosFil, nq.dosFil, 3, dt); qLueur = lisser(qLueur, nq.lueur, 3, dt);
      lisse.jaune = lisser(lisse.jaune, etatNom === 'alerte' ? 1 : 0, 5, dt);
      var ondeCible = options.onde && options.onde() && (etatNom === 'ecoute' || etatNom === 'reponse') ? 1 : 0;
      lisse.onde = reduit ? ondeCible : lisser(lisse.onde, ondeCible, ondeCible ? 5 : 2.2, dt);
      if (lisse.onde < 0.004) lisse.onde = 0;
      var fa = forceActivation();
      lisse.fond = reduit ? 1 - 0.3 * (fa > 0 ? 1 : 0) : lisser(lisse.fond, fa > 0 ? 0.7 : 1, 6, dt); // le reste s'assombrit à 70 %
      zoomFacteur = lisser(zoomFacteur, zoomCible, 8, dt);
      if (Math.abs(zoomFacteur - zoomCible) < 0.001) zoomFacteur = zoomCible;
      if (rotAnim) {
        var u = (temps - rotAnim.debut) / rotAnim.duree, k = douce(u);
        lacet = rotAnim.l0 + (rotAnim.l1 - rotAnim.l0) * k; tangage = rotAnim.t0r + (rotAnim.t1 - rotAnim.t0r) * k;
        if (u >= 1) rotAnim = null;
      } else if (!glisse) {
        // Inertie avec frottement doux, puis retour à la lente rotation
        lacet += vLacet * dt; tangage += vTangage * dt;
        var fr = Math.exp(-2.6 * dt); vLacet *= fr; vTangage *= fr;
        if (Math.abs(vLacet) < 0.001) vLacet = 0; if (Math.abs(vTangage) < 0.001) vTangage = 0;
        if (!reduit && choisiI < 0) lacet += 0.07 * lisse.vitesse * dt * (activ ? 0.3 : 1);
        if (choisiI < 0) tangage = lisser(tangage, borne(tangage, -0.9, 0.9), 2, dt);
      }
      if (!reduit) { parX = lisser(parX, parCibleX, 3, dt); parY = lisser(parY, parCibleY, 3, dt); }
      // Particules : dérive lente, ramenées doucement vers l'intérieur
      if (!reduit) for (var q = 0; q < nbPart; q++) {
        var o = q * 3, ph = partPh[q];
        partV[o] += Math.sin(temps * 0.3 + ph) * 0.004 * dt; partV[o + 1] += Math.cos(temps * 0.27 + ph * 1.7) * 0.004 * dt; partV[o + 2] += Math.sin(temps * 0.21 + ph * 2.3) * 0.004 * dt;
        var d2 = part[o] * part[o] + part[o + 1] * part[o + 1] + part[o + 2] * part[o + 2];
        if (d2 > 1.82) { partV[o] -= part[o] * 0.02 * dt; partV[o + 1] -= part[o + 1] * 0.02 * dt; partV[o + 2] -= part[o + 2] * 0.02 * dt; }
        part[o] += partV[o] * dt; part[o + 1] += partV[o + 1] * dt; part[o + 2] += partV[o + 2] * dt;
      }
    }

    /* ================= Lueurs (préparées une fois dans une image) ================= */
    function lueur(c2, x, y, r, stops) {
      var g = c2.createRadialGradient(x, y, 0, x, y, r);
      for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
      c2.fillStyle = g; c2.fillRect(x - r, y - r, r * 2, r * 2);
    }
    /* Les lueurs sont dessinées UNE fois sur un calque à part (un canvas juste derrière la sphère) ;
       à chaque image on ne fait que le déplacer, l'agrandir et régler son opacité (travail de la carte graphique).
       Le calque est refait seulement quand la taille change d'un palier (12 %) ou le halo d'un cran. */
    var calque = document.createElement('canvas');
    calque.setAttribute('aria-hidden', 'true');
    calque.className = 'calque-sphere'; // place et profondeur : css/v5-5.css
    if (canvas.parentNode) canvas.parentNode.insertBefore(calque, canvas);
    var lueurs = { cle: '', q: 1, demi: 1, tr: '', op: '' };
    var FORCE_LUEUR = 1 / 0.72; // le calque est un peu plus fort : son opacité normale est 0,72 (les effets montent à 1)
    function dessinerLueurs(E0, echelle, ch, boost) {
      var q = Math.pow(1.12, Math.round(Math.log(Math.max(8, E0)) / Math.log(1.12)));
      var cle = Math.round(q) + '|' + ch + '|' + Math.round(lisse.halo * 20) + '|' + dpr + '|' + S.lueur;
      if (cle !== lueurs.cle && (!transPos || !lueurs.cle)) {
        lueurs.cle = cle; lueurs.q = q;
        var demi = lueurs.demi = Math.ceil(q * 1.75) + 2;
        calque.width = calque.height = Math.ceil(demi * 2 * dpr);
        calque.style.width = calque.style.height = demi * 2 + 'px';
        var c = calque.getContext('2d');
        c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, demi * 2, demi * 2);
        c.globalCompositeOperation = 'lighter';
        var x = demi, y = demi, R = q, h = Math.round(lisse.halo * 20) / 20 / 0.32, F = FORCE_LUEUR * S.lueur;
        lueur(c, x, y, R * 1.75, [[0, rgba(ch, 0.12 * h * F)], [0.5, rgba(ch, 0.05 * h * F)], [1, rgba(ch, 0)]]);
        lueur(c, x, y, R * 1.02, [[0, rgba(C.profond, 0.22 * F)], [0.55, rgba(C.profond, 0.09 * F)], [1, rgba(C.profond, 0)]]);
        lueur(c, x, y, R * 0.42, [[0, rgba('205,240,255', 0.32 * F)], [0.3, rgba(C.bleu, 0.16 * F)], [1, rgba(C.bleu, 0)]]);
        lueur(c, x, y, R * 1.1, [[0, rgba(ch, 0)], [0.7, rgba(ch, 0)], [0.86, rgba(ch, 0.05 * F)], [0.91, rgba(ch, 0.085 * F)], [0.96, rgba(ch, 0.03 * F)], [1, rgba(ch, 0)]]);
        lueur(c, x - R * 0.38, y - R * 0.42, R * 0.62, [[0, rgba('210,240,255', 0.07 * F)], [1, rgba('210,240,255', 0)]]);
        lueurs.tr = '';
      }
      var e = echelle * E0 / lueurs.q, demi2 = lueurs.demi * e;
      var tr = 'translate(' + (cam.cx - demi2).toFixed(1) + 'px,' + (cam.cy - demi2).toFixed(1) + 'px) scale(' + e.toFixed(4) + ')';
      var op = (0.72 * Math.min(1, lisse.fond + 0.15) + 0.28 * Math.min(1, boost)).toFixed(2);
      if (tr !== lueurs.tr) { calque.style.transform = tr; lueurs.tr = tr; }
      if (op !== lueurs.op) { calque.style.opacity = op; lueurs.op = op; }
    }
    function cacherCalque(oui) { if (calque.hidden !== oui) calque.hidden = oui; }

    /* ================= Zone dessinée (on n'efface que ce qui a été dessiné) ================= */
    var bx0 = 0, by0 = 0, bx1 = 0, by1 = 0;
    function etendre(a, b, c, d) { if (a < bx0) bx0 = a; if (b < by0) by0 = b; if (c > bx1) bx1 = c; if (d > by1) by1 = d; }

    function tache(img, x, y, taille, alpha) {
      if (alpha <= 0.003) return;
      ctx.globalAlpha = alpha > 1 ? 1 : alpha;
      ctx.drawImage(img, x - taille, y - taille, taille * 2, taille * 2);
      etendre(x - taille, y - taille, x + taille, y + taille); // une lueur au bord de la petite sphère s'efface aussi
    }

    var ALPHAS = [0.16, 0.26, 0.4, 0.6, 0.85]; // le dos de la sphère reste vers 25 % de l'avant
    var nbDessinesCouches = [0, 0, 0, 0];

    /* ================= Le dessin d'une image ================= */
    function dessiner() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      // Effacer seulement la zone de l'image d'avant
      if (boitePrec) ctx.clearRect(boitePrec[0] - 2, boitePrec[1] - 2, boitePrec[2] - boitePrec[0] + 4, boitePrec[3] - boitePrec[1] + 4);
      else ctx.clearRect(0, 0, L, H);
      bx0 = L; by0 = H; bx1 = 0; by1 = 0;
      cacherCalque(!!canvas.hidden || !pos);
      if (!pos) { boitePrec = null; return; }
      calculerEnveloppes();
      var respiration = reduit ? 1 : 1 + 0.012 * Math.sin(temps * 1.3);
      var pulse = (etatNom === 'reponse' && !reduit ? 0.012 * Math.sin(temps * 6) : 0) + 0.045 * env.mot + 0.02 * env.impulsion;
      E = pos.R * zoomFacteur * lisse.taille * (respiration + pulse);
      cam.cx = pos.cx; cam.cy = pos.cy; cam.E = E;
      P3.rotation(mat, lacet + parX, tangage + parY);
      var petit = pos.R < 90;
      var ch = lisse.jaune > 0.5 ? C.jaune : C.bleu;
      var echPts = Math.max(0.7, Math.min(1.6, pos.R / 260));
      var fond = lisse.fond * (1 + env.eclair * 0.5);
      var fa = forceActivation(), ta = activ ? temps - activ.t0 : 0;

      // 0. Onde audio pleine largeur, DERRIÈRE la sphère
      if (lisse.onde > 0) dessinerOnde();

      // Mélange : normal pour les milliers de points et de filaments (bien moins coûteux sans carte graphique),
      // additif (« lighter ») seulement pour les lueurs des neurones, les impulsions et les effets.
      ctx.globalCompositeOperation = 'source-over';
      // 1. Lueurs (halo, lueur interne, noyau, bord clair, reflet) + éclat des effets : sur le calque à part
      dessinerLueurs(E / (respiration + pulse), respiration + pulse, ch, env.eclair + env.impulsion * 0.4 + env.mot * 0.35);

      // 2. Trame très fine, effacée vers le bord (aucun cercle net)
      if (!petit) dessinerTrame(fond);

      // 3. Points de structure, par seaux (couleur × profondeur), un tracé par seau
      dessinerPoints(echPts, petit, fond, fa, ta);

      // 4. Particules qui dérivent
      var nbP = Math.round(nbPart * partParticules);
      P3.projeterTableau(mat, part, nbP, cam, partProj);
      var tp = 1.8 * echPts;
      // Elles s'écartent parfois loin de la sphère : la zone à effacer les suit, sinon leur trace reste et dessine des traits
      for (var pz0 = 0; pz0 < nbP; pz0++) etendre(partProj[pz0 * 4] - tp, partProj[pz0 * 4 + 1] - tp, partProj[pz0 * 4] + tp, partProj[pz0 * 4 + 1] + tp);
      for (var niv = 0; niv < 3; niv++) {
        ctx.fillStyle = rgba(C.bleu, (0.16 + 0.2 * niv) * fond);
        ctx.beginPath();
        for (var p = 0; p < nbP; p++) {
          var scint = reduit ? 0.7 : 0.55 + 0.45 * Math.sin(temps * 1.7 + partPh[p]);
          var a = scint * (0.4 + 0.6 * (partProj[p * 4 + 2] + 1) / 2), k = a < 0.45 ? 0 : a < 0.75 ? 1 : 2;
          if (k === niv) ctx.rect(partProj[p * 4] - tp / 2, partProj[p * 4 + 1] - tp / 2, tp, tp);
        }
        ctx.fill();
      }

      // 5. Neurones, branches, filaments
      P3.projeterTableau(mat, bVec, nbB, cam, bProj);
      P3.projeterTableau(mat, nVec, nbN, cam, nProj);
      P3.projeterTableau(mat, fCtrl, nbF, cam, fCtrlProj);
      dessinerFilaments(fond);
      ctx.globalCompositeOperation = 'lighter';
      dessinerLiensChauds(fa, ta);
      dessinerImpulsions(fond, dtImage);
      dessinerNeurones(petit, echPts, fond, fa, ta);
      dessinerEffets(echPts);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // 6. Textes : branches devant, étiquettes orange, neurone survolé
      if (!petit) {
        nomsPoses.length = 0;
        ordreNoms.length = 0;
        for (var b = 0; b < nbB; b++) if (bProj[b * 4 + 2] > 0.15) ordreNoms.push(b);
        ordreNoms.sort(plusPresDabord);
        for (b = 0; b < ordreNoms.length; b++) {
          var ib = ordreNoms[b], z = bProj[ib * 4 + 2];
          texteBranche(bEtiq[ib], bProj[ib * 4], bProj[ib * 4 + 1] - 22, Math.min(1, (z - 0.15) * 4) * (0.55 + 0.45 * lisse.fond));
        }
        ctx.globalAlpha = 1;
      }
      if (activ && fa > 0 && !petit) placerEtiquettes(fa, ta); else etiq.length = 0;
      if (!petit || compactActif) {
        if (temps < trouvesFin && !petit) {
          var nbT = 0;
          for (var i = 0; i < nbN && nbT < 8; i++) if (trouves[nId[i]] && nProj[i * 4 + 2] > -0.2) { bulle(nTitre[i], nProj[i * 4], nProj[i * 4 + 1], true); nbT++; }
        }
        // V5 : le point choisi s'allume avec son nom
        if (choisiI >= 0 && nProj[choisiI * 4 + 2] > -0.3 && !petit) { tache(sprite(C.clair), nProj[choisiI * 4], nProj[choisiI * 4 + 1], 26, 0.9); ctx.globalAlpha = 1; bulle(nTitre[choisiI], nProj[choisiI * 4], nProj[choisiI * 4 + 1], false); }
        if (survolI >= 0 && survolI !== choisiI) bulle(nTitre[survolI], nProj[survolI * 4], nProj[survolI * 4 + 1], false);
        
      }
      etendre(pos.cx - E * 1.6, pos.cy - E * 1.6, pos.cx + E * 1.6, pos.cy + E * 1.6);
      boitePrec = [Math.max(0, bx0), Math.max(0, by0), Math.min(L, bx1), Math.min(H, by1)];
    }

    /* Points de structure : un passage pour ranger chaque point dans son seau, un tracé par seau */
    function dessinerPoints(echPts, petit, fond, fa, ta) {
      var nbC = nbB + 1, iOrange = nbC * 5, nbSeaux = iOrange + 1, i, s;
      for (s = 0; s <= nbSeaux; s++) comptes[s] = 0;
      // Vague orange : un front qui part du neurone le mieux classé et traverse la sphère
      var vague = activ && !reduit && ta < 0.8, cosHaut = 2, cosBas = 2, vx = 0, vy = 0, vz = 0;
      if (vague) {
        var front = ta / 0.8 * Math.PI, larg = 0.16;
        cosHaut = Math.cos(Math.max(0, front - larg)); cosBas = Math.cos(Math.min(Math.PI, front + larg));
        var lv = 1 / (Math.hypot(activ.sx, activ.sy, activ.sz) || 1); vx = activ.sx * lv; vy = activ.sy * lv; vz = activ.sz * lv;
      }
      var marge = 6, xMax = L + marge, yMax = H + marge, total = 0;
      for (var c = 0; c < 4; c++) {
        var debut = plages[c][0], n = plages[c][1];
        // Les calottes sont rangées branche par branche : on prend le début de CHACUNE
        var parBr = c === 3 ? Math.ceil(parCalotte * part4[3]) : 0;
        var fin = debut + (c === 3 ? n : Math.min(n, Math.ceil(n * part4[c])));
        nbDessinesCouches[c] = fin - debut;
        P3.projeterTableau(mat, pts, fin - debut, cam, proj, debut * 3, debut * 4);
        for (i = debut; i < fin; i++) {
          var o = i * 4, x = proj[o], y = proj[o + 1], z = proj[o + 2];
          if (c === 3 && (i - debut) % parCalotte >= parBr) { seau[i] = 65535; continue; }
          if (x < -marge || y < -marge || x > xMax || y > yMax) { seau[i] = 65535; continue; } // hors écran : rien
          if (vague) {
            var cosA = (pts[i * 3] * vx + pts[i * 3 + 1] * vy + pts[i * 3 + 2] * vz) * invLong[i];
            if (cosA <= cosHaut && cosA >= cosBas) { seau[i] = iOrange; comptes[iOrange + 1]++; total++; continue; }
          }
          var prof = (z + 1) * 0.5, l = lum[i];
          var k = (prof * 5 * (0.55 + 0.45 * l)) | 0; if (k > 4) k = 4; else if (k < 0) k = 0;
          s = coul[i] * 5 + k;
          seau[i] = s; comptes[s + 1]++; total++;
        }
      }
      pointsDessines = total;
      for (s = 1; s <= nbSeaux; s++) comptes[s] += comptes[s - 1];
      for (c = 0; c < 4; c++) {
        var d0 = plages[c][0], f0 = d0 + nbDessinesCouches[c];
        for (i = d0; i < f0; i++) { s = seau[i]; if (s !== 65535) ordre[comptes[s]++] = i; }
      }
      // comptes[s] pointe maintenant sur la FIN du seau s : on dessine seau par seau
      var debutSeau = 0, echelle = echPts * (petit ? 0.8 : 1) * S.points;
      for (s = 0; s < nbSeaux; s++) {
        var finSeau = comptes[s];
        if (finSeau > debutSeau) {
          if (s === iOrange) ctx.fillStyle = rgba(C.orange, 0.95);
          else {
            var ic = (s / 5) | 0, kk = s - ic * 5;
            ctx.fillStyle = rgba(ic === 0 ? C.bleu : bCouleur[ic - 1], ALPHAS[kk] * (ic ? 1.1 : 1) * fond * (1 + zoneBoost(ic - 1)));
          }
          ctx.beginPath();
          for (var q = debutSeau; q < finSeau; q++) {
            var j = ordre[q], oo = j * 4;
            var t = s === iOrange ? 2 : (0.7 + 1.25 * (proj[oo + 2] + 1) * 0.5 * lum[j]) * echelle;
            ctx.rect(proj[oo] - t * 0.5, proj[oo + 1] - t * 0.5, t, t);
          }
          ctx.fill();
        }
        debutSeau = finSeau;
      }
    }
    /* Une zone de branche qui s'allume (effet « zone ») : renvoie l'éclat en plus */
    function zoneBoost(b) {
      if (b < 0) return 0;
      var s = 0;
      for (var i = 0; i < EFF_MAX; i++) if (effType[i] === EFFET.zone && effCible[i] === b) { var u = (temps - effT0[i]) / EFFET_DUREE[EFFET.zone]; if (u < 1) s += Math.sin(Math.PI * u) * 1.4; }
      if (temps < allumesFin && allumes[bId[b]]) s += 0.6;
      return s;
    }

    /* Onde fine pleine largeur qui ondule (écoute, réponse), interrompue au niveau du disque */
    function dessinerOnde() {
      var y0 = pos.cy, amp = etatNom === 'reponse' ? 9 + 6 * env.mot : 3.5, R = E * 1.04;
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(C.bleu, 0.3 * lisse.onde);
      var zo = options.onde ? options.onde() : null; if (!zo) return; // { g, d } : la bande libre autour de la sphère
      ondeCote(zo.g, Math.max(zo.g, pos.cx - R), 1, y0, amp, R);
      ondeCote(zo.d, Math.min(zo.d, pos.cx + R), -1, y0, amp, R);
      etendre(zo.g, y0 - amp - 4, zo.d, y0 + amp + 4);
    }
    function ondeCote(debut, fin, sens, y0, amp, R) {
      ctx.beginPath();
      for (var x = debut; sens > 0 ? x <= fin : x >= fin; x += 8 * sens) {
        var bord = Math.min(1, Math.abs(x - debut) / 60);
        var pres = Math.abs(x - pos.cx) / R - 1;
        var en = Math.max(0, bord) * Math.max(0, Math.min(1, pres * 4));
        var y = reduit ? y0 : y0 + amp * en * lisse.onde * (Math.sin(x * 0.045 - temps * 7) * 0.6 + Math.sin(x * 0.013 + temps * 3.1) * 0.4);
        if (x === debut) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    function dessinerTrame(fond) {
      var nv = trameLignes * (trameSeg + 1), pasT = NIVEAUX[niveau].pasTrame;
      P3.projeterTableau(mat, trame, nv, cam, trameProj);
      ctx.lineWidth = 0.7;
      for (var passe = 0; passe < 2; passe++) {
        ctx.strokeStyle = rgba(C.bleu, (passe ? 0.05 : 0.022) * fond);
        ctx.beginPath();
        for (var l = 0; l < trameLignes; l++) {
          var base = l * (trameSeg + 1);
          for (var s = 0; s < trameSeg; s += pasT) {
            var a = (base + s) * 4, b = a + 4 * pasT, z = (trameProj[a + 2] + trameProj[b + 2]) / 2;
            if (z > -0.18 && z < 0.18) continue; // près du bord : rien (aucun cercle net)
            if ((z > 0) !== (passe === 1)) continue;
            ctx.moveTo(trameProj[a], trameProj[a + 1]); ctx.lineTo(trameProj[b], trameProj[b + 1]);
          }
        }
        ctx.stroke();
      }
    }

    /* Coordonnées écran d'une extrémité de filament (note ≥ 0, branche < 0) */
    function px(e) { return e >= 0 ? nProj[e * 4] : bProj[(-e - 1) * 4]; }
    function py(e) { return e >= 0 ? nProj[e * 4 + 1] : bProj[(-e - 1) * 4 + 1]; }
    function pz(e) { return e >= 0 ? nProj[e * 4 + 2] : bProj[(-e - 1) * 4 + 2]; }

    /* Filaments : rangés par groupe (liens, ou couleur de branche) × 4 profondeurs, un tracé par seau */
    function dessinerFilaments(fond) {
      var nbG = nbB + 1, nbSeaux = nbG * 4, s, f;
      if (comptes.length < nbSeaux + 2) comptes = new Uint32Array(nbSeaux + 64);
      for (s = 0; s <= nbSeaux; s++) comptes[s] = 0;
      var dos = dosFil;
      filamentsDessines = 0;
      for (f = 0; f < nbF; f++) {
        var z = Math.min(pz(fA[f]), pz(fB[f]));
        if (z < dos) { fSeau[f] = 65535; continue; }
        var k = ((z + 1) * 2) | 0; if (k > 3) k = 3; else if (k < 0) k = 0;
        s = fGroupe[f] * 4 + k; fSeau[f] = s; comptes[s + 1]++; filamentsDessines++;
      }
      for (s = 1; s <= nbSeaux; s++) comptes[s] += comptes[s - 1];
      for (f = 0; f < nbF; f++) if (fSeau[f] !== 65535) fOrdre[comptes[fSeau[f]]++] = f;
      var debutSeau = 0;
      for (s = 0; s < nbSeaux; s++) {
        var finSeau = comptes[s];
        if (finSeau > debutSeau) {
          var g = (s / 4) | 0, k2 = s - g * 4, pr = (k2 + 0.5) / 4;
          ctx.lineWidth = g === 0 ? 0.9 : 0.7;
          ctx.strokeStyle = g === 0 ? rgba(C.bleu, (0.1 + 0.32 * pr * pr) * fond * S.fils) : rgba(bCouleur[g - 1], (0.06 + 0.2 * pr * pr) * fond * S.fils * (1 + zoneBoost(g - 1) * 0.6));
          ctx.beginPath();
          for (var q = debutSeau; q < finSeau; q++) {
            var ff = fOrdre[q], a = fA[ff], b = fB[ff], o = ff * 4;
            ctx.moveTo(px(a), py(a)); ctx.quadraticCurveTo(fCtrlProj[o], fCtrlProj[o + 1], px(b), py(b));
          }
          ctx.stroke();
        }
        debutSeau = finSeau;
      }
    }
    /* Traits mis en valeur : liens du neurone choisi, aperçu au survol (bleu clair), chemin orange */
    function dessinerLiensChauds(fa, ta) {
      var k, f;
      if (choisiI >= 0) {
        ctx.lineWidth = 1.1; ctx.strokeStyle = rgba(C.orange, 0.7); ctx.beginPath();
        for (k = voisDebut[choisiI]; k < voisDebut[choisiI + 1]; k++) { f = voisListe[k]; courbe(f, 1); }
        ctx.stroke();
      }
      if (survolI >= 0 && survolI !== choisiI) {
        ctx.lineWidth = 1.2; ctx.strokeStyle = rgba(C.clair, 0.75); ctx.beginPath();
        for (k = voisDebut[survolI]; k < voisDebut[survolI + 1]; k++) { f = voisListe[k]; courbe(f, 1); }
        ctx.stroke();
      }
      // Recherche de la Mémoire et allumage : filaments touchés en orange
      var rech = temps < trouvesFin, allu = temps < allumesFin;
      if (rech || allu) {
        ctx.lineWidth = 0.9; ctx.strokeStyle = rgba(C.orange, 0.6); ctx.beginPath();
        for (f = 0; f < nbF; f++) {
          var a = fA[f], b = fB[f];
          var ida = a >= 0 ? nId[a] : null, idb = b >= 0 ? nId[b] : null;
          if ((rech && (trouves[ida] || trouves[idb])) || (allu && (allumes[ida] || allumes[idb] || (a >= 0 && nBr[a] >= 0 && allumes[bId[nBr[a]]])))) courbe(f, 1);
        }
        ctx.stroke();
      }
      // Le chemin d'activation : chaque lien se TRACE de la source vers la cible, dans l'ordre
      if (activ && fa > 0) {
        for (var i = 0; i < activ.liens.length; i++) {
          var l = activ.liens[i], u = reduit ? 1 : borne((ta - l.debut) / 0.28, 0, 1);
          if (u <= 0) continue;
          ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(C.orange, 0.95 * fa);
          ctx.beginPath(); courbeOrientee(l.a, l.b, l.ctrl, u); ctx.stroke();
          ctx.lineWidth = 4; ctx.strokeStyle = rgba(C.orange, 0.18 * fa); // lueur du fil
          ctx.beginPath(); courbeOrientee(l.a, l.b, l.ctrl, u); ctx.stroke();
        }
      }
    }
    function courbe(f, u) {
      var a = fA[f], b = fB[f], o = f * 4;
      ctx.moveTo(px(a), py(a)); ctx.quadraticCurveTo(fCtrlProj[o], fCtrlProj[o + 1], px(b), py(b));
    }
    /* Courbe de a vers b tracée jusqu'à u (0 à 1) : découpe de la courbe (de Casteljau) */
    function courbeOrientee(a, b, f, u) {
      var x0 = px(a), y0 = py(a), x2 = px(b), y2 = py(b), cx, cy;
      if (f >= 0) { cx = fCtrlProj[f * 4]; cy = fCtrlProj[f * 4 + 1]; }
      else { P3.projeter(mat, (nVec[a * 3] + nVec[b * 3]) * 0.15, (nVec[a * 3 + 1] + nVec[b * 3 + 1]) * 0.15, (nVec[a * 3 + 2] + nVec[b * 3 + 2]) * 0.15, cam, un); cx = un[0]; cy = un[1]; }
      var c1x = x0 + (cx - x0) * u, c1y = y0 + (cy - y0) * u;
      var w = 1 - u, ex = w * w * x0 + 2 * w * u * cx + u * u * x2, ey = w * w * y0 + 2 * w * u * cy + u * u * y2;
      ctx.moveTo(x0, y0); ctx.quadraticCurveTo(c1x, c1y, ex, ey);
    }

    /* Impulsions de lumière qui courent sur les filaments */
    var IMP_MAX = 16, impF = new Int32Array(IMP_MAX), impU = new Float32Array(IMP_MAX), impV = new Float32Array(IMP_MAX), nbImp = 0;
    function dessinerImpulsions(fond, dt) {
      if (reduit || !nbF) { nbImp = 0; return; }
      var voulu = Math.min(IMP_MAX, ETATS[etatNom].impulsions + (activ ? 3 : 0) + (etatNom === 'recherche' ? EFFORTS[effortNom].n : 0));
      while (nbImp < voulu) { impF[nbImp] = (Math.random() * nbF) | 0; impU[nbImp] = 0; impV[nbImp] = 0.25 + Math.random() * 0.35; nbImp++; }
      if (nbImp > voulu) nbImp = voulu;
      var sp = sprite('210,245,255', true);
      for (var i = 0; i < nbImp; i++) {
        impU[i] += impV[i] * dt * lisse.vitesse; // temps écoulé : même vitesse à 60 et à 240 Hz
        if (impU[i] >= 1 || impF[i] >= nbF) { impF[i] = (Math.random() * nbF) | 0; impU[i] = 0; continue; }
        var f = impF[i], u = impU[i], w = 1 - u, a = fA[f], b = fB[f], o = f * 4;
        var x = w * w * px(a) + 2 * w * u * fCtrlProj[o] + u * u * px(b), y = w * w * py(a) + 2 * w * u * fCtrlProj[o + 1] + u * u * py(b);
        var z = (pz(a) * w + pz(b) * u + 1) / 2;
        tache(sp, x, y, 4.5, (0.35 + 0.65 * z) * Math.sin(Math.PI * u) * fond);
      }
      ctx.globalAlpha = 1;
    }

    /* Neurones (triés par seaux de profondeur) et branches */
    var etatNeurone = new Float32Array(0); // intensité orange de chaque neurone pour cette image
    function dessinerNeurones(petit, echPts, fond, fa, ta) {
      if (etatNeurone.length < nbN) etatNeurone = new Float32Array(nbN + 32);
      for (var z0 = 0; z0 < nbN; z0++) etatNeurone[z0] = 0;
      if (activ && fa > 0) for (var a = 0; a < activ.neurones.length; a++) { var n = activ.neurones[a], u = reduit ? 1 : borne((ta - n.allume) / 0.2, 0, 1); if (u > etatNeurone[n.i]) etatNeurone[n.i] = u * fa; }
      if (nOrdre.length < nbN) nOrdre = new Uint16Array(nbN);
      P3.trierParSeaux(nProj, nbN, 16, nComptes, nOrdre);
      var spBlanc = sprite(C.blanc), spOrange = sprite(C.orange), cBlanc = sprite(C.blanc, true), cOrange = sprite(C.orange, true);
      var rech = temps < trouvesFin, allu = temps < allumesFin, m, i, o, x, y, z, rayon;
      var echN = zoomFacteur * Math.max(0.8, echPts);
      // Neurones du DOS (pâles) : petits carrés groupés en 2 tracés, sans image (ils sont rangés de l'arrière vers l'avant)
      for (var niv = 0; niv < 2; niv++) {
        ctx.fillStyle = rgba(C.blanc, (niv ? 0.36 : 0.2) * fond);
        ctx.beginPath();
        for (m = 0; m < nbN; m++) {
          i = nOrdre[m]; o = i * 4; z = nProj[o + 2];
          if (z > -0.25) break;
          if (((z + 1) < 0.5 ? 0 : 1) !== niv || special(i, rech, allu)) continue;
          rayon = (petit ? 1.5 : 2.3 + 0.6 * Math.sqrt(nDeg[i])) * nProj[o + 3] * echN * 1.1;
          ctx.rect(nProj[o] - rayon / 2, nProj[o + 1] - rayon / 2, rayon, rayon);
        }
        ctx.fill();
      }
      for (m = 0; m < nbN; m++) {
        i = nOrdre[m]; o = i * 4; x = nProj[o]; y = nProj[o + 1]; z = nProj[o + 2];
        if (x < -20 || y < -20 || x > L + 20 || y > H + 20) continue;
        var sp = special(i, rech, allu);
        if (z <= -0.25 && !sp) continue; // déjà dessiné (dos)
        var pr = (z + 1) / 2, or = etatNeurone[i];
        var orange = sp === 2;
        rayon = (petit ? 1.5 : 2.3 + 0.6 * Math.sqrt(nDeg[i])) * nProj[o + 3] * echN;
        if (i === choisiI || i === survolI) rayon *= 1.5;
        if (or > 0.05) rayon *= 1 + 0.6 * or;
        var f = or > 0.05 ? 1 : fond;
        if (qLueur > 0.35 || orange || pr > 0.75) tache(orange ? spOrange : spBlanc, x, y, rayon * (or > 0.05 ? 5 : 2.7), (0.3 + 0.45 * pr) * f * (orange ? 1 : qLueur));
        tache(orange ? cOrange : cBlanc, x, y, rayon * 1.6, (0.3 + 0.7 * pr * pr) * f);
      }
      for (var b = 0; b < nbB; b++) {
        var ob = b * 4, pb = (bProj[ob + 2] + 1) / 2;
        var rb = (petit ? 3 : 5.5) * bProj[ob + 3] * zoomFacteur * Math.max(0.85, echPts);
        var zb = zoneBoost(b), cb = zb > 0.3 ? C.orange : bCouleur[b];
        tache(sprite(cb), bProj[ob], bProj[ob + 1], rb * (5 + zb * 3), (0.25 + 0.55 * pb) * Math.min(1, fond + zb));
        tache(sprite(cb, true), bProj[ob], bProj[ob + 1], rb * 1.8, 0.35 + 0.65 * pb);
      }
      ctx.globalAlpha = 1;
    }
    /* Neurone à mettre en valeur : 2 = orange (chemin, trouvé, allumé) ; au repos, rien n'est orange, 1 = visé ou survolé, 0 = normal */
    function special(i, rech, allu) {
      if (etatNeurone[i] > 0.05 || (rech && trouves[nId[i]]) || (allu && (allumes[nId[i]] || (nBr[i] >= 0 && allumes[bId[nBr[i]]])))) return 2;
      return i === choisiI || i === survolI ? 1 : 0;
    }
    /* Effets dessinés : naissance (éclair + liens tracés un à un), dissolution, halo, zone */
    function dessinerEffets(echPts) {
      for (var k = 0; k < EFF_MAX; k++) {
        var ty = effType[k]; if (!ty) continue;
        var u = (temps - effT0[k]) / EFFET_DUREE[ty]; if (u >= 1) continue;
        var i = effCible[k];
        if (ty === EFFET.naissance && i >= 0 && i < nbN) {
          var x = nProj[i * 4], y = nProj[i * 4 + 1], e = Math.max(0, 1 - u * 2.2);
          tache(sprite(C.blanc, true), x, y, (6 + 26 * e) * echPts, 0.9 * e + 0.1);
          tache(sprite(C.bleu), x, y, 30 * echPts * (0.5 + e), 0.5 * (1 - u));
          // Les liens se tracent un à un
          ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(C.clair, 0.85 * (1 - Math.max(0, u - 0.8) * 5));
          var rang = 0;
          for (var j = voisDebut[i]; j < voisDebut[i + 1]; j++, rang++) {
            var f = voisListe[j], v = borne((temps - effT0[k] - 0.35 - rang * 0.12) / 0.3, 0, 1);
            if (v <= 0) continue;
            var autre = fA[f] === i ? fB[f] : fA[f];
            ctx.beginPath(); courbeOrientee(i, autre, f, v); ctx.stroke();
          }
          // Lien vers sa branche
          if (nBr[i] >= 0) { var vb = borne((temps - effT0[k] - 0.25) / 0.3, 0, 1); if (vb > 0) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (bProj[nBr[i] * 4] - x) * vb, y + (bProj[nBr[i] * 4 + 1] - y) * vb); ctx.stroke(); } }
        } else if (ty === EFFET.dissolution) {
          P3.projeter(mat, effPos[k * 3], effPos[k * 3 + 1], effPos[k * 3 + 2], cam, un);
          var r = (4 + 22 * u) * echPts, sb = sprite(C.blanc);
          tache(sb, un[0], un[1], r, 0.7 * (1 - u));
          for (var q = 0; q < 6; q++) { var an = q / 6 * TAU + k; tache(sb, un[0] + Math.cos(an) * r * 0.9, un[1] + Math.sin(an) * r * 0.9, 3 * echPts, 0.6 * (1 - u)); }
        } else if (ty === EFFET.halo && i >= 0 && i < nbN) {
          tache(sprite(C.clair), nProj[i * 4], nProj[i * 4 + 1], 22 * echPts, 0.8 * Math.sin(Math.PI * u));
        } else if (ty === EFFET.zone && i >= 0 && i < nbB) {
          tache(sprite(C.bleu), bProj[i * 4], bProj[i * 4 + 1], E * 0.55, 0.55 * Math.sin(Math.PI * u));
        }
      }
      ctx.globalAlpha = 1;
    }

    /* ================= Étiquettes orange (titres des 5 meilleurs neurones) ================= */
    var largeurs = {};
    function mesurer(t) { var w = largeurs[t]; if (w == null) { w = ctx.measureText(t).width; largeurs[t] = w; } return w; }
    var decoupes = {};
    function decouper(t, max) {
      var cle = max + '|' + t;
      if (decoupes[cle]) return decoupes[cle];
      var mots = String(t).split(/\s+/), lignes = [], ligne = '';
      for (var i = 0; i < mots.length; i++) {
        var essai = ligne ? ligne + ' ' + mots[i] : mots[i];
        if (mesurer(essai) > max && ligne) { lignes.push(ligne); ligne = mots[i]; } else ligne = essai;
      }
      if (ligne) lignes.push(ligne);
      return (decoupes[cle] = lignes.slice(0, 3));
    }
    /* Zones où les étiquettes peuvent aller (fournies par le noyau selon l'état ; sinon à gauche et à droite) */
    // Calculées une fois par position (pas de lecture de mise en page à chaque image)
    var zonesCache = { cle: '', liste: [] };
    function zones() {
      var R = pos.R * zoomFacteur, cle = Math.round(pos.cx) + '|' + Math.round(pos.cy) + '|' + Math.round(R) + '|' + modeActuel + '|' + compactActif + '|' + L + 'x' + H;
      if (cle === zonesCache.cle) return zonesCache.liste;
      var z = options.zonesLibres ? options.zonesLibres(pos, R) : null;
      if (!z || !z.length) {
        var h0 = Math.max(8, pos.cy - R), h1 = Math.min(H - 8, pos.cy + R);
        z = [{ x: 16, y: h0, w: pos.cx - R * 1.15 - 28, h: h1 - h0, cote: 'g' }, { x: pos.cx + R * 1.15 + 12, y: h0, w: L - (pos.cx + R * 1.15 + 12) - 16, h: h1 - h0, cote: 'd' }];
      }
      zonesCache = { cle: cle, liste: z.filter(function (x) { return x.w >= 140 && x.h >= 26; }) };
      return zonesCache.liste;
    }
    /* Image d'une étiquette orange (fond sombre, bord orange, texte sur 3 lignes au plus), préparée une fois */
    var imagesEtiq = {};
    /* Très grand écran : les noms grandissent comme les textes de la page */
    function echelle() { return options.echelle ? options.echelle() : 1; }
    function imageEtiquette(titre, max) {
      var ech = echelle(), cle = titre + '|' + Math.round(max) + '|' + dpr * ech, im = imagesEtiq[cle];
      if (im) return im;
      var c = document.createElement('canvas'), x = c.getContext('2d');
      x.font = '600 17px Rajdhani, sans-serif';
      var mots = String(titre).split(/\s+/), lignes = [], ligne = '';
      for (var i = 0; i < mots.length; i++) {
        var essai = ligne ? ligne + ' ' + mots[i] : mots[i];
        if (x.measureText(essai).width > max / ech && ligne) { lignes.push(ligne); ligne = mots[i]; } else ligne = essai;
      }
      if (ligne) lignes.push(ligne);
      lignes = lignes.slice(0, 3);
      var w = 0; for (var l = 0; l < lignes.length; l++) w = Math.max(w, x.measureText(lignes[l]).width);
      w = Math.ceil(w) + 20; var h = lignes.length * 18 + 8;
      c.width = Math.ceil(w * dpr * ech); c.height = Math.ceil(h * dpr * ech);
      x.setTransform(dpr * ech, 0, 0, dpr * ech, 0, 0);
      x.fillStyle = 'rgba(8,8,14,.9)'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(' + TEINTE.orange + ',.85)'; x.lineWidth = 1; x.strokeRect(0.5, 0.5, w - 1, h - 1);
      x.font = '600 17px Rajdhani, sans-serif'; x.fillStyle = '#FFE2CC'; x.textBaseline = 'middle';
      for (var k = 0; k < lignes.length; k++) x.fillText(lignes[k], 10, 13 + k * 18);
      im = imagesEtiq[cle] = { c: c, w: Math.ceil(w * ech), h: Math.ceil(h * ech) };
      return im;
    }
    /* Place les titres des meilleurs neurones dans les zones libres : jamais coupés, jamais superposés */
    var parZone = [[], [], [], []];
    function placerEtiquettes(fa, ta) {
      etiq.length = 0;
      if (transPos) return; // pendant que la sphère se déplace : pas d'étiquette (elles reviennent ensuite)
      var zs = zones();
      if (!zs.length) return;
      var z, t, k;
      for (z = 0; z < zs.length && z < parZone.length; z++) parZone[z].length = 0;
      for (t = 0; t < activ.top.length && t < (zs[0].max || 99); t++) {
        var n = activ.top[t], i = n.i;
        if (ta < n.allume) continue; // le titre apparaît quand son neurone s'allume
        var nx = nProj[i * 4], ny = nProj[i * 4 + 1];
        // La zone la plus proche du neurone (une zone déjà chargée compte un peu plus loin) ;
        // une fois choisie, l'étiquette garde sa zone tant que les zones ne changent pas (elle ne saute pas)
        var meilleure = activ.zonesEtiq[nId[i] + '|' + zonesCache.cle];
        if (meilleure == null || meilleure >= zs.length) {
          var dMin = Infinity;
          for (z = 0; z < zs.length && z < parZone.length; z++) {
            var zz = zs[z], cx = Math.max(zz.x, Math.min(nx, zz.x + zz.w)), cy = Math.max(zz.y, Math.min(ny, zz.y + zz.h));
            var d = Math.hypot(cx - nx, cy - ny) + parZone[z].length * 40;
            if (d < dMin) { dMin = d; meilleure = z; }
          }
          activ.zonesEtiq[nId[i] + '|' + zonesCache.cle] = meilleure;
        }
        var im = imageEtiquette(nTitre[i], Math.min(300, zs[meilleure].w - 22));
        parZone[meilleure].push({ id: nId[i], titre: nTitre[i], im: im, w: im.w, h: im.h, nx: nx, ny: ny, alpha: borne((ta - n.allume) / 0.3, 0, 1) * fa, desire: ny, x: 0, y: 0 });
      }
      // Dans chaque zone : on empile vers le bas, puis on remonte ce qui déborde ; ce qui ne tient pas n'est pas affiché
      for (z = 0; z < zs.length && z < parZone.length; z++) {
        var liste = parZone[z], zc = zs[z];
        if (!liste.length) continue;
        liste.sort(parHauteur);
        var y = zc.y;
        for (k = 0; k < liste.length; k++) { var e = liste[k]; e.y = Math.max(y, Math.min(e.desire - e.h / 2, zc.y + zc.h - e.h)); y = e.y + e.h + 6; }
        var bas = zc.y + zc.h;
        for (k = liste.length - 1; k >= 0; k--) { if (liste[k].y + liste[k].h > bas) liste[k].y = bas - liste[k].h; bas = liste[k].y - 6; }
        for (k = 0; k < liste.length; k++) {
          if (liste[k].y < zc.y - 0.5) continue;
          liste[k].x = zc.cote === 'd' || zc.x > pos.cx ? zc.x : zc.x + zc.w - liste[k].w;
          etiq.push(liste[k]);
        }
      }
      // Dessin : trait fin vers le neurone, puis l'image de l'étiquette
      ctx.lineWidth = 1; ctx.strokeStyle = rgba(C.orange, 0.7);
      for (var j = 0; j < etiq.length; j++) {
        var q = etiq[j], ax = q.x > q.nx ? q.x : q.x + q.w, ay = q.y + q.h / 2;
        ctx.globalAlpha = q.alpha;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(q.nx, q.ny); ctx.stroke();
        ctx.drawImage(q.im.c, q.x, q.y, q.w, q.h);
        etendre(Math.min(q.x, q.nx) - 2, Math.min(q.y, q.ny) - 2, Math.max(q.x + q.w, q.nx) + 2, Math.max(q.y + q.h, q.ny) + 2);
      }
      ctx.globalAlpha = 1;
    }
    function parHauteur(a, b) { return a.desire - b.desire; }

    /* Nom de branche : préparé une fois dans une petite image (texte espacé + fond), puis posé avec drawImage */
    // Les noms préparés avant l'arrivée de la police sont refaits
    function polices() { imagesTextes = {}; imagesEtiq = {}; dessinDemande = true; }
    var imagesTextes = {}, TAILLE_NOM = 18, ordreNoms = [];
    function plusPresDabord(a, b) { return bProj[b * 4 + 2] - bProj[a * 4 + 2]; }
    function imageTexte(t) {
      var ech = echelle(), cle = t + '|' + dpr * ech, im = imagesTextes[cle];
      if (im) return im;
      var c = document.createElement('canvas'), x = c.getContext('2d');
      var police = '600 ' + TAILLE_NOM + 'px Rajdhani, sans-serif', haut = TAILLE_NOM + 10;
      x.font = police;
      var w = Math.ceil(x.measureText(t).width) + 16;
      c.width = Math.ceil(w * dpr * ech); c.height = Math.ceil(haut * dpr * ech);
      x.setTransform(dpr * ech, 0, 0, dpr * ech, 0, 0);
      x.font = police; x.textBaseline = 'middle'; x.lineJoin = 'round';
      x.lineWidth = 5; x.strokeStyle = 'rgba(1,4,9,.92)'; x.strokeText(t, 8, haut / 2);
      x.fillStyle = '#EAF5FF'; x.fillText(t, 8, haut / 2);
      im = imagesTextes[cle] = { c: c, w: Math.ceil(w * ech), h: Math.ceil(haut * ech) };
      return im;
    }
    /* Noms des dossiers : seulement ceux qui sont devant, jamais deux l'un sur l'autre, toujours dans l'écran */
    var nomsPoses = [];
    function texteBranche(t, x, y, force) {
      var im = imageTexte(t), w = im.w, hh = im.h;
      var gx = Math.round(borne(x - w / 2, 4, L - w - 4)), gy = Math.round(borne(y - hh / 2, 4, H - hh - 4));
      for (var i = 0; i < nomsPoses.length; i++) { var p = nomsPoses[i]; if (gx < p[2] + 6 && gx + w > p[0] - 6 && gy < p[3] && gy + hh > p[1]) return; }
      nomsPoses.push([gx, gy, gx + w, gy + hh]);
      ctx.globalAlpha = force;
      ctx.drawImage(im.c, gx, gy, w, hh);
      etendre(gx, gy, gx + w, gy + hh);
    }
    /* Bulle de titre : passe à la ligne (3 lignes au plus), jamais coupée par le bord */
    function bulle(t, x, y, orangeT) {
      ctx.font = '600 17px Rajdhani, sans-serif';
      var lignes = decouper(t, 260).slice(0, 3), w = 0;
      for (var i = 0; i < lignes.length; i++) w = Math.max(w, mesurer(lignes[i]));
      w += 18; var h = lignes.length * 18 + 10;
      var bx = x + 14, by = y - h - 10;
      if (bx + w > L - 4) bx = x - 14 - w;
      bx = Math.max(4, Math.min(L - w - 4, bx)); by = Math.max(4, Math.min(H - h - 4, by));
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(2,10,22,.88)'; ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = orangeT ? rgba(C.orange, .9) : rgba(C.bleu, .9);
      ctx.fillRect(bx, by, 2, h);
      ctx.fillStyle = C.texte; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      for (var l = 0; l < lignes.length; l++) ctx.fillText(lignes[l], bx + 10, by + 14 + l * 18);
      etendre(bx, by, bx + w, by + h);
    }
    /* Pause quand l'onglet est caché */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(idAnim); actifBoucle = false; }
      else if (!actifBoucle) { actifBoucle = true; dernierDessin = 0; tAvant = 0; images = 0; boitePrec = null; idAnim = requestAnimationFrame(boucle); }
    });

    redimensionner();
    batir();
    idAnim = requestAnimationFrame(boucle);

    function qualite(nom) {
      var idx = { pleine: 0, normale: 1, legere: 2, minimale: 3 }[nom];
      qualiteChoisie = idx == null ? 'auto' : nom;
      if (idx == null) idx = 0;
      gouv.mauvais = 0; gouv.bons = 0; gouv.attente = 8;
      changerNiveau(idx);
      historiqueFps.length = 0;
    }

    return {
      compte: function () { return { branches: nbB, notes: nbN }; },
      donnees: donnees,
      voisins: voisins,
      etat: etat,
      effet: effet,
      /* La vraie force de la voix, de 0 à 1 : la sphère bat avec elle */
      voix: function (n) { forceVoix = forceVoix * 0.4 + Math.min(1.3, n) * 0.6; if (n === 0) forceVoix = 0; dessinDemande = true; },
      activation: activation,
      finReponse: finReponse,
      recherche: recherche,
      allumer: allumer,
      selectionner: selectionner,
      positionEcran: positionEcran,
      position: position,
      zoom: zoom,
      mode: mode,
      compact: compact,
      qualite: qualite,
      repeindre: function () { dessinDemande = true; },
      teintes: function (fn) { teinteFn = fn || null; appliquerTeintes(); },
      densite: function (nom) { qualite(nom === 'legere' ? 'legere' : 'auto'); },
      niveau: function () { return niveau; },
      fps: function () { return fpsMesure; },
      frequence: function () { return Math.round(frequence); },
      effort: effort,
      surNiveau: function (fn) { rappelNiveau = fn; },
      simuler: function (fn) { remplacementTest = fn || null; }, // tests seulement
      polices: polices,
      temps: function () { return { t: temps, lacet: lacet, impulsions: impU[0] }; },
      historiqueFps: function () { return historiqueFps.slice(); },
      redimensionner: redimensionner,
      rayon: function () { return pos ? pos.R : cadreCible().R; },
      /* Onde pleine largeur : intensité (0 = rien de dessiné) et hauteur à l'écran */
      onde: function () { var r = canvas.getBoundingClientRect(); return { intensite: lisse.onde, y: r.top + (pos ? pos.cy : 0) }; },
      /* Étiquettes orange affichées (coordonnées de l'écran) */
      etiquettes: function () { var r = canvas.getBoundingClientRect(); return etiq.map(function (e) { return { id: e.id, titre: e.titre, x: r.left + e.x, y: r.top + e.y, w: e.w, h: e.h }; }); },
      /* Mesures : temps de dessin (ms), images par seconde, niveau, nombre de points et de filaments */
      stats: function () {
        var n = Math.min(nbDessins, 120), s = 0, liste = [];
        for (var i = 0; i < n; i++) { var v = tempsDessins[(iDessin - 1 - i + tempsDessins.length) % tempsDessins.length]; s += v; liste.push(v); }
        liste.sort(function (a, b) { return a - b; });
        return { dessinMoyen: n ? s / n : 0, dessinMedian: n ? liste[n >> 1] : 0, dernier: dernierTempsDessin, fps: fpsMesure, frequence: Math.round(frequence), effort: effortNom, vitesse: lisse.vitesse, reduit: reduit, niveau: niveau, nomNiveau: NIVEAUX[niveau].nom, qualite: qualiteChoisie,
          points: N, pointsDessines: pointsDessines, filaments: nbF, filamentsDessines: filamentsDessines, neurones: nbN, dpr: dpr, compact: compactActif, actif: estActif() };
      },
      /* État interne exposé (tests) : effets en cours, compteurs, activation */
      etatInterne: function () {
        var eff = [];
        for (var i = 0; i < EFF_MAX; i++) if (effType[i]) eff.push({ type: NOMS_EFFETS[effType[i]], age: +(temps - effT0[i]).toFixed(3) });
        var fa = forceActivation();
        return { effets: eff, compteurs: JSON.parse(JSON.stringify(compteurs)), etat: etatNom, ecoute: temps < ecouteJusqua, halo: lisse.halo, taille: lisse.taille, fond: lisse.fond,
          activation: activ ? { neurones: activ.neurones.length, liens: activ.liens.length, orange: activ.neurones.filter(function (n) { return etatNeurone[n.i] > 0.05; }).length, force: fa, aucun: activ.aucun, vide: activ.vide, finie: activ.finT >= 0 } : null,
          etiquettes: etiq.length, survol: survolI >= 0 ? nId[survolI] : null, choisi: choisiId, rotation: { lacet: lacet, tangage: tangage, pivot: !!rotAnim }, parallaxe: { x: parX, y: parY }, compact: compactActif, transition: !!transPos };
      },
      surNeurone: function (fn) { rappelSurvol = fn; },
      surClic: function (fn) { rappelClic = fn; },
      surDoubleClic: function (fn) { rappelDouble = fn; },
      surEtiquette: function (fn) { rappelEtiquette = fn; }
    };
  }

  window.Sphere = { creer: creer, hachage: hachage, alea: alea, couleurBranche: couleurBranche, NIVEAUX: NIVEAUX };
})();
