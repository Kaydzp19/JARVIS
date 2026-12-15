/* =====================================================================
   JARVIS · Les initiatives (V4) : petites idées ajoutées sans être demandées
   ---------------------------------------------------------------------
   Chacune est décrite dans INITIATIVES.md (quoi, où, pourquoi, comment l'enlever)
   et peut être coupée dans Personnaliser, section « Initiatives ».
   Aucune n'ajoute de bloc permanent à l'accueil.
   Pour toutes les enlever : retirer la ligne <script src="js/initiatives.js"> de index.html.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };

  J.INITIATIVES = [
    { id: 'survol-zone', nom: 'Survol des cartes', aide: 'Survoler une carte allume sa zone de la sphère.' },
    { id: 'rappel-message', nom: 'Rappel du message', aide: 'Flèche haut dans le champ vide : ton dernier message.' },
    { id: 'reprendre', nom: 'Reprendre', aide: 'Au retour à l’accueil, « Reprendre » pendant 20 s.' }
  ];
  /* Une initiative est active sauf si on l'a coupée (d.initiatives[id] === false) */
  J.initiativeActive = function (id) { var x = api.d.initiatives; return !(x && x[id] === false); };
  J.changerInitiative = function (id, actif) {
    if (!api.d.initiatives || typeof api.d.initiatives !== 'object') api.d.initiatives = {};
    api.d.initiatives[id] = !!actif;
    api.journal('réglage', 'Initiative ' + (actif ? 'activée' : 'coupée'));
    if (!actif && id === 'reprendre') cacherReprendre();
    api.rafraichir();
  };

  /* ---------- 1. Survol des cartes : la zone de la sphère s'allume ----------
     Avec une souris seulement. Une carte sans zone (Météo, Système…) ne fait rien. */
  var derniere = null, quand = 0;
  function survol(e) {
    if (!J.initiativeActive('survol-zone') || J.modeActuel() !== 'accueil' || !J.activite) return;
    var c = e.target.closest && e.target.closest('.carte[data-widget]');
    if (!c || c.contains(e.relatedTarget)) return;
    var id = c.getAttribute('data-widget'), zone = J.zonesModules && J.zonesModules[id];
    if (!zone) return;
    var t = Date.now();
    if (id === derniere && t - quand < 1500) return; // pas de répétition en va-et-vient
    derniere = id; quand = t;
    J.activite.emettre('module', { id: id, zone: zone, survol: true });
  }

  /* ---------- 2. Flèche haut dans le champ vide : ton dernier message revient ---------- */
  function rappel(e) {
    if (e.key !== 'ArrowUp' || e.altKey || e.ctrlKey || e.metaKey || !J.initiativeActive('rappel-message')) return;
    var champ = e.currentTarget;
    if (champ.value || !$('assiste').hidden) return;
    var l = api.d.conversation || [];
    for (var i = l.length - 1; i >= 0; i--) {
      if (l[i].qui === 'toi' && l[i].texte) {
        e.preventDefault();
        champ.value = l[i].texte;
        champ.setSelectionRange(champ.value.length, champ.value.length);
        return;
      }
    }
  }

  /* ---------- 3. « Reprendre » : retourner d'un clic à la page qu'on vient de fermer ----------
     Un bouton dans l'en-tête, à la place du bouton « Accueil » (symétrie retour / reprendre),
     20 secondes, puis il s'en va. Il reste visible même si l'accueil revient sur la conversation. */
  var derniereVue = null, minuterie = 0;
  function nomDeVue(id) {
    var w = api.trouverWidget(id);
    if (w) return w.titre;
    var v = J.vues && J.vues[id];
    return v ? v.titre : null;
  }
  function cacherReprendre() { clearTimeout(minuterie); var b = $('reprendre'); if (b) b.hidden = true; }
  function montrerReprendre(cible) {
    var b = $('reprendre');
    if (!b) {
      b = h('button', { class: 'btn petit discret reprendre', type: 'button', id: 'reprendre', hidden: true,
        onclick: function () { var c = b.getAttribute('data-cible'); cacherReprendre(); J.naviguer(c); } });
      // Juste avant le bouton « Accueil » (invisible à l'accueil) : même place, sens inverse
      var acc = $('btn-accueil');
      acc.parentNode.insertBefore(b, acc);
    }
    b.setAttribute('data-cible', cible.hash);
    b.textContent = 'Reprendre : ' + cible.titre;
    b.hidden = false;
    clearTimeout(minuterie);
    minuterie = setTimeout(cacherReprendre, 20000);
  }
  function suivreVues(type, x) {
    if (type !== 'module' || x.survol) return;
    // Une page s'ouvre : on la retient (sauf l'accueil)
    var hash = location.hash;
    if (hash && hash !== '#accueil' && x.id) {
      var titre = nomDeVue(x.id);
      if (titre) derniereVue = { hash: hash, titre: titre };
      cacherReprendre();
    }
  }
  function changementDeMode(avant, nom) {
    if (nom !== 'accueil') { cacherReprendre(); return; }
    if ((avant === 'page' || avant === 'memoire') && derniereVue && J.initiativeActive('reprendre')) montrerReprendre(derniereVue);
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (window.matchMedia('(hover: hover)').matches) {
      ['col-gauche', 'col-droite'].forEach(function (id) { var c = $(id); if (c) c.addEventListener('pointerover', survol); });
    }
    $('chat-champ').addEventListener('keydown', rappel);
    if (J.activite) J.activite.sur(suivreVues);
    J.quandMode.push(changementDeMode);
    // Une question ou un clic sur une carte : le bouton « Reprendre » n'a plus de raison d'être
    if (J.activite) J.activite.sur(function (type) { if (type === 'question') cacherReprendre(); });
  });
})();
