/* =====================================================================
   JARVIS · Qui répond (V5.5) : le modèle, l'effort, le projet
   ---------------------------------------------------------------------
   La liste vient du moteur (`modeles`) : seulement les modèles que Kayd a branchés, plus « Auto ».
   C'est le MOTEUR qui choisit en Auto, qui dit pourquoi, et qui refuse d'envoyer du privé dans le cloud :
   ici, on ne fait que montrer et retenir le choix (d.ia).
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api, M = null;

  var EFFORTS = [
    { id: 'rapide', nom: 'Rapide', dit: 'Répond tout de suite' }, { id: 'normal', nom: 'Normal', dit: 'Pour tous les jours' },
    { id: 'approfondi', nom: 'Approfondi', dit: 'Compare et relie, plus lent' }, { id: 'maximum', nom: 'Maximum', dit: 'Vérifie tout, le plus lent' }
  ];
  function lire() { return J.pont.appeler('modeles').then(function (x) { M = x; J.redessinerDoux(); return x; }, function (e) { console.warn('modeles : ' + e); }); }
  J.pont.ecouter('modeles', lire);
  document.addEventListener('DOMContentLoaded', lire);
  J.modelesLus = function () { return !!M; };
  function miens() { return M ? M.miens.filter(function (m) { return m.present !== false; }) : []; }
  J.aUnModele = function () { return miens().length > 0; };

  function reglages() {
    var ia = api.d.ia; if (!ia || typeof ia !== 'object') ia = api.d.ia = {};
    if (!ia.modele || (M && !modele(ia.modele))) ia.modele = 'auto'; // retiré, ou ancien format
    if (!effort(ia.effort)) ia.effort = 'normal';
    if (ia.projet && !(J.fiche(ia.projet) || {}).projet) ia.projet = '';
    return ia;
  }
  function effort(id) { return EFFORTS.find(function (e) { return e.id === id; }) || null; }
  /* 'claude:opus' ou 'ollama:…' → { cle, nom, local, detail } ; inconnu : null */
  function modele(cle) {
    if (!cle || cle === 'auto') return { cle: 'auto', nom: 'Auto' };
    var m = miens().find(function (x) { return x.cle === cle; }); if (!m) return M ? null : { cle: cle, nom: String(cle).split(':').slice(1).join(' ') };
    return { cle: cle, nom: m.nom, local: !!m.local, cloud: !m.local, source: m.source, detail: m.local ? 'Sur ton PC' + (m.octets ? ', ' + api.nombre(m.octets / 1e9, 1) + ' Go' : '') : 'Dans le cloud, avec ton abonnement' };
  }
  function locaux() { return miens().filter(function (m) { return m.local; }).map(function (m) { return modele(m.cle); }); }
  function nuages() { return miens().filter(function (m) { return !m.local; }).map(function (m) { return modele(m.cle); }); }
  /* Le modèle du PC pour parler : celui choisi pour la conversation, sinon le premier */
  function unLocal() { var l = locaux(), r = M && M.roles && M.roles.conversation; return l.find(function (m) { return m.cle === r; }) || l[0] || null; }

  /* Les notes du projet choisi (ou toutes) */
  function notesDe(f) { return f && f.projet ? api.d.notes.filter(function (n) { return api.projetDeBranche(n.branche) === f.id; }) : api.d.notes; }
  /* Le nom que le moteur donne au projet choisi : celui de son dossier */
  function projetMoteur() { var f = J.contexte(), p = f && api.d.projets.find(function (x) { return x.id === f.id; }); return p ? p.branche.replace(/^b:Projets\//, '') : ''; }

  /* ---------------- Changer de modèle, d'effort, de projet en l'écrivant ---------------- */
  var VERBES = "(?:passe|passer|mets|mets-toi|met|bascule|utilise|utiliser|prends|choisis|change|active|reponds|parle|reste|va|travaille)(?:-toi| toi| moi)? ?";
  var VERS_MODELES = [{ texte: 'Ouvrir Modèles', aller: '#a-modeles', plein: true }];
  function changerModele(cle) {
    var m = modele(cle); if (!m) return { texte: 'Ce modèle n’est pas dans ta liste.', actions: VERS_MODELES };
    reglages().modele = cle; api.journal('réglage', 'Modèle : ' + m.nom);
    return { texte: cle === 'auto' ? 'Auto : je choisis à chaque question, et je dis pourquoi.' : m.local ? 'D’accord, en local avec ' + m.nom + '.' : m.nom + ' répondra. Santé, cours, mots de passe et notes sensibles restent en local.', reglage: true };
  }
  function changerEffort(id) { reglages().effort = id; api.journal('réglage', 'Effort : ' + effort(id).nom); return { texte: 'Effort ' + effort(id).nom + '. ' + effort(id).dit + '.', reglage: true }; }
  function commande(phrase) {
    var n = api.normal(phrase).replace(/[’]/g, "'").replace(/[.!]+$/, '').replace(/^(jarvis,? |stp )/, '').trim(), m, r = reglages();
    if (/^(fps|images par seconde|affiche (les )?fps|cache (les )?fps)$/.test(n)) return J.fluidite.basculer();
    if (/^(nouvelle conversation|nouveau fil|nouvelle discussion|recommence|efface l'ecran|(ouvre|commence|cree) une nouvelle conversation)$/.test(n)) { J.dialogue.nouvelle(); return { muet: true, reglage: true }; }
    if (/^(ouvre |montre |affiche |voir )?(l'|mon |mes )?(historique|conversations|anciennes conversations)$/.test(n)) { J.dialogue.historique('conversations'); return { muet: true, reglage: true }; }
    if (/^(ouvre |montre |affiche |voir )?(les |mes )?(derniers )?changements$/.test(n)) { J.dialogue.historique('changements'); return { muet: true, reglage: true }; }
    if (/^(quel|c'est quoi (le|ton)) modele\b/.test(n) || /^qui (me )?repond/.test(n)) return { texte: 'Modèle : ' + modele(r.modele).nom + '. Effort : ' + effort(r.effort).nom + '.' };
    // « réponds en local » : la question refusée juste avant
    if (/^reponds?(-moi)? en local$/.test(n)) { var l = api.d.conversation, i = l.length - 1; while (i >= 0 && !l[i].refusLocal) i--; if (i >= 0) { J.repondreEnLocal(l[i]); return { muet: true }; } return enLocal(); }
    // « réponds quand même » : la question laissée de côté pendant un jeu
    if (/^reponds?(-moi)? quand meme$/.test(n)) { var lj = api.d.conversation, k0 = lj.length - 1; while (k0 >= 0 && !lj[k0].enJeu) k0--; if (k0 >= 0) { J.repondreEnJeu(lj[k0]); return { muet: true }; } return { texte: 'Aucune question n’attend.' }; }
    // Effort
    if ((m = n.match(/^(?:passe |mets |met |choisis |active )?(?:en |l'|un |une |a |au )*(?:effort|reflexion)(?: de reflexion)?(?: a| au| en| sur)? (rapide|normale?|approfondie?|max|maximum|maximale?)$/)) || (m = n.match(/^(?:passe |mets )?(?:en )?mode (rapide|normal|approfondi|maximum)$/)))
      return changerEffort(/^max/.test(m[1]) ? 'maximum' : m[1].replace(/e$/, '') === 'rapid' ? 'rapide' : m[1].replace(/e$/, ''));
    if ((m = n.match(/^(reflechis|cherche|va) (plus|moins)(?: (fort|longtemps|loin|vite))?$/))) { var k = EFFORTS.indexOf(effort(r.effort)) + ((m[2] === 'plus') !== (m[3] === 'vite') ? 1 : -1); if (k < 0 || k > 3) return { texte: 'L’effort est déjà au ' + (k < 0 ? 'plus bas.' : 'maximum.') }; return changerEffort(EFFORTS[k].id); }
    // Projet
    if (/^(?:passe (?:a|en|sur) |projet |va dans |regarde )?(?:tous?|tous les projets|tout voir|aucun projet)$/.test(n)) { J.dialogue.choisirProjet(''); return { texte: 'Hors projet : je lis tes notes libres. Pour les notes d’un projet, choisis-le sous le champ.', reglage: true }; }
    if ((m = n.match(new RegExp('^(?:' + VERBES + "(?:au |a |sur |dans |en |le |la |pour )*)?projet (.+)$"))) || (m = n.match(/^travaille sur (.+)$/))) {
      var f = J.entretien.cible(m[1], true); if (!f) return { texte: 'Je ne trouve pas ce projet.', exemples: J.fiches().filter(function (x) { return x.projet; }).slice(0, 3).map(function (x) { return 'projet ' + x.nom; }).concat('tous les projets') };
      J.dialogue.choisirProjet(f.id); return { texte: 'Je ne vois plus que ' + f.nom + ' : ses notes, ses tâches et ses conversations.', reglage: true };
    }
    // Modèle
    var reste = n.replace(new RegExp('^' + VERBES), '').replace(/^(?:en |sur |avec |a |au |le |la |l'|un |une |du |modele |mode |ia )+/, '').trim(), verbe = reste !== n;
    if (/^(auto|automatique)$/.test(reste)) return changerModele('auto');
    if (/^(local|locale|hors ligne|modele local|ia locale)$/.test(reste) && (verbe || reste !== 'hors ligne')) return enLocal();
    if (/^(cloud|nuage|ligne)$/.test(reste) && verbe) { var c = nuages(); return c.length ? { texte: 'Lequel ?', exemples: c.slice(0, 4).map(function (x) { return 'passe sur ' + x.nom; }) } : { texte: 'Aucun modèle du cloud n’est branché.', actions: [{ texte: 'Ouvrir Connexions', aller: '#a-connexions', plein: true }] }; }
    if (!reste || reste.split(' ').length > 4) return null;
    var tous = miens(), t = tous.filter(function (x) { return simple(x.nom) === simple(reste); }); if (!t.length && verbe) t = tous.filter(function (x) { return simple(x.nom).indexOf(simple(reste)) >= 0; });
    if (t.length === 1 || (t.length && !verbe)) return changerModele(t[0].cle);
    if (t.length) return { texte: 'Lequel ?', exemples: t.slice(0, 4).map(function (x) { return 'passe sur ' + x.nom; }) };
    var fam = verbe && reste.match(/^(claude|chatgpt|gpt|gemini|grok|mistral|qwen|llama|ollama)\b/);
    if (fam) return { texte: api.majuscule(fam[1]) + ' n’est pas dans tes modèles.', actions: VERS_MODELES };
    return null;
  }
  function simple(t) { return api.normal(t).replace(/[^a-z0-9]/g, ''); }
  function enLocal() { var m = modele(reglages().modele); if (!m || !m.local) m = unLocal(); return m ? changerModele(m.cle) : { texte: 'Aucun modèle n’est installé sur ton PC.', actions: VERS_MODELES }; }

  J.ia = { EFFORTS: EFFORTS, lire: lire, etat: function () { return M; }, reglages: reglages, modele: modele, effort: effort, locaux: locaux, nuages: nuages, unLocal: unLocal, commande: commande, changerModele: changerModele, changerEffort: changerEffort, notesDe: notesDe, projetMoteur: projetMoteur };
})();
