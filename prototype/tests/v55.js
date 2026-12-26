/* =====================================================================
   Tests de la V5.5 (Playwright + serveur local), environ une minute.
     node prototype/tests/v55.js              tout, en parallèle
     node prototype/tests/v55.js ecrans       une seule partie
   Parties : fluidite, ecrans, pages, petite, accueil, conversation, captures
   Points 1 à 5 de la V5.5. Données inventées, aucun appel réseau, aucune IA.
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const demarrer = require('./serveur.js'), { audit, PAGES } = require('./audit.js');
const RACINE = path.join(__dirname, '..'), PORT = 8129, ADRESSE = 'http://127.0.0.1:' + PORT + '/';
/* Les écrans demandés. Zoom Windows : la fenêtre a moins de pixels, et chaque pixel compte plus (3e nombre). */
const ECRANS = [[900, 600], [960, 1080], [1366, 768], [1280, 720, 1.5], [1536, 864, 1.25], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160]];
let navigateur, reussites = 0; const echecs = [], sorties = {};
async function passe(p, ms) { for (let i = 0; i < 3; i++) await p.clock.fastForward(Math.ceil(ms / 3)); await p.clock.runFor(40); }

function partie(nom) {
  const l = sorties[nom] = [];
  const ok = (cond, texte) => { l.push((cond ? '  ✔ ' : '  ✘ ') + texte); if (cond) reussites++; else echecs.push(nom + ' : ' + texte); };
  const page = async (w = 1440, h = 900, o = {}) => {
    const c = await navigateur.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: o.dpr || 1, reducedMotion: o.reduit ? 'reduce' : 'no-preference' }), p = await c.newPage();
    p.on('console', m => { if (m.type() === 'error') ok(false, 'console : ' + m.text().slice(0, 200)); });
    p.on('pageerror', e => ok(false, 'erreur : ' + String(e.stack).slice(0, 260)));
    p.on('request', r => { const u = r.url(); if (!/^(data|blob):/.test(u) && !u.startsWith(ADRESSE)) ok(false, 'appel réseau externe : ' + u); });
    if (o.avant) await p.addInitScript(o.avant);
    if (!o.vraie) await p.clock.install({ time: new Date('2026-12-25T10:12:00') });
    await p.goto(ADRESSE); if (o.vraie) await p.waitForTimeout(900); else { await p.evaluate(() => JARVIS.sphereVue.qualite('minimale')); await passe(p, 1200); }
    p.aller = async a => { await p.evaluate(a => { if (a) JARVIS.naviguer(a); else { JARVIS.allerAccueil(); window.scrollTo(0, 0); } }, a); await passe(p, 700); };
    p.ecrire = async (t, ms) => { if (await p.evaluate(() => JARVIS.vue() !== 'conversation')) { await p.keyboard.press('/'); await passe(p, 300); } await p.fill('#chat-champ', t); await p.keyboard.press('Enter'); await passe(p, ms || 1700); return p.dernier(); };
    p.dernier = () => p.evaluate(() => { const c = JARVIS.donnees().conversation, m = c[c.length - 1]; return m ? { texte: m.texte, ia: m.ia || null, refus: !!m.refusLocal, actions: (m.actions || []).map(a => a.texte), exemples: m.exemples || [] } : null; });
    p.ia = () => p.evaluate(() => Object.assign({}, JARVIS.donnees().ia));
    return p;
  };
  return { ok, page };
}

/* ---------------- 1. Fluidité ---------------- */
async function fluidite() {
  const { ok, page } = partie('fluidité');
  // a) Au repos, la sphère se dessine à chaque image de l'écran
  const p = await page(1440, 900, { vraie: true });
  const r = await p.evaluate(async () => { JARVIS.sphereVue.qualite('minimale'); await new Promise(o => setTimeout(o, 700)); let n = 0, fin = performance.now() + 2500; window.__mesures = []; await new Promise(o => { (function f(t) { n++; if (t < fin) requestAnimationFrame(f); else o(); })(performance.now()); }); const d = window.__mesures.length; window.__mesures = null; return { n, d }; });
  ok(r.d >= r.n * 0.97 && r.n > 40, 'au repos, la sphère est dessinée à chaque image de l’écran : ' + r.d + ' sur ' + r.n);
  // b) Onglet caché : rien
  const c = await p.evaluate(async () => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise(o => setTimeout(o, 300)); window.__mesures = []; await new Promise(o => setTimeout(o, 700)); const n = window.__mesures.length; window.__mesures = null; return n; });
  ok(c === 0, 'onglet caché : ' + c + ' dessin'); await p.context().close();
  // c) Plus aucune bride dans le code
  const code = f => fs.readdirSync(path.join(RACINE, f)).flatMap(x => fs.statSync(path.join(RACINE, f, x)).isDirectory() ? code(f + '/' + x) : /\.js$/.test(x) ? [f + '/' + x] : []);
  const brides = ['js', 'widgets'].flatMap(code).filter(f => /1000 \/ (10|15|20|24|30|60)\b|INTERVALLE_REPOS|fpsMax/.test(fs.readFileSync(path.join(RACINE, f), 'utf8'))); ok(!brides.length, 'aucune limite d’images dans le code ' + brides.join(' '));
  // d) Même vitesse à 60, 144 et 240 Hz : un faux écran donne le rythme
  const FAUX = () => { let file = [], id = 0, t = 1000; window.requestAnimationFrame = f => { file.push([++id, f]); return id; }; window.cancelAnimationFrame = i => { file = file.filter(x => x[0] !== i); }; window.__images = (hz, s) => { for (let n = Math.round(hz * s); n > 0; n--) { t += 1000 / hz; const l = file; file = []; l.forEach(x => x[1](t)); } }; };
  const tours = await Promise.all([60, 144, 240].map(async hz => { const q = await page(900, 600, { vraie: true, avant: FAUX }); const v = await q.evaluate(hz => { const s = JARVIS.sphereVue; s.qualite('minimale'); s.simuler(() => ({ fps: hz, dessin: 1, frequence: hz })); __images(hz, 1); const a = s.temps(); __images(hz, 4); const b = s.temps(); return { angle: b.lacet - a.lacet, temps: b.t - a.t, hz: s.frequence() }; }, hz); await q.context().close(); return v; }));
  ok(tours.every(v => Math.abs(v.angle - tours[0].angle) < Math.abs(tours[0].angle) * 0.03 && Math.abs(v.temps - 4) < 0.05), 'même vitesse à 60, 144 et 240 images/s : ' + tours.map(v => (v.angle * 57.3).toFixed(1) + '°').join(', ') + ' en 4 s');
  // e) Ordinateur faible : la qualité descend, se stabilise, puis remonte
  const q = await page(900, 600, { vraie: true, avant: FAUX });
  const g = await q.evaluate(() => { const s = JARVIS.sphereVue, l = []; let force = 0; s.qualite('auto'); s.surNiveau((n, nom) => l.push(nom)); const fps = [[24, 60, 60, 60], [60, 60, 60, 60]]; s.simuler(n => ({ fps: fps[force][n], dessin: fps[force][n] > 50 ? 4 : 30, frequence: 60 }));
    const bas = []; for (let i = 0; i < 90; i++) { __images(12, 1); bas.push(s.stats().nomNiveau); } const changements = l.length; force = 1; l.length = 0; for (let i = 0; i < 130; i++) __images(12, 1); return { debut: bas[4], changements, monte: l.slice(), fin: s.stats().nomNiveau }; });
  ok(g.debut !== 'pleine', 'ordinateur faible : la qualité baisse en moins de 5 s (' + g.debut + ')'); ok(g.changements <= 5, 'sans clignoter : ' + g.changements + ' changements en 90 s'); ok(g.fin === 'pleine', 'l’ordinateur redevient libre : elle remonte (' + g.fin + ')'); await q.context().close();
  // f) « fps »
  const f = await page(); ok(!(await f.locator('#fps').isVisible()), 'fps : caché au départ'); await f.keyboard.type('fps'); await passe(f, 300);
  const t = await f.locator('#fps').innerText(); ok(/^\d+\s*images\/s · écran \d+ Hz · qualité \w+/.test(t.replace(/\n/g, ' ')), 'taper « fps » sur l’accueil l’affiche : « ' + t.replace(/\n/g, ' ') + ' »');
  await f.ecrire('fps'); ok(!(await f.locator('#fps').isVisible()), '« fps » dans la conversation le cache'); await f.ecrire('fps'); await f.reload(); await passe(f, 900); ok(await f.locator('#fps').isVisible(), 'le choix est retenu');
  await f.context().close();
}

/* ---------------- 2. Tous les écrans d'ordinateur ---------------- */
/* La sphère : entière, dans la fenêtre, et rien dessus */
const spherelibre = () => { const c = JARVIS.cadreAccueil(), z = [], W = document.documentElement.clientWidth; if (c.cy - c.R < -1 || c.cx - c.R < 0 || c.cx + c.R > W || c.cy + c.R > innerHeight) z.push('coupée');
  document.querySelectorAll('[data-widget], #resume, #dlg-etat, #dlg-barre, #fil, #dlg-saisie, #historique, .sel-menu, #entete > * > *, #annonces > *').forEach(e => { const q = e.getBoundingClientRect(), s = getComputedStyle(e); if (!q.width || !q.height || s.visibility === 'hidden' || e.matches('.sr')) return; if ((e.dataset.widget || e.id === 'resume') && c.compact && document.body.classList.contains('defile')) return; /* il passe sous l'en-tête */ const x = Math.max(q.left, Math.min(c.cx, q.right)), y = Math.max(q.top, Math.min(c.cy, q.bottom)); if (Math.hypot(x - c.cx, y - c.cy) < c.R * 0.99) z.push('sous ' + (e.id || e.className)); });
  if (document.documentElement.scrollWidth > innerWidth) z.push('défilement horizontal'); return { z, R: Math.round(c.R) }; };
async function ecrans(w, h, dpr) {
  const nom = w + '×' + h + (dpr ? ' (zoom ' + dpr * 100 + ' %)' : ''), { ok, page } = partie('écran ' + nom), p = await page(w, h, { dpr });
  await p.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' }).catch(() => {});
  const voir = async (quoi, ferme) => { await p.waitForTimeout(120); await passe(p, 700); await p.waitForTimeout(60); const s = await p.evaluate(spherelibre), a = await p.evaluate(audit); ok(!s.z.length && !a.length, quoi + ' : sphère de ' + s.R * 2 + ' px' + (s.z.length ? ' ; ' + s.z.join(', ') : '') + (a.length ? ' ; ' + a.slice(0, 5).join(' ; ') : '')); return s; };
  const s0 = await voir('accueil'); ok(s0.R * 2 >= Math.min(w, h) * 0.52, 'la sphère de l’accueil est grande');
  const g = await p.evaluate(() => { const l = [...document.querySelectorAll('[data-widget]')], r = l.map(e => e.getBoundingClientRect()), z = []; r.forEach((a, i) => { r.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) z.push(1); }); if (a.left < 0 || a.right > document.documentElement.clientWidth) z.push(2); }); return { n: l.length, z: z.length, cols: JARVIS.mesures().cols, coupes: l.filter(e => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2).map(e => e.dataset.widget) }; });
  ok(!g.z && !g.coupes.length, g.n + ' widgets sur ' + g.cols + ' colonnes, sans chevauchement ni coupure ' + g.coupes.join(' '));
  for (const f of [0.35, 0.7]) { await p.evaluate(f => { scrollTo(0, f * JARVIS.mesures().conv); window.dispatchEvent(new Event('scroll')); }, f); await voir('accueil, défilé à ' + f * 100 + ' %'); }
  await p.keyboard.press('/'); await passe(p, 400); await p.evaluate(() => JARVIS.dialogue.nouvelle()); const s1 = await voir('conversation vide'); ok(s1.R * 2 >= Math.min(w * 0.36, h * 0.3), 'la sphère de la conversation est grande (' + s1.R * 2 + ' px)');
  await p.evaluate(() => { JARVIS.ia.changerModele('chatgpt:equilibre'); JARVIS.ia.changerEffort('approfondi'); JARVIS.dialogue.choisirProjet('potager'); }); await voir('noms longs dans la barre'); const barre = await p.evaluate(() => { const b = document.getElementById('dlg-barre'); return b.offsetHeight <= b.firstElementChild.offsetHeight + 4; }); ok(barre, 'les boutons tiennent sur une ligne');
  await p.evaluate(() => { JARVIS.ia.changerModele('auto'); JARVIS.dialogue.choisirProjet(''); JARVIS.ia.changerEffort('maximum'); }); await p.ecrire('explique les phases de la Lune et les étoiles', 9000); await passe(p, 6000); await voir('longue réponse');
  await p.ecrire('mets Forme en grand, en haut'); await voir('aperçu'); await p.ecrire('non');
  for (const m of ['modele', 'effort', 'projet']) { await p.click('#sel-' + m); await voir('menu ' + m); const r = await p.evaluate(() => { const a = document.querySelector('.sel-menu').getBoundingClientRect(), b = document.getElementById('dlg-droite').getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1 && a.bottom <= innerHeight; }); ok(r, 'le menu ' + m + ' reste dans sa colonne'); await p.keyboard.press('Escape'); }
  await p.click('#btn-historique'); await voir('historique'); await p.keyboard.press('Escape'); await p.context().close();
}
async function redimensionner() {
  const { ok, page } = partie('redimensionner'), p = await page(1920, 1080), z = [];
  const suite = []; for (let i = 0; i <= 14; i++) suite.push([Math.round(1920 - 73 * i), Math.round(1080 - 34 * i)]); suite.push([900, 1080], [2300, 700], [1920, 1080]);
  for (const ou of ['accueil', 'conversation', '#a-forme/jour']) { if (ou === 'conversation') { await p.keyboard.press('/'); await passe(p, 400); } else await p.aller(ou === 'accueil' ? '' : ou);
    for (const [w, h] of suite) { await p.setViewportSize({ width: w, height: h }); await passe(p, 60); const s = ou[0] === '#' ? await p.evaluate(() => ({ z: document.documentElement.scrollWidth > innerWidth || document.getElementById('page').scrollWidth > document.getElementById('page').clientWidth + 1 ? ['défilement horizontal'] : [] })) : await p.evaluate(spherelibre); if (s.z.length) z.push(ou + ' ' + w + '×' + h + ' ' + s.z.join(', ')); }
    if (ou === 'conversation') ok(await p.evaluate(() => JARVIS.vue() === 'conversation'), 'redimensionner ne fait pas quitter la conversation'); }
  ok(!z.length, suite.length * 3 + ' tailles à la suite, pendant qu’on tire la fenêtre : rien de coupé ' + z.slice(0, 4).join(' | '));
}
async function pages(w, h, lot) {
  const { ok, page } = partie('pages ' + w + '×' + h + ' lot ' + (lot + 1)), p = await page(w, h); let bons = 0;
  await p.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' }).catch(() => {});
  for (const a of PAGES[lot].filter(Boolean)) { await p.aller(a); await p.waitForTimeout(110); await passe(p, 60); let r = await p.evaluate(audit); if (r.length) { await p.waitForTimeout(500); await passe(p, 60); r = await p.evaluate(audit); } /* la page finit de se poser */ if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) r.push('défilement horizontal'); if (r.length) ok(false, a + ' : ' + r.length + ' défaut(s)\n      ' + r.slice(0, 5).join('\n      ')); else bons++; }
  ok(bons > 0, bons + ' pages sans défaut');
}

/* ---------------- 3. La petite sphère ramène en haut de l'accueil ---------------- */
async function petite() {
  const { ok, page } = partie('petite sphère'), p = await page(1366, 768);
  const clic = async nom => { await passe(p, 700); const b = await p.locator('#btn-sphere').boundingBox(); ok(!!b, nom + ' : la petite sphère est là'); if (!b) return; await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await passe(p, 900); await p.waitForFunction(() => scrollY < 2, null, { timeout: 3000 }).catch(() => {}); ok(await p.evaluate(() => JARVIS.vue() === 'accueil' && scrollY < 2 && !location.hash), nom + ' : un clic ramène en haut de l’accueil'); };
  for (const a of ['#a-forme/corps', '#a-potager', '#a-memoire/notes', '#reglages', '#aide', '#atelier', '#modeles']) { await p.aller(a); await clic(a); }
  await p.aller(''); await p.evaluate(() => scrollTo(0, 500)); await clic('accueil défilé');
  await p.ecrire('hologramme : volcan'); await passe(p, 1500); await clic('hologramme');
  await p.aller(''); ok(!(await p.locator('#btn-sphere').isVisible()), 'la grande sphère de l’accueil n’est pas ce bouton');
}

/* ---------------- 4. L'accueil et la touche « / » ---------------- */
async function accueil() {
  const { ok, page } = partie('accueil'), p = await page(); let r0;
  const champs = () => p.evaluate(() => [...document.querySelectorAll('input, textarea')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden'; }).map(e => e.id || e.type));
  ok(!(await champs()).length, 'aucune barre de saisie à l’ouverture'); ok(!(await p.locator('#points, #bas').count()), 'plus de points ni de 2e page');
  const o = await p.evaluate(() => { const m = JARVIS.mesures(), l = [...document.querySelectorAll('[data-widget]')].map(e => e.getBoundingClientRect().bottom + scrollY); return { tous: l.length === JARVIS.v5().accueil.length, dernier: Math.max(...l), conv: m.conv, haut: Math.min(...l), sphere: JARVIS.cadreAccueil().cy, page: document.documentElement.scrollHeight }; });
  ok(o.tous && o.sphere < o.haut && o.dernier < o.conv, 'l’ordre : sphère, puis tous les widgets, puis la conversation'); ok(Math.abs(o.page - o.conv - 900) < 40, 'la conversation est la fin de la page');
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await passe(p, 500); ok(await p.evaluate(() => JARVIS.vue() === 'conversation'), 'défiler après le dernier widget mène à la conversation');
  await p.aller(''); ok(await p.evaluate(() => [...document.querySelectorAll('body *')].filter(e => /pour parler/.test([...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join('')) && e.getBoundingClientRect().width).length === 1), 'une seule indication « / pour parler »');
  // « / » de n'importe où, projet déjà choisi, Échap revient
  const essai = async (ou, projet, avant) => { await p.aller(ou); if (avant) await avant(); const de = await p.evaluate(() => [location.hash, scrollY]); await p.keyboard.press('/'); await passe(p, 500);
    const r = await p.evaluate(() => ({ v: JARVIS.vue(), f: document.activeElement.id, t: document.getElementById('chat-champ').value, pr: JARVIS.donnees().ia.projet })); ok(r.v === 'conversation' && r.f === 'chat-champ' && r.t === '' && (projet == null || r.pr === projet), '« / » depuis ' + (ou || 'l’accueil') + ' : conversation ouverte, curseur dans le champ' + (projet ? ', projet « ' + r.pr + ' »' : ''));
    await p.keyboard.press('Escape'); await passe(p, 600); await p.waitForTimeout(80); const a = await p.evaluate(() => [location.hash, scrollY]); ok(a[0] === de[0] && (a[0] || Math.abs(a[1] - de[1]) < 3), 'Échap revient où j’étais (' + (a[0] || 'accueil, ' + Math.round(a[1]) + ' px') + ')' + (a[0] === de[0] ? '' : ' au lieu de ' + de)); };
  await essai('', null); await essai('', null, async () => { await p.evaluate(() => scrollTo(0, 420)); await passe(p, 300); });
  // Accueil défilé → mini-app → conversation → Échap, Échap : on retrouve la même place
  await p.aller(''); await p.evaluate(() => scrollTo(0, 420)); await passe(p, 300); await p.evaluate(() => JARVIS.naviguer('#a-forme')); await passe(p, 500); await p.keyboard.press('/'); await passe(p, 500); await p.keyboard.press('Escape'); await passe(p, 500); await p.keyboard.press('Escape'); await passe(p, 600); await p.waitForTimeout(80); r0 = await p.evaluate(() => [location.hash, scrollY]); ok(!r0[0] && Math.abs(r0[1] - 420) < 3, 'accueil défilé, mini-app, conversation : deux Échap ramènent à la même place (' + r0 + ')');
  await essai('#a-potager', 'potager'); await essai('#a-forme/corps', 'forme'); await essai('#memoire', 'memoire'); await essai('#reglages', null);
  ok(!(await (async () => { await p.aller('#a-forme/corps'); return champs(); })()).includes('chat-champ'), 'pas de barre de conversation dans une mini-app');
  await p.aller('#a-potager'); const c = p.locator('#page input[type="text"], #page input:not([type])').first(); await c.click(); await p.keyboard.type('1/2 pot'); ok(await c.inputValue() === '1/2 pot' && await p.evaluate(() => JARVIS.vue() !== 'conversation'), 'dans un champ de texte, « / » s’écrit normalement');
  await p.aller(''); await p.keyboard.press('/'); await passe(p, 300); await p.keyboard.type('a/b'); ok(await p.inputValue('#chat-champ') === 'a/b', 'dans la conversation aussi');
}

/* ---------------- 5. La page de conversation ---------------- */
async function conversation() {
  const { ok, page } = partie('conversation'), p = await page(); let r;
  await p.keyboard.press('/'); await passe(p, 400); ok((await p.ia()).modele === 'auto', 'Auto par défaut');
  await p.click('#sel-modele'); const m = await p.locator('.sel-menu').innerText(); ok(['IA cloud', 'IA locales', 'Claude', 'Fable', 'Opus', 'Sonnet', 'Haiku', 'ChatGPT', 'Gemini', 'Grok', 'Mistral', 'Rapide', 'Équilibré', 'Puissant'].every(x => m.includes(x)), 'le menu montre les deux sections et tous les modèles'); ok((m.match(/\d Go/g) || []).length === 4, 'quatre modèles locaux, avec leur taille');
  await p.click('[data-modele="gemini:puissant"]'); await passe(p, 200); ok((await p.ia()).modele === 'gemini:puissant' && /Gemini Puissant/.test(await p.locator('#sel-modele').innerText()), 'changer de modèle : un clic dans le menu');
  await p.click('#sel-effort'); await p.click('[data-effort="rapide"]'); await p.click('#sel-projet'); await p.click('[data-projet="site"]'); await passe(p, 200); r = await p.ia(); ok(r.effort === 'rapide' && r.projet === 'site', 'effort et projet aussi');
  await p.reload(); await passe(p, 900); r = await p.ia(); ok(r.modele === 'gemini:puissant' && r.effort === 'rapide' && r.projet === 'site', 'modèle, effort et projet sont retenus après rechargement');
  // En l'écrivant
  for (const [t, cle, v] of [['passe en local', 'modele', /^local:/], ['passe en auto', 'modele', /^auto$/], ['utilise claude opus', 'modele', /^claude:opus$/], ['passe sur Mistral rapide', 'modele', /^mistral:rapide$/], ['mets-toi sur ChatGPT', 'modele', /^chatgpt:/], ['effort maximum', 'effort', /^maximum$/], ['passe en effort approfondi', 'effort', /^approfondi$/], ['réfléchis moins', 'effort', /^normal$/], ['projet Potager', 'projet', /^potager$/], ['tous les projets', 'projet', /^$/]]) { await p.ecrire(t, 500); r = await p.ia(); ok(v.test(r[cle]), 'écrire « ' + t + ' » → ' + cle + ' ' + (r[cle] || 'tous')); }
  // Auto dit ce qu'il a choisi et pourquoi
  await p.ecrire('passe en auto', 400);
  for (const [t, nom, local] of [['comment écrire un script en javascript ?', 'Rouage', true], ['quelle image pour mon affiche ?', 'Iris', true], ['où en est mon potager ce mois-ci en vrai ?', 'Claude Sonnet', false], ['compare tomates et basilic', 'Claude Opus', false]]) { r = await p.ecrire(t, 2500); ok(r.ia && r.ia.nom === nom && r.ia.local === local && r.ia.raison, 'Auto, « ' + t + ' » → ' + (r.ia ? r.ia.nom + ' : ' + r.ia.raison : r.texte)); }
  ok(/Auto a choisi Claude Opus : .+/.test(await p.locator('.msg-qui.ia').last().innerText()), 'la raison est écrite au-dessus de la réponse');
  // Sensible : toujours en local
  const SECRETS = ['comment mieux dormir ?', 'explique le cours sur la Lune', 'quel est mon mot de passe wifi ?', 'résume mes notes confidentielles', 'résume ma leçon de botanique', 'pourquoi j’ai mal au dos ?'];
  for (const t of SECRETS) { r = await p.ecrire(t, 2500); ok(r.ia && r.ia.local, 'Auto garde en local : « ' + t + ' » (' + (r.ia ? r.ia.nom + ', ' + r.ia.raison : r.texte) + ')'); }
  await p.ecrire('passe sur Claude Fable', 400);
  for (const t of SECRETS) { r = await p.ecrire(t, 1200); ok(r.refus && !r.ia && r.actions.includes('Répondre en local'), 'modèle cloud choisi, refusé : « ' + t + ' »'); }
  await p.locator('#fil button:has-text("Répondre en local")').last().click(); await passe(p, 2500); r = await p.dernier(); ok(r.ia && r.ia.local && (await p.ia()).modele === 'claude:fable', '« Répondre en local » répond, sans changer mon choix'); r = await p.ecrire('où en est mon potager ?', 2500); ok(r.ia && r.ia.nom === 'Claude Fable', 'une question ordinaire part bien au modèle choisi');
  const mel = await p.evaluate(() => { const d = JARVIS.donnees(), b = JARVIS.api.brancheParNom('Santé'); d.notes.push({ id: 'zz', titre: 'Tisane au basilic', texte: 'Le soir.', branche: b.id, cree: 1, modifie: 1 }); const x = JARVIS.ia.simuler('que disent mes notes sur le basilic ?'); d.notes.pop(); return { refus: !!x.refusLocal, note: (x.notes || []).includes('zz') }; }); ok(mel.refus || !mel.note, 'une note de Santé ne part jamais au cloud avec une autre question');
  // L'effort se voit
  await p.ecrire('passe en auto', 400); const duree = {}; for (const e of ['rapide', 'normal', 'approfondi', 'maximum']) { await p.ecrire('effort ' + e, 400); await p.fill('#chat-champ', 'où en est mon potager ?'); await p.keyboard.press('Enter'); await passe(p, 60); duree[e] = await p.evaluate(() => ({ d: JARVIS.pensee && JARVIS.pensee.duree, s: JARVIS.sphereVue.stats().effort, etat: document.getElementById('dlg-etat').innerText.replace(/\n/g, ' '), barre: !!document.querySelector('.pense') })); await passe(p, 9000); duree[e].long = (await p.dernier()).texte.length; }
  const E = Object.values(duree); ok(E.every((x, i) => !i || x.d > E[i - 1].d * 1.7), 'temps de réflexion : ' + E.map(x => x.d / 1000 + ' s').join(', ')); ok(E.every((x, i) => x.s === Object.keys(duree)[i] && x.barre && /Je réfléchis/.test(x.etat)), 'la sphère et la ligne d’état suivent l’effort'); ok(E[3].long > E[0].long * 1.5, 'une réponse plus fouillée au maximum (' + E.map(x => x.long).join(', ') + ' lettres)');
  // Projet : la conversation ne voit que lui
  await p.ecrire('effort normal', 400); await p.ecrire('projet Site', 400); await p.ecrire('où en est ce projet ?', 2500);
  ok(await p.evaluate(() => { const d = JARVIS.donnees(), m = d.conversation[d.conversation.length - 1], l = (m.actions || []).filter(a => a.note); return l.length && l.every(a => JARVIS.api.projetDeBranche(d.notes.find(n => n.id === a.note).branche) === 'site'); }), 'avec un projet, la réponse n’utilise que ses notes');
  r = await p.ecrire('cherche tomates', 900); ok(/Rien trouvé/.test(r.texte), 'chercher aussi : « ' + r.texte + ' »');
  await p.click('#btn-historique'); await passe(p, 200); ok(await p.evaluate(() => [...document.querySelectorAll('[data-discussion]')].every(b => { const d = JARVIS.donnees(), x = d.discussions.find(y => y.id === b.dataset.discussion) || d.discussion; return x.projet === 'site'; }) && document.querySelectorAll('[data-discussion]').length >= 2), 'et l’historique ne montre que lui'); await p.keyboard.press('Escape');
  // Historique
  await p.ecrire('tous les projets', 400); ok(!(await p.locator('#historique').isVisible()), 'l’historique est fermé par défaut'); await p.click('#btn-historique'); await passe(p, 200);
  const h = await p.locator('#historique').innerText(); ok(['Aujourd’hui', 'Hier', 'Cette semaine', 'Ce mois-ci', 'Plus ancien'].every(x => h.includes(x)), 'conversations rangées par date'); ok(/Potager du balcon · Claude Sonnet/.test(h) && /Révisions · Grand Chêne/.test(h), 'avec le projet et le modèle utilisé');
  const tous = await p.locator('[data-discussion]').count(); await p.fill('#histo-champ', 'podcast'); ok(await p.locator('[data-discussion]').count() === 1, 'recherche : « podcast » → 1 sur ' + tous); await p.fill('#histo-champ', ''); await p.selectOption('#histo-projet', 'potager'); ok(await p.evaluate(() => { const l = [...document.querySelectorAll('[data-discussion]')]; return l.length >= 2 && l.every(b => /Potager/.test(b.innerText)); }), 'filtre par projet');
  await p.locator('[data-discussion]:has-text("Trois bacs")').click(); await passe(p, 300); ok(/bacs/.test(await p.locator('#fil').innerText()) && (await p.ia()).projet === 'potager' && !(await p.locator('#historique').isVisible()), 'reprendre une conversation, avec son projet');
  const n0 = await p.evaluate(() => JARVIS.donnees().discussions.length); await p.click('#btn-nouvelle'); await passe(p, 200); ok(await p.evaluate(n => !JARVIS.donnees().conversation.length && JARVIS.donnees().discussions.length === n + 1, n0) && await p.locator('.fil-vide').isVisible(), 'nouvelle conversation : l’ancienne reste dans l’historique');
  // Les confirmations de la V5 s'affichent ici
  await p.ecrire('tous les projets', 400); await p.ecrire('enlève Trading', 700); ok(await p.locator('#fil .ap .w.parti').count() === 1 && await p.locator('#fil button:has-text("Garder")').count() === 1, 'l’aperçu de l’agent d’entretien est dans la réponse'); await p.locator('#fil button:has-text("Garder")').click(); await passe(p, 500); ok(await p.evaluate(() => !JARVIS.v5().accueil.some(x => x.id === 'trading')), 'Garder l’applique'); await p.ecrire('annule', 500); ok(await p.evaluate(() => JARVIS.v5().accueil.some(x => x.id === 'trading')), '« annule » le remet');
  r = await p.ecrire('blip zorg patapouf', 500); ok(!r.ia && /pas compris/i.test(r.texte) && r.exemples.length >= 2, 'phrase incomprise : il le dit et propose des exemples');
  r = await p.ecrire('quelle est la taille des girafes ?', 2500); ok(/Aucune de tes notes/.test(r.texte) && /aucune IA/.test(r.texte), 'rien dans mes notes : il le dit, sans inventer');
}

/* ---------------- 6. Les captures aux cinq tailles demandées ---------------- */
async function captures(w, h) {
  const { ok, page } = partie('captures ' + w), p = await page(w, h), dir = path.join(__dirname, 'captures/v55'); fs.mkdirSync(dir, { recursive: true }); await p.evaluate(() => JARVIS.sphereVue.qualite('pleine'));
  const photo = async nom => { await p.clock.runFor(1500); await p.screenshot({ path: path.join(dir, w + 'x' + h + '-' + nom + '.jpg'), type: 'jpeg', quality: 82 }); };
  await photo('1-accueil'); await p.evaluate(() => scrollTo(0, JARVIS.mesures().grille - JARVIS.mesures().tete - 20)); await photo('2-widgets'); await p.ecrire('effort approfondi', 300); await p.ecrire('comment préparer mon potager et les semis ?', 300); await p.evaluate(() => JARVIS.sphereVue.qualite('minimale')); await p.clock.runFor(11000); await p.evaluate(() => JARVIS.sphereVue.qualite('pleine')); await photo('3-conversation'); await p.aller('#a-forme/jour'); await photo('4-mini-app'); ok(true, '4 captures');
}

(async () => {
  const srv = await demarrer(PORT); navigateur = await chromium.launch(); const seul = process.argv[2], t0 = Date.now();
  const CINQ = [[960, 1080], [1366, 768], [1920, 1080], [3440, 1440], [3840, 2160]];
  const l = [['conversation', conversation], ['accueil', accueil], ['petite', petite], ['ecrans', redimensionner]].concat(ECRANS.map(e => ['ecrans', () => ecrans(...e)])).concat(...[[900, 600], [960, 1080], [3840, 2160]].map(t => PAGES.map((x, i) => ['pages', () => pages(t[0], t[1], i)]))).concat(CINQ.map(t => ['captures', () => captures(...t)])).filter(x => seul ? x[0] === seul : x[0] !== 'captures');
  // La fluidité d'abord, seule : le reste fausserait la mesure. Puis quatre à la fois.
  if (!seul || seul === 'fluidite') await fluidite().catch(e => echecs.push('fluidité : ' + e.message));
  const file = l.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (file.length) { const x = file.shift(), d = Date.now(); await x[1]().then(() => { if (process.env.DUREES) console.log(x[0] + ' ' + ((Date.now() - d) / 1000).toFixed(1) + ' s'); }).catch(e => echecs.push(x[0] + ' : ' + String(e.message).split('\n').slice(0, 4).join(' '))); } }));
  await navigateur.close(); srv.close();
  Object.keys(sorties).forEach(k => console.log('\n' + k + '\n' + sorties[k].join('\n')));
  console.log('\n' + reussites + ' réussis, ' + echecs.length + ' échec(s), ' + Math.round((Date.now() - t0) / 1000) + ' s'); echecs.forEach(e => console.log('  ✘ ' + e.split('\n')[0]));
  process.exit(echecs.length ? 1 : 0);
})();
