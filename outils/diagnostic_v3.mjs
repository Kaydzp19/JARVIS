// Diagnostic visuel : node outils/diagnostic_v3.mjs <port> <dossier captures> <avant|apres>
// Capture chaque page à 1440 px et 390 px et mesure la lisibilité. Sortie : JSON (une ligne par page et largeur).
import { createRequire } from 'node:module';
import { mesurer } from '../demo/tests/lisibilite.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [, , port, dossier, quand = 'avant'] = process.argv;
const JARGON = ['synapse', 'thalamus', 'quarantaine', 'neurone', 'hippocampe', 'amygdale', 'cortex', 'néocortex', 'préfrontal', 'ganglions',
  'cervelet', 'corps calleux', 'garde d', 'orchestrateur', 'MCP', 'jeton', 'routeur', 'contrat', 'empreinte', 'digestion', 'atomis', 'consolid',
  'CalDAV', 'front matter', 'segment', 'vecteur', 'embedding', 'heuristique', 'niveau 1', 'autonomie'];
const PAGES = (process.env.PAGES || 'index.html,journee.html,revisions.html,laboratoire.html,catalogue.html').split(',');
const b = await chromium.launch();
const res = [];
for (const [nom, vp] of [['ordinateur', { width: 1440, height: 900 }], ['iphone', { width: 390, height: 844 }]]) {
  for (const page of PAGES) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1 }), p = await ctx.newPage();
    try {
      await p.goto(`http://127.0.0.1:${port}/${page}`, { waitUntil: 'load' });
      await p.waitForTimeout(2500);
      if (dossier) await p.screenshot({ path: `${dossier}/${quand}-${page.replace('.html', '')}-${nom}.jpg`, type: 'jpeg', quality: 70 });
      const m = await mesurer(p, { jargon: JARGON });
      res.push({ page, ecran: nom, debordement: m.debordement, petits: m.petits.length, contrastes: m.contrastes.length, cibles: m.cibles.length,
        textes: m.nbTextes, jargon: m.jargon, exemples: { petits: m.petits.slice(0, 3), contrastes: m.contrastes.slice(0, 3), cibles: m.cibles.slice(0, 3) } });
    } catch (e) { res.push({ page, ecran: nom, erreur: e.message }); }
    await ctx.close();
  }
}
await b.close();
for (const r of res) console.log(JSON.stringify(r));
