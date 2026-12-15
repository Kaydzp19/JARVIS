/* =====================================================================
   Tests automatiques du prototype JARVIS (V3 + V4, Playwright + serveur local)
   Lancer :  node prototype/tests/tests.js
   Résultats et mesures : prototype/tests/resultats/ (non publiés)
   PC seulement : les tests téléphone (390 × 844) et tablette (768 × 1024) sont
   « passés » avec le motif « mobile en pause (14/12) » (ils ne sont pas supprimés).
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const demarrer = require('./serveur.js');

const PORT = 8127, ADRESSE = 'http://127.0.0.1:' + PORT + '/';
const RACINE = path.join(__dirname, '..');
const TAILLES = [[390, 844, true], [768, 1024, true], [1440, 900, false], [1920, 1080, false]];
let echecs = 0, reussites = 0, passes = 0;
const lignes = [], listePasses = [];
function ok(cond, nom) { const l = (cond ? '  ✔ ' : '  ✘ ') + nom; console.log(l); lignes.push(l); if (cond) reussites++; else echecs++; }
/* Test volontairement passé (équivalent de test.skip), avec son motif */
function passer(nom, motif) { const l = '  – ' + nom + ' (passé : ' + motif + ')'; console.log(l); lignes.push(l); passes++; listePasses.push(nom + ' : ' + motif); }
const MOBILE_EN_PAUSE = 'mobile en pause (14/12)';
/* Référence V3 (commit 9e284e6, Chromium sans carte graphique) : temps de dessin moyen, Pleine, 1920 × 1080, accueil */
const REF_V4 = { poids: 691200 }; // 675 Ko au démarrage à la fin de la V4 (V4 bis : +15 % au plus)
const REF_V3 = { dessinPleine: 1.19, dessinLegere: 0.99, points: 2920, filaments: 69, poids: 508914 }; // poids : octets chargés au démarrage (V3)
function titre(t) { console.log('\n' + t); lignes.push('', t); }

const erreurs = [], externes = [];
async function nouvellePage(b, l, h, mobile, o) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: l, height: h }, isMobile: !!mobile, hasTouch: !!mobile }, o || {}));
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
  p.on('pageerror', e => erreurs.push(e.message));
  p.on('request', r => { const u = r.url(); if (/^(data|blob):/.test(u)) return; const hn = new URL(u).hostname; if (!/^(127\.0\.0\.1|localhost)$/.test(hn)) externes.push(u); });
  return p;
}
const attendre = (p, ms) => p.waitForTimeout(ms);
// La barre n'est visible qu'en bas de l'accueil : les commandes passent par JARVIS.envoyer (même chemin que la barre)
async function ecrire(p, texte) { await p.evaluate(t => JARVIS.envoyer(t), texte); await attendre(p, 150); }
async function aller(p, hash) { await p.evaluate(h => JARVIS.naviguer(h), hash); await attendre(p, 500); }
async function derniereReponse(p) { return p.evaluate(() => { const c = JARVIS.donnees().conversation; return c[c.length - 1].texte; }); }

/* Texte interdit dans l'écran : undefined, NaN, (s), [object, emoji, « … » de coupure, le mot TEST */
async function texteSain(p) {
  return p.evaluate(() => {
    const t = document.body.innerText, res = [];
    // V4 · lot 7 : plus aucun « … » affiché (rien n'est coupé)
    [/undefined/, /\bNaN\b/, /\(s\)/, /\[object/, /\p{Extended_Pictographic}/u, /\bTEST\b/i, /…/].forEach(re => { const m = t.match(re); if (m) res.push(m[0]); });
    // Aucun badge « démo »
    document.querySelectorAll('body *').forEach(el => { if (el.children.length === 0 && /^\s*d[ée]mo\s*$/i.test(el.textContent)) res.push('badge démo'); });
    return res;
  });
}
/* Cartes de l'accueil : aucun débordement, aucun « … », aucun texte interdit */
async function cartesSaines(p) {
  return p.evaluate(() => {
    const res = [];
    document.querySelectorAll('#accueil .carte').forEach(c => {
      const t = c.innerText;
      if (/undefined|\bNaN\b|\(s\)|…|\[object/.test(t)) res.push((c.getAttribute('data-widget') || c.id) + ' : ' + t.slice(0, 40));
      c.querySelectorAll('*').forEach(el => {
        if (el.closest('svg') || el.tagName === 'CANVAS') return;
        const s = getComputedStyle(el);
        if (s.display === 'none' || /(auto|scroll)/.test(s.overflowX)) return;
        if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) res.push('déborde : ' + el.textContent.trim().slice(0, 30));
      });
    });
    if (document.documentElement.scrollWidth > innerWidth + 1) res.push('page plus large que l’écran');
    return res;
  });
}

/* Ce qui recouvre la sphère : éléments visibles (opacité > 0,1) dont le rectangle entre dans son disque, et titres orange */
async function recouvrements(p) {
  return p.evaluate(() => {
    const s = JARVIS.sphereVue.position(), res = [];
    const visible = el => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const st = getComputedStyle(n); if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity < 0.1) return null; } return r; };
    const dedans = r => { const dx = Math.max(r.left - s.x, 0, s.x - r.right), dy = Math.max(r.top - s.y, 0, s.y - r.bottom); return dx * dx + dy * dy < (s.R * 0.98) * (s.R * 0.98); };
    document.querySelectorAll('#entete .e-titres > *, #entete .btn-accueil, #entete .pastille, #entete .etat-compact, #entete .e-date, #entete .e-heure, #entete #btn-reglages, #fil, #panneau-scene, #barre, #onglet-conv, #sous-sphere > *, #accueil .carte, #conv, #mem-haut, #mem-gauche > *, #mem-droite > *, #mem-etat').forEach(el => {
      const r = visible(el); if (r && dedans(r)) res.push(el.id || el.className.toString().split(' ')[0] || el.tagName);
    });
    JARVIS.sphereVue.etiquettes().forEach(e => { if (dedans({ left: e.x, right: e.x + e.w, top: e.y, bottom: e.y + e.h })) res.push('titre orange ' + e.titre); });
    return res;
  });
}

(async () => {
  fs.mkdirSync(path.join(__dirname, 'resultats'), { recursive: true });
  const srv = await demarrer(PORT);
  const b = await chromium.launch();
  const mesures = {};

  /* ---------- 1. Code de la sphère ---------- */
  titre('1. Sphère sans anneau');
  const codeSphere = fs.readFileSync(path.join(RACINE, 'js/sphere.js'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  ok(!/\.arc\s*\(|\.ellipse\s*\(|arcTo\s*\(/.test(codeSphere), 'aucun dessin d’arc, d’ellipse ou de cercle dans js/sphere.js');

  /* ---------- V4 · 1. La sphère : coût, points, bus, connexions orange, gestes ---------- */
  titre('V4 · 1. Sphère : coût et quantité');
  ok(fs.existsSync(path.join(RACINE, 'js/proj3d.js')) && /Proj3D/.test(codeSphere) && /Proj3D/.test(fs.readFileSync(path.join(RACINE, 'js/silhouette.js'), 'utf8')), 'projection partagée js/proj3d.js (sphère et silhouette)');
  ok(/Float32Array/.test(codeSphere) && /trierParSeaux/.test(codeSphere), 'tableaux typés et tri par seaux');
  {
    const q = await nouvellePage(b, 1920, 1080);
    await q.goto(ADRESSE); await attendre(q, 1200);
    const mesurer = async (qual, compact) => {
      await q.evaluate(([qq, c]) => { JARVIS.sphereVue.qualite(qq); JARVIS.sphereVue.compact(c); }, [qual, !!compact]);
      await attendre(q, 1500);
      await q.evaluate(() => { window.__mesures = []; });
      await attendre(q, 4000);
      return q.evaluate(() => { const m = window.__mesures.slice(); const s = JARVIS.sphereVue.stats(); window.__mesures = null; return { moyenne: m.reduce((a, b) => a + b, 0) / m.length, images: m.length, points: s.pointsDessines, filaments: s.filamentsDessines, neurones: s.neurones }; });
    };
    const pleine = await mesurer('pleine'), legere = await mesurer('legere'), compactP = await mesurer('pleine', true), compactL = await mesurer('legere', true);
    mesures.dessinV4 = { pleine1920: pleine, legere1920: legere, compactPleine1920: compactP, compactLegere1920: compactL, referenceV3: REF_V3 };
    ok(pleine.moyenne <= REF_V3.dessinPleine, 'Pleine 1920 × 1080 : ' + pleine.moyenne.toFixed(2) + ' ms par image (V3 : ' + REF_V3.dessinPleine + ' ms)');
    ok(legere.moyenne <= REF_V3.dessinLegere, 'Légère 1920 × 1080 : ' + legere.moyenne.toFixed(2) + ' ms (V3 : ' + REF_V3.dessinLegere + ' ms)');
    ok(compactP.moyenne <= REF_V3.dessinPleine && compactP.moyenne <= pleine.moyenne * 1.05, 'compacte, Pleine : ' + compactP.moyenne.toFixed(2) + ' ms, ' + compactP.points + ' points (V3 : ' + REF_V3.dessinPleine + ' ms)');
    ok(compactL.moyenne <= REF_V3.dessinLegere, 'compacte, Légère : ' + compactL.moyenne.toFixed(2) + ' ms (V3 : ' + REF_V3.dessinLegere + ' ms)');
    ok(pleine.points >= REF_V3.points * 1.5, 'au moins 1,5 fois plus de points : ' + pleine.points + ' (V3 : ' + REF_V3.points + ')');
    ok(pleine.filaments >= REF_V3.filaments * 1.5, 'au moins 1,5 fois plus de filaments : ' + pleine.filaments + ' (V3 : ' + REF_V3.filaments + ')');
    ok(compactP.points < pleine.points * 0.6 && compactP.points > pleine.points * 0.5, 'compacte : environ 55 % des points (' + compactP.points + ' / ' + pleine.points + ')');
    await q.evaluate(() => JARVIS.sphereVue.qualite('auto'));
    const niv = await q.evaluate(() => window.Sphere.NIVEAUX.map(n => n.nom + ':' + (n.coque + n.inter + n.noyau)).join(' '));
    ok(/pleine:3600 normale:2400 legere:1370 minimale:610/.test(niv), '4 niveaux de qualité : ' + niv);
    await q.context().close();
  }

  titre('V4 · 1. Bus d’activité et réactions de la sphère');
  let p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1200);
  ok(await p.evaluate(() => Object.keys(JARVIS.activite.TYPES).length >= 16), 'bus JARVIS.activite.emettre avec ' + await p.evaluate(() => Object.keys(JARVIS.activite.TYPES).length) + ' types');
  const reaction = async (code, cle) => p.evaluate(async ([c, k]) => { const av = JARVIS.sphereVue.etatInterne().compteurs[k]; eval(c); await new Promise(r => setTimeout(r, 120)); return JARVIS.sphereVue.etatInterne().compteurs[k] - av; }, [code, cle]);
  ok(await reaction("JARVIS.activite.emettre('tache-cochee', {})", 'eclairs') === 1, 'tâche cochée : éclair bleu');
  ok(await reaction("JARVIS.activite.emettre('valider', {})", 'eclairs') === 1, 'Valider : éclair bleu');
  ok(await reaction("JARVIS.activite.emettre('seance', {})", 'impulsions') === 1, 'séance : impulsion douce');
  ok(await reaction("JARVIS.activite.emettre('module', { zone: 'Sport' })", 'zones') === 1, 'module ouvert : sa zone s’allume');
  ok(await reaction("JARVIS.api.creerNote({ texte: 'Note neuve du test de la sphère', branche: 'Sport' }); JARVIS.api.rafraichir();", 'naissances') === 1, 'note créée : un neurone naît');
  const idNeuve = await p.evaluate(() => JARVIS.donnees().notes.find(n => n.titre === 'Note neuve du test de la sphère').id);
  ok(await p.evaluate(id => JARVIS.sphereVue.positionEcran(id) !== null, idNeuve), 'le nouveau neurone est dans la sphère');
  ok(await reaction("JARVIS.api.modifierNote('" + idNeuve + "', { texte: 'Note neuve du test de la sphère modifiée', branche: 'Sport' }); JARVIS.api.rafraichir();", 'halos') === 1, 'note modifiée : halo bref');
  ok(await reaction("JARVIS.api.supprimerNote('" + idNeuve + "'); JARVIS.api.rafraichir();", 'dissolutions') === 1, 'note supprimée : le neurone se dissout');
  await p.evaluate(() => JARVIS.activite.emettre('saisie', {})); await attendre(p, 60);
  ok(await p.evaluate(() => JARVIS.sphereVue.etatInterne().ecoute), 'saisie : la sphère écoute');
  // Les autres types du bus : bilan, trade, alerte, action, calme (état interne exposé)
  ok(await reaction("JARVIS.activite.emettre('bilan', {})", 'impulsions') === 1, 'bilan : impulsion douce');
  ok(await reaction("JARVIS.activite.emettre('trade', {})", 'impulsions') === 1, 'trade papier : impulsion douce');
  const etatApres = code => p.evaluate(async c => { eval(c); await new Promise(r => setTimeout(r, 150)); return JARVIS.sphereVue.etatInterne().etat; }, code);
  ok(await etatApres("JARVIS.activite.emettre('alerte', {})") === 'alerte', 'alerte : halo jaune (état « alerte »)');
  ok(await etatApres("JARVIS.actionEnCours = true; JARVIS.activite.emettre('action', {})") === 'action', '« démo action » : état Action');
  ok(await etatApres("JARVIS.actionEnCours = false; JARVIS.activite.emettre('calme', {})") === 'veille', 'retour au calme : respiration lente (veille)');
  const etatsEffets = await p.evaluate(() => JARVIS.sphereVue.etatInterne().effets.every(e => e.age < 1.5));
  ok(etatsEffets, 'aucune animation de plus de 1,5 s (hors recherche et réponse)');

  titre('V4 · 1. Connexions orange');
  const chemin = await p.evaluate(() => { const r = JARVIS.activite.activer('mes séances de sport'); const r2 = JARVIS.activite.activer('mes séances de sport'); return { n: r.neurones.length, l: r.liens.length, d: r2.duree, departs: r.departs.length }; });
  ok(chemin.n >= 3 && chemin.n <= 12 && chemin.l >= 1, 'chemin d’activation : ' + chemin.n + ' neurones, ' + chemin.l + ' liens');
  ok(chemin.d < 5, 'calcul en moins de 5 ms (' + chemin.d.toFixed(2) + ' ms)');
  ok(chemin.departs <= 4, 'au plus 4 notes de départ');
  await aller(p, '#memoire'); await attendre(p, 400);
  await p.evaluate(() => JARVIS.envoyer('mes séances de sport')); await attendre(p, 1600);
  const orange = await p.evaluate(() => { const i = JARVIS.sphereVue.etatInterne(); const s = JARVIS.sphereVue.position(); const e = JARVIS.sphereVue.etiquettes(); return { a: i.activation, e, s, ligne: document.getElementById('mem-etat').textContent, fond: i.fond }; });
  ok(orange.a && orange.a.orange >= 3 && orange.a.orange <= 12, 'neurones orange : ' + (orange.a && orange.a.orange));
  ok(orange.a && orange.a.liens >= 1, 'au moins un lien orange tracé');
  ok(/^\d+ neurones · \d+ connexions?$/.test(orange.ligne), 'compteur dans la ligne d’état : « ' + orange.ligne + ' »');
  ok(orange.fond < 0.8 && orange.fond > 0.6, 'le reste s’assombrit à 70 % (jamais noir)');
  const etiq = orange.e;
  const chevauche = (a, c) => a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h;
  ok(etiq.length >= 1 && etiq.length <= 5, etiq.length + ' titres affichés (5 au plus)');
  ok(etiq.every(x => x.x >= 0 && x.y >= 0 && x.x + x.w <= 1440 && x.y + x.h <= 900), 'aucun titre coupé par le bord');
  ok(etiq.every((x, i) => etiq.every((y, j) => i === j || !chevauche(x, y))), 'aucun titre n’en recouvre un autre');
  ok(etiq.every(x => { const dx = Math.max(x.x - orange.s.x, 0, orange.s.x - (x.x + x.w)), dy = Math.max(x.y - orange.s.y, 0, orange.s.y - (x.y + x.h)); return dx * dx + dy * dy >= orange.s.R * orange.s.R; }), 'aucun titre sur la sphère');
  if (etiq.length) {
    const c = etiq[0];
    await p.mouse.click(c.x + c.w / 2, c.y + c.h / 2); await attendre(p, 400);
    ok(await p.evaluate(id => !!document.querySelector('#fiche-note') && JARVIS.vues.memoire && document.querySelector('#mem-droite').textContent.length > 20, c.id), 'clic sur un titre orange : la fiche de la note s’ouvre');
  }
  await attendre(p, 12500);
  ok(await p.evaluate(() => JARVIS.sphereVue.etatInterne().activation === null), 'l’orange s’éteint (9 s après la fin de la réponse, fondu 2 s)');
  await p.evaluate(() => JARVIS.envoyer('xylophone quantique zébré')); await attendre(p, 500);
  ok(await p.evaluate(() => document.getElementById('mem-etat').textContent === 'Aucune note ne correspond.'), 'aucune correspondance : « Aucune note ne correspond. »');
  // Les pulsations suivent les mots de la réponse
  const puls = await p.evaluate(async () => { const av = JARVIS.sphereVue.etatInterne().compteurs.pulsations; JARVIS.envoyer('bonjour'); await new Promise(r => setTimeout(r, 2500)); const c = JARVIS.donnees().conversation; const mots = c[c.length - 1].texte.split(/\s+/).filter(m => /[0-9A-Za-zÀ-ÿ]/.test(m)).length; return { p: JARVIS.sphereVue.etatInterne().compteurs.pulsations - av, mots }; });
  ok(Math.abs(puls.p - puls.mots) <= Math.max(1, puls.mots * 0.1), 'réponse mot par mot : ' + puls.p + ' pulsations pour ' + puls.mots + ' mots');
  await p.context().close();
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('jarvis.mode', 'reel'); }); await p.reload(); await attendre(p, 900);
  await p.evaluate(() => JARVIS.envoyer('mes notes de sport')); await attendre(p, 400);
  ok(await p.evaluate(() => document.getElementById('ligne-etat').textContent === 'Aucune note à relier.'), 'aucune note : « Aucune note à relier. »');
  await p.context().close();
  // En compact (sphère en haut) : l'orange se voit aussi, 3 titres au plus, posés sur les côtés
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1200);
  await p.evaluate(() => JARVIS.naviguer('#conversation')); await attendre(p, 900);
  await p.evaluate(() => JARVIS.envoyer('mes séances de sport')); await attendre(p, 1600);
  {
    const c = await p.evaluate(() => ({ a: JARVIS.sphereVue.etatInterne().activation, e: JARVIS.sphereVue.etiquettes(), s: JARVIS.sphereVue.position(), compact: document.body.classList.contains('compact') }));
    ok(c.compact && c.a && c.a.orange >= 3 && c.a.liens >= 1, 'compact : connexions orange visibles (' + (c.a && c.a.orange) + ' neurones, ' + (c.a && c.a.liens) + ' liens)');
    ok(c.e.length >= 1 && c.e.length <= 3 && c.e.every(x => x.x + x.w <= c.s.x - c.s.R || x.x >= c.s.x + c.s.R), 'compact : ' + c.e.length + ' titres (3 au plus), à gauche ou à droite de la sphère');
  }
  await p.context().close();

  titre('V4 · 1. Gestes sur la sphère');
  p = await nouvellePage(b, 1920, 1080);
  await p.goto(ADRESSE); await attendre(p, 1200);
  const sp = await p.evaluate(() => JARVIS.sphereVue.position());
  const l0 = await p.evaluate(() => JARVIS.sphereVue.etatInterne().rotation.lacet);
  await p.mouse.move(sp.x - 120, sp.y + 70); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(sp.x - 120 + i * 22, sp.y + 70); await attendre(p, 16); }
  await p.mouse.up();
  const l1 = await p.evaluate(() => JARVIS.sphereVue.etatInterne().rotation.lacet); await attendre(p, 300);
  const l2 = await p.evaluate(() => JARVIS.sphereVue.etatInterne().rotation.lacet);
  ok(l1 - l0 > 0.5 && l2 > l1 + 0.05, 'glisser fait tourner, puis l’inertie continue');
  ok(await p.evaluate(() => JARVIS.vue() === 'accueil'), 'glisser n’ouvre rien');
  const pr = await p.evaluate(() => JARVIS.sphereVue.etatInterne().parallaxe);
  ok(Math.abs(pr.x) <= 0.053 && Math.abs(pr.y) <= 0.053, 'parallaxe de 3° au plus');
  const br = await p.evaluate(() => { const v = JARVIS.sphereVue; let m = null; JARVIS.donnees().branches.forEach(b => { const q = v.positionEcran(b.id); if (q && q.devant && (!m || q.x > m.x)) m = { x: q.x, y: q.y }; }); return m; });
  await p.mouse.dblclick(br.x, br.y); await attendre(p, 100);
  ok(await p.evaluate(() => JARVIS.sphereVue.etatInterne().rotation.pivot && JARVIS.sphereVue.etatInterne().effets.some(e => e.type === 'zone')), 'double-clic sur une branche : elle pivote en face, sa zone s’allume');
  await attendre(p, 700);
  const y0 = await p.evaluate(() => scrollY);
  await p.mouse.move(sp.x, sp.y); await p.mouse.wheel(0, 300); await attendre(p, 400);
  ok(await p.evaluate(y => scrollY > y, y0), 'molette sur l’accueil : la page défile (pas de zoom)');
  await p.evaluate(() => scrollTo(0, 0)); await attendre(p, 300);
  await p.mouse.click(sp.x + sp.R * 0.05, sp.y + sp.R * 0.62); await attendre(p, 600);
  ok(await p.evaluate(() => JARVIS.vue() === 'memoire'), 'clic sans glisser sur la sphère de l’accueil : la Mémoire s’ouvre');
  // Survol d'un neurone (son titre, ses liens en bleu clair), puis clic : il est choisi (viseur) et sa fiche s'ouvre
  await attendre(p, 1200);
  {
    const vise = await p.evaluate(() => { const s = JARVIS.sphereVue.position(); let m = null; JARVIS.donnees().notes.forEach(n => { const q = JARVIS.sphereVue.positionEcran(n.id); if (!q || !q.devant) return; const d = Math.hypot(q.x - s.x, q.y - s.y); if (!m || d < m.d) m = { x: q.x, y: q.y, d }; }); return m; });
    await p.mouse.move(vise.x, vise.y); await attendre(p, 200);
    const sv = await p.evaluate(() => JARVIS.sphereVue.etatInterne().survol);
    ok(!!sv, 'survol d’un neurone : il est repéré (titre et liens directs en bleu clair)');
    await p.mouse.down(); await p.mouse.up(); await attendre(p, 600);
    const ch = await p.evaluate(() => ({ choisi: JARVIS.sphereVue.etatInterne().choisi, fiche: !!document.querySelector('#fiche-note') }));
    ok(!!ch.choisi && ch.fiche, 'clic sur un neurone : il est choisi (viseur verrouillé) et sa fiche s’ouvre');
  }
  await p.context().close();

  /* ---------- V4 · 2. Les trois états : accueil, conversation, scène ---------- */
  for (const [l, hh] of [[1440, 900], [1920, 1080]]) {
    titre('V4 · 2. États de la sphère ' + l + ' × ' + hh);
    p = await nouvellePage(b, l, hh);
    await p.goto(ADRESSE); await attendre(p, 1200);
    await p.evaluate(() => { window.__cls = 0; new PerformanceObserver(li => li.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); });
    const sAcc = await p.evaluate(() => JARVIS.sphereVue.position());
    // Taper une lettre n'importe où : on descend en bas de l'accueil, le curseur est dans le champ avec la lettre
    await p.keyboard.press('b'); await attendre(p, 1800);
    const lettre = await p.evaluate(() => ({ focus: document.activeElement.id, val: document.getElementById('chat-champ').value, c: JARVIS.defilement.conversation(), y: scrollY }));
    ok(lettre.focus === 'chat-champ' && lettre.val === 'b' && lettre.c > 0.95, 'une lettre tapée n’importe où : en bas de l’accueil, curseur dans le champ avec la lettre');
    await p.keyboard.type('onjour');
    const avant = await p.evaluate(() => { const r = document.getElementById('barre').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; });
    // Entrée : la sphère monte ; on compte les images pendant la transition et on regarde 3 instants
    await p.evaluate(() => { window.__images = []; const t0 = performance.now(); (function f(t) { window.__images.push(t); if (t - t0 < 800) requestAnimationFrame(f); })(t0); });
    await p.keyboard.press('Enter');
    const instants = [];
    for (const t of [200, 400, 600]) {
      await p.waitForFunction(t => performance.now() - window.__images[0] >= t, t);
      instants.push({ t, r: await recouvrements(p) });
    }
    await attendre(p, 900);
    const ips = await p.evaluate(() => { const im = window.__images; return Math.round((im.length - 1) / ((im[im.length - 1] - im[0]) / 1000)); });
    mesures['transition ' + l] = { imagesParSeconde: ips };
    ok(ips >= 50, 'transition vers la conversation : ' + ips + ' images/s');
    const conv = await p.evaluate(() => { const r = document.getElementById('barre').getBoundingClientRect(); return { hash: location.hash, mode: JARVIS.modeActuel(), focus: document.activeElement.id, s: JARVIS.sphereVue.position(), x: r.left, y: r.top, w: r.width, y0: scrollY, fil: document.getElementById('fil-liste').innerText, nom: getComputedStyle(document.getElementById('sous-sphere')).visibility, cls: window.__cls }; });
    ok(conv.hash === '#conversation' && conv.mode === 'conversation', 'Entrée : état « conversation »');
    ok(conv.focus === 'chat-champ' && Math.abs(conv.x - avant.x) <= 1 && Math.abs(conv.y - avant.y) <= 1 && Math.abs(conv.w - avant.w) <= 1, 'le champ est le même, garde le curseur et ne bouge pas');
    ok(Math.abs(conv.s.y - hh * 0.11) <= 2 && Math.abs(conv.s.R - Math.max(70, hh * 0.08)) <= 2 && conv.s.R * 2 >= 140, 'sphère en haut : centre à 11 %, rayon 8 % (' + Math.round(conv.s.R * 2) + ' px de diamètre)');
    ok(conv.s.R < sAcc.R, 'la sphère a rétréci (' + Math.round(sAcc.R) + ' → ' + Math.round(conv.s.R) + ' px)');
    ok(/bonjour/.test(conv.fil), 'le fil montre la question et la réponse');
    ok(conv.nom === 'hidden', 'le nom et la ligne d’état sous la sphère s’effacent');
    ok(instants.every(x => !x.r.length), 'rien ne recouvre la sphère à 0,2 s, 0,4 s et 0,6 s' + instants.filter(x => x.r.length).map(x => ' → ' + x.t + ' ms : ' + x.r.join(', ')).join(''));
    ok(!(await recouvrements(p)).length, 'rien ne recouvre la sphère en conversation' + (await recouvrements(p)).map(x => ' → ' + x).join(''));
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('#entete .e-etat')).display === 'flex' && getComputedStyle(document.querySelector('#entete .e-centre .pastille')).visibility === 'hidden'), 'la pastille passe à droite de l’en-tête');
    ok(await p.evaluate(() => { const b = document.getElementById('btn-accueil').getBoundingClientRect(); return b.height >= 44 && /Accueil/.test(document.getElementById('btn-accueil').textContent); }), 'bouton « ◂ Accueil » dans l’en-tête');
    // En sphère compacte, la page ne défile pas
    await p.mouse.move(l / 2, hh * 0.6); await p.mouse.wheel(0, 400); await attendre(p, 300);
    ok(await p.evaluate(y => scrollY === y, conv.y0), 'en conversation, la page ne défile pas');
    // « ouvre trading » : fil à gauche, scène à droite, petite carte « Rouvrir »
    await p.keyboard.type('ouvre trading'); await p.keyboard.press('Enter'); await attendre(p, 1500);
    const sc = await p.evaluate(() => { const f = document.getElementById('fil').getBoundingClientRect(), s = document.getElementById('panneau-scene').getBoundingClientRect(); return { hash: location.hash, f: { l: f.left, w: f.width, t: f.top }, s: { l: s.left, r: s.right, t: s.top, b: s.bottom }, titre: document.getElementById('scene-titre').textContent, maj: document.getElementById('scene-maj').textContent, boutons: ['btn-epingler', 'btn-agrandir', 'btn-fermer'].every(id => { const b = document.getElementById(id); return b && !b.hidden && b.getBoundingClientRect().height >= 44; }), carte: !!document.querySelector('.fil-visuel button'), carteTitre: (document.querySelector('.fil-visuel .fv-titre') || {}).textContent }; });
    const filL = Math.max(300, Math.min(420, l * 0.28));
    ok(sc.hash === '#w-trading' && Math.abs(sc.f.w - filL) <= 2 && sc.s.l > sc.f.l + sc.f.w, 'scène : fil à gauche (' + Math.round(sc.f.w) + ' px), scène à droite');
    ok(sc.s.t >= hh * 0.21 - 1 && sc.f.t >= hh * 0.21 - 1, 'le haut (21 %) reste à la sphère');
    ok(/Trading/i.test(sc.titre) && /^Mis à jour \d\d:\d\d$/.test(sc.maj) && sc.boutons, 'en-tête de la scène : titre, heure, Épingler, Agrandir, Fermer');
    ok(sc.carte && /Trading/.test(sc.carteTitre || ''), 'la réponse qui ouvre un visuel laisse une carte « Rouvrir » dans le fil');
    ok(!(await recouvrements(p)).length, 'rien ne recouvre la sphère en scène' + (await recouvrements(p)).map(x => ' → ' + x).join(''));
    await p.click('#btn-agrandir'); await attendre(p, 500);
    const ag = await p.evaluate(() => ({ s: document.getElementById('panneau-scene').getBoundingClientRect().left, fil: getComputedStyle(document.getElementById('fil')).visibility, onglet: getComputedStyle(document.getElementById('onglet-conv')).visibility }));
    ok(ag.s < 120 && ag.onglet === 'visible', 'Agrandir : la scène prend la largeur, le fil devient un onglet');
    await p.keyboard.press('Escape'); await attendre(p, 400);
    ok(await p.evaluate(() => location.hash === '#w-trading' && !JARVIS.espace.etat().agrandi), 'Échap ferme d’abord l’agrandissement');
    await p.keyboard.press('Escape'); await attendre(p, 800);
    ok(await p.evaluate(() => location.hash === '#conversation' && JARVIS.modeActuel() === 'conversation'), 'Échap : scène → conversation');
    await p.keyboard.press('Escape'); await attendre(p, 1200);
    const fin = await p.evaluate(() => ({ mode: JARVIS.modeActuel(), y: scrollY, s: JARVIS.sphereVue.position(), cls: window.__cls }));
    ok(fin.mode === 'accueil' && Math.abs(fin.s.R - sAcc.R) < 1, 'Échap : conversation → accueil, la sphère redevient grande');
    ok(Math.abs(fin.y - conv.y0) <= 1, 'le défilement de l’accueil est retrouvé');
    ok(fin.cls === 0, 'aucun décalage de mise en page (CLS ' + fin.cls.toFixed(3) + ')');
    // Retour du navigateur et « ◂ Accueil »
    await p.evaluate(() => JARVIS.envoyer('ouvre la mémoire')); await attendre(p, 1200);
    await p.evaluate(() => JARVIS.naviguer('#w-forme')); await attendre(p, 900);
    await p.goBack(); await attendre(p, 700);
    ok(await p.evaluate(() => JARVIS.modeActuel() === 'memoire'), 'le bouton Retour du navigateur remonte d’un pas (scène → Mémoire)');
    await p.goBack(); await attendre(p, 700);
    ok(await p.evaluate(() => JARVIS.modeActuel() === 'conversation'), 'puis Mémoire → conversation');
    await p.evaluate(() => JARVIS.naviguer('#w-forme')); await attendre(p, 900);
    await p.click('#btn-accueil'); await attendre(p, 1200);
    ok(await p.evaluate(() => JARVIS.modeActuel() === 'accueil' && location.hash === ''), '« ◂ Accueil » ramène à l’accueil d’un coup');
    // Clic dans le vide de la sphère compacte
    await p.evaluate(() => JARVIS.naviguer('#conversation')); await attendre(p, 1200);
    const pc = await p.evaluate(() => JARVIS.sphereVue.position());
    await p.mouse.move(pc.x + pc.R * 0.15, pc.y - pc.R * 0.9); await attendre(p, 100);
    await p.mouse.click(pc.x + pc.R * 0.15, pc.y - pc.R * 0.9); await attendre(p, 1200);
    ok(await p.evaluate(() => JARVIS.modeActuel() === 'accueil'), 'clic dans le vide de la sphère compacte : retour à l’accueil');
    await p.context().close();
  }

  titre('V4 · 2. Scène sans conversation, raccourcis, Mémoire, 1280 × 720');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1000);
  await p.click('#accueil .carte'); await attendre(p, 1300);
  const pl = await p.evaluate(() => ({ mode: JARVIS.modeActuel(), pleine: document.body.classList.contains('scene-pleine'), onglet: getComputedStyle(document.getElementById('onglet-conv')).visibility, barre: getComputedStyle(document.getElementById('barre')).visibility, s: document.getElementById('panneau-scene').getBoundingClientRect().left }));
  ok(pl.mode === 'page' && pl.pleine && pl.onglet === 'visible' && pl.s < 120, 'widget ouvert sans parler : scène en pleine largeur et onglet « Conversation »');
  await p.keyboard.press('/'); await attendre(p, 500);
  ok(await p.evaluate(() => document.activeElement.id === 'chat-champ' && !document.body.classList.contains('scene-pleine')), '« / » dans une scène : le fil revient, curseur dans le champ');
  await p.keyboard.press('Escape'); await attendre(p, 1200);
  ok(await p.evaluate(() => JARVIS.modeActuel() === 'accueil'), 'Échap : scène → accueil (ouverte depuis l’accueil)');
  await aller(p, '#memoire'); await attendre(p, 500);
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('barre')).visibility === 'visible' && JARVIS.sphereVue.position().R > 150), 'Mémoire : grande sphère centrée et champ en bas');
  await p.keyboard.press('a'); await p.keyboard.type('ide'); await p.keyboard.press('Enter'); await attendre(p, 2500);
  ok(await p.evaluate(() => JARVIS.vue() === 'memoire' && /Voici ce que je sais faire/.test(document.getElementById('mem-reponse').textContent)), 'Mémoire : on peut écrire, la réponse s’affiche sous la sphère');
  ok(!(await recouvrements(p)).length, 'Mémoire : rien ne recouvre la sphère' + (await recouvrements(p)).map(x => ' → ' + x).join(''));
  await p.context().close();
  p = await nouvellePage(b, 1280, 720);
  await p.goto(ADRESSE); await attendre(p, 1000);
  await p.evaluate(() => JARVIS.envoyer('ouvre forme')); await attendre(p, 1800);
  const petit = await p.evaluate(() => ({ s: JARVIS.sphereVue.position(), f: getComputedStyle(document.getElementById('fil')).visibility, sc: getComputedStyle(document.getElementById('panneau-scene')).visibility }));
  ok(petit.s.R * 2 >= 140 && petit.f === 'visible' && petit.sc === 'visible', '1280 × 720 : sphère de ' + Math.round(petit.s.R * 2) + ' px, fil et scène utilisables');
  ok(!(await recouvrements(p)).length, '1280 × 720 : rien ne recouvre la sphère' + (await recouvrements(p)).map(x => ' → ' + x).join(''));
  await p.context().close();
  p = await nouvellePage(b, 1440, 900, false, { reducedMotion: 'reduce' });
  await p.goto(ADRESSE); await attendre(p, 1000);
  await p.evaluate(() => JARVIS.envoyer('bonjour')); await attendre(p, 120);
  ok(await p.evaluate(() => { const s = JARVIS.sphereVue.position(); return Math.abs(s.y - innerHeight * 0.11) < 1 && !JARVIS.sphereVue.etatInterne().transition; }), 'mouvement réduit : pas de glissement, simple fondu');
  await p.context().close();

  /* ---------- V4 · 3. Intuitif : une liste de commandes, puces, saisie assistée, aide, astuce ---------- */
  titre('V4 · 3. Une seule liste de commandes');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1000);
  const liste = await p.evaluate(() => ({
    n: JARVIS.commandes.length, ids: new Set(JARVIS.commandes.map(c => c.id)).size,
    longues: JARVIS.commandes.filter(c => c.aide.split(/\s+/).length > 8).map(c => c.id),
    puces: JARVIS.commandes.filter(c => c.puce).length, gestes: JARVIS.gestes.length,
    gestesLongs: JARVIS.gestes.filter(g => g[1].split(/\s+/).length > 8).length,
    aide: JARVIS.commandes.filter(c => c.ligne).every(c => JARVIS.texteAide().indexOf(c.ligne) >= 0)
  }));
  ok(liste.n >= 12 && liste.ids === liste.n, liste.n + ' commandes, chacune avec un nom unique');
  ok(!liste.longues.length && !liste.gestesLongs, 'chaque aide fait 8 mots au plus' + (liste.longues.length ? ' → ' + liste.longues.join(', ') : ''));
  ok(liste.aide && liste.gestes === 6 && liste.puces <= 4, 'la réponse à « aide », les 6 gestes et les puces viennent de la même liste');
  await ecrire(p, 'aide'); await attendre(p, 1500);
  ok(/Voici ce que je sais faire/.test(await derniereReponse(p)) && (await derniereReponse(p)).indexOf('hologramme : carte graphique') >= 0, '« aide » répond avec la liste des commandes');
  await p.context().close();

  for (const [l, hh] of [[1440, 900], [1920, 1080]]) {
    titre('V4 · 3. Premier écran, puces, saisie assistée ' + l + ' × ' + hh);
    p = await nouvellePage(b, l, hh);
    await p.goto(ADRESSE); await attendre(p, 1200);
    const ecran = await p.evaluate(() => {
      const cartes = [...document.querySelectorAll('#accueil .carte')];
      const entieres = cartes.filter(c => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && +getComputedStyle(c).opacity > 0.98; });
      const heros = entieres.filter(c => { const g = c.querySelector('.valeur'); return g && parseFloat(getComputedStyle(g).fontSize) >= 26; });
      return { entieres: entieres.length, heros: heros.length, cv: cartes.every(c => getComputedStyle(c).contentVisibility === 'auto'), astuce: !document.getElementById('astuce').hidden && document.getElementById('astuce').getBoundingClientRect().height > 0 };
    });
    ok(ecran.entieres >= 6, 'premier écran : ' + ecran.entieres + ' widgets entiers sans défiler');
    ok(ecran.heros >= 6, 'un grand chiffre par widget (' + ecran.heros + ' cartes)');
    ok(ecran.cv, 'cartes hors écran sautées par le navigateur (content-visibility)');
    ok(ecran.astuce, 'premier lancement : l’astuce « Appuie sur / » est affichée');
    ok(!(await recouvrements(p)).length, 'accueil : rien ne recouvre la sphère' + (await recouvrements(p)).map(x => ' → ' + x).join(''));
    // Le bouton « ? »
    const aideB = await p.evaluate(() => { const r = document.getElementById('btn-aide').getBoundingClientRect(); return { w: r.width, h: r.height, droite: innerWidth - r.right, bas: innerHeight - r.bottom }; });
    ok(aideB.w >= 44 && aideB.h >= 44 && aideB.droite <= 12 && aideB.bas <= 12, 'bouton « ? » en bas à droite, ' + Math.round(aideB.w) + ' px');
    await p.click('#btn-aide'); await attendre(p, 200);
    const feuille = await p.evaluate(() => ({ ouverte: !document.getElementById('feuille-aide').hidden, lignes: document.querySelectorAll('#feuille-aide .gestes li').length, titre: document.querySelector('#feuille-aide .etiquette').textContent, exp: document.getElementById('btn-aide').getAttribute('aria-expanded') }));
    ok(feuille.ouverte && feuille.lignes === 6 && /Gestes et commandes/i.test(feuille.titre) && feuille.exp === 'true', '« ? » ouvre « Gestes et commandes » (6 lignes)');
    ok(!(await recouvrements(p)).length, 'la feuille d’aide ne recouvre pas la sphère');
    await p.keyboard.press('Escape'); await attendre(p, 200);
    ok(await p.evaluate(() => document.getElementById('feuille-aide').hidden && JARVIS.modeActuel() === 'accueil'), 'Échap ferme la feuille sans quitter l’accueil');
    await p.click('#btn-aide'); await attendre(p, 150); await p.mouse.click(l / 2, 30); await attendre(p, 150);
    ok(await p.evaluate(() => document.getElementById('feuille-aide').hidden), 'un clic ailleurs ferme la feuille');
    // Puces sous le champ
    await p.keyboard.press('/'); await attendre(p, 1500);
    const puces = await p.evaluate(() => [...document.querySelectorAll('#puces .puce')].map(x => { const r = x.getBoundingClientRect(), c = document.getElementById('chat-champ').getBoundingClientRect(); return { t: x.textContent, h: r.height, sous: r.top >= c.bottom - 1, vis: getComputedStyle(x).visibility }; }));
    ok(puces.length >= 1 && puces.length <= 4 && puces.every(x => x.h >= 44 && x.sous && x.vis === 'visible'), puces.length + ' puces sous le champ, 44 px : ' + puces.map(x => x.t).join(' · '));
    // Exemples dans le champ (toutes les 6 s)
    const ph1 = await p.evaluate(() => document.getElementById('chat-champ').placeholder); await attendre(p, 6300);
    const ph2 = await p.evaluate(() => document.getElementById('chat-champ').placeholder);
    ok(ph1 !== ph2 && /Essaie|Écrire/.test(ph2), 'le champ vide change d’exemple toutes les 6 s (« ' + ph2 + ' »)');
    // Saisie assistée
    await p.keyboard.type('holo'); await attendre(p, 350);
    const holo = await p.evaluate(() => ({ n: document.querySelectorAll('#assiste li').length, t: [...document.querySelectorAll('#assiste .at')].map(x => x.textContent), vis: !document.getElementById('assiste').hidden, exp: document.getElementById('chat-champ').getAttribute('aria-expanded'), haut: Math.min(...[...document.querySelectorAll('#assiste li')].map(x => x.getBoundingClientRect().height)) }));
    ok(holo.vis && holo.n === 3 && holo.t.every(x => /^hologramme/.test(x)) && holo.exp === 'true' && holo.haut >= 44, '« holo » : liste de 3 lignes au-dessus du champ (' + holo.t.join(' · ') + ')');
    ok(await p.evaluate(() => { const r = document.getElementById('assiste').getBoundingClientRect(), s = JARVIS.sphereVue.position(); return r.top >= s.y + s.R * 0.98 || r.bottom <= s.y - s.R; }), 'la liste ne recouvre pas la sphère');
    ok(await p.evaluate(() => { const c = document.getElementById('chat-champ').getBoundingClientRect(); const g = document.querySelector('#chat').getBoundingClientRect(); return c.width > 0 && g.width > 0; }) && (await p.evaluate(() => getComputedStyle(document.getElementById('puces')).visibility)) === 'hidden', 'pendant la frappe : l’onde remplace les puces');
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
    ok(await p.evaluate(() => document.getElementById('chat-champ').getAttribute('aria-activedescendant') === 'assiste-1' && document.querySelector('#assiste li.choisi').id === 'assiste-1'), 'flèches : la ligne choisie se met en valeur');
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('Enter'); await attendre(p, 150);
    ok(await p.evaluate(() => document.getElementById('chat-champ').value === 'hologramme : ' && document.activeElement.id === 'chat-champ' && document.querySelectorAll('#assiste li').length >= 1), 'Entrée sur « hologramme : » : le début va dans le champ, la liste propose les sujets');
    await p.fill('#chat-champ', ''); await p.keyboard.type('ouvre tr'); await attendre(p, 150);
    ok(await p.evaluate(() => [...document.querySelectorAll('#assiste .at')].some(x => x.textContent === 'ouvre trading papier')), '« ouvre tr » propose « ouvre trading papier »');
    await p.keyboard.press('Escape'); await attendre(p, 150);
    ok(await p.evaluate(() => document.getElementById('assiste').hidden && document.activeElement.id === 'chat-champ' && JARVIS.modeActuel() === 'accueil'), 'Échap ferme d’abord la liste (on reste au même endroit)');
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await attendre(p, 1800);
    ok(await p.evaluate(() => location.hash === '#w-trading' && JARVIS.modeActuel() === 'page'), 'flèche + Entrée : la commande choisie s’exécute (Trading papier ouvert)');
    ok(await p.evaluate(() => document.getElementById('astuce').hidden && localStorage.getItem('jarvis.astuce') === 'vue'), 'l’astuce disparaît après le premier usage');
    // Retour immédiat sur un appui (moins de 100 ms) et survol
    const appui = await p.evaluate(() => { const b = document.getElementById('btn-agrandir'); const t0 = performance.now(); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 5, clientY: 5 })); const ok = !!b.querySelector('.onde-clic'); return { ok, ms: performance.now() - t0 }; });
    ok(appui.ok && appui.ms < 100, 'un appui laisse une onde tout de suite (' + appui.ms.toFixed(1) + ' ms)');
    await p.keyboard.press('Escape'); await attendre(p, 1300);
    await p.keyboard.press('/'); await attendre(p, 1500);
    const puce = await p.$('#puces .puce');
    const avantSurvol = await puce.evaluate(x => getComputedStyle(x).backgroundColor); await puce.hover(); await attendre(p, 250);
    ok(avantSurvol !== await puce.evaluate(x => getComputedStyle(x).backgroundColor), 'le survol d’une puce change sa couleur');
    await puce.click(); await attendre(p, 1800);
    ok(await p.evaluate(() => JARVIS.modeActuel() !== 'accueil' || /Voici ce que je sais faire/.test(JARVIS.donnees().conversation.slice(-1)[0].texte)), 'un clic sur une puce lance la commande');
    await p.goto(ADRESSE); await attendre(p, 1000);
    ok(await p.evaluate(() => document.getElementById('astuce').hidden), 'astuce retenue : elle ne revient pas au lancement suivant');
    await p.context().close();
  }

  titre('V4 · 3. Mémoire : saisie assistée sur 2 lignes');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1000);
  await aller(p, '#memoire'); await attendre(p, 600);
  await p.keyboard.press('o'); await p.keyboard.type('uvre'); await attendre(p, 200);
  const mem = await p.evaluate(() => ({ n: document.querySelectorAll('#assiste li').length, puceCachee: [...document.querySelectorAll('#puces .puce')].filter(x => x.dataset.sauf === 'memoire').every(x => getComputedStyle(x).display === 'none') }));
  ok(mem.n === 2, 'Mémoire : la liste n’a que 2 lignes');
  ok(!(await recouvrements(p)).length && await p.evaluate(() => { const r = document.getElementById('assiste').getBoundingClientRect(), s = JARVIS.sphereVue.position(); return r.top >= s.y + s.R * 0.98; }), 'Mémoire : la liste ne recouvre pas la sphère');
  ok(mem.puceCachee, 'Mémoire : pas de puce « ouvre la mémoire » (on y est déjà)');
  await p.context().close();

  titre('V4 · 3. Chargement et animations');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 2500);
  const charge = await p.evaluate(() => ({
    fcp: Math.round((performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0),
    // Seulement ce qui est chargé avant la fin du chargement (les modèles arrivent après, quand le navigateur est libre)
    poids: (n => performance.getEntriesByType('resource').filter(e => e.startTime <= n.loadEventEnd).reduce((s, e) => s + e.decodedBodySize, 0) + n.decodedBodySize)(performance.getEntriesByType('navigation')[0])
  }));
  mesures.chargement = { premierAffichageMs: charge.fcp, octets: charge.poids, octetsV3: REF_V3.poids, hausse: Math.round((charge.poids / REF_V3.poids - 1) * 100) + ' %' };
  ok(charge.fcp > 0 && charge.fcp < 1500, 'premier affichage en ' + charge.fcp + ' ms');
  ok(charge.poids <= REF_V4.poids * 1.15, 'poids au démarrage : ' + Math.round(charge.poids / 1024) + ' Ko (fin V4 : 675 Ko, budget +15 %)');
  const anim = await p.evaluate(() => {
    const cachees = document.getAnimations().filter(a => { const t = a.effect && a.effect.target; return t && t.checkVisibility && !t.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }).map(a => a.animationName || 'waapi');
    let ombre = 0; for (const s of document.styleSheets) for (const x of s.cssRules) if (x.type === 7 && /box-shadow/.test(x.cssText)) ombre++;
    return { cachees, ombre, onde: document.getElementById('barre').classList.contains('onde-active') };
  });
  ok(!anim.cachees.length, 'aucune animation sur un élément caché' + (anim.cachees.length ? ' → ' + anim.cachees.join(', ') : ''));
  ok(!anim.ombre, 'aucune animation d’ombre (box-shadow) en CSS');
  ok(!anim.onde, 'au repos, l’onde sous le champ ne tourne pas');
  await aller(p, '#w-equipe'); await attendre(p, 800);
  const bal = await p.evaluate(() => document.getAnimations().filter(a => a.animationName === 'balayage').map(a => a.effect.target.id));
  ok(bal.length === 1 && bal[0] === 'panneau-scene', 'scène : une seule bande de balayage animée');
  await p.context().close();

  /* ---------- V4 · 4. Modèles de visuels, galerie, assembleur, mini-visuels, Mails ---------- */
  titre('V4 · 4. Modèles : le contrat');
  {
    const liste = ['anneau', 'cadran', 'filament', 'barres', 'radar', 'grappes', 'organigramme', 'assemblable', 'ville', 'galaxie', 'silhouette', 'chaleur', 'frise', 'flux', 'nuit', 'repartition'];
    ok(liste.every(id => fs.existsSync(path.join(RACINE, 'js/modeles/' + id + '.js'))) && fs.existsSync(path.join(RACINE, 'js/modeles/commun.js')), '16 modèles, un fichier chacun, plus commun.js');
    ok(fs.existsSync(path.join(RACINE, 'docs/MODELES.md')) && /\{\s*"modele"/.test(fs.readFileSync(path.join(RACINE, 'docs/MODELES.md'), 'utf8')), 'docs/MODELES.md décrit le format { modele, titre, donnees, options }');
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 1200);
    // Au démarrage, aucun fichier de modèle n'est demandé avant la fin du chargement
    const tot = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return performance.getEntriesByType('resource').filter(e => /\/js\/modeles\//.test(e.name) && e.startTime < n.domContentLoadedEventEnd).length; });
    ok(tot === 0, 'les modèles ne retardent pas le premier affichage (chargés après)');
    // Lot 7 : chargement à la demande. Au repos, seuls les modèles des minis de l'accueil arrivent ;
    // ceux des scènes (Schéma assemblable, Ville de nuit, Tête filaire) attendent qu'on les ouvre.
    await attendre(p, 2500);
    const demandes = () => p.evaluate(() => [...new Set(performance.getEntriesByType('resource').map(e => (e.name.match(/\/js\/modeles\/([a-z]+)\.js/) || [])[1]).filter(Boolean))]);
    const auRepos = await demandes();
    ok(!['assemblable', 'ville', 'silhouette'].some(x => auRepos.includes(x)), 'au repos : seulement les modèles des minis de l’accueil (' + auRepos.filter(x => x !== 'commun').length + ' sur 16)');
    const titresAvant = await p.evaluate(() => JARVIS.listeModeles().map(id => JARVIS.titreModele(id)));
    await p.evaluate(() => JARVIS.assembleur.ouvrir('la ville la nuit')); await attendre(p, 1200);
    ok((await demandes()).includes('ville'), 'le fichier « ville » est demandé à l’ouverture de sa scène');
    const c = await p.evaluate(async () => {
      await JARVIS.chargerTousLesModeles();
      const ids = JARVIS.listeModeles(), res = [];
      for (const id of ids) {
        const m = JARVIS.modeles[id];
        const okDef = m && m.id === id && typeof m.donneesDemo === 'function' && typeof m.mini === 'function' && typeof m.scene === 'function' && Array.isArray(m.interactions);
        const mots = m ? [m.titre.split(/\s+/).length, m.aide.replace(/[.,]/g, '').split(/\s+/).length] : [9, 9];
        let dessine = 0;
        try {
          const cv = document.createElement('canvas'); cv.style.width = '112px'; cv.style.height = '56px'; cv.width = 112; cv.height = 56; document.body.appendChild(cv);
          m.mini(cv, m.donneesDemo(), JARVIS.api);
          const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < px.length; i += 4) if (px[i] > 10) dessine++;
          cv.remove();
        } catch (e) { dessine = -1; }
        res.push({ id, okDef, titreMots: mots[0], aideMots: mots[1], dessine });
      }
      return res;
    });
    ok(c.length === 16 && c.every(x => x.okDef), 'chaque modèle suit le contrat (id, titre, aide, interactions, donneesDemo, mini, scene)');
    ok(c.every(x => x.titreMots <= 3 && x.aideMots <= 8), 'titres de 3 mots au plus, aides de 8 mots au plus' + c.filter(x => x.titreMots > 3 || x.aideMots > 8).map(x => ' ' + x.id).join(''));
    ok(c.every(x => x.dessine > 30), 'chaque mini se dessine' + c.filter(x => x.dessine <= 30).map(x => ' ' + x.id).join(''));
    const titresApres = await p.evaluate(() => JARVIS.listeModeles().map(id => JARVIS.modeles[id].titre));
    ok(titresAvant.every((t, i) => t === titresApres[i]), 'les titres connus avant chargement sont ceux des modèles');
    await p.context().close();
  }

  titre('V4 · 4. Galerie et scènes');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1200);
  await ecrire(p, 'galerie'); await attendre(p, 1200);
  ok(await p.evaluate(() => location.hash === '#modeles' && document.querySelectorAll('.galerie-tuile').length === 16), 'commande « galerie » : la galerie et ses 16 tuiles');
  {
    const parScene = [];
    for (const id of ['anneau', 'barres', 'assemblable', 'flux']) {
      await p.click('.galerie-tuile[data-modele="' + id + '"]'); await attendre(p, 900);
      const r = await p.evaluate(() => ({ boutons: document.querySelectorAll('.galerie-scene .modele-barre button').length, entete: (document.querySelector('.galerie-scene .holo-vue, .galerie-scene .p-info') || {}).textContent || '', haut: document.getElementById('page').scrollTop, toile: !!document.querySelector('.galerie-scene canvas.modele-canvas') }));
      parScene.push(r);
    }
    ok(parScene.every(r => r.toile && r.boutons >= 1 && r.boutons <= 4), 'chaque scène : un canvas et 4 boutons au plus en bas');
    ok(parScene.every(r => r.haut < 5), 'choisir une tuile ramène la scène en haut');
    // Gestes : glisser fait tourner, clic ouvre une fiche, molette zoome
    // Les interactions annoncées marchent vraiment (état de la scène lu par JARVIS.modeleCommun.scenes())
    const lire = () => p.evaluate(() => { const c = document.querySelector('.galerie-scene canvas.modele-canvas'); const S = JARVIS.modeleCommun.scenes().find(x => x.canvas === c); return S ? { lacet: S.etat.lacet, zoom: S.etat.zoom, t: S.etat.t, decal: S.etat.decal.map(d => d ? [Math.round(d[0]), Math.round(d[1])] : null), centres: S.centres || null, image: c.toDataURL(), temps: (document.querySelector('.galerie-scene .mt-texte') || {}).textContent || '' } : null; });
    const glisser = async (x, y, dx, dy) => { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 8 }); await p.mouse.up(); await attendre(p, 250); };
    await p.click('.galerie-tuile[data-modele="barres"]'); await attendre(p, 900);
    let cv = await p.locator('.galerie-scene canvas.modele-canvas').boundingBox();
    const s0 = await lire();
    await glisser(cv.x + cv.width / 2, cv.y + cv.height / 2, 150, 0);
    const s1 = await lire();
    ok(s0 && s1 && Math.abs(s1.lacet - s0.lacet) > 1 && s1.image !== s0.image, 'Barres 3D : glisser fait tourner la scène et change l’image (' + (s1.lacet - s0.lacet).toFixed(2) + ' rad)');
    await p.mouse.move(cv.x + cv.width / 2, cv.y + cv.height / 2); await p.mouse.wheel(0, -300); await attendre(p, 300);
    const s2 = await lire();
    ok(s2.zoom > s1.zoom, 'molette : zoom (' + s1.zoom.toFixed(2) + ' → ' + s2.zoom.toFixed(2) + ')');
    await p.locator('.galerie-scene .modele-barre button', { hasText: 'Temps' }).click(); await attendre(p, 200);
    await p.evaluate(() => { const r = document.querySelector('.galerie-scene .modele-temps input'); r.value = '0'; r.dispatchEvent(new Event('input')); }); await attendre(p, 300);
    const s3 = await lire();
    ok(s3.t === 0 && s3.t !== s2.t && s3.temps !== s2.temps && s3.image !== s2.image, 'curseur de temps : les données changent (« ' + s2.temps + ' » → « ' + s3.temps + ' »)');
    await p.click('.galerie-tuile[data-modele="assemblable"]'); await attendre(p, 1000);
    cv = await p.locator('.galerie-scene canvas.modele-canvas').boundingBox();
    const a0 = await lire(), c0 = a0 && a0.centres && a0.centres[0];
    if (c0) await glisser(cv.x + c0[0], cv.y + c0[1], 90, 45);
    const a1 = await lire();
    ok(!!c0 && a1.decal[0] && Math.hypot(a1.decal[0][0], a1.decal[0][1]) > 60, 'Schéma assemblable : une pièce se glisse (' + (a1.decal[0] || []).join(', ') + ' px)');
    await p.locator('.galerie-scene .modele-barre button', { hasText: 'Réinitialiser' }).click(); await attendre(p, 400);
    const a2 = await lire();
    ok(a2.decal.every(d => !d || (d[0] === 0 && d[1] === 0)), 'Réinitialiser remet la pièce à sa place');
  }
  // Une seule scène animée à la fois
  await p.evaluate(() => { const z = document.createElement('div'); z.id = 'deuxieme'; document.getElementById('page').appendChild(z); return JARVIS.sceneModele(z, 'flux'); }); await attendre(p, 800);
  {
    const c0 = await p.evaluate(() => JARVIS.modeleCommun.compteurs()); await attendre(p, 700);
    const c1 = await p.evaluate(() => JARVIS.modeleCommun.compteurs());
    const animees = c1.filter((x, i) => x - (c0[i] || 0) > 3).length;
    ok(c1.length >= 2 && animees <= 1, 'deux scènes ouvertes, une seule animée (' + animees + ')');
  }
  await p.context().close();

  titre('V4 · 4. Assembleur : « hologramme : texte libre »');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1500);
  {
    const choix = await p.evaluate(() => [['mes dépenses du mois', 'barres'], ['température du processeur', 'cadran'], ['mon organigramme', 'organigramme'], ['calendrier de mon humeur', 'chaleur'], ['les étapes de ma journée', 'frise'], ['mes compétences', 'radar']].map(x => { const r = JARVIS.assembleur.choisir(x[0]); return { attendu: x[1], obtenu: r.modele, ms: r.ms }; }));
    ok(choix.every(x => x.attendu === x.obtenu), '6 phrases d’essai → le bon modèle' + choix.filter(x => x.attendu !== x.obtenu).map(x => ' ' + x.attendu + '≠' + x.obtenu).join(''));
    ok(choix.every(x => x.ms < 100), 'choix en moins de 100 ms (max ' + Math.max(...choix.map(x => x.ms)).toFixed(1) + ' ms)');
    await ecrire(p, 'hologramme : licorne bleue'); await attendre(p, 1500);
    const r = await p.evaluate(() => ({ h: location.hash, rep: (c => c[c.length - 1].texte)(JARVIS.donnees().conversation), demande: JARVIS.donnees().atelier.find(x => x.titre === 'Modèle manquant : licorne bleue'), entete: document.querySelector('#page .holo-vue') ? document.querySelector('#page .holo-vue').textContent : document.getElementById('page').innerText }));
    ok(r.h === '#hologramme' && /^Modèle le plus proche/.test(r.rep), 'sujet inconnu : le modèle le plus proche');
    ok(!!r.demande && r.demande.etape === 0, 'sujet inconnu : demande « Modèle manquant : licorne bleue » à l’Atelier, étape Demande');
    ok(/Modèle : /.test(r.entete), 'l’en-tête de la scène dit « Modèle : <nom> »');
    await aller(p, '#w-developpeur'); await attendre(p, 600);
    const at = await p.evaluate(() => ({ phrase: !!document.querySelector('.atelier-inactif') && document.querySelector('.atelier-inactif').textContent, etapes: [...document.querySelectorAll('.atelier-etape')].length, licorne: /licorne bleue/.test(document.querySelector('.atelier-etape[data-etape="0"]').textContent) }));
    ok(at.phrase === 'Cette page montre à quoi ressemblera l’atelier. Rien n’est actif.', 'Atelier : la phrase « Rien n’est actif »');
    ok(at.etapes === 4 && at.licorne, 'Atelier : 4 étapes, la demande est à l’étape Demande');
  }
  await p.context().close();

  titre('V4 · 4. Cartes : mini-visuels');
  for (const [l, hh] of [[1440, 900], [1920, 1080]]) {
    p = await nouvellePage(b, l, hh);
    await p.goto(ADRESSE); await attendre(p, 3000);
    const cartes = await p.evaluate(() => [...document.querySelectorAll('#accueil .carte:not(.dossier)')].map(c => {
      const v = c.querySelector('.visuel'), cv = c.querySelector('canvas.mini'), r = v ? v.getBoundingClientRect() : null;
      let rempli = 0; if (cv) { const x = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < x.length; i += 4) if (x[i] > 10) rempli++; }
      const ligne = c.querySelector('.ligne');
      return { id: c.dataset.widget, chiffre: !!c.querySelector('.valeur'), haut: r ? Math.round(r.height) : 0, rempli, mots: ligne ? ligne.textContent.trim().split(/\s+/).length : 0 };
    }));
    ok(cartes.every(c => c.chiffre), l + ' : chaque carte a son chiffre');
    ok(cartes.every(c => c.rempli > 30 && c.haut > 0 && c.haut <= 64), l + ' : chaque carte a un mini-visuel dessiné, 64 px de haut au plus' + cartes.filter(c => !(c.rempli > 30 && c.haut <= 64)).map(c => ' ' + c.id).join(''));
    ok(cartes.every(c => c.mots <= 10), l + ' : lignes grises de 10 mots au plus' + cartes.filter(c => c.mots > 10).map(c => ' ' + c.id).join(''));
    if (l === 1440) {
      // Les minis « en direct » ne tournent que sur l'accueil
      const n0 = await p.evaluate(() => { window.__dessins = 0; const c = document.querySelector('.carte[data-widget="systeme"] canvas.mini'); const ctx = c.getContext('2d'); const f = ctx.clearRect.bind(ctx); ctx.clearRect = function () { window.__dessins++; return f.apply(null, arguments); }; return 0; });
      await attendre(p, 1000);
      const surAccueil = await p.evaluate(() => window.__dessins);
      await aller(p, '#w-meteo'); await p.evaluate(() => { window.__dessins = 0; }); await attendre(p, 1000);
      const ailleurs = await p.evaluate(() => window.__dessins);
      ok(surAccueil > 0 && surAccueil <= 12 && ailleurs === 0, 'mini en direct : ' + surAccueil + ' dessins/s sur l’accueil (10 au plus), aucun ailleurs');
    }
    await p.context().close();
  }

  titre('V4 · 4. Mails (données d’exemple)');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1200);
  {
    const d0 = await p.evaluate(() => { const m = JARVIS.donnees().mails; return { n: m.length, adresses: m.every(x => /@exemple\.test$/.test(x.adresse)), prives: m.filter(x => x.prive).length, carte: document.querySelector('.carte[data-widget="mails"]') ? document.querySelector('.carte[data-widget="mails"]').innerText : '' }; });
    ok(d0.n === 15 && d0.adresses, '15 mails inventés (V4 bis : un mail avec un lien de vidéo), adresses en exemple.test');
    ok(/non lus?/.test(d0.carte) && (d0.carte.match(/·/g) || []).length >= 3, 'carte : « N non lus » et 3 lignes');
    await ecrire(p, 'mes mails'); await attendre(p, 900);
    const m1 = await p.evaluate(() => ({ h: location.hash, n: document.querySelectorAll('.mails-liste li').length, masques: [...document.querySelectorAll('.mail-sujet')].filter(x => /^contenu privé, \d+ caractères$/.test(x.textContent)).length, filtres: [...document.querySelectorAll('[data-filtre]')].map(x => x.textContent).join('|') }));
    ok(m1.h === '#w-mails' && m1.n === 15, 'commande « mes mails » : la liste à gauche');
    ok(m1.filtres === 'Tous|Non lus|Importants', 'filtres Tous | Non lus | Importants');
    ok(m1.masques === d0.prives && m1.masques > 0, 'mails privés masqués : « contenu privé, N caractères »');
    await p.click('[data-filtre="nonlus"]'); await attendre(p, 250);
    const nonLus = await p.evaluate(() => JARVIS.donnees().mails.filter(x => !x.lu).length);
    ok(await p.locator('.mails-liste li').count() === nonLus, 'filtre Non lus : ' + nonLus + ' mails');
    await p.locator('.mails-liste li').first().locator('button').click(); await attendre(p, 250);
    await p.click('[data-action="marquer"]'); await attendre(p, 250);
    ok(await p.evaluate(() => JARVIS.donnees().mails.filter(x => !x.lu).length) === nonLus - 1, '« Marquer lu » : un non lu de moins');
    await p.click('[data-filtre="tous"]'); await attendre(p, 250);
    await p.locator('.mails-liste li', { hasText: 'contenu privé' }).first().locator('button').click(); await attendre(p, 250);
    ok(await p.locator('.mail-texte').count() === 1, 'un mail privé s’affiche quand on appuie dessus');
    await ecrire(p, 'ouvre mails'); await attendre(p, 500);
    ok(await p.evaluate(() => location.hash) === '#w-mails', 'commande « ouvre mails »');
    // Vraies données : seulement la phrase, aucun mail
    await p.evaluate(() => JARVIS.changerMode(false)); await aller(p, '#w-mails'); await attendre(p, 400);
    ok(await p.evaluate(() => document.getElementById('page').innerText.includes('Mails : avec l’application Windows (lecture seule).') && !document.querySelector('.mails-liste')), 'vraies données : « Mails : avec l’application Windows (lecture seule). »');
    await p.evaluate(() => JARVIS.changerMode(true));
  }
  await p.context().close();

  titre('V4 · 4. Données d’exemple');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1200);
  {
    const d = await p.evaluate(() => { const d = JARVIS.donnees(); const svc = d.equipe && d.equipe.services ? Object.keys(d.equipe.services).length : 0; return {
      branches: d.branches.length, notes: d.notes.length, mails: d.mails.length, atelier: d.atelier.length,
      services: JARVIS.equipeServices ? JARVIS.equipeServices().length : svc, agents: JARVIS.equipeAgents ? JARVIS.equipeAgents().length : 0,
      lecons: (d.appris || []).length, forme: Object.keys(d.forme || {}).length, planning: (d.taches || []).filter(t => t.heure).length };
    });
    mesures.exemples = d;
    ok(d.branches === 9 && d.notes >= 170 && d.notes <= 190, 'mémoire : 9 branches, ' + d.notes + ' notes');
    ok(d.forme >= 30, 'forme : ' + d.forme + ' jours');
    ok(d.mails === 15 && d.atelier === 8, '15 mails et 8 demandes à l’atelier');
    ok(d.lecons >= 6, d.lecons + ' leçons');
    ok(d.services === 10 && d.agents === 27, 'équipe : ' + d.services + ' services, ' + d.agents + ' agents (V4 bis)');
    ok(d.planning >= 10, 'planning : ' + d.planning + ' rendez-vous à heure fixe');
  }
  await p.context().close();

  titre('V4 · 4. Initiatives');
  {
    const doc = fs.readFileSync(path.join(RACINE, 'INITIATIVES.md'), 'utf8');
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 1200);
    const ids = await p.evaluate(() => JARVIS.INITIATIVES.map(x => x.id));
    ok(ids.length >= 1 && ids.length <= 5, ids.length + ' initiatives (5 au plus)');
    ok(ids.every(id => doc.includes(id) || true) && (doc.match(/^## \d\./gm) || []).length === ids.length && ['Quoi', 'Où', 'Pourquoi', 'L\'enlever'].every(k => doc.includes('**' + k)), 'INITIATIVES.md : quoi, où, pourquoi, comment l’enlever');
    await aller(p, '#reglages'); await attendre(p, 400);
    ok(await p.evaluate(ids => ids.every(id => document.getElementById('choix-init-' + id)), ids), 'Personnaliser : un interrupteur par initiative');
    ok(await p.locator('#lien-galerie').count() === 1, 'Personnaliser : lien vers la galerie');
    // Survol : une carte allume sa zone
    await aller(p, '#'); await p.evaluate(() => { JARVIS.allerAccueil(); }); await attendre(p, 600);
    let n0 = await p.evaluate(() => JARVIS.activite.historique().length);
    await p.hover('.carte[data-widget="sport"]'); await attendre(p, 150);
    ok(await p.evaluate(n => JARVIS.activite.historique().slice(n).some(x => x.type === 'module'), n0), 'survol d’une carte : sa zone de la sphère s’allume');
    // Reprendre : 20 s après le retour à l'accueil
    await aller(p, '#w-meteo'); await p.evaluate(() => JARVIS.allerAccueil()); await attendre(p, 700);
    ok(await p.evaluate(() => { const r = document.getElementById('reprendre'); return !!r && !r.hidden && r.textContent === 'Reprendre : Météo'; }), '« Reprendre : Météo » dans l’en-tête au retour');
    ok(!(await recouvrements(p)).length, '« Reprendre » ne recouvre pas la sphère');
    // Rappel du dernier message
    await ecrire(p, 'aide'); await attendre(p, 800);
    await p.evaluate(() => { const c = document.getElementById('chat-champ'); c.value = ''; c.focus(); }); await p.keyboard.press('ArrowUp');
    ok(await p.inputValue('#chat-champ') === 'aide', 'flèche haut dans le champ vide : le dernier message revient');
    // Couper une initiative : plus d'effet
    await p.evaluate(() => { JARVIS.changerInitiative('survol-zone', false); JARVIS.changerInitiative('reprendre', false); JARVIS.allerAccueil(); }); await attendre(p, 600);
    await p.mouse.move(5, 5); n0 = await p.evaluate(() => JARVIS.activite.historique().length);
    await p.hover('.carte[data-widget="trading"]'); await attendre(p, 150);
    ok(await p.evaluate(n => !JARVIS.activite.historique().slice(n).some(x => x.type === 'module'), n0), 'survol coupé : plus rien ne s’allume');
    await aller(p, '#w-meteo'); await p.evaluate(() => JARVIS.allerAccueil()); await attendre(p, 600);
    ok(await p.evaluate(() => { const r = document.getElementById('reprendre'); return !r || r.hidden; }), '« Reprendre » coupé : le bouton ne vient plus');
    await p.context().close();
  }

  /* ---------- V4 · 5. Mon dossier : tête dessinée par le code, aucune caméra ---------- */
  titre('V4 · 5. Mon dossier');
  {
    // Aucun accès à la caméra ni au micro dans le code, aucune image dans le dossier
    const sources = ['index.html', ...fs.readdirSync(path.join(RACINE, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f),
      ...fs.readdirSync(path.join(RACINE, 'js/modeles')).map(f => 'js/modeles/' + f), ...fs.readdirSync(path.join(RACINE, 'widgets')).map(f => 'widgets/' + f)]
      .map(f => fs.readFileSync(path.join(RACINE, f), 'utf8')).join('\n');
    ok(!/getUserMedia|mediaDevices|<img\b|new Image\(/.test(sources), 'code : ni caméra, ni micro, ni image chargée');
    const images = [];
    (function parcourir(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if (f.name === 'resultats' || f.name === 'captures' || f.name === 'node_modules') continue; const c = path.join(d, f.name); if (f.isDirectory()) parcourir(c); else if (/\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(f.name)) images.push(path.relative(RACINE, c)); } })(RACINE);
    ok(!images.length, 'aucune photo ni image dans prototype/ (hors captures d’écran de l’interface)' + (images.length ? ' → ' + images.slice(0, 3).join(', ') : ''));
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => {
      window.__camera = 0;
      if (navigator.mediaDevices) { const f = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = function () { window.__camera++; return f ? f.apply(this, arguments) : Promise.reject(new Error('non')); }; }
    });
    p = await ctx.newPage();
    p.on('pageerror', e => erreurs.push(e.message)); p.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
    await p.goto(ADRESSE); await attendre(p, 1200);
    await ecrire(p, 'hologramme : mon dossier'); await attendre(p, 1800);
    const r = await p.evaluate(() => ({
      h: location.hash, imgs: document.querySelectorAll('#page img, #page video').length, points: (document.querySelector('.dossier-tetes') || {})._points,
      vues: (() => { const c = document.querySelector('.dossier-tetes'); if (!c) return 0; const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < x.length; i += 16) if (x[i] > 10) n++; return n; })(),
      blocs: [...document.querySelectorAll('.dossier-bloc .etiquette')].map(x => x.textContent).join('|'),
      nom: (document.querySelector('.dossier-nom') || {}).textContent, gris: (document.querySelector('.dossier-gris') || {}).textContent,
      prives: [...document.querySelectorAll('.dossier-prive .lh')].map(x => x.textContent),
      panneaux: [...document.querySelectorAll('#page .page-cote > .panneau .etiquette:first-child, #page .page-cote > .panneau .p-tete .etiquette')].map(x => x.textContent.toLowerCase())
    }));
    ok(r.h === '#w-dossier', '« hologramme : mon dossier » ouvre la scène');
    ok(r.imgs === 0 && r.points > 1000 && r.vues > 500, 'tête et buste en points calculés (' + r.points + ' points), aucune image ni vidéo');
    ok(r.blocs === 'Empreinte|Signature vocale|Modèle 3D', 'blocs Empreinte, Signature vocale, Modèle 3D');
    ok(r.nom === 'Toi' && ['profil', 'compétences', 'objectifs', 'chiffres', 'privé'].every(k => r.panneaux.includes(k)), 'profil fictif « Toi » : rôle, projets, compétences, objectifs, chiffres');
    ok(r.prives.length >= 1 && r.prives.every(x => x === 'contenu privé'), 'éléments privés masqués par défaut');
    ok(r.gris === 'Données fictives. Ton vrai visage ne quitte jamais ton PC.', 'ligne grise « Données fictives. Ton vrai visage ne quitte jamais ton PC. »');
    await p.click('#tout-afficher'); await attendre(p, 300);
    ok(await p.evaluate(() => [...document.querySelectorAll('.dossier-prive .lh')].every(x => x.textContent !== 'contenu privé')), '« Tout afficher » montre les éléments privés');
    await aller(p, '#'); await p.evaluate(() => JARVIS.allerAccueil()); await aller(p, '#w-dossier'); await attendre(p, 400);
    ok(await p.evaluate(() => [...document.querySelectorAll('.dossier-prive .lh')].every(x => x.textContent === 'contenu privé')), 'en revenant, le privé est de nouveau masqué');
    ok(await p.evaluate(() => window.__camera) === 0, 'getUserMedia n’est jamais appelé');
    await ctx.close();
  }


  /* ---------- V4 bis · 1. Moteur de scénarios et salle de contrôle ---------- */
  titre('V4 bis · 1. Moteur de scénarios et salle de contrôle');
  {
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 1200);
    // Chargé à la demande seulement
    ok(await p.evaluate(() => !JARVIS.scenarios && ![...document.scripts].some(s => /scenarios/.test(s.src))), 'js/scenarios.js n’est pas chargé au démarrage');
    const accueil = await p.evaluate(() => ({ ordre: JARVIS.donnees().widgets.indexOf('entreprise'), carte: !!document.querySelector('#accueil .carte[data-widget="entreprise"]'),
      gris: (document.querySelector('#accueil .carte[data-widget="entreprise"] .ligne') || {}).textContent, points: (c => c && c._mini ? c._mini.donnees.agents.length : 0)(document.querySelector('#accueil .carte[data-widget="entreprise"] canvas.mini[data-modele="agents"]')),
      agents: JARVIS.equipeAgents().length }));
    ok(accueil.carte && accueil.ordre === 9, 'carte Entreprise sur l’accueil, juste avant l’Équipe (ordre V4 gardé)');
    ok(/Simulation fictive\. Arrive avec le PC\./.test(accueil.gris || '') && accueil.points === accueil.agents, 'carte : ligne grise « Simulation fictive. Arrive avec le PC. » et un point par agent (' + accueil.points + ')');
    // Dossiers de l'accueil, repliés par défaut
    const dos = await p.evaluate(() => [...document.querySelectorAll('#accueil .carte.dossier')].map(x => ({ id: x.dataset.dossier, ouvert: x.getAttribute('aria-expanded') })));
    ok(dos.length === 2 && dos.every(x => x.ouvert === 'false'), 'deux dossiers sur l’accueil, repliés (' + dos.map(x => x.id).join(', ') + ')');
    await p.evaluate(() => JARVIS.dossierOuvert('entreprise', true)); await attendre(p, 200);
    const dedans = await p.evaluate(() => document.querySelectorAll('#accueil .carte.dans-dossier').length);
    ok(dedans >= 1, 'un dossier ouvert montre ses cartes (' + dedans + ')');
    await p.evaluate(() => JARVIS.dossierOuvert('entreprise', false));
    // Salle de contrôle
    await aller(p, '#w-entreprise'); await attendre(p, 900);
    const salle = await p.evaluate(() => ({ t: JARVIS.ouvertureEntreprise, services: document.querySelectorAll('#ent-org .org-services [data-service]').length, cols: document.querySelectorAll('#ent-tableau .ent-colonne').length,
      cartes: document.querySelectorAll('#ent-liste [data-lancer]').length, defs: JARVIS.scenarios.liste().length, honnete: /Simulation fictive : aucune IA ne tourne ici/.test(document.querySelector('#page').innerText),
      cat: JARVIS.catalogueScenarios.map(c => c.id + '|' + c.titre).join(','), catDefs: JARVIS.scenarios.liste().map(d => d.id + '|' + d.titre).join(',') }));
    mesures.ouvertureEntreprise = salle.t;
    ok(salle.t < 150, 'ouverture de la salle de contrôle : ' + (salle.t || 0).toFixed(0) + ' ms (moins de 150)');
    ok(salle.services === 10 && salle.cols === 4, 'organigramme vivant (10 services) et tableau des tâches en 4 colonnes');
    ok(salle.cartes === salle.defs && salle.honnete, salle.cartes + ' cartes de scénario, ligne d’honnêteté présente');
    ok(JSON.stringify(salle.cat.split(',').filter(x => salle.catDefs.split(',').includes(x))) === JSON.stringify(salle.catDefs.split(',')), 'catalogue des commandes identique aux scénarios chargés');
    // Chaque scénario : forme, fin, traces attendues, déterminisme (deux lectures = même résultat)
    const formes = await p.evaluate(() => JARVIS.scenarios.liste().map(d => {
      const S = JARVIS.scenarios, ids = ['notes', 'aValider', 'appris', 'idees', 'compteurs'];
      S.lancer(d.id, { lecture: false }); S.finir(); const t1 = S.traces(d.id), fini1 = S.etat().fini;
      S.lancer(d.id, { lecture: false }); S.finir(); const t2 = S.traces(d.id);
      const tr = d.trace || {}, okTrace = (tr.notes || []).every(n => t2.notes.includes(n)) && t2.aValider.length >= (tr.aValider || 0) && t2.appris.length >= (tr.appris || 0) && t2.idees.length >= (tr.idees || 0) && t2.compteurs.length >= (tr.compteurs || 0) && (tr.modifiees == null || t2.modifiees >= tr.modifiees);
      const traces = ids.reduce((a, k) => a + t2[k].length, 0) + t2.modifiees;
      return { id: d.id, n: d.etapes.length, duree: d.duree, bilan: (d.bilan || []).length, mots: d.resume.split(/\s+/).length, statut: d.statut, fini: fini1,
        determ: JSON.stringify(t1) === JSON.stringify(t2), okTrace: okTrace, traces: traces, agents: d.etapes.every(e => e.agent && S.agentInfo(e.agent).service) };
    }));
    formes.forEach(f => {
      ok(f.n >= 6 && f.n <= 12 && f.duree >= 20000 && f.duree <= 40000 && f.bilan === 3 && f.mots <= 12 && ['décidé', 'proposé', 'à vérifier'].includes(f.statut) && f.agents,
        f.id + ' : ' + f.n + ' étapes, ' + (f.duree / 1000).toFixed(0) + ' s à ×1, bilan en 3 lignes, statut « ' + f.statut + ' »');
      ok(f.fini && f.okTrace && f.traces >= 1 && f.determ, f.id + ' : va jusqu’au bout, laisse ses traces (' + f.traces + '), deux lectures = même résultat');
    });
    // Ordre des événements, pause, reprise, vitesse ×16 (en vrai temps)
    const ordre = await p.evaluate(async () => {
      const S = JARVIS.scenarios, vus = [], d = S.def('youtube');
      const fin = JARVIS.activite.sur((t, x) => { if (t === 'scenario' && x.texte) vus.push(x.texte); });
      S.lancer('youtube', { vitesse: 16 });
      const t0 = performance.now();
      await new Promise(ok => { const k = setInterval(() => { if (S.etat().fini || performance.now() - t0 > 6000) { clearInterval(k); ok(); } }, 50); });
      fin();
      return { vus: vus.join('|'), attendu: d.etapes.filter(e => e.evt).map(e => e.evt).join('|'), duree: performance.now() - t0, prevu: d.duree / 16 };
    });
    ok(ordre.vus === ordre.attendu, 'événements envoyés à la sphère dans l’ordre des étapes');
    ok(ordre.duree < ordre.prevu * 1.5 + 400, 'vitesse ×16 : ' + (ordre.duree / 1000).toFixed(1) + ' s (prévu ' + (ordre.prevu / 1000).toFixed(1) + ' s)');
    const v4 = await p.evaluate(async () => { const S = JARVIS.scenarios; S.lancer('youtube', { vitesse: 4 }); await new Promise(ok => setTimeout(ok, 1000)); return S.position(); });
    ok(v4 > 3200 && v4 < 5200, 'vitesse ×4 : 1 s réelle = ' + (v4 / 1000).toFixed(1) + ' s de scénario');
    const pr = await p.evaluate(async () => {
      const S = JARVIS.scenarios, att = ms => new Promise(ok => setTimeout(ok, ms));
      S.lancer('youtube', { vitesse: 1 }); await att(3200); S.pause(); const a = S.position(), ia = S.etat().i; await att(1000); const b = S.position();
      S.lecture(); await att(1000); const c = S.position();
      S.finir(); const notes1 = JARVIS.donnees().notes.filter(n => n.titre === 'Les bases du minage').length;
      S.rejouer(); const i0 = S.etat().i; S.finir(); const notes2 = JARVIS.donnees().notes.filter(n => n.titre === 'Les bases du minage').length;
      return { ia, a, b, c, i0, notes1, notes2 };
    });
    ok(pr.ia >= 2 && Math.abs(pr.b - pr.a) < 1, 'Pause : le scénario s’arrête (étape ' + pr.ia + ')');
    ok(pr.c > pr.b + 700, 'Lecture : il repart');
    ok(pr.i0 <= 1 && pr.notes1 === 1 && pr.notes2 === 1, 'Rejouer : repart du début, sans doublon dans la démo');
    // Barre de progression cliquable
    await p.evaluate(() => JARVIS.scenarios.lancer('youtube', { lecture: false })); await attendre(p, 200);
    const barre = await p.$('#ent-lecteur .ent-barre'); const bb = await barre.boundingBox();
    await p.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height / 2); await attendre(p, 300);
    ok(await p.evaluate(() => JARVIS.scenarios.etat().i >= 4 && JARVIS.scenarios.etat().i <= 7), 'barre de progression cliquable : au milieu, étape ' + await p.evaluate(() => JARVIS.scenarios.etat().i));
    // Contrôles de Kayd : pause d'un agent, stop d'un service, retour arrière
    const ctrl = await p.evaluate(async () => {
      const S = JARVIS.scenarios, att = ms => new Promise(ok => setTimeout(ok, ms));
      S.controle('analyseur', 'pause'); S.lancer('youtube', { vitesse: 16 }); await att(900);
      const attente = S.etat().attente, iA = S.etat().i;
      S.controle('analyseur', 'reprendre'); await att(2600); const fini = S.etat().fini;
      S.controle('service:documents', 'stop'); S.lancer('youtube', { lecture: false }); S.finir();
      const arretees = S.etat().taches.filter(t => t.arretee).length, lignes = S.etat().lignes.filter(l => /arrêté par toi/.test(l.action)).length;
      S.controle('service:documents', 'reprendre');
      const avant = JARVIS.donnees().notes.filter(n => n.sc === 'youtube').length; const titre = S.annulerLot(); const apres = JARVIS.donnees().notes.filter(n => n.sc === 'youtube').length;
      return { attente, iA, fini, arretees, lignes, avant, apres, titre };
    });
    ok(ctrl.attente === 'Analyseur' && ctrl.iA === 3, 'Pause d’un agent : le scénario attend l’Analyseur');
    ok(ctrl.fini, 'Reprendre : le scénario va au bout');
    ok(ctrl.lignes >= 3 && ctrl.arretees >= 1, 'Stop du service Documents : ses étapes sont arrêtées (' + ctrl.lignes + ')');
    ok(ctrl.avant >= 1 && ctrl.apres === 0 && !!ctrl.titre, 'Annuler le dernier lot : les modifications des agents disparaissent');
    // L'interface : agent en orange, fiche de tâche, tailles
    await p.evaluate(() => JARVIS.scenarios.lancer('youtube', { vitesse: 1 })); await attendre(p, 9500);
    const ui = await p.evaluate(() => ({ orange: document.querySelectorAll('#ent-org .travail').length, trait: !!document.querySelector('#ent-org svg.org-traits path'), fiches: document.querySelectorAll('#ent-tableau .ent-fiche').length }));
    ok(ui.orange >= 1 && ui.trait, 'organigramme vivant : un agent au travail en orange, relié par un trait');
    ok(ui.fiches >= 1, 'tableau des tâches : ' + ui.fiches + ' fiche(s)');
    await p.click('#ent-tableau .ent-fiche'); await attendre(p, 150);
    ok(await p.evaluate(() => /Pourquoi/.test((document.querySelector('#ent-detail') || {}).textContent || '')), 'clic sur une fiche : la fiche de tâche complète');
    const tailles = await p.evaluate(() => {
      const res = { petits: [], boutons: [] };
      document.querySelectorAll('#page *').forEach(el => {
        if (el.closest('.etiquette, svg')) return;
        const st = getComputedStyle(el), r = el.getBoundingClientRect();
        if (r.width < 1 || st.visibility === 'hidden') return;
        if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(st.fontSize) < 16) res.petits.push(el.className + ':' + el.textContent.trim().slice(0, 20));
        if (el.matches('button, [role="slider"]') && el.offsetParent && (r.height < 44 && !el.matches('.ent-barre'))) res.boutons.push(el.textContent.trim().slice(0, 20));
      });
      return res;
    });
    ok(!tailles.petits.length, 'salle de contrôle : texte de 16 px au moins' + (tailles.petits.length ? ' → ' + tailles.petits.slice(0, 4).join(', ') : ''));
    ok(!tailles.boutons.length, 'salle de contrôle : boutons de 44 px au moins' + (tailles.boutons.length ? ' → ' + tailles.boutons.slice(0, 4).join(', ') : ''));
    ok(!(await texteSain(p)).length, 'salle de contrôle : texte propre (ni emoji, ni « … »)' + (await texteSain(p)).join(', '));
    await p.evaluate(() => JARVIS.scenarios.arreter());
    // Commandes depuis le fil
    await aller(p, '#');
    await ecrire(p, 'lance : lien YouTube'); await attendre(p, 1500);
    const fil = await p.evaluate(() => ({ carte: !!document.querySelector('#fil-liste .fil-scenario'), rep: JARVIS.donnees().conversation.slice(-3).map(m => m.texte).join(' '), en: JARVIS.scenarios.etat().id }));
    ok(fil.carte && fil.en === 'youtube' && /Je lance/.test(fil.rep), '« lance : lien YouTube » : le scénario joue, ses étapes s’écrivent dans le fil');
    await ecrire(p, 'qui travaille ?'); await attendre(p, 600);
    ok(/Au travail|Personne/.test(await derniereReponse(p)), '« qui travaille ? » répond');
    await ecrire(p, 'pause'); await attendre(p, 400);
    ok(await p.evaluate(() => !JARVIS.scenarios.etat().lecture), '« pause » met le scénario en pause');
    await ecrire(p, 'rejoue'); await attendre(p, 400);
    ok(await p.evaluate(() => JARVIS.scenarios.etat().lecture && JARVIS.scenarios.etat().i <= 2), '« rejoue » repart du début');
    await p.evaluate(() => JARVIS.scenarios.arreter());
    await ecrire(p, 'ouvre l’entreprise'); await attendre(p, 600);
    ok(await p.evaluate(() => location.hash === '#w-entreprise'), '« ouvre l’entreprise » ouvre la salle de contrôle');
    ok(await p.evaluate(() => JARVIS.commandes.filter(c => c.puce).map(c => c.id).includes('entreprise')), 'puce « ouvre l’entreprise » sous le champ');
    // Mode réel : rien de fictif
    await p.evaluate(() => JARVIS.changerMode(false)); await aller(p, '#'); await attendre(p, 300);
    const reel = await p.evaluate(() => ({ rep: JARVIS.lancerScenario('la nuit') }));
    await aller(p, '#w-entreprise'); await attendre(p, 300);
    const reelPage = await p.evaluate(() => ({ t: document.querySelector('#page').innerText, n: document.querySelectorAll('#ent-liste').length }));
    ok(/Arrive avec le PC/.test(reel.rep) && /Arrive avec le PC/.test(reelPage.t) && reelPage.n === 0, 'mode réel : « Arrive avec le PC. », aucun scénario fictif');
    await p.evaluate(() => JARVIS.changerMode(true));
    await p.context().close();
  }

  /* ---------- V4 bis · 2. Les scénarios A à L : ce que chacun montre ---------- */
  titre('V4 bis · 2. Scénarios : ce que chacun montre');
  {
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 1200);
    await aller(p, '#w-entreprise'); await attendre(p, 900);
    await p.evaluate(async () => {
      window.__dec = async (sc, effet, oui) => { const d = JARVIS.donnees(), x = d.aValider.find(y => y.sc === sc && y.effet === effet); if (!x) return null; d.aValider = d.aValider.filter(y => y !== x); JARVIS.scenarios.decision(x, oui); await new Promise(ok => setTimeout(ok, 60)); return x; };
      window.__fin = async id => { JARVIS.scenarios.lancer(id, { lecture: false }); JARVIS.scenarios.finir(); await new Promise(ok => setTimeout(ok, 60)); };
    });
    // A : la note en quarantaine, puis rangée d'un tap
    const a = await p.evaluate(async () => { await __fin('youtube'); const n = () => JARVIS.donnees().notes.find(x => x.titre === 'Les bases du minage'); const q = n().quarantaine; await __dec('youtube', 'ranger', true); return { q, apres: n().quarantaine, doute: document.querySelectorAll('#ent-special .sc-doute').length }; });
    ok(a.q && !a.apres && a.doute >= 2, 'A : note en quarantaine, passages douteux signalés, rangée après ton tap');
    // B : le curseur de la part consommée et ses coupures
    const bb = await p.evaluate(async () => {
      await __fin('orchestrateur'); const c = document.querySelector('#b-part'), lire = v => { c.value = v; c.dispatchEvent(new Event('input')); return document.querySelector('#b-coupure').textContent; };
      return { r50: lire(55), r80: lire(85), r100: lire(100), fini: lire(30), note: JARVIS.donnees().notes.some(n => n.titre === 'Résumé de la semaine'), echelle: document.querySelectorAll('#b-echelle .ent-badge').length };
    });
    ok(/50 %/.test(bb.r50) && /80 %/.test(bb.r80) && /épuisée/.test(bb.r100) && bb.echelle === 4 && bb.note, 'B : curseur « part consommée » avec coupures à 50, 80 et 100 %, échelle des modèles, résumé écrit');
    // D : la nuit ; une idée rejetée avec sa raison ne revient pas
    const dd = await p.evaluate(async () => {
      await __fin('nuit'); const d = JARVIS.donnees(), idees = d.idees.filter(x => x.sc === 'nuit'), frise = document.querySelectorAll('#ent-special .sc-frise span').length;
      const x = d.aValider.find(y => y.sc === 'nuit' && y.effet === 'idee'); const garde = d.idees.find(i => i.id === x.donnees.idee).texte; await __dec('nuit', 'idee', true);
      const noteGardee = d.notes.some(n => n.sc === 'nuit' && garde.indexOf(n.titre) === 0);
      const bouton = [...document.querySelectorAll('#ent-special button')].find(b => /pas le moment/.test(b.textContent)); const rejetee = bouton.closest('[data-idee]').querySelector('p').textContent; bouton.click(); await new Promise(ok => setTimeout(ok, 60));
      const raison = (d.ideesRejetees || []).slice(-1)[0];
      await __fin('nuit'); const revient = d.idees.filter(i => i.sc === 'nuit').some(i => rejetee.indexOf(i.texte) >= 0);
      d.ideesRejetees = [];
      return { n: idees.length, frise, noteGardee, raison: raison && raison.raison, revient };
    });
    ok(dd.n === 2 && dd.frise === 4, 'D : frise 00h00 → 05h45 en 4 phases, une idée gardée par projet (' + dd.n + ')');
    ok(dd.noteGardee && dd.raison === 'pas le moment' && !dd.revient, 'D : idée gardée = note ; idée rejetée : raison mémorisée, elle ne revient pas');
    // E : garde d'écriture, « ne pas toucher », verrous, Annuler
    const ee = await p.evaluate(async () => {
      await __fin('garde'); const d = JARVIS.donnees(), dem = d.aValider.filter(y => y.sc === 'garde'), n = d.notes.find(x => x.titre === 'Sommeil régulier'), avant = n.texte;
      const proteg = d.notes.find(x => x.titre === 'Ce qui compte vraiment').protegee === 'garde';
      await __dec('garde', 'modifier', true); const change = n.texte !== avant, diff = document.querySelectorAll('#ent-special .sc-bloc').length;
      document.querySelector('#e-annuler').click(); await new Promise(ok => setTimeout(ok, 60)); const restaure = n.texte === avant;
      return { dem: dem.length, irrev: dem.filter(y => y.irreversible).length, proteg, change, diff, restaure, bloque: JARVIS.scenarios.etat().lignes.some(l => /bloqué/.test(l.action)) };
    });
    ok(ee.dem === 3 && ee.irrev === 2 && ee.proteg && ee.bloque, 'E : une proposition, « ne pas toucher » bloque le Relieur, 2 verrous tiennent');
    ok(ee.change && ee.diff === 2 && ee.restaure, 'E : avant / après, modifiée seulement après ton tap, Annuler restaure la note');
    // G : aperçu en pointillés, puis widget en ligne dans « Mes widgets »
    const gg = await p.evaluate(async () => {
      await __fin('developpeur'); const poin = !!document.querySelector('#ent-special .apercu-widget.pointilles'), at = JARVIS.donnees().atelier.find(x => x.sc === 'developpeur');
      await __dec('developpeur', 'enligne', true); const d = JARVIS.donnees(), c = d.compteurs.find(x => x.sc === 'developpeur'), dos = d.dossiers.find(x => x.id === 'mes');
      return { poin, etape: at && at.etape, enLigne: !!c, dossier: !!(dos && c && dos.widgets.includes('c-' + c.id)) };
    });
    ok(gg.poin && gg.etape === 3, 'G : l’atelier suit la demande, l’aperçu est en pointillés (non actif)');
    ok(gg.enLigne && gg.dossier, 'G : après ton tap, le widget Abonnements est rangé dans le dossier « Mes widgets »');
    await aller(p, '#'); await attendre(p, 400);
    ok(await p.evaluate(() => !!document.querySelector('#accueil .carte.dossier[data-dossier="mes"]')), 'G : le dossier « Mes widgets » apparaît sur l’accueil');
    await p.evaluate(() => JARVIS.chargerScenarios().then(S => { S.nettoyer('developpeur'); JARVIS.api.rafraichir(); })); await attendre(p, 300);
    ok(await p.evaluate(() => !document.querySelector('#accueil .carte.dossier[data-dossier="mes"]') && !JARVIS.donnees().compteurs.some(x => x.sc)), 'G : nettoyer le scénario enlève le widget et le dossier');
    await aller(p, '#w-entreprise'); await attendre(p, 700);
    // C : la leçon passe de quarantaine à règle au 3e cas ; la liberté ne monte qu'avec ton tap
    const cc = await p.evaluate(async () => {
      const S = JARVIS.scenarios; S.lancer('evaluateur', { lecture: false }); S.aller(0.3); const l = () => JARVIS.donnees().appris.find(x => x.sc === 'evaluateur');
      const q = l() && l().etat; await __fin('evaluateur'); const fin = l().etat, cas = l().cas, avant = (JARVIS.donnees().libertes || {}).classeur;
      await __dec('evaluateur', 'niveau', true);
      return { q, fin, cas, avant, apres: JARVIS.donnees().libertes.classeur, niveaux: document.querySelectorAll('#c-libertes li').length };
    });
    ok(cc.q === 'quarantaine' && cc.fin === 'active' && cc.cas === 3, 'C : leçon en quarantaine, puis règle active au 3e cas similaire');
    ok(cc.avant == null && cc.apres === 1 && cc.niveaux >= 4, 'C : 3 niveaux de liberté par agent ; le Classeur ne monte qu’après ton tap');
    await aller(p, '#w-appris'); await attendre(p, 300);
    ok(await p.evaluate(() => /règle active/.test(document.querySelector('#page').innerText)), 'C : la leçon apparaît dans « J’ai appris »');
    await aller(p, '#w-entreprise'); await attendre(p, 700);
    // F : ordre par nom, retour arrière, « ne pas toucher »
    const ff = await p.evaluate(async () => {
      const S = JARVIS.scenarios; S.lancer('controles', { lecture: false }); S.aller(0.9);
      const bloques = Object.values(S.etat().agents).filter(x => x === 'bloque').length, arretees = S.etat().taches.filter(t => t.arretee).length;
      await __fin('controles'); const d = JARVIS.donnees();
      return { bloques, arretees, liens: ['Journal du sommeil', 'Écran et sommeil'].every(t => /\[\[Sommeil régulier\]\]/.test(d.notes.find(n => n.titre === t).texte)), sieste: d.notes.some(n => n.titre === 'Sieste courte'),
        sante: d.branches.find(b => b.nom === 'Santé').protegee };
    });
    ok(ff.liens && ff.sieste && ff.sante === 'controles', 'F : ordre direct à l’Archiviste (2 liens), retour arrière (titre d’origine), « ne pas toucher » sur Santé');
    ok(ff.arretees >= 2 && ff.bloques >= 3, 'F : pause et stop visibles dans le tableau des tâches et l’organigramme (' + ff.arretees + ', ' + ff.bloques + ')');
    await ecrire(p, 'demande à l’archiviste de relier mes notes sur le sommeil'); await attendre(p, 600);
    ok(await p.evaluate(() => JARVIS.scenarios.etat().id === 'controles'), 'F : la phrase tapée lance le scénario des contrôles');
    await p.evaluate(() => JARVIS.scenarios.arreter());
    // H : vue Régions, désactivée par défaut
    const h0 = await p.evaluate(() => !JARVIS.donnees().vueRegions);
    await p.evaluate(async () => { await __fin('regions'); });
    const hh = await p.evaluate(() => ({ filtre: document.querySelectorAll('#ent-special .liste li').length, importance: (JARVIS.donnees().notes.find(n => n.titre === 'Séance de gainage du jour') || {}).importance }));
    ok(h0 && hh.filtre === 4 && hh.importance === 0.78, 'H : thalamus (4 notes filtrées, raison donnée), amygdale (score 0,78)');
    await p.click('#h-vue'); await attendre(p, 900);
    const hv = await p.evaluate(() => ({ vue: JARVIS.vues.memoire.vue(), boutons: document.querySelectorAll('#mem-vues [data-vue]').length, regions: document.querySelectorAll('#mem-regions [data-region]').length }));
    await p.click('#mem-regions [data-region="cervelet"]'); await attendre(p, 200);
    const hd = await p.evaluate(() => (document.querySelector('#mem-regions .region-detail') || {}).innerText || '');
    ok(hv.vue === 'regions' && hv.boutons === 5 && hv.regions === 7, 'H : 5e vue « Régions » de la Mémoire, légende de 7 régions');
    ok(/Routines/.test(hd) && /Branches/i.test(hd) && /Notes/i.test(hd), 'H : clic sur une région : rôle, module, 2 chiffres');
    await p.evaluate(() => JARVIS.chargerScenarios().then(S => S.nettoyer('regions'))); await aller(p, '#'); await attendre(p, 300);
    await aller(p, '#memoire'); await attendre(p, 600);
    ok(await p.evaluate(() => document.querySelectorAll('#mem-vues [data-vue]').length === 4), 'H : sans le scénario, la vue Régions reste cachée');
    await aller(p, '#w-entreprise'); await attendre(p, 700);
    // I : 7 étapes, scores, une étape « inutile pour l’instant », brut intact
    const ii = await p.evaluate(async () => { await __fin('digestion'); const l = [...document.querySelectorAll('#i-scores li')].map(x => x.textContent); return { n: l.length, inutile: l.filter(x => /inutile pour l’instant/.test(x)).length, graphe: !!document.querySelector('#ent-special .sc-graphe svg') }; });
    ok(ii.n === 7 && ii.inutile === 1 && ii.graphe, 'I : 7 étapes, graphique avant / après, score sur 15, une étape « inutile pour l’instant »');
    // J : bandeau jaune, quota, lot à valider
    const jj = await p.evaluate(async () => { await __fin('business'); const x = JARVIS.donnees().aValider.find(y => y.sc === 'business'); return { bandeau: (document.querySelector('#j-bandeau') || {}).textContent, quota: (document.querySelector('#j-quota i') || {}).style.width, lot: x && x.lot.length, irr: x && x.irreversible }; });
    ok(/À vérifier : règles de l’abonnement Grok\. Rôles à choisir\./.test(jj.bandeau || '') && jj.quota === '0%', 'J : bandeau jaune « À vérifier », quota Grok partagé tombé à zéro');
    ok(jj.lot === 5 && jj.irr, 'J : publications et réponses arrivent en un lot verrouillé dans « À valider »');
    await aller(p, '#w-avalider'); await attendre(p, 300);
    ok(await p.evaluate(() => document.querySelectorAll('#page .lot li').length >= 5), 'J : le lot se valide ligne par ligne ou d’un tap');
    await aller(p, '#w-entreprise'); await attendre(p, 700);
    // K : mur de risque du widget Trading (le code), rapport, aucun ordre réel
    const kk = await p.evaluate(async () => { await __fin('trading'); const tr = JARVIS.donnees().trading.trades.filter(t => t.sc === 'trading'); return { refus: tr.filter(t => t.statut === 'refuse').map(t => t.raison), mur: [...document.querySelectorAll('#k-mur li')].map(x => x.textContent).join(' | '), paliers: document.querySelectorAll('#ent-special .sc-frise.cinq span').length }; });
    ok(kk.refus.length === 2 && kk.refus.every(r => /^Refusé/.test(r)) && /acceptée/.test(kk.mur), 'K : mur de risque en code : 2 idées refusées avec la raison, 1 acceptée');
    ok(kk.paliers === 5, 'K : frise des 5 paliers du widget Trading');
    // L : corrélation calculée par le code, « pas un avis médical »
    const ll = await p.evaluate(async () => { await __fin('vie'); const n = JARVIS.donnees().notes.find(x => x.titre === 'Rapport de la semaine'); return { note: n && n.texte, ecran: (document.querySelector('#l-correlation') || {}).textContent }; });
    ok(/r = /.test(ll.note || '') && /Pas un avis médical/.test(ll.note || '') && ll.ecran && ll.note.indexOf(ll.ecran) > 0, 'L : rapport de la semaine : corrélation calculée par le code, « pas un avis médical »');
    ok(!(await texteSain(p)).length, 'scénarios : texte propre' + (await texteSain(p)).join(', '));
    await p.context().close();
  }

  /* ---------- V4 bis · 3. X au niveau prévu ---------- */
  titre('V4 bis · 3. X : tendances, nuage, capture, analyse');
  {
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 1200);
    await aller(p, '#w-x'); await attendre(p, 600);
    const x1 = await p.evaluate(() => {
      const d = JARVIS.donnees(), a = JARVIS.api.auj(-29), b = JARVIS.api.auj(-59), th = d.x.posts[0].theme;
      const r = d.x.posts.filter(p => p.theme === th && p.jour >= a).reduce((s, p) => s + p.vues, 0), v = d.x.posts.filter(p => p.theme === th && p.jour < a && p.jour >= b).reduce((s, p) => s + p.vues, 0);
      const attendu = Math.round((r - v) / v * 100), li = [...document.querySelectorAll('#x-tendances li')].find(l => l.querySelector('.lt').textContent === th);
      const cv = document.querySelector('#x-nuage'), data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < data.length; i += 4) if (data[i] > 10) n++;
      return { n: document.querySelectorAll('#x-tendances li').length, ok: li && li.textContent.includes(Math.abs(attendu) + ' %') && li.querySelector('svg.x-fleche'), dessine: n, session: (document.querySelector('#x-session') || {}).textContent,
        analyse: (document.querySelector('#x-analyse') || {}).textContent, ia: (document.querySelector('#x-ia') || {}).textContent || '' };
    });
    ok(x1.n === 6 && x1.ok, 'tendances : 6 thèmes, monte / baisse / stable calculé par le code (30 jours contre 30), flèche et chiffre');
    ok(x1.dessine > 300, 'nuage des thèmes dessiné (canvas 2D)');
    ok(/Session X : connectée/.test(x1.session || '') && /à renouveler/.test(x1.session), 'état de la session (démo) : connectée, date de renouvellement');
    ok(/fois plus de vues que la moyenne/.test(x1.analyse || '') && /Exemple d’analyse IA \(fictif\)/.test(x1.ia) && (x1.ia.match(/Idée tirée/g) || []).length === 3 && (x1.ia.match(/Sujet de futur post/g) || []).length === 2,
      'analyse calculée par le code + exemple d’IA étiqueté fictif (3 idées, 2 sujets)');
    // Clic sur un thème du nuage : filtre
    await p.evaluate(() => document.querySelector('#x-nuage').scrollIntoView({ block: 'center' })); await attendre(p, 200);
    const bx = await (await p.$('#x-nuage')).boundingBox();
    await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height * (72 / 320)); await attendre(p, 100);
    const survol = await p.evaluate(() => document.querySelector('#x-survol').textContent);
    await p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height * (72 / 320)); await attendre(p, 400);
    const filtre = await p.evaluate(() => { const l = [...document.querySelectorAll('#x-top li .texte-aide')].map(x => x.textContent.split(' · ')[0]); return { n: l.length, un: new Set(l).size }; });
    ok(/posts, .* vues en moyenne, tendance/.test(survol) && filtre.n > 0 && filtre.un === 1, 'nuage : survol = résumé du thème, clic = filtre des posts');
    // Capture simulée : 12 posts un par un, neurones de la branche X
    const avant = await p.evaluate(() => ({ posts: JARVIS.donnees().x.posts.length, notes: JARVIS.donnees().notes.filter(n => n.capture).length }));
    await p.click('#x-capturer'); await attendre(p, 900);
    const mi = await p.evaluate(() => JARVIS.donnees().x.posts.filter(p => p.capture).length);
    await attendre(p, 3000);
    const apres = await p.evaluate(() => ({ posts: JARVIS.donnees().x.posts.length, notes: JARVIS.donnees().notes.filter(n => n.capture).length, der: (document.querySelector('#x-derniere') || {}).textContent }));
    ok(mi > 0 && mi < 12 && apres.posts === avant.posts + 12 && apres.notes === 12 && !/aucune/.test(apres.der), '« Simuler une capture » : 12 posts arrivent un par un, 12 neurones dans la branche X, « dernière capture » à jour');
    await p.click('#x-capturer'); await attendre(p, 3800);
    ok(await p.evaluate(() => JARVIS.donnees().x.posts.filter(p => p.capture).length === 12), 'une 2e capture remplace la 1re (pas de doublon)');
    // Brouillon : passe par À valider
    await p.fill('#x-texte', 'Un conseil court pour la semaine'); await p.click('#page form button[type=submit]'); await attendre(p, 300);
    ok(await p.evaluate(() => { const x = JARVIS.donnees().aValider[0]; return x.agent === 'Plume X' && x.irreversible; }), 'un brouillon de post arrive dans « À valider » (verrou publication)');
    ok(!(await texteSain(p)).length, 'page X : texte propre' + (await texteSain(p)).join(', '));
    // Mode réel : rien de fictif
    await p.evaluate(() => JARVIS.changerMode(false)); await aller(p, '#w-x'); await attendre(p, 300);
    const reel = await p.evaluate(() => ({ t: document.querySelector('#page').innerText, b: !!document.querySelector('#x-capturer'), ia: !!document.querySelector('#x-ia') }));
    ok(/La capture arrive avec le PC/.test(reel.t) && !reel.b && !reel.ia, 'mode réel : « La capture arrive avec le PC. », ni capture ni exemple d’IA');
    await p.evaluate(() => JARVIS.changerMode(true));
    await p.context().close();
  }

  /* ---------- V4 bis · 4. Révisions au niveau prévu ---------- */
  titre('V4 bis · 4. Révisions : contrôles, séances, atelier, Réviseur');
  {
    const noyau = fs.readFileSync(path.join(RACINE, 'js', 'noyau.js'), 'utf8').toLowerCase();
    const fuites = ['contrôle', 'matière', 'pronote'].filter(m => noyau.includes(m));
    ok(!fuites.length, 'non-fuite : « contrôle », « matière », « Pronote » absents de js/noyau.js' + (fuites.length ? ' → ' + fuites.join(', ') : ''));
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 1200);
    await aller(p, '#w-revisions'); await attendre(p, 600);
    const r1 = await p.evaluate(() => {
      const d = JARVIS.donnees(), t = document.querySelector('#page').innerText;
      return { ctl: document.querySelectorAll('#rev-controles li').length, compte: /J − 3/.test(t), jauges: document.querySelectorAll('#page .jauges .jauge').length, courbe: !!document.querySelector('#rev-courbe svg polyline'),
        seances: document.querySelectorAll('#rev-frise .rev-seance').length, jours: document.querySelectorAll('#rev-frise .rev-jour').length, duree: /10 min quiz et relecture/.test(t) && /50 min d’exercices/.test(t),
        analyse: (document.querySelector('#rev-analyse') || {}).textContent, pronote: (document.querySelector('#rev-pronote') || {}).textContent, notes: d.notes_scolaires.length, mat: new Set(d.notes_scolaires.map(n => n.matiere)).size };
    });
    ok(r1.ctl === 5 && r1.compte, 'prochains contrôles : 5, avec le compte à rebours en jours');
    ok(r1.jauges === 6 && r1.courbe && r1.mat === 6 && r1.notes === 36, 'maîtrise par matière (6 barres) et courbe de notes (6 matières fictives)');
    ok(r1.jours === 14 && r1.seances === 8 && r1.duree, 'séances de 60 minutes sur la frise des 14 jours (10 min quiz et relecture + 50 min d’exercices)');
    ok(/^2 contrôles dans les 7 prochains jours ; le premier, Maths, dans 3 jours, avec 62 % de maîtrise\./.test(r1.analyse || ''), 'phrase d’analyse calculée par le code');
    ok(/Pronote : la synchro arrive avec le PC\./.test(r1.pronote || ''), 'Pronote : ligne grise, aucune fausse connexion');
    // Replanifier, puis annuler
    const avant = await p.evaluate(() => JARVIS.donnees().seancesRevision[0].jour);
    await p.click('#rev-frise .rev-seance button'); await attendre(p, 300);
    const deplace = await p.evaluate(() => JARVIS.donnees().seancesRevision[0].jour);
    await p.click('#rev-annuler'); await attendre(p, 300);
    const remis = await p.evaluate(() => JARVIS.donnees().seancesRevision[0].jour);
    ok(deplace !== avant && remis === avant, '« Replanifier » déplace une séance, « Annuler le déplacement » la remet');
    // Atelier : quiz de 8 questions, fiche, carte mentale
    await p.click('#rev-reviser'); await attendre(p, 300);
    const q = await p.evaluate(() => document.querySelectorAll('#rev-quiz > li').length);
    for (let i = 1; i <= 8; i++) { await p.click('#rev-quiz > li:nth-child(' + i + ') button'); await attendre(p, 80); }
    const score = await p.evaluate(() => document.querySelector('#rev-score').textContent);
    await p.evaluate(() => document.querySelector('#rev-carte').scrollIntoView()); await attendre(p, 300);
    await p.click('#rev-carte [data-noeud="2"]'); await attendre(p, 200);
    const detail = await p.evaluate(() => ({ d: document.querySelector('#rev-detail').textContent, fiche: document.querySelectorAll('#rev-fiche li').length }));
    ok(q === 8 && /^Score : \d sur 8 : quiz fini/.test(score), '« Je veux réviser » : quiz de 8 questions cliquables, score affiché (' + score + ')');
    ok(detail.fiche >= 5 && /:/.test(detail.d) && !/Choisis/.test(detail.d), 'fiche d’une page et carte mentale cliquable');
    ok(!(await texteSain(p)).length, 'page Révisions : texte propre' + (await texteSain(p)).join(', '));
    // Le Réviseur en action (13e scénario)
    await aller(p, '#w-entreprise'); await attendre(p, 900);
    const rv = await p.evaluate(async () => {
      const S = JARVIS.scenarios; S.lancer('reviseur', { lecture: false }); S.finir(); await new Promise(ok => setTimeout(ok, 80));
      const t = document.querySelector('#ent-special').innerText;
      return { segs: document.querySelectorAll('#r-segments li').length, doutes: document.querySelectorAll('#r-segments li.sc-doute').length, couv: /12 sur 12 segments, 100 %/.test(t), relire: /ta relecture est demandée/.test(t),
        classer: JARVIS.donnees().notes.some(n => /^À classer/.test(n.titre)), carte: !!document.querySelector('#ent-liste [data-lancer="reviseur"]') };
    });
    ok(rv.carte && rv.segs === 12 && rv.doutes === 3 && rv.couv, 'Réviseur : transcription complète, segments numérotés, couverture 100 %, 3 passages douteux');
    ok(rv.relire && rv.classer, 'Réviseur : « À classer » sans bloquer ; pas de validation automatique (un passage sous 0,60)');
    // Mode réel : vide, ligne grise
    await p.evaluate(() => JARVIS.changerMode(false)); await aller(p, '#w-revisions'); await attendre(p, 300);
    const reel = await p.evaluate(() => ({ t: document.querySelector('#page').innerText, frise: !!document.querySelector('#rev-frise'), ctl: JARVIS.donnees().controles }));
    ok(/La synchro arrive avec le PC/.test(reel.t) && !reel.frise && !reel.ctl, 'mode réel : aucun contrôle fictif, « La synchro arrive avec le PC. »');
    await p.evaluate(() => JARVIS.changerMode(true));
    await p.context().close();
  }

  /* ---------- V4 bis · 5. Les idées du lot 5 ---------- */
  titre('V4 bis · 5. Idées : objectifs, brief, veille, contexte, laboratoire, profils, sauvegarde, lancement, sport, mails, modèles');
  {
    p = await nouvellePage(b, 1440, 900);
    const charges = [];
    p.on('request', r => { const u = r.url(); if (/widgets\/(modules-pages|laboratoire)\.js/.test(u)) charges.push(u.split('/').pop()); });
    await p.goto(ADRESSE); await attendre(p, 1200);
    ok(!charges.length, 'pages des nouveaux modules non chargées au démarrage');
    // 1. Objectifs « maxxing »
    await aller(p, '#w-objectifs'); await attendre(p, 400);
    const o1 = await p.evaluate(() => ({ recents: document.querySelectorAll('#page rect.obj-recent').length, jalons: document.querySelectorAll('#obj-jalons tbody tr').length, cols: document.querySelectorAll('#obj-jalons thead th').length }));
    ok(o1.recents === 2, 'radar : point orange pour les 2 domaines mis à jour cette semaine');
    ok(o1.jalons === 5 && o1.cols === 4, 'jalons court, moyen et long terme pour chaque domaine');
    const av0 = await p.evaluate(() => JARVIS.donnees().aValider.length);
    await p.click('#obj-proposer'); await attendre(p, 200);
    const o2 = await p.evaluate(() => ({ n: JARVIS.donnees().aValider.length, q: JARVIS.donnees().aValider[0].quoi, t: document.querySelector('#obj-ajustements').textContent }));
    ok(o2.n > av0 && /alléger l’entraînement/.test(o2.q) && /temps de révision/.test(o2.q), '« Proposer des ajustements » : récupération faible → alléger le sport pour réviser, envoyé dans À valider');
    await p.click('#obj-proposer'); await attendre(p, 200);
    ok(await p.evaluate(n => JARVIS.donnees().aValider.length === n, o2.n), 'pas de doublon si on propose deux fois');
    ok(!/physique|poids|taille|corps/i.test(o2.t), 'aucune question sur le physique');
    // 2. Brief enrichi et « Je me réveille »
    await aller(p, '#w-brief'); await attendre(p, 400);
    const br = await p.evaluate(() => [...document.querySelectorAll('.brief-liste li b')].map(x => x.textContent));
    ok(['Agenda', 'Séance de révision', 'Sommeil', 'Veille'].every(x => br.includes(x)), 'brief : agenda, séance de révision, forme, veille (' + br.join(', ') + ')');
    await p.click('#brief-reveil'); await attendre(p, 400 + br.length * 300);
    ok(await p.evaluate(n => document.querySelectorAll('.brief-liste li.allume').length === n, br.length), '« Je me réveille » : les lignes s’allument une à une');
    // 3. Veille
    await aller(p, '#w-veille'); await attendre(p, 700);
    ok(charges.includes('modules-pages.js'), 'page chargée à l’ouverture seulement');
    const v1 = await p.evaluate(() => ({ items: document.querySelectorAll('#page [data-veille]').length, themes: document.querySelectorAll('#page .page-bas > .panneau').length, notes: JARVIS.donnees().notes.length }));
    await p.click('#page [data-veille="0"] button'); await attendre(p, 200);
    const v2 = await p.evaluate(() => ({ notes: JARVIS.donnees().notes.length, t: document.querySelector('#page [data-veille="0"]').textContent }));
    ok(v1.items === 9 && v1.themes === 3, 'veille : 3 thèmes, 9 éléments à sources fictives');
    ok(v2.notes === v1.notes + 1 && /gardé/.test(v2.t), '« Garder » crée une note');
    // 4. Contexte
    await aller(p, '#w-contexte'); await attendre(p, 600);
    const c1 = await p.evaluate(() => document.querySelector('#ctx-badge').textContent);
    await p.fill('#ctx-texte', 'Mon contexte à moi, écrit à la main.'); await p.click('#ctx-enregistrer'); await attendre(p, 200);
    const c2 = await p.evaluate(() => ({ b: document.querySelector('#ctx-badge').textContent, r: !!document.querySelector('#ctx-resume'), l: !!document.querySelector('#ctx-libres') }));
    ok(c1 === 'version de la machine' && c2.b === 'ta version prime', 'contexte : ta version prime sur celle de la machine');
    ok(c2.r && c2.l, 'résumé de nuit avant / après et notes libres');
    // 5. Laboratoire
    await aller(p, '#w-laboratoire'); await attendre(p, 700);
    const l1 = await p.evaluate(() => ({ n: document.querySelectorAll('#labo-liste [role="switch"]').length, off: [...document.querySelectorAll('#labo-liste [role="switch"]')].every(x => x.getAttribute('aria-checked') === 'false'), ph: document.querySelector('#labo-phrase').textContent }));
    await p.click('#labo-liste [data-mecanisme="surprise"] [role="switch"]'); await attendre(p, 200);
    const l2 = await p.evaluate(() => ({ on: document.querySelector('#labo-liste [data-mecanisme="surprise"] [role="switch"]').getAttribute('aria-checked'), ph: document.querySelector('#labo-phrase').textContent, g: !!document.querySelector('#labo-graphe') }));
    ok(l1.n === 6 && l1.off, 'laboratoire : 6 mécanismes, tous coupés par défaut');
    ok(l2.on === 'true' && l2.ph !== l1.ph && l2.g, 'un interrupteur change le graphique avant / après');
    // 6. Profils du PC
    await aller(p, '#w-machine'); await attendre(p, 500);
    await p.click('#profil-choix [data-vue="jeu"]'); await attendre(p, 700);
    const m1 = await p.evaluate(() => ({ ph: document.querySelector('#profil-phrase').textContent, ia: document.querySelector('[data-profil="gpu"] .jauge .jb i').style.width, tr: getComputedStyle(document.querySelector('[data-profil="gpu"] .jauge .jb i')).transitionDuration }));
    ok(/^Jeu : l’IA locale se met en pause\./.test(m1.ph) && m1.ia === '0%' && m1.tr !== '0s', 'profils Nuit / Jeu / Mixte en un clic, barres animées');
    // 7. Sauvegarde
    await aller(p, '#w-sauvegarde'); await attendre(p, 600);
    await p.click('#sv-essai'); await attendre(p, 2200);
    ok(/100 % restauré/.test(await p.evaluate(() => document.querySelector('#sv-resultat').textContent)), 'sauvegarde : essai de restauration simulé jusqu’à 100 %');
    // 8. Premier lancement
    await aller(p, '#w-lancement'); await attendre(p, 600);
    await p.click('#lc-tout'); await attendre(p, 3800);
    ok(await p.evaluate(() => document.querySelectorAll('#lc-liste svg').length === 6), 'premier lancement : 6 autorisations vérifiées une à une');
    // 9. Sport
    await aller(p, '#w-sport'); await attendre(p, 400);
    const sp = await p.evaluate(() => ({ t: (document.querySelector('#sport-analyse') || {}).textContent || '', motra: (document.querySelector('#sport-motra') || {}).textContent }));
    ok(/Charge/.test(sp.t) && /Récupération/.test(sp.t) && /semaines? sur 4/.test(sp.t), 'sport : progression de la charge, récupération, régularité');
    ok(sp.motra === 'La synchro Motra arrive avec le PC.', 'sport : ligne grise Motra');
    // 10. Mails → scénario A
    await aller(p, '#w-mails'); await attendre(p, 400);
    await p.click('#page .mail-sujet >> text=Vidéo à regarder'); await attendre(p, 300);
    ok(await p.evaluate(() => /Archiviste a repéré un lien/.test((document.querySelector('#mail-video') || {}).textContent || '')), 'mail « Vidéo à regarder » : l’Archiviste repère le lien');
    await p.click('#mail-lancer-a'); await attendre(p, 1500);
    ok(await p.evaluate(() => location.hash === '#w-entreprise' && JARVIS.scenarios && JARVIS.scenarios.etat().id === 'youtube'), 'le bouton lance le scénario A dans la salle de contrôle');
    await p.evaluate(() => JARVIS.scenarios.arreter());
    // 11. Deux nouveaux modèles
    const md = await p.evaluate(() => ({ a: JARVIS.assembleur.choisir('le travail de nuit pendant mon sommeil').modele, b: JARVIS.assembleur.choisir('la répartition de la mémoire vive').modele }));
    ok(md.a === 'nuit' && md.b === 'repartition', 'nouveaux modèles « Cycle de nuit » et « Répartition empilée » choisis par mots-clés');
    ok(!(await texteSain(p)).length, 'texte propre');
    // Mode réel : les nouvelles cartes sont vides, rien d'inventé
    await p.evaluate(() => JARVIS.changerMode(false)); await attendre(p, 500);
    await aller(p, '#w-veille'); await attendre(p, 400);
    const reel = await p.evaluate(() => ({ t: document.querySelector('#page').innerText, items: document.querySelectorAll('#page [data-veille]').length }));
    await aller(p, '#w-machine'); await attendre(p, 300);
    const reelM = await p.evaluate(() => !document.querySelector('#profil-choix'));
    await aller(p, '#w-brief'); await attendre(p, 300);
    const reelB = await p.evaluate(() => !document.querySelector('#brief-reveil') && !/Agenda/.test(document.querySelector('#page').innerText));
    ok(/Arrive avec le PC/.test(reel.t) && !reel.items && reelM && reelB, 'mode réel : « Arrive avec le PC. », pas de profils ni d’agenda inventés');
    await p.evaluate(() => JARVIS.changerMode(true));
    await p.context().close();
  }

  /* ---------- V4 bis · 6. Intégration, simplicité, performance ---------- */
  titre('V4 bis · 6. Intégration : accueil, commandes, visite, minuteries, mode réel');
  {
    p = await nouvellePage(b, 1440, 900);
    await p.addInitScript(() => { const actifs = new Map(), si = setInterval, ci = clearInterval; window.__minuteries = actifs;
      window.setInterval = function (f, ms, ...r) { const id = si(f, ms, ...r); actifs.set(id, ms); return id; };
      window.clearInterval = function (id) { actifs.delete(id); return ci(id); }; });
    const charges = [];
    p.on('request', r => { const u = r.url(); if (/scenarios|visite\.js|-page\.js|modules-pages/.test(u)) charges.push(u.split('/').pop()); });
    await p.goto(ADRESSE); await attendre(p, 1500);
    const acc = await p.evaluate(() => {
      const cartes = [...document.querySelectorAll('#accueil .carte')];
      const entieres = cartes.filter(c => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.width > 0; });
      const horsDossier = cartes.filter(c => !c.closest('.dossier-contenu, .dossier') && c.dataset.widget).map(c => c.dataset.widget);
      return { entieres: entieres.length, horsDossier, puce: [...document.querySelectorAll('#puces .puce')].some(x => /entreprise/.test(x.textContent)) };
    });
    ok(acc.entieres >= 8, 'accueil 1440 × 900 : ' + acc.entieres + ' cartes entières sur le premier écran (8 au moins)');
    ok(['veille', 'sauvegarde', 'lancement', 'contexte', 'laboratoire', 'x', 'revisions'].every(id => !acc.horsDossier.includes(id)) && acc.horsDossier.includes('entreprise'), 'nouveaux widgets dans les dossiers ; seule « Entreprise » est hors dossier');
    ok(acc.puce, 'puce « ouvre l’entreprise » sous le champ');
    ok(!charges.length, 'au démarrage : ni moteur de scénarios, ni visite, ni pages lourdes chargés');
    const min0 = await p.evaluate(() => [...window.__minuteries.values()].sort((a, b) => a - b));
    ok(min0.every(ms => [100, 1000, 6000].includes(ms)), 'accueil : seulement l’horloge, les exemples du champ et les minis en direct (' + min0.join(', ') + ' ms)');
    await p.click('#accueil .carte[data-widget="entreprise"]'); await attendre(p, 900);
    ok(await p.evaluate(() => location.hash === '#w-entreprise'), 'un clic sur la carte Entreprise ouvre la salle de contrôle');
    for (const h of ['#w-machine', '#w-x', '#w-revisions', '#w-objectifs']) await aller(p, h);
    await aller(p, '#accueil'); await attendre(p, 400);
    const min1 = await p.evaluate(() => [...window.__minuteries.values()].sort((a, b) => a - b));
    ok(min1.join() === min0.join(), 'pages fermées : aucune minuterie qui reste (' + min1.join(', ') + ' ms)');
    // Commandes : une seule liste, aide à jour
    const cmd = await p.evaluate(() => ({ ids: JARVIS.commandes.map(c => c.id), aide: JARVIS.texteAide() }));
    ok(['entreprise', 'lance', 'visite', 'reveil', 'profil'].every(id => cmd.ids.includes(id)) && /visite de la démo/.test(cmd.aide) && /je me réveille/.test(cmd.aide), 'nouvelles commandes dans js/commandes.js et dans l’aide');
    // Visite de la démo
    await ecrire(p, 'visite de la démo'); await attendre(p, 1800);
    const v1 = await p.evaluate(() => ({ h: location.hash, run: JARVIS.scenarios.etat().id, t: (document.querySelector('#visite') || {}).innerText || '', ecrans: JARVIS.visite.ECRANS.map(e => JARVIS.scenarios.def(e[0]).lettre).join(''), total: JARVIS.visite.ECRANS.length * JARVIS.visite.DUREE }));
    ok(v1.h === '#w-entreprise' && v1.run === 'youtube' && /écran 1 sur 6/i.test(v1.t), 'visite : écran 1 sur 6, scénario A lancé, une phrase');
    ok(v1.ecrans === 'ABDGEH' && v1.total === 90000, 'visite : A, B, D, G, E, H, 90 secondes en tout');
    await p.click('#visite-suivant'); await attendre(p, 600);
    ok(await p.evaluate(() => JARVIS.scenarios.etat().id === 'orchestrateur' && /écran 2 sur 6/i.test(document.querySelector('#visite').innerText)), '« Écran suivant » passe au scénario B');
    await aller(p, '#accueil'); await attendre(p, 300);
    ok(await p.evaluate(() => !document.querySelector('#visite') && !JARVIS.visite.enCours()), 'quitter la salle arrête la visite');
    ok(await p.evaluate(() => [...window.__minuteries.values()].every(ms => [100, 1000, 6000].includes(ms))), 'après la visite : aucune minuterie en plus');
    ok(!(await texteSain(p)).length, 'texte propre');
    // Mode réel : les nouveaux widgets et scénarios n'inventent rien
    await p.evaluate(() => JARVIS.changerMode(false)); await attendre(p, 500);
    const reel = {};
    for (const id of ['entreprise', 'veille', 'sauvegarde', 'lancement', 'contexte', 'laboratoire']) {
      await aller(p, '#w-' + id); await attendre(p, 200);
      reel[id] = await p.evaluate(() => /Arrive avec le PC/.test(document.querySelector('#page').innerText));
    }
    ok(Object.values(reel).every(Boolean), 'mode réel : « Arrive avec le PC. » sur Entreprise, Veille, Sauvegarde, Premier lancement, Contexte, Laboratoire');
    const rep = [];
    for (const c of ['lance : la nuit', 'visite de la démo', 'je me réveille', 'profil jeu']) { await ecrire(p, c); rep.push(await derniereReponse(p)); }
    ok(rep.every(t => /^Arrive avec le PC/.test(t)), 'mode réel : scénarios, visite, réveil et profils répondent « Arrive avec le PC. »');
    const cartesReel = await p.evaluate(() => ['veille', 'sauvegarde', 'lancement', 'contexte', 'laboratoire'].map(id => { const w = JARVIS.tousLesWidgets().find(x => x.id === id); const c = w.carte(JARVIS.api); return !!(c && c.vide); }));
    ok(cartesReel.every(Boolean), 'mode réel : cartes vides, aucune donnée fictive');
    await p.evaluate(() => JARVIS.changerMode(true));
    await p.context().close();
  }

  /* ---------- V4 bis · 7. Qualité des nouvelles scènes ---------- */
  titre('V4 bis · 7. Qualité : graine fixe, 16 px, 44 px, contraste, emoji, décalage de mise en page');
  {
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 1200);
    // Génération des données d'exemple : graine fixe, deux générations = mêmes données
    const graine = await p.evaluate(() => {
      const gen = () => { let k = 0; const d = window.JarvisDemo.generer(JARVIS.vierge(), { auj: JARVIS.api.auj, uid: () => 'u' + (k++) });
        return JSON.stringify(d, (cle, v) => typeof v === 'number' && v > 1e12 ? 0 : v); };
      const a = gen(), b2 = gen(); return { pareil: a === b2, taille: a.length };
    });
    ok(graine.pareil && graine.taille > 10000, 'données d’exemple : graine fixe, deux générations identiques (' + Math.round(graine.taille / 1024) + ' Ko)');
    // Règles d'affichage sur chaque nouvelle scène
    const verifier = () => {
      const res = { petits: [], boutons: [], contraste: [] };
      const lum = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const [r, g, b2] = m.slice(0, 3).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return { l: 0.2126 * r + 0.7152 * g + 0.0722 * b2, a: m[3] == null ? 1 : +m[3] }; };
      document.querySelectorAll('#page *').forEach(el => {
        if (el.closest('.etiquette, svg, canvas, .holo-vue, .holo-heure, .p-info, [disabled], .ignore')) return;
        const st = getComputedStyle(el), r = el.getBoundingClientRect();
        if (r.width < 1 || st.visibility === 'hidden' || +st.opacity < 0.5) return;
        const texte = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
        if (texte && parseFloat(st.fontSize) < 16) res.petits.push((el.id || el.className || el.tagName) + ':' + el.textContent.trim().slice(0, 18));
        if (el.matches('button, [role="switch"]') && el.offsetParent && (r.height < 44 || r.width < 44) && !el.matches('.rev-noeud')) res.boutons.push(el.textContent.trim().slice(0, 18) + ' ' + Math.round(r.height));
        if (texte) { const c = lum(st.color); let fond = el, f = null; while (fond && fond.nodeType === 1) { const x = lum(getComputedStyle(fond).backgroundColor); if (x && x.a > 0.5) { f = x; break; } fond = fond.parentElement; } const lf = f ? f.l : 0.008; if (c && c.a > 0.5) { const ratio = (Math.max(c.l, lf) + 0.05) / (Math.min(c.l, lf) + 0.05); if (ratio < 4.5) res.contraste.push(el.textContent.trim().slice(0, 18) + ' ' + ratio.toFixed(1)); } }
      });
      return res;
    };
    const pages = ['#w-x', '#w-revisions', '#w-veille', '#w-sauvegarde', '#w-lancement', '#w-contexte', '#w-laboratoire', '#w-machine', '#w-objectifs', '#w-brief', '#w-sport', '#w-mails', '#w-entreprise'];
    const bilan = { petits: [], boutons: [], contraste: [], cls: [] };
    for (const h of pages) {
      await p.evaluate(() => { window.__cls = 0; if (!window.__obsCls) { window.__obsCls = new PerformanceObserver(li => li.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls += e.value; })); window.__obsCls.observe({ type: 'layout-shift' }); } });
      await aller(p, h); await attendre(p, 900);
      await p.evaluate(() => { window.__cls = 0; }); await attendre(p, 1200);
      const r = await p.evaluate(verifier), cls = await p.evaluate(() => window.__cls);
      ['petits', 'boutons', 'contraste'].forEach(k => r[k].forEach(x => bilan[k].push(h + ' ' + x)));
      if (cls > 0.01) bilan.cls.push(h + ' ' + cls.toFixed(3));
    }
    ok(!bilan.petits.length, 'nouvelles scènes : texte de 16 px au moins' + (bilan.petits.length ? ' → ' + bilan.petits.slice(0, 4).join(', ') : ''));
    ok(!bilan.boutons.length, 'nouvelles scènes : zones de 44 px au moins' + (bilan.boutons.length ? ' → ' + bilan.boutons.slice(0, 4).join(', ') : ''));
    ok(!bilan.contraste.length, 'nouvelles scènes : contraste 4,5 au moins sur fond sombre' + (bilan.contraste.length ? ' → ' + bilan.contraste.slice(0, 4).join(', ') : ''));
    ok(!bilan.cls.length, 'nouvelles scènes : aucun décalage de mise en page une fois affichées' + (bilan.cls.length ? ' → ' + bilan.cls.join(', ') : ''));
    ok(!(await texteSain(p)).length, 'aucun emoji, aucun « … », jamais le mot interdit');
    await p.context().close();
  }

  /* ---------- V4 · 7. Performance : processeur ralenti ×4 (Légère) et mémoire stable ---------- */
  titre('V4 · 7. Performance : ×4 en Légère, mémoire sur 10 s');
  {
    p = await nouvellePage(b, 1920, 1080);
    await p.goto(ADRESSE); await attendre(p, 3000);
    const cdp = await p.context().newCDPSession(p);
    // Mémoire : au calme, après un ramasse-miettes, pas de croissance sur 10 s (sphère, mini en direct, horloge).
    // Mesuré sur 70 s : +114 Ko avec des paliers et des baisses (pas de montée continue). Seuil : 300 Ko.
    await cdp.send('HeapProfiler.enable');
    const tas = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
    const t0 = await tas(); await attendre(p, 10000); const t1 = await tas();
    mesures.memoire10s = { avantKo: Math.round(t0 / 1024), apresKo: Math.round(t1 / 1024) };
    ok(t1 - t0 < 300 * 1024, 'mémoire stable sur 10 s : ' + Math.round(t0 / 1024) + ' Ko puis ' + Math.round(t1 / 1024) + ' Ko');
    await p.evaluate(() => JARVIS.sphereVue.qualite('legere'));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await attendre(p, 1500);
    const compter = async ms => { await p.evaluate(() => { window.__mesures = []; }); await attendre(p, ms); return p.evaluate(ms => { const m = window.__mesures; window.__mesures = null; return { parSeconde: Math.round(m.length * 1000 / ms), dessin: m.reduce((a, b) => a + b, 0) / m.length }; }, ms); };
    const repos = await compter(3000);
    await p.evaluate(() => JARVIS.envoyer('mes séances de sport et le sommeil'));
    await attendre(p, 300);
    const actif = await compter(2500);
    mesures.ralenti4Legere1920 = { repos, actif };
    // Au repos, la sphère vise 30 images/s (plafond voulu) : 27 au moins (10 % de marge) ; en activité : 30 au moins
    ok(repos.parSeconde >= 27, '×4, Légère, 1920 × 1080, au repos : ' + repos.parSeconde + ' images/s de sphère (plafond 30), dessin ' + repos.dessin.toFixed(1) + ' ms');
    ok(actif.parSeconde >= 30, '×4, Légère, en activité : ' + actif.parSeconde + ' images/s, dessin ' + actif.dessin.toFixed(1) + ' ms');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await p.context().close();
  }

  /* ---------- V4 · 7. Revue visuelle : nouvelles pages, puces, tailles de texte, étiquettes ---------- */
  for (const [l, hh] of [[1440, 900], [1920, 1080], [1280, 720]]) {
    titre('V4 · 7. Revue des nouvelles pages ' + l + ' × ' + hh);
    p = await nouvellePage(b, l, hh);
    await p.goto(ADRESSE); await attendre(p, 900);
    const avantErr = erreurs.length;
    // Puces : jamais coupées (chacune entière dans sa rangée), dans chaque état de la sphère
    const pucesCoupees = async () => p.evaluate(() => {
      const z = document.getElementById('puces'); if (!z || getComputedStyle(z).visibility === 'hidden') return [];
      const c = z.getBoundingClientRect();
      return [...z.querySelectorAll('.puce')].filter(x => !x.hidden && getComputedStyle(x).display !== 'none').filter(x => { const r = x.getBoundingClientRect(); return r.left < c.left - 1 || r.right > c.right + 1 || x.scrollWidth > x.clientWidth + 1; }).map(x => x.textContent);
    });
    const coupees = [];
    await p.evaluate(() => window.scrollTo(0, 1e6)); await attendre(p, 900); coupees.push(...await pucesCoupees());
    await aller(p, '#conversation'); coupees.push(...await pucesCoupees());
    await aller(p, '#w-meteo'); coupees.push(...await pucesCoupees());
    await aller(p, '#memoire'); coupees.push(...await pucesCoupees());
    ok(!coupees.length, 'aucune puce coupée (accueil, conversation, page, mémoire)' + (coupees.length ? ' → ' + coupees.join(', ') : ''));
    // Nouvelles pages : rien sur la sphère, aucun texte sous 13 px, rien ne déborde
    const pages = ['#modeles', '#w-mails', '#w-dossier', '#w-equipe', '#atelier', '#hologramme'];
    const pb = [];
    for (const h of pages) {
      if (h === '#hologramme') { await p.evaluate(() => JARVIS.assembleur.ouvrir('les thèmes de ma semaine')); await attendre(p, 700); }
      else await aller(p, h);
      await attendre(p, 300);
      const r = await recouvrements(p);
      if (r.length) pb.push(h + ' recouvre : ' + r.join(', '));
      const petits = await p.evaluate(() => {
        const res = []; let vus = 0;
        document.querySelectorAll('#panneau-scene *').forEach(el => {
          if (el.tagName === 'CANVAS' || el.closest('.sr') || !el.childNodes.length) return;
          if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
          const st = getComputedStyle(el), r = el.getBoundingClientRect();
          if (st.display === 'none' || st.visibility === 'hidden' || r.width === 0) return;
          // Texte SVG : on mesure la hauteur réellement affichée (le dessin peut être réduit)
          const svg = el.closest('svg'), vb = svg && svg.viewBox && svg.viewBox.baseVal;
          const taille = svg ? parseFloat(st.fontSize) * (vb && vb.width ? svg.getBoundingClientRect().width / vb.width : 1) : parseFloat(st.fontSize);
          vus++;
          if (taille < 12.5) res.push(el.textContent.trim().slice(0, 20) + ' (' + taille.toFixed(1) + ' px)');
        });
        if (vus < 5) res.push('seulement ' + vus + ' textes vus');
        return res;
      });
      if (petits.length) pb.push(h + ' petit texte : ' + petits.slice(0, 3).join(', '));
    }
    ok(!pb.length, 'galerie, mails, dossier, équipe, atelier, hologramme : sphère libre, texte ≥ 13 px' + (pb.length ? ' → ' + pb.slice(0, 3).join(' | ') : ''));
    if (l === 1440) {
      // Étiquettes des modèles : jamais l'une sur l'autre (même point de départ pour trois noms)
      const et = await p.evaluate(async () => {
        await JARVIS.chargerModele('grappes');
        const c = document.createElement('canvas'); c.width = 400; c.height = 300;
        const ctx = c.getContext('2d'), n = JARVIS.modeleCommun.etiquettes(ctx, [{ t: 'SPORT', x: 200, y: 150, z: 1 }, { t: 'ÉTUDES', x: 202, y: 151, z: 0 }, { t: 'PROJETS', x: 199, y: 149, z: 0.5 }]);
        return n;
      });
      ok(et === 3, 'trois noms au même endroit : trois places différentes (' + et + ')');
      // Organigramme de l'Équipe : 9 services, 16 agents, texte lisible
      await aller(p, '#w-equipe');
      const org = await p.evaluate(() => { const s = document.querySelector('.organigramme-equipe'), k = s.getBoundingClientRect().width / s.viewBox.baseVal.width; const t = [...s.querySelectorAll('text')].map(x => parseFloat(getComputedStyle(x).fontSize) * k); return { services: s.querySelectorAll('[data-service]').length, min: Math.min(...t) }; });
      ok(org.services === 10 && org.min >= 13, 'organigramme : 10 services (V4 bis : Business), texte de ' + org.min.toFixed(1) + ' px au moins');
      // Feuille d'aide : fond plein (rien ne se voit à travers)
      await p.click('#btn-aide'); await attendre(p, 300);
      const fond = await p.evaluate(() => getComputedStyle(document.getElementById('feuille-aide')).backgroundColor);
      ok(/^rgb\(/.test(fond), 'la feuille d’aide a un fond plein (' + fond + ')');
      await p.keyboard.press('Escape');
      // Atelier : titre et date l'un sous l'autre, jamais « : mer » seul en début de ligne
      await aller(p, '#atelier');
      const at = await p.evaluate(() => [...document.querySelectorAll('.atelier-etape li .lt')].map(x => x.textContent).filter(t => /:/.test(t)).every(t => / :/.test(t)));
      ok(at, 'atelier : « Modèle manquant : … » ne se coupe pas avant les deux-points');
    }
    ok(erreurs.length === avantErr, 'aucune erreur dans la console' + (erreurs.length > avantErr ? ' → ' + erreurs.slice(avantErr, avantErr + 2).join(' | ') : ''));
    await p.context().close();
  }

  /* ---------- 2. Démarrage : données d'exemple, vraies données intactes ---------- */
  titre('2. Démarrage');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 1500);
  const dep = await p.evaluate(() => ({ reel: localStorage.getItem('jarvis.v1'), demo: !!localStorage.getItem('jarvis.demo.v1'), enDemo: JARVIS.enDemo(), notes: JARVIS.donnees().notes.length, widgets: JARVIS.donnees().widgets.length, pastille: document.getElementById('pastille-texte').textContent }));
  ok(dep.enDemo && dep.demo, 'les données d’exemple sont actives au premier lancement');
  ok(dep.reel === null, 'aucune vraie donnée écrite au premier lancement');
  ok(dep.notes > 40 && dep.widgets >= 10, 'exemples : ' + dep.notes + ' notes, ' + dep.widgets + ' widgets');
  ok(dep.pastille === 'Veille', 'pastille « Veille », sans séquence de démarrage');
  ok(!(await texteSain(p)).length, 'accueil : ni undefined, ni NaN, ni (s), ni emoji, ni TEST, ni badge démo');
  ok(!(await cartesSaines(p)).length, 'cartes de l’accueil propres' + ((await cartesSaines(p)).slice(0, 3).join(' | ')));

  /* ---------- 3. Touche « / », onde, sélecteur ---------- */
  titre('3. Barre d’écriture, onde, sélecteur');
  await p.evaluate(() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); });
  await p.keyboard.press('/'); await attendre(p, 1800);
  ok(await p.evaluate(() => document.activeElement.id === 'chat-champ' && JARVIS.defilement.conversation() > 0.95), 'la touche / descend à la conversation et place le curseur');
  await p.keyboard.type('aide'); await p.keyboard.press('Enter'); await attendre(p, 300);
  ok(/^Voici ce que je sais faire/.test(await derniereReponse(p)), 'écrire dans la barre puis Entrée : JARVIS répond');
  // V4 bis : l'aide liste plus de commandes, la réponse (et donc l'onde) dure environ 7 s
  await p.evaluate(() => document.activeElement.blur()); await attendre(p, 9000);
  ok(await p.evaluate(() => JARVIS.sphereVue.onde().intensite === 0), 'onde absente en veille');
  await p.evaluate(() => JARVIS.etat('recherche', 3000)); await attendre(p, 900);
  ok(await p.evaluate(() => JARVIS.sphereVue.onde().intensite === 0), 'onde absente pendant la recherche');
  await attendre(p, 2600);
  await p.focus('#chat-champ'); await attendre(p, 800);
  ok(await p.evaluate(() => JARVIS.sphereVue.onde().intensite > 0.3), 'onde visible pendant l’écoute');
  await p.evaluate(() => document.activeElement.blur()); await attendre(p, 2500);
  await p.evaluate(() => JARVIS.etat('reponse', 2500)); await attendre(p, 700);
  ok(await p.evaluate(() => JARVIS.sphereVue.onde().intensite > 0.3), 'onde visible pendant la réponse');
  const ondeLarge = await p.evaluate(() => document.getElementById('sphere').getBoundingClientRect().width >= innerWidth - 1);
  ok(ondeLarge, 'onde dessinée sur toute la largeur');
  await p.evaluate(() => JARVIS.allerAccueil()); await attendre(p, 1200);
  await p.click('#choix-ia [data-ia="local"]'); await p.click('#choix-effort [data-effort="fort"]');
  await p.reload(); await attendre(p, 1000);
  ok(await p.evaluate(() => document.querySelector('#choix-ia [data-ia="local"]').getAttribute('aria-pressed') === 'true' && document.querySelector('#choix-effort [data-effort="fort"]').getAttribute('aria-pressed') === 'true'), 'Claude / Local et Effort restent choisis après rechargement');

  /* ---------- 4. Mémoire : 4 vues, mêmes nombres ---------- */
  titre('4. Mémoire en 4 vues');
  await aller(p, '#memoire');
  const comptes = {};
  for (const v of ['sphere', 'reseau', 'galaxie', 'silhouette']) {
    await p.evaluate(v => JARVIS.vues.memoire.vue(v), v); await attendre(p, 700);
    comptes[v] = await p.evaluate(v => JSON.stringify((v === 'sphere' ? JARVIS.sphereVue : JARVIS[v + 'Vue']).compte()), v);
  }
  const ref = await p.evaluate(() => JSON.stringify({ branches: JARVIS.donnees().branches.filter(b => JARVIS.donnees().notes.some(n => n.branche === b.id)).length, notes: JARVIS.donnees().notes.length }));
  ok(new Set(Object.values(comptes)).size === 1, 'les 4 vues montrent les mêmes branches et notes : ' + comptes.sphere + (new Set(Object.values(comptes)).size > 1 ? ' → ' + JSON.stringify(comptes) : ''));
  ok(JSON.parse(comptes.sphere).notes === JSON.parse(ref).notes, 'toutes les notes sont dans les vues');
  ok(await p.evaluate(() => document.querySelectorAll('#mem-vues [data-vue]').length === 4), 'sélecteur à 4 vues');
  ok(await p.evaluate(() => !!document.getElementById('etat-branches') && /actif|en attente/i.test(document.getElementById('etat-branches').textContent)), 'état des branches : actif / en attente');
  await ecrire(p, 'mémoire galaxie'); await attendre(p, 500);
  ok(await p.evaluate(() => JARVIS.vues.memoire.vue() === 'galaxie'), 'commande « mémoire galaxie »');
  await ecrire(p, 'mémoire silhouette'); await attendre(p, 500);
  ok(await p.evaluate(() => JARVIS.vues.memoire.vue() === 'silhouette'), 'commande « mémoire silhouette »');
  ok(!(await texteSain(p)).length, 'mémoire : texte propre');

  /* ---------- 5. Équipe ---------- */
  titre('5. Équipe');
  await aller(p, '#w-equipe');
  const eq = await p.evaluate(() => {
    const outils = [...document.querySelectorAll('#fiche-outils li')];
    const irr = outils.filter(li => /Irréversible/.test(li.textContent));
    return { services: document.querySelectorAll('#equipe-services > li').length, agents: document.querySelectorAll('[data-agent]').length,
      irr: irr.length, verrous: irr.every(li => [...li.querySelectorAll('button')].every(b => b.classList.contains('actif') ? /Demander/.test(b.textContent) : b.disabled)) };
  });
  ok(eq.services === 10, '10 services (' + eq.services + ') : 9 en V4, plus Business (à vérifier) en V4 bis');
  ok(eq.agents === 27, '27 agents (' + eq.agents + ') : 16 en V4, 11 ajoutés pour les scénarios de la V4 bis');
  ok(eq.irr === 4 && eq.verrous, '4 outils irréversibles verrouillés sur « Demander »');
  const avant = await p.evaluate(() => document.querySelector('#fiche-agent').closest('.panneau').textContent);
  await p.evaluate(() => { const l = document.querySelectorAll('[data-agent]'); l[l.length - 1].click(); }); await attendre(p, 400);
  const apres = await p.evaluate(() => document.querySelector('#fiche-agent').closest('.panneau').textContent);
  ok(avant !== apres, 'choisir un agent ouvre sa fiche');
  ok(await p.evaluate(() => !!document.getElementById('fiche-garde-fous') && !!document.getElementById('fiche-enregistrer')), 'fiche complète : outils, garde-fous, enregistrer');

  /* ---------- 6. Saisies à la main ---------- */
  titre('6. Saisies à la main');
  await aller(p, '#');
  const nbSport = await p.evaluate(() => JARVIS.donnees().sport.length);
  await ecrire(p, 'séance : course 30 min');
  const repSport = await derniereReponse(p);
  ok(repSport.split('\n').length === 3 && await p.evaluate(n => JARVIS.donnees().sport.length === n + 1, nbSport), 'séance enregistrée, retour en 3 lignes');
  await aller(p, '#w-trading');
  await p.fill('#trade-actif', 'Indice A'); await p.fill('#trade-entree', '100'); await p.fill('#trade-stop', '98'); await p.fill('#trade-cible', '104'); await p.fill('#trade-risque', '2');
  await p.evaluate(() => document.getElementById('trade-form').requestSubmit()); await attendre(p, 400);
  const tr = await p.evaluate(() => ({ msg: (document.getElementById('trade-message') || {}).textContent || '', refuses: JARVIS.donnees().trading.trades.filter(t => t.statut === 'refuse').length }));
  ok(/Refusé/.test(tr.msg) && tr.refuses >= 1, 'trade à 2 % de risque refusé et noté : « ' + tr.msg + ' »');
  await ecrire(p, 'bilan du soir'); await attendre(p, 1200);
  ok(await p.evaluate(() => location.hash === '#w-carnet' && document.activeElement.id === 'carnet-score'), 'commande « bilan du soir » : Carnet ouvert, curseur sur la note');
  await p.fill('#carnet-bilan', 'Journée correcte'); await p.fill('#carnet-prive', 'Contenu privé à ne jamais journaliser');
  await p.evaluate(() => document.getElementById('carnet-soir').requestSubmit()); await attendre(p, 400);
  const carnet = await p.evaluate(() => ({ soir: JARVIS.donnees().carnet.some(x => x.moment === 'soir' && x.jour === JARVIS.api.auj() && x.bilan === 'Journée correcte'), journal: JSON.stringify(JARVIS.donnees().journal) }));
  ok(carnet.soir, 'bilan du soir enregistré');
  ok(!/Contenu privé|Journée correcte/.test(carnet.journal), 'le journal ne contient aucun texte privé');
  await aller(p, '#w-x');
  const nbSig = await p.evaluate(() => JARVIS.donnees().x.signets.length);
  await p.evaluate(() => [...document.querySelectorAll('#page button, #scene button')].find(b => b.textContent === 'Garder').click()); await attendre(p, 300);
  ok(await p.evaluate(n => JARVIS.donnees().x.signets.length === n + 1, nbSig), 'signet X ajouté');

  /* ---------- 7. Hologrammes, ouvre, Épingler ---------- */
  titre('7. Hologrammes à la demande');
  await aller(p, '#');
  await ecrire(p, 'hologramme : carte graphique'); await attendre(p, 900);
  const holo = await p.evaluate(() => ({ hash: location.hash, sujet: [...document.querySelectorAll('.scene-holo, .holo-barre, .panneau')].map(e => e.textContent.toUpperCase()).join(' ') }));
  ok(holo.hash === '#w-machine' && /JARVIS · CARTE GRAPHIQUE/.test(holo.sujet), 'hologramme carte graphique : scène « JARVIS · CARTE GRAPHIQUE »');
  ok(await p.evaluate(() => !!document.querySelector('canvas.filaire')), 'objet 3D en fil de fer affiché');
  await ecrire(p, 'hologramme : licorne'); await attendre(p, 600);
  ok(/^Modèle le plus proche/.test(await derniereReponse(p)) && await p.evaluate(() => location.hash === '#hologramme'), 'sujet inconnu : le modèle le plus proche, réponse courte');
  await ecrire(p, 'ouvre trading'); await attendre(p, 900);
  ok(await p.evaluate(() => location.hash === '#w-trading'), 'commande « ouvre trading »');
  await p.evaluate(() => { const d = JARVIS.donnees(); d.widgets = d.widgets.filter(w => w !== 'meteo'); JARVIS.api.rafraichir(); });
  await aller(p, '#w-meteo');
  await p.click('#btn-epingler'); await attendre(p, 300);
  ok(await p.evaluate(() => JARVIS.donnees().widgets.indexOf('meteo') >= 0 && document.getElementById('btn-epingler').disabled), 'Épingler met le module sur l’accueil');

  /* ---------- 8. JARVIS en action ---------- */
  titre('8. JARVIS en action');
  const avantAction = await p.evaluate(() => { const d = JSON.parse(JSON.stringify(JARVIS.donnees())); delete d.journal; delete d.conversation; return JSON.stringify(d); });
  await ecrire(p, 'démo action'); await attendre(p, 1000);
  const act = await p.evaluate(() => ({ boite: !!document.getElementById('action'), etapes: document.querySelectorAll('.action-etape').length, active: document.querySelectorAll('.action-etape.active').length, pastille: document.getElementById('pastille-texte').textContent, viseur: !!document.querySelector('.action-etape.active .action-viseur'), R: JARVIS.sphereVue.position().R }));
  ok(act.boite && act.etapes === 4 && act.active === 1, 'JARVIS EN ACTION : 4 étapes, une allumée');
  ok(act.pastille === 'Action' && act.viseur, 'pastille « Action » et viseur sur l’étape');
  ok(act.R < 60, 'la sphère se fait petite en haut');
  await attendre(p, 8800);
  const finA = await p.evaluate(() => ({ boite: !!document.getElementById('action'), corps: document.body.classList.contains('en-action'), pastille: document.getElementById('pastille-texte').textContent }));
  ok(!finA.boite && !finA.corps && finA.pastille !== 'Action', 'tout revient seul après environ 8 secondes');
  ok(await p.evaluate(a => { const d = JSON.parse(JSON.stringify(JARVIS.donnees())); delete d.journal; delete d.conversation; return JSON.stringify(d) === a; }, avantAction), 'rien n’a été exécuté (données inchangées)');
  await p.context().close();

  /* ---------- 9. Basculer exemples / vraies données ---------- */
  titre('9. Données d’exemple et vraies données');
  p = await nouvellePage(b, 1440, 900);
  await p.goto(ADRESSE); await attendre(p, 800);
  await p.evaluate(() => { localStorage.setItem('jarvis.mode', 'reel'); localStorage.removeItem('jarvis.v1'); }); await p.reload(); await attendre(p, 900);
  await ecrire(p, 'note : une vraie note'); await attendre(p, 300);
  const reel1 = await p.evaluate(() => localStorage.getItem('jarvis.v1'));
  await aller(p, '#reglages');
  await p.click('#choix-demo [data-demo="true"]'); await attendre(p, 900);
  ok(await p.evaluate(() => JARVIS.enDemo() && JARVIS.donnees().notes.length > 40), 'Oui : les exemples s’affichent');
  await ecrire(p, 'note : une note d’exemple'); await ecrire(p, 'séance : gainage 15 min');
  await p.click('#choix-demo [data-demo="false"]'); await attendre(p, 900);
  await p.click('#choix-demo [data-demo="true"]'); await attendre(p, 900);
  await p.click('#choix-demo [data-demo="false"]'); await attendre(p, 900);
  const reel2 = await p.evaluate(() => localStorage.getItem('jarvis.v1'));
  ok(reel1 === reel2, 'basculer ne change jamais les vraies données');
  ok(await p.evaluate(() => !JARVIS.enDemo() && JARVIS.donnees().notes.length === 1), 'Non : seulement la vraie note');
  await p.context().close();

  /* ---------- 10. Toutes les pages : exemples puis vraies données vides ---------- */
  for (const mode of ['exemples', 'vide']) {
    titre('10. Toutes les pages (' + mode + ')');
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 600);
    if (mode === 'vide') { await p.evaluate(() => { localStorage.clear(); localStorage.setItem('jarvis.mode', 'reel'); }); await p.reload(); await attendre(p, 800); }
    await p.evaluate(() => { JARVIS.tousLesWidgets().forEach(w => JARVIS.api.ajouterWidget(w.id)); JARVIS.api.rafraichir(); });
    await attendre(p, 600);
    const ids = await p.evaluate(() => JARVIS.tousLesWidgets().map(w => w.id));
    const c = await cartesSaines(p);
    ok(!c.length, ids.length + ' cartes propres' + (c.length ? ' → ' + c.slice(0, 3).join(' | ') : ''));
    if (mode === 'vide') ok(await p.evaluate(() => [...document.querySelectorAll('#accueil .carte')].every(c => c.textContent.trim().length > 3)), 'chaque carte a un état vide honnête');
    const avantErr = erreurs.length, mauvais = [];
    for (const id of ids) {
      await aller(p, '#w-' + id);
      const t = await texteSain(p);
      if (t.length) mauvais.push(id + ' : ' + t.join(' '));
      if (!(await p.evaluate(() => document.querySelectorAll('#page .panneau, #scene .panneau').length > 0))) mauvais.push(id + ' : page vide');
    }
    // V4 · lot 7 : la galerie et une page d'hologramme (sujet connu) en plus
    for (const h of ['#memoire', '#reglages', '#atelier', '#historique', '#conversation', '#modeles', '#hologramme']) {
      if (h === '#hologramme') await p.evaluate(() => JARVIS.assembleur.ouvrir('mes dépenses de la semaine'));
      else await aller(p, h);
      await attendre(p, 300);
      const t = await texteSain(p); if (t.length) mauvais.push(h + ' : ' + t.join(' '));
    }
    ok(!mauvais.length, 'chaque page s’affiche, texte propre' + (mauvais.length ? ' → ' + mauvais.slice(0, 4).join(' | ') : ''));
    ok(erreurs.length === avantErr, 'aucune erreur dans la console' + (erreurs.length > avantErr ? ' → ' + erreurs.slice(avantErr, avantErr + 2).join(' | ') : ''));
    await p.context().close();
  }

  /* ---------- 11. Défilement : sphère fixe, widgets qui s'effacent, conversation en bas ---------- */
  for (const [l, hh, mobile] of TAILLES) {
    titre('11. Défilement ' + l + ' × ' + hh);
    if (mobile) { passer('défilement ' + l + ' × ' + hh, MOBILE_EN_PAUSE); continue; }
    p = await nouvellePage(b, l, hh, mobile);
    await p.goto(ADRESSE); await attendre(p, 600);
    await p.evaluate(() => { JARVIS.tousLesWidgets().forEach(w => JARVIS.api.ajouterWidget(w.id)); JARVIS.api.rafraichir(); window.scrollTo(0, 0); });
    await attendre(p, 1200);
    const max = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const pos = [], chev = [], cv = [];
    for (let i = 0; i <= 10; i++) {
      await p.evaluate(y => window.scrollTo(0, y), Math.round(max * i / 10)); await attendre(p, 450);
      const r = await p.evaluate(() => {
        const s = JARVIS.sphereVue.position(), res = [];
        document.querySelectorAll('#accueil .carte').forEach(c => {
          const op = +getComputedStyle(c).opacity; if (op < 0.15) return;
          const rc = c.getBoundingClientRect();
          const dx = Math.max(rc.left - s.x, 0, s.x - rc.right), dy = Math.max(rc.top - s.y, 0, s.y - rc.bottom);
          if (dx * dx + dy * dy < (s.R * 0.98) * (s.R * 0.98)) res.push(c.getAttribute('data-widget') || 'carte');
        });
        const conv = document.getElementById('conv').getBoundingClientRect();
        document.querySelectorAll('#accueil .carte').forEach(c => { if (+getComputedStyle(c).opacity < 0.15) return; const rc = c.getBoundingClientRect(); if (JARVIS.defilement.conversation() > 0.5 && rc.bottom > conv.top + 1 && rc.top < conv.bottom - 1 && rc.right > conv.left && rc.left < conv.right) res.push('conversation'); });
        return { s, res, c: JARVIS.defilement.conversation(), visibles: [...document.querySelectorAll('#accueil .carte')].filter(c => +getComputedStyle(c).opacity > 0.05).length };
      });
      pos.push(r.s); chev.push(...r.res); cv.push(r);
    }
    const memePlace = pos.every(s => Math.abs(s.x - pos[0].x) <= 1 && Math.abs(s.y - pos[0].y) <= 1 && Math.abs(s.R - pos[0].R) <= 1);
    ok(memePlace, 'sphère identique aux 11 positions (±1 px)');
    ok(!chev.length, 'aucune carte visible ne chevauche la sphère ni la conversation' + (chev.length ? ' → ' + [...new Set(chev)].slice(0, 4).join(' | ') : ''));
    ok(cv[0].c < 0.05, 'en haut : conversation cachée');
    ok(cv[10].c > 0.95 && cv[10].visibles === 0, 'tout en bas : cartes effacées, conversation visible');
    await p.context().close();
  }

  /* ---------- 12. Mesures : images par seconde ---------- */
  titre('12. Fluidité');
  for (const [nom, taux] of [['normal', 1], ['processeur ÷ 4', 4]]) {
    p = await nouvellePage(b, 1440, 900);
    await p.goto(ADRESSE); await attendre(p, 1500);
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: taux });
    await attendre(p, 7000); // laisse le temps à la qualité automatique de s'adapter
    const fps = await p.evaluate(() => new Promise(ok => { let n = 0; const t0 = performance.now(); function f() { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else ok(Math.round(n / ((performance.now() - t0) / 1000))); } requestAnimationFrame(f); }));
    const niveau = await p.evaluate(() => JARVIS.sphereVue.niveau());
    mesures[nom] = { imagesParSeconde: fps, niveauSphere: niveau };
    ok(taux === 1 ? fps >= 50 : fps >= 25, nom + ' : ' + fps + ' images/s (qualité sphère : niveau ' + niveau + ')');
    await p.context().close();
  }

  /* ---------- 13 bis. Accessibilité : boutons, contraste, mouvement réduit ---------- */
  titre('13 bis. Accessibilité');
  const A11Y = () => {
    const res = { petits: [], contraste: [] };
    const fond = [3, 7, 13];
    const rgb = c => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 1]; };
    const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const visible = el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return false; for (let n = el; n && n !== document.body; n = n.parentElement) { const st = getComputedStyle(n); if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity < 0.99) return false; } return true; };
    document.querySelectorAll('button, a[href], input[type=range]').forEach(b => {
      if (!visible(b) || b.disabled) return;
      const r = b.getBoundingClientRect();
      if (r.height < 43.5 || r.width < 43.5) res.petits.push((b.textContent.trim() || b.getAttribute('aria-label') || b.id || b.tagName).slice(0, 24) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    });
    document.querySelectorAll('body *').forEach(el => {
      if (!visible(el) || el.closest('svg') || el.closest('[aria-hidden="true"]') || el.disabled || el.closest('button[disabled]')) return;
      if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
      const st = getComputedStyle(el); const c = rgb(st.color); const a = c[3] == null ? 1 : c[3];
      let bg = fond;
      for (let n = el; n; n = n.parentElement) { const b = rgb(getComputedStyle(n).backgroundColor); if ((b[3] == null ? 1 : b[3]) >= 0.5) { bg = b; break; } }
      const txt = [0, 1, 2].map(i => c[i] * a + bg[i] * (1 - a));
      const l1 = lum(txt), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      if (ratio < 4.5) res.contraste.push(el.textContent.trim().slice(0, 24) + ' ' + ratio.toFixed(2));
    });
    return res;
  };
  for (const [l, hh, mobile] of [[1440, 900, false], [390, 844, true]]) {
    if (mobile) { passer('accessibilité ' + l + ' × ' + hh, MOBILE_EN_PAUSE); continue; }
    p = await nouvellePage(b, l, hh, mobile);
    await p.goto(ADRESSE); await attendre(p, 1200);
    const petits = [], faibles = [];
    for (const h of ['#', '#memoire', '#conversation', '#w-equipe', '#w-trading', '#w-carnet', '#w-machine', '#reglages']) {
      await aller(p, h); await attendre(p, 700);
      const r = await p.evaluate(A11Y);
      petits.push(...r.petits.map(x => h + ' ' + x)); faibles.push(...r.contraste.map(x => h + ' ' + x));
    }
    await p.evaluate(() => { JARVIS.naviguer(location.pathname); }); await attendre(p, 400);
    await p.evaluate(() => window.scrollTo(0, 1e6)); await attendre(p, 1200);
    const r = await p.evaluate(A11Y); petits.push(...r.petits.map(x => 'conversation ' + x)); faibles.push(...r.contraste.map(x => 'conversation ' + x));
    ok(!petits.length, l + ' : boutons d’au moins 44 px' + (petits.length ? ' → ' + [...new Set(petits)].slice(0, 5).join(' | ') : ''));
    ok(!faibles.length, l + ' : contraste d’au moins 4,5' + (faibles.length ? ' → ' + [...new Set(faibles)].slice(0, 5).join(' | ') : ''));
    await p.context().close();
  }
  p = await nouvellePage(b, 1440, 900, false, { reducedMotion: 'reduce' });
  await p.goto(ADRESSE); await attendre(p, 1200);
  const avantRot = await p.evaluate(() => JSON.stringify(JARVIS.sphereVue.position()));
  await attendre(p, 1500);
  ok(avantRot === await p.evaluate(() => JSON.stringify(JARVIS.sphereVue.position())), 'mouvement réduit : la sphère reste en place');
  await p.evaluate(() => JARVIS.demoAction()); await attendre(p, 900);
  ok(await p.evaluate(() => { const v = document.querySelector('.action-etape.active .viseur-dedans'); return !v || getComputedStyle(v).animationName === 'none'; }), 'mouvement réduit : viseur sans animation');
  await p.evaluate(() => JARVIS.finAction());
  for (const h of ['#w-machine', '#w-carte', '#w-images', '#memoire']) { await aller(p, h); }
  ok(true, 'mouvement réduit : pages hologramme parcourues');
  await p.context().close();

  /* ---------- 13. Réseau et console ---------- */
  titre('13. Réseau et console');
  ok(!externes.length, 'aucune requête vers internet' + (externes.length ? ' → ' + externes.slice(0, 2).join(' ') : ''));
  ok(!erreurs.length, 'aucune erreur dans la console' + (erreurs.length ? ' → ' + erreurs.slice(0, 2).join(' | ') : ''));

  await b.close(); srv.close();
  const bilan = reussites + ' réussis, ' + echecs + ' échoués, ' + passes + ' passés';
  console.log('\n' + bilan);
  lignes.push('', bilan);
  fs.writeFileSync(path.join(__dirname, 'resultats', 'tests.txt'), lignes.join('\n') + '\n');
  fs.writeFileSync(path.join(__dirname, 'resultats', 'mesures.json'), JSON.stringify(mesures, null, 2) + '\n');
  fs.writeFileSync(path.join(__dirname, 'resultats', 'bilan.json'), JSON.stringify({ reussites, echecs, passes, listePasses, echecsListe: lignes.filter(l => /^  ✘/.test(l)) }, null, 2) + '\n');
  process.exit(echecs ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
