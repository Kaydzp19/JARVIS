# Jour 1 sur le PC Windows : 13 points

> Pour le jour où le PC arrive (Ryzen 7 5700X, RTX 5070 12 Go, 32 Go de RAM). Compte environ
> 2 heures. Coche chaque point. Rien de ce qui suit n'envoie tes données sur Internet.

- [ ] **1. Mises à jour.** Paramètres > Windows Update > tout installer, redémarrer. Puis le pilote
      NVIDIA le plus récent (application NVIDIA ou nvidia.com).
- [ ] **2. Python.** Installer Python 3.12 ou plus depuis python.org. Coche **« Add python.exe to PATH »**.
      Vérifier : ouvrir PowerShell (Win + X > Terminal) et taper `python --version`.
- [ ] **3. JARVIS.** Télécharger le dépôt (GitHub > Code > Download ZIP), le dézipper dans
      `Documents\JARVIS`. Ne mets JAMAIS tes notes dans ce dossier : elles vivent dans ton coffre.
- [ ] **4. Outils et rapport d'installation.** `powershell -ExecutionPolicy Bypass -File scripts\windows\installer_outils.ps1` (liste), puis avec
      `-Appliquer` : Git, pilote NVIDIA, Ollama, Tesseract français, faster-whisper, modèles (≈ 15 Go). Rapport :
      `%USERPROFILE%\.jarvis\rapport-outils.txt`. Puis le rapport d'installation : Dans PowerShell, dans le dossier JARVIS :
      `powershell -ExecutionPolicy Bypass -File scripts\windows\installer.ps1`
      Il vérifie Python, la RAM, la carte graphique, le disque, la veille, et lance les tests.
      Rapport : `%USERPROFILE%\.jarvis\rapport-installation.md`.
- [ ] **5. Ollama.** Installer Ollama (ollama.com), puis dans PowerShell :
      `ollama pull qwen2.5:7b` (niveau 2), `ollama pull qwen2.5:14b` (niveau 3),
      `ollama pull nomic-embed-text` (le sens des notes). Le modèle de nuit (~30 B) viendra plus tard.
- [ ] **6. Température.** `scripts\windows\temperatures_gpu.ps1` pendant qu'un modèle répond
      (`ollama run qwen2.5:14b "Bonjour"`) : rester sous 83 °C. Sinon : `scripts\windows\CONSEILS.md`.
- [ ] **7. Réglages.** Copier `reglages.exemple` vers `%USERPROFILE%\.jarvis\reglages.local` et régler :
      `modele_sens=ollama:nomic-embed-text`. Laisser `mode_ia=simule` tant que le point 12 n'est pas fait.
- [ ] **8. Ton coffre Obsidian.** Brancher chaque projet sur son dossier du coffre :
      `python jarvis.py coffre brancher <Projet> <chemin du dossier>`. JARVIS ne lit que ce dossier
      et n'écrit que dans `_jarvis\`.
- [ ] **9. Imports.** Tes exports Claude et ChatGPT (fichiers `conversations.json`) :
      `python jarvis.py importer <Projet> claude <fichier>`. Tout entre en **quarantaine** : rien ne
      compte avant ta validation.
- [ ] **10. Minuteurs de réveil.** `scripts\windows\minuteurs_reveil.ps1` (lecture), puis avec `-Appliquer`.
- [ ] **11. La nuit.** `scripts\windows\tache_reveil.ps1 -Appliquer` (ajoute `-MiseEnVeille` pour le
      retour en veille à 06:00). Test le soir même : mettre le PC en veille à 23:45 et vérifier le
      lendemain `%USERPROFILE%\.jarvis\nuits\`. Si rien : `scripts\windows\PLAN_B_BIOS.md`.
      Lumières éteintes la nuit : `scripts\windows\rgb_nuit.ps1 -Appliquer` (OpenRGB) ou `CONSEILS.md`.
- [ ] **12. Le mode réel.** `python jarvis.py cockpit` ouvre l'interface sur `http://127.0.0.1` :
      le bouton MODE passe de la démo à tes vraies données. Pour les IA payantes, mettre les clés dans
      `reglages.local` (jamais dans le dépôt) ; plafond : 10 € par mois, bloquant.
- [ ] **13. Claude branché.** `python jarvis.py config-claude` affiche le réglage à coller dans Claude
      Desktop : le corps calleux (4 messages) relie Claude à ta mémoire.

Ensuite : `projets/revisions/docs/JOUR1_REVISIONS.md` (tes vrais cahiers, enregistrements et PDF, mesurés).

Le lendemain matin : l'interface montre en **jaune** l'idée de la nuit (une par projet). Valide ou
refuse : la raison d'un refus est retenue, l'idée ne reviendra pas.
