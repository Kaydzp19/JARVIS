/* =====================================================================
   PENDANT TON ABSENCE · Trouvé pour toi et Mes idées : ce que JARVIS a fait quand le PC était libre
   Trier, étudier les notes nouvelles, relier, signaler les contradictions, chercher une idée.
   (« nuit » reste le nom dans le code et dans l'adresse de la page : des boutons y mènent.)
   Une idée au plus par projet, avec un premier pas et ses sources. Garder ou rejeter.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, api = J.api, h = api.h, etat = null;
  function lire() { return J.moteur.lire('nuit').then(function (x) { if (x) J.redessinerDoux(); return x; }); }
  J.moteur.suivre('nuit', function (x) { etat = x; });
  function titreDe(chemin) { return chemin.split('/').pop().replace(/\.md$/i, ''); }
  function lien(chemin) { return h('button', { class: 'btn-lien', type: 'button', text: titreDe(chemin), onclick: function () { J.ouvrirNote(chemin); } }); }
  function projetDe(i) { return i.projet ? api.d.projets.find(function (x) { return x.nom === i.projet; }) : null; }
  function trancher(i, garder, raison) {
    Pont.appeler('idee_trancher', { id: i.id, garder: garder, raison: raison || '' }).then(function () {
      if (garder) {
        var p = projetDe(i); if (p && i.premier_pas) p.taches.push({ id: api.uid(), titre: api.couper(i.premier_pas.replace(/\.$/, ''), 120), faite: false });
        api.enregistrerNote({ titre: i.titre, branche: p ? p.branche : 'Idées', texte: i.texte + (i.premier_pas ? '\n\nPremier pas : ' + i.premier_pas : '') + '\n\nNée de : ' + i.sources.map(function (s) { return '[[' + titreDe(s) + ']]'; }).join(' ') })
          .then(function (r) { api.dire(r.etat === 'fait' ? 'Gardée dans « ' + (p ? p.nom : 'Idées') + ' ».' : r.message, 7000); }, function (e) { api.dire(String(e), 9000); });
        J.sauver();
      } else api.dire('Rejetée.');
      return lire();
    }, function (e) { api.dire(String(e), 9000); });
  }
  function inter(nom, cle) { var on = !!etat.reglages[cle]; return h('button', { class: 'btn' + (on ? ' actif' : ''), type: 'button', 'aria-pressed': String(on), text: nom + (on ? ' : oui' : ' : non'), onclick: function () { var x = {}; x[cle] = !on; J.reglerIa(x).then(lire); } }); }
  function attendre(el) { if (etat) return false; el.appendChild(h('p', { class: 'vide', text: 'Lecture en cours.' })); lire(); return true; }

  J.widget({ id: 'nuit', titre: 'Trouvé pour toi', aide: 'Les idées trouvées pendant ton absence.', page: function (el) {
    if (attendre(el)) return;
    var neuves = etat.idees.filter(function (i) { return i.sort === 'nouvelle'; }), triees = etat.idees.filter(function (i) { return i.sort !== 'nouvelle'; }).slice(0, 12), z = etat.nuits[0], r = etat.reglages, c = etat.en_cours;
    var a = api.auj(), dujour = api.d.taches.filter(function (t) { return t.jour === a; });
    el.appendChild(h('div', { class: 'briques' },
      h('div', { class: 'pile l2' }, neuves.map(function (i) {
        var raison = h('input', { type: 'text', maxlength: '300', placeholder: 'Pourquoi non ? (facultatif)', 'aria-label': 'Raison du refus' });
        return h('section', { class: 'brique idee', 'data-idee': i.id }, h('p', { class: 'idee-ou', text: (i.projet || 'Pour toi') + ', ' + api.jourMoyen(i.jour).toLowerCase() }), h('h2', { class: 'grand-titre', text: i.titre }), h('p', { class: 'dit', text: i.texte }), i.premier_pas ? h('p', { class: 'dit' }, h('b', { text: 'Premier pas : ' }), i.premier_pas) : null,
          i.sources.length ? h('p', { class: 'discret' }, 'D’après ', i.sources.map(function (s, k) { return [k ? ', ' : null, lien(s)]; })) : null,
          h('div', { class: 'barre-actions' }, h('button', { class: 'btn plein', type: 'button', text: 'Garder', onclick: function () { trancher(i, true); } }), h('div', { class: 'saisie' }, raison), h('button', { class: 'btn', type: 'button', text: 'Rejeter', onclick: function () { trancher(i, false, raison.value); } })),
          J.corriger ? J.corriger('idee' + i.id, { agent: /* langue:non */'Rêveur'/* langue:oui */, source: 'idee:' + i.id, genre: 'idee', demande: 'Notes : ' + i.sources.join(', '), reponse: i.titre + ' : ' + i.texte }) : null);
      }), neuves.length ? null : h('section', { class: 'brique' }, h('p', { class: 'vide', text: !r.nuit_active ? 'Allume le travail de fond pour recevoir une idée. Il faut au moins 3 notes.' : etat.nuits.length ? 'Toutes les idées sont triées. J’en chercherai d’autres quand le PC sera libre.' : 'Aucune idée pour l’instant. La première arrivera après une absence.' })),
        (etat.contradictions || []).map(function (x) {
          return h('section', { class: 'brique idee' }, h('h2', { text: 'Deux notes se contredisent' }), [[x.a, x.dit_a], [x.b, x.dit_b]].map(function (y) { return h('p', { class: 'dit' }, lien(y[0]), ' « ' + y[1] + ' »'); }),
            h('div', { class: 'barre-actions' }, h('button', { class: 'btn', type: 'button', text: 'C’est réglé', onclick: function () { Pont.appeler('contradiction_oublier', { a: x.a, b: x.b }).then(lire, function (e) { api.dire(String(e), 9000); }); } })));
        })),
      h('div', { class: 'pile' },
        J.panneauPresence(),
        c ? h('section', { class: 'brique' }, h('h2', { text: 'En cours' }), h('p', { class: 'dit', text: c.nom + ' : ' + c.fait + ' sur ' + c.total }), h('p', { class: 'discret', text: 'STOP arrête. Ce qui est fait est gardé.' })) : null,
        z ? h('section', { class: 'brique' }, h('h2', { text: 'La dernière fois' }), h('div', { class: 'gros' }, h('b', { text: String(z.etudiees) }), h('span', { text: z.etudiees > 1 ? 'notes étudiées' : 'note étudiée' })), h('p', { class: 'dit', text: api.jourMoyen(z.jour) + ', ' + api.pluriel(z.idees, 'idée', 'idées') + (z.etat === /* langue:non */'finie'/* langue:oui */ ? '.' : '. ' + api.majuscule(z.etat) + '.') }),
          z.ecartees && z.ecartees.length ? h('p', { class: 'discret', text: api.pluriel(z.ecartees.length, 'idée écartée', 'idées écartées') + ' : ' + z.ecartees.map(function (x) { return x[0] ? x[0] + ' (' + x[1] + ')' : x[1]; }).join(', ') + '.' }) : null,
          J.graphe('barres', J.sources['nuit.notes'] ? J.sources['nuit.notes'].lire(api) : { points: [] }, 150)) : null,
        dujour.length ? h('section', { class: 'brique' }, h('h2', { text: 'Aujourd’hui' }), h('p', { class: 'dit', text: dujour.filter(function (t) { return t.faite; }).length + ' sur ' + dujour.length + ' tâches faites.' })) : null,
        h('section', { class: 'brique' }, h('h2', { text: 'Le travail de fond' }), h('div', { class: 'barre-actions' }, inter('Travailler quand le PC est libre', 'nuit_active')),
          h('p', { class: 'discret', text: 'Tes notes, tes cours et tes documents avancent dès que tu t’absentes. Si tu reviens, tout se met en pause et reprend là où c’était. JARVIS ne réveille jamais le PC.' }),
          h('button', { class: 'btn', type: 'button', disabled: !!c, text: 'Travailler maintenant', onclick: function () { Pont.appeler('nuit_maintenant').then(lire, function (e) { api.dire(String(e), 9000); }); } })),
        triees.length ? h('section', { class: 'brique' }, h('h2', { text: 'Déjà triées' }), h('ul', { class: 'lignes serrees' }, triees.map(function (i) { return h('li', {}, h('div', { class: 'ligne' + (i.sort === 'gardee' ? '' : ' faite') }, h('span', { class: 'l-texte' }, h('b', { text: i.titre })), h('span', { class: 'l-valeur', text: i.sort === 'gardee' ? 'gardée' : 'rejetée' }))); }))) : null)));
  } });

  /* Mes idées : le dossier « Idées » des notes. Noter une idée crée une vraie note. */
  J.widget({ id: 'idees', titre: 'Mes idées', aide: 'Tes idées, gardées dans tes notes.', page: function (el) {
    var l = api.d.notes.filter(function (n) { return /^Idées\//.test(n.id); }).sort(function (a, b) { return b.modifie - a.modifie; });
    var champ = h('input', { type: 'text', maxlength: '200', id: 'idee-texte', placeholder: 'Une idée, en une phrase', 'aria-label': 'Une idée' });
    el.appendChild(h('div', { class: 'etroit' }, h('form', { class: 'saisie large-saisie', onsubmit: function (e) {
      e.preventDefault(); var t = champ.value.trim(); if (!t) { champ.focus(); return; }
      champ.value = ''; api.enregistrerNote({ texte: api.majuscule(t), branche: 'Idées' }).then(function (r) { api.dire(r.etat === 'fait' ? 'Idée notée.' : r.message, 6000); }, function (x) { champ.value = t; api.dire(String(x), 9000); });
    } }, champ, h('button', { class: 'btn plein', type: 'submit', text: 'Noter' })),
      h('section', { class: 'brique' }, l.length ? h('ul', { class: 'lignes' }, l.slice(0, 60).map(function (n) { return h('li', {}, h('button', { class: 'ligne', type: 'button', onclick: function () { J.ouvrirNote(n.id); } }, h('span', { class: 'l-texte' }, h('b', { text: n.titre }), h('span', { text: api.jourMoyen(api.jourDe(n.modifie)) })))); })) : h('p', { class: 'vide', text: 'Aucune idée. Note la première.' }))));
  } });

  /* L'idée trouvée pendant l'absence : dite au premier geste, une seule fois par idée */
  function saluer() {
    if (!etat || !J.brique('matin')) return;
    // Au tout premier passage, une idée d'avant hier n'est plus une nouvelle
    var vue = api.d.idee_vue, hier = api.jourDe(Date.now() - 864e5);
    var l = etat.idees.filter(function (i) { return i.sort === 'nouvelle' && (vue == null ? i.jour >= hier : i.id > vue); }); if (!l.length) return;
    var i = l.reduce(function (a, b) { return b.id > a.id ? b : a; });
    api.d.idee_vue = i.id; J.sauver();
    api.dire('Une idée pour toi : ' + i.titre, 12000);
  }
  ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, saluer, { passive: true }); });
})();
