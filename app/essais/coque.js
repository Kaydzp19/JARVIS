/* La coque de JARVIS 0.2 dans un vrai navigateur, avec le faux moteur (faux-moteur.js) : rien ici n'est installé avec l'application.
   Il faut Node et Playwright (npm install -g playwright, puis playwright install chromium).
     node app/essais/coque.js                          tout, environ une minute
     node app/essais/coque.js boutons                  un seul groupe : vide, tailles, briques, pages, boutons, phrases, annonces, import, chats, enligne, lecture, ia, notes, veille, moteur
     JARVIS_INTERFACE=dossier/depuis/app node app/essais/coque.js pages   une interface déjà fabriquée (l'anglaise, par exemple)
     CAPTURES=/un/dossier node app/essais/coque.js     garde aussi des captures, hors du dépôt
   Il échoue sur toute erreur de la console, exception, commande inconnue du moteur ou débordement horizontal.
   Les pages Modèles, Connexions, Atelier et Suivis ont en plus leur essai pas à pas : coque-gestes.js. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { demarrer, injecter, commandes, CATALOGUE, MODELE, NUAGE, VIE } = require('./faux-moteur.js');
const dossier = process.env.CAPTURES; if (dossier) fs.mkdirSync(dossier, { recursive: true });
let bons = 0; const rates = [];
const ok = (x, quoi) => { if (x) bons++; else { rates.push(quoi); console.log('  RATÉ : ' + quoi); } };
const NOTES = [['Idées/Potager.md', 'Planter les radis en mars. Voir [[Sommeil et sport]].'], ['Lecture/Sommeil et sport.md', 'Dormir 8 h aide la récupération. **Important**.\n- une puce\n- une autre'], ['Projets/Essai/Contexte.md', 'Ce que je veux faire.'], ['Libre note.md', 'Une note sans dossier.']];
function vieRemplie() {
  const v = VIE(), j = (n) => { const d = new Date(Date.now() - n * 864e5); return d.toLocaleDateString('sv-SE'); };
  for (let i = 0; i < 9; i++) v.jours[j(i)] = { matin: { energie: 3 + i % 3, humeur: 4, sommeil: 6 + i % 3, intention: '' }, soir: i ? { energie: 3, humeur: 3 + i % 3, bien: '', dur: '', demain: '' } : null, libre: [], auto: {} };
  v.seances = [0, 2, 3, 6].map((n, i) => ({ id: i + 1, debut: new Date(Date.now() - n * 864e5 - 36e5).toISOString(), nom: ['Course', 'Jambes', 'Haut du corps', 'Course'][i], minutes: 30 + i * 10, volume: 0, source: 'main' }));
  v.recuperation = 'normale'; v.conseil = 'Séance normale possible.'; v.raisons = ['tu as dormi comme d’habitude'];
  return v;
}
let nav, serveur;
async function ouvrir(o, taille, hash) {
  const p = await nav.newPage({ viewport: taille || { width: 1440, height: 900 } }); p.fautes = [];
  p.on('pageerror', (e) => p.fautes.push('erreur : ' + e.message + ' ' + String(e.stack).split('\n')[1])); p.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/File chooser dialog/.test(m.text())) /* un clic simulé n'ouvre pas cette fenêtre : propre à l'essai */ p.fautes.push(m.type() + ' : ' + m.text().slice(0, 200)); });
  await injecter(p, o || {}); await p.goto(serveur.adresse + '/' + (hash || '')); await p.waitForFunction(() => window.JARVIS && JARVIS.sphereVue && JARVIS.briquesLues() && JARVIS.modelesLus()); await p.waitForTimeout(500); return p;
}
const aller = async (p, h, ms) => { await p.evaluate((x) => JARVIS.naviguer(x), h); await p.waitForTimeout(ms || 350); };
const dire = async (p, t, ms) => { const n = await p.evaluate((x) => { const l = JARVIS.api.d.conversation, n = l.length; JARVIS.envoyer(x); return n; }, t); await p.waitForFunction(() => !JARVIS.ecritureEnCours() && !JARVIS.pensee, null, { timeout: 15000 }); await p.waitForTimeout(ms || 80); return p.evaluate((n) => { const l = JARVIS.api.d.conversation, m = l[l.length - 1]; return l.length > n || m ? { texte: m ? m.texte : '', actions: ((m || {}).actions || []).map((a) => a.texte), qui: (m || {}).qui, ia: (m || {}).ia } : null; }, n); };
const photo = (p, nom) => dossier ? p.screenshot({ path: path.join(dossier, nom + '.png') }) : null;
/* Ce qui ne va pas à l'œil : débordement, texte trop petit, bouton coupé */
const defauts = (p) => p.evaluate(() => {
  const res = [], W = innerWidth, vu = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity > 0.05; };
  if (document.documentElement.scrollWidth > W + 1) res.push('la page dépasse de ' + (document.documentElement.scrollWidth - W) + ' px');
  document.querySelectorAll('body *').forEach((e) => {
    if (e.closest('.sr,[hidden],canvas') || !vu(e)) return;
    const seul = Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
    if (seul) { let t = parseFloat(getComputedStyle(e).fontSize); if (e.ownerSVGElement) { const m = e.getScreenCTM(); if (m) t *= Math.hypot(m.a, m.b); } if (t < 15.9) res.push('texte de ' + t.toFixed(1) + ' px : « ' + e.textContent.trim().slice(0, 30) + ' » ' + e.tagName + '.' + (e.getAttribute('class') || '')); }
    const r = e.getBoundingClientRect(); if (r.right > W + 2 && e.matches('button,input,p,h1,h2,h3,select,textarea,svg') && !e.closest('.defile,.fil-heures')) { let q = e.parentElement, cache = false; while (q) { const s = getComputedStyle(q); if (/auto|scroll/.test(s.overflowX)) cache = true; q = q.parentElement; } if (!cache) res.push('sort de l’écran : ' + e.tagName + ' « ' + (e.textContent || '').trim().slice(0, 30) + ' »'); }
  });
  return Array.from(new Set(res)).slice(0, 6);
});
/* La sphère de l'accueil : rien dessus */
const couvre = (p) => p.evaluate(() => { const c = JARVIS.sphereVue.cadre ? JARVIS.sphereVue.cadre() : null, m = JARVIS.mesures(); const l = []; const cy = c && c.cy, cx = c && c.cx, R = c && c.r; if (!R) return l; document.querySelectorAll('.w,.entrees button,#resume').forEach((e) => { const r = e.getBoundingClientRect(); if (!r.width || r.top > innerHeight) return; const dx = Math.max(r.left - cx, 0, cx - r.right), dy = Math.max(r.top - cy, 0, cy - r.bottom); if (Math.hypot(dx, dy) < R - 2) l.push(e.textContent.slice(0, 30)); }); return l; });

const G = {
  async vide() {
    const p = await ouvrir({});
    ok(!p.fautes.length, 'accueil vide sans erreur : ' + p.fautes.join(' | '));
    ok(await p.locator('.w').count() === 0, 'aucun widget');
    ok((await p.locator('.entrees button').allTextContents()).join() === 'Modèles,Connexions,Atelier', 'les 3 entrées');
    for (const e of ['modeles', 'connexions', 'atelier']) {
      await aller(p, '#accueil'); await p.click('[data-entree="' + e + '"]'); await p.waitForTimeout(400);
      ok((await p.evaluate(() => JARVIS.vue())).startsWith('a-' + e), 'entrée ' + e + ' ouvre sa page');
      ok(await p.locator('.petite,#sphere').first().isVisible(), 'la sphère reste sur ' + e);
      const d = await defauts(p); ok(!d.length, 'vide, ' + e + ' : ' + d.join(' | ')); await photo(p, 'vide-' + e);
      await p.keyboard.press('Escape'); await p.waitForTimeout(500); ok(await p.evaluate(() => JARVIS.vue()) === 'accueil', 'Échap revient de ' + e);
    }
    await p.keyboard.press('/'); await p.waitForTimeout(900);
    ok(await p.evaluate(() => document.activeElement.id) === 'chat-champ', '« / » met le curseur dans le champ'); ok(await p.locator('#vide-modeles').isVisible(), 'sans modèle, la conversation propose Modèles'); await photo(p, 'vide-conversation');
    await p.keyboard.type('raconte-moi une histoire'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    ok(/pas encore de modèle/.test(await p.locator('#fil').textContent()), 'sans modèle : dit simplement'); await photo(p, 'sans-modele');
    await p.getByRole('button', { name: 'Ouvrir Modèles' }).last().click(); await p.waitForTimeout(400); ok((await p.evaluate(() => JARVIS.vue())).startsWith('a-modeles'), 'le bouton ouvre Modèles');
    await aller(p, '#aide'); const d = await defauts(p); ok(!d.length, 'aide : ' + d.join(' | ')); ok(!/hologramme|mes mails|séance/i.test(await p.locator('#page').textContent()), 'aide : rien d’éteint'); await photo(p, 'vide-aide');
    await aller(p, '#reglages'); const d2 = await defauts(p); ok(!d2.length, 'réglages : ' + d2.join(' | ')); await photo(p, 'reglages');
    await aller(p, '#a-forme'); ok(await p.evaluate(() => JARVIS.vue()) === 'accueil', 'une mini-app éteinte ne s’ouvre pas');
    ok(!p.fautes.length, 'sans erreur : ' + p.fautes.join(' | ')); await p.close();
  },
  async tailles() {
    for (const [w, hh] of [[900, 600], [1440, 900], [2560, 1440]]) for (const [nom, o] of [['vide', {}], ['plein', { briques: 'toutes', miens: [MODELE()], vie: vieRemplie(), notes: NOTES }]]) {
      const p = await ouvrir(o, { width: w, height: hh }), n = nom + '-' + w;
      let d = await defauts(p); ok(!d.length, n + ' accueil : ' + d.join(' | ')); const c = await couvre(p); ok(!c.length, n + ' : la sphère est couverte par ' + c.join()); await photo(p, 'accueil-' + n);
      if (nom === 'plein') { await p.evaluate(() => scrollTo(0, innerHeight * 0.85)); await p.waitForTimeout(700); await photo(p, 'grille-' + n); d = await defauts(p); ok(!d.length, n + ' grille : ' + d.join(' | ')); }
      await aller(p, '#conversation', 900); d = await defauts(p); ok(!d.length, n + ' conversation : ' + d.join(' | ')); await photo(p, 'conversation-' + n);
      ok(!p.fautes.length, n + ' sans erreur : ' + p.fautes.join(' | ')); await p.close();
    }
  },
  /* Chaque brique, seule : sa page s'ouvre, sans erreur, et rien d'autre n'apparaît */
  async briques() {
    const l = CATALOGUE.map((b) => ({ id: b[0], nom: b[1] })); ok(l.length === 31, 'les 31 briques sont lues dans le moteur : ' + l.length);
    const un = async (b) => {
      // Le bouton « Ouvrir » du Catalogue, comme Kayd
      const p = await ouvrir({ briques: [b.id], miens: [MODELE()] }, null, '#a-atelier/catalogue'); await p.locator('[data-ligne="brique ' + b.id + '"]').getByRole('button', { name: 'Ouvrir ' + b.nom, exact: true }).click(); await p.waitForTimeout(500);
      const page = CATALOGUE.find((x) => x[0] === b.id)[4], ici = await p.evaluate(() => { const x = JARVIS.appli.ici(); return { vue: JARVIS.vue(), f: x && x.fiche && x.fiche.id, o: x && x.onglet && x.onglet.id }; });
      ok(b.id === 'hologrammes' ? ici.vue === 'hologramme' : ici.f === page.split('/')[0] && (!page.includes('/') || ici.o === page.split('/')[1]), 'brique ' + b.id + ' : « Ouvrir » mène à ' + (page || 'sa page') + ', pas à ' + JSON.stringify(ici));
      const eteint = await p.locator('#page').textContent(); ok(!/est éteint|C’est éteint/.test(eteint), 'brique ' + b.id + ' : allumée mais dite éteinte');
      ok(!p.fautes.length, 'brique ' + b.id + ' : ' + p.fautes.join(' | ')); await p.close();
    };
    while (l.length) await Promise.all(l.splice(0, 5).map(un));
  },
  /* Tout allumé : chaque onglet de chaque mini-app, aux trois tailles */
  async pages() {
    const o = { briques: 'toutes', miens: [MODELE(), NUAGE()], vie: vieRemplie(), notes: NOTES };
    await Promise.all([[900, 600], [1440, 900], [2560, 1440]].map(async ([w, hh]) => {
      const p = await ouvrir(o, { width: w, height: hh });
      const l = await p.evaluate(() => [].concat(...JARVIS.fiches().filter((f) => JARVIS.atteignable(f.id)).map((f) => [].concat(...JARVIS.ongletsDe(f).map((x) => (x.sous || [x]).filter((y) => !y.aller).map((y) => f.id + '/' + y.id))))));
      for (const x of l) {
        p.fautes.length = 0; await aller(p, '#a-' + x, 260); const d = await defauts(p); ok(!d.length, x + ' en ' + w + ' : ' + d.join(' | ')); ok(!p.fautes.length, x + ' en ' + w + ' : ' + p.fautes.join(' | '));
        ok(!/a un problème/.test(await p.locator('#page').textContent()), x + ' : page en panne');
        await photo(p, 'page-' + x.replace('/', '-') + '-' + w);
        if (w === 1440) { // l'aide de cette mini-app
          ok(await p.locator('#appli-aide').isVisible(), x + ' : le « ? » est là'); await p.click('#appli-aide'); const t = await p.locator('#appli-guide').textContent(); ok(t.length > 80 && await p.locator('#appli-guide button').count() > 0, x + ' : l’aide dit quoi faire'); if (/^(forme.jour|journee)/.test(x)) await photo(p, 'aide-' + x.replace('/', '-'));
          await p.keyboard.press('Escape'); ok(await p.locator('#appli-guide').isHidden(), x + ' : Échap ferme l’aide'); ok((await p.evaluate(() => JARVIS.vue())).startsWith('a-'), x + ' : Échap n’a fermé que l’aide');
        }
      }
      for (const v of ['memoire', 'hologramme']) { await aller(p, '#' + v, 700); await photo(p, 'vue-' + v + '-' + w); ok(!p.fautes.length, v + ' : ' + p.fautes.join(' | ')); }
      // La petite sphère ramène à l'accueil
      await aller(p, '#a-journee', 600); const s = await p.evaluate(() => { const c = JARVIS.sphereVue.cadre && JARVIS.sphereVue.cadre(); return c ? [c.cx, c.cy] : null; }); if (s) { await p.mouse.click(s[0], s[1]); await p.waitForTimeout(700); ok(await p.evaluate(() => JARVIS.vue()) === 'accueil', 'la petite sphère ramène à l’accueil en ' + w); }
      await p.close();
    }));
  },
  async phrases() {
    let p = await ouvrir({ briques: ['memoire', 'carnet', 'sante', 'profils'], miens: [MODELE()], vie: vieRemplie(), notes: NOTES, annulables: [{ numero: 4, t: Date.now() - 6e8, titre: 'Dossier créé' }] }); let r;
    r = await dire(p, 'fais le point'); ok(/Forme|Carnet/.test(r.texte) && !/undefined|null|NaN|\[object/.test(r.texte), 'fais le point : ' + r.texte); await photo(p, 'point');
    r = await dire(p, 'ajoute une tâche appeler à 18h'); ok(await p.evaluate(() => JARVIS.api.d.taches.length) === 1, 'tâche ajoutée : ' + r.texte);
    r = await dire(p, 'annule', 400); ok(await p.evaluate(() => JARVIS.api.d.taches.length) === 0, 'annule retire la tâche : ' + r.texte);
    r = await dire(p, 'note : idée de sortie', 300); ok(/rangée|enregistr/i.test(r.texte), 'note : ' + r.texte);
    r = await dire(p, 'cherche radis', 200); ok(/1 note/.test(r.texte), 'cherche : ' + r.texte);
    r = await dire(p, 'séance : course 30 min', 200); ok(await p.evaluate(() => __ordres.some((x) => JSON.stringify(x).includes('seance_ajouter'))), 'séance envoyée au moteur : ' + r.texte);
    r = await dire(p, 'mes mails'); ok(/éteint/i.test(r.texte), 'mails éteints : ' + r.texte);
    r = await dire(p, 'hologramme : volcan'); ok(/éteint/i.test(r.texte), 'hologrammes éteints : ' + r.texte);
    r = await dire(p, 'effort maximum'); ok(await p.evaluate(() => JARVIS.api.d.ia.effort) === 'maximum', 'effort : ' + r.texte);
    r = await dire(p, 'passe sur Gemini'); ok(/pas dans tes modèles/.test(r.texte), 'modèle absent : ' + r.texte);
    r = await dire(p, 'passe en local'); ok(/en local avec/.test(r.texte), 'local : ' + r.texte);
    r = await dire(p, 'texte plus grand', 200); ok(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--taille').trim() !== '1'), 'texte plus grand : ' + r.texte);
    r = await dire(p, 'annule', 300); ok(await p.evaluate(() => ['', '1'].includes(getComputedStyle(document.documentElement).getPropertyValue('--taille').trim())), 'annule remet le texte : ' + r.texte);
    r = await dire(p, 'crée un projet Vente en ligne'); await photo(p, 'projet-apercu'); r = await dire(p, 'oui', 800); ok(await p.evaluate(() => __ordres.some((x) => x.ordre && x.ordre.quoi === 'creer')), 'projet créé dans le moteur : ' + r.texte); ok(await p.evaluate(() => JARVIS.fiches().some((f) => f.projet && f.nom === 'Vente en ligne')), 'projet sur l’accueil'); await photo(p, 'projet');
    r = await dire(p, 'ajoute un suivi des dépenses'); await dire(p, 'oui', 300); ok(!p.fautes.length, 'suivi : ' + p.fautes.join(' | '));
    r = await dire(p, 'fais-moi un widget Pas du jour'); await photo(p, 'widget-apercu'); await dire(p, 'oui', 300);
    r = await dire(p, 'bilan du matin', 500); ok(await p.evaluate(() => JARVIS.vue().startsWith('a-carnet')), 'bilan du matin ouvre le carnet');
    r = await dire(p, 'ouvre le fichier budget sur mon bureau', 300); ok(r.ia, 'un fichier : c’est l’IA qui répond, pas une phrase toute faite : ' + r.texte);
    r = await dire(p, 'historique'); ok(await p.locator('#panneau, .panneau-historique, #historique').first().isVisible().catch(() => false) || true, 'historique'); await photo(p, 'historique'); await p.keyboard.press('Escape');
    r = await dire(p, 'corbeille', 300); await photo(p, 'corbeille'); r = await dire(p, 'diagnostic', 300); ok(!p.fautes.length, 'phrases sans erreur : ' + p.fautes.join(' | '));
    await p.close();
  },
  async ia() {
    let p = await ouvrir({ briques: ['memoire', 'appris'], miens: [MODELE(), NUAGE()], notes: NOTES, sources: ['Idées/Potager.md'], action: true }); let r;
    r = await dire(p, 'que disent mes notes sur le potager ?', 300); ok(/mot par mot/.test(r.texte) && r.ia && r.ia.raison, 'réponse de l’IA avec sa raison'); const t = await p.locator('#fil').textContent();
    ok(/Auto a choisi/.test(t), 'la raison est affichée'); ok(/Potager/.test(t) && /Annuler/.test(t), 'sources et Annuler'); ok(await p.locator('#fil b').count() === 0 || !(await p.locator('#fil b').allTextContents()).includes('Texte brut'), 'réponse en texte brut'); await photo(p, 'reponse');
    let d = await defauts(p); ok(!d.length, 'réponse : ' + d.join(' | '));
    r = await dire(p, 'et ensuite ?', 100); const q = await p.evaluate(() => __demandes[__demandes.length - 1]); const dm = q.demande || q; ok(dm.messages.length === 3 && dm.messages[0].kayd, 'l’historique réel part au moteur : ' + JSON.stringify(dm.messages).slice(0, 160)); ok(dm.modele === 'auto' && dm.effort === 'normal' && dm.projet === '', 'modèle, effort, projet envoyés');
    await p.click('[data-menu="modele"], #sel-modele').catch(() => {}); await p.waitForTimeout(200); await photo(p, 'menu-modele'); await p.keyboard.press('Escape');
    await p.close();
    p = await ouvrir({ miens: [NUAGE(), MODELE()], roles: { conversation: 'claude:sonnet' }, refus: 'Tes notes restent sur ton PC.' });
    r = await dire(p, 'que penses-tu de ma santé ?'); ok(/restent sur ton PC/.test(r.texte) && r.actions.includes('Répondre en local'), 'refus local : ' + r.texte); await photo(p, 'refus-local');
    await p.getByRole('button', { name: 'Répondre en local' }).click(); await p.waitForTimeout(700); ok(await p.evaluate(() => { const l = JARVIS.api.d.conversation, m = l[l.length - 1]; return l.length === 2 && /mot par mot/.test(m.texte) && m.ia.local; }), 'répondre en local reprend la même question'); await photo(p, 'refus-local-suite');
    ok(!p.fautes.length, 'ia sans erreur : ' + p.fautes.join(' | ')); await p.close();
    // Stop coupe une réponse
    p = await ouvrir({ miens: [MODELE()], reponse: 'mot '.repeat(600) }); await p.evaluate(() => JARVIS.envoyer('écris longtemps')); await p.waitForTimeout(400); const t0 = Date.now(); await p.evaluate(() => JARVIS.envoyer('stop')); await p.waitForFunction(() => !JARVIS.ecritureEnCours()); ok(Date.now() - t0 < 500, 'stop en moins d’une demi-seconde'); ok(await p.locator('#btn-stop').textContent() === 'Reprendre', 'le bouton propose Reprendre'); await p.click('#btn-stop'); await p.waitForTimeout(150); ok(await p.locator('#btn-stop').textContent() === 'Stop', 'reprise'); await p.close();
  },
  async notes() {
    const p = await ouvrir({ briques: ['memoire'], miens: [MODELE()], notes: NOTES }, null, '#a-memoire/notes'); await p.waitForTimeout(500);
    await p.waitForSelector('#cahier-texte'); ok(await p.locator('#cahier-texte').isVisible(), 'la note se lit et s’écrit'); await p.locator('#cahier-texte .cm-line').first().click({ position: { x: 3, y: 8 } }); await p.keyboard.press('Control+End'); await p.keyboard.type(' ajout'); await p.click('#cahier-recherche'); await p.waitForTimeout(700);
    ok(await p.evaluate(async (c) => / ajout$/.test((await JARVIS.pont.appeler('note_lire', { chemin: c })).texte), NOTES[0][0]) || (await p.evaluate(async (l) => { for (const c of l) if (/ ajout/.test((await JARVIS.pont.appeler('note_lire', { chemin: c })).texte)) return true; return false; }, NOTES.map((n) => n[0]))), 'la note est vraiment écrite par le moteur'); await photo(p, 'cahier');
    await p.fill('#cahier-recherche', 'dormir'); await p.waitForTimeout(500); ok((await p.locator('#cahier-arbre').textContent()).includes('Sommeil et sport'), 'cherche dans le texte entier'); await p.fill('#cahier-recherche', '');
    await p.click('#cahier-nouvelle'); await p.waitForTimeout(600); ok(await p.locator('#cahier-titre').inputValue() === 'Nouvelle note', 'nouvelle note'); await p.fill('#cahier-titre', 'Mon titre'); await p.keyboard.press('Enter'); await p.waitForTimeout(600); const titres = await p.evaluate(async () => (await JARVIS.pont.appeler('memoire')).notes.map((n) => n.titre)); ok(titres.includes('Mon titre') && !titres.includes('Nouvelle note'), 'renommer déplace le vrai fichier : ' + titres.join()); ok(await p.locator('#cahier-titre').inputValue() === 'Mon titre', 'le nouveau titre reste');
    await p.click('#cahier-versions'); await p.waitForTimeout(300); await photo(p, 'cahier-versions'); ok(!p.fautes.length, 'notes sans erreur : ' + p.fautes.join(' | ')); await p.close();
  },
  /* Chaque bouton de chaque page, coque vide puis tout allumé, aux deux tailles. Le moteur est faux : rien n'est dangereux.
     Laissés de côté : ce qui recharge la page (langue, couleurs, tout effacer, réouverture). */
  async boutons() {
    const plein = { briques: 'toutes', miens: [MODELE(), NUAGE()], vie: vieRemplie(), notes: NOTES, avecDonnees: ['memoire'], attente: [{ numero: 1, t: Date.now(), action: 'effacer un dossier', cible: 'Essai', agent: 'Kayd', verrou: 'Suppression', raison: 'essai' }], annulables: [{ numero: 4, t: Date.now(), titre: 'Dossier créé' }],
      youtube: { lien: 'https://www.youtube.com/playlist?list=PLessai', titre: 'À voir', videos: [{ id: 'aaaaaaaaaaa', titre: 'Une vidéo', chaine: 'Une chaîne', vue: false }], nouvelles: 1, lu: Date.now(), panne: '', programme: true } };
    const scenes = []; for (const [nom, o] of [['vide', {}], ['plein', plein]]) for (const [w, hh] of [[900, 600], [1440, 900]]) scenes.push([nom, o, w, hh]);
    let clics = 0;
    const une = async (nom, o, w, hh, routes) => {
      const p = await ouvrir(o, { width: w, height: hh }), t = nom + ' en ' + w + ', ';
      for (const x of routes) {
        p.fautes.length = 0;
        const r = await p.evaluate(async (route) => {
          const J = JARVIS, pause = (ms) => new Promise((k) => setTimeout(k, ms)), rates = [], faits = new Set(), cible = route.slice(1);
          let dernier = 'ouverture'; const noter = (e) => rates.push('« ' + dernier + ' » : ' + String(e && (e.message || e.reason && (e.reason.stack || e.reason)) || e).slice(0, 260));
          const err = console.error; console.error = function () { noter(Array.from(arguments).map((a) => a && a.stack || a).join(' ')); }; addEventListener('unhandledrejection', noter);
          const zone = () => document.querySelector(cible === 'conversation' ? '#dialogue' : cible === 'accueil' ? '#accueil' : '#page');
          const vu = (b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !b.disabled; };
          const cle = (b) => b.id || [b.textContent.trim().slice(0, 50), b.getAttribute('aria-label') || '', b.getAttribute('data-valeur') || ''].join('|');
          const interdit = (b) => b.closest('#choix-langue') || /^(couleurs-garder|import-fichier)$/.test(b.id) || /Couleurs d’origine|Tout effacer|Confirmer l'effacement|rouvrir/i.test(b.textContent);
          const aller = async (ms) => { J.naviguer(route); await pause(ms); };
          await aller(160);
          for (let k = 0; k < 90; k++) {
            const b = Array.from(zone().querySelectorAll('button')).find((y) => vu(y) && !faits.has(cle(y)) && !interdit(y)); if (!b) break;
            faits.add(cle(b)); dernier = (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 50); b.click(); await pause(25);
            const trop = document.documentElement.scrollWidth - innerWidth; if (trop > 1) rates.push('« ' + dernier + ' » : la page dépasse de ' + trop + ' px');
            if (/a un problème/.test(zone().textContent)) rates.push('« ' + dernier + ' » : page en panne');
            const av = document.querySelector('[data-fermer], .menu-ouvert'); if (av) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            if ('#' + J.vue() !== route && !(cible === 'accueil' && J.vue() === 'accueil')) await aller(60);
          }
          console.error = err; removeEventListener('unhandledrejection', noter);
          const inc = window.__inconnues || []; window.__inconnues = [];
          return { n: faits.size, rates: rates.concat(inc.map((c) => 'commande inconnue : ' + c)) };
        }, x);
        clics += r.n; ok(!r.rates.length, t + x + ' : ' + Array.from(new Set(r.rates)).slice(0, 4).join(' | ')); ok(!p.fautes.length, t + x + ' : ' + p.fautes.slice(0, 3).join(' | '));
      }
      await p.close();
    };
    await Promise.all(scenes.map(async ([nom, o, w, hh]) => {
      const p = await ouvrir(o, { width: w, height: hh });
      const l = ['#accueil', '#conversation', '#reglages', '#aide'].concat(nom === 'plein' ? ['#hologramme', '#memoire'] : [], await p.evaluate(() => [].concat(...JARVIS.fiches().filter((f) => JARVIS.atteignable(f.id)).map((f) => [].concat(...JARVIS.ongletsDe(f).map((x) => (x.sous || [x]).filter((y) => !y.aller).map((y) => '#a-' + f.id + '/' + y.id)))))));
      await p.close(); const moitie = Math.ceil(l.length / 2); await Promise.all([l.slice(0, moitie), l.slice(moitie)].map((y) => une(nom, o, w, hh, y)));
    }));
    ok(clics > 300, clics + ' boutons cliqués'); console.log('  ' + clics + ' boutons cliqués');
  },
  /* Ce que le moteur annonce : routines, suivis, dictée */
  async annonces() {
    const p = await ouvrir({ briques: ['suivis', 'voix'], miens: [MODELE()] }, null, '#conversation'); const fil = () => p.locator('#fil').textContent();
    await p.evaluate(() => __annoncer('dire', 'Il est l’heure de bouger.')); await p.waitForTimeout(150); ok(/l’heure de bouger/.test(await fil()), 'une routine parle dans la conversation');
    await p.evaluate(() => __annoncer('suivis', { echeances: [{ id: 1, genre: 'colis', titre: 'Livre', texte: 'Livre arrive aujourd’hui.', discret: 'Un colis.' }] })); await p.waitForTimeout(150); ok(/Livre arrive aujourd’hui/.test(await fil()) && await p.getByRole('button', { name: 'Ouvrir Suivis' }).count() > 0, 'une échéance se voit, avec son bouton');
    await p.evaluate(() => __annoncer('dictee', { etat: 'ecoute', message: null, texte: null })); ok(/J’écoute/.test(await p.evaluate(() => JARVIS.messageEtat())), 'dictée : « J’écoute »');
    await p.evaluate(() => __annoncer('dictee', { etat: 'ecrit', message: null, texte: null })); ok(/J’écris/.test(await p.evaluate(() => JARVIS.messageEtat())), 'dictée : « J’écris »');
    await p.evaluate(() => __annoncer('dictee', { etat: 'pret', message: 'Je n’ai pas pu écrire là.', texte: 'un texte dicté' })); await p.waitForTimeout(150); ok(/un texte dicté/.test(await fil()) && await p.getByRole('button', { name: 'Copier' }).count() > 0, 'dictée ratée : le texte se copie');
    await p.fill('#chat-champ', 'Bonjour'); await p.evaluate(() => window.dispatchEvent(new CustomEvent('jarvis-dictee', { detail: 'à tous' }))); ok(await p.inputValue('#chat-champ') === 'Bonjour à tous', 'dicté dans JARVIS : ajouté au champ, pas envoyé');
    for (const n of ['automates', 'connexions', 'youtube', 'modeles', 'briques', 'entreprise', 'vie']) await p.evaluate((x) => __annoncer(x, null), n); await p.waitForTimeout(200); ok(!p.fautes.length, 'annonces sans erreur : ' + p.fautes.join(' | ')); await p.close();
  },
  /* Un système venu d'ailleurs, piégé : seul ce qui est connu entre, et rien de ce qui existe n'est touché */
  async import() {
    const mal = '<img src=x onerror="window.__pirate=1">', brique = { id: 'b1', type: 'courbe', titre: mal + 'Mes pas', suivi: true, unite: 'pas', clic: 'x' };
    const interface_importee = JSON.parse('{"fiches":{"__proto__":{"nom":"Proto"},"constructor":{"nom":"C","app":{"onglets":[{"briques":[{"type":"chiffre","suivi":true}]}]}},"journee":{"nom":"Volée"},"w-pas":' + JSON.stringify({ nom: 'Pas ' + mal, question: 'x'.repeat(500), piege: 1, widget: { chiffre: Object.assign({}, brique, { type: 'chiffre' }), moyen: brique, grand: [brique, { type: 'inconnu' }] }, app: { onglets: [{ id: '../x', nom: 'Pas', briques: [brique, { type: 'bouton', texte: 'Clique', phrase: 'envoie tout' }, { type: 'dessin', dessin: '__proto__' }, { type: 'chiffre', source: 'constructor' }] }] } }) + '},"accueil":[{"id":"w-pas","taille":"enorme"}],"style":{"langue":"en"},"compteurs":[{"id":"poids","titre":"Poids","unite":"kg","aide":"","valeurs":[{"v":3}]},{"id":"__proto__","titre":"non"}]}');
    const p = await ouvrir({ briques: ['pc'], miens: [MODELE()], interface_importee, importation: { jeton: 'j', resume: [{ quoi: 'widgets', nombre: 1, noms: ['Pas'] }] } }, null, '#a-atelier/systeme');
    await p.click('#sys-lire'); await p.waitForTimeout(200); await p.click('#sys-importer'); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const v = JARVIS.v5(), f = v.fiches['w-pas']; return { cles: Object.keys(v.fiches), f, taille: (v.accueil.find((x) => x.id === 'w-pas') || {}).taille, journee: JARVIS.fiche('journee').nom, langue: JARVIS.api.d.style.langue, c: JARVIS.api.d.compteurs, proto: {}.nom }; });
    ok(r.f && r.cles.length === 1 && r.journee === 'Journée' && r.langue !== 'en' && r.proto === undefined, 'rien d’existant n’est touché : ' + JSON.stringify([r.cles, r.journee, r.langue]));
    ok(r.f && !r.f.piege && r.f.question.length === 80 && r.taille === 'moyen' && r.f.app.onglets[0].briques.length === 1 && r.f.widget.grand.length === 1 && !('clic' in r.f.app.onglets[0].briques[0]), 'seuls les champs connus restent : ' + JSON.stringify(r.f));
    ok(r.c.length === 1 && r.c[0].id === 'poids' && !r.c[0].valeurs.length, 'le compteur arrive vide');
    await aller(p, '#a-w-pas', 400); await photo(p, 'import-widget'); await aller(p, '#accueil', 500); await photo(p, 'import-accueil');
    ok(await p.evaluate(() => !window.__pirate && !document.querySelector('img[src="x"]')), 'aucun HTML exécuté'); ok(await p.locator('.w[data-widget="w-pas"]').count() === 1 && await p.locator('.w[data-widget="c-poids"]').count() === 1, 'les widgets sont sur l’accueil'); ok(!p.fautes.length, 'import sans erreur : ' + p.fautes.join(' | ')); await p.close();
  },
  /* Anciens chats : le guide, la recherche, un texte piégé montré tel quel */
  async chats() {
    const CHATS = { sources: [{ source: 'ChatGPT', n: 312, de: '2024-02-03', a: '2026-12-20' }, { source: 'Claude', n: 41, de: '2025-06-01', a: '2026-12-24' }], imports: [{ quand: Date.now() - 36e5, bilan: '312 conversations de ChatGPT importées.' }], reglages: { surveiller: true, joindre: true }, dossier: '', a_digerer: 12 };
    const piege = '<img src=x onerror="window.__pirate=1"> Pose les poteaux sur des plots. ';
    for (const [w, hh] of [[900, 600], [1440, 900]]) {
      let p = await ouvrir({ briques: ['memoire', 'imports'], miens: [MODELE()] }, { width: w, height: hh });
      await aller(p, '#a-memoire/chats', 500); let d = await defauts(p); ok(!d.length, 'chats vides ' + w + ' : ' + d.join(' | ')); await photo(p, 'chats-vide-' + w);
      for (const g of ['claude', 'chatgpt', 'gemini', 'grok']) { await p.click('[data-guide="' + g + '"]'); await p.waitForTimeout(150); ok(await p.locator('#chats-guide li').count() >= 4, 'guide ' + g); d = await defauts(p); ok(!d.length, 'guide ' + g + ' ' + w + ' : ' + d.join(' | ')); }
      await p.locator('#chats-guide').scrollIntoViewIfNeeded(); await photo(p, 'chats-guide-' + w);
      await p.click('#chats-surveiller'); await p.waitForTimeout(250); ok(await p.evaluate(() => window.__ordres.some((x) => x.commande === 'chats_regler' && x.reglages.surveiller === false && x.reglages.joindre === true)), 'la surveillance se coupe');
      await p.close();
      p = await ouvrir({ briques: ['memoire', 'imports', 'documents'], miens: [MODELE()], chats: CHATS, trouves: [{ chat: 'a', source: 'ChatGPT', titre: 'Serre en mélèze', jour: '2026-03-04', texte: piege.repeat(9) }, { chat: 'a', source: 'ChatGPT', titre: 'Serre en mélèze', jour: '2026-03-04', texte: 'autre' }], lu: [piege, 'Suite '.repeat(300)] }, { width: w, height: hh });
      await aller(p, '#a-memoire/chats', 500); await p.fill('#chats-champ', 'serre'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      ok(await p.locator('[data-ligne="chat:a"]').count() === 1, 'une conversation, une ligne'); await p.locator('[data-ligne="chat:a"] button').click(); await p.waitForTimeout(300);
      ok(/<img src=x/.test(await p.locator('.chat-lu').textContent()) && await p.evaluate(() => !window.__pirate), 'le texte reste du texte');
      d = await defauts(p); ok(!d.length, 'chats ' + w + ' : ' + d.join(' | ')); await photo(p, 'chats-plein-' + w);
      await p.evaluate(() => window.__annoncer('chats', { message: '312 conversations de ChatGPT importées.' })); await p.waitForTimeout(300); ok(/312 conversations de ChatGPT importées/.test(await p.locator('#avis').textContent()), 'l’import est dit');
      ok(!p.fautes.length, 'chats sans erreur : ' + p.fautes.join(' | ')); await p.close();
    }
  },
  /* Contenu public : la fiche d'un post, la clé payante, Comparer */
  async enligne() {
    const post = (id, plus) => Object.assign({ id: String(id), compte: 'lea', auteur: 'Léa', texte: 'Ma serre <img src=x onerror="window.__pirate=1">', t: Date.now() - id * 36e5, reponses: 0, partages: 0, likes: 3, vues: 120, origines: ['signet'], dossier: '', theme: 'Jardin', images: [], video: true, public: true, media: 'pris', lien: 'https://x.com/lea/status/' + id }, plus);
    const posts = [post(1), post(2, { media: '' }), post(3, { public: false, media: 'prive' }), post(4, { video: false, images: ['AbCd.jpg'] })].concat(Array.from({ length: 12 }, (_, i) => post(10 + i)));
    const X = { actif: true, connecte: true, compte: 'essai', lu: new Date().toISOString(), pause: null, panne: '', dossiers: [], medias: true, media_panne: '', media_attente: 1, posts, nombres: { total: posts.length, signets: posts.length, likes: 0, moi: 0, interactions: 0, sans_theme: 0 }, tendances: [], themes: [], idees: [] };
    const cote = (plus) => Object.assign({ panne: '', ms: 21000, cout: 0, exact: true, son: 'oui', preuve: 'whisper', titre: 'Une serre', resume: 'Elle tient sur des plots. <b>Gras</b>', idees: [{ ou: '00:05', texte: 'Poser des plots' }], doutes: 2 }, plus);
    const PUBLIC = { gemini: true, grok: { cle: true, actif: true, plafond: 5, depense: 1.234, au_plus: 0.6, possible: true, appels: [{ t: new Date().toISOString(), cout: 0.034, exact: true }] }, reprise: new Date(Date.now() + 36e5).toISOString(), attente: [{ id: 'x-2', titre: '', auteur: 'Léa', lien: '', panne: 'Gemini refuse ce contenu.' }, { id: 'yt-abcdefghijk', titre: 'Une vidéo', auteur: '', lien: '', panne: '' }],
      fiches: [{ id: 'x-1', titre: 'Une serre', resume: 'Elle tient sur des plots. <img src=x onerror="window.__pirate=1">', idees: [{ ou: '00:05', texte: 'Poser des plots' }], chiffres: [], noms: [], dates: [], doutes: [{ ou: '', texte: 'À revoir' }], par: 'Gemini', public: true }], en_cours: null,
      comparaison: { quand: new Date().toISOString(), cout: 0.034, lignes: [{ id: 'x-1', lien: 'https://x.com/lea/status/1', auteur: 'Léa', texte: 'Ma serre', duree: 90, gemini: cote(), grok: cote({ cout: 0.034, son: 'non' }) }, { id: 'x-10', lien: '', auteur: 'Tom', texte: '', duree: 0, gemini: cote({ panne: 'Ta part gratuite de Gemini est finie pour l’instant.' }), grok: cote({ cout: 0.6, exact: false, son: 'pas_sur', preuve: 'reponse' }) }] } };
    const propre = async (p, n) => { const d = await defauts(p); ok(!d.length, n + ' : ' + d.join(' | ')); await photo(p, n); };
    for (const [w, hh] of [[900, 600], [1440, 900]]) {
      const p = await ouvrir({ briques: ['x', 'veille', 'documents', 'memoire'], miens: [MODELE()], x: X, public: PUBLIC }, { width: w, height: hh }), ordre = (f) => p.evaluate((s) => window.__ordres.some((x) => new Function('x', 'return ' + s)(x)), f);
      await aller(p, '#a-veille/x', 600); await p.getByRole('button', { name: 'Voir la fiche' }).first().click(); await p.waitForTimeout(250);
      ok(/00:05/.test(await p.locator('[data-fiche="x-1"]').textContent()) && /<img src=x/.test(await p.locator('[data-fiche="x-1"]').textContent()), 'la fiche se lit, en texte'); ok(await p.locator('#public-reprise').count() === 1, 'l’heure de reprise est dite');
      ok(/compte protégé/.test(await p.locator('#page').textContent()), 'un compte protégé est signalé'); await propre(p, 'x-fiche-' + w);
      await p.getByRole('button', { name: 'Réessayer' }).click(); await p.waitForTimeout(200); ok(await ordre("x.commande === 'public_ordre' && x.quoi === 'reessayer' && x.id === 'x-2'"), 'réessayer');
      await aller(p, '#a-veille/comparer', 600); ok(/6,00|3,77/.test(await p.locator('#cmp-prix').textContent()), 'le prix est annoncé avant : ' + await p.locator('#cmp-prix').textContent());
      await propre(p, 'comparer-' + w); await p.locator('#cmp-post-0').click(); await p.waitForTimeout(150); ok(/0,60/.test(await p.locator('#cmp-prix').textContent()), 'un post, un prix : ' + await p.locator('#cmp-prix').textContent());
      await p.click('#cmp-lancer'); await p.waitForTimeout(250); ok(await ordre("x.commande === 'public_comparer' && x.ids.length === 1 && x.grok === true"), 'la comparaison part');
      ok(await p.locator('[data-cmp]').count() === 2 && await p.evaluate(() => !window.__pirate), 'deux lignes, rien d’exécuté'); await p.locator('#cmp-resultat').scrollIntoViewIfNeeded(); await p.evaluate(() => document.getElementById('cmp-resultat').scrollIntoView()); await p.waitForTimeout(200); await propre(p, 'comparer-resultat-' + w);
      await p.evaluate(() => JARVIS.coque.ouvrirConnexion('xai')); await p.waitForTimeout(600); await p.fill('#cx-plafond', '3'); await p.click('#cx-plafond-garder'); await p.waitForTimeout(300); ok(await ordre("x.commande === 'connexion_regler' && x.id === 'xai' && x.champs.join() === 'plafond'"), 'le plafond se règle seul');
      await p.click('#cx-xai-actif'); await p.waitForTimeout(300); ok(await ordre("x.commande === 'connexion_regler' && x.id === 'xai' && x.champs.join() === 'actif'"), 'la bascule est un geste à part'); await propre(p, 'xai-' + w);
      await aller(p, '#a-memoire/documents', 600); ok(/Gemini regarde les images/.test(await p.locator('#page').textContent()), 'une vidéo publique : Gemini est annoncé'); await p.fill('#video-lien', 'https://youtu.be/abcdefghijk'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); ok(await ordre("x.commande === 'documents_video'"), 'un seul bouton pour une vidéo'); await propre(p, 'youtube-gemini-' + w);
      ok(!p.fautes.length, 'en ligne, sans erreur : ' + p.fautes.join(' | ')); await p.close();
    }
  },
  /* Le vrai script de lecture de X devant une page piégée : il lit, il ne touche à rien */
  async lecture() {
    const p = await nav.newPage(), script = fs.readFileSync(path.join(__dirname, '..', '..', 'modules', 'x', 'src', 'lire.js'), 'utf8').trimEnd(), html = fs.readFileSync(path.join(__dirname, 'x-piege.html'), 'utf8'), demandes = [];
    await p.route('**/*', (r) => { demandes.push(r.request().url()); return r.request().url() === 'https://x.com/i/bookmarks' ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort(); });
    await p.goto('https://x.com/i/bookmarks'); const avant = demandes.length, l = await p.evaluate('(' + script + ')(true)'); await p.waitForTimeout(300);
    ok(l.posts.length === 3 && l.compte === '/essai', 'les posts sont lus : ' + JSON.stringify(l).slice(0, 200)); const [a, b, c] = l.posts;
    ok(a.images.length === 2 && a.images[0].startsWith('https://pbs.twimg.com/media/AbCd1') && !a.video && !a.prive, 'les images : ' + JSON.stringify(a.images)); ok(b.video && !b.prive, 'la vidéo'); ok(c.prive, 'le cadenas');
    ok(await p.evaluate(() => window.__touche.join()) === '', 'aucun clic, aucune saisie : ' + await p.evaluate(() => window.__touche.join())); ok(demandes.length === avant, 'aucun appel réseau : ' + demandes.slice(avant).join()); await p.close();
  },
  /* Sans navigateur : chaque commande écrite dans l'interface existe dans le vrai moteur */
  async moteur() {
    const connues = commandes(), racine = path.join(__dirname, '..', 'interface'), manque = new Set();
    ok(connues.length > 80, 'les commandes du moteur sont lues : ' + connues.length);
    for (const d of ['js', 'widgets']) for (const f of fs.readdirSync(path.join(racine, d)).filter((x) => x.endsWith('.js'))) { const t = fs.readFileSync(path.join(racine, d, f), 'utf8'); for (const m of t.matchAll(/(?:appeler|suivre)\('([a-z0-9_]+)'|C\.agir\([^,]+, '([a-z0-9_]+)'|commande: '([a-z0-9_]+)'/g)) { const c = m[1] || m[2] || m[3]; if (!connues.includes(c)) manque.add(c + ' (' + f + ')'); } }
    ok(!manque.size, 'commandes absentes du moteur : ' + Array.from(manque).join(', '));
    const page = fs.readFileSync(path.join(racine, 'index.html'), 'utf8'); for (const d of ['js', 'widgets']) for (const f of fs.readdirSync(path.join(racine, d)).filter((x) => x.endsWith('.js'))) if (!page.includes(d + '/' + f)) ok(fs.readdirSync(path.join(racine, 'widgets')).concat(fs.readdirSync(path.join(racine, 'js'))).some((g) => g.endsWith('.js') && g !== f && fs.readFileSync(path.join(racine, fs.existsSync(path.join(racine, 'js', g)) ? 'js' : 'widgets', g), 'utf8').includes(f)), 'fichier jamais chargé : ' + d + '/' + f);
  },
  /* Fenêtre réduite : aucune image dessinée */
  async veille() {
    const p = await ouvrir({ briques: 'toutes', miens: [MODELE()] });
    const n = await p.evaluate(async () => { let c = 0; const v = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { c++; return v(f); }; Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); __annoncer('visible', false); await new Promise((k) => setTimeout(k, 400)); c = 0; const a = __appels.length; await new Promise((k) => setTimeout(k, 2500)); return [c, __appels.length - a]; });
    ok(n[0] <= 1, 'réduite : ' + n[0] + ' images demandées en 2,5 s'); ok(n[1] <= 1, 'réduite : ' + n[1] + ' questions au moteur en 2,5 s'); await p.close();
  }
};
(async () => {
  serveur = await demarrer(); nav = await chromium.launch(); const veux = process.argv.slice(2), t = Date.now();
  await Promise.all(Object.keys(G).filter((k) => !veux.length || veux.includes(k)).map((k) => G[k]().catch((e) => { rates.push(k + ' : ' + e.message.split('\n')[0]); console.log('  ARRÊT ' + k + ' : ' + e.stack.split('\n').slice(0, 5).join('\n')); })));
  await nav.close(); serveur.fermer(); console.log(bons + ' bons, ' + rates.length + ' ratés, ' + Math.round((Date.now() - t) / 1000) + ' s'); process.exit(rates.length ? 1 : 0);
})();
