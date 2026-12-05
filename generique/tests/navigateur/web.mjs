// Version web (W2, W4) dans un vrai navigateur, servie comme en ligne (seul interface/, avec la CSP de vercel.json) :
// départ vraiment vide (rien d'écrit avant une action), aucune requête vers un autre domaine, chaque « pas encore
// disponible » montre sa raison, « Essayer » ne donne jamais de réponse fictive, persistance après rechargement,
// export complet → tout effacer → import identique (fichier rangé compris), hors ligne après la première visite.
import fs from 'node:fs';
import path from 'node:path';
import { serveur, playwright, ouvrir, verifier, RACINE } from './commun.mjs';

const FR = JSON.parse(fs.readFileSync(path.join(RACINE, 'interface', 'i18n', 'fr.json'), 'utf8'));
const T = (k) => { if (!(k in FR)) throw new Error('clé absente : ' + k); return FR[k]; };
const DONNEES = path.join(RACINE, 'tests', 'fixtures');
const srv = await serveur();
const { chromium } = playwright();
const nav = await chromium.launch();
const mesures = {};
// la marque « déjà effacé » (jarvis-generique-vide) n'est pas une donnée : elle empêche seulement le retour des données fictives
const etatStockage = (page) => page.evaluate(async () => ({
  local: Object.keys(localStorage).filter((k) => k !== 'jarvis-generique-vide').length,
  bases: (await indexedDB.databases()).map((d) => d.name),
}));
const B = (page, cle) => page.locator('#couche').getByRole('button', { name: T(cle), exact: true }).first();

let o;
try {
  o = await ouvrir(nav, srv.url);
  const { page, ctx } = o;
  const origine = new URL(srv.url).origin, ailleurs = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(origine) && !/^(data|blob):/.test(u)) ailleurs.push(u); });
  await page.reload(); await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret);
  await page.waitForTimeout(1500); // la sphère se construit après le premier affichage

  // 1. Départ vide : 3 actions guidées, aucun projet, widget ni note, et RIEN d'écrit dans le navigateur.
  const c0 = await page.evaluate(() => { const e = window.__jarvis.etat; return { cfg: e.cfg(), don: e.don() }; });
  verifier(c0.cfg.projets.length + c0.cfg.widgets.filter((w) => !w.base).length + c0.cfg.assistants.length + c0.don.notes.length === 0, 'aucun projet, widget, assistant ni note');
  verifier(await page.locator('#actions .action').count() === 3, 'trois actions guidées');
  verifier(await page.locator('#sections [data-projet], #page .carte-zone:not([data-base])').count() === 0, 'accueil vide (cadres de base seulement)');
  verifier(await page.locator('#rappel').isHidden(), 'pas de rappel tant que rien n\'existe');
  const s0 = await etatStockage(page);
  verifier(s0.local === 0 && s0.bases.length === 0, 'stockage vide au départ : ' + JSON.stringify(s0));
  verifier(c0.cfg.reglages.langue.langue === 'fr' && c0.cfg.reglages.apparence.nom_assistant === 'JARVIS', 'défauts : langue, thème, nom');

  // 2. Aucune requête vers un autre domaine au chargement.
  verifier(ailleurs.length === 0, 'requêtes vers un autre domaine : ' + ailleurs.join(' '));

  // 3. Chaque « pas encore disponible » montre sa raison.
  const raisons = [['#/module/voix', 'module.voix.indisponible'], ['#/module/mails', 'module.mails.indisponible'],
    ['#/module/veille', 'module.veille.indisponible'], ['#/module/controle_pc', 'module.controle_pc.indisponible'],
    ['#/module/agenda', 'module.agenda.indisponible'], ['#/module/briefing', 'module.briefing.indisponible'],
    ['#/services', 'services.en_ligne.indisponible'], ['#/catalogue', 'base.depense.indisponible'],
    ['#/reglages?ouvrir=notifications', 'reglages.notifications.indisponible']];
  for (const [route, cle] of raisons) {
    await page.evaluate((r) => { location.hash = r; }, route); await page.waitForTimeout(150);
    const z = page.locator(`#couche [data-indisponible="${cle}"]`);
    verifier(await z.count() === 1, 'carte « pas encore disponible » : ' + route);
    const txt = await z.innerText();
    verifier(txt.includes(T('indisponible.titre')) && txt.includes(T(cle)), 'raison affichée : ' + route);
    if (route.startsWith('#/module/')) verifier(await page.locator('#couche').getByRole('button', { name: T('module.accepter_activer') }).count() === 0, 'aucune activation possible : ' + route);
  }
  verifier((await etatStockage(page)).local === 0, 'regarder ne crée rien');
  await page.evaluate(() => { history.replaceState(null, '', location.pathname); dispatchEvent(new HashChangeEvent('hashchange')); });

  // 4. Un projet et un assistant, créés par l'interface ; « Essayer » ne renvoie jamais de réponse fictive.
  await page.locator('#actions [data-action="projet"]').click();
  await page.locator('#couche .action').first().click();
  await page.locator('#couche [data-champ="projet.nom"] input').fill('Projet web');
  await B(page, 'pas.aller_resume').click(); await B(page, 'pas.enregistrer').click(); await page.waitForTimeout(200);
  const pid = await page.evaluate(() => window.__jarvis.etat.cfg().projets[0].id);
  await page.locator('#couche [data-liste="projet.assistants"]').getByRole('button', { name: T('app.creer'), exact: true }).click();
  await page.locator('#couche [data-champ="assistant.nom"] input').fill('Aide');
  await B(page, 'pas.aller_resume').click();
  await B(page, 'pas.essayer').click(); await page.waitForTimeout(150);
  const essai = page.locator('#couche [data-essai="sans_ia"]');
  verifier(await essai.count() === 1 && (await essai.innerText()).includes(T('apercu.assistant.sans_ia')), '« Essayer » dit qu\'aucune IA n\'est branchée');
  verifier(await page.locator('#couche .apercu pre').count() === 0, 'aucune réponse fictive');
  await B(page, 'pas.enregistrer').click(); await page.waitForTimeout(200);

  // 5. Dépôt d'un PDF : rangé tel quel ; rappel d'export ; persistance après rechargement.
  await page.evaluate((p) => { location.hash = '#/projet/' + p; }, pid); await page.waitForTimeout(200);
  await page.locator(`#couche input[data-depot="${pid}"]`).setInputFiles(path.join(DONNEES, 'document_fictif.pdf'));
  await page.waitForTimeout(400);
  verifier(await page.locator(`#couche [data-fichiers="${pid}"] [data-fichier="document_fictif.pdf"]`).count() === 1, 'PDF rangé');
  const s1 = await etatStockage(page);
  verifier(s1.local === 1 && s1.bases.length === 1, 'enregistré dans le navigateur seulement après une action : ' + JSON.stringify(s1));
  await page.evaluate(() => { history.replaceState(null, '', location.pathname); dispatchEvent(new HashChangeEvent('hashchange')); });
  await page.waitForTimeout(200);
  verifier(await page.locator('#rappel').isVisible(), 'rappel d\'export visible');
  verifier((await page.locator('#rappel').innerText()).includes(T('rappel.texte')), 'texte du rappel');
  const avant = await page.evaluate(() => JSON.stringify({ c: window.__jarvis.etat.cfg(), d: window.__jarvis.etat.don() }));
  await page.reload(); await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret);
  const apresRecharge = await page.evaluate(() => JSON.stringify({ c: window.__jarvis.etat.cfg(), d: window.__jarvis.etat.don() }));
  verifier(apresRecharge === avant, 'tout est là après rechargement');

  // 6. Exporter tout → tout effacer (avec confirmation) → importer : identique, fichier rangé compris.
  await page.evaluate(() => { location.hash = '#/reglages?ouvrir=echange'; }); await page.waitForTimeout(200);
  const [tele] = await Promise.all([page.waitForEvent('download'), B(page, 'echange.exporter_tout').click()]);
  const fichierExport = await tele.path();
  const exporte = JSON.parse(fs.readFileSync(fichierExport, 'utf8'));
  verifier(exporte.format === 'jarvis-generique-tout' && Object.keys(exporte.fichiers).length === 1, 'un seul fichier : configuration, données et fichier rangé');
  const reference = await page.evaluate(() => JSON.stringify({ c: window.__jarvis.etat.cfg(), d: window.__jarvis.etat.don() }));
  const pdf = fs.readFileSync(path.join(DONNEES, 'document_fictif.pdf'), 'latin1');
  await B(page, 'echange.effacer').click();
  verifier((await page.locator('#couche [data-confirmer-effacer]').innerText()).includes(T('echange.effacer_confirmer')), 'confirmation claire');
  await B(page, 'echange.effacer_oui').click(); await page.waitForTimeout(400);
  const s2 = await etatStockage(page);
  verifier(s2.local === 0 && s2.bases.length === 0, 'tout effacé du navigateur : ' + JSON.stringify(s2));
  await page.evaluate(() => { location.hash = '#/reglages?ouvrir=echange&n=2'; }); await page.waitForTimeout(200);
  await page.locator('#couche input[data-importer]').setInputFiles(fichierExport); await page.waitForTimeout(600);
  const apres = await page.evaluate(() => JSON.stringify({ c: window.__jarvis.etat.cfg(), d: window.__jarvis.etat.don() }));
  verifier(apres === reference, 'identique après export → effacer → import');
  const contenu = await page.evaluate(async (id) => { const { lire } = await import('./js/fichiers.js'); const b = await lire(id); return b ? new Uint8Array(await b.arrayBuffer()).reduce((s, x) => s + String.fromCharCode(x), '') : null; },
    JSON.parse(apres).d.fichiers[0].id);
  verifier(contenu === pdf, 'le fichier rangé revient à l\'identique');

  // 7. Hors ligne après la première visite (service worker) : l'application s'ouvre et les données sont là.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
  await ctx.setOffline(true);
  await page.reload(); await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret, null, { timeout: 20000 });
  verifier((await page.evaluate(() => window.__jarvis.etat.cfg().projets.length)) === 1, 'hors ligne : l\'application et les données sont là');
  const caches = await page.evaluate(async () => { const out = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });
  verifier(caches.every((p) => !/jarvis-sauvegarde|api\//.test(p)), 'le cache ne garde que les fichiers de l\'application');
  await ctx.setOffline(false);
  mesures.cache = caches.length;

  verifier(o.erreurs.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e)).length === 0, 'aucune erreur dans la console : ' + o.erreurs.join(' | '));
  console.log(JSON.stringify({ ok: true, ...mesures }));
} catch (e) {
  console.log(JSON.stringify({ ok: false, erreur: String(e.message || e), console: o ? o.erreurs : [] }));
  process.exitCode = 1;
} finally {
  await nav.close(); srv.fermer();
}
