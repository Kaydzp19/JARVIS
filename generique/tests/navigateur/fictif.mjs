// Première ouverture : les DONNÉES FICTIVES (interface/donnees/fictif.json), dans un vrai navigateur.
// - tout est là d'emblée : 4 projets, notes reliées (rêve réel), objectifs, valeurs, planning, scène épinglée ;
// - signalées en haut (« Données fictives ») ; aucun rappel d'export ; RIEN d'écrit dans le navigateur avant une action ;
// - aucune requête vers un autre domaine, aucune erreur ; la sphère montre un neurone par note et ses filaments ;
// - les pages s'ouvrent (widget, projet, hologramme épinglé) ;
// - « Tout effacer » : départ vide, étiquette cachée, et les données fictives NE reviennent PAS au rechargement.
import fs from 'node:fs';
import path from 'node:path';
import { serveur, playwright, ouvrir, verifier, RACINE } from './commun.mjs';

const FR = JSON.parse(fs.readFileSync(path.join(RACINE, 'interface', 'i18n', 'fr.json'), 'utf8'));
const F = JSON.parse(fs.readFileSync(path.join(RACINE, 'interface', 'donnees', 'fictif.json'), 'utf8'));
const T = (k) => { if (!(k in FR)) throw new Error('clé absente : ' + k); return FR[k]; };
const srv = await serveur();
const { chromium } = playwright();
const nav = await chromium.launch();
const mesures = {};
let o;
try {
  o = await ouvrir(nav, srv.url, { fictif: true });
  const { page } = o;
  const origine = new URL(srv.url).origin, ailleurs = [];
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(origine) && !/^(data|blob):/.test(u)) ailleurs.push(u); });
  await page.reload(); await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret);
  await page.waitForFunction(() => !!window.__jarvis.sphere, null, { timeout: 20000 });
  await page.waitForTimeout(800);

  // 1. Tout est là, valide, aux dates d'aujourd'hui.
  const e = await page.evaluate(() => { const x = window.__jarvis.etat; return { cfg: x.cfg(), don: x.don() }; });
  verifier(e.cfg.projets.length === F.projets.length, 'projets fictifs');
  verifier(e.don.notes.length === F.notes.length && e.don.liens.length >= 10, `notes et liens (${e.don.notes.length}, ${e.don.liens.length})`);
  verifier(e.cfg.objectifs.length === F.objectifs.length && e.don.a_valider.length === F.a_valider.length, 'objectifs et propositions');
  verifier(Object.values(e.don.plans).flatMap((p) => p.seances).length > 0, 'planning calculé');
  const jour = new Date().toISOString().slice(0, 10);
  verifier(e.don.nuit && e.don.nuit.date.slice(0, 10) === jour, 'la dernière nuit est celle d\'aujourd\'hui');
  verifier(e.don.liens.every(([a, b]) => { const p = (id) => e.don.notes.find((n) => n.id === id).projet; return p(a) === p(b); }), 'liens dans un même projet seulement');

  // 2. Signalées, sans rappel d'export, et rien d'écrit avant une action.
  verifier(await page.locator('#fictif').isVisible() && (await page.locator('#fictif').innerText()).trim() === T('fictif.etiquette'), 'étiquette « Données fictives »');
  verifier(await page.locator('#rappel').isHidden(), 'aucun rappel d\'export pour des données fictives');
  verifier(await page.evaluate(() => localStorage.length) === 0, 'rien d\'écrit dans le navigateur');
  verifier(ailleurs.length === 0, 'requêtes vers un autre domaine : ' + ailleurs.join(' '));

  // 3. Accueil plein : 6 widgets globaux, une section par projet ; la sphère montre les notes.
  verifier(await page.locator('#voie-g .carte, #voie-d .carte').count() === 6, 'six widgets globaux');
  verifier(await page.locator('#sections [data-projet]').count() === F.projets.length, 'une section par projet');
  const sp = await page.evaluate(() => window.__jarvis.sphere.etat());
  verifier(sp.neurones === F.notes.length && sp.filaments === e.don.liens.length, `sphère : ${sp.neurones} neurones, ${sp.filaments} filaments`);
  mesures.cartes = await page.locator('#page .carte').count();

  // 4. Les pages s'ouvrent : un widget de projet (courbe et historique), le projet, l'hologramme épinglé.
  await page.locator('#page .carte-zone:not([data-base])').first().click(); await page.waitForTimeout(500);
  verifier(await page.locator('#couche').isVisible() && await page.locator('#couche li').count() >= 5, 'page d\'un widget avec son historique');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  const pid = e.cfg.projets[0].id, holo = e.cfg.widgets.find((w) => w.type === 'hologramme').id;
  await page.evaluate((p) => { location.hash = '#/projet/' + p; }, pid); await page.waitForTimeout(400);
  verifier((await page.locator('#couche-titre').innerText()).includes(F.projets[0].nom), 'page du projet');
  await page.evaluate((h) => { location.hash = '#/holo?widget=' + h; }, holo); await page.waitForTimeout(600);
  verifier(await page.locator('#couche .holo-toile, #couche canvas').count() >= 1, 'hologramme épinglé dessiné');
  verifier(await page.evaluate(() => localStorage.length) === 0, 'regarder n\'écrit rien');

  // 5. « Tout effacer » : départ vide, pour de bon.
  await page.evaluate(() => { location.hash = '#/reglages?ouvrir=echange'; }); await page.waitForTimeout(300);
  verifier((await page.locator('#couche').innerText()).includes(T('fictif.aide')), 'la page dit que les données sont fictives');
  await page.locator('#couche').getByRole('button', { name: T('echange.effacer'), exact: true }).click();
  await page.locator('#couche').getByRole('button', { name: T('echange.effacer_oui'), exact: true }).click();
  await page.waitForTimeout(400);
  const vide = async () => page.evaluate(() => { const x = window.__jarvis.etat; return x.cfg().projets.length + x.don().notes.length + x.cfg().widgets.filter((w) => !w.base).length; });
  verifier(await vide() === 0 && await page.locator('#fictif').isHidden(), 'effacé : départ vide, étiquette cachée');
  await page.reload(); await page.waitForFunction(() => window.__jarvis && window.__jarvis.pret);
  verifier(await vide() === 0 && await page.locator('#fictif').isHidden(), 'les données fictives ne reviennent pas au rechargement');
  verifier(await page.locator('#actions .action').count() === 3, 'les trois actions guidées du départ vide');

  verifier(o.erreurs.length === 0, 'aucune erreur dans la console : ' + o.erreurs.join(' | '));
  console.log(JSON.stringify({ ok: true, ...mesures }));
} catch (err) {
  console.log(JSON.stringify({ ok: false, erreur: String(err.message || err), console: o ? o.erreurs : [] }));
  process.exitCode = 1;
} finally {
  await nav.close(); srv.fermer();
}
