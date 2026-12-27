# L'interface de JARVIS (0.2, présentation V5.5)

Des pages sans framework : `index.html` charge tout, `app/build.rs` réunit les scripts. On n'écrit que dans ce dossier.

- `js/pont.js` : la page demande, l'application décide. `J.pont.appeler(nom, args)`, `J.pont.suivre(nom, args, suivi)`, `J.pont.ecouter(événement, fn)`.
- `js/noyau.js` : données, navigation (`#a-<fiche>/<onglet>`), boîte à outils `api`. `js/etat-briques.js` : ce qui est allumé, l'aide « ? ».
- `js/fiches.js` : les mini-apps de départ, des données. `js/sources.js` : ce qu'une brique peut montrer, lu dans le moteur.
- `js/entretien.js` : créer ou changer par une phrase, toujours avec un aperçu. `js/ia.js`, `js/dialogue.js`, `js/conversation.js` : parler. `js/annonces.js` : ce que le moteur dit de lui-même (routines, suivis, dictée).
- `widgets/coque-*.js` : Modèles, Connexions, Atelier, Catalogue, Suivis.

## Pour ajouter une page
1. `J.widget({ id, titre, aide, page: function (el, api) {} })` : un module, dans `widgets/`.
2. Une fiche dans `J.fichesDepart` : `{ id, nom, question, brique, app: { onglets: [{ id, nom, module, brique }] } }`.
   `brique` : l'id de la brique qui l'allume (ou une liste : une seule suffit). `entree: true` : une page toujours là, jamais un widget.
3. `J.aideDe.<fiche ou fiche/onglet> = { quoi, debut, phrases: [] }` : le « ? » de l'appli.
4. L'anglais de chaque phrase dans `langues/en*.json` (`JARVIS_MANQUE=fichier cargo test -p jarvis langue` écrit ce qui manque).

## Ce que les pages peuvent utiliser
- `J.brique(id)` → vrai si allumée ; `J.etatBriques()` → la liste du moteur ; `J.relireBriques()`.
- `J.atelierWidget` : fabriquer un widget sans phrase.
  - `.sources()` → `[{ id, nom, formes }]` (seulement les briques allumées) ; `.formes` → `[{ id, nom }]`.
  - `.brouillon(id?)` → `{ id, nom, question, taille, blocs: [{ type, titre, source }] }`, neuf ou tiré d'une fiche existante.
  - `.apercu(el, brouillon, taille)` dessine le widget tel qu'il sera, sans rien garder.
  - `.garder(brouillon)` → id de la fiche (créée ou changée, posée sur l'accueil) ; `.supprimer(id)` ; `.liste()` → les fiches faites par Kayd. Tout se défait avec « annule ».
- `J.dire(texte, ms)` : un avis court. `J.naviguer('#a-…')`. `J.parler('texte')` : ouvre la conversation, le texte est prêt à envoyer.
- `api.h`, `api.boutonConfirme`, `api.choixVue`, `api.surQuitter(fn)` (arrêter ses minuteries), `J.rafraichir()` (enregistre et redessine).
- `J.saisieEnCours()` : ne pas redessiner sous les doigts de Kayd. `document.hidden` : fenêtre réduite, on ne dessine rien.

## Essais
Dans `app/essais/` (jamais installés) : `faux-moteur.js` (un faux moteur, vide par défaut), `coque.js` (toutes les pages, tous les boutons, briques éteintes puis allumées) et `coque-gestes.js` (les gestes de Modèles, Connexions et Atelier). `node app/essais/coque.js` : une minute chacun.
