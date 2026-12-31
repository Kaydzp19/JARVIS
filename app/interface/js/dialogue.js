/* =====================================================================
   JARVIS · La page de conversation (V5.5)
   ---------------------------------------------------------------------
   La dernière partie de l'accueil. La sphère a sa zone à elle (à gauche, ou au-dessus si la fenêtre est
   étroite et haute) : rien ne s'y pose jamais, les messages défilent dans leur propre colonne.
   En haut des messages : Modèle, Effort, Projet, Historique, Nouvelle. Les menus et l'historique s'ouvrent
   par-dessus les messages, jamais sur la sphère.
   Données : d.conversation (messages ouverts), d.discussion (son titre, son projet), d.discussions (rangées),
   d.ia (modèle, effort, projet : retenus).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h;
  var $ = function (id) { return document.getElementById(id); };
  var menu = null, panneau = null, filtre = { mot: '', projet: '*' }, colle = true, barreFaite = '';

  /* ---------------- Le projet choisi : ce que JARVIS regarde ---------------- */
  J.contexte = function () { var id = J.ia.reglages().projet; return id ? J.fiche(id) : null; };

  /* ---------------- Les conversations ---------------- */
  function courante() { var d = api.d; if (!d.discussion) d.discussion = { id: api.uid(), titre: '', projet: J.ia.reglages().projet, modele: '', t: Date.now() }; return d.discussion; }
  function titreDe(messages) { var m = messages.find(function (x) { return x.qui !== 'jarvis'; }); return m ? api.majuscule(api.couper(m.texte, 52)) : 'Conversation'; }
  function rangerCourante() {
    var d = api.d, c = courante(); if (!d.conversation.length) return;
    d.discussions = d.discussions.filter(function (x) { return x.id !== c.id; });
    d.discussions.push({ id: c.id, titre: c.titre || titreDe(d.conversation), projet: c.projet || '', modele: c.modele || '', t: d.conversation[d.conversation.length - 1].t, messages: d.conversation });
    if (d.discussions.length > 60) d.discussions.splice(0, d.discussions.length - 60);
  }
  function vider() { api.d.conversation = []; api.d.discussion = null; courante(); colle = true; }
  function nouvelle() { J.finirEcriture(); if (J.entretien.enApercu()) J.entretien.refuser(true); rangerCourante(); vider(); fermer(); api.rafraichir(); var c = $('chat-champ'); if (J.vue() === 'conversation') c.focus({ preventScroll: true }); }
  function reprendre(id) {
    var d = api.d, x = d.discussions.find(function (y) { return y.id === id; }); if (!x) return;
    J.finirEcriture(); if (J.entretien.enApercu()) J.entretien.refuser(true);
    if (courante().id !== id) { rangerCourante(); d.discussions = d.discussions.filter(function (y) { return y.id !== id; }); d.conversation = x.messages; d.discussion = { id: x.id, titre: x.titre, projet: x.projet, modele: x.modele, t: x.t }; }
    J.ia.reglages().projet = x.projet && J.fiche(x.projet) ? x.projet : ''; colle = true; fermer(); api.rafraichir();
  }
  /* Changer de projet : la conversation en cours est rangée ; on retrouve celle du jour pour ce projet, ou une neuve */
  function choisirProjet(id, silence) {
    var r = J.ia.reglages(), d = api.d; id = id || ''; if (r.projet === id) return;
    J.finirEcriture(); if (J.entretien.enApercu()) J.entretien.refuser(true);
    r.projet = id;
    if (!d.conversation.length) courante().projet = id;
    else {
      rangerCourante();
      var x = d.discussions.slice().sort(function (a, b) { return b.t - a.t; }).find(function (y) { return (y.projet || '') === id && api.jourDe(y.t) === api.auj(); });
      if (x) { d.discussions = d.discussions.filter(function (y) { return y !== x; }); d.conversation = x.messages; d.discussion = { id: x.id, titre: x.titre, projet: x.projet, modele: x.modele, t: x.t }; colle = true; } else vider();
      courante().projet = id;
    }
    if (!silence) api.rafraichir(); else { J.sauver(); rendre(); }
  }

  /* ---------------- La barre : modèle, effort, projet, historique, nouvelle ---------------- */
  function nomProjet(id) { var f = id && J.fiche(id); return f ? f.nom : 'Aucun'; }
  function bouton(nom, quoi, valeur, classe) {
    return h('div', { class: 'sel' }, h('button', { class: 'sel-bouton' + (classe || ''), type: 'button', id: 'sel-' + nom, 'aria-haspopup': 'true', 'aria-expanded': String(menu === nom), 'aria-label': quoi + ' : ' + valeur, onclick: function () { ouvrirMenu(menu === nom ? null : nom); } }, h('span', { class: 'sel-quoi', text: quoi }), h('b', { text: valeur })), menu === nom ? MENUS[nom]() : null);
  }
  function rendreBarre() {
    var r = J.ia.reglages(), m = J.ia.modele(r.modele) || J.ia.modele('auto'), e = J.ia.effort(r.effort), b = $('dlg-barre'), cle = [menu, r.modele, r.effort, r.projet, nomProjet(r.projet), panneau, J.ia.locaux().concat(J.ia.nuages()).map(function (x) { return x.cle; }).join(), J.fiches().map(function (f) { return f.nom; }).join(), J.mesures().W].join('|');
    if (cle === barreFaite && b.children.length) return; barreFaite = cle; b.textContent = '';
    [bouton('modele', 'Modèle', m.nom, m.local ? ' local' : ''), bouton('effort', 'Effort', e.nom), bouton('projet', 'Projet', api.couper(nomProjet(r.projet), 22)), h('span', { class: 'espace' }),
      h('button', { class: 'sel-bouton', type: 'button', id: 'btn-historique', 'aria-expanded': String(!!panneau), text: 'Historique', onclick: function () { if (panneau) fermer(); else historique('conversations'); } }),
      h('button', { class: 'sel-bouton', type: 'button', id: 'btn-nouvelle', 'aria-label': 'Nouvelle conversation', title: 'Nouvelle conversation', onclick: nouvelle }, h('span', { class: 'long', text: 'Nouvelle' }), h('span', { class: 'court', 'aria-hidden': 'true', text: '+' }))].forEach(function (x) { b.appendChild(x); });
    serrer();
    var mm = b.querySelector('.sel-menu'); if (mm) placerMenu(mm);
  }
  /* Le menu reste dans la colonne des messages */
  /* Une seule ligne de boutons : si ça déborde, les mots « Modèle, Effort, Projet » s'effacent (ils restent lus à voix haute) */
  function serrer() { var b = $('dlg-barre'); b.classList.remove('serre', 'tres-serre'); ['serre', 'tres-serre'].forEach(function (c) { if (b.offsetHeight > b.firstElementChild.offsetHeight + 4) b.classList.add(c); }); $('historique').style.top = b.offsetHeight + 10 + 'px'; }
  function placerMenu(m) { var d = $('dlg-droite').getBoundingClientRect(), p = m.parentNode.getBoundingClientRect(), l = m.offsetWidth; m.style.left = Math.round(Math.min(0, d.right - p.left - l)) + 'px'; if (p.left + Math.min(0, d.right - p.left - l) < d.left) { m.style.left = Math.round(d.left - p.left) + 'px'; m.style.maxWidth = Math.floor(d.width) + 'px'; }
    m.style.maxHeight = Math.max(200, Math.floor(d.bottom - m.getBoundingClientRect().top)) + 'px'; }
  function choisir(fn) { return function () { fn(); ouvrirMenu(null); api.rafraichir(); }; }
  function niveau(cle, nom, actif, dit) { return h('button', { class: 'sel-niveau' + (actif ? ' actif' : ''), type: 'button', 'data-modele': cle, 'aria-pressed': String(actif), title: dit || null, text: nom, onclick: choisir(function () { J.ia.changerModele(cle); }) }); }
  function ligne(attr, val, actif, a, b, fn) { var o = { class: 'sel-choix' + (actif ? ' actif' : ''), type: 'button', 'aria-pressed': String(actif), onclick: choisir(fn) }; o[attr] = val; return h('button', o, h('b', { text: a }), b ? h('span', { text: b }) : null); }
  var MENUS = {
    modele: function () {
      var r = J.ia.reglages(), c = J.ia.nuages(), l = J.ia.locaux();
      function un(m) { return ligne('data-modele', m.cle, r.modele === m.cle, m.nom, m.detail, function () { J.ia.changerModele(m.cle); }); }
      return h('div', { class: 'sel-menu', role: 'group', 'aria-label': 'Choisir le modèle' }, ligne('data-modele', 'auto', r.modele === 'auto', 'Auto', 'Choisit à chaque question', function () { J.ia.changerModele('auto'); }),
        l.length ? [h('h3', { text: 'Sur ton PC' }), l.map(un)] : null, c.length ? [h('h3', { text: 'Dans le cloud' }), c.map(un)] : null,
        h('p', { style: 'margin-top:10px', text: l.length + c.length ? 'Santé, cours, mots de passe, notes sensibles : toujours en local.' : 'Aucun modèle pour l’instant. C’est par là que tout commence.' }),
        h('button', { class: 'btn' + (l.length + c.length ? '' : ' plein'), type: 'button', id: 'menu-modeles', text: l.length + c.length ? 'Gérer mes modèles' : 'Brancher un modèle', onclick: function () { ouvrirMenu(null); J.naviguer('#a-modeles'); } }));
    },
    effort: function () { var r = J.ia.reglages(); return h('div', { class: 'sel-menu', role: 'group', 'aria-label': 'Choisir l’effort' }, J.ia.EFFORTS.map(function (e) { return ligne('data-effort', e.id, r.effort === e.id, e.nom, e.dit, function () { J.ia.changerEffort(e.id); }); })); },
    projet: function () {
      var r = J.ia.reglages(), l = J.fiches().filter(function (f) { return f.projet; });
      return h('div', { class: 'sel-menu', role: 'group', 'aria-label': 'Choisir le projet' }, ligne('data-projet', '', !r.projet, 'Aucun', 'Les notes libres', function () { choisirProjet(''); }),
        l.length ? h('h3', { text: 'Mes projets' }) : null, l.map(function (f) { return ligne('data-projet', f.id, r.projet === f.id, f.nom, '', function () { choisirProjet(f.id); }); }),
        h('p', { style: 'margin-top:10px', text: l.length ? 'Dans un projet, JARVIS ne lit que ses notes. Tout reste sur ton PC.' : 'Aucun projet. Écris « crée un projet Vente en ligne ».' }));
    }
  };
  function ouvrirMenu(nom) { menu = nom; if (nom) { panneau = null; rendreHistorique(); } rendreBarre(); if (nom) { var a = document.querySelector('.sel-menu .actif'); if (a) a.focus({ preventScroll: true }); } }

  /* ---------------- Les messages ---------------- */
  function faire(a) { if (a.phrase) J.envoyer(a.phrase); else if (a.note) J.ouvrirNote(a.note); else if (a.aller) J.naviguer(a.aller); else if (a.copie) J.copier(a.copie).then(function (ok) { J.dire(ok ? 'Copié.' : 'Copie impossible ici.'); }); }
  function boutons(m, dernier) {
    var ap = dernier && J.entretien.enApercu(), l = (m.actions || []).filter(function (a) { return a.texte && (ap || !/^(oui|non)$/.test(a.phrase || '')); });
    return [l.length ? h('div', { class: 'b-actions' }, l.map(function (a) { return h('button', { class: 'btn' + (a.plein ? ' plein' : ''), type: 'button', text: a.texte, onclick: function () { faire(a); } }); })) : null,
      m.exemples && m.exemples.length ? h('div', { class: 'b-actions exemples' }, m.exemples.map(function (e) { return h('button', { class: 'puce', type: 'button', text: e, onclick: function () { J.envoyer(e); } }); })) : null];
  }
  /* Les guillemets et la ponctuation ne se retrouvent jamais seuls en début ou fin de ligne */
  function lier(t) { /* même longueur : l'écriture progressive s'y retrouve */ return String(t).replace(/« /g, '«\u00a0').replace(/ ([»:;!?%])/g, '\u00a0$1'); }
  J.lier = lier;
  function texteDe(m) { var c = m === J.messageEnEcriture, el = h('p', { class: 'b-texte' + (c ? ' msg-ecriture' : ''), text: c ? '' : lier(m.texte) }); if (c) J.remplirEcriture(el); return el; }
  /* Qui a répondu, et pourquoi : une ligne */
  function quiRepond(m) {
    var i = m.ia; if (!i) return null; if (typeof i === 'string') return h('p', { class: 'msg-qui ia', style: 'margin:0', text: i }); // message de la 0.1
    if (i.nom === 'Sans IA') return null;
    var t = i.auto ? 'Auto a choisi ' + i.nom + (i.raison && !i.deja ? ' : ' + i.raison.replace(/\.$/, '') : '') + '.' : i.nom + (i.local ? ', sur ton PC.' : ', dans le cloud.');
    return h('p', { class: 'msg-qui ia', style: 'margin:0', text: t + (i.effort ? ' Effort ' + i.effort + '.' : '') + (i.deja ? ' Déjà répondu.' : i.ms ? ' ' + (i.ms < 1000 ? 'Moins d’une seconde' : api.nombre(i.ms / 1000, 1) + ' s') + '.' : '') + (i.prive && !i.local && !i.auto ? '' : i.prive ? ' Privé, resté sur ton PC.' : '') });
  }
  /* Sous une réponse : ce qui a été fait (avec « Annuler »), les notes utilisées, refaire, corriger */
  function pied(m, dernier) {
    var c = [];
    (m.faits || []).forEach(function (a) {
      c.push(h('div', { class: 'fait ' + a.etat }, h('span', { text: api.majuscule(a.nom) + ' : ' + a.message }), a.annulable && !a.annulee ? h('button', { class: 'btn petit', type: 'button', text: 'Annuler', onclick: function () { J.annulerAction(a); } }) : null));
    });
    if (m.sources && m.sources.length) c.push(h('div', { class: 'b-actions' }, h('span', { class: 'discret', text: 'D’après' }), m.sources.map(function (s) { return h('button', { class: 'puce', type: 'button', text: '[' + s.numero + '] ' + api.couper(s.titre, 40), onclick: function () { J.ouvrirNote(s.chemin); } }); })));
    var E = J.entreprise && J.entreprise.etat();
    if (m.taches && E) m.taches.forEach(function (id) { var t = E.taches.find(function (x) { return x.id === id; }); if (t) c.push(uneTache(m, t, E)); });
    if (m.carte && E) { var e = E.embauches.find(function (x) { return x.id === m.carte; }); c.push(e ? J.carteAgent(e) : h('p', { class: 'discret', text: 'Tu as déjà décidé pour cette carte.' })); }
    var ia = m.ia && !m.panne && m.texte && !m.refusLocal && !m.taches && !m.carte, agents = E ? libres(E) : [], b = [
      ia && m.refaire && dernier ? h('button', { class: 'btn petit discret', type: 'button', text: 'Refaire avec Claude', onclick: function () { J.refaireAvecClaude(m); } }) : null,
      ia && dernier && agents.length && !m.confie && J.vue() ? h('button', { class: 'btn petit discret', type: 'button', text: 'Confier à…', 'aria-expanded': String(aConfier === m), onclick: function () { aConfier = aConfier === m ? null : m; rendreFil(); } }) : null,
      ia && J.corriger && m.ia.nom !== 'Sans IA' && !m.corrigee && !J.corrigeOuvert('msg' + m.t) ? correction(m) : null].filter(Boolean);
    if (m.corrigee) c.push(h('p', { class: 'message-ok corrige-ok', text: 'Corrigé. J’en tiens compte dès maintenant.' }));
    if (b.length) c.push(h('div', { class: 'b-actions' }, b));
    if (aConfier === m && agents.length) c.push(aQui(agents, null, function (n) {
      aConfier = null; m.confie = true;
      J.entreprise.geste({ quoi: 'confier', phrase: demandeDe(m), agent: n, prive: !!m.prive }).then(function (x) { var id = parseInt(x, 10); if (id) { m.taches = [id]; J.entreprise.suivre([id]); } else m.confie = false; rendreFil(); });
    }));
    if (J.corriger && J.corrigeOuvert('msg' + m.t)) c.push(correction(m));
    return c;
  }
  function correction(m) { return J.corriger('msg' + m.t, { demande: demandeDe(m), reponse: m.texte, espace: J.ia.projetMoteur() || '' }, { redessiner: rendreFil, apres: function () { m.corrigee = true; } }); }
  J.corrigerTache = function (t, voir) { return ['faite', 'a_valider'].indexOf(t.etat) >= 0 && t.resultat && !t.correction && J.corriger ? J.corriger('tache' + t.id, {}, { redessiner: voir, envoi: function (q, b) { return Pont.appeler('entreprise_geste', { geste: { quoi: 'corriger', id: t.id, correction: q, bonne: b } }).then(function () { return J.entreprise.lire(); }); } }) : null; };
  /* Ce que l'Orchestrateur a confié : l'état vient du moteur, à chaque nouvelle */
  var aConfier = null, aRendre = 0;
  function libres(E) { return E.agents.filter(function (a) { return !a.pause && a.reglage !== 'jamais'; }).map(function (a) { return a.nom; }); }
  function demandeDe(m) { var f = api.d.conversation, i = f.indexOf(m); while (i > 0 && f[i].qui !== 'toi') i--; return f[i] && f[i].qui === 'toi' ? f[i].texte : ''; }
  function aQui(noms, sauf, fin) {
    return h('div', { class: 'b-actions', role: 'group', 'aria-label': 'À qui ?' }, h('span', { class: 'discret', text: 'À qui ? Je m’en souviendrai.' }), noms.filter(function (n) { return n !== sauf; }).map(function (n) { return h('button', { class: 'puce', type: 'button', text: n, onclick: function () { fin(n); } }); }));
  }
  function uneTache(m, t, E) {
    var g = J.entreprise.geste, vif = ['demandee', 'a_faire', 'en_cours'].indexOf(t.etat) >= 0, cle = 't' + t.id;
    function b(texte, fn, cls) { return h('button', { class: 'btn petit ' + (cls || ''), type: 'button', text: texte, onclick: fn }); }
    return h('div', { class: 'tache-confiee ' + t.etat, 'data-tache': t.id }, h('p', {}, h('b', { text: t.agent }), h('span', { text: ' : ' + t.quoi })), h('p', { class: 'discret', text: api.majuscule(J.entreprise.ETATS[t.etat] || '') + (t.etat === 'en_cours' ? ', en arrière-plan' : '') + '.' }),
      // Finie pendant que JARVIS était fermé : sa réponse n'est pas dans le fil, elle se lit ici
      !vif && !m.dite && t.resultat ? J.rendu(t.resultat, { simple: true }) : null,
      h('div', { class: 'b-actions' }, t.etat === 'demandee' ? b('Lancer', function () { g({ quoi: 'lancer', id: t.id }); }, 'plein') : null, vif && t.etat !== 'demandee' ? b('Arrêter', function () { g({ quoi: 'arreter', id: t.id }); }, 'discret') : null,
        t.etat === 'a_valider' ? [b('C’est bon', function () { g({ quoi: 'valider', id: t.id, bon: true }); }, 'plein'), b('Refuser', function () { g({ quoi: 'valider', id: t.id, bon: false }); }, 'discret')] : null,
        J.corrigeOuvert && J.corrigeOuvert('tache' + t.id) ? null : J.corrigerTache(t, rendreFil),
        m.taches.length === 1 && !m.confie ? b('Pas pour lui', function () { aConfier = aConfier === cle ? null : cle; rendreFil(); }, 'discret') : null),
      J.corrigeOuvert && J.corrigeOuvert('tache' + t.id) ? J.corrigerTache(t, rendreFil) : null,
      aConfier === cle ? aQui(libres(E).concat(['JARVIS']), t.agent, function (n) {
        aConfier = null; var moi = n === 'JARVIS';
        g({ quoi: 'aiguiller', id: t.id, agent: moi ? /* langue:non */'toi-même'/* langue:oui */ : n }).then(function (x) { m.confie = true; if (moi) { delete m.taches; J.repondreEnLocal(m); return; } var id = parseInt(x, 10); if (id) { m.taches = [id]; J.entreprise.suivre([id]); } rendreFil(); });
      }) : null);
  }
  J.moteur.suivre('entreprise', function () {
    if (J.vue() !== 'conversation' || J.messageEnEcriture || !api.d.conversation.slice(-120).some(function (m) { return m.taches || m.carte; })) return;
    clearTimeout(aRendre); aRendre = setTimeout(rendreFil, 60);
  });
  function ideesDe(f) {
    if (f) return ['où en est ce projet ?', 'ajoute une tâche relire le plan', 'ajoute un suivi des dépenses'];
    if (!J.aUnModele()) return ['ajoute une tâche appeler à 18h', 'minuteur 10 min', 'aide'];
    return ['ajoute une tâche appeler à 18h', J.brique('memoire') ? 'que disent mes notes sur le sommeil ?' : 'explique-moi les marées en 3 phrases', 'fais le point', 'crée un projet Vente en ligne'];
  }
  function vide() {
    var f = J.contexte();
    return h('div', { class: 'fil-vide' }, h('b', { text: f ? 'On parle de ' + f.nom : 'Je t’écoute' }), h('p', { text: f ? 'Je ne regarde que ça : ses notes, ses tâches, ses conversations.' : J.modelesLus() && !J.aUnModele() ? 'Il me manque un modèle pour répondre à tes questions. Les phrases simples marchent déjà.' : 'Pose une question, note une idée, ou change ton accueil.' }),
      !f && J.modelesLus() && !J.aUnModele() ? h('div', { class: 'b-actions' }, h('button', { class: 'btn plein', type: 'button', id: 'vide-modeles', text: 'Ouvrir Modèles', onclick: function () { J.naviguer('#a-modeles'); } })) : null,
      h('div', { class: 'b-actions' }, ideesDe(f).map(function (t) { return h('button', { class: 'puce', type: 'button', text: t.trim(), onclick: function () { if (/\s$/.test(t)) J.parler(t); else J.envoyer(t); } }); })));
  }
  function rendreFil() {
    var d = api.d, fil = $('fil'), nom = d.assistant || 'JARVIS', prec = null, jour = '', enBas = colle || fil.scrollHeight - fil.scrollTop - fil.clientHeight < 60, y = fil.scrollTop;
    fil.textContent = '';
    if (!d.conversation.length) { fil.appendChild(vide()); return; }
    var l = d.conversation.slice(-120);
    l.forEach(function (m, i) {
      var j = api.jourDe(m.t), dernier = i === l.length - 1; if (j !== jour) { jour = j; if (j !== api.auj() || i) fil.appendChild(h('p', { class: 'fil-jour', text: j === api.auj() ? 'Aujourd’hui' : api.jourMoyen(j) })); prec = null; }
      var moi = m.qui !== 'jarvis', pense = J.pensee && J.pensee.message === m;
      fil.appendChild(h('div', { class: 'msg' + (moi ? ' moi' : '') + (m.refusLocal ? ' refus' : '') }, prec !== m.qui ? h('span', { class: 'msg-qui', text: (moi ? 'Toi' : nom) + ', ' + api.heure(m.t) }) : null,
        moi || pense ? null : quiRepond(m), pense ? h('p', { class: 'pense' }, h('i'), h('span', { id: 'pense-texte', text: J.pensee.texte })) : texteDe(m),
        !pense && dernier && J.entretien.enApercu() ? apercu() : null,
        m.visuel ? h('button', { class: 'btn', type: 'button', text: 'Rouvrir ' + J.infoCible(m.visuel.aller).titre, onclick: function () { J.naviguer(m.visuel.aller); } }) : null, moi || pense || m === J.messageEnEcriture ? null : pied(m, dernier), moi || pense || m === J.messageEnEcriture ? null : boutons(m, dernier)));
      prec = m.qui;
    });
    Array.prototype.forEach.call(fil.querySelectorAll('.ap .toile'), function (t) { if (t.dessiner) t.dessiner(); });
    if (enBas) { fil.scrollTop = fil.scrollHeight; colle = true; } else fil.scrollTop = y;
  }

  /* ---------------- L'aperçu d'un changement, dans la réponse ---------------- */
  function apercu() {
    var x = J.entretien.apercu(), av = { v5: JSON.parse(x.avant.v5), style: JSON.parse(x.avant.style) }, v = J.v5(), b = h('div', { class: 'ap' }), f;
    function dire(t) { b.appendChild(h('p', { class: 'ap-legende', text: t })); }
    function poser(id, parti) { var taille = J.accueil.taille(id) || 'moyen', w = J.accueil.widget(id, taille); if (!w) return; w.el.style.setProperty('--l', w.l); w.el.style.setProperty('--h', w.h); w.el.tabIndex = -1; if (parti) w.el.classList.add('parti'); b.appendChild(w.el); }
    var k0 = av.style.texte || 1, k1 = api.d.style.texte || 1;
    if (k0 !== k1) { dire('Avant et après, partout dans JARVIS :'); b.appendChild(h('div', { class: 'ap-avant' }, h('span', { style: 'font-size:' + Math.max(16, 17 * k0) + 'px', text: 'Séance à 18 h' }), h('b', { style: 'font-size:' + Math.max(16, 17 * k1) + 'px', text: 'Séance à 18 h' }))); return b; }
    var partis = av.v5.accueil.filter(function (p) { return !v.accueil.some(function (q) { return q.id === p.id; }); });
    if (x.app && (f = J.fiche(x.app))) {
      var briques = function (fi) { var l = []; (fi ? fi.app.onglets : []).forEach(function (o) { (o.briques || []).forEach(function (q) { l.push(q); }); }); return l; };
      var a = briques(av.v5.fiches[x.app] || J.fichesDepart.find(function (q) { return q.id === x.app; })), z = briques(f), neufs = z.filter(function (q) { var p = a.find(function (r) { return r.id === q.id; }); return !p || p.titre !== q.titre; }), moins = a.filter(function (q) { return !z.some(function (r) { return r.id === q.id; }); });
      if (neufs.length) { dire('Dans ' + f.nom + ' :'); neufs.slice(0, 2).forEach(function (q) { b.appendChild(J.rendreBrique(q, f)); }); }
      moins.forEach(function (q) { dire('« ' + (q.titre || 'Ce bloc') + ' » quitte ' + f.nom + '. Le reste ne bouge pas.'); });
      if (!neufs.length && !moins.length) dire('« ' + f.nom + ' » : son nouveau nom, partout.');
    } else if (x.montre.length) {
      x.montre.forEach(function (id) { var i = v.accueil.findIndex(function (p) { return p.id === id; }), p = v.accueil[i]; dire(i < 0 ? 'Dans la mini-app :' : 'Sur l’accueil' + (i === 0 ? ', en premier' : i === v.accueil.length - 1 ? ', en dernier' : ', à la place ' + (i + 1)) + (p.cote ? (p.cote === 'g' ? ', à gauche' : ', à droite') : '') + ' :'); poser(id); });
    } else if (partis.length) {
      partis.forEach(function (p) { var fi = J.fiche(p.id) || av.v5.fiches[p.id]; if (J.fiche(p.id)) { dire('Quitte l’accueil :'); poser(p.id, true); } else dire('« ' + fi.nom + ' » quitte l’accueil. Ses tâches et ses notes l’attendent dans la corbeille.'); });
    } else dire(x.titre + '.');
    return b;
  }

  /* ---------------- L'historique et les changements ---------------- */
  function historique(quoi) { if (J.vue() !== 'conversation') J.parler(); menu = null; panneau = quoi; filtre = { mot: '', projet: '*' }; rendreHistorique(); rendreBarre(); var c = $('histo-champ'); if (c) c.focus({ preventScroll: true }); }
  function groupe(t) { var j = api.jourDe(t); return j === api.auj() ? 'Aujourd’hui' : j === api.auj(-1) ? 'Hier' : j >= api.auj(-7) ? 'Cette semaine' : j >= api.auj(-31) ? 'Ce mois-ci' : 'Plus ancien'; }
  function toutes() {
    var d = api.d, c = courante(), l = d.discussions.slice(); if (d.conversation.length) l.push({ id: c.id, titre: c.titre || titreDe(d.conversation), projet: c.projet || '', modele: c.modele, t: d.conversation[d.conversation.length - 1].t, messages: d.conversation, courante: true });
    return l.sort(function (a, b) { return b.t - a.t; });
  }
  function filtrees() {
    var r = J.ia.reglages(), n = api.normal(filtre.mot), p = r.projet || filtre.projet; // un projet choisi : lui seul
    return toutes().filter(function (x) { return (p === '*' || (x.projet || '') === p) && (!n || api.normal(x.titre).indexOf(n) >= 0 || x.messages.some(function (m) { return api.normal(m.texte).indexOf(n) >= 0; })); });
  }
  function rendreListe() {
    var l = $('histo-liste'), g = '', ul = null; if (!l) return; l.textContent = '';
    var res = filtrees(); if (!res.length) l.appendChild(h('p', { class: 'vide', text: filtre.mot ? 'Aucune conversation ne contient « ' + filtre.mot + ' ».' : 'Aucune conversation ici.' }));
    res.forEach(function (x) {
      var k = groupe(x.t); if (k !== g) { g = k; l.appendChild(h('h3', { text: k })); ul = h('ul'); l.appendChild(ul); }
      ul.appendChild(h('li', {}, h('button', { class: 'ligne' + (x.courante ? ' courante' : ''), type: 'button', 'data-discussion': x.id, onclick: function () { reprendre(x.id); } }, h('span', { class: 'l-texte' }, h('b', { text: x.titre }), h('span', { text: (x.projet ? nomProjet(x.projet) : 'Tous les projets') + ' · ' + (x.modele || 'sans IA') + (x.courante ? ' · ouverte' : '') })), h('span', { class: 'l-valeur', text: k === 'Aujourd’hui' || k === 'Hier' ? api.heure(x.t) : api.jourMoyen(api.jourDe(x.t)) }))));
    });
  }
  function rendreHistorique() {
    var p = $('historique'), d = api.d; p.hidden = !panneau; p.textContent = ''; if (!panneau) return;
    var pr = J.contexte();
    p.appendChild(h('div', { class: 'histo-tete' }, h('div', { class: 'segment', role: 'group', 'aria-label': 'Quoi montrer' }, [['conversations', 'Conversations'], ['changements', 'Changements']].map(function (x) { return h('button', { type: 'button', class: panneau === x[0] ? 'actif' : '', 'aria-pressed': String(panneau === x[0]), text: x[1], onclick: function () { panneau = x[0]; rendreHistorique(); } }); })), h('button', { class: 'btn discret', type: 'button', id: 'histo-fermer', text: 'Fermer', onclick: fermer })));
    if (panneau === 'changements') {
      var ch = J.entretien.changements(), premier = ch.findIndex(function (x) { return x.numero == null; });
      p.appendChild(h('div', { class: 'histo-liste' }, ch.length ? h('ul', { class: 'lignes' }, ch.slice(0, 20).map(function (x, i) { return h('li', {}, h('div', { class: 'ligne' }, h('span', { class: 'l-texte' }, h('b', { text: x.titre }), h('span', { text: (api.jourDe(x.t) === api.auj() ? '' : api.jourMoyen(api.jourDe(x.t)) + ', ') + api.heure(x.t) })), x.numero == null && i !== premier ? null : h('button', { class: 'btn', type: 'button', text: 'Annuler', onclick: function () { J.entretien.defaire(x).then(function (r) { J.dire(r.texte, 6000); rendreHistorique(); }); } }))); })) : h('p', { class: 'vide', text: 'Rien à annuler.' })));
      return;
    }
    var champ = h('input', { class: 'recherche-champ', type: 'search', id: 'histo-champ', placeholder: 'Chercher dans les conversations', 'aria-label': 'Chercher dans les conversations', value: filtre.mot }); champ.addEventListener('input', function () { filtre.mot = champ.value.trim(); rendreListe(); });
    var sel = pr ? null : h('select', { id: 'histo-projet', 'aria-label': 'Projet' }, h('option', { value: '*', text: 'Tous les projets' }), J.fiches().filter(function (f) { return f.projet || toutes().some(function (x) { return x.projet === f.id; }); }).map(function (f) { return h('option', { value: f.id, text: f.nom }); }));
    if (sel) { sel.value = filtre.projet; sel.addEventListener('change', function () { filtre.projet = sel.value; rendreListe(); }); }
    p.appendChild(h('div', { class: 'histo-filtres' }, champ, sel));
    if (pr) p.appendChild(h('p', { class: 'discret' }, 'Seulement ' + pr.nom + '. ', h('button', { class: 'btn-lien', type: 'button', text: 'Voir tous les projets', onclick: function () { choisirProjet(''); panneau = 'conversations'; rendreHistorique(); } })));
    p.appendChild(h('div', { class: 'histo-liste', id: 'histo-liste' })); rendreListe();
    p.appendChild(h('div', { class: 'histo-pied' }, h('button', { class: 'btn', type: 'button', text: 'Nouvelle conversation', onclick: nouvelle }), d.conversation.length ? api.boutonConfirme('Effacer celle-ci', 'Confirmer l’effacement', function () { vider(); fermer(); api.journal('réglage', 'Conversation effacée'); api.rafraichir(); }) : null));
  }
  function fermer() { if (!menu && !panneau) return false; menu = null; panneau = null; rendreHistorique(); rendreBarre(); return true; }

  /* ---------------- Ce que fait JARVIS : une ligne sous la sphère ---------------- */
  var ETATS = { veille: 'Prêt', ecoute: 'Je t’écoute', recherche: 'Je réfléchis', reponse: 'Je réponds', alerte: 'Une alerte', action: 'J’agis' };
  function etat() {
    var e = $('dlg-etat'); if (!e || !api.d) return;
    var r = J.ia.reglages(), nom = J.etatCourant() || 'veille', m = J.ia.modele(r.modele) || J.ia.modele('auto'), f = J.contexte(), p = J.pensee, sans = J.modelesLus() && !J.aUnModele();
    var suite = p && p.message.ia ? p.message.ia.nom + ', effort ' + p.message.ia.effort : J.messageEtat() || (sans && 'Aucun modèle branché') || (m.nom + ', effort ' + J.ia.effort(r.effort).nom + (f ? ', ' + f.nom : '')), cle = nom + suite;
    if (e._cle === cle) return; e._cle = cle; e.textContent = ''; e.appendChild(h('b', { text: ETATS[nom] || 'Prêt' })); e.appendChild(document.createTextNode(suite));
  }
  function rendre() { rendreBarre(); rendreFil(); if (panneau) { if (panneau === 'conversations' && $('histo-liste')) rendreListe(); else rendreHistorique(); } etat(); }
  /* Les alertes se rangent avec les messages quand la conversation est à l'écran */
  function placer() { rendreBarre(); var a = $('alertes'), ou = J.zone() === 'conv' ? $('dlg-alertes') : $('annonces'); if (a.parentNode !== ou) ou.insertBefore(a, ou.firstChild); $('avis').hidden = $('avis').hidden || J.zone() === 'conv'; rendreFil(); }

  J.dialogue = {
    rendre: rendre, rendreFil: rendreFil, etat: etat, placer: placer, historique: historique, nouvelle: nouvelle, reprendre: reprendre, choisirProjet: choisirProjet, fermer: fermer, courante: courante,
    /* Une nouvelle phrase : on suit le bas des messages, et la conversation prend un titre */
    suivre: function () { colle = true; }, suivreBas: function () { var f = $('fil'); if (colle) f.scrollTop = f.scrollHeight; }, ouvert: function () { return menu || panneau; }
  };
  /* Les messages de la 0.1 rangeaient ici ce qui avait été fait */
  function anciens(l) { (l || []).forEach(function (m) { if (m.actions && m.actions[0] && m.actions[0].etat && !m.faits) { m.faits = m.actions; m.actions = []; } }); }
  document.addEventListener('DOMContentLoaded', function () {
    anciens(api.d.conversation);
    $('fil').addEventListener('scroll', function () { var f = $('fil'); colle = f.scrollHeight - f.scrollTop - f.clientHeight < 60; }, { passive: true });
    document.addEventListener('pointerdown', function (e) { if (menu && !(e.target.closest && e.target.closest('.sel'))) ouvrirMenu(null); });
    J.quandMode.push(function (avant, nom) { if (nom !== 'accueil') fermer(); });
    rendre();
  });
})();
