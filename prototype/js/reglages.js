/* =====================================================================
   JARVIS · Personnaliser (#reglages) et Demander un widget (#atelier)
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

  /* ---------------- Personnaliser ---------------- */
  J.vues.reglages = {
    titre: 'Personnaliser',
    rendre: function (el) {
      var d = api.d;
      var tous = J.tousLesWidgets();

      // (1) Données d'exemple : oui / non (chaque mode garde ses données à part)
      var demo = J.enDemo();
      var pDemo = api.panneau("Données d'exemple", demo ? 'actives' : 'coupées',
        h('p', { class: 'texte-aide', style: 'margin:0 0 12px', text: 'Des données inventées pour voir à quoi ça ressemble.' }),
        h('div', { class: 'choix', role: 'group', 'aria-label': "Données d'exemple", id: 'choix-demo' }, [[true, 'Oui'], [false, 'Non']].map(function (o) {
          return h('button', { class: 'btn' + (o[0] === demo ? ' actif' : ''), type: 'button', text: o[1], 'data-demo': String(o[0]), 'aria-pressed': String(o[0] === demo), onclick: function () { J.changerMode(o[0]); } });
        })),
        h('p', { class: 'texte-aide', style: 'margin:12px 0 0', text: demo ? 'Tes vraies données restent à part.' : 'Tu vois tes vraies données.' }));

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
          h('button', { class: 'btn discret', type: 'button', text: 'Tout retirer', onclick: function () { d.widgets = []; api.journal('widget', 'Tous les widgets retirés'); api.rafraichir(); } }),
          h('button', { class: 'btn discret', type: 'button', text: 'Demander un widget', onclick: function () { J.naviguer('#atelier'); } }),
          h('button', { class: 'btn discret', type: 'button', text: 'Galerie des modèles', id: 'lien-galerie', onclick: function () { J.naviguer('#modeles'); } })),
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
      var pDonnees = api.panneau('Mes données', J.enDemo() ? "données d'exemple" : 'dans ce navigateur',
        h('p', { class: 'texte-aide', style: 'margin:0 0 12px', text: 'Tout reste sur cet appareil. Rien n’est envoyé.' }),
        bloquee ? h('p', { class: 'message-attention', text: 'Le navigateur bloque la sauvegarde automatique.' }) : null,
        h('div', { class: 'formulaire' },
          h('button', { class: 'btn', type: 'button', text: 'Exporter', onclick: function () {
            telecharger((J.enDemo() ? 'jarvis-exemples-' : 'jarvis-sauvegarde-') + api.auj() + '.json', JSON.stringify(api.d, null, 2));
            dMsg.className = 'message-ok'; dMsg.textContent = 'Sauvegarde téléchargée.';
          } }),
          h('button', { class: 'btn', type: 'button', text: 'Importer', onclick: function () { fichier.value = ''; fichier.click(); } }),
          h('button', { class: 'btn', type: 'button', text: 'Copier les données', onclick: function () {
            copier(JSON.stringify(api.d)).then(function (ok) { dMsg.className = ok ? 'message-ok' : 'message-attention'; dMsg.textContent = ok ? 'Données copiées.' : 'Copie impossible ici.'; });
          } }),
          api.boutonConfirme('Tout effacer', "Confirmer l'effacement", function () { J.toutEffacer(); })),
        fichier, dMsg);

      api.page(el, { scene: h('div', { class: 'page-cote' }, pDemo, pWidgets), cote: [pSimple, pToi, pStyle, pInit, pDonnees].filter(Boolean) });
    }
  };

  /* ---------------- Demander un widget (atelier) ---------------- */
  function fabriquerPrompt(description) {
    var desc = description.trim() || '(décris ton widget ici)';
    return [
      'Dépôt GitHub : Kaydzp19/JARVIS, branche prototype-hud-v4, dossier prototype/.',
      '',
      'Je veux un nouveau widget pour mon interface JARVIS :',
      '« ' + desc + ' »',
      '',
      'Marche à suivre :',
      '1. Lis prototype/LISEZMOI.md, section « Ajouter un widget ».',
      '2. Prends exemple sur prototype/widgets/taches.js.',
      '3. Crée un seul fichier prototype/widgets/<id>.js et ajoute une ligne <script> dans prototype/index.html.',
      '',
      'Règles :',
      '- Titre de 3 mots maximum, aide de 8 mots maximum, phrases courtes, en français simple.',
      '- État vide honnête (par exemple « Aucune valeur. Ajouter »).',
      '- Données d\'exemple inventées, sans nom réel : ajoute-les dans prototype/js/demo.js.',
      '- Aucune ressource externe, aucune bibliothèque, aucune requête réseau.',
      '- Style commun : api.panneau, api.holo, api.chiffres, api.jauges, api.analyse.',
      '- En vraies données, n\'affiche que ce que j\'ai saisi.',
      '',
      'Vérifie l\'affichage en 1440 × 900 et en 1920 × 1080, puis fais un commit en français et un push sur prototype-hud-v4.'
    ].join('\n');
  }
  J.vues.atelier = {
    titre: 'Demander un widget',
    rendre: function (el) {
      var champ = h('textarea', { rows: '4', maxlength: '600', placeholder: 'Par exemple : suivre les verres d’eau bus chaque jour', id: 'atelier-description' });
      champ.value = J.descriptionAtelier || '';
      J.descriptionAtelier = '';
      var sortie = h('pre', { class: 'prompt', id: 'atelier-prompt' });
      var msg = h('div', { class: 'message-ok', 'aria-live': 'polite' });
      function maj() { sortie.textContent = fabriquerPrompt(champ.value); }
      champ.addEventListener('input', maj); maj();
      api.page(el, {
        scene: api.panneau('Décris ton widget', null, api.champ('Ton idée, en une ou deux phrases', champ, 'large'),
          h('p', { class: 'texte-aide', text: 'Plus tard, sur ton PC, l’agent Développeur de JARVIS le fera seul. Tu valideras d’un tap.' })),
        cote: [api.panneau('Prompt pour Claude Code', 'mis à jour en direct', sortie,
          h('div', { class: 'formulaire', style: 'margin-top:12px' }, h('button', { class: 'btn plein', type: 'button', text: 'Copier le prompt', onclick: function () {
            copier(sortie.textContent).then(function (ok) { msg.className = ok ? 'message-ok' : 'message-attention'; msg.textContent = ok ? 'Prompt copié.' : 'Copie impossible ici. Sélectionne le texte.'; });
          } })), msg)],
        bas: J.panneauDemandesAtelier ? [J.panneauDemandesAtelier(api)] : []
      });
    }
  };
})();
