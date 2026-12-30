/* =====================================================================
   MÉMOIRE · Le cahier (V5) : un petit Obsidian, sur les vrais fichiers
   ---------------------------------------------------------------------
   Trois colonnes : l'arbre des dossiers et la recherche ; la note ; ses versions, ce qui s'y relie.
   La note s'écrit dans l'aperçu en direct (js/editeur-notes.js) et se lit avec le rendu commun (js/rendu.js).
   Enregistrée dès que tu t'arrêtes ; changée ailleurs (Obsidian), elle se met à jour ici tout de suite.
   Jamais d'écrasement : le moteur réunit les deux changements, ou garde les deux versions.
   Ctrl+O : ouvrir ou créer une note. Ctrl+E : lire ou écrire.
   Une note = un fichier .md : son id est son chemin, son titre est le nom du fichier. C'est le moteur
   qui lit, écrit, déplace et jette (mains/), jamais l'interface : tout est au journal et s'annule.
   Un projet est étanche : ses notes ne sont proposées que dans son dossier.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, Pont = window.Pont;
  var choisie = null, ouverts = null, recherche = '', renomme = null, aEcrire = false, annonce = null, apresAnnonce = 0, minuterie = 0, lue = null, versions = null, defile = { arbre: 0, note: 0 }, zone = null;

  function note(id) { return api.d.notes.find(function (n) { return n.id === id; }); }
  function dossier(id) { return api.d.branches.find(function (b) { return b.id === id; }); }
  function estProjet(id) { return api.d.projets.some(function (p) { return p.branche === id; }); }
  function alpha(a, b) { return (a.nom || a.titre).localeCompare(b.nom || b.titre, 'fr'); }
  function chemin(id) { var l = [], b = dossier(id), k = 0; while (b && k++ < 9) { l.unshift(b.nom); b = dossier(b.parent); } return l.join(' / '); }
  /* Les notes que celle-ci a le droit de citer (projets étanches) */
  function citables(n) { var p = api.projetDeBranche(n.branche); return api.d.notes.filter(function (x) { if (x === n) return false; var q = api.projetDeBranche(x.branche); return !q || q === p; }); }

  function rate(x) { J.dire(String(x), 9000); }
  /* Une ligne sous l'arbre : ce qui vient d'être fait, avec « Annuler » */
  function dire(r) {
    annonce = { texte: r.message, retour: r.retour, numeros: r.numeros || (r.annulable == null ? [] : [r.annulable]) }; clearTimeout(apresAnnonce);
    apresAnnonce = setTimeout(function () { annonce = null; var a = document.getElementById('cahier-annonce'); if (a) a.textContent = ''; }, 9000);
  }
  /* Plusieurs gestes d'un coup (un dossier renommé) se défont du dernier au premier */
  function defaire(numeros, retour) {
    annonce = null; var dit = '', suite = sauve();
    numeros.slice().reverse().forEach(function (n) { suite = suite.then(function () { return Pont.appeler('annuler', { numero: n }); }).then(function (r) { dit = r.message; }); });
    suite.then(function () { J.dire(numeros.length > 1 ? 'Annulé.' : dit); }, rate).then(function () { if (retour && retour[choisie]) choisie = retour[choisie]; fermer(); return J.majMemoire(); });
  }
  /* Avant un geste sur les fichiers : ce qui est écrit doit être enregistré, sinon le geste n'a pas lieu */
  function sauve() { return garder().then(function () { if (lue && lue.change) throw (lue.message || 'Cette note n’est pas encore enregistrée.') + ' Réessaie juste après.'; }); }
  /* Un geste du moteur, puis la mémoire relue */
  function agir(nom, args) { return sauve().then(function () { return Pont.appeler(nom, args); }).then(function (r) { dire(r); J.moteur.lire('annulables'); return J.majMemoire().then(function () { return r; }); }, function (x) { rate(x); return { etat: 'echec' }; }); }

  /* ---------------- Lire et écrire le vrai fichier ----------------
     lue = { id, texte, base (le fichier tel que lu ou écrit la dernière fois), change, kayd, bloquee, message, autre, erreur }
     ed  = l'éditeur de cette note ; il reste le même quand la page se refait : curseur et « annuler » compris */
  var ed = null, ecrit = false, ecritureNote = null, depuisQuand = 0;
  /* Une note quittée avant d'être enregistrée (fichier pris, disque plein) : son texte attend ici, et repart tout seul */
  var retard = [], minuterieRetard = null;
  function mettreDeCote(l) { if (retard.indexOf(l) < 0) retard.push(l); clearTimeout(minuterieRetard); minuterieRetard = setTimeout(rattraper, 50); }
  function rattraper() {
    clearTimeout(minuterieRetard); if (!retard.length) return; if (ecritureNote) { ecritureNote.then(rattraper); return; }
    var l = retard.shift(), texte = l.texte; l.change = false;
    function rate(m) { ecritureNote = null; l.change = true; if (!l.prevenu) { l.prevenu = true; J.dire(m + ' Ton texte est gardé, je réessaie.', 12000); } if (lue === l) { l.message = m; montrerMessage(); minuterie = setTimeout(garder, 5000); } else { retard.push(l); clearTimeout(minuterieRetard); minuterieRetard = setTimeout(rattraper, 5000); } }
    ecritureNote = Pont.appeler('note_synchroniser', { chemin: l.id, texte: texte, base: l.base }).then(function (r) {
      if (r.etat !== 'fait') { rate(r.message); return; }
      ecritureNote = null; l.base = texte; l.message = '';
      if (r.conflit) { l.autre = l.id; l.id = r.conflit; l.message = r.message; J.dire(r.message, 12000); if (lue === l) { choisie = r.conflit; if (ed) ed.chemin(r.conflit); declarer(); } J.majMemoire(); }
      else if (l.prevenu) J.dire('Ton texte est enregistré.');
      l.prevenu = false; if (lue === l) { montrerMessage(); if (r.fusion != null) noter(); } if (retard.length) rattraper();
    }, function (x) { rate(String(x)); });
  }
  function fermer() { if (lue && lue.change && !lue.bloquee && lue.texte != null) { lue.texte = texteDe(lue); mettreDeCote(lue); } lue = null; versions = null; ecrit = false; if (ed) { ed.detruire(); ed = null; } }
  function vueNotes() { return api.d.vueNotes === 'lecture' || api.d.vueNotes === 'source' ? api.d.vueNotes : 'direct'; }
  function charger(id) {
    if (lue && lue.id === id) return;
    fermer(); var i = retard.findIndex(function (x) { return x.id === id; });
    if (i >= 0) { lue = retard.splice(i, 1)[0]; lue.change = true; clearTimeout(minuterie); minuterie = setTimeout(garder, 300); return; }
    var l = lue = { id: id, texte: null };
    Pont.appeler('note_lire', { chemin: id }).then(function (x) { if (lue !== l) return; l.texte = l.base = x.texte; l.kayd = x.de_kayd; l.bloquee = x.ne_pas_toucher; J.redessinerDoux(); }, function (x) { if (lue === l) { l.erreur = String(x); J.redessinerDoux(); } });
  }
  function etat(t) { var s = document.getElementById('cahier-etat'); if (s) s.textContent = t; }
  function texteDe(l) { return ed && l === lue ? ed.texte() : l.texte; }
  /* Une seconde sans écrire, ou cinq secondes au plus : le fichier suit */
  function noter() { var t = Date.now(); if (!lue.change) { depuisQuand = t; etat('Pas encore enregistré'); } lue.change = true; clearTimeout(minuterie); minuterie = setTimeout(garder, Math.max(0, Math.min(1000, 5000 - (t - depuisQuand)))); }
  function garder() {
    clearTimeout(minuterie);
    if (ecritureNote) return ecritureNote.then(garder);
    var l = lue; if (!l || !l.change || l.bloquee) return Promise.resolve();
    var texte = l.texte = texteDe(l); l.change = false; etat('Enregistre…');
    ecritureNote = Pont.appeler('note_synchroniser', { chemin: l.id, texte: texte, base: l.base }).then(function (r) {
      ecritureNote = null;
      if (r.etat !== 'fait') { attendre(l, r.message); return; }
      if (l.message && !l.autre) { l.message = ''; montrerMessage(); }
      var ouverte = lue === l;
      if (r.conflit) {
        // Au même endroit : la note reste comme elle est ailleurs, et Kayd continue d'écrire dans sa version, juste à côté
        var origine = l.id; l.id = r.conflit; l.base = texte; l.autre = origine; l.message = r.message;
        if (!ouverte) { J.dire(r.message, 12000); return J.majMemoire(); }
        choisie = r.conflit; if (ed) ed.chemin(r.conflit); declarer(); return J.majMemoire();
      }
      if (r.fusion == null) l.base = texte;
      else if (l.change) { l.base = texte; } // il a encore écrit : le prochain passage réunira le reste
      else { l.base = l.texte = r.fusion; if (ouverte && ed) ed.poser(r.fusion); else J.redessinerDoux(); etat('Réunie avec le changement fait ailleurs'); return; }
      if (!l.change) etat('Enregistré');
    }, function (x) { ecritureNote = null; attendre(l, String(x)); });
    return ecritureNote;
  }
  /* Sans refaire la page : Kayd est en train d'écrire */
  function montrerMessage() { var z = document.getElementById('cahier-message'); if (!z || !lue) return; z.textContent = ''; if (lue.message) z.appendChild(conflit()); }
  function attendre(l, message) { l.change = true; l.message = message; etat('Pas encore enregistré'); if (lue === l) { montrerMessage(); clearTimeout(minuterie); minuterie = setTimeout(garder, 5000); } else { if (!l.prevenu) { l.prevenu = true; J.dire(message + ' Ton texte est gardé, je réessaie.', 12000); } mettreDeCote(l); clearTimeout(minuterieRetard); minuterieRetard = setTimeout(rattraper, 5000); } }

  /* Un changement venu d'ailleurs (Obsidian, iCloud) : la note ouverte suit tout de suite, sans bouger le curseur */
  function relire(chemins) {
    chemins = chemins || [];
    if (!chemins.length || chemins.some(function (c) { return !/\.md$/i.test(c); })) { J.rendu.oublierImages(); if (ed) ed.refaire(); else if (lue && vueNotes() === 'lecture') J.redessinerDoux(); }
    var l = lue; if (!l || (chemins.length && chemins.indexOf(l.id) < 0)) return;
    if (ecritureNote) { ecritureNote.then(function () { relire([l.id]); }); return; }
    Pont.appeler('note_lire', { chemin: l.id }).then(function (x) {
      if (lue !== l || ecritureNote) return;
      l.bloquee = x.ne_pas_toucher;
      if (l.texte == null) { l.texte = l.base = x.texte; l.erreur = null; J.redessinerDoux(); return; }
      if (x.texte === l.base) return;
      if (l.change || texteDe(l) !== l.base) { l.change = true; garder(); return; }
      l.base = l.texte = x.texte; if (ed) ed.poser(x.texte); else J.redessinerDoux(); etat('Mise à jour depuis ailleurs');
    }, function () {
      if (lue !== l || l.change || l.base == null) return;
      // Partie d'ici : renommée ailleurs ? Le même texte sous un autre nom, et on la suit
      chemins.filter(function (c) { return c !== l.id && /\.md$/i.test(c); }).slice(0, 8).forEach(function (c) { Pont.appeler('note_lire', { chemin: c }).then(function (x) { if (lue !== l || x.texte !== l.base || choisie !== l.id) return; l.id = choisie = c; if (ed) ed.chemin(c); }, function () {}); });
    });
  }
  Pont.ecouter('notes_changees', relire);

  /* Le moteur sait quelle note s'écrit : une image déposée sur la fenêtre va dedans */
  var declaree = null;
  function declarer() { var c = ed && ed.dom.isConnected && lue ? lue.id : null; if (c !== declaree) { declaree = c; Pont.appeler('note_ouverte', { chemin: c }).catch(function () {}); } }
  window.addEventListener('hashchange', function () { setTimeout(declarer, 60); });
  Pont.ecouter('images_deposees', function (x) { (x.refus || []).forEach(function (t) { J.dire(t, 9000); }); if (x.liens.length && ed && lue && lue.id === x.note) ed.inserer(x.liens.join('\n')); else if (x.liens.length) J.dire('Image rangée dans le coffre.'); });
  function coller(f) {
    return f.arrayBuffer().then(function (o) { return Pont.appeler('note_image_poser', new Uint8Array(o), { 'x-note': encodeURIComponent(lue.id) }); }).then(function (r) { if (!r.lien) throw r.message; dire(r); J.moteur.lire('annulables'); return r.lien; });
  }

  /* Deux versions de la même note : Kayd compare, puis choisit ; rien n'est perdu, tout s'annule */
  function conflit() {
    var l = lue; if (!l.autre) return h('div', { class: 'message-attention', id: 'cahier-conflit' }, h('span', { text: l.message }));
    return h('div', { class: 'message-attention', id: 'cahier-conflit' }, h('span', { text: 'Cette note a changé ailleurs au même endroit. Ta version est gardée ici, à côté de l’autre.' }), h('div', { class: 'choix' },
      h('button', { class: 'btn', type: 'button', id: 'conflit-comparer', text: 'Comparer', onclick: function () { comparer(l.autre, l.id); } }),
      h('button', { class: 'btn discret', type: 'button', text: 'Garder les deux', onclick: function () { l.autre = null; l.message = ''; J.rafraichir(); } })));
  }
  /* Les lignes de deux textes : [' ' pareille, '-' seulement dans a, '+' seulement dans b] */
  function ecarts(a, b) {
    a = a.split(/\r?\n/); b = b.split(/\r?\n/); var i = 0, x = a.length, y = b.length, fin = [], res = [];
    while (i < x && i < y && a[i] === b[i]) res.push([' ', a[i++]]);
    while (x > i && y > i && a[x - 1] === b[y - 1]) { fin.unshift([' ', a[--x]]); y--; }
    var A = a.slice(i, x), B = b.slice(i, y), n = A.length, m = B.length, p, q;
    if (n * m > 4e6) return res.concat(A.map(function (t) { return ['-', t]; }), B.map(function (t) { return ['+', t]; }), fin);
    var T = []; for (p = 0; p <= n; p++) T.push(new Uint32Array(m + 1));
    for (p = n - 1; p >= 0; p--) for (q = m - 1; q >= 0; q--) T[p][q] = A[p] === B[q] ? T[p + 1][q + 1] + 1 : Math.max(T[p + 1][q], T[p][q + 1]);
    for (p = q = 0; p < n || q < m;) { if (p < n && q < m && A[p] === B[q]) { res.push([' ', A[p]]); p++; q++; } else if (q >= m || (p < n && T[p + 1][q] >= T[p][q + 1])) res.push(['-', A[p++]]); else res.push(['+', B[q++]]); }
    return res.concat(fin);
  }
  function comparer(autre, mienne) {
    garder().then(function () { return Promise.all([autre, mienne].map(function (c) { return Pont.appeler('note_lire', { chemin: c }); })); }).then(function (t) {
      fermerChoix(); var l = ecarts(t[0].texte, t[1].texte), corps = h('div', { class: 'ecarts', tabindex: '0' }), pareil = 0;
      l.forEach(function (x, i) {
        // Les longues parties identiques sont résumées : on ne montre que le voisinage des changements
        if (x[0] === ' ' && !l.slice(Math.max(0, i - 2), i + 3).some(function (y) { return y[0] !== ' '; })) { pareil++; return; }
        if (pareil) { corps.appendChild(h('p', { class: 'e-saut', text: api.pluriel(pareil, 'ligne pareille', 'lignes pareilles') })); pareil = 0; }
        corps.appendChild(h('p', { class: x[0] === '-' ? 'e-autre' : x[0] === '+' ? 'e-mienne' : '', text: x[1] || ' ' }));
      });
      if (pareil) corps.appendChild(h('p', { class: 'e-saut', text: api.pluriel(pareil, 'ligne pareille', 'lignes pareilles') }));
      function choisir(garde) {
        fermerChoix();
        // Ta version : elle prend la place de l'autre (qui reste dans « Versions »), puis la copie part à la corbeille
        var p = garde === 'autre' ? Promise.resolve() : Pont.appeler('note_enregistrer', { chemin: autre, titre: '', branche: '', texte: t[1].texte, avant: t[0].avant }).then(function (r) { if (r.etat !== 'fait') throw r.message; });
        p.then(function () { return Pont.appeler('note_jeter', { chemin: mienne }); }).then(function (r) { if (r.etat !== 'fait') throw r.message; dire({ message: garde === 'autre' ? 'L’autre version est gardée, la tienne est à la corbeille.' : 'Ta version est gardée, l’autre est dans « Versions ».', annulable: r.annulable }); fermer(); choisie = autre; return J.majMemoire(); }).catch(rate);
      }
      var fond = h('div', { class: 'choix-fond', id: 'choix-fond', onclick: function (ev) { if (ev.target === fond) fermerChoix(); }, onkeydown: function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); fermerChoix(); } } }, h('div', { class: 'choix-boite large', role: 'dialog', 'aria-label': 'Comparer les deux versions' },
        h('p', { class: 'e-legende' }, h('span', { class: 'e-autre', text: 'L’autre version' }), h('span', { class: 'e-mienne', text: 'Ta version' })), corps,
        h('div', { class: 'choix' }, h('button', { class: 'btn', type: 'button', id: 'garder-mienne', text: 'Garder ma version', onclick: function () { choisir('mienne'); } }), h('button', { class: 'btn', type: 'button', id: 'garder-autre', text: 'Garder l’autre', onclick: function () { choisir('autre'); } }), h('button', { class: 'btn discret', type: 'button', text: 'Fermer', onclick: fermerChoix }))));
      document.body.appendChild(fond); corps.focus();
    }).catch(rate);
  }

  /* Changer de nom ou de dossier : un seul geste du moteur, tous les liens suivent, et tout s'annule d'un coup */
  function bouger(nom, args) {
    return sauve().then(function () { return Pont.appeler(nom, args); }).then(function (r) {
      if (r.etat !== 'fait') { rate(r.message); return false; }
      var suite = {}, retour = {}; r.fichiers.forEach(function (x) { suite[x[0]] = x[1]; retour[x[1]] = x[0]; });
      r.retour = retour; dire(r); if (suite[choisie]) choisie = suite[choisie]; if (lue && suite[lue.id]) lue.id = suite[lue.id]; retard.forEach(function (x) { if (suite[x.id]) x.id = suite[x.id]; }); fermer(); J.moteur.lire('annulables'); return true;
    }, function (x) { rate(x); return false; }).then(function (ok) { return J.majMemoire().then(function () { return ok; }); });
  }
  function nomDeFichier(t) { return api.couper(String(t).replace(/[\\/:*?"<>|#^\[\]]/g, ' ').replace(/\s+/g, ' ').trim(), 80); }
  function dossierDe(id) { return id.slice(2); }
  function deplacerNote(avant, apres) { if (avant !== apres) bouger('notes_deplacer', { liste: [[avant, apres]] }); }
  function renommerNote(n, titre) {
    titre = nomDeFichier(titre); if (!titre || titre === n.titre) return;
    var id = n.id, i = id.lastIndexOf('/');
    deplacerNote(id, id.slice(0, i + 1) + titre + '.md');
  }
  function liees(n) { return api.voisins(n.id).map(note).filter(function (x, i, l) { return x && l.indexOf(x) === i; }); }

  function creer(titre, branche, texte) {
    var b = branche || (choisie && note(choisie) ? note(choisie).branche : null) || 'b:Libre', base = nomDeFichier(titre || 'Nouvelle note'), nom = base, k = 2;
    while (api.d.notes.some(function (x) { return x.branche === b && api.normal(x.titre) === api.normal(nom); })) nom = base + ' ' + k++;
    return garder().then(function () { return api.enregistrerNote({ titre: nom, texte: texte || '', branche: b }); }).then(function (r) {
      if (r.etat !== 'fait') { rate(r.message); return; }
      dire(r); if (vueNotes() === 'lecture') regler('direct'); ouvrir(r.chemin, true); if (!titre) { var c = document.getElementById('cahier-titre'); if (c) { c.focus(); c.select(); } }
    }, rate);
  }
  /* Un dossier vide n'existe que dans l'interface : il devient réel avec sa première note */
  function creerDossier(parent) {
    var debut = parent ? dossierDe(parent) + '/' : '', nom = 'Nouveau dossier', k = 2; while (dossier('b:' + debut + nom)) nom = 'Nouveau dossier ' + k++;
    if (parent) ouverts[parent] = true;
    var b = api.creerDossier(debut + nom); renomme = b && b.id; api.rafraichir();
  }
  function notesDans(id) { return api.d.notes.filter(function (n) { return dedans(n.branche, id); }); }
  function changerDossier(b, vers) {
    var l = notesDans(b.id), av = dossierDe(b.id); if (vers === av) return;
    api.d.dossiersVides = api.d.dossiersVides.map(function (x) { return (x + '/').indexOf(av + '/') === 0 ? vers + x.slice(av.length) : x; }); ouverts['b:' + vers] = ouverts[b.id];
    if (!l.length) { J.majMemoire(); return; }
    bouger('dossier_deplacer', { de: av, vers: vers });
  }
  function renommerDossier(b, nom) {
    nom = nomDeFichier(nom).slice(0, 30); renomme = null;
    if (!nom || nom === b.nom) { api.rafraichir(); return; }
    var a = dossierDe(b.id), i = a.lastIndexOf('/'); changerDossier(b, a.slice(0, i + 1) + nom);
  }
  function dedans(id, dans) { for (var b = dossier(id), k = 0; b && k < 9; k++) { if (b.id === dans) return true; b = dossier(b.parent); } return false; }
  function deplacer(x, estNote) {
    var l = api.d.branches.filter(function (b) { return estNote ? b.id !== x.branche : !dedans(b.id, x.id) && b.id !== x.parent && !api.projetDeBranche(b.id); }).sort(function (a, b) { return chemin(a.id).localeCompare(chemin(b.id), 'fr'); }).map(function (b) { return { texte: chemin(b.id), choisir: function () { vers(b.id); } }; });
    if (!estNote && x.parent) l.unshift({ texte: 'Tout en haut', choisir: function () { vers(null); } });
    function vers(id) {
      if (id) ouverts[id] = true;
      var nom = (estNote ? x.id : dossierDe(x.id)).split('/').pop(), ou = id && dossierDe(id) !== 'Libre' ? dossierDe(id) + '/' + nom : nom;
      if (estNote) deplacerNote(x.id, ou); else changerDossier(x, ou);
    }
    choix('Ranger « ' + (x.titre || x.nom) + ' » dans', l);
  }
  function supprimer(x, estNote, sur) {
    if (estNote) { if (lue && lue.id === x.id) { lue.change = false; fermer(); } retard = retard.filter(function (y) { return y.id !== x.id; }); agir('note_jeter', { chemin: x.id }); return; }
    var av = dossierDe(x.id), l = notesDans(x.id), suite = Promise.resolve(), n = 0, numeros = [];
    if (l.length && !sur) { choix('Supprimer « ' + x.nom + ' » ?', [{ texte: 'Oui, mettre ' + api.pluriel(l.length, 'note', 'notes') + ' à la corbeille', choisir: function () { supprimer(x, false, true); } }, { texte: 'Non, garder', choisir: function () {} }]); return; }
    api.d.dossiersVides = api.d.dossiersVides.filter(function (v) { return (v + '/').indexOf(av + '/') !== 0; });
    l.forEach(function (y) { suite = suite.then(function () { return Pont.appeler('note_jeter', { chemin: y.id }); }).then(function (r) { if (r.etat === 'fait') { n++; if (r.annulable != null) numeros.push(r.annulable); } }, rate); });
    suite.then(function () { if (l.length) dire({ message: api.pluriel(n, 'note à la corbeille.', 'notes à la corbeille.'), numeros: numeros }); J.moteur.lire('annulables'); return J.majMemoire(); });
  }

  /* ---------------- Une liste où chercher (Ctrl+O, Ranger ailleurs) ---------------- */
  function choix(titre, lignes, creerAvec) {
    fermerChoix();
    var pos = 0, vues = [], champ = h('input', { type: 'text', placeholder: titre, 'aria-label': titre, autocomplete: 'off', id: 'choix-champ' }), ul = h('ul', { role: 'listbox' });
    var fond = h('div', { class: 'choix-fond', id: 'choix-fond', onclick: function (ev) { if (ev.target === fond) fermerChoix(); } }, h('div', { class: 'choix-boite', role: 'dialog', 'aria-label': titre }, champ, ul));
    function dessiner() {
      var q = api.normal(champ.value.trim());
      vues = lignes.filter(function (l) { return !q || api.normal(l.texte).indexOf(q) >= 0; }).slice(0, 9);
      if (creerAvec && q && !lignes.some(function (l) { return api.normal(l.texte) === q; })) vues.push({ texte: 'Créer « ' + champ.value.trim() + ' »', choisir: function () { creerAvec(champ.value.trim()); } });
      pos = Math.max(0, Math.min(pos, vues.length - 1)); ul.textContent = '';
      vues.forEach(function (l, i) { ul.appendChild(h('li', { role: 'option', 'aria-selected': String(i === pos), class: i === pos ? 'choisi' : '', onclick: function () { prendre(i); } }, h('b', { text: l.texte }), l.detail ? h('span', { text: l.detail }) : null)); });
      if (!vues.length) ul.appendChild(h('li', { class: 'rien', text: 'Rien trouvé.' }));
    }
    function prendre(i) { var l = vues[i]; fermerChoix(); if (l) l.choisir(); }
    champ.addEventListener('input', function () { pos = 0; dessiner(); });
    champ.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); pos = (pos + (ev.key === 'ArrowDown' ? 1 : -1) + vues.length) % Math.max(1, vues.length); dessiner(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); prendre(pos); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fermerChoix(); }
    });
    document.body.appendChild(fond); dessiner(); champ.focus();
  }
  function fermerChoix() { var f = document.getElementById('choix-fond'); if (f) f.remove(); }
  function rapide() { if (!J.brique('memoire')) return; choix('Ouvrir ou créer une note', api.d.notes.slice().sort(function (a, b) { return b.modifie - a.modifie; }).slice(0, 3000).map(function (n) { return { texte: n.titre, detail: chemin(n.branche), choisir: function () { J.ouvrirNote(n.id); } }; }), function (t) { if (!/^a-memoire/.test(J.vue())) J.naviguer('#a-memoire/notes'); setTimeout(function () { creer(api.majuscule(t)); }, 30); }); }

  /* ---------------- Colonne 1 : l'arbre ---------------- */
  function menu(titre, l) {
    return h('details', { class: 'mini-menu', onclick: function (ev) { ev.stopPropagation(); } }, h('summary', { 'aria-label': 'Actions : ' + titre, text: '⋯' }), h('div', {}, l.map(function (x) { return h('button', { type: 'button', text: x[0], onclick: function (ev) { ev.target.closest('details').open = false; x[1](); } }); })));
  }
  function ligneNote(n, niveau, detail) {
    return h('li', {}, h('div', { class: 'arbre-ligne' + (n.id === choisie ? ' choisie' : ''), style: 'padding-left:' + (12 + niveau * 18) + 'px' },
      h('button', { type: 'button', class: 'arbre-nom', 'data-note': n.id, onclick: function () { ouvrir(n.id); } }, h('span', { text: n.titre }), detail ? h('small', { text: detail }) : null),
      menu(n.titre, [['Renommer', function () { ouvrir(n.id); var c = document.getElementById('cahier-titre'); c.focus(); c.select(); }], ['Ranger ailleurs', function () { deplacer(n, true); }], ['Supprimer', function () { supprimer(n, true); }]])));
  }
  function branche(b, niveau) {
    var enfants = api.d.branches.filter(function (x) { return x.parent === b.id; }).sort(alpha), ns = api.d.notes.filter(function (n) { return n.branche === b.id; }).sort(alpha), ouvert = !!ouverts[b.id], projet = estProjet(b.id);
    var nom = renomme === b.id ? h('input', { type: 'text', class: 'arbre-champ', id: 'dossier-nom', maxlength: '30', value: b.nom, 'aria-label': 'Nom du dossier', onkeydown: function (ev) { if (ev.key === 'Enter') ev.target.blur(); if (ev.key === 'Escape') { ev.stopPropagation(); ev.target.value = b.nom; ev.target.blur(); } }, onblur: function (ev) { if (renomme === b.id) renommerDossier(b, ev.target.value); } })
      : h('button', { type: 'button', class: 'arbre-nom dossier', 'aria-expanded': String(ouvert), 'data-dossier': b.id, onclick: function () { ouverts[b.id] = !ouvert; J.rafraichir(); } }, h('i', { class: 'fleche' + (ouvert ? ' bas' : '') }), h('span', { text: b.nom }), h('em', { text: String(notesDans(b.id).length) }));
    var actions = [['Nouvelle note ici', function () { ouverts[b.id] = true; creer('', b.id); }]];
    if (!projet && b.id !== 'b:Libre' && b.id !== 'b:Projets') actions.push(['Nouveau dossier ici', function () { creerDossier(b.id); }], ['Renommer', function () { renomme = b.id; J.rafraichir(); }], ['Ranger ailleurs', function () { deplacer(b, false); }], ['Supprimer', function () { supprimer(b, false); }]);
    return h('li', {}, h('div', { class: 'arbre-ligne', style: 'padding-left:' + (4 + niveau * 18) + 'px' }, nom, renomme === b.id ? null : menu(b.nom, actions)),
      ouvert ? h('ul', {}, enfants.map(function (x) { return branche(x, niveau + 1); }), ns.map(function (n) { return ligneNote(n, niveau + 1); })) : null);
  }
  var minuterieRecherche = 0;
  function remplirArbre(ul) {
    ul.textContent = '';
    var q = api.normal(recherche.trim());
    if (q) {
      // Tout de suite : les titres. Juste après : le texte entier, cherché par le moteur
      var titres = api.d.notes.map(function (n) { var t = api.normal(n.titre).indexOf(q); return { n: n, s: t === 0 ? 2 : t > 0 ? 1 : 0 }; }).filter(function (x) { return x.s; }).sort(function (a, b) { return b.s - a.s || b.n.modifie - a.n.modifie; }).map(function (x) { return x.n; });
      poser(titres.slice(0, 40), false); var demande = recherche;
      clearTimeout(minuterieRecherche);
      minuterieRecherche = setTimeout(function () { api.chercherNotes(demande.trim()).then(function (l) { if (recherche !== demande || !ul.isConnected) return; poser(titres.concat(l.filter(function (n) { return titres.indexOf(n) < 0; })).slice(0, 40), true); }); }, 220);
      return;
    }
    function poser(l, fini) { ul.textContent = ''; l.forEach(function (n) { ul.appendChild(ligneNote(n, 0, chemin(n.branche))); }); if (!l.length && fini) ul.appendChild(h('li', { class: 'vide', style: 'padding:10px 12px', text: 'Rien trouvé.' })); }
    api.d.branches.filter(function (b) { return !b.parent; }).sort(alpha).forEach(function (b) { ul.appendChild(branche(b, 0)); });
    var dehors = J.memoire().dans_icloud || [];
    if (dehors.length) ul.appendChild(h('li', {}, h('div', { class: 'arbre-ligne', style: 'padding-left:4px' }, h('button', { type: 'button', class: 'arbre-nom dossier', id: 'arbre-icloud', 'aria-expanded': String(!!ouverts.icloud), onclick: function () { ouverts.icloud = !ouverts.icloud; J.rafraichir(); } }, h('i', { class: 'fleche' + (ouverts.icloud ? ' bas' : '') }), h('span', { text: 'Encore dans iCloud' }), h('em', { text: String(dehors.length) }))),
      ouverts.icloud ? h('ul', {}, dehors.slice(0, 300).map(function (c) { return h('li', {}, h('div', { class: 'arbre-ligne', style: 'padding-left:30px' }, h('button', { type: 'button', class: 'arbre-nom', 'data-icloud': c, onclick: function (ev) { telecharger(c, ev.currentTarget); } }, h('span', { text: c.split('/').pop().replace(/\.md$/i, '') }), h('small', { text: 'Télécharger' })))); })) : null));
  }
  function telecharger(c, b) {
    if (b) { b.disabled = true; var s = b.querySelector('small') || b; s.textContent = 'Télécharge…'; }
    Pont.appeler('note_telecharger', { chemin: c }).then(function () { return J.majMemoire(); }).then(function () { if (note(c)) { fermer(); ouvrir(c); } }, function (x) { rate(x); J.rafraichir(); });
  }

  /* ---------------- Colonne 2 : la note ---------------- */
  function regler(v) { if (ed) { lue.texte = ed.texte(); if (v === 'lecture') { ed.detruire(); ed = null; } else ed.mode(v); } api.d.vueNotes = v; J.sauver(); }
  function bascule() {
    return h('div', { class: 'segment', role: 'group', 'aria-label': 'Comment montrer la note', id: 'cahier-vue' }, [['lecture', 'Lecture'], ['direct', 'Aperçu en direct'], ['source', 'Source']].map(function (x) {
      var on = vueNotes() === x[0]; return h('button', { type: 'button', class: on ? 'actif' : '', 'aria-pressed': String(on), 'data-vue-note': x[0], text: x[1], onclick: function () { garder(); regler(x[0]); J.rafraichir(); if (ed) ed.focus(); } });
    }));
  }
  /* Un lien suivi depuis la note ; une note qui n'existe pas encore se crée, comme dans Obsidian */
  function suivreLien(id, titre, cible) {
    if (id) { ouvrir(id, false, titre); return; }
    var i = cible.lastIndexOf('/'), n = note(choisie); creer(cible.slice(i + 1), i > 0 ? 'b:' + cible.slice(0, i) : n && n.branche);
  }
  function lire(n) {
    function changer(t) { if (t == null) return; lue.texte = t; lue.change = true; garder(); J.rafraichir(); }
    return h('div', { class: 'note-lue', id: 'cahier-lu', tabindex: '0', 'aria-label': 'Texte de la note' }, lue.texte.trim() ? J.rendu(lue.texte, { chemin: n.id, ouvrir: suivreLien,
      cocher: lue.bloquee ? false : function (ligne, faite) { changer(J.rendu.cocherTexte(lue.texte, ligne, faite)); },
      proprietes: lue.bloquee ? undefined : function (entete) { changer(lue.texte.replace(/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(\r?\n|$)/, function (x, fin) { return entete ? '---\n' + entete + '\n---' + fin : ''; })); } }) : h('p', { class: 'vide', text: 'Cette note est vide.' }));
  }
  /* « [[pota » → les notes ; « [[Potager#se » → les titres de cette note */
  function citer(n, debut) {
    var i = debut.indexOf('#');
    if (i >= 0) {
      var vise = debut.slice(0, i).trim() ? J.rendu.trouver(debut.slice(0, i).trim(), n.id) : n; if (!vise) return [];
      return (vise.id === n.id ? Promise.resolve({ texte: texteDe(lue) }) : Pont.appeler('note_lire', { chemin: vise.id })).then(function (x) { var q = api.normal(debut.slice(i + 1)); return J.rendu.blocs(x.texte).filter(function (b) { return b.type === 'titre'; }).map(function (b) { return J.rendu.nu(J.rendu.marqueDe(b.texte).texte).trim(); }).filter(function (t) { return t && api.normal(t).indexOf(q) >= 0; }).slice(0, 30).map(function (t) { return { texte: t, detail: vise.titre, mettre: debut.slice(0, i) + '#' + t.replace(/[#|\[\]^]/g, ' ') }; }); });
    }
    var q = api.normal(debut);
    return citables(n).map(function (x) { var k = api.normal(x.titre).indexOf(q); return { x: x, s: k === 0 ? 2 : k > 0 ? 1 : 0 }; }).filter(function (y) { return y.s; }).sort(function (a, b) { return b.s - a.s || b.x.modifie - a.x.modifie; }).slice(0, 12).map(function (y) {
      var seul = J.rendu.trouver(y.x.titre, n.id) === y.x; return { texte: y.x.titre, detail: chemin(y.x.branche), mettre: seul ? y.x.titre : y.x.id.replace(/\.md$/i, '') + '|' + y.x.titre };
    });
  }
  function editer(n) {
    if (!J.editeur.pret()) { J.editeur.charger().then(function () { J.rafraichir(); }, rate); return h('div', { class: 'note-lue' }, J.rendu(lue.texte, { chemin: n.id, cocher: false })); }
    if (!ed) {
      var l = lue; ed = J.editeur.creer({ texte: lue.texte, chemin: n.id, mode: vueNotes(), id: 'cahier-texte', dit: 'Texte de la note', change: function () { if (lue === l) noter(); }, ouvrir: suivreLien, citer: function (t) { return citer(note(choisie) || n, t); }, coller: coller, sortir: function () { document.activeElement.blur(); garder(); } });
      ed.dom.addEventListener('focusin', function () { ecrit = true; });
      ed.dom.addEventListener('focusout', function () { setTimeout(function () { if (ed && ed.dom.isConnected && !ed.ici()) { ecrit = false; garder(); } }, 120); });
    }
    return h('div', { class: 'note-ecrite', id: 'cahier-editeur', onmousedown: function (ev) { if (ev.target.id === 'cahier-editeur') { ev.preventDefault(); ed.focus(true); } } }, ed.dom);
  }

  /* ---------------- Colonne 3 : ses versions, et son réseau ---------------- */
  function cotes(n) {
    var el = zone; if (!el) return;
    el.textContent = '';
    if (versions) {
      var vu = h('div', { class: 'note-lue', id: 'note-version', hidden: true });
      el.appendChild(h('h2', { text: 'Versions gardées' }));
      el.appendChild(versions.length ? h('ul', { class: 'lignes serrees' }, versions.map(function (v) {
        return h('li', {}, h('button', { class: 'ligne', type: 'button', onclick: function () { Pont.appeler('note_version', { chemin: n.id, numero: v.numero }).then(function (t) { vu.hidden = false; vu.textContent = ''; vu.appendChild(J.rendu(t, { chemin: n.id, cocher: false })); vu.appendChild(h('button', { class: 'btn', type: 'button', text: 'Remettre cette version', onclick: function () { versions = null; garder().then(function () { fermer(); }); agir('note_revenir', { chemin: n.id, numero: v.numero }); } })); }, rate); } },
          h('span', { class: 'l-texte' }, h('b', { text: api.jourMoyen(api.jourDe(v.numero)) }), h('span', { text: api.heure(v.numero) }))));
      })) : h('p', { class: 'discret', text: 'Aucune : cette note n’a pas été changée depuis JARVIS.' }));
      el.appendChild(vu); return;
    }
    var l = liees(n), g = J.trace.toile(function (w, H) { return J.reseauNote(n.id, w, H); }, 230, 'touchable');
    g.addEventListener('click', function (ev) { var id = ev.target.getAttribute && ev.target.getAttribute('data-note'); if (id && id !== n.id) ouvrir(id); });
    el.appendChild(h('h2', { text: 'Autour de cette note' })); if (l.length) el.appendChild(g);
    el.appendChild(l.length ? h('h2', { text: api.pluriel(l.length, 'note reliée', 'notes reliées') }) : h('p', { class: 'discret', text: 'Aucune note reliée. Écris [[ dans le texte pour en citer une.' }));
    el.appendChild(h('ul', { class: 'lignes serrees' }, l.slice(0, 30).map(function (x) { return h('li', {}, h('button', { class: 'ligne', type: 'button', onclick: function () { ouvrir(x.id); } }, h('span', { class: 'l-texte' }, h('b', { text: x.titre }), h('span', { text: chemin(x.branche) })))); })));
  }

  function ouvrir(id, ecrireAussi, titre) {
    var n = note(id); if (!n) return;
    garder(); versions = null; choisie = id; aEcrire = !!ecrireAussi; defile.note = 0; J.noteOuverte = null; J.noteVisee = titre || null;
    if (!ouverts) ouverts = {}; for (var b = dossier(n.branche), k = 0; b && k < 9; k++) { ouverts[b.id] = true; b = dossier(b.parent); }
    if (/^a-memoire/.test(J.vue())) { J.rafraichir(); var x = document.querySelector('.arbre-ligne.choisie'); if (x) x.scrollIntoView({ block: 'nearest' }); }
  }
  function chercher(t) { recherche = t; if (/^a-memoire/.test(J.vue())) J.rafraichir(); else J.naviguer('#a-memoire/notes'); }
  J.cahier = { ouvrir: ouvrir, chercher: chercher, comparer: comparer, rapide: rapide, choisie: function () { return choisie; }, creer: creer };

  J.widget({ id: 'cahier', titre: 'Notes', aide: 'Tes notes, reliées entre elles.', page: function (el) {
    if (!J.memoire().lue) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); J.majMemoire(); return; }
    if (!ouverts) ouverts = {};
    if (J.noteOuverte) { var vise = note(J.noteOuverte); J.noteOuverte = null; if (vise) { choisie = vise.id; for (var b = dossier(vise.branche), k = 0; b && k < 9; k++) { ouverts[b.id] = true; b = dossier(b.parent); } } }
    if (lue && lue.id !== choisie && !note(lue.id) && !lue.change) fermer();
    if (!note(choisie)) { var der = api.d.notes.slice().sort(function (a, b2) { return b2.modifie - a.modifie; })[0]; choisie = der ? der.id : null; if (der) { ouverts[der.branche] = true; var p = dossier(der.branche); if (p && p.parent) ouverts[p.parent] = true; } }
    var n = note(choisie), actif = document.activeElement, garde = actif && actif.id === 'cahier-recherche' ? { id: actif.id, a: actif.selectionStart, b: actif.selectionEnd } : null, ecrivait = !!ed && (ed.ici() || (ecrit && (!actif || actif === document.body)));

    var arbre = h('ul', { class: 'arbre', id: 'cahier-arbre', onscroll: function () { defile.arbre = arbre.scrollTop; } });
    remplirArbre(arbre);
    var champ = h('input', { type: 'search', class: 'recherche-champ', id: 'cahier-recherche', placeholder: 'Chercher', 'aria-label': 'Chercher dans tes notes', value: recherche, oninput: function () { recherche = champ.value; remplirArbre(arbre); } });
    var gauche = h('div', { class: 'cahier-gauche' }, champ, arbre, h('div', { class: 'cahier-pied' }, h('button', { class: 'btn', type: 'button', id: 'cahier-nouvelle', text: 'Nouvelle note', onclick: function () { creer(''); } }), h('button', { class: 'btn discret', type: 'button', id: 'cahier-dossier', text: 'Nouveau dossier', onclick: function () { creerDossier(null); } })),
      h('div', { class: 'cahier-annonce', id: 'cahier-annonce', 'aria-live': 'polite' }, annonce ? [h('span', { text: annonce.texte }), !annonce.numeros.length ? null : h('button', { class: 'btn-lien', type: 'button', text: 'Annuler', onclick: function () { defaire(annonce.numeros, annonce.retour); } })] : null));

    var milieu = h('div', { class: 'cahier-note', id: 'cahier-note', onscroll: function () { defile.note = milieu.scrollTop; } }), droite = h('aside', { class: 'cahier-cote', id: 'cahier-cote' });
    if (n) {
      charger(n.id);
      var titre = h('input', { type: 'text', id: 'cahier-titre', class: 'note-titre', value: n.titre, maxlength: '80', 'aria-label': 'Titre de la note', onkeydown: function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); titre.blur(); } if (ev.key === 'Escape') { ev.stopPropagation(); titre.value = n.titre; titre.blur(); } }, onblur: function () { if (titre.isConnected) renommerNote(n, titre.value); } });
      milieu.appendChild(h('div', { class: 'note-tete' }, h('span', { class: 'note-ou', text: chemin(n.branche) }), h('span', { id: 'cahier-etat', text: lue.change ? 'Pas encore enregistré' : lue.bloquee ? 'Ne pas toucher' : api.jourMoyen(api.jourDe(n.modifie)) }),
        h('button', { class: 'btn-lien', type: 'button', id: 'cahier-versions', text: versions ? 'Fermer les versions' : 'Versions', onclick: function () { if (versions) { versions = null; J.rafraichir(); } else Pont.appeler('note_versions', { chemin: n.id }).then(function (l) { versions = l; J.rafraichir(); }, rate); } }), lue.bloquee ? null : bascule()));
      titre.disabled = !!lue.bloquee; milieu.appendChild(titre); milieu.appendChild(h('div', { id: 'cahier-message', 'aria-live': 'polite' }, lue.message ? conflit() : null));
      milieu.appendChild(lue.erreur ? h('div', { class: 'vide' }, h('p', { text: lue.erreur }), /iCloud/.test(lue.erreur) ? h('button', { class: 'btn', type: 'button', id: 'cahier-telecharger', text: 'Télécharger', onclick: function (ev) { telecharger(n.id, ev.currentTarget); } }) : null) : lue.texte == null ? h('p', { class: 'vide', text: 'Lecture en cours.' }) : vueNotes() !== 'lecture' && !lue.bloquee ? editer(n) : lire(n));
      zone = droite; cotes(n); zone = null;
    } else milieu.appendChild(h('p', { class: 'vide', text: 'Aucune note. Écris la première, ou relie ton coffre dans Connexions.' }));
    el.appendChild(h('div', { class: 'cahier' }, gauche, milieu, droite));
    arbre.scrollTop = defile.arbre; milieu.scrollTop = defile.note;
    if (n && ed && ed.dom.isConnected) { ed.mesurer(); if (ecrivait || aEcrire) { ed.focus(aEcrire); aEcrire = false; } }
    if (J.noteVisee && lue && lue.texte != null && (vueNotes() === 'lecture' || lue.bloquee || ed)) { var v = J.noteVisee; J.noteVisee = null; if (!(ed ? ed.viser(v) : J.rendu.viser(milieu, v))) J.dire('Ce titre n’existe plus dans la note.'); }
    declarer();
    // Première ouverture : la note choisie est visible dans l'arbre
    var ch = !defile.vu && arbre.querySelector('.arbre-ligne.choisie'); if (ch && ch.offsetTop + ch.offsetHeight > arbre.offsetTop + arbre.clientHeight) arbre.scrollTop = ch.offsetTop - arbre.offsetTop - arbre.clientHeight / 2;
    defile.vu = true;
    if (garde) { var c = document.getElementById(garde.id); if (c) { c.focus({ preventScroll: true }); try { c.setSelectionRange(garde.a, garde.b); } catch (x) { /* champ de recherche */ } } }
    if (renomme) { var q = document.getElementById('dossier-nom'); if (q) { q.focus(); q.select(); } }
  } });

  window.addEventListener('beforeunload', function () { garder(); });
  Pont.ecouter('visible', function (oui) { if (!oui) garder(); });
  document.addEventListener('keydown', function (ev) { if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'o') { ev.preventDefault(); rapide(); }
    else if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'e' && document.getElementById('cahier-vue')) { ev.preventDefault(); garder(); regler(vueNotes() === 'lecture' ? 'direct' : 'lecture'); J.rafraichir(); if (ed) ed.focus(); } });
  document.addEventListener('click', function (ev) { Array.prototype.forEach.call(document.querySelectorAll('.mini-menu[open]'), function (m) { if (!m.contains(ev.target)) m.open = false; }); });
})();
