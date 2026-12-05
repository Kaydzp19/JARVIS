// Écrans aux quatre tailles (iPhone 390×844, tablette 768×1024, PC 1440×900 et 1920×1080), en français puis en anglais :
// pas de défilement horizontal, pas de texte coupé, pas de majuscules forcées, cibles tactiles ≥ 44 px sur iPhone,
// aucune erreur dans la console. Avec un dossier en argument : enregistre les captures.
import fs from 'node:fs';
import path from 'node:path';
import { serveur, playwright, ouvrir, verifier, RACINE } from './commun.mjs';

const dossier = process.argv[2] || null;
if (dossier) fs.mkdirSync(dossier, { recursive: true });
const srv = await serveur();
const { chromium, devices } = playwright();
const nav = await chromium.launch();
const TAILLES = [
  ['iphone', { ...devices['iPhone 13'] }],
  ['tablette', { viewport: { width: 768, height: 1024 }, hasTouch: true }],
  ['pc', { viewport: { width: 1440, height: 900 } }],
  ['grand', { viewport: { width: 1920, height: 1080 } }],
];
// Données de TEST (tests/fixtures, jamais publiées), importées par le bouton « Importer » comme le ferait une personne.
const FIXTURE = path.join(RACINE, 'tests', 'fixtures', 'config_ecrans.json');
const ROUTES = [['accueil', ''], ['projet', '#/projet/projet-test'], ['projet_vide', '#/projet/projet-vide'], ['widget_vide', '#/widget/mesure-vide'], ['indisponible', '#/module/voix'],
  ['editeur', '#/editeur/widget'], ['reglages', '#/reglages?ouvrir=apparence'], ['a_valider', '#/a_valider'], ['module', '#/module/planificateur'],
  ['catalogue', '#/catalogue']];
const bilan = [];

async function controler(page, nom, mobile) {
  const r = await page.evaluate((mob) => {
    const pb = [];
    const de = document.scrollingElement;
    if (de.scrollWidth > innerWidth + 1) pb.push(`défilement horizontal (${de.scrollWidth} > ${innerWidth})`);
    const couche = document.getElementById('couche');
    if (!couche.hidden && couche.scrollWidth > couche.clientWidth + 1) pb.push('défilement horizontal dans la page ouverte');
    const visibles = [...document.querySelectorAll('body *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.height && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.invisible, .evitement'); });
    for (const e of visibles) {
      const s = getComputedStyle(e);
      if (s.textTransform === 'uppercase' && e.textContent.trim()) pb.push('majuscules forcées : ' + e.textContent.trim().slice(0, 30));
      const texte = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (texte && e.tagName !== 'TEXTAREA' && e.scrollWidth > e.clientWidth + 2 && ['hidden', 'clip'].includes(s.overflowX)) pb.push('texte coupé : ' + e.textContent.trim().slice(0, 30));
      if (texte && s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 2) pb.push('texte tronqué : ' + e.textContent.trim().slice(0, 30));
      if (mob && e.matches('button, a[href], input:not([type=checkbox]):not([type=radio]):not(.invisible), select, summary, label.bouton')) {
        const b = e.getBoundingClientRect();
        if (b.height < 44 - 0.5) pb.push(`cible trop petite (${Math.round(b.width)}×${Math.round(b.height)}) : ${(e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30)}`);
      }
      if (mob && e.matches('input[type=checkbox], input[type=radio]')) {
        const l = e.closest('label'); const b = (l || e).getBoundingClientRect();
        if (b.height < 44 - 0.5) pb.push(`case trop petite (${Math.round(b.height)}) : ${(l ? l.textContent : '').trim().slice(0, 30)}`);
      }
    }
    return [...new Set(pb)];
  }, mobile);
  return r.map((x) => `${nom} : ${x}`);
}

let echecs = [];
try {
  for (const langue of ['fr', 'en']) {
    for (const [taille, ctx] of TAILLES) {
      const o = await ouvrir(nav, srv.url, { ctx, viewport: ctx.viewport });
      const { page } = o;
      if (langue === 'en') {
        await page.evaluate(() => { const e = window.__jarvis.etat, c = JSON.parse(JSON.stringify(e.cfg())); c.reglages.langue.langue = 'en'; e.appliquer(c, { cle: 'histo.modif', vars: {} }); });
        await page.waitForTimeout(400);
      }
      // version vide d'abord
      echecs.push(...await controler(page, `${langue}/${taille}/vide`, taille === 'iphone'));
      if (dossier) await page.screenshot({ path: path.join(dossier, `${langue}-${taille}-vide.png`) });
      // puis une configuration de test importée (projet vide, widget sans valeur, assistant)
      await page.evaluate(() => { location.hash = '#/reglages?ouvrir=echange'; }); await page.waitForTimeout(200);
      await page.locator('#couche input[data-importer]').setInputFiles(FIXTURE); await page.waitForTimeout(300);
      await page.evaluate(() => { document.getElementById('avis').hidden = true; }); // l'avis passager ne cache pas la capture
      if (langue === 'en') {
        await page.evaluate(() => { const e = window.__jarvis.etat, c = JSON.parse(JSON.stringify(e.cfg())); c.reglages.langue.langue = 'en'; e.appliquer(c, { cle: 'histo.modif', vars: {} }); });
        await page.waitForTimeout(300);
      }
      for (const [nom, route] of ROUTES) {
        await page.evaluate((r) => { if (r) location.hash = r; else history.replaceState(null, '', location.pathname); dispatchEvent(new HashChangeEvent('hashchange')); }, route);
        await page.waitForTimeout(350);
        echecs.push(...await controler(page, `${langue}/${taille}/${nom}`, taille === 'iphone'));
        if (dossier && (langue === 'fr' || ['accueil', 'editeur', 'projet', 'projet_vide', 'widget_vide', 'indisponible', 'reglages'].includes(nom))) await page.screenshot({ path: path.join(dossier, `${langue}-${taille}-${nom}.png`), fullPage: nom === 'accueil' });
      }
      if (o.erreurs.length) echecs.push(`${langue}/${taille} : console : ${o.erreurs.join(' | ')}`);
      bilan.push(`${langue}/${taille}`);
      await o.ctx.close();
    }
  }
  echecs = [...new Set(echecs)];
  verifier(!echecs.length, echecs.join('\n'));
  console.log(JSON.stringify({ ok: true, controles: bilan }));
} catch (e) {
  console.log(JSON.stringify({ ok: false, erreur: String(e.message || e) }));
  process.exitCode = 1;
} finally {
  await nav.close(); srv.fermer();
}
