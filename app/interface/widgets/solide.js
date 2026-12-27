/* =====================================================================
   « Diagnostic » : l'état de JARVIS, toujours là. « Sauvegardes » : sauvegardes et mises à jour (deux briques).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, s = null, diag = null, ui = { occupe: '', maj: '' };
  function ici() { return J.moduleVisible('diagnostic') || J.moduleVisible('solide'); }
  function rate(e) { J.dire(String(e), 12000); }
  function lire() { return Pont.appeler('solidite').then(function (x) { if (x.message) J.dire(x.message, 20000); s = x; if (ici()) J.redessinerDoux(); }, function () {}); }
  function examiner() { return Pont.appeler('diagnostic').then(function (x) { diag = x; if (ici()) J.redessinerDoux(); }, rate); }
  J.diagnostic = function () { diag = null; examiner(); lire(); J.naviguer('#a-machine/diagnostic'); };
  document.addEventListener('DOMContentLoaded', function () { setTimeout(lire, 1500); setInterval(function () { if (!document.hidden) Pont.appeler('pouls').catch(function () {}); }, 20000); });
  Pont.ecouter('solide', lire);
  Pont.ecouter('maj', function (x) { ui.maj = J.api.nombre(x.recu / 1e6, 0) + ' / ' + J.api.nombre(x.total / 1e6, 0) + ' Mo'; var e = document.getElementById('maj-suite'); if (e) e.textContent = ui.maj; });
  function faire(nom, cmd, args) {
    if (ui.occupe) return Promise.resolve(null);
    ui.occupe = nom; J.rafraichir();
    return Pont.appeler(cmd, args).then(function (r) { return { r: r }; }, function (e) { rate(e); return null; }).then(function (r) { ui.occupe = ''; ui.maj = ''; return lire().then(function () { return r; }); });
  }
  var MOTS = { bon: 'bon', attention: 'à voir', panne: 'panne', eteint: 'coupé' };

  /* Les quatre panneaux ; null tant que rien n'est lu */
  function panneaux(el, api) {
      var h = api.h;
      if (!s) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return null; }
      if (!diag) examiner();
      function b(x, f, c, id) { return h('button', { class: 'btn ' + (c || 'petit'), type: 'button', id: id || null, disabled: !!ui.occupe, text: x, onclick: f }); }
      var mal = (diag || []).filter(function (x) { return x.etat === 'panne'; }).length, voir = (diag || []).filter(function (x) { return x.etat === 'attention'; }).length;
      var pDiag = api.panneau('Diagnostic', diag ? (mal ? api.pluriel(mal, 'panne', 'pannes') : voir ? api.pluriel(voir, 'point à voir', 'points à voir') : 'tout va bien') : 'examen en cours',
        diag ? h('ul', { class: 'liste', id: 'diag-liste' }, diag.map(function (x) { return h('li', { 'data-etat': x.etat }, h('span', { class: 'lt' }, h('b', { text: x.nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x.detail })), h('span', { class: x.etat === 'panne' || x.etat === 'attention' ? 'alerte' : x.etat === 'bon' ? 'tend-v' : 'texte-aide', text: MOTS[x.etat] })); })) : null,
        h('div', { class: 'choix' }, b('Refaire', function () { diag = null; J.rafraichir(); }, 'plein petit', 'diag-refaire'), diag ? b('Copier', function () { J.copier(diag.map(function (x) { return x.nom + ' : ' + MOTS[x.etat] + ' (' + x.detail + ')'; }).join('\n')).then(function (ok) { J.dire(ok ? 'Copié. Aucun contenu de tes notes dedans.' : 'Copie impossible ici.'); }); }) : null));
      var l = s.sauvegardes.slice().reverse();
      var pSauve = api.panneau('Sauvegardes', 'une par semaine', h('p', { class: 'texte-aide', text: 'Tes notes et tes réglages, dans le dossier de JARVIS. Chaque sauvegarde est ressortie et comparée aussitôt. Une panne du disque l’emporterait aussi : copie-en une ailleurs de temps en temps.' }),
        l.length ? h('ul', { class: 'liste' }, l.map(function (x) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: api.jourCourt(x.quand.slice(0, 10)) + ' ' + api.heure(new Date(x.quand).getTime()) }), h('span', { class: x.verifiee ? 'texte-aide' : 'alerte', style: 'display:block;margin:0', text: x.verifiee ? api.pluriel(x.notes, 'note', 'notes') + ', ' + api.nombre(x.octets / 1e6, 1) + ' Mo, vérifiée' : 'Ratée : ' + x.panne }), x.verifiee && x.manquants ? h('span', { class: 'alerte', style: 'display:block;margin:0', text: 'Incomplète : des fichiers étaient occupés par un autre programme. Recommence plus tard.' }) : null),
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
      return { diag: pDiag, sauve: pSauve, maj: pMaj, garde: pGarde };
  }
  JARVIS.widget({ id: 'solide', titre: 'Sauvegardes', aide: 'Tes sauvegardes et les mises à jour.', page: function (el, api) {
    var p = panneaux(el, api); if (!p) return;
    var l = [J.brique('sauvegarde') ? p.sauve : null, J.brique('maj') ? p.maj : null].filter(Boolean);
    api.page(el, { scene: l[0], cote: l.slice(1).concat(p.garde) });
  } });
  /* À essayer sans risque : les quatre verrous, la souris, et l'ouverture avec Windows */
  var VERROUS = [['suppression', 'Effacer'], ['exterieur', 'Envoyer dehors'], ['argent', 'Payer'], ['systeme', 'Changer Windows']], depart = null, essaye = {};
  function essais(api) {
    var h = api.h;
    if (!depart) Pont.appeler('installation').then(function (x) { depart = x; J.redessinerDoux(); }, function () {});
    return api.panneau('Essayer et régler', null, h('ul', { class: 'liste' },
      depart ? h('li', {}, h('span', { class: 'lt' }, h('b', { text: 'Ouvrir JARVIS avec Windows' }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: depart.demarrage_auto ? 'Il attend, caché, près de l’horloge.' : 'Il s’ouvre seulement quand tu le lances.' })),
        h('button', { class: 'btn petit' + (depart.demarrage_auto ? ' actif' : ''), type: 'button', id: 'demarrage-auto', 'aria-pressed': String(!!depart.demarrage_auto), text: depart.demarrage_auto ? 'Allumé' : 'Coupé', onclick: function () { Pont.appeler('demarrage_auto', { actif: !depart.demarrage_auto }).then(function (v) { depart.demarrage_auto = v; J.redessinerDoux(); }, rate); } })) : null,
      h('li', { class: 'large' }, h('span', { class: 'lt' }, h('b', { text: 'Les quatre verrous' }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: 'Windows te demandera ton accord. Ce sont des essais : rien n’est fait.' })),
        h('div', { class: 'choix' }, VERROUS.map(function (v) { return h('button', { class: 'btn petit' + (essaye[v[0]] ? ' actif' : ''), type: 'button', 'data-verrou': v[0], text: v[1], onclick: function () { Pont.appeler('essai_verrou', { verrou: v[0] }).then(function (r) { essaye[v[0]] = true; J.dire(r.message, 9000); J.redessinerDoux(); }, rate); } }); }))),
      h('li', {}, h('span', { class: 'lt' }, h('b', { text: 'Le bandeau « JARVIS a la main »' }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: 'Il se montre 3 secondes, sans bouger ta souris.' })),
        h('button', { class: 'btn petit', type: 'button', id: 'souris-essai', text: 'Essayer', onclick: function () { Pont.appeler('souris_essai').then(function () { J.dire('Tu as vu le bandeau ? Alors ça marche.', 9000); }, rate); } }))));
  }
  JARVIS.widget({ id: 'diagnostic', titre: 'Diagnostic', aide: 'La santé de JARVIS.', page: function (el, api) {
    var p = panneaux(el, api), h = api.h; if (!p) return;
    api.page(el, { scene: p.diag, cote: [p.garde, api.panneau('Programmes utiles', 'à la demande', h('ul', { class: 'liste' }, s.logiciels.map(function (x) {
      return h('li', { 'data-logiciel': x.id }, h('span', { class: 'lt' }, h('b', { text: x.nom }), h('span', { class: 'texte-aide', style: 'display:block;margin:0', text: x.role })), x.present ? h('span', { class: 'tend-v', text: 'installé' })
        : h('button', { class: 'btn petit plein', type: 'button', disabled: !!ui.occupe, text: ui.occupe === x.id ? 'Installation…' : 'Installer', onclick: function () { faire(x.id, 'connecteur_installer', { logiciel: x.id }).then(function (r) { if (r) J.dire(r.r.message, 12000); }); } }));
    })), h('p', { class: 'texte-aide', text: 'L’installation passe par Windows. Une fenêtre te demande ton accord à chaque fois.' })), essais(api)] });
  } });
})();
