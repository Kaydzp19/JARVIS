/* =====================================================================
   JARVIS · Ce que le moteur sait
   ---------------------------------------------------------------------
   Une seule lecture par sujet, partagée par les pages, les widgets et les sources.
     J.moteur.v.<sujet>       la dernière réponse (null : pas lue, ou brique éteinte)
     J.moteur.lire('vie')     relit maintenant (une seule demande à la fois)
     J.moteur.suivre('vie', fn)  fn(valeur) à chaque nouvelle réponse
   Un sujet n'est lu que si une de ses briques est allumée : éteint, JARVIS ne demande rien.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, Pont = J.pont;
  var SUJETS = {
    vie: { briques: ['carnet', 'sante', 'maxxing', 'reflexion'], ev: ['vie'] },
    monde: { briques: ['mails', 'veille', 'meteo'], ev: ['vie'] },
    avis: { ev: ['avis'] },
    revisions: { briques: ['revisions'], ev: ['revisions'] },
    nuit: { briques: ['nuit', 'matin'], ev: ['nuit'] },
    lecons: { briques: ['appris'], ev: ['nuit'] },
    documents: { briques: ['documents', 'youtube'], ev: ['documents'] },
    youtube: { briques: ['youtube'], ev: ['youtube'] },
    x: { briques: ['x'], ev: ['x'] },
    public: { briques: ['x', 'documents', 'youtube'], ev: ['public', 'connexions'] },
    trading: { briques: ['trading'], ev: ['trading'] },
    business: { briques: ['business'], ev: [] },
    entreprise: { ev: ['entreprise'] }, automates: { ev: ['automates'] },
    libres: { ev: ['libres'] },
    voix: { briques: ['voix'], ev: ['voix'] },
    profil: { briques: ['profils'], ev: ['profil'] },
    presence: { ev: ['presence'] },
    mesure: { briques: ['pc'], ev: [], cadence: 5000 },
    a_valider: { ev: ['avalider'] }, annulables: { ev: ['avalider'] }, propositions: { ev: ['avalider'] },
    journal: { ev: ['avalider', 'entreprise'], args: { max: 5000 }, sur_demande: true }
  };
  var v = {}, suiveurs = {}, enCours = {}, textes = {};
  Object.keys(SUJETS).forEach(function (k) { v[k] = null; });

  function ouvert(k) { return !SUJETS[k].briques || J.ouverte(SUJETS[k].briques); }
  function poser(k, x) {
    var t = JSON.stringify(x === undefined ? null : x); if (t === textes[k]) return false;
    textes[k] = t; v[k] = x;
    (suiveurs[k] || []).forEach(function (fn) { try { fn(x); } catch (e) { console.error(e); } });
    if (k === 'mesure') mesureVue(); else J.redessinerDoux(); return true;
  }
  /* Les mesures changent toutes les 5 s : seuls les widgets et la page qui les montrent sont refaits */
  function mesureVue() {
    if (J.accueil) J.accueil.rendre();
    var id = /^a-/.test(J.vue()) && J.vue().slice(2).split('/')[0], f = id && J.fiche(id);
    if (f && (J.moduleVisible('systeme') || JSON.stringify(f.app || {}).indexOf('"machine.') >= 0)) J.redessinerDoux();
  }
  /* « encore » : un changement est arrivé pendant la lecture, on relit une fois */
  function lire(k) {
    var s = SUJETS[k]; if (!ouvert(k)) { poser(k, null); return Promise.resolve(null); }
    if (enCours[k]) { enCours[k].encore = true; return enCours[k].p; }
    var c = enCours[k] = { encore: false };
    c.p = Pont.appeler(k, s.args).then(function (x) { enCours[k] = null; if (c.encore) return lire(k); poser(k, x); return x; }, function (e) { enCours[k] = null; console.warn(k + ' : ' + e); return v[k]; });
    return c.p;
  }
  J.moteur = {
    v: v, lire: lire, ouvert: ouvert,
    suivre: function (k, fn) { (suiveurs[k] = suiveurs[k] || []).push(fn); if (v[k]) fn(v[k]); },
    /* Les briques ont changé : les éteintes s'oublient, les allumées se lisent */
    toutLire: function () { Object.keys(SUJETS).forEach(function (k) { if (!ouvert(k)) poser(k, null); else if (v[k] == null && !SUJETS[k].sur_demande) lire(k); }); }
  };

  /* Redessiner sans déranger : jamais pendant qu'on écrit dans une page, ni entre l'appui et le relâchement d'un clic, ni pendant un « Oui, supprimer » à confirmer, ni sur un texte sélectionné */
  function choisi() { var s = window.getSelection && getSelection(), p = document.getElementById('page'); return !!s && !s.isCollapsed && !!p && p.contains(s.anchorNode); }
  var minuterie = 0, appui = false, attend = false;
  document.addEventListener('pointerdown', function () { appui = true; }, true);
  ['pointerup', 'pointercancel', 'blur'].forEach(function (e) { window.addEventListener(e, function () { appui = false; if (attend) J.redessinerDoux(80); }, true); });
  document.addEventListener('focusout', function () { if (attend) J.redessinerDoux(700); });
  J.redessinerApres = function () { if (attend) J.redessinerDoux(80); };
  J.redessinerDoux = function (ms) {
    attend = true; clearTimeout(minuterie);
    minuterie = setTimeout(function () { if (appui || J.saisieEnCours() || document.querySelector('.btn.confirmer') || choisi()) return; attend = false; J.toutRafraichir(); }, ms || 40);
  };

  J.pont.ecouter('visible', function (oui) { if (oui) mesurer(); });
  function mesurer() { if (!document.hidden && ouvert('mesure') && !enCours.mesure) lire('mesure'); }
  setInterval(mesurer, SUJETS.mesure.cadence);
  document.addEventListener('visibilitychange', mesurer);
  (function () { var ev = {}; Object.keys(SUJETS).forEach(function (k) { SUJETS[k].ev.forEach(function (n) { (ev[n] = ev[n] || []).push(k); }); });
    Object.keys(ev).forEach(function (n) { Pont.ecouter(n, function () { ev[n].forEach(function (k) { if (!SUJETS[k].sur_demande || v[k]) lire(k); }); }); }); })();
  document.addEventListener('DOMContentLoaded', function () { J.quandBriques(J.moteur.toutLire); });

  /* ---------------- Les réglages de l'IA, tenus par le moteur (travail de fond, mots sensibles…) ---------------- */
  J.moteurIa = null;
  J.majIa = function () { return Pont.appeler('ia').then(function (x) { J.moteurIa = x; document.dispatchEvent(new CustomEvent('jarvis-ia')); J.redessinerDoux(); return x; }, function (e) { console.warn('ia : ' + e); }); };
  J.reglerIa = function (plus) {
    if (!J.moteurIa) return J.majIa().then(function () { return J.moteurIa ? J.reglerIa(plus) : null; });
    return Pont.appeler('ia_regler', { reglages: Object.assign({}, J.moteurIa.reglages, plus) }).then(J.majIa, function (e) { J.dire(String(e), 9000); return J.majIa(); });
  };
  document.addEventListener('DOMContentLoaded', function () { setTimeout(J.majIa, 60); });
})();
