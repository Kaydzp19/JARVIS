// Test navigateur de la page RÉVISIONS (données FICTIVES) : node demo/projets/revisions/tests/revisions_playwright.mjs <port> [dossier de captures]
// Dernière ligne de sortie : {"etapes":[{nom, ok, detail}], "erreurs":[...]}
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const port = process.argv[2], captures = process.argv[3] || null, base = `http://127.0.0.1:${port}/projets/revisions/index.html`;
const etapes = [], erreurs = [];
const noter = (nom, ok, detail = '') => etapes.push({ nom, ok: !!ok, detail: String(detail).slice(0, 300) });
const capturer = async (p, nom) => { if (captures) await p.screenshot({ path: `${captures}/${nom}.jpg`, type: 'jpeg', quality: 70 }); };
const navigateur = await chromium.launch();

async function ouvrir(options) {
  const ctx = await navigateur.newContext(options), p = await ctx.newPage();
  p.on('pageerror', (e) => erreurs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await p.goto(base);
  await p.waitForFunction(() => window.__REV && window.__REV.pret, null, { timeout: 30000 });
  return [ctx, p];
}
// Une page = une rubrique (barre du haut) puis un sous-onglet ; le test passe par la même fonction que les boutons.
const onglet = async (p, id) => { await p.evaluate((x) => window.__REV.aller(x), id); await p.waitForTimeout(120); };
const monde = (p, f, arg) => p.evaluate(f, arg);

try {
  const [ctx, p] = await ouvrir({ viewport: { width: 1440, height: 900 } });
  noter('R1 page chargée en DÉMO', (await p.textContent('#mode')).includes('Démo'));
  await capturer(p, 'revisions-mac-aujourdhui');

  const avant = await monde(p, () => window.__REV.monde().plan.seances.length);
  await p.click('.seance button:has-text("Pas fait")');
  while (await p.locator('.diff button:has-text("Valider")').count()) await p.locator('.diff button:has-text("Valider")').first().click();
  noter('R2 « Pas fait » → rattrapage proposé, validé, planifié', await monde(p, () => window.__REV.monde().plan.seances.some((s) => s.type === 'rattrapage')), `${avant} séances avant`);
  // 1 h par jour en semaine : la séance du jour est « pas faite » ; on passe au jour suivant pour « Fait ».
  await p.selectOption('select[aria-label="jour"]', { index: 1 });
  await p.locator('.seance button:text-is("Fait")').first().click();
  await p.click('.seance button:has-text("difficile")');
  noter('R3 « Fait » + ressenti en un geste', await monde(p, () => window.__REV.monde().historique.some((h) => h.fait && h.ressenti === 'difficile')));

  await onglet(p, 'semaine');
  const s = await monde(p, () => window.__REV.monde().plan.seances.find((x) => x.statut === 'prevue' && !x.verrou && x.type !== 'rattrapage'));
  // la semaine est haute (1,4 px par minute, V6) : fenêtre assez grande pour voir la séance et sa cible ensemble
  await p.setViewportSize({ width: 1440, height: 1700 });
  await p.locator(`.bloc.seance[data-id="${s.id}"]`).dragTo(p.locator('.colonne[data-jour="2026-12-06"]'), { targetPosition: { x: 40, y: (10 * 60 - 480) * 1.4 } });
  await p.waitForTimeout(150);
  await p.setViewportSize({ width: 1440, height: 900 });
  const s2 = await monde(p, (id) => window.__REV.monde().plan.seances.find((x) => x.id === id), s.id);
  noter('R4 glisser-déposer → séance verrouillée, planning adapté', s2 && s2.verrou && s2.debut === '2026-12-06T10:00', `${s.debut} → ${s2 && s2.debut} · ${await p.textContent('.message')}`);
  await capturer(p, 'revisions-mac-semaine');
  const charge = await monde(p, () => { const m = window.__REV.monde(), j = m.plan.seances[0].debut.slice(0, 10); return { j, id: m.plan.seances.find((x) => x.debut.slice(0, 10) !== j && x.statut === 'prevue').id }; });
  await p.selectOption('select[aria-label="séance à déplacer"]', charge.id);
  await p.fill('input[aria-label="nouvelle date"]', charge.j + 'T20:30');
  await p.click('button:has-text("Déplacer")');
  noter('R5 garde de charge : déplacement refusé et expliqué', (await p.textContent('.message.ko')).includes('garde de charge'));

  await onglet(p, 'pronote');
  await p.click('button:has-text("nouveau contrôle de NSI")');
  const msg6 = await p.textContent('.message');
  await onglet(p, 'aujourdhui');
  while (await p.locator('.diff button:has-text("Valider")').count()) await p.locator('.diff button:has-text("Valider")').first().click();
  noter('R6 nouveau contrôle Pronote → planning adapté (après ta validation)', await monde(p, () => window.__REV.monde().plan.seances.some((x) => x.matiere === 'NSI' && x.controle)), msg6);
  await onglet(p, 'pronote');
  await p.click('button:has-text("Pronote injoignable")');
  noter('R7 Pronote injoignable → mode dégradé daté', await p.isVisible('#degrade') && (await p.textContent('#degrade')).includes('données du'));
  await capturer(p, 'revisions-mac-pronote');

  await onglet(p, 'agenda');
  noter('R8 aucune donnée sensible dans les événements', (await p.textContent('#page')).includes('Aucune note, moyenne'));
  await p.click('button:has-text("Je déplace une séance")');
  noter('R9 déplacée dans Apple → verrouillée', await monde(p, () => window.__REV.monde().plan.seances.some((x) => x.verrou && x.debut === '2026-12-05T10:00')));
  await capturer(p, 'revisions-mac-agenda');

  await onglet(p, 'coffre');
  const tx = await p.textContent('#page');
  noter('R10 coffre : marqueur iCloud et conflit signalés', tx.includes('pas encore téléchargé (iCloud)') && tx.includes('copie en conflit'));

  await onglet(p, 'gabarits');
  await p.selectOption('#page select', 'quiz_7');
  await p.click('button:has-text("avec ce défaut")');
  noter('R11 gabarit : défaut repéré, seule la section régénérée', (await p.textContent('#page .message')).includes('quiz'));

  await onglet(p, 'atelier');
  await p.click('button:has-text("Demander")');
  const rep = await p.textContent('#page .reponse');
  await p.fill('input[aria-label="question"]', 'Quelle est la masse de la Terre ?'); await p.click('button:has-text("Demander")');
  const refus = await p.textContent('#page');
  noter('R12 Atelier : réponse citée, refus hors cours', rep.includes('page 1') && refus.includes('pas dans tes sources'));
  await capturer(p, 'revisions-mac-atelier');

  await onglet(p, 'labo');
  const nCartes = await p.locator('#page .carte').count();
  await p.click('[data-carte="dld"] input[data-cle="derniere_ligne_droite"]');
  noter('R13 Laboratoire : un interrupteur, un graphique avant/après', nCartes >= 10 && (await p.textContent('[data-carte="dld"] .verdict')).includes('après 0'), `${nCartes} cartes`);
  await capturer(p, 'revisions-mac-laboratoire');

  await onglet(p, 'scenarios'); await p.click('button:has-text("Tout jouer")'); await p.waitForSelector('#page .message', { timeout: 10000 });
  const sc = await p.textContent('#page .message');
  noter('R14 scénarios : 40 / 40 (28 + 12 V5)', /40 \/ 40/.test(sc), sc);
  await capturer(p, 'revisions-mac-scenarios');

  await onglet(p, 'aujourdhui');
  const jourPrevu = await monde(p, () => window.__REV.monde().plan.seances.find((x) => x.statut === 'prevue' && x.debut >= window.__REV.monde().maintenant).debut.slice(0, 10));
  await p.selectOption('select[aria-label="jour"]', jourPrevu);
  await p.locator('.seance').filter({ has: p.locator('button:has-text("Pas fait")') }).first().locator('button:has-text("Préparer la note")').click();
  await p.click('#panneau button:has-text("Écrire")');
  const lien = await monde(p, () => { const m = window.__REV.monde(), id = Object.keys(m.notes)[0]; return (m.evenements.find((e) => e.uid === 'jarvis-' + id) || {}).url || ''; });
  noter('R15 note écrite → lien de l’événement vers la note', lien.includes('file=') && decodeURIComponent(lien).includes('│'), decodeURIComponent(lien).slice(-50));
  await onglet(p, 'mesures'); await capturer(p, 'revisions-mac-mesures');
  // ---- rubriques et agent Réviseur (page Traitement)
  await p.click('#rubriques button[data-rubrique="traitement"]'); await p.waitForTimeout(400);
  noter('R17 cinq rubriques, Traitement ouvert', (await p.locator('#rubriques button').count()) === 5 && (await p.textContent('#page')).includes('Déposer un cours'));
  const nDeposer = await p.locator('#page button:has-text("Déposer ")').count();
  for (let k = 0; k < nDeposer; k++) { await p.locator('#page button:has-text("Déposer ")').nth(k).click(); await p.waitForTimeout(50); }
  await p.click('button:has-text("Traiter maintenant")'); await p.waitForTimeout(200);
  const apres1 = await p.textContent('#page');
  await p.click('button:has-text("Simuler la nuit")'); await p.waitForTimeout(300);
  const tx2 = await p.textContent('#page');
  noter('R18 un document à la fois sur demande, le reste la nuit, une note par chapitre', (apres1.match(/en attente \(la nuit\)/g) || []).length === 3
    && !/en attente \(la nuit\)/.test(tx2) && tx2.includes('une seule note'), apres1.slice(0, 200));
  const nAvant = (await p.textContent("#page")).match(/Relecture · (\d+)/)[1];
  await p.locator('#page .carte:has-text("Relecture") p button').first().click(); await p.waitForTimeout(200);
  const nApres = (await p.textContent("#page")).match(/Relecture · (\d+)/)[1];
  noter('R19 relecture : un passage « à vérifier » tranché', Number(nApres) === Number(nAvant) - 1, `${nAvant} → ${nApres}`);
  await capturer(p, 'revisions-mac-traitement');
  // ---- Planification : blocs existants, une ligne + Annuler ; contrôles probables ; progression en 3 vues
  await onglet(p, 'creneaux'); await p.waitForSelector('text=remplit tes blocs', { timeout: 10000 });
  await p.click('button:has-text("Le contrôle de maths est avancé")'); await p.waitForTimeout(200);
  const ligneChg = await p.locator('#page .message').first().textContent();
  const okAnnuler = await p.locator('#page button:has-text("Annuler")').count();
  await p.click('#page button:has-text("Annuler")'); await p.waitForTimeout(150);
  noter('R20 blocs existants : changement en une ligne, puis Annuler', okAnnuler === 1 && !ligneChg.includes('\n') && (await p.textContent('#page')).includes('Changement annulé'), ligneChg);
  await capturer(p, 'revisions-mac-blocs');
  await onglet(p, 'predictions'); await p.waitForSelector('.frise', { timeout: 10000 });
  const nFrises = await p.locator('.frise').count(), nPrep = await p.locator('#page .carte:has-text("Séances préparées") button').count();
  await p.locator('#page .carte:has-text("Séances préparées") button').first().click(); await p.waitForTimeout(150);
  noter('R21 contrôles probables : 4 frises, séances préparées annulables', nFrises === 4 && nPrep > 0
    && (await p.locator('#page .carte:has-text("Séances préparées") button').count()) === nPrep - 1, `${nFrises} frises, ${nPrep} séances`);
  await capturer(p, 'revisions-mac-predictions');
  await p.click('#rubriques button[data-rubrique="progression"]'); await p.waitForSelector('text=Prêt pour le prochain contrôle', { timeout: 10000 });
  const txProg = await p.textContent('#page');
  noter('R22 progression : maîtrise, courbes, prêt à X %', txProg.includes('Maîtrise par matière') && (await p.locator('.courbe svg').count()) > 3 && /prêt à|\d+ %/.test(txProg));
  await capturer(p, 'revisions-mac-progression');
  await ctx.close();

  const [ctx2, q] = await ouvrir({ ...devices['iPhone 13'] });
  const debord = await q.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await capturer(q, 'revisions-iphone-aujourdhui');
  await onglet(q, 'semaine'); await capturer(q, 'revisions-iphone-semaine');
  noter('R16 iPhone : pas de débordement horizontal de la page', debord <= 1, `${debord} px`);
  await ctx2.close();
} catch (e) {
  noter('exception', false, e.stack || e.message);
} finally {
  await navigateur.close();
  console.log(JSON.stringify({ etapes, erreurs }));
}
