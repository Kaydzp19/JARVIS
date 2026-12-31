/* =====================================================================
   PRÉSENCE · Absent, PC utilisé ou jeu : ce que fait JARVIS en ce moment, et pourquoi
   Mesuré par le moteur (`mains/src/presence.rs`). Ici, une phrase et les réglages, montrés sur
   deux pages : Machine, puis État, et « Pendant ton absence ».
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque, etat = null, ouvert = false, envoi = Promise.resolve(), voulu = null;
  J.moteur.suivre('presence', function (x) { etat = x; });
  function lire() { return J.moteur.lire('presence').then(function (x) { if (x) J.redessinerDoux(); return x; }); }
  var NOMS = { absent: 'Absent', utilise: 'PC utilisé', jeu: 'Jeu' };
  function joli(exe) { return api.majuscule(exe.replace(/\.exe$/i, '')); }
  /* Ce qui est en pause, et pourquoi */
  function phrase(x) {
    var r = x.reglages;
    if (x.etat === 'jeu') {
      var qui = x.cause === 'choisi' ? 'Tu as choisi le profil Jeu.' : x.jeu ? 'Jeu ouvert : ' + x.jeu + '.' : 'Un jeu est ouvert.';
      return x.pause ? qui + ' L’IA du PC est en pause et la carte graphique est à ton jeu. Les commandes simples marchent encore. Tout reprend à la fin.' : qui + ' Avec le profil Mixte, l’IA continue avec sa part du PC. Les longs travaux attendent.';
    }
    if (x.etat === 'absent') return 'Personne devant le PC depuis ' + api.pluriel(r.minutes, 'minute', 'minutes') + ' : toute la carte graphique est libre pour les longs travaux.';
    return x.cause === 'video' ? 'Une vidéo ou un appel est en cours : les longs travaux attendent.' : x.cause === 'plein_ecran' ? 'Un programme remplit l’écran : tous les travaux de fond attendent.'
      : x.cause === 'jeu_permis' ? (x.jeu ? 'Jeu ouvert : ' + x.jeu + '.' : 'Un jeu est ouvert.') + ' La pause pendant les jeux est coupée, donc l’IA continue. Les longs travaux attendent.'
      : x.cause === 'sans_mesure' ? 'Je n’arrive pas à savoir si le PC sert. Dans le doute, les longs travaux attendent.' : 'Tu te sers du PC : les petites tâches passent une par une, les longs travaux attendent ton absence.';
  }
  /* Deux clics rapides : le second part de ce que le premier a demandé, pas de ce que la page montrait */
  function regler(plus) {
    voulu = Object.assign({}, voulu || etat.reglages, plus);
    var r = voulu; envoi = envoi.then(function () { return J.pont.appeler('presence_regler', { reglages: r }); }).catch(function (e) { J.dire(String(e), 9000); }).then(function () { if (voulu === r) voulu = null; return lire(); });
    return envoi;
  }
  function sans(l, n) { return l.filter(function (x) { return x !== n; }); }
  function cestUnJeu(n) { var r = voulu || etat.reglages; return regler({ jeux: sans(r.jeux, n).concat([n]), pas_jeux: sans(r.pas_jeux, n) }); }
  function pasUnJeu(n) { var r = voulu || etat.reglages; return regler({ jeux: sans(r.jeux, n), pas_jeux: sans(r.pas_jeux, n).concat([n]) }); }
  function reglages() {
    var r = etat.reglages, minutes = h('input', { type: 'number', min: '1', max: '240', step: '1', id: 'presence-minutes', value: String(r.minutes), onchange: function () { regler({ minutes: Math.max(1, Math.min(240, parseInt(minutes.value, 10) || 10)) }); } });
    var nom = h('input', { type: 'text', maxlength: '120', id: 'presence-jeu', placeholder: 'monjeu.exe', 'aria-label': 'Nom du programme', autocomplete: 'off', spellcheck: 'false' });
    var vus = etat.recents.filter(function (n) { return r.jeux.indexOf(n) < 0 && r.pas_jeux.indexOf(n) < 0; });
    function retirer(cle, n) { return C.bouton('Retirer', function () { var x = {}; x[cle] = sans((voulu || r)[cle], n); regler(x); }, { cls: 'petit', dit: 'Retirer ' + joli(n) }); }
    return h('details', { id: 'presence-reglages', open: ouvert || null, ontoggle: function (e) { ouvert = e.currentTarget.open; } }, h('summary', { text: 'Régler' }),
      C.champ('Absent après, en minutes', minutes, 'Sans souris ni clavier, sans vidéo ni jeu.', 'court'),
      C.lignes([
        C.ligne({ cle: 'jeu_auto', titre: 'Pause pendant les jeux', detail: 'Un jeu ouvert est reconnu tout seul, et l’IA lui rend la carte graphique.', fin: C.bascule('Pause pendant les jeux', r.jeu_auto, function () { regler({ jeu_auto: !(voulu || r).jeu_auto }); }) }),
        C.ligne({ cle: 'rester_eveille', titre: 'Rester éveillé pour un entraînement', detail: 'Le jour seulement, quand tu es absent. Jamais de 23 h à 7 h.', fin: C.bascule('Rester éveillé pour un entraînement', r.rester_eveille, function () { regler({ rester_eveille: !(voulu || r).rester_eveille }); }) })]),
      h('h3', { text: 'Tes jeux' }), C.discret('La plupart sont reconnus sans rien faire. Ajoute ici celui que JARVIS ne voit pas.'),
      r.jeux.length ? C.lignes(r.jeux.map(function (n) { return C.ligne({ cle: /* langue:non */'jeu '/* langue:oui */ + n, titre: joli(n), detail: n, fin: retirer('jeux', n) }); })) : null,
      h('form', { class: 'saisie', onsubmit: function (e) { e.preventDefault(); var t = nom.value.trim(); if (!t) { nom.focus(); return; } nom.value = ''; cestUnJeu(t.replace(/^.*[\\/]/, '').toLowerCase()); } }, nom, C.bouton('Ajouter', null, { envoi: true, id: 'presence-ajouter' })),
      vus.length ? [h('h3', { text: 'Vus à l’instant' }), C.lignes(vus.map(function (n) { return C.ligne({ cle: /* langue:non */'vu '/* langue:oui */ + n, titre: joli(n), detail: n, fin: C.bouton('C’est un jeu', function () { cestUnJeu(n); }, { cls: 'petit', dit: joli(n) + ' est un jeu' }) }); }))] : null,
      r.pas_jeux.length ? [h('h3', { text: 'Ce ne sont pas des jeux' }), C.lignes(r.pas_jeux.map(function (n) { return C.ligne({ cle: /* langue:non */'non '/* langue:oui */ + n, titre: joli(n), detail: n, fin: retirer('pas_jeux', n) }); }))] : null);
  }
  /* Le programme reconnu, avec son vrai nom de fichier : celui que le moteur attend */
  function fichierDuJeu() { var n = (etat.jeu + '.exe').toLowerCase(); return etat.cause === 'jeu' && etat.jeu ? n : ''; }
  J.panneauPresence = function () {
    if (!etat) { lire(); return null; }
    var n = fichierDuJeu();
    return h('section', { class: 'brique coque', id: 'presence', 'data-etat': etat.etat }, h('h2', { text: 'Le PC en ce moment' }),
      h('div', { class: 'gros petit' }, h('b', { text: NOMS[etat.etat] })), C.dit(phrase(etat)),
      etat.reste ? h('p', { class: 'message-attention', text: etat.reste }) : null,
      n ? C.barre(C.bouton('Ce n’est pas un jeu', function () { pasUnJeu(n); }, { id: 'presence-pas-jeu' })) : null, reglages());
  };
})();
