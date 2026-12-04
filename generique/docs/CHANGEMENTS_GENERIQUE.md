# Changements par rapport à la version d'origine (V7)

*English: [CHANGEMENTS_GENERIQUE.en.md](CHANGEMENTS_GENERIQUE.en.md)*

| Version d'origine | Version générique |
| --- | --- |
| Faite pour une personne, avec ses projets, ses sujets, ses services | **Vide** au départ ; tout se crée depuis l'application |
| Projets, cartes et réglages écrits dans le code | Tout est une **donnée** (JSON) validée par un schéma, exportable, importable |
| Réglages dans des fichiers | Chaque réglage dans l'interface : libellé, aide avec exemple, défaut, ↺ |
| Modules toujours présents | Registre de modules : un dossier par module, permissions montrées avant activation |
| Lecteurs et services réels | Faux lecteurs génériques et connecteur d'exemple ; un connecteur = un dossier |
| Textes en français dans le code | Français et anglais, tous les textes dans `interface/i18n/` |
| Un seul thème | Palette, densité, taille du texte, sphère, animations — avec garde de contraste |

**Gardé** : la page unique avec la sphère fixe et la conversation en bas, les pages ouvertes depuis les cartes,
le style sobre (pas de majuscules forcées, pas d'emoji, contraste 4,5, cibles de 44 px), le cerveau
(mémoire, journal, rêve de nuit, « À valider »), les 4 verrous des actions irréversibles.

**Retiré** : toute donnée personnelle (noms, matières, établissements, services, matériel, chemins), tous les connecteurs réels.

**Risque de divergence** : la version générique est une copie autonome (`generique/`). Une correction faite dans
la version d'origine n'arrive pas ici toute seule : voir `ETAT_GENERIQUE.md`.
