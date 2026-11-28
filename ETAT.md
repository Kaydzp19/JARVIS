# ÉTAT du prototype maximal (branche `prototype-max`)

> Fichier de reprise : si une session s'arrête, la suivante repart d'ici.
> Légende : ✅ fait et testé · 🧪 factice (faux modèle / fausses données) · 🔌 à brancher sur le PC ·
> ⏳ en cours · ⛔ bloqué

## Phases

| Phase | État | Contenu |
|---|---|---|
| 0 · Audit, branche, archive | ✅ | `prototype-max` créée depuis `marche-a1-coffre` ; cockpit du 25/11 archivé dans `archive/` ; l'interface vit dans `demo/` |
| 1 · Moteur pur + régions + tests croisés | ✅ | `noyau/regions/` (11 régions) ↔ `demo/moteur/` (JS) ; `tests_croises/` : 13 familles identiques à 1e-9 |
| 2 · Noyau A2/A4/A5/A6, banc, machine, événements | ✅ | voir le détail ci-dessous |
| 3 · Données de démo fictives | ✅ | `exemples/demo_max/` : Atelier 30, Veille 27, Coach 27 notes + 42 imports ; coffres Obsidian générés ; `demo/donnees/demo.json` (86 Ko) ; 6 mois rejoués (547 demandes, nuits, dépenses) ; 3 propositions, 2 idées refusées |
| 4 · Démo web | | |
| 5 · Windows jour 1, docs, acceptation, Vercel | | |

## Audit (phase 0)

- `main` : marches 0 à 2 fusionnées (projets étanches, synapses).
- `marche-6-reve`, `prototype-1`, `vercel-demo`, `marche-7-interface` : étapes successives, toutes
  contenues dans `marche-a1-coffre` (la plus avancée, 64 commits, jamais poussée avant).
- `prototype-max` part de `marche-a1-coffre`.

## Phase 2 en détail

| Morceau | Fichiers | Tests |
|---|---|---|
| Contrat d'événements unique (9 types) | `demo/contrat/evenements.json`, `noyau/evenements.py`, `demo/moteur/evenements.js` | `noyau/test_evenements.py`, `demo/tests/evenements.test.mjs` (mêmes exemples) |
| A2 routeur à 6 niveaux | `noyau/routeur_modeles.py` (budget du mois bloquant à 100 %, quotas par jour `quota_niveau_N`, une escalade, scores appris) | `noyau/test_routeur_modeles.py` |
| A4 ingestion → quarantaine | `noyau/ingestion.py`, `jarvis importer`, `exemples/imports/` (fictifs) | `noyau/test_ingestion.py` |
| A5 orchestrateur | `noyau/regions/orchestrateur.py` ↔ `demo/moteur/orchestrateur.js` (pur) ; `noyau/cerveau.py` (sur disque) | tests croisés « orchestrateur », `noyau/test_cerveau.py` |
| A6 nuit complète | `noyau/nuit_complete.py`, `jarvis dormir --nuit` / `--accelere 30` | `noyau/test_nuit_complete.py` |
| Banc de 30 scénarios | `demo/banc/scenarios.json`, `noyau/banc.py` ↔ `demo/moteur/banc.js` | `noyau/test_banc.py`, `demo/tests/banc.test.mjs` |
| Module machine | `modules/machine/` (psutil / pynvml facultatifs) | `noyau/test_module_machine.py` |
| Mode RÉEL | `/api/flux`, `/api/cerveau`, `/api/machine`, `/api/routeur` | `interface/test_serveur_flux.py` |

Suite complète : 321 tests Python OK (1 sauté : E2E, avec JARVIS_E2E=1) ; 8 fichiers de tests JS OK.

## Phase 3 en détail

- Source écrite à la main : `exemples/demo_max/{atelier,veille,coach}.txt` + `imports.py` (tout FICTIF).
- `python3 exemples/demo_max/generer.py` (6 s, déterministe) écrit `exemples/demo_max/coffres/<Projet>/`
  (front matter id/projet/origine/importance/sensible ; imports dans `_jarvis/quarantaine/`, synthèses
  d'agents dans `_jarvis/notes/`, propositions et idées refusées dans `_jarvis/`) et `demo/donnees/demo.json`.
- Historique : chaque jour du 1er juin au 27 novembre, 0 à 2 questions par projet + une grosse tâche par
  mois, jouées par l'orchestrateur pur ; la nuit applique la plasticité. Budget de novembre : 3,08 €
  (sous 50 %). Les chiffres de tous les écrans viennent de ce seul fichier.
- Test : `noyau/test_donnees_demo.py` (tailles, liens, étanchéité, historique, aucun secret, déterminisme).

## Décisions prudentes prises seul

- Le cockpit déployé le 25/11 (`interface/sphere` + `vercel-demo`) est copié dans
  `archive/cockpit-25-11/` ; le tout premier cockpit à 4 écrans est récupéré de l'historique dans
  `archive/cockpit-4-ecrans/`. Le code vivant de l'interface est déplacé dans `demo/` : UN SEUL
  code sert la démo Vercel (hors ligne) et le mode réel (servi par `python3 jarvis.py cockpit`).
- Three.js 0.160.0 et les polices Rajdhani / JetBrains Mono sont embarqués (`demo/vendor`,
  `demo/polices`, licences MIT et SIL OFL jointes). Aucun CDN.
- Hors de `127.0.0.1` (Vercel, fichier ouvert directement), le cockpit passe seul en mode démo.
- Moteur pur : toutes les règles (synapses, notation, propagation, amygdale, thalamus, garde,
  routeur, rêve…) sont des fonctions sans base de données, écrites deux fois (Python et JS) et
  vérifiées identiques par les tests croisés (`python3 -m noyau.regions.croises` régénère les attendus).
- Faux modèle unique `faux-fnv-v2` (hachage FNV-1a, 256 dimensions) : le hachage BLAKE2 de la
  marche A1 n'existe pas dans les navigateurs ; changé dans mon propre code (marche A1, non fusionnée).
- Le rêve n'utilise jamais une note sensible ni une note en quarantaine (prudence).
- Une tâche sensible trop difficile pour la journée est bloquée (« le gros modèle local ne tourne
  que la nuit ») plutôt qu'envoyée au cloud.
- Routeur : quand aucun niveau n'a encore fait ses preuves, il essaie le MOINS cher qui n'a pas
  échoué (avant : le plus cher permis, trop coûteux).
- Le nouveau routeur (`routeur_modeles.py`) et le nouvel orchestrateur s'AJOUTENT : l'ancien
  `routeur_ia.py`, `orchestrateur.py` et `sommeil.py` restent en place, inchangés (règle : ne pas
  réécrire l'existant). La nuit complète appelle `sommeil.dormir` projet par projet.
- Imports : rangés dans `_jarvis/quarantaine/` (paramètre `sous_dossier` ajouté à `creer_note`) ;
  les secrets sont masqués et la note marquée sensible ; mots de santé, banque… → sensible.
- Le 5e outil MCP `recevoir` est derrière le réglage `mcp_recevoir` (désactivé) : par défaut le
  corps calleux garde ses 4 messages.
- Une note sans origine connue est traitée comme écrite par Kayd (la plus protégée).
- Sauvegardes : 7 emplacements tournants réécrits (`~/.jarvis/sauvegardes/emplacement-N/`) plutôt
  que supprimer les anciennes : le garde-fou « le noyau ne supprime jamais » reste intact.
- Données de démo : les propositions produites pendant les 6 mois rejoués sont comptées comme
  « traitées par Kayd » (51) ; seules 3 propositions choisies restent en attente.
- Proposition d'un agent sur une note de Kayd : devient une NOTE proposée (« Modifier « X » »),
  jamais un remplacement automatique du texte.

## Factice (🧪) et à brancher sur le PC (🔌)

- 🧪 Modèle : faux modèle déterministe (aucun réseau). 🔌 Ollama + modèle local sur le PC.
- 🧪 Exécutants des niveaux 2 à 6 : faux, déterministes (`FauxExecutant`). 🔌 Ollama 7-8 B / 14 B /
  ~30 B, abonnement Claude, API Claude (clé dans `~/.jarvis/reglages.local`).
- 🧪 Machine en mode DÉMO : valeurs fictives du PC cible. 🔌 `pip install psutil nvidia-ml-py` sur le PC.
- 🔌 Imports réels : déposer ses exports Claude / ChatGPT, puis `jarvis importer <projet> <source> <fichier>`.
- 🔌 Nuit réelle : tâche Windows de réveil à 23:55 + `jarvis dormir --nuit` (phase 5).

## Réglages activables (feature flags) ajoutés

Tous dans `noyau/regions/commun.py` (REGLAGES) et `demo/moteur/commun.js`, testables dans le Laboratoire :
`epinglage`, `deux_sens`, `oubli` (0,02 / 0,01), `amygdale` + poids des facteurs, `severite_thalamus`,
`memoire_capacite` (3/5/9), `apprentissage_routeur`, `seuil_escalade`, `autonomie` (1 à 4),
`quota_ecritures`, `seuil_routine`, `nb_candidates` (3/5/10), `une_idee_par_projet`, `rejeu_renforce`,
`propositions_visibles_au_demarrage` (faux : sphère propre au repos).
Dans `~/.jarvis/reglages.local` : `mcp_recevoir` (faux), `quota_niveau_1` … `quota_niveau_6` (0 = illimité).

## Bloqué

_(rien)_
