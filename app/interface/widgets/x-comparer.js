/* =====================================================================
   CONTENU PUBLIC : ce que Gemini et Grok ont vu, et l'écran « Comparer »
   ---------------------------------------------------------------------
   Ce que disent ces IA est une donnée : du texte, montré tel quel. Le prix est annoncé avant de lancer ;
   le plafond de Grok ne se change que dans Connexions. « Son compris » est jugé par du code.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var D = C.source('public', { evenements: ['public'] }), POSTS = C.source('x', { evenements: ['x'] });
  var ui = { choix: [], tous: false, grok: true };
  function prix(n) { return n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $'; }
  function duree(ms) { return ms < 60000 ? Math.max(1, Math.round(ms / 1000)) + ' s' : Math.round(ms / 60000) + ' min'; }
  function un(t) { return (t || '').replace(/\s+/g, ' ').trim(); }

  /* Une fiche faite en ligne : le résumé, les idées avec leur minute, ce qui reste à vérifier */
  function points(titre, l) { return l && l.length ? [h('h3', { text: titre }), h('ul', { class: 'liste' }, l.map(function (p) { return h('li', {}, h('span', { class: 'lt' }, p.ou ? h('span', { class: 'jh', text: p.ou + ' ' }) : null, h('span', { text: p.texte }))); }))] : null; }
  J.fichePublique = function (f) {
    return h('div', { class: 'chat-lu', 'data-fiche': f.id }, h('p', {}, h('b', { text: f.titre })), h('p', { text: f.resume || 'Rien de précis.' }), points('Idées', f.idees), points('Chiffres', f.chiffres), points('Noms', f.noms), points('Dates', f.dates), points('À vérifier', f.doutes), C.discret('Vu par ' + f.par + ', en ligne.'));
  };
  J.moteur.suivre('public', function () { /* gardé pour les autres pages : J.moteur.v.public */ });

  /* Ce qui attend une IA en ligne */
  J.filePublique = function () {
    var v = J.moteur.v.public; if (!v) return null;
    var attend = v.attente.filter(function (x) { return !x.panne; }), rates = v.attente.filter(function (x) { return x.panne; });
    function ordre(quoi, x) { return function () { J.pont.appeler('public_ordre', { quoi: quoi, id: x.id }).then(function () { J.moteur.lire('public'); }, function (e) { J.dire(String(e), 9000); }); }; }
    return api.panneau(v.gemini || v.grok.possible ? 'Analyse en ligne' : 'Analyse des posts', attend.length ? api.pluriel(attend.length, 'en attente', 'en attente') : null,
      h('p', { class: 'texte-aide', text: v.grok.possible ? 'Grok regarde les vidéos des posts, dans ton plafond. Gemini fait le reste.' : v.gemini ? 'Gemini regarde les images et les vidéos des posts publics. Il ne sait pas que tu les as gardés.' : 'Ton PC lit les images et les vidéos lui-même. Branche Gemini dans Connexions pour aller plus vite.' }),
      v.manque ? h('p', { class: 'message-attention', id: 'public-manque', text: v.manque }) : null,
      v.reprise ? h('p', { class: 'message-attention', id: 'public-reprise', text: 'Ta part gratuite de Gemini est finie. Je reprends ' + quand(v.reprise) + '.' }) : null,
      rates.length ? h('ul', { class: 'liste' }, rates.slice(0, 6).map(function (x) { return h('li', { class: 'large' }, h('span', { class: 'lt' }, h('b', { text: x.titre || x.auteur || 'Post' }), h('span', { class: 'message-attention', style: 'display:block;margin:0', text: x.panne })), h('div', { class: 'choix' }, h('button', { class: 'btn petit', type: 'button', text: 'Réessayer', onclick: ordre('reessayer', x) }), h('button', { class: 'btn petit discret', type: 'button', text: 'Retirer', onclick: ordre('retirer', x) }))); })) : null,
      v.gemini || v.grok.possible ? null : h('div', { class: 'choix' }, h('button', { class: 'btn petit', type: 'button', text: 'Ouvrir Connexions', onclick: function () { C.ouvrirConnexion('gemini'); } })));
  };
  function quand(t) { var ms = new Date(t).getTime(), j = api.jourDe(ms); return (j === api.auj() ? 'à ' : 'demain à ') + api.heure(ms); }

  /* ---------------- Comparer ---------------- */
  var SON = { oui: 'Son compris : oui', non: 'Son compris : non', pas_sur: 'Son compris : pas sûr' };
  function cote(nom, x) {
    if (!x) return null;
    if (x.panne) return h('div', { class: 'cmp-cote' }, h('h3', { text: nom }), h('p', { class: 'message-attention', text: x.panne }), x.cout ? C.discret('Compté : ' + prix(x.cout)) : null);
    return h('div', { class: 'cmp-cote' }, h('h3', { text: nom }), h('p', { class: 'cmp-faits' }, h('b', { text: x.cout ? prix(x.cout) + (x.exact ? '' : ', au plus') : 'Gratuit' }), h('span', { text: duree(x.ms) }), h('span', { class: 'cmp-son ' + x.son, text: SON[x.son] || SON.pas_sur })),
      C.discret(x.preuve === 'whisper' ? 'Son jugé avec ce que ton PC a entendu.' : 'Son jugé d’après sa réponse : ton PC n’a pas écouté la vidéo.'),
      h('p', { class: 'dit', text: x.resume || 'Rien de précis.' }), x.idees.length ? h('ul', { class: 'liste' }, x.idees.map(function (p) { return h('li', {}, h('span', { class: 'lt' }, p.ou ? h('span', { class: 'jh', text: p.ou + ' ' }) : null, h('span', { text: p.texte }))); })) : null,
      x.doutes ? C.discret(api.pluriel(x.doutes, 'point à vérifier', 'points à vérifier')) : null);
  }
  function resultat(c) {
    return C.brique('Résultat', [C.dit('Lancé ' + C.quand(c.quand).toLowerCase() + '. Prix réel : ' + prix(c.cout) + '.')].concat(c.lignes.map(function (l) {
      return h('section', { class: 'cmp', 'data-cmp': l.id }, h('div', { class: 'ligne coque-ligne' }, h('span', { class: 'l-texte' }, h('b', { text: l.auteur }), h('span', { text: un(l.texte).slice(0, 160) || 'Vidéo sans texte' })), h('span', { class: 'coque-fin' }, C.bouton('Ouvrir', function () { C.ouvrirSite(l.lien); }, { cls: 'petit discret', cle: 'site' }))),
        h('div', { class: 'cmp-deux' }, cote('Gemini', l.gemini), cote('Grok', l.grok)));
    })), { id: 'cmp-resultat' });
  }
  function lancer(n, grok) {
    C.agir('comparer', 'public_comparer', { ids: ui.choix.slice(), grok: grok }, { relire: ['public'], ok: 'C’est parti. Tu peux faire autre chose.' });
  }
  C.page({ id: 'x-comparer', titre: 'Comparer', aide: 'Les mêmes vidéos, vues par Gemini et par Grok.', sources: ['public', 'x'], dessiner: function (el) {
    var v = D.v, g = v.grok, l = POSTS.v.posts.filter(function (p) { return p.video && p.public === true && p.origines.indexOf('signet') >= 0; });
    l.sort(function (a, b) { return (b.media === 'pris') - (a.media === 'pris'); });
    ui.choix = ui.choix.filter(function (id) { return l.some(function (p) { return p.id === id; }); });
    var prets = l.filter(function (p) { return p.media === 'pris'; }).length, n = ui.choix.length || Math.min(10, prets), grok = ui.grok && g.actif && g.cle, e = v.en_cours;
    var vus = ui.tous ? l.slice(0, 60) : l.slice(0, 10);
    el.appendChild(h('div', { class: 'etroit' },
      C.brique('Comparer Gemini et Grok', [
        C.dit('Choisis jusqu’à 10 posts avec une vidéo. Sans choix, je prends les plus récents déjà sur ce PC.'),
        C.lignes([C.ligne({ titre: 'Gemini', detail: v.gemini ? 'Gratuit, avec ta clé.' : 'Pas branché. Ouvre Connexions.', attention: !v.gemini, fin: v.gemini ? null : C.bouton('Brancher', function () { C.ouvrirConnexion('gemini'); }, { cls: 'petit' }) }),
          C.ligne({ titre: 'Grok', attention: g.actif && !g.possible, detail: !g.cle || !g.actif ? 'Éteint. Il coûte de l’argent : ta clé se colle dans Connexions.' : prix(g.depense) + ' dépensés sur ' + prix(g.plafond) + ' ce mois-ci.', fin: g.cle && g.actif ? C.bascule('Avec Grok', ui.grok, function () { ui.grok = !ui.grok; C.redessiner(); }, { id: 'cmp-grok' }) : C.bouton('Voir', function () { C.ouvrirConnexion('xai'); }, { cls: 'petit' }) })]),
        l.length ? C.cases(ui.choix, vus.map(function (p) { return [p.id, p.auteur + ' : ' + (un(p.texte).slice(0, 90) || 'Vidéo sans texte'), p.media === 'pris' ? 'Prête' : 'Pas encore sur ce PC : Gemini ne pourra pas la voir.']; }), { id: 'cmp-post', dit: 'Les posts à comparer', quand: function () { if (ui.choix.length > 10) { ui.choix.pop(); J.dire('10 posts au plus.'); } C.redessiner(); } })
          : C.discret('Aucun post enregistré avec une vidéo pour l’instant. J’en prends un toutes les 15 minutes.'),
        l.length > 10 ? C.bouton(ui.tous ? 'En montrer moins' : 'Voir plus de posts', function () { ui.tous = !ui.tous; C.redessiner(); }, { cls: 'petit discret', id: 'cmp-tous' }) : null,
        n ? h('p', { class: 'dit', id: 'cmp-prix', text: grok ? 'Prix pour ' + api.pluriel(n, 'post', 'posts') + ' : ' + prix(Math.min(g.au_plus * n, Math.max(0, g.plafond - g.depense))) + ' au plus. Je m’arrête au plafond.' : 'Prix : gratuit.' }) : null,
        e ? h('div', { class: 'pile' }, C.progres(e.fait, e.total, e.nom), C.barre(C.bouton('Arrêter', C.arreter, { cls: 'petit', id: 'cmp-stop' }))) : C.barre(C.bouton('Comparer', function () { lancer(n, grok); }, { cls: 'plein', cle: 'comparer', id: 'cmp-lancer', eteint: !n || !(v.gemini || grok) }))]),
      v.comparaison ? resultat(v.comparaison) : null));
  } });
  C.aide('veille/comparer', 'Les mêmes vidéos de X, vues par Gemini et par Grok, côte à côte.', 'Coche des posts, regarde le prix, puis « Comparer ».', ['Le prix réel est montré à la fin.', 'Grok s’arrête à ton plafond.'], ['ouvre X']);
  J.pont.ecouter('public', function (x) { if (x && x.message) J.dire(x.message, 9000); });
})();
