// Tests de simplicité (G10), dans un vrai navigateur, à partir de la version vide :
// premier widget sur mesure en 6 clics au plus ; chaque écran des assistants pas à pas ≤ 60 mots et ≤ 7 étapes avec résumé ;
// Annuler / Rétablir ; Réinitialiser un réglage ; une configuration invalide donne un message simple avec une solution.
import fs from 'node:fs';
import path from 'node:path';
import { serveur, playwright, ouvrir, verifier, RACINE } from './commun.mjs';

const FR = JSON.parse(fs.readFileSync(path.join(RACINE, 'interface', 'i18n', 'fr.json'), 'utf8'));
const EDITEURS = JSON.parse(fs.readFileSync(path.join(RACINE, 'interface', 'donnees', 'editeurs.json'), 'utf8')).editeurs;
const T = (k) => FR[k];
const srv = await serveur();
const { chromium } = playwright();
const nav = await chromium.launch();
const mesures = { premier_widget_clics: null, ecrans: [], max_mots: 0, max_etapes: 0 };
let o;
const mots = (s) => (s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;

try {
  o = await ouvrir(nav, srv.url);
  const { page } = o;
  const B = (cle) => page.locator('#couche').getByRole('button', { name: T(cle), exact: true }).first();

  // 1. Premier widget sur mesure depuis l'accueil vide.
  await o.clic('#actions [data-action="widgets"]');
  await o.clic('#couche [data-action="sur-mesure"]');
  await o.saisir('#couche [data-champ="widget.titre"] input', 'Pages lues');
  o.compte.clics++; await B('pas.aller_resume').click();
  o.compte.clics++; await B('pas.enregistrer').click(); await page.waitForTimeout(150);
  mesures.premier_widget_clics = o.compte.clics;
  verifier(o.compte.clics <= 6, `premier widget en ${o.compte.clics} clics (6 au plus)`);
  verifier(await page.locator('#page .carte-zone:not([data-base])').count() === 1, 'le widget est sur la page');

  // 2. Annuler / Rétablir (depuis une page ouverte).
  await page.evaluate(() => { location.hash = '#/reglages'; }); await page.waitForTimeout(150);
  await page.locator('#annuler').click(); await page.waitForTimeout(100);
  verifier((await page.evaluate(() => window.__jarvis.etat.cfg().widgets.filter((w) => !w.base).length)) === 0, 'Annuler retire le widget');
  await page.locator('#retablir').click(); await page.waitForTimeout(100);
  verifier((await page.evaluate(() => window.__jarvis.etat.cfg().widgets.filter((w) => !w.base).length)) === 1, 'Rétablir le remet');

  // 3. Réinitialiser un réglage (taille du texte).
  await page.locator('#couche [data-section="apparence"] > summary').click();
  const taille = page.locator('#couche [data-champ="apparence.taille_texte"]');
  await taille.locator('input').fill('20'); await taille.locator('input').dispatchEvent('input'); await page.waitForTimeout(100);
  verifier((await page.evaluate(() => window.__jarvis.etat.cfg().reglages.apparence.taille_texte)) === 20, 'réglage changé');
  await page.locator('#couche [data-section="apparence"] [data-reinit="apparence.taille_texte"]').click(); await page.waitForTimeout(100);
  const defaut = await page.evaluate(() => window.__jarvis.D.schemas.reglages.apparence.taille_texte.defaut);
  verifier((await page.evaluate(() => window.__jarvis.etat.cfg().reglages.apparence.taille_texte)) === defaut, 'Réinitialiser remet la valeur par défaut');

  // 4. Configuration invalide (fichier avancé) → message simple + solution, rien n'est cassé.
  await page.evaluate(() => { location.hash = '#/reglages?ouvrir=expert'; }); await page.waitForTimeout(150);
  const zone = page.locator('#couche [data-section="expert"] textarea');
  await zone.fill(JSON.stringify({ format: 'jarvis-generique', version: 1, reglages: { apparence: { taille_texte: 99 } } }));
  await page.locator('#couche [data-section="expert"]').getByRole('button', { name: T('expert.appliquer'), exact: true }).click();
  const msg = await page.locator('#couche [data-section="expert"] .message-erreur').innerText();
  verifier(msg.length > 10 && !/undefined|null|\{|\}|Error/.test(msg), 'message simple : ' + msg);
  verifier((await page.evaluate(() => window.__jarvis.etat.cfg().widgets.filter((w) => !w.base).length)) === 1, 'la configuration valide est gardée');

  // 5. Chaque écran de chaque assistant pas à pas : ≤ 60 mots (hors aperçu et contenus), ≤ 7 étapes, un résumé.
  await page.evaluate(() => {
    const e = window.__jarvis.etat, c = JSON.parse(JSON.stringify(e.cfg()));
    c.projets.push({ id: 'p', nom: 'Projet', icone: 'dossier', couleur: '#4cc9ff', ecriture: false, description: '', widgets_visibles: true, archive: false });
    c.calendriers.push({ id: 'k', nom: 'Agenda', contenu: '', cible: true });
    e.appliquer(c, { cle: 'histo.modif', vars: {} });
  });
  for (const type of Object.keys(EDITEURS)) {
    await page.evaluate((ty) => { location.hash = `#/editeur/${ty}?projet=p`; }, type); await page.waitForTimeout(120);
    let n = 0, vuResume = false;
    for (;;) {
      n++;
      const gauche = page.locator('#couche .pas > div').first();
      const texte = await gauche.evaluate((g) => {
        const c = g.cloneNode(true); c.querySelectorAll('[data-contenu], .barre-pas').forEach((x) => x.remove());
        document.body.appendChild(c); c.style.position = 'absolute'; c.style.left = '-9999px';
        const s = c.innerText; c.remove(); return s;
      });
      const titre = await page.locator('#couche-titre').innerText();
      const m = mots(texte) + mots(titre);
      mesures.ecrans.push({ type, ecran: n, mots: m }); mesures.max_mots = Math.max(mesures.max_mots, m);
      verifier(m <= 60, `${type}, écran ${n} : ${m} mots (60 au plus)\n${texte}`);
      if (await B('pas.enregistrer').count()) { vuResume = (await page.locator('#couche .question').innerText()) === T('pas.resume'); break; }
      for (const i of await page.locator('#couche .pas input[type=text]:visible').all()) if (!(await i.inputValue())) await i.fill('Test');
      await B('pas.suivant').click(); await page.waitForTimeout(60);
      verifier(n < 10, 'boucle infinie');
    }
    mesures.max_etapes = Math.max(mesures.max_etapes, n);
    verifier(n <= 7, `${type} : ${n} étapes (7 au plus)`);
    verifier(vuResume, `${type} : un résumé à la fin`);
  }
  verifier(o.erreurs.length === 0, 'aucune erreur dans la console : ' + o.erreurs.join(' | '));
  console.log(JSON.stringify({ ok: true, ...mesures, ecrans: mesures.ecrans.length }));
} catch (e) {
  console.log(JSON.stringify({ ok: false, erreur: String(e.message || e), console: o ? o.erreurs : [], mesures: { ...mesures, ecrans: mesures.ecrans.slice(-3) } }));
  process.exitCode = 1;
} finally {
  await nav.close(); srv.fermer();
}
