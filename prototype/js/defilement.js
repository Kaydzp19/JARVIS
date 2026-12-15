/* =====================================================================
   JARVIS · Le défilement de l'accueil
   ---------------------------------------------------------------------
   La sphère est FIXE : elle ne bouge jamais pendant le défilement.
   Les widgets montent et s'effacent peu à peu « en profondeur » :
     - PC : quand le centre d'une carte monte de 28 % de la hauteur au-dessus du centre
       de la plus haute carte (au repos, toutes les cartes du premier écran sont nettes) ;
     - téléphone : quand le haut d'une carte passe de (bas de la zone de la sphère + 18 vh)
       au bas de la zone de la sphère.
   Tout en bas, l'espace de conversation apparaît en projection ; le nom et la ligne
   d'état s'effacent pour lui laisser la place.
   Aucune boucle permanente : un défilement (ou un changement de taille) demande UNE image,
   qui lit la position ; les positions des cartes sont mesurées une fois (puis à chaque changement).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;
  var $ = function (id) { return document.getElementById(id); };
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pc = window.matchMedia('(min-width: 1100px)');

  var elements = [];        // { el, haut, h, t } : position de chaque carte dans le document
  var sale = true;          // vrai = il faut remesurer
  var dernierY = -1, dernierH = -1, zoneBas = 0, debutPc = 0, basEntete = 0;
  var c = 0;                // progression de la conversation (0 = cachée, 1 = visible)

  function borner(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  /* Mesure les positions (sans les transformations) et règle les espaces du haut et du bas */
  function mesurer() {
    var H = window.innerHeight;
    var cadre = J.cadreAccueil();
    var nom = $('nom-assistant'), etat = $('ligne-etat');
    // Bas de la « zone de la sphère » : la sphère, puis le nom et la ligne d'état
    zoneBas = cadre.cy + cadre.R + 14 + nom.offsetHeight + 6 + etat.offsetHeight;
    var racine = document.documentElement.style;
    // Téléphone : la première carte commence juste sous la zone de dissolution (rien d'effacé au départ)
    racine.setProperty('--flux-haut', Math.round(zoneBas + 0.18 * H + 4) + 'px');
    // Espace vide en bas : assez pour que tout puisse disparaître
    $('fin-page').style.height = Math.round(pc.matches ? 1.1 * H : 0.72 * H) + 'px';
    elements = [];
    var accueil = $('accueil');
    var liste = Array.prototype.slice.call(document.querySelectorAll('#accueil .carte'));
    if (!pc.matches) liste.push($('btn-personnaliser'));
    liste.forEach(function (el) {
      var haut = 0, n = el;
      while (n && n !== accueil && n !== document.body) { haut += n.offsetTop; n = n.offsetParent; }
      haut += accueil.offsetTop;
      elements.push({ el: el, haut: haut, h: el.offsetHeight, t: -1 });
    });
    // PC : le fondu commence juste au-dessus du centre de la plus haute carte
    debutPc = elements.length ? Infinity : 0.38 * H;
    elements.forEach(function (e) { debutPc = Math.min(debutPc, e.haut + e.h / 2 + 2); });
    // Bas des textes de l'en-tête (nom, date, heure) : une carte qui y arrive finit de s'effacer avant de passer dessous
    basEntete = 0;
    Array.prototype.forEach.call(document.querySelectorAll('#entete .e-titres, #entete .e-date, #entete .e-heure'), function (x) { basEntete = Math.max(basEntete, x.getBoundingClientRect().bottom); });
  }

  function appliquer(e, t) {
    if (reduit) t = Math.round(t * 3) / 3; // mouvement réduit : simple fondu par étapes
    if (Math.abs(t - e.t) < 0.002) return;
    e.t = t;
    var st = e.el.style;
    if (t > 0.05) e.el.classList.remove('entre'); // l'animation d'apparition ne doit pas cacher le fondu
    if (t <= 0) { st.opacity = ''; st.transform = ''; st.filter = ''; e.el.classList.remove('dissoute'); return; }
    // Qualité automatique : on retire d'abord le flou, puis l'échelle ; le fondu reste toujours
    var niveau = J.sphereVue ? J.sphereVue.niveau() : 0;
    var flou = !reduit && niveau === 0, echelle = !reduit && niveau < 2;
    st.opacity = (1 - t).toFixed(3);
    st.transform = reduit ? '' : 'perspective(900px) translateZ(' + (-240 * t).toFixed(1) + 'px)' + (echelle ? ' scale(' + (1 - 0.18 * t).toFixed(3) + ')' : '');
    st.filter = flou ? 'blur(' + (3 * t).toFixed(2) + 'px) brightness(' + (1 - 0.3 * t).toFixed(2) + ')' : '';
    e.el.classList.toggle('dissoute', t > 0.6); // au-delà de 0,6 : plus cliquable
  }

  var prevue = false;
  function demander() {
    if (prevue) return;
    prevue = true;
    requestAnimationFrame(function () { prevue = false; image(); });
  }
  function image() {
    if (J.modeActuel() !== 'accueil') { dernierY = -1; return; }
    var y = window.scrollY, H = window.innerHeight;
    if (sale || H !== dernierH) { mesurer(); sale = false; dernierY = -1; dernierH = H; }
    if (y === dernierY) return;
    dernierY = y;

    // 1. Les widgets s'effacent en profondeur
    var estPc = pc.matches;
    for (var i = 0; i < elements.length; i++) {
      var e = elements[i], haut = e.haut - y, t;
      // PC : fondu en profondeur ; et effacée tout à fait avant d'atteindre les textes de l'en-tête
      if (estPc) t = Math.max((debutPc - (haut + e.h / 2)) / (0.28 * H), (basEntete + 30 - haut) / 45);
      else t = (zoneBas + 0.18 * H - haut) / (0.18 * H);
      appliquer(e, borner(t));
    }

    // 2. La conversation apparaît sur les derniers 50 % de la hauteur de l'écran
    var max = Math.max(1, document.documentElement.scrollHeight - H);
    c = borner((y - (max - 0.5 * H)) / (0.5 * H));
    if (max < 0.5 * H) c = 0;
    var conv = $('conv'), barre = $('barre'), champActif = document.activeElement === $('chat-champ');
    if (c <= 0) {
      conv.classList.remove('visible', 'actif'); conv.style.opacity = '0'; conv.style.clipPath = ''; conv.inert = true;
      // Le champ (même élément dans tous les états) suit la conversation ; il reste utilisable s'il a le curseur
      barre.classList.toggle('visible', champActif); barre.style.opacity = champActif ? '1' : '0'; barre.inert = !champActif;
    } else {
      conv.classList.add('visible');
      var k = reduit ? (c >= 0.5 ? 1 : 0.4) : c;
      conv.style.opacity = Math.min(1, k * 1.5).toFixed(3);
      // « En projection » : une bande de lumière qui s'ouvre en hauteur
      conv.style.clipPath = reduit ? '' : 'inset(' + ((1 - k) * 50).toFixed(2) + '% 0 ' + ((1 - k) * 50).toFixed(2) + '% 0)';
      conv.style.filter = reduit || k >= 1 ? '' : 'brightness(' + (1 + (1 - k) * 0.9).toFixed(2) + ')';
      var actif = c >= 0.5;
      conv.classList.toggle('actif', actif); conv.inert = !actif;
      barre.classList.add('visible'); barre.style.opacity = champActif ? '1' : Math.min(1, k * 1.5).toFixed(3); barre.inert = !actif && !champActif;
    }
    // 3. Le nom et la ligne d'état s'effacent ; la petite flèche disparaît dès qu'on descend
    $('sous-sphere').style.opacity = (1 - c).toFixed(3);
    $('sous-sphere').style.visibility = c >= 0.98 ? 'hidden' : '';
    $('descendre').style.opacity = (1 - borner(y / (0.22 * H))).toFixed(3);
    $('descendre').style.visibility = y > 0.22 * H ? 'hidden' : '';
  }

  /* Descend en douceur tout en bas et met le curseur dans le champ tout de suite (avec la lettre tapée) :
     les lettres suivantes vont dans le champ pendant la descente. */
  function allerAuChat(lettre) {
    var barre = $('barre'), champ = $('chat-champ');
    barre.inert = false; barre.classList.add('visible'); barre.style.opacity = '1';
    champ.focus({ preventScroll: true });
    if (lettre) { champ.value += lettre; champ.dispatchEvent(new Event('input', { bubbles: true })); }
    var max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: max, behavior: reduit ? 'auto' : 'smooth' });
    var debut = performance.now();
    (function attendre() {
      if (c >= 0.99 || performance.now() - debut > 1600) {
        var conv = $('conv'); conv.inert = false; conv.classList.add('visible', 'actif');
        return;
      }
      requestAnimationFrame(attendre);
    })();
  }
  J.allerAuChat = allerAuChat;

  J.defilement = {
    recalculer: function () { sale = true; demander(); },
    conversation: function () { return c; },
    zoneBas: function () { return zoneBas; }
  };

  document.addEventListener('DOMContentLoaded', function () {
    $('descendre').addEventListener('click', allerAuChat);
    if (window.ResizeObserver) new ResizeObserver(function () { sale = true; demander(); }).observe($('flux'));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { sale = true; demander(); });
    window.addEventListener('scroll', demander, { passive: true });
    window.addEventListener('resize', function () { sale = true; demander(); });
    $('conv').inert = true; $('barre').inert = true;
    // Le champ prend ou perd le curseur : la barre reste visible tant qu'il l'a
    $('chat-champ').addEventListener('focus', function () { dernierY = -1; demander(); });
    $('chat-champ').addEventListener('blur', function () { dernierY = -1; demander(); });
    demander();
  });
})();
