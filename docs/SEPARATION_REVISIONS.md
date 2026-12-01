# Séparation du projet Révisions (V5, lot 2)

Objectif : TOUT ce qui touche aux révisions vit dans le projet `projets/revisions/`, branché au noyau par la prise
générique « paquet de projet » (`noyau/paquets.py`, `projets/<nom>/projet.json`). Le noyau, les modules généraux et
l'interface générale ne contiennent plus rien de scolaire (garde-fous : `noyau/test_separation.py`).
Déplacement PUR : aucun changement de comportement ; un test qui change ne change que ses chemins ou ses imports.

## A1 · Inventaire (avant déplacement) et destination

### Python
| Avant | Après |
|---|---|
| `noyau/coffre_revisions.py` | `projets/revisions/reviseur/coffre_revisions.py` |
| `noyau/depot.py` (dépôt de cours : transcription, restructuré, relecture) | `projets/revisions/reviseur/depot.py` |
| `noyau/regions/depot.py` (moteur pur du dépôt : lecture, transcription, couverture) | `projets/revisions/reviseur/depot_moteur.py` |
| `noyau/mesure_lecture.py` (mesure de lecture des cours manuscrits) | `projets/revisions/reviseur/mesure_lecture.py` |
| `noyau/reglages_matieres.py` | `projets/revisions/seances/reglages_matieres.py` |
| `noyau/agents_extensions/reviseur.json` | `projets/revisions/reviseur/agent_reviseur.json` |
| `noyau/regions/seance.py` | `projets/revisions/seances/seance.py` |
| `noyau/regions/planif.py` | `projets/revisions/planification/planif.py` (fonctions de dates génériques → `noyau/regions/dates.py`) |
| `noyau/regions/pronote.py` | `projets/revisions/pronote/pronote_moteur.py` |
| `noyau/regions/copies.py` | `projets/revisions/copies/copies.py` |
| `noyau/regions/atelier.py` | `projets/revisions/atelier/atelier.py` |
| `noyau/regions/reve_revisions.py` | `projets/revisions/seances/reve_revisions.py` |
| `modules/revisions/` (orchestre, matin, module) | `projets/revisions/planification/` |
| `modules/pronote/` | `projets/revisions/pronote/` |
| `modules/agenda/` (calendrier de révisions, CalDAV) | `projets/revisions/agenda/` (l'agenda général reste lisible par le noyau via l'événement `agenda_lire`) |
| `interface/serveur_web.py` : route `/api/revisions/etat` | route déclarée par le paquet (`routes`) |
| `jarvis.py` : commandes `revisions`, `depot`, `manuscrit` | commandes déclarées par le paquet (`commandes`) |
| `interface/service.py` : tâche `revisions` | tâche de nuit déclarée par le paquet (`taches_nuit`) |
| `noyau/regions/briefing.py` : lignes « Contrôle de … » écrites en dur | contribution du paquet (`briefing`) ; le briefing reste général |
| `noyau/regions/sante.py` : « Révisions allégées » | « Charge allégée » (générique) ; le projet garde son libellé |

### Tests
`noyau/test_{agenda_revisions,atelier,coffre_revisions,copies,depot,mesure_lecture,module_pronote,planif,revisions_bout_en_bout,seance}.py`,
`modules/revisions/test_matin.py`, `interface/test_revisions_{api,page}.py` → `projets/revisions/tests/`.
Familles croisées scolaires (seance, planif, pronote, atelier, copies, nuit_revisions, depot) → `projets/revisions/tests/croises.py`.

### Interface (démo)
Vercel ne publie que `demo/` : les pages du projet vivent dans `demo/projets/revisions/` (pages, jumeaux JS, données
fictives, tests navigateur), jamais ailleurs dans `demo/`. À déplacer : `revisions.html`, `js/revisions*.js`,
`moteur/{seance,planif,pronote,copies,atelier,reve_revisions,depot}.js`, `donnees/revisions/`, `donnees/depot/`,
`js/widgets/scenes/{reviser,depot,relecture,correction}.js`, `css/revisions.css`, scénarios scolaires du panneau Scénarios,
cartes scolaires du Laboratoire, tests `demo/tests/{revisions,depot_demo}*.mjs`, `revisions_playwright.mjs`.

#Branchement : `demo/js/extensions.js` lit `donnees/projets.json` et charge à la demande `projets/revisions/extension.js`
(scènes, routes de conversation, actions, scénarios, cartes du Laboratoire, contribution au briefing de Réglages).

### Gabarits, données, scripts, documents
`gabarits/seance_revision.md`, `outils/mesures_revisions.py`, `exemples/revisions_demo/`, `exemples/demo_max/coffres/Révisions/`,
`scripts/pronote/`, `scripts/agenda/`, `scripts/windows/pronote/`, `scripts/windows/tache_revisions.ps1`,
`JOUR1_{PRONOTE,REVISIONS,SEANCES,AGENDA,COFFRE}.md` → `projets/revisions/{gabarits,outils,demo,scripts,docs}/`.

## Carte des dépendances (relevée par les imports)
- Le noyau générique dépendait du scolaire en 6 points : `regions/sante.py` et `regions/sommeil.py` (dates de
  `planif`), `regions/briefing.py` (contrôles), `jarvis.py` (commandes), `interface/service.py` (tâche), `interface/serveur_web.py` (route).
- Tout le reste du scolaire ne dépend que de lui-même et des interfaces publiques du noyau (journal, réglages, secrets,
  extracteurs, routeur, garde d'écriture, événements, machine).

## Avancement
Voir `ETAT_V5.md` (étapes A4.1 à A4.6).
