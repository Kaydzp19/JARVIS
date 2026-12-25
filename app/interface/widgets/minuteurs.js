/* =====================================================================
   WIDGET « Minuteurs et rappels »
   Un minuteur = une durée. Un rappel = une heure + un texte.
   À l'échéance, la sphère passe en alerte. Fonctionne tant que la page est ouverte.
   Les données sont dans api.d.minuteurs : [{ id, type, texte, fin, duree }]
   ===================================================================== */
(function () {
  'use strict';

  function enCours(api) { return api.d.minuteurs.slice().sort(function (a, b) { return a.fin - b.fin; }); }

  JARVIS.widget({
    id: 'minuteurs',
    titre: 'Minuteurs et rappels',
    aide: 'Un compte à rebours ou une heure.',
    direct: true, // la carte se met à jour chaque seconde

    info: function (api) { return api.d.minuteurs.length + ' en cours'; },

    carte: function (api) {
      var l = enCours(api);
      if (!l.length) return { vide: { texte: 'Aucun en cours.', action: 'Créer' } };
      var p = l[0], reste = p.fin - Date.now();
      if (p.type === 'rappel' && reste > 3600000) return { valeur: api.heure(p.fin), unite: 'rappel', ligne: p.texte || 'Rappel prévu.' };
      return {
        valeur: api.dureeLisible(reste), unite: 'restantes', attention: reste < 60000,
        ligne: p.type === 'rappel' ? 'Rappel à ' + api.heure(p.fin) : 'Fin à ' + api.heure(p.fin),
        visuel: p.duree ? api.mini('anneau', function () { var r = Math.max(0, p.fin - Date.now()); return { jauges: [['Reste', r / p.duree * 100, null, r < 60000]] }; }, { cle: 'carte-minuteurs', direct: true }) : null
      };
    },

    page: function (el, api) {
      var h = api.h, d = api.d;
      var l = enCours(api), p = l[0];

      /* --- Scène : anneau du prochain minuteur --- */
      var cx = 300, cy = 200, r = 140, s = '';
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + TEINTE.hex.bleu + '" stroke-opacity=".14" stroke-width="10"/>';
      for (var i = 0; i < 60; i++) {
        var a = i * Math.PI / 30, l1 = r + 14, l2 = r + (i % 5 ? 19 : 26);
        s += '<line x1="' + (cx + Math.cos(a) * l1).toFixed(1) + '" y1="' + (cy + Math.sin(a) * l1).toFixed(1) + '" x2="' + (cx + Math.cos(a) * l2).toFixed(1) + '" y2="' + (cy + Math.sin(a) * l2).toFixed(1) + '" stroke="' + TEINTE.hex.bleu + '" stroke-opacity="' + (i % 5 ? .25 : .55) + '"/>';
      }
      var etiquettes = [];
      if (p) {
        s += '<circle id="arc-minuteur" cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + TEINTE.hex.bleu + '" stroke-width="10" stroke-linecap="butt" transform="rotate(-90 ' + cx + ' ' + cy + ')" stroke-dasharray="' + (2 * Math.PI * r).toFixed(1) + '" stroke-dashoffset="0"/>';
        s += '<text class="grand" id="texte-minuteur" x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" font-size="46" fill="' + TEINTE.hex.bleu + '" font-family="JetBrains Mono, monospace"></text>';
        s += '<text x="' + cx + '" y="' + (cy + 46) + '" text-anchor="middle" font-size="16" fill="#8FA9C2" font-family="Rajdhani, sans-serif" letter-spacing="3">' + (p.type === 'rappel' ? 'RAPPEL' : 'MINUTEUR') + '</text>';
        etiquettes.push({ x: cx - r * 0.7, y: cy - r * 0.7, cote: 'g', nom: 'Fin', valeur: api.heure(p.fin) });
        etiquettes.push({ x: cx + r * 0.7, y: cy + r * 0.7, cote: 'd', nom: 'En attente', valeur: String(l.length) });
      }
      var scene = api.scene(s, etiquettes, { vide: p ? null : 'Aucun en cours.' });
      // Mise à jour de l'anneau chaque seconde, arrêtée en quittant la page
      function maj() {
        if (!p) return;
        var reste = Math.max(0, p.fin - Date.now());
        var c = scene.querySelector('#arc-minuteur'), t = scene.querySelector('#texte-minuteur');
        var tot = p.duree || 3600000;
        if (c) c.setAttribute('stroke-dashoffset', ((1 - Math.min(1, reste / tot)) * 2 * Math.PI * r).toFixed(1));
        if (t) t.textContent = api.dureeLisible(reste);
      }
      maj();
      var minuterie = setInterval(maj, 1000);
      api.surQuitter(function () { clearInterval(minuterie); });

      /* --- Créer un minuteur --- */
      var fMin = h('input', { type: 'number', min: '1', max: '1440', step: '1', value: '10', inputmode: 'numeric', id: 'minuteur-minutes' });
      var formMinuteur = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var m = parseFloat(String(fMin.value).replace(',', '.'));
        if (!(m > 0) || m > 1440) { fMin.focus(); return; }
        api.creerMinuteur({ type: 'minuteur', duree: m * 60000, fin: Date.now() + m * 60000 });
        api.rafraichir();
      } }, api.champ('Durée (minutes)', fMin, 'court'), h('button', { class: 'btn plein', type: 'submit', text: 'Lancer' }));

      /* --- Créer un rappel --- */
      var fHeure = h('input', { type: 'time', id: 'rappel-heure', required: true });
      var fTexte = h('input', { type: 'text', maxlength: '120', placeholder: 'Ce qu’il faut te rappeler', id: 'rappel-texte' });
      var formRappel = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        if (!fHeure.value) { fHeure.focus(); return; }
        var fin = new Date(); fin.setHours(+fHeure.value.slice(0, 2), +fHeure.value.slice(3, 5), 0, 0);
        if (fin.getTime() <= Date.now()) fin.setDate(fin.getDate() + 1);
        api.creerMinuteur({ type: 'rappel', texte: fTexte.value.trim(), fin: fin.getTime() });
        api.rafraichir();
      } }, api.champ('Heure', fHeure, 'court'), api.champ('Texte', fTexte), h('button', { class: 'btn plein', type: 'submit', text: 'Prévoir' }));

      /* --- Liste en cours --- */
      var liste = h('ul', { class: 'liste' }, l.map(function (m) {
        return h('li', {},
          h('span', { class: 'lh', text: api.heure(m.fin) }),
          h('span', { class: 'lt', text: m.type === 'rappel' ? (m.texte || 'Rappel') : 'Minuteur ' + api.dureeLisible(m.duree) }),
          h('button', { class: 'btn petit discret', type: 'button', text: 'Annuler', onclick: function () {
            d.minuteurs = d.minuteurs.filter(function (x) { return x.id !== m.id; });
            api.journal(m.type === 'rappel' ? 'rappel' : 'minuteur', m.type === 'rappel' ? 'Rappel annulé' : 'Minuteur annulé');
            api.rafraichir();
          } }));
      }));
      if (!l.length) liste.appendChild(h('li', {}, h('span', { class: 'lt texte-aide', text: 'Aucun en cours.' })));

      api.page(el, {
        scene: api.holo('Minuteurs', scene, { vue: p ? (p.type === 'rappel' ? 'Prochain rappel' : 'Prochain minuteur') : 'Aucun' }),
        cote: [api.panneau('En cours', l.length + ' en cours', liste),
          api.panneau('Nouveau minuteur', null, formMinuteur),
          api.panneau('Nouveau rappel', null, formRappel),
          h('p', { class: 'texte-aide', text: 'Fonctionne tant que la page reste ouverte.' })]
      });
    }
  });
})();
