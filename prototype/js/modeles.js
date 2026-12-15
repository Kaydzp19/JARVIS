/* =====================================================================
   JARVIS · Le registre des modèles de visuels
   ---------------------------------------------------------------------
   Un modèle = UN fichier js/modeles/<id>.js qui appelle :
     JARVIS.modele({
       id, titre, aide,                    // titre ≤ 3 mots, aide ≤ 8 mots
       interactions: ['rotation', 'zoom', 'detail', 'filtre', 'temps', 'assembler'],
       donneesDemo(),                      // données inventées pour la galerie
       mini(canvas, donnees, api),         // petit dessin (une fois) pour une carte
       scene(conteneur, donnees, api)      // la grande scène interactive
     });
   Les fichiers ne sont PAS chargés au démarrage : ils arrivent juste après
   (quand le navigateur est libre), ou tout de suite si on ouvre une scène.
   Les mini-visuels des cartes ont leur place réservée : ils se dessinent
   dès que leur modèle est là (aucun décalage de la page).

   api.mini(idModele, donnees, o) → un <canvas class="mini"> pour une carte.
     o : { cle (le même canvas est gardé d'une fois à l'autre), direct (données qui
           changent : redessiné 10 fois par seconde au plus, seulement s'il est visible),
           largeur, hauteur }
   Quelques minis simples n'ont pas besoin de fichier : 'points', 'agents', 'ecrans', 'lumiere'.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;

  // L'ordre de la galerie (et des numéros de docs/MODELES.md)
  var LISTE = ['anneau', 'cadran', 'filament', 'barres', 'radar', 'grappes', 'organigramme', 'assemblable',
    'ville', 'galaxie', 'silhouette', 'chaleur', 'frise', 'flux', 'nuit', 'repartition'];
  // Les titres, connus avant le chargement du fichier (pour répondre tout de suite « Modèle : Barres 3D »).
  // Un test vérifie qu'ils sont identiques à ceux des fichiers.
  var TITRES = { anneau: 'Anneau de jauges', cadran: 'Demi-cadran', filament: 'Courbe en filament', barres: 'Barres 3D',
    radar: 'Radar', grappes: 'Réseau en grappes', organigramme: 'Organigramme', assemblable: 'Schéma assemblable',
    ville: 'Ville de nuit', galaxie: 'Galaxie à orbites', silhouette: 'Tête filaire', chaleur: 'Calendrier de chaleur',
    frise: 'Frise d\u2019étapes', flux: 'Flux de rangement', nuit: 'Cycle de nuit', repartition: 'Répartition empilée' };
  J.modeles = {};
  J.titreModele = function (id) { return (J.modeles[id] && J.modeles[id].titre) || TITRES[id] || id; };
  var promesses = {}, attente = [];   // minis qui attendent leur modèle

  /* --- Enregistrement (appelé par chaque fichier de modèle) --- */
  J.modele = function (def) {
    J.modeles[def.id] = def;
    attente = attente.filter(function (x) { if (x.id !== def.id) return true; dessinerMini(x.canvas); return false; });
  };

  /* --- Chargement à la demande --- */
  function script(src) {
    if (promesses[src]) return promesses[src];
    promesses[src] = new Promise(function (ok, non) {
      var s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = function () { ok(); }; s.onerror = function () { non(new Error('Fichier introuvable : ' + src)); };
      document.head.appendChild(s);
    });
    return promesses[src];
  }
  J.chargerModele = function (id) {
    if (LISTE.indexOf(id) < 0) return Promise.reject(new Error('Modèle inconnu : ' + id));
    return script('js/modeles/commun.js').then(function () { return script('js/modeles/' + id + '.js'); }).then(function () { return J.modeles[id]; });
  };
  J.chargerTousLesModeles = function () { return Promise.all(LISTE.map(J.chargerModele)); };
  J.listeModeles = function () { return LISTE.slice(); };

  /* --- Minis simples (sans fichier) --- */
  var BLEU = '76,201,255', ORANGE = '255,138,61', TURQ = '63,214,198', GRIS = '134,163,191';
  function prepare(canvas) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), W = parseFloat(canvas.style.width), H = parseFloat(canvas.style.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    var ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    return { ctx: ctx, W: W, H: H };
  }
  var SIMPLES = {
    // Points sur une ligne : [{ couleur: 'bleu'|'orange'|'turq'|'gris', plein }] (À valider, Brief, Mails)
    points: function (canvas, d) {
      var n = prepare(canvas), ctx = n.ctx, l = d.points || [], pas = Math.min(30, (n.W - 16) / Math.max(1, l.length));
      var x0 = n.W - 8 - pas * (l.length - 1);
      ctx.strokeStyle = 'rgba(' + BLEU + ',.25)'; ctx.beginPath(); ctx.moveTo(x0 - 12, n.H / 2); ctx.lineTo(n.W - 2, n.H / 2); ctx.stroke();
      l.forEach(function (p, i) {
        var c = p.couleur === 'orange' ? ORANGE : p.couleur === 'turq' ? TURQ : p.couleur === 'gris' ? GRIS : BLEU, x = x0 + i * pas;
        ctx.fillStyle = 'rgba(' + c + ',.18)'; ctx.fillRect(x - 9, n.H / 2 - 9, 18, 18);
        ctx.fillStyle = 'rgba(' + c + ',' + (p.plein === false ? .35 : 1) + ')'; ctx.fillRect(x - 4, n.H / 2 - 4, 8, 8);
      });
    },
    // Agents : un point par agent, en 3 rangées ; orange = au travail, plein clair = en attente (Entreprise)
    agents: function (canvas, d) {
      var n = prepare(canvas), ctx = n.ctx, l = d.agents || [], par = Math.max(1, Math.ceil(l.length / 3)), pas = (n.W - 16) / Math.max(1, par - 1);
      l.forEach(function (e, i) {
        var x = 8 + (i % par) * pas, y = n.H / 2 - 16 + Math.floor(i / par) * 16, actif = e === 'travail' || e === 'attente';
        ctx.fillStyle = 'rgba(' + (e === 'travail' ? ORANGE : BLEU) + ',' + (e === 'attente' ? .8 : actif ? 1 : .45) + ')';
        ctx.beginPath(); ctx.arc(x, y, actif ? 4 : 2.6, 0, Math.PI * 2); ctx.fill();
      });
    },
    // Écrans : rectangles à l'échelle (Écrans)
    ecrans: function (canvas, d) {
      var n = prepare(canvas), ctx = n.ctx, l = (d.ecrans || []).slice(0, 3);
      var total = l.reduce(function (s, e) { return s + e.largeur; }, 0) || 1, ech = (n.W - 8 - 6 * (l.length - 1)) / total, x = 4;
      var hmax = Math.max.apply(null, l.map(function (e) { return e.hauteur * ech; }).concat([1]));
      var k = Math.min(1, (n.H - 10) / hmax);
      l.forEach(function (e, i) {
        var w = e.largeur * ech * k, hh = e.hauteur * ech * k, y = (n.H - hh) / 2;
        ctx.fillStyle = 'rgba(' + BLEU + ',' + (i === 0 ? .2 : .08) + ')'; ctx.fillRect(x, y, w, hh);
        ctx.strokeStyle = 'rgba(' + BLEU + ',' + (i === 0 ? .9 : .5) + ')'; ctx.strokeRect(x + .5, y + .5, w - 1, hh - 1);
        x += w + 6;
      });
    },
    // Un point de lumière (J'ai appris, Idée)
    lumiere: function (canvas, d) {
      var n = prepare(canvas), ctx = n.ctx, x = n.W - 20, y = n.H / 2, c = d.orange ? ORANGE : BLEU;
      var g = ctx.createRadialGradient(x, y, 0, x, y, 20);
      g.addColorStop(0, 'rgba(' + c + ',.55)'); g.addColorStop(1, 'rgba(' + c + ',0)');
      ctx.fillStyle = g; ctx.fillRect(x - 20, y - 20, 40, 40);
      ctx.fillStyle = 'rgba(' + c + ',1)'; ctx.fillRect(x - 3, y - 3, 6, 6);
    }
  };

  /* --- Mini-visuels des cartes --- */
  var gardes = {}, directs = [], io = null, visibles = new WeakSet();
  function dessinerMini(canvas) {
    var m = canvas._mini; if (!m) return;
    var donnees = typeof m.donnees === 'function' ? m.donnees() : m.donnees;
    try {
      if (SIMPLES[m.id]) SIMPLES[m.id](canvas, donnees);
      else if (J.modeles[m.id]) { prepare(canvas); J.modeles[m.id].mini(canvas, donnees, api); }
      else return false;
    } catch (e) { console.error(e); }
    m.dessine = true;
    return true;
  }
  api.mini = function (id, donnees, o) {
    o = o || {};
    var canvas = o.cle && gardes[o.cle];
    if (!canvas) {
      canvas = h('canvas', { class: 'mini', 'aria-hidden': 'true', 'data-modele': id });
      canvas.style.width = (o.largeur || 112) + 'px'; canvas.style.height = (o.hauteur || 56) + 'px';
      if (o.cle) gardes[o.cle] = canvas;
      if (o.direct) { directs.push(canvas); if (io) io.observe(canvas); surveillerDirects(); }
    }
    var ancien = canvas._mini && JSON.stringify(canvas._mini.cleDonnees);
    var cleDonnees = typeof donnees === 'function' ? null : donnees;
    canvas._mini = { id: id, donnees: donnees, cleDonnees: cleDonnees, direct: !!o.direct };
    // Redessiné seulement si les données ont changé (une carte « en direct » est refaite chaque seconde)
    if (!o.cle || o.direct || ancien !== JSON.stringify(cleDonnees) || !canvas._dejaDessine) {
      if (dessinerMini(canvas)) canvas._dejaDessine = true;
      // Le modèle n'est pas encore là : la place est gardée, il se dessinera à son arrivée.
      // Avant la fin du chargement, on ne le demande pas (il viendra juste après, sans retarder l'affichage).
      else { attente.push({ id: id, canvas: canvas }); if (document.readyState === 'complete') J.chargerModele(id).catch(function () {}); }
    }
    return canvas;
  };
  // Minis « en direct » : 10 images par seconde au plus, seulement visibles et sur l'accueil
  if (window.IntersectionObserver) io = new IntersectionObserver(function (l) { l.forEach(function (e) { if (e.isIntersecting) visibles.add(e.target); else visibles.delete(e.target); }); });
  // V4 bis : la minuterie ne tourne que s'il existe un mini « en direct » ; elle s'arrête seule sinon
  var minuterieDirects = null;
  function tourDirects() {
    directs = directs.filter(function (c) { return c.isConnected || gardes[(c._mini || {}).cle]; });
    if (!directs.length || (J.modeActuel && J.modeActuel() !== 'accueil')) { clearInterval(minuterieDirects); minuterieDirects = null; return; }
    if (document.hidden) return;
    directs.forEach(function (c) { if (c.isConnected && visibles.has(c) && +getComputedStyle(c.closest('.carte') || c).opacity > 0.05) dessinerMini(c); });
  }
  J.surveillerMinisDirects = function () { surveillerDirects(); };
  function surveillerDirects() { if (!minuterieDirects) minuterieDirects = setInterval(tourDirects, 100); }

  /* Après l'affichage, quand le navigateur est libre : SEULEMENT les modèles des minis affichés
     (cartes de l'accueil). Les autres fichiers ne sont demandés qu'à l'ouverture de leur scène
     (ou dans la galerie, qui montre les 14). */
  window.addEventListener('load', function () {
    var plusTard = window.requestIdleCallback || function (f) { setTimeout(f, 200); };
    plusTard(function () {
      var ids = attente.map(function (x) { return x.id; }).filter(function (id, i, t) { return t.indexOf(id) === i && LISTE.indexOf(id) >= 0; });
      Promise.all(ids.map(J.chargerModele)).catch(function (e) { console.error(e); });
    }, { timeout: 1500 });
  });

  /* --- Afficher une DESCRIPTION d'hologramme (format de docs/MODELES.md) ---
     { modele: 'barres', titre: 'Dépenses', donnees: { … }, options: { hauteur, lacet, tangage, echelle, auto } }
     Sans données : celles d'exemple du modèle. Renvoie une promesse (le modèle chargé). */
  J.afficherDescription = function (conteneur, desc) {
    desc = desc || {};
    if (LISTE.indexOf(desc.modele) < 0) return Promise.reject(new Error('Modèle inconnu : ' + desc.modele));
    var options = {};
    Object.keys(desc.options || {}).forEach(function (k) { options[k] = desc.options[k]; });
    if (desc.titre) options.titre = desc.titre;
    return J.chargerModele(desc.modele).then(function () {
      J.modeleCommun.optionsSuivantes = options;
      return J.sceneModele(conteneur, desc.modele, desc.donnees);
    });
  };

  /* --- Ouvrir une scène de modèle dans un conteneur (avec indicateur pendant le chargement) --- */
  J.sceneModele = function (conteneur, id, donnees) {
    var attenteEl = h('p', { class: 'texte-aide modele-charge', text: 'Chargement du modèle.' });
    var def = J.modeles[id];
    if (def && J.modeleCommun) { def.scene(conteneur, donnees || def.donneesDemo(), api); return Promise.resolve(def); }
    conteneur.appendChild(attenteEl);
    return J.chargerModele(id).then(function (d) {
      attenteEl.remove();
      if (conteneur.isConnected || !attenteEl.isConnected) d.scene(conteneur, donnees || d.donneesDemo(), api);
      return d;
    }, function () { attenteEl.textContent = 'Ce modèle ne se charge pas.'; });
  };

  /* --- Galerie des modèles (#modeles) --- */
  var NOMS_GESTES = { rotation: 'Tourner', zoom: 'Zoom', detail: 'Détail', filtre: 'Filtre', temps: 'Temps', assembler: 'Assembler' };
  J.modeleChoisi = J.modeleChoisi || 'anneau';
  J.vues.modeles = {
    titre: 'Galerie des modèles',
    rendre: function (el) {
      var zone = h('div', { class: 'galerie-scene' });
      var info = h('div', { class: 'galerie-info' });
      var grille = h('div', { class: 'galerie-grille', role: 'list' });
      function choisir(id, focus) {
        J.modeleChoisi = id;
        zone.textContent = ''; info.textContent = '';
        Array.prototype.forEach.call(grille.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-modele') === id)); });
        J.chargerModele(id).then(function (def) {
          var cadre = api.holo(def.titre, h('div', { class: 'galerie-cadre' }), { vue: 'Modèle : ' + def.titre });
          zone.appendChild(cadre);
          J.sceneModele(cadre.querySelector('.galerie-cadre'), id);
          info.appendChild(h('p', { class: 'phrase', style: 'margin:0 0 10px', text: def.aide }));
          info.appendChild(h('div', { class: 'gestes-modele' }, def.interactions.map(function (g) { return h('span', { class: 'puce-geste', text: NOMS_GESTES[g] || g }); })));
          info.appendChild(h('p', { class: 'texte-aide', text: 'Commande : hologramme : ' + (def.exemple || def.titre.toLowerCase()) }));
          if (focus) { var c = zone.querySelector('canvas'); if (c) c.focus({ preventScroll: true }); }
        });
      }
      LISTE.forEach(function (id, i) {
        var b = h('button', { class: 'galerie-tuile', type: 'button', role: 'listitem', 'data-modele': id, 'aria-pressed': 'false' });
        var titre = h('span', { class: 'gt-titre', text: String(i + 1) + '. ' });
        b.appendChild(api.mini(id, function () { var d = J.modeles[id]; return d ? d.donneesDemo() : {}; }, { cle: 'galerie-' + id, largeur: 150, hauteur: 64 }));
        b.appendChild(titre);
        J.chargerModele(id).then(function (def) { titre.textContent = (i + 1) + '. ' + def.titre; b.setAttribute('aria-label', def.titre + '. ' + def.aide); });
        b.addEventListener('click', function () {
          choisir(id, false);
          // On remonte voir la scène (la grille est en bas de la page)
          var pg = document.getElementById('page');
          if (pg) pg.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        });
        grille.appendChild(b);
      });
      api.page(el, {
        scene: zone,
        cote: [api.panneau('Ce modèle', null, info), api.panneau('Mêmes gestes partout', null,
          h('p', { class: 'texte-aide', style: 'margin:0', text: 'Glisser, molette, clic. Barre du bas : filtre, temps, assembler.' }))],
        bas: [api.panneau('Les ' + LISTE.length + ' modèles', null, grille)]
      });
      choisir(J.modeleChoisi);
    }
  };
})();
