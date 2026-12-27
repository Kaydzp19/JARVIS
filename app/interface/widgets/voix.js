/* =====================================================================
   WIDGET « Voix » : dire « Jarvis », et l'entendre répondre. Tout sur le PC.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = window.Pont, etat = null, avance = null, dernier = '';
  function voir() { if (J.moduleVisible('voix')) J.redessinerDoux(); }
  function lire() { return J.moteur.lire('voix').then(function (x) { if (x) J.redessinerDoux(); return x; }); }
  J.moteur.suivre('voix', function (x) { etat = x; });
  function rate(e) { J.dire(String(e), 9000); lire(); }
  function regler(x) { return Pont.appeler('voix_regler', { reglages: Object.assign({}, etat.reglages, x) }).then(function () { setTimeout(lire, 1500); return lire(); }, rate); }
  function paquet(id) { return etat.paquets.find(function (p) { return p.id === id; }); }
  function installer(id) {
    avance = { id: id, recu: 0, total: 1 }; voir();
    Pont.suivre('voix_installer', { id: id }, function (x) { avance = { id: id, recu: x.recu, total: x.total }; voir(); }).then(function () { avance = null; lire(); }, function (e) { avance = null; rate(e); });
  }

  /* Lire une réponse pendant qu'elle s'écrit : une phrase finie part tout de suite */
  J.lecture = function (aVoixHaute) {
    if (!etat || !paquet('parole').installe || !(aVoixHaute || etat.reglages.lire_tout)) return null;
    var dit = 0;
    Pont.appeler('voix_taire').catch(function () {});
    return function (texte, fini) {
      if (texte.length < dit) dit = 0; // l'IA a recommencé sa réponse
      var reste = texte.slice(dit), fin = fini ? reste.length : 0;
      if (!fini) { var r = /[^\s.]{3,}[.!?…](?=\s)|\n/g, x; while ((x = r.exec(reste))) fin = x.index + x[0].length; }
      if (!fin) return;
      dit += fin;
      var t = reste.slice(0, fin);
      if (/[0-9A-Za-zÀ-ÿ]/.test(t)) Pont.appeler('voix_dire', { texte: t }).catch(function () {});
    };
  };
  Pont.ecouter('voix', function (n) {
    dernier = { appele: 'Je t’ai entendu m’appeler.', ignoree: 'Dernière phrase : je n’ai pas reconnu mon nom.', commande: 'Je t’ai entendu m’appeler.' }[n.quoi] || dernier;
    if (n.quoi !== 'commande') voir();
    if (n.quoi === 'appele') J.etat('ecoute', 8000);
    else if (n.quoi === 'commande') { if (J.envoyer(n.texte, true) === false) J.dire('Entendu : « ' + n.texte + ' ». JARVIS répond encore.', 6000); }
    else if (n.quoi === 'stop' || n.quoi === 'silence') J.etat('veille', 10);
    else if (n.quoi === 'panne') { J.dire(n.message, 9000); lire(); }
  });
  Pont.ecouter('voix-niveau', function (n) { J.battre(Math.min(1.2, n * 7)); });

  JARVIS.widget({
    id: 'voix', titre: 'Voix', aide: 'Dire « Jarvis », et l’entendre.',
    page: function (el, api) {
      var h = api.h;
      if (!etat) { el.appendChild(h('p', { class: 'phrase', text: 'Lecture en cours.' })); lire(); return; }
      var r = etat.reglages;
      function b(t, f, c) { return h('button', { class: 'btn ' + (c || ''), type: 'button', text: t, onclick: f }); }
      function ligne(titre, texte, bouton, alerte) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: titre }), h('span', { class: alerte ? 'message-attention' : 'texte-aide', style: 'display:block;margin:0', text: texte })), bouton); }
      function onOff(cle, possible) { return h('button', { class: 'btn petit' + (r[cle] ? ' actif' : ''), type: 'button', id: 'voix-' + cle, 'aria-pressed': String(r[cle]), disabled: !possible && !r[cle], text: r[cle] ? 'Allumé' : 'Coupé', onclick: function () { var x = {}; x[cle] = !r[cle]; regler(x); } }); }
      var ecoute = paquet('ecoute').installe, parole = paquet('parole').installe && etat.programme;
      var langue = h('select', { 'aria-label': 'Langue', onchange: function () { regler({ langue: langue.value }); } }, [['auto', 'Français et anglais'], ['fr', 'Français'], ['en', 'Anglais']].map(function (l) { return h('option', { value: l[0], text: l[1], selected: r.langue === l[0] }); }));
      var oreille = h('select', { 'aria-label': 'Sensibilité', onchange: function () { regler({ sensibilite: oreille.value }); } }, [['prudente', 'Prudente'], ['normale', 'Normale'], ['fine', 'Fine']].map(function (l) { return h('option', { value: l[0], text: l[1], selected: r.sensibilite === l[0] }); }));
      var touche = h('input', { type: 'text', id: 'voix-touche', maxlength: '40', value: r.touche_dictee || '' });
      api.page(el, {
        scene: [
          api.panneau('Lui parler', null, h('ul', { class: 'liste' },
            ligne('Écouter « Jarvis »', !etat.micro ? 'Aucun micro trouvé.' : !ecoute ? 'Télécharge d’abord « Écouter ».' : r.ecoute && !etat.entend ? 'Le micro ne répond pas : regarde Confidentialité, Microphone, dans Windows.' : r.ecoute ? 'Dis « Jarvis », puis ta demande. « Jarvis, stop » arrête tout.' : 'Le micro est coupé.', onOff('ecoute', ecoute), !etat.micro || (r.ecoute && !etat.entend)),
            ligne('Lire aussi les réponses écrites', !etat.haut_parleur ? 'Aucune sortie de son trouvée.' : !parole ? 'Télécharge d’abord « Parler ».' : 'Sinon, il ne parle que si tu lui parles.', onOff('lire_tout', parole), !etat.haut_parleur)),
            etat.dictee ? h('ul', { class: 'liste' },
              ligne('Dicter partout', !etat.micro ? 'Aucun micro trouvé.' : !ecoute ? 'Télécharge d’abord « Écouter ».' : r.dictee ? 'Garde ' + r.touche_dictee + ' enfoncé, parle, puis lâche : le texte s’écrit là où est ton curseur.' : 'Pour écrire avec ta voix dans n’importe quelle application.', onOff('dictee', ecoute && etat.micro), !etat.micro),
              ligne('Dire « stop » le fait taire', !ecoute ? 'Télécharge d’abord « Écouter ».' : 'Pendant qu’il parle, le micro n’écoute que ce mot.', onOff('stop_voix', ecoute))) : null,
            etat.dictee && r.dictee ? h('form', { class: 'formulaire', onsubmit: function (e) { e.preventDefault(); regler({ touche_dictee: touche.value.trim() }); } }, api.champ('La touche pour dicter', touche), h('button', { class: 'btn', type: 'submit', text: 'Garder cette touche' })) : null,
            etat.entend && dernier ? h('p', { class: 'texte-aide', id: 'voix-dernier', text: dernier }) : null,
            h('p', { class: 'texte-aide', text: '« Fine » t’entend mieux, mais se réveille parfois pour rien. Il n’écoute pas pendant qu’il parle.' }),
            h('div', { class: 'formulaire' }, api.champ('Langue', langue), api.champ('Oreille', oreille), parole ? b('Essayer sa voix', function () { Pont.appeler('voix_dire', { texte: 'Bonsoir Monsieur. Tous les systèmes répondent, ce qui est toujours plus agréable.\nGood evening, sir.' }).catch(rate); }) : null)),
          api.panneau('À télécharger', null, h('ul', { class: 'liste' }, etat.paquets.map(function (p) {
            var a = avance && avance.id === p.id ? avance : null;
            return ligne(p.nom, a ? Math.round(100 * a.recu / a.total) + ' %' : Math.round(p.octets / 1e6) + ' Mo · ' + p.licence, p.installe ? h('span', { class: 'texte-aide', text: 'Installé' }) : b('Télécharger', function () { installer(p.id); }, 'petit'));
          })))
        ],
        cote: [
          api.panneau('Une voix à lui', null,
            h('p', { class: 'texte-aide', text: etat.clone_installe ? 'La même voix en français et en anglais, copiée d’un enregistrement de 6 à 30 secondes.' : 'La voix copiée demande un programme de plus, pas encore installé. En attendant, il a une voix par langue.' }),
            etat.reference ? h('div', { class: 'choix' }, etat.clone_installe ? b(r.clone ? 'Voix copiée active' : 'Utiliser cette voix', function () { regler({ clone: !r.clone }); }, r.clone ? 'actif' : 'plein') : null, b('Effacer l’enregistrement', function () { Pont.appeler('voix_reference', { accord: false }).then(lire, rate); }, 'discret'))
              : h('div', {}, h('label', { class: 'case-ligne' }, h('input', { type: 'checkbox', class: 'case', id: 'voix-accord', onchange: function () { document.getElementById('voix-choisir').disabled = !this.checked; } }), 'La personne enregistrée est d’accord'),
                h('button', { class: 'btn', type: 'button', id: 'voix-choisir', disabled: true, text: 'Choisir l’enregistrement', onclick: function () { Pont.appeler('voix_reference', { accord: true }).then(lire, rate); } }))),
          api.panneau('Ce qu’elle peut faire', null, h('ul', { class: 'liste' }, [['Lit', etat.manifeste.lit], ['Écrit', etat.manifeste.ecrit], ['Limites', etat.manifeste.permissions]].map(function (x) { return h('li', {}, h('span', { class: 'lt' }, h('b', { text: x[0] }), h('br'), x[1].join('. ') + '.')); })))
        ]
      });
    }
  });
  document.addEventListener('DOMContentLoaded', lire);
})();
