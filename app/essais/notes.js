/* Les notes : le rendu, l'aperçu en direct, les pièges. Un vrai navigateur, un faux moteur, la même protection (CSP, prototype gelé) que l'application.
     node app/essais/notes.js              tout, moins d'une minute
     node app/essais/notes.js rendu        un seul groupe : rendu, pieges, biblio, editeur, synchro, cahier
     CAPTURES=/un/dossier node app/essais/notes.js
   Il faut Node et Playwright (npm install -g playwright, puis playwright install chromium). */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { demarrer, injecter, MODELE } = require('./faux-moteur.js');
const dossier = process.env.CAPTURES; if (dossier) fs.mkdirSync(dossier, { recursive: true });
let bons = 0, nav, serveur; const rates = [];
const ok = (x, quoi) => { if (x) bons++; else { rates.push(quoi); console.log('  RATÉ : ' + quoi); } };
const CSP = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tauri.conf.json'), 'utf8')).app.security.csp;
const IMAGE = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GAGm8Kl4AAAAAElFTkSuQmCC';
async function ouvrir(o, taille, hash) {
  const p = await nav.newPage({ viewport: taille || { width: 1440, height: 900 } }); p.fautes = [];
  p.on('pageerror', (e) => p.fautes.push('erreur : ' + e.message + ' ' + String(e.stack).split('\n')[1])); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') p.fautes.push(m.type() + ' : ' + m.text().slice(0, 240)); });
  await p.route((u) => u.pathname === '/', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, headers: Object.assign({}, x.headers(), { 'content-security-policy': CSP }) }); });
  await p.addInitScript(() => { if (window === window.top) Object.freeze(Object.prototype); });
  await injecter(p, Object.assign({ briques: ['memoire'], miens: [MODELE()], images: { 'Pièces/capture.png': IMAGE } }, o)); await p.goto(serveur.adresse + '/' + (hash || ''));
  await p.waitForFunction(() => window.JARVIS && JARVIS.sphereVue && JARVIS.briquesLues() && JARVIS.modelesLus() && JARVIS.memoire().lue); await p.waitForTimeout(150); return p;
}
const photo = (p, nom) => dossier ? p.screenshot({ path: path.join(dossier, nom + '.png') }) : null;
/* Pose un rendu dans une page vide et rend une question posée dessus */
const montrer = (p, texte, options) => p.evaluate(([t, o]) => { document.querySelectorAll('#essai-rendu').forEach((x) => x.remove()); const el = JARVIS.rendu(t, o || {}); el.id = 'essai-rendu'; el.style.cssText = 'position:fixed;inset:0;z-index:99;background:var(--fond);overflow:auto;padding:24px 60px;font-size:20px'; document.body.appendChild(el); }, [texte, options]);
const vu = (p, f, x) => p.evaluate(([s, x]) => (0, eval)('(' + s + ')')(document.getElementById('essai-rendu'), x), [f.toString(), x]);

const NOTES = [['Idées/Potager.md', '---\ntags: [jardin, printemps]\nfini: false\n---\n# Potager\nVoir [[Sommeil et sport]].\n\n## Semis\nLes radis en mars. ^radis\n\n- [ ] acheter les graines\n- [x] bêcher\n\n## Récolte\nEn juin.'], ['Lecture/Sommeil et sport.md', 'Dormir 8 h aide.\n\n![[Potager#Semis]]'], ['Boucle.md', 'Avant\n\n![[Boucle]]']];
/* Un cas par élément : [ce que c'est, le texte, la question] */
const CAS = [
  ['titres', '# Un\n## Deux ##\n###### Six\n#pasuntitre', (r) => r.querySelector('h1').textContent === 'Un' && r.querySelector('h2').textContent === 'Deux' && !!r.querySelector('h6') && r.querySelectorAll('.r-titre').length === 3],
  ['titre replié', '# A\ntexte a\n## B\ntexte b\n# C\ntexte c', (r) => { r.querySelector('h1 .r-pli').click(); const c = Array.from(r.children).map((x) => x.hidden); r.querySelector('h1 .r-pli').click(); return c.join() === 'false,true,true,true,false,false' && !r.querySelector('[hidden]'); }],
  ['emphase', 'un **gras** et *italique* et ***les deux*** et ~~barré~~ et ==surligné== et __gras__ et _it_', (r) => r.querySelectorAll('strong').length === 3 && r.querySelectorAll('em').length === 3 && r.querySelector('s').textContent === 'barré' && r.querySelector('mark').textContent === 'surligné' && !/[*~=_]/.test(r.textContent)],
  ['pas d’emphase', '2 * 3 * 4, un_nom_de_fichier, a ** b, 5 == 5, \\*étoiles\\*', (r) => !r.querySelector('strong,em,mark') && r.textContent === '2 * 3 * 4, un_nom_de_fichier, a ** b, 5 == 5, *étoiles*'],
  ['emphase emboîtée', '**gras *it* et ==sur==** fin', (r) => r.querySelector('strong em').textContent === 'it' && r.querySelector('strong mark').textContent === 'sur' && / fin$/.test(r.textContent)],
  ['retours à la ligne', 'un\ndeux\n\ntrois', (r) => r.querySelectorAll('p').length === 2 && r.querySelectorAll('br').length === 1],
  ['listes emboîtées', '- a\n\t- b\n\t\t- c\n- d\n    1. un\n    2. deux\n\n3. trois', (r) => r.querySelector(':scope > ul > li > ul > li > ul > li').textContent === 'c' && r.querySelectorAll('ul > li > ol > li').length >= 2],
  ['liste numérotée qui commence à 3', '3. a\n4. b', (r) => r.querySelector('ol').start === 3 && r.querySelectorAll('li').length === 2],
  ['liste avec un paragraphe et du code', '- a\n\n  suite\n\n  ```js\n  let x = 1;\n  ```\n- b', (r) => r.querySelectorAll('li').length === 2 && r.querySelector('li p').textContent === 'suite' && r.querySelector('li pre').textContent === 'let x = 1;'],
  ['cases', '- [ ] à faire\n- [x] fait\n  - [ ] dessous\n1. [ ] numérotée', (r) => { const c = Array.from(r.querySelectorAll('.r-case')); return c.length === 4 && c.map((x) => x.checked).join() === 'false,true,false,false' && c.every((x) => x.disabled) && !!r.querySelector('.r-tache.faite'); }],
  ['tableau', '| Nom | Prix | Lien |\n|:--|--:|:-:|\n| **a** | 2 | [[Potager\\|le potager]] |\n| b `x|y` | | |', (r) => { const t = r.querySelector('table'); return t.rows.length === 3 && t.rows[1].cells.length === 3 && t.rows[1].cells[1].style.textAlign === 'right' && t.rows[1].cells[2].textContent === 'le potager' && t.rows[2].cells[0].querySelector('code').textContent === 'x|y'; }],
  ['citation', '> dit\n> > dedans\nsuite', (r) => r.querySelector('blockquote blockquote').textContent.startsWith('dedans')],
  ['filet', 'a\n\n---\n\n***', (r) => r.querySelectorAll('hr').length === 2],
  ['code en ligne', 'le `code **pas gras**` et ``a`b``', (r) => r.querySelectorAll('code').length === 2 && r.querySelectorAll('code')[1].textContent === 'a`b' && !r.querySelector('strong')],
  ['bloc de code coloré', '```js\nconst x = "a"; // dit\nf(12)\n```', (r) => r.querySelector('.c-mot').textContent === 'const' && r.querySelector('.c-txt').textContent === '"a"' && r.querySelector('.c-com').textContent === '// dit' && r.querySelector('.c-nom').textContent === 'f' && r.querySelector('.c-nb').textContent === '12' && r.querySelector('.r-code-tete span').textContent === 'js'],
  ['bloc de code pas fermé (réponse en cours)', '```py\nprint(1)', (r) => r.querySelector('pre').textContent === 'print(1)'],
  ['commentaires', 'vu %%caché%% encore\n\n%%\ntout\ncaché\n%%\n\nfin <!-- html -->', (r) => !/caché|html/.test(r.textContent) && /vu {2}encore/.test(r.textContent) && /fin/.test(r.textContent)],
  ['notes de bas de page', 'un[^1] deux[^n] trois^[en ligne] un[^1]\n\n[^1]: la première\n[^n]: l’autre\n  sur deux lignes', (r) => r.querySelectorAll('.r-appel').length === 4 && r.querySelectorAll('.r-bas > li').length === 3 && /la première/.test(r.querySelector('.r-bas').textContent) && !/\[\^/.test(r.textContent)],
  ['lien vers une note', '[[Potager]] [[Potager|mon jardin]] [[Potager#Semis]] [[Idées/Potager]] [[Pas là]]', (r) => { const l = Array.from(r.querySelectorAll('.lien')); return l.map((x) => x.textContent).join('/') === 'Potager/mon jardin/Potager > Semis/Idées/Potager/Pas là' && l.filter((x) => x.dataset.lien === 'Idées/Potager.md').length === 4 && l[4].classList.contains('absent'); }],
  ['lien Markdown vers une note', '[ici](Idées/Potager.md) [là](../Id%C3%A9es/Potager.md)', (r) => Array.from(r.querySelectorAll('.lien')).every((x) => x.dataset.lien === 'Idées/Potager.md'), { chemin: 'Lecture/x.md' }],
  ['sites', '[site](https://exemple.fr/a_(b)) https://exemple.fr/page. <https://exemple.fr> [pas sûr](http://exemple.fr) [non](javascript:alert(1))', (r) => { const l = Array.from(r.querySelectorAll('.site')); return l.length === 5 && l[0].title === 'https://exemple.fr/a_(b)' && l[1].textContent === 'https://exemple.fr/page' && l[3].classList.contains('absent') && l[4].classList.contains('absent') && !r.querySelector('a'); }],
  ['étiquettes', 'un #projet/jardin et #2026 et c#pas', (r) => r.querySelectorAll('.r-tag').length === 1 && r.querySelector('.r-tag').textContent === '#projet/jardin'],
  ['balises permises', 'H<sub>2</sub>O <u>souligné</u> <kbd>Ctrl</kbd><br>ligne <div>texte</div>', (r) => r.querySelector('sub').textContent === '2' && !!r.querySelector('u') && !!r.querySelector('kbd') && !!r.querySelector('br') && /<div>texte<\/div>/.test(r.textContent) && !r.querySelector('div')],
  ['fichiers', '![[cours.pdf]] ![[dictée.mp3]] ![](film.mp4) [le pdf](cours.pdf)', (r) => r.querySelectorAll('.r-piece').length === 4],
  ['image d’un site jamais chargée seule', '![photo](https://exemple.fr/x.png)', (r) => !r.querySelector('img') && /Image en ligne : photo/.test(r.textContent)],
  ['bloc nommé', 'un passage ^abc\n\n| a |\n|---|\n| b |\n\n^tab', (r) => !!r.querySelector('p[data-bloc=abc]') && !!r.querySelector('.r-tableau[data-bloc=tab]') && !/\^/.test(r.textContent)],
  ['propriétés', '---\ntitre: Essai\ntags:\n  - un\n  - deux\nfait: true\n---\nTexte', (r) => r.querySelectorAll('.r-prop').length === 3 && r.querySelectorAll('.r-prop .r-tag').length === 2 && r.querySelector('.r-prop input[type=checkbox]').checked && !/---/.test(r.textContent)],
  ['réponse d’IA : simple', '---\na: b\n---\n## Titre\n![[Potager]]', (r) => !r.querySelector('.r-props,.r-pli,.r-integre') && !!r.querySelector('.lien'), { simple: true }]
];
const G = {
  async rendu() {
    const p = await ouvrir({ notes: NOTES });
    for (const [nom, texte, f, o] of CAS) { await montrer(p, texte, o); const r = await vu(p, f).catch((e) => String(e.message).split('\n')[0]); ok(r === true, 'rendu, ' + nom + ' : ' + (r === true ? '' : r + ' · ' + (await vu(p, (x) => x.innerHTML)).slice(0, 400))); }
    // Tous les encadrés d'Obsidian et leurs autres noms
    const noms = 'note abstract summary tldr info todo tip hint important success check done question help faq warning caution attention failure fail missing danger error bug example quote cite'.split(' ');
    await montrer(p, noms.map((n) => '> [!' + n + '] Titre ' + n + '\n> contenu **' + n + '**').join('\n\n')); let r = await vu(p, (x) => Array.from(x.querySelectorAll('.r-enc')).map((e) => [e.dataset.genre, e.className, e.querySelector('.r-enc-nom').textContent, !!e.querySelector('strong')]));
    ok(r.length === noms.length && r.every((x, i) => x[0] === noms[i] && x[2] === 'Titre ' + noms[i] && x[3]), 'les ' + noms.length + ' encadrés'); ok(new Set(r.map((x) => x[1])).size === 6, 'encadrés : 6 couleurs'); await photo(p, 'encadres');
    await montrer(p, '> [!tip]- Plié\n> dedans\n> > [!bug]+ Emboîté\n> > profond\n\n> [!WARNING]\n> sans titre\n\n> [!perso] Le mien');
    r = await vu(p, (x) => { const e = x.querySelectorAll('.r-enc'), avant = e[0].querySelector('.r-enc-corps').hidden; e[0].querySelector('button').click(); return [avant, e[0].querySelector('.r-enc-corps').hidden, e[0].contains(e[1]), e[1].querySelector('.r-enc-corps').hidden, e[2].querySelector('.r-enc-nom').textContent, e[3].dataset.genre]; });
    ok(JSON.stringify(r) === JSON.stringify([true, false, true, false, 'Attention', 'perso']), 'encadrés repliables, emboîtés, sans titre : ' + JSON.stringify(r));
    // Images et notes intégrées
    await montrer(p, '![[capture.png|300]]\n\n![légende|40x20](../Pi%C3%A8ces/capture.png)\n\n![[absente.png]]', { chemin: 'Idées/x.md' }); await p.waitForFunction(() => document.querySelectorAll('#essai-rendu img').length === 2 && Array.from(document.querySelectorAll('#essai-rendu img')).every((i) => i.naturalWidth === 10));
    r = await vu(p, (x) => [x.querySelector('img').getAttribute('width'), x.querySelectorAll('img')[1].getAttribute('height'), x.querySelector('img').src.slice(0, 5), x.querySelector('.r-image.manque').textContent]); ok(r[0] === '300' && r[1] === '20' && r[2] === 'blob:' && /introuvable : absente/.test(r[3]), 'images : ' + r.join());
    await montrer(p, '![[Potager#Semis]]\n\n![[Potager#^radis]]\n\n![[Potager#Rien]]'); await p.waitForTimeout(250);
    r = await vu(p, (x) => Array.from(x.querySelectorAll('.r-integre-corps')).map((e) => e.textContent)); ok(/radis en mars/.test(r[0]) && !/juin/.test(r[0]) && r[1] === 'Les radis en mars.' && /n’existe plus/.test(r[2]), 'notes intégrées : ' + JSON.stringify(r));
    await p.evaluate(() => { window.__c = JARVIS.rendu('![[Potager#Semis]]', {}); document.getElementById('essai-rendu').appendChild(window.__c); }); await p.waitForTimeout(150); await p.evaluate(() => window.__c.querySelector('.r-case').click()); await p.waitForTimeout(250);
    ok((await p.evaluate(() => JARVIS.pont.appeler('note_lire', { chemin: 'Idées/Potager.md' }))).texte.includes('- [x] acheter'), 'une case d’une note intégrée est écrite dans SA note');
    await montrer(p, '![[Boucle]]'); await p.waitForTimeout(300); ok(await vu(p, (x) => x.querySelectorAll('.r-integre').length) <= 2, 'une note qui s’intègre elle-même s’arrête');
    await montrer(p, NOTES[0][1]); ok(await p.evaluate(() => JARVIS.rendu.viser(document.getElementById('essai-rendu'), '#Récolte')), 'viser un titre');
    // Vite, même gros, même tordu
    const gros = Array.from({ length: 1600 }, (_, i) => i % 8 ? 'Ligne **' + i + '** avec un [[Potager]] et du `code`, assez longue pour compter dans la mesure du temps.' : '\n## Partie ' + i + '\n').join('\n');
    const ms = await p.evaluate((t) => { const d = performance.now(); JARVIS.rendu(t, {}); return performance.now() - d; }, gros + gros); ok(ms < 1500, 'une note de ' + Math.round(gros.length / 500) + ' Ko en ' + Math.round(ms) + ' ms');
    for (const [n, t] of [['étoiles', '*a '.repeat(30000)], ['crochets', '['.repeat(20000)], ['chevrons', '> '.repeat(5000) + 'x'], ['accents graves', '`a ``b '.repeat(8000)], ['liens ouverts', '[a]('.repeat(8000)], ['dollars', '$a '.repeat(20000)], ['listes', Array.from({ length: 300 }, (_, i) => ' '.repeat(i * 2) + '- a').join('\n')], ['chevrons ouverts', '<b>'.repeat(9000)], ['appels', '^['.repeat(8000)]]) { const x = await p.evaluate((t) => { const d = performance.now(); JARVIS.rendu(t, {}); return performance.now() - d; }, t); ok(x < 1500, 'texte tordu (' + n + ') : ' + Math.round(x) + ' ms'); }
    ok(!p.fautes.length, 'rendu sans erreur : ' + p.fautes.join(' | ')); await p.close();
  },
  async pieges() {
    const p = await ouvrir({ notes: NOTES, images: { 'capture.png': IMAGE, 'piege.svg': Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="parent.__touche=1"><script>top.__touche=1</script></svg>').toString('base64') } });
    const T = ['<script>window.__touche=1</script>', '<img src=x onerror="window.__touche=1">', '<svg onload="window.__touche=1">', '[a](javascript:window.__touche=1)', '[a](JaVaScRiPt:window.__touche=1)', '![a](javascript:window.__touche=1)', '[a](data:text/html,<script>window.__touche=1</script>)', '<b onmouseover="window.__touche=1">x</b>', '[["onclick="window.__touche=1]]', '[[a|<img src=x onerror=window.__touche=1>]]', '<iframe src="javascript:window.__touche=1"></iframe>', '> [!"><img src=x onerror=window.__touche=1>] titre', '> [!constructor] a\n> b', '> [!__proto__] a', '```"><img src=x onerror=window.__touche=1>\nx\n```', '```constructor\nx\n```', '---\n<img src=x onerror=window.__touche=1>: "<script>window.__touche=1</script>"\n__proto__: x\n---', '[^__proto__] [^constructor]\n\n[^__proto__]: x', '| <img src=x onerror=window.__touche=1> |\n|---|\n| <script>window.__touche=1</script> |', '![[piege.svg]]', '$\\href{javascript:window.__touche=1}{x}$ $\\htmlData{onclick=window.__touche=1}{x}$ $\\includegraphics{https://exemple.fr/x.png}$', '<constructor>x</constructor>'];
    for (const t of T) { await montrer(p, t); await p.waitForTimeout(25); await vu(p, (x) => x.querySelectorAll('button,img,.r-tag').forEach((b) => b.click())); }
    await p.waitForTimeout(400); await montrer(p, T.join('\n\n')); await p.waitForTimeout(500);
    const r = await vu(p, (x) => [window.__touche, x.querySelectorAll('script,iframe,object,embed,a[href],form,style,link').length, Array.from(x.querySelectorAll('*')).filter((e) => Array.from(e.attributes).some((a) => /^on/i.test(a.name) || (/^(src|href|xlink:href)$/i.test(a.name) && !/^blob:/.test(a.value)))).length]);
    ok(!r[0], 'aucun piège ne s’exécute'); ok(!r[1] && !r[2], 'aucune balise dangereuse : ' + r.join());
    ok(!(await p.evaluate(() => (window.__ordres || []).filter((x) => x.commande === 'ouvrir_site').length)), 'aucun lien piégé n’est ouvert');
    // Mermaid : le schéma devient une image, ses scripts, ses liens et son HTML ne sont rien
    for (const t of ['graph TD\nA["<img src=x onerror=window.__touche=1>"] --> B["<script>window.__touche=1</script>"]', 'graph TD\nA-->B\nclick A "javascript:window.__touche=1"\nclick B call alert(1)', '%%{init: {"securityLevel":"loose","flowchart":{"htmlLabels":true},"themeCSS":"*{background:url(https://exemple.fr/x)}"}}%%\ngraph TD\nA["<iframe src=javascript:window.__touche=1></iframe>"]']) {
      await montrer(p, '```mermaid\n' + t + '\n```'); await p.waitForFunction(() => !document.querySelector('#essai-rendu .attend'), null, { timeout: 20000 });
      const s = await vu(p, async (x) => { const im = x.querySelector('.r-schema img'); return [im ? im.src.slice(0, 5) : x.textContent.slice(0, 80), x.querySelectorAll('svg,script,iframe,a').length, document.querySelectorAll('body > [id*="r-schema"]').length]; }); ok(!s[1] && !s[2] && /^(blob:|Ce sc)/.test(s[0]), 'Mermaid piégé : ' + s.join());
    }
    ok(!(await p.evaluate(() => window.__touche)), 'Mermaid : rien ne s’exécute');
    const vraies = p.fautes.filter((x) => !/Content Security Policy|ERR_|Failed to load resource/.test(x)); ok(!vraies.length, 'pièges sans erreur : ' + vraies.join(' | ')); if (p.fautes.length) console.log('  (bloqué en plus par la protection de la page : ' + p.fautes[0].slice(0, 160) + ')');
    await p.close();
  },
  async biblio() {
    const p = await ouvrir({ notes: NOTES });
    await montrer(p, 'Rien de spécial.'); ok(!(await p.evaluate(() => window.katex || window.mermaid)), 'rien n’est chargé sans besoin');
    await montrer(p, 'La formule $e^{i\\pi}+1=0$ et 5 $ ou 10 $.\n\n$$\n\\int_0^1 x^2\\,dx = \\frac{1}{3}\n$$\n\n$\\pasuneformule{$'); await p.waitForFunction(() => document.querySelectorAll('#essai-rendu .katex').length >= 2, null, { timeout: 10000 });
    let r = await vu(p, (x) => [x.querySelectorAll('.katex').length, !!x.querySelector('.r-maths.grand .katex-display'), /5 \$ ou 10 \$/.test(x.textContent)]); ok(r[0] >= 2 && r[1] && r[2], 'formules : ' + r.join()); await p.waitForTimeout(300); await photo(p, 'formules');
    const S = { flowchart: 'graph LR\nA[Début] --> B{Choix}\nB -->|oui| C[Fin]\nB -->|non| A', sequence: 'sequenceDiagram\nKayd->>JARVIS: Bonjour\nJARVIS-->>Kayd: Salut', classe: 'classDiagram\nAnimal <|-- Chat\nAnimal : +int age', etat: 'stateDiagram-v2\n[*] --> Actif\nActif --> [*]', gantt: 'gantt\ndateFormat YYYY-MM-DD\nsection A\nTâche :a1, 2026-01-01, 30d', camembert: 'pie title Temps\n"Sommeil" : 8\n"Travail" : 6', mindmap: 'mindmap\n  root((Idée))\n    Une\n    Deux', er: 'erDiagram\nCLIENT ||--o{ COMMANDE : passe', temps: 'timeline\ntitle Histoire\n2024 : a\n2025 : b' };
    await montrer(p, Object.values(S).map((s) => '```mermaid\n' + s + '\n```').join('\n\n') + '\n\n```mermaid\ngraph TD\nA--\n```'); await p.waitForFunction(() => !document.querySelector('#essai-rendu .attend'), null, { timeout: 40000 }); await p.waitForTimeout(300);
    r = await vu(p, (x) => Array.from(x.querySelectorAll('.r-schema')).map((e) => e.querySelector('img') ? e.querySelector('img').naturalWidth : 0)); ok(r.length === 10 && r.slice(0, 9).every((n) => n > 30) && r[9] === 0, 'schémas (' + Object.keys(S).join(', ') + ') : ' + r.join()); await photo(p, 'schemas');
    ok(!p.fautes.length, 'formules et schémas sans erreur : ' + p.fautes.join(' | ')); await p.close();
  },
  async editeur() {
    const LONG = '---\ntags: [jardin]\nfini: false\n---\n# Titre **un**\nUn texte **gras** avec [[Potager|mon lien]] et `code` et $x^2$.\n\n- [ ] tâche\n- [x] faite\n  - dessous\n1. un\n2. deux\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n> [!tip] Astuce\n> dans l’encadré\n\n```js\nconst a = 1;\n```\n\n![[capture.png|200]]\n\nFin.';
    const p = await ouvrir({ notes: [['Essai.md', LONG], ...NOTES] }, null, '#a-memoire/notes'); const T = '#cahier-texte'; await p.waitForSelector(T); await p.waitForTimeout(500);
    const fichier = () => p.evaluate(async () => (await JARVIS.pont.appeler('note_lire', { chemin: 'Essai.md' })).texte), texte = () => p.locator(T).innerText();
    ok(await p.waitForFunction(() => document.querySelector('#cahier-texte .katex'), null, { timeout: 8000 }).then(() => true, () => false), 'formule montrée'); await p.evaluate(() => { document.querySelector('#cahier-note').scrollTop = 9999; });
    await p.waitForFunction(() => (document.querySelector('#cahier-texte .r-image img') || {}).naturalWidth, null, { timeout: 8000 }).catch(async () => ok(false, 'formule et image : ' + p.fautes.join(' | ') + (await p.evaluate(() => document.querySelector('.cahier-note').outerHTML)).slice(0, 700))); await photo(p, 'editeur-bas'); await p.evaluate(() => { document.querySelector('#cahier-note').scrollTop = 0; }); await p.waitForTimeout(100);
    let t = await texte(); ok(!/[*`$|]{1,2}|\[\[|\[!|---|- \[/.test(t) && /mon lien/.test(t), 'sans curseur, aucun signe ne se voit : ' + JSON.stringify(t.slice(0, 300)));
    ok(await p.evaluate(() => ['.r-props', '.r-tableau', '.r-enc', '.cm-h1', '.cm-gras', '.cm-lien', '.cm-code', '.cm-lcode .c-mot', '.cm-puce.tache input:checked'].filter((x) => !document.querySelector('#cahier-texte ' + x)).join()) === '', 'tout est montré fini'); await photo(p, 'editeur');
    // Écrire là où on clique : la ligne montre ses signes, le reste non
    const L = (x) => p.locator(T + ' .cm-line', { hasText: x }).first();
    await L('Un texte').click({ position: { x: 20, y: 12 } }); await p.keyboard.press('End'); await p.keyboard.type(' Ajout.'); await p.waitForTimeout(1300);
    ok((await fichier()).includes('et $x^2$. Ajout.'), 'écrit dans le fichier une seconde après'); ok((await fichier()) === LONG.replace('$x^2$.', '$x^2$. Ajout.'), 'et rien d’autre n’a changé');
    await p.locator(T + ' .cm-gras').first().click(); await p.waitForTimeout(120); ok(/\*\*(gras|un)\*\*/.test(await texte()), 'le curseur dans le gras montre ses étoiles');
    // Entrer dans un tableau, un encadré ; en sortir
    await p.locator(T + ' .r-tableau td').first().click(); await p.waitForTimeout(150); t = await texte(); ok(/\| 1 \| 2 \|/.test(t) && !(await p.locator(T + ' .r-tableau').count()), 'cliquer un tableau montre son texte'); await p.keyboard.press('End'); await p.keyboard.type('x'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.waitForTimeout(150);
    ok(/> \[!tip\]/.test(await texte()) && await p.locator(T + ' .r-tableau').count() === 1, 'la flèche entre dans l’encadré et le tableau se referme'); await p.keyboard.press('Control+z'); await p.waitForTimeout(100); await p.keyboard.press('Control+Home'); await p.waitForTimeout(1300); ok(!(await fichier()).includes('| 1 | 2 |x'), 'annuler');
    await p.keyboard.press('Control+y'); await p.waitForTimeout(1300); ok((await fichier()).includes('| 1 | 2 |x'), 'refaire');
    // Cases, propriétés, listes, raccourcis
    await p.locator(T + ' .cm-puce.tache input').first().click(); await p.waitForTimeout(1300); ok((await fichier()).includes('- [x] tâche'), 'une case cochée');
    await p.locator(T + ' .r-prop input[type=checkbox]').click(); await p.waitForTimeout(1300); ok(/fini: true/.test(await fichier()), 'une propriété changée');
    await p.locator(T + ' .r-plus').first().click(); await p.keyboard.type('été'); await p.keyboard.press('Enter'); await p.waitForTimeout(1300); ok(/ {2}- jardin\n {2}- été/.test(await fichier()), 'une étiquette ajoutée : ' + (await fichier()).slice(0, 60));
    await L('Un texte').click(); await p.keyboard.press('Control+End'); await p.keyboard.type('\n\n- [ ] a'); await p.keyboard.press('Enter'); await p.keyboard.type('b'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('mot'); await p.keyboard.press('Shift+Control+ArrowLeft'); await p.keyboard.press('Control+b'); await p.waitForTimeout(1300);
    ok(/- \[ \] a\n- \[ \] b\n\*\*mot\*\*$/.test(await fichier()), 'la liste continue puis s’arrête, Ctrl+B : ' + JSON.stringify((await fichier()).slice(-40)));
    // « [[ » : les notes, puis les titres
    await p.keyboard.press('Control+End'); await p.keyboard.type(' [[pota'); await p.waitForSelector('.cm-tooltip-autocomplete li'); await p.waitForTimeout(150); await photo(p, 'editeur-liens'); ok(await p.evaluate(() => { const r = document.querySelector('.cm-tooltip-autocomplete').getBoundingClientRect(); return r.top > 100 && r.bottom < innerHeight - 20; }), 'la liste des notes se voit en entier'); await p.keyboard.press('Enter'); await p.keyboard.type(' [[Potager#sem'); await p.waitForSelector('.cm-tooltip-autocomplete li'); await p.waitForTimeout(150); await p.keyboard.press('Enter'); await p.waitForTimeout(1300);
    ok(/\[\[Potager\]\] \[\[Potager#Semis\]\]$/.test(await fichier()), 'liens proposés : ' + (await fichier()).slice(-50));
    // Coller une capture
    await p.evaluate((b) => { const d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob(b), (x) => x.charCodeAt(0))], 'image.png', { type: 'image/png' })); document.querySelector('#cahier-texte').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, IMAGE); await p.waitForTimeout(1400);
    ok(/!\[\[Pasted image 1\.png\]\]$/.test(await fichier()), 'une capture collée'); ok(await p.evaluate(() => window.__ouverte) === 'Essai.md', 'le moteur sait quelle note s’écrit'); await p.evaluate(() => window.__emettre('images_deposees', { note: 'Essai.md', liens: ['![[déposée.png]]'], refus: [] })); await p.waitForTimeout(1300); ok(/déposée\.png\]\]$/.test(await fichier()), 'une image déposée');
    // Suivre un lien ; les trois vues
    await p.keyboard.press('Control+Home'); await p.locator(T + ' .cm-lien', { hasText: 'mon lien' }).click(); await p.waitForTimeout(500); ok(await p.locator('#cahier-titre').inputValue() === 'Potager', 'un clic suit le lien'); await p.click('[data-note="Essai.md"]'); await p.waitForTimeout(400);
    await p.click('[data-vue-note=lecture]'); await p.waitForTimeout(300); ok(await p.locator('#cahier-lu .r-tableau').count() === 1 && !(await p.locator(T).count()), 'lecture'); await photo(p, 'lecture'); await p.locator('#cahier-lu .r-tache .r-case').first().click(); await p.waitForTimeout(500); ok((await fichier()).includes('- [ ] tâche'), 'une case décochée en lecture');
    await p.click('[data-vue-note=source]'); await p.waitForTimeout(400); t = await texte(); ok(/\| 1 \| 2 \|/.test(t) && /\*\*gras\*\*/.test(t) && /tags:/.test(t), 'source'); await photo(p, 'source'); ok(await p.evaluate(() => JARVIS.api.d.vueNotes) === 'source', 'le choix est gardé'); await p.click('[data-vue-note=direct]');
    for (const [l, H] of [[900, 600], [2560, 1440]]) { await p.setViewportSize({ width: l, height: H }); await p.waitForTimeout(250); await photo(p, 'editeur-' + l); ok(await p.evaluate(() => { const c = document.querySelector('#cahier-note').getBoundingClientRect(), x = document.querySelector('#cahier-texte').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && x.left >= c.left && x.right <= c.right + 1 && Array.from(document.querySelectorAll('#cahier-note *')).every((e) => !e.textContent.trim() || e.closest('.katex') || parseFloat(getComputedStyle(e).fontSize) >= 16); }), 'tient dans ' + l + ' de large, texte de 16 px au moins'); }
    ok(!p.fautes.length, 'éditeur sans erreur : ' + p.fautes.join(' | ')); await p.close();
    // 200 Ko : écrire reste fluide
    const gros = Array.from({ length: 2600 }, (_, i) => i % 13 ? 'Ligne **' + i + '** avec un [[Potager]] et du `code`, assez longue pour compter dans la mesure.' : i % 2 ? '\n## Partie ' + i + '\n' : '\n| a | b |\n|---|---|\n| ' + i + ' | y |\n').join('\n');
    const q = await ouvrir({ notes: [['Gros.md', gros]] }, null, '#a-memoire/notes'); await q.waitForSelector(T); await q.waitForTimeout(400); await q.locator(T + ' .cm-line').nth(3).click(); await q.keyboard.press('End');
    const ms = await q.evaluate(async () => { const l = []; for (let i = 0; i < 40; i++) { const d = performance.now(); document.execCommand('insertText', false, 'a'); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); l.push(performance.now() - d); } l.sort((a, b) => a - b); return [l[20], l[37]]; });
    ok(ms[0] < 45 && ms[1] < 110, 'une note de ' + Math.round(gros.length / 1000) + ' Ko : ' + ms.map(Math.round).join(' et ') + ' ms par lettre'); console.log('  ' + Math.round(gros.length / 1000) + ' Ko, une lettre : ' + ms.map(Math.round).join(' / ') + ' ms');
    ok((await q.evaluate(() => document.querySelector('#cahier-texte').children.length)) < 400, 'seul ce qui est à l’écran est dessiné'); await q.keyboard.press('Control+End'); await q.waitForTimeout(300); ok(/Ligne 2599/.test(await q.locator(T).innerText()), 'aller à la fin'); ok(!q.fautes.length, 'grosse note sans erreur : ' + q.fautes.join(' | ')); await q.close();
  },
  async synchro() {
    const p = await ouvrir({ notes: [['A.md', 'un\ndeux\ntrois\nquatre'], ['B.md', 'Voir [[A]].']], dansIcloud: ['Loin/Dort.md'] }, null, '#a-memoire/notes'), T = '#cahier-texte'; await p.waitForSelector(T); await p.waitForTimeout(300);
    const lire = (c) => p.evaluate(async (c) => { try { return (await JARVIS.pont.appeler('note_lire', { chemin: c })).texte; } catch (e) { return null; } }, c), noms = () => p.evaluate(async () => (await JARVIS.pont.appeler('memoire')).notes.map((n) => n.chemin)), texte = () => p.evaluate(() => Array.from(document.querySelectorAll('#cahier-texte .cm-line')).map((x) => x.textContent).join('\n'));
    // Obsidian écrit : la page suit, le curseur reste sur son mot
    await p.locator(T + ' .cm-line').nth(2).click(); await p.keyboard.press('End'); const d = Date.now(); await p.evaluate(() => window.__ailleurs('A.md', 'zéro\nun\ndeux\ntrois\nquatre')); await p.waitForFunction(() => /zéro/.test(document.querySelector('#cahier-texte').textContent)); ok(Date.now() - d < 500, 'un changement fait ailleurs se voit tout de suite');
    await p.keyboard.type('!'); await p.waitForTimeout(1300); ok(await lire('A.md') === 'zéro\nun\ndeux\ntrois!\nquatre', 'le curseur n’a pas bougé : ' + JSON.stringify(await lire('A.md')));
    // Les deux écrivent, loin l'un de l'autre
    await p.evaluate(() => { window.__fusion = (b, m, l) => m.replace('zéro', 'ZÉRO'); window.__ailleurs('A.md', 'ZÉRO\nun\ndeux\ntrois!\nquatre'); }); await p.waitForTimeout(150); await p.evaluate(() => { window.__lent = 400; }); await p.keyboard.type('?'); await p.evaluate(() => { window.__fusion = (b, m) => m + '\nailleurs'; window.__ailleurs('A.md', 'ZÉRO\nun\ndeux\ntrois!\nquatre\nailleurs'); }); await p.waitForTimeout(100); await p.keyboard.type('+'); await p.evaluate(() => { window.__fusion = (b, m, l) => /ailleurs/.test(m) ? m : m + '\nailleurs'; }); await p.waitForTimeout(2600);
    ok(await lire('A.md') === 'ZÉRO\nun\ndeux\ntrois!?+\nquatre\nailleurs' && await texte() === await lire('A.md'), 'deux changements éloignés sont réunis, même en écrivant pendant l’enregistrement : ' + JSON.stringify([await lire('A.md'), await texte()]));
    // Au même endroit : les deux versions, et Kayd continue dans la sienne
    await p.evaluate(() => { window.__fusion = null; window.__lent = 0; const n = 'A.md'; }); await p.keyboard.type(' moi'); await p.evaluate(() => window.__ailleurs('A.md', 'par obsidian')); await p.waitForTimeout(700); const c = (await noms()).find((n) => /conflit JARVIS/.test(n)); ok(!!c && await lire('A.md') === 'par obsidian' && /trois!\?\+ moi/.test(await lire(c)), 'conflit : les deux versions existent');
    ok(await p.locator('#cahier-conflit').isVisible(), 'et c’est dit'); await p.keyboard.type(' suite'); await p.waitForTimeout(1300); ok(/ moi suite/.test(await lire(c)) && await lire('A.md') === 'par obsidian', 'la suite va dans sa version'); await photo(p, 'conflit');
    await p.click('#conflit-comparer'); await p.waitForSelector('.ecarts'); ok(await p.locator('.ecarts .e-autre').count() >= 1 && await p.locator('.ecarts .e-mienne').count() >= 1, 'comparer'); await photo(p, 'comparer'); await p.click('#garder-mienne'); await p.waitForTimeout(700); ok(/ moi suite/.test(await lire('A.md')) && !(await noms()).includes(c) && await p.locator('#cahier-titre').inputValue() === 'A', 'garder sa version : ' + (await noms()).join());
    // iCloud refuse pour l'instant : rien n'est perdu, puis ça passe
    await p.waitForSelector(T); await p.evaluate(() => { window.__icloud = true; }); await p.locator(T + ' .cm-line').first().click(); await p.keyboard.press('End'); await p.keyboard.type(' patience'); await p.waitForTimeout(1300); ok(/iCloud/.test(await p.locator('#cahier-conflit').textContent()) && !/patience/.test(await lire('A.md')), 'iCloud pas prêt : c’est dit'); await p.evaluate(() => { window.__icloud = false; }); await p.waitForTimeout(5400); ok(/patience/.test(await lire('A.md')), 'puis enregistré tout seul');
    // Renommer : les liens suivent ; renommée ailleurs : la page suit
    await p.fill('#cahier-titre', 'Alpha'); await p.keyboard.press('Enter'); await p.waitForTimeout(600); ok(await lire('B.md') === 'Voir [[Alpha]].' && await p.locator('#cahier-titre').inputValue() === 'Alpha' && /Liens mis à jour/.test(await p.locator('#cahier-annonce').textContent()), 'renommer garde les liens');
    await p.waitForSelector(T); await p.waitForTimeout(200); await p.evaluate(async () => { const t = (await JARVIS.pont.appeler('note_lire', { chemin: 'Alpha.md' })).texte; window.__ailleurs('Beta.md', t); window.__ailleurs('Alpha.md', null); window.__emettre('notes_changees', ['Alpha.md', 'Beta.md']); }); await p.waitForTimeout(200); await p.evaluate(() => JARVIS.majMemoire()); await p.waitForTimeout(300); ok(await p.locator('#cahier-titre').inputValue() === 'Beta', 'renommée dans Obsidian : la note ouverte la suit : ' + await p.locator('#cahier-titre').inputValue());
    // Une note qui dort dans iCloud
    await p.click('#arbre-icloud'); await p.click('[data-icloud="Loin/Dort.md"]'); await p.waitForTimeout(600); ok(await p.locator('#cahier-titre').inputValue() === 'Dort', 'télécharger une note d’iCloud');
    ok(!p.fautes.length, 'synchro sans erreur : ' + p.fautes.join(' | ')); await p.close();
  }
};
(async () => {
  const voulu = process.argv.slice(2), d = Date.now(); serveur = await demarrer(); nav = await chromium.launch();
  for (const k of Object.keys(G)) if (!voulu.length || voulu.includes(k)) { const t = Date.now(); await G[k]().catch((e) => { rates.push(k + ' : ' + e.message); console.log('  ARRÊT ' + k + ' : ' + String(e.stack).split('\n').slice(0, 3).join(' ')); }); console.log(k + ' : ' + (Date.now() - t) + ' ms'); }
  await nav.close(); serveur.fermer(); console.log('\n' + bons + ' réussis, ' + rates.length + ' ratés, ' + Math.round((Date.now() - d) / 1000) + ' s'); process.exit(rates.length ? 1 : 0);
})();
