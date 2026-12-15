/* =====================================================================
   JARVIS · La conversation (assistant intégré, SANS intelligence artificielle)
   ---------------------------------------------------------------------
   L'assistant comprend quelques commandes simples (voir « aide »).
   Pour ajouter une commande : ajoute un bloc dans la fonction comprendre().
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };

  /* La réponse à « aide » vient de la liste unique des commandes (js/commandes.js) */
  var SANS_IA = 'Pas d\'IA dans cette version. Tape « aide » pour la liste.';

  /* Lit une heure écrite « 18h », « 18h30 », « 18:30 » */
  function lireHeure(hh, mm) {
    var a = parseInt(hh, 10), b = parseInt(mm || '0', 10);
    if (isNaN(a) || a > 23 || b > 59) return '';
    return (a < 10 ? '0' : '') + a + ':' + (b < 10 ? '0' : '') + b;
  }

  /* Comprend une phrase et renvoie { texte, etat } (etat = 'reponse' ou 'recherche') */
  function comprendre(phrase) {
    var t = phrase.trim(), n = api.normal(t), m;

    // note : texte   |   note sport : texte
    if ((m = t.match(/^note(?:\s+([^:]+?))?\s*:\s*([\s\S]+)$/i))) {
      var texte = m[2].trim();
      if (!texte) return { texte: 'Écris le texte après « note : ».' };
      var note = api.creerNote({ texte: texte, branche: m[1] ? m[1].trim() : 'Libre' });
      return { texte: 'Note ajoutée dans ' + api.nomBranche(note.branche) + '.' };
    }
    // tâche : texte à 18h
    if ((m = t.match(/^t[aâ]che\s*:?\s+([\s\S]+)$/i)) || (m = t.match(/^t[aâ]che\s*:\s*([\s\S]+)$/i))) {
      var reste = m[1].trim(), heure = '', jour = api.auj();
      if (/\bdemain\b/i.test(reste)) { jour = api.auj(1); reste = reste.replace(/\s*\bdemain\b\s*/i, ' ').trim(); }
      var mh = reste.match(/(?:\s+(?:à|a|vers))?\s+(\d{1,2})\s*(?:h|:)\s*(\d{2})?\s*$/i);
      if (mh) { heure = lireHeure(mh[1], mh[2]); if (heure) reste = reste.slice(0, mh.index).trim(); }
      if (!reste) return { texte: 'Écris le texte après « tâche : ».' };
      api.creerTache({ titre: reste, heure: heure, jour: jour });
      return { texte: 'Tâche ajoutée' + (jour !== api.auj() ? ' pour demain' : '') + (heure ? ' à ' + heure : '') + '.' };
    }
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
    // cherche mot
    if ((m = t.match(/^(?:cherche|chercher|recherche)\s+([\s\S]+)$/i))) {
      var res = api.chercherNotes(m[1]);
      var ids = res.map(function (x) { return x.id; });
      J.sphereVue.recherche(ids);
      if (J.reseauVue) J.reseauVue.recherche(ids);
      return { texte: ids.length ? api.pluriel(ids.length, 'note trouvée', 'notes trouvées') + '.' : 'Rien trouvé.', etat: 'recherche' };
    }
    // hologramme : sujet
    if ((m = t.match(/^hologramme\s*:?\s*([\s\S]*)$/i))) {
      if (!m[1].trim()) return { texte: 'Exemples : mémoire, forme, trading, carte graphique.' };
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
    // crée un widget : description
    if ((m = t.match(/^cr[ée]{1,2}r?\s+(?:un\s+)?widget\s*:?\s*([\s\S]*)$/i))) {
      J.descriptionAtelier = m[1].trim();
      J.naviguer('#atelier');
      return { texte: 'Je prépare ta demande de widget.' };
    }
    // V4 bis (lot 6) : visite de la démo | je me réveille | profil nuit / jeu / mixte
    if (/^(lance (la )?)?visite( guidee)?( de la demo)?$/.test(n)) return { texte: J.lancerVisite ? J.lancerVisite() : 'Visite indisponible.' };
    if (/^je me (reveille|leve)$/.test(n)) {
      if (!api.enDemo()) return { texte: 'Arrive avec le PC. Le réveil se joue avec les données d’exemple.' };
      J.naviguer('#w-brief');
      setTimeout(function () { var b = $('brief-reveil'); if (b) b.click(); }, 400);
      return { texte: 'Bonjour. Voici ton brief.' };
    }
    if ((m = n.match(/^profil (?:du pc )?(nuit|jeu|mixte)$/))) {
      if (!api.enDemo()) return { texte: 'Arrive avec le PC. Les profils se règlent avec l’application Windows.' };
      api.d.profilPC = m[1]; J.sauver(); J.naviguer('#w-machine');
      return { texte: { nuit: 'Profil Nuit : l’IA locale a la carte graphique.', jeu: 'Profil Jeu : l’IA locale se met en pause.', mixte: 'Profil Mixte : la carte graphique est partagée.' }[m[1]] };
    }
    // ouvre forme   |   ouvre la mémoire
    if ((m = n.match(/^(?:ouvre|ouvrir|affiche|montre)\s+(?:la |le |les |l'|l’|mes |mon |ma )?(.+)$/))) {
      var cible = m[1].trim(), aller = null, nom = '';
      if (/^memoire|^cerveau/.test(cible)) { aller = '#memoire'; nom = 'la mémoire'; }
      else if (/^(reglages|personnaliser|parametres)/.test(cible)) { aller = '#reglages'; nom = 'Personnaliser'; }
      else if (/^historique/.test(cible)) { aller = '#historique'; nom = "l'historique"; }
      else if (/^conversation/.test(cible)) { aller = '#conversation'; nom = 'la conversation'; }
      else if (/^atelier/.test(cible)) { aller = '#atelier'; nom = "l'atelier"; }
      else if (/^(galerie|modeles)/.test(cible)) { aller = '#modeles'; nom = 'la galerie des modèles'; }
      else {
        var w = J.tousLesWidgets().find(function (x) { return api.normal(x.titre) === cible || x.id === cible; }) ||
                J.tousLesWidgets().find(function (x) { var tt = api.normal(x.titre); return tt.indexOf(cible) >= 0 || cible.indexOf(x.id) >= 0; });
        if (w) { aller = '#w-' + w.id; nom = w.titre; }
      }
      if (!aller) return { texte: 'Je ne trouve pas « ' + api.couper(m[1], 30) + ' ».' };
      J.naviguer(aller);
      return { texte: "J'ouvre " + nom + '.' };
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
      return { texte: (/^bonsoir/.test(n) ? 'Bonsoir' : 'Bonjour') + (p ? ' ' + p : '') + '. Tape « aide » pour commencer.' };
    }
    if (/^(aide|help|\?)$/.test(n) || /^que sais-tu faire/.test(n)) return { texte: J.texteAide() };
    return { texte: SANS_IA };
  }

  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Début d'une commande connue (voir comprendre) */
  var COMMANDE = /^(note|tache|minuteur|rappel|cherche|chercher|recherche|hologramme|demo|demonstration|montre|memoire|vue|bilan|seance|cree|creer|ouvre|ouvrir|affiche|bonjour|salut|hello|coucou|bonsoir|aide|help|que sais-tu|galerie|modeles|mes mails|lance|pause|rejoue|rejouer|reprends|qui travaille|demande|visite)\b|^\?$/;
  var bus = function (type, details) { if (J.activite) J.activite.emettre(type, details); };

  function envoyer(phrase) {
    var d = api.d;
    phrase = String(phrase || '').trim();
    if (!phrase) return;
    finirEcriture();
    // Depuis l'accueil : la sphère monte, la conversation prend la place (le champ reste le même)
    if (J.vue() === 'accueil') J.naviguer('#conversation');
    if (J.espace) J.espace.parler();
    d.conversation.push({ qui: 'toi', t: Date.now(), texte: phrase });
    // 1. La question part : recherche, puis connexions orange sur les vraies notes
    //    (une commande connue n'affiche pas « Aucune note ne correspond. » : ce n'est pas une question)
    bus('question', { texte: phrase, commande: COMMANDE.test(api.normal(phrase)) });
    var r, m = { qui: 'jarvis', t: Date.now(), texte: '' };
    // Si la réponse ouvre un visuel (dans la seconde et demie), une petite carte « Rouvrir » le rappelle dans le fil
    J.attenteVisuel = { message: m, jusqua: Date.now() + 1500 };
    try { r = comprendre(phrase); } catch (e) { console.error(e); r = { texte: 'Je n\'ai pas pu faire ça.' }; }
    m.texte = r.texte;
    d.conversation.push(m);
    if (d.conversation.length > 300) d.conversation.splice(0, d.conversation.length - 300);
    // 2. La réponse s'écrit mot par mot (chaque mot = une pulsation de la sphère)
    var attente = r.etat === 'recherche' ? 900 : 600;
    J.etat('recherche', attente);
    ecrire(m, attente);
    api.rafraichir();
  }
  J.envoyer = envoyer;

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
    el.firstChild.textContent = ecrit; el.lastChild.textContent = reste;
  };
  function ecrire(m, attente) {
    var mots = String(m.texte).split(/(\s+)/).filter(function (x) { return x.length; });
    J.messageEnEcriture = m; J.texteEcrit = '';
    ecriture = { message: m, mots: mots, i: 0, minuterie: 0 };
    if (reduit) { ecriture.minuterie = setTimeout(function () { finirEcriture(); }, 50); return; }
    ecriture.minuterie = setTimeout(function () {
      var nbMots = mots.filter(function (x) { return /\S/.test(x); }).length;
      J.etat('reponse', nbMots * 35 + 900);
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
      ecriture.minuterie = setTimeout(pas, 35);
    }
  }
  function finirEcriture() {
    if (!ecriture) return;
    clearTimeout(ecriture.minuterie);
    var m = ecriture.message;
    ecriture = null;
    J.messageEnEcriture = null; J.texteEcrit = '';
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
      envoyer(v);
    });
    // Sélecteur « Claude | Local » et « Effort » : mémorisé, sans effet tant qu'aucune IA n'est branchée
    function majChoix() {
      var ia = api.d.ia || {};
      Array.prototype.forEach.call(document.querySelectorAll('#choix-ia button'), function (b) { var on = b.getAttribute('data-ia') === ia.modele; b.classList.toggle('actif', on); b.setAttribute('aria-pressed', String(on)); });
      Array.prototype.forEach.call(document.querySelectorAll('#choix-effort button'), function (b) { var on = b.getAttribute('data-effort') === ia.effort; b.classList.toggle('actif', on); b.setAttribute('aria-pressed', String(on)); });
    }
    J.majChoixIa = majChoix;
    document.getElementById('choix-ia').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      api.d.ia = api.d.ia || {}; api.d.ia.modele = b.getAttribute('data-ia'); J.sauver(); majChoix();
    });
    document.getElementById('choix-effort').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      api.d.ia = api.d.ia || {}; api.d.ia.effort = b.getAttribute('data-effort'); J.sauver(); majChoix();
    });
    majChoix();
    champ.addEventListener('focus', function () { J.ecoute(true); });
    champ.addEventListener('blur', function () { J.ecoute(false); });
    champ.addEventListener('input', function () { J.saisie(); bus('saisie', {}); });
    // Un clic sur la réponse en cours l'affiche en entier
    document.addEventListener('click', function (e) { if (ecriture && e.target.closest && e.target.closest('.msg-ecriture')) finirEcriture(); });
  });

  /* --- Page Historique (#historique) : toute la conversation --- */
  J.vues.historique = {
    titre: 'Historique',
    rendre: function (el) {
      var d = api.d, nom = d.assistant || 'JARVIS';
      var liste = h('div', { class: 'messages' });
      if (!d.conversation.length) liste.appendChild(h('p', { class: 'phrase', text: 'Aucun message pour le moment.' }));
      d.conversation.forEach(function (m) {
        var j = m.qui === 'jarvis';
        liste.appendChild(h('div', { class: 'message' + (j ? ' j' : '') },
          h('div', { class: 'mq', text: (j ? nom : 'Toi') + ' ' + api.heure(m.t) }),
          h('div', { class: 'mt', text: m.texte })));
      });
      api.page(el, {
        cote: [
          api.panneau('Conversation', api.pluriel(d.conversation.length, 'message', 'messages'), liste),
          d.conversation.length ? h('div', {}, api.boutonConfirme("Effacer l'historique", "Confirmer l'effacement", function () {
            d.conversation = []; api.journal('réglage', 'Historique effacé'); api.rafraichir();
          })) : null
        ].filter(Boolean)
      });
    }
  };
})();
