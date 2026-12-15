/* =====================================================================
   JARVIS · Aider à écrire (V4, lot 3 « intuitif »)
   ---------------------------------------------------------------------
   Tout vient de la liste unique js/commandes.js :
     - 4 puces sous le champ (un clic = la commande, ou son début dans le champ) ;
     - saisie assistée : dès 2 lettres (« holo », « ouvre »…), 3 propositions au-dessus du champ ;
       flèches haut/bas pour choisir, Entrée pour valider, Tab pour compléter, Échap pour fermer ;
     - exemples dans le champ vide, qui changent toutes les 6 secondes ;
     - bouton « ? » en bas à droite : la feuille « Gestes et commandes » ;
     - astuce au premier lancement, sous la sphère ; elle disparaît après la première utilisation
       (mémorisé dans ce navigateur, clé « jarvis.astuce », hors de tes données).
   Plus : un retour visible en moins de 100 ms sur chaque bouton (état appuyé et petite onde).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var CLE_ASTUCE = 'jarvis.astuce';

  /* ---------------- 1. Les puces sous le champ ---------------- */
  function aCompleter(texte) { return /[:\s]$/.test(texte); }
  function rendrePuces() {
    var boite = $('puces');
    boite.textContent = '';
    J.commandes.filter(function (c) { return c.puce; }).slice(0, 4).forEach(function (c) {
      boite.appendChild(h('button', { class: 'puce', type: 'button', title: c.aide, 'data-sauf': c.sauf || null, text: c.texte.replace(/[\s:]+$/, ''), onclick: function () { choisir(c); } }));
    });
  }

  /* Les puces qui ne tiennent pas en entier sont cachées (jamais une puce coupée) */
  function ajusterPuces() {
    var boite = $('puces'), dispo = boite.clientWidth, total = 0;
    if (!dispo) return;
    Array.prototype.forEach.call(boite.children, function (c) { c.hidden = false; });
    Array.prototype.forEach.call(boite.children, function (c) {
      if (!c.offsetWidth) return; // cachée par ailleurs (ex. : dans la Mémoire)
      var w = c.offsetWidth + (total ? 8 : 0);
      if (total + w > dispo) c.hidden = true; else total += w;
    });
  }
  J.ajusterPuces = ajusterPuces;

  /* ---------------- 2. Saisie assistée ---------------- */
  var props = [], choix = -1;
  function maxLignes() { return J.modeActuel() === 'memoire' ? 2 : 3; } // Mémoire : 2 lignes, la liste ne touche pas la sphère
  function propositions(valeur) {
    var n = api.normal(valeur);
    if (n.length < 2) return [];
    var res = [], vus = {};
    J.commandes.forEach(function (c) {
      [c].concat(c.suite ? c.suite() : []).forEach(function (x) {
        var t = api.normal(x.texte);
        if (t.indexOf(n) === 0 && t !== n && !vus[t]) { vus[t] = true; res.push(x); }
      });
    });
    return res.slice(0, maxLignes());
  }
  function rendreListe() {
    var ul = $('assiste'), champ = $('chat-champ');
    ul.textContent = '';
    if (!props.length) { ul.hidden = true; champ.setAttribute('aria-expanded', 'false'); champ.removeAttribute('aria-activedescendant'); return; }
    props.forEach(function (x, i) {
      var li = h('li', { id: 'assiste-' + i, role: 'option', class: i === choix ? 'choisi' : null, 'aria-selected': String(i === choix) },
        h('span', { class: 'at', text: x.texte.replace(/\s+$/, '') }), h('span', { class: 'aa', text: x.aide }));
      li.addEventListener('mousedown', function (e) { e.preventDefault(); }); // le champ garde le curseur
      li.addEventListener('click', function () { choisir(x); });
      ul.appendChild(li);
    });
    ul.hidden = false;
    champ.setAttribute('aria-expanded', 'true');
    if (choix >= 0) champ.setAttribute('aria-activedescendant', 'assiste-' + choix); else champ.removeAttribute('aria-activedescendant');
  }
  function majListe() { props = propositions($('chat-champ').value); choix = -1; rendreListe(); }
  function fermerListe() { props = []; choix = -1; rendreListe(); }
  /* Choisir une commande : à compléter → dans le champ ; complète → envoyée tout de suite */
  function choisir(x) {
    var champ = $('chat-champ');
    vue();
    if (aCompleter(x.texte)) {
      champ.value = x.texte;
      if (J.modeActuel() === 'accueil' && J.allerAuChat) J.allerAuChat(''); else champ.focus({ preventScroll: true });
      champ.setSelectionRange(champ.value.length, champ.value.length);
      majListe();
    } else {
      champ.value = '';
      fermerListe();
      J.envoyer(x.texte);
    }
  }

  /* ---------------- 3. Exemples dans le champ vide (toutes les 6 s) ---------------- */
  var iExemple = 0;
  function changerExemple() {
    var champ = $('chat-champ'), nom = api.d.assistant || 'JARVIS';
    var liste = ['Écrire à ' + nom].concat(J.exemplesChamp().map(function (e) { return 'Essaie : ' + e; }));
    iExemple = (iExemple + 1) % liste.length;
    if (iExemple === 0 && liste.length > 1 && champ.placeholder === liste[0]) iExemple = 1;
    if (!champ.value) champ.placeholder = liste[iExemple];
  }

  /* ---------------- 4. Feuille « Gestes et commandes » ---------------- */
  function rendreFeuille() {
    var f = $('feuille-aide');
    f.textContent = '';
    f.appendChild(h('div', { class: 'p-tete' }, h('span', { class: 'etiquette', text: 'Gestes et commandes' })));
    f.appendChild(h('ul', { class: 'gestes' }, J.gestes.slice(0, 6).map(function (g) {
      return h('li', {}, h('span', { class: 'gk', text: g[0] }), h('span', { class: 'gv', text: g[1] }));
    })));
  }
  function basculerFeuille(ouvrir) {
    var f = $('feuille-aide'), b = $('btn-aide');
    if (ouvrir === undefined) ouvrir = f.hidden;
    f.hidden = !ouvrir;
    b.setAttribute('aria-expanded', String(ouvrir));
    if (ouvrir) { rendreFeuille(); if (f.animate && !reduit) f.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' }); }
  }

  /* ---------------- 5. Astuce du premier lancement ---------------- */
  function astuceVue() { try { return localStorage.getItem(CLE_ASTUCE) === 'vue'; } catch (e) { return false; } }
  function vue() {
    var a = $('astuce');
    if (a && !a.hidden) a.hidden = true;
    if (!astuceVue()) try { localStorage.setItem(CLE_ASTUCE, 'vue'); } catch (e) { /* stockage plein ou bloqué : tant pis */ }
  }

  /* ---------------- 6. Retour immédiat sur les boutons : petite onde au point appuyé ---------------- */
  function ondeClic(e) {
    if (reduit || e.button) return;
    var b = e.target.closest && e.target.closest('.btn, .puce, .carte, .onglet-conv, .btn-aide, #assiste li');
    if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    var o = document.createElement('span');
    o.className = 'onde-clic';
    o.style.width = o.style.height = d + 'px';
    o.style.left = (e.clientX - r.left - d / 2) + 'px'; o.style.top = (e.clientY - r.top - d / 2) + 'px';
    b.appendChild(o);
    setTimeout(function () { if (o.parentNode) o.parentNode.removeChild(o); }, 500);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var champ = $('chat-champ');
    rendrePuces();
    if (window.ResizeObserver) new ResizeObserver(ajusterPuces).observe($('puces'));
    if (J.quandMode) J.quandMode.push(function () { requestAnimationFrame(ajusterPuces); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajusterPuces);
    champ.setAttribute('role', 'combobox');
    champ.setAttribute('aria-autocomplete', 'list');
    champ.setAttribute('aria-controls', 'assiste');
    champ.setAttribute('aria-expanded', 'false');
    champ.addEventListener('input', majListe);
    champ.addEventListener('blur', function () { setTimeout(fermerListe, 120); });
    champ.addEventListener('keydown', function (e) {
      if (!props.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        choix = e.key === 'ArrowDown' ? (choix + 1) % props.length : (choix <= 0 ? props.length - 1 : choix - 1);
        rendreListe();
      } else if (e.key === 'Enter' && choix >= 0) { e.preventDefault(); choisir(props[choix]); }
      else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); choisir(props[choix >= 0 ? choix : 0]); }
      else if (e.key === 'Escape') { e.preventDefault(); fermerListe(); }
    });
    $('chat').addEventListener('submit', function () { fermerListe(); vue(); }, true);
    setInterval(changerExemple, 6000);
    // Aide « ? »
    $('btn-aide').addEventListener('click', function () { basculerFeuille(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('feuille-aide').hidden) { e.preventDefault(); basculerFeuille(false); } }, true);
    document.addEventListener('click', function (e) { if (!$('feuille-aide').hidden && !e.target.closest('#feuille-aide, #btn-aide')) basculerFeuille(false); });
    // Astuce : seulement tant que JARVIS n'a jamais été utilisé
    if (!astuceVue()) $('astuce').hidden = false;
    if (J.activite) J.activite.sur(function (type) { if (type === 'question') vue(); });
    document.addEventListener('pointerdown', ondeClic, { passive: true });
  });
  J.assistance = { propositions: propositions, fermer: fermerListe, feuille: basculerFeuille, astuceVue: vue };
})();
