/* =====================================================================
   WIDGET « Développeur » : du code sur une branche à part, et ce qu'il fabrique (widgets, pages, apparence).
   Un widget fabriqué vit dans un bac isolé : ni réseau, ni fichiers, ni accès à cette page.
   Il reçoit seulement quelques nombres (voir donnees()) et peut écrire sur sa carte.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, etat = null, etape = '', cartes = {};
  var ui = { texte: '', endroit: 'Widget', apercu: null, diff: null, essai: null };
  var TESTS = [['aucun', 'Aucun test'], ['cargo', 'cargo test'], ['npm', 'npm test'], ['pytest', 'pytest']];

  function adresse(id, n) { return (window.__BAC__ || (/Windows/.test(navigator.userAgent) ? 'http://bac.localhost' : 'bac://localhost')) + '/' + id + '/' + n; }
  function voir() { if (J.vue() === 'w-developpeur' || J.vue() === 'accueil') J.rafraichir(); }
  function lire() {
    return Pont.appeler('developpeur').then(function (x) {
      etat = x;
      if (!ui.essai) habiller(x.apparence);
      installes();
      voir();
    }, function () {});
  }
  function rate(e) { J.dire(String(e), 12000); return lire(); }
  function geste(g) { return Pont.appeler('developpeur_geste', { geste: g }).then(function (r) { return lire().then(function () { return r; }); }, rate); }

  /* --- L'apparence : une feuille ajoutée à la fin --- */
  function habiller(css) {
    var s = document.getElementById('apparence');
    if (!s) { s = document.createElement('style'); s.id = 'apparence'; document.head.appendChild(s); }
    s.textContent = css || '';
  }
  /* Rien d'important ne doit disparaître : STOP visible et au premier plan, le champ, un texte lisible */
  function essayerApparence(css) {
    var avant = document.getElementById('apparence').textContent, l = [];
    habiller(css);
    var stop = document.getElementById('btn-stop'), b = stop.getBoundingClientRect(), dessus = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), s = getComputedStyle(stop);
    if (b.width < 40 || b.height < 24 || s.visibility === 'hidden' || +s.opacity < 0.5 || !dessus || !stop.contains(dessus)) l.push('Le bouton STOP n’est plus visible.');
    if (parseFloat(getComputedStyle(document.body).fontSize) < 16) l.push('Le texte passe sous 16 px.');
    if (document.documentElement.scrollWidth > window.innerWidth + 2) l.push('La page déborde sur le côté.');
    var toile = document.querySelector('canvas'), t = toile && getComputedStyle(toile);
    if (t && (t.display === 'none' || t.visibility === 'hidden' || +t.opacity < 0.5)) l.push('La sphère n’est plus visible.');
    habiller(avant);
    return l;
  }

  /* --- Le bac --- */
  function donnees() {
    return Pont.appeler('mesure').catch(function () { return null; }).then(function (m) {
      var t = J.api.d.taches || [], c = m && m.carte;
      function n(v) { return v == null || !isFinite(v) ? null : Math.round(v); }
      return { processeur: m ? n(m.processeur) : null, memoire: m ? n(100 * m.memoire_utilisee / m.memoire_totale) : null, carte: c ? n(c.charge) : null, temperature: c ? n(c.temperature) : null,
        taches_a_faire: t.filter(function (x) { return !x.faite; }).length, taches_faites: t.filter(function (x) { return x.faite; }).length, notes: (J.api.d.notes || []).length };
    });
  }
  function bac(id, n, surMessage) {
    var f = document.createElement('iframe'), minuterie = 0;
    f.className = 'bac'; f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('referrerpolicy', 'no-referrer'); f.title = 'Widget fabriqué';
    function donner() { if (!f.isConnected) return arreter(); if (!document.hidden) donnees().then(function (d) { if (f.contentWindow) f.contentWindow.postMessage({ bac: 'donnees', d: d }, '*'); }); }
    function recu(e) {
      if (e.source !== f.contentWindow || !e.data || typeof e.data !== 'object') return;
      var x = e.data;
      if (x.bac === 'pret') { f.style.height = Math.max(120, Math.min(1600, +x.hauteur || 0) + 16) + 'px'; donner(); }
      surMessage({ bac: String(x.bac), texte: String(x.texte || '').slice(0, 300), valeur: String(x.valeur || '').slice(0, 12), unite: String(x.unite || '').slice(0, 24), ligne: String(x.ligne || '').slice(0, 80), vide: !!x.vide, large: !!x.large });
    }
    function arreter() { clearInterval(minuterie); window.removeEventListener('message', recu); f.remove(); }
    window.addEventListener('message', recu);
    minuterie = setInterval(donner, 5000);
    f.src = adresse(id, n);
    return { el: f, arreter: arreter };
  }
  /* L'essai : ouvrir la version à l'écart, 3 secondes, avec de vraies données */
  Pont.ecouter('fabrique-essai', function (x) {
    lire().then(function () {
      var f = etat.carnet.fabriques.find(function (y) { return y.id === x.id; });
      if (!f) return;
      function rendre(l) { Pont.appeler('developpeur_geste', { geste: { quoi: 'essaye', id: x.id, n: x.n, erreurs: l } }).then(lire, function () {}); }
      if (f.genre === 'apparence') { Pont.appeler('developpeur_feuille', { id: x.id, n: x.n }).then(function (css) { rendre(css ? essayerApparence(css) : ['Feuille introuvable.']); }); return; }
      var l = [], pret = false, c = bac(x.id, x.n, function (m) {
        if (m.bac === 'erreur' && l.length < 6) l.push(m.texte);
        if (m.bac === 'pret') { pret = true; if (m.vide) l.push('Rien ne s’affiche.'); if (m.large) l.push('Le contenu dépasse sur le côté à 600 px de large.'); }
      });
      c.el.className = 'bac a-l-ecart';
      document.body.appendChild(c.el);
      setTimeout(function () { c.arreter(); if (!pret) l.push('La page ne finit pas de s’ouvrir.'); rendre(l); }, 3200);
    });
  });
  Pont.ecouter('fabrique-etape', function (t) { etape = t; if (J.vue() === 'w-developpeur') { var e = document.getElementById('dev-etape'); if (e) e.textContent = t; } });
  Pont.ecouter('entreprise', function () { if (J.vue() === 'w-developpeur') lire(); });

  /* --- Les widgets gardés deviennent de vrais widgets --- */
  var connus = {};
  function installes() {
    etat.carnet.fabriques.filter(function (f) { return f.genre === 'widget'; }).forEach(function (f) {
      var id = 'fait-' + f.id;
      if (!f.active) { if (connus[f.id]) { delete connus[f.id]; J.oublierWidget(id); } return; }
      if (connus[f.id]) { connus[f.id] = f; return; }
      connus[f.id] = f;
      JARVIS.widget({
        id: id, titre: f.nom, aide: 'Fabriqué par le Développeur.', fixe: true,
        carte: function () { var c = cartes[f.id]; return c ? { valeur: c.valeur || '—', unite: c.unite, ligne: c.ligne || 'Fait maison' } : { vide: { texte: 'Fait maison.', action: 'Ouvrir' } }; },
        page: function (el, api) {
          var v = connus[f.id], c = bac(f.id, v.active, function (m) { if (m.bac === 'carte') cartes[f.id] = m; });
          el.appendChild(api.h('div', { class: 'panneau holo bac-cadre' }, c.el));
          api.surQuitter(c.arreter);
        }
      });
    });
  }
  document.addEventListener('DOMContentLoaded', lire);

  JARVIS.widget({
    id: 'developpeur', titre: 'Développeur', aide: 'Fabrique tes widgets, et code sur une branche à part.',
    info: function () { return enCours() ? 'au travail' : ''; },
    carte: function (api) {
      if (!etat) return { vide: { texte: 'Lecture en cours.' } };
      var n = etat.carnet.fabriques.filter(function (f) { return f.active; }).length, v = aRegarder().length;
      if (!n && !v && !enCours()) return { vide: { texte: 'Demande-lui un widget.', action: 'Ouvrir' } };
      return { valeur: enCours() ? 1 : v || n, unite: enCours() ? 'travail en cours' : v ? 'à regarder' : n > 1 ? 'faits maison' : 'fait maison', attention: v > 0, ligne: enCours() ? etape || 'Il travaille' : v ? 'Il attend ton avis' : 'Tout est installé' };
    },
    page: function (el, api) {
      var h = api.h;
      if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      function b(t, f, c) { return h('button', { class: 'btn petit ' + (c || ''), type: 'button', text: t, onclick: f }); }
      var k = etat.carnet, occupe = enCours();
      var ou = [[/* langue:non */'Widget'/* langue:oui */, 'Un widget ou une page'], [/* langue:non */'Apparence'/* langue:oui */, 'L’apparence de JARVIS']].concat(k.fabriques.filter(function (f) { return f.versions.length; }).map(function (f) { return [/* langue:non */'Fabrique '/* langue:oui */ + f.id, 'Changer « ' + f.nom + ' »']; }), k.projets.map(function (p) { return [/* langue:non */'Projet : '/* langue:oui */ + p.nom, 'Code : ' + p.nom]; }));
      if (!ou.some(function (o) { return o[0] === ui.endroit; })) ui.endroit = 'Widget';
      var champ = h('textarea', { rows: '3', id: 'dev-texte', 'aria-label': 'Ta demande', placeholder: ui.endroit.indexOf('Projet') === 0 ? 'Ce que le code doit faire.' : ui.endroit === 'Apparence' ? 'Un bleu plus doux, des cadres plus arrondis.' : 'Une horloge ronde avec l’heure de Tokyo.', oninput: function () { ui.texte = champ.value; } });
      champ.value = ui.texte;
      var demande = api.panneau('Ta demande', null, champ, h('div', { class: 'formulaire', style: 'margin-top:10px' },
        api.champ('Où', h('select', { id: 'dev-ou', onchange: function () { ui.endroit = this.value; J.rafraichir(); } }, ou.map(function (o) { return h('option', { value: o[0], text: o[1], selected: ui.endroit === o[0] }); }))),
        h('button', { class: 'btn plein', type: 'button', id: 'dev-demander', disabled: !!occupe, text: occupe ? 'Il travaille' : 'Fabriquer', onclick: function () { geste({ quoi: 'demander', texte: ui.texte, endroit: ui.endroit }).then(function (r) { if (r) { ui.texte = ''; etape = ''; if (J.entreprise) J.entreprise.lire().then(voir); } }); } })),
        occupe ? h('p', { class: 'phrase', id: 'dev-etape', 'aria-live': 'polite', text: etape || 'Il commence.' }) : null,
        h('p', { class: 'texte-aide', text: etat.claude ? 'Il utilise ton forfait Claude, dans la part de JARVIS. Une demande avec quelque chose de privé reste sur ton PC.' : 'Claude est coupé : l’IA de ton PC fabrique des widgets simples. Pour le code, active Claude dans Personnaliser.' }));

      var scene = [demande];
      /* L'aperçu */
      var a = ui.apercu && k.fabriques.find(function (f) { return f.id === ui.apercu.id; });
      if (a) {
        var v = a.versions.find(function (x) { return x.n === ui.apercu.n; });
        if (v) scene.push(api.panneau('Aperçu · ' + a.nom, 'version ' + v.n, apercu(a, v), v.erreurs.length ? h('p', { class: 'message-attention', text: v.erreurs.join(' ') }) : null,
          h('div', { class: 'choix', style: 'margin-top:12px' }, v.essai === 'bon' && a.active !== v.n ? b('Garder cette version', function () { garder(a, v); }, 'plein') : null, b('Fermer', function () { fermer(); }, 'discret'))));
      }
      /* Les branches de code */
      k.branches.slice().reverse().filter(function (x) { return x.ouverte; }).forEach(function (x) {
        var t = tache(x.tache);
        scene.push(api.panneau(x.projet + ' · ' + x.travail.branche, '+' + x.changements.ajouts + ' −' + x.changements.retraits, h('p', { class: 'enonce', text: t ? t.resultat.split('\n').slice(2).join('\n') : '' }),
          h('ul', { class: 'liste' }, x.changements.fichiers.slice(0, 12).map(function (f) { return h('li', {}, h('span', { class: 'lt chemin', text: f })); })),
          ui.diff === x.tache ? h('div', { class: 'diff' }, x.changements.diff.split('\n').filter(function (l) { return !/^(index |\+\+\+|---)/.test(l); }).slice(0, 600).map(function (l) { return h('div', { class: l[0] === '+' ? 'plus' : l[0] === '-' ? 'moins' : '', text: (l[0] === '+' || l[0] === '-' ? l.slice(1) : l) || ' ' }); })) : null,
          x.tests ? h('details', {}, h('summary', { class: x.tests[0] ? 'message-ok' : 'message-attention', text: x.tests[0] ? 'Tests réussis' : 'Tests ratés' }), h('pre', { class: 'diff', text: x.tests[1] })) : null,
          h('p', { class: 'texte-aide', text: 'Ton dossier n’a pas bougé. Pour l’utiliser : fusionne la branche ' + x.travail.branche + ' toi-même.' }),
          h('div', { class: 'choix' }, b(ui.diff === x.tache ? 'Cacher les changements' : 'Voir les changements', function () { ui.diff = ui.diff === x.tache ? null : x.tache; J.rafraichir(); }),
            b('Lancer les tests', function () { J.dire('Windows te demande ton accord.', 6000); geste({ quoi: 'tester', tache: x.tache }); }),
            b('C’est bon', function () { trancher(x.tache, true); }, 'plein'), b('Refuser', function () { trancher(x.tache, false); }, 'discret'))));
      });

      var faits = k.fabriques.slice().reverse().filter(function (f) { return f.versions.length; });
      api.page(el, {
        scene: h('div', { class: 'pile' }, scene),
        cote: [
          api.panneau('Fait maison', null, faits.length ? h('ul', { class: 'liste' }, faits.map(function (f) {
            var d = f.versions[f.versions.length - 1];
            return h('li', { class: 'large', 'data-fabrique': f.id }, h('span', { class: 'lt' }, h('b', { text: f.nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: (f.genre === 'apparence' ? 'Apparence' : 'Widget') + (f.active ? ' · installé, version ' + f.active : ' · pas installé') + ({ rate: ' · dernier essai raté', a_faire: ' · pas encore essayé' }[d.essai] || '') })),
              h('select', { 'aria-label': 'Version', onchange: function () { montrer(f, +this.value); } }, h('option', { value: '', text: 'Voir…' }), f.versions.slice().reverse().map(function (v) { return h('option', { value: v.n, text: 'Version ' + v.n + ({ bon: '', rate: ' (ratée)', a_faire: ' (pas essayée)' }[v.essai]) }); })),
              f.active ? b('Retirer', function () { geste({ quoi: 'activer', id: f.id, n: null }).then(function () { J.dire('Retiré. Ses versions sont gardées.'); }); }, 'discret') : null);
          })) : h('p', { class: 'texte-aide', text: 'Rien encore.' })),
          api.panneau('Projets de code', null, k.projets.length ? h('ul', { class: 'liste' }, k.projets.map(function (p) {
            return h('li', { class: 'large' }, h('span', { class: 'lt', text: p.nom }), h('select', { 'aria-label': 'Tests de ' + p.nom, onchange: function () { geste({ quoi: 'projet_regler', nom: p.nom, tests: this.value }); } }, TESTS.map(function (t) { return h('option', { value: t[0], text: t[1], selected: p.tests === t[0] }); })), b('Retirer', function () { geste({ quoi: 'projet_regler', nom: p.nom, tests: null }); }, 'discret'));
          })) : null, h('p', { class: 'texte-aide', text: 'Il travaille dans une copie, sur une branche à lui. Le code du projet est lu par Claude : jamais tes notes, ni un dépôt qui contient un secret.' }), b('Ajouter un dossier', function () { geste({ quoi: 'projet_ajouter' }); }))
        ]
      });

      function apercu(f, v) {
        if (f.genre === 'apparence') return h('p', { class: 'phrase', text: ui.essai ? 'Tu la vois en ce moment sur toute la page. Sans ton accord, elle repart dans 20 secondes.' : 'Cette version n’est pas affichée.' });
        var c = bac(f.id, v.n, function (m) { if (m.bac === 'carte') cartes[f.id] = m; });
        api.surQuitter(c.arreter);
        return h('div', { class: 'bac-cadre' }, c.el);
      }
    }
  });

  function tache(id) { var e = J.entreprise && J.entreprise.etat(); return e && e.taches.find(function (t) { return t.id === id; }); }
  function enCours() { var e = J.entreprise && J.entreprise.etat(); return e && e.taches.find(function (t) { return t.agent === 'Développeur' && (t.etat === 'en_cours' || t.etat === 'a_faire'); }); }
  function aRegarder() { var e = J.entreprise && J.entreprise.etat(); return e ? e.taches.filter(function (t) { return t.agent === 'Développeur' && t.etat === 'a_valider'; }) : []; }
  function trancher(id, bon) { if (J.entreprise) J.entreprise.geste({ quoi: 'valider', id: id, bon: bon }).then(lire); }
  function garder(f, v) {
    finEssai();
    var t = aRegarder().find(function (t) { return t.id === f.tache; }), derniere = v.n === f.versions[f.versions.length - 1].n;
    (t && derniere ? J.entreprise.geste({ quoi: 'valider', id: t.id, bon: true }) : geste({ quoi: 'activer', id: f.id, n: v.n })).then(function () { ui.apercu = null; return lire(); }).then(function () { if (f.genre === 'widget') J.api.ajouterWidget('fait-' + f.id); J.dire('Installé.'); J.rafraichir(); });
  }
  function finEssai() { if (ui.essai) { clearTimeout(ui.essai); ui.essai = null; habiller(etat.apparence); } }
  function fermer() { finEssai(); ui.apercu = null; J.rafraichir(); }
  function montrer(f, n) {
    if (!n) return;
    finEssai();
    ui.apercu = { id: f.id, n: n };
    var v = f.versions.find(function (x) { return x.n === n; });
    if (f.genre === 'apparence' && v.essai === 'bon') {
      Pont.appeler('developpeur_feuille', { id: f.id, n: n }).then(function (css) { habiller(css); ui.essai = setTimeout(function () { ui.essai = null; habiller(etat.apparence); J.dire('Ancienne apparence remise.'); voir(); }, 20000); J.rafraichir(); });
    } else J.rafraichir();
  }
})();
