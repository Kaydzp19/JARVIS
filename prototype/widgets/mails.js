/* =====================================================================
   WIDGET « Mails » : lire ses mails, sans rien envoyer
   ---------------------------------------------------------------------
   Dans cette version, les mails n'existent qu'en données d'exemple
   (inventés, adresses en « exemple.test »). Les vrais mails arriveront
   avec l'application Windows, en lecture seule.
   Un mail privé reste masqué (« contenu privé, N caractères »)
   jusqu'à ce qu'on appuie dessus.
   Données : api.d.mails = [{ id, t, de, adresse, sujet, texte, lu, important, prive }]
   ===================================================================== */
(function () {
  'use strict';

  var PHRASE_REELLE = 'Mails : avec l’application Windows (lecture seule).';
  var FILTRES = [['tous', 'Tous'], ['nonlus', 'Non lus'], ['importants', 'Importants']];

  // État de la page, gardé quand la page est redessinée (après « Marquer lu »)
  var etat = { filtre: 'tous', choisi: null, montres: {} };

  function tries(api) { return (api.d.mails || []).slice().sort(function (a, b) { return b.t - a.t; }); }
  function nonLus(api) { return (api.d.mails || []).filter(function (m) { return !m.lu; }); }
  function filtrer(l) {
    if (etat.filtre === 'nonlus') return l.filter(function (m) { return !m.lu; });
    if (etat.filtre === 'importants') return l.filter(function (m) { return m.important; });
    return l;
  }
  function masque(m) { return 'contenu privé, ' + m.texte.length + ' caractères'; }
  function visible(m) { return !m.prive || etat.montres[m.id]; }

  /* Heure si c'est aujourd'hui, sinon le jour */
  function quand(api, t) { return api.jourDe(t) === api.auj() ? api.heure(t) : api.jourCourt(api.jourDe(t)); }

  JARVIS.widget({
    id: 'mails',
    titre: 'Mails',
    aide: 'Lire tes mails, sans rien envoyer.',

    info: function (api) {
      if (!api.enDemo()) return 'lecture seule';
      var n = (api.d.mails || []).filter(function (m) { return m.important && !m.lu; }).length;
      return n ? api.pluriel(n, 'important', 'importants') : 'lecture seule';
    },

    carte: function (api) {
      if (!api.enDemo()) return { vide: { texte: 'Avec l’application Windows (lecture seule).' } };
      var l = tries(api), n = nonLus(api).length;
      if (!l.length) return { vide: { texte: 'Aucun mail.' } };
      return {
        valeur: n, unite: n > 1 ? 'non lus' : 'non lu', attention: l.some(function (m) { return m.important && !m.lu; }),
        // Les 3 derniers : l'expéditeur, puis le sujet (masqué s'il est privé)
        lignes: l.slice(0, 3).map(function (m) { return { texte: m.de + ' · ' + (m.prive ? 'contenu privé' : m.sujet), fort: !m.lu }; }),
        visuel: api.mini('points', { points: l.slice(0, 5).map(function (m) { return { couleur: m.important && !m.lu ? 'orange' : (m.lu ? 'gris' : 'bleu') }; }) }, { cle: 'carte-mails' })
      };
    },

    page: function (el, api) {
      el.classList.add('v4bis'); // V4 bis : textes de 16 px, boutons de 46 px
      var h = api.h;
      if (!api.enDemo()) {
        api.page(el, { cote: [api.panneau('Mails', 'lecture seule', h('p', { class: 'phrase', style: 'margin:0', text: PHRASE_REELLE }))] });
        return;
      }
      var tous = tries(api), l = filtrer(tous);
      if (!etat.choisi || !tous.some(function (m) { return m.id === etat.choisi; })) etat.choisi = l[0] ? l[0].id : null;
      var choisi = tous.filter(function (m) { return m.id === etat.choisi; })[0] || null;

      /* --- Filtres : Tous | Non lus | Importants --- */
      var filtres = h('div', { class: 'segment', role: 'group', 'aria-label': 'Filtre des mails' }, FILTRES.map(function (f) {
        var on = etat.filtre === f[0];
        return h('button', { type: 'button', class: on ? 'actif' : '', 'aria-pressed': String(on), 'data-filtre': f[0], text: f[1],
          onclick: function () { etat.filtre = f[0]; etat.choisi = null; api.rafraichir(); } });
      }));

      /* --- La liste, à gauche --- */
      var liste = h('ul', { class: 'liste mails-liste' }, l.map(function (m) {
        var actif = choisi && m.id === choisi.id;
        return h('li', { 'data-mail': m.id, class: (m.lu ? 'lu' : 'non-lu') + (actif ? ' choisi' : '') },
          h('button', { type: 'button', class: 'mail-ligne', 'aria-pressed': String(!!actif),
            onclick: function () { etat.choisi = m.id; if (m.prive) etat.montres[m.id] = true; api.rafraichir(); } },
            h('span', { class: 'mail-tete' },
              h('b', { text: m.de }),
              m.important ? h('span', { class: 'mail-important', text: 'important' }) : null,
              h('span', { class: 'lh', text: quand(api, m.t) })),
            h('span', { class: 'mail-sujet', text: visible(m) ? m.sujet : masque(m) })));
      }));
      var colonneListe = api.panneau('Boîte de réception', api.pluriel(nonLus(api).length, 'non lu', 'non lus'),
        filtres, l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:12px 0 0', text: 'Aucun mail ici.' }));

      /* --- La lecture, à droite --- */
      var lecture;
      if (!choisi) lecture = api.panneau('Lecture', '', h('p', { class: 'texte-aide', style: 'margin:0', text: 'Choisis un mail à gauche.' }));
      else {
        var corps = visible(choisi)
          ? h('div', { class: 'mail-texte', text: choisi.texte })
          : h('button', { type: 'button', class: 'btn mail-masque', text: masque(choisi), 'aria-label': 'Afficher le contenu privé',
            onclick: function () { etat.montres[choisi.id] = true; api.rafraichir(); } });
        lecture = api.panneau('Lecture', choisi.important ? 'important' : '',
          h('h2', { class: 'mail-titre', text: visible(choisi) ? choisi.sujet : 'Mail privé' }),
          // L'adresse (inventée, en « exemple.test ») n'est pas affichée : le mot « test » ne doit jamais apparaître
          h('p', { class: 'texte-aide', style: 'margin:0 0 14px', text: choisi.de + ' · ' + quand(api, choisi.t) }),
          corps,
          // V4 bis : l'Archiviste repère un lien de vidéo et propose le scénario A
          visible(choisi) && /youtube/i.test(choisi.texte) && api.enDemo() ? h('div', { class: 'mail-video', id: 'mail-video' },
            h('p', { class: 'phrase', style: 'margin:0 0 8px', text: 'L’Archiviste a repéré un lien de vidéo.' }),
            h('button', { class: 'btn plein', type: 'button', id: 'mail-lancer-a', text: 'Résumer la vidéo (scénario A)', onclick: function () {
              api.journal('mail', 'Lien de vidéo envoyé à l’Archiviste (exemple)');
              JARVIS.lancerScenario('youtube', { scene: true }); api.ouvrir('entreprise');
            } })) : null,
          h('div', { class: 'mail-actions' },
            h('button', { class: 'btn' + (choisi.lu ? ' discret' : ' plein'), type: 'button', 'data-action': 'marquer',
              text: choisi.lu ? 'Marquer non lu' : 'Marquer lu',
              onclick: function () { choisi.lu = !choisi.lu; api.journal('mail', 'Mail marqué ' + (choisi.lu ? 'lu' : 'non lu')); api.rafraichir(); } })));
      }

      el.appendChild(h('div', { class: 'page-grille mails-grille' },
        h('div', { class: 'page-cote' }, colonneListe),
        h('div', { class: 'page-cote' }, lecture, api.analyse('Rien n’est jamais envoyé.', 'ok'))));
    }
  });
})();
