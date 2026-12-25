/* =====================================================================
   Page « Révisions » : chargée à la première ouverture (V4 bis, poids au démarrage).
   La carte et les données restent dans widgets/revisions.js.
   ===================================================================== */
(function () {
  'use strict';
  var O = JARVIS.revisionsOutils, MATIERES = O.MATIERES, CONTROLES = O.CONTROLES, preparer = O.preparer, maitrise = O.maitrise, joursJusque = O.joursJusque, aVenir = O.aVenir, dans = O.dans;

  /* Phrase d'analyse : calculée par le code, jamais par une IA */
  function phraseAnalyse(api) {
    var c = (api.d.controles || []).filter(function (x) { var n = joursJusque(api, x.jour); return n >= 0 && n <= 7; });
    if (!c.length) return null;
    var p = c[0], faible = MATIERES.slice().sort(function (a, b) { return a[1] - b[1]; })[0];
    return api.pluriel(c.length, 'contrôle', 'contrôles') + ' dans les 7 prochains jours ; le premier, ' + p.matiere + ', dans ' + api.pluriel(joursJusque(api, p.jour), 'jour', 'jours') +
      ', avec ' + maitrise(p.matiere) + ' % de maîtrise. Matière la plus faible : ' + faible[0] + ' (' + faible[1] + ' %).';
  }

  /* ---------------- Atelier de séance : quiz de 8 questions, fiche d'une page, carte mentale ---------------- */
  var BANQUE = {
    'Les phases de la Lune': {
      fiche: ['La Lune ne brille pas : elle renvoie la lumière du Soleil.', 'Elle fait un cycle complet en 29 jours et demi.', 'Nouvelle lune : la face éclairée est de l’autre côté.', 'Pleine lune : on voit toute la face éclairée.', 'Premier et dernier quartier : on en voit la moitié.'],
      carte: [['Lumière', 'celle du Soleil, renvoyée'], ['Cycle', '29 jours et demi'], ['Pleine lune', 'face éclairée entière'], ['Quartiers', 'la moitié éclairée']],
      quiz: [['La lumière de la Lune vient', ['du Soleil', 'de la Lune', 'des étoiles'], 0], ['Un cycle complet dure environ', ['7 jours', '29 jours', '60 jours'], 1], ['À la nouvelle lune, on voit', ['presque rien', 'la moitié', 'tout'], 0],
        ['À la pleine lune, on voit', ['un croissant', 'la face éclairée entière', 'rien'], 1], ['Au premier quartier, on voit', ['la moitié', 'un quart', 'tout'], 0], ['Combien de phases principales ?', ['deux', 'huit', 'vingt'], 1],
        ['Après la nouvelle lune vient', ['le premier croissant', 'la pleine lune', 'le dernier quartier'], 0], ['Chaque jour, la Lune se lève', ['plus tôt', 'plus tard', 'à la même heure'], 1]]
    },
    'Les familles de feuilles': {
      fiche: ['Une feuille simple a un seul limbe.', 'Une feuille composée a plusieurs folioles.', 'Les nervures portent l’eau.', 'Feuilles opposées : deux par nœud ; alternes : une par nœud.', 'Le bord peut être lisse ou denté.'],
      carte: [['Simple', 'un seul limbe'], ['Composée', 'plusieurs folioles'], ['Place', 'opposée ou alterne'], ['Bord', 'lisse ou denté']],
      quiz: [['Une feuille simple a', ['un limbe', 'cinq limbes', 'aucun limbe'], 0], ['Les morceaux d’une feuille composée sont', ['des pétales', 'des folioles', 'des racines'], 1], ['Deux feuilles face à face sont', ['opposées', 'alternes', 'dentées'], 0],
        ['Les nervures portent', ['le pollen', 'l’eau', 'les graines'], 1], ['Une feuille par nœud : elles sont', ['alternes', 'opposées', 'composées'], 0], ['Un bord en petites pointes est', ['lisse', 'denté', 'rond'], 1],
        ['Le trèfle a une feuille', ['composée', 'simple', 'sans nervure'], 0], ['Pour un herbier, on note', ['le prix', 'le nom et le lieu', 'la météo seulement'], 1]]
    },
    'Les nœuds marins': {
      fiche: ['Le nœud de chaise fait une boucle qui ne glisse pas.', 'Le nœud plat relie deux cordes de même taille.', 'Le nœud de cabestan attache vite à un poteau.', 'Le nœud en huit arrête la corde.', 'Un bon nœud se défait à la main.'],
      carte: [['Chaise', 'boucle qui ne glisse pas'], ['Plat', 'deux cordes pareilles'], ['Cabestan', 'attache à un poteau'], ['En huit', 'arrête la corde']],
      quiz: [['Une boucle qui ne glisse pas :', ['nœud de chaise', 'nœud plat', 'nœud en huit'], 0], ['Relier deux cordes pareilles :', ['cabestan', 'nœud plat', 'nœud en huit'], 1], ['Attacher vite à un poteau :', ['cabestan', 'nœud plat', 'chaise'], 0],
        ['Arrêter le bout d’une corde :', ['nœud plat', 'nœud en huit', 'cabestan'], 1], ['Un bon nœud', ['se défait à la main', 'se coupe', 'fond'], 0], ['Le nœud plat demande des cordes', ['très différentes', 'de même taille', 'mouillées'], 1],
        ['Le nœud de chaise sert à', ['faire une boucle', 'peser', 'mesurer'], 0], ['On vérifie un nœud', ['jamais', 'en tirant dessus', 'en le mouillant'], 1]]
    }
  };
  var atelier = null;         // { chapitre, reponses: {}, branche } : séance générée (en mémoire)
  var dernierDeplacement = null;

  /* Replanifier : la séance passe au prochain jour libre avant son contrôle (sinon au plus tôt) ; « Annuler » la remet */
  function replanifier(api, x) {
    var d = api.d, c = (d.controles || []).find(function (y) { return y.matiere === x.matiere; }), limite = c ? joursJusque(api, c.jour) - 1 : 13, debut = joursJusque(api, x.jour);
    var libre = function (j) { var jr = api.auj(j); return !d.seancesRevision.some(function (y) { return y !== x && y.jour === jr; }); }, cible = null, j;
    for (j = debut + 1; j <= Math.min(13, limite); j++) if (libre(j)) { cible = j; break; }
    if (cible == null) for (j = debut - 1; j >= 0; j--) if (libre(j)) { cible = j; break; }
    if (cible == null) return;
    dernierDeplacement = { id: x.id, jour: x.jour };
    x.jour = api.auj(cible);
    api.journal('révision', 'Séance déplacée : ' + x.matiere + ', ' + api.jourMoyen(x.jour).toLowerCase()); api.rafraichir();
  }
  function panneauAtelier(api) {
    var h = api.h, chapitres = Object.keys(BANQUE);
    var choix = h('select', { id: 'rev-chapitre', 'aria-label': 'Chapitre' }, chapitres.map(function (c) { return h('option', { value: c, text: c }); }));
    if (atelier) choix.value = atelier.chapitre;
    var bouton = h('button', { class: 'btn plein', type: 'button', id: 'rev-reviser', text: 'Je veux réviser', onclick: function () { atelier = { chapitre: choix.value, reponses: {}, branche: null }; api.journal('révision', 'Séance générée : ' + choix.value); api.rafraichir(); } });
    var corps = [h('div', { class: 'sc-ligne' }, api.champ('Chapitre', choix), bouton)];
    if (atelier) {
      var b = BANQUE[atelier.chapitre], rep = atelier.reponses, nb = Object.keys(rep).length, bons = Object.keys(rep).filter(function (k) { return rep[k] === b.quiz[k][2]; }).length;
      var quiz = h('ol', { class: 'rev-quiz', id: 'rev-quiz' }, b.quiz.map(function (q, i) {
        return h('li', {}, h('span', { text: q[0] }), h('span', { class: 'sc-ligne' }, q[1].map(function (c, k) {
          var choisi = rep[i] === k, etat = rep[i] == null ? '' : k === q[2] ? ' bon' : choisi ? ' faux' : '';
          return h('button', { class: 'btn petit' + etat, type: 'button', 'aria-pressed': String(choisi), disabled: rep[i] != null, text: c, onclick: function () { rep[i] = k; api.rafraichir(); } });
        })));
      }));
      var cx = 260, cy = 130, svgCarte = '<circle cx="' + cx + '" cy="' + cy + '" r="6" fill="#FF8A3D"/>', boutons = [];
      b.carte.forEach(function (n, i) {
        var a = i / b.carte.length * Math.PI * 2 - Math.PI / 4, x = cx + Math.cos(a) * 170, y = cy + Math.sin(a) * 90;
        svgCarte += '<line x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(0) + '" y2="' + y.toFixed(0) + '" stroke="#4CC9FF" stroke-opacity=".5"/>';
        boutons.push(h('button', { class: 'btn petit rev-noeud' + (atelier.branche === i ? ' actif' : ''), type: 'button', 'data-noeud': i, style: 'left:' + (x / 520 * 100).toFixed(1) + '%;top:' + (y / 260 * 100).toFixed(1) + '%', text: n[0],
          onclick: function () { atelier.branche = atelier.branche === i ? null : i; api.rafraichir(); } }));
      });
      var carte = h('div', { class: 'rev-carte', id: 'rev-carte' }, h('div', { html: '<svg viewBox="0 0 520 260" aria-hidden="true">' + svgCarte + '</svg>' }), h('span', { class: 'rev-centre', text: atelier.chapitre }), boutons);
      corps.push(h('div', { class: 'sc-grille' },
        h('div', { class: 'sc-bloc' }, h('h3', { text: 'Quiz : 8 questions' }), quiz, h('p', { class: 'phrase', id: 'rev-score', text: 'Score : ' + bons + ' sur ' + nb + (nb < 8 ? ' (' + (8 - nb) + ' à faire)' : ' : quiz fini') })),
        h('div', { class: 'sc-bloc', id: 'rev-fiche' }, h('h3', { text: 'Fiche d’une page : ' + atelier.chapitre }), h('ul', { class: 'liste' }, b.fiche.map(function (t) { return h('li', { text: t }); })))));
      corps.push(h('div', { class: 'sc-bloc' }, h('h3', { text: 'Carte mentale (clique une branche)' }), carte,
        h('p', { class: 'phrase', id: 'rev-detail', text: atelier.branche == null ? 'Choisis une branche pour la détailler.' : b.carte[atelier.branche][0] + ' : ' + b.carte[atelier.branche][1] + '.' })));
    }
    return api.panneau('Je révise', 'exemple fictif', corps);
  }


  JARVIS.pagesModules = JARVIS.pagesModules || {};
  JARVIS.pagesModules.revisions = function (el, api) {
      preparer(api);
      var h = api.h, d = api.d, demo = api.enDemo();
      var fMat = h('input', { type: 'text', maxlength: '24', placeholder: 'Astronomie', id: 'revision-matiere' });
      var fSujet = h('input', { type: 'text', maxlength: '60', placeholder: 'Un chapitre' });
      var fJour = h('input', { type: 'date', value: api.auj(3) });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        if (!fMat.value.trim()) { fMat.focus(); return; }
        d.revisions.push({ id: api.uid(), matiere: api.majuscule(api.couper(fMat.value.trim(), 24)), sujet: api.couper(fSujet.value.trim(), 60) || 'À préciser', jour: fJour.value || api.auj(), faite: false, minutes: 0 });
        api.journal('révision', 'Révision ajoutée'); api.rafraichir();
      } }, api.champ('Matière', fMat), api.champ('Sujet', fSujet), api.champ('Date', fJour, 'court'), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }));

      var phrase = phraseAnalyse(api);
      var bas = [], courbe = null;
      if (demo && d.controles) {
        // Séances de 60 minutes sur la frise des 14 jours
        var jours = []; for (var j = 0; j < 14; j++) jours.push(api.auj(j));
        var frise = h('div', { class: 'rev-frise', id: 'rev-frise' }, jours.map(function (jr, i) {
          var ses = (d.seancesRevision || []).filter(function (x) { return x.jour === jr; }), ct = d.controles.filter(function (c) { return c.jour === jr; });
          return h('div', { class: 'rev-jour' + (ct.length ? ' controle' : ''), 'data-jour': jr }, h('span', { class: 'rev-date', text: i === 0 ? 'auj.' : api.jourCourt(jr) }),
            ct.map(function (c) { return h('span', { class: 'rev-ctl', text: 'Contrôle ' + c.matiere }); }),
            ses.map(function (x) {
              return h('div', { class: 'rev-seance', 'data-seance': x.id }, h('b', { text: x.matiere }), h('span', { text: '10 min quiz et relecture' }), h('span', { text: '50 min d’exercices' }),
                h('button', { class: 'btn petit', type: 'button', text: 'Replanifier', onclick: function () { replanifier(api, x); } }));
            }));
        }));
        var annuler = dernierDeplacement ? h('button', { class: 'btn', type: 'button', id: 'rev-annuler', text: 'Annuler le déplacement', onclick: function () {
          var x = d.seancesRevision.find(function (y) { return y.id === dernierDeplacement.id; }); if (x) x.jour = dernierDeplacement.jour;
          dernierDeplacement = null; api.journal('révision', 'Déplacement de séance annulé'); api.rafraichir();
        } }) : null;
        bas.push(api.panneau('Mes séances de 60 minutes', null, phrase ? h('p', { class: 'dit', id: 'rev-analyse', text: phrase }) : null, frise, annuler));
        var notes = d.notes_scolaires.slice().sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }), moy = [];
        notes.forEach(function (n, i) { var f = notes.slice(Math.max(0, i - 5), i + 1); moy.push(f.reduce(function (s2, x) { return s2 + x.note; }, 0) / f.length); });
        courbe = api.panneau('Mes notes, sur 20', 'moyenne glissante', h('div', { id: 'rev-courbe' }, JARVIS.graphe('courbe', { min: 0, max: 20, points: moy.map(function (v, i) { return { nom: api.jourCourt(notes[i].jour), v: v }; }) }, 190)));
      }
      var ajout = api.panneau('Ajouter une révision', null, form);
      el.appendChild(h('div', { class: 'pile' }, bas, h('div', { class: 'briques deux' }, courbe, ajout)));
  };
  /* L'onglet « Réviser » : la séance (quiz, fiche, carte mentale) */
  JARVIS.pagesModules.atelierRevisions = function (el, api) { preparer(api); el.appendChild(panneauAtelier(api)); };
})();
