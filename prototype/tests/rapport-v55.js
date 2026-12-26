/* =====================================================================
   Rapport PDF de la V5.5 : node prototype/tests/rapport-v55.js "<résultat des tests>"
   Se sert des captures de « node prototype/tests/v55.js captures », en prend trois de plus,
   puis écrit prototype/docs/RAPPORT_V5.5.pdf. Données inventées.
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), demarrer = require('./serveur.js');
const RACINE = path.join(__dirname, '..'), CAP = path.join(__dirname, 'captures', 'v55'), PORT = 8133, SORTIE = path.join(RACINE, 'docs', 'RAPPORT_V5.5.pdf');
const TESTS = process.argv[2] || '', LIEN = 'https://jarvisprototype-git-prototype-hud-v5-5-kayd2.vercel.app';
(async () => {
  const srv = await demarrer(PORT), b = await chromium.launch(), q = await (await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1.5 })).newPage();
  await q.clock.install({ time: new Date('2026-12-25T10:12:00') }); await q.goto('http://127.0.0.1:' + PORT + '/'); await q.clock.runFor(1200);
  const photo = async nom => { await q.clock.runFor(1200); await q.screenshot({ path: path.join(CAP, 'r-' + nom + '.jpg'), type: 'jpeg', quality: 82 }); };
  await q.keyboard.press('/'); await q.clock.runFor(500); await q.evaluate(() => JARVIS.dialogue.nouvelle()); await q.click('#sel-modele'); await photo('modeles'); await q.keyboard.press('Escape');
  await q.evaluate(() => { JARVIS.ia.changerModele('claude:sonnet'); JARVIS.envoyer('comment mieux dormir ?'); }); await photo('refus'); await q.click('#btn-historique'); await photo('historique');
  const img = n => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(CAP, n + '.jpg')).toString('base64');
  const police = f => 'data:font/woff2;base64,' + fs.readFileSync(path.join(RACINE, 'fonts', f)).toString('base64');
  const polices = fs.readdirSync(path.join(RACINE, 'fonts')).filter(f => /rajdhani.*\.woff2$/i.test(f)).map(f => '@font-face{font-family:Raj;font-weight:' + (/(\d{3})/.exec(f) || [0, /bold/i.test(f) ? 600 : 500])[1] + ';src:url(' + police(f) + ')}').join('');
  const fig = (n, leg) => '<figure><img src="' + img(n) + '"><figcaption>' + leg + '</figcaption></figure>';
  const page = (titre, dit, corps) => '<section><h2>' + titre + '</h2><p class="dit">' + dit + '</p>' + corps + '</section>';
  const table = l => '<table>' + l.map(x => '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td></tr>').join('') + '</table>';
  const html = '<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>JARVIS V5.5, rapport</title><style>' + polices + `
    @page { size: 297mm 210mm; margin: 0 } * { box-sizing: border-box } body { margin: 0; background: #010409; color: #EAF5FF; font: 500 13pt/1.38 Raj, sans-serif; -webkit-print-color-adjust: exact }
    section { width: 297mm; height: 209.8mm; padding: 11mm 14mm; page-break-after: always; overflow: hidden; background: #010409 } section:last-child { page-break-after: auto }
    h1 { font-size: 30pt; margin: 0; font-weight: 600 } h2 { font-size: 21pt; margin: 0; font-weight: 600 } .dit { color: #A9C4DC; margin: 1mm 0 5mm; max-width: 240mm } a { color: #4CC9FF; text-decoration: none }
    figure { margin: 0 } img { width: 100%; display: block; border-radius: 2.5mm; border: .3mm solid #17384F } figcaption { margin-top: 1mm; color: #A9C4DC }
    .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 7mm } .quatre { width: 244mm; margin: 0 auto } .tailles { display: grid; grid-template-columns: 58mm 1fr 1fr; gap: 5mm; align-items: start }
    table { border-collapse: collapse; width: 100% } td { padding: 1.6mm 4mm 1.6mm 0; border-bottom: .2mm solid #17384F; vertical-align: top } td:first-child { color: #4CC9FF; width: 58mm; font-weight: 600 }</style>` +
    '<section><h1>JARVIS V5.5</h1><p class="dit">Démo web. Données inventées, aucune IA, aucun appel réseau. <a href="' + LIEN + '">' + LIEN.replace('https://', '') + '</a></p><div class="quatre deux">' + fig('1366x768-1-accueil', 'L’accueil : plus de barre, une seule page qui défile') + fig('1366x768-3-conversation', '« / » : la conversation, sphère toujours visible') + fig('r-modeles', 'Le choix du modèle : Auto, cloud, local') + fig('r-refus', 'Sujet de santé et modèle cloud : refus, le local est proposé') + '</div></section>' +
    page('Ce qui est fait', TESTS, table([
      ['Fluidité', 'Plus aucune limite d’images par seconde. Même vitesse à 60, 144 et 240 Hz. La qualité baisse seule sur un PC lent, puis remonte. Rien n’est dessiné hors écran ou onglet caché. « fps » affiche les chiffres.'],
      ['Écrans', 'De 900 × 600 à 3840 × 2160, zoom 125 et 150 % compris, et pendant qu’on tire la fenêtre : rien de coupé, rien qui se chevauche.'],
      ['Petite sphère', 'Partout où elle est en petit, un clic ramène en haut de l’accueil.'],
      ['Accueil', 'La sphère, tous les widgets avec une courte légende, puis la conversation. « / » l’ouvre de partout, avec le bon projet ; Échap revient au même endroit.'],
      ['Conversation', 'Modèle, effort et projet en un clic ou en l’écrivant, et retenus. Historique par date, recherche, filtre, reprise. Les aperçus et confirmations de la V5 s’y affichent.'],
      ['Toujours là', 'Tout ce que faisait la V5, y compris la confirmation des 4 actions irréversibles.']])) +
    page('Sur plusieurs écrans', 'Le nombre de colonnes et la taille de la sphère changent avec la fenêtre.', '<div class="tailles">' + fig('960x1080-2-widgets', 'Demi-écran, 960 × 1080') + '<div>' + fig('1920x1080-3-conversation', '1920 × 1080') + '<div style="height:4mm"></div>' + fig('3440x1440-2-widgets', 'Ultra-large, 3440 × 1440') + '</div><div>' + fig('3840x2160-1-accueil', '4K, 3840 × 2160') + '<div style="height:4mm"></div>' + fig('r-historique', 'L’historique, à la demande') + '</div></div>') +
    page('Simulé, choisi, limites', '', table([
      ['Est simulé', 'Toutes les réponses : du code cherche dans tes notes de démo et les recopie. Aucun modèle ne tourne. Le temps de réflexion et les conversations passées sont inventés.'],
      ['J’ai choisi', 'Les 4 modèles locaux : Brindille (rapide, 2,4 Go), Grand Chêne (puissant, 14 Go), Rouage (code, 8,6 Go), Iris (images, 6,1 Go).'],
      ['', 'Les règles d’Auto : code et images en local ; question courte, Haiku ; comparer ou planifier, Opus ; effort maximum, Fable ; le reste, Sonnet.'],
      ['', 'Une lettre tapée au hasard n’ouvre plus la conversation : seule « / » le fait.'],
      ['', 'Un modèle cloud ne reçoit jamais une note sensible, même pour une question ordinaire. JARVIS dit combien sont restées sur ton PC.'],
      ['Mesuré ici', 'Sans carte graphique : environ 1,2 ms de calcul par image en qualité pleine. À 240 Hz, il faut rester sous 4,2 ms. Le travail de la carte graphique n’est pas dans ce chiffre.'],
      ['Limites', 'Les sujets sensibles sont reconnus à des mots : une phrase détournée peut passer. Sans conséquence ici, mais l’application devra faire mieux.'],
      ['', 'Avec « réduire les animations » dans Windows, la sphère reste immobile : c’est voulu.']])) +
    page('À tester sur ton PC', 'Cinq minutes suffisent. J’ai vérifié les points 4 à 6 dans un navigateur sans carte graphique ; la vraie fluidité (1 à 3) ne se voit que chez toi.', table([
      ['1. La fluidité', 'Tape « fps » sur l’accueil. Le nombre d’images par seconde doit suivre ton écran (144 pour un écran 144 Hz), même sans rien toucher.'],
      ['2. La qualité', 'Elle doit rester sur « pleine » ou « normale ». Si elle change sans arrêt, note l’écran et la taille de la fenêtre.'],
      ['3. Le défilement', 'Descends jusqu’à la conversation, puis clique la petite sphère. Rien ne doit saccader.'],
      ['4. La fenêtre', 'Tire-la dans tous les sens, mets-la en demi-écran.'],
      ['5. La touche « / »', 'Ouvre le Potager, appuie sur « / », pose une question, puis Échap.'],
      ['6. Le refus', 'Écris « utilise claude sonnet », puis « comment mieux dormir ? ». JARVIS doit refuser et proposer le local.'],
      ['7. Les dessins', 'Regarde chaque widget : si l’un d’eux ne se comprend pas en deux secondes, dis-moi lequel.']]));
  const p = await b.newPage(); await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: SORTIE, width: '297mm', height: '210mm', printBackground: true });
  await b.close(); srv.close(); console.log(SORTIE + ' : ' + Math.round(fs.statSync(SORTIE).size / 1024) + ' Ko');
})();
