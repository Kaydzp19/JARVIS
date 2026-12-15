/* =====================================================================
   WIDGET « Mémoire » : écrire et ranger tes notes
   Une note a un titre, une branche (un dossier) et un texte.
   Pour relier deux notes : écris le titre de l'autre entre [[ ]].
   ===================================================================== */
(function () {
  'use strict';

  JARVIS.widget({
    id: 'memoire',
    titre: 'Mémoire',
    aide: 'Tes notes, reliées entre elles.',

    info: function (api) { return api.pluriel(api.d.branches.length, 'branche', 'branches'); },

    carte: function (api) {
      var d = api.d;
      if (!d.notes.length) return { vide: { texte: 'Aucune note.', action: 'Écrire' } };
      var derniere = d.notes.slice().sort(function (a, b) { return b.modifie - a.modifie; })[0];
      return {
        valeur: d.notes.length, unite: d.notes.length > 1 ? 'notes' : 'note',
        ligne: api.pluriel(api.liens().length, 'lien', 'liens') + ' · ' + derniere.titre,
        visuel: api.mini('galaxie', { corps: d.branches.map(function (b, i) { return { nom: b.nom, valeur: d.notes.filter(function (n) { return n.branche === b.id; }).length, orbite: i % 3 }; }) }, { cle: 'carte-memoire' })
      };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, J = window.JARVIS;
      var edition = J.noteAEditer ? d.notes.find(function (n) { return n.id === J.noteAEditer; }) : null;

      /* --- Éditeur --- */
      var fTitre = h('input', { type: 'text', maxlength: '80', placeholder: 'Titre de la note', id: 'note-titre', value: edition ? edition.titre : '' });
      var fBranche = h('select', { id: 'note-branche' });
      var nomActuel = edition ? api.nomBranche(edition.branche) : 'Libre';
      var noms = d.branches.map(function (b) { return b.nom; });
      if (noms.indexOf('Libre') < 0) noms.push('Libre');
      noms.sort(function (a, b) { return a.localeCompare(b, 'fr'); }).forEach(function (n) { fBranche.appendChild(h('option', { value: n, text: n, selected: n === nomActuel })); });
      fBranche.appendChild(h('option', { value: '__nouvelle', text: 'Nouvelle branche…' }));
      var fNouvelle = h('input', { type: 'text', maxlength: '30', placeholder: 'Nom de la branche', id: 'note-nouvelle-branche' });
      var champNouvelle = api.champ('Nouvelle branche', fNouvelle); champNouvelle.hidden = true;
      fBranche.addEventListener('change', function () { champNouvelle.hidden = fBranche.value !== '__nouvelle'; if (!champNouvelle.hidden) fNouvelle.focus(); });
      var fTexte = h('textarea', { placeholder: 'Ton texte', id: 'note-texte', maxlength: '20000' });
      fTexte.value = edition ? edition.texte : '';
      var msg = h('div', { class: 'message-ok', 'aria-live': 'polite', text: J.messageNote || '' });
      J.messageNote = '';

      var formulaire = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var texte = fTexte.value.trim(), titre = fTitre.value.trim();
        if (!texte && !titre) { fTexte.focus(); return; }
        var branche = fBranche.value === '__nouvelle' ? (fNouvelle.value.trim() || 'Libre') : fBranche.value;
        if (edition) api.modifierNote(edition.id, { titre: titre, texte: texte, branche: branche });
        else api.creerNote({ titre: titre, texte: texte, branche: branche });
        J.noteAEditer = null;
        J.messageNote = edition ? 'Note mise à jour.' : 'Note enregistrée.';
        api.rafraichir();
      } },
        api.champ('Titre', fTitre, 'large'),
        api.champ('Branche', fBranche), champNouvelle,
        h('label', { class: 'champ large' }, h('span', { text: 'Texte' }), fTexte,
          h('span', { class: 'texte-aide', style: 'letter-spacing:0;text-transform:none;font-weight:500', text: 'Pour relier, écris le titre de l’autre note entre [[ ]]' })),
        h('button', { class: 'btn plein', type: 'submit', text: edition ? 'Mettre à jour' : 'Enregistrer' }),
        edition ? h('button', { class: 'btn discret', type: 'button', text: 'Nouvelle note', onclick: function () { J.noteAEditer = null; api.rafraichir(); } }) : null,
        edition ? api.boutonConfirme('Supprimer', 'Confirmer la suppression', function () { api.supprimerNote(edition.id); J.noteAEditer = null; api.rafraichir(); }) : null);
      var editeur = api.panneau(edition ? 'Modifier la note' : 'Nouvelle note', edition ? api.nomBranche(edition.branche) : null, formulaire, msg);

      /* --- Chiffres --- */
      var chiffres = api.chiffres([
        ['Notes', d.notes.length],
        ['Branches', d.branches.length],
        ['Liens', api.liens().length]
      ]);

      /* --- Notes groupées par branche --- */
      var liste = h('div', {});
      if (!d.notes.length) liste.appendChild(h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune note. Écris la première.' }));
      d.branches.slice().sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); }).forEach(function (b) {
        var ns = d.notes.filter(function (n) { return n.branche === b.id; }).sort(function (x, y) { return y.modifie - x.modifie; });
        if (!ns.length) return;
        liste.appendChild(h('div', { class: 'etiquette groupe-titre', text: b.nom + ' · ' + ns.length }));
        liste.appendChild(h('ul', { class: 'liste' }, ns.map(function (n) {
          return h('li', {},
            h('span', { class: 'lt', text: n.titre }),
            h('button', { class: 'btn petit discret', type: 'button', text: 'Modifier', onclick: function () { J.noteAEditer = n.id; api.rafraichir(); window.scrollTo(0, 0); var p = document.getElementById('page'); if (p) p.scrollTop = 0; } }));
        })));
      });

      api.page(el, {
        scene: editeur,
        cote: [
          api.panneau('Chiffres clés', null, chiffres),
          h('button', { class: 'btn', type: 'button', text: 'Ouvrir la mémoire', onclick: function () { api.memoire(); } }),
          api.panneau('Tes notes', api.pluriel(d.notes.length, 'note', 'notes'), liste)
        ]
      });
    }
  });
})();
