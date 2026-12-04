TERMINÉ

# État — JARVIS générique

Reprise : lire `docs/SPEC_GENERIQUE.md` (la demande, sans donnée personnelle), puis ce fichier.
Branche `generique` (créée depuis `prototype-v7`). Tout est dans `generique/`. PR vers `prototype-v7`.

## Lots

| Lot | État | Où |
| --- | --- | --- |
| G0 inventaire, généricité | fait | `tests/test_genericite.py` (mots interdits, chemins, secrets, courriels) |
| G1 projets étanches, registre, dossier de données, schémas, historique | fait | `noyau/`, `modules/`, `noyau/depot.py`, `lancer.py` |
| G2 accueil guidé, mode édition, widget sur mesure, 11 widgets de base | fait | `interface/js/accueil.js`, `pas_a_pas.js`, `base.js` |
| G3 projet vide ou par entretien (5 questions → « À valider »), page du projet | fait | `noyau/entretien.py`, `conversation.js`, `pages.js` |
| G4 assistants, modèles de sortie, 4 modèles neutres | fait | `noyau/modeles.py`, `garde.py` |
| G5 dépôt, faux lecteurs, traitements, planificateur | fait | `noyau/traitement.py`, `planificateur.py` |
| G6 imports CSV/JSON/ICS/Markdown, connecteurs, exemple-api | fait | `connecteurs/`, `docs/CREER_UN_CONNECTEUR.md` |
| G7 modules | fait en partie | voir « Ce qui reste en démo » |
| G8 aide, Simple / Avancé, glossaire, erreurs simples, conversation, apparence, FR / EN | fait | `i18n/`, `tests/test_simplicite.py` |
| G9 export / import, exemples, Réglages en 16 sections | fait | `noyau/operations.py`, `pages.js` |
| G10 test central et tests de simplicité | fait | `tests/navigateur/`, `tests/test_navigateur.py` |
| G11 captures, docs FR + EN | fait | `docs/`, `README.md`, `README.en.md` |

## G0 — inventaire des données personnelles de la version d'origine

Catégories trouvées dans la V7 et **non copiées** : prénom et pseudonyme, établissement et niveau scolaire,
matières, nom de l'assistant de relecture, services de notes scolaires, de sport, de santé, de courriel et d'IA,
matériel de l'ordinateur, chemins personnels, coffre de notes et agenda en ligne, ton d'adresse personnel.
La liste exacte des mots est dans `tests/test_genericite.py` ; le test échoue si l'un d'eux revient.
Copié tel quel (générique) : le moteur 3D (`interface/vendor/`, licence jointe), les polices, les jetons de style.
Tout le reste a été réécrit.

**Risque de divergence** : `generique/` est une copie autonome. Une correction faite dans la V7 (style, sphère,
sécurité) n'arrive pas ici toute seule ; à chaque correction de la V7, vérifier si elle concerne aussi `generique/`.

## Tests (tous verts en local et dans la CI : Linux, Windows, navigateur)

- Python : `python -m unittest discover -s generique/tests -t generique` — noyau, généricité, simplicité,
  langues, connecteurs, lanceur, **139 cas croisés Python ↔ JS** (validation, palette, rendu des modèles,
  traitement, planificateur, objectifs, intentions, entretien, widgets, opérations, rêve, garde).
- JavaScript : `node --test generique/tests/js/*.test.mjs`.
- Navigateur (`JARVIS_E2E=1`) : scénario central, simplicité, écrans aux 3 tailles en français et en anglais.

## Mesures du test central (depuis la version vide, uniquement l'interface)

| Étape | Clics |
| --- | --- |
| 1. projet « Étude » | 4 |
| 2. assistant de relecture | 4 |
| 3. modèle « Séance » (quiz de 8, fiche, explication, exercices) | 7 |
| 4. traitement complet | 9 |
| 5. dépôt + « Traiter maintenant » (couverture 100 %, 1 passage douteux signalé) | 2 |
| 6. calendrier ICS fictif + règle, séances de 60 min | 8 |
| 7. trois widgets sur mesure | 31 |
| 8. vérification (section du projet, pages des widgets) | 1 |
| 9. export → tout effacer → import : identique | 7 |
| **Total** | **73 clics, 19 saisies, 34 écrans d'assistant** |

Simplicité mesurée : premier widget sur mesure en **4 clics** depuis l'accueil vide (6 au plus) ;
**45 mots** au plus sur un écran d'assistant (60 au plus, 57 écrans mesurés) ; **7 étapes** au plus, résumé compris ;
Annuler, Rétablir, Réinitialiser et configuration invalide vérifiés dans le navigateur.

## Ce qui reste en démo

- Lecture des fichiers : faux lecteurs (texte lu tel quel ; « ?? » = passage douteux ; « [illisible] » = perdu).
- Assistants : « Essayer » montre un bac à sable fictif ; aucun modèle d'IA n'est appelé.
- Voix, mails, veille web, contrôle du PC : coquilles marquées « démo ».
- Connecteur `exemple-api` : fictif, sans réseau.
- Modules agenda, briefing, santé : leurs réglages et leurs cartes existent ; leur contenu vient seulement des
  données saisies ou importées.

## Non mesuré

- Sur un vrai iPhone et un vrai PC Windows (mesuré dans Chromium aux tailles 390×844, 1440×900, 1920×1080).
- Avec un vrai lecteur d'écran.
- L'aperçu en ligne (je ne peux pas déployer).

## Aperçu en ligne (Vercel)

Je ne peux pas déployer. À faire une fois : un **nouveau** projet Vercel sur ce dépôt, branche `generique`,
**Root Directory = `generique`** (le projet existant garde `demo`). `generique/vercel.json` redirige `/` vers `/interface/`.
Adresse d'aperçu attendue : celle que Vercel donne pour la branche `generique`.

## Licence à décider

Options courantes : **MIT** (très permissive, courte), **Apache 2.0** (permissive, protège sur les brevets),
**GPL v3** (les versions modifiées doivent rester libres), **AGPL v3** (idem, même pour un service en ligne).
Le moteur 3D inclus est sous licence MIT (fichier joint), compatible avec toutes ces options.
