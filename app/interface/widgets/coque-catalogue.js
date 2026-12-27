/* =====================================================================
   LA COQUE · Atelier, Catalogue (les briques) et Mon système (exporter, importer, reprendre la 0.1)
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, h = api.h, C = J.coque;
  var B = C.source('briques'), OLD = C.source('ancien');
  var ui = { import: null, fait: '', exporte: '' };
  /* Où aller régler ce qui manque : un modèle, sinon la connexion de cette brique */
  var LIEN = { obsidian: 'obsidian', mails: 'mails', meteo: 'meteo', x: 'x', youtube: 'youtube', sante: 'sante', voix: 'micro', revisions: 'pronote', developpeur: 'claude', maj: 'github' };
  function aller(b, t) {
    if (/mod[èe]le|ollama/i.test(t)) return ['Ouvrir Modèles', function () { J.naviguer('#a-modeles/mes'); }];
    if (/agenda/i.test(t)) return ['Ouvrir Connexions', function () { C.ouvrirConnexion('agenda'); }]; if (/claude/i.test(t)) return ['Ouvrir Connexions', function () { C.ouvrirConnexion('claude'); }];
    return LIEN[b.id] ? ['Ouvrir Connexions', function () { C.ouvrirConnexion(LIEN[b.id]); }] : null;
  }
  function page(b) { var p = b.page; return b.id === 'hologrammes' ? '#hologramme' : !p ? null : p.charAt(0) === '#' ? p : p === 'connexions' ? null : '#a-' + p; }
  C.page({ id: 'coque-briques', titre: 'Catalogue', aide: 'Allumer ou éteindre chaque partie de JARVIS.', sources: ['briques'], dessiner: function (el) {
    var l = B.v, n = l.filter(function (b) { return b.active; }).length, noms = l.map(function (b) { return b.groupe; }).filter(function (g, i, t) { return t.indexOf(g) === i; });
    el.appendChild(h('div', { class: 'coque-pile' }, h('div', {}, h('p', { class: 'grand-titre', text: n ? api.pluriel(n, 'brique allumée', 'briques allumées') : 'Tout est éteint' }), C.dit('Allume seulement ce qui te sert. Une brique éteinte ne montre rien et ne fait rien.')),
      h('div', { class: 'coque-colonnes' }, noms.map(function (g) { return C.brique(g, C.lignes(l.filter(function (b) { return b.groupe === g; }).map(rang))); }))));
  } });
  function rang(b) {
    var manque = b.besoins.filter(function (x) { return !x.ok; }), v = manque.length && aller(b, manque[0].texte), p = b.active && page(b);
    return C.ligne({ titre: b.nom, detail: [b.quoi].concat(b.besoins.length ? h('ul', { class: 'coque-besoins' }, b.besoins.map(function (x) { return h('li', { class: x.ok ? 'ok' : 'manque' }, h('i', { 'aria-hidden': 'true' }), (x.ok ? 'Prêt : ' : 'Il manque : ') + x.texte); })) : []), cle: 'brique ' + b.id,
      fin: [p ? C.bouton('Ouvrir', function () { J.naviguer(p); }, { cls: 'petit discret', dit: 'Ouvrir ' + b.nom }) : null, C.bascule(b.nom, b.active, function () { C.agir('br ' + b.id, 'brique_regler', { id: b.id, active: !b.active }, { relire: ['briques'], ok: b.nom + (b.active ? ' : éteint.' : ' : allumé.') }).then(function () { if (J.relireBriques) J.relireBriques(); }); }, { cle: 'br ' + b.id, id: 'brique-' + b.id })],
      dessous: v || b.a_des_donnees ? h('div', { class: 'coque-sous-ligne barre-actions' }, v ? C.bouton(v[0], v[1], { cls: 'petit', dit: v[0] + ' pour ' + b.nom }) : null,
        b.a_des_donnees ? C.confirme('Effacer ses données', 'Oui, tout effacer', function () { C.agir('ef ' + b.id, 'brique_effacer', { id: b.id }, { relire: ['briques'], ok: function (r) { return r && r.message || 'Effacé. JARVIS redémarre.'; } }); }, { cle: 'ef ' + b.id, dit: 'Effacer les données de ' + b.nom }) : null) : null });
  }

  /* =================================================================
     MON SYSTÈME
     ================================================================= */
  C.page({ id: 'coque-systeme', titre: 'Mon système', aide: 'Emporter ou reprendre ce que tu as fabriqué.', sources: [], facultatives: ['ancien'], quitter: function () { ui.fait = ''; }, dessiner: function (el) {
    var i = ui.import, a = OLD.v;
    el.appendChild(h('div', { class: 'etroit' },
      C.brique('Emporter mon système', [C.dit('Tout ce que tu as fabriqué dans un seul fichier : agents, projets, widgets, routines, règles et réglages.'), C.discret('Jamais dedans : tes notes, tes mots de passe et tes clés.'),
        C.barre(C.bouton('Exporter', function () { if (J.sauver) J.sauver(); C.agir('exp', 'systeme_exporter', {}).then(function (r) { if (!r) return; ui.exporte = r.r || ''; J.dire(r.r ? 'Fichier créé.' : 'Rien n’a été créé.'); C.redessiner(); }); }, { cls: 'plein', cle: 'exp', pendant: 'Choisis où le ranger…', id: 'sys-exporter' })), ui.exporte ? h('p', { class: 'dit coque-ok', id: 'sys-exporte', text: 'Rangé ici : ' + ui.exporte }) : null]),
      C.brique('Importer un système', i ? [C.dit('Voici ce qu’il contient. Rien n’est encore ajouté.'), i.resume.length ? C.lignes(i.resume.map(function (x) { return C.ligne({ titre: api.majuscule(x.quoi) + ' : ' + x.nombre, detail: (x.noms || []).join(', '), cle: 'import ' + x.quoi }); })) : h('p', { class: 'vide', text: 'Ce fichier est vide.' }),
        C.discret('Tout arrive éteint, sans mot de passe. Tu allumes ce que tu veux ensuite. Rien de ce que tu as déjà n’est remplacé.'),
        C.barre(C.bouton('Ajouter à mon JARVIS', function () { C.agir('imp', 'systeme_importer', { jeton: i.jeton }, { relire: ['entreprise', 'libres', 'automates', 'mcp', 'modeles', 'briques'] }).then(function (r) { if (!r) return; ui.import = null; ui.fait = r.r && r.r.message || 'Importé.'; J.recevoirInterface(r.r && r.r.interface); C.redessiner(); }); }, { cls: 'plein', cle: 'imp', id: 'sys-importer', eteint: !i.resume.length }), C.bouton('Annuler', function () { ui.import = null; C.redessiner(); }, { cls: 'discret' }))]
        : [C.dit('Reprends un fichier exporté depuis un autre PC, ou donné par quelqu’un.'), C.barre(C.bouton('Choisir un fichier', function () { ui.fait = ''; C.agir('lire', 'systeme_lire', {}).then(function (r) { if (r && r.r) { ui.import = r.r; C.redessiner(); } }); }, { cle: 'lire', pendant: 'Choisis dans la fenêtre…', id: 'sys-lire' })), ui.fait ? h('p', { class: 'dit coque-ok', id: 'sys-fait', text: ui.fait }) : null]),
      a && a.existe ? C.brique('L’ancien JARVIS (0.1)', a.reprise ? [C.dit('C’est déjà fait : tes données de la 0.1 ont été reprises.')] : [C.dit('Un JARVIS 0.1 est sur ce PC' + (a.depuis ? ', depuis le ' + api.jourMoyen(api.jourDe(new Date(a.depuis).getTime())).toLowerCase() : '') + (a.taille ? ' (' + C.octets(a.taille) + ')' : '') + '. Tu peux reprendre ses notes, ses agents, ses projets et ses réglages.'),
        C.discret('Ce sont des copies : l’ancien reste intact. JARVIS redémarre à la fin.'), C.barre(C.confirme('Reprendre la 0.1', 'Oui, copier et redémarrer', function () { C.agir('old', 'ancien_reprendre', {}, { relire: ['ancien'], ok: 'Je copie, puis je redémarre.' }); }, { cle: 'old', id: 'sys-ancien' }))], { id: 'sys-old' }) : null,
      OLD.panne ? C.discret(OLD.panne) : null));
  } });
  C.aide('atelier/catalogue', 'La liste de tout ce que JARVIS sait faire. Chaque partie s’appelle une brique.', 'Allume une brique avec son bouton. Si quelque chose manque, elle te dit où aller.', ['Une brique éteinte ne lit rien, n’envoie rien et ne montre rien.'], ['ouvre le Catalogue']);
  C.aide('atelier/systeme', 'Tout ce que tu as fabriqué, dans un fichier, sans tes mots de passe ni tes notes.', '« Exporter » crée le fichier. « Choisir un fichier » montre ce qu’il contient avant de l’ajouter.', ['Ce qui arrive d’un fichier reste éteint tant que tu ne l’allumes pas.'], ['ouvre Mon système']);
})();
