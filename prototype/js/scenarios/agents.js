/* =====================================================================
   JARVIS · Les scénarios d'agents (V4 bis), joués par js/scenarios.js
   ---------------------------------------------------------------------
   Une démonstration chacun : qui fait quoi, dans quel ordre, avec quelles règles.
   Contenu INVENTÉ (vidéo imaginaire, boutique d'exemple…). Rien n'est exécuté.
   Les règles viennent des règles de départ (rôles des agents, inventaire).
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
    '[1] Bonjour à tous, aujourd’hui on parle des bases du compost.',
    '[2] Miner, c’est faire des calculs pour valider des blocs.',
    '[3] Une machine de minage consomme autour de 3 000 watts.',
    '[4] La récompense est partagée dans un groupe de mineurs.',
    '[5] Selon un certain Maxime Durant, la difficulté monte chaque mois.',
    '[6] Pour finir : comptez le prix de l’électricité avant tout.'
  ];
  S({
    id: 'youtube', lettre: 'A', titre: 'Un lien YouTube arrive', statut: 'décidé', resume: 'Une vidéo devient une note rangée, vérifiée, reliée.',
    heure: '14:05', echelle: 2, graine: 101,
    fiches: { t1: { quoi: 'Analyser la vidéo « Les bases du compost » (18 min, imaginaire).', pourquoi: 'Tu l’as déposée : tu veux en garder l’essentiel.', ou: 'Service Documents, puis Mémoire.', comment: 'Sous-titres, sinon transcription locale ; version restructurée à côté de l’original.', fin: 'Couverture 100 %, passages douteux signalés.', apres: 'L’Archiviste range la note en quarantaine et demande ton accord.' },
      t2: { quoi: 'Ranger la note dans le projet le plus probable.', pourquoi: 'Garder la mémoire en ordre.', ou: 'Branche Jardin.', comment: 'Projet le plus probable, doublons et contradictions vérifiés.', fin: 'Note reliée, en quarantaine.', apres: 'Ton tap : garder ou annuler d’un tap.' } },
    etapes: [
      { agent: 'toi', action: 'déposes un lien YouTube', detail: 'le même lien arrive aussi par le mail « Vidéo à regarder »', duree: 2500, evt: 'compost jardin', tache: { id: 't1', titre: 'Analyser une vidéo', col: 'afaire', par: 'Toi' } },
      { agent: 'orchestrateur', action: 'note le lien au journal et comprend : vidéo à analyser', duree: 3000, evt: 'argent jardin', tache: { id: 't1', modele: 'code seul', contexte: 'petit', part: '0 %' } },
      { agent: 'chef-documents', ordre: 'orchestrateur', action: 'prend la tâche et choisit le modèle local', duree: 2500, tache: { id: 't1', col: 'encours', modele: 'local', contexte: 'moyen (18 min)' } },
      { agent: 'analyseur', action: 'cherche les sous-titres : absents, transcription locale', detail: 'la transcription brute reste lisible', duree: 4000, evt: 'compost' },
      { agent: 'analyseur', action: 'restructure : titre, résumé, idées clés, chiffres, noms', detail: '2 passages douteux signalés', duree: 4000 },
      { agent: 'chef-documents', ordre: 'orchestrateur', action: 'contrôle la couverture : 100 % du texte repris', duree: 2500 },
      { agent: 'archiviste', action: 'propose le projet le plus probable : Jardin', detail: 'annulable d’un tap, note en quarantaine', etat: 'attente', duree: 3500, evt: 'jardin',
        tache: { id: 't2', titre: 'Ranger la note', col: 'avalider', par: 'Orchestrateur', modele: 'local', contexte: 'petit', part: '0 %' },
        effet: function (c) {
          var n = c.note({ branche: 'Jardin', titre: 'Les bases du compost', texte: 'Les bases du compost\nRésumé : composter, c’est laisser les déchets verts devenir de la terre.\nIdées clés : consommation, humidité, équilibre vert et brun.\nChiffres : 3 000 watts (à vérifier).\nNoms : Maxime Durant (à vérifier).\nSource : vidéo imaginaire, 18 min.' });
          n.quarantaine = true;
          c.demande({ agent: 'Archiviste', quoi: 'Ranger « Les bases du compost » dans Jardin', effet: 'ranger', donnees: { note: n.id } });
        } },
      { agent: 'archiviste', action: 'vérifie doublons et contradictions', detail: 'doublon possible à 62 % avec « Règles du trading papier » : signalé, pas fusionné', duree: 3000, evt: 'règles trading papier' },
      { agent: 'archiviste', action: 'crée 2 liens, garde d’écriture et ligne au journal', detail: 'la note entre dans le contexte', duree: 3000, evt: 'bases compost journal trading', tache: { id: 't1', col: 'fait' },
        effet: function (c) { var n = trouverNote('Les bases du compost'); if (n) { n.texte += '\nVoir [[Plan des bacs]], [[Jardin sur le balcon]].'; n.modifie = Date.now(); } } },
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
    bilan: ['L’Analyseur a lu la vidéo ; la note est rangée en quarantaine dans Jardin, avec 2 liens.', 'Valider le rangement dans « À valider », ou l’annuler d’un tap.', 'Leçon en quarantaine : vérifier les noms propres des transcriptions.'],
    trace: { notes: ['Les bases du compost'], aValider: 1, appris: 1 },
    panneau: function (api, r) {
      if (r.i < 5) return panneau('Vidéo', 'imaginaire', p('« Les bases du compost », 18 minutes. Téléchargement du son : proposé, pas décidé.', 'texte-aide'));
      var doute = function (t) { return h('p', { class: 'sc-doute' }, h('b', { text: 'Doute : ' }), t); };
      return panneau('Original à côté du restructuré', 'couverture 100 %', h('div', { class: 'sc-grille' },
        bloc('Transcription brute', h('div', {}, ORIGINAL.map(function (l) { return p(l); }))),
        bloc('Version restructurée', p('Titre : Les bases du compost'), p('Résumé : composter, c’est laisser les déchets verts devenir de la terre.'),
          p('Idées clés : consommation, humidité, équilibre vert et brun.'), doute('3 000 watts (segment 3, confiance 0,58).'), doute('« Maxime Durant » (segment 5, nom mal entendu).'))));
    }
  });
  /* =================================================================
     B. L'orchestrateur choisit (décidé ; Model Ladder : proposé)
     ================================================================= */
  var partB = 30; // curseur « part consommée » (pourcentage de la part de 15 % du forfait), en mémoire seulement
  var ECHELLE = [['code', 'Code seul', 'règles simples, gratuit'], ['local', 'Modèle local', 'sur le PC, gratuit'], ['claude', 'Forfait Claude', 'part de 15 % du forfait'], ['renfort', 'Renfort', 'seulement si le forfait le permet']];
  function choixModele(part) { return part >= 100 ? null : part >= 80 ? 'local' : 'claude'; }
  S({
    id: 'orchestrateur', lettre: 'B', titre: 'L’orchestrateur choisit', statut: 'décidé', resume: 'Une demande devient une fiche, un service, un modèle.',
    heure: '10:12', echelle: 1, graine: 202,
    fiches: { b1: { quoi: 'Résumer les notes de la semaine en dix lignes.', pourquoi: 'Tu veux voir ta semaine d’un coup d’œil.', ou: 'Mémoire pour lire, Documents pour écrire.', comment: 'Rédacteur, forfait Claude, contexte moyen ; Relecteur pour vérifier.', fin: 'Un résumé relu, sans erreur de date.', apres: 'Une note « Résumé de la semaine » dans Réflexion.' } },
    etapes: [
      { agent: 'toi', action: 'demandes : « résume mes notes de la semaine »', duree: 2500, evt: 'notes semaine bilan', tache: { id: 'b1', titre: 'Résumer la semaine', col: 'afaire', par: 'Toi' } },
      { agent: 'orchestrateur', action: 'écrit la fiche de tâche : quoi, pourquoi, où, comment, fin, après', duree: 3000, tache: { id: 'b1', modele: 'à choisir', contexte: 'à mesurer' } },
      { agent: 'orchestrateur', action: 'choisit le service : Documents, avec le Rédacteur', detail: 'la Mémoire prête ses notes en lecture', duree: 2500, evt: 'semaine' },
      { agent: 'orchestrateur', action: 'choisit le modèle : forfait Claude', detail: 'code seul impossible, local trop court ; renfort inutile', duree: 3000, tache: { id: 'b1', modele: 'forfait Claude' } },
      { agent: 'orchestrateur', action: 'mesure le contexte : 23 notes, 4 100 mots', detail: 'taille moyenne, part prévue 0,6 %', duree: 2500, tache: { id: 'b1', contexte: 'moyen (4 100 mots)', part: '0,6 %' } },
      { agent: 'redacteur', action: 'écrit un premier résumé', duree: 3500, evt: 'bilan du mois réflexion', tache: { id: 'b1', col: 'encours' } },
      { agent: 'relecteur', action: 'trouve une erreur de date : échec', detail: 'le résumé confond mardi et jeudi', duree: 3000 },
      { agent: 'orchestrateur', action: 'escalade une seule fois : effort fort', detail: 'Model Ladder (proposé) : si l’échec revient, le modèle suivant prend le relais', duree: 3000 },
      { agent: 'redacteur', action: 'réécrit le résumé : relu, correct', duree: 3500, evt: 'résumé semaine', tache: { id: 'b1', col: 'fait', part: '1,1 %' },
        effet: function (c) { c.note({ branche: 'Réflexion', titre: 'Résumé de la semaine', texte: 'Résumé de la semaine\nTrois séances, deux révisions, un projet avancé. Voir [[Bilan du mois]].' }); } },
      { agent: 'orchestrateur', action: 'met à jour la part : 1,1 % de la part de 15 %', detail: 'aucun coût en euros, seulement une part du forfait', duree: 2500 }
    ],
    bilan: ['L’Orchestrateur a choisi Documents, le forfait Claude, un contexte moyen ; une escalade a suffi.', 'Rien : le résumé est dans Réflexion. Bouge le curseur pour voir les coupures.', 'Une seule escalade, puis le modèle suivant : c’est le Model Ladder (proposé).'],
    trace: { notes: ['Résumé de la semaine'] },
    panneau: function (api) {
      var etat = h('p', { class: 'analyse-texte', id: 'b-coupure' }), echelle = h('div', { class: 'sc-ligne', id: 'b-echelle' });
      var jauge = h('div', { class: 'sc-jauge' }), plein = h('i'); jauge.appendChild(plein);
      function maj() {
        var m = choixModele(partB);
        plein.style.width = partB + '%'; jauge.classList.toggle('bas', partB >= 80);
        etat.textContent = partB >= 100 ? '100 % : part épuisée. Les tâches attendent la réinitialisation (lundi), rien n’est payé en plus.'
          : partB >= 80 ? '80 % : passage au modèle local pour tout ce qui peut l’être.' : partB >= 50 ? '50 % : tu es prévenu, la moitié de la part est utilisée.' : 'Normal : le forfait Claude est disponible.';
        echelle.textContent = '';
        ECHELLE.forEach(function (x) {
          var actif = x[0] === m || (x[0] === 'code'), interdit = (x[0] === 'renfort' && partB >= 50) || (x[0] === 'claude' && partB >= 80);
          echelle.appendChild(h('span', { class: 'ent-badge' + (interdit ? ' propose' : '') + (x[0] === m ? ' sc-jaune' : ''), text: x[1] + (interdit ? ' (coupé)' : '') }));
        });
      }
      var curseur = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(partB), id: 'b-part', 'aria-label': 'Part consommée du forfait' });
      curseur.addEventListener('input', function () { partB = +curseur.value; valeur.textContent = partB + ' %'; maj(); });
      var valeur = h('b', { text: partB + ' %' });
      maj();
      return panneau('Part du forfait', '15 % réservés à JARVIS', h('div', {},
        h('div', { class: 'sc-ligne' }, h('label', { for: 'b-part', text: 'Part consommée :' }), curseur, valeur), jauge, etat,
        h('p', { class: 'texte-aide', text: 'Échelle des modèles (Model Ladder, proposé) : si un modèle échoue, le suivant prend le relais.' }), echelle));
    }
  });

  /* =================================================================
     D. La nuit et le Rêveur (décidé)
     ================================================================= */
  var CANDIDATES = [
    { texte: 'Relier le rappel du coucher aux séances du soir.', score: 0.82, projet: 'Santé', sources: ['Sommeil régulier', 'Séance haut du corps'] },
    { texte: 'Un résumé du dimanche qui reprend les fiches de révision.', score: 0.74, projet: 'Études', sources: ['Méthode des fiches', 'Plan de révision'] },
    { texte: 'Une carte des balades reliée à la marche quotidienne.', score: 0.61, projet: 'Idées', sources: ['Carte des balades', 'Marche quotidienne'] },
    { texte: 'Un défi de trente jours pour le gainage.', score: 0.58, projet: 'Sport', sources: ['Défi trente jours', 'Gainage quotidien'] },
    { texte: 'Classer les abonnements par date de renouvellement.', score: 0.44, projet: 'Argent', sources: ['Abonnements actifs', 'Dépenses inutiles'] }
  ];
  var PHASES = [['tri', 'Tri', '00:00'], ['analyse', 'Analyse', '01:30'], ['reve', 'Rêve', '02:30'], ['reveil', 'Réveil', '04:30']];
  function rejetees() { return J.api.d.ideesRejetees || []; }
  /* Une idée gardée par projet et par matin : notée 0,70 ou plus, jamais une idée déjà rejetée */
  function gardees() {
    var vus = {}, rej = rejetees().map(function (x) { return x.texte; });
    return CANDIDATES.filter(function (c) { if (c.score < 0.7 || rej.indexOf(c.texte) >= 0 || vus[c.projet]) return false; vus[c.projet] = true; return true; });
  }
  S({
    id: 'nuit', lettre: 'D', titre: 'La nuit et le Rêveur', statut: 'décidé', resume: 'La nuit, la mémoire se trie, rêve, propose une idée.',
    heure: '00:00', graine: 404,
    fiches: { n1: { quoi: 'Trier la mémoire de la nuit.', pourquoi: 'Garder une mémoire légère et sans doublon.', ou: 'Mémoire.', comment: 'Code seul : oubli de 2 % par nuit, archivage sous 0,05.', fin: 'Avant 05h45, arrêt strict.', apres: 'Le Rêveur prend le relais.' },
      n2: { quoi: 'Rapprocher des notes éloignées d’un même projet.', pourquoi: 'Faire naître des idées utiles.', ou: 'Mémoire, puis Brief du matin.', comment: 'Modèle local, la nuit seulement.', fin: '5 idées candidates notées.', apres: 'Une idée par projet et par matin, proposée en jaune.' } },
    etapes: [
      { agent: 'orchestrateur', heure: '00:00', action: 'passe en mode nuit : arrêt strict à 05h45', duree: 2500, tache: { id: 'n1', titre: 'Tri de nuit', col: 'encours', par: 'Orchestrateur', modele: 'code seul', contexte: 'toute la mémoire', part: '0 %' } },
      { agent: 'archiviste', heure: '00:10', action: 'tri : oubli de 2 % sur les notes non relues', detail: '14 notes passent sous 0,05 : archivées, jamais effacées', duree: 3500, evt: 'notes anciennes lecture' },
      { agent: 'archiviste', heure: '00:55', action: 'tri : doublons', detail: '2 doublons fusionnés, les originaux sont gardés', duree: 3000 },
      { agent: 'relieur', heure: '01:30', action: 'analyse : les liens utilisés aujourd’hui', detail: '38 liens renforcés', duree: 3000, evt: 'projets', tache: { id: 'n1', col: 'fait' } },
      { agent: 'reveur', heure: '02:30', action: 'rêve : rapproche des notes éloignées d’un même projet', detail: 'les liens candidats naissent sur la sphère', duree: 4000, evt: 'sommeil séance récupération', tache: { id: 'n2', titre: 'Rêve', col: 'encours', par: 'Orchestrateur', modele: 'local', contexte: 'moyen', part: '0 %' } },
      { agent: 'reveur', heure: '03:20', action: 'propose 5 idées candidates', duree: 3500, evt: 'idées widgets fiches balades' },
      { agent: 'evaluateur', heure: '04:30', action: 'réveil : note les 5 idées', detail: 'une idée gardée par projet et par matin', duree: 3000 },
      { agent: 'reveur', heure: '05:20', action: 'propose les idées gardées, en jaune, avec leurs notes sources', etat: 'attente', duree: 3500, evt: 'sommeil régulier séance', tache: { id: 'n2', col: 'avalider' },
        effet: function (c) {
          gardees().forEach(function (g) {
            var x = c.ajouter('idees', { id: J.api.uid(), jour: J.api.auj(), texte: g.texte, gardee: false, reve: true, sources: g.sources, projet: g.projet });
            c.demande({ agent: 'Rêveur', quoi: 'Garder l’idée du rêve : ' + g.texte, effet: 'idee', donnees: { idee: x.id } });
          });
        } },
      { agent: 'orchestrateur', heure: '05:45', action: 'arrêt strict : la nuit est finie', duree: 2500 },
      { agent: 'orchestrateur', heure: '06:00', action: 'retour en veille ; le Brief du matin reçoit l’idée', duree: 2500 }
    ],
    decisions: {
      idee: function (c, ok, x) {
        var i = (J.api.d.idees || []).find(function (y) { return y.id === x.donnees.idee; });
        if (!i) return;
        if (ok) { i.gardee = true; c.note({ branche: 'Idées', titre: i.texte.replace(/\.$/, ''), texte: i.texte + '\nNotes sources : ' + i.sources.map(function (s) { return '[[' + s + ']]'; }).join(', ') + '.' }); c.journal('Rêveur (Mémoire) : idée gardée, une note est créée'); }
        else rejeter(c, i, 'refusée dans À valider');
      }
    },
    bilan: ['Tri, analyse, rêve et réveil entre 00h00 et 05h45 ; une idée par projet est proposée.', 'Garder ou rejeter l’idée du matin (une raison est mémorisée).', 'Une idée rejetée ne revient pas les nuits suivantes.'],
    trace: { idees: 2, aValider: 2 },
    panneau: function (api, r) {
      var fini = r.i >= 8, phase = r.i <= 3 ? 0 : r.i <= 4 ? 1 : r.i <= 6 ? 2 : 3;
      var frise = h('div', { class: 'sc-frise' }, PHASES.map(function (x, k) { return h('span', { class: k < phase || (fini && k === 3) ? 'fait' : k === phase ? 'actif' : '', text: x[2] + ' ' + x[1] }); }));
      var liste = h('div', {});
      if (r.i >= 6) CANDIDATES.forEach(function (c) {
        var g = gardees().indexOf(c) >= 0 && r.i >= 8, rej = rejetees().find(function (x) { return x.texte === c.texte; });
        liste.appendChild(h('div', { class: 'sc-bloc' + (g ? ' sc-jaune' : ''), 'data-idee': c.projet },
          h('p', {}, h('b', { text: c.projet + ' · ' + J.api.nombre(c.score, 2) + ' · ' }), c.texte),
          g ? h('p', { class: 'texte-aide', text: 'Notes sources : ' + c.sources.join(', ') }) : null,
          rej ? h('p', { class: 'texte-aide', text: 'Rejetée : ' + rej.raison + '. Elle ne reviendra pas.' }) : null,
          g ? h('div', { class: 'sc-ligne' }, ['déjà fait', 'pas le moment', 'hors sujet'].map(function (raison) {
            return h('button', { class: 'btn petit discret', type: 'button', text: 'Rejeter : ' + raison, onclick: function () {
              var i = (J.api.d.idees || []).find(function (y) { return y.texte === c.texte && y.reve; });
              rejeter(J.scenarios.ctx('nuit'), i || { texte: c.texte }, raison); J.api.rafraichir();
            } });
          })) : null));
      });
      return panneau('Frise de la nuit', '00h00 à 05h45, veille à 06h00', frise, liste);
    }
  });
  function rejeter(c, i, raison) {
    var d = J.api.d;
    (d.ideesRejetees = d.ideesRejetees || []).push({ texte: i.texte, raison: raison, jour: J.api.auj() });
    d.idees = d.idees.filter(function (y) { return y !== i; });
    d.aValider = d.aValider.filter(function (y) { return !(y.sc === 'nuit' && y.donnees && y.donnees.idee === i.id); });
    c.journal('Rêveur (Mémoire) : idée rejetée (' + raison + '), elle ne reviendra pas');
  }

  /* =================================================================
     E. La garde d'écriture et le journal (décidé)
     ================================================================= */
  var AVANT_E = 'Coucher à heure fixe, même le week-end.', APRES_E = 'Coucher et lever à heure fixe, même le week-end. Lumière douce une heure avant.';
  S({
    id: 'garde', lettre: 'E', titre: 'La garde d’écriture', statut: 'décidé', resume: 'Un agent propose, toi seul décides ; les verrous tiennent.',
    heure: '16:20', echelle: 1, graine: 505,
    fiches: { e1: { quoi: 'Améliorer ta note « Sommeil régulier ».', pourquoi: 'Le Coach a vu deux nuits courtes.', ou: 'Branche Santé.', comment: 'Proposition avant / après, sauvegarde d’abord.', fin: 'Ton tap : oui ou non.', apres: 'Ligne au journal ; Annuler reste possible.' } },
    etapes: [
      { agent: 'coach', action: 'veut améliorer ta note « Sommeil régulier »', duree: 2500, evt: 'sommeil régulier', tache: { id: 'e1', titre: 'Modifier « Sommeil régulier »', col: 'afaire', par: 'Coach', modele: 'local', contexte: 'petit', part: '0 %' } },
      { agent: 'coach', action: 'ne peut que proposer : un avant / après', detail: 'la garde d’écriture refuse toute écriture directe sur tes notes', duree: 3000, tache: { id: 'e1', col: 'encours' } },
      { agent: 'archiviste', action: 'sauvegarde la note avant écriture', detail: 'une copie est gardée pour Annuler', duree: 2500 },
      { agent: 'coach', action: 'demande ton accord', etat: 'attente', duree: 3000, tache: { id: 'e1', col: 'avalider' },
        effet: function (c) { c.demande({ agent: 'Coach', quoi: 'Modifier ta note « Sommeil régulier » (avant / après)', effet: 'modifier' }); } },
      { agent: 'relieur', action: 'veut relier « Ce qui compte vraiment » : bloqué', detail: 'note marquée « ne pas toucher » : rien n’est écrit', etat: 'bloque', duree: 3500, evt: 'ce qui compte vraiment',
        effet: function () { var n = trouverNote('Ce qui compte vraiment'); if (n) n.protegee = 'garde'; } },
      { agent: 'redacteur', action: 'veut envoyer un mail au club : refus poli', detail: 'verrou « envoi externe » : il faut ton tap', duree: 3000,
        effet: function (c) { c.demande({ agent: 'Rédacteur', quoi: 'Envoyer un mail au club (envoi externe)', irreversible: true, effet: 'verrou' }); } },
      { agent: 'plume', action: 'veut publier un post : refus poli', detail: 'verrou « publication » : il faut ton tap', duree: 3000,
        effet: function (c) { c.demande({ agent: 'Plume X', quoi: 'Publier le fil sur le sommeil (publication)', irreversible: true, effet: 'verrou' }); } },
      { agent: 'archiviste', action: 'écrit une ligne au journal pour chaque refus', duree: 2500 },
      { agent: 'orchestrateur', action: 'résume : 1 proposition, 1 blocage, 2 verrous', duree: 2500 }
    ],
    nettoyer: function () { J.api.d.notes.forEach(function (n) { if (n.protegee === 'garde') delete n.protegee; }); },
    decisions: {
      modifier: function (c, ok) {
        var n = trouverNote('Sommeil régulier');
        if (!n) return;
        if (ok) { c.modifier(n, { texte: n.texte.split('\n')[0] + '\n' + APRES_E }); c.journal('Garde d’écriture : « Sommeil régulier » modifiée après ton tap (copie gardée)'); }
        else c.journal('Garde d’écriture : proposition refusée, la note ne change pas');
      },
      verrou: function (c, ok, x) { c.journal(ok ? 'Verrou : « ' + x.quoi + ' » accepté ; dans la démo, rien ne part' : 'Verrou : « ' + x.quoi + ' » refusé'); }
    },
    bilan: ['Le Coach a proposé un avant / après ; « ne pas toucher » a bloqué le Relieur ; 2 verrous ont tenu.', 'Valider ou refuser la modification, et les 2 demandes verrouillées.', 'Rien n’est écrit sans toi ; Annuler restaure la note.'],
    trace: { aValider: 3 },
    panneau: function (api, r) {
      if (r.i < 2) return null;
      var d = api.d, n = trouverNote('Sommeil régulier'), sauve = (d.sauvegardesNotes || []).find(function (s) { return s.sc === 'garde'; });
      var avant = sauve ? sauve.texte.split('\n').slice(1).join(' ') : AVANT_E, apres = sauve ? (n ? n.texte.split('\n').slice(1).join(' ') : APRES_E) : APRES_E;
      return panneau('Avant / après', sauve ? 'modifiée après ton tap' : 'proposition', h('div', { class: 'sc-grille' },
        bloc('Avant (ta note)', p(avant)), bloc('Après (proposé par le Coach)', p(apres))),
        sauve ? h('button', { class: 'btn', type: 'button', id: 'e-annuler', text: 'Annuler : restaurer la note', onclick: function () {
          if (n) { n.texte = sauve.texte; n.modifie = Date.now(); }
          d.sauvegardesNotes = d.sauvegardesNotes.filter(function (s) { return s !== sauve; });
          J.scenarios.ctx('garde').journal('Garde d’écriture : note « Sommeil régulier » restaurée (Annuler)'); api.rafraichir();
        } }) : h('p', { class: 'texte-aide', text: 'Décide dans « À valider ». Une copie est gardée : Annuler restaurera la note.' }));
    }
  });

  /* =================================================================
     G. Le Développeur construit un widget (décidé ; circuit : proposé)
     ================================================================= */
  S({
    id: 'developpeur', lettre: 'G', titre: 'Le Développeur construit', statut: 'décidé', resume: 'Une demande devient un widget, vérifié sur une branche.',
    heure: '11:00', echelle: 1, graine: 707,
    fiches: { g1: { quoi: 'Un widget pour suivre tes abonnements.', pourquoi: 'Aucun modèle existant ne le fait (« Modèle manquant »).', ou: 'Atelier du Développeur, branche « widget-abonnements ».', comment: 'Claude Code sur une branche, jamais sur main ; tests ; aperçu.', fin: 'Tests réussis, aperçu en pointillés.', apres: 'Ton tap : le widget passe en ligne dans « Mes widgets ».' } },
    etapes: [
      { agent: 'toi', action: 'demandes : « je veux un widget pour mes abonnements »', duree: 2500, evt: 'abonnements actifs', tache: { id: 'g1', titre: 'Widget Abonnements', col: 'afaire', par: 'Toi' } },
      { agent: 'orchestrateur', action: 'cherche un modèle : aucun, « Modèle manquant »', detail: 'l’assembleur ne connaît pas « abonnements »', duree: 3000,
        effet: function (c) { c.ajouter('atelier', { id: J.api.uid(), t: Date.now(), titre: 'Widget Abonnements', etape: 0 }); } },
      { agent: 'developpeur', action: 'ouvre la branche « widget-abonnements » (jamais main)', duree: 3000, tache: { id: 'g1', col: 'encours', modele: 'Claude Code (forfait)', contexte: 'moyen', part: '0,8 %' } },
      { agent: 'developpeur', action: 'fabrique le widget avec Claude Code', duree: 4500, evt: 'idées de widgets',
        effet: function () { var a = J.api.d.atelier.find(function (x) { return x.sc === 'developpeur'; }); if (a) a.etape = 1; } },
      { agent: 'testeur', action: 'lance les tests : 12 réussis, 0 échoué', duree: 3500,
        effet: function () { var a = J.api.d.atelier.find(function (x) { return x.sc === 'developpeur'; }); if (a) a.etape = 2; } },
      { agent: 'relecteur', action: 'relit le code : aucune donnée personnelle', duree: 3000 },
      { agent: 'developpeur', action: 'montre l’aperçu : le widget en pointillés, non actif', etat: 'attente', duree: 3500, tache: { id: 'g1', col: 'avalider' },
        effet: function (c) {
          var a = J.api.d.atelier.find(function (x) { return x.sc === 'developpeur'; }); if (a) a.etape = 3;
          c.demande({ agent: 'Développeur', quoi: 'Mettre en ligne le widget Abonnements', effet: 'enligne' });
        } },
      { agent: 'orchestrateur', action: 'attend ton tap pour la mise en ligne', duree: 2500 }
    ],
    decisions: {
      enligne: function (c, ok) {
        var d = J.api.d, a = d.atelier.find(function (x) { return x.sc === 'developpeur'; });
        if (!ok) { if (a) d.atelier = d.atelier.filter(function (x) { return x !== a; }); c.journal('Développeur : mise en ligne refusée, la branche est gardée'); return; }
        var w = c.ajouter('compteurs', { id: 'abonnements-' + J.api.uid(), titre: 'Abonnements', aide: 'Tes abonnements actifs (exemple).', unite: 'abonnements', valeurs: [{ t: Date.now() - 86400000 * 2, v: 6 }, { t: Date.now() - 86400000, v: 5 }, { t: Date.now(), v: 5 }] });
        var dos = (d.dossiers || []).find(function (x) { return x.id === 'mes'; });
        if (!dos) { dos = c.ajouter('dossiers', { id: 'mes', nom: 'Mes widgets', widgets: [] }); }
        dos.widgets.push('c-' + w.id);
        c.journal('Développeur : widget Abonnements en ligne, rangé dans « Mes widgets »');
      }
    },
    bilan: ['Le Développeur a fabriqué le widget sur une branche ; les tests passent ; l’aperçu attend.', 'Mettre en ligne le widget dans « À valider » (un tap).', 'Un modèle manquant devient une demande à l’Atelier, jamais une modification de main.'],
    trace: { aValider: 1 },
    panneau: function (api, r) {
      if (r.i < 7) return null;
      var enLigne = (api.d.compteurs || []).some(function (x) { return x.sc === 'developpeur'; });
      return panneau('Aperçu du widget', enLigne ? 'en ligne' : 'non actif', h('div', { class: 'panneau carte apercu-widget' + (enLigne ? '' : ' pointilles') },
        h('div', { class: 'p-tete' }, h('span', { class: 'etiquette', text: 'Abonnements' })), h('div', { class: 'valeur', text: '5' }), p(enLigne ? 'En ligne, dans le dossier « Mes widgets ».' : 'Aperçu : non actif tant que tu n’as pas validé.', 'texte-aide')));
    }
  });
  /* =================================================================
     C. L'Évaluateur et « Ce que j'ai appris » (décidé)
     ================================================================= */
  var NIVEAUX_LIBERTE = ['suggère', 'fait puis dit', 'fait seul'];
  var LIBERTE_BASE = { classeur: 0, archiviste: 1, relieur: 0, redacteur: 0 };
  function libertes() { return J.api.d.libertes || LIBERTE_BASE; }
  function leconC() { return (J.api.d.appris || []).find(function (x) { return x.sc === 'evaluateur'; }); }
  function erreurC(c, k) {
    var n = c.note({ branche: 'Business', titre: 'Note jardin mal rangée ' + k, texte: 'Note jardin mal rangée ' + k + '\nSemis et terreau du balcon (exemple). Rangée dans Business par erreur.' });
    return n;
  }
  function corrigerC(c, k) {
    var n = trouverNote('Note jardin mal rangée ' + k), b = J.api.d.branches.find(function (x) { return x.nom === 'Jardin'; });
    if (n && b) { n.branche = b.id; n.modifie = Date.now(); }
    var l = leconC(), texte = 'Une note qui parle de semis ou de terreau va dans Jardin, pas dans Business.';
    if (!l) l = c.lecon(texte, { etat: 'quarantaine', cas: k });
    l.cas = k; l.etat = k >= 3 ? 'active' : 'quarantaine';
    return l;
  }
  S({
    id: 'evaluateur', lettre: 'C', titre: 'L’Évaluateur et «\u00a0J’ai appris\u00a0»', statut: 'décidé', resume: 'Une erreur trois fois devient une règle.',
    heure: '09:30', echelle: 4, graine: 303,
    fiches: { c1: { quoi: 'Comprendre pourquoi le Classeur range le jardin dans Business.', pourquoi: 'La même erreur revient.', ou: 'Service Qualité, widget « J’ai appris ».', comment: 'Une leçon en quarantaine, puis une règle au 3e cas similaire.', fin: 'La règle est active ; le niveau de liberté ne change pas seul.', apres: 'Ton tap décide d’un niveau de plus, ou non.' } },
    etapes: [
      { agent: 'classeur', action: 'range une note jardin dans Business (cas 1)', duree: 2500, evt: 'jardin semis', effet: function (c) { erreurC(c, 1); }, tache: { id: 'c1', titre: 'Erreur de rangement', col: 'encours', par: 'Évaluateur', modele: 'code seul', contexte: 'petit', part: '0 %' } },
      { agent: 'evaluateur', action: 'corrige et écrit une leçon, en quarantaine (1 cas sur 3)', duree: 3500, effet: function (c) { corrigerC(c, 1); } },
      { agent: 'classeur', action: 'refait la même erreur (cas 2)', duree: 2500, evt: 'jardin', effet: function (c) { erreurC(c, 2); } },
      { agent: 'evaluateur', action: 'reconnaît un cas similaire : la leçon reste en quarantaine (2 sur 3)', duree: 3500, effet: function (c) { corrigerC(c, 2); } },
      { agent: 'classeur', action: 'refait la même erreur (cas 3)', duree: 2500, evt: 'argent jardin', effet: function (c) { erreurC(c, 3); } },
      { agent: 'evaluateur', action: 'troisième cas similaire : la leçon devient une règle active', detail: 'visible dans « J’ai appris »', duree: 3500, evt: 'leçons', tache: { id: 'c1', col: 'fait' }, effet: function (c) { corrigerC(c, 3); } },
      { agent: 'evaluateur', action: 'propose : le Classeur passe de « suggère » à « fait puis dit »', detail: 'la liberté n’augmente jamais seule : il faut ton tap', etat: 'attente', duree: 3500, tache: { id: 'c2', titre: 'Niveau de liberté du Classeur', col: 'avalider', par: 'Évaluateur' },
        effet: function (c) { c.demande({ agent: 'Évaluateur', quoi: 'Donner au Classeur le niveau « fait puis dit »', effet: 'niveau' }); } },
      { agent: 'orchestrateur', action: 'note la règle et attend ta décision', duree: 2500 }
    ],
    nettoyer: function () { delete J.api.d.libertes; },
    decisions: {
      niveau: function (c, ok) {
        if (ok) { J.api.d.libertes = Object.assign({}, libertes(), { classeur: 1 }); c.journal('Évaluateur (Qualité) : le Classeur passe à « fait puis dit » après ton tap'); }
        else c.journal('Évaluateur (Qualité) : le Classeur reste à « suggère »');
      }
    },
    bilan: ['Trois erreurs du Classeur : la leçon est passée de quarantaine à règle active.', 'Donner, ou non, un niveau de liberté de plus au Classeur.', 'Une règle naît au 3e cas similaire ; la liberté ne monte qu’avec ton tap.'],
    trace: { appris: 1, aValider: 1 },
    panneau: function (api, r) {
      var l = leconC(), lib = libertes();
      var cas = h('div', { class: 'sc-frise' }, [1, 2, 3].map(function (k) { return h('span', { class: l && l.cas >= k ? (k === 3 ? 'actif' : 'fait') : '', text: 'Cas ' + k + (k < 3 ? ' : quarantaine' : ' : règle active') }); }));
      var table = h('ul', { class: 'liste', id: 'c-libertes' }, Object.keys(LIBERTE_BASE).map(function (id) {
        var a = J.scenarios.agentInfo(id);
        return h('li', {}, h('span', { class: 'lt', text: a.nom }), h('span', { class: 'sc-ligne' }, NIVEAUX_LIBERTE.map(function (n, k) { return h('span', { class: 'ent-badge' + (lib[id] === k ? ' sc-jaune' : ' propose'), text: n }); })));
      }));
      return panneau('Leçon et niveaux de liberté', l ? (l.etat === 'active' ? 'règle active' : 'en quarantaine') : 'aucune leçon',
        l ? p(l.texte, 'phrase') : p('La leçon apparaîtra après la première correction.', 'texte-aide'), cas, table);
    }
  });

  /* =================================================================
     F. Les contrôles directs (décidé)
     ================================================================= */
  var LIENS_F = ['Journal du sommeil', 'Écran et sommeil'];
  S({
    id: 'controles', lettre: 'F', titre: 'Les contrôles directs', statut: 'décidé', resume: 'Un ordre par nom, pause, stop, retour arrière.',
    heure: '18:40', echelle: 1, graine: 606,
    fiches: { f1: { quoi: 'Relier tes notes sur le sommeil.', pourquoi: 'Ordre direct à l’Archiviste, par son nom.', ou: 'Branche Santé.', comment: 'Une copie de chaque note avant écriture.', fin: '2 notes reliées à « Sommeil régulier ».', apres: 'Ligne au journal.' },
      f2: { quoi: 'Renommer « Sieste courte ».', pourquoi: 'Le Classeur pense trouver un meilleur titre.', ou: 'Branche Santé.', comment: 'Lot de modification.', fin: 'Annulé par ton retour arrière.', apres: 'Le titre d’origine revient.' } },
    etapes: [
      { agent: 'toi', action: 'écris : « demande à l’Archiviste de relier mes notes sur le sommeil »', duree: 3000, evt: 'sommeil', tache: { id: 'f1', titre: 'Relier les notes du sommeil', col: 'afaire', par: 'Toi' } },
      { agent: 'archiviste', ordre: 'toi', action: 'reçoit l’ordre directement, par son nom', detail: 'l’Orchestrateur est seulement prévenu', duree: 3000, tache: { id: 'f1', col: 'encours', modele: 'code seul', contexte: 'petit', part: '0 %' } },
      { agent: 'archiviste', action: 'relie 2 notes à « Sommeil régulier » (copies gardées)', duree: 3500, evt: 'journal du sommeil écran et sommeil sommeil régulier', tache: { id: 'f1', col: 'fait' },
        effet: function (c) { LIENS_F.forEach(function (t) { var n = trouverNote(t); if (n && n.texte.indexOf('[[Sommeil régulier]]') < 0) c.modifier(n, { texte: n.texte + ' Voir [[Sommeil régulier]].' }); }); } },
      { agent: 'toi', action: 'mets le Relieur en pause', detail: 'il garde sa tâche, il ne fait plus rien', duree: 2500,
        effet: function () { var r = J.scenarios.etat(); if (r) r.agents.relieur = 'bloque'; } },
      { agent: 'toi', action: 'arrêtes tout le service Recherche', detail: 'Chercheur et Veilleur s’arrêtent', duree: 2500, tache: { id: 'f3', titre: 'Veille du soir', col: 'fait', par: 'Orchestrateur' },
        effet: function () { var r = J.scenarios.etat(); if (r) { r.agents.chercheur = 'bloque'; r.agents.veilleur = 'bloque'; var t = r.taches.find(function (x) { return x.id === 'f3'; }); if (t) t.arretee = true; } } },
      { agent: 'classeur', action: 'renomme « Sieste courte » en « Sieste de vingt minutes »', duree: 3000, tache: { id: 'f2', titre: 'Renommer une note', col: 'encours', par: 'Classeur' },
        effet: function (c) { var n = trouverNote('Sieste courte'); if (n) c.modifier(n, { titre: 'Sieste de vingt minutes', texte: n.texte.replace(/^Sieste courte/, 'Sieste de vingt minutes') }); } },
      { agent: 'toi', action: 'retour arrière du dernier lot : le titre d’origine revient', duree: 3000, tache: { id: 'f2', col: 'fait' },
        effet: function (c) {
          var d = J.api.d, s = (d.sauvegardesNotes || []).filter(function (x) { return x.sc === 'controles' && x.titre === 'Sieste courte'; })[0];
          var n = s && d.notes.find(function (x) { return x.id === s.id; });
          if (n) { n.titre = s.titre; n.texte = s.texte; d.sauvegardesNotes = d.sauvegardesNotes.filter(function (x) { return x !== s; }); }
          var t = J.scenarios.etat() && J.scenarios.etat().taches.find(function (x) { return x.id === 'f2'; }); if (t) t.arretee = true;
          c.journal('Retour arrière : « Sieste courte » retrouve son titre');
        } },
      { agent: 'toi', action: 'marques la branche Santé « ne pas toucher »', duree: 2500,
        effet: function () { var b = J.api.d.branches.find(function (x) { return x.nom === 'Santé'; }); if (b) b.protegee = 'controles'; } },
      { agent: 'relieur', action: 'repris, il veut relier une note de Santé : bloqué', detail: 'branche « ne pas toucher » : rien n’est écrit', etat: 'bloque', duree: 3000 },
      { agent: 'orchestrateur', action: 'résume : 1 ordre, 1 pause, 1 stop, 1 retour arrière, 1 blocage', duree: 2500 }
    ],
    nettoyer: function () { J.api.d.branches.forEach(function (b) { if (b.protegee === 'controles') delete b.protegee; }); },
    bilan: ['L’Archiviste a relié 2 notes sur ton ordre ; pause, stop et retour arrière ont marché.', 'Rien : les contrôles sont dans l’organigramme (Pause, Stop, Annuler le dernier lot).', 'Un ordre par nom va droit à l’agent ; « ne pas toucher » bloque tout.'],
    trace: { notes: [], modifiees: 2 },
    panneau: function (api, r) {
      var sante = J.api.d.branches.find(function (x) { return x.nom === 'Santé'; });
      return panneau('Tes contrôles', 'dans la démo', api.chiffres([['Notes reliées', LIENS_F.filter(function (t) { var n = trouverNote(t); return n && /\[\[Sommeil régulier\]\]/.test(n.texte); }).length],
        ['Agents arrêtés', Object.keys(r.agents).filter(function (k) { return r.agents[k] === 'bloque'; }).length], ['Santé', sante && sante.protegee ? 'ne pas toucher' : 'libre']]),
        p('Essaie toi-même : choisis un agent dans l’organigramme, puis Pause, Stop ou « Annuler le dernier lot ».', 'texte-aide'));
    }
  });

  /* =================================================================
     H. Les régions du cerveau (décidé, module de démo ; moteur « Quand X, alors Y » : proposé)
     ================================================================= */
  var ARRIVEES = [['Publicité reçue par mail', 'ignorer', 'aucun lien avec tes projets'], ['Ancien ticket de caisse', 'archiver', 'utile un jour, pas maintenant'],
    ['Remarque sans source sur le sommeil', 'quarantaine', 'à vérifier avant de garder'], ['Séance de gainage du jour', 'transmettre', 'lié au projet Sport']];
  S({
    id: 'regions', lettre: 'H', titre: 'Les régions du cerveau', statut: 'décidé', resume: 'Filtrer, peser, puis proposer une routine.',
    heure: '07:50', echelle: 1, graine: 808,
    fiches: { h1: { quoi: 'Filtrer 4 notes qui arrivent.', pourquoi: 'Ne garder que ce qui sert.', ou: 'Thalamus (filtre d’entrée).', comment: 'Code seul : ignorer, archiver, quarantaine ou transmettre, raison au journal.', fin: '4 décisions écrites.', apres: 'L’amygdale pèse la note transmise.' } },
    etapes: [
      { agent: 'orchestrateur', service: 'Préfrontal', action: 'active la vue « Régions » de la Mémoire (désactivée par défaut)', duree: 2500, effet: function () { J.api.d.vueRegions = 'regions'; } },
      { agent: 'analyseur', service: 'Hippocampe', action: '4 notes arrivent', duree: 2500, evt: 'notes', tache: { id: 'h1', titre: 'Filtrer 4 notes', col: 'encours', par: 'Orchestrateur', modele: 'code seul', contexte: 'petit', part: '0 %' } },
      { agent: 'archiviste', service: 'Thalamus', action: 'ignore « Publicité reçue par mail »', detail: 'raison : aucun lien avec tes projets', duree: 2500 },
      { agent: 'archiviste', service: 'Thalamus', action: 'archive « Ancien ticket de caisse » ; quarantaine pour la remarque sans source', duree: 3000 },
      { agent: 'archiviste', service: 'Thalamus', action: 'transmet « Séance de gainage du jour »', detail: 'raison : lié au projet Sport', duree: 2500, evt: 'gainage sport', tache: { id: 'h1', col: 'fait' },
        effet: function (c) { c.note({ branche: 'Sport', titre: 'Séance de gainage du jour', texte: 'Séance de gainage du jour\nTrois fois quarante secondes. Voir [[Gainage quotidien]].' }); } },
      { agent: 'evaluateur', service: 'Amygdale', action: 'donne un score d’importance : 0,78', detail: 'plus le score est haut, plus le neurone est gros', duree: 3000, evt: 'séance de gainage du jour',
        effet: function () { var n = trouverNote('Séance de gainage du jour'); if (n) n.importance = 0.78; } },
      { agent: 'orchestrateur', service: 'Ganglions', action: 'choisit le modèle : code seul suffit', duree: 2500 },
      { agent: 'archiviste', service: 'Néocortex', action: 'range la note dans Sport : 3e fois réussie', duree: 3000, evt: 'sport' },
      { agent: 'coach', service: 'Cervelet', action: 'propose une routine : « Quand une séance arrive, alors la ranger dans Sport »', detail: 'moteur « Quand X, alors Y » : proposé', etat: 'attente', duree: 3500,
        effet: function (c) { c.demande({ agent: 'Cervelet', quoi: 'Routine : quand une séance arrive, alors la ranger dans Sport', effet: 'routine' }); } }
    ],
    nettoyer: function () { if (J.api.d.vueRegions === 'regions') delete J.api.d.vueRegions; },
    decisions: { routine: function (c, ok) { c.journal(ok ? 'Cervelet : routine acceptée (dans la démo, elle ne s’exécute pas)' : 'Cervelet : routine refusée'); } },
    bilan: ['Le thalamus a filtré 4 notes ; l’amygdale a pesé la séance ; le cervelet propose une routine.', 'Accepter, ou non, la routine « Quand X, alors Y » dans « À valider ».', 'Une action réussie 3 fois devient une routine proposée.'],
    trace: { notes: ['Séance de gainage du jour'], aValider: 1 },
    panneau: function (api, r) {
      var vue = h('button', { class: 'btn', type: 'button', id: 'h-vue', text: 'Ouvrir la vue Régions', onclick: function () { if (J.vues.memoire) J.vues.memoire.vue('regions'); location.hash = '#memoire'; } });
      return panneau('Filtre d’entrée (thalamus)', 'raison au journal', h('ul', { class: 'liste' }, ARRIVEES.slice(0, r.i >= 5 ? 4 : Math.max(0, r.i - 2)).map(function (x) {
        return h('li', {}, h('span', { class: 'lt', text: x[0] }), h('span', { class: 'ent-badge' + (x[1] === 'transmettre' ? ' sc-jaune' : ''), text: x[1] + ' : ' + x[2] }));
      })), J.api.d.vueRegions ? vue : null);
    }
  });

  /* =================================================================
     I. La digestion du contexte (décidé)
     ================================================================= */
  var DIGESTION = [
    ['Porte d’entrée', 'archiviste', 'les 200 conversations sont copiées ; le brut est rangé à part', [0, 0, 0, 0], 6],
    ['Atomisation', 'analyseur', 'chaque conversation est coupée en idées simples', [412, 0, 0, 0], 8],
    ['Association', 'relieur', 'les idées proches sont reliées', [412, 0, 0, 9], 10],
    ['Consolidation', 'archiviste', 'les doublons sont fusionnés', [341, 71, 0, 9], 11],
    ['Abstraction', 'penseur', 'des concepts naissent des idées répétées', [341, 71, 0, 22], 12],
    ['Reconsolidation', 'evaluateur', 'les contradictions sont tranchées', [341, 71, 0, 22], 12],
    ['Réflexion de jour', 'evaluateur', 'les 15 questions sont reposées', [338, 74, 7, 24], 14]
  ];
  var MESURES_I = ['Notes', 'Doublons éliminés', 'Contradictions résolues', 'Concepts créés'];
  S({
    id: 'digestion', lettre: 'I', titre: 'La digestion du contexte', statut: 'décidé', resume: '200 conversations digérées en 7 étapes.',
    heure: '22:00', echelle: 6, graine: 909,
    fiches: { i1: { quoi: 'Digérer 200 conversations importées (fictives).', pourquoi: 'Transformer un gros lot en notes utiles.', ou: 'Mémoire, à côté du brut.', comment: '7 étapes ; un score sur 15 questions avant et après chaque étape.', fin: 'Le score ne monte plus.', apres: 'Le brut reste intact ; une note résume le lot.' } },
    etapes: [{ agent: 'toi', action: 'importes 200 conversations (fictives)', duree: 2500, evt: 'conversation import', tache: { id: 'i1', titre: 'Digérer 200 conversations', col: 'encours', par: 'Toi', modele: 'local', contexte: 'grand (par morceaux)', part: '0 %' } }]
      .concat(DIGESTION.map(function (x, k) {
        var avant = k ? DIGESTION[k - 1][4] : 5, inutile = x[4] === avant && k > 0;
        return { agent: x[1], action: x[0] + ' : ' + x[2], detail: 'score ' + avant + ' / 15 puis ' + x[4] + ' / 15' + (inutile ? ' : inutile pour l’instant' : ''), duree: k === 6 ? 3500 : 3000, evt: k === 2 ? 'liens idées' : null,
          tache: k === 6 ? { id: 'i1', col: 'fait' } : null,
          effet: k === 6 ? function (c) {
            c.note({ branche: 'Réflexion', titre: 'Digestion de 200 conversations', texte: 'Digestion de 200 conversations\n338 notes, 74 doublons éliminés, 7 contradictions résolues, 24 concepts. Score : 5 puis 14 sur 15. Le brut n’a pas changé.' });
            c.lecon('La reconsolidation n’aide pas encore sur un petit lot : elle attendra un plus gros import.', { etat: 'quarantaine', cas: 1 });
          } : null };
      })).concat([{ agent: 'orchestrateur', action: 'vérifie : le brut n’a jamais été modifié', duree: 2500 }]),
    bilan: ['7 étapes : 338 notes, 74 doublons éliminés, 7 contradictions, 24 concepts ; score 5 puis 14 sur 15.', 'Rien : la note « Digestion de 200 conversations » est dans Réflexion.', 'Une étape sans progrès s’affiche « inutile pour l’instant » ; le brut ne change jamais.'],
    trace: { notes: ['Digestion de 200 conversations'], appris: 1 },
    panneau: function (api, r) {
      var k = Math.min(DIGESTION.length, Math.max(0, r.i - 1)), apres = k ? DIGESTION[k - 1][3] : [0, 0, 0, 0], max = [412, 74, 7, 24];
      var s = '';
      MESURES_I.forEach(function (m, i) {
        var y = 14 + i * 42, w = Math.round(apres[i] / max[i] * 300);
        s += '<text x="0" y="' + (y + 14) + '" fill="#EAF5FF" font-size="16">' + m + '</text>';
        s += '<rect x="230" y="' + y + '" width="300" height="20" fill="none" stroke="#4CC9FF" stroke-opacity=".3"/><rect x="230" y="' + y + '" width="' + w + '" height="20" fill="#4CC9FF" fill-opacity=".8"/>';
        s += '<text x="540" y="' + (y + 15) + '" fill="#EAF5FF" font-size="16">' + apres[i] + '</text>';
      });
      var graphe = h('div', { class: 'sc-graphe', html: '<svg viewBox="0 0 600 180" role="img" aria-label="Avant et après la digestion">' + s + '</svg>' });
      var lignes = h('ul', { class: 'liste', id: 'i-scores' }, DIGESTION.slice(0, k).map(function (x, j) {
        var avant = j ? DIGESTION[j - 1][4] : 5, inutile = j > 0 && x[4] === avant;
        return h('li', {}, h('span', { class: 'lt', text: x[0] }), h('span', { class: 'ent-badge' + (inutile ? ' propose' : ''), text: avant + ' puis ' + x[4] + ' / 15' + (inutile ? ' : inutile pour l’instant' : '') }));
      }));
      return panneau('Avant / après', 'score sur 15 questions', graphe, lignes, p('Le brut (les 200 conversations) n’est jamais modifié.', 'texte-aide'));
    }
  });

  /* =================================================================
     J. Le service Business (à vérifier : abonnement Grok, rôles non fixés)
     ================================================================= */
  var LOT_J = ['Publication : les nouveautés de la semaine', 'Publication : trois conseils d’entretien', 'Publication : la question du jour',
    'Réponse client : délai de livraison', 'Réponse client : échange de taille'];
  var QUOTA_J = [100, 100, 88, 70, 52, 34, 18, 0, 0, 0];
  function quotaJ(r) { return QUOTA_J[Math.max(0, Math.min(QUOTA_J.length - 1, r.i - 1))]; }
  S({
    id: 'business', lettre: 'J', titre: 'Le service Business', statut: 'à vérifier', resume: 'Une équipe par business, un lot à valider.',
    heure: '13:30', echelle: 2, graine: 1010,
    fiches: { j1: { quoi: 'Préparer la semaine de la « Boutique d’exemple ».', pourquoi: 'Le business avance sans toi, sauf pour publier.', ou: 'Équipe Boutique, sa propre machine.', comment: 'Quota Grok partagé ; une équipe ne voit jamais le contexte d’une autre.', fin: '3 publications et 2 réponses en un lot.', apres: 'Le lot attend ton tap dans « À valider ».' } },
    etapes: [
      { agent: 'chef-business', action: 'reçoit l’objectif de la semaine de la « Boutique d’exemple »', duree: 2500, evt: 'idées business', tache: { id: 'j1', titre: 'Semaine de la boutique', col: 'encours', par: 'Orchestrateur', modele: 'Grok (quota partagé)', contexte: 'équipe Boutique seulement', part: 'quota Grok' } },
      { agent: 'veille-business', action: 'suit le marché de la boutique', detail: 'elle ne voit pas le contexte des autres équipes', duree: 3000 },
      { agent: 'contenu', action: 'prépare 3 publications', duree: 3500 },
      { agent: 'support', action: 'prépare 2 réponses clients', duree: 3000 },
      { agent: 'plume', action: 'l’équipe Réseaux travaille aussi : le quota partagé baisse vite', duree: 3000 },
      { agent: 'chef-business', action: 'regroupe les 5 textes en un seul lot', duree: 2500 },
      { agent: 'orchestrateur', action: 'envoie le lot dans « À valider » : un tap pour tout, ou ligne par ligne', etat: 'attente', duree: 3000, tache: { id: 'j1', col: 'avalider' },
        effet: function (c) { c.demande({ agent: 'Chef de business', quoi: 'Lot de la Boutique d’exemple : 3 publications et 2 réponses clients', irreversible: true, effet: 'lot', lot: LOT_J.map(function (t) { return { texte: t }; }) }); } },
      { agent: 'contenu', action: 'quota Grok à zéro : l’équipe s’arrête', detail: 'aucune bascule vers un modèle payant', etat: 'bloque', duree: 3000 },
      { agent: 'orchestrateur', action: 'note : reprise quand le quota revient', duree: 2500 }
    ],
    decisions: { lot: function (c, ok, x) { var n = (x.lot || []).filter(function (l) { return l.decision ? l.decision === 'ok' : ok; }).length; c.journal('Business : ' + n + ' ligne(s) du lot validée(s) ; dans la démo, rien n’est publié'); } },
    bilan: ['L’équipe Boutique a préparé 5 textes ; le quota Grok partagé est tombé à zéro.', 'Valider le lot d’un tap, ou ligne par ligne, dans « À valider ».', 'Une équipe ne voit jamais le contexte d’une autre ; à zéro, tout s’arrête.'],
    trace: { aValider: 1 },
    panneau: function (api, r) {
      var q = quotaJ(r), jauge = h('div', { class: 'sc-jauge' + (q < 35 ? ' bas' : ''), id: 'j-quota' }), i = h('i'); i.style.width = q + '%'; jauge.appendChild(i);
      return panneau('Boutique d’exemple', 'équipe séparée', h('div', { class: 'sc-bandeau', id: 'j-bandeau', text: 'À vérifier : règles de l’abonnement Grok. Rôles à choisir.' }),
        h('div', { class: 'sc-ligne' }, h('b', { text: 'Quota Grok partagé : ' + q + ' %' })), jauge,
        h('div', { class: 'sc-grille' }, bloc('Équipe Boutique', p('Chef, Veille, Contenu, Support. Une machine pour l’équipe.')), bloc('Équipe Réseaux', p('Plume X, Statisticien. Contexte séparé : aucune donnée partagée.'))));
    }
  });

  /* =================================================================
     K. Le service Trading (décidé, papier seulement)
     ================================================================= */
  var IDEES_K = [
    { actif: 'Indice monde (exemple)', sens: 'achat', entree: 100, stop: 97, cible: 106, risque: 0.4, essai: '58 % de réussite sur 3 ans simulés' },
    { actif: 'Paire de devises (exemple)', sens: 'vente', entree: 50, stop: 0, cible: 48, risque: 0.3, essai: '51 % de réussite sur 3 ans simulés' },
    { actif: 'Action technologique (exemple)', sens: 'achat', entree: 80, stop: 76, cible: 92, risque: 1.2, essai: '62 % de réussite, mais pertes fortes' }
  ];
  /* Une idée refusée va au journal des essais du widget Trading (statut « refuse », avec la raison du code) */
  function refuserK(x) { var t = J.api.d.trading; if (t && t.trades) t.trades.push({ id: J.api.uid(), t: Date.now(), actif: x.actif, sens: x.sens, entree: x.entree, stop: x.stop, cible: x.cible, risque: x.risque, statut: 'refuse', raison: verdictK(x) || 'Refusé', sc: 'trading' }); }
  function verdictK(x) { return J.tradingVerifier ? J.tradingVerifier(x) : null; }
  S({
    id: 'trading', lettre: 'K', titre: 'Le service Trading', statut: 'décidé', resume: 'La nuit : idées, essai, mur de risque, rapport.',
    heure: '01:00', echelle: 6, graine: 1111,
    fiches: { k1: { quoi: 'Trouver et tester des idées de trade papier.', pourquoi: 'S’entraîner sans argent réel.', ou: 'Service Trading, la nuit.', comment: 'Chercheur, Quant, Gardien du risque (vérificateur), Rapporteur. Le mur de risque est du code.', fin: 'Un rapport au réveil.', apres: 'Une idée acceptée attend ton tap ; aucun ordre réel.' } },
    etapes: [
      { agent: 'chercheur', action: 'trouve 3 idées dans des sources choisies', duree: 3000, evt: 'argent', tache: { id: 'k1', titre: 'Idées de la nuit', col: 'encours', par: 'Orchestrateur', modele: 'local', contexte: 'moyen', part: '0 %' } },
      { agent: 'quant', action: 'teste les 3 idées sur le passé (backtest simulé)', duree: 3500 },
      { agent: 'gardien', action: 'mur de risque : idée 2 refusée', detail: 'raison donnée par le code', duree: 3000,
        effet: function () { refuserK(IDEES_K[1]); } },
      { agent: 'gardien', action: 'mur de risque : idée 3 refusée', detail: 'risque au-dessus de 0,5 %', duree: 3000,
        effet: function () { refuserK(IDEES_K[2]); } },
      { agent: 'gardien', action: 'idée 1 acceptée par le mur de risque', duree: 2500 },
      { agent: 'rapporteur', action: 'écrit le rapport du matin', duree: 3500, evt: 'argent bilan', tache: { id: 'k1', col: 'avalider' },
        effet: function (c) {
          c.note({ branche: 'Argent', titre: 'Rapport trading de la nuit', texte: 'Rapport trading de la nuit\n3 idées, 2 refusées par le mur de risque (stop absent, risque trop haut), 1 proposée en papier. Aucun ordre réel.' });
          c.demande({ agent: 'Rapporteur', quoi: 'Ouvrir un trade papier : achat Indice monde (exemple), risque 0,4 %', effet: 'papier' });
        } },
      { agent: 'orchestrateur', action: 'rappel : papier seulement, aucune clé, aucun marché de prédiction', duree: 3000 },
      { agent: 'rapporteur', action: 'le rapport attend ton réveil', etat: 'attente', duree: 2500 }
    ],
    nettoyer: function () { var t = J.api.d.trading; if (t && t.trades) t.trades = t.trades.filter(function (x) { return x.sc !== 'trading'; }); },
    decisions: {
      papier: function (c, ok) {
        var x = IDEES_K[0], t = J.api.d.trading;
        if (ok && t && !verdictK(x)) { t.trades.push({ id: J.api.uid(), t: Date.now(), actif: x.actif, sens: x.sens, entree: x.entree, stop: x.stop, cible: x.cible, risque: x.risque, statut: 'ouvert', sc: 'trading' }); c.journal('Trading : trade papier ouvert (aucun argent réel)'); }
        else c.journal('Trading : idée refusée, rien n’est ouvert');
      }
    },
    bilan: ['3 idées, 2 refusées par le mur de risque, 1 proposée ; un rapport est écrit.', 'Ouvrir, ou non, le trade papier proposé dans « À valider ».', 'Le code dit non avant toi : aucun ordre réel, jamais.'],
    trace: { notes: ['Rapport trading de la nuit'], aValider: 1 },
    panneau: function (api, r) {
      var vus = r.i >= 5 ? 3 : r.i >= 3 ? r.i - 2 : 0;
      var mur = h('ul', { class: 'liste', id: 'k-mur' }, IDEES_K.map(function (x, k) {
        var v = verdictK(x), montre = k === 0 ? r.i >= 5 : k === 1 ? r.i >= 3 : r.i >= 4;
        return h('li', {}, h('span', { class: 'lt', text: 'Idée ' + (k + 1) + ' · ' + x.actif + ' · ' + x.essai }),
          h('span', { class: 'ent-badge' + (montre && v ? ' propose' : montre ? ' sc-jaune' : ''), text: !montre ? 'en attente' : v ? v : 'acceptée' }));
      }));
      var pal = J.tradingPalier ? J.tradingPalier() : null;
      return panneau('Mur de risque', vus + ' sur 3 vérifiées', mur,
        pal ? h('div', { class: 'sc-frise cinq' }, pal.noms.map(function (n, k) { return h('span', { class: k < pal.n ? 'fait' : k === pal.n ? 'actif' : '', text: n }); })) : null,
        p('Papier seulement : aucun ordre réel, aucune clé, aucun marché de prédiction.', 'texte-aide'));
    }
  });

  /* =================================================================
     L. Journal de vie et Réflexion (décidé, nom « Carnet » provisoire)
     ================================================================= */
  var MATIN_L = [['Comment as-tu dormi ?', '7 h, réveil facile'], ['Ton énergie ?', '4 sur 5'], ['Ton intention du jour ?', 'Finir la séance et réviser']];
  var SOIR_L = [['Ce qui a marché ?', 'La séance du matin'], ['Ce qui a coincé ?', 'Trop d’écran le soir'], ['Ta note du jour ?', '7 sur 10']];
  /* Corrélation calculée par le code (Pearson), jamais par l'IA : sommeil et humeur des 7 derniers jours */
  function correlationL() {
    var d = J.api.d, x = [], y = [];
    for (var i = 6; i >= 0; i--) { var f = d.forme[J.api.auj(-i)]; if (f && typeof f.sommeil === 'number' && typeof f.humeur === 'number') { x.push(f.sommeil); y.push(f.humeur); } }
    if (x.length < 3) return null;
    var mx = x.reduce(function (a, b) { return a + b; }, 0) / x.length, my = y.reduce(function (a, b) { return a + b; }, 0) / y.length, sxy = 0, sxx = 0, syy = 0;
    x.forEach(function (v, k) { sxy += (v - mx) * (y[k] - my); sxx += (v - mx) * (v - mx); syy += (y[k] - my) * (y[k] - my); });
    var r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0, haut = [], bas = [];
    x.forEach(function (v, k) { (v >= 7 ? haut : bas).push(y[k]); });
    function moy(l) { return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : null; }
    return { r: r, n: x.length, haut: moy(haut), bas: moy(bas) };
  }
  function phraseL(c) {
    if (!c) return 'Pas assez de jours notés pour calculer un lien.';
    var force = Math.abs(c.r) >= 0.5 ? 'net' : Math.abs(c.r) >= 0.3 ? 'faible' : 'quasi nul';
    var s = 'Sur ' + c.n + ' jours, le lien entre sommeil et humeur est ' + force + ' (r = ' + J.api.nombre(c.r, 2) + ').';
    if (c.haut != null && c.bas != null) s += ' Humeur moyenne : ' + J.api.nombre(c.haut, 1) + ' après 7 h ou plus, ' + J.api.nombre(c.bas, 1) + ' sinon.';
    return s;
  }
  S({
    id: 'vie', lettre: 'L', titre: 'Journal de vie et Réflexion', statut: 'décidé', resume: 'Matin, soir, pensée au propre, rapport de semaine.',
    heure: '07:30', echelle: 30, graine: 1212,
    fiches: { l1: { quoi: 'Mettre au propre une pensée du soir.', pourquoi: 'Garder les idées, voir leurs failles.', ou: 'Carnet (nom provisoire), branche Réflexion.', comment: 'Rédacteur de pensée : version propre, retours critiques séparés, liens.', fin: 'Une note propre et ses critiques.', apres: 'Le rapport de la semaine la reprend.' } },
    etapes: [
      { agent: 'coach', action: 'bilan du matin : 3 questions en 20 secondes', duree: 3000, evt: 'sommeil forme', tache: { id: 'l0', titre: 'Bilan du matin', col: 'fait', par: 'Toi' } },
      { agent: 'coach', action: 'bilan du soir : 3 questions', duree: 3000, evt: 'bilan', tache: { id: 'l2', titre: 'Bilan du soir', col: 'fait', par: 'Toi' } },
      { agent: 'toi', action: 'écris une pensée brute', detail: '« je devrais moins regarder mon téléphone le soir, ça me fatigue »', duree: 2500, tache: { id: 'l1', titre: 'Pensée du soir', col: 'encours', par: 'Toi', modele: 'local', contexte: 'petit', part: '0 %' } },
      { agent: 'penseur', action: 'rend une version propre', duree: 3500, evt: 'écran et sommeil',
        effet: function (c) { c.note({ branche: 'Réflexion', titre: 'Moins d’écran le soir', texte: 'Moins d’écran le soir\nLe téléphone le soir semble me fatiguer : je coupe l’écran une heure avant de dormir. Voir [[Écran et sommeil]] et [[Sommeil régulier]].' }); } },
      { agent: 'penseur', action: 'ajoute des retours critiques, à part', detail: 'faille : une seule semaine ; contre-argument : la fatigue vient peut-être du sport ; chiffre à vérifier : l’heure du coucher', duree: 3500, tache: { id: 'l1', col: 'fait' } },
      { agent: 'relieur', action: 'relie la pensée à 2 notes proches', duree: 2500, evt: 'sommeil régulier' },
      { agent: 'rapporteur', action: 'rapport de la semaine : la corrélation est calculée par le code', detail: 'jamais par l’IA', duree: 3500,
        effet: function (c) { c.note({ branche: 'Réflexion', titre: 'Rapport de la semaine', texte: 'Rapport de la semaine\n' + phraseL(correlationL()) + '\nPas un avis médical. Données locales seulement.' }); } },
      { agent: 'orchestrateur', action: 'rappel : pas un avis médical, données locales seulement', duree: 2500 }
    ],
    bilan: ['Bilans du matin et du soir notés ; la pensée est au propre, ses critiques à part.', 'Rien : le rapport de la semaine est dans Réflexion.', 'Le lien sommeil et humeur est calculé par le code ; ce n’est pas un avis médical.'],
    trace: { notes: ['Moins d’écran le soir', 'Rapport de la semaine'] },
    panneau: function (api, r) {
      function qr(l) { return l.map(function (x) { return p(x[0] + ' ' + x[1] + '.'); }); }
      var blocs = [bloc.apply(null, ['Matin'].concat(qr(MATIN_L))), bloc.apply(null, ['Soir'].concat(qr(SOIR_L)))];
      if (r.i >= 5) blocs = [bloc('Version propre', p('Je coupe l’écran une heure avant de dormir.')), bloc('Retours critiques (à part)', p('Faille : une seule semaine observée.'), p('Contre-argument : la fatigue vient peut-être du sport.'), p('Chiffre à vérifier : l’heure du coucher.')) ];
      return panneau('Carnet', 'nom provisoire', h('div', { class: 'sc-grille' }, blocs),
        r.i >= 7 ? h('p', { class: 'phrase', id: 'l-correlation', text: phraseL(correlationL()) }) : null,
        p('Pas un avis médical. Données locales seulement.', 'texte-aide'));
    }
  });
  /* =================================================================
     X. La Plume X (décidé ; publication : verrou, jamais d'envoi réel)
     ================================================================= */
  var BROUILLON_X = { avant: 'Dormir c’est important pour le sport, faut dormir plus.', apres: 'Le sommeil fait partie de l’entraînement : 7 h par nuit, même la veille d’une séance.' };
  S({
    id: 'plume', lettre: 'X', titre: 'La Plume X', statut: 'décidé', resume: 'Un brouillon de post, relu, puis ton tap.',
    heure: '17:10', echelle: 1, graine: 1313,
    fiches: { x1: { quoi: 'Préparer un post sur le thème qui monte.', pourquoi: 'Tes chiffres X montrent ce qui intéresse.', ou: 'Service Réseaux, branche X.', comment: 'Tendance calculée par le code, brouillon par la Plume, relecture.', fin: 'Un brouillon relu.', apres: 'Publication : verrou, il faut ton tap (rien n’est publié dans la démo).' } },
    etapes: [
      { agent: 'statisticien', action: 'calcule les tendances : 30 jours contre les 30 d’avant', detail: 'calcul fait par le code', duree: 3000, evt: 'x statistiques', tache: { id: 'x1', titre: 'Post de la semaine', col: 'encours', par: 'Orchestrateur', modele: 'local', contexte: 'petit', part: '0 %' } },
      { agent: 'plume', action: 'choisit le thème du post', detail: 'celui qui monte le plus', duree: 2500, evt: 'sport' },
      { agent: 'plume', action: 'écrit un premier brouillon', duree: 3500, evt: 'fil sur le sommeil',
        effet: function (c) { c.note({ branche: 'X', titre: 'Brouillon : le sommeil et le sport', texte: 'Brouillon : le sommeil et le sport\n' + BROUILLON_X.avant }); } },
      { agent: 'relecteur', action: 'relit : phrase trop vague, sans chiffre', duree: 3000 },
      { agent: 'plume', action: 'corrige le brouillon après relecture', duree: 3000,
        effet: function (c) { var n = trouverNote('Brouillon : le sommeil et le sport'); if (n) { n.texte = 'Brouillon : le sommeil et le sport\n' + BROUILLON_X.apres; n.modifie = Date.now(); } } },
      { agent: 'plume', action: 'demande ton tap pour publier', detail: 'verrou « publication »', etat: 'attente', duree: 3000, tache: { id: 'x1', col: 'avalider' },
        effet: function (c) { c.demande({ agent: 'Plume X', quoi: 'Publier : « ' + BROUILLON_X.apres + ' »', irreversible: true, effet: 'publier' }); } },
      { agent: 'orchestrateur', action: 'attend ta décision ; rien ne part sans toi', duree: 3000 }
    ],
    decisions: { publier: function (c, ok) { c.journal(ok ? 'Plume X : publication acceptée ; dans la démo, rien n’est publié' : 'Plume X : publication refusée, le brouillon reste une note'); } },
    bilan: ['La Plume X a écrit un brouillon sur le thème qui monte ; le Relecteur l’a fait corriger.', 'Publier, ou non, le post dans « À valider » (verrou).', 'Un brouillon devient une note X ; la publication attend toujours ton tap.'],
    trace: { notes: ['Brouillon : le sommeil et le sport'], aValider: 1 },
    panneau: function (api, r) {
      if (r.i < 3) return null;
      return panneau('Brouillon', r.i >= 5 ? 'relu' : 'premier jet', h('div', { class: 'sc-grille' }, bloc('Premier jet', p(BROUILLON_X.avant)), r.i >= 5 ? bloc('Après relecture', p(BROUILLON_X.apres)) : bloc('Relecture', p('En cours.', 'texte-aide'))));
    }
  });
})();
