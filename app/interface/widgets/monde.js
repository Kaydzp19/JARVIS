/* =====================================================================
   WIDGETS « Mails », « Veille », « Météo », « Carte »
   Ce qui vient de l'extérieur. Chaque source a son interrupteur, coupé au départ.
   Un titre, un mail, une ville sont affichés en texte brut : jamais exécutés.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, m = null, avis = null;
  var ui = { occupe: '', theme: null, villes: null, pour: '', secret: false, ajout: false, mail: null, filtre: 'tri', carte: { lon: 2.5, lat: 46.6, z: 28 }, lieu: null };
  var h = function () { return J.api.h.apply(null, arguments); };
  function lire() {
    return Pont.appeler('monde').then(function (x) {
      m = x;
      if (x.meteo.active) J.api.ajouterWidget('meteo', true);
      if (x.veille.active) J.api.ajouterWidget('veille', true);
      if (x.mails.actifs) J.api.ajouterWidget('mails', true);
      if (x.lieux.length) J.api.ajouterWidget('carte', true);
      if (['accueil', 'w-mails', 'w-veille', 'w-meteo', 'w-carte'].indexOf(J.vue()) >= 0) J.rafraichir();
    }, function () {});
  }
  function lireAvis() { return Pont.appeler('avis').then(function (x) { avis = x; if (J.vue() === 'w-mails') J.rafraichir(); }, function () {}); }
  function rate(e) { J.dire(String(e), 12000); }
  function ordre(o) { return Pont.appeler('monde_ordre', { ordre: o }).then(function () { return lire().then(function () { return true; }); }, function (e) { rate(e); return lire().then(function () { return false; }); }); }
  function travail(nom, t) {
    if (ui.occupe) return Promise.resolve(false);
    ui.occupe = nom; J.rafraichir();
    return Pont.appeler('vie_travail', { travail: t }).then(function () { return true; }, function (e) { rate(e); return false; }).then(function (ok) { ui.occupe = ''; return lire().then(function () { return ok; }); });
  }
  J.monde = { lire: lire, etat: function () { return m; } };
  document.addEventListener('DOMContentLoaded', function () { lire(); lireAvis(); });
  Pont.ecouter('vie', lire); Pont.ecouter('avis', lireAvis);
  function b(t, f, c, id) { return h('button', { class: 'btn petit ' + (c || ''), type: 'button', id: id || null, disabled: !!ui.occupe && /plein/.test(c || ''), text: t, onclick: f }); }
  function inter(nom, on, f, id) { return h('button', { class: 'btn petit' + (on ? ' plein' : ''), type: 'button', id: id || null, 'aria-pressed': String(on), text: nom + (on ? ' : oui' : ' : non'), onclick: f }); }
  function attendre(el) { if (m) return false; el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return true; }
  function suivi(s) { return [h('p', { class: 'texte-aide', text: s.lu ? 'Lu à ' + J.api.heure(new Date(s.lu).getTime()) + ', ' + J.api.jourMoyen(J.api.jourDe(new Date(s.lu).getTime())) + '.' : 'Jamais lu.' }), s.panne ? h('p', { class: 'alerte', text: s.panne }) : null]; }
  /* Un site trouvé ailleurs : le verrou de Windows demande l'accord */
  function ouvrir(adresse) { Pont.appeler('ouvrir_site', { adresse: adresse }).then(function (r) { if (r.etat !== 'fait') J.dire(r.message); }, rate); }

  /* ================= MAILS ================= */
  var GENRES = { urgent: 'Urgent', repondre: 'À répondre', info: 'Info', pub: 'Publicité' };
  JARVIS.widget({
    id: 'mails', titre: 'Mails', aide: 'Ta boîte iCloud, triée, en lecture seule.',
    info: function (api) { return m && m.mails.actifs ? api.pluriel(m.mails.liste.length, 'mail', 'mails') : ''; },
    carte: function (api) {
      if (!m) return { vide: { texte: 'Lecture en cours.' } };
      if (!m.mails.actifs) return { vide: { texte: 'Coupé.', action: 'Relier' } };
      var u = m.mails.liste.filter(function (x) { return x.genre === 'urgent' && !x.lu; }), r = m.mails.liste.filter(function (x) { return x.genre === 'repondre' && !x.lu; });
      return { valeur: u.length, unite: u.length > 1 ? 'urgents' : 'urgent', attention: u.length > 0, ligne: m.mails.suivi.panne || api.pluriel(r.length, 'attend une réponse', 'attendent une réponse') };
    },
    page: function (el, api) {
      if (attendre(el)) return;
      var x = m.mails, cote = [], gauche = [];
      if (!x.relie) {
        var qui = h('input', { type: 'email', id: 'mail-qui', autocomplete: 'off', placeholder: 'ton adresse iCloud' }), mdp = h('input', { type: 'password', id: 'mail-mdp', autocomplete: 'off', placeholder: 'xxxx-xxxx-xxxx-xxxx' });
        gauche.push(api.panneau('Relier ta boîte iCloud', 'lecture seule', h('ol', { class: 'etapes-texte' }, ['Va sur account.apple.com, connecte-toi.', 'Connexion et sécurité, puis « Mots de passe pour app ».', 'Crée-en un, nommé JARVIS, et colle-le ici.'].map(function (t) { return h('li', { text: t }); })),
          h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); var t = { quoi: 'mails_relier', identifiant: qui.value, mot_de_passe: mdp.value }; mdp.value = ''; travail('mails', t).then(function (ok) { if (ok) J.dire('Boîte reliée. Le tri commence.'); }); } },
            api.champ('Adresse', qui), api.champ('Mot de passe pour app', mdp), h('button', { class: 'btn plein', type: 'submit', id: 'mail-relier', disabled: !!ui.occupe, text: ui.occupe === 'mails' ? 'Essai…' : 'Relier' })),
          h('p', { class: 'texte-aide', text: 'Il est rangé dans Windows, et ne part que chez Apple. JARVIS ne sait ni envoyer, ni supprimer, ni marquer comme lu.' })));
      } else {
        var l = x.liste.filter(function (y) { return ui.filtre === 'tout' || y.genre !== 'pub'; }), ordreG = ['urgent', 'repondre', 'info', null, 'pub'];
        gauche.push(api.panneau('7 derniers jours', api.pluriel(l.length, 'mail', 'mails'), h('div', { class: 'segment', role: 'group', 'aria-label': 'Filtre' }, [['tri', 'Sans publicité'], ['tout', 'Tout']].map(function (f) { return h('button', { type: 'button', class: ui.filtre === f[0] ? 'actif' : '', 'aria-pressed': String(ui.filtre === f[0]), text: f[1], onclick: function () { ui.filtre = f[0]; J.rafraichir(); } }); })),
          ordreG.map(function (g) {
            var k = l.filter(function (y) { return (y.genre || null) === g; }); if (!k.length) return null;
            return h('div', {}, h('div', { class: 'etiquette groupe-titre' + (g === 'urgent' ? ' attention' : ''), text: (g ? GENRES[g] : 'Pas encore trié') + ' · ' + k.length }), k.map(function (y) {
              return h('div', { class: 'mail' + (y.lu ? ' lu' : '') }, h('div', { class: 'mail-tete' }, h('span', { class: 'lt', text: y.sujet }), h('span', { class: 'jh', text: api.jourCourt(api.jourDe(y.t)) + ' ' + api.heure(y.t) })), h('div', { class: 'texte-aide', text: y.de }),
                y.resume ? h('p', { text: y.resume }) : null, y.pourquoi ? h('p', { class: 'alerte', text: '« ' + y.pourquoi + ' »' }) : null);
            }));
          }), l.length ? null : h('p', { class: 'texte-aide', text: 'Rien à montrer.' })));
        cote.push(api.panneau('La boîte', null, h('div', { class: 'choix' }, inter('Relever les mails', x.actifs, function () { ordre({ quoi: 'mails', actifs: !x.actifs }); }), x.actifs ? b(ui.occupe === 'mails' ? 'Lecture et tri…' : 'Relever maintenant', function () { travail('mails', { quoi: 'mails' }); }, 'plein') : null, api.boutonConfirme('Oublier la boîte', 'Oui, oublier', function () { ordre({ quoi: 'mails_oublier' }); })),
          suivi(x.suivi), h('p', { class: 'texte-aide', text: 'Tous les quarts d’heure. Le résumé est écrit par l’IA de ton PC : aucun mail ne part en ligne. Un mail reste non lu sur ton iPhone.' })));
      }
      if (avis) {
        var r = avis.reglages, heures = Array.from({ length: 24 }, function (_, i) { return i; });
        var regler = function (o) { Pont.appeler('avis_regler', { reglages: Object.assign({}, r, o) }).then(lireAvis, rate); };
        var choix = function (cle, nom) { return api.champ(nom, h('select', { onchange: function () { var o = {}; o[cle] = +this.value; regler(o); } }, heures.map(function (i) { return h('option', { value: String(i), selected: r[cle] === i, text: i + ' h' }); })), 'court'); };
        var ret = avis.avis.filter(function (a) { return a.retenu && Date.now() - new Date(a.t).getTime() < 86400000; });
        cote.push(api.panneau('Notifications', null, h('div', { class: 'choix' }, inter('Notifications Windows', r.actif, function () { regler({ actif: !r.actif }); }), r.actif ? b('Essayer', function () { Pont.appeler('avis_essai').then(function (ok) { J.dire(ok ? 'Envoyée. Regarde en bas à droite.' : 'Retenue : c’est l’heure du silence, ou un jeu est ouvert.'); }, rate); }) : null),
          h('div', { class: 'formulaire' }, choix('de', 'Silence de'), choix('a', 'jusqu’à')), h('p', { class: 'texte-aide', text: 'Elles ne disent jamais ce que contient un mail.' }),
          ret.length ? h('ul', { class: 'liste' }, ret.slice(-6).map(function (a) { return h('li', {}, h('span', { class: 'lh', text: api.heure(new Date(a.t).getTime()) }), h('span', { class: 'lt', text: a.texte })); })) : null));
      }
      api.page(el, { scene: h('div', { class: 'pile' }, gauche), cote: cote });
    }
  });

  /* ================= VEILLE ================= */
  JARVIS.widget({
    id: 'veille', titre: 'Veille', aide: 'Les nouvelles de tes sujets.',
    info: function (api) { return m ? api.pluriel(m.veille.flux.filter(function (f) { return f.actif; }).length, 'site', 'sites') : ''; },
    carte: function (api) {
      if (!m) return { vide: { texte: 'Lecture en cours.' } };
      if (!m.veille.active) return { vide: { texte: 'Coupée.', action: 'Choisir les sites' } };
      var l = m.veille.nouvelles.filter(function (n) { return Date.now() - n.t < 86400000; });
      return l.length ? { valeur: l.length, unite: l.length > 1 ? 'nouvelles en 24 h' : 'nouvelle en 24 h', ligne: l[0].titre } : { vide: { texte: m.veille.suivi.panne || 'Rien depuis 24 h.' } };
    },
    page: function (el, api) {
      if (attendre(el)) return;
      var x = m.veille, themes = x.themes, l = x.nouvelles.filter(function (n) { return !ui.theme || n.theme === ui.theme; });
      var nom = h('input', { type: 'text', maxlength: '60', id: 'flux-nom', placeholder: 'Nom du site' }), adr = h('input', { type: 'url', id: 'flux-adresse', placeholder: 'https://…/feed' }), sujet = h('select', { id: 'flux-theme' }, themes.map(function (t) { return h('option', { value: t, text: t }); }));
      api.page(el, { scene: api.panneau('Nouvelles', api.pluriel(l.length, 'titre', 'titres'), h('div', { class: 'segment', role: 'group', 'aria-label': 'Sujet' }, [null].concat(themes).map(function (t) { return h('button', { type: 'button', class: ui.theme === t ? 'actif' : '', 'aria-pressed': String(ui.theme === t), text: t || 'Tout', onclick: function () { ui.theme = t; J.rafraichir(); } }); })),
        l.length ? l.slice(0, 80).map(function (n) { return h('div', { class: 'mail' }, h('div', { class: 'mail-tete' }, h('span', { class: 'lt', text: n.titre }), h('span', { class: 'jh', text: api.jourCourt(api.jourDe(n.t)) + ' ' + api.heure(n.t) })), n.resume ? h('p', { class: 'texte-aide', text: n.resume }) : null, h('div', { class: 'choix' }, h('span', { class: 'texte-aide', text: n.source }), b('Lire sur le site', function () { ouvrir(n.lien); }, 'discret'))); }) : h('p', { class: 'texte-aide', text: x.active ? 'Rien pour l’instant.' : 'Allume la veille et choisis des sites.' })),
      cote: [
        api.panneau('La veille', null, h('div', { class: 'choix' }, inter('Lire les sites', x.active, function () { ordre({ quoi: 'veille', active: !x.active }); }, 'veille-active'), x.active ? b(ui.occupe === 'veille' ? 'Lecture…' : 'Lire maintenant', function () { travail('veille', { quoi: 'veille' }); }, 'plein') : null), suivi(x.suivi), h('p', { class: 'texte-aide', text: 'Toutes les 2 heures. JARVIS lit les titres, il n’ouvre aucun article.' })),
        api.panneau('Les sites', api.pluriel(x.flux.filter(function (f) { return f.actif; }).length, 'allumé', 'allumés'), themes.map(function (t) { return h('div', {}, h('div', { class: 'etiquette groupe-titre', text: t }), x.flux.filter(function (f) { return f.theme === t; }).map(function (f) {
          return h('div', { class: 'ligne-champ' }, h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', checked: f.actif, onchange: function () { ordre({ quoi: 'flux', adresse: f.adresse, actif: this.checked }); } }), f.nom), f.panne ? h('span', { class: 'alerte', text: f.panne }) : null, b('Retirer', function () { ordre({ quoi: 'flux_retirer', adresse: f.adresse }); }, 'discret')); })); })),
        api.panneau('Ajouter un site', 'flux RSS', h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); ordre({ quoi: 'flux_ajouter', nom: nom.value, theme: sujet.value, adresse: adr.value }).then(function (ok) { if (ok) ['flux-nom', 'flux-adresse'].forEach(function (i) { var c = document.getElementById(i); if (c) c.value = ''; }); }); } }, api.champ('Nom', nom), api.champ('Adresse', adr), api.champ('Sujet', sujet), h('button', { class: 'btn plein', type: 'submit', text: 'Ajouter' })))
      ] });
    }
  });

  /* ================= MÉTÉO ================= */
  function ciel(c) { return c === 0 ? 'Ciel clair' : c <= 2 ? 'Peu nuageux' : c === 3 ? 'Couvert' : c <= 48 ? 'Brouillard' : c <= 57 ? 'Bruine' : c <= 67 ? 'Pluie' : c <= 77 ? 'Neige' : c <= 82 ? 'Averses' : c <= 86 ? 'Averses de neige' : 'Orage'; }
  function degres(x) { return J.api.nombre(Math.round(x), 0) + '°'; }
  /* Chercher une ville : le nom part chez Open-Meteo, seulement quand on clique */
  function chercher(pour, choisir, id) {
    var api = J.api, c = h('input', { type: 'text', maxlength: '80', id: id, placeholder: 'Nom de la ville' });
    return h('div', {}, h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); Pont.appeler('monde_villes', { nom: c.value }).then(function (l) { ui.villes = l; ui.pour = pour; if (!l.length) J.dire('Aucune ville trouvée.'); J.rafraichir(); }, rate); } }, api.champ('Ville', c), h('button', { class: 'btn', type: 'submit', text: 'Chercher' })),
      ui.villes && ui.pour === pour ? h('ul', { class: 'liste' }, ui.villes.map(function (x) { return h('li', {}, h('span', { class: 'lt', text: x.nom + (x.pays ? ' (' + x.pays + ')' : '') }), b('Choisir', function () { ui.villes = null; choisir(x); }, 'plein')); })) : null);
  }
  JARVIS.widget({
    id: 'meteo', titre: 'Météo', aide: 'Le temps dans ta ville.',
    info: function () { return m && m.meteo.ville ? m.meteo.ville.nom : ''; },
    carte: function (api) {
      if (!m) return { vide: { texte: 'Lecture en cours.' } };
      var x = m.meteo; if (!x.active) return { vide: { texte: 'Coupée.', action: 'Choisir la ville' } };
      if (!x.donnees) return { vide: { texte: x.suivi.panne || 'Lecture en cours.' } };
      var j = x.donnees.jours[0];
      return { valeur: degres(x.donnees.temp), unite: ciel(x.donnees.code), ligne: j ? degres(j.min) + ' / ' + degres(j.max) + ', pluie ' + api.nombre(j.pluie, 0) + ' %' : '', visuel: api.onde(x.donnees.heures.map(function (t) { return t.temp; })) };
    },
    page: function (el, api) {
      if (attendre(el)) return;
      var x = m.meteo, d = x.active && x.donnees, gauche = [];
      if (d) {
        gauche.push(api.panneau(x.ville.nom, ciel(d.code), api.chiffres([['Maintenant', degres(d.temp)], ['Ressenti', degres(d.ressenti)], ['Vent', api.nombre(d.vent, 0), false, 'km/h']])));
        var sc = h('div', {}); gauche.push(api.panneau('24 prochaines heures', 'température', sc));
        J.sceneModele(sc, 'filament', { series: [{ nom: 'Température', valeurs: d.heures.map(function (t) { return t.temp; }), unite: '°' }, { nom: 'Pluie', valeurs: d.heures.map(function (t) { return t.pluie; }), unite: '%' }], etiquettes: d.heures.map(function (t) { return t.quand; }) }, { hauteur: 300 });
        gauche.push(api.panneau('7 jours', null, h('ul', { class: 'liste' }, d.jours.map(function (j) { return h('li', {}, h('span', { class: 'lh', text: api.jourCourt(j.jour) }), h('span', { class: 'lt', text: ciel(j.code) + ', pluie ' + api.nombre(j.pluie, 0) + ' %' }), h('span', { class: 'jh', text: degres(j.min) + ' / ' + degres(j.max) })); }))));
      } else gauche.push(api.panneau('Météo', null, h('p', { class: 'phrase', text: x.suivi.panne || (x.active ? 'Lecture en cours.' : 'Choisis ta ville pour commencer.') })));
      api.page(el, { scene: h('div', { class: 'pile' }, gauche), cote: [
        api.panneau('Ta ville', x.ville ? x.ville.nom : null, chercher('meteo', function (y) { ordre({ quoi: 'meteo', active: true, ville: y }).then(function (ok) { if (ok) travail('meteo', { quoi: 'meteo' }); }); }, 'meteo-ville'),
          x.ville ? h('div', { class: 'choix' }, inter('Météo', x.active, function () { ordre({ quoi: 'meteo', active: !x.active, ville: null }); }), x.active ? b('Relire', function () { travail('meteo', { quoi: 'meteo' }); }) : null) : null, x.ville ? suivi(x.suivi) : null),
        h('p', { class: 'texte-aide', text: 'Données d’Open-Meteo.com (licence CC BY 4.0). Seule la position de la ville est envoyée, une fois par heure.' })
      ] });
    }
  });

  /* ================= CARTE ================= */
  var fond = null;
  function charger() { return fond || (fond = new Promise(function (ok, non) { var s = document.createElement('script'); s.src = 'js/carte-fond.js'; s.onload = function () { ok(J.fondCarte); }; s.onerror = non; document.head.appendChild(s); })); }
  /* Projection simple, juste autour du centre : 1 degré = z points */
  function dessiner(c, lieux) {
    var r = c.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), W = r.width, H = r.height, x = ui.carte, k = Math.cos(x.lat * Math.PI / 180), ctx = c.getContext('2d');
    if (!W) return [];
    c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    function X(lon) { return W / 2 + (lon - x.lon) * k * x.z; } function Y(lat) { return H / 2 - (lat - x.lat) * x.z; }
    var g = W / 2 / k / x.z + 2, v = H / 2 / x.z + 2;
    function traits(l, a) {
      ctx.strokeStyle = 'rgba(' + TEINTE.bleu + ',' + a + ')'; ctx.lineWidth = 1; ctx.beginPath();
      l.forEach(function (p) { var dedans = false; for (var i = 0; i < p.length; i += 2) if (Math.abs(p[i] / 100 - x.lon) < g && Math.abs(p[i + 1] / 100 - x.lat) < v) { dedans = true; break; } if (!dedans) return;
        for (i = 0; i < p.length; i += 2) ctx[i && Math.abs(p[i] - p[i - 2]) < 9000 ? 'lineTo' : 'moveTo'](X(p[i] / 100), Y(p[i + 1] / 100)); }); ctx.stroke();
    }
    traits(J.fondCarte.loin, .45); traits(J.fondCarte.fin, .6);
    ctx.font = '16px "JetBrains Mono", monospace'; ctx.textBaseline = 'middle';
    var pris = [];
    return lieux.map(function (y) {
      var a = X(y.lon), o = Y(y.lat), n = ui.lieu === y.nom, w = ctx.measureText(y.nom).width, ly = o;
      while (pris.some(function (q) { return Math.abs(q[1] - ly) < 20 && a + 12 < q[0] + q[2] && a + 12 + w > q[0]; })) ly += 20;
      pris.push([a + 12, ly, w]);
      ctx.fillStyle = n ? TEINTE.hex.orange : TEINTE.hex.bleu; ctx.fillRect(a - 4, o - 4, 8, 8); ctx.fillStyle = n ? TEINTE.hex.orange : '#E1F2FF'; ctx.fillText(y.nom, a + 12, ly);
      return [a, o, y];
    });
  }
  JARVIS.widget({
    id: 'carte', titre: 'Carte', aide: 'Tes villes sur une vraie carte.',
    info: function (api) { return m ? api.pluriel(m.lieux.length, 'lieu', 'lieux') : ''; },
    carte: function (api) { return !m ? { vide: { texte: 'Lecture en cours.' } } : m.lieux.length ? { valeur: m.lieux.length, unite: m.lieux.length > 1 ? 'lieux' : 'lieu', ligne: m.lieux.slice(0, 3).map(function (x) { return x.nom; }).join(' · ') } : { vide: { texte: 'Aucun lieu posé.', action: 'Poser' } }; },
    page: function (el, api) {
      if (attendre(el)) return;
      var c = h('canvas', { class: 'carte-monde', id: 'carte-monde', tabindex: '0', role: 'img', 'aria-label': 'Carte. Glisser pour bouger, molette pour zoomer.' }), points = [], x = ui.carte, tenu = null;
      function tracer() { if (c.isConnected && J.fondCarte) points = dessiner(c, m.lieux); }
      function zoom(f) { x.z = Math.max(2, Math.min(700, x.z * f)); tracer(); }
      function borne() { x.lat = Math.max(-80, Math.min(80, x.lat)); x.lon = Math.max(-180, Math.min(180, x.lon)); }
      c.addEventListener('wheel', function (e) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
      c.addEventListener('pointerdown', function (e) { tenu = [e.clientX, e.clientY, x.lon, x.lat, false]; c.setPointerCapture(e.pointerId); });
      c.addEventListener('pointermove', function (e) { if (!tenu) return; var dx = e.clientX - tenu[0], dy = e.clientY - tenu[1]; if (Math.abs(dx) + Math.abs(dy) > 4) tenu[4] = true; x.lon = tenu[2] - dx / x.z / Math.cos(tenu[3] * Math.PI / 180); x.lat = tenu[3] + dy / x.z; borne(); tracer(); });
      c.addEventListener('pointerup', function (e) { var t = tenu; tenu = null; if (!t || t[4]) return; var r = c.getBoundingClientRect(), p = points.find(function (q) { return Math.hypot(q[0] - e.clientX + r.left, q[1] - e.clientY + r.top) < 16; }); ui.lieu = p ? p[2].nom : null; tracer(); });
      c.addEventListener('keydown', function (e) { var p = 60 / x.z, a = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, p], ArrowDown: [0, -p] }[e.key]; if (a) { x.lon += a[0]; x.lat += a[1]; borne(); tracer(); e.preventDefault(); } else if (e.key === '+') zoom(1.3); else if (e.key === '-') zoom(1 / 1.3); });
      function voir(y) { x.lon = y.lon; x.lat = y.lat; x.z = Math.max(x.z, 60); ui.lieu = y.nom; tracer(); }
      charger().then(function () { requestAnimationFrame(tracer); }, function () { J.dire('Le fond de carte ne se charge pas.'); });
      if (window.ResizeObserver) new ResizeObserver(tracer).observe(c);
      api.page(el, { scene: api.panneau('Carte', 'glisser, molette', c, h('div', { class: 'choix' }, b('+', function () { zoom(1.4); }), b('−', function () { zoom(1 / 1.4); }), b('France', function () { x.lon = 2.5; x.lat = 46.6; x.z = 28; tracer(); }), b('Monde', function () { x.lon = 5; x.lat = 20; x.z = 3.2; tracer(); }))),
        cote: [api.panneau('Poser un lieu', null, chercher('carte', function (y) { ordre({ quoi: 'lieu_ajouter', ville: y }).then(function (ok) { if (ok) { voir(y); J.rafraichir(); } }); }, 'carte-ville'), h('p', { class: 'texte-aide', text: 'Chercher une ville demande sa position à Open-Meteo. La carte, elle, est dans JARVIS.' })),
          api.panneau('Tes lieux', null, m.lieux.length ? h('ul', { class: 'liste' }, m.lieux.map(function (y) { return h('li', {}, b(y.nom, function () { voir(y); }, 'discret'), h('span', { class: 'lt texte-aide', text: y.pays }), b('Retirer', function () { ordre({ quoi: 'lieu_retirer', nom: y.nom }).then(function () { J.rafraichir(); }); }, 'discret')); })) : h('p', { class: 'texte-aide', text: 'Aucun lieu.' })),
          h('p', { class: 'texte-aide', text: 'Contours : Natural Earth, domaine public.' })] });
    }
  });
})();
