/* =====================================================================
   LA COQUE · Suivis : colis, rappels, garanties. Le moteur garde la liste et prévient à l'échéance.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var D = C.source('suivis');
  var GENRES = [['colis', 'Un colis'], ['rappel', 'Un rappel'], ['garantie', 'Une garantie'], ['autre', 'Autre chose']];
  var TITRES = { colis: 'Colis', rappel: 'Rappels', garantie: 'Garanties', autre: 'Le reste' };
  var ui = { f: null, finis: false };
  function neuf(genre) { return { id: 0, genre: genre || 'rappel', titre: '', date: '', lien: '', note: '', fait: false }; }
  function ordre(cle, o, ok) { return C.agir(cle, 'suivis_ordre', { ordre: o }, { relire: ['suivis'], ok: ok }); }
  function jours(d) { return Math.round((api.versJour(d.slice(0, 10)) - api.versJour(api.auj())) / 86400000); }
  function leJour(d) { var j = d.slice(0, 10); return api.jourMoyen(j).toLowerCase() + (j.slice(0, 4) === api.auj().slice(0, 4) ? '' : ' ' + j.slice(0, 4)); }
  function dans(d) { var n = jours(d); return n < -1 ? 'En retard de ' + api.pluriel(-n, 'jour', 'jours') : n === -1 ? 'En retard d’un jour' : n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : 'Dans ' + api.pluriel(n, 'jour', 'jours'); }
  function tri(l) { return l.slice().sort(function (a, b) { return (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : (b.cree || 0) - (a.cree || 0); }); }
  function ouvrir(f) { ui.f = f; C.redessiner(); C.descendre('suivi-form'); setTimeout(function () { var e = document.getElementById('suivi-titre'); if (e) e.focus({ preventScroll: true }); }, 0); }

  function rang(x) {
    var tard = !x.fait && x.date && jours(x.date) < 0;
    return h('li', { 'data-ligne': 'suivi ' + x.id }, h('div', { class: 'ligne coque-ligne' + (tard ? ' attention' : '') + (x.fait ? ' faite' : '') },
      h('input', { type: 'checkbox', checked: !!x.fait, 'aria-label': 'Fini : ' + x.titre, disabled: C.occupe('fait ' + x.id), onchange: function () { ordre('fait ' + x.id, { type: 'fait', id: x.id, fait: !x.fait }, x.fait ? 'De retour dans la liste.' : 'Fini.'); } }),
      h('span', { class: 'l-texte' }, h('b', { text: x.titre }), x.date ? h('span', { text: x.fait ? leJour(x.date) : dans(x.date) + (jours(x.date) === 1 || jours(x.date) === 0 ? '' : ', ' + leJour(x.date)) }) : null, x.note ? h('span', { text: x.note }) : null),
      h('span', { class: 'coque-fin' }, x.lien ? C.bouton('Ouvrir le lien', function () { C.ouvrirSite(x.lien); }, { cls: 'petit', cle: 'site', dit: 'Ouvrir le lien de ' + x.titre }) : null,
        C.bouton('Modifier', function () { ouvrir(Object.assign(neuf(), x, { date: (x.date || '').slice(0, 10) })); }, { cls: 'petit discret', dit: 'Modifier ' + x.titre }), C.confirme('Supprimer', 'Oui, supprimer', function () { ordre('sup ' + x.id, { type: 'supprimer', id: x.id }, 'Supprimé.'); }, { cle: 'sup ' + x.id, dit: 'Supprimer ' + x.titre }))));
  }
  function form() {
    var f = ui.f;
    return C.brique(f.id ? 'Modifier' : 'À suivre', h('form', { class: 'formulaire', onsubmit: function (e) {
      e.preventDefault(); if (!f.titre.trim()) return;
      if (f.lien && !/^https?:\/\//i.test(f.lien.trim())) { C.rater('Le lien commence par https://'); return; }
      ordre('garder', { type: 'enregistrer', suivi: Object.assign({}, f, { titre: f.titre.trim(), date: f.date || null, lien: f.lien.trim(), note: f.note.trim() }) }, 'C’est noté.').then(function (r) { if (r) { ui.f = null; C.redessiner(); } });
    } }, C.champ('C’est', C.liste(f, 'genre', GENRES, { id: 'suivi-genre' })), C.champ('Quoi', C.saisie(f, 'titre', { id: 'suivi-titre', max: 120, requis: true })),
      C.champ(f.genre === 'colis' ? 'Arrive le' : f.genre === 'garantie' ? 'Finit le' : 'Pour le', C.saisie(f, 'date', { id: 'suivi-date', type: 'date' }), 'JARVIS te prévient ce jour-là.'), C.champ(f.genre === 'colis' ? 'Le lien de suivi' : 'Un lien', C.saisie(f, 'lien', { id: 'suivi-lien', type: 'text', mode: 'url', max: 1000, place: 'https://', brut: true })),
      C.champ('Une note', C.saisie(f, 'note', { id: 'suivi-note', lignes: 2, max: 600 }), null, 'large'),
      h('div', { class: 'barre-actions large' }, C.bouton('Garder', null, { cls: 'plein', envoi: true, cle: 'garder', id: 'suivi-garder' }), C.bouton('Annuler', function () { ui.f = null; C.redessiner(); }, { cls: 'discret' }))), { id: 'suivi-form' });
  }
  C.page({ id: 'coque-suivis', vue: function () { return !!ui.f; }, titre: 'Suivis', aide: 'Colis, rappels, garanties.', sources: ['suivis'], dessiner: function (el) {
    var l = D.v.liste, ouverts = tri(l.filter(function (x) { return !x.fait; })), finis = l.filter(function (x) { return x.fait; });
    var pile = h('div', { class: 'etroit' });
    if (!l.length && !ui.f) pile.appendChild(h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Rien à suivre' }), C.dit('Un colis qui arrive, une garantie qui finit, un papier à rendre : note-le, JARVIS te prévient le jour venu.'),
      h('div', { class: 'coque-puces' }, GENRES.map(function (g) { return h('button', { class: 'puce', type: 'button', 'data-genre': g[0], text: g[1], onclick: function () { ouvrir(neuf(g[0])); } }); }))));
    else if (!ui.f) pile.appendChild(C.barre(C.bouton('Ajouter', function () { ouvrir(neuf()); }, { cls: 'plein', id: 'suivi-neuf' })));
    if (ui.f) pile.appendChild(form());
    GENRES.forEach(function (g) { var x = ouverts.filter(function (y) { return y.genre === g[0]; }); if (x.length) pile.appendChild(C.brique(TITRES[g[0]], C.lignes(x.map(rang)))); });
    if (l.length && !ouverts.length) pile.appendChild(h('p', { class: 'vide', text: 'Tout est fini.' }));
    if (finis.length) pile.appendChild(C.brique(null, [C.barre(C.bouton(ui.finis ? 'Cacher ce qui est fini' : 'Voir ce qui est fini (' + finis.length + ')', function () { ui.finis = !ui.finis; C.redessiner(); }, { cls: 'petit discret', ouvert: ui.finis, id: 'suivi-finis' })), ui.finis ? C.lignes(tri(finis).reverse().map(rang)) : null]));
    el.appendChild(pile);
  } });

  J.ajouterSource('suivis.prochain', 'le prochain suivi', ['suivi', 'suivis', 'colis', 'garantie', 'garanties', 'echeance'], ['chiffre', 'liste'], function () {
    if (!D.lu && !D.enCours) D.lire(); var l = tri((D.v && D.v.liste || []).filter(function (x) { return !x.fait; })), x = l[0];
    return { valeur: x ? x.date ? dans(x.date) : 'À faire' : 'Rien', texte: x ? x.titre : 'Rien à suivre', attention: !!(x && x.date && jours(x.date) < 0), rien: !x, vide: 'Rien à suivre.',
      lignes: l.slice(0, 8).map(function (y) { return { texte: y.titre, detail: y.date ? dans(y.date) : TITRES[y.genre], attention: !!(y.date && jours(y.date) < 0), aller: '#a-suivis' }; }) };
  }, ['suivis']);
  C.fiche({ id: 'suivis', nom: 'Suivis', question: 'Qu’est-ce qui arrive ?', brique: 'suivis', widget: { chiffre: 'suivis.prochain', moyen: { type: 'liste', source: 'suivis.prochain', max: 3 }, grand: [{ type: 'liste', source: 'suivis.prochain' }] }, app: { onglets: [{ id: 'liste', nom: 'Suivis', module: 'coque-suivis' }] } });
  C.aide('suivis', 'La liste de ce qui a une date : colis, rappels, garanties.', '« Ajouter », puis une date : JARVIS t’envoie une notification ce jour-là.', ['Coche quand c’est fini. Tu peux toujours le remettre.', 'Un colis peut garder son lien de suivi : un clic l’ouvre.'], ['ouvre Suivis', 'fais le point']);
})();
