/* =====================================================================
   MÉMOIRE · Le cahier (V5) : un petit Obsidian
   ---------------------------------------------------------------------
   Trois colonnes : l'arbre des dossiers et la recherche ; la note ; ce qui la cite et son réseau.
   Clique le texte pour écrire, clique ailleurs pour lire. Tout s'enregistre seul.
   [[ ouvre la liste des notes. Ctrl+O : ouvrir ou créer une note.
   Renommer, déplacer, supprimer : une seule fois, et « annule » revient (js/entretien.js).
   Un projet est étanche : ses notes ne sont proposées que dans son dossier.
   Données : d.notes { id, titre, texte (la 1re ligne est le titre), branche }, d.branches { id, nom, parent }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, e = api.echapper;
  var choisie = null, ouverts = null, recherche = '', edition = false, renomme = null, annonce = '', apresAnnonce = 0, minuterie = 0, defile = { arbre: 0, note: 0 }, zone = null;

  function note(id) { return api.d.notes.find(function (n) { return n.id === id; }); }
  function dossier(id) { return api.d.branches.find(function (b) { return b.id === id; }); }
  function estProjet(id) { return api.d.projets.some(function (p) { return p.branche === id; }); }
  function alpha(a, b) { return (a.nom || a.titre).localeCompare(b.nom || b.titre, 'fr'); }
  function corps(n) { var l = String(n.texte || '').split('\n'); return api.normal(l[0]) === api.normal(n.titre) ? l.slice(1).join('\n') : n.texte; }
  function chemin(id) { var l = [], b = dossier(id), k = 0; while (b && k++ < 9) { l.unshift(b.nom); b = dossier(b.parent); } return l.join(' / '); }
  /* Les notes que celle-ci a le droit de citer (projets étanches) */
  function citables(n) { var p = api.projetDeBranche(n.branche); return api.d.notes.filter(function (x) { if (x === n) return false; var q = api.projetDeBranche(x.branche); return !q || q === p; }); }
  function parTitre(n, titre) { var t = api.normal(titre); return citables(n).concat([n]).find(function (x) { return api.normal(x.titre) === t; }); }

  function dire(t, annulable) { annonce = t; clearTimeout(apresAnnonce); if (annulable) apresAnnonce = setTimeout(function () { annonce = ''; var a = document.getElementById('cahier-annonce'); if (a) a.textContent = ''; }, 9000); }
  function agir(titre, action) { var r = J.entretien.direct(titre, action); dire(titre + '.', true); api.journal('note', titre); api.rafraichir(); return r; }

  /* ---------------- Enregistrement automatique ---------------- */
  function noter(n, texte) {
    n.texte = n.titre + (texte ? '\n' + texte : ''); n.modifie = Date.now();
    var s = document.getElementById('cahier-etat'); if (s) s.textContent = 'Enregistre…';
    clearTimeout(minuterie);
    minuterie = setTimeout(function () { J.sauver(); var x = document.getElementById('cahier-etat'); if (x) x.textContent = 'Enregistré'; }, 350);
  }
  function renommerNote(n, titre) {
    titre = api.couper(String(titre).replace(/\[\[|\]\]/g, '').trim(), 80); if (!titre || titre === n.titre) return;
    if (api.d.notes.some(function (x) { return x !== n && api.normal(x.titre) === api.normal(titre); })) titre = api.couper(titre, 76) + ' 2';
    var avant = n.titre, id = n.id, t = corps(n);
    agir('Note renommée en « ' + titre + ' »', function () {
      var m = note(id); m.titre = titre; m.texte = titre + (t ? '\n' + t : ''); m.modifie = Date.now();
      // Comme Obsidian : les notes qui citent l'ancien titre suivent
      citants(m, avant).forEach(function (x) { x.texte = x.texte.replace(/\[\[([^\]]+)\]\]/g, function (tout, c) { return api.normal(c) === api.normal(avant) ? '[[' + titre + ']]' : tout; }); });
    });
  }
  function citants(n, titre) { var t = api.normal(titre || n.titre), p = api.projetDeBranche(n.branche); return api.d.notes.filter(function (x) { if (x === n) return false; var q = api.projetDeBranche(x.branche); if (p && q !== p) return false; return (x.texte.match(/\[\[([^\]]+)\]\]/g) || []).some(function (l) { return api.normal(l.slice(2, -2)) === t; }); }); }

  function creer(titre, branche, texte) {
    var b = branche || (choisie && note(choisie) ? note(choisie).branche : null) || (api.d.branches.find(function (x) { return !x.parent; }) || api.brancheParNom('Libre')).id;
    var base = titre || 'Nouvelle note', nom = base, k = 2;
    while (api.d.notes.some(function (x) { return api.normal(x.titre) === api.normal(nom); })) nom = base + ' ' + k++;
    var id = agir('Note « ' + nom + ' » créée', function () { var n = api.creerNote({ titre: nom, texte: nom + (texte ? '\n' + texte : '') }); n.branche = b; return n.id; });
    ouvrir(id, true); if (!titre) { var c = document.getElementById('cahier-titre'); if (c) { c.focus(); c.select(); } }
  }
  function creerDossier(parent) {
    var nom = 'Nouveau dossier', k = 2; while (api.d.branches.some(function (b) { return b.nom === nom; })) nom = 'Nouveau dossier ' + k++;
    var id = api.uid();
    if (parent) ouverts[parent] = true;
    renomme = id;
    agir('Dossier créé', function () { api.d.branches.push({ id: id, nom: nom, cree: Date.now(), parent: parent || undefined }); });
  }
  function renommerDossier(b, nom) {
    nom = api.couper(nom.trim(), 30); renomme = null;
    if (!nom || nom === b.nom) { api.rafraichir(); return; }
    var id = b.id; agir('Dossier renommé en « ' + nom + ' »', function () { dossier(id).nom = nom; });
  }
  function dedans(id, dans) { for (var b = dossier(id), k = 0; b && k < 9; k++) { if (b.id === dans) return true; b = dossier(b.parent); } return false; }
  function deplacer(x, estNote) {
    var l = api.d.branches.filter(function (b) { return estNote ? b.id !== x.branche : !dedans(b.id, x.id) && b.id !== x.parent && !api.projetDeBranche(b.id); }).sort(function (a, b) { return chemin(a.id).localeCompare(chemin(b.id), 'fr'); }).map(function (b) { return { texte: chemin(b.id), choisir: function () { vers(b.id); } }; });
    if (!estNote && x.parent) l.unshift({ texte: 'Tout en haut', choisir: function () { vers(null); } });
    function vers(id) {
      if (id) ouverts[id] = true;
      agir((estNote ? 'Note rangée dans ' : 'Dossier rangé dans ') + (id ? '« ' + dossier(id).nom + ' »' : 'le premier niveau'), function () { if (estNote) { note(x.id).branche = id; note(x.id).modifie = Date.now(); } else dossier(x.id).parent = id || undefined; });
    }
    choix('Ranger « ' + (x.titre || x.nom) + ' » dans', l);
  }
  function supprimer(x, estNote) {
    if (estNote) { agir('Note « ' + x.titre + ' » supprimée', function () { api.d.notes = api.d.notes.filter(function (n) { return n.id !== x.id; }); }); return; }
    var ids = api.d.branches.filter(function (b) { return dedans(b.id, x.id); }).map(function (b) { return b.id; }), nb = api.d.notes.filter(function (n) { return ids.indexOf(n.branche) >= 0; }).length;
    agir('Dossier « ' + x.nom + ' » supprimé' + (nb ? ' avec ' + api.pluriel(nb, 'note', 'notes') : ''), function () { api.d.branches = api.d.branches.filter(function (b) { return ids.indexOf(b.id) < 0; }); api.d.notes = api.d.notes.filter(function (n) { return ids.indexOf(n.branche) < 0; }); });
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
  function rapide() { choix('Ouvrir ou créer une note', api.d.notes.slice().sort(function (a, b) { return b.modifie - a.modifie; }).map(function (n) { return { texte: n.titre, detail: chemin(n.branche), choisir: function () { J.ouvrirNote(n.id); } }; }), function (t) { if (!/^a-memoire/.test(J.vue())) J.naviguer('#a-memoire/notes'); setTimeout(function () { creer(api.majuscule(t)); }, 30); }); }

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
      : h('button', { type: 'button', class: 'arbre-nom dossier', 'aria-expanded': String(ouvert), 'data-dossier': b.id, onclick: function () { ouverts[b.id] = !ouvert; J.rafraichir(); } }, h('i', { class: 'fleche' + (ouvert ? ' bas' : '') }), h('span', { text: b.nom }), h('em', { text: String(ns.length + enfants.reduce(function (s, x) { return s + api.d.notes.filter(function (n) { return n.branche === x.id; }).length; }, 0)) }));
    var actions = [['Nouvelle note ici', function () { ouverts[b.id] = true; creer('', b.id); }]];
    if (!projet) actions.push(['Nouveau dossier ici', function () { creerDossier(b.id); }], ['Renommer', function () { renomme = b.id; J.rafraichir(); }], ['Ranger ailleurs', function () { deplacer(b, false); }], ['Supprimer', function () { supprimer(b, false); }]);
    return h('li', {}, h('div', { class: 'arbre-ligne', style: 'padding-left:' + (4 + niveau * 18) + 'px' }, nom, renomme === b.id ? null : menu(b.nom, actions)),
      ouvert ? h('ul', {}, enfants.map(function (x) { return branche(x, niveau + 1); }), ns.map(function (n) { return ligneNote(n, niveau + 1); })) : null);
  }
  function remplirArbre(ul) {
    ul.textContent = '';
    var q = api.normal(recherche.trim());
    if (q) {
      var l = api.d.notes.map(function (n) { var t = api.normal(n.titre).indexOf(q), c = api.normal(n.texte).indexOf(q); return { n: n, s: t === 0 ? 3 : t > 0 ? 2 : c >= 0 ? 1 : 0 }; }).filter(function (x) { return x.s; }).sort(function (a, b) { return b.s - a.s || b.n.modifie - a.n.modifie; }).slice(0, 40);
      l.forEach(function (x) { ul.appendChild(ligneNote(x.n, 0, chemin(x.n.branche))); });
      if (!l.length) ul.appendChild(h('li', { class: 'vide', style: 'padding:10px 12px', text: 'Rien trouvé.' }));
      return;
    }
    api.d.branches.filter(function (b) { return !b.parent; }).sort(alpha).forEach(function (b) { ul.appendChild(branche(b, 0)); });
  }

  /* ---------------- Colonne 2 : la note ---------------- */
  function enLigne(n, t) {
    return e(t).replace(/\[\[([^\]]+)\]\]/g, function (tout, c) { var v = parTitre(n, c.replace(/&#39;/g, '\'').replace(/&amp;/g, '&').replace(/&quot;/g, '"')); return '<button type="button" class="lien' + (v ? '' : ' absent') + '" data-lien="' + (v ? v.id : '') + '" data-titre="' + c + '">' + c + '</button>'; }).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  }
  function lire(n) {
    var t = corps(n), o = '', liste = false;
    t.split('\n').forEach(function (l) {
      var puce = l.match(/^\s*[-*]\s+(.*)/);
      if (puce && !liste) { o += '<ul>'; liste = true; } if (!puce && liste) { o += '</ul>'; liste = false; }
      if (puce) o += '<li>' + enLigne(n, puce[1]) + '</li>'; else if (/^#+\s/.test(l)) o += '<h3>' + enLigne(n, l.replace(/^#+\s/, '')) + '</h3>'; else if (l.trim()) o += '<p>' + enLigne(n, l) + '</p>';
    });
    if (liste) o += '</ul>';
    return h('div', { class: 'note-lue', id: 'cahier-lu', tabindex: '0', role: 'textbox', 'aria-label': 'Texte de la note, clique pour écrire', html: o || '<p class="vide">Clique pour écrire.</p>', onclick: function (ev) {
      var b = ev.target.closest('.lien');
      if (b) { var id = b.getAttribute('data-lien'); if (id) ouvrir(id); else creer(b.getAttribute('data-titre'), n.branche); return; }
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
    var t = h('textarea', { id: 'cahier-texte', 'aria-label': 'Texte de la note', spellcheck: 'false', maxlength: '20000', placeholder: 'Écris ici. [[ pour citer une note.' }), pop = h('ul', { class: 'suggestions', id: 'cahier-suggestions', role: 'listbox', hidden: true }), l = [], pos = 0;
    t.value = corps(n);
    function debutLien() { var a = t.value.slice(0, t.selectionStart), i = a.lastIndexOf('[['); if (i < 0) return -1; var x = a.slice(i + 2); return x.length > 50 || /[\]\n]/.test(x) ? -1 : i; }
    function proposer() {
      var i = debutLien(); if (i < 0) { pop.hidden = true; return; }
      var q = api.normal(t.value.slice(i + 2, t.selectionStart));
      l = citables(n).map(function (x) { var k = api.normal(x.titre).indexOf(q); return { x: x, s: k === 0 ? 2 : k > 0 ? 1 : 0 }; }).filter(function (y) { return y.s; }).sort(function (a, b) { return b.s - a.s || b.x.modifie - a.x.modifie; }).slice(0, 6).map(function (y) { return y.x; });
      pos = Math.min(pos, Math.max(0, l.length - 1)); pop.textContent = ''; pop.hidden = !l.length;
      l.forEach(function (x, k) { pop.appendChild(h('li', { role: 'option', class: k === pos ? 'choisi' : '', onpointerdown: function (ev) { ev.preventDefault(); inserer(x); } }, h('b', { text: x.titre }), h('span', { text: chemin(x.branche) }))); });
      if (!pop.hidden) { var c = curseur(t); pop.style.top = Math.min(c.y + 4, t.clientHeight - 40) + 'px'; pop.style.left = Math.min(c.x, t.clientWidth - 330) + 'px'; }
    }
    function inserer(x) { var i = debutLien(), fin = t.selectionStart; if (t.value.slice(fin, fin + 2) === ']]') fin += 2; t.value = t.value.slice(0, i) + '[[' + x.titre + ']]' + t.value.slice(fin); i += x.titre.length + 4; t.setSelectionRange(i, i); pop.hidden = true; noter(n, t.value); cotes(n); }
    t.addEventListener('input', function () { pos = 0; noter(n, t.value); proposer(); cotes(n); });
    t.addEventListener('click', proposer);
    t.addEventListener('keydown', function (ev) {
      if (pop.hidden) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); t.blur(); } return; }
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); pos = (pos + (ev.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; proposer(); }
      else if (ev.key === 'Enter' || ev.key === 'Tab') { ev.preventDefault(); inserer(l[pos]); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); pop.hidden = true; }
    });
    // Un clic ailleurs : retour à la lecture (pas quand la page entière se redessine)
    t.addEventListener('blur', function () { setTimeout(function () { if (!t.isConnected || document.activeElement === t || !document.hasFocus()) return; edition = false; J.sauver(); J.rafraichir(); }, 120); });
    return h('div', { class: 'note-ecrite' }, t, pop);
  }

  /* ---------------- Colonne 3 : qui la cite, et son réseau ---------------- */
  function cotes(n) {
    var el = document.getElementById('cahier-cote') || zone; if (!el) return;
    el.textContent = '';
    var l = citants(n), g = J.trace.toile(function (w, H) { return J.reseauNote(n.id, w, H); }, 230, 'touchable');
    g.addEventListener('click', function (ev) { var id = ev.target.getAttribute && ev.target.getAttribute('data-note'); if (id && id !== n.id) ouvrir(id); });
    el.appendChild(h('h2', { text: 'Autour de cette note' })); el.appendChild(g);
    el.appendChild(h('h2', { text: l.length ? api.pluriel(l.length, 'note la cite', 'notes la citent') : 'Aucune note ne la cite' }));
    el.appendChild(h('ul', { class: 'lignes serrees' }, l.map(function (x) { return h('li', {}, h('button', { class: 'ligne', type: 'button', onclick: function () { ouvrir(x.id); } }, h('span', { class: 'l-texte' }, h('b', { text: x.titre }), h('span', { text: chemin(x.branche) })))); })));
  }

  function ouvrir(id, ecrireAussi) {
    var n = note(id); if (!n) return;
    choisie = id; edition = !!ecrireAussi; defile.note = 0; J.noteOuverte = null;
    if (!ouverts) ouverts = {}; for (var b = dossier(n.branche), k = 0; b && k < 9; k++) { ouverts[b.id] = true; b = dossier(b.parent); }
    if (/^a-memoire/.test(J.vue())) { J.rafraichir(); var x = document.querySelector('.arbre-ligne.choisie'); if (x) x.scrollIntoView({ block: 'nearest' }); }
  }
  J.cahier = { ouvrir: ouvrir, rapide: rapide, choisie: function () { return choisie; }, creer: creer };

  J.widget({ id: 'cahier', titre: 'Notes', aide: 'Tes notes, reliées entre elles.', page: function (el) {
    if (!ouverts) ouverts = {};
    if (J.noteOuverte) { var vise = note(J.noteOuverte); J.noteOuverte = null; if (vise) { choisie = vise.id; edition = false; for (var b = dossier(vise.branche), k = 0; b && k < 9; k++) { ouverts[b.id] = true; b = dossier(b.parent); } } }
    if (!note(choisie)) { var der = api.d.notes.slice().sort(function (a, b2) { return b2.modifie - a.modifie; })[0]; choisie = der ? der.id : null; edition = false; if (der) { ouverts[der.branche] = true; var p = dossier(der.branche); if (p && p.parent) ouverts[p.parent] = true; } }
    var n = note(choisie), actif = document.activeElement, garde = actif && /^(cahier-texte|cahier-recherche)$/.test(actif.id) ? { id: actif.id, a: actif.selectionStart, b: actif.selectionEnd } : null;

    var arbre = h('ul', { class: 'arbre', id: 'cahier-arbre', onscroll: function () { defile.arbre = arbre.scrollTop; } });
    remplirArbre(arbre);
    var champ = h('input', { type: 'search', class: 'recherche-champ', id: 'cahier-recherche', placeholder: 'Chercher', 'aria-label': 'Chercher dans tes notes', value: recherche, oninput: function () { recherche = champ.value; remplirArbre(arbre); } });
    var gauche = h('div', { class: 'cahier-gauche' }, champ, arbre, h('div', { class: 'cahier-pied' }, h('button', { class: 'btn', type: 'button', id: 'cahier-nouvelle', text: 'Nouvelle note', onclick: function () { creer(''); } }), h('button', { class: 'btn discret', type: 'button', id: 'cahier-dossier', text: 'Nouveau dossier', onclick: function () { creerDossier(null); } })),
      h('div', { class: 'cahier-annonce', id: 'cahier-annonce', 'aria-live': 'polite' }, annonce ? [h('span', { text: annonce }), h('button', { class: 'btn-lien', type: 'button', text: 'Annuler', onclick: function () { annonce = ''; J.entretien.annuler(); } })] : null));

    var milieu = h('div', { class: 'cahier-note', id: 'cahier-note', onscroll: function () { defile.note = milieu.scrollTop; } }), droite = h('aside', { class: 'cahier-cote', id: 'cahier-cote' });
    if (n) {
      var titre = h('input', { type: 'text', id: 'cahier-titre', class: 'note-titre', value: n.titre, maxlength: '80', 'aria-label': 'Titre de la note', onkeydown: function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); titre.blur(); } if (ev.key === 'Escape') { ev.stopPropagation(); titre.value = n.titre; titre.blur(); } }, onblur: function () { if (titre.isConnected) renommerNote(n, titre.value); } });
      milieu.appendChild(h('div', { class: 'note-tete' }, h('span', { text: chemin(n.branche) }), h('span', { id: 'cahier-etat', text: api.jourMoyen(api.jourDe(n.modifie)) })));
      milieu.appendChild(titre); milieu.appendChild(edition ? editer(n) : lire(n));
      zone = droite; cotes(n); zone = null;
    } else milieu.appendChild(h('p', { class: 'vide', text: 'Aucune note. Écris la première.' }));
    el.appendChild(h('div', { class: 'cahier' }, gauche, milieu, droite));
    arbre.scrollTop = defile.arbre; milieu.scrollTop = defile.note;
    // Première ouverture : la note choisie est visible dans l'arbre
    var ch = !defile.vu && arbre.querySelector('.arbre-ligne.choisie'); if (ch && ch.offsetTop + ch.offsetHeight > arbre.offsetTop + arbre.clientHeight) arbre.scrollTop = ch.offsetTop - arbre.offsetTop - arbre.clientHeight / 2;
    defile.vu = true;
    if (garde) { var c = document.getElementById(garde.id); if (c) { c.focus({ preventScroll: true }); try { c.setSelectionRange(garde.a, garde.b); } catch (x) { /* champ de recherche */ } } }
    if (renomme) { var q = document.getElementById('dossier-nom'); if (q) { q.focus(); q.select(); } }
  } });

  document.addEventListener('keydown', function (ev) { if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'o') { ev.preventDefault(); rapide(); } });
  document.addEventListener('click', function (ev) { Array.prototype.forEach.call(document.querySelectorAll('.mini-menu[open]'), function (m) { if (!m.contains(ev.target)) m.open = false; }); });
})();
