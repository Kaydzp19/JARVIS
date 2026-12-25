/* =====================================================================
   JARVIS · Aider à écrire
   ---------------------------------------------------------------------
   Champ vide (au clic) : 4 idées. Dès 2 lettres : 4 propositions tirées de js/commandes.js.
   Flèches pour choisir, Tab pour compléter, Entrée pour envoyer, Échap pour fermer.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, MAX = 4;
  var $ = function (id) { return document.getElementById(id); };
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var props = [], choix = -1;

  function aCompleter(t) { return /[:\s]$/.test(t); }
  /* Les idées d'un champ vide : selon l'endroit où l'on est */
  function idees() {
    var x = J.appli.ici(), f = x && x.fiche;
    if (f && f.projet) return [{ texte: 'ajoute une tâche ', aide: 'Dans ' + f.nom }, { texte: 'ajoute un suivi des dépenses', aide: 'Un nombre à suivre' }, { texte: 'ajoute une note : ', aide: 'Rangée avec ce projet' }];
    if (f && f.id === 'forme') return [{ texte: 'séance : ', aide: 'Par exemple : course 30 min' }];
    if (f && f.id === 'memoire') return [{ texte: 'note : ', aide: 'Une note vite écrite' }, { texte: 'cherche ', aide: 'Dans tes notes' }, { texte: 'mémoire galaxie', aide: 'Tes notes en 3D' }];
    if (f) return [{ texte: 'ajoute une tâche ', aide: 'Dans Journée' }, { texte: 'ajoute un suivi ', aide: 'Un bloc de plus dans ' + f.nom }];
    if (J.vue() !== 'accueil') return [];
    return [{ texte: 'ajoute une tâche ', aide: 'Par exemple : appeler à 18h' }].concat(J.commandes.filter(function (c) { return c.accueil; }));
  }
  function propositions(valeur) {
    var n = api.normal(valeur), res = [], vus = {};
    if (!n) return idees().slice(0, MAX);
    if (n.length < 2) return [];
    J.commandes.forEach(function (c) {
      [c].concat(c.suite ? c.suite() : []).forEach(function (x) { var t = api.normal(x.texte); if (t.indexOf(n) === 0 && t !== n && !vus[t]) { vus[t] = true; res.push(x); } });
    });
    return res.slice(0, MAX);
  }
  function rendreListe() {
    var ul = $('assiste'), champ = $('chat-champ');
    ul.textContent = '';
    ul.hidden = !props.length; champ.setAttribute('aria-expanded', String(!!props.length));
    if (choix >= 0) champ.setAttribute('aria-activedescendant', 'assiste-' + choix); else champ.removeAttribute('aria-activedescendant');
    props.forEach(function (x, i) {
      var li = h('li', { id: 'assiste-' + i, role: 'option', class: i === choix ? 'choisi' : null, 'aria-selected': String(i === choix) }, h('b', { text: x.texte.replace(/\s+$/, '') + (aCompleter(x.texte) ? ' …' : '') }), h('span', { text: x.aide }));
      li.addEventListener('mousedown', function (e) { e.preventDefault(); }); // le champ garde le curseur
      li.addEventListener('click', function () { choisir(x); });
      ul.appendChild(li);
    });
  }
  function maj() { props = J.entretien.enApercu() ? [] : propositions($('chat-champ').value); choix = -1; rendreListe(); }
  function fermer() { props = []; choix = -1; rendreListe(); }
  function choisir(x) {
    var champ = $('chat-champ');
    if (aCompleter(x.texte)) { champ.value = x.texte; champ.focus({ preventScroll: true }); champ.setSelectionRange(champ.value.length, champ.value.length); maj(); }
    else { champ.value = ''; fermer(); J.envoyer(x.texte); }
  }

  /* Retour immédiat : une petite onde au point appuyé */
  function ondeClic(e) {
    if (reduit || e.button) return;
    var b = e.target.closest && e.target.closest('.btn, .puce, .w');
    if (!b || b.disabled) return;
    var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, o = h('span', { class: 'onde-clic', style: 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px' });
    b.appendChild(o); setTimeout(function () { o.remove(); }, 500);
  }

  document.addEventListener('DOMContentLoaded', function () {
    window.addEventListener('hashchange', fermer); // une autre page : les propositions se referment
    var champ = $('chat-champ');
    champ.setAttribute('role', 'combobox'); champ.setAttribute('aria-autocomplete', 'list'); champ.setAttribute('aria-controls', 'assiste'); champ.setAttribute('aria-expanded', 'false');
    champ.addEventListener('input', maj);
    champ.addEventListener('focus', function () { if (!champ.value && !J.espace.ouverte()) maj(); });
    champ.addEventListener('blur', function () { setTimeout(fermer, 120); });
    champ.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !props.length) { champ.blur(); return; }
      if (!props.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!champ.value && e.key === 'ArrowUp' && choix < 0) return; e.preventDefault(); choix = e.key === 'ArrowDown' ? (choix + 1) % props.length : (choix <= 0 ? props.length - 1 : choix - 1); rendreListe(); }
      else if (e.key === 'Enter' && choix >= 0) { e.preventDefault(); choisir(props[choix]); }
      else if (e.key === 'Tab' && !e.shiftKey && (champ.value || choix >= 0)) { e.preventDefault(); choisir(props[choix >= 0 ? choix : 0]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermer(); }
    });
    $('chat').addEventListener('submit', fermer, true);
    document.addEventListener('pointerdown', ondeClic, { passive: true });
  });
  J.assistance = { propositions: propositions, fermer: fermer, astuceVue: function () {} };
})();
