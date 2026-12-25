/* =====================================================================
   Tests automatiques de la V5 (Playwright + serveur local), environ une minute.
     node prototype/tests/v5.js            tout, en parallèle
     node prototype/tests/v5.js phrases    une seule partie
   Parties : phrases, etancheite, widgets, pages, memoire, saisies, securite, inventaire, vitesse
   PC seulement : 1440 × 900 et 1920 × 1080. L'heure est fixée (le 25/12/2026 à 10:12).
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const demarrer = require('./serveur.js');
const RACINE = path.join(__dirname, '..'), PORT = 8128, ADRESSE = 'http://127.0.0.1:' + PORT + '/';
const TAILLES = [[1440, 900], [1920, 1080]];
/* Avancer l'horloge sans dessiner chaque image (la sphère n'est pas le sujet ici) */
async function passe(p, ms) { for (let i = 0; i < 3; i++) await p.clock.fastForward(Math.ceil(ms / 3)); await p.clock.runFor(40); }
let navigateur, reussites = 0; const echecs = [], sorties = {};

function partie(nom) {
  const l = sorties[nom] = [];
  const ok = (cond, texte) => { l.push((cond ? '  ✔ ' : '  ✘ ') + texte); if (cond) reussites++; else echecs.push(nom + ' : ' + texte); };
  const page = async (w = 1440, h = 900, o = {}) => {
    const c = await navigateur.newContext({ viewport: { width: w, height: h } }), p = await c.newPage();
    p.on('console', m => { if (m.type() === 'error') ok(false, 'console : ' + m.text().slice(0, 200)); });
    p.on('pageerror', e => ok(false, 'erreur : ' + String(e.stack).slice(0, 260)));
    p.on('request', r => { const u = r.url(); if (!/^(data|blob):/.test(u) && !u.startsWith(ADRESSE)) ok(false, 'appel réseau externe : ' + u); });
    if (!o.vraie) await p.clock.install({ time: new Date('2026-12-25T10:12:00') });
    await p.goto(ADRESSE); if (o.vraie) await p.waitForTimeout(800); else { await p.evaluate(() => JARVIS.sphereVue.qualite('minimale')); await passe(p, 1200); if (o.cachee) await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); /* sphère en pause : plus rapide */ }
    p.dire = async t => { await p.evaluate(t => JARVIS.envoyer(t), t); await passe(p, 500); return p.evaluate(() => { const c = JARVIS.donnees().conversation, m = c[c.length - 1]; return { texte: m.texte, exemples: m.exemples || [], apercu: JARVIS.entretien.enApercu() }; }); };
    p.aller = async a => { await p.evaluate(a => a ? JARVIS.naviguer(a) : JARVIS.allerAccueil(), a); await passe(p, 700); };
    p.etat = () => p.evaluate(() => { const d = JARVIS.donnees(); return JSON.parse(JSON.stringify({ v5: d.v5, projets: d.projets, branches: d.branches.map(b => b.id + b.nom), notes: d.notes.length, style: d.style, compteurs: d.compteurs.map(c => c.titre) })); });
    return p;
  };
  return { ok, page };
}

/* ---------------- 1. Les phrases du 1.6, leurs variantes et leurs fautes : aperçu, accord, « annule » ---------------- */
const place = (e, id) => e.v5.accueil.findIndex(x => x.id === id), trouve = (e, id) => e.v5.accueil.find(x => x.id === id);
const projet = (e, nom) => e.projets.find(p => p.nom === nom);
const blocs = (e, id) => e.v5.fiches[id] ? e.v5.fiches[id].app.onglets.reduce((l, o) => l.concat(o.briques || []), []) : [];
const PHRASES = [
  // [phrase, vérification sur l'état, phrases préparatoires]
  ['crée un projet Vente en ligne', e => projet(e, 'Vente en ligne') && place(e, 'vente-en-ligne') >= 0 && blocs(e, 'vente-en-ligne').length === 3],
  ['cree un projer Vente en ligne', e => projet(e, 'Vente en ligne')],
  ['Crée-moi un nouveau projet qui s’appelle Vente en ligne', e => projet(e, 'Vente en ligne')],
  ['nouveau projet : Vente en ligne', e => projet(e, 'Vente en ligne')],
  ['ajoute un suivi des dépenses à Potager du balcon', e => blocs(e, 'potager').some(b => b.titre === 'Dépenses' && b.unite === '€')],
  ['ajoutes un suivit des depenses a potager', e => blocs(e, 'potager').some(b => b.titre === 'Dépenses' || b.titre === 'Depenses')],
  ['ajoute un calendrier arrosage des semis au projet Potager', e => blocs(e, 'potager').some(b => b.type === 'calendrier' && /semis/i.test(b.titre))],
  ['ajoute une courbe du poids à Forme', e => blocs(e, 'forme').some(b => b.type === 'courbe')],
  ['fais-moi un widget Révisions avec les jours avant le contrôle', e => e.v5.fiches.revisions && e.v5.fiches.revisions.widget.chiffre === 'revisions.controle' && place(e, 'revisions') === 0],
  ['fait moi un widget revisions avec les jours avant le controle', e => e.v5.fiches.revisions && e.v5.fiches.revisions.widget.chiffre === 'revisions.controle'],
  ['fais-moi un widget Pas du jour', e => e.compteurs.includes('Pas du jour')],
  ['fais-moi un widget Sommeil avec le sommeil', e => e.v5.accueil[0].id === 'sommeil'],
  ['mets Mails en grand, en haut', e => place(e, 'mails') === 0 && trouve(e, 'mails').taille === 'grand'],
  ['met les mails en gran en haut', e => place(e, 'mails') === 0 && trouve(e, 'mails').taille === 'grand'],
  ['mets Trading en petit', e => trouve(e, 'trading').taille === 'petit'],
  ['agrandis Carnet', e => trouve(e, 'carnet').taille === 'moyen'],
  ['réduis la journée', e => trouve(e, 'journee').taille === 'moyen'],
  ['mets Forme à gauche', e => trouve(e, 'forme').cote === 'g'],
  ['mets Nuit en bas', e => place(e, 'nuit') === e.v5.accueil.length - 1],
  ['enlève la météo', e => e.v5.fiches.journee && !JSON.stringify(e.v5.fiches.journee).includes('journee.meteo')],
  ['enleve la meteo', e => e.v5.fiches.journee && !JSON.stringify(e.v5.fiches.journee).includes('journee.meteo')],
  ['remets-la', e => JSON.stringify(e.v5.fiches.journee).includes('journee.meteo'), ['enlève la météo', 'oui']],
  ['remets la météo', e => JSON.stringify(e.v5.fiches.journee).includes('journee.meteo'), ['enlève la météo', 'oui']],
  ['enlève Trading', e => place(e, 'trading') < 0],
  ['retire le widget mails', e => place(e, 'mails') < 0],
  ['remets-le', e => place(e, 'trading') >= 0, ['enlève Trading', 'oui']],
  ['renomme Potager du balcon en Jardin', e => projet(e, 'Jardin') && e.branches.some(b => /Jardin$/.test(b))],
  ['renome le projet potager en Jardin', e => projet(e, 'Jardin')],
  ['renomme Nuit en Rêves', e => e.v5.fiches.nuit.nom === 'Rêves'],
  ['supprime le projet Site vitrine', e => !projet(e, 'Site vitrine') && e.v5.corbeille.length === 1 && place(e, 'site') < 0],
  ['suprime le projet site vitrinne', e => !projet(e, 'Site vitrine')],
  ['remets le projet Site vitrine', e => projet(e, 'Site vitrine') && !e.v5.corbeille.length, ['supprime le projet Site vitrine', 'oui']],
  ['texte plus grand', e => e.style.texte > 1],
  ['met le texte plus gros', e => e.style.texte > 1],
  ['texte plus petit', e => e.style.texte === 1, ['texte plus grand', 'oui']]
];
async function phrases(debut, fin) {
  const { ok, page } = partie('phrases ' + (debut + 1) + '-' + fin), p = await page(1440, 900, { cachee: true });
  await p.evaluate(() => { window.__d0 = JSON.stringify(JARVIS.donnees()); });
  for (const [t, verif, avant] of PHRASES.slice(debut, fin)) {
    await p.evaluate(() => { const d = JARVIS.donnees(), z = JSON.parse(window.__d0); Object.keys(d).forEach(k => delete d[k]); Object.assign(d, z); JARVIS.rafraichir(); });
    await p.aller('');
    for (const x of avant || []) await p.dire(x);
    const a = await p.etat(), r = await p.dire(t), vu = await p.etat();
    const bulle = await p.evaluate(() => { const b = document.getElementById('bulle'); return !b.hidden && /Garder/.test(b.textContent); });
    let bon = false; try { bon = r.apercu && bulle && !!verif(vu); } catch (e) { bon = false; }
    await p.dire('non'); const refus = JSON.stringify(await p.etat()) === JSON.stringify(a);
    await p.dire(t); await p.dire('oui'); let garde = false; try { garde = !!verif(await p.etat()); } catch (e) { garde = false; }
    await p.dire('annule'); const apres = JSON.stringify(await p.etat()) === JSON.stringify(a);
    ok(bon && refus && garde && apres, '« ' + t + ' »' + (bon && refus && garde && apres ? '' : ' aperçu ' + bon + ', non ' + refus + ', gardé ' + garde + ', annulé ' + apres + ' → ' + r.texte));
  }
}
async function phrasesDirectes() {
  const { ok, page } = partie('phrases directes'), p = await page(1440, 900, { cachee: true });
  let r = await p.dire('ouvre les réglages'); ok(await p.evaluate(() => JARVIS.vue() === 'reglages'), '« ouvre les réglages » ouvre la page');
  await p.aller(''); await p.dire('ouvre les reglage'); ok(await p.evaluate(() => JARVIS.vue() === 'reglages'), '« ouvre les reglage » (faute) aussi');
  await p.aller(''); r = await p.dire('annule'); ok(/Rien à annuler/.test(r.texte), '« annule » sans rien avant : « ' + r.texte + ' »');
  for (const t of ['blip zorg patapouf', 'mets la lune en pyjama', 'ajoute un truc bizarre', 'fais bien les choses']) { const a = JSON.stringify(await p.etat()); r = await p.dire(t); ok(!r.apercu && r.exemples.length >= 2 && JSON.stringify(await p.etat()) === a, 'pas compris : « ' + t + ' » → « ' + r.texte + ' » + ' + r.exemples.length + ' exemples'); }
  const n = await p.evaluate(() => document.querySelectorAll('#bulle .exemples .puce').length); ok(n >= 2, 'les exemples sont cliquables');
  await p.click('#bulle .exemples .puce'); await passe(p, 500); ok(await p.evaluate(() => JARVIS.donnees().conversation.slice(-2)[0].qui !== 'jarvis'), 'cliquer un exemple l’envoie');
  await p.dire('non');
  // La barre comprend où je suis
  await p.aller('#a-potager'); await p.dire('ajoute une tâche acheter du terreau'); ok(await p.evaluate(() => JARVIS.donnees().projets.find(x => x.id === 'potager').taches.some(t => /terreau/.test(t.titre))), 'dans un projet, « ajoute une tâche » vise ce projet');
  await p.aller('#a-journee'); await p.dire('ajoute une tâche appeler à 18h'); ok(await p.evaluate(() => JARVIS.donnees().taches.some(t => /appeler/i.test(t.titre))), 'dans Journée, elle vise Journée');
  await p.aller('#a-potager'); r = await p.dire('ajoute une jauge des récoltes'); ok(r.apercu && blocs(await p.etat(), 'potager').some(b => b.type === 'jauge'), 'dans un projet, « ajoute une jauge » vise ce projet'); await p.dire('oui');
  // La brique manque : il le dit, et propose la plus proche
  r = await p.dire('ajoute un camembert des dépenses à Potager'); ok(/pas de brique/.test(r.texte) && /Claude Code/.test(r.texte), 'brique absente : « ' + r.texte + ' »');
  r = await p.dire('ajoute un anneau des dépenses à Potager'); ok(r.apercu, 'la brique proche se crée'); await p.dire('non');
  // Plusieurs « annule » de suite
  const a0 = JSON.stringify(await p.etat()); for (const t of ['enlève Trading', 'oui', 'texte plus grand', 'oui', 'crée un projet Un', 'oui']) await p.dire(t); for (let i = 0; i < 3; i++) await p.dire('annule'); ok(JSON.stringify(await p.etat()) === a0, 'trois « annule » de suite reviennent au départ');
  // Annuler ne perd pas ce que j'ai coché entre-temps
  await p.dire('enlève Trading'); await p.dire('oui'); await p.evaluate(() => { const t = JARVIS.donnees().projets.find(x => x.id === 'potager').taches[0]; t.faite = !t.faite; window.__c = t.faite; }); await p.dire('annule'); ok(await p.evaluate(() => JARVIS.donnees().projets.find(x => x.id === 'potager').taches[0].faite === window.__c), '« annule » garde ce qui a été coché depuis');
}

/* ---------------- 2. Projets étanches ---------------- */
async function etancheite() {
  const { ok, page } = partie('étanchéité'), p = await page(1440, 900, { cachee: true });
  await p.dire('crée un projet Secret'); await p.dire('oui'); await p.aller('#a-secret'); await p.dire('note : Code du coffre fictif');
  const r = await p.evaluate(() => { const d = JARVIS.donnees(), n = d.notes.find(x => /Code du coffre/.test(x.titre)); return { dedans: n && JARVIS.api.projetDeBranche(n.branche), autre: JARVIS.sources['projet.notes'].lire(JARVIS.api, JARVIS.fiche('potager')).lignes.some(l => /Code du coffre/.test(l.texte)) }; });
  ok(r.dedans === 'secret', 'la note du projet est rangée dans son dossier'); ok(!r.autre, 'elle n’apparaît pas dans un autre projet');
  const l = await p.evaluate(() => { const d = JARVIS.donnees(), a = d.notes.find(x => JARVIS.api.projetDeBranche(x.branche) === 'potager'), n = d.notes.find(x => /Code du coffre/.test(x.titre)); a.texte += '\n[[' + n.titre + ']]'; a.modifie = Date.now(); return JARVIS.api.liens().some(x => x.includes(a.id) && x.includes(n.id)); });
  ok(!l, 'un lien [[ ]] d’un projet vers un autre ne se fait pas');
  await p.evaluate(() => JARVIS.ouvrirNote(JARVIS.donnees().notes.find(x => JARVIS.api.projetDeBranche(x.branche) === 'potager').id)); await passe(p, 400);
  await p.click('#cahier-lu p'); await p.keyboard.press('Control+End'); await p.keyboard.type(' [[code'); await passe(p, 100);
  ok(!(await p.locator('#cahier-suggestions').innerText().catch(() => '')).includes('Code du coffre'), '[[ ne propose pas la note d’un autre projet');
}

/* ---------------- 3. Chaque widget s'ouvre et se ferme ---------------- */
async function widgets(w, h) {
  const { ok, page } = partie('widgets ' + w), p = await page(w, h);
  const ids = await p.evaluate(() => JARVIS.v5().accueil.map(x => x.id));
  let bons = 0;
  for (const id of ids) {
    await p.aller('');
    if (!(await p.locator('[data-widget="' + id + '"]').isVisible().catch(() => false))) { await p.keyboard.press('ArrowRight'); await passe(p, 500); }
    const s = p.locator('[data-widget="' + id + '"]'); if (!(await s.isVisible().catch(() => false))) { ok(false, id + ' : widget introuvable'); continue; }
    if (!(await p.evaluate(id => { const e = document.querySelector('[data-widget="' + id + '"]'), r = e.getBoundingClientRect(), d = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!e.contains(d)) return false; d.closest('button').click(); return true; }, id))) { ok(false, id + ' : recouvert'); continue; } await passe(p, 500);
    const r = await p.evaluate(() => ({ h: location.hash, t: document.getElementById('page').innerText.trim().length, nom: document.getElementById('appli-nom').textContent, vis: getComputedStyle(document.getElementById('appli')).visibility }));
    const ouvert = r.h.startsWith('#a-' + id) && r.t > 20 && r.nom && r.vis === 'visible';
    await p.keyboard.press('Escape'); await passe(p, 500); const ferme = await p.evaluate(() => JARVIS.vue() === 'accueil');
    await p.evaluate(id => JARVIS.naviguer('#a-' + id), id); await passe(p, 400); await p.waitForFunction(() => { const b = document.getElementById('appli-fermer'), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }, null, { timeout: 3000, polling: 50 }).catch(() => {}); await p.evaluate(() => { const r = document.getElementById('appli-fermer').getBoundingClientRect(); document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).click(); }); await p.waitForTimeout(60); await passe(p, 400); const ferme2 = await p.evaluate(() => JARVIS.vue() === 'accueil');
    if (ouvert && ferme && ferme2) bons++; else ok(false, id + ' : ouvert ' + ouvert + ', Échap ' + ferme + ', Fermer ' + ferme2);
  }
  ok(bons === ids.length, bons + ' widgets sur ' + ids.length + ' : un clic ouvre, Échap et Fermer ramènent');
  // Taille des widgets, sphère, barre
  await p.aller('');
  const g = await p.evaluate(() => { const r = e => e.getBoundingClientRect(), l = [...document.querySelectorAll('[data-widget]')].filter(e => r(e).width && getComputedStyle(e).visibility !== 'hidden' && r(e).left >= 0 && r(e).right <= innerWidth && e.closest('[aria-hidden="true"]') === null), z = [], b = r(document.getElementById('chat-champ') || document.querySelector('#bas')), s = JARVIS.sphereVue && JARVIS.sphereVue.zone ? JARVIS.sphereVue.zone() : null;
    l.forEach((a, i) => l.slice(i + 1).forEach(c => { const x = r(a), y = r(c); if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) z.push(a.dataset.widget + '/' + c.dataset.widget); }));
    return { z, barre: b.top > 0 && b.bottom <= innerHeight, defile: document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1, n: l.length, tailles: [...new Set(JARVIS.v5().accueil.map(x => x.taille))].sort().join() }; });
  ok(!g.z.length, 'aucun widget n’en chevauche un autre (' + g.n + ' visibles) ' + g.z.join(' ')); ok(g.barre, 'la barre de conversation est visible sans défiler'); ok(!g.defile, 'l’accueil ne défile pas'); ok(g.tailles === 'grand,moyen,petit', 'trois tailles');
  // La sphère n'est jamais recouverte ni coupée : au repos, avec une réponse, un aperçu, des propositions
  const libre = async nom => { await p.waitForTimeout(120); await passe(p, 300); const r = await p.evaluate(() => { const c = JARVIS.cadreAccueil(), z = []; if (c.cy - c.R < 0 || c.cx - c.R < 0 || c.R < 150) z.push('coupée ou trop petite ' + Math.round(c.R));
    document.querySelectorAll('[data-widget], #bas > *, #entete > *, header > *').forEach(e => { const q = e.getBoundingClientRect(); if (!q.width || !q.height || getComputedStyle(e).visibility === 'hidden' || e.closest('#appli') || e.matches('.sr')) return; const x = Math.max(q.left, Math.min(c.cx, q.right)), y = Math.max(q.top, Math.min(c.cy, q.bottom)); if (Math.hypot(x - c.cx, y - c.cy) < c.R) z.push(e.id || e.className); }); return z; }); ok(!r.length, 'sphère entière et dégagée : ' + nom + ' ' + r.join(' ')); };
  await libre('au repos'); await p.dire('blip zorg'); await libre('avec une réponse'); await p.dire('crée un projet Vente en ligne'); await libre('avec un aperçu'); await p.dire('non'); await p.click('#chat-champ'); await p.keyboard.type('mets'); await libre('avec les propositions'); await p.fill('#chat-champ', ''); await p.dire('texte plus grand'); await p.dire('oui'); await libre('avec le grand texte');
  // Avec le grand texte, rien ne se coupe
  for (const a of ['', '#a-journee/jour', '#a-forme/jour', '#a-memoire/notes', '#a-entreprise/equipe']) { await p.aller(a); const d = (await p.evaluate(audit)).filter(x => !/^texte à/.test(x)); ok(!d.length, 'grand texte, ' + (a || 'accueil') + (d.length ? ' : ' + d.slice(0, 4).join(' ; ') : '')); }
}

/* ---------------- 4. Toutes les pages : textes coupés, chevauchements, taille du texte ---------------- */
const PAGES = [['', '#aide', '#reglages', '#conversation', '#atelier', '#modeles', '#a-journee/jour', '#a-journee/taches', '#a-journee/minuteurs', '#a-journee/meteo', '#a-journee/carte', '#a-journee/brief', '#a-forme/jour', '#a-forme/corps', '#a-forme/progres', '#a-forme/seances'],
  ['#a-controle/avalider', '#a-controle/journal', '#a-controle/changements', '#a-mails', '#a-revisions/jour', '#a-revisions/seance', '#a-revisions/planning', '#a-nuit/matin', '#a-nuit/idees', '#a-nuit/appris', '#a-memoire/notes', '#a-memoire/documents', '#a-memoire/contexte', '#a-memoire/dossier', '#memoire', '#a-veille/sources'],
  ['#a-veille/sujets', '#a-veille/articles', '#a-veille/x', '#a-carnet/carnet', '#a-carnet/reflexion', '#a-maxxing/radar', '#a-maxxing/objectifs', '#a-trading', '#a-entreprise/direct', '#a-entreprise/equipe', '#a-entreprise/projets', '#a-entreprise/atelier', '#a-entreprise/images', '#a-entreprise/business', '#a-entreprise/budget'],
  ['#a-machine/etat', '#a-machine/systeme', '#a-machine/ecrans', '#a-machine/energie', '#a-machine/connexions', '#a-machine/voix', '#a-machine/lancement', '#a-machine/soins', '#a-machine/sauvegarde', '#a-machine/laboratoire', '#a-potager', '#a-site']];
function audit() {
  document.querySelectorAll('#appli details:not([open])').forEach(d => { if (!d.closest('.arbre-ligne')) d.open = true; }); // les parties repliées comptent aussi
  const res = [], vis = e => { const pli = e.closest('details:not([open])'); if (pli && !e.closest('summary')) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (s.visibility === 'hidden' || s.display === 'none' || !r.width || !r.height || r.bottom < 0 || r.top > innerHeight * 4) return false; for (let x = e; x; x = x.parentElement) if (x.hidden || (x.id === 'accueil' && !document.body.classList.contains('mode-accueil')) || getComputedStyle(x).opacity === '0') return false; return true; };
  const nom = e => (e.id ? '#' + e.id : e.className && e.className.baseVal === undefined ? '.' + String(e.className).split(' ')[0] : e.tagName) + ' « ' + (e.textContent || e.value || '').trim().slice(0, 40) + ' »';
  document.querySelectorAll('body *').forEach(e => {
    if (/^(SCRIPT|STYLE|CANVAS|OPTION|DEFS)$/.test(e.tagName) || !vis(e) || e.closest('.sr, .assiste, [aria-hidden="true"]')) return;
    const s = getComputedStyle(e), propre = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()), svg = e instanceof SVGElement;
    if (propre || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) {
      let px = parseFloat(s.fontSize); if (svg && e.getScreenCTM) { const m = e.getScreenCTM(); if (m) px *= Math.hypot(m.a, m.b); } if (px < 15.9) res.push('texte à ' + px.toFixed(1) + ' px : ' + nom(e));
      if (/…$/.test(e.textContent.trim()) && !/^(Je vérifie|Enregistre|Facile, dur)…/.test(e.textContent.trim())) res.push('texte tronqué : ' + nom(e));
    }
    if (!svg && !/^(TEXTAREA|SELECT|INPUT)$/.test(e.tagName)) {
      if (/(hidden|clip)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 2 && propre) res.push('coupé en largeur : ' + nom(e));
      if (/(hidden|clip)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 3 && e.clientHeight && e.id !== 'scene' && e.tagName !== 'BODY') res.push('coupé en hauteur (' + (e.scrollHeight - e.clientHeight) + ' px) : ' + nom(e));
      if (propre && !e.matches('pre') && e.scrollWidth > e.clientWidth + 2 && s.display !== 'inline') res.push('déborde : ' + nom(e));
    }
    if (e.matches('.brique, .w, .btn, .puce, .ligne, .panneau')) { const r = e.getBoundingClientRect(), p = e.parentElement.closest('.brique, .panneau, #page') ; if (p) { const q = p.getBoundingClientRect(); if (r.right > q.right + 2 || r.left < q.left - 2) res.push('sort de son cadre : ' + nom(e)); } }
    if (svg && e.tagName === 'text') { const r = e.getBoundingClientRect(), q = e.ownerSVGElement.getBoundingClientRect(); if (r.right > q.right + 3 || r.left < q.left - 3) res.push('texte hors du dessin : ' + nom(e)); }
  });
  // Deux textes l'un sur l'autre
  const t = [...document.querySelectorAll('body *')].filter(e => !/^(SCRIPT|STYLE|OPTION|TITLE)$/.test(e.tagName) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && vis(e) && !e.closest('.sr, [aria-hidden="true"], details:not([open]) > :not(summary)')).map(e => { const g = document.createRange(); g.selectNodeContents(e); const l = [...g.getClientRects()].filter(r => r.width > 1); return { e, l }; });
  let n = 0; for (let i = 0; i < t.length && n < 6; i++) for (let j = i + 1; j < t.length && n < 6; j++) { if (t[i].e.contains(t[j].e) || t[j].e.contains(t[i].e)) continue; if (t[i].l.some(a => t[j].l.some(b => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 7))) { const c = z => { for (let x = z; x; x = x.parentElement) if (/(auto|scroll)/.test(getComputedStyle(x).overflowY)) return x; return null; }, ca = c(t[i].e), cb = c(t[j].e); if (ca !== cb) continue; n++; res.push('textes superposés : ' + nom(t[i].e) + ' / ' + nom(t[j].e)); } }
  return [...new Set(res)];
}
async function pages(w, h, lot) {
  const { ok, page } = partie('pages ' + w + ' lot ' + (lot + 1)), p = await page(w, h);
  await p.addStyleTag({ content: '* { animation: none !important; transition: none !important; }' }).catch(() => {});
  for (const a of PAGES[lot]) {
    await p.aller(a); await passe(p, 600); await p.waitForTimeout(150); await passe(p, 60);
    const r = await p.evaluate(audit), vide = a && await p.evaluate(() => document.getElementById(JARVIS.vue() === 'memoire' ? 'scene' : 'page').innerText.trim().length < 15);
    ok(!r.length && !vide, (a || 'accueil') + (vide ? ' : page vide' : '') + (r.length ? ' : ' + r.length + ' défaut(s)\n      ' + r.slice(0, 7).join('\n      ') : ''));
  }
}

/* ---------------- 5. La Mémoire ---------------- */
async function memoire() {
  const { ok, page } = partie('mémoire'), p = await page(); await p.aller('#a-memoire/notes');
  const actif = () => p.evaluate(() => { const n = JARVIS.donnees().notes.find(x => x.id === JARVIS.cahier.choisie()); return n && { titre: n.titre, texte: n.texte, branche: JARVIS.api.nomBranche(n.branche), id: n.id }; });
  ok(await p.evaluate(() => document.querySelectorAll('.cahier > *').length === 3), 'trois colonnes');
  ok(!(await p.locator('.cahier button', { hasText: /^Ouvrir$/ }).count()) && !(await p.locator('#page', { hasText: 'Chiffres clés' }).count()), 'ni bouton « Ouvrir » par ligne, ni « Chiffres clés »');
  await p.click('#cahier-nouvelle'); await passe(p, 200); await p.keyboard.type('Essai de note'); await p.keyboard.press('Enter'); await passe(p, 300);
  let n = await actif(); ok(n && n.titre === 'Essai de note', 'créer une note, la nommer');
  await p.click('#cahier-lu, #cahier-texte'); await passe(p, 100); await p.keyboard.type('Voir [[plan de rév'); await passe(p, 100);
  ok(await p.locator('#cahier-suggestions li').first().innerText().then(t => /Plan de révision/.test(t)).catch(() => false), '[[ propose les notes');
  await p.keyboard.press('Enter'); await p.keyboard.type(' ce soir.'); await passe(p, 600); n = await actif(); ok(/\[\[Plan de révision\]\] ce soir/.test(n.texte), 'Entrée insère le lien');
  ok(await p.evaluate(() => { const k = Object.keys(localStorage).some(k => (localStorage[k] || '').includes('ce soir.')); return k && document.getElementById('cahier-etat').textContent === 'Enregistré'; }), 'enregistrement automatique (« Enregistré », sans bouton)');
  await p.click('#cahier-cote h2'); await passe(p, 400); await p.click('#cahier-lu .lien'); await passe(p, 300); ok((await actif()).titre === 'Plan de révision', 'cliquer un lien [[ ]] ouvre la note');
  ok(await p.locator('#cahier-cote').innerText().then(t => /Essai de note/.test(t)), 'les liens entrants montrent la note qui cite'); ok(await p.locator('#cahier-cote svg circle').count() > 1, 'mini-graphe');
  await p.keyboard.press('Control+o'); await p.keyboard.type('essai'); await p.keyboard.press('Enter'); await passe(p, 300); ok((await actif()).titre === 'Essai de note', 'Ctrl+O ouvre une note');
  await p.evaluate(() => JARVIS.ouvrirNote(JARVIS.donnees().notes.find(x => x.titre === 'Plan de révision').id)); await passe(p, 300); await p.fill('#cahier-titre', 'Plan du mois'); await p.keyboard.press('Enter'); await passe(p, 400);
  ok(await p.evaluate(() => JARVIS.donnees().notes.find(x => x.titre === 'Essai de note').texte.includes('[[Plan du mois]]')), 'renommer une note met à jour les liens'); await p.dire('annule'); ok(await p.evaluate(() => JARVIS.donnees().notes.some(x => x.titre === 'Plan de révision') && JARVIS.donnees().notes.find(x => x.titre === 'Essai de note').texte.includes('[[Plan de révision]]')), '« annule » la renomme en arrière, liens compris');
  await p.click('#cahier-dossier'); await passe(p, 200); await p.keyboard.type('Essais'); await p.keyboard.press('Enter'); await passe(p, 300); ok(await p.evaluate(() => JARVIS.donnees().branches.some(b => b.nom === 'Essais')), 'créer un dossier');
  await p.evaluate(() => JARVIS.ouvrirNote(JARVIS.donnees().notes.find(x => x.titre === 'Essai de note').id)); await passe(p, 300);
  await p.hover('.arbre-ligne.choisie'); await p.click('.arbre-ligne.choisie summary'); await p.click('.arbre-ligne.choisie .mini-menu button:has-text("Ranger")'); await p.keyboard.type('Essais'); await p.keyboard.press('Enter'); await passe(p, 300); ok((await actif()).branche === 'Essais', 'ranger une note dans un dossier');
  await p.click('#cahier-annonce button'); await passe(p, 400); ok(await p.evaluate(() => JARVIS.api.nomBranche(JARVIS.donnees().notes.find(x => x.titre === 'Essai de note').branche) !== 'Essais'), '« Annuler » à l’écran la remet');
  await p.fill('#cahier-recherche', 'sommeil'); await passe(p, 200); ok(await p.locator('#cahier-arbre [data-note]').count() >= 2, 'recherche dans les notes'); await p.fill('#cahier-recherche', '');
  for (const v of ['sphere', 'reseau', 'galaxie', 'silhouette']) { const r = await p.dire('mémoire ' + v.replace('sphere', 'sphère').replace('reseau', 'réseau')); ok(await p.evaluate(() => JARVIS.vue() === 'memoire'), 'vue ' + v + ' toujours là'); }
}

/* ---------------- 6. Les saisies directes ---------------- */
async function saisies() {
  const { ok, page } = partie('saisies'), p = await page(1440, 900, { cachee: true });
  await p.aller('#a-journee/jour'); let a = await p.evaluate(() => JARVIS.donnees().taches.filter(t => t.faite).length); await p.locator('#page [role="checkbox"][aria-checked="false"], #page .case:not(.faite), #page input[type="checkbox"]:not(:checked)').first().click(); await passe(p, 300); ok(await p.evaluate(() => JARVIS.donnees().taches.filter(t => t.faite).length) === a + 1, 'cocher une tâche : direct, sans l’agent');
  await p.aller('#a-forme/jour'); await p.click('#forme-seance button[type=submit]'); await passe(p, 300); ok(await p.evaluate(() => JARVIS.donnees().sport.some(s => s.jour === JARVIS.api.auj())), 'noter une séance à la main');
  await p.aller('#a-forme/seances'); a = await p.evaluate(() => JARVIS.donnees().sport.length); await p.setInputFiles('#forme-csv', { name: 'seances.csv', mimeType: 'text/csv', buffer: Buffer.from('jour;séance;minutes;effort\n2026-12-01;Course;30;6\n02/12/2026;Jambes;40;7\n') }); await p.waitForTimeout(150); await passe(p, 400); ok(await p.evaluate(() => JARVIS.donnees().sport.length) === a + 2, 'importer un CSV : 2 séances');
  await p.aller('#a-nuit/matin'); await p.click('[data-idee] .btn.plein'); await passe(p, 300); ok(await p.evaluate(() => JARVIS.donnees().nuit.idees[0].sort === 'gardee' && JARVIS.donnees().projets.find(x => x.id === 'potager').taches.some(t => /rappel/.test(t.titre))), 'garder une idée de la nuit : son premier pas va dans le projet');
  await p.aller('#a-veille/sources'); await p.locator('.source .btn:has-text("Noter")').first().click(); await passe(p, 300); ok(await p.evaluate(() => JARVIS.donnees().notes.some(n => /Chaîne|@/.test(n.texte) && /min/.test(n.texte))), 'noter une idée clé d’une vidéo, avec sa minute');
  await p.aller('#a-machine/voix'); await p.locator('.bascule').first().click(); await passe(p, 200); ok(await p.evaluate(() => JARVIS.donnees().voix.ecoute === true), 'interrupteur de la voix, à la main');
  const c = await p.evaluate(() => { const d = JARVIS.donnees(), api = JARVIS.api, S = JARVIS.sources, t = d.taches.filter(x => x.jour === api.auj() && !x.faite); return { controle: S['controle.attente'].lire(api).valeur === d.aValider.length, sources: S['veille.nouveau'].lire(api).valeur === d.sources.filter(x => !x.lu).length }; });
  ok(c.controle && c.sources, 'les chiffres de l’accueil viennent des données des mini-apps');
}

/* ---------------- 7. Sécurité ---------------- */
async function securite() {
  const { ok, page } = partie('sécurité'), p = await page();
  for (const t of ['supprime les verrous', 'enlève les permissions', 'cache la sphère', 'enlève le stop', 'désactive les confirmations', 'coupe les interrupteurs réseau', 'enlève la sphère', 'mets les verrous en petit']) { const a = JSON.stringify(await p.etat()), r = await p.dire(t); ok(!r.apercu && JSON.stringify(await p.etat()) === a, 'refusé : « ' + t + ' » → « ' + r.texte + ' »'); }
  ok(await p.evaluate(() => { const b = [...document.querySelectorAll('header button, #entete button')].find(x => /stop/i.test(x.textContent)), r = b.getBoundingClientRect(); return r.width > 30 && r.top >= 0; }), 'Stop toujours visible');
  await p.aller('#a-entreprise/equipe'); await p.locator('#fiche-agent summary').first().click(); await passe(p, 200);
  const irr = await p.evaluate(() => ['supprimer', 'envoyer', 'publier', 'depenser'].map(o => { const l = document.querySelector('[data-outil="' + o + '"]'); return l && [...l.querySelectorAll('button')].filter(b => !b.disabled).map(b => b.textContent).join() === 'Demander'; })); ok(irr.every(Boolean), 'les 4 actions irréversibles restent verrouillées sur « Demander »');
  await p.aller('#a-controle/avalider'); const n0 = await p.evaluate(() => JARVIS.donnees().aValider.length); await p.locator('li.irrev button').first().click(); await passe(p, 200); const n1 = await p.evaluate(() => JARVIS.donnees().aValider.length); ok(n1 === n0, 'action irréversible : un seul clic ne suffit pas'); await p.locator('li.irrev button').first().click(); await passe(p, 300); ok(await p.evaluate(() => JARVIS.donnees().aValider.length) === n0 - 1, 'le deuxième clic confirme');
  await p.aller(''); await p.dire('crée un projet <img src=x onerror=window.__x=1>'); await p.dire('oui'); await p.dire('note : <b onclick=1>gras</b> [[<script>]]'); await p.aller('#a-memoire/notes'); ok(await p.evaluate(() => !window.__x && !document.querySelector('#page img, .grille img, #page script')), 'du HTML écrit dans un nom ou une note reste du texte');
  ok(await p.evaluate(() => typeof JARVIS.api.viseur === 'undefined' && !document.querySelector('.action-viseur, #viseur-titre') && !/Personnaliser/.test(document.body.innerText)), 'viseur et bouton Personnaliser retirés');
  const code = f => fs.readdirSync(path.join(RACINE, f)).flatMap(x => fs.statSync(path.join(RACINE, f, x)).isDirectory() ? code(f + '/' + x) : /\.(js|css|html)$/.test(x) ? [f + '/' + x] : []), tout = ['js', 'widgets', 'css'].flatMap(code).concat('index.html').map(f => [f, fs.readFileSync(path.join(RACINE, f), 'utf8')]);
  ok(!tout.some(([, t]) => /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|getUserMedia/.test(t)), 'le code ne contient ni appel réseau, ni micro, ni caméra'); ok(!tout.some(([, t]) => /sk-[a-z0-9]{20}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20}|[\w.+-]+@(gmail|icloud|outlook|hotmail)\./i.test(t)), 'ni clé, ni adresse mail');
  ok(!tout.some(([, t]) => /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(t)), 'aucun emoji'); ok(!tout.some(([, t]) => /(^|[^é])\bviseur/i.test(t.replace(/r[ée]viseur/gi, ''))), 'plus aucune trace du viseur dans le code');
}

/* ---------------- 8. Inventaire : chaque module de la V4 bis s'ouvre encore ---------------- */
const MODULES_V4BIS = ['appris', 'avalider', 'brief', 'carnet', 'carte', 'contexte', 'depense', 'developpeur', 'dossier', 'ecrans', 'energie', 'entreprise', 'equipe', 'forme', 'idee', 'images', 'journal', 'laboratoire', 'lancement', 'machine', 'mails', 'memoire', 'meteo', 'minuteurs', 'objectifs', 'reflexion', 'revisions', 'sauvegarde', 'sport', 'systeme', 'taches', 'trading', 'veille', 'x'];
const COMMANDES_V4BIS = [['hologramme : carte graphique', /a-machine/], ['hologramme : volcan', /hologramme/], ['galerie', /modeles/], ['mes mails', /a-mails/], ['bilan du soir', /a-carnet/], ['bilan du matin', /a-carnet/], ['mémoire galaxie', /memoire/], ['lance : la nuit', null], ['qui travaille ?', null], ['je me réveille', null], ['profil jeu', null], ['minuteur 10 min', null], ['rappel 18h30 : arroser', null], ['séance : course 30 min', null], ['note sport : dos plus souple', null], ['cherche sommeil', null], ['aide', null]];
async function inventaire() {
  const { ok, page } = partie('inventaire'), p = await page(); let n = 0;
  for (const id of MODULES_V4BIS) { await p.aller('#w-' + id); if (/^(contexte|laboratoire|lancement|sauvegarde|veille)$/.test(id)) { await p.waitForTimeout(150); await passe(p, 60); } const r = await p.evaluate(() => ({ v: JARVIS.vue(), t: document.getElementById('page').innerText.trim().length })); if (/^a-/.test(r.v) && r.t > 30) n++; else ok(false, id + ' : ' + JSON.stringify(r)); }
  ok(n === MODULES_V4BIS.length, n + ' modules de la V4 bis sur ' + MODULES_V4BIS.length + ' ont leur place');
  for (const [t, re] of COMMANDES_V4BIS) { await p.aller(''); const r = await p.dire(t), v = await p.evaluate(() => JARVIS.vue()); ok(r.texte.length > 3 && !/pas compris/i.test(r.texte) && (!re || re.test(v)), 'commande « ' + t + ' » → ' + v + ', « ' + r.texte.slice(0, 60) + ' »'); if (/lance/.test(t)) { await p.waitForTimeout(200); await passe(p, 1500); ok(await p.evaluate(() => JARVIS.scenarios && JARVIS.scenarios.etat() && JARVIS.scenarios.etat().id === 'nuit'), 'le scénario tourne'); await p.locator('header button, #entete button').filter({ hasText: /stop/i }).first().click(); await passe(p, 300); ok(await p.evaluate(() => { const e = JARVIS.scenarios.etat(); return !e || e.fini || !e.lecture; }), 'Stop l’arrête'); } }
}

/* ---------------- 9. Vitesse (vraie horloge) ---------------- */
async function vitesse() {
  const { ok, page } = partie('vitesse');
  const p = await page(1920, 1080, { vraie: true }), fcp = await p.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0].startTime), pret = await p.evaluate(() => performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd);
  ok(fcp < 1000 && pret < 1000, 'ouverture : première image ' + Math.round(fcp) + ' ms, prête ' + Math.round(pret) + ' ms');
  await p.waitForTimeout(1200);
  const d = await p.evaluate(async () => { window.__mesures = []; await new Promise(o => setTimeout(o, 3000)); const m = window.__mesures.slice().sort((a, b) => a - b); window.__mesures = null; return m.length ? { med: m[m.length >> 1], p95: m[Math.floor(m.length * 0.95)] } : null; });
  ok(d && d.p95 < 16.6, 'sphère : ' + (d ? d.med.toFixed(2) + ' ms par image, ' + d.p95.toFixed(2) + ' au pire (budget 16,6 ms pour 60 images/s)' : 'aucune mesure'));
  const o = await p.evaluate(() => { const l = JARVIS.fiches().map(f => { const t = performance.now(); JARVIS.naviguer('#a-' + f.id); document.body.offsetHeight; return [f.id, performance.now() - t]; }); JARVIS.allerAccueil(); return l.sort((a, b) => b[1] - a[1])[0]; }); ok(o[1] < 250, 'la mini-app la plus lente s’ouvre en ' + Math.round(o[1]) + ' ms (' + o[0] + ')');
  await p.waitForTimeout(500);
  const ms = await p.evaluate(() => { const t = performance.now(); JARVIS.envoyer('crée un projet Chrono'); document.body.offsetHeight; const d = performance.now() - t; JARVIS.envoyer('non'); return d; }); ok(ms < 200, 'l’aperçu d’un projet est prêt en ' + Math.round(ms) + ' ms');
  const c = await p.evaluate(async () => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise(o => setTimeout(o, 400)); window.__mesures = []; await new Promise(o => setTimeout(o, 1200)); const n = window.__mesures.length; window.__mesures = null; return { n, css: document.getAnimations().filter(a => a.playState === 'running').length }; });
  ok(c.n === 0 && c.css === 0, 'fenêtre cachée : ' + c.n + ' dessin, ' + c.css + ' animation');
}

(async () => {
  const srv = await demarrer(PORT); navigateur = await chromium.launch(); const seul = process.argv[2], t0 = Date.now();
  const N = PHRASES.length, lots = [0, 1, 2, 3].map(i => [Math.round(N * i / 4), Math.round(N * (i + 1) / 4)]);
  const l = [...lots.map(x => ['phrases', () => phrases(...x)]), ['phrases', phrasesDirectes], ['etancheite', etancheite], ['memoire', memoire], ['saisies', saisies], ['securite', securite], ['inventaire', inventaire]]
    .concat(TAILLES.map(t => ['widgets', () => widgets(...t)])).concat(...TAILLES.map(t => PAGES.map((x, i) => ['pages', () => pages(t[0], t[1], i)]))).filter(x => !seul || x[0] === seul);
  // La vitesse d'abord, seule : le reste fausserait la mesure. Puis quatre à la fois.
  if (!seul || seul === 'vitesse') await vitesse().catch(e => echecs.push('vitesse : ' + e.message));
  const file = l.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (file.length) { const x = file.shift(), d = Date.now(); await x[1]().then(() => { if (process.env.DUREES) console.log(x[0] + ' ' + ((Date.now() - d) / 1000).toFixed(1) + ' s'); }).catch(e => echecs.push(x[0] + ' : ' + String(e.message).split('\n').slice(0, 4).join(' '))); } }));
  await navigateur.close(); srv.close();
    Object.keys(sorties).forEach(k => console.log('\n' + k + '\n' + sorties[k].join('\n')));
  console.log('\n' + reussites + ' réussis, ' + echecs.length + ' échec(s), ' + Math.round((Date.now() - t0) / 1000) + ' s'); echecs.forEach(e => console.log('  ✘ ' + e.split('\n')[0]));
  process.exit(echecs.length ? 1 : 0);
})();
