/* =====================================================================
   LA COQUE · Atelier, Widgets : fabriquer un widget sans phrase et sans code
   ---------------------------------------------------------------------
   Le dessin, l'aperçu et la garde sont faits par J.atelierWidget (js/entretien.js) : ici, seulement les menus.
   Un widget montre une donnée d'une brique allumée, ou des valeurs saisies à la main.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var DEV = C.source('developpeur');
  var MAIN = '=';   // « des valeurs que je saisis », dans le menu des données
  var TAILLES = [['petit', 'Petit : un chiffre'], ['moyen', 'Moyen : un chiffre et un dessin'], ['grand', 'Grand : tout']];
  var ui = { b: null, demande: '' };
  function A() { return J.atelierWidget; }
  function blocNeuf() { return { type: '', titre: '', source: '' }; }
  function ouvrir(id) { ui.b = A().brouillon(id); if (!ui.b.blocs || !ui.b.blocs.length) ui.b.blocs = [blocNeuf()]; if (!ui.b.taille) ui.b.taille = 'moyen'; C.redessiner(); }

  C.page({ id: 'coque-widgets', vue: function () { return !!ui.b; }, titre: 'Widgets', aide: 'Fabriquer ce que tu vois sur l’accueil.', sources: [], facultatives: ['developpeur', 'briques'], dessiner: function (el) {
    if (!A()) { el.appendChild(h('p', { class: 'vide', text: 'L’éditeur de widgets n’est pas là.' })); return; }
    if (ui.b) { el.appendChild(editeur()); apercevoir(); return; }
    var l = A().liste(), seul = !(J.etatBriques && J.etatBriques().some(function (b) { return b.active; }));
    el.appendChild(h('div', { class: 'etroit' }, l.length ? C.brique(null, [C.lignes(l.map(function (f) {
      return C.ligne({ titre: f.nom, detail: f.question, cle: 'widget ' + f.nom, fin: [C.bouton('Voir', function () { J.naviguer('#a-' + f.id); }, { cls: 'petit discret', dit: 'Voir ' + f.nom }), C.bouton('Modifier', function () { ouvrir(f.id); }, { cls: 'petit', dit: 'Modifier ' + f.nom }),
        C.confirme('Supprimer', 'Oui, supprimer', function () { A().supprimer(f.id); J.dire('« ' + f.nom + ' » est supprimé. « annule » le remet.', 6000); C.redessiner(); }, { dit: 'Supprimer ' + f.nom })] });
    })), C.barre(C.bouton('Nouveau widget', function () { ouvrir(); }, { cls: 'plein', id: 'widget-neuf' }))])
      : h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun widget à toi' }), C.dit('Un widget montre une donnée sur l’accueil : un chiffre, une courbe, une liste. Tu choisis la donnée et le dessin.'), C.barre(C.bouton('Fabriquer un widget', function () { ouvrir(); }, { cls: 'plein', id: 'widget-neuf' }))),
      !seul ? null : h('div', { class: 'coque-note' }, C.discret('Plus tu allumes de briques, plus tu as de données à montrer. Tu peux déjà suivre des valeurs que tu saisis toi-même.'), C.barre(C.bouton('Allumer des briques', function () { J.naviguer('#a-atelier/catalogue'); }, { cls: 'petit' }))),
      parClaude()));
  } });

  function formesDe(b) {
    var toutes = A().formes, s = b.source && b.source !== MAIN && A().sources().find(function (x) { return x.id === b.source; });
    return toutes.filter(function (f) { return b.suivi ? ['chiffre', 'jauge', 'anneau', 'courbe', 'barres', 'calendrier'].indexOf(f.id) >= 0 : s && s.formes.indexOf(f.id) >= 0; }).map(function (f) { return [f.id, api.majuscule(f.nom)]; });
  }
  function changerSource(b, v) {
    b.suivi = v === MAIN; b.source = b.suivi ? '' : v; if (!b.suivi) { delete b.suivi; delete b.unite; delete b.max; }
    var f = formesDe(b); if (!f.some(function (x) { return x[0] === b.type; })) b.type = f.length ? f[0][0] : '';
    C.redessiner();
  }
  function editeur() {
    var w = ui.b, src = A().sources().map(function (s) { return [s.id, api.majuscule(s.nom)]; });
    return h('div', { class: 'coque-pile' }, C.barre(C.bouton('Tous les widgets', function () { ui.b = null; C.redessiner(); }, { cls: 'petit discret', id: 'widget-retour' })),
      h('div', { class: 'coque-colonnes avec-apercu' }, h('div', { class: 'pile' },
        C.brique(w.id ? 'Modifier ce widget' : 'Un nouveau widget', h('div', { class: 'formulaire' }, C.champ('Son nom', C.saisie(w, 'nom', { id: 'widget-nom', max: 40, quand: tard })), C.champ('Sa taille', C.liste(w, 'taille', TAILLES, { id: 'widget-taille' })),
          C.champ('La question à laquelle il répond', C.saisie(w, 'question', { id: 'widget-question', max: 80, place: 'Où j’en suis ?', quand: tard }), null, 'large'))),
        w.blocs.map(function (b, i) { return bloc(b, i, src); }),
        C.barre(w.blocs.length < 4 ? C.bouton('Ajouter une donnée', function () { w.blocs.push(blocNeuf()); C.redessiner(); }, { id: 'widget-bloc' }) : null)),
      h('div', { class: 'pile coque-colle' }, C.brique('Aperçu', [h('div', { class: 'coque-apercu-widget ' + w.taille, id: 'widget-apercu' }), C.discret('Avec tes vraies données. Vide s’il n’y en a pas encore.'),
        C.barre(C.bouton(w.id ? 'Garder' : 'Poser sur l’accueil', garder, { cls: 'plein', id: 'widget-garder' }), C.bouton('Annuler', function () { ui.b = null; C.redessiner(); }, { cls: 'discret' }))]))));
  }
  function bloc(b, i, src) {
    var o = { v: b.suivi ? MAIN : b.source || '' }, l = [[MAIN, 'Des valeurs que je saisis']].concat(src), f = formesDe(b);
    return C.brique(ui.b.blocs.length > 1 ? 'Donnée ' + (i + 1) : 'Ce qu’il montre', h('div', { class: 'formulaire' },
      C.champ('La donnée', C.liste(o, 'v', [['', 'Choisis']].concat(l), { id: 'bloc-source-' + i, quand: function (v) { changerSource(b, v); } }), b.suivi ? 'Tu écriras les valeurs en ouvrant le widget.' : null, 'large'),
      f.length ? C.champ('Le dessin', C.liste(b, 'type', f, { id: 'bloc-type-' + i })) : null, f.length ? C.champ('Son titre', C.saisie(b, 'titre', { id: 'bloc-titre-' + i, max: 60, quand: tard })) : null,
      b.suivi ? C.champ('L’unité', C.saisie(b, 'unite', { id: 'bloc-unite-' + i, max: 16, place: 'kg, €, pages…', quand: tard }), null, 'court') : null, b.suivi && /^(jauge|anneau)$/.test(b.type) ? C.champ('Le but à atteindre', C.saisie(b, 'max', { id: 'bloc-max-' + i, type: 'number', min: 0, quand: tard }), null, 'court') : null,
      ui.b.blocs.length > 1 ? h('div', { class: 'barre-actions large' }, C.bouton('Retirer cette donnée', function () { ui.b.blocs.splice(i, 1); C.redessiner(); }, { cls: 'petit discret', id: 'bloc-retirer-' + i })) : null));
  }
  function pret() { return ui.b.blocs.filter(function (b) { return b.type && (b.source || b.suivi); }); }
  var minuterie = 0;
  function tard() { clearTimeout(minuterie); minuterie = setTimeout(apercevoir, 200); }
  function apercevoir() {
    var el = document.getElementById('widget-apercu'); if (!el || !ui.b) return;
    el.textContent = '';
    if (!pret().length) { el.appendChild(h('p', { class: 'vide', text: 'Choisis une donnée : ton widget apparaît ici.' })); return; }
    try { A().apercu(el, Object.assign({}, ui.b, { nom: ui.b.nom || 'Mon widget', blocs: pret() }), ui.b.taille); } catch (e) { console.error(e); el.textContent = ''; el.appendChild(h('p', { class: 'vide', text: 'Aperçu impossible.' })); }
  }
  function garder() {
    var w = ui.b; w.nom = (w.nom || '').trim();
    if (!w.nom) { C.rater('Donne-lui un nom.'); return; } if (!pret().length) { C.rater('Choisis au moins une donnée.'); return; }
    try { A().garder(Object.assign({}, w, { question: w.question || 'Où j’en suis ?', blocs: pret() })); } catch (e) { console.error(e); C.rater('Ce widget n’a pas pu être gardé.'); return; }
    J.dire(w.id ? '« ' + w.nom + ' » est gardé.' : '« ' + w.nom + ' » est sur l’accueil.', 6000); ui.b = null; C.redessiner();
  }

  /* Ce que les menus ne savent pas faire : Claude peut l'écrire, seulement avec l'accord de Kayd */
  function parClaude() {
    var v = DEV.v, dev = !J.etatBriques || J.etatBriques().some(function (b) { return b.id === 'developpeur' && b.active; });
    var corps = !dev ? [C.dit('La brique « Développeur » peut faire écrire un widget sur mesure par Claude. Elle est éteinte.'), C.barre(C.bouton('Ouvrir le Catalogue', function () { J.naviguer('#a-atelier/catalogue'); }, { cls: 'petit', id: 'widget-dev' }))]
      : !v ? [C.discret(DEV.panne || 'Lecture en cours.')] : !v.claude ? [C.dit('Claude peut écrire un widget sur mesure, avec ton abonnement. Il n’est pas connecté.'), C.barre(C.bouton('Connecter Claude', function () { C.ouvrirConnexion('claude'); }, { cls: 'petit', id: 'widget-claude' }))]
        : [C.dit('Décris-le : Claude l’écrit, JARVIS l’essaie à part, et tu décides de le garder ou non.'), C.saisie(ui, 'demande', { id: 'widget-demande', lignes: 3, max: 1500, dit: 'Décris ton widget' }),
          C.barre(C.confirme('Demander à Claude de l’écrire', 'Oui, envoyer à Claude', function () {
            if (ui.demande.trim().length < 10) { C.rater('Décris ton widget en une phrase au moins.'); return; }
            C.agir('dev', 'developpeur_geste', { geste: { quoi: 'demander', texte: ui.demande.trim(), endroit: /* langue:non */'Widget'/* langue:oui */ } }, { relire: ['developpeur'], ok: 'C’est parti. Tu verras le résultat dans Développeur.' }).then(function (r) { if (r) { ui.demande = ''; C.redessiner(); } });
          }, { cle: 'dev', id: 'widget-demander' }), C.bouton('Voir son travail', function () { J.naviguer('#w-developpeur'); }, { cls: 'petit discret' })), C.discret('Ta phrase part chez Claude : n’y mets rien de privé.')];
    return C.brique('Il manque quelque chose ?', corps.map(function (x) { return x; }), { id: 'widget-manque' });
  }
  C.aide('atelier/widgets', 'Un widget montre une donnée sur l’accueil : un chiffre, une courbe, une liste.', '« Fabriquer un widget », puis choisis la donnée et le dessin : l’aperçu change tout de suite.', [], ['annule']);
})();
