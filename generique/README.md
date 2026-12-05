# JARVIS générique

Un assistant personnel que tu construis toi-même **depuis l'application** : tes projets, tes cartes
(widgets), tes assistants, tes modèles de notes, tes traitements de fichiers, ton planning. Aucun fichier à modifier.

*English version: [README.en.md](README.en.md).*

## La version web

- **Données fictives à la première ouverture** : 4 projets inventés (course à pied, espagnol, potager, lectures), notes
  reliées, objectifs, valeurs, planning. Signalées en haut (« Données fictives »). Aucune personne réelle.
  Réglages → « Tout effacer » : tu pars de zéro, et elles ne reviennent pas. (Adresse avec `?vide` : départ vide.)
- **Aucun compte, aucun serveur, aucun suivi** : la page ne contacte aucun autre site. Tout ce que tu crées reste
  **dans ton navigateur** (configuration, notes, fichiers rangés). Elle marche aussi hors ligne après la première visite.
- **Vider ton navigateur efface tout.** Réglages → « Sauvegarder et effacer » : « Exporter tout » (un fichier),
  « Importer », « Tout effacer ».
- **Ce qu'elle fait** : projets, widgets, assistants, modèles de notes, planning, conversation guidée ; lecture des
  fichiers .txt, .md, .csv, .json et .ics.
- **Pas encore disponible ici** (chaque carte dit pourquoi) : aucune IA n'est branchée (la conversation est un
  assistant intégré, sans IA) ; voix, messages, veille web, contrôle de l'ordinateur, agenda, briefing,
  notifications, services en ligne, dépense IA ; lecture des PDF, images, sons, diaporamas et documents Word
  (ils sont rangés tels quels).
- Mettre en ligne : [docs/METTRE_EN_LIGNE.md](docs/METTRE_EN_LIGNE.md).

## L'interface

- **La sphère au centre, jamais recouverte.** Sur PC : 3 widgets à gauche, 3 à droite, tout sans défiler.
  Sur téléphone : la sphère en haut, grande puis petite, les widgets défilent dessous.
- **Un widget devient une page** : clic, la sphère se fait bande, la carte s'agrandit. Échap : retour à l'identique.
- **Explorer la sphère** : un neurone par note, un filament par lien. Fiche, liens, recherche, liste accessible.
- **Hologrammes** : « montre mes notes » affiche une scène en points lumineux, à épingler sur l'accueil.
- Qualité automatique (3 niveaux), mouvement réduit respecté. Détails : [docs/INTERFACE.md](docs/INTERFACE.md).

## Essayer en 1 minute

- **Dans le navigateur** (rien à installer) : ouvre `interface/index.html` servi par n'importe quel petit serveur web,
  ou l'adresse en ligne (voir `docs/METTRE_EN_LIGNE.md`). Tout est enregistré dans ton navigateur.
- **Sur ton ordinateur** (Mac, Windows ou Linux, Python 3.10 ou plus) :

```bash
python lancer.py
```

Les réglages et les données vont dans ton dossier personnel (`~/.jarvis-generique`), jamais dans ce dépôt.
Un fichier par projet, une sauvegarde automatique avant chaque changement, l'historique des 20 derniers changements.

## Ce que tu peux faire

| Tu veux… | Où |
| --- | --- |
| Créer un projet (seul, ou en répondant à 5 questions) | Accueil → « Créer un projet » |
| Ajouter une carte (8 types, 6 sources) | Accueil → « Ajouter des widgets » → « Créer un widget sur mesure » |
| Créer un assistant, un modèle de note, un traitement | Page du projet → « Créer » dans la bonne liste |
| Planifier des séances dans tes créneaux libres | Page du projet → Planning |
| Changer le nom, les couleurs, la taille du texte, la langue | Réglages |
| Demander par écrit | Conversation en bas : « Ajoute un widget qui affiche mes pages lues » |

Chaque réglage a une aide d'une phrase avec un exemple, une valeur par défaut et un bouton ↺ pour revenir en arrière.
« Annuler » et « Rétablir » sont toujours en haut des pages.

## Guides

- [Premiers pas](docs/PREMIERS_PAS.md)
- [Personnaliser](docs/PERSONNALISER.md)
- [Recréer un projet complet, pas à pas](docs/RECREER_UN_PROJET.md)
- [Créer un connecteur](docs/CREER_UN_CONNECTEUR.md)
- [L'interface](docs/INTERFACE.md)
- [Scènes d'hologramme (format pour une IA)](docs/SCENES_IA.md)
- [Changements par rapport à la version d'origine](docs/CHANGEMENTS_GENERIQUE.md)

## Pour les développeurs

```bash
python -m unittest discover -s tests -t .
```

```bash
node --test tests/js/*.test.mjs
```

Tests dans un navigateur (Playwright requis) : `JARVIS_E2E=1 python -m unittest tests.test_navigateur`.

- `noyau/` : la logique en Python (schémas, opérations, traitement, planificateur, objectifs, conversation…) ;
  `interface/js/noyau/` : son jumeau JavaScript, vérifié par `tests/test_croises.py` (mêmes résultats exacts).
- `interface/donnees/schemas.json` : tous les réglages (type, défaut, exemple, niveau Simple / Avancé). `interface/donnees/editeurs.json` : les assistants pas à pas.
- `interface/modules/<id>/module.json` : un module = un dossier (permissions, réglages, widgets). `connecteurs/<nom>/` : un connecteur = un dossier.
- `interface/i18n/fr.json`, `interface/i18n/en.json` : tous les textes. Aucun texte écrit en dur (vérifié par les tests).

Seul `interface/` est publié en ligne (vérifié par `tests/test_publication.py`).

Licence : à décider (voir `ETAT_WEB.md`).
