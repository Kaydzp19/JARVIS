/* L'écran « Documents » dans un vrai navigateur, avec le faux moteur : la liste et ses états, une fiche, ses renvois, le contenu complet.
     node app/essais/documents.js          (CAPTURES=/un/dossier garde des captures) */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { demarrer, injecter, commandes } = require('./faux-moteur.js');
const dossier = process.env.CAPTURES; if (dossier) fs.mkdirSync(dossier, { recursive: true });
let bons = 0; const rates = [], ok = (x, quoi) => { if (x) bons++; else { rates.push(quoi); console.log('  RATÉ : ' + quoi); } };
const doc = (n, plus) => Object.assign({ empreinte: 'e' + n, nom: 'Essai ' + n + '.pdf', genre: 'pdf', etat: 'fini', note: 'Imports/Essai ' + n + '.md', projet: null, doutes: 0, ressemble: null, raison: '', manque: '', nuit: false, maintenant: false, fiche: true, secondes: 0, lien: '' }, plus);
const fiche = (id, plus) => Object.assign({ id, genre: 'fichier', titre: 'Essai', source: 'Essai.pdf', quand: new Date().toISOString(), resume: 'Un court résumé.', idees: [], chiffres: [], noms: [], dates: [], taches: [], liens: [], doutes: [], contenu: 'Texte.', note: '', original: '', par: 'sur ce PC', public: false }, plus);
const long = Array.from({ length: 14 }, (_, i) => '### Page ' + (i + 1) + '\n\nParagraphe de la page ' + (i + 1) + ', assez long pour remplir plusieurs lignes et obliger la page à défiler. '.repeat(6) + '\n\n<img src=x onerror="window.__pirate=1"> <b>texte brut</b>').join('\n\n');
const SCENE = { briques: 'toutes',
  documents: [doc(1, { doutes: 2, nom: 'Notice de montage de l’abri.pdf' }), doc(2, { etat: 'en attente', genre: 'vidéo', nom: 'Atelier du samedi.mp4', nuit: true, secondes: 4500, note: null, fiche: false }), doc(3, { etat: 'en attente', genre: 'vidéo', nom: 'Démontage.mov', raison: 'Il manque FFmpeg pour lire cette vidéo. Installe-le, je reprends tout seul.', manque: 'ffmpeg', note: null, fiche: false }),
    doc(4, { nom: 'Vieux compte rendu.docx', genre: 'texte', fiche: false }), doc(5, { etat: 'en attente', nom: 'Photo.heic', genre: 'photo', note: null, fiche: false }), doc(6, { etat: 'Ce PDF est protégé par un mot de passe.', nom: 'Fermé.pdf', note: null, fiche: false })],
  fiches: [fiche('e1', { titre: 'Notice de montage de l’abri', resume: 'La notice explique comment monter un abri de jardin en bois, dans l’ordre, avec les outils et le temps de chaque étape.', idees: [{ texte: 'Poser la base sur des plots, jamais à même la terre.', ou: 'p. 2' }, { texte: 'Visser les parois deux par deux.', ou: 'p. 9' }], chiffres: [{ texte: '4 h de montage à deux', ou: 'p. 1' }, { texte: '24 vis de 60 mm', ou: 'p. 9' }], noms: [{ texte: 'Atelier Dubois', ou: 'p. 1' }, { texte: 'Modèle Cèdre', ou: '' }], dates: [{ texte: 'Garantie jusqu’au 12 mars 2030', ou: 'p. 14' }], taches: [{ texte: 'Commander les plots', ou: 'p. 2' }], liens: [{ note: 'Idées/Potager.md', pourquoi: 'Parle aussi du terrain à préparer.' }], doutes: [{ texte: 'Longueur des vis : 60 ou 80 mm ?', ou: 'p. 9' }], contenu: long, note: 'Imports/Essai 1.md', original: 'C:\\x\\originaux\\e1.pdf' }),
    fiche('note-1', { genre: 'note', titre: 'Potager', source: 'Idées/Potager.md', note: 'Idées/Potager.md', resume: 'Planter les radis en mars, puis les tomates après les gelées.' }), fiche('yt-abc', { genre: 'video', titre: 'Affûter un ciseau', source: 'https://www.youtube.com/watch?v=abcDEF12_-3', public: true, resume: 'Trois angles, une pierre.', idees: [{ texte: 'Garder 25 degrés.', ou: '02:14' }], contenu: '[00:00] Bonjour.\n\n[02:14] On garde 25 degrés.', note: 'Imports/Affûter.md' })] };
const defauts = (p) => p.evaluate(() => {
  const r = []; if (document.documentElement.scrollWidth > innerWidth + 1) r.push('la page dépasse');
  document.querySelectorAll('#page *').forEach((e) => { const b = e.getBoundingClientRect(); if (!b.width || e.closest('.sr,canvas,svg')) return; if (Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 15.9) r.push('petit texte : ' + e.textContent.slice(0, 30)); if (b.right > innerWidth + 2) r.push('coupé : ' + e.textContent.slice(0, 30)); });
  return Array.from(new Set(r)).slice(0, 5);
});
(async () => {
  const nav = await chromium.launch(), serveur = await demarrer(), connues = commandes();
  for (const n of ['document_reessayer', 'document_maintenant', 'document_original', 'analyse_liste', 'analyse_fiche', 'analyse_faire', 'documents_video', 'connecteur_installer', 'ouvrir_site']) ok(connues.includes(n), 'commande connue du moteur : ' + n);
  for (const [w, hh] of [[900, 600], [1440, 900], [3840, 2160]]) {
    const p = await nav.newPage({ viewport: { width: w, height: hh } }), fautes = []; p.on('pageerror', (e) => fautes.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') fautes.push(m.text()); });
    await injecter(p, SCENE);
    const photo = (n) => dossier ? p.screenshot({ path: path.join(dossier, n + '-' + w + '.png') }) : null, voir = async (n) => { const d = await defauts(p); ok(!d.length, n + ' ' + w + ' : ' + d.join(' | ')); await photo(n); };
    const appels = (nom) => p.evaluate((n) => window.__ordres.filter((x) => x.commande === n).length, nom);
    await p.goto(serveur.adresse + '/'); await p.waitForFunction(() => window.JARVIS && JARVIS.briquesLues() && JARVIS.modelesLus()); await p.evaluate(() => JARVIS.naviguer('#a-memoire/documents')); await p.waitForSelector('[data-doc]'); await p.waitForTimeout(700);
    ok(await p.locator('[data-doc]').count() === 6, 'les six documents'); await voir('liste');
    ok(/lue quand le PC sera libre/.test(await p.locator('[data-doc=e2]').textContent()), 'longue vidéo : elle attend que le PC soit libre');
    ok(await p.locator('[data-doc=e3]').getByText('Installer FFmpeg').count() === 1, 'FFmpeg : son bouton'); ok(await p.locator('[data-doc=e6]').getByText('Réessayer').count() === 1, 'panne : Réessayer'); ok(await p.locator('[data-doc=e4]').getByText('Faire la fiche').count() === 1, 'document de la 0.2 : Faire la fiche');
    ok(await p.locator('[data-fiche]').count() === 2, 'les fiches sans fichier');
    await p.locator('[data-doc=e2]').getByText('Maintenant').click(); await p.waitForTimeout(150); ok(await appels('document_maintenant') === 1, 'Maintenant appelle le moteur');
    await p.locator('.lu-manuel:not(#mon-ecriture) summary').click(); await p.locator('.lu-manuel:not(#mon-ecriture)').scrollIntoViewIfNeeded(); await voir('manuel');
    await p.locator('[data-doc=e1]').getByText('Voir la fiche').click(); await p.waitForSelector('.lu-fiche'); await p.waitForTimeout(200); ok(await p.locator('#fiche-retour').evaluate((e) => { const b = e.getBoundingClientRect(); return document.elementFromPoint(b.x + 9, b.y + 9) === e; }), 'la fiche s’ouvre en haut ' + w); await voir('fiche');
    ok(await p.locator('.lu-partie').count() === 7, 'idées, à faire, chiffres, dates, noms, notes, doutes : ' + await p.locator('.lu-partie').count());
    await p.locator('.lu-partie .lu-ou', { hasText: 'p. 9' }).first().click(); await p.waitForSelector('.lu-section.visee'); await p.waitForTimeout(250);
    const place = await p.locator('.lu-section.visee').evaluate((e) => { const b = e.getBoundingClientRect(); return [e.dataset.ou, b.top < innerHeight && b.bottom > 0]; }); ok(place[0] === 'p. 9' && place[1], 'le renvoi mène à la page 9 : ' + place); await voir('contenu');
    ok(!(await p.evaluate(() => window.__pirate)) && await p.locator('.lu-contenu img').count() === 0, 'le contenu reste du texte');
    await p.getByText('Ouvrir l’original').click(); await p.waitForTimeout(100); ok(await appels('document_original') === 1, 'l’original s’ouvre par le moteur');
    await p.click('#fiche-retour'); await p.waitForSelector('[data-doc]'); await p.locator('[data-fiche=yt-abc]').getByText('Voir la fiche').click(); await p.waitForSelector('.lu-fiche');
    await p.getByText('Contenu complet', { exact: true }).first().click(); await p.locator('.lu-section .lu-ou', { hasText: '02:14' }).click(); await p.waitForTimeout(100); ok(await p.evaluate(() => JSON.stringify(window.__ordres).includes('t=134')), 'la minute s’ouvre sur YouTube');
    ok(!fautes.length, 'sans erreur ' + w + ' : ' + fautes.join(' | ')); await p.close();
  }
  await nav.close(); if (serveur.fermer) serveur.fermer();
  console.log(bons + ' bons, ' + rates.length + ' ratés'); process.exit(rates.length ? 1 : 0);
})();
