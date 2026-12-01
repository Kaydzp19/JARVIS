// Test navigateur V5 (lot 1) : interface générale SOBRE et lisible, sur ordinateur (1440 px) et iPhone (390 px).
// Règles : texte ≥ 16 px (titres ≥ 20 px), contraste ≥ 4,5:1, zones tactiles ≥ 44 px, aucun débordement horizontal,
// ≤ 7 éléments principaux par colonne, AUCUNE lueur ni effet de verre, AUCUN emoji visible, vocabulaire simple (sauf
// Laboratoire = mode Expert), et AUCUN élément scolaire dans la navigation générale.
// node demo/tests/v5_playwright.mjs <port> [dossier de captures]   → dernière ligne : {"etapes":[…], "erreurs":[…]}
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { mesurer } from './lisibilite.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const port = process.argv[2], captures = process.argv[3] || null;
const NOIRE = JSON.parse(readFileSync(new URL('../donnees/vocabulaire.json', import.meta.url), 'utf8')).mots.map((m) => m.technique);
export const SCOLAIRE = ['révision', 'revision', 'matière', 'chapitre', 'contrôle', 'séance', 'pronote', 'copie', 'cours', 'élève', 'réviseur'];
const PAGES = ['index.html', 'memoire.html', 'reve.html', 'journal.html', 'reglages.html', 'laboratoire.html', 'catalogue.html'];
const EXPERT = ['laboratoire.html'];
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
    const colonnes = [...document.querySelectorAll('.col, .grille')].filter(vu).map((c) => [...c.children].filter((x) => vu(x) && /^(ASIDE|SECTION)$/.test(x.tagName)).length);
    const nav = [...document.querySelectorAll('.nav-generale > a, .nav-generale summary')].map((a) => a.textContent.trim().toLowerCase());
    return { lueurs: lueurs.slice(0, 4), emojis: emojis.slice(0, 4), colonnes, nav };
  });
}

try {
  for (const [ecran, vp] of [['ordinateur', { width: 1440, height: 900 }], ['iphone', { width: 390, height: 844 }]]) {
    for (const page of PAGES) {
      const ctx = await b.newContext({ viewport: vp }), p = await ctx.newPage();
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
      noter(`${page} (${ecran}) : au plus 7 éléments par colonne`, s.colonnes.every((n) => n <= 7), JSON.stringify(s.colonnes));
      noter(`${page} (${ecran}) : navigation générale sans élément scolaire`, s.nav.length >= 7 && !scolaireNav.length, s.nav.join(', '));
      if (captures) await p.screenshot({ path: `${captures}/apres-${page.replace('.html', '')}-${ecran}.jpg`, type: 'jpeg', quality: 72 });
      await ctx.close();
    }
  }
} catch (e) {
  noter('exception', false, e.message);
} finally {
  await b.close();
  console.log(JSON.stringify({ etapes, erreurs }));
}
