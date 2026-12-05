// Interface « Iron Man » : la règle d'or vérifiée dans un vrai navigateur, animations ACTIVES.
// - RIEN ne recouvre jamais la sphère (le plateau) : 390×844, 768×1024, 1440×900, 1920×1080 ; défilement de 0 à 100 %
//   par pas de 10 % ; et PENDANT les transitions (widget → page → retour, exploration → retour), image par image.
// - PC : les six widgets globaux visibles au premier écran, sans défiler.
// - Widget → page → retour : la page s'ouvre, le focus va sur « Retour » ; Échap revient à l'identique
//   (position de défilement comprise) et le focus revient sur la carte.
// - Sphère : structure vide (aucun neurone inventé) ; un neurone par note réelle, un filament par lien réel du même
//   projet, aucun entre deux projets ; régulateur de qualité ; pause quand l'onglet est caché.
// - Page de détail d'un widget : ajouter une valeur, courbe, historique, réglages, export, « expliquer » indisponible.
// Données de test créées DANS le test (en mémoire du navigateur), jamais publiées ; la règle d'or est aussi vérifiée
// avec les données fictives de la première ouverture (page pleine).
import { serveur, playwright, ouvrir, verifier } from './commun.mjs';

const srv = await serveur();
const { chromium, devices } = playwright();
const nav = await chromium.launch();
const TAILLES = [
  ['iphone', { ...devices['iPhone 13'] }],
  ['tablette', { viewport: { width: 768, height: 1024 }, hasTouch: true }],
  ['pc', { viewport: { width: 1440, height: 900 } }],
  ['grand', { viewport: { width: 1920, height: 1080 } }],
];
const mesures = { controles: 0, images_transition: 0, tailles: [] };

/** Éléments visibles (après découpe par les ancêtres qui coupent) qui touchent le plateau. */
async function chevauchements(page) {
  return page.evaluate(() => {
    const p = document.getElementById('plateau');
    if (!p) return ['pas de plateau'];
    const out = [];
    // partie VISIBLE d'un élément : découpée par ses ancêtres qui coupent (zone de défilement) et par l'écran
    const visible = (e) => {
      const r = e.getBoundingClientRect();
      let g = { l: r.left, t: r.top, r: r.right, b: r.bottom };
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        const sa = getComputedStyle(a);
        if (sa.overflow !== 'visible' || sa.overflowX !== 'visible' || sa.overflowY !== 'visible') {
          const ra = a.getBoundingClientRect();
          g = { l: Math.max(g.l, ra.left), t: Math.max(g.t, ra.top), r: Math.min(g.r, ra.right), b: Math.min(g.b, ra.bottom) };
        }
      }
      return { l: Math.max(g.l, 0), t: Math.max(g.t, 0), r: Math.min(g.r, innerWidth), b: Math.min(g.b, innerHeight) };
    };
    // l'élément dessine-t-il quelque chose ? (fond, bordure, ombre, texte, image, champ, dessin)
    const alpha = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return c === 'transparent' ? 0 : 1; const v = m[1].split(/[ ,/]+/).filter(Boolean); return v.length > 3 ? Number(v[3]) : 1; };
    const dessine = (e, s) => alpha(s.backgroundColor) > 0 || s.backgroundImage !== 'none' || s.boxShadow !== 'none'
      || ['Top', 'Right', 'Bottom', 'Left'].some((c) => parseFloat(s[`border${c}Width`]) > 0 && alpha(s[`border${c}Color`]) > 0)
      || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      || ['IMG', 'SVG', 'CANVAS', 'INPUT', 'SELECT', 'TEXTAREA', 'VIDEO', 'path', 'circle', 'line', 'polyline', 'rect', 'text'].includes(e.tagName)
      || getComputedStyle(e, '::before').content !== 'none' || getComputedStyle(e, '::after').content !== 'none';
    const V = visible(p), P = { left: V.l, top: V.t, right: V.r, bottom: V.b };
    if (P.right - P.left < 2 || P.bottom - P.top < 2) return [];
    const opacite = (e) => { let o = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o; };
    for (const e of document.body.querySelectorAll('*')) {
      if (e === p || p.contains(e) || e.contains(p)) continue;
      const s = getComputedStyle(e);
      if (s.visibility === 'hidden' || s.display === 'none' || e.closest('[hidden]')) continue;
      if (!dessine(e, s)) continue; // un conteneur transparent et vide ne recouvre rien
      const g = visible(e);
      const w = Math.min(g.r, P.right) - Math.max(g.l, P.left), h = Math.min(g.b, P.bottom) - Math.max(g.t, P.top);
      if (w > 1 && h > 1 && opacite(e) > 0.05) out.push(`${e.tagName.toLowerCase()}#${e.id}.${String(e.className).slice(0, 30)} (${Math.round(w)}×${Math.round(h)})`);
    }
    return out.slice(0, 5);
  });
}
async function sansChevauchement(page, ou) {
  const c = await chevauchements(page);
  mesures.controles++;
  verifier(!c.length, `${ou} : la sphère est recouverte par ${c.join(', ')}`);
}
/** Vérifie image par image pendant ms millisecondes (pendant une transition). */
async function pendant(page, ms, ou) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) { await sansChevauchement(page, ou); mesures.images_transition++; }
}

try {
  // les 4 tailles avec les données fictives de la première ouverture (page pleine), et le départ vide sur iPhone et PC
  const CAS = [...TAILLES.map(([n, o]) => [n, o, true]), ...TAILLES.filter(([n]) => n === 'iphone' || n === 'pc').map(([n, o]) => [n, o, false])];
  for (const [nom, opts, fictif] of CAS) {
    const taille = `${nom}${fictif ? ' (données fictives)' : ' (vide)'}`;
    const o = await ouvrir(nav, srv.url, { ctx: opts, viewport: opts.viewport, mouvement: true, fictif });
    const { page } = o;
    await page.waitForFunction(() => window.__jarvis.sphere, null, { timeout: 20000 });
    await page.waitForTimeout(500);
    const pc = nom === 'pc' || nom === 'grand';

    // premier écran
    await sansChevauchement(page, `${taille} départ`);
    if (pc) {
      const n = await page.evaluate(() => [...document.querySelectorAll('#voie-g .carte, #voie-d .carte')].filter((c) => { const b = c.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; }).length);
      verifier(n === 6, `${taille} : ${n} widgets entièrement visibles au premier écran (6 attendus)`);
    }
    verifier(await page.locator('#voie-g .carte, #voie-d .carte').count() === 6, `${taille} : six widgets globaux`);

    // défilement de 0 à 100 %
    for (let k = 0; k <= 10; k++) {
      await page.evaluate((f) => { const d = document.getElementById('defilement'); d.scrollTop = (d.scrollHeight - d.clientHeight) * f; }, k / 10);
      await page.waitForTimeout(120); await sansChevauchement(page, `${taille} défilement ${k * 10} % (pendant)`);
      await page.waitForTimeout(500); await sansChevauchement(page, `${taille} défilement ${k * 10} %`);
    }

    // widget → page → retour (depuis une position de défilement non nulle sur mobile)
    await page.evaluate((pc) => { const d = document.getElementById('defilement'); d.scrollTop = pc ? 0 : 160; }, pc); await page.waitForTimeout(700);
    const carte = page.locator('#voie-g .carte').first();
    await carte.scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
    const avant = await page.evaluate(() => document.getElementById('defilement').scrollTop);
    await carte.click({ noWaitAfter: true });
    await pendant(page, 900, `${taille} ouverture d'une page`);
    await page.waitForTimeout(300);
    verifier(await page.locator('#couche').isVisible(), `${taille} : la page s'ouvre`);
    verifier(await page.evaluate(() => document.activeElement.id) === 'retour', `${taille} : le focus va sur Retour`);
    await sansChevauchement(page, `${taille} page ouverte`);
    await page.keyboard.press('Escape');
    await pendant(page, 1100, `${taille} retour à l'accueil`);
    await page.waitForTimeout(300);
    verifier(await page.locator('#couche').isHidden(), `${taille} : Échap ferme la page`);
    const apres = await page.evaluate(() => document.getElementById('defilement').scrollTop);
    verifier(Math.abs(apres - avant) <= 2, `${taille} : position de défilement retrouvée (${avant} → ${apres})`);
    verifier(await page.evaluate(() => document.activeElement.classList.contains('carte')), `${taille} : le focus revient sur la carte`);

    // exploration → retour
    await page.evaluate(() => { document.getElementById('defilement').scrollTop = 0; }); await page.waitForTimeout(600);
    await page.evaluate(() => { location.hash = '#/exploration'; });
    await pendant(page, 900, `${taille} entrée en exploration`);
    await page.waitForTimeout(300);
    verifier(await page.locator('#explo-panneau').isVisible(), `${taille} : panneau d'exploration`);
    verifier((await page.locator('#explo-panneau').innerText()).length > 5, `${taille} : liste des notes ou message de l'exploration vide`);
    await sansChevauchement(page, `${taille} exploration`);
    await page.keyboard.press('Escape');
    await pendant(page, 1000, `${taille} sortie d'exploration`);
    await page.waitForTimeout(300);
    verifier(await page.evaluate(() => document.body.dataset.mode) === 'accueil', `${taille} : retour à l'accueil`);

    verifier(!o.erreurs.length, `${taille} : erreurs dans la console : ${o.erreurs.join(' | ')}`);
    mesures.tailles.push(taille);
    await o.ctx.close();
  }

  // ---------- sphère : structure, données réelles seulement, régulateur, pause ----------
  {
    const o = await ouvrir(nav, srv.url, { mouvement: true });
    const { page } = o;
    await page.waitForFunction(() => window.__jarvis.sphere, null, { timeout: 20000 });
    const e0 = await page.evaluate(() => window.__jarvis.sphere.etat());
    verifier(e0.points >= 1000 && e0.neurones === 0 && e0.filaments === 0 && !e0.titres.length, 'sphère vide : structure seule, aucun neurone inventé ' + JSON.stringify(e0));
    await page.evaluate(() => {
      const e = window.__jarvis.etat, c = JSON.parse(JSON.stringify(e.cfg()));
      c.projets.push({ id: 'a', nom: 'A', icone: 'dossier', couleur: '#4cc9ff', ecriture: false, description: '', widgets_visibles: true, archive: false });
      c.projets.push({ id: 'b', nom: 'B', icone: 'dossier', couleur: '#ff8a3d', ecriture: false, description: '', widgets_visibles: true, archive: false });
      e.appliquer(c);
      e.donnees((d) => {
        d.notes.push({ id: 'n1', projet: 'a', titre: 'Un', contenu: 'alpha', date: '2026-01-01' }, { id: 'n2', projet: 'a', titre: 'Deux', contenu: 'beta', date: '2026-01-01' },
          { id: 'n3', projet: 'b', titre: 'Trois', contenu: 'alpha', date: '2026-01-01' });
        d.liens.push(['n1', 'n2', 1], ['n1', 'n3', 1]);
      });
    });
    await page.waitForTimeout(400);
    const e1 = await page.evaluate(() => window.__jarvis.sphere.etat());
    verifier(e1.neurones === 3 && e1.filaments === 1, `un neurone par note, un filament par lien du même projet (${e1.neurones}, ${e1.filaments})`);
    // exploration : liste accessible, fiche, liens, recherche
    await page.evaluate(() => { location.hash = '#/exploration'; }); await page.waitForTimeout(1300);
    verifier(await page.locator('#explo-panneau [data-note]').count() === 3, 'liste des notes dans le panneau');
    await page.locator('#explo-panneau [data-note="n1"]').click(); await page.waitForTimeout(200);
    verifier(await page.locator('#explo-panneau [data-fiche="n1"]').count() === 1, 'fiche du neurone');
    verifier(await page.locator('#explo-panneau [data-voisin]').count() === 1, 'un seul lien suivi (pas entre deux projets)');
    await page.locator('#explo-panneau [data-voisin="n2"]').click(); await page.waitForTimeout(200);
    verifier(await page.locator('#explo-panneau [data-fiche="n2"]').count() === 1, 'suivre un lien');
    await page.fill('#explo-mot', 'alpha'); await page.press('#explo-mot', 'Enter'); await page.waitForTimeout(300);
    verifier(await page.locator('#explo-panneau [data-note]').count() === 2, 'recherche : deux notes trouvées');
    const e2 = await page.evaluate(() => window.__jarvis.sphere.etat());
    verifier(e2.allumes.length === 2, 'recherche : seules les notes trouvées restent allumées');
    await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    // régulateur : images lentes → baisse ; pause quand l'onglet est caché
    const reg = await page.evaluate(() => { const s = window.__jarvis.sphere; const a = s.etat().niveau; s.simuler(60, 30); const b = s.simuler(30, 120); return [a, b, s.etat().points]; });
    verifier(reg[1] === 'leger' || reg[1] !== reg[0], 'régulateur : baisse de qualité si les images sont lentes ' + JSON.stringify(reg));
    verifier(reg[1] !== 'leger' || reg[2] === 5000, 'niveau léger : 5 000 points');
    const pause = await page.evaluate(async () => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((ok) => setTimeout(ok, 100));
      const p = window.__jarvis.sphere.etat().enPause;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
      return p;
    });
    verifier(pause === true, 'pause quand l’onglet est caché');
    verifier(!o.erreurs.length, 'sphère : erreurs dans la console : ' + o.erreurs.join(' | '));
    await o.ctx.close();
  }

  // ---------- page de détail d'un widget ----------
  {
    const o = await ouvrir(nav, srv.url);
    const { page } = o;
    await page.evaluate(() => {
      const e = window.__jarvis.etat, c = JSON.parse(JSON.stringify(e.cfg()));
      c.widgets.push({ id: 'poids-test', titre: 'Mesure', type: 'nombre', source: 'manuel', valeur: '', seuil: null, sens: 'au_dessus', rafraichir: 'ouverture', projet: null, taille: 'M' });
      e.appliquer(c);
      location.hash = '#/widget/poids-test';
    });
    await page.waitForTimeout(300);
    verifier(await page.locator('#couche [data-historique] .vide').count() === 1, 'historique vide expliqué');
    for (const v of ['12', '15']) { await page.fill('#valeur-poids-test', v); await page.press('#valeur-poids-test', 'Enter'); await page.waitForTimeout(150); }
    verifier(await page.locator('#couche [data-historique] svg').count() === 1, 'courbe dès deux valeurs');
    verifier(await page.locator('#couche [data-historique] li').count() === 2, 'deux lignes d’historique');
    verifier(await page.evaluate(() => window.__jarvis.etat.cfg().widgets.find((w) => w.id === 'poids-test').valeur) === '15', 'la carte montre la dernière valeur');
    await page.selectOption('#w-taille-poids-test', 'L'); await page.waitForTimeout(150);
    verifier(await page.evaluate(() => window.__jarvis.etat.cfg().widgets.find((w) => w.id === 'poids-test').taille) === 'L', 'taille du widget réglée depuis sa page');
    const [tele] = await Promise.all([page.waitForEvent('download'), page.locator('#couche').getByRole('button', { name: /Exporter ce widget/ }).click()]);
    verifier(/widget-poids-test\.json$/.test(tele.suggestedFilename()), 'export du widget');
    await page.locator('#couche [data-expliquer]').click();
    verifier(await page.locator('#couche [data-indisponible="widget.expliquer_indisponible"]').count() === 1, '« expliquer » : pas encore disponible, rien d’inventé');
    verifier(!o.erreurs.length, 'détail : erreurs dans la console : ' + o.erreurs.join(' | '));
    await o.ctx.close();
  }
  // ---------- hologrammes : scène importée (donnée de TEST écrite ici), validation, épingle, conversation ----------
  {
    const o = await ouvrir(nav, srv.url, { mouvement: true });
    const { page } = o;
    await page.waitForFunction(() => window.__jarvis.sphere, null, { timeout: 20000 });
    // aucune scène au départ : message, pas d'exemple
    await page.evaluate(() => { location.hash = '#/holo'; }); await page.waitForTimeout(1200);
    verifier(await page.locator('#couche .scene').count() === 0 && await page.locator('#couche .vide').count() === 1, 'hologramme : aucune scène d’exemple');
    // scène refusée : erreurs simples, rien d'affiché
    await page.fill('#scene-texte', JSON.stringify({ format: 'jarvis-scene', version: 1, titre: 'X', briques: [{ type: 'script', code: 'alert(1)' }] }));
    await page.locator('#couche .import-scene .principal').click(); await page.waitForTimeout(150);
    verifier(await page.locator('#couche .import-scene [role=alert] li').count() >= 1 && await page.locator('#couche .scene').count() === 0, 'scène refusée, erreur expliquée');
    const scene = { format: 'jarvis-scene', version: 1, titre: 'Scène de test', briques: [
      { type: 'courbe3d', titre: 'Courbe', valeurs: [1, 3, 2, 5] }, { type: 'barres3d', titre: 'Barres', barres: [{ nom: 'a', valeur: 2 }, { nom: 'b', valeur: 4 }] },
      { type: 'jauge', titre: 'Jauge', valeur: 3, max: 10 }, { type: 'anneaux', titre: 'Anneaux', anneaux: [{ nom: 'x', valeur: 1, max: 2 }] },
      { type: 'reseau', titre: 'Réseau', noeuds: [{ id: 'a', nom: 'A' }, { id: 'b', nom: 'B' }], liens: [['a', 'b']] },
      { type: 'tableau', titre: 'Tableau', colonnes: ['n', 'v'], lignes: [['<b>x</b>', 1]] }] };
    await page.fill('#scene-texte', JSON.stringify(scene));
    await page.locator('#couche .import-scene .principal').click();
    await pendant(page, 800, 'apparition d’un hologramme');
    verifier(await page.locator('#couche .scene figure.brique').count() === 6, 'six briques dessinées');
    verifier(await page.locator('#couche .scene canvas').count() === 5, 'cinq dessins en points et filaments');
    verifier(await page.locator('#couche .scene b').count() === 0, 'aucun HTML interprété dans une scène');
    verifier(await page.evaluate(() => document.body.dataset.mode) === 'bande', 'la sphère est en bande pendant l’hologramme');
    const allumes = await page.evaluate(() => { const c = document.querySelector('#couche .scene canvas'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < x.length; i += 4) if (x[i]) n++; return n; });
    verifier(allumes > 100, 'la courbe est dessinée (' + allumes + ' pixels)');
    await page.locator('#couche [data-epingler]').click(); await page.waitForTimeout(400);
    const w = await page.evaluate(() => window.__jarvis.etat.cfg().widgets.find((x) => x.type === 'hologramme'));
    verifier(w && JSON.parse(w.valeur).titre === 'Scène de test', 'épingler : la scène devient un widget de la configuration');
    verifier(await page.locator('#couche [data-epingler]').count() === 0 && await page.locator('#couche .scene').count() === 1, 'scène épinglée rouverte depuis son widget');
    await page.keyboard.press('Escape'); await page.waitForTimeout(1200);
    verifier(await page.locator(`#page .carte-zone[data-widget="${w.id}"]`).count() === 1, 'le widget épinglé est sur l’accueil');
    // conversation : seulement les vraies données
    await page.fill('#champ', 'montre ma dépense IA'); await page.press('#champ', 'Enter'); await page.waitForTimeout(600);
    verifier((await page.locator('#messages').innerText()).includes('aucune IA'), 'dépense IA : rien inventé');
    verifier(await page.locator('#couche').isHidden(), 'pas d’hologramme sans données');
    await page.fill('#champ', 'montre mes notes'); await page.press('#champ', 'Enter'); await page.waitForTimeout(600);
    verifier((await page.locator('#messages').innerText()).includes('Aucune note'), 'notes : aucune, rien inventé');
    await page.evaluate(() => window.__jarvis.etat.donnees((d) => { d.notes.push({ id: 'n1', projet: null, titre: 'Note un', contenu: '', date: '2026-01-01' }); }));
    await page.fill('#champ', 'montre mes notes'); await page.press('#champ', 'Enter'); await page.waitForTimeout(2000);
    verifier(await page.locator('#couche .scene [data-brique="reseau"]').count() === 1, 'notes réelles : réseau affiché en hologramme');
    verifier(!o.erreurs.length, 'hologrammes : erreurs dans la console : ' + o.erreurs.join(' | '));
    await o.ctx.close();
  }
  console.log(JSON.stringify({ ok: true, ...mesures }));
} catch (e) {
  console.log(JSON.stringify({ ok: false, erreur: String(e.message || e), ...mesures }));
  process.exitCode = 1;
} finally {
  await nav.close(); srv.fermer();
}
