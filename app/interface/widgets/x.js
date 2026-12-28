/* =====================================================================
   WIDGET « X » : tes signets, likes, posts et interactions, par thème
   Coupé au départ. Lecture seule : JARVIS ne clique sur rien et ne publie rien.
   Les tendances sont comptées par du code, les thèmes donnés par l'IA du PC.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, x = null, ui = { occupe: '', vue: 'signet', theme: null, dossier: null, cherche: '' };
  var VUES = [['signet', 'Signets'], ['like', 'Likes'], ['moi', 'Mes posts'], ['interaction', 'Interactions']];
  function lire() { return J.moteur.lire('x').then(function (x) { if (x) J.redessinerDoux(); return x; }); }
  J.moteur.suivre('x', function (r) { x = r; });
  function faire(nom, cmd, args) {
    if (ui.occupe) return;
    ui.occupe = nom; J.rafraichir();
    Pont.appeler(cmd, args).then(function (r) { if (typeof r === 'string') J.dire(r); }, function (e) { J.dire(String(e), 12000); }).then(function () { ui.occupe = ''; lire(); });
  }
  function fiche(p) { var v = J.moteur.v.public; return v && v.fiches.find(function (f) { return f.id === 'x-' + p.id; }); }
  function media(p) { return p.public === false ? 'compte protégé : reste sur ce PC' : p.video ? 'vidéo' : p.images && p.images.length ? J.api.pluriel(p.images.length, 'image jointe', 'images jointes') : ''; }
  J.moteur.suivre('public', function () { J.redessinerDoux(); });
  function heureDe(api, t) { var ms = new Date(t).getTime(); return api.jourMoyen(api.jourDe(ms)) + ' à ' + api.heure(ms); }

  JARVIS.widget({
    id: 'x', titre: 'X', aide: 'Tes signets et tes posts, par thème.',
    page: function (el, api) {
      var h = api.h;
      if (!x) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      function b(t, f, c, id) { return h('button', { class: 'btn petit ' + (c || ''), type: 'button', id: id || null, disabled: !!ui.occupe && /plein/.test(c || ''), text: t, onclick: f }); }
      var risque = h('p', { class: 'alerte', text: 'X interdit la collecte automatisée, même sur ton propre compte : il peut le limiter ou le suspendre. À toi de décider.' });
      if (!x.connecte) {
        api.page(el, { scene: api.panneau('Relier ton compte X', 'coupé', risque, h('p', { text: 'Une fenêtre réservée à JARVIS s’ouvre. Tu te connectes toi-même, une seule fois : JARVIS ne voit pas ton mot de passe. Elle se ferme quand c’est fait.' }),
          x.panne ? h('p', { class: 'alerte', text: x.panne }) : null, h('div', { class: 'choix' }, b(ui.occupe === 'connexion' ? 'Connecte-toi dans la fenêtre…' : 'Ouvrir la fenêtre', function () { faire('connexion', 'x_connexion'); }, 'plein', 'x-relier'))),
          cote: [api.panneau('Ce qu’il fera', null, h('ul', { class: 'liste' }, ['Lire une page toutes les 15 minutes.', 'S’arrêter 24 h au moindre blocage.', 'Ne rien cliquer, ne rien publier.', 'Analyser sur ce PC, ou avec Gemini si tu l’as branché.'].map(function (t) { return h('li', {}, h('span', { class: 'lt', text: t })); })))] });
        return;
      }
      var cherche = ui.cherche.toLowerCase(), l = x.posts.filter(function (p) { return p.origines.indexOf(ui.vue) >= 0 && (!ui.theme || p.theme === ui.theme) && (!ui.dossier || p.dossier === ui.dossier) && (!cherche || (p.texte + ' ' + p.auteur + ' ' + p.compte).toLowerCase().indexOf(cherche) >= 0); });
      var champ = h('input', { type: 'text', id: 'x-cherche', placeholder: 'Chercher', 'aria-label': 'Chercher dans les posts', value: ui.cherche, onchange: function () { ui.cherche = champ.value; J.rafraichir(); } });
      var themes = {}; x.posts.forEach(function (p) { if (p.theme && p.origines.indexOf(ui.vue) >= 0) themes[p.theme] = (themes[p.theme] || 0) + 1; });
      var noms = Object.keys(themes).sort(function (a, c) { return themes[c] - themes[a]; }).slice(0, 10), max = Math.max.apply(null, x.tendances.map(function (t) { return Math.max(t.n, t.avant); }).concat([1]));
      function puce(nom, actif, f) { return h('button', { class: 'btn petit' + (actif ? ' plein' : ''), type: 'button', 'aria-pressed': String(actif), text: nom, onclick: f }); }
      api.page(el, { scene: api.panneau('Posts', api.pluriel(l.length, 'post', 'posts'),
        h('div', { class: 'segment', role: 'group', 'aria-label': 'Origine' }, VUES.map(function (v) { return h('button', { type: 'button', class: ui.vue === v[0] ? 'actif' : '', 'aria-pressed': String(ui.vue === v[0]), text: v[1], onclick: function () { ui.vue = v[0]; ui.theme = ui.dossier = null; J.rafraichir(); } }); })),
        h('div', { class: 'ligne-champ' }, champ),
        noms.length ? h('div', { class: 'choix' }, noms.map(function (t) { return puce(t + ' ' + themes[t], ui.theme === t, function () { ui.theme = ui.theme === t ? null : t; J.rafraichir(); }); })) : null,
        ui.vue === 'signet' && x.dossiers.length ? h('div', { class: 'choix' }, h('span', { class: 'texte-aide', text: 'Dossiers' }), x.dossiers.map(function (d) { return puce(d.nom, ui.dossier === d.nom, function () { ui.dossier = ui.dossier === d.nom ? null : d.nom; J.rafraichir(); }); })) : null,
        l.length ? l.slice(0, 80).map(function (p) { return h('div', { class: 'mail' }, h('div', { class: 'mail-tete' }, h('span', { class: 'texte-aide', text: p.auteur + ' @' + p.compte }), h('span', { class: 'jh', text: api.jourCourt(api.jourDe(p.t)) })), h('p', { class: 'texte-brut', text: p.texte || 'Image ou vidéo' }), ui.fiche === p.id && fiche(p) ? J.fichePublique(fiche(p)) : null,
          h('div', { class: 'choix' }, h('span', { class: 'texte-aide', text: [p.theme, media(p), p.vues ? api.nombre(p.vues, 0) + ' vues' : '', api.pluriel(p.likes, 'like', 'likes')].filter(Boolean).join(' · ') }), fiche(p) ? b(ui.fiche === p.id ? 'Fermer la fiche' : 'Voir la fiche', function () { ui.fiche = ui.fiche === p.id ? null : p.id; J.rafraichir(); }) : null, b('Ouvrir', function () { Pont.appeler('ouvrir_site', { adresse: p.lien }).then(function (r) { if (r.etat !== 'fait') J.dire(r.message); }, function (e) { J.dire(String(e)); }); }, 'discret'))); }) : h('p', { class: 'texte-aide', text: 'Rien ici pour l’instant.' })),
      cote: [
        x.panne ? api.panneau('En pause', null, h('p', { class: 'alerte', text: x.panne }), x.pause ? h('p', { text: 'Reprise ' + heureDe(api, x.pause) + '.' }) : null) : null,
        J.filePublique(),
        x.media_attente || x.media_panne ? api.panneau('Images et vidéos', x.media_attente ? api.pluriel(x.media_attente, 'en attente', 'en attente') : null, h('p', { class: 'texte-aide', text: 'Une toutes les 15 minutes, seulement tes posts enregistrés. Demandées sans ton compte.' }), x.media_panne ? h('p', { class: 'message-attention', text: x.media_panne }) : null, x.ytdlp === false ? h('p', { class: 'message-attention', text: 'Pour les vidéos, il manque yt-dlp.' }) : null, x.ytdlp === false ? h('div', { class: 'choix' }, b('Voir dans Machine', function () { J.naviguer('#a-machine/diagnostic'); })) : null) : null,
        api.panneau('Ce qui monte', '30 jours, contre les 30 d’avant', x.tendances.length ? api.jauges(x.tendances.slice(0, 8).map(function (t) { return [t.nom, t.n / max * 100, t.n + ' contre ' + t.avant, t.n > t.avant]; })) : h('p', { class: 'texte-aide', text: x.nombres.sans_theme ? x.nombres.sans_theme + ' posts attendent un thème.' : 'Pas encore de thème.' })),
        x.themes.length ? api.panneau('Tes posts', 'vues en moyenne', api.jauges(x.themes.slice(0, 6).map(function (t) { return [t.nom, t.vues / Math.max(1, x.themes[0].vues) * 100, api.nombre(t.vues, 0)]; }))) : null,
        api.panneau('Idées de posts', 'IA du PC', x.idees.length ? h('ul', { class: 'liste' }, x.idees.map(function (i) { return h('li', {}, h('span', { class: 'lt', text: i.texte }), h('span', { class: 'texte-aide', text: i.theme })); })) : h('p', { class: 'texte-aide', text: 'Aucune idée pour l’instant.' }), h('div', { class: 'choix' }, b(ui.occupe === 'idees' ? 'Recherche…' : 'Chercher 3 idées', function () { faire('idees', 'x_idees'); }, 'plein', 'x-idees'))),
        api.panneau('Réglages', x.lu ? 'lu ' + heureDe(api, x.lu) : null, h('div', { class: 'choix' }, puce('Lecture : ' + (x.actif ? 'oui' : 'non'), x.actif, function () { faire('ordre', 'x_ordre', { ordre: { quoi: 'actif', actif: !x.actif } }); }), puce('Images et vidéos : ' + (x.medias ? 'oui' : 'non'), x.medias, function () { faire('ordre', 'x_ordre', { ordre: { quoi: 'medias', actif: !x.medias } }); }), b('Comparer Gemini et Grok', function () { J.naviguer('#a-veille/comparer'); }), api.boutonConfirme('Oublier X', 'Oui, oublier', function () { faire('oubli', 'x_oublier'); })), risque)
      ].filter(Boolean) });
    }
  });
})();
