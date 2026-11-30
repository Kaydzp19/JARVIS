// Test navigateur V3 (lots 1 et 2) : chaque page, sur ordinateur (1440 px) et iPhone (390 px), doit respecter :
// texte ≥ 16 px (titres ≥ 20 px), contraste ≥ 4,5:1, zones tactiles ≥ 44 px, aucun débordement horizontal,
// au plus 7 éléments principaux visibles par écran sans clic, et AUCUN mot technique de la liste noire visible.
// node demo/tests/v3_playwright.mjs <port> [dossier de captures]   → dernière ligne : {"etapes":[…], "erreurs":[…]}
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { mesurer } from './lisibilite.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const port = process.argv[2], captures = process.argv[3] || null;
const NOIRE = JSON.parse(readFileSync(new URL('../donnees/vocabulaire.json', import.meta.url), 'utf8')).mots.map((m) => m.technique);
export const PAGES = ['index.html', 'reviser.html', 'revisions.html', 'cours.html', 'progression.html', 'plus.html', 'journee.html', 'cerveau.html', 'laboratoire.html', 'catalogue.html'];
const PRINCIPAUX = '[data-principal], main > .carte, .labo > .carte, #page > .carte, .jr > .carte, #page > section, .colonne > section, .rev > section';
const etapes = [], erreurs = [];
const noter = (nom, ok, detail = '') => etapes.push({ nom, ok: !!ok, detail: String(detail).slice(0, 400) });
const b = await chromium.launch();

async function verifier(p, nom, ecran) {
  const m = await mesurer(p, { jargon: NOIRE });
  const principaux = await p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.height > 0 && r.top < innerHeight && r.bottom > 0 && s.display !== 'none' && s.visibility !== 'hidden' && !e.closest('[hidden]');
  }).length, PRINCIPAUX);
  const ok = !m.debordement && !m.petits.length && !m.contrastes.length && !m.cibles.length && !m.jargon.length && principaux <= 7;
  noter(`${nom} (${ecran})`, ok, JSON.stringify({ debordement: m.debordement, petits: m.petits.slice(0, 3), contrastes: m.contrastes.slice(0, 3),
    cibles: m.cibles.slice(0, 3), jargon: m.jargon, principaux }));
}

try {
  for (const [ecran, vp] of [['ordinateur', { width: 1440, height: 900 }], ['iphone', { width: 390, height: 844 }]]) {
    for (const page of PAGES) {
      const ctx = await b.newContext({ viewport: vp }), p = await ctx.newPage();
      p.on('pageerror', (e) => erreurs.push(`${page} : ${e.message}`));
      await p.goto(`http://127.0.0.1:${port}/${page}`);
      await p.waitForFunction(() => document.documentElement.dataset.hudPret === '1', null, { timeout: 20000 });
      await p.waitForTimeout(1500);
      await verifier(p, page, ecran);
      if (captures) await p.screenshot({ path: `${captures}/apres-${page.replace('.html', '')}-${ecran}.jpg`, type: 'jpeg', quality: 72 });
      if (page === 'journee.html' || page === 'revisions.html') {          // le texte calculé des onglets aussi
        for (const o of await p.$$eval('#onglets [role=tab], #onglets button', (x) => x.map((e) => e.dataset.page))) {
          await p.click(`#onglets [data-page="${o}"]`); await p.waitForTimeout(400);
          const m = await mesurer(p, { jargon: NOIRE });
          noter(`${page}#${o} (${ecran}) : vocabulaire et taille`, !m.jargon.length && !m.petits.length, JSON.stringify({ jargon: m.jargon, petits: m.petits.slice(0, 3) }));
        }
      }
      await ctx.close();
    }
  }
  // parcours : Réviser (un contrôle est avancé → une ligne + Annuler) et Cours (5 vues, cours déposé)
  for (const [ecran, vp] of [['ordinateur', { width: 1440, height: 900 }], ['iphone', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp }), p = await ctx.newPage();
    p.on('pageerror', (e) => erreurs.push(`parcours : ${e.message}`));
    await p.goto(`http://127.0.0.1:${port}/reviser.html`);
    await p.waitForFunction(() => window.__REVISER && window.__REVISER.pret);
    await p.locator('summary', { hasText: 'Essayer un changement' }).click();
    await p.click('text=Essai : le contrôle de physique est avancé');
    const ligne = await p.textContent('#changements');
    noter(`Réviser (${ecran}) : contrôle avancé → réorganisé et expliqué en une ligne`, /contrôle est avancé/.test(ligne), ligne.slice(0, 200));
    if (captures) await p.screenshot({ path: `${captures}/apres-reviser-changement-${ecran}.jpg`, type: 'jpeg', quality: 72 });
    await p.click('text=Annuler ce changement');
    noter(`Réviser (${ecran}) : Annuler`, /annulé/.test(await p.textContent('#changements')));
    let m = await mesurer(p, { jargon: NOIRE });
    noter(`Réviser (${ecran}) après essai : lisible`, !m.petits.length && !m.contrastes.length && !m.cibles.length && !m.debordement, JSON.stringify(m.cibles.slice(0, 2)));
    await p.goto(`http://127.0.0.1:${port}/cours.html`);
    await p.waitForFunction(() => window.__COURS && window.__COURS.pret);
    for (const v of ['explication', 'fiche', 'schemas', 'carte', 'questions']) {
      await p.click(`[data-vue="${v}"]`); await p.waitForTimeout(300);
      m = await mesurer(p, { jargon: NOIRE });
      noter(`Cours (${ecran}) : vue ${v} lisible`, !m.petits.length && !m.contrastes.length && !m.cibles.length && !m.debordement && !m.jargon.length,
        JSON.stringify({ p: m.petits.slice(0, 2), c: m.cibles.slice(0, 2), j: m.jargon }));
      if (captures && ['fiche', 'carte', 'schemas'].includes(v)) await p.screenshot({ path: `${captures}/apres-cours-${v}-${ecran}.jpg`, type: 'jpeg', quality: 72, fullPage: v !== 'fiche' });
    }
    await p.goto(`http://127.0.0.1:${port}/progression.html`);
    await p.waitForFunction(() => window.__PROGRESSION && window.__PROGRESSION.pret);
    const tp = await p.textContent('#page');
    noter(`Progression (${ecran}) : prêt à X % présenté comme une estimation, maîtrise, courbe`, /\d+ %/.test(tp) && /estimation/i.test(tp) && /maîtrisé|en cours|à revoir/.test(tp)
      && (await p.locator('.pg-courbe svg polyline').count()) === 1, tp.slice(0, 160));
    if (captures) await p.screenshot({ path: `${captures}/apres-progression-${ecran}.jpg`, type: 'jpeg', quality: 72, fullPage: true });
    await p.goto(`http://127.0.0.1:${port}/cours.html`);
    await p.waitForFunction(() => window.__COURS && window.__COURS.pret);
    await p.click('text=Essai : déposer un cours');
    await p.waitForTimeout(800);
    const fiche = await p.locator('#cv-fiche-imprimable .cv-bloc').count(), refus = await p.locator('.cv-alerte', { hasText: 'Note refusée' }).count();
    noter(`Cours (${ecran}) : un cours déposé devient fiche + carte + questions`, fiche >= 5 && !refus, `${fiche} blocs, refus ${refus}`);
    await p.locator('.cv-source').first().click();
    noter(`Cours (${ecran}) : un clic sur une source montre le passage`, await p.locator('#cv-passage').isVisible());
    await ctx.close();
  }
  // le mode Expert montre les noms techniques, seulement dans le Laboratoire
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${port}/laboratoire.html`);
  await p.waitForFunction(() => document.documentElement.dataset.hudPret === '1');
  await Promise.all([p.waitForNavigation(), p.check('#hud-expert')]);
  await p.waitForFunction(() => document.documentElement.dataset.hudPret === '1'); await p.waitForTimeout(1500);
  const m = await mesurer(p, { jargon: NOIRE });
  noter('mode Expert : les noms techniques reviennent dans le Laboratoire', m.jargon.length > 0, m.jargon.join(', '));
  await p.uncheck('#hud-expert').catch(() => {});
  await ctx.close();
} catch (e) {
  noter('exception', false, e.message);
} finally {
  await b.close();
  console.log(JSON.stringify({ etapes, erreurs }));
}
