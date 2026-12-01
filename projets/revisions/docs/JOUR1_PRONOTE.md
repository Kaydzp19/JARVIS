# Jour 1 — Pronote en vrai (lecture seule)

> Sur le PC, après `projets/revisions/docs/JOUR1_COFFRE.md`. Claude Code (web) n'a aucun accès à ton compte Pronote.
> JARVIS **lit** Pronote, ne peut rien y écrire, et tes notes, moyennes, appréciations et absences restent sur
> ton PC : jamais vers un modèle cloud, jamais dans un événement de calendrier.

## 1. Installer et se connecter

1. `powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\installer.ps1`
2. Connexion par QR code : suis `projets\revisions\scripts\pronote\connexion_qr.md` (10 minutes).

## 2. Le vrai test de lecture

```
powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\tester.ps1
```

Le rapport (`%USERPROFILE%\.jarvis\pronote\rapport-test.txt`) n'affiche **que des nombres** : combien de devoirs,
de contrôles, de notes, de cours (dont annulés), de contenus de cours, de pièces jointes… Chaque ✗ vient avec
la cause probable et quoi faire. Vérifie à l'œil que les nombres sont plausibles.

À savoir : Pronote ne donne pas « les contrôles à venir » tels quels. JARVIS les déduit des cours marqués
« devoir » dans le cahier de textes et des devoirs qui annoncent un DS/une interro (⚠ à vérifier). Le type
d'épreuve n'est jamais inventé : JARVIS te le demandera **une fois** par matière.

## 3. Première synchro

```
powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\tester.ps1 -Synchro
```

Elle remplit la base locale `%USERPROFILE%\.jarvis\pronote\pronote.db` (avec la date de synchro et l'historique).
Ensuite, dans `reglages.local` : `pronote_mode=REEL`. Le rythme : toutes les 3 h, plus une avant chaque séance ;
si Pronote ne répond pas, JARVIS continue avec les dernières données (⚠ daté) et attend avant de réessayer.

## 4. Pièces jointes et contenus de cours

Ils sont déposés dans la boîte `00_Depot/<Matière>/<Chapitre>/` de ton coffre (sauvegarde vérifiée avant), ou
`00_Depot/<Matière>/À trier/` avec un ⚠ quand le chapitre est deviné d'après la date. Le Réviseur les traite
ensuite comme tes autres dépôts.

## 5. Option : une lecture rejouable

`tester.ps1 -Enregistrer` garde une lecture complète dans `%USERPROFILE%\.jarvis\pronote\enregistrements\`
(données réelles : elle reste sur ton PC) ; elle permet de rejouer un problème sans re-solliciter Pronote.
