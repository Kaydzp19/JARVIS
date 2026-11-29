# Jour 1 — tester la lecture de TES révisions (sur le PC)

> Le but : mesurer pour de vrai ce que la démo ne peut que simuler. Lis le manuscrit le mieux possible,
> ne JAMAIS se tromper en silence, et voir quel levier aide vraiment avec ton écriture.
> Tout reste sur ta machine (dossier `~/.jarvis` et ton coffre). Rien de cela ne va dans le dépôt GitHub.

## Ce qu'il te faut (30 minutes de préparation)

- **5 pages manuscrites réelles** d'un même cours (photo à plat, bien éclairée, page entière, haute résolution :
  pas d'ombre de la main, pas de flou, le téléphone parallèle à la feuille) ;
- **1 enregistrement de 10 minutes** du même cours ;
- **1 PDF scanné** (sans texte sélectionnable) du même cours ;
- pour la mesure : la **vérité** de 2 pages manuscrites, tapée par toi une fois (`page1.txt`, `page2.txt`).

## Étapes

1. Outils installés : `scripts\windows\installer_outils.ps1 -Appliquer` (Tesseract français, faster-whisper,
   modèle de vision). Vérifie avec `python jarvis.py tests`.
2. Le coffre de révisions branché : `python jarvis.py coffre brancher Révisions <dossier du coffre>`.
3. Tes abréviations, une fois : `python jarvis.py manuscrit abreviation Révisions ds dans` (une ligne par abréviation).
4. Dépose les 7 fichiers dans `00_Depot\<Matière>\<Chapitre>\` du coffre, puis
   `python jarvis.py depot traiter Révisions`. Note le **temps** (montre en main) pour chaque type de fichier.
5. Pour chaque document : ouvre la **Transcription** et le **Restructuré** dans Obsidian (`_jarvis\Revisions\...`).
   Vérifie la **couverture** (rapport de la commande : 100 % attendu) et la liste « Éléments non intégrés ».
6. **Taux d'erreur** sur les 2 pages dont tu as tapé la vérité :
   `python jarvis.py manuscrit mesurer Révisions "<chemin de la transcription>.md" page1.txt`
   Note : erreurs, erreurs **silencieuses** (les pires : un mot faux sans ⚠), passages ⚠.
7. **Avec et sans chaque levier** : dans `%USERPROFILE%\.jarvis\reglages.local`, désactive un levier
   (ex. `lev_lectures_multiples=false`), supprime l'entrée du document dans la base (ou dépose une copie renommée),
   relance l'étape 4 puis la mesure 6. Recommence pour chacun des 7 leviers.
8. **Relecture** : corrige les ⚠ (dans Obsidian, directement dans la ligne), puis `python jarvis.py depot verifier Révisions` :
   tes corrections entrent dans ton dictionnaire personnel, la mise à jour du Restructuré t'est proposée.
9. Recommence 4 à 6 sur **une nouvelle page** : le taux d'erreur doit baisser grâce au dictionnaire.
10. Le « modèle plus fort » pour les morceaux incertains : seulement si tu le veux,
    `python jarvis.py manuscrit autoriser Révisions Biologie` (révocable avec `retirer`).

## Le tableau à remplir

| Mesure | Sans levier | 7 leviers | Sans préparation | Sans contexte | Sans recoupement | Sans 2 passes | Sans lectures multiples | Sans dictionnaire | Sans modèle fort |
|---|---|---|---|---|---|---|---|---|---|
| Taux d'erreur (pages 1-2) | | | | | | | | | |
| Erreurs silencieuses | | | | | | | | | |
| Passages ⚠ | | | | | | | | | |
| Temps par page | | | | | | | | | |
| Couverture | 100 % | 100 % | | | | | | | |

Repère de la démo (lecteurs FAUX, page fictive de 45 mots) : 31 % d'erreurs sans levier dont 4 silencieuses ;
9 % avec les 7 leviers, 0 silencieuse. Tes vrais chiffres remplaceront ceux-là.

## Pour plus tard

`python jarvis.py manuscrit exporter Révisions <dossier>` produit les paires « morceau d'image / bon texte »
de tes corrections : de quoi entraîner un jour un lecteur de TON écriture (pas encore construit).
