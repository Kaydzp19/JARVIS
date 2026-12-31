/* Ce que partagent les essais de JARVIS INSTALLÉ, sous Windows, dans un dossier de données jetable. Jamais installé avec l'application. */
const { chromium } = require('playwright-core'), { spawn, execFileSync, execFile } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
module.exports = (exe, photos) => {
const donnees = fs.mkdtempSync(path.join(os.homedir(), 'essai-jarvis-')), zone = fs.mkdtempSync(path.join(os.homedir(), 'essai-zone-'));
/* La 0.2 range tout dans « coque » : à côté, l'ancienne version ne bouge pas. */
const racine = path.join(donnees, 'coque');
fs.mkdirSync(photos, { recursive: true });
const compte = { bons: 0, rates: 0 }, erreurs = [];
const verifier = (nom, ok, detail) => { if (ok) compte.bons++; else compte.rates++; console.log((ok ? 'OK    ' : 'RATÉ  ') + nom + (detail === undefined ? '' : '  → ' + detail)); };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (...a) => ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'fenetres.ps1'), ...a];
const fenetre = (...a) => { try { return execFileSync('powershell', ps(...a), { encoding: 'utf8' }).trim(); } catch (e) { return 'ABSENTE'; } };
const enFond = (...a) => new Promise((r) => execFile('powershell', ps(...a), { encoding: 'utf8' }, (e, s) => r(String(s).trim())));
const photo = (page, nom) => page.screenshot({ path: path.join(photos, nom + '.png') });

async function ouvrir(args = []) {
  const p = spawn(exe, args, { env: { ...process.env, JARVIS_DONNEES: donnees, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333' }, stdio: 'ignore' });
  p.once('exit', (c, s) => { if (!p.voulu) console.log('FIN DE JARVIS sans qu’on l’ait demandé : code ' + (c == null ? s : '0x' + (c >>> 0).toString(16))); });
  return rejoindre(p);
}
/* Se relie à la fenêtre de JARVIS, qu'on l'ait lancé ou qu'il se soit rouvert seul. `adresse` : la page attendue. */
async function rejoindre(p, adresse = '') {
  let derniere = '';
  for (const fin = Date.now() + 60000; Date.now() < fin;) {
    try {
      const n = await chromium.connectOverCDP('http://127.0.0.1:9333');
      const page = n.contexts()[0].pages().find((x) => x.url().includes('tauri.localhost') && x.url().includes(adresse));
      if (page) { await page.waitForFunction(() => window.Pont && window.Pont.ouvertureMs != null, null, { timeout: 30000 }); return { p, n, page, ms: await page.evaluate(() => window.Pont.ouvertureMs) }; }
      derniere = 'pages : ' + n.contexts()[0].pages().map((x) => x.url()).join(' ');
      await n.close();
    } catch (e) { derniere = e.message.slice(0, 600); }
    await attendre(100);
  }
  try { derniere += '\n/json/list : ' + await (await fetch('http://127.0.0.1:9333/json/list')).text(); } catch (e) { derniere += '\nport 9333 : ' + (e.cause || e); }
  try { derniere += '\n' + execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"name='msedgewebview2.exe'\" | Select-Object -First 2 -ExpandProperty CommandLine"], { encoding: 'utf8' }).slice(0, 3000); } catch (e) { /* rien */ }
  throw new Error('impossible de se connecter à JARVIS : ' + derniere);
}
// Les programmes JARVIS ouverts : le gardien (« --garde ») est à part.
const programmes = (garde) => execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"name='" + path.basename(exe) + "'\" | Where-Object { ($_.CommandLine -like '*--garde*') -eq $" + garde + " } | ForEach-Object { $_.ProcessId }"], { encoding: 'utf8' }).split(/\s+/).filter(Boolean).map(Number);
const tuer = (l) => l.forEach((id) => { try { process.kill(id); } catch (e) { /* déjà parti */ } });
async function fermer(j) {
  await attendre(700); // la sauvegarde groupée
  tuer(programmes(true)); // sinon le gardien rouvre JARVIS, et il a raison
  const fini = new Promise((r) => j.p.once('exit', r)); j.p.voulu = true; j.p.kill(); await fini; await attendre(500);
}
const journal = () => { try { return fs.readdirSync(path.join(racine, 'journal')).map((f) => fs.readFileSync(path.join(racine, 'journal', f), 'utf8')).join(''); } catch (e) { return ''; } };
// Comme Kayd : la touche « / » mène à la conversation, puis on tape.
const dire = async (page, t) => {
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.press('/');
  await page.waitForSelector('#chat-champ', { state: 'visible', timeout: 5000 });
  await page.fill('#chat-champ', t); await page.press('#chat-champ', 'Enter');
};
const appel = (page, nom, args) => page.evaluate(([n, a]) => window.Pont.appeler(n, a), [nom, args || {}]);

const ecouter = (page) => { page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); }); };
/* Les quatre fenêtres Windows de JARVIS */
const TITRES = { suppression: 'JARVIS · Supprimer définitivement', exterieur: 'JARVIS · Envoyer vers l\'extérieur', argent: 'JARVIS · Argent ou crypto', systeme: 'JARVIS · Modifier le système' };
/* Lance l'essai, dit le bilan, et ne laisse aucun JARVIS ouvert */
const lancer = (essai) => essai().catch((e) => { compte.rates++; console.error('ARRÊT : ' + e.stack); fenetre('-Quoi', 'photo', '-Fichier', path.join(photos, 'arret.png')); })
  .then(() => { tuer(programmes(true)); tuer(programmes(false)); console.log('\n' + compte.bons + ' réussis, ' + compte.rates + ' ratés'); process.exit(compte.rates ? 1 : 0); });
return { donnees, racine, zone, compte, erreurs, verifier, attendre, fenetre, enFond, photo, ouvrir, rejoindre, programmes, tuer, fermer, journal, dire, appel, ecouter, TITRES, lancer };
};
