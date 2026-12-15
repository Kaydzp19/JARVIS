/* =====================================================================
   WIDGET « X » : tes posts, par thème, et tes signets
   ---------------------------------------------------------------------
   Les vrais posts arriveront avec la synchro du PC. En mode données
   d'exemple, 340 posts inventés sur 6 thèmes montrent le rendu.
   Écrire un post ici crée une note dans la branche « X » de la mémoire
   (un brouillon : rien n'est publié).
   Données : api.d.x = { posts: [{ id, jour, theme, texte, vues, likes, reponses }], signets: [ids] }
   V4 bis : tendances (30 jours contre les 30 d'avant, calculées par le code),
   nuage de thèmes interactif (canvas 2D, 400 points au plus), état de la session,
   « Simuler une capture » (12 posts fictifs), analyse calculée + exemple d'IA
   étiqueté fictif ; les brouillons passent par « À valider » (rien n'est publié).
   ===================================================================== */
(function () {
  'use strict';
  var filtre = 'tous', captureEnCours = false;
  var CAPTURE = ['Un plan simple pour la semaine.', 'Trois exercices sans matériel.', 'Réviser par petits blocs de vingt minutes.', 'Le premier jet n’a pas à être parfait.',
    'Noter chaque dépense pendant sept jours.', 'Une pause sans écran à midi.', 'Une seule priorité par matin.', 'Bien dormir avant une séance.', 'Relire ses fiches à voix haute.',
    'Nommer clairement ses fichiers.', 'Épargner avant de dépenser.', 'Écrire trois lignes le soir.'];

  /* --- Tendances : vues des 30 derniers jours contre les 30 jours d'avant, par thème (le code calcule) --- */
  function tendances(api, posts) {
    var a = api.auj(-29), b = api.auj(-59), t = {};
    posts.forEach(function (p) {
      var x = t[p.theme] || (t[p.theme] = { theme: p.theme, recent: 0, avant: 0 });
      if (p.jour >= a) x.recent += p.vues; else if (p.jour >= b) x.avant += p.vues;
    });
    return Object.keys(t).map(function (k) {
      var x = t[k]; x.pct = x.avant ? Math.round((x.recent - x.avant) / x.avant * 100) : 0;
      x.sens = x.pct > 10 ? 'monte' : x.pct < -10 ? 'baisse' : 'stable'; return x;
    }).sort(function (x, y) { return y.pct - x.pct; });
  }
  function fleche(sens) {
    var d = sens === 'monte' ? 'M2 14 L9 4 L16 14 Z' : sens === 'baisse' ? 'M2 4 L9 14 L16 4 Z' : 'M2 7 H16 V11 H2 Z';
    return '<svg class="x-fleche ' + sens + '" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path d="' + d + '"/></svg>';
  }
  /* --- Analyse calculée par le code : le thème qui fait le plus de vues, rapporté à la moyenne --- */
  function analyse(api, posts) {
    if (posts.length < 12) return null;
    var moy = posts.reduce(function (s, p) { return s + p.vues; }, 0) / posts.length, t = parTheme(posts)[0];
    return 'Tes posts sur le thème « ' + t.theme + ' » ont ' + api.nombre(t.moy / moy, 1) + ' fois plus de vues que la moyenne (' + api.nombre(t.moy, 0) + ' contre ' + api.nombre(moy, 0) + ').';
  }

  /* --- Nuage de thèmes : un point par post (400 au plus), relié au cœur de son thème ; clic = filtre, survol = résumé --- */
  function hachage(s) { var x = 2166136261; for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0) / 4294967296; }
  function nuage(api, tous, themes, tend) {
    var h = api.h, W = 560, H = 320, dpr = Math.min(2, window.devicePixelRatio || 1);
    var cv = h('canvas', { id: 'x-nuage', class: 'x-nuage', role: 'img', 'aria-label': 'Nuage des thèmes : clique un thème pour filtrer' });
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = '100%'; cv.style.maxWidth = W + 'px';
    var resume = h('p', { class: 'texte-aide', id: 'x-survol', text: 'Survole un thème pour son résumé, clique pour filtrer.' });
    var centres = themes.map(function (t, i) { var a = i / themes.length * Math.PI * 2 - Math.PI / 2; return { theme: t.theme, x: W / 2 + Math.cos(a) * 190, y: H / 2 + 12 + Math.sin(a) * 100, t: t }; });
    var pts = tous.slice(0, 400).map(function (p) {
      var c = centres.find(function (x) { return x.theme === p.theme; }) || centres[0], a = hachage(p.id) * Math.PI * 2, r = 8 + hachage(p.id + 'r') * 34;
      return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * 0.8, c: c, neuf: !!p.capture };
    });
    var survol = null;
    function dessiner() {
      var ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(76,201,255,.18)'; ctx.beginPath();
      centres.forEach(function (c, i) { var n = centres[(i + 1) % centres.length]; ctx.moveTo(c.x, c.y); ctx.lineTo(n.x, n.y); }); ctx.stroke();
      pts.forEach(function (q) {
        var actif = filtre === 'tous' || filtre === q.c.theme, fort = survol === q.c;
        ctx.strokeStyle = 'rgba(76,201,255,' + (fort ? .35 : actif ? .12 : .04) + ')'; ctx.beginPath(); ctx.moveTo(q.c.x, q.c.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        ctx.fillStyle = q.neuf ? 'rgba(255,138,61,.95)' : 'rgba(190,236,255,' + (fort ? 1 : actif ? .75 : .2) + ')';
        ctx.fillRect(q.x - 1.2, q.y - 1.2, 2.4, 2.4);
      });
      ctx.font = '16px Rajdhani, sans-serif'; ctx.textAlign = 'center';
      centres.forEach(function (c) { var actif = filtre === 'tous' || filtre === c.theme; ctx.fillStyle = actif ? '#EAF5FF' : 'rgba(234,245,255,.4)'; ctx.fillText(c.theme, c.x, c.y - 48); });
    }
    function proche(e) {
      var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H, m = null, dm = 60;
      centres.forEach(function (c) { var d = Math.hypot(c.x - x, c.y - y); if (d < dm) { dm = d; m = c; } });
      return m;
    }
    cv.addEventListener('mousemove', function (e) {
      var c = proche(e); if (c === survol) return; survol = c; cv.style.cursor = c ? 'pointer' : 'default'; dessiner();
      var tt = c && tend.find(function (x) { return x.theme === c.theme; });
      resume.textContent = c ? c.theme + ' : ' + api.pluriel(c.t.n, 'post', 'posts') + ', ' + api.nombre(c.t.moy, 0) + ' vues en moyenne, tendance : ' + (tt ? tt.sens : 'stable') + '.' : 'Survole un thème pour son résumé, clique pour filtrer.';
    });
    cv.addEventListener('mouseleave', function () { survol = null; dessiner(); });
    cv.addEventListener('click', function (e) { var c = proche(e); if (!c) return; filtre = filtre === c.theme ? 'tous' : c.theme; api.rafraichir(); });
    dessiner();
    return h('div', {}, cv, resume);
  }

  /* --- Capture simulée : 12 posts fictifs arrivent un par un, chacun devient un neurone de la branche X --- */
  function capturer(api) {
    var d = api.d, themes = parTheme(d.x.posts).map(function (t) { return t.theme; });
    if (captureEnCours || !themes.length) return;
    captureEnCours = true;
    // Une nouvelle capture remplace la précédente (rejouable, sans doublon)
    d.x.posts = d.x.posts.filter(function (p) { return !p.capture; });
    d.notes = d.notes.filter(function (n) { return !n.capture; });
    CAPTURE.forEach(function (texte, k) {
      setTimeout(function () {
        var vues = 300 + Math.round(hachage(texte) * 2400);
        d.x.posts.unshift({ id: api.uid(), jour: api.auj(), theme: themes[k % themes.length], texte: texte, vues: vues, likes: Math.round(vues * 0.03), reponses: Math.round(vues * 0.004), capture: true });
        var n = api.creerNote({ branche: 'X', titre: 'Capture : ' + texte.replace(/\.$/, ''), texte: texte + '\nPost capturé (exemple fictif).' }); n.capture = true;
        if (k === CAPTURE.length - 1) { d.x.derniereCapture = Date.now(); captureEnCours = false; api.journal('x', 'Capture simulée : 12 posts fictifs'); }
        api.rafraichir();
      }, 250 * (k + 1));
    });
  }

  function parTheme(posts) {
    var t = {};
    posts.forEach(function (p) { var x = t[p.theme] || (t[p.theme] = { theme: p.theme, n: 0, vues: 0, likes: 0 }); x.n++; x.vues += p.vues; x.likes += p.likes; });
    return Object.keys(t).map(function (k) { var x = t[k]; x.moy = Math.round(x.vues / x.n); return x; }).sort(function (a, b) { return b.moy - a.moy; });
  }

  JARVIS.widget({
    id: 'x',
    titre: 'X',
    aide: 'Tes posts, thèmes et signets.',

    info: function (api) { return api.pluriel(api.d.x.signets.length, 'signet', 'signets'); },

    carte: function (api) {
      var p = api.d.x.posts;
      if (!p.length) return { vide: { texte: 'Aucun post. Synchro avec le PC.', action: 'Écrire' } };
      var t = parTheme(p)[0];
      return { valeur: p.length, unite: 'posts', ligne: 'Meilleur thème : ' + t.theme + ' · ' + api.nombre(t.moy, 0) + ' vues',
        visuel: api.mini('grappes', { grappes: parTheme(p).slice(0, 6).map(function (x, i) { return { nom: x.theme, fort: i === 0, noeuds: new Array(Math.min(6, Math.max(1, Math.round(x.n / 12)))).fill({ nom: x.theme }) }; }) }, { cle: 'carte-x' }) };
    },

    page: function (el, api) {
      el.classList.add('v4bis');
      var h = api.h, d = api.d, tous = d.x.posts;
      var themes = parTheme(tous);
      var posts = filtre === 'tous' ? tous : tous.filter(function (p) { return p.theme === filtre; });

      /* --- Scène : vues moyennes par thème --- */
      var s = '', etiquettes = [], max = themes.length ? themes[0].moy : 1;
      themes.forEach(function (t, i) {
        var y = 50 + i * 50, w = t.moy / max * 330;
        s += '<rect x="135" y="' + (y - 9) + '" width="' + w.toFixed(1) + '" height="18" fill="' + (i === 0 ? '#FF8A3D' : '#4CC9FF') + '" fill-opacity="' + (filtre === 'tous' || filtre === t.theme ? .7 : .2) + '"/>';
        etiquettes.push({ x: 135, y: y, cote: 'g', nom: t.theme, valeur: api.nombre(t.moy, 0), faible: filtre !== 'tous' && filtre !== t.theme });
      });
      var scene = api.holo('X', api.scene(s, etiquettes, { vide: tous.length ? null : 'Aucun post. La synchro arrive avec le PC.' }), { vue: 'Vues moyennes' });

      var choix = api.choixVue([['tous', 'Tous']].concat(themes.map(function (t) { return [t.theme, t.theme]; })), filtre, function (v) { filtre = v; api.rafraichir(); }, 'Thème');
      choix.style.flexWrap = 'wrap';

      function ligne(p) {
        var on = d.x.signets.indexOf(p.id) >= 0;
        return h('li', { 'data-post': p.id }, h('span', { class: 'lt' }, h('b', { text: p.texte }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: p.theme + ' · ' + api.nombre(p.vues, 0) + ' vues · ' + api.nombre(p.likes, 0) + ' j’aime' })),
          h('button', { class: 'btn petit' + (on ? ' actif' : ''), type: 'button', 'aria-pressed': String(on), text: on ? 'Signet' : 'Garder', onclick: function () {
            var i = d.x.signets.indexOf(p.id); if (i >= 0) d.x.signets.splice(i, 1); else d.x.signets.push(p.id);
            api.journal('x', i >= 0 ? 'Signet retiré' : 'Signet ajouté'); api.rafraichir();
          } }));
      }
      var top = posts.slice().sort(function (a, b) { return b.vues - a.vues; }).slice(0, 6);
      var signets = tous.filter(function (p) { return d.x.signets.indexOf(p.id) >= 0; });

      var champ = h('textarea', { rows: '3', maxlength: '280', id: 'x-texte', placeholder: 'Une astuce courte et utile' });
      var compteur = h('span', { class: 'p-info', text: '0 / 280' });
      champ.addEventListener('input', function () { compteur.textContent = champ.value.length + ' / 280'; });
      var form = h('form', { class: 'formulaire', onsubmit: function (e) {
        e.preventDefault();
        var t = champ.value.trim(); if (!t) { champ.focus(); return; }
        api.creerNote({ branche: 'X', texte: t });
        // V4 bis : la publication est un verrou : elle passe par « À valider » (et rien n'est publié dans le prototype)
        d.aValider.unshift({ id: api.uid(), t: Date.now(), agent: 'Plume X', quoi: 'Publier ton brouillon : « ' + api.couper(t, 60) + ' »', irreversible: true });
        api.journal('x', 'Brouillon envoyé dans À valider'); api.rafraichir();
      } }, api.champ('Brouillon de post', champ, 'large'), h('button', { class: 'btn plein', type: 'submit', text: 'Noter' }));
      var pEcrire = api.panneau('Écrire un post', null, form, h('p', { class: 'texte-aide', text: 'Il devient une note X et une demande dans « À valider ». Rien n’est publié.' }));

      /* --- V4 bis : tendances, session, capture, nuage, analyse --- */
      var tend = tendances(api, tous), demo = api.enDemo();
      var pTend = api.panneau('Tendances', '30 jours contre les 30 d’avant', tend.length ? h('ul', { class: 'liste', id: 'x-tendances' }, tend.map(function (x) {
        return h('li', { 'data-sens': x.sens }, h('span', { class: 'lt', text: x.theme }), h('span', { class: 'x-tend ' + x.sens, html: fleche(x.sens) + '<b>' + x.sens + '</b> ' + (x.pct > 0 ? '+' : x.pct < 0 ? '−' : '') + Math.abs(x.pct) + ' %' }));
      })) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Pas encore de posts. La capture arrive avec le PC.' }));
      var der = d.x.derniereCapture;
      var pSession = api.panneau('Session et capture', demo ? 'exemple' : null, demo ? h('div', {},
        h('p', { class: 'phrase', id: 'x-session', text: 'Session X : connectée depuis le ' + api.jourMoyen(api.auj(-12)).toLowerCase() + ', à renouveler le ' + api.jourMoyen(api.auj(18)).toLowerCase() + '.' }),
        h('p', { class: 'texte-aide', id: 'x-derniere', text: 'Dernière capture : ' + (der ? api.jourMoyen(api.jourDe(der)).toLowerCase() + ' à ' + api.heure(der) : 'aucune') + '.' }),
        h('button', { class: 'btn', type: 'button', id: 'x-capturer', text: captureEnCours ? 'Capture en cours' : 'Simuler une capture', disabled: captureEnCours, onclick: function () { capturer(api); } }))
        : h('p', { class: 'texte-aide', style: 'margin:0', text: 'La capture arrive avec le PC.' }));
      var phrase = analyse(api, tous), sig = tous.filter(function (p) { return d.x.signets.indexOf(p.id) >= 0; }).slice(0, 3), monte = tend.filter(function (x) { return x.sens === 'monte'; });
      var pAnalyse = api.panneau('Analyse', 'calculée par le code', phrase ? h('div', {},
        h('p', { class: 'phrase', id: 'x-analyse', text: phrase }),
        demo ? h('div', { class: 'sc-bloc', id: 'x-ia' }, h('h3', { text: 'Exemple d’analyse IA (fictif)' }),
          h('p', { class: 'texte-aide', text: 'Ce bloc montre le futur rendu. Aucune IA ne tourne ici.' }),
          h('ul', { class: 'liste' }, sig.map(function (p) { return h('li', { text: 'Idée tirée d’un signet : faire un fil de trois messages à partir de « ' + p.texte + ' »' }); })
            .concat([h('li', { text: 'Sujet de futur post : ' + (monte[0] ? monte[0].theme : themes[0].theme) + ', en cinq conseils courts.' }),
              h('li', { text: 'Sujet de futur post : une question à tes abonnés sur ' + (monte[1] ? monte[1].theme : themes[1] ? themes[1].theme : themes[0].theme) + '.' })]))) : null)
        : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Pas assez de posts pour calculer.' }));
      var pNuage = tous.length ? api.panneau('Nuage des thèmes', api.pluriel(Math.min(400, tous.length), 'point', 'points'), nuage(api, tous, themes, tend)) : null;
      pEcrire.querySelector('.p-tete').appendChild(compteur);

      api.page(el, {
        scene: h('div', { class: 'page-cote' }, scene, tous.length ? choix : null),
        cote: [api.panneau('Chiffres clés', null, api.chiffres([['Posts', posts.length], ['Vues', api.nombre(posts.reduce(function (a, p) { return a + p.vues; }, 0), 0)], ['Signets', signets.length]])), pSession, pTend, pEcrire],
        bas: [pNuage, pAnalyse, api.panneau('Les plus vus', filtre === 'tous' ? 'tous thèmes' : filtre, top.length ? h('ul', { class: 'liste', id: 'x-top' }, top.map(ligne)) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun post.' })),
          api.panneau('Signets', api.pluriel(signets.length, 'signet', 'signets'), signets.length ? h('ul', { class: 'liste' }, signets.map(ligne)) : h('p', { class: 'texte-aide', style: 'margin:0', text: 'Aucun signet.' }))]
      });
    }
  });
})();
