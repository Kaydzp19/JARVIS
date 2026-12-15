/* =====================================================================
   WIDGET « Révisions » : ce qu'il faut réviser, et quand
   Données : api.d.revisions = [{ id, matiere, sujet, jour, faite, minutes }]
   V4 bis : api.d.controles = [{ id, jour, matiere, chapitres }], api.d.notes_scolaires = [{ jour, matiere, note }],
   api.d.seancesRevision = [{ id, jour, matiere, chapitre }] (séances de 60 min).
   Tout ce qui est scolaire vit ici (et dans revisions-reviseur.js), jamais dans le noyau.
   En données d'exemple, ces listes sont créées ici, à la première ouverture. En mode réel :
   elles restent vides (la synchro Pronote arrive avec le PC).
   ===================================================================== */
(function () {
  'use strict';

  /* ---------------- Données d'exemple scolaires (fictives, créées seulement en démo) ---------------- */
  var MATIERES = [['Maths', 62], ['Français', 74], ['Histoire-géo', 55], ['Physique-chimie', 68], ['SVT', 81], ['Anglais', 77]];
  var CONTROLES = [[3, 'Maths', ['Fonctions affines', 'Équations']], [6, 'Physique-chimie', ['Les forces']], [9, 'Histoire-géo', ['La Révolution française']],
    [12, 'SVT', ['La cellule']], [17, 'Anglais', ['Present perfect']]];
  function preparer(api) {
    var d = api.d;
    if (!api.enDemo() || d.controles) return;
    d.controles = CONTROLES.map(function (c, i) { return { id: 'ctl-' + i, jour: api.auj(c[0]), matiere: c[1], chapitres: c[2] }; });
    d.notes_scolaires = [];
    MATIERES.forEach(function (m, i) {
      for (var k = 0; k < 6; k++) {
        var v = Math.round((m[1] / 5 + Math.sin(i * 1.7 + k * 1.3) * 2.2 + (k - 3) * 0.25) * 2) / 2;
        d.notes_scolaires.push({ jour: api.auj(-84 + k * 15 + i), matiere: m[0], note: Math.max(4, Math.min(19.5, v)) });
      }
    });
    d.seancesRevision = [];
    d.controles.forEach(function (c, i) {
      var n = CONTROLES[i][0];
      [n - 2, n - 1].forEach(function (j) { if (j >= 0 && j <= 13) d.seancesRevision.push({ id: 'sea-' + i + '-' + j, jour: api.auj(j), matiere: c.matiere, chapitre: c.chapitres[0] }); });
    });
  }
  function maitrise(nom) { var m = MATIERES.find(function (x) { return x[0] === nom; }); return m ? m[1] : null; }
  function joursJusque(api, jour) { return Math.round((api.versJour(jour) - api.versJour(api.auj())) / 86400000); }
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
    'Fonctions affines': {
      fiche: ['Une fonction affine s’écrit f(x) = ax + b.', 'a est le coefficient directeur : la pente de la droite.', 'b est l’ordonnée à l’origine : la valeur en x = 0.', 'Si a > 0 la fonction croît, si a < 0 elle décroît.', 'Deux points suffisent pour tracer la droite.'],
      carte: [['Forme', 'f(x) = ax + b'], ['Pente a', 'monte si a > 0, descend si a < 0'], ['Origine b', 'valeur de f(0)'], ['Tracé', 'deux points, une droite']],
      quiz: [['f(x) = 3x + 2 : que vaut f(0) ?', ['2', '3', '5'], 0], ['Le coefficient directeur de f(x) = −2x + 1 est', ['1', '−2', '2'], 1], ['Si a > 0, la fonction est', ['croissante', 'décroissante', 'constante'], 0],
        ['f(x) = x + 4 : que vaut f(1) ?', ['4', '5', '1'], 1], ['Une fonction linéaire a', ['b = 0', 'a = 0', 'a = 1'], 0], ['La courbe d’une fonction affine est', ['une parabole', 'une droite', 'un cercle'], 1],
        ['f(x) = 2x − 6 s’annule pour x =', ['3', '−3', '6'], 0], ['Combien de points pour tracer la droite ?', ['un', 'deux', 'trois'], 1]]
    },
    'Les forces': {
      fiche: ['Une force se représente par une flèche : direction, sens, valeur.', 'Son unité est le newton (N).', 'Le poids P = m × g, avec g ≈ 9,8 N/kg sur Terre.', 'Un objet immobile : les forces se compensent.', 'Le dynamomètre mesure une force.'],
      carte: [['Flèche', 'direction, sens, valeur'], ['Unité', 'le newton (N)'], ['Poids', 'P = m × g'], ['Équilibre', 'forces qui se compensent']],
      quiz: [['L’unité d’une force est', ['le kilogramme', 'le newton', 'le joule'], 1], ['Le poids d’un objet de 2 kg vaut environ', ['19,6 N', '2 N', '9,8 N'], 0], ['On mesure une force avec', ['un dynamomètre', 'une balance', 'un thermomètre'], 0],
        ['Un objet immobile : les forces', ['s’ajoutent', 'se compensent', 'disparaissent'], 1], ['g sur Terre vaut environ', ['9,8 N/kg', '1 N/kg', '98 N/kg'], 0], ['Une force a une direction, un sens et', ['une couleur', 'une valeur', 'une masse'], 1],
        ['La masse se mesure en', ['newtons', 'kilogrammes', 'mètres'], 1], ['Sur la Lune, le poids est', ['plus faible', 'plus fort', 'le même'], 0]]
    },
    'La cellule': {
      fiche: ['La cellule est l’unité de base du vivant.', 'Elle a une membrane, un cytoplasme et, souvent, un noyau.', 'Le noyau contient l’information génétique (ADN).', 'Les cellules végétales ont une paroi et des chloroplastes.', 'On les observe au microscope.'],
      carte: [['Membrane', 'limite la cellule'], ['Noyau', 'contient l’ADN'], ['Cytoplasme', 'là où vivent les organites'], ['Végétale', 'paroi et chloroplastes']],
      quiz: [['L’ADN se trouve surtout dans', ['le noyau', 'la membrane', 'la paroi'], 0], ['On observe une cellule avec', ['une loupe simple', 'un microscope', 'un télescope'], 1], ['Les chloroplastes sont dans les cellules', ['animales', 'végétales', 'de toutes sortes'], 1],
        ['La membrane', ['limite la cellule', 'fabrique l’ADN', 'stocke l’eau seulement'], 0], ['La paroi existe chez', ['les plantes', 'les animaux', 'aucun'], 0], ['L’unité de base du vivant est', ['l’organe', 'la cellule', 'l’atome'], 1],
        ['Le cytoplasme est', ['à l’intérieur de la cellule', 'autour de la paroi', 'dans le noyau seulement'], 0], ['Une bactérie a-t-elle un noyau ?', ['oui', 'non', 'deux'], 1]]
    }
  };
  var atelier = null;         // { chapitre, reponses: {}, branche } : séance générée (en mémoire)
  var dernierDeplacement = null;

  function aVenir(api) { var a = api.auj(); return api.d.revisions.filter(function (r) { return !r.faite; }).sort(function (x, y) { return x.jour < y.jour ? -1 : x.jour > y.jour ? 1 : 0; }).filter(function (r) { return r.jour >= api.auj(-30) || r.jour >= a; }); }
  function dans(api, jour) {
    var n = Math.round((api.versJour(jour) - api.versJour(api.auj())) / 86400000);
    return n < 0 ? 'en retard' : n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : 'dans ' + n + ' jours';
  }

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
    var corps = [h('div', { class: 'sc-ligne' }, api.champ('Chapitre', choix), bouton), h('p', { class: 'texte-aide', text: 'Séance fictive, générée à partir du chapitre (exemple).' })];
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
    return api.panneau('Atelier de séance', 'exemple fictif', corps);
  }

  JARVIS.widget({
    id: 'revisions',
    titre: 'Révisions',
    aide: 'Ce qu’il faut réviser, et quand.',

    info: function (api) { return api.pluriel(aVenir(api).length, 'à faire', 'à faire'); },

    carte: function (api) {
      var l = aVenir(api);
      if (!l.length) return { vide: { texte: 'Rien à réviser.', action: 'Ajouter' } };
      return { valeur: l.length, unite: 'à réviser', attention: l[0].jour < api.auj(), ligne: 'Prochaine : ' + l[0].matiere + ', ' + dans(api, l[0].jour),
        visuel: api.mini('frise', (function () { var t = api.d.revisions.slice().sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }).slice(-7), a = api.auj(), m = -0.5;
          t.forEach(function (r, i) { if (r.jour <= a) m = i; });
          return { maintenant: Math.max(0, m + 0.5), etapes: t.map(function (r) { return { nom: r.matiere, etat: r.faite ? 'fait' : (r.jour < a ? 'encours' : 'afaire') }; }) }; })(), { cle: 'carte-revisions' }) };
    },

    page: function (el, api) {
      preparer(api);
      el.classList.add('v4bis');
      var h = api.h, d = api.d, l = aVenir(api), faites = d.revisions.filter(function (r) { return r.faite; }), demo = api.enDemo();
      /* --- Scène : frise verticale des 14 prochains jours (haut = aujourd'hui) --- */
      var s = '<line x1="300" y1="40" x2="300" y2="360" stroke="#4CC9FF" stroke-opacity=".35"/>', etiquettes = [];
      for (var k = 0; k <= 14; k++) s += '<line x1="294" y1="' + (40 + k * 320 / 14).toFixed(1) + '" x2="306" y2="' + (40 + k * 320 / 14).toFixed(1) + '" stroke="#4CC9FF" stroke-opacity=".3"/>';
      s += '<text x="314" y="44" fill="#86A3BF" font-family="JetBrains Mono, monospace">auj.</text><text x="314" y="364" fill="#86A3BF" font-family="JetBrains Mono, monospace">+14 j</text>';
      l.slice(0, 6).forEach(function (r, i) {
        var n = Math.max(0, Math.min(14, Math.round((api.versJour(r.jour) - api.versJour(api.auj())) / 86400000)));
        var y = 40 + n * 320 / 14;
        s += '<rect x="295" y="' + (y - 5).toFixed(1) + '" width="10" height="10" fill="' + (r.jour < api.auj() ? '#FF8A3D' : '#4CC9FF') + '"/>';
        etiquettes.push({ x: 300, y: y, cote: i % 2 ? 'd' : 'g', nom: r.matiere + ' · ' + dans(api, r.jour), valeur: r.sujet, texte: true, attention: r.jour < api.auj() });
      });
      var scene = api.holo('Révisions', api.scene(s, etiquettes, { vide: l.length ? null : 'Rien à réviser.' }), { vue: 'Quatorze jours' });

      var liste = h('ul', { class: 'liste' }, l.map(function (r) {
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: r.matiere }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: r.sujet + ' · ' + dans(api, r.jour) })),
          h('button', { class: 'btn petit', type: 'button', text: 'Fait', onclick: function () { r.faite = true; api.journal('révision', 'Révision faite : ' + r.matiere); api.rafraichir(); } }));
      }));
      var fMat = h('input', { type: 'text', maxlength: '24', placeholder: 'Mathématiques', id: 'revision-matiere' });
      var fSujet = h('input', { type: 'text', maxlength: '60', placeholder: 'Chapitre 3' });
      var fJour = h('input', { type: 'date', value: api.auj(3) });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        if (!fMat.value.trim()) { fMat.focus(); return; }
        d.revisions.push({ id: api.uid(), matiere: api.majuscule(api.couper(fMat.value.trim(), 24)), sujet: api.couper(fSujet.value.trim(), 60) || 'À préciser', jour: fJour.value || api.auj(), faite: false, minutes: 0 });
        api.journal('révision', 'Révision ajoutée'); api.rafraichir();
      } }, api.champ('Matière', fMat), api.champ('Sujet', fSujet), api.champ('Date', fJour, 'court'), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }));

      /* --- V4 bis : analyse, contrôles, maîtrise, notes, séances, atelier --- */
      var pronote = h('p', { class: 'texte-aide', id: 'rev-pronote', text: 'Pronote : la synchro arrive avec le PC.' });
      var ctl = (d.controles || []).filter(function (c) { return joursJusque(api, c.jour) >= 0; });
      var phrase = phraseAnalyse(api);
      var pAnalyse = api.panneau('Analyse', 'calculée par le code', phrase ? h('p', { class: 'phrase', id: 'rev-analyse', text: phrase }) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun contrôle dans les 7 prochains jours.' }), pronote);
      var pCtl = api.panneau('Prochains contrôles', ctl.length ? api.pluriel(ctl.length, 'contrôle', 'contrôles') : null, ctl.length ? h('ul', { class: 'liste', id: 'rev-controles' }, ctl.map(function (c) {
        var n = joursJusque(api, c.jour);
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: c.matiere }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.jourMoyen(c.jour) + ' · ' + c.chapitres.join(', ') })),
          h('span', { class: 'ent-badge' + (n <= 3 ? ' sc-jaune' : ''), text: n === 0 ? 'aujourd’hui' : 'J − ' + n }));
      })) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun contrôle connu. La synchro arrive avec le PC.' }));

      var bas = [];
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
        bas.push(api.panneau('Séances de 60 minutes', 'frise des 14 jours', frise, annuler));
        bas.push(api.panneau('Maîtrise par matière', 'exemple', api.jauges(MATIERES.map(function (m) { return [m[0], m[1], m[1] + ' %', m[1] < 60]; }))));
        var notes = d.notes_scolaires.slice().sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }), moy = [];
        notes.forEach(function (n, i) { var f = notes.slice(Math.max(0, i - 5), i + 1); moy.push(f.reduce(function (s2, x) { return s2 + x.note; }, 0) / f.length); });
        var maths = notes.filter(function (n) { return n.matiere === 'Maths'; }).map(function (n) { return n.note; });
        bas.push(api.panneau('Courbe des notes', 'sur 20, exemple', h('div', { id: 'rev-courbe' }, api.courbe(null, { min: 0, max: 20, series: [[moy, '#4CC9FF', 'Moyenne glissante'], [maths, '#FF8A3D', 'Maths']] }))));
        bas.push(panneauAtelier(api));
      }
      bas.push(api.panneau('Ajouter une révision', null, form, h('p', { class: 'texte-aide', text: 'Pronote : la synchro arrive avec le PC.' })));
      api.page(el, {
        scene: scene,
        cote: [pAnalyse, pCtl, api.panneau('À réviser', api.pluriel(l.length, 'sujet', 'sujets'), l.length ? liste : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Rien à réviser.' })),
          api.panneau('Chiffres clés', null, api.chiffres([['À faire', l.length], ['Faites', faites.length]]))],
        bas: bas
      });
    }
  });
})();
