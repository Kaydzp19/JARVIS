EN COURS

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
| W2 départ vide, sauvegarde, export / import / tout effacer, hors ligne | à faire |
| W3 publication (seul `interface/` est servi, en-têtes, CSP, guide Vercel) | en partie (serveur de test et `vercel.json`) |
| W4 tests | en partie |
| W5 captures, relecture, README | à faire |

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

## Licence

**À décider.** Le propriétaire du dépôt a demandé la licence **MIT** ; à appliquer après sa confirmation (fichier `LICENSE`, mention dans
les README). Le moteur 3D inclus est sous licence MIT (fichier joint), compatible.
