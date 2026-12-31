/* =====================================================================
   ANCIENS CHATS : ce que tu as déjà demandé à Claude, ChatGPT, Gemini et Grok
   ---------------------------------------------------------------------
   Tu demandes l'export chez eux, tu le télécharges : JARVIS le trouve dans Téléchargements et le range ici.
   Tout est lu et cherché sur ce PC. Les textes viennent des IA : montrés tels quels, jamais exécutés.
   Chemins vérifiés le 27 décembre 2026 dans l'aide de chaque service ; ce qui n'a pas pu l'être est dit.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var D = C.source('chats', { evenements: ['chats'] });
  var ui = { guide: null, texte: '', cherche: null, ouvert: null, lu: null };
  function jour(j) { return api.jourMoyen(j).toLowerCase() + ' ' + j.slice(0, 4); }
  function p(t, adresse) { return { t: t, lien: adresse }; }

  var GUIDES = [
    { id: 'claude', nom: 'Claude', attente: 'Souvent quelques minutes. Le lien marche 24 h, parfois une seule fois.', etapes: [
      p('Sur l’ordinateur, ouvre Claude et connecte-toi. Ça ne marche pas depuis le téléphone.', 'https://claude.ai'),
      'Clique sur ton nom en bas à gauche, puis « Settings », puis « Privacy ».', 'Clique sur « Export data » et confirme.', 'Ouvre le mail de Claude, en restant connecté à ton compte, et télécharge le fichier.',
      'S’il te donne un petit fichier « manifest.json », ouvre-le : il contient les vrais liens. Télécharge-les un par un.'] },
    { id: 'chatgpt', nom: 'ChatGPT', attente: 'Jusqu’à 7 jours. Le lien marche 24 h.', etapes: [
      p('Ouvre ChatGPT dans ton navigateur et connecte-toi.', 'https://chatgpt.com'), 'Clique sur ton profil, puis « Settings », puis « Data controls ».', 'Sous « Export data », clique sur « Export », puis « Confirm export ».',
      'Ouvre le mail d’OpenAI, en restant connecté au même compte, et clique sur « Download data export ».'], note: 'Les comptes Business et Enterprise n’ont pas cet export.' },
    { id: 'gemini', nom: 'Gemini', attente: 'De quelques heures à quelques jours. Le lien marche 7 jours.', etapes: [
      p('Va sur Google Takeout, avec le compte Google que tu utilises dans Gemini.', 'https://takeout.google.com'), 'Clique sur « Tout désélectionner », puis coche « Mon activité ». La case « Gemini » seule ne contient pas tes chats.',
      'Dans « Mon activité », clique sur « Toutes les données d’activité incluses », puis « Tout désélectionner ». Coche « Applications Gemini », puis « OK ».', 'Clique sur « Étape suivante ». Garde « Envoyer le lien par e-mail », « Exporter une fois » et le format .zip.', 'Clique sur « Créer une exportation », puis télécharge le fichier quand le mail arrive.'],
      note: 'Google range par question, pas par conversation : JARVIS les regroupe par jour.' },
    { id: 'grok', nom: 'Grok', attente: 'xAI ne dit pas combien de temps.', etapes: [
      p('Va sur la page de ton compte xAI et connecte-toi.', 'https://accounts.x.ai/data'), 'Cherche « Download account data », puis télécharge le fichier.', 'Si tu ne trouves pas : dans Grok, ouvre ton profil, puis « Settings », puis « Data Controls ».'],
      note: 'Pas sûr : xAI n’explique pas cet export dans son aide. Ce chemin vient d’autres sites, et JARVIS n’a pas pu le vérifier.' }
  ];

  function chiffres(v) {
    var n = v.sources.reduce(function (a, s) { return a + s.n; }, 0);
    return C.brique(n ? api.pluriel(n, 'ancien chat', 'anciens chats') : 'Aucun ancien chat', [
      n ? C.lignes(v.sources.map(function (s) { return C.ligne({ titre: s.source, cle: 'source ' + s.source, detail: [api.pluriel(s.n, 'ancien chat', 'anciens chats') + (s.de ? ', du ' + jour(s.de) + ' au ' + jour(s.a) : '')] }); }))
        : C.dit('Suis un guide ci-dessous. Dès que le fichier est téléchargé, il arrive ici tout seul.'),
      C.barre(C.bouton('Choisir un fichier', importer, { cls: n ? '' : 'plein', cle: 'importer', pendant: 'Je lis…', id: 'chats-importer' })),
      v.a_digerer ? C.discret(api.pluriel(v.a_digerer, 'chat deviendra une note quand le PC sera libre.', 'chats deviendront des notes quand le PC sera libre.')) : null,
      v.imports.length ? h('div', { class: 'pile' }, h('h3', { text: 'Derniers imports' }), C.lignes(v.imports.map(function (x) { return C.ligne({ titre: x.bilan, detail: C.quand(x.quand) }); }))) : null], { id: 'chats-chiffres' });
  }
  function importer() { C.agir('importer', 'chats_importer', {}, { relire: ['chats'], ok: function (r) { return r ? r.message : 'Rien n’a changé.'; } }); }

  function reglages(v) {
    var r = v.reglages;
    function un(cle, titre, detail) { return C.ligne({ titre: titre, detail: detail, fin: C.bascule(titre, r[cle], function () { var n = Object.assign({}, r); n[cle] = !r[cle]; C.agir('regler', 'chats_regler', { reglages: n }, { relire: ['chats'], ok: 'C’est noté.' }); }, { cle: 'regler', id: 'chats-' + cle }) }); }
    return C.brique('Ce que JARVIS peut faire', [C.lignes([
      un('surveiller', 'Importer tout seul', r.surveiller ? 'Je regarde les noms dans Téléchargements. Je n’ouvre un fichier que s’il ressemble à un export.' : 'Coupé : choisis le fichier toi-même.'),
      un('joindre', 'Aider Claude avec mes anciens chats', r.joindre ? 'Quand Claude répond, JARVIS joint les passages utiles, relus d’abord par l’IA de ton PC. Rien de privé ne part.' : 'Coupé : rien n’est joint.')]),
      C.discret('Le fichier téléchargé n’est ni déplacé ni effacé.')]);
  }

  function chercher(e) {
    e.preventDefault(); var t = ui.texte.trim(); if (!t) { ui.cherche = null; C.redessiner(); return; }
    C.agir('chercher', 'chats_chercher', { texte: t }).then(function (r) { if (r) { ui.cherche = r.r; ui.ouvert = null; C.redessiner(); } });
  }
  function ouvrir(x) {
    if (ui.ouvert === x.chat) { ui.ouvert = null; C.redessiner(); return; }
    C.agir('lire', 'chat_lire', { id: x.chat }).then(function (r) { if (r) { ui.ouvert = x.chat; ui.lu = r.r; C.redessiner(); } });
  }
  function resultats() {
    var vus = {}, l = ui.cherche.filter(function (x) { if (vus[x.chat]) return false; vus[x.chat] = true; return true; });
    if (!l.length) return h('p', { class: 'vide', text: 'Rien trouvé avec ces mots.' });
    return C.lignes(l.slice(0, 20).map(function (x) {
      var ici = ui.ouvert === x.chat;
      return C.ligne({ titre: x.titre, cle: 'chat:' + x.chat, ouverte: ici, detail: [x.source + (x.jour ? ', ' + jour(x.jour) : ''), ici ? null : x.texte.slice(0, 180) + (x.texte.length > 180 ? '…' : '')],
        fin: C.bouton(ici ? 'Fermer' : 'Lire', function () { ouvrir(x); }, { cls: 'petit', cle: 'lire', dit: (ici ? 'Fermer : ' : 'Lire : ') + x.titre }),
        dessous: ici ? h('div', { class: 'chat-lu', tabindex: '0', role: 'region', 'aria-label': x.titre }, ui.lu.map(function (t) { return h('p', { text: t }); })) : null });
    }));
  }

  function guides() {
    var g = GUIDES.find(function (x) { return x.id === ui.guide; });
    return C.brique('Récupérer mes chats', [h('div', { class: 'coque-puces', role: 'group', 'aria-label': 'Quel service' }, GUIDES.map(function (x) {
      return h('button', { class: 'puce' + (g === x ? ' choisie' : ''), type: 'button', 'aria-pressed': String(g === x), 'data-guide': x.id, text: x.nom, onclick: function () { ui.guide = g === x ? null : x.id; C.redessiner(); } });
    })), g ? h('div', { class: 'pile', id: 'chats-guide' }, h('ol', { class: 'coque-guide' }, g.etapes.map(function (e) {
      return typeof e === 'string' ? h('li', {}, h('p', { text: e })) : h('li', {}, h('p', { text: e.t }), C.bouton('Ouvrir cette page', function () { C.ouvrirSite(e.lien); }, { cls: 'petit', cle: 'site' }));
    }).concat([h('li', {}, h('p', { text: 'Laisse le fichier dans Téléchargements : JARVIS le range ici en moins d’une minute.' }))])), C.dit(g.attente), g.note ? h('p', { class: 'coque-note', text: g.note }) : null)
      : C.dit('Choisis un service : je te montre où cliquer. L’export est gratuit.')]);
  }

  C.page({ id: 'chats', titre: 'Anciens chats', aide: 'Tes conversations d’avant, cherchables sur ce PC.', sources: ['chats'], vue: function () { return ui.guide || ''; }, dessiner: function (el) {
    var v = D.v;
    el.appendChild(h('div', { class: 'etroit' },
      v.sources.length ? C.brique('Chercher', [h('form', { class: 'saisie', onsubmit: chercher }, C.saisie(ui, 'texte', { id: 'chats-champ', max: 300, place: 'Un sujet, un mot…', dit: 'Chercher dans mes anciens chats', type: 'search' }), C.bouton('Chercher', null, { envoi: true, cls: 'plein', cle: 'chercher', id: 'chats-chercher' })), ui.cherche ? resultats() : null]) : null,
      chiffres(v), guides(), reglages(v)));
  } });
  C.aide('memoire/chats', 'Tes anciennes conversations avec Claude, ChatGPT, Gemini et Grok, sur ton PC.', 'Choisis un service dans « Récupérer mes chats » et suis le guide.', ['Importer le même export deux fois ne crée pas de double.'], ['ouvre Anciens chats']);
  J.pont.ecouter('chats', function (x) { if (x && x.message) J.dire(x.message, 12000); });
})();
