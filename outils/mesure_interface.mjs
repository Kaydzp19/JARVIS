// Mesure de l'INTERFACE (V6, lot 0) : pour chaque page et chaque taille d'écran, ce que l'œil voit.
// node outils/mesure_interface.mjs <port> <pages séparées par des virgules> [dossier de captures]
// Dernière ligne de sortie : JSON { mesures: [{page, ecran, …}], erreurs: [...] }. Lancé par outils/mesure_interface.py.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [port, listePages, captures] = [process.argv[2], process.argv[3], process.argv[4] || null];
export const ECRANS = [['iphone', 390, 844], ['portable', 1440, 900], ['grand', 1920, 1080]];
const erreurs = [], mesures = [];

function mesurerPage() {
  const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}⭐▶●★✅✓✗✕＋]/u;
  const vu = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.05 && r.width > 0 && r.height > 0 && !e.closest('[hidden],[aria-hidden="true"],dialog:not([open])'); };
  const textes = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const p = n.parentElement, t = n.nodeValue.replace(/\s+/g, ' ').trim();
    if (!t || !p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION)$/.test(p.tagName) || !vu(p)) continue;
    textes.push([p, t]);
  }
  const tout = textes.map(([, t]) => t).join(' ');
  const mots = (tout.match(/[\p{L}\p{N}’']+/gu) || []).length;
  const phrases = textes.flatMap(([, t]) => t.split(/[.!?;:·]\s+|\s—\s/)).map((x) => (x.match(/[\p{L}\p{N}’']+/gu) || []).length);
  const parents = new Set(textes.map(([p]) => p));
  const coupes = [], majuscules = [], espaces = [];
  for (const e of parents) {
    if (e.getBoundingClientRect().width <= 1) continue;          // texte réservé aux lecteurs d'écran
    const s = getComputedStyle(e), fs = parseFloat(s.fontSize) || 16, ls = s.letterSpacing === 'normal' ? 0 : parseFloat(s.letterSpacing);
    const coupe = (s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1)
      || (/(hidden|clip)/.test(s.overflowX + s.overflow) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)
      || (s.webkitLineClamp && s.webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 2);
    if (coupe) coupes.push(e.textContent.trim().slice(0, 40));
    if (s.textTransform === 'uppercase') majuscules.push(e.textContent.trim().slice(0, 30));
    if (ls > 0.02 * fs + 0.01) espaces.push(e.textContent.trim().slice(0, 30));
  }
  const suspension = textes.filter(([, t]) => /…$/.test(t) && !/^(Chargement|Calcul)/.test(t)).map(([, t]) => t.slice(0, 40));
  const interdits = textes.filter(([, t]) => /\(s\)|undefined|\[\[(?:!|ok|non|\+|>|o|lune|soleil|\*|x|micro|envoyer|projet)\]\]|\bNaN\b/.test(t)).map(([, t]) => t.slice(0, 40));
  const emojis = textes.filter(([, t]) => EMO.test(t)).map(([, t]) => t.slice(0, 20));
  const lignes = [...document.querySelectorAll('li')].filter(vu);
  const doublons = lignes.filter((li, i) => i && li.previousElementSibling === lignes[i - 1] && li.textContent.trim() && li.textContent.trim() === lignes[i - 1].textContent.trim()).map((li) => li.textContent.trim().slice(0, 40));
  const cliquables = [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[role=button],[tabindex]:not([tabindex="-1"])')].filter(vu).length;
  const petits = [...parents].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16 && !e.closest('svg')).map((e) => e.textContent.trim().slice(0, 30));
  return { mots, plus_longue_phrase: Math.max(0, ...phrases), cliquables, hauteur_ecrans: Math.round(10 * document.documentElement.scrollHeight / innerHeight) / 10,
    coupes: coupes.slice(0, 8), nb_coupes: coupes.length, suspension: suspension.slice(0, 6), majuscules: majuscules.length, exemples_majuscules: majuscules.slice(0, 4),
    espacement: espaces.length, emojis: emojis.slice(0, 4), interdits: interdits.slice(0, 6), doublons: doublons.slice(0, 4),
    petits: petits.length, exemples_petits: petits.slice(0, 4), debordement: document.documentElement.scrollWidth > innerWidth + 1 };
}

const b = await chromium.launch();
try {
  for (const page of listePages.split(',')) {
    for (const [ecran, l, h] of ECRANS) {
      const ctx = await b.newContext({ viewport: { width: l, height: h } }), p = await ctx.newPage();
      p.on('pageerror', (e) => erreurs.push(`${page} (${ecran}) : ${e.message}`));
      await p.goto(`http://127.0.0.1:${port}/${page}`);
      await p.waitForFunction(() => document.documentElement.dataset.coquille === 'prete' || (window.__REV && window.__REV.pret) || (window.__LABO && window.__LABO.pret), null, { timeout: 20000 }).catch(() => {});
      await p.waitForTimeout(2000);
      const m = await p.evaluate(mesurerPage);
      mesures.push({ page, ecran, ...m });
      if (captures) await p.screenshot({ path: `${captures}/${page.replace(/\//g, '-').replace('.html', '')}-${ecran}.jpg`, type: 'jpeg', quality: 70 });
      await ctx.close();
    }
  }
} catch (e) {
  erreurs.push('exception : ' + e.message);
} finally {
  await b.close();
}
console.log(JSON.stringify({ mesures, erreurs }));
