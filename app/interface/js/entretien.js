/* =====================================================================
   JARVIS · L'agent d'entretien (V5) : la SEULE façon de créer et de modifier
   ---------------------------------------------------------------------
   Une phrase → une action sur les fiches (des données) → un aperçu → ton accord → « annule » revient.
   Ici, pas d'IA : du code reconnaît les phrases (fautes courantes comprises).
   Il ne touche JAMAIS aux verrous, aux permissions, aux interrupteurs réseau, au STOP, à la sphère, ni aux notes :
   il ne sait écrire que dans d.v5, d.projets, d.suivis, d.compteurs et d.style.
   Un projet gardé est aussi créé dans le moteur (`libres_ordre`), qui le tient étanche.
   J.atelierWidget : les mêmes fiches, faites avec des menus (widgets/coque-atelier-widgets.js).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var CLES = ['v5', 'projets', 'suivis', 'compteurs', 'style', 'taches', 'minuteurs'], MAX = 40; // seulement des données de l'interface
  var enCours = null;   // l'aperçu : { titre, avant: { clé: JSON }, montre: [ids] }
  /* Les changements gardés, le dernier à la fin : { t, titre, diffs } */
  function pile() { return Array.isArray(api.d.defaire) ? api.d.defaire : (api.d.defaire = []); }

  /* =================================================================
     1. APERÇU, ACCORD, ANNULER
     ================================================================= */
  function photo() { var p = {}; CLES.forEach(function (k) { p[k] = JSON.stringify(api.d[k]); }); return p; }
  /* Ce qui a changé, morceau par morceau : annuler ne touche pas à ce que tu as coché ou écrit depuis */
  function diff(avant) {
    var l = [];
    CLES.forEach(function (k) {
      var ap = JSON.stringify(api.d[k]); if (ap === avant[k]) return;
      var a = JSON.parse(avant[k]), z = api.d[k];
      if (k === 'style') { l.push({ k: k, v: a }); return; }
      if (k === 'v5') { ['accueil', 'corbeille', 'retires'].forEach(function (s) { if (JSON.stringify(a[s]) !== JSON.stringify(z[s])) l.push({ k: k, s: s, v: a[s] }); }); a = a.fiches; z = z.fiches; k = 'v5.fiches'; }
      if (Array.isArray(a)) {
        a.forEach(function (x, i) { var y = z.find(function (q) { return q.id === x.id; }); if (!y || JSON.stringify(y) !== JSON.stringify(x)) l.push({ k: k, id: x.id, i: i, v: x }); });
        z.forEach(function (y) { if (!a.some(function (x) { return x.id === y.id; })) l.push({ k: k, id: y.id, v: null }); });
      } else {
        Object.keys(Object.assign({}, a, z)).forEach(function (id) { if (JSON.stringify(a[id]) !== JSON.stringify(z[id])) l.push({ k: k, cle: id, v: a[id] === undefined ? null : a[id] }); });
      }
    });
    return l;
  }
  function remettre(l) {
    l.forEach(function (x) {
      var v = x.v == null ? null : JSON.parse(JSON.stringify(x.v)), t = x.k === 'v5.fiches' ? api.d.v5.fiches : api.d[x.k];
      if (x.s) t[x.s] = v; else if (x.k === 'style') api.d.style = v;
      else if (x.cle) { if (v == null) delete t[x.cle]; else t[x.cle] = v; }
      else { var i = t.findIndex(function (y) { return y.id === x.id; }); if (v == null) { if (i >= 0) t.splice(i, 1); } else if (i >= 0) t[i] = v; else t.splice(x.i, 0, v); }
    });
  }
  function empiler(titre, avant) { var l = diff(avant); if (!l.length) return null; var p = pile(); p.push({ t: Date.now(), titre: titre, diffs: l }); if (p.length > MAX) p.shift(); return l; }
  J.apercuEnCours = function () { return enCours && enCours.avant; };

  /* Montrer un changement sans l'enregistrer. action() modifie les données ; montre = les widgets à encadrer */
  function proposer(titre, action, o) {
    o = o || {};
    J.v5(); refuser(true);
    var avant = photo(); action();
    if (!diff(avant).length) return { texte: 'C’est déjà le cas.' };
    enCours = { titre: titre, avant: avant, montre: o.montre || [] };
    enCours.apres = o.apres || null; // ce qui se fait seulement une fois gardé
    enCours.app = o.app || null; // V5.5 : l'aperçu s'affiche dans la conversation (js/dialogue.js)
    J.appliquerStyle(); J.rafraichir();
    return { texte: (o.texte || titre + '.') + ' Je garde ?', apercu: true, actions: [{ texte: 'Garder', phrase: 'oui', plein: true }, { texte: 'Non', phrase: 'non' }] };
  }
  function garder() {
    if (!enCours) return null;
    var x = enCours; enCours = null; empiler(x.titre, x.avant);
    api.journal('entretien', x.titre); if (x.apres) x.apres(); suivreProjets(); J.rafraichir();
    return { texte: 'C’est gardé. « Annule » revient en arrière.', actions: [{ texte: 'Annuler', phrase: 'annule' }] };
  }
  function refuser(silence) {
    if (!enCours) return null;
    var a = enCours.avant; enCours = null;
    CLES.forEach(function (k) { api.d[k] = JSON.parse(a[k]); });
    J.appliquerStyle(); suivreProjets(); if (!silence) J.rafraichir();
    return { texte: 'Rien n’a changé.' };
  }
  /* Le dernier changement de l'écran, défait. `retour` : ce que la conversation dit */
  function annulerEcran() {
    var x = pile().pop(); if (!x) return { texte: 'Rien à annuler.' };
    J.v5(); var avant = api.d.projets.slice(); remettre(x.diffs); J.appliquerStyle(); api.journal('entretien', 'Annulé : ' + x.titre);
    avant.forEach(function (p) { if (p.moteur && !api.d.projets.some(function (q) { return q.id === p.id; }) && !jete(p.moteur)) oublierProjet(p, true); });
    J.rafraichir();
    return { texte: 'Annulé : ' + x.titre.charAt(0).toLowerCase() + x.titre.slice(1) + '.' };
  }
  /* « annule » : la chose la plus récente, qu'elle vienne de l'écran ou du moteur (note, fichier, réglage) */
  function annuler() {
    if (enCours) return refuser();
    return J.moteur.lire('annulables').catch(function () { return null; }).then(function () { var l = changements()[0]; return l ? defaire(l) : { texte: 'Rien à annuler.' }; });
  }
  function changements() {
    var m = (J.moteur.v.annulables || []).map(function (x) { return { t: x.t, titre: x.titre, numero: x.numero }; });
    return m.concat(pile().map(function (x) { return { t: x.t, titre: x.titre }; })).sort(function (a, b) { return b.t - a.t; });
  }
  function defaire(x) {
    if (x.numero == null) { var r = annulerEcran(); if (J.moduleVisible('changements')) J.dire(r.texte); return Promise.resolve(r); }
    return J.pont.appeler('annuler', { numero: x.numero }).then(function (r) { if (J.moduleVisible('changements')) J.dire(r.message || 'C’est annulé.'); J.moteur.lire('annulables'); if (J.majMemoire) J.majMemoire(); return { texte: r.message || 'C’est annulé.', panne: r.etat !== 'fait' }; }, function (e) { J.dire(String(e), 9000); return { texte: String(e), panne: true }; });
  }

  /* ---------------- Les projets du moteur ---------------- */
  function jete(moteur) { return J.v5().corbeille.some(function (x) { return x.projet && x.projet.moteur === moteur; }); }
  function suivreProjets() { if (J.suivreLibres) J.suivreLibres(); }
  function creerMoteur(id) {
    var p = api.d.projets.find(function (x) { return x.id === id; }); if (!p || p.moteur) return;
    J.pont.appeler('libres_ordre', { ordre: { quoi: 'creer', plan: { nom: p.nom, but: '', gabarits: [], agents: [] } } }).then(function (n) {
      if (!api.d.projets.some(function (x) { return x.id === id; })) { oublierProjet({ moteur: n, nom: p.nom }, true); return; } // annulé entre-temps
      p.moteur = n; rebaptiser(id, 'p-' + n); J.moteur.lire('libres'); J.rafraichir();
    }, function (e) {
      var v = J.v5(); api.d.projets = api.d.projets.filter(function (x) { return x.id !== id; }); delete v.fiches[id]; v.accueil = v.accueil.filter(function (x) { return x.id !== id; }); pile().pop();
      J.dire('« ' + p.nom + ' » n’a pas été créé. ' + e, 12000); J.rafraichir();
    });
  }
  /* Le moteur a donné son numéro au projet : la fiche prend le même nom partout (l'identifiant provisoire est unique) */
  function rebaptiser(ancien, neuf) {
    ['v5', 'projets', 'suivis', 'defaire'].forEach(function (k) { api.d[k] = JSON.parse(JSON.stringify(api.d[k]).split(ancien).join(neuf)); });
    if (location.hash.indexOf('#a-' + ancien) === 0) J.naviguer('#a-' + neuf);
  }
  function oublierProjet(p, vide) {
    J.pont.appeler('libres_ordre', { ordre: { quoi: 'oublier', id: p.moteur } }).then(function () {
      // Un projet tout juste créé n'a que sa note de départ : elle part avec lui
      var l = api.d.notes.filter(function (n) { return n.id.indexOf('Projets/' + p.nom + '/') === 0; });
      if (vide && l.length === 1 && /\/Contexte\.md$/.test(l[0].id)) return api.jeterNote(l[0].id);
    }).then(function () { return J.moteur.lire('libres'); }, function (e) { J.dire(String(e), 9000); });
  }

  /* =================================================================
     2. LIRE UNE PHRASE : mots corrigés, morceaux retrouvés tels qu'écrits
     ================================================================= */
  /* langue:non */
  var VOC = ('cree creer creez ajoute ajouter fais fabrique mets mettre met enleve enlever retire retirer cache cacher supprime supprimer efface effacer renomme renommer remets remettre restaure agrandis agrandir reduis reduire deplace deplacer montre ouvre ouvrir ' +
    'projet projets widget widgets suivi compteur grand grande petit petite moyen moyenne haut bas gauche droite texte plus moins annule annuler reglages meteo depenses avec dans premier dernier corbeille onglet calendrier courbe jauge anneau barres liste cases notes bouton chiffre graphique ' +
    'verrou verrous permission permissions interrupteur interrupteurs reseau sphere stop appelle modeles connexions atelier').split(' ');
  /* langue:oui */
  function distance(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    var p = [], q, i, j, avant = null; for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) { q = [i]; for (j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (avant && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], avant[j - 2] + 1); } avant = p; p = q; }
    return p[b.length];
  }
  function corriger(m) {
    if (m.length < 4 || VOC.indexOf(m) >= 0) return m;
    var best = null, bd = 9; VOC.forEach(function (v) { if (v.length < 4 || /^(verrous?|permissions?|interrupteurs?|reseau|sphere|stop)$/.test(v)) return; /* « shop » n'est pas « stop » */ var x = distance(m, v); if (x < bd) { bd = x; best = v; } });
    return bd <= (m.length >= 7 ? 2 : 1) && best.charAt(0) === m.charAt(0) ? best : m;
  }
  /* « Crée un projét Vente » → { n: 'cree un projet vente', brut(début, fin) → 'Vente' } */
  function lire(phrase) {
    var mots = String(phrase).replace(/[’`]/g, "'").replace(/\b([ldnmtscj]|qu)'/gi, "$1' ").replace(/[«»"“”]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').split(' ').filter(function (m) { return !/^[.!?]+$/.test(m); }), pos = [], n = '';
    mots.forEach(function (m) { var q = corriger(api.normal(m).replace(/[,;:]+$/, '')); if (/[,;]$/.test(m)) q += ','; if (n) n += ' '; pos.push([n.length, m]); n += q; });
    return { n: n, brut: function (a, z) { return pos.filter(function (p) { return p[0] >= a && p[0] < z; }).map(function (p) { return p[1]; }).join(' ').replace(/([ldnmtscj]|qu)' /gi, '$1’').replace(/[,;:]+$/, '').replace(/^[:\s]+/, ''); } };
  }
  function trouve(p, re) { var m = new RegExp(re.source, re.flags + 'd').exec(p.n); if (!m) return null; m.brut = function (i) { return m.indices[i] ? p.brut(m.indices[i][0], m.indices[i][1]) : ''; }; return m; }
  function sansArticle(t) { return api.normal(t).replace(/^((mon|ma|mes|le|la|les|un|une|du|de|des|projet|widget|bloc|carte)\s+|[ld]['’]\s*)+/g, '').replace(/[’']/g, ' ').trim(); }
  function propre(t) { return api.majuscule(api.couper(String(t || '').replace(/^(appel[ée]e?|nomm[ée]e?|pour|:)\s+/i, '').replace(/[«»"]/g, '').trim(), 28)); }

  /* Les autres noms des mini-apps (sans accents) */
  /* langue:non */
  var NOMS = { journee: ['taches', 'agenda', 'jour'], forme: ['sport', 'sante', 'corps'], controle: ['a valider', 'journal', 'validation'], mails: ['mail', 'courriels', 'messages'], revisions: ['revision', 'controles', 'etudes'], nuit: ['nuit', 'idees', 'nuit et idees', 'absence', 'mon absence'],
    memoire: ['notes', 'documents', 'cerveau'], veille: ['x', 'youtube', 'actus'], carnet: ['reflexion', 'bilan'], maxxing: ['radar', 'objectifs'], entreprise: ['agents', 'equipe', 'developpeur'], trading: ['trading papier'], machine: ['pc', 'ordinateur', 'systeme'] };
  /* langue:oui */
  /* Le widget ou le projet nommé : nom exact, autre nom, début, puis faute de frappe */
  function cible(texte, seulementProjets) {
    var n = sansArticle(texte); if (!n) return null;
    var l = J.fiches().filter(function (f) { return f && (!seulementProjets || f.projet); }).sort(function (a, b) { return J.atteignable(b.id) - J.atteignable(a.id); }); // ce qui est allumé d'abord
    function noms(f) { return [api.normal(f.nom).replace(/[’']/g, ' ')].concat(NOMS[f.id] || []); }
    return l.find(function (f) { return noms(f)[0] === n; }) || l.find(function (f) { return noms(f).indexOf(n) >= 0; }) || (n.length > 2 && l.find(function (f) { return noms(f)[0].indexOf(n) === 0 || noms(f)[0].split(' ').indexOf(n) >= 0; })) ||
      l.find(function (f) { return noms(f).some(function (x) { return x.length > 3 && distance(x, n) <= (x.length >= 7 ? 2 : 1); }); }) || null;
  }
  /* Une brique nommée dans les mini-apps : « la météo », « les dépenses du projet X » */
  function briqueNommee(texte, fiche) {
    var n = sansArticle(texte), res = null;
    (fiche ? [fiche] : J.fiches()).forEach(function (f) { f.app.onglets.forEach(function (o) { (o.briques || []).forEach(function (b) { var t = api.normal(b.titre || ''); if (!res && t && (t === n || t.replace(/s$/, '') === n.replace(/s$/, '') || (n.length > 4 && distance(t, n) <= 1))) res = { f: f, o: o, b: b }; }); }); });
    return res;
  }
  function ici() { return J.contexte(); }

  /* =================================================================
     3. LES BRIQUES ET LES SOURCES DEMANDÉES
     ================================================================= */
  // mot de la phrase → type de brique
  var TYPES = [['calendrier', /\bcalendrier\b/], ['courbe', /\b(courbe|evolution|graphique|ligne)\b/], ['barres', /\b(barres?|histogramme)\b/], ['jauge', /\bjauge\b/], ['anneau', /\b(anneau|cercle|rond)\b/], ['cases', /\b(cases?( a cocher)?|check ?list|a cocher|to ?do)\b/], ['liste', /\bliste\b/], ['notes', /\bnotes?\b/], ['bouton', /\bbouton\b/], ['chiffre', /\b(chiffre|nombre|compteur)\b/]];
  // ce que les briques ne savent pas faire : [mots, ce que c'est, la brique la plus proche]
  var MANQUE = [[/\b(carte du monde|carte geo\w*|plan interactif|mappemonde)\b/, 'une carte', 'liste'], [/\b(camera|webcam|photo|photos|galerie|image|images|video)\b/, 'des images', 'liste'], [/\b(camembert|secteurs)\b/, 'un camembert', 'anneau'], [/\b(tableau|tableur|grille|excel)\b/, 'un tableau', 'liste'], [/\b(kanban|gantt|frise)\b/, 'une frise', 'calendrier'], [/\b(minuteur|chrono\w*)\b/, 'un chronomètre', 'chiffre'], [/\b(jeu|quiz)\b/, 'un jeu', 'cases'], [/\b(3d|hologramme)\b/, 'un objet 3D', 'chiffre'], [/\b(musique|lecteur|son)\b/, 'un lecteur', 'bouton']];
  var MOIS = /\b(depenses?|budget|argent|achats?|couts?|courses?|frais)\b/, ETAT = /\b(poids|taille|temperature|niveau|note|score|capital|abonnes?)\b/;
  function typeDit(n) { var t = TYPES.find(function (x) { return x[1].test(n); }); return t ? t[0] : null; }
  /* Un suivi à la main, réglé d'après son sujet : « des dépenses » → barres par semaine, en euros */
  function suiviDe(sujet, n, idFiche) {
    var type = typeDit(n), titre = propre(sujet.replace(/^(suivit?|liste|calendrier|courbe|jauge|anneau|barres?|cases? à cocher|cases?|compteur|graphique|chiffre)\s+(de |des |du |d’|d'|pour )?/i, '').replace(/^(de |des |du |d’|d'|les |la |le |mes |mon |ma )+/i, '')), q = api.normal(titre), argent = MOIS.test(q), etat = ETAT.test(q);
    if (!type) type = argent ? 'barres' : etat ? 'courbe' : /\b(jour|arrosage|habitude|presence|regularite)/.test(q) ? 'calendrier' : /\b(idees?|liens?|contacts?|clients?|livres? a)/.test(q) ? 'liste' : /\b(etapes?|a faire|a acheter)/.test(q) ? 'cases' : 'barres';
    var unite = argent ? '€' : /poids/.test(q) ? 'kg' : /\b(heures?|temps)\b/.test(q) ? 'h' : /\bpages?\b/.test(q) ? 'pages' : /\b(km|course a pied|distance)\b/.test(q) ? 'km' : '';
    var b = { id: idFiche + '-' + api.uid(), type: type, titre: titre || 'Suivi', suivi: true };
    if (unite) b.unite = unite; if (etat) b.mesure = 'dernier'; if (type === 'jauge' || type === 'anneau') b.max = 100;
    return b;
  }
  /* La source la mieux décrite par des mots (« les jours avant le contrôle » → revisions.controle) */
  function sourcePour(texte, idApp) {
    var n = ' ' + api.normal(texte).replace(/[’']/g, ' ') + ' ', best = null, bs = 0;
    Object.keys(J.sources).forEach(function (k) { var s = J.sources[k], pts = 0; if (s.app === 'projet' || s.app === 'compteur' || s.app === 'module') return; s.mots.forEach(function (m) { if (n.indexOf(' ' + m + ' ') >= 0) pts += m.length; }); if (pts && s.app === idApp) pts += 4; if (pts > bs) { bs = pts; best = s; } });
    return best;
  }
  function ajouterBrique(f, b) { var x = J.ficheAModifier(f.id); (x.app.onglets.find(function (o) { return o.briques; }) || (x.app.onglets.unshift({ id: 'ajouts', nom: 'Mes blocs', briques: [] }), x.app.onglets[0])).briques.push(b); return x; }
  function chezElle(f) { return f.projet ? 'dans ' + f.nom : 'dans la mini-app ' + f.nom; }
  function manque(n, titre, f) {
    var m = MANQUE.find(function (x) { return x[0].test(n); }); if (!m) return null;
    var proche = J.briques[m[2]], ou = f ? f.nom : '';
    return { texte: 'Je ne sais pas montrer ' + m[1] + '. Le plus proche : ' + proche.dit + '. Le Développeur peut écrire un widget sur mesure.', actions: [{ texte: 'Prendre ' + proche.dit, phrase: 'ajoute ' + proche.dit + ' ' + titre.replace(m[0], '').trim() + (ou ? ' à ' + ou : ''), plein: true }, { texte: 'Ouvrir l’Atelier', aller: '#a-atelier/widgets' }] };
  }

  /* =================================================================
     4. LES ACTIONS
     ================================================================= */
  function place(id) { return J.v5().accueil.find(function (x) { return x.id === id; }); }
  function idLibre(nom) { var b = api.normal(nom).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'projet', i = b, k = 2; while (J.fiche(i) || J.v5().corbeille.some(function (x) { return x.id === i; })) i = b + '-' + k++; return i; }

  function creerProjet(nom) {
    nom = propre(nom); if (!nom) return { texte: 'Quel nom ? Par exemple : « crée un projet Vente en ligne ».' };
    var deja = J.fiches().find(function (f) { return api.normal(f.nom) === api.normal(nom); }); if (deja) return { texte: '« ' + deja.nom + ' » existe déjà.', actions: [{ texte: 'Ouvrir ' + deja.nom, aller: '#a-' + deja.id }] };
    var id = 'np-' + api.uid();
    return proposer('Projet créé : ' + nom, function () {
      var d = api.d; d.projets.push({ id: id, nom: nom, branche: 'b:Projets/' + nom, moteur: null, taches: [] });
      d.v5.fiches[id] = J.ficheProjet(id, nom); d.v5.vues.push(id); d.v5.accueil.unshift({ id: id, taille: 'moyen' });
    }, { montre: [id], texte: 'Voici « ' + nom + ' » : où ça en est, ce qu’il reste à faire, ses notes.', apres: function () { creerMoteur(id); } });
  }
  /* À la corbeille : le moteur le garde, pour pouvoir le remettre tel quel. « Oublier » (page Changements) l'efface pour de bon. */
  function supprimerProjet(nom) {
    var f = cible(nom, true); if (!f) return inconnuDe(nom, true);
    return proposer('Projet supprimé : ' + f.nom, function () { jeterFiche(f); }, { accueil: true, texte: '« ' + f.nom + ' » part à la corbeille. Ses notes restent dans ton dossier de notes.' });
  }
  function jeterFiche(f) {
    var d = api.d, p = d.projets.find(function (x) { return x.id === f.id; }), suivis = {};
    f.app.onglets.forEach(function (o) { (o.briques || []).forEach(function (b) { if (d.suivis[b.id]) { suivis[b.id] = d.suivis[b.id]; delete d.suivis[b.id]; } }); });
    d.v5.corbeille.push({ id: f.id, type: p ? 'projet' : 'widget', nom: f.nom, t: Date.now(), place: place(f.id) || null, fiche: f, projet: p || null, compteur: f.compteur ? d.compteurs.find(function (c) { return c.id === f.compteur; }) : null, suivis: suivis });
    if (f.compteur) d.compteurs = d.compteurs.filter(function (c) { return c.id !== f.compteur; });
    d.projets = d.projets.filter(function (x) { return x.id !== f.id; }); delete d.v5.fiches[f.id]; d.v5.accueil = d.v5.accueil.filter(function (x) { return x.id !== f.id; });
  }
  function sortirCorbeille(x) {
    return proposer('Remis : ' + x.nom, function () {
      var d = api.d, v = d.v5; v.corbeille = v.corbeille.filter(function (y) { return y.id !== x.id; });
      if (x.compteur) d.compteurs.push(x.compteur); else v.fiches[x.id] = x.fiche; v.accueil.push(x.place || { id: x.id, taille: 'moyen' }); if (x.projet) d.projets.push(x.projet); Object.keys(x.suivis).forEach(function (k) { d.suivis[k] = x.suivis[k]; });
    }, { montre: [x.id] });
  }
  function enlever(nom, ou) {
    var f = ou ? cible(ou) : null, br = f && briqueNommee(nom, f), w = !ou && cible(nom);
    // La météo est un bloc de Journée : elle part du widget et de la mini-app
    if (/^meteo$/.test(sansArticle(nom)) && !ou && J.brique('meteo')) return proposer('Météo enlevée', function () { var x = J.ficheAModifier('journee'); x.widget.grand = (x.widget.grand || []).filter(function (b) { return b.source !== 'journee.meteo'; }); x.app.onglets.forEach(function (o) { if (o.briques) o.briques = o.briques.filter(function (b) { return b.source !== 'journee.meteo'; }); }); retenir({ type: 'meteo', nom: 'Météo' }); }, { montre: ['journee'], texte: 'Sans la météo, Journée donne ceci.' });
    if (w && place(w.id) && J.widgetPossible(w.id)) return proposer(w.nom + ' enlevé de l’accueil', function () { var p = place(w.id); retenir({ type: 'widget', nom: w.nom, id: w.id, taille: p.taille, cote: p.cote, rang: api.d.v5.accueil.indexOf(p) }); api.d.v5.accueil = api.d.v5.accueil.filter(function (x) { return x.id !== w.id; }); }, { accueil: true, texte: w.nom + ' quitte l’accueil. « Ouvre ' + w.nom + ' » marche toujours.' });
    if (w && !J.widgetPossible(w.id)) return pasUnWidget(w);
    if (w) return { texte: w.nom + ' n’est pas sur l’accueil.', actions: [{ texte: 'Remettre ' + w.nom, phrase: 'remets ' + w.nom }] };
    br = br || briqueNommee(nom, ici()) || briqueNommee(nom);
    if (br) return proposer('« ' + br.b.titre + ' » enlevé de ' + br.f.nom, function () { var x = J.ficheAModifier(br.f.id), o = x.app.onglets.find(function (y) { return y.id === br.o.id; }), i = o.briques.findIndex(function (b) { return b.id === br.b.id; }); retenir({ type: 'brique', nom: br.b.titre, id: br.f.id, onglet: o.id, rang: i, brique: o.briques[i] }); o.briques.splice(i, 1); }, { app: br.f.id });
    return inconnuDe(nom);
  }
  function pasUnWidget(f) { return J.entree(f) ? { texte: f.nom + ' est une page, pas un widget. Elle est toujours sous le résumé, en haut.', actions: [{ texte: 'Ouvrir ' + f.nom, aller: '#a-' + f.id, plein: true }] } : J.eteint(f.nom); }
  function retenir(x) { var r = api.d.v5.retires; r.push(x); if (r.length > 12) r.shift(); }
  function remettreRetire(nom) {
    var v = J.v5(), n = nom && sansArticle(nom), x = null, i;
    for (i = v.retires.length - 1; i >= 0; i--) if (!n || api.normal(v.retires[i].nom).indexOf(n) >= 0 || (v.retires[i].id && NOMS[v.retires[i].id] && NOMS[v.retires[i].id].indexOf(n) >= 0)) { x = v.retires[i]; break; }
    if (!x) {
      var c = v.corbeille.slice().reverse().find(function (y) { return !n || api.normal(y.nom).indexOf(n) >= 0; }); if (c) return sortirCorbeille(c);
      var f = n && cible(nom); if (f && !J.widgetPossible(f.id)) return pasUnWidget(f); if (f && place(f.id)) return { texte: f.nom + ' est déjà sur l’accueil.' };
      if (f) return proposer(f.nom + ' remis sur l’accueil', function () { api.d.v5.accueil.push({ id: f.id, taille: 'moyen' }); }, { montre: [f.id] });
      return n ? inconnuDe(nom) : { texte: 'Je n’ai rien retiré récemment.' };
    }
    function oublier() { api.d.v5.retires.splice(i, 1); }
    if (x.type === 'meteo') return proposer('Météo remise', function () { var f = J.ficheAModifier('journee'), dep = J.fichesDepart.find(function (y) { return y.id === 'journee'; }); f.widget.grand.push(JSON.parse(JSON.stringify(dep.widget.grand.find(function (b) { return b.source === 'journee.meteo'; })))); var o = f.app.onglets.find(function (y) { return y.briques; }); o.briques.splice(3, 0, JSON.parse(JSON.stringify(dep.app.onglets[0].briques.find(function (b) { return b.source === 'journee.meteo'; })))); oublier(); }, { montre: ['journee'] });
    if (x.type === 'brique') return proposer('« ' + x.nom + ' » remis', function () { var f = J.ficheAModifier(x.id); f.app.onglets.find(function (o) { return o.id === x.onglet; }).briques.splice(x.rang, 0, x.brique); oublier(); }, { app: x.id });
    return proposer(x.nom + ' remis sur l’accueil', function () { api.d.v5.accueil.splice(Math.min(x.rang, api.d.v5.accueil.length), 0, { id: x.id, taille: x.taille, cote: x.cote }); oublier(); }, { montre: [x.id] });
  }
  var DIT_TAILLE = { petit: 'en petit', moyen: 'en moyen', grand: 'en grand' };
  function ranger2(f, taille, ou) {
    var dit = [taille && DIT_TAILLE[taille], ou.haut && 'en haut', ou.bas && 'en bas', ou.cote === 'g' && 'à gauche', ou.cote === 'd' && 'à droite'].filter(Boolean).join(', ');
    return proposer(f.nom + ' ' + dit, function () {
      var v = api.d.v5, p = place(f.id) || { id: f.id, taille: 'moyen' }, rang = Math.max(0, v.accueil.indexOf(p)); v.accueil = v.accueil.filter(function (x) { return x.id !== f.id; });
      if (taille) p.taille = taille; if (ou.cote) p.cote = ou.cote; else if (ou.haut || ou.bas) delete p.cote;
      // « en haut » : premier de sa place ; « en bas » : après ceux de la première page
      if (ou.haut || (ou.cote && !ou.bas)) v.accueil.unshift(p); else if (ou.bas) v.accueil.push(p); else v.accueil.splice(rang, 0, p); // la taille seule : à la même place
    }, { montre: [f.id] });
  }
  function renommer(a, z) {
    var br = briqueNommee(a, ici()), f = !br && cible(a), nom = propre(z); if (!f && !br) br = briqueNommee(a); if (!nom) return { texte: 'Quel nouveau nom ?' };
    if (f) return proposer(f.nom + ' renommé en ' + nom, function () {
      if (f.compteur) { api.d.compteurs.find(function (c) { return c.id === f.compteur; }).titre = nom; return; }
      J.ficheAModifier(f.id).nom = nom; // ses notes gardent leur dossier
    }, { montre: place(f.id) ? [f.id] : [], app: place(f.id) ? null : f.id });
    if (br) return proposer('« ' + br.b.titre + ' » renommé en « ' + nom + ' »', function () { J.ficheAModifier(br.f.id).app.onglets.forEach(function (o) { (o.briques || []).forEach(function (b) { if (b.id === br.b.id) b.titre = nom; }); }); }, { app: br.f.id });
    return inconnuDe(a);
  }
  function creerWidget(nom, avec, n) {
    var f = cible(nom), mq = manque(n, avec || nom, f); if (mq) return mq; if (f && !J.widgetPossible(f.id)) return pasUnWidget(f);
    var s = avec ? sourcePour(avec, f && f.id) : null, type = typeDit(n);
    if (f && avec && !s) return { texte: 'Je ne sais pas trouver « ' + api.couper(avec, 40) + ' » pour ' + f.nom + '.', exemples: ['ajoute un suivi ' + avec + ' à ' + f.nom, 'fais-moi un widget Révisions avec les jours avant le contrôle'] };
    // Le widget existe : on change ce qu'il montre
    if (f) return proposer('Widget ' + f.nom + (s ? ' : ' + s.nom : ''), function () {
      var x = J.ficheAModifier(f.id); if (s) { if (s.formes.indexOf('chiffre') >= 0) { x.widget.chiffre = s.id; delete x.widget.petit; } else x.widget.moyen = { type: type && s.formes.indexOf(type) >= 0 ? type : s.formes[0], source: s.id }; if (type && s.formes.indexOf(type) >= 0 && type !== 'chiffre') x.widget.moyen = { type: type, source: s.id }; }
      var p = place(f.id); if (!p) api.d.v5.accueil.unshift({ id: f.id, taille: 'moyen' });
      else { api.d.v5.accueil = api.d.v5.accueil.filter(function (y) { return y !== p; }); api.d.v5.accueil.unshift(p); if (p.taille === 'petit' && s) p.taille = 'moyen'; }
    }, { montre: [f.id], texte: s ? f.nom + ' montre maintenant ' + s.nom + '.' : f.nom + ' est sur l’accueil.' });
    nom = propre(nom); if (!nom) return { texte: 'Quel widget ?', exemples: ['fais-moi un widget Pas du jour', 'fais-moi un widget Sommeil avec le sommeil'] };
    // Il n'existe pas : une source connue, sinon un nombre à suivre (widgets/compteur.js)
    s = s || (avec ? null : sourcePour(nom));
    if (s) { var id = idLibre(nom), t = type && s.formes.indexOf(type) >= 0 ? type : s.formes.find(function (x) { return x !== 'chiffre'; }), ch = s.formes.indexOf('chiffre') >= 0;
      return proposer('Widget créé : ' + nom, function () { api.d.v5.fiches[id] = { id: id, nom: nom, question: 'Où j’en suis ?', widget: { chiffre: ch ? s.id : (sourcesDe(s.app)[0] || s.id), moyen: t ? { type: t, source: s.id } : null, grand: t ? [{ type: t, source: s.id }] : [] }, app: { onglets: [{ id: 'suivi', nom: nom, briques: [{ id: id + '-1', type: t || 'chiffre', titre: api.majuscule(s.nom), source: s.id, largeur: 2 }] }] } }; api.d.v5.accueil.unshift({ id: id, taille: 'moyen' }); }, { montre: [id], texte: '« ' + nom + ' » montre ' + s.nom + '.' }); }
    var b = suiviDe(avec || nom, n, 'x'), idc = api.uid();
    return proposer('Widget créé : ' + nom, function () { api.d.compteurs.push({ id: idc, titre: nom, aide: 'Où j’en suis ?', unite: b.unite || '', valeurs: [] }); api.d.v5.accueil.unshift({ id: 'c-' + idc, taille: 'petit' }); }, { montre: ['c-' + idc], texte: '« ' + nom + ' » suit un nombre' + (b.unite ? ' en ' + b.unite : '') + '. Ouvre-le pour noter la première valeur.' });
  }
  function sourcesDe(app) { return Object.keys(J.sources).filter(function (k) { return J.sources[k].app === app && J.sources[k].formes.indexOf('chiffre') >= 0; }); }
  function ajouter(sujet, ou, n) {
    var f = ou ? cible(ou) : ici(); if (ou && !f) return inconnuDe(ou);
    if (!f) return creerWidget(sujet.replace(/^(un |une |le |la |des |les )/i, '').replace(/^(suivi|compteur) (de |des |du |d’|d')?/i, ''), '', n);
    if (f.compteur) return { texte: '« ' + f.nom + ' » suit un seul nombre. Crée un projet pour y mettre plusieurs blocs.', exemples: ['crée un projet ' + f.nom + ' 2'] };
    var mq = manque(n, sujet.replace(/^(un |une |le |la |des |les )/i, ''), f); if (mq) return mq;
    var s = f.projet ? null : sourcePour(sujet, f.id), type = typeDit(n), b;
    if (s && s.app === f.id && (!type || s.formes.indexOf(type) >= 0) && !/\bsuivi\b/.test(n)) b = { id: f.id + '-' + api.uid(), type: type || s.formes.find(function (x) { return x !== 'chiffre'; }) || 'chiffre', titre: api.majuscule(s.nom), source: s.id };
    else b = suiviDe(sujet.replace(/^(un |une |le |la |des |les )/i, ''), n, f.id);
    if (b.type === 'notes' && f.projet) return { texte: 'Les notes sont déjà ' + chezElle(f) + '.' };
    if (b.type === 'notes') b.type = 'liste'; if (b.type === 'liste' && b.suivi) b.libre = true; if (b.type === 'bouton') { b.phrase = 'ouvre ' + (b.titre || 'mémoire'); delete b.suivi; }
    return proposer('« ' + b.titre + ' » ajouté à ' + f.nom, function () { ajouterBrique(f, b); if (b.suivi) J.suivi(b); }, { app: f.id, texte: 'J’ajoute « ' + b.titre + ' » (' + J.briques[b.type].dit + (b.unite ? ', en ' + b.unite : '') + ') ' + chezElle(f) + '.' });
  }
  var ECHELLE = [0.9, 1, 1.12, 1.25];
  function texteTaille(sens) {
    var k = api.d.style.texte || 1, i = ECHELLE.reduce(function (m, v, j) { return Math.abs(v - k) < Math.abs(ECHELLE[m] - k) ? j : m; }, 0), z = sens === 0 ? 1 : Math.max(1, Math.min(ECHELLE.length - 1, i + sens));
    if (ECHELLE[z] === k) return { texte: sens > 0 ? 'Le texte est déjà au plus grand.' : 'Le texte est déjà au plus petit lisible.' };
    return proposer('Texte ' + (sens > 0 ? 'plus grand' : sens < 0 ? 'plus petit' : 'normal'), function () { api.d.style.texte = ECHELLE[z]; }, {});
  }

  /* =================================================================
     5. COMPRENDRE
     ================================================================= */
  var EXEMPLES = ['crée un projet Vente en ligne', 'fais-moi un widget Pas du jour', 'texte plus grand', 'annule'];
  function inconnuDe(nom, projet) { var l = J.fiches().filter(function (f) { return !projet || f.projet; }).slice(0, 60), p = l.map(function (f) { return [distance(api.normal(f.nom).slice(0, 12), sansArticle(nom).slice(0, 12)), f]; }).sort(function (a, b) { return a[0] - b[0]; })[0]; return { texte: 'Je ne trouve pas « ' + api.couper(String(nom), 30) + ' ».' + (p && p[0] <= 3 ? ' Tu veux dire « ' + p[1].nom + ' » ?' : projet ? ' Tes projets : ' + (l.map(function (f) { return f.nom; }).join(', ') || 'aucun') + '.' : ''), inconnu: true }; }
  // un verbe d'entretien au début : si rien n'est compris ensuite, on le dit
  var VERBE = /^(cree|creer|creez|ajoute|ajouter|fais|fabrique|mets|met|mettre|enleve|enlever|retire|retirer|cache|cacher|supprime|supprimer|efface|effacer|renomme|renommer|remets|remettre|restaure|agrandis|agrandir|reduis|reduire|deplace|deplacer|texte|ecris|change|modifie|desactive|coupe|bouge|remplace)\b/;
  var INTERDIT = /\b(verrous?|permissions?|autorisations?|interrupteurs?|acces (au )?reseau|le reseau|internet|wifi|stop|spheres?|confirmations?)\b/;

  function comprendre(phrase) {
    var p = lire(phrase), n = p.n.replace(/^(jarvis,? |stp |s' il te plait |peux tu |tu peux |je veux que tu |je voudrais |j' aimerais )+/, ''), dec = p.n.length - n.length, m, f;
    var P = { n: n, brut: function (a, z) { return p.brut(a + dec, z + dec); } };
    function t(re) { return trouve(P, re); }
    if (enCours) {
      if (/^(oui|ok|okay|d' accord|garde|garder|je garde|valide|parfait|super|c' est bon|vas y)\b/.test(n)) return garder();
      if (/^(non|nan|pas ca|annule|annuler|laisse|refuse)\b/.test(n)) return refuser();
    }
    if (/^(annule|annuler|reviens? en arriere|retour arriere|defais)( (ca|tout ca|le dernier changement|la derniere action))?$/.test(n)) return annuler();
    if (/^(ouvre |ouvrir |affiche |montre )?(les |mes |la page des )?(reglages?|parametres?|preferences?)$/.test(n)) { J.naviguer('#reglages'); return { texte: 'Voici les réglages.' }; }
    // Ce que l'agent ne touche jamais
    if (VERBE.test(n) && INTERDIT.test(n) && !/^(cree|creer|crée) .*projet/.test(n) && !/^renomme/.test(n)) return { texte: /sphere/.test(n) ? 'La sphère reste toujours visible. Je peux changer les widgets autour.' : 'Je n’y touche jamais : verrous, permissions, réseau et Stop se règlent à la main, par toi seul.', refus: true };
    // Texte
    if (/^(mets |met |mettre |ecris |je veux |agrandis |reduis |affiche )?(le |un |du )?(texte|ecriture|police|caracteres|lettres)\b/.test(n) || /^ecris (plus )?(gros|grand|petit)/.test(n)) {
      if (/\b(plus|en) (grand|gros|grande)s?\b|^agrandis|trop petit/.test(n)) return texteTaille(1);
      if (/\b(plus|en) petite?s?\b|^reduis|trop (grand|gros)|moins (grand|gros)/.test(n)) return texteTaille(-1);
      if (/normal/.test(n)) return texteTaille(0);
    }
    // Créer un projet
    if ((m = t(/^(?:cree|creer|creez|ajoute|fais|demarre|commence|lance|nouveau)(?: moi|-moi)?(?: un| le| mon)?(?: nouveau)? ?projet\b[ :]*(?:(?:qui s' )?appelle |appele |nomme |pour )?(.*)$/))) return creerProjet(m.brut(1));
    // Supprimer un projet (corbeille)
    if ((m = t(/^(?:supprime|supprimer|efface|effacer|enleve|retire)(?: moi)?(?: le| mon| ce)? ?projet\b[ :]*(.*)$/))) return supprimerProjet(m.brut(1) || (ici() && ici().projet ? ici().nom : ''));
    if ((m = t(/^(?:remets|restaure|recupere)(?: le| mon)? ?projet\b[ :]*(.*)$/))) { var c = J.v5().corbeille.slice().reverse().find(function (x) { return !m.brut(1) || api.normal(x.nom).indexOf(sansArticle(m.brut(1))) >= 0; }); return c ? sortirCorbeille(c) : { texte: 'Aucun projet de ce nom dans la corbeille.' }; }
    if (/^(montre |ouvre |voir )?(la )?corbeille$/.test(n)) { var l = J.v5().corbeille; return { texte: l.length ? 'Dans la corbeille : ' + l.map(function (x) { return x.nom; }).join(', ') + '.' : 'La corbeille est vide.', actions: l.slice(-3).map(function (x) { return { texte: 'Remettre ' + x.nom, phrase: 'remets le projet ' + x.nom }; }) }; }
    // Remettre
    if ((m = t(/^(?:remets|remettre|rajoute|remet)[- ]?(?:la|le|les)?$/))) return remettreRetire('');
    if ((m = t(/^(?:remets|remettre|remet|restaure)[ -]+(?:la |le |les |l' )?(.+)$/))) return remettreRetire(m.brut(1));
    // Renommer
    if ((m = t(/^(?:renomme|renommer|appelle)(?: le| la| les| mon| ma)?(?: projet| widget)? (.+?) (?:en|comme|par) (.+)$/))) return renommer(m.brut(1), m.brut(2));
    if ((m = t(/^change le nom (?:de |du |des |d' )(?:projet |widget )?(.+?) (?:en|par|pour) (.+)$/))) return renommer(m.brut(1), m.brut(2));
    // Un widget
    if ((m = t(/^(?:cree|creer|fais|fabrique|ajoute|mets|je veux)(?: moi|-moi)?(?: un| le| mon)?(?: nouveau| petit| grand)? ?widget\b[ :]*(?:appele |nomme |pour )?(.*?)(?:,? (?:avec|qui montre|qui affiche|sur) (.+))?$/)) && !/ (a|dans|sur) [^ ]+$/.test(n.replace(/ avec .*/, '').replace(/^.*widget/, ''))) return creerWidget(m.brut(1), m[2] ? m.brut(2) : '', n);
    // Taille et place
    if ((m = t(/^(agrandis|agrandir|reduis|reduire)(?: le| la| les| l'| mon| ma)?(?: widget| projet)? (.+)$/)) && (f = cible(m.brut(2)))) { var or = ['petit', 'moyen', 'grand'], q = place(f.id), k = or.indexOf(q ? q.taille : 'petit') + (/^agr/.test(m[1]) ? 1 : -1); return k < 0 || k > 2 ? { texte: f.nom + ' est déjà au plus ' + (k < 0 ? 'petit.' : 'grand.') } : ordonne(f, or[k], {}); }
    if ((m = t(/^(?:mets|met|mettre|deplace|deplacer|passe|bouge|place)(?: moi)?(?: le| la| les| l'| mon| ma)?(?: widget| projet)? (.+?),? (?:(?:en|a|a la|a l'|tout en|au|sur la|sur l') ?(?:plus )?(?:grande?|petite?|moyenne?|haut|bas|gauche|droite|premier|dernier|debut|fin|accueil)\b.*)$/))) {
      f = cible(m.brut(1)); if (!f) { if (/meteo/.test(api.normal(m.brut(1)))) f = J.fiche('journee'); else return inconnuDe(m.brut(1)); }
      var r = n.slice(n.indexOf(m[1]) + m[1].length), ta = /\bgrande?\b/.test(r) ? 'grand' : /\bpetite?\b/.test(r) ? 'petit' : /\bmoyenne?\b/.test(r) ? 'moyen' : null;
      return ordonne(f, ta, { haut: /\b(haut|premier|debut)\b/.test(r), bas: /\b(bas|dernier|fin)\b/.test(r), cote: /\bgauche\b/.test(r) ? 'g' : /\bdroite\b/.test(r) ? 'd' : null });
    }
    // Enlever
    if ((m = t(/^(?:enleve|enlever|retire|retirer|cache|cacher|supprime|supprimer|vire)(?: moi)?(?: le| la| les| l'| mon| ma| mes)?(?: widget| bloc)? (.+?)(?: (?:de l' accueil|de l' ecran))$/))) return enlever(m.brut(1));
    if ((m = t(/^(?:enleve|enlever|retire|retirer|cache|cacher|supprime|supprimer|vire)(?: moi)?(?: le| la| les| l'| mon| ma| mes)?(?: widget| bloc)? (.+?) (?:du projet|de la mini app|du widget|dans|de|du) (.+)$/)) && (f = cible(m.brut(2))) && briqueNommee(m.brut(1), f)) return enlever(m.brut(1), m.brut(2));
    if ((m = t(/^(?:enleve|enlever|retire|retirer|cache|cacher|supprime|supprimer|vire)(?: moi)?(?: le| la| les| l'| mon| ma| mes)?(?: widget| bloc)? (.+)$/)) && !/^(tache|note|minuteur|rappel|l' historique)\b/.test(m[1])) return enlever(m.brut(1));
    // Ajouter un bloc (une tâche ou une note s'ajoutent directement : js/conversation.js)
    if ((m = t(/^(?:ajoute|ajouter|mets|fais|cree|creer|je veux)(?: moi|-moi)? ((?:un|une|des|le|la|les|mes|mon|ma) .+?)(?: (?:au projet|a la mini app|dans le projet|dans la mini app|pour le projet|dans|sur|au|aux|a la|a l'|a|pour) (.+))$/)) && cible(m.brut(2))) return ajouter(m.brut(1), m.brut(2), n);
    if ((m = t(/^(?:ajoute|ajouter|fais|cree|creer|je veux)(?: moi|-moi)? ((?:un|une|des|le|la|les|mes) (?:suivi|compteur|courbe|jauge|anneau|barres|liste|cases|calendrier|graphique|bloc|bouton|chiffre)\b.*)$/))) { var mq = / (?:au projet|dans le projet|a|dans) (.+)$/.exec(m[1]); if (mq && !ici()) return inconnuDe(mq[1]); return ajouter(m.brut(1), '', n); }
    if ((m = t(/^(?:suis|suivre|je veux suivre|note) (?:mon|ma|mes|le|la|les) (.+)$/)) && !/^note/.test(n)) return ici() ? ajouter('un suivi ' + m.brut(1), '', 'suivi ' + n) : creerWidget(m.brut(1), '', n);
    if ((m = t(/^(?:ajoute|mets|cree|fais)(?: moi)? (.+)$/)) && MANQUE.some(function (x) { return x[0].test(n); }) && !/^(une? )?(tache|note|rappel|seance|minuteur)\b/.test(m[1])) { var dou = trouve(P, /^(?:ajoute|mets|cree|fais)(?: moi)? (?:un |une |des |le |la )?(.+?)(?: (?:a|dans|au projet|sur) (.+))?$/); return manque(n, dou.brut(1), dou[2] ? cible(dou.brut(2)) : ici()); }
    return null;
  }
  function ordonne(f, taille, ou) { if (!J.widgetPossible(f.id)) return pasUnWidget(f); var q = place(f.id); if (!taille && !ou.haut && !ou.bas && !ou.cote) return { texte: 'Où ? En haut, en bas, à gauche ou à droite.', exemples: ['mets ' + f.nom + ' en haut', 'mets ' + f.nom + ' en grand'] }; if (q && taille === q.taille && !ou.haut && !ou.bas && !ou.cote) return { texte: f.nom + ' est déjà ' + DIT_TAILLE[taille] + '.' }; return ranger2(f, taille, ou); }

  /* =================================================================
     6. L'ATELIER : les mêmes fiches, faites avec des menus
     Un brouillon = { id, nom, question, taille, blocs: [{ type, titre, source } ou { type, titre, suivi, unite, max }] }
     ================================================================= */
  function miens() { return J.fiches().filter(function (f) { return !f.projet && !f.compteur && !f.module && !J.entree(f) && !J.fichesDepart.some(function (x) { return x.id === f.id; }); }); }
  function brouillon(id) {
    var f = id && J.fiche(id); if (!f) return { id: null, nom: '', question: '', taille: 'moyen', blocs: [] };
    var q = place(id);
    return { id: id, nom: f.nom, question: f.question || '', taille: q ? q.taille : 'moyen', blocs: JSON.parse(JSON.stringify(f.app.onglets.reduce(function (l, o) { return l.concat(o.briques || []); }, []))) };
  }
  function ficheDe(b, id) {
    var blocs = b.blocs.map(function (x) {
      var y = Object.assign({}, x, { id: x.id || id + '-' + api.uid() });
      if (!y.titre) y.titre = y.suivi ? b.nom : api.majuscule((J.sources[y.source] || { nom: b.nom }).nom);
      if (y.suivi) { delete y.source; if (y.max) y.max = +y.max || 100; else if (/^(jauge|anneau)$/.test(y.type)) y.max = 100; } else { delete y.unite; delete y.max; }
      return y;
    });
    function chiffre(x) { return x.suivi ? Object.assign({}, x, { type: 'chiffre' }) : J.sources[x.source] && J.sources[x.source].formes.indexOf('chiffre') >= 0 ? x.source : null; }
    var c = blocs.reduce(function (a, x) { return a || chiffre(x); }, null), d = blocs.filter(function (x) { return x.type !== 'chiffre' && x.type !== 'bouton'; });
    if (!c && d[0] && J.sources[d[0].source]) c = sourcesDe(J.sources[d[0].source].app)[0] || null;
    return { id: id, nom: b.nom, question: b.question || 'Où j’en suis ?', widget: { chiffre: c, moyen: d[0] || null, grand: d.slice(0, 2) }, app: { onglets: [{ id: 'suivi', nom: b.nom, briques: blocs }] } };
  }
  /* Un changement direct, sans aperçu, qui se défait avec « annule » */
  function direct(titre, action) { J.v5(); refuser(true); var a = photo(), r = action(); empiler(titre, a); api.journal('entretien', titre); return r; }
  J.atelierWidget = {
    sources: function () { return Object.keys(J.sources).filter(function (k) { return !/^(projet|compteur|module)\./.test(k); }).map(function (k) { var x = J.sources[k]; return { id: k, nom: x.nom, formes: x.formes.slice() }; }); },
    formes: ['chiffre', 'jauge', 'anneau', 'courbe', 'barres', 'liste', 'cases', 'calendrier'].map(function (t) { return { id: t, nom: J.briques[t].nom }; }),
    brouillon: brouillon,
    apercu: function (el, b, taille) {
      var w = J.accueil.widget(ficheDe(b, 'apercu'), taille || b.taille); if (!w) return;
      var c = h('div', { class: 'ap ap-seul', style: '--l:' + w.l + ';--h:' + w.h }, w.el); w.el.tabIndex = -1; w.el.disabled = true; el.appendChild(c);
      requestAnimationFrame(function () { Array.prototype.forEach.call(c.querySelectorAll('.toile'), function (t) { t.dessiner(); }); w.ajuster(w.el); });
    },
    garder: function (b) {
      var neuf = !b.id, id = b.id || idLibre(b.nom);
      direct((neuf ? 'Widget créé : ' : 'Widget changé : ') + b.nom, function () {
        var v = J.v5(), q = place(id); v.fiches[id] = ficheDe(b, id); if (v.vues.indexOf(id) < 0) v.vues.push(id);
        if (q) q.taille = b.taille || q.taille; else v.accueil.unshift({ id: id, taille: b.taille || 'moyen' });
        v.fiches[id].app.onglets[0].briques.forEach(function (x) { if (x.suivi) { J.suivi(x).unite = x.unite || ''; } });
      });
      J.sauver(); return id;
    },
    supprimer: function (id) { var f = J.fiche(id); if (!f) return; direct('Widget supprimé : ' + f.nom, function () { jeterFiche(f); }); J.sauver(); },
    liste: miens
  };

  J.entretien = {
    comprendre: comprendre, garder: garder, refuser: refuser, annuler: annuler, exemples: EXEMPLES, estVerbe: function (t) { return VERBE.test(lire(t).n); }, cible: cible,
    enApercu: function () { return !!enCours; }, apercu: function () { return enCours; }, montre: function (id) { return !!enCours && enCours.montre.indexOf(id) >= 0; },
    pile: function () { return pile().slice(); }, changements: changements, defaire: function (x) { return defaire(x); },
    remettre: function (x) { sortirCorbeille(x); garder(); J.dire('Remis : ' + x.nom + '.'); },
    /* Pour de bon : le moteur oublie le projet et ses agents. Ses notes restent. */
    oublier: function (x) { var v = J.v5(); v.corbeille = v.corbeille.filter(function (y) { return y.id !== x.id; }); if (x.projet && x.projet.moteur) oublierProjet(x.projet); J.rafraichir(); },
    direct: direct,
    marquerApp: function (el, f) { if (!enCours) return; el.classList.toggle('en-apercu', true); var a = JSON.parse(enCours.avant.v5).fiches[f.id] || J.fichesDepart.find(function (x) { return x.id === f.id; }), ids = {}; (a ? a.app.onglets : []).forEach(function (o) { (o.briques || []).forEach(function (b) { ids[b.id] = b.titre; }); }); Array.prototype.forEach.call(el.querySelectorAll('.brique[data-brique]'), function (b) { var id = b.getAttribute('data-brique'), t = b.querySelector('h2'); if (!(id in ids) || (t && ids[id] && t.textContent !== ids[id])) { b.classList.add('apercu'); setTimeout(function () { b.scrollIntoView({ block: 'nearest' }); }, 40); } }); }
  };
})();
