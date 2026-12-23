/* =====================================================================
   JARVIS · La conversation
   ---------------------------------------------------------------------
   1. comprendre() : les commandes simples, faites par du code, sans IA ;
   2. tout le reste part à l'IA (application → coeur/), et la réponse s'écrit
      au fur et à mesure qu'elle arrive ;
   3. STOP coupe la réponse et les actions tout de suite.
   Les réponses sont toujours affichées en texte brut.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, Pont = window.Pont;
  var $ = function (id) { return document.getElementById(id); };
  var bus = function (type, details) { if (J.activite) J.activite.emettre(type, details); };

  /* Lit une heure écrite « 18h », « 18h30 », « 18:30 » */
  function lireHeure(hh, mm) {
    var a = parseInt(hh, 10), b = parseInt(mm || '0', 10);
    if (isNaN(a) || a > 23 || b > 59) return '';
    return (a < 10 ? '0' : '') + a + ':' + (b < 10 ? '0' : '') + b;
  }

  /* Comprend une commande et renvoie { texte, etat }, ou null si c'est une question pour l'IA */
  function comprendre(phrase) {
    var t = J.commandeFr(phrase.trim()), n = api.normal(t), m;
    if (/^stop[ !.]*$/.test(n)) { J.stop(); return { texte: 'Arrêté.' }; }
    // note : texte   |   note sport : texte
    if ((m = t.match(/^note(?:\s+([^:]+?))?\s*:\s*([\s\S]+)$/i))) {
      var texte = m[2].trim();
      if (!texte) return { texte: 'Écris le texte après « note : ».' };
      return { promesse: api.enregistrerNote({ texte: texte, branche: m[1] ? m[1].trim() : 'Libre' }).then(function (x) {
        return x.etat === 'fait' ? 'Note ajoutée : ' + x.chemin.replace(/\.md$/, '') + '.' : x.message;
      }) };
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
    // hologramme : sujet   |   montre-moi … en hologramme
    if ((m = t.match(/^(?:un )?hologramme\s*(?::|de |du |des |d['’])?\s*([\s\S]*?)[ .!]*$/i)) || (m = t.match(/^(?:montre|affiche|projette|mets)(?:-moi)?\s+([\s\S]+?)\s+en hologramme[ .!]*$/i))) {
      if (!m[1]) { J.naviguer('#hologramme'); return { texte: 'Dis ce que tu veux voir.' }; }
      J.attenteVisuel.jusqua = Date.now() + 120000;
      return { promesse: J.hologramme(m[1]), prive: true };
    }
    // Secrétaire, …   |   équipe : …
    var ordre = J.ordreEquipe && J.ordreEquipe(t);
    if (ordre) return { promesse: ordre };
    // profil jeu
    if ((m = n.match(/^(?:profil|mode)\s+(jeu|nuit|mixte|normal)[ .!]*$/))) {
      return { promesse: Pont.appeler('profil_changer', { profil: m[1] }).then(function (l) { return J.direProfil(m[1], l); }) };
    }
    // cherche mot
    if ((m = t.match(/^(?:cherche|chercher|recherche)\s+(?!(?:le |la |les |un |mon |ma |mes )?(?:fichier|document|dossier))([\s\S]+)$/i))) {
      return { etat: 'recherche', promesse: api.chercherNotes(m[1]).then(function (res) {
        var ids = res.map(function (x) { return x.id; });
        J.sphereVue.recherche(ids);
        if (J.reseauVue) J.reseauVue.recherche(ids);
        return ids.length ? api.pluriel(ids.length, 'note trouvée', 'notes trouvées') + ' : ' + res.slice(0, 8).map(function (x) { return x.titre; }).join(', ') + (ids.length > 8 ? '…' : '.') : 'Rien trouvé.';
      }) };
    }
    // mémoire galaxie | silhouette | réseau | sphère
    if ((m = n.match(/^(?:vue |ouvre (?:la )?)?memoire\s+(?:en\s+|vue\s+)?(sphere|reseau|galaxie|silhouette)$/))) {
      J.vues.memoire.vue(m[1]);
      if (J.vue() !== 'memoire') J.naviguer('#memoire'); // tout de suite : la réponse s'écrit dans le fil, à côté
      return { texte: 'Mémoire en vue ' + { sphere: 'sphère', reseau: 'réseau', galaxie: 'galaxie', silhouette: 'silhouette' }[m[1]] + '.' };
    }
    // ouvre système   |   ouvre la mémoire
    if ((m = n.match(/^(?:ouvre|ouvrir|affiche|montre)\s+(?:la |le |les |l'|l’|mes |mon |ma )?(.+)$/))) {
      var cible = m[1].trim(), aller = null, nom = '';
      if (/^memoire|^cerveau/.test(cible)) { aller = '#memoire'; nom = 'la mémoire'; }
      else if (/^(reglages|personnaliser|parametres)/.test(cible)) { aller = '#reglages'; nom = 'Personnaliser'; }
      else if (/^historique/.test(cible)) { aller = '#historique'; nom = "l'historique"; }
      else if (/^conversation/.test(cible)) { aller = '#conversation'; nom = 'la conversation'; }
      else if (/^premier lancement/.test(cible)) { aller = '#premier'; nom = 'le premier lancement'; }
      else {
        var w = J.tousLesWidgets().find(function (x) { return api.normal(x.titre) === cible || x.id === cible; }) ||
                J.tousLesWidgets().find(function (x) { var tt = api.normal(x.titre); return tt.indexOf(cible) >= 0 || cible.indexOf(x.id) >= 0; });
        if (w) { aller = '#w-' + w.id; nom = w.titre; }
      }
      if (!aller) return null; // un fichier, un site : l'IA s'en charge
      J.naviguer(aller);
      return { texte: "J'ouvre " + nom + '.' };
    }
    if (/^diagnostic[ .!]*$/.test(n)) { J.diagnostic(); return { texte: 'Je vérifie tout.' }; }
    if (/^(aide|help|\?)$/.test(n) || /^que sais-tu faire/.test(n)) return { texte: J.texteAide() };
    return null;
  }

  /* --- Affichage de la réponse en cours --- */
  J.messageEnEcriture = null;
  J.remplirEcriture = function (el) { var m = J.messageEnEcriture; el.textContent = m ? m.texte : ''; };
  var dessinDemande = false;
  function redessiner() {
    if (dessinDemande) return;
    dessinDemande = true;
    requestAnimationFrame(function () {
      dessinDemande = false;
      var els = document.querySelectorAll('.msg-ecriture');
      for (var k = 0; k < els.length; k++) {
        J.remplirEcriture(els[k]);
        var l = els[k].closest('.fil-liste, .echange');
        if (l && l.scrollHeight - l.scrollTop - l.clientHeight < 160) l.scrollTop = l.scrollHeight; // suit l'écriture, sauf si on relit plus haut
      }
    });
  }
  function ajouter(m) {
    var c = api.d.conversation;
    c.push(m);
    if (c.length > 300) c.splice(0, c.length - 300);
    return m;
  }

  /* --- Envoyer --- */
  function envoyer(phrase, voix) {
    phrase = String(phrase || '').trim();
    if (!phrase) return;
    if (J.messageEnEcriture) { J.dire('JARVIS répond encore. STOP pour l’arrêter.'); return false; }
    J.oublierMessage();
    // Depuis l'accueil : la sphère monte, la conversation prend la place (le champ reste le même)
    if (J.vue() === 'accueil') J.naviguer('#conversation');
    if (J.espace) J.espace.parler();
    var question = ajouter({ qui: 'toi', t: Date.now(), texte: phrase });
    var m = { qui: 'jarvis', t: Date.now(), texte: '' }, r;
    parler = J.lecture ? J.lecture(!!voix) : null; m.voix = !!voix;
    J.attenteVisuel = { message: m, jusqua: Date.now() + 1500 };
    try { r = comprendre(phrase); } catch (e) { console.error(e); r = { texte: 'Je n’ai pas pu faire ça.' }; }
    bus('question', { texte: phrase, commande: !!r });
    if (r) {
      if (r.prive) question.prive = m.prive = true;
      question.commande = m.commande = true; // l'IA n'a pas besoin de relire les commandes
      m.texte = r.texte || '';
      ajouter(m);
      if (r.promesse) r.promesse.then(function (t) { m.texte = t; }, function (e) { m.texte = String(e); }).then(function () { if (parler) parler(m.texte, true); api.rafraichir(); });
      else if (parler) parler(m.texte, true);
      if (r.etat === 'recherche') J.etat('recherche', 900);
      api.rafraichir();
      setTimeout(function () { bus('fin-reponse', {}); }, 600);
      return;
    }
    J.attenteVisuel = null;
    demanderIa(m, false);
  }
  J.envoyer = envoyer;
  var parler = null; // lit la réponse à voix haute, phrase par phrase

  /* La conversation envoyée à l'IA : seulement les vrais échanges, 20 messages au plus */
  function historique(jusqua) {
    var l = api.d.conversation, fin = l.indexOf(jusqua), res = [];
    for (var i = (fin < 0 ? l.length : fin) - 1; i >= 0 && res.length < 20; i--) {
      var x = l[i];
      if (!x.commande && !x.panne && x.texte) res.unshift({ kayd: x.qui === 'toi', texte: x.texte, prive: !!x.prive });
    }
    while (res.length && !res[0].kayd) res.shift();
    return res;
  }

  function demanderIa(m, avecClaude) {
    var messages = historique(m);
    m.texte = ''; m.actions = []; m.sources = []; m.ia = ''; m.refaire = false; m.panne = false;
    if (api.d.conversation.indexOf(m) < 0) ajouter(m);
    J.messageEnEcriture = m;
    J.stoppe = false; majStop();
    J.etat('recherche', 600000); // jusqu'au premier mot
    api.rafraichir();
    var debut = null;
    Pont.suivre('demander', { demande: { messages: messages, avec_claude: avecClaude, voix: !!m.voix } }, function (e) {
      if (J.messageEnEcriture !== m) return;
      if (e.type === 'debut') { debut = e; if (m.texte) { m.texte = ''; redessiner(); } J.etat('recherche', 600000); }
      else if (e.type === 'morceau') {
        if (!m.texte) { J.etat('reponse', 600000); bus('reponse', {}); }
        m.texte += e.texte;
        var mot = e.texte.replace(/[^0-9A-Za-zÀ-ÿ]/g, '');
        if (mot) bus('mot', { mot: mot, longueur: Math.min(12, mot.length) });
        if (parler) parler(m.texte, false);
        redessiner();
      }
      else if (e.type === 'sources') {
        m.prive = true; // écrit d'après les notes : ne partira jamais chez Claude
        m.sources = e.fini ? e.sources.filter(function (s) { return e.utilisees.indexOf(s.numero) >= 0; }).map(function (s) { return { numero: s.numero, chemin: s.chemin, titre: s.titre }; }) : [];
        bus('sources', { fini: e.fini, activation: J.activite.chemin(e.sources, e.fini ? e.utilisees : null) });
      }
      else if (e.type === 'action') {
        m.actions.push({ nom: e.nom, etat: e.etat, message: e.message, annulable: e.annulable });
        J.actionEnCours = false; bus('action', {}); J.etat('recherche', 600000);
        if (J.mains) J.mains.rafraichir();
      }
      else if (e.type === 'fin') {
        m.ia = (e.modele === 'code' ? 'Sans IA' : e.modele) + ' · ' + secondes(e.ms) + (debut && debut.raison === 'déjà répondu' ? ' · déjà répondu' : '') + (e.sensible ? ' · privé, resté sur ton PC' : '');
        if (e.sensible) m.prive = true;
        m.refaire = e.claude_possible && !/^claude|^code$/.test(e.modele);
        finir(m);
      }
      else if (e.type === 'panne') { m.panne = true; m.texte += (m.texte ? '\n' : '') + e.message; finir(m); }
    }).catch(function (e) { if (J.messageEnEcriture === m) { m.panne = true; m.texte = String(e); finir(m); } });
  }
  function secondes(ms) { return ms < 1000 ? ms + ' ms' : api.nombre(ms / 1000, 1) + ' s'; }
  function finir(m) {
    if (parler && !J.stoppe) parler(m.texte, true);
    m.texte = m.texte.trim();
    J.messageEnEcriture = null; J.actionEnCours = false;
    J.etat('veille', 10);
    bus('fin-reponse', {});
    api.rafraichir();
    if (J.majIa) J.majIa();
  }
  J.ecritureEnCours = function () { return !!J.messageEnEcriture; };
  J.refaireAvecClaude = function (m) { if (!J.messageEnEcriture) demanderIa(m, true); };
  J.annulerAction = function (a) {
    Pont.appeler('annuler', { numero: a.annulable }).then(function (r) {
      if (r.etat === 'fait') a.annulee = true;
      a.message += ' ' + r.message;
      api.rafraichir();
      if (J.mains) J.mains.rafraichir();
    }, J.dire);
  };

  /* --- STOP --- */
  function majStop() {
    var b = $('btn-stop');
    b.textContent = J.stoppe ? 'Reprendre' : 'STOP';
    J.appliquerEtat();
  }
  J.stop = function () { return Pont.appeler('arreter').catch(J.dire); };
  Pont.ecouter('stop', function () { J.stoppe = true; majStop(); J.dire('Tout est arrêté. Écris un message ou touche « Reprendre ».', 8000); });

  /* --- Branchement de la barre « Écrire à JARVIS » --- */
  document.addEventListener('DOMContentLoaded', function () {
    var form = $('chat'), champ = $('chat-champ');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (envoyer(champ.value) !== false) champ.value = '';
    });
    champ.addEventListener('focus', function () { J.ecoute(true); });
    champ.addEventListener('blur', function () { J.ecoute(false); });
    champ.addEventListener('input', function () { J.saisie(); bus('saisie', {}); });
    $('btn-ranger').addEventListener('click', function () { J.ranger(); });
    $('btn-stop').addEventListener('click', function () {
      if (!J.stoppe) { J.stop(); return; }
      Pont.appeler('reprendre').then(function () { J.stoppe = false; majStop(); }, J.dire);
    });
    $('choix-ia').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !J.ia) return;
      J.reglerIa({ claude_actif: b.getAttribute('data-ia') === 'claude' });
    });
    J.majIa();
  });

  /* --- L'état de l'IA (modèle, Claude, forfait), demandé à l'application --- */
  J.ia = null;
  J.majIa = function () {
    return Pont.appeler('ia').then(function (x) {
      J.ia = x;
      var claude = x.reglages.claude_actif;
      Array.prototype.forEach.call(document.querySelectorAll('#choix-ia button'), function (b) { var on = (b.getAttribute('data-ia') === 'claude') === claude; b.classList.toggle('actif', on); b.setAttribute('aria-pressed', String(on)); });
      $('ia-note').textContent = !x.version ? 'IA locale absente' : !x.modele ? 'Aucun modèle installé' : x.modele + (claude ? ' · forfait JARVIS : ' + Math.round(x.forfait.pourcent) + ' %' : '');
      document.dispatchEvent(new Event('jarvis-ia'));
      return x;
    }, function () {});
  };
  J.reglerIa = function (changement) {
    var r = {}; Object.keys(J.ia.reglages).forEach(function (k) { r[k] = J.ia.reglages[k]; });
    Object.keys(changement).forEach(function (k) { r[k] = changement[k]; });
    return Pont.appeler('ia_regler', { reglages: r }).then(J.majIa, function (e) { J.dire(String(e)); });
  };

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
          h('div', { class: 'mt', text: m.texte }), J.piedMessage(m)));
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
