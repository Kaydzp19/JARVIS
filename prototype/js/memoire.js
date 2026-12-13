/* =====================================================================
   JARVIS · Le mode Mémoire (exploration de tes notes)
   ---------------------------------------------------------------------
   En haut : titre, compteurs, « + Nourrir la mémoire », recherche,
   choix de la vue (Sphère ou Réseau), zoom, Retour.
   À gauche : l'état des branches. À droite : la fiche de la note choisie.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var vueActive = 'sphere';   // 'sphere' ou 'reseau'
  var choisi = null;          // id de la note choisie
  var ouverte = false, idTrait = 0, minuterieRecherche = 0;
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function vueCourante() { return vueActive === 'reseau' && J.reseauVue ? J.reseauVue : J.sphereVue; }

  /* --- Barre du haut --- */
  function rendreHaut() {
    var d = api.d, liens = api.liens();
    var haut = $('mem-haut'); haut.innerHTML = '';
    var titre = h('h1', { class: 'mem-titre' }, 'Mémoire', d.prenom ? h('span', { text: ' · ' + d.prenom }) : null);
    var sous = h('div', { class: 'mem-sous', text: api.pluriel(d.branches.length, 'branche', 'branches') + ' · ' + api.pluriel(d.notes.length, 'note', 'notes') + ' · ' + api.pluriel(liens.length, 'lien', 'liens') });
    var nourrir = h('button', { class: 'btn', type: 'button', text: '+ Nourrir la mémoire', onclick: function () { J.noteAEditer = null; api.ouvrir('memoire'); } });
    haut.appendChild(h('div', { class: 'mem-g' }, h('div', {}, titre, sous), nourrir));

    var champ = h('input', { type: 'search', placeholder: 'Chercher dans tes notes', 'aria-label': 'Chercher dans tes notes', id: 'mem-champ' });
    var resultat = h('div', { class: 'mem-resultat', id: 'mem-resultat', 'aria-live': 'polite' });
    champ.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); chercher(champ.value); } });
    champ.addEventListener('input', function () {
      clearTimeout(minuterieRecherche);
      minuterieRecherche = setTimeout(function () { if (champ.value.trim().length >= 2) chercher(champ.value); else resultat.textContent = ''; }, 450);
    });
    var bSphere = h('button', { type: 'button', text: 'Sphère', class: vueActive === 'sphere' ? 'actif' : '', 'aria-pressed': String(vueActive === 'sphere'), onclick: function () { changerVue('sphere'); } });
    var bReseau = h('button', { type: 'button', text: 'Réseau', class: vueActive === 'reseau' ? 'actif' : '', 'aria-pressed': String(vueActive === 'reseau'), onclick: function () { changerVue('reseau'); } });
    haut.appendChild(h('div', { class: 'mem-d' },
      h('div', { class: 'mem-recherche' }, champ, resultat),
      h('div', { class: 'segment', role: 'group', 'aria-label': 'Vue' }, bSphere, bReseau),
      h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Dézoomer', text: '−', onclick: function () { vueCourante().zoom(1 / 1.25); } }),
      h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Zoomer', text: '+', onclick: function () { vueCourante().zoom(1.25); } }),
      h('button', { class: 'btn discret', type: 'button', text: 'Retour', onclick: J.retour })));
  }

  /* --- État des branches (colonne gauche) --- */
  function rendreBranches() {
    var d = api.d, g = $('mem-gauche'); g.innerHTML = '';
    var maintenant = Date.now();
    var liste = h('div', {});
    if (!d.branches.length) liste.appendChild(h('p', { class: 'texte-aide', text: 'Aucune branche pour le moment.' }));
    d.branches.slice().sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); }).forEach(function (b) {
      var ns = d.notes.filter(function (n) { return n.branche === b.id; });
      var recente = ns.some(function (n) { return maintenant - n.modifie < 86400000; });
      liste.appendChild(h('button', { class: 'branche-ligne', type: 'button', onclick: function () { centrerBranche(b.id); } },
        h('span', { class: 'bn', text: b.nom }), recente ? h('span', { class: 'pt-orange', title: 'Note récente' }) : null,
        h('span', { class: 'bc', text: api.pluriel(ns.length, 'note', 'notes') })));
    });
    g.appendChild(api.panneau('État des branches', api.pluriel(d.branches.length, 'branche', 'branches'), liste));
    g.appendChild(h('div', { class: 'legende-mem', 'aria-label': 'Légende' },
      h('span', {}, h('i', { class: 'lg-branche' }), 'Branche'),
      h('span', {}, h('i', { class: 'lg-note' }), 'Note'),
      h('span', {}, h('i', { class: 'lg-recente' }), 'Récente 24 h')));
  }

  /* --- Fiche de la note choisie (colonne droite) --- */
  function rendreFiche() {
    var d = api.d, dr = $('mem-droite'); dr.innerHTML = '';
    var n = choisi && d.notes.find(function (x) { return x.id === choisi; });
    if (!d.notes.length) {
      dr.appendChild(api.panneau('Fiche', null,
        h('p', { class: 'phrase', text: 'Mémoire vide. Nourris-la avec ta première note.' }),
        h('button', { class: 'btn plein', type: 'button', text: 'Écrire une note', onclick: function () { J.noteAEditer = null; api.ouvrir('memoire'); } })));
      return;
    }
    if (!n) { dr.appendChild(api.panneau('Fiche', null, h('p', { class: 'phrase', text: 'Clique sur un point lumineux.' }))); return; }
    var vois = api.voisins(n.id).map(function (id) { return d.notes.find(function (x) { return x.id === id; }); }).filter(Boolean);
    var date = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(new Date(n.modifie));
    var p = api.panneau('Fiche', api.nomBranche(n.branche),
      h('div', { class: 'fiche-titre', text: n.titre }),
      h('div', { class: 'fiche-meta', text: api.pluriel(vois.length, 'lien', 'liens') + ' · modifiée le ' + date }),
      vois.length ? h('div', { class: 'etiquette', style: 'margin-top:14px', text: 'Suivre un lien' }) : null,
      vois.length ? h('div', { class: 'fiche-liens' }, vois.map(function (v) { return h('button', { class: 'btn petit', type: 'button', text: api.couper(v.titre, 34), onclick: function () { choisir(v.id); } }); })) : h('div', { style: 'height:14px' }),
      h('button', { class: 'btn plein', type: 'button', text: 'Ouvrir la note', onclick: function () { J.noteAEditer = n.id; api.ouvrir('memoire'); } }));
    p.id = 'fiche-note';
    dr.appendChild(p);
  }

  /* --- Choisir une note : la vue l'amène devant, la fiche s'affiche --- */
  function choisir(id) {
    var d = api.d;
    var n = id && d.notes.find(function (x) { return x.id === id; });
    var b = id && !n && d.branches.find(function (x) { return x.id === id; });
    if (b) { centrerBranche(b.id); return; }
    choisi = n ? n.id : null;
    J.sphereVue.selectionner(choisi);
    if (J.reseauVue) J.reseauVue.selectionner(choisi);
    rendreFiche();
  }
  function centrerBranche(id) {
    var ids = [id].concat(api.d.notes.filter(function (n) { return n.branche === id; }).map(function (n) { return n.id; }));
    J.sphereVue.selectionner(id); J.sphereVue.allumer(ids, 6);
    if (J.reseauVue) { J.reseauVue.selectionner(id); J.reseauVue.allumer(ids, 6); }
    choisi = null; rendreFiche();
  }

  function chercher(mot) {
    var res = api.chercherNotes(mot), ids = res.map(function (n) { return n.id; });
    J.sphereVue.recherche(ids);
    if (J.reseauVue) J.reseauVue.recherche(ids);
    J.etat('recherche', 2200);
    var r = $('mem-resultat');
    if (r) r.textContent = ids.length ? api.pluriel(ids.length, 'note trouvée', 'notes trouvées') : 'Rien trouvé';
    return res;
  }

  function changerVue(nom) {
    vueActive = nom;
    $('sphere').hidden = nom !== 'sphere';
    $('reseau').hidden = nom !== 'reseau';
    if (J.reseauVue) J.reseauVue.actif(nom === 'reseau' && ouverte);
    if (nom === 'reseau' && J.reseauVue) { J.reseauVue.recadrer(); if (choisi) J.reseauVue.selectionner(choisi); }
    if (nom === 'sphere') { J.sphereVue.redimensionner(); if (choisi) J.sphereVue.selectionner(choisi); }
    rendreHaut();
  }

  /* --- Grand compteur lumineux à l'ouverture --- */
  function compteurGeant() {
    var n = api.d.notes.length, el = $('compteur-geant');
    if (!n || reduit) { el.style.opacity = 0; return; }
    var debut = performance.now(), duree = 900, fondu = 1500;
    el.style.transition = 'none'; el.style.opacity = 1;
    function pas(t) {
      if (!ouverte) { el.style.opacity = 0; return; }
      var k = Math.min(1, (t - debut) / duree);
      el.textContent = api.pluriel(Math.round(n * (1 - Math.pow(1 - k, 3))), 'note', 'notes');
      if (k < 1) requestAnimationFrame(pas);
      else setTimeout(function () { el.style.transition = 'opacity ' + fondu + 'ms ease'; el.style.opacity = 0; }, 350);
    }
    requestAnimationFrame(pas);
  }

  /* --- Viseur verrouillé sur le point choisi + étiquette reliée (titre) + trait vers la fiche (PC) --- */
  var viseurId = null;
  function cacherViseur() {
    var svg = $('lien-fiche'), et = $('viseur-titre');
    if (svg.innerHTML) svg.innerHTML = '';
    et.hidden = true; viseurId = null;
  }
  function boucleTrait() {
    idTrait = requestAnimationFrame(boucleTrait);
    var svg = $('lien-fiche'), fiche = $('fiche-note'), et = $('viseur-titre');
    var n = choisi && api.d.notes.find(function (x) { return x.id === choisi; });
    var pos = n ? vueCourante().positionEcran(choisi) : null;
    if (!pos || !pos.devant) { cacherViseur(); return; }
    if (viseurId !== choisi) {
      // Nouveau verrouillage : le viseur arrive et se resserre en 0,25 s
      svg.innerHTML = '<polyline id="trait-fiche" fill="none" stroke="#4CC9FF" stroke-opacity=".55" stroke-width="1"/>' +
        '<polyline id="trait-titre" fill="none" stroke="#4CC9FF" stroke-opacity=".7" stroke-width="1"/>' +
        '<g id="viseur-pos">' + api.viseur(0, 0, { texte: 'Visé' }) + '</g>';
      et.textContent = n.titre; et.hidden = false;
      viseurId = choisi;
    }
    svg.querySelector('#viseur-pos').setAttribute('transform', 'translate(' + pos.x.toFixed(1) + ' ' + pos.y.toFixed(1) + ')');
    // Étiquette du titre, reliée par un trait fin, toujours dans l'écran
    var w = et.offsetWidth, hh = et.offsetHeight;
    var ex = pos.x + 34, ey = pos.y - 44 - hh;
    if (ex + w > innerWidth - 8) ex = pos.x - 34 - w;
    ex = Math.max(8, Math.min(innerWidth - w - 8, ex)); ey = Math.max(8, Math.min(innerHeight - hh - 8, ey));
    et.style.transform = 'translate(' + ex.toFixed(0) + 'px,' + ey.toFixed(0) + 'px)';
    var gauche = ex > pos.x;
    var ax = gauche ? ex : ex + w, ay = ey + hh;
    svg.querySelector('#trait-titre').setAttribute('points', (pos.x + (gauche ? 15 : -15)).toFixed(1) + ',' + (pos.y - 15).toFixed(1) + ' ' + ax.toFixed(1) + ',' + ay.toFixed(1) + ' ' + (gauche ? ax + w : ax - w).toFixed(1) + ',' + ay.toFixed(1));
    // Trait vers la fiche (PC seulement)
    var tf = svg.querySelector('#trait-fiche');
    if (fiche && window.matchMedia('(min-width: 1100px)').matches) {
      var r = fiche.getBoundingClientRect();
      var x1 = r.left, y1 = r.top + 22, coude = x1 - 24;
      tf.setAttribute('points', x1 + ',' + y1 + ' ' + coude + ',' + y1 + ' ' + (pos.x + 40).toFixed(1) + ',' + pos.y.toFixed(1));
    } else tf.setAttribute('points', '');
  }

  J.vues.memoire = {
    ouvrir: function () {
      ouverte = true;
      J.sphereVue.mode('memoire');
      rendreHaut(); rendreBranches();
      choisi = null;
      var depart = J.choixAuDepart; J.choixAuDepart = null;
      changerVue(vueActive);
      if (depart) choisir(depart); else { J.sphereVue.selectionner(null); rendreFiche(); }
      compteurGeant();
      cancelAnimationFrame(idTrait); idTrait = requestAnimationFrame(boucleTrait);
    },
    rafraichir: function () { rendreHaut(); rendreBranches(); if (choisi && !api.d.notes.some(function (n) { return n.id === choisi; })) choisi = null; rendreFiche(); },
    fermer: function () {
      if (!ouverte) return;
      ouverte = false;
      cancelAnimationFrame(idTrait);
      cacherViseur();
      $('compteur-geant').style.opacity = 0;
      $('sphere').hidden = false; $('reseau').hidden = true;
      if (J.reseauVue) J.reseauVue.actif(false);
      J.sphereVue.selectionner(null);
      setTimeout(function () { J.sphereVue.redimensionner(); }, 0);
    },
    choisir: choisir,
    chercher: chercher
  };
})();
