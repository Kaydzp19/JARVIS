/* =====================================================================
   JARVIS · Qui répond (V5.5) : les modèles, l'effort, la règle du local
   ---------------------------------------------------------------------
   TOUT EST SIMULÉ : aucune IA, aucun appel réseau, aucune clé. Ce fichier décide seulement QUI
   répondrait, dit pourquoi en une ligne, et fabrique une fausse réponse à partir de tes notes d'exemple.
   Plus tard, l'application gardera les mêmes règles et remplacera « simuler » par de vrais modèles.

   LA RÈGLE DU LOCAL : santé, cours, mots de passe et notes sensibles ne partent jamais vers une IA cloud.
   Auto choisit alors un modèle local ; si tu as choisi un modèle cloud, JARVIS refuse et propose le local.
   ===================================================================== */
(function () {
  'use strict';
  var J = window.JARVIS, api = J.api;

  var NIVEAUX = [['rapide', 'Rapide'], ['equilibre', 'Équilibré'], ['puissant', 'Puissant']];
  var CLOUD = [
    { id: 'claude', nom: 'Claude', niveaux: [['fable', 'Fable'], ['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']], normal: 'sonnet' },
    { id: 'chatgpt', nom: 'ChatGPT', niveaux: NIVEAUX, normal: 'equilibre' }, { id: 'gemini', nom: 'Gemini', niveaux: NIVEAUX, normal: 'equilibre' },
    { id: 'grok', nom: 'Grok', niveaux: NIVEAUX, normal: 'equilibre' }, { id: 'mistral', nom: 'Mistral', niveaux: NIVEAUX, normal: 'equilibre' }
  ];
  // Des noms inventés : la vraie application utilisera les modèles installés sur le PC
  var LOCAUX = [
    { id: 'rapide', nom: 'Brindille', role: 'rapide', taille: '2,4 Go' }, { id: 'puissant', nom: 'Grand Chêne', role: 'puissant', taille: '14 Go' },
    { id: 'code', nom: 'Rouage', role: 'code', taille: '8,6 Go' }, { id: 'vision', nom: 'Iris', role: 'images', taille: '6,1 Go' }
  ];
  /* Le temps de réflexion simulé, et ce que la réponse contient */
  var EFFORTS = [
    { id: 'rapide', nom: 'Rapide', duree: 500, dit: 'Répond tout de suite', notes: 1 }, { id: 'normal', nom: 'Normal', duree: 1400, dit: 'Pour tous les jours', notes: 3 },
    { id: 'approfondi', nom: 'Approfondi', duree: 3400, dit: 'Compare et relie', notes: 5 }, { id: 'maximum', nom: 'Maximum', duree: 6500, dit: 'Vérifie et cherche ce qui manque', notes: 8 }
  ];
  function reglages() {
    var ia = api.d.ia; if (!ia || typeof ia !== 'object') ia = api.d.ia = {};
    if (!modele(ia.modele)) ia.modele = 'auto'; // ancien format (V4 bis) ou modèle inconnu
    if (!effort(ia.effort)) ia.effort = 'normal';
    if (ia.projet && !J.fiche(ia.projet)) ia.projet = '';
    return ia;
  }
  function effort(id) { return EFFORTS.find(function (e) { return e.id === id; }) || null; }
  /* 'claude:opus' → { nom: 'Claude Opus', cloud: true } ; 'local:code' → { nom: 'Rouage', local: true } */
  function modele(cle) {
    if (cle === 'auto') return { cle: 'auto', nom: 'Auto' };
    var p = String(cle || '').split(':'), f, n;
    if (p[0] === 'local') { n = LOCAUX.find(function (x) { return x.id === p[1]; }); return n ? { cle: cle, nom: n.nom, local: true, role: n.role, taille: n.taille } : null; }
    f = CLOUD.find(function (x) { return x.id === p[0]; }); n = f && f.niveaux.find(function (x) { return x[0] === p[1]; });
    return n ? { cle: cle, nom: f.nom + ' ' + n[1], cloud: true } : null;
  }

  /* ---------------- Ce qui reste toujours sur le PC ---------------- */
  var SENSIBLE = [
    ['un mot de passe', /\b(mots? de passe|mdp|password|codes? (secrets?|pin|wifi|de carte)|identifiants?|cle api|iban|carte bancaire|numero de carte)\b/],
    ['ta santé', /\b(sante|sommeil|dormi|dors|dormir|insomnie|medecin|docteur|medicaments?|ordonnance|allergies?|maladie|malade|douleurs?|mal (au|a la|aux)|blessures?|blesse|fatigue|poids|regime|tension|cardiaque|stress|angoisse|anxiete|moral|humeur|courbatures?|symptomes?|dentiste|migraines?)\b/],
    ['tes cours', /\b(mes cours|cours d[eu']|cours|controles?|revisions?|reviser|devoirs?|lecons?|exposes?|examens?|exercices?|interro\w*|professeurs?|profs?|classe|bulletin|matieres?|astronomie|botanique|navigation|robotique)\b/],
    ['une note sensible', /\b(sensibles?|confidentiel\w*|prive[es]?|intimes?|journal intime|carnet|secrets?)\b/]
  ];
  var CONTEXTE = { forme: 'ta santé', revisions: 'tes cours', carnet: 'une note sensible' };   // les mini-apps toujours locales
  var DOSSIERS = { 'sante': 'ta santé', 'etudes': 'tes cours', 'reflexion': 'une note sensible' }; // les dossiers de la Mémoire toujours locaux
  function sensible(phrase, f, notes) {
    var n = api.normal(phrase).replace(/[’]/g, "'").replace(/\b(au|en) cours( de| d')?\b/g, ' '), x = SENSIBLE.find(function (s) { return s[1].test(n); });
    if (x) return x[0];
    if (f && CONTEXTE[f.id]) return CONTEXTE[f.id];
    return notes && notes.length ? dossierLocal(notes[0]) : null; // la note qui répond le mieux vient d'un dossier toujours local
  }
  function dossierLocal(n) { return DOSSIERS[api.normal(api.nomBranche(n.branche))] || null; }

  /* ---------------- Auto : qui répond, et pourquoi (une ligne) ---------------- */
  function auto(phrase, eff, secret) {
    var n = api.normal(phrase), code = /\b(code|script|fonction|bug|programme|python|javascript|html|css|erreur|compile\w*)\b/.test(n), image = /\b(image|photo|dessin|capture|schema|logo|affiche)\b/.test(n);
    function c(cle, raison) { return { modele: modele(cle), raison: raison }; }
    if (secret) return c(code ? 'local:code' : image ? 'local:vision' : eff === 'rapide' ? 'local:rapide' : 'local:puissant', 'ça touche à ' + secret + ', donc ça reste sur ton PC');
    if (code) return c('local:code', 'ça parle de code, et il est déjà sur ton PC');
    if (image) return c('local:vision', 'il est question d’images');
    if (eff === 'maximum') return c('claude:fable', 'effort maximum demandé, rien de sensible');
    if (eff === 'approfondi' || n.split(' ').length > 18 || /\b(compare|plan|analyse|strategie|etapes)\b/.test(n)) return c('claude:opus', 'il faut réfléchir, rien de sensible');
    if (eff === 'rapide' || n.split(' ').length < 6) return c('claude:haiku', 'question courte, rien de sensible');
    return c('claude:sonnet', 'question de tous les jours, rien de sensible');
  }

  /* ---------------- Une fausse réponse, faite avec tes notes d'exemple ---------------- */
  var QUESTION = /^(pourquoi|comment|quels?|quelles?|qui|que|quoi|ou|quand|combien|est ce|est-ce|c'est quoi|qu'est|explique|resume|compare|redige|ecris moi|ecris-moi|traduis|corrige|aide moi|aide-moi|donne|propose|raconte|parle|conseille|imagine|prepare|analyse|decris|trouve|dis moi|dis-moi|peux tu|peux-tu|tu peux|fais (moi )?un (plan|resume)|fais le point|je (me demande|voudrais savoir)|as tu|as-tu|y a t il|y a-t-il)\b/;
  function estQuestion(phrase) { var n = api.normal(phrase).replace(/[’]/g, "'"); return n.length > 3 && (/\?\s*$/.test(phrase) && /[a-z]{2}/.test(n) && n.split(' ').length > 1 || QUESTION.test(n) && n.split(' ').length > 1); }
  var VIDES = ' avec dans pour plus moins tout tous toute toutes mais donc cette sont etre avoir fait faire comment pourquoi quel quelle quels quelles quoi quand combien explique resume compare redige ecris donne propose raconte parle conseille prepare analyse decris trouve corrige traduis peux veux cela comme aussi entre depuis avant apres notes note jarvis mieux bien plan semaine mois jour jours vrai chaque preparer choses chose vers sans sous leur leurs elle elles nous vous mon mes ton tes ses son est ce que qui les des une aux '.split(' ');
  /* Les notes du projet choisi (ou toutes) */
  function notesDe(f) {
    if (!f) return api.d.notes;
    if (f.projet) return api.d.notes.filter(function (n) { return api.projetDeBranche(n.branche) === f.id; });
    if (f.id === 'memoire') return api.d.notes;
    return api.d.notes.filter(function (n) { return api.nomBranche(n.branche) === f.zone; });
  }
  function proches(phrase, f, max) {
    var mots = api.normal(phrase).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function (m) { return m.length > 3 && VIDES.indexOf(m) < 0; }).map(function (m) { return m.replace(/[sx]$/, ''); }), l = notesDe(f);
    var textes = l.map(function (n) { return [api.normal(n.titre + ' ' + api.nomBranche(n.branche)), api.normal(n.texte)]; });
    // Un mot rare pèse plus qu'un mot qu'on trouve partout
    var poids = mots.map(function (m) { var k = textes.filter(function (t) { return t[0].indexOf(m) >= 0 || t[1].indexOf(m) >= 0; }).length; return k ? Math.log(1 + l.length / k) : 0; });
    // Un seul mot reconnu sur deux, c'est un hasard : mieux vaut dire « rien dans tes notes »
    if (!(f && f.projet) && mots.length > 1 && poids.filter(Boolean).length * 2 <= mots.length) return [];
    var notees = l.map(function (n, i) { var p = 0; mots.forEach(function (m, j) { if (textes[i][0].indexOf(m) >= 0) p += 3 * poids[j]; else if (textes[i][1].indexOf(m) >= 0) p += poids[j]; }); return [p, n]; }).filter(function (x) { return x[0] > 0; });
    if (!notees.length && f && f.projet) notees = l.map(function (n) { return [0, n]; }); // dans un projet, ses notes sont le sujet
    return notees.sort(function (a, b) { return b[0] - a[0] || b[1].modifie - a[1].modifie; }).slice(0, max).map(function (x) { return x[1]; });
  }
  function extrait(n) { var t = String(n.texte).replace(/\s*(Voir|Lien avec) \[\[[^\]]+\]\]((, | et )\[\[[^\]]+\]\])*\.?/g, '').replace(/\[\[([^\]]+)\]\]/g, '$1'), i = t.indexOf('\n'); if (i >= 0 && t.slice(0, i).trim() === n.titre) t = t.slice(i + 1); return api.couper(t.replace(/\s+/g, ' ').trim(), 150); }
  function texteSimule(e, notes, f, m) {
    var ou = f ? ' de ' + f.nom : '';
    if (!notes.length) return 'Aucune de tes notes' + ou + ' n’en parle. Dans l’application, ' + m.nom + ' répondrait ici avec ce qu’il sait. Dans cette démo, aucune IA ne tourne et rien n’est envoyé.';
    if (e.id === 'rapide') return notes[0].titre + ' : ' + extrait(notes[0]);
    var t = notes.length > 1 ? 'J’ai relu ' + notes.length + ' notes' + ou + ' :' : 'Une note' + ou + ' en parle :';
    notes.forEach(function (n) { t += '\n– ' + n.titre + ' : ' + extrait(n); });
    if (e.id === 'normal') return t;
    var dossiers = notes.map(function (n) { return api.nomBranche(n.branche); }).filter(function (x, i, l) { return l.indexOf(x) === i; }), liens = api.liens().filter(function (l) { return notes.some(function (n) { return n.id === l[0]; }) && notes.some(function (n) { return n.id === l[1]; }); });
    if (notes.length > 1) t += '\n\nCe qui les relie : ' + (liens.length ? api.pluriel(liens.length, 'lien', 'liens') + ' entre elles, ' : 'aucun lien entre elles pour l’instant, ') + 'dans ' + dossiers.join(', ') + '.';
    if (e.id === 'maximum') {
      var vieux = notes.slice().sort(function (a, b) { return a.modifie - b.modifie; })[0];
      t += '\n\nCe que j’ai vérifié : la plus ancienne est « ' + vieux.titre + ' » (' + api.jourMoyen(api.jourDe(vieux.modifie)) + '), à relire en premier.' + (notes.length > 1 && liens.length < notes.length - 1 ? '\nCe qui manque : des liens entre ces notes. Relie-les dans la Mémoire pour les retrouver ensemble.' : '');
    }
    return t + '\n\nProchaine étape : ouvre « ' + notes[0].titre + ' » et complète-la.';
  }
  /* La réponse à une question libre. force = 'local' : « Répondre en local » après un refus */
  function simuler(phrase, force) {
    var r = reglages(), e = effort(r.effort), f = J.contexte(), notes = proches(phrase, f, e.notes), secret = sensible(phrase, f, notes), choisi = modele(r.modele), a, gardees = 0;
    if (force === 'local') a = { modele: choisi.local ? choisi : auto(phrase, r.effort, secret || 'ta vie privée').modele, raison: 'tu l’as demandé en local' };
    else if (choisi.cloud && secret) return {
      texte: 'Ça touche à ' + secret + ' : je ne l’envoie pas à ' + choisi.nom + '. Rien n’est parti. Je peux répondre avec un modèle de ton PC.', refusLocal: true, reflexion: 250, notes: [],
      actions: [{ texte: 'Répondre en local', phrase: 'réponds en local', plein: true }, { texte: 'Passer en local', phrase: 'passe en local' }], bloquee: phrase };
    else if (choisi.cle === 'auto') a = auto(phrase, r.effort, secret);
    else a = { modele: choisi, raison: null };
    // Vers le cloud, une note de Santé, Études ou Réflexion n'accompagne jamais la question
    if (a.modele.cloud) { gardees = notes.length; notes = notes.filter(function (n) { return !dossierLocal(n); }); gardees -= notes.length; }
    return { texte: texteSimule(e, notes, f, a.modele) + (gardees ? '\n\n' + (gardees > 1 ? gardees + ' notes sensibles sont restées' : 'Une note sensible est restée') + ' sur ton PC.' : ''), reflexion: e.duree, etat: 'recherche', question: true, notes: notes.map(function (n) { return n.id; }),
      actions: notes.slice(0, 3).map(function (n) { return { texte: api.couper(n.titre, 34), note: n.id }; }),
      ia: { nom: a.modele.nom, local: !!a.modele.local, effort: e.nom, auto: choisi.cle === 'auto', raison: a.raison } };
  }

  /* ---------------- Changer de modèle, d'effort, de projet en l'écrivant ---------------- */
  var VERBES = "(?:passe|passer|mets|mets-toi|met|bascule|utilise|utiliser|prends|choisis|change|active|reponds|parle|reste|va|travaille)(?:-toi| toi| moi)? ?";
  function changerModele(cle) {
    var m = modele(cle); reglages().modele = cle; api.journal('réglage', 'Modèle : ' + m.nom);
    return { texte: cle === 'auto' ? 'Auto : je choisis à chaque question, et je dis pourquoi.' : m.local ? 'D’accord, en local avec ' + m.nom + ' (' + m.role + ', ' + m.taille + ').' : m.nom + ' répondra. Santé, cours, mots de passe et notes sensibles restent en local.', reglage: true };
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
    if (/^reponds?(-moi)? en local$/.test(n)) { var l = api.d.conversation, i = l.length - 1; while (i >= 0 && !l[i].bloquee) i--; if (i >= 0) return simuler(l[i].bloquee, 'local'); return changerModele('local:puissant'); }
    // Effort
    if ((m = n.match(/^(?:passe |mets |met |choisis |active )?(?:en |l'|un |une |a |au )*(?:effort|reflexion)(?: de reflexion)?(?: a| au| en| sur)? (rapide|normale?|approfondie?|max|maximum|maximale?)$/)) || (m = n.match(/^(?:passe |mets )?(?:en )?mode (rapide|normal|approfondi|maximum)$/)))
      return changerEffort(/^max/.test(m[1]) ? 'maximum' : m[1].replace(/e$/, '') === 'rapid' ? 'rapide' : m[1].replace(/e$/, ''));
    if ((m = n.match(/^(reflechis|cherche|va) (plus|moins)(?: (fort|longtemps|loin|vite))?$/))) { var k = EFFORTS.indexOf(effort(r.effort)) + ((m[2] === 'plus') !== (m[3] === 'vite') ? 1 : -1); if (k < 0 || k > 3) return { texte: 'L’effort est déjà au ' + (k < 0 ? 'plus bas.' : 'maximum.') }; return changerEffort(EFFORTS[k].id); }
    // Projet
    if (/^(?:passe (?:a|en|sur) |projet |va dans |regarde )?(?:tous?|tous les projets|tout voir|aucun projet)$/.test(n)) { J.dialogue.choisirProjet(''); return { texte: 'Je vois tout : tous les projets et toutes les notes.', reglage: true }; }
    if ((m = n.match(new RegExp('^(?:' + VERBES + "(?:au |a |sur |dans |en |le |la |pour )*)?projet (.+)$"))) || (m = n.match(/^travaille sur (.+)$/))) {
      var f = J.entretien.cible(m[1]); if (!f) return { texte: 'Je ne trouve pas ce projet.', exemples: J.fiches().filter(function (x) { return x.projet; }).slice(0, 3).map(function (x) { return 'projet ' + x.nom; }).concat('tous les projets') };
      J.dialogue.choisirProjet(f.id); return { texte: 'Je ne vois plus que ' + f.nom + ' : ses notes, ses tâches et ses conversations.', reglage: true };
    }
    // Modèle
    var reste = n.replace(new RegExp('^' + VERBES), '').replace(/^(?:en |sur |avec |a |au |le |la |l'|un |une |du |modele |mode |ia )+/, '').trim(), verbe = reste !== n;
    if (/^(auto|automatique)$/.test(reste)) return changerModele('auto');
    if (/^(local|locale|hors ligne|modele local|ia locale)$/.test(reste) && (verbe || reste !== 'hors ligne')) return changerModele(modele(r.modele).local ? r.modele : 'local:puissant');
    if (/^(cloud|nuage|ligne)$/.test(reste) && verbe) return { texte: 'Quel modèle cloud ?', exemples: ['passe sur Claude Sonnet', 'passe sur Gemini', 'passe en auto'] };
    var loc = LOCAUX.find(function (x) { return api.normal(x.nom) === reste || 'local ' + x.id === reste || 'local ' + api.normal(x.role) === reste; }); if (loc) return changerModele('local:' + loc.id);
    var mots = reste.split(' '), fam = CLOUD.find(function (c) { return mots[0] === c.id || (c.id === 'chatgpt' && /^(gpt|chat)$/.test(mots[0])); });
    if (fam && mots.length <= 2) { var nv = mots[1] ? fam.niveaux.find(function (x) { return x[0] === mots[1]; }) : null; if (mots[1] && !nv) return { texte: fam.nom + ' existe en : ' + fam.niveaux.map(function (x) { return x[1]; }).join(', ') + '.', exemples: fam.niveaux.slice(0, 3).map(function (x) { return 'passe sur ' + fam.nom + ' ' + x[1]; }) }; return changerModele(fam.id + ':' + (nv ? nv[0] : fam.normal)); }
    var seul = CLOUD[0].niveaux.find(function (x) { return x[0] === reste; }); if (seul) return changerModele('claude:' + seul[0]);
    return null;
  }

  J.ia = { CLOUD: CLOUD, LOCAUX: LOCAUX, EFFORTS: EFFORTS, reglages: reglages, modele: modele, effort: effort, sensible: sensible, auto: auto, estQuestion: estQuestion, simuler: simuler, commande: commande, changerModele: changerModele, changerEffort: changerEffort, notesDe: notesDe };
})();
