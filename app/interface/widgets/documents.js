/* =====================================================================
   WIDGET « Documents » : donner un document à JARVIS
   Glisse un fichier n'importe où dans la fenêtre, choisis-le ici, ou pose-le dans un dossier de dépôt.
   Tout est lu sur ton PC. L'original n'est jamais modifié.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etat = null;

  function lire() {
    return Pont.appeler('documents').then(function (x) {
      etat = x;
      if (x.documents.length) J.api.ajouterWidget('documents', true);
      if (J.vue() === 'w-documents' || J.vue() === 'accueil' || J.vue() === 'documents') J.rafraichir();
    }, function () {});
  }
  function annoncer(x) {
    if (!x) return;
    if (x.refus && x.refus.length) J.dire(x.refus.slice(0, 3).join(' · '), 12000);
    else if (x.conversations) J.dire(J.api.pluriel(x.conversations, 'conversation importée', 'conversations importées') + '. Je les lis cette nuit.');
    else if (x.recus) J.dire(J.api.pluriel(x.recus, 'document reçu', 'documents reçus') + '.');
  }
  function agir(nom, args) { return Pont.appeler(nom, args).then(function () { lire(); }, function (e) { J.dire(String(e), 9000); }); }

  JARVIS.widget({
    id: 'documents', titre: 'Documents', aide: 'Transcrits, mis au propre et rangés.',
    info: function (api) { return etat && etat.attente ? api.pluriel(etat.attente, 'en attente', 'en attente') : ''; },
    carte: function (api) {
      if (!etat || !etat.documents.length) return { vide: { texte: 'Aucun document.', action: 'Ajouter' } };
      if (etat.en_cours) return { valeur: etat.en_cours.fait, unite: 'sur ' + etat.en_cours.total, ligne: etat.en_cours.nom };
      var finis = etat.documents.filter(function (r) { return r.etat === 'fini'; }), rates = etat.documents.filter(function (r) { return r.etat !== 'fini' && r.etat !== 'en attente'; });
      return { valeur: finis.length, unite: finis.length > 1 ? 'documents' : 'document', attention: rates.length > 0, ligne: rates.length ? api.pluriel(rates.length, 'illisible', 'illisibles') : finis[0] ? finis[0].nom : 'En attente' };
    },
    page: function (el, api) {
      var h = api.h;
      if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      var liste = etat.documents.length ? h('ul', { class: 'liste' }, etat.documents.map(function (r) {
        var fini = r.etat === 'fini', details = fini
          ? [r.genre, r.projet ? 'projet ' + r.projet : 'à classer', 'couverture ' + r.couverture + ' %', r.doutes ? api.pluriel(r.doutes, 'passage douteux', 'passages douteux') : null, r.ressemble ? 'ressemble à « ' + r.ressemble.split('/').pop().replace(/\.md$/, '') + ' »' : null]
          : [r.genre, r.etat];
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: r.nom }), h('span', { class: (fini && !r.doutes && r.couverture >= 80) || r.etat === 'en attente' ? 'texte-aide' : 'message-attention', style: 'display:block;margin:0', text: details.filter(Boolean).join(' · ') })),
          fini ? h('button', { class: 'btn petit discret', type: 'button', text: 'Ouvrir', onclick: function () { J.voirNote(r.note); } })
            : r.etat === 'en attente' ? null : h('button', { class: 'btn petit discret', type: 'button', text: 'Réessayer', onclick: function () { agir('document_reessayer', { empreinte: r.empreinte }); } }));
      })) : h('p', { class: 'texte-aide', text: 'Glisse un fichier dans la fenêtre pour commencer.' });
      api.page(el, {
        scene: api.panneau('Tes documents', api.pluriel(etat.documents.length, 'reçu', 'reçus'), liste),
        cote: [
          api.panneau('Ajouter', null, h('div', { class: 'choix' },
            h('button', { class: 'btn plein', type: 'button', text: 'Choisir des fichiers', onclick: function () { Pont.appeler('documents_choisir').then(function () { lire(); }, function (e) { J.dire(String(e)); }); } }),
            etat.attente && !etat.en_cours ? h('button', { class: 'btn', type: 'button', text: 'Traiter maintenant', onclick: function () { agir('documents_traiter'); } }) : null),
            h('p', { class: 'texte-aide', text: 'PDF, Word, PowerPoint, texte, page web, sous-titres, photo, enregistrement.' }),
            h('p', { class: 'texte-aide', style: 'overflow-wrap:anywhere', text: 'Dossier de dépôt : ' + etat.depot + '. Chaque projet a aussi le sien : « Dépôt », dans son dossier du coffre.' })),
          api.panneau('Vidéo YouTube', null, h('form', { class: 'ligne-champ', onsubmit: function (e) {
            e.preventDefault(); var c = e.target.elements[0], b = e.target.elements[1], l = c.value.trim(); if (!l) return;
            b.disabled = true; J.dire('Je lis les sous-titres de la vidéo.', 120000);
            Pont.appeler('documents_video', { lien: l }).then(function (x) { if (x.recus) c.value = ''; annoncer(x); lire(); }, function (e) { J.dire(String(e), 12000); }).then(function () { b.disabled = false; });
          } }, h('input', { type: 'text', id: 'video-lien', placeholder: 'Lien de la vidéo', 'aria-label': 'Lien de la vidéo' }), h('button', { class: 'btn', type: 'submit', text: 'Lire' })),
            h('p', { class: 'texte-aide', text: 'Seulement les sous-titres, jamais la vidéo. Demande yt-dlp et Deno, à installer dans Connecteurs.' })),
          api.panneau('Tes conversations', etat.conversations ? api.pluriel(etat.conversations, 'en attente', 'en attente') : null, h('p', { class: 'texte-aide', text: 'Ajoute l’export de Claude (.zip) ou de Gemini (Google Takeout, « Mon activité », en JSON). Elles sont lues la nuit. Claude Code arrive tout seul une fois branché ; Claude et Gemini n’offrent aucun export automatique.' })),
          etat.en_cours ? api.panneau('En cours', null, h('p', { text: etat.en_cours.nom + ' : ' + etat.en_cours.fait + ' sur ' + etat.en_cours.total }), h('p', { class: 'texte-aide', text: 'STOP arrête. Le document reste en attente.' })) : null
        ].filter(Boolean)
      });
    }
  });
  Pont.ecouter('documents', function (x) { annoncer(x); lire(); });
  document.addEventListener('DOMContentLoaded', lire);
})();
