/* =====================================================================
   V5 · Modules repris de l'application : Documents, Connexions, Voix, Diagnostic, Business, Projets, Changements
   Tout est simulé dans la page : aucun micro, aucun fichier lu en dehors de ton navigateur, aucun réseau.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  function liste(l) { return h('ul', { class: 'lignes' }, l); }
  function ligne(titre, detail, fin, attention) { return h('li', {}, h('div', { class: 'ligne' + (attention ? ' attention' : '') }, h('span', { class: 'l-texte' }, h('b', { text: titre }), detail ? h('span', { text: detail }) : null), fin)); }
  function bascule(nom, actif, clic) { return h('button', { type: 'button', class: 'bascule' + (actif ? ' oui' : ''), role: 'switch', 'aria-checked': String(!!actif), 'aria-label': nom, onclick: clic }, h('i')); }

  /* --- Mémoire, Documents : l'original n'est jamais modifié --- */
  var ETATS = { range: 'rangé', averifier: 'à vérifier', attente: 'en attente' };
  function sorte(nom) { var x = (nom.match(/\.(\w+)$/) || [])[1] || ''; return { pdf: 'PDF', jpg: 'Photo', jpeg: 'Photo', png: 'Photo', m4a: 'Audio', mp3: 'Audio', wav: 'Audio', docx: 'Word', zip: 'Conversations' }[x.toLowerCase()] || 'Texte'; }
  function deposer(fichiers) {
    Array.prototype.slice.call(fichiers, 0, 10).forEach(function (f) { api.d.documents.unshift({ id: api.uid(), nom: api.couper(f.name, 60), sorte: sorte(f.name), t: Date.now(), etat: 'attente', dossier: null, couverture: 0, doutes: 0 }); });
    if (fichiers.length) { api.journal('document', api.pluriel(fichiers.length, 'document déposé', 'documents déposés')); api.rafraichir(); }
  }
  J.widget({ id: 'documents', titre: 'Documents', aide: 'Ce qui est entré dans la Mémoire.', page: function (el) {
    var f = h('input', { type: 'file', multiple: true, hidden: true, id: 'doc-fichier', onchange: function () { deposer(f.files); } });
    var depot = h('div', { class: 'depot', ondragover: function (ev) { ev.preventDefault(); depot.classList.add('dessus'); }, ondragleave: function () { depot.classList.remove('dessus'); }, ondrop: function (ev) { ev.preventDefault(); deposer(ev.dataTransfer.files); } }, h('p', { class: 'dit', text: 'Dépose un fichier ici' }), h('button', { class: 'btn', type: 'button', text: 'Choisir', onclick: function () { f.value = ''; f.click(); } }), f, h('p', { class: 'discret', text: 'Démo : seul son nom est gardé.' }));
    var l = api.d.documents.slice().sort(function (a, b) { return b.t - a.t; });
    el.appendChild(h('div', { class: 'briques' }, h('section', { class: 'brique l2' }, liste(l.map(function (x) {
      return ligne(x.nom, [x.sorte, x.dossier ? 'dans ' + x.dossier : null, x.couverture ? x.couverture + ' % lu' : null].filter(Boolean).join(', '), x.etat === 'range' ? h('span', { class: 'l-valeur', text: 'rangé' }) : h('button', { class: 'btn petit', type: 'button', text: x.etat === 'averifier' ? 'Relu, c’est bon' : 'Lire et ranger', onclick: function () {
        x.etat = 'range'; x.dossier = x.dossier || 'Études'; x.couverture = x.couverture || 96; x.doutes = 0; api.journal('document', 'Document rangé : ' + x.nom); api.rafraichir(); } }), false);
    }))), h('section', { class: 'brique' }, depot)));
  } });

  /* --- Machine, Connexions --- */
  J.widget({ id: 'connecteurs', titre: 'Connexions', aide: 'Ce que JARVIS a le droit de lire.', page: function (el) {
    el.appendChild(h('div', { class: 'etroit' }, h('section', { class: 'brique' }, liste(api.d.connecteurs.map(function (x) { return ligne(x.nom, x.role, bascule(x.nom, x.actif, function () { x.actif = !x.actif; api.journal('connexion', x.nom + (x.actif ? ' : activé' : ' : coupé')); api.rafraichir(); })); }))), h('p', { class: 'discret', text: 'Toi seul touches à ces interrupteurs : JARVIS ne peut pas les changer. Démo : rien n’est vraiment relié.' })));
  } });
  /* --- Machine, Voix --- */
  J.widget({ id: 'voix', titre: 'Voix', aide: 'Écouter et parler.', page: function (el) {
    var v = api.d.voix;
    function inter(cle, nom, detail) { return ligne(nom, detail, bascule(nom, v[cle], function () { v[cle] = !v[cle]; api.journal('voix', nom + (v[cle] ? ' : activé' : ' : coupé')); api.rafraichir(); })); }
    el.appendChild(h('div', { class: 'etroit' }, h('section', { class: 'brique' }, liste([inter('ecoute', 'Répondre au mot « Jarvis »', 'L’écoute reste sur le PC'), inter('lire', 'Lire les réponses à voix haute', 'Une voix locale'), ligne('Sensibilité', 'Plus haute : il entend de plus loin', api.choixVue([['basse', 'Basse'], ['normale', 'Normale'], ['haute', 'Haute']], v.sensibilite, function (x) { v.sensibilite = x; api.rafraichir(); }, 'Sensibilité'))])), h('p', { class: 'discret', text: 'Démo : le micro n’est jamais ouvert.' })));
  } });
  /* --- Machine, Diagnostic --- */
  var enCours = 0;
  J.widget({ id: 'diagnostic', titre: 'Diagnostic', aide: 'Tout va-t-il bien ?', page: function (el) {
    var l = api.d.diagnostic, mal = l.filter(function (x) { return x.etat !== 'bon'; });
    el.appendChild(h('div', { class: 'etroit' }, h('p', { class: 'grand-titre', text: enCours ? 'Je vérifie…' : mal.length ? api.pluriel(mal.length, 'point à voir', 'points à voir') : 'Tout va bien' }), h('section', { class: 'brique' }, liste(l.map(function (x, i) { var fait = !enCours || i < enCours - 1; return ligne(x.nom, fait ? x.texte : 'en cours', h('span', { class: 'l-valeur', text: fait ? x.etat : '' }), fait && x.etat !== 'bon'); }))),
      h('div', { class: 'barre-actions' }, h('button', { class: 'btn', type: 'button', text: 'Vérifier maintenant', disabled: !!enCours, onclick: function () {
        enCours = 1; J.rafraichir();
        var m = setInterval(function () { enCours++; if (enCours > l.length + 1) { enCours = 0; clearInterval(m); api.journal('diagnostic', 'Diagnostic refait'); } if (J.vue().indexOf('a-machine') === 0) J.rafraichir(); }, 220);
      } }))));
  } });

  /* --- Entreprise, Business : une structure prête, éteinte --- */
  J.widget({ id: 'business', titre: 'Business', aide: 'Prêt, mais éteint.', page: function (el) {
    var b = api.d.business, n = b.etapes.filter(function (x) { return x.faite; }).length;
    el.appendChild(h('div', { class: 'briques' }, J.rendreBrique({ id: 'biz-ou', type: 'anneau', titre: 'Avant d’allumer', donnees: { valeur: n, max: b.etapes.length, texte: 'étapes sur ' + b.etapes.length } }),
      J.rendreBrique({ id: 'biz-faire', type: 'cases', titre: 'Les étapes', largeur: 2, donnees: { lignes: b.etapes.map(function (x) { return { x: x, texte: x.titre, faite: x.faite }; }), cocher: function (y) { y.x.faite = !y.x.faite; api.rafraichir(); } } }), h('p', { class: 'discret l3', text: 'Éteint : rien n’est vendu, rien n’est dépensé.' })));
  } });

  /* --- Entreprise, Projets --- */
  J.widget({ id: 'projets', titre: 'Projets', aide: 'Tous mes projets.', page: function (el) {
    var l = api.d.projets;
    el.appendChild(h('div', { class: 'briques' }, l.map(function (p) {
      var a = J.avancement(p).pct, reste = p.taches.filter(function (t) { return !t.faite; });
      return h('button', { class: 'brique brique-clic', type: 'button', onclick: function () { J.naviguer('#a-' + p.id); } }, h('h2', { text: p.nom }), J.trace.toile(function (w, H) { return J.dessinsBase.anneau(w, H, { valeur: a }); }, 120), h('p', { class: 'dit centre', text: reste.length ? 'Ensuite : ' + reste[0].titre.charAt(0).toLowerCase() + reste[0].titre.slice(1) : 'Rien à faire' }));
    }), h('section', { class: 'brique' }, h('h2', { text: 'Un nouveau projet' }), h('p', { class: 'dit', text: 'Dis-le en une phrase :' }), h('button', { class: 'puce', type: 'button', text: 'crée un projet Vente en ligne', onclick: function () { J.envoyer('crée un projet Vente en ligne'); } }))));
  } });

  /* --- Contrôle, Changements : tout ce que l'agent a modifié --- */
  J.widget({ id: 'changements', titre: 'Changements', aide: 'Ce que JARVIS a modifié.', page: function (el) {
    var l = J.entretien.pile().reverse(), c = J.v5().corbeille;
    el.appendChild(h('div', { class: 'briques deux' }, h('section', { class: 'brique' }, h('h2', { text: 'Derniers changements' }), l.length ? liste(l.map(function (x, i) { return ligne(x.titre, api.jourMoyen(api.jourDe(x.t)) + ', ' + api.heure(x.t), i ? null : h('button', { class: 'btn petit', type: 'button', text: 'Annuler', onclick: function () { J.entretien.annuler(); } })); })) : h('p', { class: 'vide', text: 'Rien à annuler. Tout ce que tu demandes à JARVIS apparaîtra ici.' })),
      h('section', { class: 'brique' }, h('h2', { text: 'Corbeille' }), c.length ? liste(c.map(function (x) { var n = x.nom || (x.projet && x.projet.nom) || (x.fiche && x.fiche.nom) || 'Élément'; return ligne(n, 'Supprimé ' + api.jourMoyen(api.jourDe(x.t)).toLowerCase(), h('button', { class: 'btn petit', type: 'button', text: 'Remettre', onclick: function () { J.envoyer('remets ' + n); } })); })) : h('p', { class: 'vide', text: 'Vide.' }))));
  } });
})();
