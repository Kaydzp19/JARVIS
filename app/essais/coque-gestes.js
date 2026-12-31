/* Essai des pages Modèles, Connexions, Atelier et Suivis, dans Chromium, contre le faux moteur (jamais installé).
     node app/essais/coque-gestes.js          900×600 puis 1440×900
     TAILLE=900 SEUL=routines PHOTOS=dossier node …       une taille, un essai, des photos
   Chaque bouton est cliqué comme Kayd le ferait, et ce qu'il change est relu dans la page. */
const { chromium } = require('playwright'), path = require('path');
const F = require('./faux-moteur.js');
const { PHOTOS, SEUL, TAILLE } = process.env;
const LONG = 'Un texte vraiment très long pour voir comment la page se tient quand on écrit sans compter '.repeat(2).trim();
const dans = (j) => { const d = new Date(Date.now() + j * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const AGENT = (nom, plus) => Object.assign({ nom, service: 'Mes agents', role: 'Un travail de contrôle pour l’essai.', consignes: '', outils: ['notes'], notes: [], moteur: 'ia', reglage: 'demander', modele: '', modele_web: '', pause: false, embauche: true, projet: '', declencheur: { genre: 'aucun', heure: '', jours: [], dossier: '', texte: '' }, limites: { par_jour: 10, minutes: 5 } }, plus);
let bons = 0; const rates = [];
const vrai = (x, quoi) => { if (x) bons++; else { const e = new Error(quoi); e.essai = true; throw e; } };

/* Ce que fait Kayd, et ce qu'il voit */
function outils(p) {
  const page = p.locator('#page');
  const t = {
    p, page,
    aller: async (ou) => { await p.evaluate((x) => JARVIS.naviguer('#a-' + x), ou); await page.locator('.coque').first().waitFor({ timeout: 3000 }); await p.waitForTimeout(80); },
    page_: async (ou, texte) => { await p.evaluate((x) => JARVIS.naviguer('#a-' + x), ou); await t.voit(texte); await p.waitForTimeout(80); },
    clic: async (s) => { await page.locator(s).first().click({ timeout: 2500 }); await p.waitForTimeout(40); },
    bouton: async (nom, ou) => { await (ou ? page.locator(ou) : page).getByRole('button', { name: nom, exact: true }).first().click({ timeout: 2500 }); await p.waitForTimeout(40); },
    ligne: (cle) => page.locator('[data-ligne="' + cle + '"]').first(),
    dansLigne: async (cle, nom) => { await t.ligne(cle).getByRole('button', { name: nom }).first().click({ timeout: 2500 }); await p.waitForTimeout(40); },
    bascule: async (cle) => { await t.ligne(cle).getByRole('switch').first().click({ timeout: 2500 }); await p.waitForTimeout(80); },
    ecrire: async (s, v) => { await page.locator(s).first().fill(String(v), { timeout: 2500 }); },
    choisir: async (s, v) => { await page.locator(s).first().selectOption(v, { timeout: 2500 }); await p.waitForTimeout(40); },
    voit: async (texte, quoi) => { try { await page.getByText(texte).first().waitFor({ timeout: 2500 }); bons++; } catch (e) { vrai(false, (quoi || 'on devrait lire') + ' : ' + texte + '\n        page : ' + (await page.innerText()).slice(0, 500).replace(/\n+/g, ' | ')); } },
    absent: async (s, quoi) => { try { await page.locator(s).first().waitFor({ state: 'detached', timeout: 2500 }); bons++; } catch (e) { vrai(false, quoi || s + ' devrait avoir disparu'); } },
    la: async (s, quoi) => { try { await page.locator(s).first().waitFor({ timeout: 2500 }); bons++; } catch (e) { vrai(false, quoi || s + ' manque'); } },
    ordres: (nom) => p.evaluate((n) => window.__ordres.filter((o) => o.commande === n), nom),
    dernier: async (nom, test, quoi) => { for (let i = 0; i < 20; i++) { const l = await t.ordres(nom), o = l[l.length - 1]; if (o && test(o)) { bons++; return o; } await p.waitForTimeout(50); } const l = await t.ordres(nom); vrai(false, quoi + ' ; reçu : ' + JSON.stringify(l[l.length - 1] || null).slice(0, 400)); },
    photo: async (nom) => { if (PHOTOS) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(PHOTOS, nom + '.png') }); } },
    /* Rien de plus petit que 16 px, rien qui dépasse, aucun bouton sans nom */
    tenue: async (nom) => {
      const r = await p.evaluate(() => {
        const z = document.querySelector('#page'), bord = z.getBoundingClientRect(), l = [], w = document.createTreeWalker(z, 4);
        while (w.nextNode()) { const e = w.currentNode.parentElement; if (w.currentNode.textContent.trim() && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 16) l.push('trop petit : ' + w.currentNode.textContent.trim().slice(0, 30)); }
        for (const e of z.querySelectorAll('*')) { const b = e.getClientRects().length && e.getBoundingClientRect(); if (b && b.width > 1 && (b.right > bord.right + 1 || b.left < bord.left - 1)) { l.push('dépasse : ' + e.tagName + '.' + e.className); break; } }
        for (const e of z.querySelectorAll('button')) if (!(e.textContent.trim() || e.getAttribute('aria-label'))) l.push('bouton sans nom');
        for (const e of z.querySelectorAll('input:not([hidden]),select,textarea')) if (!(e.labels && e.labels.length || e.getAttribute('aria-label'))) l.push('champ sans nom : ' + e.id);
        if (/\p{Extended_Pictographic}/u.test(z.innerText.replace(/⚠(?!\uFE0F)/g, ''))) l.push('emoji');
        if (/undefined|null|NaN|\[object/.test(z.innerText)) l.push('valeur vide affichée : ' + z.innerText.match(/.{0,20}(undefined|null|NaN|\[object).{0,20}/)[0]);
        return [...new Set(l)];
      });
      vrai(!r.length, nom + ' : ' + r.slice(0, 4).join(' ; ')); await t.photo(nom);
    }
  };
  return t;
}

/* Le vrai moteur donne un numéro à chaque règle et à chaque question : le faux aussi */
const numeros = () => { const T = window.__TAURI__.core, avant = T.invoke; let n = 500; T.invoke = (c, a) => { if (c === 'modeles_ordre') (a.ordre.regles || a.ordre.questions || []).forEach((x) => { if (!x.id) x.id = ++n; }); return avant(c, a); }; };

const E = [];
const essai = (nom, scene, fn) => E.push({ nom, scene, fn });

/* ---------------- Modèles ---------------- */
essai('modeles-vide', { ollama: { installe: false }, repond: { connecteur_installer: { etat: 'fait', message: 'Installé.' } } }, async (t) => {
  await t.aller('modeles/mes'); await t.voit('Aucun modèle'); await t.tenue('modeles-vide');
  for (const v of ['ollama', 'serveur', 'compte']) await t.la('#mod-voie-' + v);
  vrai(!/llama3|mistral|qwen|gemma|phi-?\d/i.test(await t.page.innerText()), 'aucun modèle ne doit être nommé');
  await t.clic('#mod-ollama'); await t.absent('.coque-panne', 'installer Ollama ne doit pas rater');
  await t.dansLigne('nuage claude', 'Connecter Claude'); await t.la('[data-coque="coque-connexions"]'); await t.la('#connexion-guide');
  await t.aller('equipe/agents'); await t.voit('Aucun modèle'); await t.tenue('equipe-vide'); await t.clic('#eq-chef'); await t.clic('#eq-plus'); await t.voit('toujours sur ton PC'); await t.tenue('regles-vide'); await t.aller('modeles/examen'); await t.tenue('examen-vide');
});
essai('modeles-ajouter', { ollama: { installe: true, repond: true, version: '0.40', presents: [{ nom: 'deja:1b', octets: 1e9, vision: false, ajoute: false }] }, carte: { nom: 'Carte d’essai', memoire_mo: 12288 } }, async (t) => {
  await t.aller('modeles/mes'); await t.dansLigne('present deja:1b', 'Ajouter'); await t.voit('deja:1b'); await t.la('#mod-miens');
  await t.ecrire('#mod-nom', 'nouveau:4b'); await t.clic('#mod-telecharger'); await t.la('[data-ligne="modele ollama:nouveau:4b"], #mod-miens :text("nouveau:4b")'); await t.tenue('modeles-ajoutes');
  await t.ecrire('#srv-nom', 'Mon serveur'); await t.ecrire('#srv-adresse', 'http://127.0.0.1:1234'); await t.clic('#srv-ajouter'); await t.voit('Mon serveur');
  const o = await t.dernier('modeles', (x) => x.ordre.type === 'serveur_ajouter', 'le serveur doit partir au moteur'); vrai(o.ordre.adresse === 'http://127.0.0.1:1234', 'son adresse part telle quelle');
  await t.bouton('Retirer', '#mod-voie-serveur'); await t.bouton('Oui, retirer', '#mod-voie-serveur'); await t.dernier('modeles', (x) => x.ordre.type === 'serveur_retirer', 'retirer un serveur');
});
essai('modeles-gerer', { miens: [F.MODELE(), F.NUAGE(), F.MODELE({ cle: 'ollama:' + 'long/'.repeat(12) + 'x:70b', nom: 'long/'.repeat(12) + 'x:70b', tient: 'non', octets: 4.2e10 })], ollama: { installe: true, repond: true, version: '0.40', presents: [] }, roles: { conversation: '' }, carte: { nom: 'Carte d’essai', memoire_mo: 12288 } }, async (t) => {
  await t.aller('modeles/mes'); await t.voit('Tient sur ma carte'); await t.la('#mod-proposition'); await t.tenue('modeles-pleins');
  await t.bouton('essai:4b', '#mod-proposition'); await t.dernier('modeles', (x) => x.ordre.role === 'conversation' && x.ordre.cle === 'ollama:essai:4b', 'choisir qui répond'); await t.absent('#mod-proposition');
  const l = t.page.locator('#mod-miens li').first();
  await l.getByRole('button', { name: /^Tester/ }).click(); await t.voit(/38/, 'la vitesse mesurée');
  await l.getByRole('button', { name: /^Réglages/ }).click(); await t.choisir('#mod-contexte', { index: 1 }); await t.choisir('#mod-reflexion', 'faible'); await t.page.locator('#mod-temperature').fill('0.2'); await t.tenue('modele-reglages'); await t.clic('#mod-garder');
  await t.dernier('modeles', (x) => x.ordre.type === 'regler' && x.ordre.reglages.reflexion === 'faible' && x.ordre.reglages.temperature === 0.2, 'les réglages partent'); await t.absent('#mod-contexte');
  await t.page.locator('#mod-miens li').first().getByRole('button', { name: /^Diagnostic vitesse/ }).click(); await t.la('#mod-bilan'); await t.voit('Ce modèle est trop lent.'); await t.voit(/déborde sur le processeur/); await t.tenue('diagnostic-lent');
  await t.clic('#mod-corriger'); await t.voit('Tout va bien : ce modèle répond vite.'); await t.dernier('modeles', (x) => x.ordre.type === 'regler' && x.ordre.reglages.contexte === 0 && x.ordre.reglages.reflexion === 'non', 'la correction part'); await t.tenue('diagnostic-bon');
  await t.page.locator('#mod-miens li').first().getByRole('button', { name: /^Retirer/ }).click(); await t.page.locator('.coque-case', { hasText: 'Effacer aussi son fichier' }).click(); await t.tenue('modele-retirer');
  await t.clic('#mod-retirer'); vrai(!(await t.ordres('modeles')).some((x) => x.ordre.type === 'retirer'), 'un seul clic ne retire rien'); await t.clic('#mod-retirer');
  await t.dernier('modeles', (x) => x.ordre.type === 'retirer' && x.ordre.effacer === true, 'retirer et effacer du disque'); await t.p.waitForTimeout(100); vrai(!(await t.page.locator('#mod-miens').innerText()).includes('essai:4b'), 'il quitte la liste');
});
essai('roles', { miens: [F.MODELE(), F.NUAGE(), F.MODELE({ cle: 'ollama:embed:1b', nom: 'embed:1b' })], agents: [AGENT('Contrôleur')] }, async (t) => {
  await t.aller('equipe/agents'); await t.voit('Orchestrateur'); await t.tenue('equipe'); vrai(/embed:1b/.test(await t.page.locator('#role-recherche option').first().innerText()), 'la recherche est remplie toute seule');
  const nuit = await t.page.locator('#role-nuit option').allInnerTexts(); vrai(!nuit.some((x) => /Claude/.test(x)), 'la nuit reste sur le PC');
  const relire = await t.page.locator('#role-relecture option').allInnerTexts(); vrai(!relire.some((x) => /Claude/.test(x)), 'la relecture reste sur le PC');
  await t.choisir('#role-nuit', 'ollama:essai:4b'); await t.dernier('modeles', (x) => x.ordre.role === 'nuit' && x.ordre.cle === 'ollama:essai:4b', 'le modèle de la nuit'); await t.choisir('#role-relecture', 'non'); await t.dernier('modeles', (x) => x.ordre.role === 'relecture' && x.ordre.cle === 'non', 'se passer de la relecture');
  await t.clic('#quoi-fond'); await t.la('#eq-fond .coque-note', 'le « ? » explique');
  await t.clic('[data-agent="Contrôleur"]'); await t.choisir('#agent-modele', 'ollama:essai:4b'); await t.clic('[data-profil="approfondi"]'); await t.clic('#agent-renfort'); await t.clic('#agent-garder');
  await t.dernier('entreprise_geste', (x) => x.geste.type === 'enregistrer' && x.geste.agent.modele === 'ollama:essai:4b' && x.geste.agent.profil === 'approfondi' && x.geste.agent.renfort === true, 'le modèle, le profil et le renfort d’un agent');
});
essai('orchestrateur', { miens: [F.MODELE(), F.NUAGE()], roles: { conversation: 'ollama:essai:4b' }, entreprise: { agents: [AGENT('Contrôleur')], actifs: {}, taches: [], embauches: [{ id: 7, nom: 'Contrôleur', service: 'Divers', role: 'Contrôle et compare.', consignes: 'Cite la source.', raison: 'Tu compares souvent.', change: true, avant: { role: 'Contrôle.', consignes: '' } }], aiguillages: [{ phrase: 'compare deux vélos', agent: 'Contrôleur' }], services: {}, mesures: {}, revenir: ['Contrôleur'], outils: ['notes', 'web'] } }, async (t) => {
  await t.aller('equipe/agents'); await t.la('[data-carte="7"]'); await t.voit('Avant'); await t.voit('Contrôle et compare.'); await t.tenue('carte-avant-apres'); await t.bouton('Accepter le changement'); await t.dernier('entreprise_geste', (x) => x.geste.quoi === 'embauche' && x.geste.oui === true, 'l’accord part'); await t.absent('[data-carte="7"]');
  await t.clic('#eq-chef'); await t.tenue('orchestrateur'); vrai(await t.page.locator('#orch-garder').isDisabled(), 'rien à garder au départ');
  await t.choisir('#orch-modele', 'auto'); await t.clic('#orch-renfort'); await t.ecrire('#orch-consignes', 'Tutoie-moi.'); await t.clic('[data-profil="rapide"]'); await t.clic('#orch-garder');
  await t.dernier('entreprise_geste', (x) => x.geste.type === 'orchestre' && x.geste.reglages.renfort === false && x.geste.reglages.consignes === 'Tutoie-moi.', 'ses réglages partent'); await t.dernier('modeles', (x) => x.ordre.role === 'conversation' && x.ordre.cle === 'auto', 'son modèle part'); vrai(await t.p.evaluate(() => JARVIS.ia.reglages().effort) === 'rapide', 'son profil est gardé');
  await t.voit(/compare deux vélos/); await t.bouton('Oublier'); await t.dernier('entreprise_geste', (x) => x.geste.type === 'aiguillage_oublier', 'oublier une correction');
  await t.clic('#orch-origine'); await t.clic('#orch-origine'); await t.dernier('entreprise_geste', (x) => x.geste.type === 'orchestre' && x.geste.reglages.renfort === true && x.geste.reglages.consignes === '', 'réglage d’origine');
  await t.clic('#agent-retour'); await t.clic('[data-agent="Contrôleur"]'); await t.clic('#agent-avant'); await t.dernier('entreprise_geste', (x) => x.geste.type === 'revenir', 'la fiche d’avant'); await t.clic('#agent-origine'); await t.clic('#agent-origine'); await t.dernier('entreprise_geste', (x) => x.geste.type === 'origine', 'réglage d’origine d’un agent');
});
/* Dans la conversation : l'Orchestrateur confie, se sert de JARVIS, propose */
const T3 = { id: 31, agent: 'Contrôleur', quoi: 'Comparer deux vélos.', pourquoi: '', ou: '', comment: '', fin: '', apres: '', par: 'Orchestrateur', ordre: 'compare deux vélos', attend: null, etat: 'demandee', resultat: '', prive: false, modele: '', ms: 0, gestes: [], cree: '', fini: null };
const dire = async (t, x) => { await t.p.evaluate((y) => { JARVIS.parler(); JARVIS.envoyer(y); }, x); await t.p.waitForTimeout(500); };
essai('confier', { miens: [F.MODELE()], reponse: 'C’est lancé en arrière-plan.', orchestre_dit: [{ type: 'taches', ids: [31] }], entreprise: { agents: [AGENT('Contrôleur'), AGENT('Chercheur')], actifs: {}, taches: [T3], embauches: [], services: {}, mesures: {}, revenir: [], outils: [] } }, async (t) => {
  const f = t.p.locator('#fil'); await dire(t, 'compare deux vélos'); await f.locator('[data-tache="31"]').waitFor({ timeout: 3000 }); await t.photo('conversation-confie');
  await f.getByRole('button', { name: 'Lancer', exact: true }).click(); await t.dernier('entreprise_geste', (x) => x.geste.quoi === 'lancer', 'lancer'); await f.getByText('En cours, en arrière-plan.').waitFor({ timeout: 3000 });
  await f.getByRole('button', { name: 'Pas pour lui' }).click(); await f.getByRole('button', { name: 'Chercheur', exact: true }).click(); await t.dernier('entreprise_geste', (x) => x.geste.quoi === 'aiguiller' && x.geste.agent === 'Chercheur', 'changer de mains'); await f.locator('.tache-confiee b', { hasText: 'Chercheur' }).waitFor({ timeout: 3000 }); bons++;
  await t.p.evaluate(() => { window.__o.entreprise.taches.forEach((x) => { x.etat = 'faite'; x.resultat = 'Le premier est plus léger.'; }); window.__annoncer('entreprise', null); }); await f.getByText('Le premier est plus léger.').first().waitFor({ timeout: 3000 }); bons++;
  vrai(await f.getByText('Le premier est plus léger.').count() === 1, 'le résultat une seule fois');
  // Finie pendant que JARVIS était fermé : personne ne l'a dite, elle se lit dans sa fiche
  await t.p.evaluate(() => { const d = JARVIS.api.d; d.conversation = d.conversation.filter((m) => !/plus léger/.test(m.texte)); d.conversation.forEach((m) => { delete m.dite; }); JARVIS.rafraichir(); }); await f.locator('.tache-confiee').getByText('Le premier est plus léger.').waitFor({ timeout: 3000 }); bons++;
  await t.p.evaluate(() => { window.__o.orchestre_dit = []; window.__o.reponse = 'Le bleu.'; }); await dire(t, 'pourquoi le ciel est bleu ?'); await f.getByRole('button', { name: 'Confier à…' }).click(); await f.getByRole('button', { name: 'Chercheur', exact: true }).click(); await t.dernier('entreprise_geste', (x) => x.geste.quoi === 'confier' && x.geste.phrase === 'pourquoi le ciel est bleu ?', 'confier après coup');
});
essai('obeir', { miens: [F.MODELE()], orchestre_dit: [{ type: 'commande', phrase: 'ajoute une tâche appeler à 18h' }] }, async (t) => {
  await dire(t, 'pourrais-tu penser à me noter un appel pour ce soir ?'); await t.p.waitForTimeout(400); vrai(await t.p.evaluate(() => JARVIS.api.d.taches.some((x) => /appeler/i.test(x.titre))), 'la commande est faite'); await t.photo('conversation-commande');
  await t.p.evaluate(() => { window.__o.orchestre_dit = [{ type: 'commande', phrase: 'zorglub trente' }]; }); await dire(t, 'pourrais-tu encore faire ça ?'); await t.p.locator('#fil').getByText(/Je n’ai pas su faire/).waitFor({ timeout: 3000 }); bons++; vrai((await t.p.evaluate(() => window.__demandes.length)) === 2, 'une commande ratée ne relance pas l’IA');
});
essai('regles', { miens: [F.MODELE(), F.NUAGE()] }, async (t) => {
  await t.aller('equipe/agents'); await t.clic('#eq-chef'); await t.clic('#eq-plus'); await t.clic('#regle-neuve'); await t.choisir('#regle-genre', 'code'); await t.ecrire('#regle-mots', 'python, script'); await t.choisir('#regle-alors', 'claude:sonnet');
  vrai(/python/.test(await t.page.locator('#regle-phrase').innerText()), 'la règle se lit comme une phrase'); await t.tenue('regle-form'); await t.clic('#regle-garder');
  await t.dernier('modeles', (x) => x.ordre.type === 'regles' && x.ordre.regles.length === 1 && x.ordre.regles[0].si.mots.length === 2 && x.ordre.regles[0].alors === 'claude:sonnet', 'la règle part'); await t.voit(/1\. Si/);
  await t.clic('#regle-neuve'); await t.choisir('#regle-prive', 'oui'); vrai(!(await t.page.locator('#regle-alors option').allInnerTexts()).some((x) => /Claude/.test(x)), 'une règle « privé » ne propose que le PC');
  await t.choisir('#regle-alors', 'ollama:essai:4b'); await t.clic('#regle-garder'); await t.voit(/2\. Si/); await t.tenue('regles');
  await t.bouton('Monter la règle 2'); await t.dernier('modeles', (x) => x.ordre.regles && x.ordre.regles[0].si.sensible === true, 'l’ordre change'); await t.bouton('Descendre la règle 1');
  await t.page.getByRole('switch', { name: 'Règle 1' }).click(); await t.dernier('modeles', (x) => x.ordre.regles && x.ordre.regles.some((r) => !r.active), 'couper une règle');
  await t.page.getByRole('button', { name: 'Modifier' }).first().click(); await t.clic('#regle-supprimer'); await t.clic('#regle-supprimer'); await t.dernier('modeles', (x) => x.ordre.regles && x.ordre.regles.length === 1, 'supprimer une règle');
});
essai('examen', { miens: [F.MODELE(), F.NUAGE()] }, async (t) => {
  await t.aller('modeles/examen'); vrai(await t.page.locator('#examen-lancer').isDisabled(), 'sans question, pas d’examen');
  await t.clic('#question-neuve'); await t.ecrire('#question-texte', 'Combien font six fois sept ?'); await t.clic('#question-garder'); await t.la('.coque-panne', 'sans réponse attendue, on le dit'); await t.bouton('Compris');
  await t.ecrire('#question-attendu', '42'); await t.clic('#question-garder'); await t.voit('Combien font six fois sept ?');
  await t.clic('#question-neuve'); await t.ecrire('#question-texte', LONG); await t.choisir('#question-sorte', 'relire'); await t.absent('#question-attendu'); await t.clic('#question-garder'); await t.voit('Je relis moi-même');
  await t.clic('#examen-lancer'); await t.la('#examen-table'); await t.voit('2 sur 2'); await t.tenue('examen');
  await t.page.locator('#examen-table').getByRole('button').first().click(); await t.la('#examen-reponses');
  await t.page.getByRole('button', { name: 'Modifier' }).first().click(); await t.bouton('Annuler', '#question-form');
  await t.page.locator('[data-ligne^="question"]').first().getByRole('button', { name: 'Retirer' }).click(); await t.bouton('Oui, retirer'); await t.dernier('modeles', (x) => x.ordre.type === 'examen_questions' && x.ordre.questions.length === 1, 'retirer une question');
});

/* ---------------- Connexions ---------------- */
const VILLE = { nom: 'Ville d’essai', pays: 'Pays', lat: 1, lon: 1 };
essai('connexions', { repond: { ouvrir_site: null, monde_villes: [VILLE], x_connexion: { etat: 'fait', message: 'Connecté.' }, coffre_choisir: 'C:\\Essai', vie_dossier: 'C:\\Essai\\Sante' } }, async (t) => {
  await t.aller('connexions/services'); await t.voit('Rien n’est connecté'); vrai(await t.page.locator('[data-service]').count() === 17, 'les 17 services sont là');
  for (const id of await t.page.locator('[data-service]').evaluateAll((l) => l.map((e) => e.dataset.service))) { await t.clic('[data-service="' + id + '"]'); vrai(await t.page.locator('#connexion-guide li').count() > 0, id + ' : son guide'); await t.tenue('connexion-' + id); }
  await t.clic('[data-service="mails"]'); await t.ecrire('#cx-adresse', 'essai@exemple.fr'); await t.page.locator('#connexion-form input[type="password"]').fill('secret-jetable'); await t.clic('#connexion-envoyer');
  await t.dernier('connexion_regler', (x) => x.id === 'mails' && x.champs.length === 2, 'les champs partent'); await t.la('#connexion-tester'); vrai(!(await t.page.evaluate((e) => e.innerHTML + [...e.querySelectorAll('input')].map((i) => i.value).join())).includes('secret-jetable'), 'le mot de passe ne reste nulle part');
  await t.clic('#connexion-tester'); await t.voit('Tout répond.'); await t.tenue('connexion-reliee');
  await t.clic('#connexion-quitter'); vrai(!(await t.ordres('connexion_quitter')).length, 'un clic ne déconnecte pas'); await t.clic('#connexion-quitter'); await t.dernier('connexion_quitter', (x) => x.id === 'mails', 'déconnecter'); await t.absent('#connexion-tester');
  for (const id of ['claude', 'chatgpt', 'grok']) { await t.clic('[data-service="' + id + '"]'); await t.clic('#cx-actif'); await t.dernier('connexion_regler', (x) => x.id === id && x.champs.includes('actif'), id + ' s’allume'); }
  await t.clic('[data-service="meteo"]'); await t.clic('#cx-brique'); await t.dernier('brique_regler', (x) => x.id === 'meteo' && x.active, 'la brique météo s’allume d’ici'); await t.ecrire('#cx-ville', 'Ville'); await t.clic('#cx-chercher'); await t.voit('Ville d’essai'); await t.bouton('Choisir Ville d’essai, Pays'); await t.absent('.coque-panne', 'choisir une ville');
  await t.clic('[data-service="obsidian"]'); await t.clic('#cx-coffre'); await t.absent('.coque-panne'); await t.clic('[data-service="x"]'); await t.clic('#cx-brique'); await t.clic('#cx-x'); await t.absent('.coque-panne');
  await t.clic('[data-service="sante"]'); await t.clic('#cx-sante'); await t.absent('.coque-panne'); await t.clic('[data-service="ollama"]'); await t.bouton(/Modèles/, '#connexion-guide'); await t.la('[data-coque="coque-modeles"]');
});
essai('connexions-web', { web: { gemini: true, sinon: 'claude', branche: true, claude: true, reprise: new Date(Date.now() + 36e5).toISOString(), pourquoi: 'Ta part gratuite de Gemini est finie pour l’instant.', faites: 4 } }, async (t) => {
  await t.aller('connexions/services'); await t.clic('[data-service="gemini"]'); await t.absent('#connexion-web', 'sans clé, pas de recherche'); await t.ecrire('#cx-cle', 'jetable'); await t.clic('#connexion-envoyer');
  await t.la('#connexion-web'); await t.voit('Ta part gratuite de Gemini est finie'); await t.voit('Ses conditions demandent d’avoir 18 ans');
  await t.clic('#web-essayer'); await t.dernier('connexion_tester', (x) => x.id === 'web', 'un vrai essai'); await t.voit('Tout répond.'); await t.photo('connexions-web'); await t.tenue('connexions-web');
  await t.page.locator('#web-sinon').selectOption('attendre'); await t.dernier('connexion_regler', (x) => x.id === 'gemini' && x.champs.includes('sinon'), 'attendre'); await t.clic('#web-couper'); await t.dernier('connexion_regler', (x) => x.id === 'gemini' && x.champs.includes('web'), 'couper');
});
essai('connexions-claude-coupe', { coupe: true }, async (t) => {
  await t.aller('connexions/services'); await t.clic('[data-service="claude"]'); await t.la('#cx-claude-coupe', 'la coupure est dite'); await t.tenue('claude-coupe');
  await t.clic('#cx-rouvrir'); vrai((await t.ordres('claude_rouvrir')).length === 1, 'réactiver part une fois'); await t.absent('#cx-claude-coupe', 'réactivé');
});
essai('connexions-pronote', { repond: { revisions_pronote: null } }, async (t) => {
  await t.aller('connexions/services'); await t.clic('[data-service="pronote"]'); await t.ecrire('#cx-pin', '1234'); await t.clic('#connexion-envoyer'); await t.la('.coque-panne', 'sans image, on le dit'); await t.bouton('Compris');
  await t.page.locator('#cx-image').setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) }); await t.voit('Image reçue.'); vrai(await t.page.locator('#cx-pin').inputValue() === '1234', 'le code écrit reste'); await t.clic('#connexion-envoyer'); await t.absent('.coque-panne'); await t.voit('Colle ici ta capture');
});

essai('connexions-pc', { repond: { relier_claude: null }, partages: ['Sport'] }, async (t) => {
  await t.aller('connexions/services'); await t.clic('[data-service="micro"]'); await t.clic('#cx-ecoute'); await t.absent('.coque-panne', 'télécharger l’écoute'); vrai(await t.page.locator('#cx-micro').isDisabled(), 'sans l’écoute, pas de micro');
  await t.clic('[data-service="claude_desktop"]'); await t.bouton('Brancher Claude Desktop'); await t.absent('.coque-panne', 'brancher Claude Desktop'); await t.page.locator('.coque-case', { hasText: 'Sport' }).click(); await t.p.waitForTimeout(150); vrai((await t.p.evaluate(() => window.__TAURI__.core.invoke('liens_claude'))).partages.length === 0, 'un dossier décoché n’est plus partagé');
});

essai('connexions-micro', { voix: { reglages: { ecoute: false, langue: 'auto' }, paquets: [{ id: 'ecoute', nom: 'Écouter', licence: 'MIT', octets: 2.5e8, installe: true }], entend: false, parle: false, micro: true, haut_parleur: true } }, async (t) => {
  await t.aller('connexions/services'); await t.clic('[data-service="micro"]'); await t.clic('#cx-micro'); await t.p.waitForTimeout(150); vrai(await t.page.locator('#cx-micro').getAttribute('aria-checked') === 'true', 'le micro s’allume'); await t.tenue('connexion-micro-allume');
});

/* ---------------- Atelier ---------------- */
essai('agents', { miens: [F.MODELE()], roles: { conversation: 'ollama:essai:4b' }, entreprise: { agents: [], actifs: {}, taches: [], embauches: [], services: {}, mesures: {}, revenir: [], outils: ['notes', 'chercher_fichier', 'deplacer'] } }, async (t) => {
  await t.aller('equipe/agents'); await t.voit('Aucun agent'); await t.tenue('agents-vide'); vrai(!(await t.ordres('entreprise_geste')).length, 'aucun agent tout fait');
  await t.clic('#agent-neuf'); await t.tenue('agent-neuf'); await t.clic('#agent-garder'); await t.la('.coque-panne', 'sans nom, on le dit'); await t.bouton('Compris');
  await t.ecrire('#agent-nom', 'Rangeur'); await t.ecrire('#agent-role', 'Range mes papiers dans les bons dossiers.'); await t.ecrire('#agent-consignes', LONG);
  await t.choisir('#agent-modele', 'ollama:essai:4b'); await t.page.locator('.coque-case', { hasText: 'Déplacer un fichier' }).click();
  await t.choisir('#agent-quand-genre', 'heure'); await t.ecrire('#agent-quand-heure', '07:30'); await t.bouton('lundi'); await t.bouton('mardi'); await t.voit('le lundi et le mardi');
  await t.choisir('#agent-droits', 'jamais'); await t.ecrire('#agent-parjour', '3'); await t.clic('#eq-plus'); await t.tenue('agent-tout'); await t.clic('#agent-garder');
  await t.dernier('entreprise_geste', (x) => { const a = x.geste.agent; return x.geste.type === 'enregistrer' && x.geste.nouveau === true && a.nom === 'Rangeur' && a.outils.includes('deplacer') && a.declencheur.heure === '07:30' && a.declencheur.jours.join() === '0,1' && a.reglage === 'jamais' && a.limites.par_jour === 3; }, 'l’agent complet part');
  await t.la('#agent-essai'); await t.ecrire('#agent-phrase', 'Bonjour'); await t.clic('#agent-essayer'); await t.voit('Voici une réponse écrite'); vrai((await t.page.locator('#agent-reponse').innerHTML()).includes('&lt;b&gt;'), 'la réponse reste du texte'); await t.voit(/sur ton PC/); await t.tenue('agent-essai');
  await t.clic('#eq-plus'); await t.ecrire('#agent-double', 'Rangeur bis'); await t.clic('#agent-dupliquer'); await t.dernier('entreprise_geste', (x) => x.geste.type === 'dupliquer' && x.geste.nouveau === 'Rangeur bis', 'dupliquer'); await t.p.waitForTimeout(100); vrai(await t.page.locator('#agent-nom').inputValue() === 'Rangeur bis', 'la copie s’ouvre'); await t.clic('#agent-pause'); await t.dernier('entreprise_geste', (x) => x.geste.type === 'couper' && x.geste.pause === true, 'couper');
  await t.clic('#agent-retour'); await t.la('[data-agent="Rangeur bis"]'); await t.tenue('agents'); await t.clic('[data-agent="Rangeur bis"]'); await t.clic('#agent-supprimer'); await t.clic('#agent-supprimer'); await t.absent('[data-agent="Rangeur bis"]'); await t.la('[data-agent="Rangeur"]');
});
const RAYON = { niveau: 'confirme', suite: 4, reussites: 14, erreurs: 0, histoire: [['2026-12-30T10:00:00+01:00', 'confirme', '10 réussites d’affilée']] };
essai('fiche-de-poste', { briques: ['appris'], miens: [F.MODELE()], entreprise: { ordre_services: ['Savoir', 'Vie', 'Technique', 'Business', 'Progression'], chefs: ['Chef Savoir'], paliers: { Chercheur: { chercher: RAYON } },
  agents: [AGENT('Chercheur', { service: 'Savoir', reglage: 'auto', fiche: { sorte: 'executant', qualite: 'Exactitude', recoit: '', rend: '', regles: ['Cite la source.'], doute: '', exemples: [], format: '', temperature: 0, essais: [{ demande: 'Deux et deux ?', attendu: 'quatre', reussi: false, reponse: 'Cinq.' }] } }), AGENT('Chef Savoir', { service: 'Savoir', moteur: 'interne', embauche: false }), AGENT('Évaluateur', { service: 'Progression', moteur: 'interne', embauche: false })],
  actifs: {}, taches: [{ id: 9, agent: 'Chercheur', quoi: 'Cherche un vélo', pourquoi: '', ou: '', comment: '', fin: '', apres: '', par: 'Kayd', ordre: '', attend: null, etat: 'a_valider', resultat: 'Le rouge.', prive: false, modele: 'essai:4b', ms: 900, gestes: [], cree: '2026-12-30T10:00:00+01:00', fini: null, enfants: [], note: null, correction: '' }],
  embauches: [{ id: 3, nom: 'Chercheur', service: 'Savoir', role: '', raison: 'Il a appris 3 choses de tes corrections.', consignes: '', change: true, fiche: { regles: ['Cite la source.', 'Donne toujours le prix.'] }, avant: { role: 'x', consignes: '', fiche: { regles: ['Cite la source.'] } } }], services: {}, mesures: {}, revenir: [], outils: ['notes'] } }, async (t) => {
  await t.aller('equipe/agents'); await t.la('[data-service="Savoir"] .chef-service'); await t.la('[data-service="Progression"]'); await t.voit('Niveau : Confirmé'); await t.voit('Donne toujours le prix.'); await t.tenue('equipe-services');
  await t.bouton('Accepter le changement'); await t.dernier('entreprise_geste', (x) => x.geste.quoi === 'embauche' && x.geste.id === 3 && x.geste.oui === true, 'l’évolution acceptée part');
  await t.clic('[data-agent="Chercheur"]'); await t.la('#agent-poste'); await t.voit('4 réussites d’affilée sur 10'); vrai(await t.page.locator('#poste-temperature').inputValue() === '0', 'la température se lit'); await t.clic('#essais-rejouer'); await t.voit('1 sur 2 réussis.');
  await t.choisir('#poste-sorte', 'conseiller'); await t.ecrire('#poste-qualite', 'Prudence'); await t.ecrire('#poste-regles', 'Cite la source.\nDonne deux avis.'); await t.clic('#poste-exemple'); await t.ecrire('#poste-ex0', 'Quel vélo ?'); await t.ecrire('#poste-ex0r', 'Le rouge, 300 €.'); await t.clic('#essai-ajouter'); await t.ecrire('#essai-d1', 'Trois et trois ?'); await t.ecrire('#essai-a1', 'six'); await t.tenue('fiche-de-poste');
  await t.clic('#agent-garder'); await t.dernier('entreprise_geste', (x) => { const f = (x.geste.agent || {}).fiche; return f && f.sorte === 'conseiller' && f.qualite === 'Prudence' && f.regles.length === 2 && f.exemples[0].reponse === 'Le rouge, 300 €.' && f.essais.length === 2; }, 'la fiche de poste part');
  // Corriger une tâche, depuis « Au travail »
  await t.page_('entreprise/direct', 'Donner un ordre'); await t.clic('[data-tache="9"]'); await t.clic('[data-corriger="tache9"]'); await t.page.locator('[data-corrige="tache9"] textarea').first().fill('Il manque le prix'); await t.page.locator('[data-corrige="tache9"] textarea').nth(1).fill('Le rouge, 300 €.'); await t.tenue('corriger-tache'); await t.page.locator('[data-corrige="tache9"] button[type=submit]').click();
  await t.dernier('entreprise_geste', (x) => x.geste.quoi === 'corriger' && x.geste.id === 9 && x.geste.correction === 'Il manque le prix' && x.geste.bonne === 'Le rouge, 300 €.', 'la correction part'); await t.voit('J’en tiens compte dès maintenant');
});

essai('appris', { briques: ['appris'], miens: [F.MODELE()], espaces: ['', 'Jeu'], paliers: { Chercheur: { chercher: RAYON } }, lecons: [{ id: 1, agent: 'Chercheur', regle: 'Donne toujours le prix.', sort: 'active', cas: [[4, '2026-12-30T10:00:00+01:00']], mesure: [0, 2, 2], raison: '', depuis: '2026-12-30T10:00:00+01:00' }],
  souvenirs: [{ id: 4, t: '', agent: 'Chercheur', genre: 'chercher', demande: 'Cherche un vélo', reponse: 'Rouge.', correction: 'Il manque le prix', bonne: 'Rouge, 300 €.', reserve: false, exercice: true, origine: 'local' }] }, async (t) => {
  await t.page_('nuit/appris', 'Carnet : Chercheur'); await t.voit('essai : 0 puis 2 sur 2'); await t.voit('Confirmé'); await t.tenue('appris');
  await t.page.locator('summary', { hasText: 'Tes corrections' }).click(); await t.voit('peut servir à l’entraînement'); await t.bouton('Effacer', '[data-souvenir="4"]'); await t.bouton('Oui, effacer'); await t.absent('[data-souvenir="4"]', 'le souvenir est effacé');
  await t.ecrire('#regle-agent', 'Chercheur'); await t.ecrire('#regle-texte', 'Deux sources au moins.'); await t.bouton('Ajouter'); await t.p.waitForTimeout(150); vrai((await t.p.evaluate(() => window.__regles))[0].regle === 'Deux sources au moins.', 'une règle écrite part');
  await t.bouton('Projet Jeu'); await t.voit('Carnet : Chercheur'); await t.absent('#choix-liberte', 'dans un projet, rien de commun ne se règle');
});

const MESURE = (bons, total) => ({ bons, total, ms: 900 }), VERSION = (n, etat, apres, raison) => ({ espace: '', agent: 'Chercheur', n, origine: 'essai:4b', modele: 'jarvis-chercheur-essai:v' + n, t: '2026-12-' + (20 + n) + 'T10:00:00+01:00', exemples: 210, avant: MESURE(20, 30), apres: MESURE(apres, 30), etat, raison, vite: true, souvenir_efface: false });
const PROGRESSION = (plus) => Object.assign({ espace: '', allume: true, entraineur: { modele: 'essai:4b' }, reglages: { actif: true, seuil: 200, examen: 30, web: 20 }, web: { faites: 3, plafond: 20, permis: true },
  agents: [{ nom: 'Chercheur', modele: 'essai:4b', sans_exercice: null, paliers: { chercher: RAYON }, pret: { exemples: 212, de_kayd: 41, exercices: 171, examen: 31 }, exercices: { garde: 171, doute: 1, ecarte: 22 }, lots: [], prochain: 'Prêt : dès que le PC est libre.', examen: { avant: MESURE(20, 30), apres: MESURE(27, 30) }, active: 2, versions: [VERSION(3, 'rejetee', 19, 'Moins bon à l’examen.'), VERSION(2, 'active', 27, 'Meilleur à l’examen : 27 sur 30 au lieu de 24.'), VERSION(1, 'gardee', 24, 'Meilleur à l’examen.')] },
    { nom: 'Rédacteur', modele: null, sans_exercice: null, paliers: null, pret: { exemples: 0, de_kayd: 0, exercices: 0, examen: 0 }, exercices: { garde: 0, doute: 0, ecarte: 0 }, lots: [], prochain: 'Il se sert d’une IA en ligne : elle ne s’entraîne pas.', examen: null, active: null, versions: [] }],
  doutes: [{ id: 5, agent: 'Chercheur', genre: 'chercher', demande: 'Quelle est la hauteur du phare ?', contexte: '', reponse: '41 mètres', etat: 'doute', raison: 'Une seule source le dit.' }], semaines: [{ lundi: '2026-12-21', lignes: ['Chercheur : 40 exercices vérifiés, 6 écartés, 1 à vérifier.'] }],
  atelier: { installe: true, libre: 210e9, carte: { nom: 'Carte d’essai', totale: 12e9, libre: 10.5e9 }, sans_carte: '', morceaux: [], poids: [{ modele: 'essai:4b', octets: 8e9, present: false, avertissement: '' }], essai: null, travail: null } }, plus);
essai('progression', { briques: ['appris', 'entraineur'], miens: [F.MODELE()], progression: PROGRESSION(), repond: { version_revenir: 'Chercheur se sert de nouveau de sa version 1.', entrainer_maintenant: null, atelier_poids: null, atelier_essai: null, atelier_effacer: 'Rien n’est effacé.' } }, async (t) => {
  await t.page_('nuit/progression', 'Chercheur'); await t.voit('90 %'); await t.voit('212 / 200'); await t.voit('Prêt : dès que le PC est libre.'); await t.voit('Une seule source le dit.'); await t.tenue('progression');
  await t.clic('[data-prog="voirChercheur"]'); await t.voit('Version 3 : rejetée'); await t.voit('4 réussites d’affilée sur 10'); await t.la('[data-eleve="Chercheur"] svg', 'la courbe'); await t.tenue('progression-agent');
  await t.clic('[data-prog="goChercheur"]'); await t.dernier('entrainer_maintenant', (x) => x.args ? x.args.agent === 'Chercheur' : x.agent === 'Chercheur', 'entraîner maintenant'); await t.voit('je m’arrête si tu en as besoin');
  await t.clic('[data-prog="retChercheur"]'); await t.clic('[data-prog="retChercheur"]'); await t.voit('de nouveau de sa version 1');
  await t.clic('[data-prog="mienne5"]'); await t.ecrire('[data-doute="5"] textarea', '43 mètres'); await t.bouton('Garder ma réponse'); await t.dernier('exercice_trancher', (x) => x.id === 5 && x.bon === true && x.bonne === '43 mètres', 'sa réponse part'); await t.absent('[data-doute="5"]');
  await t.ecrire('#prog-seuil', '300'); await t.page.locator('#prog-seuil').blur(); await t.dernier('progression_regler', (x) => x.reglages.seuil === 300, 'le seuil part'); await t.clic('#prog-actif'); await t.voit('Entraînement coupé');
  await t.clic('[data-prog="poidsessai:4b"]'); await t.clic('[data-prog="essai"]'); await t.clic('[data-prog="effacer"]'); await t.dernier('atelier_effacer', () => true, 'effacer l’atelier'); await t.voit('Rien n’est effacé.');
});
/* Pendant un travail de l'atelier, puis après : la page suit seule, et « Arrêter » est là. */
essai('progression-travail', { briques: ['appris', 'entraineur'], miens: [F.MODELE()], progression: (() => { const p = PROGRESSION(); p.atelier.travail = { nom: 'Entraînement : Chercheur', detail: 'Entraînement, encore 12 min environ', fait: 40, sur: 120 }; p.atelier.poids = [{ modele: 'essai:4b', octets: 8e9, present: true }, { modele: 'essai:9b', octets: 19e9, present: false, pourquoi: 'Il ne s’entraîne pas sur cette carte.' }]; return p; })(), repond: { entrainement_arreter: null } }, async (t) => {
  await t.page_('nuit/progression', 'Entraînement : Chercheur'); await t.voit('encore 12 min'); await t.voit('Il ne s’entraîne pas sur cette carte.'); await t.tenue('progression-travail');
  await t.clic('[data-prog="arreter"]'); await t.dernier('entrainement_arreter', () => true, 'arrêter');
});
essai('progression-sans-carte', { briques: ['appris', 'entraineur'], miens: [F.MODELE()], progression: PROGRESSION({ atelier: { installe: false, libre: 5e9, voulue: 9e9, carte: null, sans_carte: 'Il faut une carte graphique NVIDIA : JARVIS n’en voit pas sur ce PC.', morceaux: [{ nom: 'Python et ses outils', octets: 6e9, present: false }], poids: [], essai: null, travail: null, dernier: { ok: false, texte: 'Interrompu.' }, attente: 'Chercheur : entraînement commencé, il reprendra quand le PC sera libre.' } }) }, async (t) => {
  await t.page_('nuit/progression', 'Il faut une carte graphique NVIDIA'); await t.voit('Il en faut 9 Go pour installer.'); await t.voit('il reprendra quand le PC sera libre'); await t.voit('Interrompu.');
  vrai(await t.page.locator('[data-prog="installer"]').isDisabled(), 'sans carte, rien à installer'); await t.tenue('progression-sans-carte');
});
essai('progression-vide', { briques: ['appris', 'entraineur'], progression: PROGRESSION({ entraineur: { pourquoi: 'Aucun modèle local choisi pour l’Entraîneur.' }, agents: [], doutes: [], semaines: [], atelier: { installe: false, libre: 50e9, voulue: 9e9, carte: { nom: 'Carte d’essai', totale: 12e9, libre: 10.5e9 }, sans_carte: null, morceaux: [{ nom: 'Python et ses outils', octets: 6e9, present: false }], poids: [], essai: null, travail: null } }), repond: { atelier_installer: null } }, async (t) => {
  await t.page_('nuit/progression', 'Rien à entraîner pour l’instant'); await t.voit('Aucun modèle local choisi'); await t.voit('Installer l’atelier (6 Go)'.replace('6 Go', '6 Go')); await t.tenue('progression-vide'); await t.clic('[data-prog="installer"]'); await t.dernier('atelier_installer', () => true, 'installer');
});

essai('projets', { repond: { note_enregistrer: 'Projets/Essai/Une note.md' } }, async (t) => {
  await t.aller('atelier/projets'); await t.voit('Aucun projet'); await t.ecrire('#projet-nom', 'Jardin'); await t.ecrire('#projet-but', 'Tenir mon potager.'); await t.clic('#projet-creer'); await t.la('#projet-supprimer'); await t.tenue('projet');
  await t.ecrire('#projet-note-titre', 'Une note'); await t.ecrire('#projet-note', 'Du texte.'); await t.clic('#projet-note-garder'); await t.absent('.coque-panne');
  await t.ecrire('#projet-but-v', 'Tenir mon potager toute l’année.'); await t.clic('#projet-but-garder'); await t.dernier('libres', (x) => x.ordre.quoi === 'but', 'le but part');
  await t.clic('#projet-poser'); await t.la('#projet-app'); await t.clic('#projet-app'); await t.p.waitForTimeout(150); vrai(/^#a-p-/.test(await t.p.evaluate(() => location.hash)), 'sa page s’ouvre');
  await t.aller('atelier/projets'); if (await t.page.locator('#projet-agent').count() === 0) await t.dansLigne('projet Jardin', 'Ouvrir Jardin'); await t.clic('#projet-agent'); await t.la('#agent-form'); await t.clic('#eq-plus'); vrai(await t.page.locator('#agent-projet').inputValue() === 'Jardin', 'l’agent naît dans le projet');
  await t.aller('atelier/projets'); if (await t.page.locator('#projet-supprimer').count() === 0) await t.dansLigne('projet Jardin', 'Ouvrir Jardin'); await t.clic('#projet-supprimer'); await t.clic('#projet-supprimer'); await t.dernier('libres', (x) => x.ordre.quoi === 'oublier', 'supprimer');
});
essai('widgets', { briques: ['suivis', 'developpeur'], suivis: [{ id: 1, genre: 'colis', titre: 'Colis d’essai', date: dans(2), lien: '', note: '', fait: false, cree: Date.now() }], repond: { developpeur: { carnet: { fabriques: [] }, apparence: {}, claude: true }, developpeur_geste: 'ok' } }, async (t) => {
  await t.aller('atelier/widgets'); await t.voit('Aucun widget à toi'); await t.tenue('widgets-vide'); await t.clic('#widget-neuf'); await t.clic('#widget-garder'); await t.la('.coque-panne'); await t.bouton('Compris');
  await t.ecrire('#widget-nom', 'Mes échéances'); await t.choisir('#bloc-source-0', 'suivis.prochain'); await t.p.waitForTimeout(300); vrai((await t.page.locator('#widget-apercu').innerText()).trim().length > 0, 'l’aperçu montre quelque chose'); await t.tenue('widget-editeur');
  for (const x of ['petit', 'grand', 'moyen']) await t.choisir('#widget-taille', x);
  await t.clic('#widget-bloc'); await t.choisir('#bloc-source-1', '='); await t.choisir('#bloc-type-1', 'jauge'); await t.ecrire('#bloc-unite-1', 'pages'); await t.ecrire('#bloc-max-1', '30'); await t.tenue('widget-saisie'); await t.clic('#bloc-retirer-1'); await t.absent('#bloc-source-1');
  await t.clic('#widget-garder'); await t.voit('Mes échéances'); await t.tenue('widgets'); await t.p.evaluate(() => JARVIS.naviguer('#')); await t.p.waitForTimeout(200); vrai((await t.p.locator('#grille').innerText()).includes('Mes échéances'), 'le widget est sur l’accueil');
  await t.aller('atelier/widgets'); await t.dansLigne('widget Mes échéances', 'Modifier Mes échéances'); await t.ecrire('#widget-nom', 'Échéances'); await t.clic('#widget-garder'); await t.la('[data-ligne="widget Échéances"]');
  await t.ecrire('#widget-demande', 'Un widget qui compte les jours avant une date.'); await t.clic('#widget-demander'); await t.clic('#widget-demander'); await t.p.waitForTimeout(150); vrai(await t.page.locator('#widget-demande').inputValue() === '', 'la demande est partie');
  await t.dansLigne('widget Échéances', 'Supprimer Échéances'); await t.bouton('Supprimer Échéances', '[data-ligne="widget Échéances"]'); await t.absent('[data-ligne="widget Échéances"]');
});
essai('widget-manuel', {}, async (t) => {
  await t.aller('atelier/widgets'); await t.voit('Plus tu allumes de briques'); await t.la('#widget-dev'); await t.clic('#widget-neuf'); await t.ecrire('#widget-nom', 'Pages lues'); await t.choisir('#bloc-source-0', '='); await t.choisir('#bloc-type-0', 'courbe'); await t.ecrire('#bloc-unite-0', 'pages'); await t.p.waitForTimeout(300); await t.tenue('widget-manuel'); await t.clic('#widget-garder'); await t.la('[data-ligne="widget Pages lues"]'); await t.dansLigne('widget Pages lues', 'Voir Pages lues'); await t.p.waitForTimeout(150); vrai(await t.page.locator('input').count() > 0, 'le widget ouvert a un champ pour écrire la valeur'); await t.photo('widget-ouvert');
});
essai('routines', { agents: [AGENT('Contrôleur')] }, async (t) => {
  await t.aller('atelier/routines'); await t.voit('Aucune routine'); await t.tenue('routines-vide'); await t.clic('#routine-neuve'); await t.ecrire('#routine-quand-heure', '08:15'); await t.bouton('dimanche'); await t.choisir('#geste-0', 'ouvrir_site'); await t.clic('#routine-garder'); await t.la('.coque-panne', 'un geste vide se dit'); vrai(await t.page.locator('.coque-panne').evaluate((e) => { const a = e.getBoundingClientRect(), z = document.querySelector('#page').getBoundingClientRect(); return a.top >= z.top - 2 && a.bottom <= z.bottom + 2; }), 'le raté se voit sans défiler'); await t.bouton('Compris');
  await t.ecrire('#geste-adresse-0', 'https://exemple.fr'); await t.clic('#routine-geste'); await t.choisir('#geste-1', 'agent'); await t.choisir('#geste-agent-1', 'Contrôleur'); await t.ecrire('#geste-texte-1', 'Fais le point.');
  const ph = await t.page.locator('#routine-phrase').innerText(); vrai(/08:15/.test(ph) && /exemple\.fr/.test(ph) && /Contrôleur/.test(ph), 'la routine se lit en une phrase : ' + ph); await t.tenue('routine-form'); await t.ecrire('#routine-nom', 'Mon matin'); await t.clic('#routine-garder');
  await t.dernier('automates', (x) => { const a = x.ordre.automate; return a && a.quand.jours[0] === 6 && a.faire[0].genre === 'action' && a.faire[0].action.action === 'ouvrir_site' && a.faire[1].genre === 'agent' && a.faire[1].agent === 'Contrôleur'; }, 'la routine part dans la forme du moteur');
  await t.voit('Mon matin'); const cle = await t.page.locator('[data-ligne^="routine"]').first().getAttribute('data-ligne'); await t.dansLigne(cle, 'Essayer'); await t.dernier('automates', (x) => x.ordre.type === 'lancer', 'essayer'); await t.dansLigne(cle, 'Journal'); await t.voit('Elle n’est jamais partie.'); await t.tenue('routines');
  await t.bascule(cle); await t.dernier('automates', (x) => x.ordre.type === 'activer' && x.ordre.active === false, 'couper');
  await t.dansLigne(cle, 'Modifier'); for (const [g, champs] of [['copier', ['source', 'destination']], ['creer_dossier', ['chemin']], ['note', ['titre', 'texte']], ['ouvrir_application', ['nom']], ['sauvegarder', []]]) { await t.choisir('#geste-0', g); for (const c of champs) await t.la('#geste-' + c + '-0'); }
  await t.clic('#geste-retirer-1'); await t.choisir('#routine-quand-genre', 'fichier'); await t.ecrire('#routine-quand-dossier', 'C:\\Essai'); await t.ecrire('#routine-extension', 'pdf'); await t.clic('#routine-garder'); await t.voit('.pdf'); await t.dansLigne(cle, 'Modifier'); await t.choisir('#routine-quand-genre', 'phrase'); await t.ecrire('#routine-quand-texte', 'bonne nuit'); await t.clic('#routine-garder'); await t.voit('bonne nuit');
  await t.dansLigne(cle, 'Modifier'); await t.clic('#routine-supprimer'); await t.clic('#routine-supprimer'); await t.voit('Aucune routine');
});
essai('routine-en-cours', { automates: [{ id: 1, nom: 'Longue', quand: { genre: 'phrase', texte: 'vas-y' }, faire: [{ genre: 'action', action: { action: 'deplacer', source: 'C:\\a', destination: 'C:\\b' } }], active: true, en_cours: true, journal: [{ t: new Date().toISOString(), ok: false, message: 'Le fichier n’est plus là.' }, { t: new Date(Date.now() - 1e6).toISOString(), ok: true, message: 'Fait.' }] }] }, async (t) => {
  await t.aller('atelier/routines'); await t.dansLigne('routine 1', 'Journal'); await t.voit('Le fichier n’est plus là.'); await t.tenue('routine-journal'); await t.dansLigne('routine 1', 'Arrêter'); await t.dernier('automates', (x) => x.ordre.type === 'arreter', 'arrêter');
});
essai('outils', { clients: [{ id: 'a', nom: 'Outil d’essai', genre: 'programme', commande: 'essai.exe', arguments: ['-y'], adresse: '', variables: ['CLE_ESSAI'], active: true, etat: 'pret', message: '', outils: [{ nom: 'lire', description: 'Lit une page.', droit: 'demander' }, { nom: 'ecrire', description: LONG, droit: 'demander' }] }] }, async (t) => {
  await t.aller('atelier/outils'); await t.dansLigne('mcp Outil d’essai', 'Droits de Outil d’essai'); await t.ligne('outil ecrire').locator('select').selectOption('jamais'); await t.dernier('mcp_clients', (x) => x.ordre.type === 'droit' && x.ordre.outil === 'ecrire' && x.ordre.droit === 'jamais', 'le droit part'); await t.tenue('outils');
  await t.dansLigne('mcp Outil d’essai', 'Tester Outil d’essai'); await t.voit('Test réussi.'); await t.bascule('mcp Outil d’essai'); await t.dernier('mcp_clients', (x) => x.ordre.type === 'activer' && x.ordre.active === false, 'éteindre');
  await t.clic('#mcp-neuf'); await t.ecrire('#mcp-nom', 'Second'); await t.ecrire('#mcp-commande', 'programme'); await t.ecrire('#mcp-args', 'un\ndeux'); await t.clic('#mcp-cle'); await t.ecrire('#mcp-var-0', 'MA_CLE'); await t.ecrire('#mcp-val-0', 'valeur-jetable'); vrai(await t.page.locator('#mcp-val-0').getAttribute('type') === 'password', 'la clé est cachée'); await t.tenue('outil-form'); await t.clic('#mcp-garder');
  await t.dernier('mcp_clients', (x) => x.ordre.type === 'enregistrer' && x.ordre.serveur.arguments.join() === 'un,deux' && x.ordre.serveur.variables.join() === 'MA_CLE' && x.ordre.serveur.active === false && !JSON.stringify(x.ordre.serveur).includes('valeur-jetable'), 'il arrive éteint, sa clé à part');
  await t.dansLigne('mcp Second', 'Modifier Second'); vrai(await t.page.locator('#mcp-val-0').inputValue() === '', 'une clé gardée n’est jamais réaffichée'); await t.choisir('#mcp-genre', 'adresse'); await t.ecrire('#mcp-adresse', 'pas-une-adresse'); await t.clic('#mcp-garder'); await t.la('.coque-panne'); await t.bouton('Compris'); await t.clic('#mcp-supprimer'); await t.clic('#mcp-supprimer'); await t.absent('[data-ligne="mcp Second"]');
});
/* ---------------- Absent, PC utilisé, jeu ---------------- */
const IDEE = (id, titre) => ({ id, jour: dans(0), projet: null, titre, texte: 'Rapprocher le four et la serre pour garder la chaleur.', premier_pas: 'Mesurer la distance.', sources: ['Idées/Four.md'], sort: 'nouvelle', raison: '' });
/* Un mot douteux se corrige d'un clic, dans le contenu ou dans la fiche ; l'écriture s'apprend */
const LUE = (x) => Object.assign({ id: 'l1', genre: 'fichier', titre: 'Tour de potier', resume: 'Le four chauffe.', idees: [], chiffres: [], noms: [], dates: [], taches: [], liens: [], note: 'Atelier/Tour.md', source: '', original: 'x.jpg', quand: '2026-12-30T10:00:00+01:00', par: 'sur ce PC', espace: '', doutes: [{ texte: 'Lecture peu sûre : Le grand ⚠[tour | jour]', ou: 'p. 1' }], contenu: '### Page 1\nLe grand ⚠[tour | jour] monte à 950 degrés\n\nPuis on ⚠[≈couvre | coupe] avec [?] doucement' }, x);
const RECU = (x) => Object.assign({ empreinte: 'l1', nom: 'Tour de potier', genre: 'photo', etat: 'fini', note: 'Atelier/Tour.md', projet: null, doutes: 3, fiche: true, ressemble: null, raison: '', secondes: 0 }, x);
essai('corriger-une-reponse', { miens: [F.MODELE()], briques: ['appris'], reponse: 'Le bleu.', repond: { corriger: 1 } }, async (t) => {
  await dire(t, 'quelle couleur pour le mur ?'); const f = t.p.locator('#fil'); await f.locator('[data-corriger]').last().click(); await f.locator('.corriger textarea').first().fill('Trop court'); await f.locator('.corriger textarea').nth(1).fill('Le bleu, plus calme.');
  await f.getByRole('button', { name: 'Noter' }).click(); await f.locator('.corrige-ok').waitFor({ timeout: 3000 }); vrai(!(await f.locator('[data-corriger], .corriger').count()), 'le bouton laisse la place au message');
  await t.dernier('corriger', (x) => x.correction.demande === 'quelle couleur pour le mur ?' && x.correction.reponse === 'Le bleu.' && x.correction.bonne === 'Le bleu, plus calme.', 'la correction part avec la demande'); await t.tenue('corriger-une-reponse');
});
essai('mots-douteux', { briques: ['documents'], documents: [RECU()], fiches: [LUE()], repond: { mot_corriger: LUE({ contenu: '### Page 1\nLe grand four monte à 950 degrés\n\nPuis on ⚠[≈couvre | coupe] avec [?] doucement', doutes: [] }), ecriture: [{ lu: 'jour', bon: 'four', fois: 2 }, { lu: 'four', bon: 'four', fois: 2 }], ecriture_regler: null } }, async (t) => {
  await t.page_('memoire/documents', 'Tes documents'); await t.clic('[data-doc="l1"] .btn.plein'); await t.voit('À vérifier'); vrai(await t.page.locator('#lu-doutes [data-mot]').count() === 3, 'les trois mots douteux');
  await t.tenue('mots-douteux'); await t.clic('#lu-doutes [data-mot="0"]'); await t.tenue('mot-ouvert'); await t.page.locator('#mot-bon').fill('four'); await t.clic('#mot-corriger .btn.plein');
  await t.dernier('mot_corriger', (x) => x.id === 'l1' && x.rang === 0 && x.lu === '⚠[tour | jour]' && x.bon === 'four', 'le bon mot part'); vrai(/Corrigé dans la fiche/.test(await t.p.locator('body').innerText()), 'il le dit'); vrai(await t.page.locator('#lu-doutes [data-mot]').count() === 2, 'il n’en reste que deux');
  await t.page.getByText('Contenu complet', { exact: true }).first().click(); await t.la('.lu-contenu [data-mot="0"]'); vrai(/couvre/.test(await t.page.locator('.lu-contenu [data-mot="0"].devine').textContent()), 'un mot deviné reste signalé'); vrai(!/[\uE000\uE001]/.test(await t.page.locator('.lu-contenu').textContent()), 'aucun jeton visible');
  await t.tenue('mots-contenu'); await t.clic('.lu-contenu [data-mot="0"]'); await t.page.locator('#mot-corriger').getByText('coupe', { exact: true }).click(); await t.dernier('mot_corriger', (x) => x.rang === 0 && x.lu === '⚠[≈couvre | coupe]' && x.bon === 'coupe', 'un choix part d’un clic');
  await t.clic('#mon-ecriture summary'); await t.voit('jour → four'); await t.clic('[data-ecrit="four"] button'); await t.dernier('ecriture_regler', (x) => x.oublier && x.espace === '' && x.lu === 'jour', 'un mot s’oublie');
  await t.page.locator('#mon-ecriture form input').nth(0).fill('engobc'); await t.page.locator('#mon-ecriture form input').nth(1).fill('engobe'); await t.clic('#mon-ecriture form button'); await t.dernier('ecriture_regler', (x) => !x.oublier && x.lu === 'engobc' && x.bon === 'engobe', 'un mot s’ajoute');
});
/* Révisions : tout dans sa page, rien ailleurs */
const demain = (n) => new Date(Date.now() + n * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const REVISIONS = () => ({ manifeste: { quoi: 'x', lit: [], ecrit: [], permissions: [] }, reglages: { actif: true, dossier: 'Arts', minutes: [60, 60, 60, 60, 60, 180, 180], cartes: false, consignes: {}, pronote: true, noms: {}, agenda: true, agenda_infos: true, calendrier: 'c1' }, dossiers: ['Arts'], matieres: ['Poterie', 'Dessin'],
  chapitres: [{ chemin: 'Arts/Poterie/Zorgluche.md', matiere: 'Poterie', titre: 'Zorgluche', maitrise: 0.41, notions: [] }], controles: [{ id: 1, matiere: 'Poterie', titre: 'Biscornette', jour: demain(3), chapitres: ['Arts/Poterie/Zorgluche.md'], pronote: false }], seances: [{ id: 5, jour: demain(0), chapitre: 'Arts/Poterie/Zorgluche.md', controle: 1, fixe: false, etat: 'prevue', note: null }], courts: [],
  contenus: { 5: [{ quiz: [{ question: 'Que fait le patafiole ?', reponse: 'Il sèche.', notion: 'Séchage' }], exercices: [{ titre: 'Le four', points: 10, enonce: 'Décris la cuisson.', corrige: 'Elle monte.' }] }, null] }, a_classer: [], a_traiter: 0, jour: demain(0), en_cours: null, agenda: { relie: true, calendriers: [{ adresse: 'c1', nom: 'Révisions', ecriture: true }], heures: {}, sans_bloc: [], lu: null, panne: null },
  documents: [RECU({ empreinte: 'l2', nom: 'Galipotte', note: 'Arts/Poterie/Galipotte.md' })], sortie: { infos: [{ jour: demain(1), genre: 'devoir', matiere: 'Dessin', heure: '' }, { jour: demain(1), genre: 'annule', matiere: 'Poterie', heure: '10 h' }, { jour: demain(3), genre: 'controle', matiere: 'Poterie', heure: '' }], informations: 1, messages: 0, seances_du_jour: 1 },
  pronote: { installe: true, relie: true, lu: 1, cours: [{ matiere: 'Poterie', debut: demain(1) + 'T10:00:00', fin: demain(1) + 'T11:00:00', annule: true }], devoirs: [{ matiere: 'Dessin', pour: demain(1), texte: 'Relire la cacouphane', fait: false }], notes: [], previsions: [], inconnues: [] } });
essai('revisions-etanche', { miens: [F.MODELE()], briques: ['revisions', 'appris', 'documents', 'matin'], revisions: REVISIONS(), fiches: [LUE({ id: 'l2', titre: 'Galipotte', espace: 'Révisions', note: 'Arts/Poterie/Galipotte.md' })], repond: { revisions_notes: [{ chemin: 'Arts/Poterie/Zorgluche.md', titre: 'Zorgluche', modifie: 1 }], note_lire: { texte: '# Zorgluche\nIl cuit.', avant: 'x', de_kayd: false, ne_pas_toucher: false }, note_synchroniser: { etat: 'fait', message: 'ok', fusion: null, conflit: null }, corriger: null, ecriture: [], mot_corriger: LUE({ id: 'l2', espace: 'Révisions' }) } }, async (t) => {
  const temoins = /zorgluche|biscornette|patafiole|galipotte|cacouphane/i;
  await t.p.waitForTimeout(900); const accueil = await t.p.locator('body').innerText(); vrai(!temoins.test(accueil), 'accueil : aucun mot des cours'); vrai(/devoir\spour\sdemain/.test(accueil) && /Poterie\s10\sh\sannulé\sdemain/.test(accueil), 'accueil : le devoir et le cours annulé — ' + (await t.p.locator('#resume').innerText()));
  await t.p.evaluate(() => JARVIS.naviguer('#a-revisions/jour')); await t.p.waitForTimeout(500); await t.voit('Cours annulé : Poterie'); vrai(!temoins.test(await t.p.locator('body').innerText()), 'la première page : matières et dates'); await t.tenue('revisions-jour');
  await t.p.evaluate(() => JARVIS.naviguer('#a-revisions/planning')); await t.voit('Tes séances'); await t.voit('Y noter aussi contrôles'); await t.tenue('revisions-planning');
  await t.page.locator('#revisions-vues').getByText('Documents', { exact: true }).click(); await t.voit('Tes documents de cours'); await t.voit('Mon écriture'); await t.tenue('revisions-documents');
  await t.page.locator('[data-doc="l2"]').getByText('Voir la fiche').click(); await t.voit('À vérifier'); vrai(/a-revisions/.test(await t.p.evaluate(() => location.hash)), 'la fiche s’ouvre dans Révisions'); await t.clic('#fiche-retour');
  await t.page.locator('#cours-notes').getByText('Ouvrir').first().click(); await t.la('#cours-lu'); await t.tenue('revisions-note'); await t.page.getByText('Écrire', { exact: true }).click(); await t.page.locator('#cours-texte').fill('# Zorgluche\nIl cuit fort.'); await t.page.getByText('Retour', { exact: true }).first().click();
  await t.dernier('note_synchroniser', (x) => x.chemin === 'Arts/Poterie/Zorgluche.md' && x.texte.endsWith('fort.') && x.base.endsWith('cuit.'), 'la note s’enregistre sans écraser');
  await t.page.locator('#revisions-vues').getByText('J’ai appris', { exact: true }).click(); await t.p.waitForTimeout(400); await t.tenue('revisions-appris');
  await t.page.locator('#revisions-vues').getByText('Planning', { exact: true }).click(); await t.page.getByText('Commencer', { exact: true }).click(); await t.voit('Que fait le patafiole'); await t.page.getByText('Voir', { exact: true }).first().click(); await t.clic('[data-corriger="rev5:q0"]'); await t.page.locator('[data-corrige="rev5:q0"] textarea').first().fill('Trop facile'); await t.page.locator('[data-corrige="rev5:q0"] button[type=submit]').click();
  await t.dernier('corriger', (x) => x.correction.espace === 'Révisions' && x.correction.agent === 'Réviseur' && x.correction.source === 'seance:5:q0' && x.correction.correction === 'Trop facile', 'la correction reste dans Révisions'); await t.tenue('revisions-seance');
  await t.p.evaluate(() => JARVIS.naviguer('#a-memoire/documents')); await t.p.waitForTimeout(400); vrai(!temoins.test(await t.p.locator('body').innerText()), 'Documents : aucun mot des cours');
});
essai('presence', { briques: ['nuit', 'matin', 'pc', 'profils'], miens: [F.MODELE()], idees: [IDEE(7, 'Chauffer la serre avec le four')], nuits: [{ jour: dans(-1), debut: '', fin: '', etudiees: 4, idees: 1, ecartees: [], etat: 'en pause : le PC est utilisé' }], presence: { recents: ['dessin.exe', 'monjeu.exe'] } }, async (t) => {
  const dernier = (test, quoi) => t.dernier('presence_regler', (x) => test(x.reglages), quoi), devenir = async (x) => { await t.p.evaluate((y) => { Object.assign(window.__o.presence, y); window.__annoncer('presence', null); }, x); await t.p.waitForTimeout(200); };
  await t.page_('nuit/matin', 'Le PC en ce moment'); await t.voit('PC utilisé'); await t.voit('les longs travaux attendent ton absence'); await t.voit('Chauffer la serre avec le four'); await t.voit('En pause : le PC est utilisé'); vrai(!/réveiller le pc :|minuit/i.test(await t.page.innerText()), 'plus de réveil ni de plage de nuit');
  const toast = async () => (await t.p.locator('body').innerText()).split('Une idée pour toi').length - 1; vrai(await toast() === 0, 'rien avant le premier geste'); await t.p.mouse.click(5, 5); await t.p.waitForTimeout(150); { const n = await toast(), v = await t.p.evaluate(() => JARVIS.api.d.idee_vue); vrai(n > 0 && v === 7, 'l’idée est dite au premier geste : ' + n + ', ' + v); };
  await t.p.evaluate(() => { window.__d = []; const a = JARVIS.api.dire; JARVIS.api.dire = (x, d) => { window.__d.push(x); a(x, d); }; }); await t.p.mouse.click(5, 5); vrai(await t.p.evaluate(() => window.__d.length) === 0, 'et une seule fois');
  await t.tenue('presence-absence');
  await t.clic('#presence-reglages summary'); await t.ecrire('#presence-minutes', 25); await t.p.keyboard.press('Tab'); await dernier((r) => r.minutes === 25, 'les minutes'); await t.voit('Absent après, en minutes');
  await t.bascule('jeu_auto'); await dernier((r) => r.jeu_auto === false && r.minutes === 25, 'la pause pendant les jeux'); await t.bascule('jeu_auto'); await t.bascule('rester_eveille'); await dernier((r) => r.jeu_auto && r.rester_eveille, 'rester éveillé');
  await t.dansLigne('vu monjeu.exe', 'jeu'); await dernier((r) => r.jeux.join() === 'monjeu.exe', 'un programme vu devient un jeu'); await t.la('[data-ligne="jeu monjeu.exe"]'); await t.absent('[data-ligne="vu monjeu.exe"]');
  await t.ecrire('#presence-jeu', 'C:\\Jeux\\Autre Jeu.EXE'); await t.clic('#presence-ajouter'); await dernier((r) => r.jeux.includes('autre jeu.exe'), 'un jeu écrit à la main'); await t.dansLigne('jeu autre jeu.exe', 'Retirer'); await dernier((r) => r.jeux.join() === 'monjeu.exe', 'retiré'); await t.tenue('presence-reglages');
  // Un jeu commence : la page suit seule, et dit ce qui est en pause
  await t.p.evaluate(() => JARVIS.naviguer('#a-machine/etat')); await devenir({ etat: 'jeu', cause: 'jeu', jeu: 'Dessin', pause: true }); await t.voit('Jeu ouvert : Dessin.'); await t.voit('L’IA du PC est en pause'); await t.voit('Forcer à la main'); await t.tenue('presence-jeu');
  // Une question à l'IA : « Tu joues », et il peut insister
  await t.p.evaluate(() => { JARVIS.envoyer('raconte-moi la mer'); }); const fil = t.p.locator('#fil'); await fil.getByText('Tu joues').first().waitFor({ timeout: 3000 }); await t.photo('presence-tu-joues'); await fil.getByRole('button', { name: 'Répondre quand même' }).click(); await fil.getByText('Voici une réponse').first().waitFor({ timeout: 4000 });
  const d = await t.p.evaluate(() => window.__demandes); vrai(d.length === 2 && !d[0].insister && d[1].insister === true && d[1].messages.length === 1 && /la mer/.test(d[1].messages[0].texte), 'la même question repart, une fois : ' + JSON.stringify(d).slice(0, 300));
  await t.p.evaluate(() => JARVIS.naviguer('#a-machine/etat')); await t.clic('#presence-pas-jeu'); await dernier((r) => r.pas_jeux.join() === 'dessin.exe' && r.jeux.join() === 'monjeu.exe', 'ce n’est pas un jeu');
  await devenir({ etat: 'absent', cause: 'calme', jeu: '', pause: false }); await t.voit('Personne devant le PC depuis 25 minutes'); await devenir({ etat: 'utilise', cause: 'video' }); await t.voit('Une vidéo ou un appel');
  await t.bouton('Mixte', '#choix-profil'); await t.p.waitForTimeout(150);
});
essai('presence-seule', {}, async (t) => { await t.page_('machine/etat', 'Le PC en ce moment'); await t.la('#presence-reglages', 'les réglages existent sans aucune brique'); await t.p.evaluate(() => JARVIS.naviguer('#accueil')); });
essai('catalogue', { besoins: { mails: [{ texte: 'ta boîte iCloud', ok: false }], nuit: [{ texte: 'un modèle local', ok: false }] }, avecDonnees: ['carnet'] }, async (t) => {
  await t.aller('atelier/catalogue'); await t.voit('Tout est éteint'); await t.tenue('catalogue'); vrai(await t.page.getByRole('switch', { checked: true }).count() === 0, 'tout est éteint au départ');
  await t.clic('#brique-suivis'); await t.dernier('brique_regler', (x) => x.id === 'suivis' && x.active === true, 'allumer'); await t.voit('1 brique allumée'); await t.dansLigne('brique suivis', 'Ouvrir Suivis'); await t.la('[data-coque="coque-suivis"]');
  await t.aller('atelier/catalogue'); await t.ligne('brique mails').getByRole('button').first().click(); await t.la('#connexion-guide'); await t.aller('atelier/catalogue'); await t.ligne('brique nuit').getByRole('button').first().click(); await t.la('[data-coque="coque-modeles"]');
  await t.aller('atelier/catalogue'); await t.dansLigne('brique carnet', /Effacer les données/); await t.dansLigne('brique carnet', /Effacer les données/); await t.dernier('brique_effacer', (x) => x.id === 'carnet', 'effacer ses données'); await t.clic('#brique-suivis'); await t.voit('Tout est éteint');
});
essai('systeme', { importation: { jeton: 'j1', resume: [{ quoi: 'agents', nombre: 2, noms: ['Un', 'Deux'] }] }, ancien: { existe: true, taille: 3e8, depuis: '2026-01-02T10:00:00Z', reprise: false } }, async (t) => {
  await t.aller('atelier/systeme'); await t.tenue('systeme'); await t.clic('#sys-exporter'); await t.voit('systeme.jarvis'); await t.clic('#sys-lire'); await t.voit('Un, Deux'); await t.tenue('systeme-apercu'); vrai(!(await t.ordres('systeme_importer')).length, 'l’aperçu n’ajoute rien'); await t.clic('#sys-importer'); await t.dernier('systeme_importer', (x) => x.jeton === 'j1', 'importer'); await t.voit('tout est éteint');
  await t.clic('#sys-ancien'); await t.clic('#sys-ancien'); await t.dernier('ancien_reprendre', () => true, 'reprendre la 0.1');
});
/* ---------------- Suivis ---------------- */
essai('suivis', { briques: ['suivis'], repond: { ouvrir_site: null } }, async (t) => {
  await t.aller('suivis/liste'); await t.tenue('suivis-vide'); await t.clic('[data-genre="garantie"]'); vrai(await t.page.locator('#suivi-genre').inputValue() === 'garantie', 'le bon genre'); await t.ecrire('#suivi-titre', 'Casque'); await t.ecrire('#suivi-date', dans(1)); await t.ecrire('#suivi-lien', 'https://exemple.fr'); await t.ecrire('#suivi-note', LONG); await t.tenue('suivi-form'); await t.clic('#suivi-garder');
  await t.dernier('suivis', (x) => x.ordre.type === 'enregistrer' && x.ordre.suivi.genre === 'garantie' && x.ordre.suivi.titre === 'Casque', 'le suivi part'); await t.voit('Casque'); await t.voit('Demain'); await t.tenue('suivis'); await t.bouton(/^Ouvrir le lien/); await t.absent('.coque-panne');
  await t.bouton(/^Modifier/); await t.ecrire('#suivi-date', dans(-3)); await t.clic('#suivi-garder'); await t.voit('En retard de 3 jours'); await t.clic('#suivi-neuf'); await t.bouton('Annuler');
  await t.page.locator('.ligne > input[type="checkbox"]').first().click(); await t.dernier('suivis', (x) => x.ordre.type === 'fait' && x.ordre.fait === true, 'cocher'); await t.clic('#suivi-finis'); await t.voit('Casque');
  await t.page.getByRole('button', { name: /^Supprimer/ }).first().click(); await t.page.locator('.btn.confirmer').click(); await t.dernier('suivis', (x) => x.ordre.type === 'supprimer', 'supprimer');
});
essai('projet-neuf-connu', { briques: ['memoire'], miens: [F.MODELE()] }, async (t) => {
  await t.aller('atelier/projets'); await t.ecrire('#projet-nom', 'Jardin'); await t.ecrire('#projet-but', 'Tenir mon potager.'); await t.clic('#projet-creer'); await t.la('#projet-supprimer');
  await t.p.evaluate(() => window.__annoncer('libres', null)); await t.p.waitForTimeout(200); await t.p.evaluate(() => JARVIS.envoyer('projet Jardin')); await t.p.waitForTimeout(300);
  await t.p.evaluate(() => JARVIS.envoyer('Quand se sèment les radis ?')); await t.p.waitForTimeout(400); vrai((await t.p.evaluate(() => window.__demandes[0])).projet === 'Jardin', 'le projet créé dans l’Atelier se choisit tout de suite');
});
/* ---------------- Trouvés par la relecture : ils ne doivent pas revenir ---------------- */
essai('saisie-gardee', { briques: ['pc', 'business'], miens: [F.MODELE()] }, async (t) => {
  const val = (s) => t.page.locator(s).first().inputValue();
  await t.p.evaluate(() => JARVIS.naviguer('#reglages')); await t.p.waitForTimeout(150);
  await t.p.locator('#page form input[type="text"]').first().fill('Prénom à moitié'); await t.p.evaluate(() => { document.activeElement.blur(); JARVIS.toutRafraichir(); JARVIS.toutRafraichir(); });
  vrai(await val('form input[type="text"]') === 'Prénom à moitié', 'une page qui se refait garde ce qui est écrit');
  await t.p.evaluate(() => JARVIS.envoyer('Une question')); await t.p.waitForTimeout(700); await t.p.evaluate(() => JARVIS.naviguer('#reglages')); await t.p.waitForTimeout(100);
  await t.aller('connexions/services'); await t.clic('[data-service="mails"]'); await t.ecrire('#cx-adresse', 'essai@exemple.fr'); await t.p.evaluate(() => { document.activeElement.blur(); JARVIS.toutRafraichir(); });
  vrai(await val('#cx-adresse') === 'essai@exemple.fr', 'connexions : l’adresse reste'); await t.clic('[data-service="gemini"]'); await t.clic('[data-service="mails"]'); vrai(await val('#cx-adresse') === '', 'un autre service : rien ne traîne');
});
essai('phrase-a-moi', { miens: [F.MODELE()], automates: [{ id: 1, nom: 'Soir', active: true, quand: { genre: 'phrase', texte: 'Bonsoir' }, faire: [{ genre: 'dire', texte: 'x' }], journal: [] }] }, async (t) => {
  await t.p.waitForFunction(() => JARVIS.moteur.v.automates); await t.p.evaluate(() => JARVIS.envoyer('bonsoir !')); await t.p.waitForTimeout(300); vrai(await t.p.evaluate(() => window.__demandes.length) === 1, 'ma phrase va au moteur, avant les phrases de JARVIS');
});
essai('widgets-en-plus', { briques: ['hologrammes', 'developpeur'], developpeur: { carnet: { projets: [], branches: [], fabriques: [{ id: 7, nom: 'Horloge du monde', genre: 'widget', active: 1, tache: 0, versions: [{ n: 1, essai: 'bon' }] }] }, apparence: null, claude: false } }, async (t) => {
  await t.p.waitForFunction(() => /Horloge du monde/.test(document.querySelector('#grille').textContent), null, { timeout: 4000 }); bons++;
  await t.p.evaluate(() => { JARVIS.api.d.holos = [{ id: 3, titre: 'Mes dépenses', modele: 'barres', t: Date.now(), donnees: { categories: ['Lun', 'Mar', 'Mer'], periodes: ['Dépenses'], valeurs: [[2], [5], [3]], unite: '€' } }]; JARVIS.api.ajouterWidget('holo-3'); JARVIS.toutRafraichir(); });
  vrai(await t.p.locator('[data-widget="holo-3"]').count() === 1, 'l’hologramme épinglé est sur l’accueil'); await t.p.locator('[data-widget="holo-3"]').click(); await t.p.waitForTimeout(500); vrai(await t.p.evaluate(() => JARVIS.vue()) === 'a-holo-3', 'sa page s’ouvre'); await t.photo('holo');
  await t.bouton('Retirer'); await t.p.waitForTimeout(150); vrai(await t.p.locator('[data-widget="holo-3"]').count() === 0, 'retiré'); await t.photo('widgets-en-plus');
});
/* ---------------- JARVIS reste ouvert longtemps ---------------- */
/* L'horloge des images est à nous : __tourner(n) dessine n images espacées d'un dixième de seconde */
const ACCELERE = () => { let t = 1000, file = []; window.requestAnimationFrame = (f) => file.push(f); const un = (n) => { while (n--) { const l = file; file = []; t += 100; l.forEach((f) => f(t)); } }; window.__tourner = un; setInterval(() => { if (!window.__main) un(1); }, 16); };
essai('longtemps-ouvert', { accelere: true }, async (t) => {
  const reste = () => t.p.evaluate(() => {
    const c = document.getElementById('sphere'), pleins = () => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
    window.__main = true; const a = pleins(); JARVIS.sphereVue.redimensionner(); window.__tourner(1); return [a, pleins()]; });
  await t.p.evaluate(() => { window.__main = true; JARVIS.sphereVue.qualite('pleine'); window.__tourner(3); }); for (let i = 0; i < 12; i++) await t.p.evaluate(() => window.__tourner(1000)); // vingt minutes
  await t.photo('longtemps-ouvert'); const [a, b] = await reste(); vrai(Math.abs(a - b) < b * 0.01, 'aucune trace ne reste autour de la sphère : ' + a + ' points allumés, ' + b + ' après un effacement complet');
});
/* ---------------- Quand le moteur tombe, double clic, aide ---------------- */
const PAGES = { 'modeles/mes': 'modeles', 'connexions/services': 'connexions', 'equipe/agents': 'entreprise', 'atelier/projets': 'libres', 'atelier/routines': 'automates', 'atelier/outils': 'mcp_clients', 'suivis/liste': 'suivis' };
essai('panne', { briques: ['suivis'], rate: Object.fromEntries(Object.values(PAGES).map((c) => [c, 'Le moteur ne répond pas.'])) }, async (t) => {
  for (const ou of Object.keys(PAGES)) { await t.aller(ou); await t.la('#coque-reessayer', ou + ' : Réessayer'); await t.voit('Le moteur ne répond pas.'); }
  await t.tenue('panne'); await t.p.evaluate(() => { window.__o.rate = {}; }); await t.clic('#coque-reessayer'); await t.absent('#coque-reessayer', 'la page revient');
});
essai('refus', { rate: { modeles_ordre: 'Refusé par le moteur.' }, ollama: { installe: true, repond: true, version: '0.40', presents: [{ nom: 'deja:1b', octets: 1e9, vision: false, ajoute: false }] } }, async (t) => { await t.aller('modeles/mes'); await t.dansLigne('present deja:1b', 'Ajouter'); await t.voit('Refusé par le moteur.'); await t.bouton('Compris'); await t.absent('.coque-panne'); });
essai('double-clic', { briques: ['suivis'] }, async (t) => {
  await t.aller('suivis/liste'); await t.clic('[data-genre="colis"]'); await t.ecrire('#suivi-titre', 'Une fois'); await t.ecrire('#suivi-date', dans(4)); await t.page.locator('#suivi-garder').dblclick(); await t.p.waitForTimeout(250); vrai((await t.ordres('suivis')).filter((x) => x.ordre.type === 'enregistrer').length === 1, 'un double clic n’ajoute qu’une fois');
  await t.aller('atelier/catalogue'); await t.page.locator('#brique-carnet').evaluate((b) => { b.click(); b.click(); }); await t.p.waitForTimeout(250); vrai((await t.ordres('brique_regler')).length === 1, 'une bascule ne part qu’une fois');
});
essai('aide', { briques: ['suivis'] }, async (t) => {
  for (const [f, l] of [['modeles', ['mes', 'examen']], ['equipe', ['agents']], ['connexions', ['services']], ['atelier', ['projets', 'widgets', 'routines', 'outils', 'catalogue', 'systeme']], ['suivis', ['liste']]]) for (const o of l) vrai(await t.p.evaluate(([a, b]) => { const x = JARVIS.aidePour(JARVIS.fiche(a), b); return x && x.quoi !== JARVIS.aideDe.widget.quoi && x.debut.length > 10; }, [f, o]), 'aide de ' + f + '/' + o);
});

(async () => {
  const s = await F.demarrer(), b = await chromium.launch(), debut = Date.now();
  for (const [w, h] of [[900, 600], [1440, 900]].filter((x) => !TAILLE || String(x[0]) === TAILLE)) for (const e of E.filter((x) => !SEUL || SEUL.split(',').includes(x.nom))) {
    const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: e.scene.accelere ? 'no-preference' : 'reduce' }), p = await c.newPage(), erreurs = []; if (e.scene.accelere) await p.addInitScript(ACCELERE);
    p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text() + m.location().url)) erreurs.push(m.text().slice(0, 300)); }); p.on('pageerror', (x) => erreurs.push(String(x.stack || x).slice(0, 300)));
    p.on('response', (r) => { if (r.status() === 404 && !/favicon/.test(r.url())) erreurs.push('introuvable : ' + r.url()); });
    try { await F.injecter(p, e.scene); await p.addInitScript(numeros); await p.goto(s.adresse + '/'); await p.waitForFunction(() => window.JARVIS && JARVIS.briquesLues && JARVIS.briquesLues() && JARVIS.fiche('atelier'), null, { timeout: 5000 }); await e.fn(outils(p)); vrai(!erreurs.length, 'erreurs : ' + erreurs.slice(0, 3).join(' // ')); console.log('bon   ' + w + ' ' + e.nom); }
    catch (x) { rates.push(e.nom); console.log('RATÉ  ' + w + ' ' + e.nom + '\n      ' + String(x.essai ? x.message : x.stack || x).split('\n').slice(0, 9).join('\n      ') + (erreurs.length && !/^erreurs/.test(x.message) ? '\n      console : ' + erreurs[0] : '')); if (PHOTOS) await p.screenshot({ path: path.join(PHOTOS, 'RATE-' + e.nom + '.png') }).catch(() => {}); }
    await c.close();
  }
  await b.close(); s.fermer();
  console.log('\n' + bons + ' vérifications, ' + rates.length + ' essais ratés, ' + Math.round((Date.now() - debut) / 1000) + ' s'); process.exit(rates.length ? 1 : 0);
})();
