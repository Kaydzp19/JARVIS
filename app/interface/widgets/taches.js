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
      var h = api.h, d = api.d;
      var jour = duJour(api).sort(parHeure);
      var aFaire = jour.filter(function (t) { return !t.faite; });
      var plusTard = d.taches.filter(function (t) { return t.jour > api.auj() && !t.faite; }).sort(function (a, b) { return a.jour.localeCompare(b.jour) || parHeure(a, b); });
      var mtn = maintenant();

      /* --- Scène : la journée sur une frise verticale --- */
      var avecHeure = jour.filter(function (t) { return t.heure; });
      var debut = 7, fin = 22;
      avecHeure.forEach(function (t) { var hh = +t.heure.slice(0, 2); debut = Math.min(debut, hh); fin = Math.max(fin, hh + 1); });
      function yDe(hhmm) { var v = +hhmm.slice(0, 2) + +hhmm.slice(3) / 60; return 30 + (v - debut) / (fin - debut) * 340; }
      var s = '<line x1="300" y1="24" x2="300" y2="376" stroke="' + TEINTE.hex.bleu + '" stroke-opacity=".35"/>';
      for (var hh = debut; hh <= fin; hh++) {
        var y = yDe((hh < 10 ? '0' : '') + hh + ':00'), long = hh % 3 === 0;
        s += '<line x1="' + (long ? 288 : 294) + '" y1="' + y.toFixed(1) + '" x2="300" y2="' + y.toFixed(1) + '" stroke="' + TEINTE.hex.bleu + '" stroke-opacity="' + (long ? .7 : .35) + '"/>';
        if (long) s += '<text x="280" y="' + (y + 5).toFixed(1) + '" text-anchor="end" font-size="15" fill="#8FA9C2" font-family="JetBrains Mono, monospace">' + (hh < 10 ? '0' : '') + hh + ':00</text>';
      }
      var hm = +mtn.slice(0, 2);
      if (hm >= debut && hm <= fin) {
        var yn = yDe(mtn);
        s += '<line x1="300" y1="' + yn.toFixed(1) + '" x2="330" y2="' + yn.toFixed(1) + '" stroke="' + TEINTE.hex.orange + '"/><circle cx="300" cy="' + yn.toFixed(1) + '" r="4" fill="' + TEINTE.hex.orange + '"/><text x="336" y="' + (yn + 5).toFixed(1) + '" font-size="14" fill="' + TEINTE.hex.orange + '" font-family="JetBrains Mono, monospace">' + mtn + '</text>';
      }
      var etiquettes = avecHeure.slice(0, 7).map(function (t) {
        return { x: 300, y: yDe(t.heure), cote: 'd', nom: t.heure, valeur: api.couper(t.titre, 40), texte: true, faible: t.faite, attention: !t.faite && t.heure < mtn };
      });
      var scene = api.scene(s, etiquettes, { vide: avecHeure.length ? null : 'Aucune tâche avec une heure.' });

      /* --- Colonne de droite : chiffres + analyse --- */
      var chiffres = api.chiffres([
        ['À faire', aFaire.length],
        ['Faites', jour.length - aFaire.length],
        ['Plus tard', plusTard.length]
      ]);
      var analyse;
      var enRetard = aFaire.filter(function (t) { return t.heure && t.heure < mtn; });
      var prevues = aFaire.filter(function (t) { return t.heure && t.heure >= mtn; });
      if (!jour.length) analyse = api.analyse("Aucune tâche aujourd'hui.", 'ok');
      else if (!aFaire.length) analyse = api.analyse('Tout est fait.', 'ok');
      else if (enRetard.length) analyse = api.analyse(api.pluriel(enRetard.length, 'tâche en retard.', 'tâches en retard.'), 'attention');
      else if (prevues.length) analyse = api.analyse(api.pluriel(prevues.length, 'tâche', 'tâches') + " jusqu'à " + prevues[prevues.length - 1].heure + '.', 'ok');
      else analyse = api.analyse(api.pluriel(aFaire.length, 'tâche sans heure.', 'tâches sans heure.'), 'ok');

      /* --- Ajout d'une tâche --- */
      var fTitre = h('input', { type: 'text', maxlength: '120', placeholder: 'Ce que tu dois faire', required: true, id: 'tache-titre' });
      var fHeure = h('input', { type: 'time', id: 'tache-heure' });
      var fJour = h('input', { type: 'date', value: api.auj(), min: api.auj(), id: 'tache-jour' });
      var ajout = api.panneau('Ajouter une tâche', null,
        h('form', { class: 'formulaire', onsubmit: function (e) {
          e.preventDefault();
          if (!fTitre.value.trim()) { fTitre.focus(); return; }
          api.creerTache({ titre: fTitre.value.trim(), heure: fHeure.value, jour: fJour.value || api.auj() });
          api.rafraichir();
          var champ = document.getElementById('tache-titre'); if (champ) champ.focus();
        } },
          api.champ('Tâche', fTitre), api.champ('Heure (facultatif)', fHeure, 'court'), api.champ('Jour', fJour, 'court'),
          h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' })));

      /* --- Liste avec cases à cocher --- */
      function ligne(t, avecJour) {
        var c = h('input', { type: 'checkbox', class: 'case', checked: t.faite, 'aria-label': 'Faite : ' + t.titre });
        c.addEventListener('change', function () {
          t.faite = c.checked;
          api.journal('tâche', t.faite ? 'Tâche faite' : 'Tâche rouverte');
          api.rafraichir();
        });
        return h('li', {}, c,
          h('span', { class: 'lh', text: (avecJour ? api.jourCourt(t.jour) + ' ' : '') + (t.heure || '--:--') }),
          h('span', { class: 'lt' + (t.faite ? ' fait' : ''), text: t.titre }),
          h('button', { class: 'btn petit discret', type: 'button', text: 'Supprimer', onclick: function () {
            d.taches = d.taches.filter(function (x) { return x.id !== t.id; });
            api.journal('tâche', 'Tâche supprimée'); api.rafraichir();
          } }));
      }
      var liste = h('ul', { class: 'liste' }, jour.map(function (t) { return ligne(t, false); }));
      if (!jour.length) liste.appendChild(h('li', {}, h('span', { class: 'lt texte-aide', text: "Rien aujourd'hui. Ajoute une tâche." })));
      var panneauListe = api.panneau("Aujourd'hui", api.pluriel(jour.length, 'tâche', 'tâches'), liste);
      var panneauPlusTard = plusTard.length ? api.panneau('Plus tard', api.pluriel(plusTard.length, 'tâche', 'tâches'), h('ul', { class: 'liste' }, plusTard.slice(0, 30).map(function (t) { return ligne(t, true); }))) : null;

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

      api.page(el, {
        scene: api.holo('Tâches', scene, { vue: 'Frise · ' + api.jourMoyen(api.auj()) }),
        cote: [api.panneau('Chiffres clés', null, chiffres), panneauListe, analyse],
        bas: [ajout, panneauPlusTard, importer].filter(Boolean)
      });
    }
  });
})();
