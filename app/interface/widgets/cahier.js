/* =====================================================================
   MÉMOIRE · Le cahier (V5) : un petit Obsidian, sur les vrais fichiers
   ---------------------------------------------------------------------
   Trois colonnes : l'arbre des dossiers et la recherche ; la note ; ses versions, ce qui s'y relie.
   Clique le texte pour écrire, clique ailleurs pour lire : la note est écrite à ce moment-là
   (et quand tu t'arrêtes 4 secondes). [[ ouvre la liste des notes. Ctrl+O : ouvrir ou créer une note.
   Une note = un fichier .md : son id est son chemin, son titre est le nom du fichier. C'est le moteur
   qui lit, écrit, déplace et jette (mains/), jamais l'interface : tout est au journal et s'annule.
   Un projet est étanche : ses notes ne sont proposées que dans son dossier.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, e = api.echapper, Pont = window.Pont;
  var choisie = null, ouverts = null, recherche = '', edition = false, renomme = null, annonce = null, apresAnnonce = 0, minuterie = 0, lue = null, versions = null, defile = { arbre: 0, note: 0 }, zone = null;

  function note(id) { return api.d.notes.find(function (n) { return n.id === id; }); }
  function dossier(id) { return api.d.branches.find(function (b) { return b.id === id; }); }
  function estProjet(id) { return api.d.projets.some(function (p) { return p.branche === id; }); }
  function alpha(a, b) { return (a.nom || a.titre).localeCompare(b.nom || b.titre, 'fr'); }
  function chemin(id) { var l = [], b = dossier(id), k = 0; while (b && k++ < 9) { l.unshift(b.nom); b = dossier(b.parent); } return l.join(' / '); }
  /* Les notes que celle-ci a le droit de citer (projets étanches) */
  function citables(n) { var p = api.projetDeBranche(n.branche); return api.d.notes.filter(function (x) { if (x === n) return false; var q = api.projetDeBranche(x.branche); return !q || q === p; }); }
  function parTitre(n, titre) { var t = api.normal(titre); return citables(n).concat([n]).find(function (x) { return api.normal(x.titre) === t; }); }

  function rate(x) { J.dire(String(x), 9000); }
  /* Une ligne sous l'arbre : ce qui vient d'être fait, avec « Annuler » */
  function dire(r) {
    annonce = { texte: r.message, numeros: r.numeros || (r.annulable == null ? [] : [r.annulable]) }; clearTimeout(apresAnnonce);
    apresAnnonce = setTimeout(function () { annonce = null; var a = document.getElementById('cahier-annonce'); if (a) a.textContent = ''; }, 9000);
  }
  /* Plusieurs gestes d'un coup (un dossier renommé) se défont du dernier au premier */
  function defaire(numeros) {
    annonce = null; var dit = '', suite = Promise.resolve();
    numeros.slice().reverse().forEach(function (n) { suite = suite.then(function () { return Pont.appeler('annuler', { numero: n }); }).then(function (r) { dit = r.message; }); });
    suite.then(function () { J.dire(numeros.length > 1 ? 'Annulé.' : dit); }, rate).then(function () { lue = null; return J.majMemoire(); });
  }
  /* Un geste du moteur, puis la mémoire relue */
  function agir(nom, args) { return garder().then(function () { return Pont.appeler(nom, args); }).then(function (r) { dire(r); J.moteur.lire('annulables'); return J.majMemoire().then(function () { return r; }); }, function (x) { rate(x); return { etat: 'echec' }; }); }

  /* ---------------- Lire et écrire le vrai fichier ----------------
     lue = { id, texte, avant (ce que le moteur a lu), change, kayd, bloquee, message } */
  function charger(id) {
    if (lue && lue.id === id) return;
    var l = lue = { id: id, texte: null }; versions = null;
    Pont.appeler('note_lire', { chemin: id }).then(function (x) { if (lue !== l) return; l.texte = x.texte; l.avant = x.avant; l.kayd = x.de_kayd; l.bloquee = x.ne_pas_toucher; J.redessinerDoux(); }, function (x) { if (lue === l) { l.erreur = String(x); J.redessinerDoux(); } });
  }
  function etat(t) { var s = document.getElementById('cahier-etat'); if (s) s.textContent = t; }
  function noter(texte) { lue.texte = texte; lue.change = true; etat('Pas encore enregistré'); clearTimeout(minuterie); minuterie = setTimeout(garder, 4000); }
  var ecritureNote = null;
  function garder() {
    clearTimeout(minuterie);
    if (ecritureNote) return ecritureNote.then(garder);
    var l = lue, n = l && note(l.id); if (!l || !l.change || !n) return Promise.resolve();
    var texte = l.texte; l.change = false; etat('Enregistre…');
    ecritureNote = api.enregistrerNote({ id: l.id, titre: n.titre, texte: texte, branche: n.branche, avant: l.avant }).then(function (r) {
      ecritureNote = null;
      if (r.etat !== 'fait') { l.change = true; l.message = r.message; J.redessinerDoux(); return; }
      l.message = ''; etat('Enregistré');
      return Pont.appeler('note_lire', { chemin: l.id }).then(function (x) { l.avant = x.avant; if (!l.change) l.texte = x.texte; });
    }, function (x) { ecritureNote = null; l.change = true; l.message = String(x); J.redessinerDoux(); });
    return ecritureNote;
  }
  /* Le fichier a changé ailleurs pendant que tu écrivais : rien n'est écrasé, tu choisis */
  function conflit(n) {
    return h('div', { class: 'message-attention', id: 'cahier-conflit' }, h('span', { text: lue.message }), h('div', { class: 'choix' },
      h('button', { class: 'btn', type: 'button', text: 'Garder les deux', onclick: function () { var t = lue.texte; lue = null; api.enregistrerNote({ titre: n.titre + ' (ma version)', texte: t, branche: n.branche }).then(function (r) { ouvrir(r.chemin); }, rate); } }),
      h('button', { class: 'btn discret', type: 'button', text: 'Prendre le fichier', onclick: function () { lue = null; edition = false; J.rafraichir(); } })));
  }
  /* Changer un fichier de nom ou de dossier : le même texte est écrit au nouvel endroit, puis l'ancien part à la corbeille.
     Rien n'est jamais écrasé ni perdu, même si un des deux gestes rate. l = [[avant, après], …] */
  function deplacerFichiers(l) {
    var numeros = [], faits = 0;
    function un(x) {
      return Pont.appeler('note_lire', { chemin: x[0] }).then(function (n) {
        if (n.ne_pas_toucher) throw 'Une note marquée « ne pas toucher » reste à sa place.';
        var i = x[1].lastIndexOf('/');
        return Pont.appeler('note_enregistrer', { chemin: x[1], titre: x[1].slice(i + 1).replace(/\.md$/, ''), branche: i < 0 ? /* langue:non */'Libre'/* langue:oui */ : x[1].slice(0, i), texte: n.texte, avant: null });
      }).then(function (r) {
        if (r.etat !== 'fait') throw r.message;
        if (r.annulable != null) numeros.push(r.annulable);
        return Pont.appeler('note_jeter', { chemin: x[0] });
      }).then(function (r) { if (r.etat !== 'fait') throw r.message; if (r.annulable != null) numeros.push(r.annulable); faits++; });
    }
    return garder().then(function () { return l.reduce(function (p, x) { return p.then(function () { return un(x); }); }, Promise.resolve()); }).then(function () { return true; }, function (x) { rate(x); return false; }).then(function (ok) {
      if (faits) dire({ message: faits > 1 ? api.pluriel(faits, 'note déplacée.', 'notes déplacées.') : 'C’est fait.', numeros: numeros });
      J.moteur.lire('annulables'); return J.majMemoire().then(function () { return ok; });
    });
  }
  function nomDeFichier(t) { return api.couper(String(t).replace(/[\\/:*?"<>|#^\[\]]/g, ' ').replace(/\s+/g, ' ').trim(), 80); }
  function dossierDe(id) { return id.slice(2); }
  function deplacerNote(avant, apres) { if (avant === apres) return; var ouverte = choisie === avant; deplacerFichiers([[avant, apres]]).then(function (ok) { if (ok && ouverte) { choisie = apres; lue = null; ouvrir(apres); } }); }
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
      dire(r); ouvrir(r.chemin, true); if (!titre) { var c = document.getElementById('cahier-titre'); if (c) { c.focus(); c.select(); } }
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
    var id = choisie; deplacerFichiers(l.map(function (n) { return [n.id, vers + n.id.slice(av.length)]; })).then(function (ok) { if (ok && id && id.indexOf(av + '/') === 0) { choisie = vers + id.slice(av.length); lue = null; J.rafraichir(); } });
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
    if (estNote) { if (lue && lue.id === x.id) lue = null; agir('note_jeter', { chemin: x.id }); return; }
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
  }

  /* ---------------- Colonne 2 : la note ---------------- */
  function enLigne(n, t) {
    return e(t).replace(/\[\[([^\]]+)\]\]/g, function (tout, c) { var ali = c.split('|'); c = ali[0].split('#')[0]; var v = parTitre(n, c.replace(/&#39;/g, '\'').replace(/&amp;/g, '&').replace(/&quot;/g, '"')); return '<button type="button" class="lien' + (v ? '' : ' absent') + '" data-lien="' + (v ? v.id : '') + '" data-titre="' + c + '">' + (ali[1] || ali[0]) + '</button>'; }).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  }
  function lire(n) {
    var t = lue.texte, o = '', liste = false;
    t.split('\n').forEach(function (l) {
      var puce = l.match(/^\s*[-*]\s+(.*)/);
      if (puce && !liste) { o += '<ul>'; liste = true; } if (!puce && liste) { o += '</ul>'; liste = false; }
      if (puce) o += '<li>' + enLigne(n, puce[1]) + '</li>'; else if (/^#+\s/.test(l)) o += '<h3>' + enLigne(n, l.replace(/^#+\s/, '')) + '</h3>'; else if (l.trim()) o += '<p>' + enLigne(n, l) + '</p>';
    });
    if (liste) o += '</ul>';
    return h('div', { class: 'note-lue', id: 'cahier-lu', tabindex: '0', role: 'textbox', 'aria-label': 'Texte de la note, clique pour écrire', html: o || '<p class="vide">Clique pour écrire.</p>', onclick: function (ev) {
      var b = ev.target.closest('.lien');
      if (b) { var id = b.getAttribute('data-lien'); if (id) ouvrir(id); else creer(b.getAttribute('data-titre'), n.branche); return; }
      if (lue.bloquee || window.getSelection().toString()) return;
      ecrire();
    }, onkeydown: function (ev) { if (ev.key === 'Enter' && ev.target.id === 'cahier-lu') { ev.preventDefault(); ecrire(); } } });
  }
  function ecrire() { edition = true; J.rafraichir(); var t = document.getElementById('cahier-texte'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
  /* Où est le curseur, en pixels : un double invisible du texte jusqu'au curseur */
  function curseur(t) {
    var c = getComputedStyle(t), m = h('div', { style: 'position:absolute;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;top:0;left:0;width:' + t.clientWidth + 'px;padding:' + c.padding + ';font:' + c.font + ';line-height:' + c.lineHeight }), s = h('span', { text: '|' });
    m.textContent = t.value.slice(0, t.selectionStart); m.appendChild(s); t.parentNode.appendChild(m);
    var r = { x: s.offsetLeft, y: s.offsetTop - t.scrollTop + parseFloat(c.lineHeight) }; m.remove(); return r;
  }
  function editer(n) {
    var t = h('textarea', { id: 'cahier-texte', 'aria-label': 'Texte de la note', spellcheck: 'false', placeholder: 'Écris ici. [[ pour citer une note.' }), pop = h('ul', { class: 'suggestions', id: 'cahier-suggestions', role: 'listbox', hidden: true }), l = [], pos = 0;
    t.value = lue.texte;
    function debutLien() { var a = t.value.slice(0, t.selectionStart), i = a.lastIndexOf('[['); if (i < 0) return -1; var x = a.slice(i + 2); return x.length > 50 || /[\]\n]/.test(x) ? -1 : i; }
    function proposer() {
      var i = debutLien(); if (i < 0) { pop.hidden = true; return; }
      var q = api.normal(t.value.slice(i + 2, t.selectionStart));
      l = citables(n).map(function (x) { var k = api.normal(x.titre).indexOf(q); return { x: x, s: k === 0 ? 2 : k > 0 ? 1 : 0 }; }).filter(function (y) { return y.s; }).sort(function (a, b) { return b.s - a.s || b.x.modifie - a.x.modifie; }).slice(0, 6).map(function (y) { return y.x; });
      pos = Math.min(pos, Math.max(0, l.length - 1)); pop.textContent = ''; pop.hidden = !l.length;
      l.forEach(function (x, k) { pop.appendChild(h('li', { role: 'option', class: k === pos ? 'choisi' : '', onpointerdown: function (ev) { ev.preventDefault(); inserer(x); } }, h('b', { text: x.titre }), h('span', { text: chemin(x.branche) }))); });
      if (!pop.hidden) { var c = curseur(t); pop.style.top = Math.min(c.y + 4, t.clientHeight - 40) + 'px'; pop.style.left = Math.min(c.x, t.clientWidth - 330) + 'px'; }
    }
    function inserer(x) { var i = debutLien(), fin = t.selectionStart; if (t.value.slice(fin, fin + 2) === ']]') fin += 2; t.value = t.value.slice(0, i) + '[[' + x.titre + ']]' + t.value.slice(fin); i += x.titre.length + 4; t.setSelectionRange(i, i); pop.hidden = true; noter(t.value); }
    t.addEventListener('input', function () { pos = 0; noter(t.value); proposer(); });
    t.addEventListener('click', proposer);
    t.addEventListener('keydown', function (ev) {
      if (pop.hidden) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); t.blur(); } return; }
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); pos = (pos + (ev.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; proposer(); }
      else if (ev.key === 'Enter' || ev.key === 'Tab') { ev.preventDefault(); inserer(l[pos]); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); pop.hidden = true; }
    });
    // Un clic ailleurs : retour à la lecture (pas quand la page entière se redessine)
    t.addEventListener('blur', function () { setTimeout(function () { if (!t.isConnected || document.activeElement === t || !document.hasFocus()) return; edition = false; garder(); J.redessinerDoux(); }, 120); });
    return h('div', { class: 'note-ecrite' }, t, pop);
  }

  /* ---------------- Colonne 3 : ses versions, et son réseau ---------------- */
  function cotes(n) {
    var el = zone; if (!el) return;
    el.textContent = '';
    if (versions) {
      var vu = h('div', { class: 'note-lue', id: 'note-version', hidden: true });
      el.appendChild(h('h2', { text: 'Versions gardées' }));
      el.appendChild(versions.length ? h('ul', { class: 'lignes serrees' }, versions.map(function (v) {
        return h('li', {}, h('button', { class: 'ligne', type: 'button', onclick: function () { Pont.appeler('note_version', { chemin: n.id, numero: v.numero }).then(function (t) { vu.hidden = false; vu.textContent = ''; vu.appendChild(h('p', { style: 'white-space:pre-wrap', text: t })); vu.appendChild(h('button', { class: 'btn', type: 'button', text: 'Remettre cette version', onclick: function () { versions = null; lue = null; agir('note_revenir', { chemin: n.id, numero: v.numero }); } })); }, rate); } },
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

  function ouvrir(id, ecrireAussi) {
    var n = note(id); if (!n) return;
    garder(); versions = null; choisie = id; edition = !!ecrireAussi; defile.note = 0; J.noteOuverte = null;
    if (!ouverts) ouverts = {}; for (var b = dossier(n.branche), k = 0; b && k < 9; k++) { ouverts[b.id] = true; b = dossier(b.parent); }
    if (/^a-memoire/.test(J.vue())) { J.rafraichir(); var x = document.querySelector('.arbre-ligne.choisie'); if (x) x.scrollIntoView({ block: 'nearest' }); }
  }
  J.cahier = { ouvrir: ouvrir, rapide: rapide, choisie: function () { return choisie; }, creer: creer };

  J.widget({ id: 'cahier', titre: 'Notes', aide: 'Tes notes, reliées entre elles.', page: function (el) {
    if (!J.memoire().lue) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); J.majMemoire(); return; }
    if (!ouverts) ouverts = {};
    if (J.noteOuverte) { var vise = note(J.noteOuverte); J.noteOuverte = null; if (vise) { choisie = vise.id; edition = false; for (var b = dossier(vise.branche), k = 0; b && k < 9; k++) { ouverts[b.id] = true; b = dossier(b.parent); } } }
    if (choisie && !note(choisie)) lue = null;
    if (!note(choisie)) { var der = api.d.notes.slice().sort(function (a, b2) { return b2.modifie - a.modifie; })[0]; choisie = der ? der.id : null; edition = false; if (der) { ouverts[der.branche] = true; var p = dossier(der.branche); if (p && p.parent) ouverts[p.parent] = true; } }
    var n = note(choisie), actif = document.activeElement, garde = actif && /^(cahier-texte|cahier-recherche)$/.test(actif.id) ? { id: actif.id, a: actif.selectionStart, b: actif.selectionEnd } : null;

    var arbre = h('ul', { class: 'arbre', id: 'cahier-arbre', onscroll: function () { defile.arbre = arbre.scrollTop; } });
    remplirArbre(arbre);
    var champ = h('input', { type: 'search', class: 'recherche-champ', id: 'cahier-recherche', placeholder: 'Chercher', 'aria-label': 'Chercher dans tes notes', value: recherche, oninput: function () { recherche = champ.value; remplirArbre(arbre); } });
    var gauche = h('div', { class: 'cahier-gauche' }, champ, arbre, h('div', { class: 'cahier-pied' }, h('button', { class: 'btn', type: 'button', id: 'cahier-nouvelle', text: 'Nouvelle note', onclick: function () { creer(''); } }), h('button', { class: 'btn discret', type: 'button', id: 'cahier-dossier', text: 'Nouveau dossier', onclick: function () { creerDossier(null); } })),
      h('div', { class: 'cahier-annonce', id: 'cahier-annonce', 'aria-live': 'polite' }, annonce ? [h('span', { text: annonce.texte }), !annonce.numeros.length ? null : h('button', { class: 'btn-lien', type: 'button', text: 'Annuler', onclick: function () { defaire(annonce.numeros); } })] : null));

    var milieu = h('div', { class: 'cahier-note', id: 'cahier-note', onscroll: function () { defile.note = milieu.scrollTop; } }), droite = h('aside', { class: 'cahier-cote', id: 'cahier-cote' });
    if (n) {
      charger(n.id);
      var titre = h('input', { type: 'text', id: 'cahier-titre', class: 'note-titre', value: n.titre, maxlength: '80', 'aria-label': 'Titre de la note', onkeydown: function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); titre.blur(); } if (ev.key === 'Escape') { ev.stopPropagation(); titre.value = n.titre; titre.blur(); } }, onblur: function () { if (titre.isConnected) renommerNote(n, titre.value); } });
      milieu.appendChild(h('div', { class: 'note-tete' }, h('span', { text: chemin(n.branche) }), h('span', { id: 'cahier-etat', text: lue.change ? 'Pas encore enregistré' : lue.bloquee ? 'Ne pas toucher' : api.jourMoyen(api.jourDe(n.modifie)) }),
        h('button', { class: 'btn-lien', type: 'button', id: 'cahier-versions', text: versions ? 'Fermer les versions' : 'Versions', onclick: function () { if (versions) { versions = null; J.rafraichir(); } else Pont.appeler('note_versions', { chemin: n.id }).then(function (l) { versions = l; J.rafraichir(); }, rate); } })));
      titre.disabled = !!lue.bloquee; milieu.appendChild(titre); if (lue.message) milieu.appendChild(conflit(n));
      milieu.appendChild(lue.erreur ? h('p', { class: 'vide', text: lue.erreur }) : lue.texte == null ? h('p', { class: 'vide', text: 'Lecture en cours.' }) : edition && !lue.bloquee ? editer(n) : lire(n));
      zone = droite; cotes(n); zone = null;
    } else milieu.appendChild(h('p', { class: 'vide', text: 'Aucune note. Écris la première, ou relie ton coffre dans Connexions.' }));
    el.appendChild(h('div', { class: 'cahier' }, gauche, milieu, droite));
    arbre.scrollTop = defile.arbre; milieu.scrollTop = defile.note;
    // Première ouverture : la note choisie est visible dans l'arbre
    var ch = !defile.vu && arbre.querySelector('.arbre-ligne.choisie'); if (ch && ch.offsetTop + ch.offsetHeight > arbre.offsetTop + arbre.clientHeight) arbre.scrollTop = ch.offsetTop - arbre.offsetTop - arbre.clientHeight / 2;
    defile.vu = true;
    if (garde) { var c = document.getElementById(garde.id); if (c) { c.focus({ preventScroll: true }); try { c.setSelectionRange(garde.a, garde.b); } catch (x) { /* champ de recherche */ } } }
    if (renomme) { var q = document.getElementById('dossier-nom'); if (q) { q.focus(); q.select(); } }
  } });

  window.addEventListener('beforeunload', function () { garder(); });
  Pont.ecouter('visible', function (oui) { if (!oui) garder(); });
  document.addEventListener('keydown', function (ev) { if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'o') { ev.preventDefault(); rapide(); } });
  document.addEventListener('click', function (ev) { Array.prototype.forEach.call(document.querySelectorAll('.mini-menu[open]'), function (m) { if (!m.contains(ev.target)) m.open = false; }); });
})();
