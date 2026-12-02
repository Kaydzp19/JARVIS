// Test navigateur de la page MA JOURNÉE (données FICTIVES) : node demo/tests/journee_playwright.mjs <port> [dossier de captures]
// Dernière ligne de sortie : {"etapes":[{nom, ok, detail}], "erreurs":[...]}
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const port = process.argv[2], captures = process.argv[3] || null, base = `http://127.0.0.1:${port}/reglages.html`;
const etapes = [], erreurs = [];
const noter = (nom, ok, detail = '') => etapes.push({ nom, ok: !!ok, detail: String(detail).slice(0, 300) });
const capturer = async (p, nom) => { if (captures) await p.screenshot({ path: `${captures}/${nom}.jpg`, type: 'jpeg', quality: 70 }); };
const navigateur = await chromium.launch();
// V6 : les vues sont des sections repliables de Réglages ; on ouvre la section voulue.
const onglet = async (p, id) => { await p.evaluate((x) => window.__REGLAGES.ouvrir(x), id); await p.waitForTimeout(250); };
const texte = (p) => p.evaluate(() => [...document.querySelectorAll('#page details[data-vue][open] .corps')].map((x) => x.textContent).join(' '));

try {
  const ctx = await navigateur.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
  p.on('pageerror', (e) => erreurs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await p.goto(base); await p.waitForFunction(() => window.__REGLAGES && window.__REGLAGES.pret, null, { timeout: 20000 });
  await onglet(p, 's-apparence'); await onglet(p, 'briefing');
  let t = await texte(p);
  noter('J1 briefing : forme, veille, avis médical', /Forme moyenne/.test(t) && /Veille/.test(t) && /avis médical/.test(t));
  noter('J2 briefing en « Monsieur »', /Monsieur/.test(t));
  await p.selectOption('#ton', 'tutoiement'); t = await texte(p);
  noter('J3 ton réglable (tutoiement sobre)', !/Monsieur/.test(t));
  await p.selectOption('#ton', 'monsieur');
  await capturer(p, 'journee-briefing');
  await onglet(p, 'sante'); t = await texte(p);
  noter('J4 santé : 6 groupes musculaires, séance, avis', (await p.$$('.jauge')).length >= 6 && /Repos actif|Séance du jour/.test(t) && /avis médical/.test(t));
  await capturer(p, 'journee-sante');
  await onglet(p, 'sommeil'); t = await texte(p);
  noter('J5 fenêtre du rêve jusqu’à 05:45 au plus tard', /05:45/.test(t) && /23:55/.test(t), t.slice(0, 200));
  await onglet(p, 'notifications');
  await p.click('text=Passer en mode Sommeil'); await p.click('button:text-is("urgent")'); await p.click('button:text-is("sensible (donnée privée)")');
  t = await texte(p);
  noter('J6 silence pendant le sommeil', /En attente : 2/.test(t), t.slice(0, 200));
  await p.click('text=Sortir du mode Sommeil'); t = await texte(p);
  noter('J7 au réveil : un seul résumé, sensible masqué', /2 notifications? pendant la nuit/.test(t) && !/7,5/.test(t));
  await onglet(p, 'garde');
  await p.click('text=Un agent complète'); await p.click('text=(ne-pas-toucher)');
  t = await texte(p);
  noter('J8 garde maximum : écrite + revue du matin ; ne-pas-toucher refusé', /ecrire_revue/.test(t) && /refuser/.test(t) && /revue du matin : 1/.test(t), t.slice(-300));
  await p.click('#s-expert button:text-is("Annuler")'); t = await texte(p);
  noter('J9 annuler en un clic', /\(annulée\)/.test(t));
  await onglet(p, 'assistant');
  const n = await p.$$eval('.etape', (x) => x.length);
  await p.locator('.etape input[type=checkbox]').first().check();
  await p.locator('.etape').first().locator('button:text-is("Tester")').click();
  t = await texte(p);
  noter('J10 premier lancement : 15 autorisations, test simulé, étape suivante', n === 15 && /1 \/ 15/.test(t) && /simulé/.test(t), `${n}`);
  await capturer(p, 'journee-assistant');
  await onglet(p, 'scenarios'); await p.waitForTimeout(1500); t = await texte(p);
  noter('J11 trois scénarios rejouables', /Une journée/.test(t) && /Une nuit de rêve/.test(t) && /Déposé : photo-cahier-p1.jpg/.test(t));
  await capturer(p, 'journee-scenarios');
  noter('J12 manifeste PWA', (await p.getAttribute('link[rel=manifest]', 'href')) === 'manifest.webmanifest');
  await ctx.close();

  const tel = await navigateur.newContext({ ...devices['iPhone 13'] }), q = await tel.newPage();
  q.on('pageerror', (e) => erreurs.push(e.message));
  await q.goto(base + '#sante'); await q.waitForSelector('.jauge', { timeout: 20000 });
  const deb = await q.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  noter('J13 iPhone : aucun débordement horizontal', !deb);
  await capturer(q, 'journee-iphone');
  await tel.close();
} catch (e) {
  noter('exception', false, e.message);
} finally {
  await navigateur.close();
  console.log(JSON.stringify({ etapes, erreurs }));
}
