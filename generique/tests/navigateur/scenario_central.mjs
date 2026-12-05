// Scénario central (G10) : depuis la version VIDE, uniquement par l'interface, on recrée un projet complet,
// puis export → remise à zéro → import → tout est identique. Compte les clics et les écrans.
// Lancer : node tests/navigateur/scenario_central.mjs [dossier-captures]
import fs from 'node:fs';
import path from 'node:path';
import { serveur, playwright, ouvrir, verifier, RACINE } from './commun.mjs';

const FR = JSON.parse(fs.readFileSync(path.join(RACINE, 'interface', 'i18n', 'fr.json'), 'utf8'));
const T = (k) => { if (!(k in FR)) throw new Error('clé absente : ' + k); return FR[k]; };
const DONNEES = path.join(RACINE, 'tests', 'fixtures');
const captures = process.argv[2] || null;

const srv = await serveur();
const { chromium } = playwright();
const nav = await chromium.launch();
const o = await ouvrir(nav, srv.url);
const { page, clic, saisir, compte } = o;
const etapes = [];
let ecrans = 0;
const marque = (nom) => { etapes.push({ nom, clics: compte.clics, saisies: compte.saisies, ecrans }); };

// Repères : boutons par leur texte exact (dans la couche ouverte, sinon sur la page).
const B = (cle, dans = '#couche') => page.locator(dans).getByRole('button', { name: T(cle), exact: true });
const clicB = async (cle, dans) => { compte.clics++; await B(cle, dans).first().click(); await page.waitForTimeout(80); };
const suivant = async () => { ecrans++; await clicB('pas.suivant'); };
const resume = async () => { ecrans++; await clicB('pas.aller_resume'); };
const enregistrer = async () => { await clicB('pas.enregistrer'); await page.waitForTimeout(150); };
const champ = (cle) => page.locator(`#couche [data-champ="${cle}"]`);
const projetId = async () => page.evaluate(() => window.__jarvis.etat.cfg().projets[0].id);
const cfgJson = () => page.evaluate(() => JSON.stringify(window.__jarvis.etat.cfg()));
const listeDe = (cle) => page.locator(`#couche [data-liste="${cle}"]`);
const creerDans = async (cle) => { compte.clics++; await listeDe(cle).getByRole('button', { name: T('app.creer'), exact: true }).click(); await page.waitForTimeout(80); };

try {
  // 0. Version vide : trois actions guidées, aucune carte.
  verifier(await page.locator('#actions .action').count() === 3, 'trois actions guidées au départ');
  verifier(await page.locator('#page .carte-zone:not([data-base])').count() === 0, 'aucun widget sur mesure au départ');
  verifier(await page.locator('#voie-g .carte-zone, #voie-d .carte-zone').count() === 6, 'six widgets globaux au premier écran');

  // 1. Projet « Étude ».
  await clic('#actions [data-action="projet"]');
  compte.clics++; await page.locator('#couche .action').first().click(); ecrans++;
  await saisir('#couche [data-champ="projet.nom"] input', 'Étude');
  await resume(); await enregistrer();
  verifier(/#\/projet\//.test(page.url()), 'la page du projet s\'ouvre');
  const pid = await projetId();
  marque('projet');

  // 2. Assistant « Réviseur » (dans le projet : il ne peut pas en sortir).
  await creerDans('projet.assistants'); ecrans++;
  await saisir('#couche [data-champ="assistant.nom"] input', 'Réviseur');
  await suivant();
  await saisir('#couche [data-champ="assistant.consigne"] textarea', 'Transforme chaque cours en séance de travail claire.');
  await resume(); await enregistrer();
  marque('assistant');

  // 3. Modèle de sortie « Séance » : quiz de 8, fiche d'une page, explication, exercices.
  await creerDans('projet.modeles'); ecrans++;
  await saisir('#couche [data-champ="modele_sortie.nom"] input', 'Séance');
  await suivant();
  const sec = (k) => page.locator(`#couche [data-champ="modele_sortie.sections"] [data-section="${k}"]`);
  compte.saisies++; await sec(0).locator('select').selectOption('quiz');
  await saisir(`#couche [data-champ="modele_sortie.sections"] [data-section="0"] input[type=number]`, '8');
  for (const [k, ty] of [[1, 'fiche'], [2, 'explication'], [3, 'exercices']]) {
    await clicB('modele.ajouter_partie');
    compte.saisies++; await sec(k).locator('select').selectOption(ty);
  }
  await resume(); await enregistrer();
  marque('modele');

  // 4. Traitement : dépôt → transcrire → classer → restructurer (assistant + modèle) → valider si ≥ 0,8 → ranger.
  await creerDans('projet.traitements'); ecrans++;
  await saisir('#couche [data-champ="traitement.nom"] input', 'Dépôt des cours');
  await suivant(); // déclencheur : dépôt (par défaut)
  await suivant();
  for (const e of ['classer', 'restructurer']) { compte.clics++; await champ('traitement.etapes').locator(`input[value="${e}"]`).check(); }
  await suivant(); // classement : mots-clés (par défaut)
  await suivant();
  compte.saisies++; await champ('traitement.assistant').locator('select').selectOption({ label: 'Réviseur' });
  compte.saisies++; await champ('traitement.modele').locator('select').selectOption({ label: 'Séance' });
  await resume(); await enregistrer();
  const tr = await page.evaluate(() => window.__jarvis.etat.cfg().traitements[0]);
  verifier(tr.seuil === 0.8 && tr.etapes.includes('restructurer') && tr.assistant && tr.modele, 'traitement complet : ' + JSON.stringify(tr));
  marque('traitement');

  // 5. Dépôt d'un cours (.txt, lu pour de vrai) et d'un PDF (accepté, rangé, pas lu ici), puis « Traiter maintenant ».
  compte.clics++; await page.locator(`#couche input[data-depot="${pid}"]`).setInputFiles([path.join(DONNEES, 'cours_fictif.txt'), path.join(DONNEES, 'document_fictif.pdf')]);
  await page.waitForTimeout(300);
  const range = page.locator(`#couche [data-fichiers="${pid}"] [data-fichier="document_fictif.pdf"]`);
  verifier(await range.count() === 1, 'le PDF est rangé dans le projet');
  verifier((await range.innerText()).includes(T('raison.lecture_indisponible')), 'le PDF est marqué « lecture pas encore disponible ici »');
  await clicB('depot.traiter');
  const res = await page.locator('#couche [data-resultat]').innerText();
  verifier(res.includes(T('depot.a_completer')), 'le résultat dit que la note est à compléter : ' + res);
  const d5 = await page.evaluate(() => window.__jarvis.etat.don());
  verifier(d5.a_valider.length === 1 && d5.notes.length === 0, 'une seule note, dans « À valider »');
  const item = d5.a_valider[0];
  verifier(item.note.couverture === 1 && item.note.douteux.length === 0, 'le texte est lu en entier, rien de deviné');
  const cours = fs.readFileSync(path.join(DONNEES, 'cours_fictif.txt'), 'utf8');
  for (const titre of [T('section.quiz'), T('section.fiche'), T('section.explication'), T('section.exercices')]) verifier(item.note.contenu.includes(titre), 'la note suit le modèle : ' + titre);
  verifier(item.note.contenu.includes(T('rendu.attendu.quiz').replace('{n}', '8')), 'quiz de 8 questions attendu, à compléter');
  verifier(item.note.contenu.includes(T('rendu.sans_ia')), 'la note dit clairement qu\'elle est à compléter, sans IA');
  verifier(item.note.contenu.includes(cours.split('\n')[0]), 'le texte source est sous le gabarit');
  verifier(!/^\d+\. /m.test(item.note.contenu) && !item.note.contenu.includes('____'), 'aucune question inventée');
  marque('traitement_maintenant');

  // 6. Calendrier fictif (ICS) puis règle de planification, séances de 60 min.
  await clicB('planning.importer_calendrier'); ecrans++;
  await saisir('#couche [data-champ="calendrier.nom"] input', 'Agenda fictif');
  await suivant();
  compte.clics++; await champ('calendrier.contenu').locator('input[type=file]').setInputFiles(path.join(DONNEES, 'agenda_fictif.ics'));
  await page.waitForTimeout(150);
  await resume(); await enregistrer();
  verifier(/#\/projet\//.test(page.url()), 'retour à la page du projet après le calendrier : ' + page.url());
  await clicB('planning.creer_regle'); ecrans++;
  await saisir('#couche [data-champ="regle.nom"] input', 'Séances');
  await resume(); await enregistrer();
  const seances = await page.evaluate((p) => (window.__jarvis.etat.don().plans[p] || {}).seances || [], pid);
  verifier(seances.length >= 3, 'séances planifiées : ' + seances.length);
  for (const s of seances) verifier((Date.parse(s.fin + 'Z') - Date.parse(s.debut + 'Z')) === 3600e3, 'séance de 60 min');
  verifier(await page.locator('#couche [data-seances] li').count() === seances.length, 'séances visibles sur la page du projet');
  marque('planning');

  // 7. Trois widgets sur mesure dans le projet.
  const widget = async (titre, type, source, valeur, fichier) => {
    await creerDans('projet.widgets');
    compte.clics++; await page.locator('#couche [data-action="sur-mesure"]').click(); ecrans++;
    await saisir('#couche [data-champ="widget.titre"] input', titre);
    await suivant();
    compte.clics++; await champ('widget.type').locator(`input[value="${type}"]`).check();
    await suivant();
    compte.clics++; await champ('widget.source').locator(`input[value="${source}"]`).check();
    await suivant();
    if (fichier) { compte.clics++; await champ('widget.valeur').locator('input[type=file]').setInputFiles(fichier); await page.waitForTimeout(150); }
    else await saisir('#couche [data-champ="widget.valeur"] textarea', valeur);
    await resume(); await enregistrer();
    // Retour sur la page centrale : on rouvre le projet depuis sa section.
    verifier(await page.locator('#couche').isHidden(), 'la page centrale réapparaît après le widget');
    compte.clics++; await page.locator(`#sections [data-projet="${pid}"] [data-ouvrir-projet]`).click(); await page.waitForTimeout(80);
  };
  await widget('Prochaine séance', 'texte', 'module', 'prochaine');
  await widget('Notes à valider', 'nombre', 'module', 'a_valider');
  await widget('Progression', 'courbe', 'fichier', '', path.join(DONNEES, 'progression.csv'));
  marque('widgets');

  // 8. Ils apparaissent dans la section du projet et ouvrent leur page.
  await clicB('app.retour');
  const cartes = page.locator(`#sections [data-section="${pid}"] .carte-zone`);
  verifier(await cartes.count() === 3, 'trois widgets dans la section du projet');
  const textes = await cartes.allInnerTexts();
  verifier(textes.some((x) => x.includes('Séances')), 'prochaine séance affichée : ' + textes.join(' | '));
  verifier(textes.some((x) => x.includes('Notes à valider') && /\b1\b/.test(x)), 'notes à valider = 1');
  if (captures) await page.screenshot({ path: path.join(captures, 'central-accueil.png'), fullPage: true });
  for (let i = 0; i < 3; i++) {
    await cartes.nth(i).locator('.carte').click(); await page.waitForTimeout(120);
    verifier(await page.locator('#couche [data-page="widget"]').count() === 1, 'page du widget ' + i);
    if (i === 2) verifier(await page.locator('#couche [data-page="widget"] svg').count() === 1, 'courbe dessinée');
    await page.locator('#retour').click(); await page.waitForTimeout(80);
  }
  marque('verification');

  // 9. Export → tout effacer → import → identique.
  const avant = await cfgJson();
  await clic('.carte-zone[data-base="reglages"] .carte');
  compte.clics++; await page.locator('#couche [data-section="echange"] > summary').click();
  const [tele] = await Promise.all([page.waitForEvent('download'), clicB('echange.exporter')]);
  const fichierExport = await tele.path();
  const exporte = JSON.parse(fs.readFileSync(fichierExport, 'utf8'));
  verifier(!JSON.stringify(exporte).includes('"cle":"') || !/"cle":"[^"]+"/.test(JSON.stringify(exporte)), 'aucun secret exporté');
  await clicB('echange.effacer'); await clicB('echange.effacer_oui');
  verifier((await page.evaluate(() => window.__jarvis.etat.cfg().projets.length)) === 0, 'tout est effacé');
  compte.clics++; await page.locator('#couche [data-section="echange"] > summary').click().catch(() => {});
  const ouvert = await page.locator('#couche [data-section="echange"]').getAttribute('open');
  if (ouvert === null) await page.locator('#couche [data-section="echange"] > summary').click();
  compte.clics++; await page.locator('#couche input[data-importer]').setInputFiles(fichierExport);
  await page.waitForTimeout(300);
  const apres = await cfgJson();
  verifier(apres === avant, 'configuration identique après export → import');
  marque('export_import');

  verifier(o.erreurs.length === 0, 'aucune erreur dans la console : ' + o.erreurs.join(' | '));
  console.log(JSON.stringify({ ok: true, clics: compte.clics, saisies: compte.saisies, ecrans, etapes }));
} catch (e) {
  if (captures) await page.screenshot({ path: path.join(captures, 'central-echec.png'), fullPage: true }).catch(() => {});
  console.log(JSON.stringify({ ok: false, erreur: String(e.message || e), url: page.url(), console: o.erreurs, etapes }));
  process.exitCode = 1;
} finally {
  await nav.close(); srv.fermer();
}
