# Recréer un projet complet, pas à pas

*English: [RECREER_UN_PROJET.en.md](RECREER_UN_PROJET.en.md)*

Cet exemple part de la version **vide** et n'utilise que l'interface. C'est exactement le parcours du test central
(`tests/navigateur/scenario_central.mjs`) : il passe à chaque modification du code.
Fichiers fictifs utilisés : `tests/donnees/cours_fictif.pdf`, `agenda_fictif.ics`, `progression.csv`.

Mesure du test : **73 clics, 19 saisies, 34 écrans** pour tout le parcours (9 étapes ci-dessous).

## 1. Le projet « Étude » (4 clics)

Accueil → « Créer un projet » → « Le créer moi-même » → nom « Étude » → « Aller au résumé » → « Enregistrer ».
La page du projet s'ouvre.

## 2. L'assistant « Réviseur » (4 clics)

Page du projet → Assistants → « Créer » → nom « Réviseur » → « Suivant » → consigne
« Transforme chaque cours en séance de travail claire. » → « Aller au résumé » → « Enregistrer ».
Il est en lecture seule : ses notes passeront par « À valider ».

## 3. Le modèle « Séance » (7 clics)

Modèles de sortie → « Créer » → nom « Séance » → « Suivant » → première partie : Quiz, 8 éléments →
« Ajouter une partie » trois fois : Fiche, Explication, Exercices → « Aller au résumé » → « Enregistrer ».

## 4. Le traitement (9 clics)

Traitements → « Créer » → nom « Dépôt des cours » → « Suivant » (déclencheur : dépôt d'un fichier) → « Suivant » →
cocher « Classer » et « Remettre en forme » (en plus d'extraire, vérifier, valider, ranger) → « Suivant » → « Suivant » →
assistant « Réviseur », modèle « Séance » → « Aller au résumé » (seuil de confiance : 0,8) → « Enregistrer ».

## 5. Déposer et traiter (2 clics)

Dépôt → « Choisir des fichiers » → `cours_fictif.pdf` → « Traiter maintenant ».
Résultat : la note suit le modèle (Quiz de 8, Fiche, Explication, Exercices), couverture 100 %, **1 passage douteux**
signalé. Elle attend dans « À valider » : on ne relit que le passage douteux.

## 6. Le planning (8 clics)

Planning → « Importer un calendrier » → nom « Agenda fictif » → « Suivant » → « Choisir un fichier » → `agenda_fictif.ics` →
« Aller au résumé » → « Enregistrer » → « Créer une règle » → nom « Séances » → « Aller au résumé » → « Enregistrer ».
Trois séances de 60 minutes sont placées dans les créneaux libres. Déplacer une séance à la main est respecté ensuite.

## 7. Trois cartes sur mesure (31 clics)

Widgets → « Créer » → « Créer un widget sur mesure », puis :

| Titre | Type | Source | Valeur |
| --- | --- | --- | --- |
| Prochaine séance | Un texte | Un module | `prochaine` |
| Notes à valider | Un nombre | Un module | `a_valider` |
| Progression | Une courbe | Un fichier | `progression.csv` |

## 8. Vérifier

Les trois cartes sont dans la section « Étude » de l'accueil ; chacune ouvre sa page (la courbe est dessinée).

## 9. Exporter, effacer, réimporter (7 clics)

Réglages → « Exporter et importer » → « Exporter ma configuration » → « Tout effacer » (confirmé) → « Importer une configuration ».
La configuration est **identique**, au caractère près.
