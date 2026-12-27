/* =====================================================================
   JARVIS · La mini-app (V5) : un widget agrandi
   ---------------------------------------------------------------------
   Adresse : #a-<fiche>/<onglet>. En haut : le nom, la question, les onglets, Fermer.
   Dessous : des briques (fiche) ou la page d'un module (widgets/*.js).
   La barre de conversation reste à la même place qu'à l'accueil. Échap ferme.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var courante = null, onglet = null, depart = null, dernierOnglet = {};

  function entete(o) {
    $('appli-nom').textContent = o.titre; $('appli-question').textContent = o.question || '';
    var t = $('appli-onglets'); t.textContent = '';
    (o.onglets || []).forEach(function (x) { t.appendChild(h('button', { type: 'button', role: 'tab', 'aria-selected': String(x.actif), class: x.actif ? 'actif' : '', 'data-onglet': x.id, text: x.nom, onclick: x.clic })); });
    t.hidden = !(o.onglets && o.onglets.length > 1);
    if (!o.app) { courante = null; onglet = null; guide(false); }
  }
  function rendre(el, id, nomOnglet, rafraichissement) {
    var f = J.fiche(id), l = J.ongletsDe(f), x = l.find(function (y) { return y.id === nomOnglet || (y.sous || []).some(function (z) { return z.id === nomOnglet; }); }) || l.find(function (y) { return y.id === dernierOnglet[id] && !nomOnglet; }) || l[0];
    if (!x) { // sa brique est éteinte : on dit où l'allumer
      courante = f; onglet = null; entete({ app: true, titre: f.nom, question: f.question }); el.setAttribute('data-app', id); el.removeAttribute('data-onglet');
      el.appendChild(h('div', { class: 'etroit' }, h('section', { class: 'brique' }, h('h2', { class: 'grand-titre', text: 'C’est éteint' }), h('p', { class: 'dit', text: J.eteint(f.nom).texte }), h('div', { class: 'barre-actions' }, h('button', { class: 'btn plein', type: 'button', text: 'Ouvrir le Catalogue', onclick: function () { J.naviguer('#a-atelier/catalogue'); } })))));
      guide(false); return;
    }
    courante = f; onglet = x; dernierOnglet[id] = x.id;
    entete({ app: true, titre: f.nom, question: f.question, onglets: l.map(function (y) { return { id: y.id, nom: y.nom, actif: y === x, clic: function () { J.naviguer(y.aller || '#a-' + id + '/' + y.id); } }; }) });
    el.setAttribute('data-app', id); el.setAttribute('data-onglet', x.id);
    if (x.sous) {
      var s = x.sous.find(function (z) { return z.id === nomOnglet; }) || x.sous.find(function (z) { return z.id === dernierOnglet[id + '/' + x.id]; }) || x.sous[0];
      dernierOnglet[id + '/' + x.id] = s.id;
      var tete = h('div', { class: 'sous-choix' }, api.choixVue(x.sous.map(function (z) { return [z.id, z.nom]; }), s.id, function (v) { J.naviguer('#a-' + id + '/' + v); }, x.nom)), zone = h('div', {});
      el.appendChild(tete); el.appendChild(zone); el = zone; x = s; onglet = s;
    }
    guide(guideOuvert === id + '/' + x.id);
    if (x.module) {
      var w = api.trouverWidget(x.module);
      if (w) { el.classList.add('module', 'm-' + x.module); w.page(el, api); } else el.appendChild(h('p', { class: 'vide', text: 'Cette page n’est pas là.' }));
    }
    if (x.briques) { var g = h('div', { class: 'briques' }); x.briques.forEach(function (b) { g.appendChild(J.rendreBrique(b, f)); }); el.appendChild(g); }
    if (J.entretien) J.entretien.marquerApp(el, f);
  }

  /* --- « ? » : à quoi sert cette page, par où commencer, quoi dire --- */
  var guideOuvert = '';
  function guide(montrer) {
    var g = $('appli-guide'), b = $('appli-aide'), a = courante && J.aidePour(courante, onglet && onglet.id);
    b.hidden = !a; if (!a || !montrer) { if (!g.hidden) { g.hidden = true; g.textContent = ''; } guideOuvert = ''; b.setAttribute('aria-expanded', 'false'); return; }
    var cle = courante.id + '/' + (onglet && onglet.id); if (guideOuvert === cle && !g.hidden) return;
    guideOuvert = cle; g.textContent = ''; g.hidden = false; b.setAttribute('aria-expanded', 'true');
    g.appendChild(h('div', { class: 'guide' }, h('p', { class: 'dit', text: a.quoi }), a.debut ? h('p', { class: 'dit' }, h('b', { text: 'Pour commencer : ' }), a.debut) : null,
      a.phrases && a.phrases.length ? h('div', { class: 'guide-phrases' }, h('span', { class: 'discret', text: 'Tu peux écrire :' }), a.phrases.map(function (p) { return h('button', { class: 'puce', type: 'button', text: p, onclick: function () { J.parler(p); } }); })) : null));
  }

  /* --- Ouverture : le rectangle du widget s'agrandit jusqu'à la mini-app (0,26 s) --- */
  function coupe(r) { var W = innerWidth, a = $('appli').getBoundingClientRect(); return 'inset(' + Math.max(0, r.top - a.top) + 'px ' + Math.max(0, a.right - r.right) + 'px ' + Math.max(0, a.bottom - r.bottom) + 'px ' + Math.max(0, r.left - a.left) + 'px round 18px)'; }
  function partirDe(el) { depart = el ? el.getBoundingClientRect() : null; }
  function changement(avant, nom) {
    var a = $('appli');
    if (nom === 'page' && avant !== 'page' && a.animate && !reduit) {
      var r = depart || { top: innerHeight * 0.3, bottom: innerHeight * 0.7, left: innerWidth * 0.35, right: innerWidth * 0.65 };
      a.animate([{ clipPath: coupe(r), opacity: 0.2 }, { opacity: 1, offset: 0.4 }, { clipPath: 'inset(0px 0px 0px 0px round 18px)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
    if (nom === 'accueil' && avant === 'page' && $('grille').animate && !reduit) $('grille').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    if (nom !== 'page') { courante = null; onglet = null; guide(false); }
    depart = null;
  }
  J.appli = {
    rendre: rendre, entete: entete, partirDe: partirDe,
    /* Échap ferme d'abord l'aide */
    fermerGuide: function () { if ($('appli-guide').hidden) return false; guide(false); return true; },
    /* Où est-on ? La barre de conversation s'en sert (« ajoute une tâche » vise la mini-app ouverte) */
    ici: function () { return courante ? { fiche: courante, onglet: onglet } : null; }
  };
  document.addEventListener('DOMContentLoaded', function () {
    J.quandMode.push(changement);
    $('appli-aide').addEventListener('click', function () { guide($('appli-guide').hidden); });
    $('appli-fermer').addEventListener('click', function () { J.retour(); });
  });
})();
