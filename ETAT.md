# ÉTAT du prototype maximal (branche `prototype-max`)

> Fichier de reprise : si une session s'arrête, la suivante repart d'ici.
> Légende : ✅ fait et testé · 🧪 factice (faux modèle / fausses données) · 🔌 à brancher sur le PC ·
> ⏳ en cours · ⛔ bloqué

## Phases

| Phase | État | Contenu |
|---|---|---|
| 0 · Audit, branche, archive | ✅ | `prototype-max` créée depuis `marche-a1-coffre` ; cockpit du 25/11 archivé dans `archive/` ; l'interface vit dans `demo/` |
| 1 · Moteur pur + régions + tests croisés | ✅ | `noyau/regions/` (11 régions) ↔ `demo/moteur/` (JS) ; `tests_croises/` : 12 familles identiques à 1e-9 |

| 2 · Noyau A2/A4/A5/A6, banc, machine, événements | ⏳ | |
| 3 · Données de démo fictives | | |
| 4 · Démo web | | |
| 5 · Windows jour 1, docs, acceptation, Vercel | | |

## Audit (phase 0)

- `main` : marches 0 à 2 fusionnées (projets étanches, synapses).
- `marche-6-reve`, `prototype-1`, `vercel-demo`, `marche-7-interface` : étapes successives, toutes
  contenues dans `marche-a1-coffre` (la plus avancée, 64 commits, jamais poussée avant).
- `prototype-max` part de `marche-a1-coffre`.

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

## Factice (🧪) et à brancher sur le PC (🔌)

- 🧪 Modèle : faux modèle déterministe (aucun réseau). 🔌 Ollama + modèle local sur le PC.

## Réglages activables (feature flags) ajoutés

Tous dans `noyau/regions/commun.py` (REGLAGES) et `demo/moteur/commun.js`, testables dans le Laboratoire :
`epinglage`, `deux_sens`, `oubli` (0,02 / 0,01), `amygdale` + poids des facteurs, `severite_thalamus`,
`memoire_capacite` (3/5/9), `apprentissage_routeur`, `seuil_escalade`, `autonomie` (1 à 4),
`quota_ecritures`, `seuil_routine`, `nb_candidates` (3/5/10), `une_idee_par_projet`, `rejeu_renforce`,
`propositions_visibles_au_demarrage` (faux : sphère propre au repos).

## Bloqué

_(rien)_
