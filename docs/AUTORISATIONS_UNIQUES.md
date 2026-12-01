# Autorisations UNIQUES (à faire une seule fois, dans l'ordre)

> Fichier généré par `python3 outils/guide.py autorisations` depuis `demo/donnees/autorisations.json`
> (la même liste que l'assistant de premier lancement : page « Ma journée › Premier lancement » et `pc\premier_lancement.ps1`).

Règle d'or : après ces étapes, **plus aucun geste répété**. Chacune a un **test automatique** ; tant qu'il ne passe pas,
l'assistant reste sur cette étape. Les secrets (mots de passe d'application, jetons) vont **uniquement** dans le
gestionnaire d'identifiants de Windows — jamais dans un fichier, un journal ou le dépôt.

## 1. Activer Windows

- **Où :** PC
- **Comment :** Paramètres › Système › Activation (clé ou licence numérique).
- **Test automatique :** `python jarvis.py diagnostic --reel`
- **Réussi quand :** « Windows activé »
- [ ] fait

## 2. BIOS : réveil programmé (RTC) et redémarrage après coupure

- **Où :** PC
- **Comment :** Au démarrage, touche Suppr › « Resume by RTC Alarm » ou « Wake on RTC » = Activé (heure laissée à Windows), « Restore on AC Power Loss » = Power On. Voir pc/nuit.ps1 -Verifier.
- **Test automatique :** `pwsh pc/nuit.ps1 -Verifier`
- **Réussi quand :** le PC se réveille seul 2 minutes après la mise en veille d'essai
- [ ] fait

## 3. Installer iCloud pour Windows (iCloud Drive)

- **Où :** PC
- **Comment :** Microsoft Store › iCloud › se connecter, cocher iCloud Drive.
- **Test automatique :** `python jarvis.py diagnostic --reel`
- **Réussi quand :** dossier iCloud Drive trouvé
- [ ] fait

## 4. Mot de passe d'application Apple (agenda et mail, lecture)

- **Où :** iPhone ou navigateur
- **Comment :** account.apple.com › Connexion et sécurité › Mots de passe d'app › « JARVIS ». Le coller une seule fois dans l'assistant : il part dans le gestionnaire d'identifiants.
- **Test automatique :** `python jarvis.py revisions etat`
- **Réussi quand :** agenda lu, calendrier « JARVIS Révisions » créé ; mail lu en lecture seule
- [ ] fait

## 5. Pronote : QR code (une fois)

- **Où :** iPhone + PC
- **Comment :** Appli Pronote › Mon profil › QR code ; le scanner avec la webcam (ou le code à 4 chiffres). Le jeton est rangé dans le gestionnaire d'identifiants et se renouvelle tout seul.
- **Test automatique :** `python jarvis.py revisions cycle`
- **Réussi quand :** Pronote synchronisé (plan B Pawnote prêt)
- [ ] fait

## 6. Santé : autoriser Health Auto Export

- **Où :** iPhone
- **Comment :** Installer Health Auto Export, autoriser la lecture Santé, créer l'automatisation iCloud Drive JSON vers JARVIS/bus/sante (docs/IPHONE_RACCOURCIS.md §4).
- **Test automatique :** `python jarvis.py sante --reel`
- **Réussi quand :** un export de moins de 36 h trouvé
- [ ] fait

## 7. iPhone : automatisations du mode Sommeil

- **Où :** iPhone
- **Comment :** Raccourcis › Automatisation : « Sommeil activé » et « Sommeil désactivé », exécution immédiate (docs/IPHONE_RACCOURCIS.md §1-2).
- **Test automatique :** `python jarvis.py bus diagnostic`
- **Réussi quand :** un marqueur coucher puis sortie reçu
- [ ] fait

## 8. Notifications : appli ntfy

- **Où :** iPhone
- **Comment :** Installer ntfy, s'abonner au sujet donné par l'assistant (sujet secret).
- **Test automatique :** `python jarvis.py notifier essai --niveau a_voir --reel`
- **Réussi quand :** notification reçue sur l'iPhone
- [ ] fait

## 9. Application JARVIS sur l'écran d'accueil

- **Où :** iPhone
- **Comment :** Safari › adresse donnée par l'assistant › Partager › Sur l'écran d'accueil › autoriser les notifications.
- **Test automatique :** `python jarvis.py diagnostic --reel`
- **Réussi quand :** l'iPhone apparaît comme abonné
- [ ] fait

## 10. Claude : connecteurs (Desktop, Code, claude.ai)

- **Où :** PC + claude.ai
- **Comment :** python jarvis.py memoire-ia configurer --appliquer ; sur claude.ai › Réglages › Connecteurs › ajouter l'adresse du tunnel avec le jeton (python jarvis.py mcp-distant jeton claude).
- **Test automatique :** `python jarvis.py memoire-ia observer`
- **Réussi quand :** Claude voit les outils JARVIS ; appel « ping » distant OK
- [ ] fait

## 11. Gemini : connecteur ou export Takeout programmé

- **Où :** navigateur
- **Comment :** takeout.google.com › Mon activité › Applications Gemini › JSON › export tous les 2 mois vers Drive.
- **Test automatique :** `python jarvis.py memoire-ia takeout`
- **Réussi quand :** dernier export importé en quarantaine
- [ ] fait

## 12. Google Drive : autorisation de lecture (Takeout)

- **Où :** navigateur
- **Comment :** L'assistant ouvre la page d'autorisation Google (lecture seule du dossier Takeout).
- **Test automatique :** `python jarvis.py diagnostic --reel`
- **Réussi quand :** dossier Takeout listé
- [ ] fait

## 13. Tunnel HTTPS (Cloudflare) pour le MCP distant et la PWA

- **Où :** PC + navigateur
- **Comment :** cloudflared tunnel login (une fois), puis pc/installer.ps1 crée le tunnel.
- **Test automatique :** `python jarvis.py mcp-distant servir`
- **Réussi quand :** adresse HTTPS joignable, appel sans jeton refusé (401)
- [ ] fait

## 14. Projet Révisions : choisir ton calendrier de révisions existant

- **Où :** PC (fichier de réglages)
- **Comment :** Écris calendrier_revisions=<le nom de ton calendrier> ; JARVIS ne remplit que tes blocs, ne crée rien ailleurs, et les autres calendriers restent en lecture seule.
- **Test automatique :** `python jarvis.py revisions etat`
- **Réussi quand :** le calendrier est trouvé, aucune alerte
- [ ] fait

## 15. Projet Révisions : dossier de dépôt du Réviseur

- **Où :** PC (fichier de réglages)
- **Comment :** Écris reviseur_depot_general=<un dossier>. Tu peux aussi déposer dans <Matière>/00_Depot/ de ton coffre. Le traitement se fait la nuit.
- **Test automatique :** `python jarvis.py reviseur scanner`
- **Réussi quand :** les fichiers déposés apparaissent dans la file
- [ ] fait

## Ce qui n'est PAS une autorisation unique

Les installations (logiciels, modèles d'IA, tâches planifiées, sauvegarde) sont faites automatiquement par
`pc\installer.ps1`. Le choix du modèle local se refait seul chaque mois (banc d'essai).
