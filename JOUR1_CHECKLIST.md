# Jour 1 sur le PC : la liste (dans l'ordre)

Comptez environ 2 heures, dont 1 heure d'attente (téléchargements, banc d'essai des IA).

- [ ] **1. Windows** à jour et activé ; pilote NVIDIA récent (GeForce Experience ou nvidia.com).
- [ ] **2. Récupérer JARVIS** : `git clone` du dépôt (branche `main`, une fois la demande de fusion acceptée).
- [ ] **3. Essai sans risque** : `powershell -ExecutionPolicy Bypass -File pc\installer.ps1 -DryRun` → lire ce qui sera fait.
- [ ] **4. Installation** : la même commande sans `-DryRun` (relançable sans risque si elle s'arrête).
- [ ] **5. Autorisations uniques** : `docs/AUTORISATIONS_UNIQUES.md`, dans l'ordre ; l'assistant teste chacune
      (page « Ma journée › Premier lancement », ou `pc\premier_lancement.ps1`).
- [ ] **6. BIOS et réveil** : `pc\nuit.ps1 -Verifier` (le PC doit se réveiller seul après 2 minutes).
- [ ] **7. iPhone** : `docs/IPHONE_RACCOURCIS.md` (mode Sommeil, Health Auto Export, ntfy, application JARVIS).
- [ ] **8. Coffre de révisions** : réglage `coffre_revisions_chemin`, puis `python jarvis.py revisions amorcer --matieres "…"`.
- [ ] **9. Votre calendrier de révisions** : réglage `calendrier_revisions` = le nom de votre calendrier (celui où vous posez déjà vos créneaux),
      puis `python jarvis.py creneaux remplir` → vos créneaux affichent « Révision : <matière> » (heure gardée, autres calendriers intacts).
      Pour tout remettre comme avant : `python jarvis.py creneaux annuler`. (L'ancien calendrier « JARVIS Révisions » n'est plus qu'un repli, désactivé.)
- [ ] **10. Diagnostic complet** : `python jarvis.py diagnostic --reel` → tout en ✅.
- [ ] **11. Première nuit** : le lendemain matin, briefing reçu à la sortie du mode Sommeil, `_jarvis/briefings/` rempli.
- [ ] **12. Sauvegarde** : `python outils\sauvegarde.py tester --cible <dossier>` → `"ok": true`.

En cas de souci : `JOUR1_RISQUES.md`.
