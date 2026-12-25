/* =====================================================================
   Rapport PDF de la V5 : node prototype/tests/rapport-v5.js <dossier des captures « avant »> <résultat des tests>
   Prend les captures « après » (heure fixe, données inventées), puis écrit prototype/docs/RAPPORT_V5.pdf.
   ===================================================================== */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), demarrer = require('./serveur.js');
const RACINE = path.join(__dirname, '..'), CAP = path.join(__dirname, 'captures', 'v5'), PORT = 8129;
const AVANT = process.argv[2], TESTS = process.argv[3] || '', LIEN = 'https://jarvisprototype-git-prototype-hud-v5-kayd2.vercel.app';
const ECRANS = [
  ['accueil', '', []], ['memoire', '#a-memoire/notes', []], ['forme', '#a-forme/jour', []], ['corps', '#a-forme/corps', []], ['veille', '#a-veille/sources', []],
  ['nuit', '#a-nuit/matin', []], ['revisions', '#a-revisions/jour', []], ['entreprise', '#a-entreprise/direct', []],
  ['apercu', '', ['crée un projet Vente en ligne']], ['projet', '#a-potager', ['ajoute un anneau des récoltes']], ['inconnu', '', ['mets la lune en pyjama']]];

(async () => {
  fs.mkdirSync(CAP, { recursive: true });
  const srv = await demarrer(PORT), b = await chromium.launch(), file = [];
  ECRANS.forEach(e => file.push([1440, 900, e])); file.push([1920, 1080, ECRANS[0]]);
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (file.length) {
      const [w, h, [nom, adresse, phrases]] = file.shift(), p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w === 1440 ? 2 : 1 })).newPage();
      await p.clock.install({ time: new Date('2026-12-25T10:12:00') }); await p.goto('http://127.0.0.1:' + PORT + '/'); await p.clock.runFor(900);
      if (adresse) await p.evaluate(a => JARVIS.naviguer(a), adresse); await p.clock.runFor(600);
      for (const t of phrases) { await p.evaluate(t => JARVIS.envoyer(t), t); await p.clock.runFor(600); }
      await p.waitForTimeout(500); await p.clock.runFor(900);
      await p.screenshot({ path: path.join(CAP, w + '-' + nom + '.jpg'), type: 'jpeg', quality: 82 }); await p.context().close();
    }
  }));
  const img = f => 'data:image/' + (/png$/.test(f) ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64');
  const apres = (n, t) => img(path.join(CAP, (t || 1440) + '-' + n + '.jpg'));
  // Les captures « avant » (PNG) passent en JPEG pour un PDF léger
  const jp = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), avant = {};
  for (const n of ['accueil', 'memoire', 'sport']) { await jp.setContent('<body style="margin:0;background:#010409"><img style="width:1440px;display:block" src="' + img(path.join(AVANT, '1440-' + n + '.png')) + '">'); avant[n] = 'data:image/jpeg;base64,' + (await jp.screenshot({ type: 'jpeg', quality: 82 })).toString('base64'); }
  const police = f => 'data:font/woff2;base64,' + fs.readFileSync(path.join(RACINE, 'fonts', f)).toString('base64');
  const polices = fs.readdirSync(path.join(RACINE, 'fonts')).filter(f => /rajdhani.*\.woff2$/i.test(f)).map(f => '@font-face{font-family:Raj;font-weight:' + (/(\d{3})/.exec(f) || [0, /bold/i.test(f) ? 600 : 500])[1] + ';src:url(' + police(f) + ')}').join('');
  const fig = (src, leg) => '<figure><img src="' + src + '"><figcaption>' + leg + '</figcaption></figure>';
  const page = (titre, dit, corps) => '<section><h2>' + titre + '</h2><p class="dit">' + dit + '</p>' + corps + '</section>';
  const html = '<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><title>JARVIS V5, rapport</title><style>' + polices + `
    @page { size: 297mm 210mm; margin: 0 } * { box-sizing: border-box } body { margin: 0; background: #010409; color: #EAF5FF; font: 500 13pt/1.4 Raj, sans-serif; -webkit-print-color-adjust: exact }
    section { width: 297mm; height: 209.8mm; padding: 11mm 14mm; page-break-after: always; overflow: hidden; background: #010409 } section:last-child { page-break-after: auto }
    h1 { font-size: 30pt; margin: 0; font-weight: 600 } h2 { font-size: 21pt; margin: 0; font-weight: 600 } .dit { color: #A9C4DC; margin: 1mm 0 5mm; max-width: 230mm } a { color: #4CC9FF; text-decoration: none }
    .deux { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm 7mm } figure { margin: 0 } img { width: 100%; display: block; border-radius: 2.5mm; border: .3mm solid #17384F } figcaption { margin-top: 1.5mm; color: #A9C4DC }
    .petites { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm 7mm; width: 232mm; margin: 0 auto } .petites figcaption { margin-top: 1mm }
    .grande { width: 236mm; margin: 0 auto } table { border-collapse: collapse; width: 100% } td { padding: 1.7mm 4mm 1.7mm 0; border-bottom: .2mm solid #17384F; vertical-align: top } td:first-child { color: #4CC9FF; width: 60mm; font-weight: 600 }</style>` +
    '<section><h1>JARVIS V5</h1><p class="dit">Démo web de la future 0.2. Données inventées, aucune IA. <a href="' + LIEN + '">' + LIEN.replace('https://', '') + '</a></p><div class="grande">' + fig(apres('accueil', 1920), 'Le nouvel accueil, en 1920 × 1080. Chaque widget répond à une question ; un clic ouvre sa mini-app.') + '</div></section>' +
    page('Avant et après : l’accueil', 'La barre se voit sans défiler, les cartes vides ont disparu, rien n’est coupé, l’orange veut dire « activité ».', '<div class="deux">' + fig(avant.accueil, 'Avant : V4 bis') + fig(apres('accueil'), 'Après : V5') + '</div>') +
    page('Avant et après : Mémoire et Forme', 'La Mémoire devient un cahier en trois colonnes. Sport devient Forme : quoi faire aujourd’hui, et pourquoi.', '<div class="petites">' + fig(avant.memoire, 'Avant : Mémoire') + fig(apres('memoire'), 'Après : dossiers, note, liens') + fig(avant.sport, 'Avant : Sport') + fig(apres('forme'), 'Après : Forme') + '</div>') +
    page('Demander, voir, garder', 'Tout ce qui se crée ou se modifie passe par une phrase : un aperçu en pointillés, ton accord, puis « annule » si tu changes d’avis.', '<div class="petites">' + fig(apres('apercu'), '« crée un projet Vente en ligne »') + fig(apres('projet'), '« ajoute un anneau des récoltes »') + fig(apres('inconnu'), 'Pas compris : il le dit et propose des exemples') + fig(apres('veille'), 'Veille : une vidéo, ses idées, avec la minute') + '</div>') +
    page('Ce qui marche, ce qui est simulé', TESTS ? 'Tests automatiques : ' + TESTS + ', en 1440 × 900 et 1920 × 1080.' : '', '<table>' + [
      ['Marche vraiment', 'Les phrases et « annule », les projets, les suivis, les notes et leurs liens, les tâches, les séances et l’import CSV, les réglages. Tout reste dans ton navigateur.'],
      ['Est simulé', 'Les mails, X, YouTube, la météo, l’état du PC, la nuit, les agents, la voix, les documents. Aucun service n’est relié.'],
      ['Reste protégé', 'Supprimer, envoyer, publier et dépenser demandent toujours une confirmation. JARVIS ne touche pas aux verrous, aux permissions, au réseau, à Stop, ni à la sphère.'],
      ['Rien n’est perdu', 'Les 34 modules de la V4 bis s’ouvrent toujours. La liste est dans docs/INVENTAIRE_V5.md.'],
      ['Mes choix', 'Réveil dans Journée, contexte dans Mémoire, images et budget dans Entreprise, changements et corbeille dans Contrôle, pages rares de Machine regroupées.'],
      ['Limites', 'Les phrases sont reconnues par du code : une tournure très libre peut ne pas passer. Vitesse mesurée ici sans carte graphique, pas sur ton PC.'],
      ['Pour la 0.2', 'Chaque changement à reporter dans l’application est noté dans AMELIORATIONS_0.2.md.']].map(l => '<tr><td>' + l[0] + '</td><td>' + l[1] + '</td></tr>').join('') + '</table>');
  const p = await b.newPage(); await p.setContent(html, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: path.join(RACINE, 'docs', 'RAPPORT_V5.pdf'), width: '297mm', height: '210mm', printBackground: true });
  await b.close(); srv.close(); console.log('docs/RAPPORT_V5.pdf : ' + Math.round(fs.statSync(path.join(RACINE, 'docs', 'RAPPORT_V5.pdf')).size / 1024) + ' Ko');
})();
