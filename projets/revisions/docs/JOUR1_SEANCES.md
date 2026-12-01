# Jour 1 — la première vraie séance « Je veux réviser »

> Après `projets/revisions/docs/JOUR1_COFFRE.md`, `projets/revisions/docs/JOUR1_PRONOTE.md`, `projets/revisions/docs/JOUR1_AGENDA.md`. Sur le PC.

## 1. Voir le plan

```
python jarvis.py revisions cycle
```

Pour chaque séance : jour, heure, matière, chapitre, type (complète = 10 min quiz + 10 min lecture + 40 min
exercices ; ou quiz, lecture, exercices, rattrapage, dernière ligne droite la veille d'un contrôle) et **pourquoi**
(« contrôle dans 4 jours ; jamais révisé »…). La page Révisions (`?reel=1`) en montre le résumé.

Autonomie 2 (défaut) : JARVIS ajoute les séances ; les déplacements et suppressions t'attendent :
`python jarvis.py revisions revue` liste ce qui est « à valider », puis
`python jarvis.py revisions valider --id <id>`.

## 2. Préparer une note

La veille à 19 h et/ou 30 min avant (réglable), ou tout de suite :

```
python jarvis.py revisions preparer
```

Pour chaque séance proche, JARVIS construit lui-même la demande
« Je veux réviser : <chapitre> | Date : … | Contrôle … | Chapitres existants : [[…]] », prend **seulement**
les cours de ce chapitre dans le dossier de la matière, écrit la note section par section, la **vérifie**
(8 questions, barème sur 20, liens vers des chapitres qui existent…), régénère seulement la section fautive
(2 fois au plus), sinon n'écrit rien et te le dit. Si le cours manque : « il te manque le cours de … ».
Les calculs des corrigés sont refaits par le code ; s'il reste un doute, ⚠ dans l'index, jamais dans la note.

Avec `coffre_revisions_laboratoire=true`, la note arrive dans `<Matière>/_jarvis/` : ouvre-la dans Obsidian,
compare avec ce que tu faisais à la main. Quand c'est bon, passe le réglage à `false`.

## 3. Après la séance

Dans la page Révisions : **Fait** (puis facile / moyen / difficile) ou **Pas fait** (un rattrapage est proposé).
Ça règle les prochaines séances (oubli estimé, besoin).

## 4. L'Atelier

Onglet Atelier : pose une question sur tes cours ; chaque réponse cite le fichier et la ligne (ou la page,
ou la minute). Si ce n'est pas dans tes sources, il le dit. Résumé, plan, frise, glossaire, fiche, quiz,
carte mentale, « comme si j'avais 10 ans », comparaison de deux chapitres.

## 5. Automatiser (quand tout est vérifié)

```
powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\tache_revisions.ps1 -Appliquer
```

Toutes les 15 minutes : calendrier relu, Pronote à son rythme (3 h, ou avant une séance), planning, notes des
séances qui approchent. Sur la machine d'écriture seulement. `-Retirer` pour arrêter.
