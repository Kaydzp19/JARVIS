/* =====================================================================
   LA COQUE · Modèles : mes IA et l'examen
   ---------------------------------------------------------------------
   Vide au départ. Rien n'est conseillé, rien n'est choisi à la place de Kayd :
   chaque modèle vient d'un clic de sa part. Qui fait quoi : « Mon équipe » (coque-equipe.js).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var M = C.source('modeles');
  var ui = { nom: '', serveur: { nom: '', adresse: '', jeton: '' }, tele: null, ouvert: null, reglages: null, effacer: true, regle: null, question: null, choisis: null, avance: null, voir: null };
  var NUAGE = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', grok: 'Grok' };
  function ordre(cle, o, x) { return C.agir(cle, 'modeles_ordre', { ordre: o }, Object.assign({ relire: ['modeles'] }, x || {})); }

  /* ---------------- Dire un modèle en clair ---------------- */
  function local(cle) { return /^(ollama|srv):/.test(cle || ''); }
  function trouver(cle) { return M.v && M.v.miens.find(function (x) { return x.cle === cle; }); }
  function nomDe(cle) { if (cle === 'auto') return 'Auto'; var x = trouver(cle); return x ? x.nom : cle ? cle.replace(/^\w+:/, '') : ''; }
  function ou(x) { return x.source === 'ollama' ? 'Sur mon PC' : x.source === 'serveur' ? 'Sur mon PC, par un serveur' : 'En ligne, avec mon compte ' + (NUAGE[x.source] || x.source); }
  var TIENT = { oui: 'Tient sur ma carte graphique', partie: 'Tient en partie sur ma carte : plus lent', non: 'Trop gros pour ma carte : très lent', inconnu: 'Taille pas encore connue' };
  function vitesse(v) { return v ? api.nombre(v, v < 10 ? 1 : 0) + ' jetons par seconde' : ''; }
  function secondes(ms) { return ms == null ? '' : api.nombre(ms / 1000, 1) + ' s'; }
  function options(o) {
    o = o || {};
    return M.v.miens.filter(function (x) { return (!o.local || x.local) && (!o.vision || x.vision); }).map(function (x) { return [x.cle, x.nom + (x.local ? '' : ' (en ligne)')]; });
  }
  J.coque.modeles = { nom: nomDe, trouver: trouver, ordre: ordre, options: function (o) { return M.v ? options(o) : []; }, local: local };

  /* =================================================================
     1. MES MODÈLES
     ================================================================= */
  function monModele(x) {
    var v = M.v, dt = [ou(x) + (x.octets ? ', ' + C.octets(x.octets) : '')];
    if (x.source === 'ollama' && !x.present) dt.push('Plus sur le disque : télécharge-le à nouveau, ou retire-le.');
    else if (x.source === 'ollama') dt.push(TIENT[x.tient] || TIENT.inconnu);
    if (x.essai) dt.push(x.essai.ok ? 'Testé : il répond en ' + secondes(x.essai.ms) + (x.essai.vitesse ? ', ' + vitesse(x.essai.vitesse) : '') : 'Test raté : ' + x.essai.message);
    var reg = ui.ouvert === 'reg ' + x.cle, ret = ui.ouvert === 'ret ' + x.cle, dia = ui.ouvert === 'dia ' + x.cle, cle = 'test ' + x.cle;
    return C.ligne({ titre: x.nom, detail: dt, cle: x.cle, attention: !!(x.essai && !x.essai.ok) || x.source === 'ollama' && !x.present, ouverte: reg || ret || dia, fin: [
      C.bouton('Tester', function () { C.agir(cle, 'modele_tester', { cle: x.cle }, { relire: ['modeles'], ok: function (r) { return r.ok ? x.nom + ' répond.' : x.nom + ' ne répond pas : ' + r.message; } }); }, { cls: 'petit', cle: cle, pendant: 'Je teste…', eteint: v.occupe }),
      x.local ? C.bouton('Diagnostic vitesse', function () { if (dia) { ui.ouvert = null; C.redessiner(); } else diagnostiquer(x); }, { cls: 'petit', cle: 'dia ' + x.cle, pendant: 'Je mesure…', ouvert: dia }) : null,
      C.bouton('Réglages', function () { ui.ouvert = reg ? null : 'reg ' + x.cle; ui.reglages = C.copie(x.reglages || {}); C.redessiner(); }, { cls: 'petit', ouvert: reg }),
      C.bouton('Retirer', function () { ui.ouvert = ret ? null : 'ret ' + x.cle; ui.effacer = false; C.redessiner(); }, { cls: 'petit discret', ouvert: ret })
    ], dessous: reg ? reglages(x) : ret ? retirer(x) : dia && ui.bilan ? bilan(x) : null });
  }
  /* Une vraie question, mesurée par le moteur : rien n'est estimé ici */
  function diagnostiquer(x) { return C.agir('dia ' + x.cle, 'modele_diagnostic', { cle: x.cle }, {}).then(function (r) { if (r) { ui.bilan = r.r || r; ui.ouvert = 'dia ' + x.cle; C.redessiner(); } }); }
  function bilan(x) {
    var b = ui.bilan, l = [['Chargement', b.charge < 500 ? 'Déjà chargé' : secondes(b.charge)], ['Réflexion avant d’écrire', b.reflexion ? secondes(b.reflexion) : 'Aucune'], ['Premiers mots', secondes(b.premier_mot)], ['Réponse entière', secondes(b.total)], ['Écriture', vitesse(b.vitesse) || 'Pas mesurée'], ['Part sur la carte graphique', b.carte == null ? 'Inconnue' : b.carte + ' %']];
    return h('div', { class: 'coque-dessous pile', id: 'mod-bilan' }, h('p', { class: 'dit' + (b.bon ? ' coque-ok' : ' coque-attention'), text: b.bon ? 'Tout va bien : ce modèle répond vite.' : 'Ce modèle est trop lent.' }),
      h('dl', { class: 'coque-mesures' }, l.map(function (y) { return [h('dt', { text: y[0] }), h('dd', { text: y[1] })]; })),
      b.causes.length ? h('ul', { class: 'coque-causes' }, b.causes.map(function (y) { return h('li', { text: y }); })) : null,
      b.correction ? C.barre(C.bouton('Corriger et mesurer à nouveau', function () { ordre('corr', { type: 'regler', cle: x.cle, reglages: b.correction }, { ok: 'Corrigé.' }).then(function (y) { if (y) diagnostiquer(x); }); }, { cls: 'plein', cle: 'corr', id: 'mod-corriger' })) : null);
  }
  function reglages(x) {
    var r = ui.reglages;
    if (r.contexte == null) r.contexte = 0; if (r.temperature == null) r.temperature = 0.3; if (!r.reflexion) r.reflexion = 'non';
    var tailles = [[0, 'Automatique : ce qui tient sur ta carte'], [4096, 'Court : quelques pages'], [8192, 'Moyen : une dizaine de pages'], [16384, 'Long : une vingtaine de pages'], [32768, 'Très long : une quarantaine de pages'], [65536, 'Énorme : un petit livre']];
    if (!tailles.some(function (t) { return t[0] === r.contexte; })) tailles.unshift([r.contexte, api.nombre(r.contexte, 0) + ' jetons']);
    var dit = h('span', { class: 'champ-aide', id: 'mod-temp-dit', text: ton(r.temperature) });
    return h('div', { class: 'coque-dessous' }, h('div', { class: 'formulaire' },
      x.local ? C.champ('Ce qu’il garde en tête', C.liste(r, 'contexte', tailles, { id: 'mod-contexte', quand: function (v) { r.contexte = +v; } }), 'Plus long : plus de mémoire prise sur la carte. Si ça déborde, il devient très lent.') : null,
      C.champ('Réfléchir avant de répondre', C.liste(r, 'reflexion', [['non', 'Non : il répond tout de suite'], ['faible', 'Un peu'], ['moyenne', 'Moyen'], ['forte', 'Beaucoup'], ['auto', 'Il décide : peut être très long']], { id: 'mod-reflexion' }), 'Plus il réfléchit, plus c’est lent.'),
      x.local ? C.champ('Style', [C.saisie(r, 'temperature', { type: 'range', min: 0, haut: 1.5, pas: 0.1, id: 'mod-temperature', quand: function (v) { r.temperature = +v; dit.textContent = ton(+v); } }), dit]) : null),
      C.barre(C.bouton('Garder', function () { ordre('reg', { type: 'regler', cle: x.cle, reglages: r }, { ok: 'Réglages gardés.' }).then(function (y) { if (y) { ui.ouvert = null; C.redessiner(); } }); }, { cls: 'plein', cle: 'reg', id: 'mod-garder' }), C.bouton('Annuler', function () { ui.ouvert = null; C.redessiner(); }, { cls: 'discret' })));
  }
  function ton(t) { return t < 0.35 ? 'Précis, toujours pareil' : t < 0.95 ? 'Équilibré' : 'Créatif, plus surprenant'; }
  function retirer(x) {
    var disque = x.source === 'ollama' && x.present;
    return h('div', { class: 'coque-dessous' },
      C.dit(disque ? 'Il quitte ta liste. Son fichier peut rester sur le disque, pour plus tard.' : 'Il quitte ta liste. Tu pourras le remettre quand tu veux.'),
      disque ? C.cases(ui.effacer ? ['oui'] : [], [['oui', 'Effacer aussi son fichier', 'Libère ' + (C.octets(x.octets) || 'de la place') + '. Il faudra le télécharger à nouveau.']], { id: 'mod-effacer', quand: function () { ui.effacer = !ui.effacer; } }) : null,
      C.barre(boutonRetirer(x), C.bouton('Garder ce modèle', function () { ui.ouvert = null; C.redessiner(); }, { cls: 'discret' })));
  }
  function boutonRetirer(x) {
    return C.confirme('Retirer', 'Oui, retirer', function () { ordre('ret', { type: 'retirer', cle: x.cle, effacer: ui.effacer }, { ok: x.nom + ' est retiré.' }).then(function (y) { if (y) { ui.ouvert = null; C.redessiner(); } }); }, { cle: 'ret', id: 'mod-retirer' });
  }

  function telecharger(nom) {
    nom = nom.trim(); if (!nom) return;
    ui.tele = { nom: nom, recu: 0, total: 0, arret: false };
    var voir = C.calme(function () { var p = document.getElementById('mod-progres'); if (p && ui.tele) p.replaceWith(barreTele()); });
    C.agir('tele', 'modele_telecharger', { modele: nom }, { relire: ['modeles'], ok: function () { return ui.tele && ui.tele.arret ? 'Téléchargement arrêté.' : nom + ' est prêt.'; }, suivi: function (m) { if (ui.tele) { ui.tele.recu = m.recu || 0; ui.tele.total = m.total || 0; voir(); } } })
      .then(function (x) { if (x && !(ui.tele && ui.tele.arret)) ui.nom = ''; ui.tele = null; C.redessiner(); });
  }
  function barreTele() { return h('div', { id: 'mod-progres' }, C.progres(ui.tele.recu, ui.tele.total, ui.tele.total ? 'Téléchargement de ' + ui.tele.nom + ' :' : 'Je cherche ' + ui.tele.nom + '…')); }

  function parOllama() {
    var o = M.v.ollama, l = o.presents.filter(function (x) { return !x.ajoute && !/^jarvis-.+:v\d+$/.test(x.nom); });
    var corps = [C.discret('Ollama est un programme gratuit qui fait tourner les IA sur ton PC. Rien ne part sur internet.')];
    if (!o.installe) corps.push(C.barre(C.bouton('Installer Ollama', function () { C.agir('ollama', 'connecteur_installer', { logiciel: 'ollama' }, { relire: ['modeles'], ok: function (r) { return r && r.message || 'Ollama est installé.'; } }); }, { cls: 'plein', cle: 'ollama', pendant: 'Installation…', id: 'mod-ollama' }), C.occupe('ollama') ? C.bouton('Arrêter', C.arreter, { cls: 'discret' }) : null), C.discret('Windows te demandera ton accord.'));
    else if (!o.repond) corps.push(h('p', { class: 'dit coque-attention', text: 'Ollama est installé, mais il ne répond pas.' }), C.discret('Ouvre « Ollama » depuis le menu Démarrer, puis reviens ici.'), C.barre(C.bouton('Regarder encore', function () { M.lire(); }, { attend: !!M.enCours, id: 'mod-regarder' })));
    else {
      if (l.length) corps.push(h('h3', { text: 'Déjà sur ton disque' }), C.lignes(l.map(function (x) {
        return C.ligne({ titre: x.nom, detail: [C.octets(x.octets) + (x.vision ? ', lit les images' : '')], cle: 'present ' + x.nom, fin: C.bouton('Ajouter', function () { ordre('aj ' + x.nom, { type: 'ajouter', cle: 'ollama:' + x.nom }, { ok: x.nom + ' est ajouté.' }); }, { cls: 'petit', cle: 'aj ' + x.nom }) });
      })));
      corps.push(h('h3', { text: 'En télécharger un' }), h('form', { class: 'saisie', onsubmit: function (e) { e.preventDefault(); telecharger(ui.nom); } },
        C.saisie(ui, 'nom', { id: 'mod-nom', place: 'nom:version', dit: 'Nom du modèle', max: 120, brut: true, requis: true }), C.bouton('Télécharger', null, { envoi: true, cle: 'tele', id: 'mod-telecharger', pendant: 'En cours…', eteint: M.v.occupe })));
      if (ui.tele) corps.push(barreTele(), C.barre(C.bouton('Arrêter', function () { ui.tele.arret = true; C.arreter(); }, { cls: 'discret', id: 'mod-arreter' })));
      corps.push(C.discret('Copie le nom exact depuis le site d’Ollama. JARVIS ne conseille aucun modèle.'), C.barre(C.bouton('Voir la liste sur ollama.com', function () { C.ouvrirSite('https://ollama.com/library'); }, { cls: 'petit discret', cle: 'site' })));
    }
    return C.brique('Sur mon PC, avec Ollama', corps, { id: 'mod-voie-ollama' });
  }
  function parServeur() {
    var s = ui.serveur, l = M.v.serveurs;
    return C.brique('Un serveur sur mon PC', [C.discret('Pour un autre programme d’IA déjà ouvert sur ton PC (« compatible OpenAI »). Seules les adresses de ton PC sont acceptées.'),
      l.length ? C.lignes(l.map(function (x) {
        return C.ligne({ titre: x.nom, cle: 'srv ' + x.id, detail: [x.adresse, x.repond ? api.pluriel(x.modeles.length, 'modèle trouvé', 'modèles trouvés') : 'Ne répond pas : ouvre ce programme.'], attention: !x.repond,
          fin: C.confirme('Retirer', 'Oui, retirer', function () { ordre('srv-ret ' + x.id, { type: 'serveur_retirer', id: x.id }, { ok: 'Serveur retiré.' }); }, { cle: 'srv-ret ' + x.id }),
          dessous: x.modeles.some(function (m) { return !m.ajoute; }) ? h('div', { class: 'coque-dessous' }, C.lignes(x.modeles.filter(function (m) { return !m.ajoute; }).map(function (m) { return C.ligne({ titre: m.nom, cle: 'srvm ' + m.nom, fin: C.bouton('Ajouter', function () { ordre('aj ' + m.nom, { type: 'ajouter', cle: 'srv:' + x.id + ':' + m.nom }, { ok: m.nom + ' est ajouté.' }); }, { cls: 'petit', cle: 'aj ' + m.nom }) }); }))) : null });
      })) : null,
      h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); ordre('srv', { type: 'serveur_ajouter', nom: s.nom.trim(), adresse: s.adresse.trim(), jeton: s.jeton }, { ok: 'Serveur ajouté.' }).then(function (y) { if (y) { ui.serveur = { nom: '', adresse: '', jeton: '' }; C.redessiner(); } }); } },
        C.champ('Son nom', C.saisie(s, 'nom', { id: 'srv-nom', max: 40, requis: true })), C.champ('Son adresse', C.saisie(s, 'adresse', { id: 'srv-adresse', max: 200, place: 'http://127.0.0.1:1234', brut: true, requis: true })), C.champ('Son mot de passe, s’il en a un', C.saisie(s, 'jeton', { id: 'srv-jeton', type: 'password', max: 300 })),
        C.bouton('Ajouter ce serveur', null, { envoi: true, cle: 'srv', id: 'srv-ajouter' }))], { id: 'mod-voie-serveur' });
  }
  function parCompte() {
    return C.brique('Une IA en ligne, avec mon compte', [C.discret('Avec ton abonnement ou une clé gratuite. Le privé ne part jamais : santé, cours, mots de passe et notes sensibles restent sur ton PC.'),
      C.lignes(M.v.nuages.map(function (n) {
        return C.ligne({ titre: n.nom, cle: 'nuage ' + n.id, detail: n.pret ? null : n.pourquoi, fin: n.pret ? null : C.bouton('Connecter', function () { C.ouvrirConnexion(n.id); }, { cls: 'petit', dit: 'Connecter ' + n.nom }),
          dessous: n.pret ? h('div', { class: 'coque-puces' }, n.modeles.map(function (m) { return m.ajoute ? h('span', { class: 'coque-mis', text: m.nom + ' : ajouté' }) : h('button', { class: 'puce', type: 'button', disabled: C.occupe('aj ' + n.id + m.nom), text: 'Ajouter ' + m.nom, onclick: function () { ordre('aj ' + n.id + m.nom, { type: 'ajouter', cle: m.cle || n.id + ':' + m.nom }, { ok: n.nom + ' ' + m.nom + ' est ajouté.' }); } }); })) : null });
      }))], { id: 'mod-voie-compte' });
  }
  function role(r, cle) { return ordre('role ' + r, { type: 'role', role: r, cle: cle }, { ok: 'C’est noté.' }); }
  /* Personne ne parle encore : on propose, Kayd clique */
  function proposition() {
    var v = M.v; if (v.roles.conversation || !v.miens.length) return null;
    return C.brique('Qui te répond ?', [C.dit('Aucun modèle n’est choisi pour la conversation.'), h('div', { class: 'coque-puces' }, v.miens.slice(0, 6).map(function (x) { return h('button', { class: 'puce', type: 'button', text: x.nom, disabled: C.occupe('role conversation'), onclick: function () { role('conversation', x.cle); } }); }), v.miens.length > 1 ? h('button', { class: 'puce', type: 'button', text: 'Auto : JARVIS choisit', onclick: function () { role('conversation', 'auto'); } }) : null)], { id: 'mod-proposition', cls: 'coque-propose' });
  }
  C.page({ id: 'coque-modeles', titre: 'Mes modèles', aide: 'Ajouter, tester et retirer tes IA.', sources: ['modeles'], dessiner: function (el) {
    var v = M.v, vide = !v.miens.length;
    el.appendChild(h('div', { class: 'coque-pile' },
      vide ? h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun modèle' }), C.dit('Un modèle, c’est une IA. JARVIS en a besoin d’au moins un pour te répondre. Trois façons d’en ajouter :'))
        : C.brique(null, [C.lignes(v.miens.map(monModele)), v.carte ? C.discret('Ta carte : ' + v.carte.nom + ', ' + api.nombre(v.carte.memoire_mo / 1024, 0) + ' Go de mémoire.') : null], { id: 'mod-miens' }),
      proposition(), vide ? null : h('p', { class: 'coque-sous', text: 'Ajouter un modèle' }),
      h('div', { class: 'coque-colonnes' }, parOllama(), h('div', { class: 'pile' }, parCompte(), parServeur()))));
  } });

  /* =================================================================
     2. L'EXAMEN
     ================================================================= */
  function sansModele(t) { return h('div', { class: 'coque-vide' }, h('p', { class: 'grand-titre', text: 'Aucun modèle' }), C.dit(t), C.barre(C.bouton('Ajouter un modèle', function () { J.naviguer('#a-modeles/mes'); }, { cls: 'plein' }))); }
  function mot(l, c) { var x = l.find(function (y) { return y[0] === c; }); return x ? x[1] : c; }
  var SORTES = [['contient', 'La réponse contient ce texte'], ['exact', 'La réponse est exactement ce texte'], ['sans', 'La réponse ne contient pas ce texte'], ['relire', 'Je relis moi-même']];
  function questions(l, ok) { return ordre('questions', { type: 'examen_questions', questions: l }, { ok: ok }); }
  C.page({ id: 'coque-examen', titre: 'Examen', aide: 'Comparer tes modèles avec tes propres questions.', sources: ['modeles'], dessiner: function (el) {
    var v = M.v, q = v.examen.questions, res = v.examen.resultats, choisis = ui.choisis = (ui.choisis || v.miens.map(function (x) { return x.cle; })).filter(trouver);
    if (!v.miens.length) { el.appendChild(sansModele('Ajoute d’abord un modèle. L’examen pose tes questions à tous et compare.')); return; }
    var en = C.occupe('examen');
    el.appendChild(h('div', { class: 'coque-pile' }, h('div', { class: 'coque-colonnes' },
      C.brique('Mes questions', [q.length ? C.lignes(q.map(function (x) {
        return C.ligne({ titre: x.question, detail: mot(SORTES, x.sorte) + (x.attendu ? ' : « ' + x.attendu + ' »' : ''), cle: 'question ' + x.id, fin: [C.bouton('Modifier', function () { ui.question = C.copie(x); C.redessiner(); C.descendre('question-form'); }, { cls: 'petit' }), C.confirme('Retirer', 'Oui, retirer', function () { questions(q.filter(function (y) { return y.id !== x.id; })); }, { cle: 'questions' })] });
      })) : h('p', { class: 'vide', text: 'Aucune question. Écris ce que tu demandes vraiment à JARVIS, et ce que tu dois trouver dans une bonne réponse.' }),
        ui.question ? formQuestion(q) : C.barre(C.bouton('Ajouter une question', function () { ui.question = { id: 0, question: '', attendu: '', sorte: 'contient' }; C.redessiner(); C.descendre('question-form'); }, { cls: q.length ? '' : 'plein', id: 'question-neuve' }))]),
      C.brique('Qui passe l’examen', [C.cases(choisis, v.miens.map(function (x) { return [x.cle, x.nom, ou(x)]; }), { id: 'examen-qui', dit: 'Qui passe l’examen', quand: function () { C.redessiner(); } }),
        en && ui.avance ? h('div', { id: 'examen-progres' }, C.progres(ui.avance.fait, ui.avance.total, nomDe(ui.avance.cle) + ' répond :')) : null,
        C.barre(C.bouton('Lancer l’examen', lancer, { cls: 'plein', cle: 'examen', pendant: 'Examen en cours…', eteint: !q.length || !choisis.length || v.occupe, id: 'examen-lancer' }), en ? C.bouton('Arrêter', C.arreter, { cls: 'discret', id: 'examen-arreter' }) : null),
        C.discret(!q.length ? 'Il faut au moins une question.' : choisis.some(function (c) { return !local(c); }) ? 'Les modèles en ligne utilisent ton abonnement.' : 'Tout se passe sur ton PC.')])),
      res.length ? tableau(res) : null));
  } });
  function formQuestion(q) {
    var x = ui.question;
    return h('form', { class: 'formulaire coque-dessous', id: 'question-form', onsubmit: function (e) {
      e.preventDefault(); if (!x.question.trim()) return; if (x.sorte !== 'relire' && !x.attendu.trim()) { C.rater('Écris le texte à chercher, ou choisis « Je relis moi-même ».'); return; }
      var n = C.copie(q), i = n.findIndex(function (y) { return y.id === x.id; }); if (x.id && i >= 0) n[i] = x; else n.push(x);
      questions(n, 'Question gardée.').then(function (y) { if (y) { ui.question = null; C.redessiner(); } });
    } }, C.champ('La question', C.saisie(x, 'question', { id: 'question-texte', lignes: 2, max: 1500, requis: true }), null, 'large'), C.champ('Comment juger', C.liste(x, 'sorte', SORTES, { id: 'question-sorte' })),
      x.sorte === 'relire' ? null : C.champ('Le texte', C.saisie(x, 'attendu', { id: 'question-attendu', max: 300 }), x.sorte === 'contient' ? 'Un mot ou un nombre suffit.' : null), M.v.examen.resultats.length ? h('p', { class: 'discret large', text: 'Changer une question efface les anciens résultats.' }) : null,
      h('div', { class: 'barre-actions large' }, C.bouton('Garder', null, { cls: 'plein', envoi: true, cle: 'questions', id: 'question-garder' }), C.bouton('Annuler', function () { ui.question = null; C.redessiner(); }, { cls: 'discret' })));
  }
  function lancer() {
    ui.avance = { cle: ui.choisis[0], fait: 0, total: ui.choisis.length * M.v.examen.questions.length };
    var voir = C.calme(function () { C.redessiner('modeles'); });
    C.agir('examen', 'modeles_examiner', { cles: ui.choisis.slice() }, { relire: ['modeles'], ok: 'Examen terminé.', suivi: function (m) { if (m.cle && m.total) ui.avance = m; voir(); } }).then(function () { ui.avance = null; C.redessiner(); });
  }
  function tableau(res) {
    var l = res.slice().sort(function (a, b) { return b.reussies / (b.total || 1) - a.reussies / (a.total || 1) || (b.vitesse || 0) - (a.vitesse || 0); }), q = M.v.examen.questions, vu = l.find(function (r) { return r.cle === ui.voir; });
    return C.brique('Résultats', [h('div', { class: 'coque-table' }, h('table', { id: 'examen-table' }, h('thead', {}, h('tr', {}, ['Modèle', 'Réussites', 'Vitesse', 'Premier mot', 'Quand', ''].map(function (t) { return h('th', { scope: 'col', text: t }); }))),
      h('tbody', {}, l.map(function (r) {
        return h('tr', { 'data-ligne': 'res ' + r.cle, class: vu === r ? 'choisi' : null }, h('th', { scope: 'row', text: nomDe(r.cle) }), h('td', {}, r.total ? h('span', { class: 'coque-note-ex' }, h('b', { text: r.reussies + ' sur ' + r.total }), h('i', {}, h('b', { style: 'width:' + Math.round(100 * r.reussies / r.total) + '%' }))) : 'à relire'),
          h('td', { text: r.vitesse ? vitesse(r.vitesse) : 'inconnue' }), h('td', { text: r.premier_mot_ms == null ? 'inconnu' : 'en ' + secondes(r.premier_mot_ms) }), h('td', { text: C.quand(r.t) }),
          h('td', {}, C.bouton('Réponses', function () { ui.voir = vu === r ? null : r.cle; C.redessiner(); C.descendre('examen-reponses'); }, { cls: 'petit', ouvert: vu === r, dit: 'Réponses de ' + nomDe(r.cle) })));
      })))), vu ? h('div', { id: 'examen-reponses', class: 'coque-dessous' }, h('h3', { text: 'Ce que ' + nomDe(vu.cle) + ' a répondu' }), h('ul', { class: 'coque-reponses' }, vu.reponses.map(function (x) {
        var y = q.find(function (z) { return z.id === x.id; }), rate = (vu.ratees || []).indexOf(x.id) >= 0, moi = y && y.sorte === 'relire';
        return h('li', { class: rate ? 'rate' : null }, h('b', { text: (moi ? 'À relire' : rate ? 'Raté' : 'Réussi') + (y ? ' : ' + y.question : '') }), h('p', { text: x.texte || 'Aucune réponse.' }));
      }))) : null], { id: 'examen-resultats' });
  }

  /* ---------------- La mini-app et son aide ---------------- */
  C.fiche({ id: 'modeles', nom: 'Modèles', question: 'Qui réfléchit pour moi ?', entree: true,
    app: { onglets: [{ id: 'mes', nom: 'Mes modèles', module: 'coque-modeles' }, { id: 'examen', nom: 'Examen', module: 'coque-examen' }] } });
  C.aide('modeles/mes', 'Un modèle, c’est une IA. Ici, tu ajoutes les tiens, tu les testes et tu les retires.', 'Choisis une des trois façons d’en ajouter un. « Sur mon PC » : rien ne part sur internet.', ['Un jeton est un petit morceau de mot. Plus il y en a par seconde, plus il écrit vite.', 'Si un modèle ne tient pas sur ta carte graphique, il est lent.'], ['ouvre Modèles', 'passe en local']);
  C.aide('modeles/examen', 'Tu poses tes propres questions à plusieurs modèles et tu compares leurs réponses.', 'Écris une question et le mot que tu dois trouver dans la réponse, puis « Lancer l’examen ».', ['Lis les réponses : la note ne dit pas tout.'], ['ouvre Examen']);
})();
