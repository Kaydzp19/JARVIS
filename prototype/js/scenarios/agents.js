/* =====================================================================
   JARVIS · Les scénarios d'agents (V4 bis), joués par js/scenarios.js
   ---------------------------------------------------------------------
   Une démonstration chacun : qui fait quoi, dans quel ordre, avec quelles règles.
   Contenu INVENTÉ (vidéo imaginaire, boutique d'exemple…). Rien n'est exécuté.
   Les règles viennent des décisions de Kayd (rôles des agents, inventaire).
   Chaque scénario : 6 à 12 étapes, 20 à 40 secondes à ×1, un bilan en 3 lignes,
   et des traces vraies dans la démo (note, carte « À valider », leçon, compteur).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, S = J.scenario;

  /* --- Petits outils pour les panneaux des scénarios --- */
  function h() { return J.api.h.apply(null, arguments); }
  function bloc(titre) { var b = h('div', { class: 'sc-bloc' }, h('h3', { text: titre })); for (var i = 1; i < arguments.length; i++) if (arguments[i]) b.appendChild(arguments[i]); return b; }
  function p(texte, classe) { return h('p', { class: classe || '', text: texte }); }
  function panneau(titre, info) { var args = [titre, info]; for (var i = 2; i < arguments.length; i++) args.push(arguments[i]); return J.api.panneau.apply(null, args); }
  function trouverNote(titre) { return J.api.d.notes.find(function (n) { return n.titre === titre; }); }
  J.scenarioOutils = { bloc: bloc, p: p, panneau: panneau, trouverNote: trouverNote };

  /* =================================================================
     A. Un lien YouTube arrive (décidé ; téléchargement du son : proposé)
     ================================================================= */
  var ORIGINAL = [
    '[1] Bonjour à tous, aujourd’hui on parle des bases du minage.',
    '[2] Miner, c’est faire des calculs pour valider des blocs.',
    '[3] Une machine de minage consomme autour de 3 000 watts.',
    '[4] La récompense est partagée dans un groupe de mineurs.',
    '[5] Selon un certain Maxime Durant, la difficulté monte chaque mois.',
    '[6] Pour finir : comptez le prix de l’électricité avant tout.'
  ];
  S({
    id: 'youtube', lettre: 'A', titre: 'Un lien YouTube arrive', statut: 'décidé', resume: 'Une vidéo devient une note rangée, vérifiée, reliée.',
    heure: '14:05', echelle: 2, graine: 101,
    fiches: { t1: { quoi: 'Analyser la vidéo « Les bases du minage » (18 min, imaginaire).', pourquoi: 'Tu l’as déposée : tu veux en garder l’essentiel.', ou: 'Service Documents, puis Mémoire.', comment: 'Sous-titres, sinon transcription locale ; version restructurée à côté de l’original.', fin: 'Couverture 100 %, passages douteux signalés.', apres: 'L’Archiviste range la note en quarantaine et demande ton accord.' },
      t2: { quoi: 'Ranger la note dans le projet le plus probable.', pourquoi: 'Garder la mémoire en ordre.', ou: 'Branche Crypto.', comment: 'Projet le plus probable, doublons et contradictions vérifiés.', fin: 'Note reliée, en quarantaine.', apres: 'Ton tap : garder ou annuler d’un tap.' } },
    etapes: [
      { agent: 'toi', action: 'déposes un lien YouTube', detail: 'le même lien arrive aussi par le mail « Vidéo à regarder »', duree: 2500, evt: 'crypto minage', tache: { id: 't1', titre: 'Analyser une vidéo', col: 'afaire', par: 'Toi' } },
      { agent: 'orchestrateur', action: 'note le lien au journal et comprend : vidéo à analyser', duree: 3000, evt: 'argent crypto', tache: { id: 't1', modele: 'code seul', contexte: 'petit', part: '0 %' } },
      { agent: 'chef-documents', ordre: 'orchestrateur', action: 'prend la tâche et choisit le modèle local', duree: 2500, tache: { id: 't1', col: 'encours', modele: 'local', contexte: 'moyen (18 min)' } },
      { agent: 'analyseur', action: 'cherche les sous-titres : absents, transcription locale', detail: 'la transcription brute reste lisible', duree: 4000, evt: 'minage' },
      { agent: 'analyseur', action: 'restructure : titre, résumé, idées clés, chiffres, noms', detail: '2 passages douteux signalés', duree: 4000 },
      { agent: 'chef-documents', ordre: 'orchestrateur', action: 'contrôle la couverture : 100 % du texte repris', duree: 2500 },
      { agent: 'archiviste', action: 'propose le projet le plus probable : Crypto', detail: 'annulable d’un tap, note en quarantaine', etat: 'attente', duree: 3500, evt: 'crypto',
        tache: { id: 't2', titre: 'Ranger la note', col: 'avalider', par: 'Orchestrateur', modele: 'local', contexte: 'petit', part: '0 %' },
        effet: function (c) {
          var n = c.note({ branche: 'Crypto', titre: 'Les bases du minage', texte: 'Les bases du minage\nRésumé : miner, c’est valider des blocs par le calcul.\nIdées clés : consommation, récompense partagée, difficulté.\nChiffres : 3 000 watts (à vérifier).\nNoms : Maxime Durant (à vérifier).\nSource : vidéo imaginaire, 18 min.' });
          n.quarantaine = true;
          c.demande({ agent: 'Archiviste', quoi: 'Ranger « Les bases du minage » dans Crypto', effet: 'ranger', donnees: { note: n.id } });
        } },
      { agent: 'archiviste', action: 'vérifie doublons et contradictions', detail: 'doublon possible à 62 % avec « Règles du trading papier » : signalé, pas fusionné', duree: 3000, evt: 'règles trading papier' },
      { agent: 'archiviste', action: 'crée 2 liens, garde d’écriture et ligne au journal', detail: 'la note entre dans le contexte', duree: 3000, evt: 'bases minage journal trading', tache: { id: 't1', col: 'fait' },
        effet: function (c) { var n = trouverNote('Les bases du minage'); if (n) { n.texte += '\nVoir [[Journal de trading]], [[Règles du trading papier]].'; n.modifie = Date.now(); } } },
      { agent: 'toi', action: 'corriges un nom propre dans la note', detail: '« Maxime Durant » devient « M. Durand »', duree: 2500 },
      { agent: 'evaluateur', action: 'note la leçon : vérifier les noms propres', detail: 'leçon en quarantaine (1 cas sur 3)', duree: 3000,
        effet: function (c) { c.lecon('Vérifier les noms propres des transcriptions avant de ranger.', { etat: 'quarantaine', cas: 1 }); } }
    ],
    decisions: {
      ranger: function (c, ok, x) {
        var n = J.api.d.notes.find(function (y) { return y.id === x.donnees.note; });
        if (!n) return;
        if (ok) { n.quarantaine = false; c.journal('Archiviste (Mémoire) : rangement validé, la note sort de quarantaine'); }
        else { n.branche = J.api.brancheParNom('Libre').id; n.modifie = Date.now(); c.journal('Archiviste (Mémoire) : rangement annulé, la note va dans Libre'); }
      }
    },
    bilan: ['L’Analyseur a lu la vidéo ; la note est rangée en quarantaine dans Crypto, avec 2 liens.', 'Valider le rangement dans « À valider », ou l’annuler d’un tap.', 'Leçon en quarantaine : vérifier les noms propres des transcriptions.'],
    trace: { notes: ['Les bases du minage'], aValider: 1, appris: 1 },
    panneau: function (api, r) {
      if (r.i < 5) return panneau('Vidéo', 'imaginaire', p('« Les bases du minage », 18 minutes. Téléchargement du son : proposé, pas décidé.', 'texte-aide'));
      var doute = function (t) { return h('p', { class: 'sc-doute' }, h('b', { text: 'Doute : ' }), t); };
      return panneau('Original à côté du restructuré', 'couverture 100 %', h('div', { class: 'sc-grille' },
        bloc('Transcription brute', h('div', {}, ORIGINAL.map(function (l) { return p(l); }))),
        bloc('Version restructurée', p('Titre : Les bases du minage'), p('Résumé : miner, c’est valider des blocs par le calcul.'),
          p('Idées clés : consommation, récompense partagée, difficulté.'), doute('3 000 watts (segment 3, confiance 0,58).'), doute('« Maxime Durant » (segment 5, nom mal entendu).'))));
    }
  });
})();
