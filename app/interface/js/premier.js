/* =====================================================================
   JARVIS · Premier lancement (#premier) : chaque étape a son test
   Rien n'est installé ni autorisé sans un clic ici.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, Pont = window.Pont;
  var VERROUS = [['suppression', 'Supprimer'], ['exterieur', 'Extérieur'], ['argent', 'Argent'], ['systeme', 'Système']];
  var essais = {};           // verrous essayés depuis l'ouverture
  var chantier = null;       // { texte, part } pendant un téléchargement ou un examen
  var installation = null;

  function etape(ok, titre, texte, boutons, attention) {
    return h('div', { class: 'etape' + (ok ? ' ok' : attention ? ' attention' : '') }, h('i', { 'aria-hidden': 'true' }), h('b', { text: titre }), h('p', { text: texte }), h('div', { class: 'boutons' }, boutons));
  }
  function bouton(texte, fn, plein) { return h('button', { class: 'btn petit' + (plein ? ' plein' : ''), type: 'button', text: texte, disabled: !!chantier, onclick: fn }); }
  function redessiner() { if (J.vue() === 'premier') J.rafraichir(); }
  var disques = null;
  function charger() {
    return Promise.all([Pont.appeler('fichiers').then(function (x) { disques = x; }, function () {}), J.majIa(), Pont.appeler('installation').then(function (x) { installation = x; }, function () {})]);
  }
  function gigas(o) { return api.nombre(o / 1e9, 1) + ' Go'; }

  function telecharger(liste) {
    var i = 0;
    function suivant() {
      if (i >= liste.length) { chantier = null; return J.majIa().then(redessiner); }
      var m = liste[i++], dernier = 0;
      chantier = { texte: 'Téléchargement de ' + m, part: 0 }; redessiner();
      return Pont.suivre('telecharger', { modele: m }, function (x) {
        chantier = { texte: m + ' : ' + gigas(x.recu) + ' sur ' + gigas(x.total), part: x.total ? x.recu / x.total : 0 };
        if (Date.now() - dernier > 400) { dernier = Date.now(); avancer(); }
      }).then(suivant);
    }
    suivant().catch(function (e) { chantier = null; J.dire(String(e), 12000); redessiner(); });
  }
  function examiner(liste) {
    chantier = { texte: 'Examen en français', part: 0 }; redessiner();
    Pont.suivre('examiner', { modeles: liste }, function (x) {
      if (x.examen) return;
      chantier = { texte: 'Examen de ' + x.modele + ' : ' + x.fait + ' sur ' + x.total, part: x.fait / x.total }; avancer();
    }).catch(function (e) { J.dire(String(e), 12000); }).then(function () { chantier = null; return J.majIa(); }).then(redessiner);
  }
  function avancer() {
    var t = document.getElementById('chantier-texte'), b = document.getElementById('chantier-barre');
    if (t && b && chantier) { t.textContent = chantier.texte; b.style.width = Math.round(chantier.part * 100) + '%'; }
  }
  function verrou(v) {
    Pont.appeler('essai_verrou', { verrou: v }).then(function (r) { essais[v] = r.etat; J.dire(r.message, 9000); redessiner(); }, J.dire);
  }

  J.vues.premier = {
    titre: 'Premier lancement',
    rendre: function (el) {
      var x = J.ia, d = api.d;
      if (!x || !installation) { el.appendChild(h('p', { class: 'phrase', text: 'Je regarde ce qui est installé.' })); charger().then(redessiner); return; }
      var installes = x.modeles.map(function (m) { return m.nom; });
      var manque = x.candidats.filter(function (m) { return installes.indexOf(m) < 0; });
      var examines = x.examens.map(function (e) { return e.modele; });
      var aExaminer = installes.filter(function (m) { return examines.indexOf(m) < 0 && !/embed|^bge/.test(m); });
      var coffre = J.memoire();
      var tousEssayes = VERROUS.every(function (v) { return essais[v[0]]; });

      var liste = h('div', { class: 'etapes' }, [
        etape(!!x.version, 'L’IA locale (Ollama)', x.version ? 'Ollama ' + x.version + ' répond. Tes questions restent sur ton PC.' : 'Ollama est gratuit et tourne sur ton PC. Installe-le depuis ollama.com, puis reviens ici.',
          x.version ? [] : [bouton('Ouvrir ollama.com', function () { Pont.appeler('ouvrir_site', { adresse: 'https://ollama.com/download' }).then(function (r) { J.dire(r.message); }, J.dire); }), bouton('Vérifier', function () { charger().then(redessiner); }, true)], true),
        etape(installes.length > 0, 'Les modèles', installes.length ? installes.join(', ') + (manque.length ? '. À comparer aussi : ' + manque.join(', ') + '.' : '.') : 'Trois modèles à comparer, 6 à 9 Go chacun : ' + x.candidats.join(', ') + '.',
          x.version && manque.length ? [bouton('Télécharger', function () { telecharger(manque); }, !installes.length)] : []),
        etape(!!x.vecteurs, 'Chercher par le sens', x.vecteurs ? x.vecteurs + ' retrouve tes notes même avec d’autres mots.' : 'Un petit modèle (0,6 Go) pour retrouver tes notes même avec d’autres mots.',
          x.version && !x.vecteurs ? [bouton('Télécharger', function () { telecharger([x.vecteurs_conseille]); }, true)] : []),
        etape(x.examens.length > 0 && !aExaminer.length, 'L’examen en français', x.examens.length ? 'Modèle retenu : ' + x.modele + '. Rejoue l’examen chaque mois.' : x.epreuves + ' petites épreuves corrigées par du code. Le meilleur modèle est choisi.',
          installes.length ? [bouton(aExaminer.length ? 'Lancer l’examen' : 'Rejouer', function () { examiner(aExaminer.length ? aExaminer : installes.filter(function (m) { return !/embed|^bge/.test(m); })); }, aExaminer.length > 0)] : []),
        etape(!!coffre.coffre, 'Ton coffre Obsidian', coffre.coffre ? '« ' + coffre.coffre + ' » : ' + api.pluriel(d.notes.length, 'note lue', 'notes lues') + (coffre.attendues ? ', ' + coffre.attendues + ' encore dans iCloud' : '') + '. Tes notes écrites à la main ne changent jamais sans ton accord.'
            : 'Choisis le dossier de tes notes. JARVIS les lit sur ton PC et n’y change rien sans ton accord. Sans coffre, tes notes vont dans son propre dossier.',
          [bouton(coffre.coffre ? 'Changer' : 'Choisir', function () { Pont.appeler('coffre_choisir').then(J.majMemoire, function (e) { J.dire(String(e), 9000); }); }, !coffre.coffre)]),
        disques ? etape(disques.actif && disques.etat.t > 0, 'Retrouver tes fichiers', disques.en_cours ? 'Lecture des disques en cours.' : disques.etat.t ? api.nombre(disques.etat.fichiers) + ' noms retenus en ' + api.nombre(disques.etat.ms / 1000, 1) + ' s. Refait toutes les 6 heures.' : 'Facultatif. JARVIS retient le nom et l’emplacement de tes fichiers (' + disques.disques.join(', ') + '), jamais leur contenu.',
          disques.en_cours ? [] : [bouton(disques.actif ? 'Couper et effacer' : 'Permettre', function () { var a = !disques.actif; if (a) disques.en_cours = true; redessiner(); Pont.appeler('fichiers_regler', { actif: a }).catch(function (e) { J.dire(String(e), 9000); }).then(charger).then(redessiner); })]) : null,
        etape(tousEssayes, 'Les 4 verrous', 'Une vraie fenêtre Windows te demande ton accord. L’essai ne fait rien d’autre. Réponds ce que tu veux.',
          VERROUS.map(function (v) { return bouton(v[1] + (essais[v[0]] ? ' : vu' : ''), function () { verrou(v[0]); }); })),
        etape(x.reglages.souris_active, 'Souris et clavier', x.reglages.souris_active ? 'Permis. Écris « prends la main : » puis ta demande. Un bandeau orange reste visible ; un clic dessus arrête tout.' : 'Facultatif. JARVIS clique et écrit à ta place, seulement quand tu écris « prends la main ». Jamais la nuit, ni dans une banque ou un mot de passe. L’essai montre le bandeau trois secondes, sans rien cliquer.',
          [bouton('Essayer', function () { Pont.appeler('souris_essai').then(function () { J.dire('Tu as vu le bandeau ? Alors ça marche.', 9000); }, function (e) { J.dire(String(e), 9000); }); }), bouton(x.reglages.souris_active ? 'Couper' : 'Permettre', function () { J.reglerIa({ souris_active: !x.reglages.souris_active }).then(redessiner); })]),
        etape(installation.raccourci, 'Le bouton STOP', installation.raccourci ? 'Essaie Ctrl+Alt+J : tout s’arrête, même si JARVIS est caché.' : 'Un autre programme utilise déjà Ctrl+Alt+J. Le bouton STOP en haut marche toujours.', [], !installation.raccourci),
        etape(x.reglages.nuit_active, 'La nuit', x.reglages.nuit_active ? 'Activée' + (x.reglages.nuit_reveil ? ', et le PC se réveille à 23 h 55.' : ', sans réveiller le PC.') : 'Facultatif. De minuit à 5 h 45, PC libre, JARVIS étudie tes notes nouvelles et te propose une idée. Tout reste sur ton PC.',
          [bouton(x.reglages.nuit_active ? 'Couper' : 'Activer', function () { J.reglerIa({ nuit_active: !x.reglages.nuit_active, nuit_reveil: !x.reglages.nuit_active }).then(redessiner); })]),
        etape(installation.demarrage_auto, 'Ouvrir JARVIS avec Windows', installation.demarrage_auto ? 'Activé : JARVIS attend près de l’horloge.' : 'Facultatif. JARVIS s’ouvrira caché, près de l’horloge.',
          [bouton(installation.demarrage_auto ? 'Couper' : 'Activer', function () { Pont.appeler('demarrage_auto', { actif: !installation.demarrage_auto }).then(function (v) { installation.demarrage_auto = v; redessiner(); }, function (e) { J.dire(String(e)); }); })]),
        etape(x.claude_installe && x.reglages.claude_actif && !x.cle_payante, 'Claude en renfort', x.cle_payante ? 'Une clé Anthropic payante existe sur ce PC (ANTHROPIC_API_KEY). Retire-la : JARVIS refuse de s’en servir.'
          : !x.claude_installe ? 'Facultatif. Demande Claude Code, connecté à ton forfait. Rien de privé ne lui est envoyé.'
          : 'Facultatif. Utilise au plus ' + x.reglages.part_forfait + ' % de ton forfait (estimation), jamais de crédits payants. Rien de privé ne lui est envoyé.',
          x.claude_installe && !x.cle_payante ? [bouton(x.reglages.claude_actif ? 'Couper' : 'Activer', function () { J.reglerIa({ claude_actif: !x.reglages.claude_actif }).then(redessiner); })] : [], x.cle_payante)
      ]);
      var avance = chantier ? api.panneau('En cours', null, h('div', { id: 'chantier-texte', text: chantier.texte }), h('div', { class: 'avance' }, h('i', { id: 'chantier-barre', style: 'width:' + Math.round(chantier.part * 100) + '%' })), h('p', { class: 'texte-aide', text: 'STOP arrête. Un téléchargement arrêté reprend où il en était.' })) : null;
      var notes = x.examens.length ? api.panneau('Résultats de l’examen', null, h('ul', { class: 'liste' }, x.examens.slice().sort(function (a, b) { return b.reussies - a.reussies; }).map(function (e) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: e.modele }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: e.reussies + ' sur ' + e.total + ' · ' + api.nombre(e.vitesse, 0) + ' jetons/s' + (e.ratees.length ? ' · raté : ' + e.ratees.join(', ') : '') })));
      }))) : null;
      api.page(el, { scene: api.panneau('Les étapes', null, liste), cote: [avance, notes,
        h('button', { class: 'btn plein', type: 'button', id: 'premier-fini', text: d.premier ? 'Retour à l’accueil' : 'J’ai fini', onclick: function () { d.premier = true; api.rafraichir(); api.accueil(); } })].filter(Boolean) });
    }
  };
  // Tout premier lancement : l'assistant s'ouvre seul, une fois
  document.addEventListener('DOMContentLoaded', function () { if (!api.d.premier && Pont.dansLApplication && !location.hash) setTimeout(function () { if (J.vue() === 'accueil') J.naviguer('#premier'); }, 300); });
})();
