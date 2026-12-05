TERMINÉ

# État — JARVIS générique, version web (vraiment vide)

Reprise : lire ce fichier. Branche `generique-web` (créée depuis `generique`), tout le travail est dans `generique/`
(plus la CI). PR vers `generique`. Ni `main` ni les branches `prototype-*` ne sont touchées.

But : mettre en ligne la version générique **sans aucune donnée**, ni personnelle ni de démonstration.
Tout reste dans le navigateur de la personne. Ce qui n'existe pas encore est marqué « pas encore disponible ici »,
avec la raison en une phrase.

## Lots

| Lot | État |
| --- | --- |
| W0 audit de ce qui est servi, retrait du bouton d'exemples | fait |
| W1 retrait de toutes les données de démo et des faux | fait |
| W2 départ vide, sauvegarde, export / import / tout effacer, hors ligne | fait |
| W3 publication (seul `interface/` est servi, en-têtes, CSP, guide Vercel) | fait |
| W4 tests | fait |
| W5 captures, relecture, README | fait |

## W0 — Audit de ce qui était servi (avant)

Avant, Vercel servait tout le dossier `generique/` (redirection `/` → `/interface/`) : le noyau Python, les tests,
les docs et les connecteurs étaient donc lisibles en ligne. Maintenant seul `interface/` est publié : les langues
(`interface/i18n/`), les modules (`interface/modules/`) et les schémas (`interface/donnees/`) y ont été déplacés.

Trouvé dans les fichiers servis, et retiré ou rendu honnête :

| Quoi | Où | Devenu |
| --- | --- | --- |
| Bouton « Charger des données d'exemple » et le projet d'exemple (projet, 2 widgets, un assistant) | `js/noyau/operations.js`, `noyau/operations.py`, Réglages « exemples », textes `exemple.*`, `exemples.*` | **supprimé** (décision du propriétaire du dépôt) |
| Badge « Démo » dans l'en-tête | `index.html`, `app.demo` | supprimé |
| Faux contenus pour « Essayer » (texte et faux fichier scanné) | `js/exemples_demo.js`, `demo.*` | supprimés |
| Faux lecteurs : PDF « scanné » (`%SCAN`), image et son « reconnus », `??` = passage douteux, `[illisible]` | `noyau/traitement.py` et `.js` | vrais lecteurs .txt .md .csv .json .ics ; PDF, image, son, diaporama, Word rangés et marqués « lecture pas encore disponible ici » |
| Quiz, fiche, exercices, glossaire et schéma « générés » à partir des phrases de la source | `noyau/modeles.py` et `.js` | gabarit vide « à compléter » (sections, consignes, ce qui est attendu) + texte source dessous |
| « Essayer » d'un assistant : réponse simulée en bac à sable | `js/pas_a_pas.js` | « Aucun modèle d'IA n'est branché dans la version web » |
| « Essayer » d'un traitement sur un faux fichier | `js/pas_a_pas.js` | essai sur un vrai fichier déposé dans le projet, sinon explication |
| Service fictif `exemple-api` (3 mesures inventées) | schéma `service.type`, `js/actions.js`, `js/formulaire.js`, Services | retiré de l'application ; carte « Services en ligne : pas encore disponible » ; le dossier `connecteurs/exemple-api` reste comme documentation pour développeurs (jamais publié) |
| Champs « Clé d'accès » et « Relire le fichier » d'un service (rien derrière) | schéma `service` | retirés |
| Coquilles « démo » voix, messages, veille web, contrôle de l'ordinateur, avec réglages simulés | `modules/*/module.json` | cartes « pas encore disponible dans la version web », aucun réglage, activation refusée |
| Modules agenda et briefing : réglages sans aucun effet | `modules/agenda`, `modules/briefing` | cartes « pas encore disponible » avec leur raison |
| Widget « Dépense IA » (0 € inventé, plafond) | `js/base.js`, `pages.js` | « pas encore disponible : aucune IA n'est branchée » |
| Widget « Système » (nombre de modules) | `js/base.js` | seulement ce que le navigateur sait : heure, langue, connexion, espace utilisé, stockage protégé |
| Réglages sans effet : heure de l'idée, heure et bornes du planificateur, rappel du planificateur | modules cerveau et planificateur | retirés |
| Réglages rendus réels : rêve automatique (à l'ouverture après l'heure choisie), idée du matin coupée ou non, durée du journal | `js/actions.js`, `js/base.js`, `js/etat.js` | branchés |
| Notifications (rien ne peut prévenir quand la page est fermée) | Réglages | carte « pas encore disponible » |
| Micro (« la voix n'est pas encore branchée ») | `index.html`, `conversation.js` | bouton retiré |
| Conversation présentée comme une IA | `index.html` | « Assistant intégré, sans IA » |
| Aperçu d'un modèle avec sujet et texte d'exemple | `js/pas_a_pas.js` | gabarit avec les variables `{sujet}` `{date}` visibles |
| Carte importmap en ligne (script dans la page) | `index.html` | retirée (import relatif dans `sphere.js`) : permet une CSP stricte sans script en ligne |
| Widget sur mesure sans valeur : zone vide | `js/base.js`, `pages.js` | « Pas encore de valeur » + quoi faire, selon la source |

Données de test : uniquement dans `tests/fixtures/` (cours en .txt, PDF fictif, agenda .ics, tableau .csv,
configuration de test pour les captures). Jamais publiées.

## W2 — Départ vide et sauvegarde

- Premier lancement : sphère, accueil vide, trois actions guidées. **Rien n'est écrit** dans le navigateur avant une
  action (la langue, le thème et le niveau Simple sont des valeurs par défaut en mémoire). Testé : localStorage vide,
  aucune base IndexedDB.
- Enregistrement : configuration et données dans `localStorage` ; fichiers non lus (PDF, images…) dans IndexedDB.
  À la première écriture, JARVIS demande au navigateur un **stockage protégé** (`navigator.storage.persist()`).
- Rappel sur l'accueil si le navigateur refuse cette protection ou si rien n'a jamais été exporté :
  « Vide ton navigateur et tout disparaît. Exporte ta configuration. »
- Réglages, « Sauvegarder et effacer » : **Exporter tout** (configuration + données + fichiers rangés, un seul fichier),
  Exporter la configuration seule, **Importer** (les deux formats), **Tout effacer** avec confirmation claire
  (retire aussi la clé du navigateur et la base des fichiers).
- Hors ligne après la première visite (service worker, `interface/sw.js`) : il ne garde que les fichiers de
  l'application, jamais les données.

## W3 — Publication

- `vercel.json` : `interface/` publié à la racine (simple copie dans `publie/`, aucun framework ; depuis la
  démo, `generique-demo/site/` est copié dans `/demo/` s'il existe, avec son propre stockage). En-têtes : `nosniff`,
  `no-referrer`, `Permissions-Policy` (caméra, micro, position… coupés), `X-Frame-Options: DENY`, et une CSP stricte
  (`default-src 'self'`, aucun script en ligne, aucune source extérieure).
- Le serveur des tests navigateur sert **seulement** `interface/` avec ces mêmes en-têtes.
- `tests/test_publication.py` liste ce qui est publié et échoue sur un fichier de test, de démo ou de données,
  un mot de démo ou de faux, une ressource extérieure, un script dans la page, ou un cache hors ligne incomplet.
- `tests/navigateur/web.mjs` échoue si une requête part vers un autre domaine au chargement.
- Titre « JARVIS », description et icône neutres ; aucun nom de personne.

### Mettre en ligne (même texte que `docs/METTRE_EN_LIGNE.md`)

Je ne déploie pas. À faire une fois, sur vercel.com :

1. Se connecter avec GitHub, **Add New…** → **Project**.
2. Importer **le dépôt GitHub de JARVIS** (celui qui contient ce dossier) dans un **nouveau** projet (ne pas modifier un projet existant), nom par exemple `jarvis-web`.
3. **Framework Preset** : **Other**.
4. **Root Directory** : **`generique`**.
5. Laisser Build, Output et Install tels quels (réglés par `generique/vercel.json`).
6. **Deploy**.
7. **Settings** → **Git** → **Production Branch** : **`generique-web`** → **Save**, puis **Redeploy** le dernier déploiement.
8. L'adresse est dans **Overview**, rubrique **Domains** (du type `jarvis-web.vercel.app`).

## W4 — Tests

Commande, depuis `generique/` :

- Python : `python -m unittest discover -s tests -t .` (dont `test_publication.py`, `test_genericite.py`, tests croisés Python ↔ JS) ;
- JavaScript : `node --test tests/js/*.test.mjs` ;
- navigateur : `JARVIS_E2E=1 python -m unittest tests.test_navigateur` (scénario central, simplicité, écrans, version web).

Ce que vérifie `tests/navigateur/web.mjs` : départ vide (localStorage et IndexedDB vides avant toute action),
aucune requête vers un autre domaine, chaque « pas encore disponible » avec sa raison, « Essayer » sans réponse
fictive, persistance après rechargement, Exporter tout → Tout effacer → Importer identique (fichier PDF compris),
ouverture hors ligne. Mesures du dernier passage : 60 fichiers dans le cache hors ligne ; scénario central
73 clics, 19 saisies ; premier widget en 4 clics.

CI verte sur Linux, Windows et navigateur.

## W5 — Captures et relecture

Captures (accueil vide, projet vide, widget sans valeur, « pas encore disponible », Réglages) en 390×844, 1440×900
et 1920×1080, en français et en anglais (`node tests/navigateur/ecrans.mjs <dossier>`) : 2 tours de relecture.
Corrigé : marge entre les rangées de widgets, avis passager qui cachait les cartes sur téléphone.
README français et anglais : ce que fait la version web, ce qui n'est pas disponible, aucun compte ni serveur,
données dans le navigateur.

## Non mesuré

- Un vrai iPhone et un vrai PC Windows (seulement émulés dans Chromium).
- Un lecteur d'écran réel.
- Le vrai déploiement Vercel (en-têtes servis en ligne) : à vérifier après la mise en ligne.
- La réponse de `navigator.storage.persist()` sur Safari et Firefox réels (le rappel d'export s'affiche si elle est refusée).

## Licence

**À décider.** Le propriétaire du dépôt a demandé la licence **MIT** ; à appliquer après sa confirmation (fichier `LICENSE`, mention dans
les README). Le moteur 3D inclus est sous licence MIT (fichier joint), compatible.
