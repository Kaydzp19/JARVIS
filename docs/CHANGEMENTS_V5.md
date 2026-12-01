# Ce qui change dans JARVIS V5 (en français simple)

## 1. Retour à l'interface sobre, en plus lisible
- On revient à l'écran d'avant : **la sphère de notes et de liens au centre**, la conversation à gauche, les widgets à
  droite, l'onde audio en bas. Sur iPhone : la sphère en haut, puis la conversation, puis les widgets.
- **Style sobre** : fond très sombre, bleu-cyan discret au repos, orange seulement quand JARVIS cherche, jaune pour les
  alertes. **Plus aucune lueur, aucun cadre brillant, aucun effet de verre.**
- **Plus grand et plus contrasté** : texte d'au moins 16 px (titres au moins 20 px), contraste suffisant partout,
  boutons d'au moins 44 px, rien ne dépasse sur iPhone, au plus 7 éléments par colonne.
- **Aucun emoji** : les anciens pictogrammes sont remplacés par de fines icônes monochromes ; le signe d'incertitude
  s'affiche avec une icône et les mots « à vérifier ».
- **Mots simples** partout (« à vérifier », « lien entre notes », « protection des notes »…) ; les noms techniques ne
  restent que dans le Laboratoire.
- **Navigation générale** : Sphère, Mémoire, Rêve, Laboratoire, Journal, Réglages, et une liste **Projets**.
  Rien de scolaire dans cette navigation : le projet Révisions s'ouvre depuis « Projets », dans un panneau à côté de
  la sphère (qui reste visible).
- Widgets à droite : Planification, Système, Dépense IA, À valider, **Forme du jour**, Journal.
- Tout cela est vérifié automatiquement sur chaque page, sur ordinateur et sur iPhone (`interface.test_v5_page`,
  `noyau/test_v5_interface.py`).

## Captures
Avant / après, sur ordinateur et iPhone : `docs/captures/v5/` (`avant-*.jpg`, `apres-*.jpg`).

## 2. Le projet Révisions séparé (lot 2)

- Tout ce qui touche aux révisions vit dans `projets/revisions/` (code, tests, gabarits, scripts, guides JOUR1) et
  `demo/projets/revisions/` (page, jumeaux JS, données fictives, tests navigateur).
- Le noyau le branche par une prise générique (`noyau/paquets.py` + `projets/revisions/projet.json`) : commandes
  `revisions`, `depot`, `manuscrit` (mêmes options), tâche du service, réaction au réveil, route `/api/revisions/etat`,
  contribution au briefing, widget « Notes et prochains contrôles ».
- La démo générale charge l'extension du projet à la demande (`demo/js/extensions.js`) : scènes, scénarios, cartes du
  Laboratoire, routes de conversation.
- Garde-fous : `noyau/test_separation.py`. Mode d'emploi : `docs/PROJETS.md`. Inventaire : `docs/SEPARATION_REVISIONS.md`.

