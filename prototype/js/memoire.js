/* =====================================================================
   JARVIS · Le mode Mémoire (exploration de tes notes)
   ---------------------------------------------------------------------
   En haut : titre, compteurs, « + Nourrir la mémoire », recherche,
   choix de la vue (Sphère, Réseau, Galaxie, Silhouette), zoom, Retour.
   À gauche : l'état des branches (actif / en attente) et, en vue Silhouette,
   la région du corps de chaque branche. À droite : la fiche de la note choisie.
   Les 4 vues montrent toujours les mêmes branches et les mêmes notes.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var VUES = [['sphere', 'Sphère'], ['reseau', 'Réseau'], ['galaxie', 'Galaxie'], ['silhouette', 'Silhouette']];
  var SEPT_JOURS = 7 * 86400000;
  /* V4 bis (scénario H) : vue « Régions », désactivée par défaut. Une table de teintes par branche, aucun nouveau dessin.
     [id, nom, rôle, module, teinte, branches] : une métaphore de démonstration, pas de l'anatomie. */
  var REGIONS = [
    ['prefrontal', 'Préfrontal', 'Décide et garde la mémoire de travail.', 'Orchestrateur', '226,242,255', ['Projets']],
    ['hippocampe', 'Hippocampe', 'Fait entrer les nouvelles notes.', 'Ingestion', '63,214,198', ['Idées', 'Jardin']],
    ['neocortex', 'Néocortex', 'Garde les notes.', 'Mémoire', '76,201,255', ['Lecture', 'Études']],
    ['amygdale', 'Amygdale', 'Donne un score d’importance.', 'Évaluateur', '255,216,74', ['Réflexion']],
    ['thalamus', 'Thalamus', 'Filtre ce qui entre.', 'Filtre d’entrée', '150,220,255', ['X']],
    ['ganglions', 'Ganglions', 'Choisit le modèle.', 'Routeur de modèles', '31,120,200', ['Argent', 'Business']],
    ['cervelet', 'Cervelet', 'Propose des routines.', 'Routines (« Quand X, alors Y »)', '100,180,230', ['Sport', 'Santé']]
  ];
  var regionChoisie = null;
  function regionDe(nomBranche) { return REGIONS.find(function (r) { return r[5].indexOf(nomBranche) >= 0; }) || REGIONS[2]; }
  function teinteRegion(id, nom) { return regionDe(nom)[4]; }
  function vuesVisibles() { return api.d.vueRegions ? VUES.concat([['regions', 'Régions']]) : VUES; }
  var vueActive = 'sphere';   // une des 4 vues
  var choisi = null;          // id de la note choisie
  var ouverte = false, minuterieRecherche = 0;
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function vueDe(nom) { return { sphere: J.sphereVue, regions: J.sphereVue, reseau: J.reseauVue, galaxie: J.galaxieVue, silhouette: J.silhouetteVue }[nom] || null; }
  function vueCourante() { return vueDe(vueActive) || J.sphereVue; }
  /* Applique une action à toutes les vues (pour qu'elles restent d'accord) */
  function toutes(fn) { VUES.forEach(function (v) { var x = vueDe(v[0]); if (x) fn(x); }); }

  /* --- Barre du haut --- */
  function rendreHaut() {
    var haut = $('mem-haut'); haut.innerHTML = '';
    haut.appendChild(h('div', { class: 'mem-g' }, h('h1', { class: 'mem-titre', text: 'Mémoire' }), h('button', { class: 'btn', type: 'button', text: 'Revenir aux notes', onclick: function () { J.naviguer('#a-memoire/notes'); } })));

    var champ = h('input', { type: 'search', placeholder: 'Chercher dans tes notes', 'aria-label': 'Chercher dans tes notes', id: 'mem-champ' });
    var resultat = h('div', { class: 'mem-resultat', id: 'mem-resultat', 'aria-live': 'polite' });
    champ.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); chercher(champ.value); } });
    champ.addEventListener('input', function () {
      clearTimeout(minuterieRecherche);
      minuterieRecherche = setTimeout(function () { if (champ.value.trim().length >= 2) chercher(champ.value); else resultat.textContent = ''; }, 450);
    });
    // Sélecteur des 4 vues : la vue active porte une pastille
    var boutonsVues = vuesVisibles().map(function (v) {
      var on = vueActive === v[0];
      return h('button', { type: 'button', class: on ? 'actif' : '', 'aria-pressed': String(on), 'data-vue': v[0], onclick: function () { changerVue(v[0]); } }, on ? h('i', { class: 'pastille-vue', 'aria-hidden': 'true' }) : null, v[1]);
    });
    haut.appendChild(h('div', { class: 'mem-d' },
      h('div', { class: 'mem-recherche' }, champ, resultat),
      h('div', { class: 'segment', role: 'group', 'aria-label': 'Vue de la mémoire', id: 'mem-vues' }, boutonsVues),
      h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Dézoomer', text: '−', onclick: function () { vueCourante().zoom(1 / 1.25); } }),
      h('button', { class: 'btn petit', type: 'button', 'aria-label': 'Zoomer', text: '+', onclick: function () { vueCourante().zoom(1.25); } }),
      h('button', { class: 'btn discret', type: 'button', text: 'Fermer', onclick: J.retour })));
  }

  function notesDe(id) { return api.d.notes.filter(function (n) { return racineDe(n.branche) === id; }); }
  function racineDe(id) { for (var b, k = 0; k < 9 && (b = api.d.branches.find(function (x) { return x.id === id; })) && b.parent; k++) id = b.parent; return id; }

  /* --- État des branches (colonne gauche) ---
     ACTIF : au moins une note ces 7 derniers jours. EN ATTENTE (orange) : aucune.
     En vue Silhouette : on choisit la région du corps de chaque branche. */
  function rendreBranches() {
    var d = api.d, g = $('mem-gauche'); g.innerHTML = '';
    var maintenant = Date.now(), silhouette = vueActive === 'silhouette' && window.Silhouette;
    var liste = h('div', { id: 'etat-branches' });
    // Les dossiers de premier niveau ; les sous-dossiers comptent avec eux (comme sur la sphère)
    var racines = d.branches.filter(function (b) { return !b.parent; });
    if (!racines.length) liste.appendChild(h('p', { class: 'texte-aide', text: 'Aucun dossier pour le moment.' }));
    racines.slice().sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); }).forEach(function (b) {
      var ns = notesDe(b.id);
      var derniere = ns.reduce(function (m, n) { return Math.max(m, n.modifie || 0); }, 0);
      var recente = maintenant - derniere < 86400000, attente = !derniere || maintenant - derniere > SEPT_JOURS;
      liste.appendChild(h('button', { class: 'branche-ligne' + (attente ? ' attente' : ''), type: 'button', 'data-branche': b.id, onclick: function () { centrerBranche(b.id); } },
        h('span', { class: 'bn', text: b.nom }), recente ? h('span', { class: 'pt-orange', title: 'Note récente' }) : null,
        h('span', { class: 'bc', text: api.pluriel(ns.length, 'note', 'notes') + (attente ? ', en attente' : '') })));
      if (silhouette) {
        var choix = h('select', { 'aria-label': 'Région du corps : ' + b.nom, class: 'region-choix', 'data-branche': b.id },
          window.Silhouette.REGIONS.map(function (r) { return h('option', { value: r[0], text: r[1] }); }));
        choix.value = window.Silhouette.regionDe(b);
        choix.addEventListener('change', function () { b.region = choix.value; api.journal('mémoire', 'Région du corps changée : ' + b.nom); api.rafraichir(); });
        liste.appendChild(h('label', { class: 'region-ligne' }, h('span', { text: 'Région du corps' }), choix));
      }
    });
    var attente = racines.filter(function (b) { var der = notesDe(b.id).reduce(function (m, n) { return Math.max(m, n.modifie || 0); }, 0); return !der || maintenant - der > SEPT_JOURS; }).length;
    // Vue Régions : la légende cliquable prend la place de l'état des branches
    if (vueActive === 'regions') { g.appendChild(legendeRegions()); return; }
    g.appendChild(api.panneau('Dossiers', attente ? attente + ' en attente' : String(racines.length), liste));
    g.appendChild(h('div', { class: 'legende-mem', 'aria-label': 'Légende' },
      h('span', {}, h('i', { class: 'lg-branche' }), 'Dossier'),
      h('span', {}, h('i', { class: 'lg-note' }), 'Note'),
      h('span', {}, h('i', { class: 'lg-recente' }), 'Récente 24 h')));
  }

  /* Légende cliquable des régions : rôle, module, 2 chiffres */
  function legendeRegions() {
    var d = api.d, liste = h('div', { id: 'mem-regions' });
    REGIONS.forEach(function (r) {
      var bs = d.branches.filter(function (b) { return regionDe(b.nom) === r; }), n = d.notes.filter(function (x) { return bs.some(function (b) { return b.id === x.branche; }); }).length;
      liste.appendChild(h('button', { class: 'branche-ligne' + (regionChoisie === r[0] ? ' actif' : ''), type: 'button', 'data-region': r[0], 'aria-pressed': String(regionChoisie === r[0]),
        onclick: function () { regionChoisie = regionChoisie === r[0] ? null : r[0]; rendreBranches(); } },
        h('span', { class: 'bn' }, h('i', { class: 'pastille-region', style: 'background:rgb(' + r[4] + ')', 'aria-hidden': 'true' }), r[1]),
        h('span', { class: 'bc', text: api.pluriel(n, 'note', 'notes') })));
      if (regionChoisie === r[0]) liste.appendChild(h('div', { class: 'region-detail' }, h('p', { text: r[2] }), h('p', { class: 'texte-aide', text: 'Module : ' + r[3] }),
        api.chiffres([['Branches', bs.length], ['Notes', n]])));
    });
    return api.panneau('Régions du cerveau', 'démonstration', liste);
  }

  /* --- Fiche de la note choisie (colonne droite) --- */
  function rendreFiche() {
    var d = api.d, dr = $('mem-droite'); dr.innerHTML = '';
    var n = choisi && d.notes.find(function (x) { return x.id === choisi; });
    if (!d.notes.length) {
      dr.appendChild(api.panneau('Fiche', null,
        h('p', { class: 'phrase', text: 'Mémoire vide. Nourris-la avec ta première note.' }),
        h('button', { class: 'btn plein', type: 'button', text: 'Écrire une note', onclick: function () { J.naviguer('#a-memoire/notes'); } })));
      return;
    }
    if (!n) { dr.appendChild(api.panneau('Fiche', null, h('p', { class: 'phrase', text: 'Clique sur un point lumineux.' }))); return; }
    var vois = api.voisins(n.id).map(function (id) { return d.notes.find(function (x) { return x.id === id; }); }).filter(Boolean);
    var date = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(new Date(n.modifie));
    var p = api.panneau('Fiche', api.nomBranche(n.branche),
      h('div', { class: 'fiche-titre', text: n.titre }),
      h('div', { class: 'fiche-meta', text: api.pluriel(vois.length, 'lien', 'liens') + ', modifiée le ' + date }),
      vois.length ? h('div', { class: 'etiquette', style: 'margin-top:14px', text: 'Suivre un lien' }) : null,
      vois.length ? h('div', { class: 'fiche-liens' }, vois.map(function (v) { return h('button', { class: 'btn petit', type: 'button', text: api.couper(v.titre, 34), onclick: function () { choisir(v.id); } }); })) : h('div', { style: 'height:14px' }),
      h('button', { class: 'btn plein', type: 'button', text: 'Ouvrir la note', onclick: function () { J.ouvrirNote(n.id); } }));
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
    toutes(function (v) { v.selectionner(choisi); });
    rendreFiche();
  }
  function centrerBranche(id) {
    var ids = [id].concat(notesDe(id).map(function (n) { return n.id; }));
    toutes(function (v) { v.selectionner(id); v.allumer(ids, 6); });
    choisi = null; rendreFiche();
  }

  function chercher(mot) {
    var res = api.chercherNotes(mot), ids = res.map(function (n) { return n.id; });
    toutes(function (v) { v.recherche(ids); });
    J.etat('recherche', 2200);
    var r = $('mem-resultat');
    if (r) r.textContent = ids.length ? api.pluriel(ids.length, 'note trouvée', 'notes trouvées') : 'Rien trouvé';
    return res;
  }

  function changerVue(nom) {
    if (!vuesVisibles().some(function (v) { return v[0] === nom; })) nom = 'sphere';
    vueActive = nom;
    var cible = nom === 'regions' ? 'sphere' : nom; // la vue Régions est la sphère, teintée
    VUES.forEach(function (v) {
      var x = vueDe(v[0]); $(v[0]).hidden = v[0] !== cible;
      if (x && x.actif) x.actif(v[0] === cible && ouverte);
    });
    if (J.sphereVue.teintes) J.sphereVue.teintes(nom === 'regions' && ouverte ? teinteRegion : null);
    var v = vueCourante();
    if (cible !== 'sphere' && v.recadrer) v.recadrer();
    if (cible === 'sphere') J.sphereVue.redimensionner();
    if (choisi) v.selectionner(choisi);
    rendreHaut(); rendreBranches();
  }

  /* --- Compteurs dans la ligne d'état SOUS la sphère (jamais par-dessus) : ils montent à l'ouverture --- */
  function compteurEtat() {
    var el = $('mem-etat'), n = api.d.notes.length, l = api.liens().length;
    if (!n) { el.textContent = 'Aucune note pour le moment.'; return; }
    if (reduit) { el.textContent = J.texteMemoire(); return; }
    var debut = performance.now(), duree = 900;
    function pas(t) {
      if (!ouverte) return;
      var k = Math.min(1, (t - debut) / duree), e = 1 - Math.pow(1 - k, 3);
      el.textContent = k < 1 ? api.pluriel(Math.round(n * e), 'note', 'notes') + ' · ' + api.pluriel(Math.round(l * e), 'lien', 'liens') : J.texteMemoire();
      if (k < 1) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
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
      compteurEtat();
      // Les vues Réseau, Galaxie, Silhouette arrivent après le démarrage : on les attend si besoin
      if (J.chargerVuesMemoire && !J.reseauVue) J.chargerVuesMemoire().then(function () { if (ouverte) changerVue(vueActive); });
    },
    rafraichir: function () { rendreHaut(); rendreBranches(); if (choisi && !api.d.notes.some(function (n) { return n.id === choisi; })) choisi = null; rendreFiche(); $('mem-etat').textContent = J.texteEtatMemoire(); },
    fermer: function () {
      if (!ouverte) return;
      ouverte = false;
      $('sphere').hidden = false;
      ['reseau', 'galaxie', 'silhouette'].forEach(function (n) { $(n).hidden = true; var x = vueDe(n); if (x) x.actif(false); });
      if (J.sphereVue.teintes) J.sphereVue.teintes(null);
      toutes(function (x) { x.selectionner(null); });
      setTimeout(function () { J.sphereVue.redimensionner(); }, 0);
    },
    choisir: choisir,
    chercher: chercher,
    /* Choisir la vue depuis ailleurs (chat : « mémoire galaxie ») */
    vue: function (nom) { if (nom) vueActive = nom; if (ouverte) changerVue(vueActive); return vueActive; },
    regions: REGIONS,
    compte: function (nom) { var x = vueDe(nom || vueActive); return x && x.compte ? x.compte() : null; }
  };
})();
