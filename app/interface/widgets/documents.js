/* =====================================================================
   WIDGET « Documents » : ce que JARVIS a lu, et la fiche de chaque élément
   Glisse un fichier n'importe où dans la fenêtre, choisis-le ici, ou pose-le dans un dossier de dépôt.
   Tout est lu sur ton PC. L'original n'est jamais modifié.
   J.ouvrirFiche(id) montre une fiche depuis n'importe quelle page.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etat = null, liste = null, occupe = '';
  /* La fiche ouverte, son onglet, et l'endroit où aller dans le contenu */
  var fiche = null, onglet = 'fiche', viser = '', fiches = [], filtre = '', combien = 12, haut = false;

  function lire() {
    return J.moteur.lire('documents').then(function (x) { if (x) J.redessinerDoux(); return x; });
  }
  /* Pendant un travail, seulement quand un document de plus est fini : pas la peine de les relire à chaque étape */
  var finis = -1;
  function lireFiches() {
    if (!etat) { fiches = []; return; }
    var n = etat.documents.filter(function (r) { return r.etat === 'fini'; }).length; if (etat.en_cours && n === finis) return; finis = n;
    Pont.appeler('analyse_liste').then(function (l) { fiches = l || []; J.redessinerDoux(); }, function () {});
  }
  J.ouvrirFiche = function (id) {
    Pont.appeler('analyse_fiche', { id: id }).then(function (f) {
      if (!f) { J.dire('Cette fiche n’est pas encore faite.', 7000); return; }
      fiche = f; onglet = 'fiche'; viser = ''; haut = true; if (/^a-memoire\/documents/.test(J.vue() || '')) J.rafraichir(); else J.naviguer('#a-memoire/documents');
    }, function (e) { J.dire(String(e), 9000); });
  };
  J.moteur.suivre('documents', function (x) { etat = x; lireFiches(); });
  function annoncer(x) {
    if (!x) return;
    if (x.refus && x.refus.length) J.dire(x.refus.slice(0, 3).join(' · '), 12000);
    else if (x.conversations) J.dire(J.api.pluriel(x.conversations, 'conversation importée', 'conversations importées') + '. Je les lis quand le PC est libre.');
    else if (x.recus) J.dire(J.api.pluriel(x.recus, 'élément reçu', 'éléments reçus') + '. Je le lis dès que possible.');
  }
  function agir(nom, args) { return Pont.appeler(nom, args).then(function () { lire(); }, function (e) { J.dire(String(e), 9000); }); }

  /* La playlist suivie (brique « YouTube ») : un geste à la fois, une vidéo n'est jamais ouverte toute seule */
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

  /* =============== Une fiche =============== */
  /* langue:non */
  /* Le même découpage que le moteur : « ### Page 3 » → « p. 3 », « [02:14] » → « 02:14 » */
  function repereSur(l) {
    var m = l.match(/^\s*\[(\d{1,3}(?::\d{2}){1,2})\]/); if (m) return m[1];
    m = l.match(/^\s*#{1,6} (?:(Page|Diapositive) (\d+)|Feuille (.+?))\s*$/); if (!m) return '';
    return m[3] ? 'feuille ' + m[3].slice(0, 60) : (m[1] === 'Page' ? 'p. ' : 'diapo ') + m[2];
  }
  function titreDe(l) { var m = l.match(/^\s*#{1,6} (.+?)\s*$/); return m ? m[1].slice(0, 60) : ''; }
  /* langue:oui */
  function sections(t) {
    var l = String(t || '').split('\n'), lire = l.some(repereSur) ? repereSur : titreDe, res = [{ ou: '', lignes: [] }];
    l.forEach(function (x) { var r = lire(x); if (r) res.push({ ou: r, lignes: [] }); res[res.length - 1].lignes.push(r && !/^\s*\[/.test(x) ? '' : x.replace(/^\s*\[\d{1,3}(?::\d{2}){1,2}\]\s*/, '')); });
    return res.filter(function (s) { return s.ou || s.lignes.join('').trim(); });
  }
  function brut(h, t) { return h('div', { class: 'lu-brut' }, t.trim().split(/\n{2,}/).map(function (p) { return h('p', { text: p }); })); }
  function rendu(h, t) { if (!J.rendu) return brut(h, t); try { return J.rendu(t, { simple: true, cocher: false }); } catch (e) { return brut(h, t); } }
  function aller(ou) { onglet = 'contenu'; viser = ou; J.rafraichir(); }
  function secondes(ou) { return /^\d+(:\d{2}){1,2}$/.test(ou) ? ou.split(':').reduce(function (s, x) { return s * 60 + +x; }, 0) : -1; }
  function points(api, titre, l, cls) {
    var h = api.h; if (!l || !l.length) return null;
    return h('section', { class: 'lu-partie' + (cls ? ' ' + cls : '') }, h('h3', { text: titre }), h('ul', {}, l.map(function (p) {
      return h('li', {}, h('span', { text: p.texte }), p.ou ? h('button', { class: 'lu-ou', type: 'button', title: 'Voir ce passage', text: p.ou, onclick: function () { aller(p.ou); } }) : null);
    })));
  }
  function site(a) { Pont.appeler('ouvrir_site', { adresse: a }).then(function (r) { if (r && r.etat !== 'fait') J.dire(r.message, 9000); }, function (e) { J.dire(String(e), 9000); }); }
  function contenu(api, f) {
    var h = api.h, video = /^https:\/\/(www\.youtube\.com|youtu\.be)\//.test(f.source);
    return h('div', { class: 'lu-contenu' }, sections(f.contenu).map(function (s) {
      var t = secondes(s.ou);
      return h('section', { class: 'lu-section' + (s.ou === viser && viser ? ' visee' : ''), 'data-ou': s.ou, tabindex: s.ou === viser && viser ? '-1' : null },
        s.ou ? (video && t >= 0 ? h('button', { class: 'lu-ou', type: 'button', title: 'Voir ce moment sur YouTube', text: s.ou, onclick: function () { site(f.source + (f.source.indexOf('?') < 0 ? '?t=' : '&t=') + t); } }) : h('span', { class: 'lu-repere', text: s.ou })) : null,
        rendu(h, s.lignes.join('\n')));
    }));
  }
  /* Une autre vue commence par le haut */
  function enHaut(el) { setTimeout(function () { for (var q = el; q; q = q.parentElement) if (q.scrollTop) q.scrollTop = 0; }, 0); }
  function pageFiche(el, api) {
    var h = api.h, f = fiche, doc = etat && etat.documents.find(function (r) { return r.empreinte === f.id; }), NOMS = { fichier: 'Fichier', note: 'Note', cours: 'Cours', post: 'Post X', video: 'Vidéo', image: 'Image', audio: 'Enregistrement' };
    function choix(id, nom) { return h('button', { class: 'btn petit' + (onglet === id ? ' actif' : ''), type: 'button', 'aria-pressed': String(onglet === id), text: nom, onclick: function () { onglet = id; viser = ''; haut = true; J.rafraichir(); } }); }
    var vide = !['idees', 'chiffres', 'noms', 'dates', 'taches', 'liens', 'doutes'].some(function (k) { return (f[k] || []).length; });
    var corps = onglet === 'contenu' ? contenu(api, f) : h('div', { class: 'lu-fiche' },
      f.resume ? h('p', { class: 'lu-resume', text: f.resume }) : h('p', { class: 'texte-aide', text: 'Pas encore de résumé : touche « Refaire la fiche ».' }),
      points(api, 'Idées', f.idees), points(api, 'À faire', f.taches), points(api, 'Chiffres', f.chiffres), points(api, 'Dates', f.dates), points(api, 'Noms', f.noms, 'courte'),
      f.liens && f.liens.length ? h('section', { class: 'lu-partie' }, h('h3', { text: 'Tes notes en rapport' }), h('ul', {}, f.liens.map(function (l) { return h('li', {}, h('button', { class: 'lu-ou', type: 'button', text: l.note.split('/').pop().replace(/\.md$/, ''), onclick: function () { J.voirNote(l.note); } }), h('span', { text: l.pourquoi })); }))) : null,
      points(api, 'À vérifier', f.doutes, 'doute'),
      vide && f.resume ? h('p', { class: 'texte-aide', text: 'Rien d’autre à retenir. Le contenu complet est dans l’autre onglet.' }) : null);
    function bouton(t, faire, plein) { return h('button', { class: 'btn' + (plein ? ' plein' : ''), type: 'button', disabled: !!occupe, text: t, onclick: faire }); }
    api.page(el, {
      scene: api.panneau(f.titre, NOMS[f.genre] || null, h('div', { class: 'choix lu-onglets' }, h('button', { class: 'btn petit discret', type: 'button', id: 'fiche-retour', text: 'Retour', onclick: function () { fiche = null; J.rafraichir(); } }), choix('fiche', 'Fiche'), choix('contenu', 'Contenu complet')), corps),
      cote: [api.panneau('Cet élément', null, h('div', { class: 'choix' },
        f.note ? bouton('Ouvrir la note', function () { J.voirNote(f.note); }, true) : null,
        /^https:/.test(f.source) ? bouton('Voir en ligne', function () { site(f.source); }) : null,
        f.original ? bouton('Ouvrir l’original', function () { agir('document_original', { empreinte: f.id }); }) : null,
        doc || f.genre === 'note' ? bouton(occupe === 'fiche' ? 'Je relis…' : 'Refaire la fiche', function () { refaire(f); }) : null),
        h('p', { class: 'texte-aide', text: f.par === 'sur ce PC' || !f.par ? 'Analysé sur ce PC. Rien n’en est sorti.' : 'Contenu public, analysé par ' + f.par + '.' }),
        f.quand ? h('p', { class: 'texte-aide', text: 'Reçu le ' + new Date(f.quand).toLocaleDateString(api.d.style.langue === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) + '.' }) : null,
        J.corriger ? J.corriger('fiche' + f.id, { agent: /* langue:non */'Analyseur'/* langue:oui */, source: 'fiche:' + f.id, genre: 'lire', demande: 'Fiche de « ' + f.titre + ' »', reponse: f.resume || f.titre }) : null,
        doc && doc.doutes ? h('p', { class: 'texte-aide', text: 'Relis surtout les passages marqués ⚠ : la lecture n’était pas sûre.' }) : null)]
    });
    if (haut) { haut = false; enHaut(el); }
    if (viser) { var v = Array.prototype.find.call(el.querySelectorAll('.lu-section'), function (x) { return x.dataset.ou === viser; }); if (v) setTimeout(function () { v.scrollIntoView({ block: 'center' }); v.focus({ preventScroll: true }); }, 0); }
  }
  function refaire(f) {
    if (occupe) return; occupe = 'fiche'; J.rafraichir();
    Pont.appeler('analyse_faire', f.genre === 'note' ? { chemin: f.note } : { empreinte: f.id }).then(function (id) { return Pont.appeler('analyse_fiche', { id: id }); })
      .then(function (x) { if (x && fiche && fiche.id === x.id) fiche = x; }, function (e) { J.dire(String(e), 9000); }).then(function () { occupe = ''; lire(); J.rafraichir(); });
  }

  /* =============== La liste =============== */
  /* Ce qu'il manque, et le bouton qui l'apporte */
  var MANQUES = {
    ffmpeg: ['Installer FFmpeg', function () { installer('ffmpeg'); }],
    ytdlp: ['Installer yt-dlp', function () { installer('ytdlp'); }],
    images: ['Ouvrir Modèles', function () { J.naviguer('#a-modeles'); }],
    voix: ['Ouvrir Voix', function () { J.naviguer('#a-machine/voix'); }]
  };
  function installer(id) {
    if (occupe) return; occupe = 'installer'; J.rafraichir();
    Pont.appeler('connecteur_installer', { logiciel: id }).then(function (r) { J.dire(r.message, 12000); }, function (e) { J.dire(String(e), 12000); }).then(function () { occupe = ''; lire(); J.rafraichir(); });
  }
  function duree(s) { var m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 < 10 ? '0' : '') + m % 60; }
  function ligne(api, r) {
    var h = api.h, attend = r.etat === 'en attente', fini = r.etat === 'fini', panne = attend ? r.raison : fini ? '' : r.etat, manque = MANQUES[r.manque], details, b = [];
    function bouton(t, faire, plein) { b.push(h('button', { class: 'btn petit' + (plein ? ' plein' : ' discret'), type: 'button', disabled: !!occupe, text: t, onclick: faire })); }
    if (fini) {
      details = [r.genre, r.projet ? 'projet ' + r.projet : 'à classer', r.doutes ? api.pluriel(r.doutes, 'passage à vérifier', 'passages à vérifier') : null, r.ressemble ? 'ressemble à « ' + r.ressemble.split('/').pop().replace(/\.md$/, '') + ' »' : null];
      if (r.fiche) bouton('Voir la fiche', function () { J.ouvrirFiche(r.empreinte); }, true);
      else bouton('Faire la fiche', function () { refaire({ id: r.empreinte }); });
      bouton('Ouvrir la note', function () { J.voirNote(r.note); });
    } else if (panne) {
      details = [r.genre, panne];
      if (manque) bouton(occupe === 'installer' ? 'Installation…' : manque[0], manque[1], true);
      if (/* langue:non */panne.indexOf('La part gratuite') === 0/* langue:oui */) bouton('Maintenant', function () { agir('document_maintenant', { empreinte: r.empreinte }); });
      else bouton('Réessayer', function () { agir('document_reessayer', { empreinte: r.empreinte }); });
    } else if (r.nuit && !r.maintenant) {
      details = [r.genre, 'longue (' + duree(r.secondes) + ') : lue quand le PC sera libre'];
      bouton('Maintenant', function () { r.maintenant = true; J.rafraichir(); agir('document_maintenant', { empreinte: r.empreinte }); });
    } else details = [r.genre, 'en attente'];
    return h('li', { class: 'large', 'data-doc': r.empreinte }, h('span', { class: 'lt' }, h('b', { text: r.nom }), h('span', { class: panne || (fini && r.doutes) ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: details.filter(Boolean).join(' · ') })), b.length ? h('div', { class: 'choix' }, b) : null);
  }
  /* Les fiches qui ne viennent pas d'un fichier : notes, posts, cours */
  var GENRES = [['', 'Toutes'], ['note', 'Notes'], ['cours', 'Cours'], ['post', 'Posts'], ['video', 'Vidéos']];
  function autres(api) {
    var h = api.h, l = fiches.filter(function (f) { return !etat.documents.some(function (r) { return r.empreinte === f.id && f.genre !== 'cours'; }); }); if (!l.length) return null;
    var la = GENRES.filter(function (g) { return !g[0] || l.some(function (f) { return f.genre === g[0]; }); }); if (!la.some(function (g) { return g[0] === filtre; })) filtre = '';
    var choisies = l.filter(function (f) { return !filtre || f.genre === filtre; });
    return api.panneau('Fiches de tes notes et de tes lectures', api.pluriel(choisies.length, 'fiche', 'fiches'),
      la.length > 2 ? h('div', { class: 'choix' }, la.map(function (g) { return h('button', { class: 'btn petit' + (filtre === g[0] ? ' actif' : ''), type: 'button', 'aria-pressed': String(filtre === g[0]), text: g[1], onclick: function () { filtre = g[0]; combien = 12; J.rafraichir(); } }); })) : null,
      h('ul', { class: 'liste' }, choisies.slice(0, combien).map(function (f) { return h('li', { 'data-fiche': f.id }, h('span', { class: 'lt' }, h('b', { text: f.titre }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.couper(f.resume, 140) })), h('button', { class: 'btn petit discret', type: 'button', text: 'Voir la fiche', onclick: function () { J.ouvrirFiche(f.id); } })); })),
      choisies.length > combien ? h('button', { class: 'btn', type: 'button', text: 'En voir plus', onclick: function () { combien += 30; J.rafraichir(); } }) : null);
  }
  J.moteur.suivre('public', function () { J.redessinerDoux(); });

  JARVIS.widget({
    id: 'documents', titre: 'Documents', aide: 'Lus, mis au propre, et une fiche pour chacun.',
    page: function (el, api) {
      var h = api.h;
      if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      if (fiche) { pageFiche(el, api); return; }
      var liste = etat.documents.length ? h('ul', { class: 'liste' }, etat.documents.map(function (r) { return ligne(api, r); })) : h('p', { class: 'texte-aide', text: 'Glisse un fichier dans la fenêtre pour commencer.' });
      api.page(el, {
        scene: h('div', { class: 'pile' }, api.panneau('Tes documents', api.pluriel(etat.documents.length, 'reçu', 'reçus'), liste), autres(api)),
        cote: [
          etat.en_cours ? api.panneau('En cours', null, h('p', { text: etat.en_cours.nom + (etat.en_cours.total > 1 ? ' : ' + (etat.en_cours.total % 100 === 0 ? Math.round(etat.en_cours.fait * 100 / etat.en_cours.total) + ' %' : etat.en_cours.fait + ' sur ' + etat.en_cours.total) : '') }), h('p', { class: 'texte-aide', text: 'STOP arrête. L’élément garde sa place.' })) : null,
          playlist(api),
          api.panneau('Ajouter', null, h('div', { class: 'choix' },
            h('button', { class: 'btn plein', type: 'button', text: 'Choisir des fichiers', onclick: function () { Pont.appeler('documents_choisir').then(function () { lire(); }, function (e) { J.dire(String(e)); }); } }),
            etat.attente && !etat.en_cours ? h('button', { class: 'btn', type: 'button', text: 'Traiter maintenant', onclick: function () { agir('documents_traiter'); } }) : null),
            h('p', { class: 'texte-aide', text: 'PDF, Word, PowerPoint, Excel, texte, page web, photo (iPhone aussi), enregistrement, vidéo.' }),
            h('p', { class: 'texte-aide', style: 'overflow-wrap:anywhere', text: 'Dossier de dépôt : ' + etat.depot + '. Chaque projet a aussi le sien : « Dépôt », dans son dossier du coffre.' })),
          api.panneau('Vidéo YouTube', null, h('form', { class: 'ligne-champ', onsubmit: function (e) {
            e.preventDefault(); var c = e.target.elements[0], b = e.target.elements[1], l = c.value.trim(); if (!l) return;
            b.disabled = true;
            Pont.appeler('documents_video', { lien: l }).then(function (x) { if (x.recus) c.value = ''; annoncer(x); lire(); }, function (e) { J.dire(String(e), 12000); }).then(function () { b.disabled = false; });
          } }, h('input', { type: 'text', id: 'video-lien', placeholder: 'Lien de la vidéo', 'aria-label': 'Lien de la vidéo' }), h('button', { class: 'btn', type: 'submit', text: 'Lire' })),
            (J.moteur.v.public || {}).gemini ? h('p', { class: 'texte-aide', text: 'Vidéo publique : Gemini regarde les images et écoute le son. Sinon, tout se lit sur ton PC.' }) : null,
            h('details', { class: 'lu-manuel' }, h('summary', { text: 'Une vidéo sans sous-titres ?' }), h('ol', {},
              h('li', { text: 'Installe yt-dlp et Deno : Machine, puis Diagnostic.' }),
              h('li', { text: 'Installe « Écouter » : Machine, puis Voix.' }),
              h('li', { text: 'Colle le lien ici, puis touche « Lire ».' }),
              h('li', { text: 'JARVIS prend les sous-titres. S’il n’y en a pas, il prend le son seul et l’écoute sur ton PC.' }),
              h('li', { text: 'Plus de 15 minutes à écouter : c’est lu quand le PC est libre, ou tout de suite avec « Maintenant ».' })))),
          J.brique('imports') ? api.panneau('Tes anciens chats', null, h('button', { class: 'btn', type: 'button', text: 'Ouvrir Anciens chats', onclick: function () { J.naviguer('#a-memoire/chats'); } })) : null,
        ].filter(Boolean)
      });
    }
  });
  Pont.ecouter('documents', function (x) { annoncer(x); lire(); });
  document.addEventListener('DOMContentLoaded', lire);
})();
