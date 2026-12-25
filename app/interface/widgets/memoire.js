/* =====================================================================
   WIDGET « Mémoire » : lire et écrire tes notes
   Une note = un fichier .md dans ton coffre (ou dans le dossier de JARVIS).
   Son titre est le nom du fichier, sa branche est son premier dossier.
   Pour relier deux notes : écris le titre de l'autre entre [[ ]].
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  /* La note ouverte : { id, titre, texte, avant, brouillon } ; id null = nouvelle note */
  var ouverte = { id: null, titre: '', branche: 'Libre', texte: '', avant: null }, message = '', versions = null;

  /* Ouvre une note (ou une page blanche) depuis n'importe où */
  J.voirNote = function (id) {
    message = ''; versions = null;
    if (!id) { ouverte = { id: null, titre: '', branche: 'Libre', texte: '', avant: null }; J.api.ouvrir('memoire'); J.rafraichir(); return; }
    Pont.appeler('note_lire', { chemin: id }).then(function (x) {
      ouverte = { id: id, titre: id.split('/').pop().replace(/\.md$/i, ''), branche: id.indexOf('/') > 0 ? id.split('/')[0] : 'Libre', texte: x.texte, avant: x.avant, kayd: x.de_kayd, bloquee: x.ne_pas_toucher };
      J.api.ouvrir('memoire'); J.rafraichir();
    }, function (e) { J.dire(String(e), 9000); });
  };

  JARVIS.widget({
    id: 'memoire', titre: 'Mémoire', aide: 'Tes notes, reliées entre elles.',
    info: function (api) { return api.pluriel(api.d.branches.length, 'branche', 'branches'); },

    carte: function (api) {
      var d = api.d, m = J.memoire();
      if (!d.notes.length) return { vide: { texte: m.attendues ? 'Notes en attente d’iCloud.' : 'Aucune note.', action: 'Écrire' } };
      return {
        valeur: d.notes.length, unite: d.notes.length > 1 ? 'notes' : 'note', attention: m.conflits.length > 0,
        ligne: m.conflits.length ? api.pluriel(m.conflits.length, 'conflit à régler', 'conflits à régler') : m.sans_vecteur && J.ia && J.ia.vecteurs ? 'Lecture en cours' : api.pluriel(api.liens().length, 'lien', 'liens'),
        visuel: api.mini('barres', { serie: d.branches.slice(0, 8).map(function (b) { return d.notes.filter(function (n) { return n.branche === b.id; }).length; }) }, { cle: 'carte-memoire' })
      };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, m = J.memoire(), o = ouverte;

      /* --- Éditeur : ce que tu tapes est gardé même si la page se redessine --- */
      var fTitre = h('input', { type: 'text', maxlength: '80', placeholder: 'Titre de la note', id: 'note-titre', value: o.titre, disabled: !!o.id });
      var noms = d.branches.map(function (b) { return b.nom; });
      if (noms.indexOf('Libre') < 0) noms.push('Libre');
      if (noms.indexOf(o.branche) < 0) noms.push(o.branche);
      var fBranche = h('input', { type: 'text', maxlength: '40', id: 'note-branche', list: 'note-branches', value: o.branche, disabled: !!o.id });
      var fTexte = h('textarea', { placeholder: 'Ton texte', id: 'note-texte' });
      fTexte.value = o.texte;
      fTitre.addEventListener('input', function () { o.titre = fTitre.value; });
      fBranche.addEventListener('input', function () { o.branche = fBranche.value; });
      fTexte.addEventListener('input', function () { o.texte = fTexte.value; });

      var formulaire = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        if (!o.texte.trim() && !o.titre.trim()) { fTexte.focus(); return; }
        api.enregistrerNote({ id: o.id, titre: o.titre.trim(), texte: o.texte, branche: o.branche.trim() || 'Libre', avant: o.avant }).then(function (r) {
          if (r.etat !== 'fait') { message = r.message; J.rafraichir(); return; }
          J.voirNote(r.chemin); message = r.message;
        }, function (x) { message = String(x); J.rafraichir(); });
      } },
        api.champ('Titre', fTitre, 'large'), api.champ('Branche', fBranche),
        h('datalist', { id: 'note-branches' }, noms.sort(function (a, b) { return a.localeCompare(b, 'fr'); }).map(function (n) { return h('option', { value: n }); })),
        h('label', { class: 'champ large' }, h('span', { text: 'Texte' }), fTexte,
          h('span', { class: 'texte-aide', style: 'letter-spacing:0;text-transform:none;font-weight:500', text: 'Pour relier, écris le titre de l’autre note entre [[ ]]' })),
        h('button', { class: 'btn plein', type: 'submit', text: o.id ? 'Mettre à jour' : 'Enregistrer' }),
        o.id ? h('button', { class: 'btn discret', type: 'button', text: 'Nouvelle note', onclick: function () { J.voirNote(null); } }) : null,
        o.id ? h('button', { class: 'btn discret', type: 'button', text: 'Versions', onclick: function () { Pont.appeler('note_versions', { chemin: o.id }).then(function (l) { versions = versions ? null : l; J.rafraichir(); }); } }) : null,
        o.id ? api.boutonConfirme('Corbeille', 'Confirmer', function () { api.jeterNote(o.id).then(function () { J.voirNote(null); }); }) : null);
      var editeur = api.panneau(o.id ? o.titre : 'Nouvelle note', o.id ? (o.bloquee ? 'ne pas toucher' : o.kayd ? 'écrite par toi' : 'écrite par JARVIS') : null, formulaire,
        h('div', { class: 'message-ok', 'aria-live': 'polite', text: message }),
        versions ? h('div', {}, h('div', { class: 'etiquette groupe-titre', text: 'Versions gardées' }), versions.length ? h('ul', { class: 'liste' }, versions.map(function (v) {
          return h('li', {}, h('span', { class: 'lt', text: api.jourMoyen(api.jourDe(v.numero)) + ', ' + api.heure(v.numero) }),
            h('button', { class: 'btn petit discret', type: 'button', text: 'Voir', onclick: function () { Pont.appeler('note_version', { chemin: o.id, numero: v.numero }).then(function (t) { api.d; message = ''; montrerVersion(t); }); } }),
            h('button', { class: 'btn petit', type: 'button', text: 'Remettre', onclick: function () { Pont.appeler('note_revenir', { chemin: o.id, numero: v.numero }).then(function (r) { J.voirNote(o.id); J.dire(r.message); }, function (x) { J.dire(String(x)); }); } }));
        })) : h('p', { class: 'texte-aide', text: 'Aucune : cette note n’a pas été changée depuis JARVIS.' }), h('div', { class: 'note-texte', id: 'note-version' })) : null);
      function montrerVersion(t) { var x = document.getElementById('note-version'); if (x) x.textContent = t; }

      /* --- Notes groupées par branche --- */
      var liste = h('div', {});
      if (!d.notes.length) liste.appendChild(h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucune note. Écris la première.' }));
      d.branches.slice().sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); }).forEach(function (b) {
        var ns = d.notes.filter(function (n) { return n.branche === b.id; }).sort(function (x, y) { return y.modifie - x.modifie; });
        liste.appendChild(h('div', { class: 'etiquette groupe-titre', text: b.nom + ' · ' + ns.length }));
        liste.appendChild(h('ul', { class: 'liste' }, ns.slice(0, 40).map(function (n) {
          return h('li', {}, h('span', { class: 'lt', text: n.titre }), h('button', { class: 'btn petit discret', type: 'button', text: 'Ouvrir', onclick: function () { J.voirNote(n.id); } }));
        })));
        if (ns.length > 40) liste.appendChild(h('p', { class: 'texte-aide', text: 'Et ' + (ns.length - 40) + ' autres : cherche-les dans la Mémoire.' }));
      });

      api.page(el, {
        scene: editeur,
        cote: [
          m.conflits.length ? api.panneau('Conflits iCloud', null, h('p', { class: 'message-attention', text: 'Deux versions de la même note. Garde la bonne dans Obsidian ; JARVIS ne les mélange jamais.' }),
            h('ul', { class: 'liste' }, m.conflits.map(function (c) { return h('li', {}, h('span', { class: 'lt', text: c[1].replace(/\.md$/, '') }), h('button', { class: 'btn petit discret', type: 'button', text: 'Ouvrir', onclick: function () { J.voirNote(c[1]); } })); }))) : null,
          api.panneau('Chiffres clés', m.coffre || 'dossier de JARVIS', api.chiffres([['Notes', d.notes.length], ['Branches', d.branches.length], ['Liens', api.liens().length]]),
            m.attendues ? h('p', { class: 'texte-aide', text: api.pluriel(m.attendues, 'note attend', 'notes attendent') + ' iCloud.' }) : null,
            m.sans_vecteur && J.ia && J.ia.vecteurs ? h('p', { class: 'texte-aide', text: api.pluriel(m.sans_vecteur, 'passage reste', 'passages restent') + ' à étudier pour la recherche par le sens.' }) : null),
          h('button', { class: 'btn', type: 'button', text: 'Ouvrir la mémoire', onclick: function () { api.memoire(); } }),
          api.panneau('Tes notes', api.pluriel(d.notes.length, 'note', 'notes'), liste)
        ].filter(Boolean)
      });
    }
  });
})();
