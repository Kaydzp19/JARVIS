/* =====================================================================
   WIDGET « Tâches du jour »  —  MODÈLE COMMENTÉ POUR LES AUTRES WIDGETS
   ---------------------------------------------------------------------
   Un widget = un seul fichier qui appelle JARVIS.widget({ ... }) avec :
     id     : nom court unique, sans espace (sert dans l'adresse #w-taches)
     titre  : 3 mots maximum, affiché sur la carte et la page
     aide   : 8 mots maximum, ce que fait le widget
     info   : (api) → la petite info grise à droite de l'étiquette
     carte  : (api) → ce que montre la carte de l'accueil :
              { valeur, unite, ligne, visuel, attention }
              ou { vide: { texte, action } } quand il n'y a rien
     page   : (el, api) → remplit la page du widget (el = la zone de la page)
   Les données sont dans api.d (ici api.d.taches). Après une modification,
   appelle api.rafraichir() : tout est sauvegardé et réaffiché.
   ===================================================================== */
(function () {
  'use strict';

  /* Petites fonctions propres à ce widget */
  function duJour(api) { return api.d.taches.filter(function (t) { return t.jour === api.auj(); }); }
  function parHeure(a, b) { return (a.heure || '99:99').localeCompare(b.heure || '99:99') || a.cree - b.cree; }
  function maintenant() { var x = new Date(); return (x.getHours() < 10 ? '0' : '') + x.getHours() + ':' + (x.getMinutes() < 10 ? '0' : '') + x.getMinutes(); }

  /* Lecture d'un fichier .ics (agenda) : renvoie les événements à venir */
  function lireIcs(texte, api) {
    var lignes = texte.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), res = [], ev = null;
    lignes.forEach(function (l) {
      if (/^BEGIN:VEVENT/.test(l)) ev = {};
      else if (/^END:VEVENT/.test(l)) { if (ev && ev.titre && ev.jour) res.push(ev); ev = null; }
      else if (ev) {
        var i = l.indexOf(':'); if (i < 0) return;
        var cle = l.slice(0, i), val = l.slice(i + 1);
        if (/^SUMMARY/.test(cle)) ev.titre = val.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/gi, ' ').trim();
        else if (/^UID/.test(cle)) ev.uid = val.trim();
        else if (/^DTSTART/.test(cle)) {
          var m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
          if (!m) return;
          if (m[4] && m[7]) { // heure universelle → heure locale
            var x = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
            ev.jour = x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
            ev.heure = ('0' + x.getHours()).slice(-2) + ':' + ('0' + x.getMinutes()).slice(-2);
          } else { ev.jour = m[1] + '-' + m[2] + '-' + m[3]; ev.heure = m[4] ? m[4] + ':' + m[5] : ''; }
        }
      }
    });
    return res.filter(function (e) { return e.jour >= api.auj(); });
  }

  JARVIS.widget({
    id: 'taches',
    titre: 'Tâches du jour',
    aide: 'Ta journée, heure par heure.',

    info: function (api) {
      var faites = duJour(api).filter(function (t) { return t.faite; }).length;
      return api.pluriel(faites, 'faite', 'faites');
    },

    carte: function (api) {
      var jour = duJour(api);
      if (!jour.length) return { vide: { texte: "Rien aujourd'hui.", action: 'Ajouter' } };
      var aFaire = jour.filter(function (t) { return !t.faite; }).sort(parHeure);
      if (!aFaire.length) return { valeur: 0, unite: 'à faire', ligne: 'Tout est fait.' };
      var ensuite = aFaire.find(function (t) { return t.heure && t.heure >= maintenant(); }) || aFaire[0];
      var retard = aFaire.some(function (t) { return t.heure && t.heure < maintenant(); });
      // Frise « maintenant » : les tâches du jour dans l'ordre des heures, le repère à l'heure actuelle
      var triees = jour.slice().sort(parHeure), now = maintenant(), passe = -0.5;
      triees.forEach(function (t, i) { if (!t.heure || t.heure <= now) passe = i; });
      return {
        valeur: aFaire.length, unite: 'à faire', attention: retard,
        ligne: 'Ensuite : ' + (ensuite.heure ? ensuite.heure + ' ' : '') + ensuite.titre,
        visuel: api.mini('frise', { maintenant: Math.max(0, passe + 0.5), etapes: triees.map(function (t) { return { nom: t.titre, quand: t.heure, etat: t.faite ? 'fait' : (t.heure && t.heure < now ? 'encours' : 'afaire') }; }) }, { cle: 'carte-taches' })
      };
    },

    page: function (el, api) {
      var h = api.h, d = api.d, mtn = maintenant();
      var jour = duJour(api).sort(function (a, b) { return a.faite - b.faite || parHeure(a, b); });
      var plusTard = d.taches.filter(function (t) { return t.jour > api.auj() && !t.faite; }).sort(function (a, b) { return a.jour.localeCompare(b.jour) || parHeure(a, b); });
      var passees = d.taches.filter(function (t) { return t.jour < api.auj() && !t.faite; });

      /* --- Des cases à cocher : cocher et écrire restent directs, sans l'agent --- */
      function cases(id, titre, l, vide, ajouter) {
        return JARVIS.rendreBrique({ id: id, type: 'cases', titre: titre, donnees: {
          vide: vide,
          lignes: l.map(function (t) { return { tache: t, texte: t.titre, detail: [t.jour === api.auj() ? '' : api.jourMoyen(t.jour), t.heure].filter(Boolean).join(', '), faite: t.faite, attention: !t.faite && (t.jour < api.auj() || (t.jour === api.auj() && t.heure && t.heure < mtn)) }; }),
          cocher: function (x) { x.tache.faite = !x.tache.faite; api.journal('tâche', x.tache.faite ? 'Tâche faite' : 'Tâche rouverte'); api.rafraichir(); },
          retirer: function (x) { d.taches = d.taches.filter(function (y) { return y !== x.tache; }); api.journal('tâche', 'Tâche supprimée'); api.rafraichir(); }
        } });
      }
      /* --- Ajout : une ligne --- */
      var fTitre = h('input', { type: 'text', maxlength: '120', placeholder: 'Ajouter une tâche', required: true, id: 'tache-titre', 'aria-label': 'Tâche' });
      var fHeure = h('input', { type: 'time', id: 'tache-heure', 'aria-label': 'Heure, si tu veux' });
      var fJour = h('input', { type: 'date', value: api.auj(), min: api.auj(), id: 'tache-jour', 'aria-label': 'Jour' });
      var ajout = h('form', { class: 'saisie large-saisie', onsubmit: function (e) {
        e.preventDefault();
        if (!fTitre.value.trim()) { fTitre.focus(); return; }
        api.creerTache({ titre: fTitre.value.trim(), heure: fHeure.value, jour: fJour.value || api.auj() });
        api.rafraichir();
        var champ = document.getElementById('tache-titre'); if (champ) champ.focus();
      } }, fTitre, fHeure, fJour, h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' }));

      /* --- Import d'un agenda (.ics) --- */
      var msg = h('div', { class: 'message-ok', 'aria-live': 'polite' });
      var fichier = h('input', { type: 'file', accept: '.ics,text/calendar', hidden: true });
      fichier.addEventListener('change', function () {
        var f = fichier.files && fichier.files[0]; if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          var evs = lireIcs(String(r.result), api), ajoutes = 0;
          evs.forEach(function (ev) {
            var doublon = d.taches.some(function (t) { return (ev.uid && t.uidIcs === ev.uid) || (t.titre === ev.titre && t.jour === ev.jour && t.heure === ev.heure); });
            if (!doublon) { api.creerTache({ titre: ev.titre, jour: ev.jour, heure: ev.heure, uidIcs: ev.uid, silencieux: true }); ajoutes++; }
          });
          if (ajoutes) { api.journal('tâche', api.pluriel(ajoutes, 'événement importé', 'événements importés')); api.rafraichir(); }
          else { msg.textContent = 'Aucun nouvel événement à venir.'; }
        };
        r.readAsText(f);
      });
      var importer = api.replie('Importer un agenda',
        h('p', { class: 'texte-aide', style: 'margin:0 0 10px', text: 'Fichier .ics : seuls les événements à venir.' }),
        h('button', { class: 'btn', type: 'button', text: 'Choisir un fichier .ics', onclick: function () { fichier.value = ''; fichier.click(); } }), fichier, msg);

      el.appendChild(ajout);
      el.appendChild(h('div', { class: 'briques deux' }, cases('t-jour', 'Aujourd’hui', jour, 'Rien aujourd’hui.'), h('div', { class: 'pile' }, passees.length ? cases('t-passe', 'En retard', passees) : null, cases('t-suite', 'Plus tard', plusTard.slice(0, 30), 'Rien de prévu.'), importer)));
    }
  });
})();
