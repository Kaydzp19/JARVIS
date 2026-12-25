/* =====================================================================
   JARVIS · Personnaliser (#reglages)
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;

  /* Télécharge un fichier depuis le navigateur */
  function telecharger(nom, texte) {
    var url = URL.createObjectURL(new Blob([texte], { type: 'application/json' }));
    var a = h('a', { href: url, download: nom });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
  /* Copie un texte (presse-papiers, avec une solution de secours) */
  function copier(texte) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texte).then(function () { return true; }, function () { return secours(); });
    return Promise.resolve(secours());
    function secours() {
      var t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = texte; document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      t.remove(); return ok;
    }
  }
  J.copier = copier;

  /* Une ligne « dossier : oui / non » par dossier du coffre */
  var liens = null;
  function lireLiens() { return window.Pont.appeler('liens_claude').then(function (x) { liens = x; if (J.vue() === 'reglages') J.rafraichir(); }, function () {}); }
  function bascule(nom, on, fn) {
    return h('button', { class: 'btn petit' + (on ? ' actif' : ''), type: 'button', 'aria-pressed': String(on), text: nom, onclick: fn });
  }
  function remplirProjets(pProjets, pClaude) {
    var m = J.memoire(), dossiers = m.branches.map(function (b) { return b.nom; }).filter(function (n) { return n !== 'Libre'; });
    var vide = h('p', { class: 'texte-aide', text: 'Aucun dossier de notes pour l’instant.' });
    function rate(e) { J.dire(String(e), 9000); }
    pProjets.appendChild(dossiers.length ? h('div', { class: 'choix', id: 'choix-projets' }, dossiers.filter(function (n) { return !/^(projets|projects|jarvis)$/i.test(n); }).map(function (n) {
      var on = m.projets.some(function (p) { return p.dossier === n; });
      return bascule(n, on, function () {
        window.Pont.appeler('projets_regler', { projets: on ? m.projets.filter(function (p) { return p.dossier !== n; }) : m.projets.concat([{ nom: n, dossier: n }]) }).then(J.majMemoire, rate);
      });
    })) : vide);
    if (m.entre_projets) pProjets.appendChild(h('p', { class: 'texte-aide', text: api.pluriel(m.entre_projets, 'lien écrit entre deux projets est ignoré.', 'liens écrits entre deux projets sont ignorés.') }));
    if (!liens) { lireLiens(); return; }
    pClaude.appendChild(h('div', { class: 'choix' }, liens.logiciels.map(function (l) {
      return l.installe ? h('button', { class: 'btn', type: 'button', text: (l.relie ? 'Débrancher ' : 'Brancher ') + l.nom, onclick: function () {
        window.Pont.appeler('relier_claude', { logiciel: l.id, actif: !l.relie }).then(function (r) { J.dire(r.message, 12000); lireLiens(); }, rate);
      } }) : h('span', { class: 'texte-aide', text: l.nom + ' : pas installé.' });
    })));
    pClaude.appendChild(h('div', { class: 'choix', id: 'choix-partages', style: 'margin-top:12px' }, dossiers.map(function (n) {
      var on = liens.partages.indexOf(n) >= 0;
      return bascule(n, on, function () {
        window.Pont.appeler('partager_avec_claude', { dossiers: on ? liens.partages.filter(function (x) { return x !== n; }) : liens.partages.concat([n]) }).then(lireLiens, rate);
      });
    })));
    if (!liens.partages.length) pClaude.appendChild(h('p', { class: 'texte-aide', text: 'Rien n’est partagé.' }));
  }

  /* ---------------- Personnaliser ---------------- */
  J.vues.reglages = {
    titre: 'Personnaliser',
    rendre: function (el) {
      var d = api.d;
      var tous = J.tousLesWidgets();

      // (1) L'IA : modèle local, Claude, part de forfait
      var x = J.ia, pIa;
      if (!x) { pIa = api.panneau('L’IA', null, h('p', { class: 'texte-aide', text: 'Pas de réponse de l’application.' })); J.majIa().then(function (y) { if (y && J.vue() === 'reglages') J.rafraichir(); }); }
      else {
        var fModele = h('select', { id: 'ia-modele', onchange: function () { J.reglerIa({ modele_local: fModele.value }).then(J.rafraichir); } },
          [h('option', { value: '', text: 'Le meilleur de l’examen' })].concat(x.modeles.map(function (m) { return h('option', { value: m.nom, text: m.nom }); })));
        fModele.value = x.reglages.modele_local;
        var fPart = h('input', { type: 'number', min: '0', max: '50', step: '1', value: String(x.reglages.part_forfait), onchange: function () { J.reglerIa({ part_forfait: Math.max(0, Math.min(50, parseFloat(fPart.value) || 0)) }).then(J.rafraichir); } });
        var fSemaine = h('input', { type: 'number', min: '1', max: '1000', step: '1', value: String(x.reglages.semaine_estimee), onchange: function () { J.reglerIa({ semaine_estimee: Math.max(1, parseFloat(fSemaine.value) || 20) }).then(J.rafraichir); } });
        var f = x.forfait;
        pIa = api.panneau('L’IA', x.modele || 'aucun modèle',
          h('div', { class: 'formulaire' }, api.champ('Modèle local', fModele, 'large'), api.champ('Part du forfait (%)', fPart, 'court'), api.champ('Semaine estimée', fSemaine, 'court')),
          h('div', { style: 'margin-top:12px' }, api.jauges([['Part de JARVIS cette semaine', f.pourcent, Math.round(f.pourcent) + ' %', f.palier >= 80]]
            .concat(f.forfait.semaine == null ? [] : [['Tout ton forfait, semaine', f.forfait.semaine, Math.round(f.forfait.semaine) + ' %', f.forfait.semaine >= x.reglages.reserve_kayd]]))),
          h('p', { class: 'texte-aide', text: 'La taille du forfait n’est pas publique : « Semaine estimée » (en équivalent dollars, rien n’est facturé) règle le calcul. À 80 %, Claude n’est plus appelé tout seul ; à 100 %, plus du tout.' }),
          f.coupe ? h('div', {}, h('p', { class: 'message-attention', text: 'Claude est coupé : des crédits payants semblaient utilisés.' }), h('button', { class: 'btn', type: 'button', text: 'J’ai vérifié, réactiver', onclick: function () { window.Pont.appeler('claude_rouvrir').then(J.majIa).then(J.rafraichir); } })) : null,
          h('button', { class: 'btn', type: 'button', text: 'Premier lancement', onclick: function () { J.naviguer('#premier'); } }));
      }

      // (2) Widgets de l'accueil
      var actifs = d.widgets.map(api.trouverWidget).filter(Boolean);
      var inactifs = tous.filter(function (w) { return d.widgets.indexOf(w.id) < 0; });
      var liste = h('ul', { class: 'liste' });
      actifs.forEach(function (w, i) {
        liste.appendChild(h('li', { 'data-widget': w.id },
          h('span', { class: 'lt' }, h('b', { text: w.titre }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: w.aide })),
          h('button', { class: 'btn petit discret', type: 'button', 'aria-label': 'Monter ' + w.titre, text: '↑', disabled: i === 0, onclick: function () { deplacer(i, -1); } }),
          h('button', { class: 'btn petit discret', type: 'button', 'aria-label': 'Descendre ' + w.titre, text: '↓', disabled: i === actifs.length - 1, onclick: function () { deplacer(i, 1); } }),
          h('button', { class: 'btn petit', type: 'button', text: 'Retirer', onclick: function () { api.retirerWidget(w.id); api.rafraichir(); } })));
      });
      inactifs.forEach(function (w) {
        liste.appendChild(h('li', { 'data-widget': w.id },
          h('span', { class: 'lt' }, h('span', { text: w.titre }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: w.aide })),
          h('button', { class: 'btn petit plein', type: 'button', text: 'Ajouter', onclick: function () { api.ajouterWidget(w.id); api.rafraichir(); } })));
      });
      function deplacer(i, sens) {
        var j = i + sens, ids = d.widgets.filter(function (id) { return api.trouverWidget(id); });
        var tmp = ids[i]; ids[i] = ids[j]; ids[j] = tmp; d.widgets = ids;
        api.journal('widget', 'Ordre des widgets changé'); api.rafraichir();
      }
      var pWidgets = api.panneau("Widgets de l'accueil", actifs.length + ' / ' + tous.length + ' actifs',
        h('div', { class: 'formulaire', style: 'margin-bottom:10px' },
          h('button', { class: 'btn', type: 'button', text: 'Tout ajouter', id: 'tout-ajouter', onclick: function () { tous.forEach(function (w) { api.ajouterWidget(w.id); }); api.rafraichir(); } }),
          h('button', { class: 'btn discret', type: 'button', text: 'Tout retirer', onclick: function () { d.widgets = []; api.journal('widget', 'Tous les widgets retirés'); api.rafraichir(); } })),
        liste);

      // (3) Créer un widget simple
      var cTitre = h('input', { type: 'text', maxlength: '24', placeholder: 'Par exemple : Pas', required: true });
      var cAide = h('input', { type: 'text', maxlength: '48', placeholder: 'Ce que tu suis' });
      var cUnite = h('input', { type: 'text', maxlength: '8', placeholder: 'pas, km, €' });
      var cMsg = h('div', { class: 'message-ok', 'aria-live': 'polite' });
      var pSimple = api.panneau('Créer un widget simple', null,
        h('p', { class: 'texte-aide', style: 'margin:0 0 12px', text: 'Il suit un nombre au fil des jours.' }),
        h('form', { class: 'formulaire', onsubmit: function (e) {
          e.preventDefault();
          var titre = cTitre.value.trim();
          if (!titre) { cTitre.focus(); return; }
          var c = { id: api.uid(), titre: api.couper(titre, 24), aide: cAide.value.trim() || 'Suit un nombre.', unite: cUnite.value.trim(), valeurs: [] };
          d.compteurs.push(c);
          api.ajouterWidget('c-' + c.id);
          api.rafraichir();
        } },
          api.champ('Titre', cTitre), api.champ('Aide', cAide), api.champ('Unité', cUnite, 'court'),
          h('button', { class: 'btn plein', type: 'submit', text: 'Créer' })), cMsg);

      // (3 bis) Projets scellés, et ce que Claude peut lire
      var pProjets = api.panneau('Projets', null, h('p', { class: 'texte-aide', text: 'Un projet est un dossier scellé : ses notes ne se lient pas à celles d’un autre projet. Les dossiers rangés dans « Projets » le sont déjà.' }));
      var pClaude = api.panneau('Claude, Gemini et tes notes', null, h('p', { class: 'texte-aide', text: 'Claude Desktop, Claude Code et Gemini CLI peuvent chercher dans les dossiers cochés, et te proposer des notes. Ils sont en ligne : coche seulement ce qui peut quitter ton PC. Les notes sensibles n’y vont jamais.' }));
      remplirProjets(pProjets, pClaude);

      // (4) Toi et ton assistant
      var fPrenom = h('input', { type: 'text', maxlength: '30', value: d.prenom, autocomplete: 'given-name' });
      var fNom = h('input', { type: 'text', maxlength: '16', value: d.assistant });
      var fMsg = h('div', { class: 'message-ok', 'aria-live': 'polite' });
      var pToi = api.panneau('Toi et ton assistant', null,
        h('form', { class: 'formulaire', onsubmit: function (e) {
          e.preventDefault();
          d.prenom = fPrenom.value.trim();
          d.assistant = fNom.value.trim() || 'JARVIS';
          api.journal('réglage', 'Noms mis à jour'); api.rafraichir();
        } },
          api.champ('Ton prénom', fPrenom), api.champ("Nom de l'assistant", fNom),
          h('button', { class: 'btn plein', type: 'submit', text: 'Enregistrer' })), fMsg);

      // (5) Effets : balayage, qualité de la sphère, petites capitales
      function choix(nom, options, actuel, rappel, id) {
        return h('div', { class: 'champ' }, h('span', { text: nom }),
          h('div', { class: 'choix', role: 'group', 'aria-label': nom, id: id }, options.map(function (o) {
            return h('button', { class: 'btn' + (o[0] === actuel ? ' actif' : ''), type: 'button', text: o[1], 'data-valeur': String(o[0]), 'aria-pressed': String(o[0] === actuel), onclick: function () { rappel(o[0]); } });
          })));
      }
      function changerStyle(cle, v, quoi) { d.style[cle] = v; J.appliquerStyle(); api.journal('réglage', quoi); api.rafraichir(); }
      var cBleu = h('input', { type: 'color', value: TEINTE.hex.bleu, 'aria-label': 'Couleur principale' }), cOrange = h('input', { type: 'color', value: TEINTE.hex.orange, 'aria-label': 'Couleur de l’activité' }), cJaune = h('input', { type: 'color', value: TEINTE.hex.jaune, 'aria-label': 'Couleur des alertes' });
      var pAspect = api.panneau('Apparence', null, h('div', { class: 'formulaire effets' },
        choix('Langue', [['fr', 'Français'], ['en', 'English']], d.style.langue === 'en' ? 'en' : 'fr', function (v) { d.style.langue = v; J.reglerIa({ langue: v }).then(J.rouvrir, J.rouvrir); }, 'choix-langue'),
        choix('Taille du texte', [['normal', 'Normale'], ['grand', 'Grande'], ['tres-grand', 'Très grande']], d.style.texte || 'normal', function (v) { changerStyle('texte', v, 'Taille du texte changée'); }, 'choix-texte'),
        choix('Densité', [['serree', 'Serrée'], ['normale', 'Normale'], ['aeree', 'Aérée']], d.style.espace || 'normale', function (v) { changerStyle('espace', v, 'Densité changée'); }, 'choix-densite'),
        choix('Style de la sphère', [['classique', 'Classique'], ['fine', 'Fine'], ['constellation', 'Constellation'], ['lumineuse', 'Lumineuse']], d.style.sphere || 'classique', function (v) { changerStyle('sphere', v, 'Style de la sphère changé'); }, 'choix-sphere')),
        h('div', { class: 'formulaire couleurs', style: 'margin-top:12px' }, api.champ('Principale', cBleu, 'court'), api.champ('Activité', cOrange, 'court'), api.champ('Alertes', cJaune, 'court'),
          h('button', { class: 'btn', type: 'button', id: 'couleurs-garder', text: 'Appliquer les couleurs', onclick: function () { d.style.couleurs = { bleu: TEINTE.lisible(cBleu.value), orange: TEINTE.lisible(cOrange.value), jaune: TEINTE.lisible(cJaune.value) }; J.rouvrir(); } }),
          h('button', { class: 'btn discret', type: 'button', text: 'Couleurs d’origine', onclick: function () { delete d.style.couleurs; J.rouvrir(); } })),
        h('p', { class: 'texte-aide', text: 'Une couleur trop sombre est éclaircie pour rester lisible. La langue et les couleurs rouvrent la page.' }));
      var pStyle = api.panneau('Effets', null, h('div', { class: 'formulaire effets' },
        choix('Lignes de balayage', [[true, 'Oui'], [false, 'Non']], d.style.balayage !== false, function (v) { changerStyle('balayage', v, 'Balayage changé'); }, 'choix-balayage'),
        choix('Qualité de la sphère', [['auto', 'Auto'], ['legere', 'Légère'], ['pleine', 'Pleine']], d.style.qualite || 'auto', function (v) { changerStyle('qualite', v, 'Qualité changée'); }, 'choix-qualite'),
        choix('Petites capitales', [[true, 'Oui'], [false, 'Non']], d.style.capitales !== false, function (v) { changerStyle('capitales', v, 'Capitales changées'); }, 'choix-capitales')),
        h('p', { class: 'texte-aide', style: 'margin:12px 0 0', text: 'Auto allège la sphère si ça rame.' }));

      // (5 bis) Initiatives : les petites idées ajoutées en plus (INITIATIVES.md), chacune coupable
      var pInit = J.INITIATIVES ? api.panneau('Initiatives', J.INITIATIVES.filter(function (x) { return J.initiativeActive(x.id); }).length + ' / ' + J.INITIATIVES.length + ' actives',
        h('div', { class: 'formulaire effets' }, J.INITIATIVES.map(function (x) {
          var on = J.initiativeActive(x.id);
          return h('div', { class: 'champ initiative', 'data-initiative': x.id }, h('span', { text: x.nom }),
            h('div', { class: 'choix', role: 'group', 'aria-label': x.nom, id: 'choix-init-' + x.id }, [[true, 'Oui'], [false, 'Non']].map(function (o) {
              return h('button', { class: 'btn' + (o[0] === on ? ' actif' : ''), type: 'button', text: o[1], 'data-valeur': String(o[0]), 'aria-pressed': String(o[0] === on), onclick: function () { J.changerInitiative(x.id, o[0]); } });
            })),
            // Un <p> et pas un <span> : « .champ > span » est le style des titres en capitales
            h('p', { class: 'texte-aide', style: 'margin:2px 0 0', text: x.aide }));
        }))) : null;

      // (6) Mes données
      var dMsg = h('div', { class: 'message-ok', 'aria-live': 'polite' });
      var fichier = h('input', { type: 'file', accept: '.json,application/json', hidden: true, id: 'import-fichier' });
      fichier.addEventListener('change', function () {
        var f = fichier.files && fichier.files[0];
        if (!f) return;
        var lecteur = new FileReader();
        lecteur.onload = function () {
          var o = null;
          try { o = JSON.parse(lecteur.result); } catch (e) { o = null; }
          if (!J.estSauvegarde(o)) { dMsg.className = 'message-attention'; dMsg.textContent = "Ce fichier n'est pas une sauvegarde JARVIS."; return; }
          J.remplacerDonnees(o);
        };
        lecteur.readAsText(f);
      });
      var bloquee = J.sauvegardeBloquee();
      var pDonnees = api.panneau('Mes données', 'sur ce PC',
        h('p', { class: 'texte-aide', style: 'margin:0 0 12px', text: 'Tout est dans le dossier JARVIS de Windows, avec une sauvegarde par jour (30 gardées).' }),
        bloquee ? h('p', { class: 'message-attention', text: 'La sauvegarde a échoué. JARVIS réessaie.' }) : null,
        h('div', { class: 'formulaire' },
          h('button', { class: 'btn', type: 'button', text: 'Exporter', onclick: function () {
            telecharger('jarvis-sauvegarde-' + api.auj() + '.json', JSON.stringify(api.d, null, 2));
            dMsg.className = 'message-ok'; dMsg.textContent = 'Sauvegarde téléchargée.';
          } }),
          h('button', { class: 'btn', type: 'button', text: 'Importer', onclick: function () { fichier.value = ''; fichier.click(); } }),
          h('button', { class: 'btn', type: 'button', text: 'Copier les données', onclick: function () {
            copier(JSON.stringify(api.d)).then(function (ok) { dMsg.className = ok ? 'message-ok' : 'message-attention'; dMsg.textContent = ok ? 'Données copiées.' : 'Copie impossible ici.'; });
          } }),
          api.boutonConfirme('Tout effacer', "Confirmer l'effacement", function () { J.toutEffacer(); })),
        fichier, dMsg);

      api.page(el, { scene: h('div', { class: 'page-cote' }, pIa, pWidgets), cote: [pProjets, pClaude, pSimple, pToi, pAspect, pStyle, pInit, pDonnees].filter(Boolean) });
    }
  };

})();
