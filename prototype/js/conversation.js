/* =====================================================================
   JARVIS · La conversation (SANS intelligence artificielle)
   ---------------------------------------------------------------------
   Une phrase est lue dans cet ordre :
     1. un réglage de la conversation (modèle, effort, projet, historique, fps) : js/ia.js ;
     2. ce qui se fait tout de suite (noter, ouvrir, chercher, minuteur…) : comprendre(), ici ;
     3. ce qui change l'accueil ou une mini-app : l'agent d'entretien (js/entretien.js), avec aperçu ;
     4. une question libre : une réponse SIMULÉE, faite avec les notes d'exemple (js/ia.js) ;
     5. sinon JARVIS dit qu'il n'a pas compris et propose des exemples. Il ne fait jamais semblant.
   « Ajoute une tâche » vise le projet choisi (ou la mini-app d'où l'on vient), sinon Journée.
   Une réponse : { texte, actions: [{ texte, phrase | aller, plein }], exemples: [phrases] }
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api;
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
    if (p) { p.taches.push({ id: api.uid(), titre: api.couper(texte.charAt(0).toUpperCase() + texte.slice(1), 120), faite: false }); api.journal('tâche', 'Étape ajoutée à ' + p.nom); return { texte: 'Ajouté à ' + p.nom + ' : ' + api.majuscule(texte) + '.', actions: [{ texte: 'Ouvrir ' + p.nom, aller: '#a-' + p.id }] }; }
    if (f && f.id === 'forme' && /\b(course|gainage|jambes|velo|vélo|natation|marche|haut du corps)\b/i.test(texte) && /\d+\s*min/i.test(texte)) return { texte: J.sport.ajouter(texte).join('\n') };
    api.creerTache(x);
    return { texte: 'Tâche ajoutée' + (x.jour !== api.auj() ? ' pour demain' : '') + (x.heure ? ' à ' + x.heure : '') + ' : ' + x.titre + '.' };
  }
  /* Une note : dans le projet ouvert, sinon dans le dossier nommé, sinon dans « Libre » */
  function ajouterNote(texte, dossier) {
    var p = !dossier && projetDe(ici()), n;
    if (p) { n = J.noteDansBranche(p.branche, texte); }
    else n = api.creerNote({ texte: texte, branche: dossier || 'Libre' });
    return { texte: 'Note rangée dans ' + api.nomBranche(n.branche) + '.', actions: [{ texte: 'Ouvrir la note', note: n.id }] };
  }

  function comprendre(phrase) {
    var t = phrase.trim(), n = api.normal(t).replace(/[’]/g, "'"), m;
    // un aperçu attend ta réponse : l'agent d'entretien d'abord
    if (J.entretien.enApercu()) {
      if (/^(oui|ok|okay|d'accord|garde|garder|je garde|valide|parfait|super|c'est bon|vas y|vas-y|non|nan|pas ca|annule|annuler|laisse|refuse)\b/.test(n)) return J.entretien.comprendre(t);
      J.entretien.refuser(true); // une autre demande : l'aperçu est abandonné
    }
    if ((m = J.ia.commande(t))) return m;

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
      api.creerMinuteur({ type: 'minuteur', duree: ms, fin: Date.now() + ms });
      return { texte: 'Minuteur lancé : ' + api.dureeLisible(ms) + '.' };
    }
    // rappel 18h30 : texte
    if ((m = t.match(/^rappel\s+(?:à\s+|a\s+)?(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*:?\s*([\s\S]*)$/i))) {
      var hr = lireHeure(m[1], m[2]);
      if (!hr) return { texte: 'Heure non comprise. Exemple : rappel 18h30 : texte.' };
      var fin = new Date(); fin.setHours(+hr.slice(0, 2), +hr.slice(3), 0, 0);
      if (fin.getTime() <= Date.now()) fin.setDate(fin.getDate() + 1);
      api.creerMinuteur({ type: 'rappel', texte: m[3].trim(), fin: fin.getTime() });
      return { texte: 'Rappel prévu à ' + hr + '.' };
    }
    // cherche mot (dans un projet ouvert : seulement ses notes)
    if ((m = t.match(/^(?:cherche|chercher|recherche)\s+([\s\S]+)$/i))) {
      var pr = ici(), siennes = J.ia.notesDe(pr), res = api.chercherNotes(m[1]).filter(function (x) { return siennes.indexOf(x) >= 0; });
      var ids = res.map(function (x) { return x.id; });
      J.sphereVue.recherche(ids);
      if (J.reseauVue) J.reseauVue.recherche(ids);
      return { texte: (ids.length ? api.pluriel(ids.length, 'note trouvée', 'notes trouvées') : 'Rien trouvé') + (pr ? ' dans ' + pr.nom : '') + '.', etat: 'recherche', notes: ids, actions: res.slice(0, 3).map(function (x) { return { texte: api.couper(x.titre, 34), note: x.id }; }) };
    }
    // hologramme : sujet
    if ((m = t.match(/^(?:(?:fais|montre|crée|cree|génère|genere|ouvre)(?:-moi| moi)?\s+(?:un |l'|l’)?)?hologramme\s*:?\s*(?:de |du |d'|d’|sur )?\s*([\s\S]*)$/i))) {
      if (!m[1].trim()) return { texte: 'Un hologramme de quoi ?', exemples: ['hologramme : carte graphique', 'hologramme : système solaire', 'hologramme : forme'] };
      return { texte: J.hologramme(m[1]) };
    }
    // démo action
    if (/^(demo|demonstration) (d'|de l')?action$/.test(n) || /^montre une action$/.test(n)) {
      return { texte: J.demoAction() };
    }
    // mémoire galaxie | silhouette | réseau | sphère
    if ((m = n.match(/^(?:vue |ouvre (?:la )?)?memoire\s+(?:en\s+|vue\s+)?(sphere|reseau|galaxie|silhouette)$/))) {
      J.vues.memoire.vue(m[1]);
      if (J.vue() !== 'memoire') J.naviguer('#memoire'); // tout de suite : la réponse s'écrit dans le fil, à côté
      return { texte: 'Mémoire en vue ' + { sphere: 'sphère', reseau: 'réseau', galaxie: 'galaxie', silhouette: 'silhouette' }[m[1]] + '.' };
    }
    // bilan du matin | bilan du soir
    if ((m = n.match(/^bilan du (matin|soir)$/))) {
      var champId = m[1] === 'matin' ? 'carnet-sommeil' : 'carnet-score';
      J.naviguer('#w-carnet');
      setTimeout(function () { var c = $(champId); if (c) { c.scrollIntoView({ block: 'center' }); c.focus({ preventScroll: true }); } }, 400);
      return { texte: 'Bilan du ' + m[1] + ' : à toi.' };
    }
    // séance : course 30 min
    if ((m = t.match(/^s[ée]ance\s*:\s*([\s\S]+)$/i))) {
      return { texte: J.sport.ajouter(m[1].trim()).join('\n') };
    }
    // V4 bis (lot 6) : visite de la démo | je me réveille | profil nuit / jeu / mixte
    if (/^(lance (la )?)?visite( guidee)?( de la demo)?$/.test(n)) return { texte: J.lancerVisite ? J.lancerVisite() : 'Visite indisponible.' };
    if (/^je me (reveille|leve)$/.test(n)) {
      if (!api.enDemo()) return { texte: 'Arrivera avec l’application. Le réveil se joue avec les données d’exemple.' };
      J.naviguer('#w-brief');
      setTimeout(function () { var b = $('brief-reveil'); if (b) b.click(); }, 400);
      return { texte: 'Bonjour. Voici ton brief.' };
    }
    if ((m = n.match(/^profil (?:du pc )?(nuit|jeu|mixte)$/))) {
      if (!api.enDemo()) return { texte: 'Arrivera avec l’application. Les profils se règlent avec l’application Windows.' };
      api.d.profilPC = m[1]; J.sauver(); J.naviguer('#w-machine');
      return { texte: { nuit: 'Profil Nuit : l’IA locale a la carte graphique.', jeu: 'Profil Jeu : l’IA locale se met en pause.', mixte: 'Profil Mixte : la carte graphique est partagée.' }[m[1]] };
    }
    // ouvre forme   |   ouvre la sphère   |   ouvre la note X
    if ((m = n.match(/^(?:ouvre|ouvrir|affiche|montre|va sur|va dans)(?:-moi| moi)?\s+(?:la |le |les |l'|mes |mon |ma )?(.+)$/)) && !/^(reglages?|parametres?|preferences?|corbeille)$/.test(m[1].trim())) {
      var c = m[1].trim(), aller = null, nom = '';
      if (/^(sphere|memoire en 3d)/.test(c)) { aller = '#memoire'; nom = 'la sphère'; }
      else if (/^(historique|conversation)/.test(c)) { J.dialogue.historique('conversations'); return { muet: true, reglage: true }; }
      else if (/^atelier/.test(c)) { aller = '#atelier'; nom = 'l’atelier'; }
      else if (/^aide$/.test(c)) { aller = '#aide'; nom = 'l’aide'; }
      else if (/^accueil$/.test(c)) { J.allerAccueil(); return { texte: 'Accueil.' }; }
      else if (/^(galerie|modeles)/.test(c)) { aller = '#modeles'; nom = 'la galerie'; }
      else {
        var tous = J.tousLesWidgets(), fi = J.fiches(), f0 = fi.find(function (x) { return api.normal(x.nom) === c; }), w;
        if (!f0) w = tous.find(function (x) { return api.normal(x.titre).replace(/’/g, "'") === c || x.id === c; });
        if (!f0 && !w) fi.some(function (x) { return x.app.onglets.reduce(function (l, o) { return l.concat(o, o.sous || []); }, []).some(function (o) { if (api.normal(o.nom).replace(/’/g, "'") !== c) return false; aller = o.aller || '#a-' + x.id + '/' + o.id; nom = o.nom; return true; }); });
        if (!f0 && !w && !aller && (m = c.match(/^note (.+)$/))) { var no = api.chercherNotes(m[1])[0]; if (no) { J.ouvrirNote(no.id); return { texte: 'Voici « ' + no.titre + ' ».', visuel: true }; } }
        if (!f0 && !w && !aller) f0 = J.entretien.cible(c);
        if (!f0 && !w && !aller) w = tous.find(function (x) { return api.normal(x.titre).indexOf(c) >= 0; });
        if (f0) { aller = '#a-' + f0.id; nom = f0.nom; } else if (w) { aller = '#w-' + w.id; nom = w.titre; }
      }
      if (!aller) return { texte: 'Je ne trouve pas « ' + api.couper(c, 30) + ' ».', exemples: ['ouvre Forme', 'ouvre Mémoire', 'aide'] };
      J.naviguer(aller);
      return { texte: 'Voici ' + nom + '.', visuel: true };
    }
    // V4 bis : scénarios d'agents (simulation fictive) : lance : …, pause, rejoue, qui travaille ?, demande à …
    if ((m = t.match(/^lance\s*:?\s*([\s\S]*)$/i))) {
      if (!m[1].trim()) return { texte: 'Exemples : lance : lien YouTube, lance : la nuit.' };
      return { texte: J.lancerScenario(m[1]) };
    }
    if (/^(pause|mets en pause)$/.test(n)) {
      var r1 = J.scenarios && J.scenarios.etat();
      if (!r1 || r1.fini) return { texte: 'Aucun scénario en cours.' };
      J.scenarios.pause(); return { texte: 'Scénario en pause : ' + r1.def.titre + '.' };
    }
    if (/^(rejoue|rejouer|reprends|reprendre)( le scenario)?$/.test(n)) {
      var r2 = J.scenarios && J.scenarios.etat();
      if (!r2) return { texte: 'Aucun scénario à rejouer. Tape « lance : la nuit ».' };
      if (/^repren/.test(n) && !r2.fini) { J.scenarios.lecture(); return { texte: 'Reprise : ' + r2.def.titre + '.' }; }
      J.scenarios.rejouer(); return { texte: 'Je rejoue « ' + r2.def.titre + ' ».' };
    }
    if (/^qui travaille/.test(n)) {
      var e = J.scenarios ? J.scenarios.etatAgents() : {}, noms = Object.keys(e).filter(function (k) { return e[k] === 'travail' || e[k] === 'attente'; })
        .map(function (k) { return J.scenarios.agentInfo(k).nom + (e[k] === 'attente' ? ' (attend ton tap)' : ''); });
      return { texte: noms.length ? 'Au travail : ' + noms.join(', ') + '. Simulation fictive.' : 'Personne ne travaille. Lance un scénario : « lance : la nuit ».' };
    }
    if ((m = n.match(/^demande (?:a|au|aux) (?:l'|le |la |les )?([a-z' -]+?)\s*(?::|de|d')\s*(.+)$/))) {
      if (/reli/.test(m[2]) && /archiviste/.test(m[1])) return { texte: J.lancerScenario('controles') };
      return { texte: 'Ordre noté pour ' + api.majuscule(m[1]) + '. Dans la démo, l’ordre joué est « demande à l’archiviste : relier mes notes sur le sommeil ».' };
    }
    // galerie   |   mes mails
    if (/^(la )?(galerie|modeles)( des modeles)?$/.test(n)) { J.naviguer('#modeles'); return { texte: "J'ouvre la galerie des modèles." }; }
    if (/^mes (mails|courriels|messages)$/.test(n)) { J.naviguer('#w-mails'); return { texte: "J'ouvre les mails." }; }
    if (/^(bonjour|salut|hello|coucou|bonsoir)\b/.test(n)) {
      var p = api.d.prenom;
      return { texte: (/^bonsoir/.test(n) ? 'Bonsoir' : 'Bonjour') + (p ? ' ' + p : '') + '. ' + J.accueil.phraseDuJour() };
    }
    if (/^(aide|help|\?)$/.test(n) || /^(que|qu'est-ce que tu|qu'est ce que tu) (sais|peux)/.test(n)) { J.naviguer('#aide'); return { texte: J.texteAide(), visuel: true }; }
    if (/^merci\b/.test(n)) return { texte: 'Avec plaisir.' };
    return null;
  }
  /* 1. tout de suite, 2. l'agent d'entretien, 3. une question libre, 4. « je n'ai pas compris » */
  function repondre(phrase) {
    var r = comprendre(phrase) || J.entretien.comprendre(phrase);
    if (r) return r;
    if (J.ia.estQuestion(phrase)) return J.ia.simuler(phrase);
    var ex = J.entretien.estVerbe(phrase) ? J.entretien.exemples : ['ajoute une tâche appeler à 18h', 'ouvre Révisions', 'crée un projet Vente en ligne', 'aide'];
    return { texte: 'Je n’ai pas compris. Cette démo n’a pas d’IA : elle connaît des phrases simples, comme celles-ci.', exemples: ex, inconnu: true };
  }

  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var bus = function (type, details) { if (J.activite) J.activite.emettre(type, details); };

  function envoyer(phrase) {
    var d = api.d;
    phrase = String(phrase || '').trim();
    if (!phrase) return;
    finirEcriture(); J.dialogue.fermer();
    var fil = d.conversation, toi = { qui: 'toi', t: Date.now(), texte: phrase }, vue = J.vue(), r, m = { qui: 'jarvis', t: Date.now(), texte: '' };
    fil.push(toi);
    // Si la réponse ouvre une page, la conversation garde un bouton pour y retourner
    J.attenteVisuel = { message: m, jusqua: Date.now() + 1500 };
    try { r = repondre(phrase); } catch (e) { console.error(e); r = { texte: 'Je n’ai pas pu faire ça.' }; }
    // Une autre conversation s'est ouverte (projet, nouvelle) : la phrase va dans celle-là
    if (d.conversation !== fil) { fil.splice(fil.indexOf(toi), 1); if (!r.muet) d.conversation.push(toi); }
    else if (r.muet) fil.pop();
    if (r.muet) { api.rafraichir(); return; }
    // Une question libre allume les notes proches ; une commande, non
    bus('question', { texte: phrase, commande: !r.inconnu && !r.question, activation: J.activite.activer(phrase, null, r.notes || (r.inconnu ? null : [])) });
    m.texte = r.texte;
    ['actions', 'exemples', 'ia', 'refusLocal', 'bloquee'].forEach(function (k) { if (r[k]) m[k] = r[k]; });
    d.conversation.push(m);
    if (d.conversation.length > 300) d.conversation.splice(0, d.conversation.length - 300);
    var c = J.dialogue.courante(); if (!c.titre) c.titre = api.majuscule(api.couper(phrase, 52)); if (m.ia) c.modele = m.ia.nom; c.t = m.t;
    J.dialogue.suivre();
    // Demandé depuis l'aide, les réglages ou une mini-app : la réponse s'affiche dans la conversation
    if (vue === J.vue() && vue !== 'conversation' && !r.visuel && !J.actionEnCours) J.parler();
    // JARVIS réfléchit (le temps dépend de l'effort), puis la réponse s'écrit mot par mot
    var attente = r.reflexion || (r.etat === 'recherche' ? 350 : 120);
    J.sphereVue.effort(m.ia ? J.ia.reglages().effort : 'normal');
    J.etat('recherche', attente);
    if (m.ia) penser(m, attente);
    ecrire(m, attente);
    api.rafraichir();
  }
  /* Pendant la réflexion : ce que JARVIS fait, étape par étape */
  var ETAPES = ['Je relis ta question', 'Je cherche dans tes notes', 'Je compare', 'Je vérifie'], minuteriePensee = 0;
  J.pensee = null;
  function penser(m, duree) {
    var n = duree > 5000 ? 4 : duree > 3000 ? 3 : duree > 1000 ? 2 : 1, i = 0;
    J.pensee = { message: m, duree: duree, texte: ETAPES[0] };
    clearInterval(minuteriePensee);
    if (n > 1) minuteriePensee = setInterval(function () { if (!J.pensee || ++i >= n) { clearInterval(minuteriePensee); return; } J.pensee.texte = ETAPES[i]; var e = $('pense-texte'); if (e) e.textContent = ETAPES[i]; }, duree / n);
  }
  function finPensee() { clearInterval(minuteriePensee); if (!J.pensee) return; J.pensee = null; J.dialogue.rendreFil(); J.dialogue.etat(); }
  J.envoyer = envoyer; J.repondre = repondre;

  /* --- Écriture mot par mot (35 ms par mot ; un clic affiche tout ; mouvement réduit : tout de suite) --- */
  var ecriture = null; // { message, mots, i, minuterie }
  J.messageEnEcriture = null; J.texteEcrit = '';
  /* Remplit un élément avec la réponse en cours : la partie écrite, puis le reste en transparent
     (la place de tout le texte est prise dès le début : rien ne bouge pendant l'écriture) */
  J.remplirEcriture = function (el) {
    var m = J.messageEnEcriture, ecrit = J.texteEcrit || '', reste = m ? String(m.texte).slice(ecrit.length) : '';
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
    if (reduit) { ecriture.minuterie = setTimeout(function () { finirEcriture(); }, attente); return; }
    ecriture.minuterie = setTimeout(function () {
      finPensee();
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
    J.messageEnEcriture = null; J.texteEcrit = ''; finPensee();
    var els = document.querySelectorAll('.msg-ecriture');
    for (var k = 0; k < els.length; k++) { els[k].textContent = m.texte; els[k].classList.remove('msg-ecriture'); }
    bus('fin-reponse', {});
  }
  J.finirEcriture = finirEcriture;
  J.ecritureEnCours = function () { return !!ecriture; };

  /* --- Branchement de la barre « Écrire à JARVIS » --- */
  document.addEventListener('DOMContentLoaded', function () {
    var form = $('chat'), champ = $('chat-champ');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = champ.value; champ.value = '';
      // Entrée dans un champ vide pendant un aperçu : je garde
      envoyer(!v.trim() && J.entretien.enApercu() ? 'oui' : v);
    });
    champ.addEventListener('focus', function () { J.ecoute(true); });
    champ.addEventListener('blur', function () { J.ecoute(false); });
    champ.addEventListener('input', function () { J.saisie(); bus('saisie', {}); });
    // Un clic sur la réponse en cours l'affiche en entier
    document.addEventListener('click', function (e) { if (ecriture && e.target.closest && e.target.closest('.msg-ecriture')) finirEcriture(); });
  });
})();
