/* =====================================================================
   JARVIS · Réglages (#reglages, « ouvre les réglages »)
   Les widgets, leur taille et leur place se changent d'une phrase, ou dans l'Atelier.
   Les modèles sont dans Modèles ; les comptes et les partages dans Connexions.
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

  function rate(e) { J.dire(String(e), 9000); }
  function vers(texte, ou, id) { return h('button', { class: 'btn', type: 'button', id: id, text: texte, onclick: function () { J.naviguer(ou); } }); }

  J.vues.reglages = {
    titre: 'Réglages',
    rendre: function (el) {
      var d = api.d;

      // (1) Ce qui se règle ailleurs
      var pPhrases = api.panneau('Changer l’accueil', 'd’une phrase', h('div', { class: 'choix' }, ['crée un projet Vente en ligne', 'fais-moi un widget Pas du jour', 'texte plus grand', 'annule'].map(function (x) {
        return h('button', { class: 'puce', type: 'button', text: x, onclick: function () { J.envoyer(x); } });
      })), h('div', { class: 'choix', style: 'margin-top:14px' }, vers('Modèles', '#a-modeles', 'lien-modeles'), vers('Connexions', '#a-connexions', 'lien-connexions'), vers('Mon équipe', '#a-equipe', 'lien-equipe'), vers('Atelier', '#a-atelier', 'lien-atelier'), J.brique('hologrammes') ? vers('Hologrammes', '#hologramme', 'lien-hologrammes') : null));

      // (2) Dossiers scellés : leurs notes ne se mélangent pas
      var m = J.memoire(), dossiers = m.branches.map(function (b) { return b.nom; }).filter(function (n) { return n !== /* langue:non */'Libre'/* langue:oui */ && !/^(projets|projects|jarvis)$/i.test(n); });
      var pProjets = !J.brique('memoire') || !dossiers.length ? null : api.panneau('Dossiers scellés', null, h('p', { class: 'texte-aide', text: 'Un dossier scellé est un projet : ses notes ne se lient pas à celles d’un autre. Les dossiers rangés dans « Projets » le sont déjà.' }),
        h('div', { class: 'choix', id: 'choix-projets' }, dossiers.map(function (n) {
          var on = m.projets.some(function (p) { return p.dossier === n; });
          return h('button', { class: 'btn petit' + (on ? ' actif' : ''), type: 'button', 'aria-pressed': String(on), text: n, onclick: function () { window.Pont.appeler('projets_regler', { projets: on ? m.projets.filter(function (p) { return p.dossier !== n; }) : m.projets.concat([{ nom: n, dossier: n }]) }).then(J.majMemoire, rate); } });
        })), m.entre_projets ? h('p', { class: 'texte-aide', text: api.pluriel(m.entre_projets, 'lien écrit entre deux projets est ignoré.', 'liens écrits entre deux projets sont ignorés.') }) : null);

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
        choix('Taille du texte', [[1, 'Normale'], [1.12, 'Grande'], [1.25, 'Très grande']], d.style.texte || 1, function (v) { changerStyle('texte', v, 'Taille du texte changée'); }, 'choix-texte'),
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

      // (5 bis) Initiatives : les petites idées ajoutées en plus (js/initiatives.js), chacune coupable
      var pInit = J.INITIATIVES ? api.panneau('Petits plus', J.INITIATIVES.filter(function (x) { return J.initiativeActive(x.id); }).length + ' / ' + J.INITIATIVES.length + ' actives',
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
          dMsg.className = 'pile'; dMsg.textContent = '';
          dMsg.appendChild(h('p', { class: 'message-attention', text: 'Ce fichier remplace tes tâches, tes projets et ton accueil : ' + api.pluriel((o.taches || []).length, 'tâche', 'tâches') + ' et ' + api.pluriel((o.projets || []).length, 'projet', 'projets') + ' dedans. Tes notes ne changent pas.' }));
          dMsg.appendChild(h('div', { class: 'choix' }, h('button', { class: 'btn plein', type: 'button', id: 'import-oui', text: 'Oui, remplacer', onclick: function () { J.remplacerDonnees(o); J.dire('Remplacé.'); } }), h('button', { class: 'btn discret', type: 'button', text: 'Annuler', onclick: function () { dMsg.textContent = ''; } })));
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

      api.page(el, { scene: h('div', { class: 'page-cote' }, pAspect, pStyle, pInit), cote: [pPhrases, J.panneauAvis && J.panneauAvis(api), pToi, pProjets, pDonnees].filter(Boolean) });
    }
  };
})();
