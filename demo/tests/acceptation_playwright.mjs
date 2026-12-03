// Tests d'ACCEPTATION de la démo en ligne (comme sur Vercel : site statique, aucun serveur).
// node demo/tests/acceptation_playwright.mjs <port> [dossier de captures]
// Le site doit être servi sur 127.0.0.1:<port> ; il est ouvert sous un nom « en ligne » (pas local).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const nbValider = (pg) => pg.evaluate(() => { const e = document.getElementById('nb-a-valider'); return Number(e.dataset.cible ?? e.textContent); });   // valeur finale, même pendant la montée
const { chromium, devices } = require('playwright');

const port = process.argv[2], captures = process.argv[3] || null;
const HOTE = 'jarvis-demo.test', BASE = `http://${HOTE}:${port}`;
const etapes = [], erreurs = [];
const ok = (nom, vrai, detail = '') => { etapes.push({ nom, ok: !!vrai, detail: String(detail).slice(0, 300) }); };

async function page(navigateur, appareil, nom) {
  const ctx = await navigateur.newContext(appareil);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => erreurs.push(`${nom} · ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push(`${nom} · console : ${m.text()}`); });
  return { ctx, p };
}
const pret = (p) => p.waitForFunction(() => window.__JARVIS && window.__JARVIS.pret, null, { timeout: 30000 });
const libre = async (p) => { await p.waitForTimeout(300); await p.waitForFunction(() => !window.__JARVIS.occupe, null, { timeout: 90000 }); await p.waitForTimeout(900); };
const deborde = (p) => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const messages = (p) => p.evaluate(() => [...document.querySelectorAll('#messages > *')].map((x) => x.textContent).join('\n'));
// V7 : les scénarios sont sur leur page (#/scenarios) ; un clic revient à la sphère et lance le scénario
const scenario = async (p, id) => { await p.evaluate(() => window.__V7.ouvrir('scenarios')); await p.waitForTimeout(300); await p.click(`[data-scenario="${id}"]`); };
const journalVivant = (p) => p.evaluate(() => window.__JARVIS.tableau.etat.journal.map((l) => `${l.acteur} · ${l.evenement}`).join('\n'));
const capturer = async (p, nom) => { if (captures) await p.screenshot({ path: `${captures}/${nom}.png` }); };

const SCENARIOS = ['simple', 'escalade', 'sensible', 'budget', 'proposition', 'import', 'nuit', 'garde', 'digestion', 'depot', 'correction', 'croisee'];
const BUDGET = (() => { const d = JSON.parse(require('node:fs').readFileSync(new URL('../donnees/demo.json', import.meta.url), 'utf8')); return d.budget.api_eur.toFixed(2).replace('.', ',') + ' €'; })();

(async () => {
  const nav = await chromium.launch({ args: [`--host-resolver-rules=MAP ${HOTE} 127.0.0.1`, '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const mac = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

  // ---- A1 · démarrage (V7 : une seule page centrale ; chat en bas, scénarios et « À valider » sur leurs pages) ----
  let { ctx, p } = await page(nav, mac, 'mac');
  await p.goto(BASE + '/index.html');
  await pret(p);
  await p.waitForTimeout(1200);
  const a1 = await p.evaluate(() => ({ moteur: window.__JARVIS.source.moteur, projets: [...document.querySelectorAll('#projet option')].map((o) => o.value),
    aValider: (document.getElementById('nb-a-valider').dataset.cible ?? document.getElementById('nb-a-valider').textContent), jaunes: window.__JARVIS.sphere.S.alertes.length,
    etat: document.getElementById('etat-texte').textContent, mode: window.__JARVIS.mode,
    badge: !document.getElementById('badge-demo').hidden, mois: document.getElementById('dep-mois').textContent }));
  ok('A1 démarrage : moteur, 3 projets, 3 à valider, sphère propre, mode démo',
    a1.moteur && ['Atelier', 'Veille', 'Coach'].every((x) => a1.projets.includes(x)) && a1.aValider === '3' && a1.jaunes === 0
      && a1.etat === 'Veille' && a1.mode === 'demo' && a1.badge && a1.mois === BUDGET, JSON.stringify(a1));
  await capturer(p, 'mac-00-accueil');

  // ---- A2 · question simple (et A8 : la vague parcourt TOUTE la sphère, propage, garde les notes en orange) ----
  await p.fill('#question', 'Quel prix pour une tasse ?');
  await p.press('#question', 'Enter');
  const vague = await p.waitForFunction(() => window.__JARVIS.sphere.S.vague, null, { timeout: 10000 }).then(() => true).catch(() => false);
  const etiquettes = await p.waitForFunction(() => document.querySelectorAll('#etiquettes > *').length, null, { timeout: 30000 }).then((h) => h.jsonValue()).catch(() => 0);
  await libre(p);
  const a8 = await p.evaluate((etiquettes) => ({ etiquettes,
    trace: [...document.querySelectorAll('#messages > *')].map((x) => x.textContent).join(' ').match(/(\d+) notes examinées · (\d+) notes retenues · (\d+) liens/) }), etiquettes);
  ok('A8 vague sur toute la sphère, propagation, notes retenues étiquetées',
    vague && a8.trace && Number(a8.trace[1]) >= 30 && Number(a8.trace[2]) >= 1 && a8.etiquettes >= 1, JSON.stringify(a8));
  let m = await messages(p);
  ok('A2 question simple : niveau 1, notes citées, dépense inchangée',
    /niveau 1/.test(m) && /Prix de revient des tasses|Grille des prix/.test(m) && (await p.textContent('#dep-mois')) === BUDGET, m.slice(-400));
  await capturer(p, 'mac-01-question');

  // ---- A3 · budget bloqué ----
  await scenario(p, 'budget');
  await libre(p);
  m = await messages(p);
  const jauge = await p.evaluate(() => ({ haut: document.getElementById('dep-barre').classList.contains('haut'), largeur: document.querySelector('#dep-barre b').style.width }));
  ok('A3 budget à 100 % : demande bloquée, compteur à 10 €, jauge pleine',
    /je bloque cette demande/i.test(m) && /plafond de 10 €/.test(m) && (await p.textContent('#dep-mois')) === '10,00 €' && jauge.haut && jauge.largeur === '100%', JSON.stringify(jauge));
  await capturer(p, 'mac-02-budget');

  // ---- A4 · nuit ----
  await scenario(p, 'nuit');
  await libre(p);
  const a4 = await p.evaluate(() => ({ n: Number(document.getElementById('nb-a-valider').dataset.cible ?? document.getElementById('nb-a-valider').textContent), jaunes: window.__JARVIS.sphere.S.alertes.length,
    scene: window.__JARVIS.holo.courant && window.__JARVIS.holo.courant.scene }));
  ok('A4 nuit : idées en jaune, plus de propositions, résumé affiché', a4.n > 3 && a4.jaunes >= 1 && a4.scene === 'resume_nuit', JSON.stringify(a4));
  await capturer(p, 'mac-03-nuit');

  // ---- A5 · refuser une proposition ----
  const avant = (await nbValider(p));
  await p.evaluate(() => window.__V7.ouvrir('a-valider')); await p.waitForTimeout(500);
  await p.click('#couche-corps .liste-page li:first-child button:not(.ok)');
  await p.waitForTimeout(800);
  await p.evaluate(() => window.__V7.fermer()); await p.waitForTimeout(300);
  const apres = (await nbValider(p));
  const journal = await journalVivant(p);
  ok('A5 refuser : une proposition de moins, notée au journal', apres === avant - 1 && /refusée/.test(journal), `${avant} → ${apres} · ${journal.slice(0, 200)}`);

  // ---- A6 · vue régions (activée dans Réglages, préférence « jarvis-vue-regions » ; V7 : plus de légende sur la sphère) ----
  await p.evaluate(() => localStorage.setItem('jarvis-vue-regions', '1'));
  await p.reload(); await pret(p); await p.waitForTimeout(1200);
  await p.evaluate(() => window.__JARVIS.demander('Carte des régions', { projet: 'Atelier' })); await libre(p);
  const a6 = await p.evaluate(() => ({ calque: !document.getElementById('calque-regions').hidden, legende: !!document.getElementById('legende-regions'),
    scene: window.__JARVIS.holo.courant && window.__JARVIS.holo.courant.scene, regions: window.__JARVIS.source.regions.length }));
  ok('A6 vue régions : calque, 10 régions, carte des régions, aucune légende sur la sphère', a6.calque && a6.regions === 10 && a6.scene === 'regions' && !a6.legende, JSON.stringify(a6));
  await capturer(p, 'mac-04-regions');
  ok('Mac : aucun débordement horizontal (accueil)', !(await deborde(p)));

  // ---- A9 · widget interactif : survol, clic, épingler ----
  await p.evaluate(() => window.__JARVIS.demander('Carte des régions', { projet: 'Atelier' }));
  await libre(p);
  const epingle = p.locator('button[aria-label^="Épingler"]');
  await epingle.click();
  const a9 = await epingle.getAttribute('aria-pressed');
  await p.locator('button[aria-label^="Cortex préfrontal"], button[aria-label^="Décisions"]').first().click();
  ok('A9 hologramme interactif : épinglé, une région cliquée', a9 === 'true', a9);

  // ---- A10 · garde d'écriture au niveau MAXIMUM (par défaut) : l'agent écrit, version gardée, revue du matin ----
  const n0 = (await nbValider(p));
  await scenario(p, 'garde');
  await libre(p);
  m = await messages(p);
  await p.waitForTimeout(500);
  const j10 = await journalVivant(p);
  ok('A10 agent sur une note de Kayd au niveau maximum : écrite (revue du matin), aucune proposition en plus',
    (await nbValider(p)) === n0 && /ecrire_revue|revue du matin|maximum/i.test(j10 + m), `${n0} → ${(await nbValider(p))} · ${j10.slice(0, 200)}`);

  // ---- A11 · démo / réel (V6 : dans Réglages ; en ligne, le réel tourne sur le PC) ----
  const r = await ctx.newPage();
  await r.goto(BASE + '/reglages.html'); await r.waitForFunction(() => window.__REGLAGES && window.__REGLAGES.pret, null, { timeout: 20000 });
  const a11 = await r.textContent('#mode-texte');
  ok('A11 démo / réel : en ligne, Réglages explique que le réel tourne sur le PC', /Démo/.test(a11) && /PC/.test(a11), a11);
  await r.close();

  // ---- A12 · digestion, dépôt de documents, correction de Kayd ----
  await scenario(p, 'digestion'); await libre(p);
  const dig = await p.evaluate(() => window.__JARVIS.holo.courant && window.__JARVIS.holo.courant.donnees.stats);
  await scenario(p, 'depot'); await libre(p);
  const dep = await p.evaluate(() => window.__JARVIS.holo.courant && window.__JARVIS.holo.courant.donnees.documents);
  await scenario(p, 'correction'); await libre(p);
  const cor = await p.evaluate(() => window.__JARVIS.holo.courant && window.__JARVIS.holo.courant.scene);
  ok('A12 digestion (200 conversations), dépôt (couverture 100 %), correction de Kayd (proposée)',
    dig && dig.conversations === 200 && dep && dep.length === 4 && dep.every((x) => x.couverture === 1) && cor === 'correction',
    JSON.stringify({ dig: dig && dig.notes, dep: dep && dep.map((x) => x.couverture), cor }));
  await capturer(p, 'mac-06-correction');
  await ctx.close();

  // ---- A7 · laboratoire ----
  ({ ctx, p } = await page(nav, { ...mac, acceptDownloads: true }, 'labo'));
  await p.goto(BASE + '/laboratoire.html');
  await p.waitForFunction(() => window.__LABO && window.__LABO.pret, null, { timeout: 60000 });
  await p.click('#carte-banc button.lancer');
  await p.waitForFunction(() => /scénarios réussis/.test(document.getElementById('carte-banc').textContent), null, { timeout: 60000 });
  const banc = await p.textContent('#carte-banc');
  await p.selectOption('#r-oubli-oubli', '0.01');
  await p.waitForTimeout(800);
  const telechargement = p.waitForEvent('download');
  await p.click('#exporter');
  const fichier = await (await telechargement).path();
  const json = JSON.parse(require('node:fs').readFileSync(fichier, 'utf8'));
  ok('A7 laboratoire : banc 30/30, réglage exporté en JSON', /30 \/ 30/.test(banc) && json.modifies.oubli === 0.01, JSON.stringify(json.modifies));
  await capturer(p, 'mac-05-laboratoire');
  ok('Laboratoire : aucun débordement horizontal', !(await deborde(p)));
  await ctx.close();

  // ---- Captures de chaque scénario : Mac et iPhone ; aucun débordement ----
  for (const [nomAppareil, appareil] of [['mac', mac], ['iphone', devices['iPhone 13']]]) {
    for (const [k, sc] of SCENARIOS.entries()) {
      ({ ctx, p } = await page(nav, appareil, `${nomAppareil}/${sc}`));
      await p.goto(BASE + '/index.html');
      await pret(p);
      await scenario(p, sc);
      await libre(p);
      const rep = await messages(p);
      ok(`${nomAppareil} · scénario ${sc} : JARVIS répond`, /JARVIS/.test(rep) && rep.length > 40);
      ok(`${nomAppareil} · scénario ${sc} : aucun débordement`, !(await deborde(p)));
      if (captures) {
        await p.waitForTimeout(300);
        await p.screenshot({ path: `${captures}/${nomAppareil}-scenario-${String(k + 1).padStart(2, '0')}-${sc}.png` });
      }
      await ctx.close();
    }
  }
  ({ ctx, p } = await page(nav, devices['iPhone 13'], 'iphone/labo'));
  await p.goto(BASE + '/laboratoire.html');
  await p.waitForFunction(() => window.__LABO && window.__LABO.pret, null, { timeout: 60000 });
  ok('iPhone · laboratoire : aucun débordement', !(await deborde(p)));
  if (captures) await p.screenshot({ path: `${captures}/iphone-laboratoire.png` });
  await ctx.close();
  await nav.close();
  console.log(JSON.stringify({ etapes, erreurs }));
})().catch((e) => { console.log(JSON.stringify({ etapes, erreurs: erreurs.concat(['exception : ' + e.message]) })); process.exit(0); });
