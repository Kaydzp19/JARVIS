// Test navigateur V6 : interface lisible, sphère fixe, vue d'ensemble — sur iPhone (390 px), portable (1440 px) et grand
// écran (1920 px). Règles : texte ≥ 16 px (titres ≥ 20 px), contraste ≥ 4,5:1, zones tactiles ≥ 44 px, aucun débordement,
// aucune lueur ni verre, aucun emoji, mots simples (sauf Laboratoire et Catalogue = mode Expert), navigation à 6 pages sans
// élément scolaire. Accueil : sphère immobile au défilement, widgets importants qui sortent, chat qui efface les widgets.
// node demo/tests/v6_playwright.mjs <port> [dossier de captures]   → dernière ligne : {"etapes":[…], "erreurs":[…]}
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { mesurer } from './lisibilite.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const port = process.argv[2], captures = process.argv[3] || null;
const NOIRE = JSON.parse(readFileSync(new URL('../donnees/vocabulaire.json', import.meta.url), 'utf8')).mots.map((m) => m.technique);
export const SCOLAIRE = ['révision', 'revision', 'matière', 'chapitre', 'contrôle', 'séance', 'pronote', 'copie', 'cours', 'élève', 'réviseur'];
const PAGES = ['index.html', 'conversation.html', 'projets.html', 'memoire.html', 'reve.html', 'journal.html', 'reglages.html', 'laboratoire.html', 'catalogue.html'];
const EXPERT = ['laboratoire.html', 'catalogue.html'];
const ECRANS = [['iphone', 390, 844], ['portable', 1440, 900], ['grand', 1920, 1080]];
const etapes = [], erreurs = [];
const noter = (nom, ok, detail = '') => etapes.push({ nom, ok: !!ok, detail: String(detail).slice(0, 400) });
const b = await chromium.launch();

async function sobriete(p) {
  return p.evaluate(() => {
    const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}⭐▶●★✅✓✗✕＋]/u;
    const vu = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !e.closest('[hidden]'); };
    const lueurs = [], emojis = [];
    for (const e of document.querySelectorAll('body *')) {
      if (!vu(e) || e.closest('svg') || e.tagName === 'CANVAS') continue;
      const s = getComputedStyle(e);
      if (s.boxShadow !== 'none' || s.textShadow !== 'none' || (s.backdropFilter && s.backdropFilter !== 'none')) lueurs.push(e.tagName + '.' + e.className);
    }
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) if (n.parentElement && vu(n.parentElement) && EMO.test(n.nodeValue)) emojis.push(n.nodeValue.trim().slice(0, 30));
    const nav = [...document.querySelectorAll('.nav-generale a')].map((a) => (a.getAttribute('aria-label') || '').toLowerCase());
    return { lueurs: lueurs.slice(0, 4), emojis: emojis.slice(0, 4), nav };
  });
}

async function accueil(ecran, l, h) {
  const ctx = await b.newContext({ viewport: { width: l, height: h } }), p = await ctx.newPage();
  p.on('pageerror', (e) => erreurs.push(`accueil ${ecran} : ${e.message}`));
  await p.goto(`http://127.0.0.1:${port}/index.html`);
  await p.waitForFunction(() => window.__JARVIS && window.__JARVIS.pret && window.__V6 && window.__V6.accueil, null, { timeout: 30000 });
  await p.waitForTimeout(800);
  const champ = await p.evaluate(() => { const r = document.getElementById('question').getBoundingClientRect(), nav = document.querySelector('.nav-generale').getBoundingClientRect();
    const bas = nav.top > innerHeight / 2 ? nav.top : innerHeight; return { haut: Math.round(r.top), bas: Math.round(r.bottom), limite: Math.round(bas) }; });
  noter(`accueil (${ecran}) : le champ « Écrire à JARVIS » est visible dès l'ouverture`, champ.haut > 0 && champ.bas <= champ.limite, JSON.stringify(champ));
  const avant = await p.evaluate(() => { const r = document.getElementById('centre').getBoundingClientRect(); return [r.top, r.left, r.width, r.height]; });
  // on descend jusqu'aux sections des projets (au moins 800 px)
  await p.evaluate(() => { const s = document.getElementById('secondaires'), e = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--entete')) || 60;
    window.scrollTo(0, Math.max(800, s.getBoundingClientRect().top + scrollY - e)); }); await p.waitForTimeout(500);
  const apres = await p.evaluate(() => { const r = document.getElementById('centre').getBoundingClientRect(); return [r.top, r.left, r.width, r.height]; });
  noter(`accueil (${ecran}) : la sphère reste à la même place en défilant`, JSON.stringify(avant) === JSON.stringify(apres), `${avant} → ${apres}`);
  const partis = await p.evaluate(() => [...document.querySelectorAll('.ecran1 .widget')].every((w) => w.getBoundingClientRect().bottom < 70 || Number(getComputedStyle(w).opacity) < 0.1));
  noter(`accueil (${ecran}) : les widgets importants sortent en défilant`, partis);
  const projets = await p.evaluate(() => document.querySelectorAll('.projet-widget').length);
  noter(`accueil (${ecran}) : une section par projet en descendant`, projets >= 4, projets);
  if (captures) await p.screenshot({ path: `${captures}/accueil-defile-${ecran}.jpg`, type: 'jpeg', quality: 70 });
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.fill('#question', 'Quel prix pour une tasse ?'); await p.press('#question', 'Enter');
  await p.waitForTimeout(1200);
  const chat = await p.evaluate(() => document.body.classList.contains('chat-ouvert')
    && [...document.querySelectorAll('.ecran1 .widget')].every((w) => getComputedStyle(w).visibility === 'hidden' || Number(getComputedStyle(w).opacity) < 0.1)
    && getComputedStyle(document.getElementById('messages')).display !== 'none');
  noter(`accueil (${ecran}) : écrire ouvre le chat et efface les widgets`, chat);
  await p.waitForFunction(() => !window.__JARVIS.occupe, null, { timeout: 30000 });
  if (captures) await p.screenshot({ path: `${captures}/accueil-chat-${ecran}.jpg`, type: 'jpeg', quality: 70 });
  const sphereVisible = await p.evaluate(() => { const r = document.getElementById('centre').getBoundingClientRect(); return r.height > 150 && r.bottom > 0; });
  noter(`accueil (${ecran}) : la sphère reste visible pendant le chat`, sphereVisible);
  await p.click('#chat-fermer'); await p.waitForTimeout(400);
  const retour = await p.evaluate(() => !document.body.classList.contains('chat-ouvert') && getComputedStyle(document.querySelector('.ecran1 .widget')).visibility === 'visible');
  noter(`accueil (${ecran}) : la fermeture ramène les widgets`, retour);
  await ctx.close();
}

try {
  for (const [ecran, l, h] of ECRANS) {
    for (const page of PAGES) {
      const ctx = await b.newContext({ viewport: { width: l, height: h } }), p = await ctx.newPage();
      p.on('pageerror', (e) => erreurs.push(`${page} : ${e.message}`));
      await p.goto(`http://127.0.0.1:${port}/${page}`);
      await p.waitForFunction(() => document.documentElement.dataset.coquille === 'prete', null, { timeout: 20000 });
      await p.waitForTimeout(2200);
      const m = await mesurer(p, { jargon: EXPERT.includes(page) ? [] : NOIRE }), s = await sobriete(p);
      const scolaireNav = s.nav.filter((t) => SCOLAIRE.some((x) => t.includes(x)));
      noter(`${page} (${ecran}) : lisible`, !m.debordement && !m.petits.length && !m.contrastes.length && !m.cibles.length,
        JSON.stringify({ d: m.debordement, p: m.petits.slice(0, 3), c: m.contrastes.slice(0, 3), t: m.cibles.slice(0, 3) }));
      noter(`${page} (${ecran}) : sobre (aucune lueur, aucun verre, aucun emoji)`, !s.lueurs.length && !s.emojis.length, JSON.stringify({ l: s.lueurs, e: s.emojis }));
      noter(`${page} (${ecran}) : mots simples`, !m.jargon.length, m.jargon.join(', '));
      noter(`${page} (${ecran}) : navigation à 6 pages, sans élément scolaire`, s.nav.length === 6 && !scolaireNav.length, s.nav.join(', '));
      if (captures) await p.screenshot({ path: `${captures}/${page.replace('.html', '')}-${ecran}.jpg`, type: 'jpeg', quality: 72 });
      await ctx.close();
    }
    await accueil(ecran, l, h);
  }
} catch (e) {
  noter('exception', false, e.message);
} finally {
  await b.close();
  console.log(JSON.stringify({ etapes, erreurs }));
}
