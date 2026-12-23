/* =====================================================================
   WIDGET « Diagnostic » : l'état de JARVIS, ses sauvegardes, ses mises à jour.
   WIDGET « Connecteurs » : ce qu'on peut installer ou relier, à la demande.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, s = null, diag = null, ui = { occupe: '', maj: '' };
  function ici() { return ['accueil', 'w-diagnostic', 'w-connecteurs'].indexOf(J.vue()) >= 0; }
  function rate(e) { J.dire(String(e), 12000); }
  function lire() { return Pont.appeler('solidite').then(function (x) { if (x.message) J.dire(x.message, 20000); s = x; if (ici()) J.rafraichir(); }, function () {}); }
  function examiner() { return Pont.appeler('diagnostic').then(function (x) { diag = x; if (ici()) J.rafraichir(); }, rate); }
  J.diagnostic = function () { diag = null; examiner(); lire(); J.naviguer('#w-diagnostic'); };
  document.addEventListener('DOMContentLoaded', function () { setTimeout(lire, 1500); setInterval(function () { if (!document.hidden) Pont.appeler('pouls').catch(function () {}); }, 20000); });
  Pont.ecouter('solide', lire);
  Pont.ecouter('maj', function (x) { ui.maj = J.api.nombre(x.recu / 1e6, 0) + ' / ' + J.api.nombre(x.total / 1e6, 0) + ' Mo'; var e = document.getElementById('maj-suite'); if (e) e.textContent = ui.maj; });
  function faire(nom, cmd, args) {
    if (ui.occupe) return Promise.resolve(null);
    ui.occupe = nom; J.rafraichir();
    return Pont.appeler(cmd, args).then(function (r) { return { r: r }; }, function (e) { rate(e); return null; }).then(function (r) { ui.occupe = ''; ui.maj = ''; return lire().then(function () { return r; }); });
  }
  var MOTS = { bon: 'bon', attention: 'à voir', panne: 'panne', eteint: 'coupé' };

  JARVIS.widget({
    id: 'diagnostic', titre: 'Diagnostic', aide: 'La santé de JARVIS et ses sauvegardes.',
    info: function () { return s ? s.version : ''; },
    carte: function (api) {
      if (!s) return { vide: { texte: 'Lecture en cours.' } };
      var b = s.sauvegardes.filter(function (x) { return x.verifiee; }).pop();
      return { valeur: s.sauvegardes.filter(function (x) { return x.verifiee; }).length, unite: 'sauvegardes', ligne: s.nouvelle ? 'Version ' + s.nouvelle.numero + ' disponible' : b ? 'Dernière : ' + api.jourCourt(b.quand.slice(0, 10)) : 'Pas encore de sauvegarde', attention: !!s.nouvelle };
    },
    page: function (el, api) {
      var h = api.h;
      if (!s) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      if (!diag) examiner();
      function b(x, f, c, id) { return h('button', { class: 'btn ' + (c || 'petit'), type: 'button', id: id || null, disabled: !!ui.occupe, text: x, onclick: f }); }
      var mal = (diag || []).filter(function (x) { return x.etat === 'panne'; }).length, voir = (diag || []).filter(function (x) { return x.etat === 'attention'; }).length;
      var pDiag = api.panneau('Diagnostic', diag ? (mal ? api.pluriel(mal, 'panne', 'pannes') : voir ? api.pluriel(voir, 'point à voir', 'points à voir') : 'tout va bien') : 'examen en cours',
        diag ? h('ul', { class: 'liste', id: 'diag-liste' }, diag.map(function (x) { return h('li', { 'data-etat': x.etat }, h('span', { class: 'lt' }, h('b', { text: x.nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x.detail })), h('span', { class: x.etat === 'panne' || x.etat === 'attention' ? 'alerte' : x.etat === 'bon' ? 'tend-v' : 'texte-aide', text: MOTS[x.etat] })); })) : null,
        h('div', { class: 'choix' }, b('Refaire', function () { diag = null; J.rafraichir(); }, 'plein petit', 'diag-refaire'), diag ? b('Copier', function () { J.copier(diag.map(function (x) { return x.nom + ' : ' + MOTS[x.etat] + ' (' + x.detail + ')'; }).join('\n')).then(function (ok) { J.dire(ok ? 'Copié. Aucun contenu de tes notes dedans.' : 'Copie impossible ici.'); }); }) : null));
      var l = s.sauvegardes.slice().reverse();
      var pSauve = api.panneau('Sauvegardes', 'une par semaine', h('p', { class: 'texte-aide', text: 'Tes notes et tes réglages, dans le dossier de JARVIS. Chaque sauvegarde est ressortie et comparée aussitôt. Une panne du disque l’emporterait aussi : copie-en une ailleurs de temps en temps.' }),
        l.length ? h('ul', { class: 'liste' }, l.map(function (x) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: api.jourCourt(x.quand.slice(0, 10)) + ' ' + api.heure(new Date(x.quand).getTime()) }), h('span', { class: x.verifiee ? 'texte-aide' : 'alerte', style: 'display:block;margin:0', text: x.verifiee ? api.pluriel(x.notes, 'note', 'notes') + ', ' + api.nombre(x.octets / 1e6, 1) + ' Mo, vérifiée' : 'Ratée : ' + x.panne })),
          x.verifiee ? api.boutonConfirme('Remettre', 'Oui, et rouvrir', function () { Pont.appeler('restaurer', { nom: x.nom }).catch(rate); }) : null); })) : h('p', { class: 'texte-aide', text: 'Aucune pour l’instant. La première se fait toute seule.' }),
        h('p', { class: 'texte-aide', text: 'Remettre une sauvegarde : tes données actuelles sont mises de côté, et une note plus récente n’est jamais remplacée.' }),
        h('div', { class: 'choix' }, b(ui.occupe === 'sauve' ? 'Sauvegarde…' : 'Sauvegarder maintenant', function () { faire('sauve', 'sauvegarder').then(function (r) { if (r) J.dire('Sauvegarde faite et vérifiée.'); }); }, 'petit', 'sauver')));
      var n = s.nouvelle, prete = n && s.pretes.indexOf(n.numero) >= 0;
      function installer(v) { Pont.appeler('maj_installer', { version: v }).then(function (r) { J.dire(r.message, 15000); }, rate); }
      var pMaj = api.panneau('Mises à jour', 'version ' + s.version,
        n ? h('p', { class: 'phrase', text: 'Version ' + n.numero + ' disponible.' }) : h('p', { class: 'texte-aide', text: s.cherche ? 'Rien de nouveau.' : 'Jamais cherché.' }), n && n.notes ? h('p', { class: 'texte-brut', text: n.notes }) : null, h('p', { class: 'texte-aide', id: 'maj-suite', text: ui.maj }),
        h('div', { class: 'choix' }, b('Chercher', function () { faire('maj', 'maj_chercher'); }, 'petit', 'maj-chercher'), n && !prete ? b('Télécharger', function () { faire('maj', 'maj_telecharger'); }, 'petit plein') : null, prete ? b('Installer', function () { installer(n.numero); }, 'petit plein') : null,
          s.avant && s.avant !== s.version && s.pretes.indexOf(s.avant) >= 0 ? b('Revenir à la ' + s.avant, function () { installer(s.avant); }, 'petit', 'maj-retour') : null,
          h('button', { class: 'btn petit' + (s.chercher ? ' actif' : ''), type: 'button', 'aria-pressed': String(s.chercher), text: 'Chercher chaque jour', onclick: function () { Pont.appeler('maj_regler', { chercher: !s.chercher }).then(lire, rate); } })),
        h('p', { class: 'texte-aide', text: 'Rien ne s’installe sans ton accord dans une fenêtre de Windows. Si la nouvelle version ne s’ouvre pas, JARVIS propose l’ancienne.' }));
      var repris = s.garde.reprises.length + s.ollama.length + s.page.length;
      var pGarde = api.panneau('Chien de garde', repris ? api.pluriel(repris, 'reprise', 'reprises') : 'rien à signaler', h('p', { class: 'texte-aide', text: 'Il rouvre JARVIS après une panne, relance l’IA locale si elle tombe, et recharge la page si elle se fige.' }),
        [['JARVIS rouvert', s.garde.reprises], ['IA locale relancée', s.ollama], ['Page rechargée', s.page]].filter(function (x) { return x[1].length; }).map(function (x) { return h('p', { text: x[0] + ' : ' + x[1].length }); }));
      api.page(el, { scene: pDiag, cote: [pSauve, pMaj, pGarde] });
    }
  });

  /* Les services déjà construits, avec leur page. */
  var SERVICES = [['Claude, sur ton forfait', '#reglages'], ['Claude Desktop, Claude Code et Gemini : lire tes notes', '#reglages'], ['Agenda Apple et Pronote', '#w-revisions'], ['Sport : Motra', '#w-sport'], ['Mails iCloud', '#w-mails'], ['Sites à suivre', '#w-veille'], ['Météo', '#w-meteo'], ['X', '#w-x'], ['Prix des cryptos', '#w-trading'], ['Voix', '#w-voix']];
  JARVIS.widget({
    id: 'connecteurs', titre: 'Connecteurs', aide: 'Installer ou relier un service.',
    info: function () { return ''; },
    carte: function (api) { if (!s) return { vide: { texte: 'Lecture en cours.' } }; var n = s.logiciels.filter(function (x) { return x.present; }).length; return { valeur: n + ' / ' + s.logiciels.length, unite: 'logiciels', ligne: 'Rien ne s’installe sans ton accord' }; },
    page: function (el, api) {
      var h = api.h;
      if (!s) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      api.page(el, { scene: api.panneau('Logiciels', 'à la demande', h('ul', { class: 'liste' }, s.logiciels.map(function (x) {
        return h('li', { 'data-logiciel': x.id }, h('span', { class: 'lt' }, h('b', { text: x.nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x.role })), x.present ? h('span', { class: 'tend-v', text: 'installé' })
          : h('button', { class: 'btn petit plein', type: 'button', disabled: !!ui.occupe, text: ui.occupe === x.id ? 'Installation…' : 'Installer', onclick: function () { faire(x.id, 'connecteur_installer', { logiciel: x.id }).then(function (r) { if (r) J.dire(r.r.message, 12000); }); } }));
      })), h('p', { class: 'texte-aide', text: 'L’installation passe par Windows (winget). Une fenêtre te demande ton accord à chaque fois.' })),
      cote: [api.panneau('Services', 'coupés au départ', h('ul', { class: 'liste' }, SERVICES.filter(function (x) { return x[1] === '#reglages' || api.trouverWidget(x[1].slice(3)); }).map(function (x) { return h('li', {}, h('span', { class: 'lt', text: x[0] }), h('button', { class: 'btn petit', type: 'button', text: 'Régler', onclick: function () { J.naviguer(x[1]); } })); })))] });
    }
  });
})();
