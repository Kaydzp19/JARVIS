/* =====================================================================
   JARVIS · Le bus d'activité : la sphère réagit à ce que tu fais
   ---------------------------------------------------------------------
   Tous les modules annoncent ce qui se passe avec UNE fonction :
       JARVIS.activite.emettre('tache-cochee', { id: '…' });
   La sphère (et qui le veut) s'abonne :
       JARVIS.activite.sur(function (type, details) { … });
   Les types possibles sont dans TYPES ci-dessous (une ligne chacun).

   Le bus calcule aussi le CHEMIN D'ACTIVATION d'une question (connexions orange) :
       JARVIS.activite.activer('mes séances de sport')
   → les notes qui correspondent, puis la propagation le long des liens. Sans IA :
     1. mots de 3 lettres et plus, sans accents ni mots vides ;
     2. score par note : titre 3, étiquette (branche, #mot) 2, texte 1 ;
     3. au plus 4 notes de départ ;
     4. propagation le long des liens : × 0,6 par saut, × poids du lien, 3 sauts au plus ;
     5. au plus 12 notes gardées, avec les liens réellement utilisés.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS;

  /* Les types d'événements (documentés aussi dans LISEZMOI.md) */
  var TYPES = {
    'saisie':         'Tu tapes dans le champ : la sphère écoute (contraction, halo plus fort).',
    'question':       'Message envoyé : recherche, puis connexions orange.',
    'reponse':        'JARVIS commence à répondre : la sphère parle.',
    'mot':            'Un mot de la réponse s’affiche : une pulsation (force selon la longueur).',
    'fin-reponse':    'La réponse est finie : les connexions orange s’éteignent 9 s plus tard.',
    'note-creee':     'Une note est créée : un neurone naît, ses liens se tracent un à un.',
    'note-supprimee': 'Une note est supprimée : son neurone se dissout.',
    'note-modifiee':  'Une note est modifiée : halo bref sur son neurone.',
    'tache-cochee':   'Une tâche est cochée : éclair bleu court.',
    'valider':        'Une demande est validée : éclair bleu court.',
    'bilan':          'Un bilan est enregistré : impulsion douce.',
    'seance':         'Une séance est enregistrée : impulsion douce.',
    'trade':          'Un trade papier est proposé ou signé : impulsion douce.',
    'module':         'Un module s’ouvre : sa zone de la sphère s’allume 0,6 s.',
    'alerte':         'Une alerte arrive : halo jaune.',
    'action':         '« démo action » : état Action.',
    'calme':          'Retour au calme : respiration lente.',
    'scenario':       'Étape d’un scénario d’agents (V4 bis) : connexions orange des notes concernées.'
  };

  var abonnes = [];
  var historique = []; // les 60 derniers événements (pour les tests et le journal de bord)

  function emettre(type, details) {
    if (!TYPES[type]) { console.warn('Type d’activité inconnu : ' + type); return; }
    details = details || {};
    // Une question calcule tout de suite son chemin d'activation (les abonnés le reçoivent)
    if ((type === 'question' || (type === 'scenario' && details.texte)) && !details.activation) details.activation = activer(details.texte || '');
    historique.push({ type: type, t: Date.now() });
    if (historique.length > 60) historique.shift();
    for (var i = 0; i < abonnes.length; i++) {
      try { abonnes[i](type, details); } catch (e) { console.error(e); }
    }
    return details;
  }
  function sur(fn) {
    abonnes.push(fn);
    return function () { abonnes = abonnes.filter(function (x) { return x !== fn; }); };
  }

  /* ---------------- Chemin d'activation ---------------- */
  var VIDES = {};
  'les des une est sont pour par dans avec sur que qui quoi mais donc car pas plus moins tout tous toute toutes mon ton son mes tes ses nos vos leur leurs aux ces cet cette quel quelle quels quelles comment quand pourquoi faire fait fais veux peux dois etre avoir ont elle ils elles nous vous moi toi lui ceci cela celui celle entre sans sous vers chez apres avant aussi tres bien encore deja comme jai cest dit dire montre ouvre parle peut fois bon bonne mieux beaucoup peu trop toujours jamais souvent quelque chose rien autre meme alors ainsi voici voila the and you are ete etait'
    .split(' ').forEach(function (m) { VIDES[m] = true; });

  function sansAccents(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  /* Mots utiles d'un texte : 3 lettres et plus, sans mots vides ; pluriels simples ramenés au singulier */
  function mots(t) {
    var res = [], vus = {};
    sansAccents(t).split(/[^a-z0-9]+/).forEach(function (m) {
      if (m.length < 3 || VIDES[m]) return;
      if (m.length > 4 && /[sx]$/.test(m)) m = m.slice(0, -1);
      if (!vus[m]) { vus[m] = true; res.push(m); }
    });
    return res;
  }
  function correspond(a, b) { return a === b || (a.length >= 4 && b.length >= 4 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)); }
  function compte(liste, q) { var n = 0; for (var i = 0; i < liste.length; i++) if (correspond(liste[i], q)) n++; return n; }

  // Mots de chaque note gardés en mémoire (refaits seulement si la note change)
  var cache = {};
  function motsNote(n, nomBranche) {
    var cle = n.id + '|' + (n.modifie || 0) + '|' + nomBranche;
    var c = cache[n.id];
    if (c && c.cle === cle) return c;
    var etiquettes = mots(nomBranche);
    (String(n.texte || '').match(/#[\wÀ-ÿ-]+/g) || []).forEach(function (t) { etiquettes = etiquettes.concat(mots(t)); });
    c = { cle: cle, titre: mots(n.titre), etiquettes: etiquettes, texte: mots(n.texte) };
    cache[n.id] = c;
    return c;
  }

  /* Le graphe du mode actif (démo ou vraies données) */
  function graphe() {
    var d = J.donnees(), api = J.api;
    return { notes: d.notes, branches: d.branches, liens: api.liens() };
  }

  /* Calcule le chemin d'activation d'un texte. Renvoie :
     { mots, neurones: [{ id, score, saut, parent, ordre }], liens: [{ a, b, saut, ordre }],
       departs, vide (aucune note), aucun (aucune correspondance), duree (ms) } */
  function activer(texte, g, ids) { // ids : les notes déjà choisies pour la réponse (elles servent de départ)
    var t0 = performance.now();
    g = g || graphe();
    var q = mots(texte);
    var res = { mots: q, neurones: [], liens: [], departs: [], vide: !g.notes.length, aucun: false, duree: 0 };
    if (res.vide || (ids ? !ids.length : !q.length)) { res.aucun = !res.vide; res.duree = performance.now() - t0; return res; }
    var nomB = {};
    g.branches.forEach(function (b) { nomB[b.id] = b.nom; });
    // 1. Score de chaque note
    var scores = [];
    if (ids) ids.slice(0, 4).forEach(function (id, i) { scores.push([id, 10 - i]); });
    else g.notes.forEach(function (n) {
      var m = motsNote(n, nomB[n.branche] || ''), s = 0;
      for (var i = 0; i < q.length; i++) s += 3 * compte(m.titre, q[i]) + 2 * compte(m.etiquettes, q[i]) + (compte(m.texte, q[i]) ? 1 : 0);
      if (s > 0) scores.push([n.id, s]);
    });
    if (!scores.length) { res.aucun = true; res.duree = performance.now() - t0; return res; }
    scores.sort(function (a, b) { return b[1] - a[1]; });
    var max = scores[0][1];
    // 2. Au plus 4 notes de départ
    var act = {}, saut = {}, parent = {};
    var departs = scores.slice(0, 4).map(function (x) { act[x[0]] = x[1] / max; saut[x[0]] = 0; parent[x[0]] = null; return x[0]; });
    res.departs = departs;
    // 3. Voisins (liens pondérés)
    var vois = {};
    g.liens.forEach(function (l) {
      var p = l[2] == null ? 1 : l[2];
      (vois[l[0]] = vois[l[0]] || []).push([l[1], p]);
      (vois[l[1]] = vois[l[1]] || []).push([l[0], p]);
    });
    // 4. Propagation : 3 sauts au plus, × 0,6 par saut, × poids du lien
    var front = departs.slice();
    for (var s = 1; s <= 3 && front.length; s++) {
      var suivant = [];
      front.sort(function (a, b) { return act[b] - act[a]; });
      front.forEach(function (u) {
        (vois[u] || []).forEach(function (v) {
          var val = act[u] * 0.6 * v[1];
          if (val > (act[v[0]] || 0) + 1e-6 && saut[v[0]] !== 0) {
            if (act[v[0]] == null) suivant.push(v[0]);
            act[v[0]] = val; saut[v[0]] = s; parent[v[0]] = u;
          }
        });
      });
      front = suivant;
    }
    // 5. On garde 12 notes au plus : les départs, puis les plus actives dont le parent est gardé
    var candidats = Object.keys(act).filter(function (id) { return saut[id] > 0; });
    candidats.sort(function (a, b) { return saut[a] - saut[b] || act[b] - act[a]; });
    var garde = {}, liste = [];
    departs.forEach(function (id) { garde[id] = true; liste.push(id); });
    candidats.forEach(function (id) {
      if (liste.length >= 12 || !garde[parent[id]]) return;
      garde[id] = true; liste.push(id);
    });
    // Ordre d'apparition : par saut, puis par activation
    liste.sort(function (a, b) { return saut[a] - saut[b] || act[b] - act[a]; });
    liste.forEach(function (id, i) {
      res.neurones.push({ id: id, score: Math.round(act[id] * 1000) / 1000, saut: saut[id], parent: parent[id], ordre: i });
      if (parent[id]) res.liens.push({ a: parent[id], b: id, saut: saut[id], ordre: res.liens.length });
    });
    res.duree = performance.now() - t0;
    return res;
  }

  /* Prépare les mots des notes à l'avance (quand le navigateur est libre) : la première question reste rapide */
  function prechauffer() { try { activer('prechauffage'); } catch (e) { /* rien */ } }
  if (window.requestIdleCallback) window.addEventListener('load', function () { requestIdleCallback(prechauffer, { timeout: 2000 }); });
  else window.addEventListener('load', function () { setTimeout(prechauffer, 800); });

  J.activite = { emettre: emettre, sur: sur, TYPES: TYPES, activer: activer, mots: mots, prechauffer: prechauffer, historique: function () { return historique.slice(); } };
})();
