/* =====================================================================
   WIDGET « Documents » : donner un document à JARVIS
   Glisse un fichier n'importe où dans la fenêtre, choisis-le ici, ou pose-le dans un dossier de dépôt.
   Tout est lu sur ton PC. L'original n'est jamais modifié.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etat = null, liste = null, occupe = '';

  function lire() {
    return J.moteur.lire('documents').then(function (x) { if (x) J.redessinerDoux(); return x; });
  }
  J.moteur.suivre('documents', function (x) { etat = x; });
  function annoncer(x) {
    if (!x) return;
    if (x.refus && x.refus.length) J.dire(x.refus.slice(0, 3).join(' · '), 12000);
    else if (x.conversations) J.dire(J.api.pluriel(x.conversations, 'conversation importée', 'conversations importées') + '. Je les lis cette nuit.');
    else if (x.recus) J.dire(J.api.pluriel(x.recus, 'document reçu', 'documents reçus') + '.');
  }
  function agir(nom, args) { return Pont.appeler(nom, args).then(function () { lire(); }, function (e) { J.dire(String(e), 9000); }); }

  /* La playlist suivie (brique « YouTube ») : un geste à la fois, une vidéo n'est jamais ouverte toute seule */
  J.moteur.suivre('youtube', function (x) { liste = x; });
  function video(cle, nom, args) {
    if (occupe) return; occupe = cle; J.rafraichir();
    Pont.appeler(nom, args || {}).then(function (x) { if (nom === 'youtube_video') { annoncer(x); lire(); } }, function (e) { J.dire(String(e), 12000); }).then(function () { occupe = ''; return J.moteur.lire('youtube'); }).then(J.rafraichir);
  }
  function playlist(api) {
    var h = api.h, x = liste; if (!J.brique('youtube') || !x) return null;
    if (!x.lien) return api.panneau('Ma playlist YouTube', null, h('p', { class: 'texte-aide', text: 'Colle le lien de ta playlist dans Connexions. Chaque vidéo que tu y ajoutes arrive ici.' }), h('button', { class: 'btn plein', type: 'button', text: 'Ouvrir Connexions', onclick: function () { J.coque.ouvrirConnexion('youtube'); } }));
    var neuves = x.videos.filter(function (v) { return !v.vue; });
    function b(t, f, c) { return h('button', { class: 'btn petit' + (c ? ' ' + c : ''), type: 'button', disabled: !!occupe, text: t, onclick: f }); }
    return api.panneau(x.titre || 'Ma playlist YouTube', neuves.length ? api.pluriel(neuves.length, 'vidéo à voir', 'vidéos à voir') : null,
      neuves.length ? h('ul', { class: 'liste' }, neuves.slice(0, 12).map(function (v) {
        return h('li', { class: 'large', 'data-video': v.id }, h('span', { class: 'lt' }, h('b', { text: v.titre }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: v.chaine })), h('div', { class: 'choix' }, b(occupe === v.id ? 'Je lis…' : 'Lire et ranger', function () { video(v.id, 'youtube_video', { id: v.id }); }), b('Déjà vue', function () { video('vue', 'youtube_marquer', { id: v.id, vue: true }); }, 'discret')));
      })) : h('p', { class: 'texte-aide', text: x.lu ? 'Rien de nouveau.' : 'Pas encore lue.' }),
      x.programme === false ? h('p', { class: 'texte-aide', text: 'Pour lire une vidéo, installe d’abord yt-dlp : Machine, puis Diagnostic.' }) : null,
      x.panne ? h('p', { class: 'alerte', text: x.panne }) : null,
      h('div', { class: 'choix' }, b(occupe === 'lire' ? 'Lecture…' : 'Relire la playlist', function () { video('lire', 'youtube_lire'); })));
  }

  /* Avec Gemini branché : les images et le son aussi, pour une vidéo publique seulement */
  var ouverte = null;
  function enLigne(h) {
    var v = J.moteur.v.public; if (!v) return null;
    var l = v.fiches.filter(function (f) { return /^yt-/.test(f.id); }).slice(0, 6), attend = v.attente.filter(function (x) { return /^yt-/.test(x.id); });
    return h('div', {}, v.gemini ? h('div', { class: 'choix' }, h('button', { class: 'btn', type: 'button', id: 'video-gemini', disabled: occupe === 'gemini', text: occupe === 'gemini' ? 'Je vérifie…' : 'Faire regarder par Gemini', onclick: function () {
      var c = document.getElementById('video-lien'), t = c && c.value.trim(); if (!t || occupe) { if (!t) J.dire('Colle d’abord le lien de la vidéo.'); return; }
      occupe = 'gemini'; J.rafraichir(); Pont.appeler('public_youtube', { lien: t }).then(function (r) { J.dire(r, 9000); }, function (e) { J.dire(String(e), 12000); }).then(function () { occupe = ''; J.moteur.lire('public'); J.rafraichir(); });
    } })) : null, v.gemini ? h('p', { class: 'texte-aide', text: 'Gemini regarde les images et écoute le son. Vidéo publique seulement.' }) : null,
      attend.length ? h('ul', { class: 'liste' }, attend.map(function (x) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x.titre }), h('span', { class: x.panne ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: x.panne || 'En attente' }))); })) : null,
      l.length ? h('ul', { class: 'liste' }, l.map(function (f) { return h('li', { class: 'large' }, h('span', { class: 'lt' }, h('b', { text: f.titre })), h('button', { class: 'btn petit discret', type: 'button', text: ouverte === f.id ? 'Fermer la fiche' : 'Voir la fiche', onclick: function () { ouverte = ouverte === f.id ? null : f.id; J.rafraichir(); } }), ouverte === f.id ? J.fichePublique(f) : null); })) : null);
  }
  J.moteur.suivre('public', function () { J.redessinerDoux(); });

  JARVIS.widget({
    id: 'documents', titre: 'Documents', aide: 'Transcrits, mis au propre et rangés.',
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
          playlist(api),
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
            enLigne(h),
            h('p', { class: 'texte-aide', text: 'Seulement les sous-titres, jamais la vidéo. Demande yt-dlp et Deno, à installer dans Machine, puis Diagnostic.' })),
          J.brique('imports') ? api.panneau('Tes anciens chats', null, h('button', { class: 'btn', type: 'button', text: 'Ouvrir Anciens chats', onclick: function () { J.naviguer('#a-memoire/chats'); } })) : null,
          etat.en_cours ? api.panneau('En cours', null, h('p', { text: etat.en_cours.nom + ' : ' + etat.en_cours.fait + ' sur ' + etat.en_cours.total }), h('p', { class: 'texte-aide', text: 'STOP arrête. Le document reste en attente.' })) : null
        ].filter(Boolean)
      });
    }
  });
  Pont.ecouter('documents', function (x) { annoncer(x); lire(); });
  document.addEventListener('DOMContentLoaded', lire);
})();
