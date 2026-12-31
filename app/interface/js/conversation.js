/* =====================================================================
   JARVIS · La conversation
   ---------------------------------------------------------------------
   Une phrase est lue dans cet ordre :
     1. un réglage de la conversation (modèle, effort, projet, historique, fps) : js/ia.js ;
     2. ce qui se fait tout de suite, sans IA (noter, ouvrir, chercher, minuteur…) : comprendre(), ici ;
     3. ce qui change l'accueil ou une mini-app : l'agent d'entretien (js/entretien.js), avec aperçu ;
     4. tout le reste part à l'IA (application → coeur/) : la réponse s'écrit au fur et à mesure.
   STOP coupe la voix, la réponse et les actions tout de suite.
   Une réponse : { texte, actions: [{ texte, phrase | aller | note, plein }], exemples: [phrases], promesse }
   Un message de l'IA garde aussi : ia (qui a répondu), faits (ce qu'elle a fait), sources, prive, panne.
   Les réponses sont toujours affichées en texte brut.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, Pont = window.Pont;
  var $ = function (id) { return document.getElementById(id); };

  /* Lit une heure écrite « 18h », « 18h30 », « 18:30 » */
  function lireHeure(hh, mm) {
    var a = parseInt(hh, 10), b = parseInt(mm || '0', 10);
    if (isNaN(a) || a > 23 || b > 59) return '';
    return (a < 10 ? '0' : '') + a + ':' + (b < 10 ? '0' : '') + b;
  }

  /* « appeler demain à 18h » → { titre: 'Appeler', heure: '18:00', jour: … } */
  function lireTache(reste) {
    var heure = '', jour = api.auj(); reste = String(reste).trim();
    if (/\bdemain\b/i.test(reste)) { jour = api.auj(1); reste = reste.replace(/\s*\bdemain\b\s*/i, ' ').trim(); }
    var mh = reste.match(/(?:\s+(?:à|a|vers))?\s+(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*$/i);
    if (mh) { heure = lireHeure(mh[1], mh[2]); if (heure) reste = reste.slice(0, mh.index).trim(); }
    return { titre: api.majuscule(reste), heure: heure, jour: jour };
  }
  J.lireTache = lireTache;
  function ici() { return J.contexte(); }
  function projetDe(f) { return f && api.d.projets.find(function (p) { return p.id === f.id; }); }

  /* Une tâche : dans le projet nommé ou ouvert, sinon dans Journée */
  function ajouterTache(texte) {
    var f = ici(), m = texte.match(/^(.+?)\s+(?:au projet|dans le projet|dans|à|a|au)\s+(.+)$/i), autre = m && !/^\d/.test(m[2]) && J.entretien.cible(m[2]);
    if (autre && (projetDe(autre) || autre.id === 'journee')) { f = autre; texte = m[1]; }
    var p = projetDe(f), x = lireTache(texte);
    if (!x.titre) return { texte: 'Écris la tâche après « ajoute une tâche ».' };
    if (p) { J.entretien.direct('Étape ajoutée à ' + p.nom, function () { p.taches.push({ id: api.uid(), titre: api.couper(texte.charAt(0).toUpperCase() + texte.slice(1), 120), faite: false }); }); return { texte: 'Ajouté à ' + p.nom + ' : ' + api.majuscule(texte) + '.', actions: [{ texte: 'Ouvrir ' + p.nom, aller: '#a-' + p.id }] }; }
    J.entretien.direct('Tâche ajoutée : ' + x.titre, function () { api.creerTache(x); });
    return { texte: 'Tâche ajoutée' + (x.jour !== api.auj() ? ' pour demain' : '') + (x.heure ? ' à ' + x.heure : '') + ' : ' + x.titre + '.' };
  }
  /* Une note : dans le projet choisi, sinon dans le dossier nommé, sinon dans « Libre ». Le moteur écrit le vrai fichier. */
  function ajouterNote(texte, dossier) {
    if (!J.brique('memoire')) return J.eteint('Mémoire');
    var p = !dossier && projetDe(ici());
    return { promesse: api.enregistrerNote({ texte: texte, branche: p ? p.branche : dossier ? api.majuscule(dossier) : 'Libre' }).then(function (x) {
      return x.etat === 'fait' ? { texte: 'Note rangée dans ' + api.nomBranche('b:' + x.chemin.split('/').slice(0, -1).join('/')) + '.', actions: [{ texte: 'Ouvrir la note', note: x.chemin }] } : { texte: x.message };
    }) };
  }
  /* « course 30 min » → une séance dans Forme */
  function ajouterSeance(texte) {
    if (!J.brique('sante')) return J.eteint('Forme');
    var m = texte.match(/^(.*?)[\s,]*(\d+)\s*(h|min|mn|minutes?)?\s*(\d{1,2})?\s*$/i), nom = m && m[1].trim(), min = m ? /^h$/i.test(m[3] || '') ? +m[2] * 60 + (+m[4] || 0) : +m[2] : 0;
    if (!nom || !(min > 0 && min < 1000)) return { texte: 'Écris le sport et les minutes. Par exemple : « séance : course 30 min ».' };
    return { promesse: Pont.appeler('vie_ordre', { ordre: { quoi: 'seance_ajouter', nom: api.majuscule(nom), minutes: min, jour: api.auj() } }).then(function () { J.moteur.lire('vie'); return { texte: 'Séance notée : ' + api.majuscule(nom) + ', ' + min + ' min.', actions: [{ texte: 'Ouvrir Forme', aller: '#a-forme' }] }; }) };
  }
  /* « fais le point » : les chiffres des mini-apps allumées, lus à l'instant, sans IA */
  function lePoint() {
    var l = J.fiches().filter(function (f) { return f.widget && J.widgetPossible(f.id) && !f.compteur; });
    var pretes = J.outilsSources.attente().length + api.d.taches.filter(function (t) { return !t.faite; }).length;
    if (!l.length && !pretes) return { texte: 'Rien n’est allumé pour l’instant : il n’y a rien à résumer. Allume une brique dans l’Atelier.', actions: [{ texte: 'Ouvrir le Catalogue', aller: '#a-atelier/catalogue', plein: true }] };
    var lire = ['vie', 'monde', 'revisions', 'nuit', 'x', 'trading', 'entreprise', 'a_valider', 'propositions', 'mesure', 'documents'].filter(J.moteur.ouvert).map(function (k) { return J.moteur.lire(k); }).concat(J.brique('suivis') ? [J.coque.source('suivis').lire()] : []);
    return { etat: 'recherche', promesse: Promise.race([Promise.all(lire), new Promise(function (ok) { setTimeout(ok, 4000); })]).then(function () {
      var dit = [], rien = [], attend = J.outilsSources.attente().map(function (x) { return '– ' + api.majuscule(x.texte) + (x.detail ? ' (' + x.detail + ')' : ''); });
      l.forEach(function (f) {
        var c = typeof f.widget.chiffre === 'object' && f.widget.chiffre ? J.donnees_brique(f.widget.chiffre, f) : J.sources[f.widget.chiffre] ? J.sources[f.widget.chiffre].lire(api, f, {}) || {} : { rien: true };
        if (c.rien || c.valeur == null || c.valeur === '') { rien.push(f.nom); return; }
        dit.push('– ' + f.nom + ' : ' + (typeof c.valeur === 'number' ? api.nombre(c.valeur, 1) : c.valeur) + (c.unite ? ' ' + c.unite : '') + (c.texte ? ' (' + String(c.texte).replace(/\.$/, '') + ')' : ''));
      });
      return { actions: attend.length ? [{ texte: 'Voir ce qui attend', aller: '#a-controle', plein: true }] : [], texte: (attend.length ? 'Ça attend ton accord :\n' + attend.join('\n') + '\n\n' : '') + (dit.length ? 'Où tu en es :\n' + dit.join('\n') : attend.length ? 'Rien d’autre à signaler.' : 'Rien à signaler.') + (rien.length ? '\n\nRien pour l’instant dans : ' + rien.join(', ') + '.' : '') };
    }) };
  }

  function declencheur(phrase) {
    function net(x) { return api.normal(String(x || '')).replace(/\s+/g, ' ').replace(/[.!? ]+$/, '').trim(); }
    var p = net(phrase), v = J.moteur.v; if (!p) return false;
    return [].concat((v.automates && v.automates.liste || []).filter(function (r) { return r.active; }).map(function (r) { return r.quand; }), (v.entreprise && v.entreprise.agents || []).filter(function (a) { return !a.pause; }).map(function (a) { return a.declencheur; })).some(function (q) { return q && q.genre === 'phrase' && net(q.texte) === p; });
  }
  function comprendre(phrase) {
    var t = J.commandeFr(phrase.trim()), n = api.normal(t).replace(/[’]/g, "'"), m;
    // un aperçu attend ta réponse : l'agent d'entretien d'abord
    if (J.entretien.enApercu()) {
      if (/^(oui|ok|okay|d'accord|garde|garder|je garde|valide|parfait|super|c'est bon|vas y|vas-y|non|nan|pas ca|annule|annuler|laisse|refuse)\b/.test(n)) return J.entretien.comprendre(t);
      J.entretien.refuser(true); // une autre demande : l'aperçu est abandonné
    }
    if (/^(stop|arrete|arrete tout|tais[- ]toi|silence|chut)[ !.]*$/.test(n)) { J.stop(); return { texte: 'Arrêté.' }; }
    // Une phrase choisie par Kayd pour une routine ou un agent passe avant les phrases de JARVIS (sauf « stop » et « annule ») : le moteur la reconnaît
    if (!/^annule/.test(n) && declencheur(phrase)) return { moteur: true };
    if ((m = J.ia.commande(t))) return m;
    if (/^(annule|annuler|defais|reviens? en arriere|retour arriere)( (ca|tout ca|le dernier changement|la derniere (action|chose)))?[ !.]*$/.test(n)) return { promesse: Promise.resolve(J.entretien.annuler()) };
    if (/^(fais|faire|donne[- ]moi|dis[- ]moi)? ?(le|un) point( (du jour|sur (tout|ma journee)))?[ !.]*$/.test(n)) return lePoint();
    if (/^diagnostic[ .!]*$/.test(n)) { J.diagnostic(); return { texte: 'Je vérifie tout.', visuel: true }; }

    // note : texte   |   note sport : texte   |   ajoute une note : texte
    if ((m = t.match(/^note(?:\s+([^:]+?))?\s*:\s*([\s\S]*)$/i))) return m[2].trim() ? ajouterNote(m[2].trim(), m[1] && m[1].trim()) : { texte: 'Écris le texte après « note : ».' };
    if ((m = t.match(/^(?:ajoute|écris|ecris|prends|crée|cree)\s+(?:une |en )?note\s*:?\s*([\s\S]*)$/i))) return m[1].trim() ? ajouterNote(m[1].trim()) : { texte: 'Écris le texte après « ajoute une note ».' };
    // tâche : texte à 18h   |   ajoute une tâche texte
    if ((m = t.match(/^(?:(?:ajoute|ajouter|crée|cree|mets|rajoute)(?:-moi| moi)?\s+(?:une |la )?(?:nouvelle )?)?(?:t[aâ]che|etape|étape)\s*:?\s*([\s\S]*)$/i))) return ajouterTache(m[1].trim());
    if ((m = t.match(/^(?:il faut|je dois|rappelle-moi de|rappelle moi de)\s+([\s\S]+)$/i))) return ajouterTache(m[1].trim());
    // minuteur 10 min
    if ((m = n.match(/^minuteur\s+(\d+(?:[.,]\d+)?)\s*(s|sec|secondes?|mn|min|minutes?|m|h|heures?)?\b/))) {
      var nb = parseFloat(m[1].replace(',', '.')), u = m[2] || 'min';
      var ms = /^s/.test(u) ? nb * 1000 : /^h/.test(u) ? nb * 3600000 : nb * 60000;
      if (!(ms >= 1000) || ms > 86400000) return { texte: 'Durée possible : de 1 seconde à 24 heures.' };
      J.entretien.direct('Minuteur de ' + api.dureeLisible(ms), function () { api.creerMinuteur({ type: 'minuteur', duree: ms, fin: Date.now() + ms }); });
      return { texte: 'Minuteur lancé : ' + api.dureeLisible(ms) + '.' };
    }
    // rappel 18h30 : texte
    if ((m = t.match(/^rappel\s+(?:à\s+|a\s+)?(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*:?\s*([\s\S]*)$/i))) {
      var hr = lireHeure(m[1], m[2]);
      if (!hr) return { texte: 'Heure non comprise. Exemple : rappel 18h30 : texte.' };
      var fin = new Date(); fin.setHours(+hr.slice(0, 2), +hr.slice(3), 0, 0);
      if (fin.getTime() <= Date.now()) fin.setDate(fin.getDate() + 1);
      J.entretien.direct('Rappel de ' + hr, function () { api.creerMinuteur({ type: 'rappel', texte: m[3].trim(), fin: fin.getTime() }); });
      return { texte: 'Rappel prévu à ' + hr + '.' };
    }
    // cherche mot (dans un projet choisi : seulement ses notes). Un fichier : c'est l'IA qui cherche sur les disques.
    if ((m = t.match(/^(?:cherche|chercher|recherche)\s+(?!(?:le |la |les |un |mon |ma |mes )?(?:fichier|document|dossier)|sur (?:internet|le web|le net))([\s\S]+)$/i))) {
      if (!J.brique('memoire')) return J.eteint('Mémoire');
      return { etat: 'recherche', promesse: api.chercherNotes(m[1].trim()).then(function (tout) {
        var pr = ici(), siennes = J.ia.notesDe(pr), res = tout.filter(function (x) { return !pr || siennes.some(function (y) { return y.id === x.id; }); }), ids = res.map(function (x) { return x.id; });
        J.sphereVue.recherche(ids); if (J.reseauVue) J.reseauVue.recherche(ids);
        return { texte: (ids.length ? api.pluriel(ids.length, 'note trouvée', 'notes trouvées') : 'Rien trouvé') + (pr ? ' dans ' + pr.nom : '') + '.', actions: res.slice(0, 5).map(function (x) { return { texte: api.couper(x.titre, 34), note: x.id }; }) };
      }) };
    }
    // hologramme : sujet   |   montre-moi … en hologramme
    if ((m = t.match(/^(?:(?:fais|montre|crée|cree|génère|genere|ouvre)(?:-moi| moi)?\s+(?:un |l'|l’)?)?hologramme\s*:?\s*(?:de |du |des |d'|d’|sur )?\s*([\s\S]*?)[ .!]*$/i)) || (m = t.match(/^(?:montre|affiche|projette|mets)(?:-moi| moi)?\s+([\s\S]+?)\s+en hologramme[ .!]*$/i))) {
      if (!J.brique('hologrammes')) return J.eteint('Hologrammes');
      if (!m[1].trim()) return { texte: 'Un hologramme de quoi ?', exemples: ['hologramme : système solaire', 'hologramme : volcan', 'hologramme : mon PC'] };
      J.attenteVisuel.jusqua = Date.now() + 120000;
      return { promesse: J.hologramme(m[1]), prive: true, visuel: true };
    }
    // Secrétaire, …   |   équipe : …
    var ordre = J.ordreEquipe && J.ordreEquipe(t);
    if (ordre) return { promesse: ordre };
    // mémoire galaxie | silhouette | réseau | sphère
    if ((m = n.match(/^(?:vue |ouvre (?:la )?)?memoire\s+(?:en\s+|vue\s+)?(sphere|reseau|galaxie|silhouette)$/))) {
      if (!J.brique('memoire')) return J.eteint('Mémoire');
      J.vues.memoire.vue(m[1]);
      if (J.vue() !== 'memoire') J.naviguer('#memoire'); // tout de suite : la réponse s'écrit dans le fil, à côté
      return { texte: 'Mémoire en vue ' + { sphere: 'sphère', reseau: 'réseau', galaxie: 'galaxie de points', silhouette: 'silhouette' }[m[1]] + '.' };
    }
    // bilan du matin | bilan du soir
    if ((m = n.match(/^bilan du (matin|soir)$/))) {
      if (!J.brique('carnet')) return J.eteint('Carnet');
      var champId = /* langue:non */m[1] === 'matin' ? 'carnet-sommeil' : 'carnet-soir'/* langue:oui */;
      J.naviguer('#a-carnet');
      setTimeout(function () { var c = $(champId); if (c) { c.scrollIntoView({ block: 'center' }); c.focus({ preventScroll: true }); } }, 400);
      return { texte: m[1] === 'matin' ? 'Bilan du matin : à toi.' : 'Bilan du soir : à toi.', visuel: true };
    }
    // séance : course 30 min
    if ((m = t.match(/^s[ée]ance\s*:\s*([\s\S]+)$/i))) return ajouterSeance(m[1].trim());
    // profil jeu
    if ((m = n.match(/^(?:profil|mode) (?:du pc )?(nuit|jeu|mixte|normal|automatique)[ .!]*$/))) {
      if (m[1] === /* langue:non */'automatique'/* langue:oui */) m[1] = /* langue:non */'normal'/* langue:oui */;
      if (!J.brique('profils')) return J.eteint('Profils du PC');
      return { promesse: Pont.appeler('profil_changer', { profil: m[1] }).then(function (l) { return J.direProfil(m[1], l); }) };
    }
    // ouvre forme   |   ouvre la sphère   |   ouvre la note X
    if ((m = n.match(/^(?:ouvre|ouvrir|affiche|montre|va sur|va dans)(?:-moi| moi)?\s+(?:la |le |les |l'|mes |mon |ma )?(.+)$/)) && !/^(reglages?|parametres?|preferences?|corbeille)$/.test(m[1].trim())) {
      var c = m[1].trim(), aller = null, nom = '';
      if (/^(sphere|memoire en 3d)/.test(c)) { if (!J.brique('memoire')) return J.eteint('Mémoire'); aller = '#memoire'; nom = 'la sphère'; }
      else if (/^(historique|conversation)/.test(c)) { J.dialogue.historique('conversations'); return { muet: true, reglage: true }; }
      else if (/^catalogue/.test(c)) { aller = '#a-atelier/catalogue'; nom = 'le Catalogue'; }
      else if (/^(agents?|equipe|orchestrateur|qui fait quoi|regles? d.auto)$/.test(c)) { aller = '#a-equipe'; nom = 'ton équipe'; }
      else if (/^aide$/.test(c)) { aller = '#aide'; nom = 'l’aide'; }
      else if (/^accueil$/.test(c)) { J.allerAccueil(); return { texte: 'Accueil.' }; }
      else if (/^hologrammes?$/.test(c)) { if (!J.brique('hologrammes')) return J.eteint('Hologrammes'); aller = '#hologramme'; nom = 'les hologrammes'; }
      else {
        var fi = J.fiches(), f0 = fi.find(function (x) { return api.normal(x.nom) === c && J.atteignable(x.id); }) || fi.find(function (x) { return api.normal(x.nom) === c; }), ferme = '';
        if (!f0) fi.some(function (x) { return x.app.onglets.reduce(function (l, o) { return l.concat(o, o.sous || []); }, []).some(function (o) {
          if (api.normal(o.nom).replace(/’/g, "'") !== c) return false;
          if (!J.ongletsDe(x).some(function (y) { return y.id === o.id; })) { ferme = ferme || o.nom; return false; }
          aller = o.aller || '#a-' + x.id + '/' + o.id; nom = o.nom; return true;
        }); });
        if (!aller && ferme) return J.eteint(ferme);
        if (!f0 && !aller && (m = c.match(/^note (.+)$/)) && J.brique('memoire')) return { visuel: true, promesse: api.chercherNotes(m[1]).then(function (l) { if (!l[0]) return 'Aucune note ne ressemble à ça.'; J.ouvrirNote(l[0].id); return 'Voici « ' + l[0].titre + ' ».'; }) };
        if (!f0 && !aller) f0 = J.entretien.cible(c);
        if (f0 && !J.atteignable(f0.id)) return J.eteint(f0.nom);
        if (f0) { aller = '#a-' + f0.id; nom = f0.nom; }
      }
      if (!aller) return null; // un fichier, un site, une application : l'IA s'en charge
      J.naviguer(aller);
      return { texte: 'Voici ' + nom + '.', visuel: true };
    }
    if (/^qui travaille/.test(n)) {
      var noms = J.outilsSources.agents().filter(function (x) { return x.etat === 'travail' || x.etat === 'attente'; }).map(function (x) { return x.nom + (x.etat === 'attente' ? ' (attend ton accord)' : ''); });
      return { texte: noms.length ? 'Au travail : ' + noms.join(', ') + '.' : 'Personne ne travaille en ce moment.' };
    }
    if (/^mes (mails|courriels|messages)$/.test(n)) { if (!J.brique('mails')) return J.eteint('Mails'); J.naviguer('#a-mails'); return { texte: 'Voici tes mails.', visuel: true }; }
    if (/^(bonjour|salut|hello|coucou|bonsoir)\b/.test(n)) {
      var p = api.d.prenom;
      return { texte: (/^bonsoir/.test(n) ? 'Bonsoir' : 'Bonjour') + (p ? ' ' + p : '') + '. ' + J.accueil.phraseDuJour() };
    }
    if (/^(aide|help|\?)$/.test(n) || /^(que|qu'est-ce que tu|qu'est ce que tu) (sais|peux)/.test(n)) { J.naviguer('#aide'); return { texte: J.texteAide(), visuel: true }; }
    if (/^merci\b/.test(n)) return { texte: 'Avec plaisir.' };
    return null;
  }
  /* 1. tout de suite, 2. l'agent d'entretien, 3. null : c'est pour l'IA */
  function repondre(phrase) {
    phrase = J.commandeFr(phrase);
    var r = comprendre(phrase); if (r) return r.moteur ? null : r;
    r = J.entretien.comprendre(phrase);
    // « supprime mon fichier… », « mets la musique » : l'agent d'entretien n'y connaît rien, l'IA peut-être
    return r && r.inconnu && J.aUnModele() ? null : r;
  }

  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var bus = function (type, details) { if (J.activite) J.activite.emettre(type, details); };

  function ajouter(m) { var c = api.d.conversation; c.push(m); if (c.length > 300) c.splice(0, c.length - 300); return m; }
  function titrer(phrase, m) { var c = J.dialogue.courante(); if (!c.titre) c.titre = api.majuscule(api.couper(phrase, 52)); c.t = m.t; J.dialogue.suivre(); }
  var parler = null; // lit la réponse à voix haute, phrase par phrase (widgets/voix.js)

  function envoyer(phrase, voix) {
    var d = api.d;
    phrase = String(phrase || '').trim();
    if (!phrase) return;
    if (enCours) { // une réponse arrive : seul « stop » passe
      if (/^(stop|arrete|tais[- ]toi|silence|chut)\b/.test(api.normal(phrase))) { J.stop(); return; }
      J.dire('JARVIS répond encore. « Stop » pour l’arrêter.'); return false;
    }
    finirEcriture(); J.dialogue.fermer();
    var fil = d.conversation, toi = { qui: 'toi', t: Date.now(), texte: phrase }, vue = J.vue(), r, m = { qui: 'jarvis', t: Date.now(), texte: '' };
    fil.push(toi);
    parler = J.lecture ? J.lecture(!!voix) : null; if (voix) m.voix = true;
    // Si la réponse ouvre une page, la conversation garde un bouton pour y retourner
    J.attenteVisuel = { message: m, jusqua: Date.now() + 1500 };
    try { r = repondre(phrase); } catch (e) { console.error(e); r = { texte: 'Je n’ai pas pu faire ça.' }; }
    // Une autre conversation s'est ouverte (projet, nouvelle) : la phrase va dans celle-là
    if (d.conversation !== fil) { if (fil.indexOf(toi) >= 0) fil.splice(fil.indexOf(toi), 1); if (!r || !r.muet) d.conversation.push(toi); }
    else if (r && r.muet) fil.splice(fil.indexOf(toi), 1);
    if (r && r.muet) { api.rafraichir(); return; }
    bus('question', { texte: phrase, commande: !!r });
    // Demandé depuis l'aide, les réglages ou une mini-app : la réponse s'affiche dans la conversation
    if (vue === J.vue() && vue !== 'conversation' && !(r && r.visuel)) J.parler();
    if (!r) { J.attenteVisuel = null; titrer(phrase, m); demanderIa(m, {}); return; }
    toi.commande = m.commande = true; // l'IA n'a pas besoin de relire les commandes
    if (r.prive) toi.prive = m.prive = true;
    titrer(phrase, m); ajouter(m);
    function poser(x) {
      if (typeof x === 'string') x = { texte: x };
      m.texte = String(x.texte || ''); ['actions', 'exemples', 'panne'].forEach(function (k) { if (x[k]) m[k] = x[k]; });
      if (parler) parler(m.texte, true);
      ecrire(m, 60); api.rafraichir();
    }
    if (!r.promesse) { poser(r); return; }
    if (r.etat === 'recherche') J.etat('recherche', 2000);
    penser(m, 'Je regarde'); api.rafraichir();
    r.promesse.then(function (x) { finPensee(m); poser(x || 'C’est fait.'); }, function (e) { finPensee(m); poser({ texte: String(e), panne: true }); });
  }
  J.envoyer = envoyer; J.repondre = repondre;

  /* Pendant la réflexion : ce que JARVIS fait, en quelques mots */
  J.pensee = null;
  function penser(m, texte) {
    if (J.pensee && J.pensee.message === m) { J.pensee.texte = texte; var e = $('pense-texte'); if (e) e.textContent = texte; J.dialogue.etat(); return; }
    J.pensee = { message: m, texte: texte };
  }
  function finPensee(m) { if (!J.pensee || (m && J.pensee.message !== m)) return; J.pensee = null; J.dialogue.rendreFil(); J.dialogue.etat(); }

  /* =================================================================
     L'IA : la question part au moteur, la réponse arrive morceau par morceau
     ================================================================= */
  var enCours = null; // le message que l'IA écrit
  /* Ce que l'IA relit : seulement les vrais échanges, 20 messages au plus */
  function historique(jusqua) {
    var l = api.d.conversation, fin = l.indexOf(jusqua), res = [];
    for (var i = (fin < 0 ? l.length : fin) - 1; i >= 0 && res.length < 20; i--) {
      var x = l[i];
      if (!x.commande && !x.panne && !x.refusLocal && !x.enJeu && !x.sansModele && x.texte) res.unshift({ kayd: x.qui === 'toi', texte: x.texte, prive: !!x.prive, intime: !!x.intime });
    }
    while (res.length && !res[0].kayd) res.shift();
    return res;
  }
  /* plus : { claude: vrai (refaire avec Claude), local: vrai (répondre en local) } */
  function demanderIa(m, plus) {
    var r = J.ia.reglages(), messages = historique(m), debut = null, eff = J.ia.effort(r.effort).nom;
    ['faits', 'sources', 'actions', 'exemples', 'ia', 'refaire', 'panne', 'refusLocal', 'sansModele', 'corrige', 'taches', 'carte', 'confie', 'enJeu'].forEach(function (k) { delete m[k]; });
    m.texte = ''; m.t = Date.now(); m.faits = []; m.sources = [];
    if (api.d.conversation.indexOf(m) < 0) ajouter(m);
    enCours = m; J.stoppe = false; majStop();
    J.sphereVue.effort(r.effort);
    J.etat('recherche', 600000); // jusqu'au premier mot
    penser(m, 'Je réfléchis'); J.dialogue.suivre(); api.rafraichir();
    function dire(e) { m.texte += (m.texte ? '\n' : '') + e; }
    Pont.suivre('demander', { demande: { messages: messages, modele: r.modele, effort: r.effort, projet: J.ia.projetMoteur(), voix: !!m.voix, avec_claude: !!plus.claude, local_force: !!plus.local, insister: !!plus.insister } }, function (e) {
      if (enCours !== m) return;
      if (e.type === 'debut') { // un deuxième « debut » : un autre modèle prend la suite
        debut = e; m.texte = ''; m.ia = { nom: e.modele, local: !!e.local, auto: r.modele === 'auto' && !plus.local && !plus.claude, raison: e.raison || '', effort: eff };
        J.messageEnEcriture = null; J.etat('recherche', 600000); penser(m, 'Je réfléchis'); J.dialogue.rendreFil();
      } else if (e.type === 'morceau') {
        if (!m.texte) { J.messageEnEcriture = m; J.etat('reponse', 600000); bus('reponse', {}); J.pensee = null; m.texte = e.texte; J.dialogue.rendreFil(); J.dialogue.etat(); } else m.texte += e.texte;
        var mot = e.texte.replace(/[^0-9A-Za-zÀ-ÿ]/g, ''); if (mot) bus('mot', { mot: mot, longueur: Math.min(12, mot.length) });
        if (parler) parler(m.texte, false);
        redessiner();
      } else if (e.type === 'sources') {
        m.prive = true; // écrit d'après les notes : ne partira jamais dans le cloud
        m.sources = e.fini ? e.sources.filter(function (s) { return e.utilisees.indexOf(s.numero) >= 0; }).map(function (s) { return { numero: s.numero, chemin: s.chemin, titre: s.titre }; }) : [];
        bus('sources', { fini: e.fini, activation: J.activite.chemin(e.sources, e.fini ? e.utilisees : null) });
        if (!e.fini) penser(m, 'Je relis tes notes');
      } else if (e.type === 'action') {
        m.faits.push({ nom: e.nom, etat: e.etat, message: e.message, annulable: e.annulable });
        bus('action', {}); J.etat('recherche', 600000); if (!m.texte) penser(m, e.message ? api.couper(e.message, 60) : 'J’agis');
        if (J.mains) J.mains.rafraichir(); J.moteur.lire('a_valider'); J.moteur.lire('annulables');
      } else if (e.type === 'taches') { m.taches = e.ids; J.entreprise.suivre(e.ids); bus('action', {}); // l'Orchestrateur a confié : ça avance derrière
      } else if (e.type === 'proposition') { m.carte = e.id; J.moteur.lire('entreprise');
      } else if (e.type === 'commande') { m.aFaire = e.phrase; penser(m, 'Je m’en occupe');
      } else if (e.type === 'essai') { if (!m.texte) penser(m, 'J’essaie autrement'); }
      else if (e.type === 'refus_local') {
        m.refusLocal = true; m.texte = e.raison + ' Rien n’est parti. Je peux répondre avec un modèle de ton PC.';
        m.actions = [{ texte: 'Répondre en local', phrase: 'réponds en local', plein: true }, { texte: 'Passer en local', phrase: 'passe en local' }]; finir(m);
      } else if (e.type === 'en_jeu') { // l'IA du PC a rendu la carte : Kayd décide
        m.enJeu = true; m.texte = e.message;
        m.actions = [{ texte: 'Répondre quand même', phrase: 'réponds quand même', plein: true }, { texte: 'L’état du PC', aller: '#a-machine/etat' }]; finir(m);
      } else if (e.type === 'sans_modele') {
        m.sansModele = true; m.texte = 'Je n’ai pas encore de modèle pour répondre à ça. Branches-en un : c’est gratuit sur ton PC.';
        m.actions = [{ texte: 'Ouvrir Modèles', aller: '#a-modeles', plein: true }]; m.exemples = ['ajoute une tâche appeler à 18h', 'minuteur 10 min', 'aide']; finir(m); J.ia.lire();
      } else if (e.type === 'fin') {
        var i = m.ia || (m.ia = { nom: e.modele, effort: eff });
        i.nom = e.modele === 'code' ? 'Sans IA' : e.modele || i.nom; i.ms = e.ms; if (debut && debut.raison === /* langue:non */'déjà répondu'/* langue:oui */) i.deja = true;
        if (e.sensible) { i.prive = true; m.prive = true; } m.intime = !!e.intime;
        m.refaire = !!e.claude_possible && !/^claude|^code$/i.test(e.modele);
        if (m.aFaire) obeir(m); else finir(m);
      } else if (e.type === 'panne') { m.panne = true; dire(e.message); finir(m); }
    }).catch(function (e) { if (enCours === m) { m.panne = true; dire(String(e)); finir(m); } });
  }
  /* Une commande de JARVIS, écrite par l'Orchestrateur : la même route que si Kayd l'avait écrite, sans jamais repasser par l'IA */
  function obeir(m) {
    var p = m.aFaire, r = null; delete m.aFaire; m.refaire = false;
    J.attenteVisuel = { message: m, jusqua: Date.now() + 1500 };
    try { r = repondre(p); } catch (e) { console.error(e); }
    function poser(x) {
      x = !x ? { texte: 'Je n’ai pas su faire « ' + p + ' ». Dis-le autrement.' } : typeof x === 'string' ? { texte: x } : x;
      m.texte = x.muet ? 'C’est fait.' : String(x.texte || 'C’est fait.'); ['actions', 'exemples', 'panne'].forEach(function (k) { if (x[k]) m[k] = x[k]; });
      if (x.prive) m.prive = true; finir(m);
    }
    if (r && r.promesse) r.promesse.then(function (x) { poser(x || 'C’est fait.'); }, function (e) { poser({ texte: String(e), panne: true }); }); else poser(r);
  }
  function finir(m) {
    if (parler && !J.stoppe) parler(m.texte, true);
    m.texte = m.texte.trim(); if (!m.texte && !m.faits.length) m.texte = J.stoppe ? 'Arrêté.' : 'Je n’ai rien à répondre.';
    enCours = null; J.messageEnEcriture = null; J.pensee = null;
    var c = J.dialogue.courante(); if (m.ia) c.modele = m.ia.nom;
    J.etat('veille', 10); bus('fin-reponse', {}); J.sauver(); J.dialogue.rendreFil(); J.dialogue.etat(); J.redessinerDoux(); // la page ouverte attend que Kayd ait fini d'écrire
  }
  var dessinDemande = false;
  function redessiner() {
    if (dessinDemande || document.hidden) return; dessinDemande = true;
    requestAnimationFrame(function () { dessinDemande = false; var els = document.querySelectorAll('.msg-ecriture'); for (var k = 0; k < els.length; k++) J.remplirEcriture(els[k]); J.dialogue.suivreBas(); });
  }
  J.refaireAvecClaude = function (m) { if (!enCours) { parler = null; demanderIa(m, { claude: true }); } };
  J.repondreEnJeu = function (m) { if (enCours) return; J.parler(); demanderIa(m, { insister: true }); };
  J.repondreEnLocal = function (m) { if (enCours) return; J.parler(); demanderIa(m, { local: true }); };
  J.annulerAction = function (a) {
    Pont.appeler('annuler', { numero: a.annulable }).then(function (r) {
      if (r.etat === 'fait') a.annulee = true;
      a.message += ' ' + r.message; api.rafraichir(); J.moteur.lire('annulables');
    }, function (e) { J.dire(String(e), 9000); });
  };

  /* --- STOP : coupe la voix, la réponse et les actions --- */
  function majStop() { var b = $('btn-stop'); b.textContent = J.stoppe ? 'Reprendre' : 'Stop'; b.classList.toggle('stoppe', !!J.stoppe); J.appliquerEtat(); }
  // L'écran s'arrête au clic ; le moteur le confirme juste après par « stop »
  function arreterIci() { J.stoppe = true; parler = null; if (enCours) { enCours.panne = !enCours.texte; finir(enCours); } majStop(); }
  J.stop = function () { finirEcriture(); if (enCours) arreterIci(); Pont.appeler('voix_taire').catch(function () {}); return Pont.appeler('arreter').catch(function (e) { J.dire(String(e), 9000); }); };
  Pont.ecouter('stop', function () { arreterIci(); J.dire('Tout est arrêté. Écris un message, ou touche « Reprendre ».', 8000); });

  /* --- Écriture mot par mot (35 ms par mot ; un clic affiche tout ; mouvement réduit : tout de suite) --- */
  var ecriture = null; // { message, mots, i, minuterie }
  J.messageEnEcriture = null; J.texteEcrit = '';
  /* Remplit un élément avec la réponse en cours : la partie écrite, puis le reste en transparent
     (la place de tout le texte est prise dès le début : rien ne bouge pendant l'écriture) */
  J.remplirEcriture = function (el) {
    var m = J.messageEnEcriture, ecrit = J.texteEcrit || '', reste = m ? String(m.texte).slice(ecrit.length) : '';
    if (!ecriture) { el.textContent = m ? J.lier(m.texte) : ''; return; } // l'IA écrit : le texte arrive tout seul
    if (el.childNodes.length !== 2 || el.firstChild.nodeType !== 1) {
      el.textContent = '';
      el.appendChild(document.createElement('span'));
      var r = document.createElement('span'); r.className = 'a-ecrire'; r.setAttribute('aria-hidden', 'true'); el.appendChild(r);
    }
    el.firstChild.textContent = J.lier(ecrit); el.lastChild.textContent = J.lier(reste);
  };
  function ecrire(m, attente) {
    var mots = String(m.texte).split(/(\s+)/).filter(function (x) { return x.length; });
    J.messageEnEcriture = m; J.texteEcrit = '';
    ecriture = { message: m, mots: mots, i: 0, minuterie: 0 };
    if (reduit || document.hidden) { ecriture.minuterie = setTimeout(function () { finirEcriture(); }, attente); return; }
    ecriture.minuterie = setTimeout(function () {
      var nbMots = mots.filter(function (x) { return /\S/.test(x); }).length;
      J.etat('reponse', Math.min(nbMots * 35, 4500) + 900);
      bus('reponse', { mots: nbMots });
      pas();
    }, attente);
    function pas() {
      if (!ecriture || ecriture.message !== m) return;
      // Ajoute le mot suivant (et l'espace qui le suit)
      var mot = mots[ecriture.i++];
      while (ecriture.i < mots.length && !/\S/.test(mots[ecriture.i])) mot += mots[ecriture.i++];
      J.texteEcrit += mot;
      var els = document.querySelectorAll('.msg-ecriture');
      for (var k = 0; k < els.length; k++) J.remplirEcriture(els[k]);
      var propre = mot.trim(), lettres = propre.replace(/[^0-9A-Za-zÀ-ÿ]/g, '').length;
      if (lettres) bus('mot', { mot: propre, longueur: lettres }); // la ponctuation seule ne pulse pas
      if (ecriture.i >= mots.length) { finirEcriture(); return; }
      ecriture.minuterie = setTimeout(pas, Math.max(8, Math.min(35, 4500 / mots.length))); // une longue réponse s'écrit plus vite
    }
  }
  function finirEcriture() {
    if (!ecriture) return;
    clearTimeout(ecriture.minuterie);
    var m = ecriture.message;
    ecriture = null;
    J.messageEnEcriture = null; J.texteEcrit = '';
    var els = document.querySelectorAll('.msg-ecriture');
    for (var k = 0; k < els.length; k++) { els[k].textContent = J.lier(m.texte); els[k].classList.remove('msg-ecriture'); }
    bus('fin-reponse', {});
  }
  J.finirEcriture = finirEcriture;
  J.ecritureEnCours = function () { return !!ecriture || !!enCours; };

  /* Kayd s'apprête à écrire : son modèle se charge d'avance, pour que les premiers mots arrivent vite */
  var chauffe = 0;
  function chauffer() { if (Date.now() - chauffe < 300000 || !J.aUnModele()) return; chauffe = Date.now(); Pont.appeler('prechauffer').catch(function () {}); }
  J.chauffer = chauffer;

  /* --- Branchement de la barre « Écrire à JARVIS » --- */
  document.addEventListener('DOMContentLoaded', function () {
    var form = $('chat'), champ = $('chat-champ');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = champ.value; champ.value = '';
      // Entrée dans un champ vide pendant un aperçu : je garde
      if (envoyer(!v.trim() && J.entretien.enApercu() ? 'oui' : v) === false) champ.value = v;
    });
    champ.addEventListener('focus', function () { J.ecoute(true); chauffer(); });
    champ.addEventListener('blur', function () { J.ecoute(false); });
    champ.addEventListener('input', function () { J.saisie(); bus('saisie', {}); });
    $('btn-stop').addEventListener('click', function () {
      if (!J.stoppe) { J.stop(); return; }
      Pont.appeler('reprendre').then(function () { J.stoppe = false; majStop(); J.oublierMessage(); }, function (e) { J.dire(String(e), 9000); });
    });
    J.majIa();
    // Un clic sur la réponse en cours l'affiche en entier
    document.addEventListener('click', function (e) { if (ecriture && e.target.closest && e.target.closest('.msg-ecriture')) finirEcriture(); });
  });
})();
