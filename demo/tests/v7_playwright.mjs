// Test navigateur V7 : page unique à défilement, widgets-pages, conversation en bas — sur iPhone (390 px), portable
// (1440 px) et grand écran (1920 px). Vérifie : aucune barre, pas de champ au premier écran, budgets de mots, lisibilité
// (≥ 14 px, contraste ≥ 4,5 aussi sur la sphère, cibles ≥ 44 px, aucun débordement), sobriété (aucune lueur, aucun verre,
// aucun emoji, aucune MAJUSCULE forcée), sphère fixe qui réagit au défilement et reste visible en bas, chaque widget qui
// ouvre sa page (retour navigateur, Échap, flèche : même position), chat (12 %, « Revoir »), touche « / », bouton rond,
// clavier de l'iPhone (visualViewport), images par seconde, aucune ressource externe, mouvement réduit.
// node demo/tests/v7_playwright.mjs <port> [dossier de captures]   → dernière ligne : {"etapes":[…], "erreurs":[…]}
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { mesurer } from './lisibilite.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const port = process.argv[2], captures = process.argv[3] || null, BASE = `http://127.0.0.1:${port}`;
const NOIRE = JSON.parse(readFileSync(new URL('../donnees/vocabulaire.json', import.meta.url), 'utf8')).mots.map((m) => m.technique);
export const SCOLAIRE = /révision|revision|matière|chapitre|contrôle|séance|pronote|copie|cours|élève|réviseur/i;
const ECRANS = [['iphone', 390, 844], ['portable', 1440, 900], ['grand', 1920, 1080]];
const FOND_SPHERE = [20, 36, 52];       // fond derrière les cartes translucides : la sphère (≈ 97e centile de ses pixels)
const etapes = [], erreurs = [];
const noter = (nom, ok, detail = '') => etapes.push({ nom, ok: !!ok, detail: String(detail).slice(0, 400) });
const b = await chromium.launch();

/** Texte : sobriété, casse, « (s) », undefined, [[, emoji, doublons ; mots visibles à l'écran ; éléments fixes. */
async function inspecter(p) {
  return p.evaluate(() => {
    const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}⭐▶●★✅✓✗✕＋]/u;
    const vu = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0 && !e.closest('[hidden]'); };
    const lueurs = [], emojis = [], casse = [], defauts = [], fixes = [];
    let mots = 0;
    for (const e of document.querySelectorAll('body *')) {
      if (!vu(e) || e.closest('svg') || e.tagName === 'CANVAS') continue;
      const s = getComputedStyle(e);
      if (s.boxShadow !== 'none' || s.textShadow !== 'none' || (s.backdropFilter && s.backdropFilter !== 'none')) lueurs.push(e.tagName + '.' + e.className);
      if (s.textTransform === 'uppercase' || parseFloat(s.letterSpacing) > 0.021 * parseFloat(s.fontSize)) casse.push(e.tagName + '.' + e.className);
      if (s.position === 'fixed') fixes.push(e.id || e.className);
    }
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const e = n.parentElement, t = n.nodeValue.trim();
      if (!t || !e || ['SCRIPT', 'STYLE'].includes(e.tagName) || !vu(e) || +getComputedStyle(e).opacity < 0.05) continue;
      if (EMO.test(t)) emojis.push(t.slice(0, 30));
      if (/\(s\)|undefined|\[\[|NaN/.test(t) || /\b(\p{L}{3,})\s+\1\b/iu.test(t)) defauts.push(t.slice(0, 50));
      const r = e.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) mots += t.split(/\s+/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
    }
    return { lueurs: lueurs.slice(0, 4), emojis: emojis.slice(0, 4), casse: casse.slice(0, 4), defauts: defauts.slice(0, 4), fixes: [...new Set(fixes)], mots,
      barres: document.querySelectorAll('nav, .nav-generale, [role=navigation]').length };
  });
}

async function lisible(p, nom, ecran, opts = {}) {
  const m = await mesurer(p, { jargon: opts.expert ? [] : NOIRE, min: 14, minTitre: 18, fond: FOND_SPHERE });
  noter(`${nom} (${ecran}) : lisible (≥ 14 px, contraste ≥ 4,5 sur la sphère, cibles ≥ 44 px, aucun débordement)`,
    !m.debordement && !m.petits.length && !m.contrastes.length && !m.cibles.length,
    JSON.stringify({ d: m.debordement, p: m.petits.slice(0, 3), c: m.contrastes.slice(0, 3), t: m.cibles.slice(0, 3) }));
  if (!opts.expert) noter(`${nom} (${ecran}) : mots simples`, !m.jargon.length, m.jargon.join(', '));
  const s = await inspecter(p);
  noter(`${nom} (${ecran}) : sobre (aucune lueur, aucun verre, aucun emoji, casse normale, aucun « (s) », doublon ni undefined)`,
    !s.lueurs.length && !s.emojis.length && !s.casse.length && !s.defauts.length, JSON.stringify(s));
  return s;
}

const pret = (p) => p.waitForFunction(() => window.__JARVIS && window.__JARVIS.pret && window.__V7 && window.__V7.accueil, null, { timeout: 30000 });
const bas = (p) => p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const aller = async (p, f) => { await p.evaluate((f) => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), f); await p.waitForTimeout(1300); };

async function pageCentrale(ecran, l, h) {
  const ctx = await b.newContext({ viewport: { width: l, height: h } }), p = await ctx.newPage();
  const externes = [];
  p.on('pageerror', (e) => erreurs.push(`centrale ${ecran} : ${e.message}`));
  p.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) externes.push(r.url()); });
  await p.goto(`${BASE}/index.html`);
  await pret(p);
  await p.waitForTimeout(2200);
  const pc = l >= 900;

  // ---- premier écran ----
  const s0 = await lisible(p, 'page centrale 0 %', ecran);
  noter(`page centrale (${ecran}) : aucune barre (ni latérale, ni en bas, ni menu)`, s0.barres === 0
    && s0.fixes.every((f) => /entete|centre|aller-chat|couche/.test(f)), JSON.stringify(s0.fixes));
  const premier = await p.evaluate(() => ({ champ: Math.round(document.getElementById('question').getBoundingClientRect().top),
    widgets: [...document.querySelectorAll('#s-essentiel .w')].map((w) => [w.id, Math.round(w.getBoundingClientRect().bottom)]) }));
  noter(`page centrale (${ecran}) : le champ « Écrire à JARVIS » n'est pas au premier écran`, premier.champ >= h, premier.champ);
  noter(`page centrale (${ecran}) : premier écran ≤ ${pc ? 70 : 45} mots`, s0.mots <= (pc ? 70 : 45), s0.mots);
  if (pc) noter(`page centrale (${ecran}) : l'essentiel tient au premier écran sans défiler`, premier.widgets.every(([, y]) => y <= h), JSON.stringify(premier.widgets));
  const anat = await p.evaluate(() => [...document.querySelectorAll('#defile .w')].map((w) => {
    const r = w.getBoundingClientRect(), mots = (w.innerText.match(/[\p{L}\p{N}]+/gu) || []).length;
    const ligne = w.querySelector('.ligne'), ml = ligne ? (ligne.textContent.match(/[\p{L}\p{N}]+/gu) || []).length : 0;
    return { id: w.id || w.getAttribute('aria-label'), ok: w.getAttribute('role') === 'button' && w.tabIndex === 0 && /^Ouvrir /.test(w.getAttribute('aria-label') || '')
      && r.height >= 44 && !!w.querySelector('svg.fleche') && !!w.dataset.route, mots, ml, lignes: [...w.querySelectorAll('.lignes li')].map((li) => (li.innerText.match(/[\p{L}\p{N}]+/gu) || []).length) };
  }));
  const mauvais = anat.filter((w) => !w.ok || w.ml > 8 || (!w.lignes.length && w.mots > 15 && !/radar/i.test(w.id)) || w.lignes.some((n) => n > 10));
  noter(`widgets (${ecran}) : carte entière cliquable (rôle bouton, « Ouvrir … », ≥ 44 px, flèche), ligne ≤ 8 mots, carte ≤ 15 mots`, anat.length >= 15 && !mauvais.length, JSON.stringify(mauvais.slice(0, 3)));
  if (captures) await p.screenshot({ path: `${captures}/centrale-${ecran}-000.jpg`, type: 'jpeg', quality: 72 });

  // ---- défilement : sphère fixe, qui réagit, toujours visible ; cartes qui apparaissent ; im/s ----
  const centre0 = await p.evaluate(() => JSON.stringify(document.getElementById('centre').getBoundingClientRect()));
  const fps = await p.evaluate(async () => {
    let n = 0, fin = false; const t0 = performance.now(), max = document.documentElement.scrollHeight - innerHeight;
    const compter = () => { n++; if (!fin) requestAnimationFrame(compter); }; requestAnimationFrame(compter);
    await new Promise((r) => { const pas = () => { const k = (performance.now() - t0) / 2000; scrollTo(0, max * Math.min(1, k)); if (k < 1) requestAnimationFrame(pas); else r(); }; pas(); });
    fin = true; return Math.round(n / ((performance.now() - t0) / 1000));
  });
  noter(`défilement (${ecran}) : ≥ ${pc ? 50 : 30} images par seconde`, fps >= (pc ? 50 : 30), fps);
  for (const f of [0.25, 0.5, 0.75, 1]) {
    await aller(p, f);
    await lisible(p, `page centrale ${f * 100} %`, ecran);
    if (captures) await p.screenshot({ path: `${captures}/centrale-${ecran}-${String(f * 100).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 72 });
  }
  const sph = await p.evaluate(() => { const S = window.__JARVIS.sphere.S, r = document.getElementById('centre').getBoundingClientRect();
    return { echelle: +S.sph.scale.x.toFixed(3), cible: S.defil.cible, centre: JSON.stringify(r), visible: r.height > 150 && +getComputedStyle(document.getElementById('centre')).opacity > 0.9 }; });
  noter(`sphère (${ecran}) : fixe pendant le défilement`, sph.centre === centre0, `${centre0} → ${sph.centre}`);
  noter(`sphère (${ecran}) : réagit au défilement (échelle 1 → 0,75)`, sph.cible === 1 && Math.abs(sph.echelle - 0.75) < 0.03, JSON.stringify(sph));
  noter(`sphère (${ecran}) : visible tout en bas`, sph.visible, JSON.stringify(sph));
  const apparues = await p.evaluate(() => [...document.querySelectorAll('#defile .w')].filter((w) => w.classList.contains('a-venir')).length);
  noter(`cartes (${ecran}) : toutes apparues une fois parcourues`, apparues === 0, apparues);
  const projets = await p.evaluate(() => document.querySelectorAll('#projets-sections .projet').length);
  noter(`projets (${ecran}) : une section par projet`, projets >= 4, projets);
  const noyau = await p.evaluate(() => ['s-essentiel', 's-memoire', 's-reglages'].map((id) => document.getElementById(id).innerText).join(' '));
  const sco = noyau.match(SCOLAIRE);
  noter(`séparation (${ecran}) : aucun mot scolaire hors de la section du projet séparé`, !sco, sco && noyau.slice(Math.max(0, sco.index - 40), sco.index + 40));

  // ---- chaque widget ouvre sa page ; retour à la même position (flèche, Échap, retour du navigateur) ----
  const routes = await p.evaluate(() => [...new Set([...document.querySelectorAll('#defile [data-route]')].map((x) => x.dataset.route))]);
  const ratees = [];
  for (const [k, r] of routes.entries()) {
    await p.evaluate((r) => { const w = document.querySelector(`#defile [data-route="${CSS.escape(r)}"]`); w.scrollIntoView({ block: 'center' }); }, r);
    await p.waitForTimeout(150);
    const y0 = await p.evaluate(() => scrollY);
    await p.click(`#defile [data-route="${r}"]`, { position: { x: 12, y: 12 } });
    await p.waitForTimeout(r.startsWith('projet/R') || r === 'reglages' ? 1500 : 500);
    const o = await p.evaluate(() => ({ hash: decodeURIComponent(location.hash), visible: !document.getElementById('couche').hidden, titre: document.getElementById('couche-titre').textContent,
      contenu: document.getElementById('couche-corps').children.length, pause: window.__JARVIS.sphere.S.enPause, opacite: +getComputedStyle(document.getElementById('centre')).opacity }));
    if (k === 0 && captures) await p.screenshot({ path: `${captures}/page-systeme-${ecran}.jpg`, type: 'jpeg', quality: 72 });
    if (k < 3) await lisible(p, `page « ${r} »`, ecran);
    const mode = ['retour', 'echap', 'fleche'][k % 3];
    if (mode === 'retour') await p.goBack(); else if (mode === 'echap') await p.keyboard.press('Escape'); else await p.click('#couche-retour');
    await p.waitForTimeout(400);
    const f = await p.evaluate(() => ({ hash: location.hash, cache: document.getElementById('couche').hidden, y: scrollY, pause: window.__JARVIS.sphere.S.enPause }));
    if (!(o.hash === '#/' + r && o.visible && o.titre && o.contenu && o.pause && o.opacite < 0.3 && f.cache && !f.hash && Math.abs(f.y - y0) <= 2 && !f.pause)) ratees.push({ r, mode, o, f, y0 });
  }
  noter(`pages (${ecran}) : chaque widget ouvre sa page (#/nom, sphère à 25 % en pause) et le retour garde la position`, routes.length >= 15 && !ratees.length,
    `${routes.length} routes · ` + JSON.stringify(ratees.slice(0, 2)));
  // une adresse directe ouvre la page ; la flèche revient à la page centrale
  await p.goto(`${BASE}/index.html#/journal`); await pret(p); await p.waitForTimeout(800);
  const direct = await p.evaluate(() => ({ visible: !document.getElementById('couche').hidden, titre: document.getElementById('couche-titre').textContent }));
  await p.click('#couche-retour'); await p.waitForTimeout(300);
  noter(`pages (${ecran}) : une adresse #/journal ouvre la page directement`, direct.visible && direct.titre === 'Journal' && await p.evaluate(() => document.getElementById('couche').hidden), JSON.stringify(direct));

  // ---- touche « / » et bouton rond ----
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400);
  const rond = await p.evaluate(() => !document.getElementById('aller-chat').hidden);
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press('/'); await p.waitForTimeout(900);
  const slash = await p.evaluate(() => { const r = document.getElementById('question').getBoundingClientRect(); return document.activeElement.id === 'question' && r.bottom <= innerHeight && r.top >= 0; });
  noter(`conversation (${ecran}) : la touche « / » descend au champ et le sélectionne`, slash);
  await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0); }); await p.waitForTimeout(400);
  await p.click('#aller-chat'); await p.waitForTimeout(900);
  const parRond = await p.evaluate(() => { const r = document.getElementById('question').getBoundingClientRect(); return document.activeElement.id === 'question' && r.bottom <= innerHeight; });
  const rondCache = await p.evaluate(() => document.getElementById('aller-chat').hidden);
  noter(`conversation (${ecran}) : bouton rond de 44 px visible en haut, il mène au champ puis se cache`, rond && parRond && rondCache, JSON.stringify({ rond, parRond, rondCache }));

  // ---- clavier de l'iPhone : le champ reste au-dessus (visualViewport) ----
  if (!pc) {
    await p.evaluate(() => window.__V7.ajusterClavier(320)); await p.waitForTimeout(300);
    const cl = await p.evaluate(() => { const r = document.getElementById('formulaire').getBoundingClientRect(); return { haut: Math.round(r.top), bas: Math.round(r.bottom), limite: innerHeight - 320 }; });
    noter(`conversation (${ecran}) : le champ n'est jamais caché par le clavier`, cl.bas <= cl.limite + 1 && cl.haut > 40, JSON.stringify(cl));
    await p.evaluate(() => window.__V7.ajusterClavier(0));
  }

  // ---- écrire : on descend, les sections passent à 12 %, « Revoir les widgets » les ramène ----
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
  const hauteurs = () => p.evaluate(() => ['s-essentiel', 's-memoire', 's-projets', 's-reglages'].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().height)).join(','));
  const h0 = await hauteurs();
  await p.fill('#question', 'Quel prix pour une tasse ?'); await p.press('#question', 'Enter');
  await p.waitForTimeout(800);
  const chat = await p.evaluate(() => ({ actif: document.body.classList.contains('chat-actif'), op: ['s-essentiel', 's-memoire', 's-projets', 's-reglages'].map((id) => +getComputedStyle(document.getElementById(id)).opacity),
    y: scrollY, max: document.documentElement.scrollHeight - innerHeight, revoir: !document.getElementById('revoir').hidden }));
  noter(`conversation (${ecran}) : écrire descend tout en bas (≤ 600 ms) et passe les sections à 12 %`, chat.actif && chat.op.every((o) => Math.abs(o - 0.12) < 0.02) && chat.max - chat.y <= 4 && chat.revoir, JSON.stringify(chat));
  noter(`conversation (${ecran}) : la hauteur des sections ne change pas`, (await hauteurs()) === h0, `${h0} → ${await hauteurs()}`);
  await p.waitForFunction(() => !window.__JARVIS.occupe, null, { timeout: 30000 }); await p.waitForTimeout(800);
  const bulles = await p.evaluate(() => { const u = document.querySelector('#messages .m.u .tx'), j = [...document.querySelectorAll('#messages .m.j .tx')].pop(), m = document.getElementById('messages').getBoundingClientRect();
    return { droite: u && u.getBoundingClientRect().right > m.left + m.width * 0.6, gauche: j && j.getBoundingClientRect().left < m.left + 8, sphere: document.getElementById('centre').getBoundingClientRect().height > 120 }; });
  noter(`conversation (${ecran}) : bulles (moi à droite, JARVIS à gauche), sphère visible au-dessus`, bulles.droite && bulles.gauche && bulles.sphere, JSON.stringify(bulles));
  if (captures) await p.screenshot({ path: `${captures}/chat-${ecran}.jpg`, type: 'jpeg', quality: 72 });
  await lisible(p, 'conversation', ecran);
  const holo = await p.evaluate(() => { const h = document.querySelector('.holo:not([hidden])'); if (!h) return null; const r = h.getBoundingClientRect(), c = document.getElementById('chat').getBoundingClientRect();
    return { dessus: +getComputedStyle(document.getElementById('centre')).zIndex > +getComputedStyle(document.getElementById('defile')).zIndex, chevauche: r.bottom > c.top + 2 }; });
  noter(`hologramme (${ecran}) : posé sur la sphère, au-dessus des cartes, jamais sous le chat`, holo && holo.dessus && !holo.chevauche, JSON.stringify(holo));
  if (captures && holo) await p.screenshot({ path: `${captures}/hologramme-${ecran}.jpg`, type: 'jpeg', quality: 72 });
  await p.click('#revoir'); await p.waitForTimeout(900);
  const revu = await p.evaluate(() => ({ actif: document.body.classList.contains('chat-actif'), op: +getComputedStyle(document.getElementById('s-essentiel')).opacity, y: scrollY }));
  noter(`conversation (${ecran}) : « Revoir les widgets » les ramène`, !revu.actif && revu.op > 0.95, JSON.stringify(revu));
  // remonter à la main les ramène aussi
  await p.focus('#question'); await p.fill('#question', 'x'); await p.waitForTimeout(900); await p.fill('#question', '');
  await p.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.3)); await p.waitForTimeout(400);
  noter(`conversation (${ecran}) : remonter à la main ramène les widgets`, !(await p.evaluate(() => document.body.classList.contains('chat-actif'))));
  noter(`page centrale (${ecran}) : aucune ressource externe`, !externes.length, externes.slice(0, 3).join(' '));
  await ctx.close();
}

async function mouvementReduit() {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }), p = await ctx.newPage();
  p.on('pageerror', (e) => erreurs.push(`réduit : ${e.message}`));
  await p.goto(`${BASE}/index.html`); await pret(p); await p.waitForTimeout(800);
  await aller(p, 1);
  const r = await p.evaluate(() => ({ cachees: document.querySelectorAll('.a-venir').length, echelle: window.__JARVIS.sphere.S.sph.scale.x }));
  noter('mouvement réduit : aucune carte cachée, sphère immobile au défilement', r.cachees === 0 && Math.abs(r.echelle - 1) < 0.01, JSON.stringify(r));
  await ctx.close();
}

async function pagesExpert(ecran, l, h) {
  for (const page of ['reglages.html', 'laboratoire.html', 'catalogue.html']) {
    const ctx = await b.newContext({ viewport: { width: l, height: h } }), p = await ctx.newPage();
    p.on('pageerror', (e) => erreurs.push(`${page} : ${e.message}`));
    await p.goto(`${BASE}/${page}`);
    await p.waitForFunction(() => document.documentElement.dataset.coquille === 'prete', null, { timeout: 20000 });
    await p.waitForTimeout(2200);
    const s = await lisible(p, page, ecran, { expert: page !== 'reglages.html' });
    noter(`${page} (${ecran}) : aucune barre`, s.barres === 0, s.barres);
    if (captures) await p.screenshot({ path: `${captures}/${page.replace('.html', '')}-${ecran}.jpg`, type: 'jpeg', quality: 72 });
    await ctx.close();
  }
}

try {
  for (const [ecran, l, h] of ECRANS) { await pageCentrale(ecran, l, h); await pagesExpert(ecran, l, h); }
  await mouvementReduit();
} catch (e) {
  noter('exception', false, e.message);
} finally {
  await b.close();
  console.log(JSON.stringify({ etapes, erreurs }));
}
