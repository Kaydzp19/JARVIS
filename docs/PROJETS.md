# Les projets séparés (« paquets de projet »)

Un **projet séparé** est un dossier qui se branche sur JARVIS sans que le noyau connaisse son contenu.
Exemple : le projet Révisions (`projets/revisions/`). Le noyau, les modules généraux et l'interface générale ne
contiennent rien de scolaire. Des tests le vérifient à chaque envoi (`noyau/test_separation.py`).

## Où vit un projet

| Quoi | Où |
|---|---|
| Code Python, déclaration `projet.json`, agents, tests, gabarits, outils, scripts, guides | `projets/<nom>/` |
| Pages de démo, jumeaux JavaScript, données FICTIVES, tests navigateur | `demo/projets/<nom>/` (Vercel ne publie que `demo/`) |
| Données à l'exécution (bases, états, secrets du projet) | `~/.jarvis/projets/<nom>/`, **hors dépôt, hors iCloud** |

## La déclaration `projets/<nom>/projet.json`

| Champ | Rôle |
|---|---|
| `id`, `nom`, `description`, `version` | identité |
| `donnees` | dossier des données à l'exécution (`~/.jarvis/projets/<nom>/`) |
| `agents` | ses agents (fiches JSON), chargés avec ceux du noyau |
| `taches_nuit` | ses tâches périodiques ou de nuit, lancées par le service du PC (`fonction(maintenant, contexte)`) |
| `reactions` | ce qu'il fait sur un événement général, ex. `sortie_sommeil` (`fonction(maintenant, contexte)`) |
| `briefing` | sa contribution au briefing général : sections, points d'attention, compteurs, urgence |
| `widgets` | ses widgets pour l'écran principal (chacun désactivable) |
| `commandes` | ses commandes `python jarvis.py <nom> …` (`fonction(argv)`) |
| `routes` | ses routes de l'interface locale (`fonction(racine)` → JSON) |
| `pages` | sa page d'entrée et ses sous-parties (ouvertes en panneau, la sphère reste visible) |
| `reglages` | ses réglages |
| `outils_partages` | les outils du noyau qu'il utilise (liste fermée, voir plus bas) |
| `droits` | ce qu'il a le droit de lire et d'écrire |
| `sous_dossiers_ecriture` | les sous-dossiers de notes où ses agents peuvent écrire |

Une fonction s'écrit `paquet.module:fonction`. Le noyau la charge **à la demande** (`noyau/paquets.py`), jamais par un
import écrit. Si un projet est retiré, mal écrit ou plante, JARVIS continue : l'erreur est rangée, jamais levée.

## Côté démo : l'extension

`demo/donnees/projets.json` liste les projets. Pour un projet séparé, il donne `pages` (sa page) et `extension`
(son module JavaScript). La démo générale charge l'extension **à la demande** (`demo/js/extensions.js`) et lui
prête ses outils publics. Une extension peut apporter : des scènes d'hologramme, des routes de conversation, des
actions, des scénarios, des cartes du Laboratoire, une contribution au briefing de la page Réglages.

## Les interfaces publiques du noyau

Un projet n'importe du noyau que : `reglages`, `coffre_secrets`, `evenements`, `extracteurs`, `projets`,
`corps_calleux`, `cerveau`, `synapses`, `machine_adaptateur`, `paquets`, et les régions `briefing`, `langage`,
`commun`, `dates`, `sante`, `sommeil`, `ton` ; plus les modules `sante`, `notifications`, `veille`, `messagerie`, `bus`.
Les extracteurs partagés (PDF, audio, images, Word, texte) restent dans le noyau.

## Les garde-fous (`noyau/test_separation.py`)

1. `noyau/`, `modules/`, `interface/` et `jarvis.py` n'importent rien de `projets/`.
2. La démo générale (tout `demo/` sauf `demo/projets/`) ne charge aucun fichier de projet.
3. Aucun mot scolaire (Pronote, révision, matière, chapitre, élève…) dans le code général.
4. Un projet ne passe que par les interfaces publiques ; son `projet.json` est valide et toutes ses fonctions existent.
5. Les données à l'exécution sont hors dépôt et hors iCloud.

## Ajouter un projet

1. Créer `projets/<nom>/projet.json` (copier celui de Révisions et vider les listes).
2. Écrire ses fonctions dans `projets/<nom>/branchements.py`.
3. Pour la démo : `demo/projets/<nom>/index.html` et `extension.js`, puis une ligne dans `demo/donnees/projets.json`.
4. Lancer les tests : `python3 -m unittest discover -q` et `node --test demo/tests/*.test.mjs demo/projets/*/tests/*.test.mjs`.
