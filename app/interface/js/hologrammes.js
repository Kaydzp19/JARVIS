/* =====================================================================
   JARVIS · Les hologrammes à la demande
   ---------------------------------------------------------------------
   « hologramme : sujet »   ou   « montre … en hologramme »
   1. Ce que JARVIS mesure lui-même (système, carte graphique, équipe, tâches,
      notes) est rempli par le code, sans IA, et reste vivant.
   2. Sinon, l'IA du PC choisit un des 16 modèles et rend une liste simple
      d'éléments (coeur/src/hologramme.rs retire tout nombre inventé) ;
      ici, le code met cette liste au format du modèle.
   3. « Épingler » le garde sur l'accueil.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, Pont = window.Pont;
  function quand(t) { return api.jourCourt(api.jourDe(t)) + ' à ' + api.heure(t); }
  var actuel = null, zone = null, enCours = '', RELEVE = 'Relevé';

  /* ---------------- 1. Les sujets que le code connaît ---------------- */
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function go(o) { return api.nombre(o / 1073741824, 0) + ' Go'; }
  var DIRECTS = {
    systeme: { titre: 'Système', modele: 'anneau', mots: ['systeme', 'ressources', 'diagnostic', 'mon pc en direct'], lire: function () {
      return Pont.appeler('mesure').then(function (m) {
        var p = pct(m.memoire_utilisee, m.memoire_totale), x = m.disques[0], l = [['Processeur', m.processeur, Math.round(m.processeur) + ' %', m.processeur > 90], ['Mémoire', p, p + ' %', p > 90]];
        if (m.carte && m.carte.charge != null) l.push(['Carte graphique', m.carte.charge, Math.round(m.carte.charge) + ' %', m.carte.charge > 95]);
        if (x) { var q = pct(x.total - x.libre, x.total); l.push(['Disque ' + x.nom, q, q + ' %', q > 90]); }
        return { jauges: l };
      });
    } },
    'carte-graphique': { titre: 'Carte graphique', modele: 'assemblable', mots: ['carte graphique', 'gpu'], lire: function () {
      return Pont.appeler('mesure').then(function (m) {
        var c = m.carte || {}, v = {};
        if (c.temperature != null) v.corps = Math.round(c.temperature) + ' °C';
        if (c.watts != null) v.alimentation = Math.round(c.watts) + ' W';
        return { objets: ['carte-graphique'], valeurs: v };
      });
    } },
    ordinateur: { titre: 'Ordinateur', modele: 'assemblable', mots: ['ordinateur', 'mon pc', 'pc', 'machine'], lire: function () {
      return Pont.appeler('mesure').then(function (m) {
        var v = { processeur: Math.round(m.processeur) + ' %', barrettes: go(m.memoire_utilisee) }, x = m.disques[0];
        if (x) v.disque = pct(x.total - x.libre, x.total) + ' %';
        if (m.carte && m.carte.charge != null) v.graphique = Math.round(m.carte.charge) + ' %';
        return { objets: ['ordinateur', 'carte-graphique'], valeurs: v };
      });
    } },
    equipe: { titre: 'Équipe', modele: 'organigramme', mots: ['equipe', 'mon equipe', 'agents', 'mes agents', 'entreprise'], lire: function () {
      return Pont.appeler('entreprise').then(function (e) {
        var g = [];
        e.agents.forEach(function (a) { var s = g.find(function (x) { return x.nom === a.service; }); if (!s) g.push(s = { nom: a.service, ouvert: true, enfants: [] }); s.enfants.push({ nom: a.nom, role: e.actifs[a.nom] ? 'Au travail : ' + e.actifs[a.nom].quoi : a.role }); });
        return { racine: 'Orchestrateur', groupes: g };
      });
    } },
    taches: { titre: 'Ma journée', modele: 'frise', mots: ['taches', 'mes taches', 'ma journee', 'journee'], lire: function () {
      var l = api.d.taches.filter(function (t) { return t.jour === api.auj(); }).sort(function (a, b) { return (a.heure || '99') < (b.heure || '99') ? -1 : 1; });
      if (!l.length) return Promise.reject('Aucune tâche aujourd’hui.');
      var k = l.findIndex(function (t) { return !t.faite; });
      return Promise.resolve({ maintenant: k < 0 ? l.length - 1 : k, etapes: l.map(function (t, i) { return { nom: t.titre, quand: t.heure || '', etat: t.faite ? 'fait' : i === k ? 'encours' : 'afaire' }; }) });
    } },
    notes: { titre: 'Mes notes', modele: 'galaxie', mots: ['notes', 'mes notes', 'cerveau', 'mon cerveau'], lire: function () {
      var n = {};
      api.d.notes.forEach(function (x) { var b = x.branche || 'Libre'; n[b] = (n[b] || 0) + 1; });
      var l = Object.keys(n).sort(function (a, b) { return n[b] - n[a]; }).slice(0, 12);
      if (!l.length) return Promise.reject('Aucune note pour le moment.');
      return Promise.resolve({ centre: 'Mémoire', corps: l.map(function (b, i) { return { nom: b, valeur: n[b], orbite: i % 3 }; }) });
    } }
  };

  /* ---------------- 2. La liste de l'IA → le format du modèle ----------------
     Renvoie null si la liste ne suffit pas pour ce modèle : on prend alors le suivant. */
  function mettreEnForme(modele, x) {
    var e = x.elements, u = x.unite && x.unite !== '%' ? ' ' + x.unite : x.unite || '';
    var nb = e.filter(function (y) { return y.valeur != null; }), sur100 = nb.length && nb.every(function (y) { return y.valeur >= 0 && y.valeur <= 100; });
    var titre = x.titre;
    function dit(y) { return api.nombre(y.valeur, 2) + u; }
    function groupes(l, defaut) { var g = []; l.forEach(function (y) { var n = y.groupe || defaut, s = g.find(function (z) { return z.nom === n; }); if (!s) g.push(s = { nom: n, l: [] }); s.l.push(y); }); return g; }
    function heure(q) { var m = /(\d{1,2})\s*(?:h|:)/.exec(q); return m ? +m[1] : null; }
    switch (modele) {
      case 'anneau': return nb.length > 1 && sur100 && u === '%' ? { jauges: nb.slice(0, 4).map(function (y) { return [y.nom, y.valeur, dit(y)]; }) } : null;
      case 'cadran': if (!nb.length || nb.some(function (y) { return y.valeur < 0; })) return null;
        var v = nb.map(function (y) { return y.valeur; }), max = sur100 && u === '%' ? 100 : rond(Math.max.apply(null, v)); return { nom: nb.length > 1 ? titre : nb[0].nom, unite: x.unite, max: max, seuil: max, valeurs: v, etiquettes: nb.map(function (y) { return y.quand || (nb.length > 1 ? y.nom : ''); }) };
      case 'filament': var s = groupes(nb, titre).slice(0, 3), n = s.length ? s[0].l.length : 0;
        return n > 1 && s.every(function (g) { return g.l.length === n; }) ? { series: s.map(function (g) { return { nom: g.nom, unite: x.unite, valeurs: g.l.map(function (y) { return y.valeur; }) }; }), etiquettes: s[0].l.map(function (y) { return y.quand || y.nom; }) } : null;
      case 'barres': if (nb.length < 2 || nb.some(function (y) { return y.valeur < 0; })) return null;
        var per = [], cat = []; nb.forEach(function (y) { if (y.quand && per.indexOf(y.quand) < 0) per.push(y.quand); if (cat.indexOf(y.nom) < 0) cat.push(y.nom); });
        // Une période n'est montrée que si chaque nom y a son nombre : un trou n'est pas un zéro
        var plein = per.length > 1 && cat.every(function (c) { return per.every(function (p) { return nb.some(function (y) { return y.nom === c && y.quand === p; }); }); });
        if (!plein && cat.length < nb.length) return null;
        if (!plein) return { unite: x.unite, categories: [titre], periodes: nb.map(function (y) { return y.nom; }), valeurs: [nb.map(function (y) { return y.valeur; })] };
        return { unite: x.unite, categories: cat, periodes: per, valeurs: cat.map(function (c) { return per.map(function (p) { return nb.find(function (y) { return y.nom === c && y.quand === p; }).valeur; }); }) };
      case 'radar': return nb.length > 2 && sur100 ? { axes: nb.slice(0, 8).map(function (y) { return y.nom; }), valeurs: nb.slice(0, 8).map(function (y) { return y.valeur; }), cible: [] } : null;
      case 'organigramme': return { racine: titre, groupes: groupes(e, 'Ensemble').map(function (g) { return { nom: g.nom, ouvert: true, enfants: g.l.map(function (y) { return { nom: y.nom, role: y.detail || (y.valeur != null ? dit(y) : '') }; }) }; }) };
      case 'ville': return { graine: 11, lieux: e.slice(0, 8).map(function (y, i) { var a = i * 2.4, r = 14 + 26 * Math.sqrt((i + 1) / 8); return { nom: y.nom, texte: y.detail || y.quand, x: 50 + Math.cos(a) * r, y: 50 + Math.sin(a) * r }; }) };
      case 'galaxie': var ob = groupes(e, ''); return { centre: titre, unite: x.unite, corps: e.map(function (y, i) { return { nom: y.nom, valeur: y.valeur, texte: y.detail, orbite: ob.length > 1 ? ob.findIndex(function (g) { return g.l.indexOf(y) >= 0; }) % 4 : i % 3 }; }) };
      case 'silhouette': var z = e.map(function (y) { return { nom: y.nom, texte: y.detail || (y.valeur != null ? dit(y) : '') }; }); return z.some(function (y) { return /front|yeux|bouche|machoire|oreille|epaule/.test(api.normal(y.nom)); }) ? { zones: z } : null;
      case 'chaleur': var j = nb.map(function (y) { return { jour: jour(y.quand || y.nom), y: y }; }).filter(function (y) { return y.jour; }).sort(function (a, b) { return a.jour < b.jour ? -1 : 1; }), mx = Math.max.apply(null, j.map(function (y) { return y.y.valeur; }));
        return j.length > 1 && mx > 0 ? { unite: x.unite, jours: j.map(function (y) { return { jour: y.jour, valeur: Math.max(0, y.y.valeur / mx), texte: dit(y.y) }; }) } : null;
      case 'frise': return e.length > 1 ? { etapes: e.slice(0, 10).map(function (y) { return { nom: y.nom, quand: y.quand, etat: '', texte: y.detail }; }) } : null;
      case 'flux': var b = groupes(e, titre).slice(0, 6); return b.length > 1 ? { source: titre, dossiers: b.map(function (g) { return { nom: g.nom, n: g.l.length }; }) } : nb.length > 1 && nb.every(function (y) { return y.valeur >= 0 && y.valeur % 1 === 0; }) ? { source: titre, dossiers: nb.slice(0, 6).map(function (y) { return { nom: y.nom, n: y.valeur }; }) } : null;
      case 'nuit': var hs = nb.filter(function (y) { return heure(y.quand || y.nom) != null; }), m2 = Math.max.apply(null, hs.map(function (y) { return y.valeur; }));
        return hs.length > 2 && m2 > 0 ? { heures: hs.map(function (y) { return y.quand || y.nom; }), charge: hs.map(function (y) { return Math.max(0, y.valeur / m2); }), phases: [] } : null;
      case 'repartition': if (u !== '%' || !sur100) return null; var r = groupes(nb, titre).slice(0, 4);
        return r.every(function (g) { return g.l.reduce(function (t, y) { return t + y.valeur; }, 0) <= 100.5; }) ? { groupes: r.map(function (g) { return { nom: g.nom, parts: g.l.map(function (y) { return { nom: y.nom, pct: y.valeur }; }) }; }) } : null;
      default: var gr = groupes(e, titre).slice(0, 6); return { grappes: gr.map(function (g) { return { nom: g.nom, noeuds: g.l.map(function (y) { return { nom: y.nom, valeur: y.valeur == null ? 1 : y.valeur, texte: y.detail || (y.valeur != null ? dit(y) : '') }; }) }; }), liens: gr.slice(1).map(function (g, i) { return [0, i + 1]; }) };
    }
  }
  function rond(m) { if (!(m > 0)) return 1; var p = Math.pow(10, Math.floor(Math.log(m) / Math.LN10)); return [1, 2, 5, 10].map(function (k) { return k * p; }).find(function (k) { return k >= m; }); }
  function jour(t) {
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(t); if (m) return m[0];
    m = /\b(\d{1,2})[\/.](\d{1,2})(?:[\/.](\d{4}))?\b/.exec(t);
    return m && +m[2] >= 1 && +m[2] <= 12 && +m[1] <= 31 ? (m[3] || new Date().getFullYear()) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
  }
  function choisirModele(x) {
    var l = [x.modele, 'barres', 'grappes'], d;
    for (var i = 0; i < l.length; i++) { d = mettreEnForme(l[i], x); if (d) return { modele: l[i], donnees: d }; }
  }

  /* ---------------- 3. Demander ---------------- */
  /* Renvoie une promesse : la réponse courte de JARVIS */
  J.hologramme = function (texte) {
    if (!J.brique('hologrammes')) return Promise.resolve('Les hologrammes sont éteints. Allume-les dans Atelier, Catalogue.');
    var n = api.normal(texte).replace(/^(le |la |les |l['’]|du |de |des |mon |ma |mes )+/, '').replace(/[ .!?]+$/, ''), cle = Object.keys(DIRECTS).find(function (k) { return DIRECTS[k].mots.some(function (m) { return m.replace(/^(mon |ma |mes )/, '') === n; }); });
    if (cle) return direct(cle).then(function (x) { montrer(x); return 'Hologramme : ' + x.titre + '. Modèle : ' + J.titreModele(x.modele) + '.'; });
    var ca = /^(ca|cela|ceci|la reponse|cette reponse)$/.test(n), c = api.d.conversation, avant = '';
    if (ca) { for (var i = c.length - 1; i >= 0; i--) if (c[i].qui === 'jarvis' && !c[i].commande && !c[i].panne && c[i].texte) { avant = c[i].texte; break; } if (!avant) return Promise.resolve('Je n’ai pas encore répondu à une question.'); }
    enCours = texte; if (zone) dessiner();
    return Pont.appeler('hologramme', { sujet: ca ? 'Montre ta réponse d’avant.' : texte, avant: avant }).then(function (x) {
      var m = choisirModele(x);
      enCours = '';
      montrer({ id: api.uid(), sujet: texte, titre: x.titre, modele: m.modele, donnees: m.donnees, notes: x.notes, appuye: x.appuye, convient: x.convient && m.modele === x.modele, retires: x.retires, t: Date.now(), ms: x.ms });
      return 'Hologramme : ' + x.titre + '. Modèle : ' + J.titreModele(m.modele) + ', en ' + api.nombre(x.ms / 1000, 1) + ' s.' + (x.appuye ? '' : ' Rien dans tes notes : ces noms viennent de ce que sait l’IA, à vérifier.');
    }, function (e) { enCours = ''; if (zone) dessiner(); throw e; });
  };
  function direct(cle) { var s = DIRECTS[cle]; return s.lire().then(function (d) { return { id: cle, vivant: cle, titre: s.titre, modele: s.modele, donnees: d, t: Date.now() }; }); }
  function montrer(x) { actuel = x; if (J.vue() === 'hologramme' && zone) dessiner(); else J.naviguer('#hologramme'); }

  /* ---------------- 4. La page, et les hologrammes épinglés ---------------- */
  function epingles() { return api.d.holos || (api.d.holos = []); }
  function scene(x) {
    var cadre = h('div', { class: 'galerie-cadre' }), s = api.holo(x.titre, cadre, { vue: 'Modèle : ' + J.titreModele(x.modele) });
    setTimeout(function () { J.sceneModele(cadre, x.modele, x.donnees, { titre: x.titre, hauteur: Math.max(320, Math.min(620, window.innerHeight - 430)) }); }, 0);
    return s;
  }
  function details(x) {
    return [
      x.vivant ? h('p', { class: 'texte-aide', text: 'Vraies mesures, lues à l’instant.' }) : h('p', { class: 'texte-aide', text: RELEVE + ' du ' + quand(x.t) + '.' }),
      x.vivant ? null : x.notes && x.notes.length ? h('div', {}, h('div', { class: 'etiquette', text: 'D’après tes notes' }), h('ul', { class: 'liste' }, x.notes.map(function (n) { return h('li', {}, h('span', { class: 'lt', text: n })); }))) : h('p', { class: x.appuye ? 'texte-aide' : 'message-attention', text: x.appuye ? 'D’après ce que tu as écrit.' : 'Rien dans tes notes : ces noms viennent de ce que sait l’IA. À vérifier.' }),
      x.retires ? h('p', { class: 'message-attention', text: api.pluriel(x.retires, 'nombre retiré', 'nombres retirés') + ' : écrit nulle part, donc peut-être inventé.' }) : null,
      x.modele === 'ville' ? h('p', { class: 'texte-aide', text: 'La ville est un décor : la place des lieux n’est pas réelle.' }) : null
    ];
  }
  function dessiner() {
    zone.textContent = '';
    var x = actuel, champ = h('input', { type: 'text', id: 'holo-champ', placeholder: 'Les étapes de mon projet, la carte graphique…', 'aria-label': 'Sujet de l’hologramme' });
    function demander() { var t = champ.value.trim(); if (t && !enCours) J.hologramme(t).then(function (r) { J.dire(r, 6000); }, function (e) { J.dire(String(e), 9000); }); }
    champ.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); demander(); } });
    champ.value = enCours;
    var tenu = x && epingles().some(function (y) { return y.id === x.id; });
    api.page(zone, {
      scene: x && !enCours ? scene(x) : api.panneau('Hologramme', null, h('p', { class: 'phrase', text: enCours ? 'L’IA de ton PC choisit un modèle et le remplit…' : 'Dis ce que tu veux voir. Tes notes et tes mesures le remplissent.' })),
      cote: [
        api.panneau('Montrer', null, h('div', { class: 'formulaire' }, api.champ('Sujet', champ, 'large')), h('div', { class: 'choix', style: 'margin-top:10px' }, h('button', { class: 'btn plein', type: 'button', id: 'holo-voir', disabled: !!enCours, text: 'Projeter', onclick: demander })),
          h('div', { class: 'choix' }, Object.keys(DIRECTS).map(function (k) { return h('button', { class: 'btn petit discret', type: 'button', 'data-direct': k, text: DIRECTS[k].titre, onclick: function () { direct(k).then(montrer, J.dire); } }); }))),
        x && !enCours ? api.panneau('Ce que tu vois', null, details(x), h('div', { class: 'choix' },
          h('button', { class: 'btn petit' + (tenu ? ' discret' : ' plein'), type: 'button', id: 'holo-epingler', text: tenu ? 'Retirer de l’accueil' : 'Épingler', onclick: function () {
            if (tenu) { api.retirerWidget('holo-' + x.id); api.d.holos = epingles().filter(function (y) { return y.id !== x.id; }); }
            else { epingles().push(x.vivant ? { id: x.id, vivant: x.vivant, titre: x.titre, modele: x.modele } : x); api.ajouterWidget('holo-' + x.id); }
            J.sauver(); J.dire(tenu ? 'Retiré.' : 'Épinglé à l’accueil.');
            tenu = !tenu; this.textContent = tenu ? 'Retirer de l’accueil' : 'Épingler'; this.className = 'btn petit' + (tenu ? ' discret' : ' plein');
          } }),
          x.convient === false ? h('button', { class: 'btn petit', type: 'button', text: 'Fabriquer un modèle exprès', onclick: function () {
            Pont.appeler('developpeur_geste', { geste: { quoi: 'demander', texte: 'Un visuel fait exprès pour montrer : ' + x.sujet, endroit: 'Widget' } }).then(function () { J.dire('Le Développeur s’en occupe.'); J.naviguer('#w-developpeur'); }, function (e) { J.dire(String(e), 9000); });
          } }) : null), x.convient === false ? h('p', { class: 'texte-aide', text: 'Aucun modèle n’est fait pour ça : voici le plus proche.' }) : null) : null
      ].filter(Boolean)
    });
  }
  J.vues.hologramme = { titre: 'Hologramme', fixe: true, rendre: function (el) { zone = el; api.surQuitter(function () { zone = null; }); dessiner(); } };

  /* Un hologramme épinglé est un widget : sa carte montre le petit dessin, sa page la grande scène */
  var lus = {};
  J.holosEnWidgets = function () {
    return epingles().map(function (x) {
      function donnees() { return x.vivant ? lus[x.vivant] && lus[x.vivant].donnees : x.donnees; }
      return {
        id: 'holo-' + x.id, titre: x.titre, aide: 'Hologramme épinglé.', fixe: true, brique: ['hologrammes'],
        marque: function () { return JSON.stringify(donnees()) || ''; },
        dessin: function () { var d = donnees(); return d ? h('span', { class: 'w-holo' }, api.mini(x.modele, d, { largeur: 150, hauteur: 84 })) : null; },
        carte: function () {
          var d = donnees();
          if (x.vivant && (!lus[x.vivant] || Date.now() - lus[x.vivant].t > 5000)) direct(x.vivant).then(function (y) { lus[x.vivant] = y; if (JSON.stringify(y.donnees) !== JSON.stringify(d)) J.redessinerDoux(); }, function () {});
          if (!d) return { vide: { texte: 'Lecture en cours.' } };
          return { valeur: J.titreModele(x.modele), texte: true, ligne: x.vivant ? 'En direct' : RELEVE + ' du ' + quand(x.t) };
        },
        page: function (el) {
          (x.vivant ? direct(x.vivant) : Promise.resolve(x)).then(function (y) {
            api.page(el, { scene: scene(y), cote: [api.panneau('Ce que tu vois', null, details(y), h('button', { class: 'btn petit discret', type: 'button', text: 'Retirer', onclick: function () { api.retirerWidget('holo-' + x.id); api.d.holos = epingles().filter(function (z) { return z.id !== x.id; }); J.sauver(); J.naviguer('#accueil'); } }))] });
          }, function (e) { el.appendChild(h('p', { class: 'phrase', text: String(e) })); });
        }
      };
    });
  };
  J.essaiHologramme = { mettreEnForme: mettreEnForme, choisir: choisirModele };
})();
