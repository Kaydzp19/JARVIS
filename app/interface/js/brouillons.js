/* =====================================================================
   JARVIS · Ce que Kayd est en train d'écrire ne se perd pas
   ---------------------------------------------------------------------
   Une page se refait souvent (une réponse arrive, un agent finit…). Les textes écrits et pas encore envoyés,
   le curseur et les volets ouverts sont repris dans la page neuve.
   Un clic sur un bouton du même cadre, Entrée ou un envoi : le texte est parti, on ne le remet pas.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, ecrits = new Map();
  function champ(e) { return e && e.matches && e.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=color]):not([type=range])') && e.closest('#page'); }
  function cadre(e) { return e.closest('form, .panneau, .brique, section') || document.getElementById('page'); }
  function titre(e) { var t = cadre(e).querySelector('h1, h2, h3, .etiquette'); return t ? t.textContent : ''; }
  function nom(e) { var l = e.closest('label'), s = l && l.querySelector('span'); return [e.id, e.getAttribute('aria-label'), e.placeholder, s && s.textContent, titre(e)].join('|'); }
  document.addEventListener('focusin', function (ev) { var e = ev.target; if (champ(e) && !ecrits.has(e)) e._neuf = e.value; });
  document.addEventListener('input', function (ev) { var e = ev.target; if (champ(e)) ecrits.set(e, e._neuf || ''); }, true);
  function parti(e) { var c = cadre(e); ecrits.forEach(function (v, x) { if (!x.isConnected || cadre(x) === c || c.contains(x)) { ecrits.delete(x); x._neuf = x.value; } }); }
  document.addEventListener('submit', function (ev) { parti(ev.target); }, true);
  document.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('#page button'); if (b) parti(b); }, true);
  document.addEventListener('keydown', function (ev) { if ((ev.key === 'Enter' && ev.target.tagName === 'INPUT' || ev.key === 'Escape') && champ(ev.target)) parti(ev.target); }, true);

  /* Avant de vider la page : retenir. La fonction rendue remet tout dans la page neuve. */
  J.retenirSaisies = function (page) {
    var l = [], a = document.activeElement, actif = null;
    Array.prototype.forEach.call(page.querySelectorAll('input, textarea'), function (e) {
      if (!champ(e)) return;
      var x = { nom: nom(e), texte: ecrits.has(e) ? e.value : null, neuf: ecrits.get(e) };
      if (e === a) { actif = x; try { x.d = e.selectionStart; x.f = e.selectionEnd; } catch (r) { /* nombre, date */ } }
      if (x.texte != null || e === a) l.push(x);
    });
    var volets = Array.prototype.filter.call(page.querySelectorAll('details[open]'), function (d) { return d.querySelector('summary'); }).map(function (d) { var s = d.querySelector('summary'); return s.getAttribute('aria-label') || s.textContent; });
    ecrits.forEach(function (v, e) { if (page.contains(e)) ecrits.delete(e); });
    return function () {
      if (volets.length) Array.prototype.forEach.call(page.querySelectorAll('details:not([open])'), function (d) { var s = d.querySelector('summary'); if (s && volets.indexOf(s.getAttribute('aria-label') || s.textContent) >= 0) d.open = true; });
      if (!l.length) return;
      var champs = Array.prototype.filter.call(page.querySelectorAll('input, textarea'), champ);
      l.forEach(function (x) {
        var e = champs.find(function (c) { return nom(c) === x.nom; }); if (!e) return;
        if (x.texte != null) {
          // La page a déjà gardé le texte, ou montre autre chose qu'avant : elle a raison
          if (e.value === x.neuf && e.value !== x.texte) { e._neuf = x.neuf; e.value = x.texte; ecrits.set(e, x.neuf); e.dispatchEvent(new Event('input', { bubbles: true })); }
          else if (e.value === x.texte) { e._neuf = x.neuf; ecrits.set(e, x.neuf); }
        }
        if (x === actif && (!document.activeElement || document.activeElement === document.body)) { e.focus({ preventScroll: true }); if (x.d != null) { try { e.setSelectionRange(x.d, x.f); } catch (r) { /* nombre, date */ } } }
      });
    };
  };
})();
