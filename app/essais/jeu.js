/* Un jeu s'ouvre : la carte est rendue, les commandes simples marchent, tout reprend à la fin. Appelé par passage.js, sur JARVIS installé.
   Le jeu est un vrai petit programme, compilé ici par Windows et ajouté à la liste des jeux comme Kayd le ferait : l'application ne sait pas
   qu'on l'essaie. « Carte rendue » se lit chez la fausse IA (faux-ollama.js), qui tient le compte de ses modèles chargés. */
const { execFileSync, spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const JEU = `using System; using System.Drawing; using System.Runtime.InteropServices; using System.Windows.Forms;
public static class Jeu {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [STAThread] public static void Main() {
    var f = new Form { Text = "Jeu d'essai", BackColor = Color.DarkGreen, Size = new Size(640, 400), StartPosition = FormStartPosition.CenterScreen };
    var t = new Timer { Interval = 300 };
    // Windows ne laisse passer devant qu'un programme qu'on vient d'utiliser : une touche Alt en tient lieu.
    t.Tick += (o, e) => { if (GetForegroundWindow() == f.Handle) { t.Stop(); return; } keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero); SetForegroundWindow(f.Handle); };
    f.Shown += (o, e) => t.Start();
    Application.Run(f);
  }
}`;
module.exports = async (T, p, ia) => {
  const { verifier, attendre, appel, photo } = T, etat = () => appel(p, 'presence');
  const quand = async (quoi, test, delai) => { let v; for (const fin = Date.now() + delai; Date.now() < fin;) { v = await quoi(); if (test(v)) return v; await attendre(250); } return v; };
  const libre = () => p.waitForFunction(() => !JARVIS.ecritureEnCours() && !JARVIS.pensee, null, { timeout: 30000 }), fil = p.locator('#fil');
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'jeu-')), exe = path.join(dossier, 'jeu-essai.exe'), code = path.join(dossier, 'jeu.cs');
  fs.writeFileSync(code, JEU);
  execFileSync('powershell', ['-NoProfile', '-Command', "Add-Type -Path '" + code + "' -OutputAssembly '" + exe + "' -OutputType WindowsApplication -ReferencedAssemblies System.Windows.Forms,System.Drawing"], { stdio: ['ignore', 'inherit', 'inherit'] });

  /* 1. Le jeu s'ajoute dans les réglages ; avant lui, un modèle est sur la carte */
  await p.evaluate(() => JARVIS.naviguer('#a-machine/etat')); await p.locator('#presence-reglages summary').click();
  await p.locator('#presence-jeu').fill('jeu-essai.exe'); await p.locator('#presence-ajouter').click();
  const r = await quand(etat, (x) => x.reglages.jeux.includes('jeu-essai.exe'), 5000); verifier('Un jeu s’ajoute dans les réglages', r.reglages.jeux.join() === 'jeu-essai.exe' && r.reglages.minutes === 10, JSON.stringify(r.reglages));
  await appel(p, 'prechauffer'); const avant = await quand(() => ia.charges(), (l) => l.length > 0, 20000); verifier('Avant le jeu : un modèle est chargé', avant.includes('essai:12b'), avant.join());
  await appel(p, 'brique_regler', { id: 'documents', active: true }); const depot = (await appel(p, 'documents')).depot, note = path.join(depot, 'pendant-le-jeu.txt');

  /* 2. Le jeu s'ouvre */
  const jeu = spawn(exe, [], { stdio: 'ignore' });
  try {
    const e = await quand(etat, (x) => x.etat === 'jeu', 30000); verifier('Le jeu est reconnu tout seul', e.etat === 'jeu' && e.cause === 'jeu' && e.pause && /jeu-essai/i.test(e.jeu), JSON.stringify(e).slice(0, 300));
    const t = Date.now(), pris = await quand(() => ia.charges(), (l) => !l.length, 20000); verifier('La carte graphique est rendue', !pris.length, pris.join() || (Date.now() - t) + ' ms');
    fs.mkdirSync(depot, { recursive: true }); fs.writeFileSync(note, 'Le jeu ne doit pas être dérangé par cette lecture.'); const vieux = new Date(Date.now() - 60000); fs.utimesSync(note, vieux, vieux);
    await p.getByText('L’IA du PC est en pause').first().waitFor({ timeout: 8000 }).then(() => verifier('La page dit ce qui est en pause', true), () => verifier('La page dit ce qui est en pause', false)); await photo(p, 'jeu-1-etat');
    // Les commandes simples marchent ; l'IA dit pourquoi elle se tait
    const n = ia.recu.length; await libre(); await T.dire(p, '12 * 12'); await fil.getByText('144').first().waitFor({ timeout: 10000 }).then(() => verifier('Pendant le jeu, le code répond', true), () => verifier('Pendant le jeu, le code répond', false));
    await libre(); await T.dire(p, 'raconte-moi le vent en une phrase'); const quandMeme = fil.getByRole('button', { name: 'Répondre quand même' }); await quandMeme.waitFor({ timeout: 10000 }); await photo(p, 'jeu-2-tu-joues');
    verifier('L’IA ne se recharge pas', ia.recu.length === n && !ia.charges().length, (ia.recu.length - n) + ' demandes, ' + ia.charges().join());
    await quandMeme.click(); await quand(() => ia.recu.length, (x) => x > n, 20000); await libre();
    const apres = await quand(() => ia.charges(), (l) => !l.length, 10000); verifier('Il insiste : une réponse, et la carte est rendue aussitôt', ia.recu.length > n && !apres.length, (ia.recu.length - n) + ' demandes, ' + apres.join());
    await attendre(35000); const d = (await appel(p, 'documents')).documents.find((x) => /pendant-le-jeu/.test(x.nom)); verifier('Un document déposé attend la fin du jeu', (!d || d.etat !== 'fini') && !ia.charges().length, d ? d.etat : 'pas encore relevé');
  } finally { jeu.kill(); }

  /* 3. Le jeu se ferme */
  const f = await quand(etat, (x) => x.etat !== 'jeu', 15000); verifier('La fin du jeu est vue', f.etat !== 'jeu' && !f.pause, JSON.stringify(f).slice(0, 200));
  const la = await quand(() => ia.charges(), (l) => l.includes('essai:12b'), 20000); verifier('Le modèle de la conversation revient', la.includes('essai:12b'), la.join());
  const lu = await quand(async () => (await appel(p, 'documents')).documents.find((x) => /pendant-le-jeu/.test(x.nom)), (x) => x && x.etat === 'fini', 150000); verifier('Le document déposé pendant le jeu est lu ensuite', !!lu && lu.etat === 'fini', lu ? lu.etat + ' ' + lu.raison : 'absent');
  await libre(); const m = ia.recu.length; await T.dire(p, 'raconte-moi la pluie en une phrase'); verifier('La conversation reprend', await quand(() => ia.recu.length, (x) => x > m, 20000) > m); await libre();
};
