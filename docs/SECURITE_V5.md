# Revue de sécurité V5 (01/12/2026)

Dépôt PUBLIC : uniquement du code et des données FICTIVES.

| Règle | Vérification | Résultat |
|---|---|---|
| Aucun secret, aucune donnée perso dans le dépôt | `python3 outils/scan_secrets.py --tout` (hook local + CI) ; recherche de chemins personnels et d'adresses | rien trouvé |
| Données de démo fictives | `projets/revisions/tests/test_non_fuite_revisions.py` (avertissement « FICTIF »), élève et documents générés par `projets/revisions/demo/` | ok |
| Cours et notes Pronote jamais vers un modèle cloud | le Réviseur et la prédiction sont du code local ; le routeur refuse les niveaux cloud pour une note sensible (`noyau/test_non_fuite.py`) ; l'accord « modèle plus fort » reste par matière et pour les seules zones incertaines | ok |
| Jamais dans un événement d'agenda | `mesures_v5.json` › non-fuite : 0 note, moyenne ou appréciation dans les événements, les séances préparées et la note de chapitre ; titres neutres « Révision : <Matière> » | ok |
| Secrets hors iCloud | données à l'exécution dans `~/.jarvis/projets/revisions/` ; secrets dans le gestionnaire d'identifiants (`noyau/coffre_secrets.py`) | ok |
| Une seule machine écrit dans le coffre iCloud (le PC) | écriture du coffre uniquement par `CoffreRevisions.ecrire_fichier` (réglage `machine_ecriture`) ; l'agent Réviseur n'écrit QUE par cette fonction | ok |
| Écriture sûre, jamais d'écrasement, journal | fichier temporaire puis renommage, version gardée, journal (`coffre_revisions`, `reviseur/agent.py`) | ok |
| Sauvegarde vérifiée hors iCloud avant de toucher un original | compression (B7) : copie de sécurité dans `~/.jarvis/projets/revisions/reviseur/originaux/`, empreinte vérifiée, sinon rien ; jamais avant 30 jours, jamais avec un passage à vérifier, PDF exclus | ok |
| Un interrupteur par fonction | réglages du projet (`projet.json` › `reglages`) et du Laboratoire ; widget du projet désactivable | ok |
| Calendriers | seul le calendrier de révisions choisi est modifié, et seulement dans ses blocs existants (garde `HorsCalendrierRevisions`) ; les autres restent en lecture seule | ok |
| Séparation | `noyau/test_separation.py` (aucun import du noyau vers les projets, aucun mot scolaire dans le général, interfaces publiques seulement) | ok |
| `.gitignore` | `projets/` reste bloqué partout SAUF les deux dossiers de code (`/projets/`, `/demo/projets/`) ; `*.db` et `*.sqlite` restent bloqués | ok |

## Point laissé à ta décision
L'ancien commit `20c973f` contient un chemin de dossier utilisateur Mac (voir `docs/CONFIDENTIALITE.md`). Réécrire
l'historique est irréversible : je ne l'ai pas fait.

## Ce que je n'ai pas pu vérifier ici
Les essais réels (ton coffre, Pronote, ton calendrier, tes cours manuscrits) se font sur ton PC : Claude Code sur le
web n'a accès ni à ton coffre ni à tes fichiers.
