/* =====================================================================
   WIDGET « Révisions » : projet à part, coupé tant que Kayd ne l'active pas
   Planning (du code), chapitres tirés des cours déposés, séances de 60 min
   refaites depuis le cours, correction, questions aux cours.
   Tout ce qui est scolaire vit ici et dans projets/revisions/.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont;
  var etat = null, ouverte = null, chrono = null, copie = '', vus = {}, question = { q: '', m: '', r: null, attend: false }, onglet = 'planning';
  var NOM = /* langue:non */'Révisions'/* langue:oui */, note = null, liste = { q: '', l: null };
  var JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'], NIVEAUX = { acquis: 'acquis', a_revoir: 'à revoir', pas_acquis: 'pas acquis' };
  var PHASES = [[10, 'Quiz'], [50, 'Exercices'], [60, 'Rends ta copie']];

  function lire() {
    return J.moteur.lire('revisions').then(function (x) { if (x) J.redessinerDoux(); return x; });
  }
  function rate(e) { J.dire(String(e), 12000); }
  function ordre(o) { return Pont.appeler('revisions_ordre', { ordre: o }).then(lire, function (e) { rate(e); return lire(); }); }
  function travail(t) { return Pont.appeler('revisions_travail', { travail: t }).then(lire, function (e) { rate(e); return lire(); }); }
  function regler(x) { var r = JSON.parse(JSON.stringify(etat.reglages)); Object.keys(x).forEach(function (k) { r[k] = x[k]; }); return ordre({ quoi: 'regler', reglages: r }); }
  function chap(c) { return etat.chapitres.find(function (x) { return x.chemin === c; }); }
  function titre(c) { var x = chap(c); return x ? x.titre : c.split('/').pop().replace(/\.md$/, ''); }
  function prevues() { return etat.seances.filter(function (s) { return s.etat === 'prevue'; }); }
  function pct(v) { return v == null ? 'jamais vu' : Math.round(v * 100) + ' %'; }
  function jourDit(api, j) { return j === etat.jour ? 'aujourd’hui' : j === api.auj(1) ? 'demain' : api.jourMoyen(j); }
  function b(t, fn, genre) { return J.api.h('button', { class: 'btn petit' + (genre ? ' ' + genre : ''), type: 'button', text: t, onclick: fn }); }

  /* « Corriger », pour ce que le Réviseur écrit : tout reste dans le carnet des Révisions */
  function corriger(cle, genre, demande, reponse) { return J.corriger ? J.corriger('rev' + cle, { espace: NOM, agent: /* langue:non */'Réviseur'/* langue:oui */, source: 'seance:' + cle, genre: genre, demande: demande, reponse: reponse }) : null; }

  /* --- Une note de cours : elle n'est dans aucune liste générale, elle s'ouvre ici --- */
  function voirCours(chemin) {
    note = { chemin: chemin, texte: null, base: '' };
    Pont.appeler('note_lire', { chemin: chemin }).then(function (x) { if (note && note.chemin === chemin) { note.texte = note.base = x.texte; note.bloquee = x.ne_pas_toucher; J.rafraichir(); } }, function (e) { note = null; rate(e); J.rafraichir(); });
    if (J.moduleVisible('revisions')) J.rafraichir(); else J.naviguer('#a-revisions/planning');
  }
  J.noteEtanche = function (id) { var d = etat && etat.reglages.actif && etat.reglages.dossier; if (!d || String(id).toLowerCase().indexOf(d.toLowerCase() + '/') !== 0) return false; voirCours(id); return true; };
  /* Le moteur réunit ce qui a changé ailleurs ; si les deux changements se touchent, il garde les deux versions et le dit */
  function garderNote() {
    if (!note || note.texte == null || note.texte === note.base) return Promise.resolve();
    var n = note, t = n.texte;
    return Pont.appeler('note_synchroniser', { chemin: n.chemin, texte: t, base: n.base }).then(function (r) {
      if (r.etat !== /* langue:non */'fait'/* langue:oui */ || r.conflit) rate(r.message);
      if (r.fusion != null && n.texte === t) n.texte = r.fusion;
      n.base = r.fusion != null ? r.fusion : t;
    }, rate);
  }
  function pageNote(el, api) {
    var h = api.h, n = note, champ = null, titreNote = n.chemin.split('/').pop().replace(/\.md$/, '');
    function suivre(id, t, cible) { var c = String(cible || id || '').replace(/\.md$/, '').split('/').pop().toLowerCase(); Pont.appeler('revisions_notes', { mots: c }).then(function (l) { var x = l.find(function (y) { return y.titre.toLowerCase() === c; }); if (x) garderNote().then(function () { voirCours(x.chemin); }); else J.dire('Cette note n’est pas dans tes cours.'); }, rate); }
    if (n.ecrire) { champ = h('textarea', { rows: '22', id: 'cours-texte', 'aria-label': 'Texte de la note', oninput: function () { n.texte = champ.value; }, onblur: garderNote }); champ.value = n.texte; }
    api.page(el, { scene: api.panneau(titreNote, null, h('div', { class: 'choix lu-onglets' }, b('Retour', function () { garderNote().then(function () { note = null; J.rafraichir(); }); }, 'discret'), n.texte == null || n.bloquee ? null : b(n.ecrire ? 'Lire' : 'Écrire', function () { garderNote().then(function () { n.ecrire = !n.ecrire; J.rafraichir(); }); })),
      n.texte == null ? h('p', { class: 'phrase', text: 'Lecture en cours.' }) : champ || h('div', { class: 'note-lue', id: 'cours-lu' }, J.rendu(n.texte, { chemin: n.chemin, cocher: false, ouvrir: suivre, resoudre: function () { return null; } }))),
      cote: [api.panneau('Une note de cours', null, h('p', { class: 'texte-aide', text: 'Elle reste dans Révisions : ni la sphère, ni la recherche générale, ni tes idées ne la voient.' }))] });
  }

  /* --- Tes documents et tes notes de cours --- */
  function chercherNotes(q) { liste.q = q; Pont.appeler('revisions_notes', { mots: q }).then(function (l) { if (liste.q === q) { liste.l = l; J.redessinerDoux(); } }, rate); }
  var attendQ = 0;
  function pageDocuments(el, api) {
    var h = api.h, docs = etat.documents || [];
    if (!liste.l) { liste.l = []; chercherNotes(''); }
    var ul = h('ul', { class: 'liste', id: 'cours-notes' }, liste.l.slice(0, 60).map(function (x) { return h('li', {}, h('span', { class: 'lt', text: x.titre }), b('Ouvrir', function () { voirCours(x.chemin); }, 'discret')); }));
    var q = h('input', { type: 'search', class: 'recherche-champ', id: 'cours-chercher', value: liste.q, placeholder: 'Chercher dans tes cours', 'aria-label': 'Chercher dans tes cours', oninput: function () { liste.q = q.value; clearTimeout(attendQ); attendQ = setTimeout(function () { chercherNotes(q.value); }, 250); } });
    api.page(el, { scene: h('div', { class: 'pile' }, choixOnglet(api),
      api.panneau('Tes documents de cours', docs.length ? api.pluriel(docs.length, 'reçu', 'reçus') : null, docs.length ? h('ul', { class: 'liste' }, docs.map(function (r) {
        var fini = r.etat === 'fini';
        return h('li', { 'data-doc': r.empreinte }, h('span', { class: 'lt' }, h('b', { text: r.nom }), h('span', { class: r.doutes || !fini ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: !fini ? r.raison || r.etat : r.doutes ? api.pluriel(r.doutes, 'passage à vérifier', 'passages à vérifier') : r.genre })),
          fini && r.fiche ? b('Voir la fiche', function () { J.ouvrirFiche(r.empreinte); }, r.doutes ? 'plein' : '') : null, r.note ? b('Ouvrir la note', function () { voirCours(r.note); }, 'discret') : null);
      })) : h('p', { class: 'texte-aide', text: 'Dépose un cours pour commencer.' })),
      api.panneau('Tes notes de cours', null, q, liste.l.length ? ul : h('p', { class: 'texte-aide', text: liste.q ? 'Rien trouvé.' : 'Aucune note pour l’instant.' }))),
      cote: [depot(api), J.panneauEcriture ? J.panneauEcriture(api, NOM) : null, api.panneau('Étanche', null, h('p', { class: 'texte-aide', text: 'Rien de tes cours ne sort d’ici. Dehors : seulement la matière et la date d’un contrôle, d’un devoir, d’un cours changé, et tes séances.' }))].filter(Boolean) });
  }

  /* --- Une séance --- */
  function ouvrir(id) {
    ouverte = id; copie = ''; vus = {}; chrono = null; J.rafraichir();
    var x = etat.contenus[id];
    if (!x) travail({ quoi: 'preparer', id: id });
  }
  function reste() { if (!chrono) return null; var s = Math.max(0, 3600 - Math.round((Date.now() - chrono) / 1000)), fait = 60 - s / 60, p = PHASES.find(function (y) { return fait < y[0]; }); return { texte: Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2), phase: p ? p[1] : 'Terminé' }; }
  setInterval(function () { // seulement le chrono : la page n'est pas redessinée (Kayd écrit sa copie)
    var el = chrono && document.getElementById('seance-chrono'), r = el && reste(); if (r && !document.hidden) { el.textContent = r.texte; el.nextSibling.textContent = r.phase; }
  }, 1000);

  function pageSeance(el, api) {
    var h = api.h, s = etat.seances.find(function (x) { return x.id === ouverte; }), c = etat.contenus[ouverte];
    if (!s) { ouverte = null; return pagePlanning(el, api); }
    var retour = b('Retour au planning', function () { ouverte = null; J.rafraichir(); }, 'discret');
    if (!c) { api.page(el, { scene: api.panneau(titre(s.chapitre), null, h('p', { class: 'phrase', text: etat.en_cours ? etat.en_cours.nom + ' : ' + etat.en_cours.fait + ' sur ' + etat.en_cours.total : 'Séance pas encore préparée.' }), h('div', { class: 'choix' }, etat.en_cours ? null : b('Préparer', function () { travail({ quoi: 'preparer', id: s.id }); }, 'plein'), retour)) }); return; }
    var contenu = c[0], k = c[1], r = reste();
    var quiz = api.panneau('Quiz · 10 min', api.pluriel(contenu.quiz.length, 'question', 'questions'), h('ul', { class: 'liste' }, contenu.quiz.map(function (q, i) {
      var v = vus[i];
      function dire(su) { vus[i] = su ? 'su' : 'non'; ordre({ quoi: 'su', chapitre: s.chapitre, notion: q.notion || q.question, su: su }); }
      return h('li', {}, h('span', { class: 'lt' }, h('b', { text: (i + 1) + '. ' + q.question }), v ? h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: q.reponse }) : null, v ? corriger(s.id + ':q' + i, 'ecrire', 'Question de quiz sur « ' + titre(s.chapitre) + ' »', q.question + '\n' + q.reponse) : null),
        !v ? b('Voir', function () { vus[i] = 'vu'; J.rafraichir(); }) : v === 'vu' ? [b('Je savais', function () { dire(true); }, 'plein'), b('Non', function () { dire(false); }, 'discret')] : h('span', { class: v === 'su' ? 'message-ok' : 'message-attention', text: v === 'su' ? 'su' : 'à revoir' }));
    })));
    var exos = contenu.exercices.map(function (e, i) {
      var z = k && k.exercices[i];
      return api.panneau('Exercice ' + (i + 1) + ' · ' + e.titre, (z ? api.nombre(z.points) + ' / ' : '') + api.nombre(e.points) + ' pts', h('p', { class: 'enonce', text: e.enonce }), z ? h('p', { class: z.points < z.sur * 0.8 ? 'message-attention' : 'message-ok', text: z.remarque }) : null,
        k ? h('details', { class: 'corrige' }, h('summary', { text: 'Corrigé' }), h('p', { class: 'enonce', text: e.corrige })) : null, corriger(s.id + ':e' + i, z ? 'juger' : 'ecrire', (z ? 'Correction de l’exercice « ' : 'Exercice « ') + e.titre + ' »', z ? z.remarque : e.enonce + '\n' + e.corrige));
    });
    var champ = h('textarea', { rows: '10', 'aria-label': 'Ta copie', placeholder: 'Exercice 1 : …', oninput: function () { copie = champ.value; } }); champ.value = copie;
    var rendre = k ? api.panneau('Ta note', null, api.chiffres([['Note', api.nombre(k.note), k.note < 10, '/ 20'], ['Confiance', Math.round(k.confiance * 100), k.confiance < 0.6, '%']]),
      k.confiance < 0.6 ? h('p', { class: 'message-attention', text: 'Les deux corrections ne sont pas d’accord : relis avec le corrigé. Rien n’a été retenu.' }) : null,
      h('ul', { class: 'liste' }, k.notions.map(function (n) { return h('li', {}, h('span', { class: 'lt', text: n[0] }), h('span', { class: n[1] === 'acquis' ? 'message-ok' : 'message-attention', text: NIVEAUX[n[1]] })); })))
      : api.panneau('Ta copie · 10 min', null, champ, h('div', { class: 'choix', style: 'margin-top:12px' }, b('Lire une photo', function () { Pont.appeler('revisions_copie').then(function (t) { if (t) { copie = t; J.dire('Relis : ce qui est marqué ⚠ est mal lu.', 9000); } lire(); }, rate); }),
        etat.en_cours ? null : b('Corriger', function () { travail({ quoi: 'corriger', id: s.id, copie: copie }); }, 'plein')), h('p', { class: 'texte-aide', text: etat.en_cours ? etat.en_cours.nom + ' : ' + etat.en_cours.fait + ' sur ' + etat.en_cours.total : 'Correction sur ton PC, deux fois ; la note la plus basse est gardée.' }));
    var horloge = h('div', { class: 'chrono' }, h('b', { id: 'seance-chrono', text: r ? r.texte : '60:00' }), h('span', { text: r ? r.phase : 'Quiz, exercices, copie' }));
    api.page(el, { scene: h('div', { class: 'pile' }, quiz, exos), cote: [api.panneau(titre(s.chapitre), jourDit(api, s.jour), k ? null : horloge, h('div', { class: 'choix' }, !k && !chrono ? b('Démarrer', function () { chrono = Date.now(); J.rafraichir(); }, 'plein') : null, retour)), rendre] });
  }

  /* --- Le planning --- */
  function pagePlanning(el, api) {
    var h = api.h, l = prevues(), retard = etat.seances.filter(function (s) { return s.etat === 'pas_faite'; }).length;
    var listeS = l.length ? h('ul', { class: 'liste' }, l.slice(0, 21).map(function (s) {
      var date = h('input', { type: 'date', class: 'date', min: etat.jour, value: s.jour, 'aria-label': 'Déplacer', onchange: function () { if (date.value) ordre({ quoi: 'seance_deplacer', id: s.id, jour: date.value }); } }), k = etat.controles.find(function (c) { return c.id === s.controle; });
      return h('li', {}, h('span', { class: 'lt' }, h('b', { text: titre(s.chapitre) }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: jourDit(api, s.jour) + (etat.agenda.heures[s.id] ? ' à ' + api.heure(Date.parse(etat.agenda.heures[s.id])) : '') + (k ? ' · contrôle ' + jourDit(api, k.jour) : ' · à revoir') + (s.fixe ? ' · déplacée par toi' : '') })), date,
        s.jour === etat.jour ? [b('Commencer', function () { ouvrir(s.id); }, 'plein'), b('Fait', function () { ordre({ quoi: 'seance_finir', id: s.id, faite: true }); }), b('Pas fait', function () { ordre({ quoi: 'seance_finir', id: s.id, faite: false }); }, 'discret')] : b('Ouvrir', function () { ouvrir(s.id); }, 'discret'));
    })) : h('p', { class: 'texte-aide', text: etat.chapitres.length ? 'Ajoute un contrôle : les séances se placent seules.' : 'Dépose un cours pour commencer.' });
    var cM = h('select', { 'aria-label': 'Matière' }, etat.matieres.map(function (m) { return h('option', { value: m, text: m }); })), cT = h('input', { type: 'text', maxlength: '100', placeholder: 'Type d’épreuve' }), cJ = h('input', { type: 'date', min: api.auj(1), value: api.auj(7) }), zone = h('div', { class: 'choix' });
    function chapitresDe() { zone.replaceChildren.apply(zone, etat.chapitres.filter(function (c) { return c.matiere === cM.value; }).map(function (c) { return h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', value: c.chemin }), c.titre); })); }
    cM.onchange = chapitresDe; chapitresDe();
    var controles = api.panneau('Contrôles', null, etat.controles.filter(function (c) { return c.jour >= etat.jour; }).length ? h('ul', { class: 'liste' }, etat.controles.filter(function (c) { return c.jour >= etat.jour; }).map(function (c) {
      var court = etat.courts.indexOf(c.id) >= 0;
      return h('li', {}, h('span', { class: 'lt' }, h('b', { text: c.matiere + (c.titre ? ' · ' + c.titre : '') }), h('span', { class: court ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: jourDit(api, c.jour) + (court ? ' · pas la place pour 2 séances' : '') + (c.pronote ? ' · Pronote' : '') }), c.pronote && c.devine ? h('span', { class: 'message-attention', style: 'display:block;margin:0', text: c.chapitres.length ? 'Chapitre supposé : ' + titre(c.chapitres[0]) : 'Aucun chapitre dans cette matière.' }) : null), c.devine ? auProgramme(c) : null, b('Retirer', function () { ordre({ quoi: 'controle_retirer', id: c.id }); }, 'discret'));
    })) : null, etat.chapitres.length ? h('details', {}, h('summary', { text: 'Ajouter un contrôle' }), h('form', { class: 'formulaire', onsubmit: function (e) {
      e.preventDefault();
      ordre({ quoi: 'controle_ajouter', matiere: cM.value, titre: cT.value, jour: cJ.value, chapitres: [].map.call(zone.querySelectorAll('input:checked'), function (x) { return x.value; }) });
    } }, api.champ('Matière', cM), api.champ('Date', cJ, 'court'), api.champ('Type', cT), zone, h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }))) : h('p', { class: 'texte-aide', text: 'Il faut d’abord un chapitre.' }));
    api.page(el, { scene: h('div', { class: 'pile' }, choixOnglet(api), api.panneau('Tes séances', retard ? api.pluriel(retard, 'manquée', 'manquées') : null, listeS)), cote: [controles, depot(api), lienAgenda(api)] });
  }
  /* L'agenda Apple : JARVIS n'écrit que dans les blocs du calendrier choisi */
  function lienAgenda(api) {
    var h = api.h, a = etat.agenda, r = etat.reglages, panne = a.panne ? h('p', { class: 'message-attention', text: a.panne }) : null;
    if (!a.relie) {
      var id = h('input', { type: 'email', autocomplete: 'off', id: 'agenda-id' }), mdp = h('input', { type: 'password', autocomplete: 'off', placeholder: 'xxxx-xxxx-xxxx-xxxx', id: 'agenda-mdp' });
      return api.panneau('Agenda Apple', null, h('details', {}, h('summary', { text: 'Relier l’agenda' }), h('p', { class: 'texte-aide', text: 'Sur account.apple.com, crée un mot de passe d’application. Il est rangé dans Windows.' }),
        h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); var m = mdp.value; mdp.value = ''; Pont.appeler('revisions_agenda', { identifiant: id.value, motDePasse: m }).then(lire, rate); } }, api.champ('Identifiant Apple', id), api.champ('Mot de passe d’application', mdp), h('button', { class: 'btn plein', type: 'submit', text: 'Relier' }))));
    }
    var s = h('select', { 'aria-label': 'Calendrier de révisions', onchange: function () { regler({ calendrier: s.value, agenda: !!s.value }).then(function () { if (s.value) travail({ quoi: 'agenda' }); }); } }, [''].concat(a.calendriers.filter(function (c) { return c.ecriture; })).map(function (c) { return c ? h('option', { value: c.adresse, text: c.nom, selected: c.adresse === r.calendrier }) : h('option', { value: '', text: 'Choisir' }); }));
    return api.panneau('Agenda Apple', a.lu ? 'vu à ' + api.heure(a.lu) : null, panne, h('div', { class: 'formulaire' }, api.champ('Ton calendrier de révisions', s)),
      a.sans_bloc.length ? h('p', { class: 'message-attention', text: api.pluriel(a.sans_bloc.length, 'séance sans bloc libre', 'séances sans bloc libre') + '. Ajoute un bloc d’une heure ce jour-là.' }) : h('p', { class: 'texte-aide', text: 'JARVIS place ses séances dans les blocs que tu poses. Déplace-les où tu veux.' }),
      h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', checked: r.agenda_infos !== false, id: 'agenda-infos', onchange: function (e) { regler({ agenda_infos: e.target.checked }); } }), 'Y noter aussi contrôles, devoirs et cours changés'),
      h('p', { class: 'texte-aide', text: 'La matière et la date, rien d’autre.' }),
      h('div', { class: 'choix' }, r.calendrier && !etat.en_cours ? b('Accorder', function () { travail({ quoi: 'agenda' }); }) : null, r.calendrier ? b(r.agenda ? 'Couper' : 'Rallumer', function () { regler({ agenda: !r.agenda }); }, 'discret') : null, b('Oublier', function () { ordre({ quoi: 'agenda_oublier' }); }, 'discret')));
  }
  /* Pronote ne dit pas ce qui est au programme : Kayd confirme ou change d'un geste */
  function auProgramme(c) {
    var h = J.api.h, l = etat.chapitres.filter(function (x) { return x.matiere === c.matiere; });
    if (!l.length) return null;
    var s = h('select', { 'aria-label': 'Chapitre au programme' }, l.map(function (x) { return h('option', { value: x.chemin, text: x.titre, selected: x.chemin === c.chapitres[0] }); }));
    return [s, b('Confirmer', function () { ordre({ quoi: 'controle_chapitres', id: c.id, chapitres: [s.value] }); })];
  }
  function depot(api) {
    var h = api.h, c = etat.en_cours;
    return api.panneau('Tes cours', etat.a_traiter ? api.pluriel(etat.a_traiter, 'à lire', 'à lire') : null, h('p', { class: 'texte-aide', style: 'overflow-wrap:anywhere', text: 'Pose photos, PDF et textes dans « ' + etat.reglages.dossier + '/Dépôt ». Ils sont lus quand le PC est libre, sans rien envoyer.' }),
      c ? h('p', { text: c.nom + ' : ' + c.fait + ' sur ' + c.total }) : h('div', { class: 'choix' }, b('Traiter maintenant', function () { travail({ quoi: 'traiter' }); }, 'plein')));
  }
  function choixOnglet(api) {
    return api.h('div', { class: 'segment', role: 'group', 'aria-label': 'Vue', id: 'revisions-vues' }, [['planning', 'Planning'], ['chapitres', 'Chapitres'], ['suivi', 'Suivi'], ['atelier', 'Atelier'], ['documents', 'Documents'], J.brique('appris') ? ['appris', 'J’ai appris'] : null, J.brique('entraineur') ? ['progression', 'Progression'] : null, ['reglages', 'Réglages']].filter(Boolean).map(function (x) {
      return api.h('button', { type: 'button', class: onglet === x[0] ? 'actif' : '', 'aria-pressed': String(onglet === x[0]), text: x[1], onclick: function () { onglet = x[0]; J.rafraichir(); } });
    }));
  }

  function pageChapitres(el, api) {
    var h = api.h;
    var doutes = etat.a_classer.length ? api.panneau('À classer', api.pluriel(etat.a_classer.length, 'cours', 'cours'), h('ul', { class: 'liste' }, etat.a_classer.map(function (d) {
      var m = h('select', { 'aria-label': 'Matière' }, etat.matieres.map(function (x) { return h('option', { value: x, text: x, selected: x === d.matiere }); })), t = h('input', { type: 'text', maxlength: '80', value: d.chapitre, 'aria-label': 'Chapitre' });
      return h('li', { class: 'large' }, h('span', { class: 'lt' }, h('b', { text: d.note.split('/').pop().replace(/\.md$/, '') }), h('span', { class: 'message-attention', style: 'display:block;margin:0', text: d.raison || 'Classé par toi, en attente de lecture.' })), h('div', { class: 'choix' }, b('Voir', function () { voirCours(d.note); }, 'discret'), m, t, b('Valider', function () { ordre({ quoi: 'classer', note: d.note, matiere: m.value, chapitre: t.value }); }, 'plein')));
    }))) : null;
    var par = etat.matieres.map(function (m) {
      var l = etat.chapitres.filter(function (c) { return c.matiere === m; });
      return l.length ? api.panneau(m, api.pluriel(l.length, 'chapitre', 'chapitres'), h('ul', { class: 'liste' }, l.map(function (c) {
        var faibles = c.notions.filter(function (n) { return n.niveau === 'pas_acquis' || n.niveau === 'a_revoir'; });
        return h('li', {}, h('span', { class: 'lt' }, h('b', { text: c.titre }), h('span', { class: faibles.length ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: pct(c.maitrise) + (faibles.length ? ' · fragile : ' + faibles.slice(0, 3).map(function (n) { return n.nom; }).join(', ') : ' · ' + api.pluriel(c.notions.length, 'notion', 'notions')) })),
          b('Ouvrir', function () { voirCours(c.chemin); }, 'discret'), b('Réviser', function () { ordre({ quoi: 'seance_ajouter', chapitre: c.chemin, jour: etat.jour }).then(function () { var s = prevues().filter(function (x) { return x.chapitre === c.chemin && x.jour === etat.jour; }).pop(); if (s) ouvrir(s.id); }); }));
      }))) : null;
    }).filter(Boolean);
    api.page(el, { scene: h('div', { class: 'pile' }, choixOnglet(api), doutes, par.length ? par : api.panneau('Chapitres', null, h('p', { class: 'texte-aide', text: 'Aucun chapitre pour l’instant.' }))), cote: [depot(api), notes(api)].filter(Boolean) });
  }
  /* Les notes obtenues aux séances, dans l'ordre */
  function notes(api) {
    var l = etat.seances.filter(function (s) { return s.note != null; });
    return l.length > 1 ? api.panneau('Tes notes de séance', null, api.courbe(l.map(function (s) { return s.note; }), { min: 0, max: 20 })) : null;
  }

  /* --- Le suivi : maîtrise, notes, prévisions --- */
  var vueSuivi = 'maitrise', matNotes = '';
  function pageSuivi(el, api) {
    var h = api.h, p = etat.pronote, corps;
    var seg = h('div', { class: 'segment', role: 'group', 'aria-label': 'Progression', id: 'suivi-vues' }, [['maitrise', 'Maîtrise'], ['notes', 'Notes'], ['prevision', 'Prévisions']].map(function (x) {
      return h('button', { type: 'button', class: vueSuivi === x[0] ? 'actif' : '', 'aria-pressed': String(vueSuivi === x[0]), text: x[1], onclick: function () { vueSuivi = x[0]; J.rafraichir(); } });
    }));
    function vide(t) { return h('p', { class: 'texte-aide', text: t }); }
    if (vueSuivi === 'maitrise') {
      var l = etat.chapitres.filter(function (c) { return c.maitrise != null; }).sort(function (a, c) { return a.maitrise - c.maitrise; });
      corps = l.length ? h('ul', { class: 'liste' }, l.map(function (c) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: c.titre }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: c.matiere })), h('span', { class: 'part', role: 'img', 'aria-label': pct(c.maitrise) }, h('i', { style: 'width:' + Math.round(c.maitrise * 100) + '%' })), h('b', { class: 'part-pct', text: pct(c.maitrise) })); })) : vide('Fais une première séance : chaque notion est notée.');
    } else if (vueSuivi === 'notes') {
      var ms = p.notes.map(function (n) { return n.matiere; }).filter(function (m, i, t) { return t.indexOf(m) === i; }).sort();
      if (ms.indexOf(matNotes) < 0) matNotes = ms[0] || '';
      var ns = p.notes.filter(function (n) { return n.matiere === matNotes && n.sur_20 != null; }).sort(function (a, c) { return a.jour < c.jour ? -1 : 1; });
      var sel = h('select', { 'aria-label': 'Matière', onchange: function () { matNotes = sel.value; J.rafraichir(); } }, ms.map(function (m) { return h('option', { value: m, text: m, selected: m === matNotes }); }));
      corps = ms.length ? h('div', { class: 'pile' }, h('div', { class: 'choix' }, sel), ns.length > 1 ? api.courbe(ns.map(function (n) { return n.sur_20; }), { min: 0, max: 20 }) : null,
        h('ul', { class: 'liste' }, ns.slice(-8).reverse().map(function (n) { return h('li', {}, h('span', { class: 'lt', text: api.jourMoyen(n.jour) + (n.sujet ? ' · ' + n.sujet : '') }), h('b', { text: n.note + ' / ' + n.sur })); }))) : vide('Les notes viennent de Pronote.');
    } else {
      corps = p.previsions.length ? h('ul', { class: 'liste' }, p.previsions.map(function (v) {
        var parJour = {}; v.jours.forEach(function (x) { parJour[x[0]] = x[1]; });
        var max = Math.max.apply(null, v.jours.map(function (x) { return x[1]; }).concat([0.01])), cases = [];
        for (var i = 1; i <= 21; i++) { var j = api.auj(i), q = parJour[j]; cases.push(h('i', { title: api.jourMoyen(j) + (q ? ' : ' + Math.round(q * 100) + ' %' : ''), style: 'opacity:' + (q ? (0.25 + 0.75 * q / max).toFixed(2) : 0.07) })); }
        return h('li', { class: 'large' }, h('span', { class: 'lt' }, h('b', { text: v.matiere }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: api.majuscule(v.raisons.join(', ')) + '.' + (v.justesse[1] ? ' Juste ' + v.justesse[0] + ' fois sur ' + v.justesse[1] + ' par le passé.' : '') })), h('b', { class: 'part-pct', text: Math.round(v.total * 100) + ' %' }), h('span', { class: 'calendrier-chances', role: 'img', 'aria-label': 'Les 21 prochains jours' }, cases));
      })) : vide('Il faut au moins 4 notes dans une matière.');
    }
    var titres = { maitrise: 'Ce que tu maîtrises', notes: 'Tes notes', prevision: 'Contrôle probable sous 3 semaines' };
    var devoirs = p.devoirs.filter(function (d) { return !d.fait; });
    api.page(el, { scene: h('div', { class: 'pile' }, choixOnglet(api), api.panneau(titres[vueSuivi], null, seg, corps)), cote: [lienPronote(api),
      devoirs.length ? api.panneau('Devoirs', String(devoirs.length), h('ul', { class: 'liste' }, devoirs.slice(0, 12).map(function (d) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: d.matiere + ' · ' + jourDit(api, d.pour) }), h('span', { class: 'texte-aide', style: 'display:block;margin:0;white-space:pre-wrap', text: api.couper(d.texte, 220) }))); }))) : null, emploi(api), notes(api)].filter(Boolean) });
  }
  function emploi(api) {
    var h = api.h, l = etat.pronote.cours.filter(function (c) { return c.fin > new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19); }).sort(function (a, c) { return a.debut < c.debut ? -1 : 1; });
    if (!l.length) return null;
    var j = l[0].debut.slice(0, 10);
    return api.panneau('Cours', jourDit(api, j), h('ul', { class: 'liste' }, l.filter(function (c) { return c.debut.slice(0, 10) === j; }).map(function (c) { return h('li', {}, h('span', { class: 'lt', text: c.debut.slice(11, 16) + ' · ' + c.matiere + (c.salle ? ' · ' + c.salle : '') }), c.annule || c.change ? h('span', { class: 'message-attention', text: c.annule ? 'annulé' : 'changé' }) : c.controle ? h('span', { class: 'message-attention', text: 'contrôle' }) : null); })));
  }
  function lienPronote(api) {
    var h = api.h, p = etat.pronote;
    if (!p.installe) return api.panneau('Pronote', null, h('p', { class: 'texte-aide', text: 'Le lecteur de Pronote n’est pas dans cette installation.' }));
    if (p.relie && !p.a_relier) return api.panneau('Pronote', p.lu ? 'lu à ' + api.heure(p.lu) : null, p.panne ? h('p', { class: 'message-attention', text: p.panne }) : h('p', { class: 'texte-aide', text: 'Lecture seule, toutes les 3 heures et avant chaque séance.' }),
      h('div', { class: 'choix' }, etat.en_cours ? null : b('Lire maintenant', function () { travail({ quoi: 'pronote' }); }), b(etat.reglages.pronote ? 'Couper' : 'Rallumer', function () { regler({ pronote: !etat.reglages.pronote }); }, 'discret'), b('Oublier', function () { ordre({ quoi: 'pronote_oublier' }); }, 'discret')));
    var pin = h('input', { type: 'text', inputmode: 'numeric', maxlength: '4', autocomplete: 'off', id: 'pronote-code' }), dit = h('p', { class: image ? 'message-ok' : 'texte-aide', text: image ? 'Image reçue.' : 'Capture le QR code (Windows + Maj + S), puis Ctrl + V ici.' });
    return api.panneau('Relier Pronote', null, p.panne ? h('p', { class: 'message-attention', text: p.panne }) : null, h('p', { class: 'texte-aide', text: 'Sur le site de Pronote : icône QR code, choisis un code à 4 chiffres. Valable 10 minutes.' }), dit,
      h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); if (!image) return rate('Colle d’abord l’image du QR code.'); var o = Array.from(new Uint8Array(image)); Pont.appeler('revisions_pronote', { image: o, pin: pin.value }).then(function () { image = null; return lire(); }, function (x) { rate(x); lire(); }); } }, api.champ('Code', pin, 'court'), h('button', { class: 'btn plein', type: 'submit', text: 'Relier' })));
  }
  var image = null;
  document.addEventListener('paste', function (e) {
    if (!J.moduleVisible('revisions') || onglet !== 'suivi') return;
    var f = [].find.call((e.clipboardData || {}).files || [], function (x) { return x.type.indexOf('image/') === 0; });
    if (f) { e.preventDefault(); f.arrayBuffer().then(function (o) { image = o; J.rafraichir(); }); }
  });

  /* --- L'Atelier : tout vient des cours, rien d'ailleurs --- */
  var atelier = { chemin: '', vue: 'questions', f: null, noeud: 0, plie: {}, vu: {}, carte: 0, dos: false };
  function chargerFiche() {
    if (!chap(atelier.chemin)) atelier.chemin = etat.chapitres.length ? etat.chapitres[0].chemin : '';
    if (!atelier.chemin) return;
    var c = atelier.chemin;
    atelier.f = null; atelier.noeud = 0; atelier.plie = {}; atelier.vu = {}; atelier.carte = 0; atelier.dos = false;
    Pont.appeler('revisions_fiche', { chemin: c }).then(function (x) { if (atelier.chemin === c) { atelier.f = x; J.rafraichir(); } }, rate);
  }
  function pageAtelier(el, api) {
    if (atelier.vue === 'questions') return pageQuestions(el, api);
    var h = api.h, f = atelier.f;
    if (!f) { chargerFiche(); }
    var cote = [], corps;
    if (!atelier.chemin) corps = h('p', { class: 'texte-aide', text: 'Il faut d’abord un chapitre.' });
    else if (!f) corps = h('p', { class: 'phrase', text: 'Lecture en cours.' });
    else if (atelier.vue === 'fiche') {
      corps = h('p', { class: 'enonce', text: f.fiche || 'Pas encore de fiche : dépose un cours pour ce chapitre.' });
      if (f.liens) cote.push(api.panneau('Liens avec d’autres chapitres', null, h('p', { class: 'enonce', text: f.liens })));
      if (f.simple) cote.push(api.panneau('Expliqué simplement', null, h('p', { class: 'enonce', text: f.simple })));
    } else if (atelier.vue === 'quiz') {
      corps = f.questions.length ? h('ul', { class: 'liste' }, f.questions.map(function (q, i) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: q[0] }), atelier.vu[i] ? h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: q[1] }) : null), atelier.vu[i] ? null : b('Voir', function () { atelier.vu[i] = true; J.rafraichir(); })); })) : h('p', { class: 'texte-aide', text: 'Aucune question dans ce chapitre.' });
    } else if (atelier.vue === 'cartes') {
      var k = f.cartes[atelier.carte % Math.max(1, f.cartes.length)];
      function dire(su) { ordre({ quoi: 'su', chapitre: atelier.chemin, notion: k[0], su: su }); atelier.carte++; atelier.dos = false; J.rafraichir(); }
      corps = k ? h('div', { class: 'memo' }, h('button', { type: 'button', class: 'memo-carte', 'aria-label': 'Retourner la carte', text: atelier.dos ? k[1] : k[0], onclick: function () { atelier.dos = !atelier.dos; J.rafraichir(); } }),
        h('div', { class: 'choix' }, atelier.dos ? [b('Je savais', function () { dire(true); }, 'plein'), b('Non', function () { dire(false); }, 'discret')] : b('Retourner', function () { atelier.dos = true; J.rafraichir(); }, 'plein'))) : h('p', { class: 'texte-aide', text: 'Aucune définition dans ce chapitre.' });
    } else {
      corps = f.carte.length > 1 ? carteMentale(f) : h('p', { class: 'texte-aide', text: 'Ce chapitre n’a pas de titres : la carte vient du plan du cours.' });
      var n = f.carte[atelier.noeud];
      if (n) cote.push(api.panneau(n[1], null, h('p', { class: 'enonce', text: n[2] || 'Ouvre les branches.' })));
    }
    cote.push(api.panneau('Le chapitre', null, choixChapitre(api), h('div', { class: 'choix', style: 'margin-top:10px' }, atelier.chemin ? b('Ouvrir la note', function () { voirCours(atelier.chemin); }, 'discret') : null)));
    api.page(el, { scene: h('div', { class: 'pile' }, choixOnglet(api), api.panneau(f ? f.titre : 'Atelier', f && atelier.vue === 'cartes' && f.cartes.length ? (atelier.carte % f.cartes.length + 1) + ' / ' + f.cartes.length : null, choixAtelier(api), corps)), cote: cote });
  }
  function choixChapitre(api) {
    var s = api.h('select', { 'aria-label': 'Chapitre', onchange: function () { atelier.chemin = s.value; chargerFiche(); J.rafraichir(); } }, etat.chapitres.map(function (c) { return api.h('option', { value: c.chemin, text: c.matiere + ' · ' + c.titre, selected: c.chemin === atelier.chemin }); }));
    return api.h('div', { class: 'choix' }, s);
  }
  function choixAtelier(api) {
    var l = [['questions', 'Demander'], ['fiche', 'Fiche'], ['quiz', 'Quiz'], ['carte', 'Carte mentale']];
    if (etat.reglages.cartes) l.push(['cartes', 'Cartes']);
    return api.h('div', { class: 'segment', role: 'group', 'aria-label': 'Atelier', id: 'atelier-vues' }, l.map(function (x) {
      return api.h('button', { type: 'button', class: atelier.vue === x[0] ? 'actif' : '', 'aria-pressed': String(atelier.vue === x[0]), text: x[1], onclick: function () { atelier.vue = x[0]; if (x[0] !== 'questions' && !atelier.f) chargerFiche(); J.rafraichir(); } });
    }));
  }
  /* La carte mentale : le plan du cours, de gauche à droite. Un clic lit la partie et ouvre ou ferme ses branches. */
  function carteMentale(f) {
    var NS = 'http://www.w3.org/2000/svg', l = [{ d: -1, t: f.titre, i: -1, p: null }], pile = [l[0]];
    function s(n, a, t) { var e = document.createElementNS(NS, n); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (t != null) e.textContent = t; return e; }
    f.carte.forEach(function (x, i) { while (pile[pile.length - 1].d >= x[0]) pile.pop(); var n = { d: x[0], t: x[1], i: i, p: pile[pile.length - 1] }; n.p.enfants = true; pile.push(n); l.push(n); });
    var vis = l.filter(function (n) { for (var p = n.p; p; p = p.p) if (atelier.plie[p.i]) return false; return true; });
    // Les feuilles se suivent de haut en bas ; un parent est au milieu de ses enfants
    var y = 0, prof = 0;
    function placer(n) { var e = vis.filter(function (x) { return x.p === n; }); prof = Math.max(prof, n.d + 1); if (!e.length) { n.y = y; y += 46; } else { e.forEach(placer); n.y = (e[0].y + e[e.length - 1].y) / 2; } n.x = (n.d + 1) * 250; }
    placer(l[0]);
    var W = (prof + 1) * 250, H = Math.max(y, 60), g = s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'carte-mentale', role: 'group', 'aria-label': 'Carte mentale' });
    g.style.maxWidth = W * 1.15 + 'px';
    vis.forEach(function (n) { if (n.p) g.appendChild(s('path', { d: 'M' + (n.p.x + 220) + ',' + (n.p.y + 20) + ' C' + (n.p.x + 236) + ',' + (n.p.y + 20) + ' ' + (n.x - 16) + ',' + (n.y + 20) + ' ' + n.x + ',' + (n.y + 20), fill: 'none', stroke: 'rgba(' + TEINTE.bleu + ',.45)' })); });
    vis.forEach(function (n) {
      var a = s('g', { class: 'branche' + (n.i === atelier.noeud ? ' actif' : ''), transform: 'translate(' + n.x + ',' + n.y + ')', role: 'button', tabindex: '0', 'aria-label': n.t });
      a.appendChild(s('rect', { width: 220, height: 38, rx: 3 })); a.appendChild(s('text', { x: 12, y: 25 }, J.api.couper(n.t, n.enfants ? 24 : 27))); if (n.enfants) a.appendChild(s('text', { x: 200, y: 25 }, atelier.plie[n.i] ? '+' : '−'));
      a.appendChild(s('title', {}, n.t));
      function agir() { if (n.enfants && (n.i === atelier.noeud || n.i < 0)) atelier.plie[n.i] = !atelier.plie[n.i]; if (n.i >= 0) atelier.noeud = n.i; J.rafraichir(); }
      a.addEventListener('click', agir); a.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); agir(); } });
      g.appendChild(a);
    });
    return g;
  }

  function pageQuestions(el, api) {
    var h = api.h, q = h('input', { type: 'text', maxlength: '500', value: question.q, placeholder: 'Une question sur tes cours', oninput: function () { question.q = q.value; } });
    var m = h('select', { 'aria-label': 'Matière', onchange: function () { question.m = m.value; } }, [''].concat(etat.matieres).map(function (x) { return h('option', { value: x, text: x || 'Toutes les matières', selected: x === question.m }); }));
    var r = question.r;
    api.page(el, { scene: h('div', { class: 'pile' }, choixOnglet(api), api.panneau('Demande à tes cours', null, choixAtelier(api), h('form', { class: 'formulaire', onsubmit: function (e) {
      e.preventDefault(); if (question.attend) return; question.attend = true; question.r = null; J.rafraichir();
      Pont.appeler('revisions_question', { question: question.q, matiere: question.m }).then(function (x) { question.r = x; }, rate).then(function () { question.attend = false; J.rafraichir(); });
    } }, api.champ('Question', q), api.champ('Matière', m, 'court'), h('button', { class: 'btn plein', type: 'submit', disabled: question.attend, text: question.attend ? 'Je lis…' : 'Demander' })),
      r ? h('div', { id: 'reponse-cours' }, h('p', { class: 'enonce', text: r.reponse }), h('div', { class: 'fil-sources' }, r.sources.map(function (s) { return h('button', { class: 'btn petit', type: 'button', text: '[' + s.numero + '] ' + s.titre, onclick: function () { voirCours(s.chemin); } }); })), corriger('question:' + question.q.slice(0, 40), 'chercher', question.q, r.reponse)) : null)),
      cote: [api.panneau('Seulement tes cours', null, h('p', { class: 'texte-aide', text: 'Sans passage pour le prouver, JARVIS répond que tes cours n’en parlent pas.' }))] });
  }

  function pageReglages(el, api) {
    var h = api.h, r = etat.reglages, m = etat.manifeste;
    var dossier = h('select', { id: 'revisions-dossier' }, [''].concat(etat.dossiers).map(function (x) { return h('option', { value: x, text: x || 'Choisir', selected: x === r.dossier }); }));
    var min = JOURS.map(function (j, i) { return api.champ(j, h('input', { type: 'number', min: '0', max: '480', step: '60', value: String(r.minutes[i]), onchange: function (e) { var l = r.minutes.slice(); l[i] = Math.max(0, parseInt(e.target.value, 10) || 0); regler({ minutes: l }); } }), 'court'); });
    var consignes = etat.matieres.map(function (x) { return api.champ(x, h('input', { type: 'text', maxlength: '600', value: r.consignes[x] || '', placeholder: 'Consigne générale', onchange: function (e) { var c = JSON.parse(JSON.stringify(r.consignes)); if (e.target.value.trim()) c[x] = e.target.value.trim(); else delete c[x]; regler({ consignes: c }); } })); });
    var inconnues = etat.pronote.inconnues.concat(Object.keys(r.noms)).filter(function (x, i, t) { return t.indexOf(x) === i; }).map(function (x) {
      var s = h('select', { onchange: function () { var n = JSON.parse(JSON.stringify(r.noms)); if (s.value) n[x] = s.value; else delete n[x]; regler({ noms: n }); } }, [''].concat(etat.matieres).map(function (m) { return h('option', { value: m, text: m || 'Ignorer', selected: m === (r.noms[x] || '') }); }));
      return api.champ(x, s);
    });
    api.page(el, { scene: h('div', { class: 'pile' }, r.actif ? choixOnglet(api) : null,
      api.panneau('Le projet', null, h('p', { text: m.quoi }), h('div', { class: 'formulaire' }, api.champ('Dossier de tes matières', dossier), !dossier.options.length ? h('p', { class: 'texte-aide', text: 'Aucun dossier dans tes notes. Crée-en un dans Mémoire, avec un sous-dossier par matière.' }) : null, !dossier.options.length ? h('button', { class: 'btn plein', type: 'button', text: 'Ouvrir mes notes', onclick: function () { J.naviguer(J.brique('memoire') || J.brique('obsidian') ? '#a-memoire/notes' : '#a-atelier/catalogue'); } }) : h('button', { class: 'btn plein', type: 'button', id: 'revisions-actif', text: r.actif ? (dossier.value === r.dossier ? 'Couper' : 'Changer') : 'Activer', onclick: function () { regler({ actif: !r.actif || dossier.value !== r.dossier, dossier: dossier.value }).then(function () { onglet = 'planning'; }); } })),
        h('p', { class: 'texte-aide', text: 'Un sous-dossier par matière. Ce dossier devient un projet scellé.' })),
      r.actif ? api.panneau('Tes exercices, par matière', null, h('div', { class: 'formulaire' }, consignes)) : null,
      r.actif && inconnues.length ? api.panneau('Matières de Pronote sans dossier', null, h('div', { class: 'formulaire' }, inconnues)) : null),
      cote: [api.panneau('Ce qu’il peut faire', null, h('ul', { class: 'liste' }, [].concat(m.lit.map(function (x) { return ['Lit', x]; }), m.ecrit.map(function (x) { return ['Écrit', x]; }), m.permissions.map(function (x) { return ['Limite', x]; })).map(function (x) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x[0] + ' : ' }), x[1])); }))),
        r.actif ? api.panneau('Cartes de mémorisation', null, h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', checked: r.cartes, id: 'revisions-cartes', onchange: function (e) { regler({ cartes: e.target.checked }); } }), 'Afficher dans l’Atelier')) : null,
        r.actif ? api.panneau('Minutes par jour', null, h('div', { class: 'formulaire' }, min)) : null].filter(Boolean) });
  }

  JARVIS.widget({
    id: 'revisions', titre: 'Révisions', aide: 'Séances, chapitres et contrôles.',
    page: function (el, api) {
      if (!etat) { el.appendChild(api.h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      if (!etat.reglages.actif) return pageReglages(el, api);
      if (J.ficheEtanche && J.ficheEtanche()) return J.pageFiche(el, api);
      if (note) return pageNote(el, api);
      if (ouverte != null) return pageSeance(el, api);
      if (onglet === 'appris' || onglet === 'progression') { el.appendChild(api.h('div', { class: 'choix lu-onglets' }, choixOnglet(api))); (onglet === 'appris' ? J.pageAppris : J.pageProgression)(el, api, NOM); return; }
      ({ planning: pagePlanning, documents: pageDocuments, chapitres: pageChapitres, suivi: pageSuivi, atelier: pageAtelier, reglages: pageReglages })[onglet](el, api);
    }
  });
  J.moteur.suivre('revisions', function (x) { etat = x; });
})();
