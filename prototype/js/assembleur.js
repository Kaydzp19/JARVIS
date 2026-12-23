/* =====================================================================
   JARVIS · L'assembleur : « hologramme : texte libre » → un modèle
   ---------------------------------------------------------------------
   Sans IA : une table de mots-clés (ci-dessous) donne le modèle.
     1. le texte est mis en minuscules, sans accents ;
     2. chaque mot-clé trouvé donne 2 points à son modèle (1 point si seules
        les 5 premières lettres correspondent : « consommations », « températures ») ;
     3. le modèle qui a le plus de points gagne ;
     4. aucun point : le modèle le plus proche par défaut (Réseau en grappes)
        et une demande « Modèle manquant : <sujet> » part dans l'atelier,
        à l'étape « Demande ».
   Rapide : quelques centaines de comparaisons (bien moins de 100 ms).
   La scène s'ouvre sur #hologramme, avec « Modèle : <nom> » en tête.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;

  // modèle → mots-clés (sans accents)
  var TABLE = {
    anneau: ['diagnostic', 'jauge', 'jauges', 'ressources', 'charge', 'batterie', 'stockage', 'capacite', 'remplissage'],
    cadran: ['temperature', 'vitesse', 'pression', 'niveau', 'cadran', 'debit', 'frequence', 'bruit', 'compte-tours'],
    filament: ['evolution', 'courbe', 'electricite', 'consommation', 'poids', 'cours', 'prix', 'capital', 'tendance', 'sommeil', 'humeur', 'historique'],
    barres: ['depenses', 'depense', 'budget', 'comparaison', 'ventes', 'volume', 'categories', 'semaine', 'heures'],
    radar: ['objectifs', 'competences', 'equilibre', 'domaines', 'forces', 'scores', 'niveaux'],
    grappes: ['themes', 'theme', 'reseau', 'idees', 'liens', 'sujets', 'mots', 'contacts', 'communaute', 'nuage'],
    organigramme: ['equipe', 'agents', 'organisation', 'hierarchie', 'services', 'entreprise', 'famille', 'groupe'],
    assemblable: ['carte graphique', 'ordinateur', 'pc', 'moteur', 'pieces', 'piece', 'objet', 'montage', 'velo', 'clavier', 'machine', 'appareil'],
    ville: ['carte', 'ville', 'quartier', 'trajet', 'plan', 'lieux', 'rue', 'rues', 'itineraire'],
    galaxie: ['memoire', 'planetes', 'solaire', 'orbite', 'orbites', 'univers', 'etoiles', 'collection', 'galaxie'],
    silhouette: ['tete', 'visage', 'corps', 'dossier', 'silhouette', 'posture', 'buste'],
    chaleur: ['calendrier', 'habitudes', 'habitude', 'jours', 'mois', 'regularite', 'presence', 'serie', 'carnet'],
    frise: ['etapes', 'planning', 'journee', 'agenda', 'chronologie', 'parcours', 'projet', 'emploi du temps', 'histoire', 'frise'],
    flux: ['images', 'fichiers', 'tri', 'rangement', 'dossiers', 'documents', 'mails', 'courrier', 'classement'],
    nuit: ['cycle de nuit', 'travail de nuit', 'nocturne', 'reve', 'reves', 'digestion', 'pendant mon sommeil', 'nuit de la machine'],
    repartition: ['repartition', 'partage', 'parts', 'profil', 'profils', 'memoire vive', 'ram', 'gpu', 'empile', 'empilee']
  };
  var DEFAUT = 'grappes';

  function choisir(texte) {
    var t0 = performance.now();
    var n = ' ' + api.normal(texte).replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    var mots = n.trim().split(' ').filter(function (m) { return m.length >= 2; });
    var scores = {}, raisons = {}, premier = {};
    Object.keys(TABLE).forEach(function (id) {
      scores[id] = 0; premier[id] = Infinity;
      TABLE[id].forEach(function (k) {
        var ou = n.indexOf(' ' + k + ' ');
        if (ou >= 0) { scores[id] += 2; raisons[id] = raisons[id] || k; premier[id] = Math.min(premier[id], ou); return; }
        if (k.indexOf(' ') < 0 && k.length >= 4) mots.forEach(function (m) {
          if (m.length >= 5 && k.length >= 5 && m.slice(0, 5) === k.slice(0, 5)) { scores[id] += 1; raisons[id] = raisons[id] || k; premier[id] = Math.min(premier[id], n.indexOf(' ' + m + ' ')); }
        });
      });
    });
    var meilleur = null;
    // Le meilleur score gagne ; à égalité, le mot qui vient en premier dans la phrase (le sujet principal)
    Object.keys(scores).forEach(function (id) {
      if (scores[id] > 0 && (!meilleur || scores[id] > scores[meilleur] || (scores[id] === scores[meilleur] && premier[id] < premier[meilleur]))) meilleur = id;
    });
    return { modele: meilleur || DEFAUT, connu: !!meilleur, mot: meilleur ? raisons[meilleur] : null, ms: performance.now() - t0 };
  }

  /* Ajoute une demande à l'atelier (étape « Demande ») ; une seule fois par sujet */
  function demanderModele(sujet) {
    var d = api.d, titre = 'Modèle manquant : ' + sujet;
    if (!Array.isArray(d.atelier)) d.atelier = [];
    if (d.atelier.some(function (x) { return x.titre === titre; })) return false;
    d.atelier.unshift({ id: api.uid(), t: Date.now(), titre: titre, etape: 0 });
    api.journal('atelier', titre);
    return true;
  }

  /* « hologramme : texte » (sujet hors de la liste connue) → réponse courte */
  function ouvrir(sujet) {
    var c = choisir(sujet);
    var nouvelle = !c.connu && demanderModele(sujet);
    J.holoDemande = { sujet: sujet, modele: c.modele, connu: c.connu, mot: c.mot, ms: c.ms };
    J.chargerModele(c.modele).catch(function () {});
    if (J.vue() === 'hologramme') J.rafraichir(); else J.naviguer('#hologramme');
    var titre = J.titreModele(c.modele);   // connu avant le chargement du fichier du modèle
    if (c.connu) return 'Hologramme : ' + sujet + '. Modèle : ' + titre + '.';
    return 'Modèle le plus proche : ' + titre + '.' + (nouvelle ? ' Demande ajoutée à l’atelier.' : '');
  }

  J.vues.hologramme = {
    get titre() { return J.holoDemande ? api.majuscule(J.holoDemande.sujet) : 'Hologramme'; },
    rendre: function (el) {
      var q = J.holoDemande;
      if (!q) {
        api.page(el, { cote: [api.panneau('Hologramme', null, h('p', { class: 'phrase', style: 'margin:0 0 12px', text: 'Aucun hologramme demandé. Écris « hologramme : » puis un sujet.' }),
          h('button', { class: 'btn', type: 'button', text: 'Voir la galerie', onclick: function () { api.naviguer('#modeles'); } }))] });
        return;
      }
      var cadre = h('div', { class: 'galerie-cadre' });
      var scene = api.holo(q.sujet, cadre, { vue: 'Modèle' });
      // La description d'hologramme (format de docs/MODELES.md) : sans données, celles d'exemple du modèle
      J.afficherDescription(cadre, { modele: q.modele, titre: api.majuscule(q.sujet) }).then(function (def) { if (def && scene.vue) scene.vue('Modèle : ' + def.titre); });
      var info = h('div');
      J.chargerModele(q.modele).then(function (def) {
        info.appendChild(h('p', { class: 'phrase', style: 'margin:0 0 8px', text: 'Modèle : ' + def.titre + '.' }));
        info.appendChild(h('p', { class: 'texte-aide', style: 'margin:0 0 8px', text: q.connu ? 'Choisi grâce au mot « ' + q.mot + ' ».' : 'Aucun mot connu : le plus proche.' }));
        info.appendChild(h('p', { class: 'texte-aide', style: 'margin:0', text: 'Données d’exemple, inventées.' }));
      });
      var cote = [api.panneau('Modèle choisi', null, info)];
      if (!q.connu) cote.push(api.panneau('Atelier', 'Demande', h('p', { class: 'phrase', style: 'margin:0 0 12px', text: 'Modèle manquant : ' + q.sujet + '.' }),
        h('button', { class: 'btn', type: 'button', text: 'Voir l’atelier', onclick: function () { api.naviguer('#w-developpeur'); } })));
      cote.push(h('button', { class: 'btn discret', type: 'button', text: 'Galerie des modèles', onclick: function () { J.modeleChoisi = q.modele; api.naviguer('#modeles'); } }));
      api.page(el, { scene: scene, cote: cote });
    }
  };

  J.assembleur = { choisir: choisir, ouvrir: ouvrir, demanderModele: demanderModele, table: TABLE };
})();
