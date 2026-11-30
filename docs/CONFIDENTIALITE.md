# Confidentialité : ce qui reste chez vous, ce qui sort

JARVIS est conçu pour que **vos données ne quittent pas vos appareils** sans raison, et jamais vers le dépôt public.

## Les données SENSIBLES (100 % locales, par défaut)

| Donnée | Où elle vit | Peut-elle partir vers une IA en ligne ? |
|---|---|---|
| Pronote (notes, moyennes, appréciations, absences) | `~/.jarvis` sur le PC | **Non**, jamais |
| E-mails (iCloud Mail, lecture seule) | `~/.jarvis` (tri local) | **Non** |
| Conversations Gemini (Takeout) | quarantaine du projet « Mémoire IA » | **Non** |
| Agenda | iCloud (votre compte) + plan local | **Non** ; le calendrier « JARVIS Révisions » ne contient que « Révision : matière » |
| Documents et cours personnels | votre coffre Obsidian (iCloud) + `~/.jarvis` | **Non** |
| Santé (sommeil, cœur, pas, séances) | iCloud privé → `~/.jarvis/sante` | **Non** ; une notification ne contient que des nombres |

Une IA en ligne (niveaux 5 et 6) ne reçoit **que** des demandes non sensibles, dans les plafonds de budget
(API ≤ 10 €/mois, 15 % de l'abonnement Claude, coupures à 50/80/100 %). ChatGPT n'est pas relié.

## Ce qui est vérifié automatiquement (à chaque push, dans la CI)

- `noyau/test_non_fuite.py` : une note sensible n'est jamais routée vers le cloud ; aucun événement de calendrier ne
  contient de donnée scolaire ; aucun contenu dans les journaux ni dans le flux d'événements ; santé, mails et
  notifications ne laissent rien filtrer ; toutes les données de démo portent la mention FICTIF.
- `outils/scan_secrets.py` : avant chaque commit (hook local) et à chaque push (GitHub Actions) : jetons, clés,
  mots de passe, adresses, chemins personnels.
- `.github/workflows/historique.yml` : chaque semaine, le même scan sur **tout l'historique** du dépôt.

## Les secrets

Mots de passe d'application Apple, jeton Pronote, jetons du MCP distant, sujet ntfy, autorisation Drive :
**uniquement** dans le gestionnaire d'identifiants du système (module `keyring`). Jamais dans un fichier du dépôt,
jamais dans un journal. Le MCP distant ne garde que l'**empreinte** de ses jetons.

## Écritures dans votre coffre

Autonomie **maximale** par défaut, avec garde-fous obligatoires : sauvegarde vérifiée avant d'écrire, version
précédente gardée et restaurable en un clic, journal (qui, quoi, pourquoi), bouton « annuler », revue du matin,
écriture sûre (fichier temporaire puis renommage), jamais de suppression (archivage). Une note ou un dossier
avec `jarvis: ne-pas-toucher` dans son en-tête n'est jamais modifié.

## ⚠ Point à décider : l'historique public du dépôt

Le scan de l'historique signale **un ancien commit du 22/11/2026 (`20c973f`)** : un ancien fichier de test contenait un
**chemin de dossier utilisateur Mac** (avec le nom du compte). Le contenu actuel du dépôt est propre ; seul l'historique le garde.

- Le **réécrire** (remplacer ce texte dans tout l'historique, puis poussée forcée) est **irréversible** et casse les
  copies existantes du dépôt : JARVIS ne le fait pas seul (cas d'arrêt du cahier des charges).
- Si vous le souhaitez : `git filter-repo --replace-text remplacements.txt` (une ligne `<ancien chemin>==>/Users/exemple`),
  puis poussée forcée de toutes les branches, puis demander à GitHub de purger les caches. À faire **vous-même**, une fois.
- Sinon : le laisser tel quel (le scan hebdomadaire continuera de le signaler).

## Démo en ligne

Publique mais **non répertoriée**, avec **uniquement des données fictives**. Le mode réel ne tourne que sur votre PC.
