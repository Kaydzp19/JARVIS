/* =====================================================================
   WIDGET « Radar des objectifs » : tes domaines « maxxing »
   ---------------------------------------------------------------------
   Un domaine (Sport → « Sportmaxxing ») contient :
     - des compétences, chacune avec un score de départ, un score actuel et une cible (0 à 100) ;
     - des projets (faits ou non).
   Le score d'un domaine = la moyenne des scores actuels de ses compétences.
   Il faut 3 domaines pour dessiner le radar, et 3 compétences par domaine.
   Données : api.d.objectifs = [{ id, nom, competences: [{ nom, depart, actuel, cible }], projets: [{ nom, fait }] }]
   ===================================================================== */
(function () {
  'use strict';

  var SUFFIXE = 'maxxing';
  function nomComplet(x) { return x.nom + SUFFIXE; }
  function moyenneDe(l, cle) { return l.length ? l.reduce(function (a, b) { return a + (+b[cle] || 0); }, 0) / l.length : 0; }
  /* Score actuel, de départ et cible d'un domaine (arrondis) */
  function scores(x) {
    var c = x.competences || [];
    return { actuel: Math.round(moyenneDe(c, 'actuel')), depart: Math.round(moyenneDe(c, 'depart')), cible: Math.round(moyenneDe(c, 'cible')) };
  }
  // Partagés avec « Mon dossier » (widgets/dossier.js)
  JARVIS.scoresObjectif = scores;
  JARVIS.nomObjectif = nomComplet;
  var SEMAINE = 7 * 86400000;
  function recent(x) { return !!x.modifie && Date.now() - x.modifie < SEMAINE; }
  /* V4 bis : jalons calculés (court : +5 points, moyen : mi-chemin, long : la cible) */
  function jalons(x) {
    var sc = scores(x);
    return [['Court terme', Math.min(sc.cible, sc.actuel + 5), '2 semaines'], ['Moyen terme', Math.round((sc.actuel + sc.cible) / 2), '2 mois'], ['Long terme', sc.cible, '6 mois']];
  }
  JARVIS.jalonsObjectif = jalons;
  function trouver(o, nom) { return o.find(function (x) { return x.nom.toLowerCase() === nom; }); }
  /* Ajustements cohérents (règles simples, jamais une question sur le physique) :
     récupération faible → alléger le sport pour libérer du temps de révision (jamais l'inverse). */
  function ajustements(api) {
    var d = api.d, o = d.objectifs, l = [], nuits = [];
    for (var i = 0; i < 3; i++) { var f = d.forme[api.auj(-i)]; if (f) nuits.push(f); }
    var faible = nuits.length === 3 && nuits.every(function (f) { return f.sommeil < 7 || f.energie <= 2; });
    var sport = trouver(o, 'sport'), etudes = trouver(o, 'study') || trouver(o, 'études') || trouver(o, 'etudes');
    if (faible && sport && etudes) l.push('Récupération faible trois nuits de suite : alléger l’entraînement de 20 minutes cette semaine pour libérer du temps de révision.');
    else if (faible && sport) l.push('Récupération faible trois nuits de suite : alléger l’entraînement cette semaine.');
    o.forEach(function (x) {
      var sc = scores(x), enCours = (x.projets || []).filter(function (p) { return !p.fait; }).length;
      if (x.competences.length >= 3 && sc.actuel < 35 && !enCours) l.push('Ajouter un petit projet à ' + nomComplet(x) + ' (score ' + sc.actuel + ').');
      if (x.modifie && Date.now() - x.modifie > 4 * SEMAINE) l.push('Mettre à jour les scores de ' + nomComplet(x) + ' (rien depuis un mois).');
    });
    return l;
  }
  JARVIS.ajustementsObjectifs = ajustements;
  function borne(v) { v = Math.round(+v || 0); return v < 0 ? 0 : v > 100 ? 100 : v; }

  JARVIS.widget({
    id: 'objectifs',
    titre: 'Radar des objectifs',
    aide: 'Tes domaines, du départ à la cible.',

    info: function (api) { return api.pluriel(api.d.objectifs.length, 'domaine', 'domaines'); },

    carte: function (api) {
      var o = api.d.objectifs;
      if (o.length < 3) return { vide: { texte: 'Encore ' + api.pluriel(3 - o.length, 'domaine', 'domaines') + ' pour le radar.', action: 'Créer' } };
      var items = o.map(function (x) { return { nom: nomComplet(x), pct: scores(x).actuel }; });
      var faible = items.slice().sort(function (a, b) { return a.pct - b.pct; })[0];
      return { valeur: Math.round(moyenneDe(items, 'pct')), unite: 'sur 100', ligne: 'À travailler : ' + faible.nom, visuel: api.mini('radar', { axes: o.map(function (x) { return x.nom; }), valeurs: o.map(function (x) { return scores(x).actuel; }), cible: o.map(function (x) { return scores(x).cible; }) }, { cle: 'carte-objectifs' }) };
    },

    page: function (el, api) {
      el.classList.add('v4bis'); // V4 bis : textes de 16 px, boutons de 46 px
      var h = api.h, d = api.d, o = d.objectifs, n = o.length;

      /* --- Scène : départ (pointillés), actuel (plein) et cible (contour) --- */
      var cx = 300, cy = 200, r = 150, s = '', etiquettes = [];
      function pt(i, k) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]; }
      function poly(cle) { return o.map(function (x, i) { return pt(i, Math.max(0.03, scores(x)[cle] / 100)).map(function (v) { return v.toFixed(1); }).join(','); }).join(' '); }
      if (n >= 3) {
        [0.25, 0.5, 0.75, 1].forEach(function (k) {
          s += '<polygon points="' + o.map(function (x, i) { return pt(i, k).join(','); }).join(' ') + '" fill="none" stroke="#4CC9FF" stroke-opacity="' + (k === 1 ? .32 : .12) + '"/>';
        });
        o.forEach(function (x, i) { var p = pt(i, 1); s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0].toFixed(1) + '" y2="' + p[1].toFixed(1) + '" stroke="#4CC9FF" stroke-opacity=".12"/>'; });
        s += '<polygon points="' + poly('cible') + '" fill="none" stroke="#3FE0D0" stroke-opacity=".7" stroke-width="1.2"/>';
        s += '<polygon points="' + poly('depart') + '" fill="none" stroke="#86A3BF" stroke-opacity=".6" stroke-dasharray="3 4"/>';
        s += '<polygon points="' + poly('actuel') + '" fill="#4CC9FF" fill-opacity=".16" stroke="#4CC9FF" stroke-width="1.6"/>';
        o.forEach(function (x, i) {
          var sc = scores(x), p = pt(i, Math.max(0.03, sc.actuel / 100));
          s += '<rect class="' + (recent(x) ? 'obj-recent' : 'obj-point') + '" x="' + (p[0] - 4).toFixed(1) + '" y="' + (p[1] - 4).toFixed(1) + '" width="8" height="8" fill="' + (recent(x) ? '#FF8A3D' : '#4CC9FF') + '"/>';
          etiquettes.push({ x: p[0], y: p[1], cote: p[0] < cx - 1 || (Math.abs(p[0] - cx) <= 1 && i % 2) ? 'g' : 'd', nom: nomComplet(x), valeur: sc.actuel + ' → ' + sc.cible, texte: true, attention: sc.actuel < 25 });
        });
      }
      var scene = api.scene(s, etiquettes, { vide: n >= 3 ? null : 'Encore ' + api.pluriel(3 - n, 'domaine', 'domaines') + ' pour le radar.' });

      /* --- Chiffres, jauges et analyse --- */
      var tri = o.slice().sort(function (a, b) { return scores(b).actuel - scores(a).actuel; });
      var chemin = o.length ? Math.round(moyenneDe(o.map(function (x) { var sc = scores(x); return { p: sc.cible > sc.depart ? (sc.actuel - sc.depart) / (sc.cible - sc.depart) * 100 : 100 }; }), 'p')) : 0;
      var chiffres = api.chiffres([
        ['Score moyen', n ? Math.round(moyenneDe(o.map(scores), 'actuel')) : '–', false, n ? '/100' : ''],
        ['Chemin fait', n ? chemin : '–', false, n ? '%' : ''],
        ['À travailler', n ? nomComplet(tri[tri.length - 1]) : '–', n > 0 && scores(tri[tri.length - 1]).actuel < 25]
      ]);
      var jauges = n ? api.jauges(o.map(function (x) { var sc = scores(x); return [nomComplet(x), sc.actuel, sc.actuel + ' / ' + sc.cible, sc.actuel < 25]; })) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun domaine pour le moment.' });
      var analyse;
      if (n < 3) analyse = api.analyse('Il faut 3 domaines pour comparer.', 'ok');
      else {
        var ecart = scores(tri[0]).actuel - scores(tri[tri.length - 1]).actuel;
        analyse = ecart >= 30 ? api.analyse('Écart de ' + ecart + ' points entre tes domaines.', 'attention') : api.analyse('Domaines plutôt équilibrés.', 'ok');
      }

      /* --- Ajouter un domaine --- */
      var fNom = h('input', { type: 'text', maxlength: '16', placeholder: 'Par exemple : Sport', id: 'objectif-nom' });
      var ajout = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var nom = fNom.value.trim().replace(/maxxing$/i, '');
        if (!nom) { fNom.focus(); return; }
        if (o.some(function (x) { return api.normal(x.nom) === api.normal(nom); })) { fNom.value = ''; return; }
        o.push({ id: api.uid(), nom: api.majuscule(nom), competences: [], projets: [] });
        api.journal('objectif', 'Domaine ajouté : ' + api.majuscule(nom) + SUFFIXE);
        api.rafraichir();
        var c = document.getElementById('objectif-nom'); if (c) c.focus();
      } }, api.champ('Nouveau domaine', fNom), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }));

      /* --- Un panneau par domaine : compétences (curseur du score actuel) et projets --- */
      var domaines = o.map(function (x) {
        var sc = scores(x), comp = x.competences, manque = Math.max(0, 3 - comp.length);
        var liste = h('ul', { class: 'liste' }, comp.map(function (c) {
          var val = h('span', { class: 'lh', text: c.depart + ' → ' + c.actuel + ' / ' + c.cible });
          var curseur = h('input', { type: 'range', min: '0', max: '100', step: '1', value: String(c.actuel), 'aria-label': 'Score actuel : ' + c.nom, style: 'flex:1 1 120px;accent-color:#4CC9FF;min-height:44px' });
          curseur.addEventListener('input', function () { val.textContent = c.depart + ' → ' + curseur.value + ' / ' + c.cible; });
 curseur.addEventListener('change', function () { c.actuel = borne(curseur.value); x.modifie = Date.now(); api.journal('objectif', 'Score mis à jour : ' + c.nom); api.rafraichir(); });
          return h('li', {}, h('span', { class: 'lt', style: 'flex:0 1 9em', text: c.nom }), curseur, val);
        }));
        var cNom = h('input', { type: 'text', maxlength: '24', placeholder: 'Compétence', 'aria-label': 'Nouvelle compétence pour ' + nomComplet(x) });
        var cDep = h('input', { type: 'number', min: '0', max: '100', value: '20', inputmode: 'numeric', 'aria-label': 'Score de départ' });
        var cCib = h('input', { type: 'number', min: '0', max: '100', value: '80', inputmode: 'numeric', 'aria-label': 'Score cible' });
        var ajoutComp = h('form', { class: 'formulaire', style: 'margin-top:10px', onsubmit: function (e) {
          e.preventDefault();
          var nom = cNom.value.trim(); if (!nom) { cNom.focus(); return; }
          var dep = borne(cDep.value);
          comp.push({ nom: api.majuscule(api.couper(nom, 24)), depart: dep, actuel: dep, cible: Math.max(dep, borne(cCib.value)) });
          api.journal('objectif', 'Compétence ajoutée dans ' + nomComplet(x)); api.rafraichir();
        } }, api.champ('Compétence', cNom), api.champ('Départ', cDep, 'court'), api.champ('Cible', cCib, 'court'), h('button', { class: 'btn', type: 'submit', text: 'Ajouter' }));
        var projets = h('ul', { class: 'liste' }, x.projets.map(function (p) {
          return h('li', {}, h('button', { class: 'btn petit' + (p.fait ? ' actif' : ''), type: 'button', 'aria-pressed': String(!!p.fait), text: p.fait ? 'Fait' : 'À faire', onclick: function () {
            p.fait = !p.fait; api.journal('objectif', p.fait ? 'Projet terminé' : 'Projet rouvert'); api.rafraichir();
          } }), h('span', { class: 'lt', text: p.nom }));
        }));
        var pNom = h('input', { type: 'text', maxlength: '40', placeholder: 'Projet', 'aria-label': 'Nouveau projet pour ' + nomComplet(x) });
        var ajoutProjet = h('form', { class: 'formulaire', style: 'margin-top:10px', onsubmit: function (e) {
          e.preventDefault();
          var nom = pNom.value.trim(); if (!nom) { pNom.focus(); return; }
          x.projets.push({ nom: api.majuscule(api.couper(nom, 40)), fait: false });
          api.journal('objectif', 'Projet ajouté dans ' + nomComplet(x)); api.rafraichir();
        } }, api.champ('Projet', pNom), h('button', { class: 'btn', type: 'submit', text: 'Ajouter' }));
        var panneau = api.replie(nomComplet(x),
          manque ? h('p', { class: 'message-attention', style: 'margin:0 0 10px', text: 'Encore ' + api.pluriel(manque, 'compétence', 'compétences') + ' à ajouter.' }) : null,
          liste, ajoutComp,
          h('p', { class: 'etiquette', style: 'margin:16px 0 6px', text: 'Projets' }), x.projets.length ? projets : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun projet.' }), ajoutProjet,
          h('div', { class: 'formulaire', style: 'margin-top:12px' }, api.boutonConfirme('Supprimer le domaine', 'Confirmer', function () {
            d.objectifs = d.objectifs.filter(function (y) { return y.id !== x.id; }); api.journal('objectif', 'Domaine supprimé'); api.rafraichir();
          })));
        panneau.querySelector('summary').appendChild(h('span', { class: 'p-info', text: sc.actuel + ' → ' + sc.cible }));
        return panneau;
      });

      /* --- V4 bis : jalons et ajustements --- */
      function panneauJalons() {
        if (!n) return null;
        var t = h('table', { class: 'obj-jalons', id: 'obj-jalons' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Domaine' }), h('th', { text: 'Court terme' }), h('th', { text: 'Moyen terme' }), h('th', { text: 'Long terme' }))),
          h('tbody', {}, o.map(function (x) {
            return h('tr', {}, h('td', { text: nomComplet(x) }), jalons(x).map(function (j) { return h('td', { text: j[1] + ' / 100 · ' + j[2] }); }));
          })));
        return api.panneau('Jalons', 'calculés', t);
      }
      function panneauAjustements() {
        if (n < 3) return null;
        var sortie = h('div', { id: 'obj-ajustements', 'aria-live': 'polite' });
        var bouton = h('button', { class: 'btn plein', type: 'button', id: 'obj-proposer', text: 'Proposer des ajustements', onclick: function () {
          var l = ajustements(api), deja = d.aValider.map(function (x) { return x.quoi; }), ajoutees = 0;
          l.forEach(function (q) { if (deja.indexOf(q) < 0) { d.aValider.unshift({ id: api.uid(), t: Date.now(), agent: 'Coach', quoi: q, irreversible: false }); ajoutees++; } });
          api.journal('objectif', ajoutees ? api.pluriel(ajoutees, 'ajustement proposé', 'ajustements proposés') + ' dans À valider' : 'Aucun nouvel ajustement');
          sortie.textContent = '';
          sortie.appendChild(l.length ? h('ul', { class: 'liste' }, l.map(function (q) { return h('li', {}, h('span', { class: 'lt', text: q })); })) : h('p', { class: 'texte-aide', text: 'Rien à ajuster : tes domaines sont cohérents.' }));
          sortie.appendChild(h('p', { class: 'texte-aide', text: ajoutees ? 'Envoyé dans « À valider ». Rien ne change sans ton accord.' : 'Déjà dans « À valider ».' }));
          JARVIS.sauver();
        } });
        return api.panneau('Ajustements', 'à valider', h('p', { class: 'texte-aide', text: 'Jarvis compare sommeil, sport et révisions. Il propose, tu décides.' }), bouton, sortie);
      }

      api.page(el, {
        scene: api.holo('Objectifs', h('div', {}, scene,
          h('p', { class: 'texte-aide', style: 'margin:10px 0 0', text: 'Pointillés : départ. Plein : actuel. Contour : cible. Point orange : mis à jour cette semaine.' })), { vue: 'Radar · ' + api.pluriel(n, 'domaine', 'domaines') }),
        cote: [api.panneau('Chiffres clés', null, chiffres), api.panneau('Score actuel', null, jauges), analyse],
        bas: [panneauJalons(), panneauAjustements(), api.panneau('Tes domaines', null, ajout)].concat(domaines)
      });
    }
  });
})();
