# JARVIS · Prototype HUD (V5)

L'écran d'accueil de JARVIS : la sphère au centre, des widgets autour, une barre pour demander.
C'est une **démo web** : du HTML, du CSS et du JavaScript, sans outil à installer.
Toutes les données sont **inventées**, il n'y a **pas d'IA** et rien ne sort du navigateur.
PC seulement : 1440 × 900 et 1920 × 1080.

## L'idée

1. **Je jette un œil, je sais.** Chaque widget répond à une question.
2. **Je clique, j'entre.** Le widget s'agrandit et devient sa mini-app. Échap ou Fermer : retour.
3. **Je demande, ça change.** Une phrase, un aperçu, mon accord. « annule » revient en arrière.

## Les 13 mini-apps

| Mini-app | Question | Dedans |
|---|---|---|
| Journée | C'est quoi la suite ? | Aujourd'hui, Tâches, Minuteurs, Météo, Carte, Réveil |
| Forme | Je fais quoi aujourd'hui ? | Aujourd'hui, Corps, Progrès, Séances |
| Contrôle | Qu'est-ce qui m'attend ? | À valider, Journal, Changements |
| Mails | Quoi d'urgent ? | Lecture seule |
| Révisions | Prochain contrôle ? | Prochain contrôle, Réviser, Planning |
| Nuit | Quelle idée ce matin ? | Ce matin, Mes idées, J'ai appris |
| Mémoire | Qu'est-ce qui est entré ? | Notes, Documents, Contexte, Mon dossier, Sphère et vues |
| Veille | Quoi de neuf ? | Sources (X et YouTube), Sujets, Articles, Mes posts X |
| Carnet | Mon bilan est-il fait ? | Bilans, Réflexion |
| Maxxing | Où j'avance ? | Radar, Objectifs |
| Entreprise | Qui travaille ? | En direct, Équipe, Projets, Développeur, Images, Business, Budget |
| Trading | Mes règles tiennent-elles ? | Papier seulement |
| Machine | Mon PC va-t-il bien ? | État, Détails, Connexions, Entretien, Laboratoire |

Chaque projet que tu crées a en plus **son** widget et **sa** mini-app.
Où est passée chaque fonction de la V4 bis : `docs/INVENTAIRE_V5.md`.

## Les phrases à essayer

| Phrase | Résultat |
|---|---|
| `crée un projet Vente en ligne` | Un widget et une mini-app : où ça en est, ce qu'il reste à faire, les notes |
| `ajoute un suivi des dépenses à Vente en ligne` | Un bloc de plus dans la mini-app |
| `fais-moi un widget Révisions avec les jours avant le contrôle` | Le widget montre cette donnée |
| `fais-moi un widget Pas du jour` | Un widget qui suit un nombre |
| `mets Forme en grand, en haut` | Taille et place |
| `enlève la météo`, puis `remets-la` | Un bloc ou un widget |
| `renomme Potager du balcon en Jardin` | Le nom change partout |
| `supprime le projet Site vitrine` | À la corbeille, annulable |
| `texte plus grand` | Apparence |
| `annule` | Le dernier changement, puis celui d'avant |
| `ouvre les réglages` | Noms, effets, sauvegarde |

Les fautes courantes passent. Une phrase non comprise : JARVIS le dit et propose des exemples cliquables.
Dans une mini-app, « ajoute une tâche » ou « ajoute une jauge » vise la mini-app ouverte.
Les autres commandes (notes, minuteurs, hologrammes, scénarios d'agents) sont dans l'aide « ? ».

JARVIS ne touche **jamais** aux verrous, aux permissions, au réseau, à Stop, ni à la sphère.

## Clavier

`/` ou une lettre : écrire à JARVIS. Échap : fermer. Flèches ou molette : page suivante de widgets.
Dans la Mémoire : `Ctrl+O` ouvre une note, `[[` propose un lien. Tout s'enregistre seul.

## Changer un widget dans le code

Un widget est une **fiche** : des données, pas du code. Format et exemples : `docs/FICHES.md`.
Les fiches de départ sont dans `js/fiches.js`, les données dans `js/sources.js`, les briques dans `js/briques.js`.

## Le bus d'activité : la sphère réagit

Tous les modules préviennent la sphère avec **une** fonction : `JARVIS.activite.emettre('type', { … })`.
Les types (dans `js/activite.js`, une ligne chacun) :

| Type | Ce que fait la sphère |
|------|-----------------------|
| `saisie` | Tu tapes : elle écoute (contraction, halo plus fort) |
| `question` | Message envoyé : recherche, puis connexions orange |
| `reponse`, `mot`, `fin-reponse` | Elle parle : une pulsation par mot ; l'orange s'éteint 9 s après |
| `note-creee`, `note-supprimee`, `note-modifiee` | Un neurone naît, se dissout, ou brille |
| `tache-cochee`, `valider` | Éclair bleu court |
| `bilan`, `seance`, `trade` | Impulsion douce |
| `module` | Un module s'ouvre (ou une carte est survolée) : sa zone s'allume 0,6 s |
| `alerte` | Halo jaune |
| `action`, `calme` | État Action, puis retour à la respiration lente |

Les **connexions orange** (sans IA) : les mots de ta question sont cherchés dans les notes
(titre 3 points, étiquette 2, texte 1), puis la recherche suit les liens (3 sauts au plus, 12 notes au plus).

## Qualité de la sphère

4 niveaux : **Pleine**, **Normale**, **Légère**, **Minimale** (moins de points, moins de filaments).
En **Auto** (le réglage par défaut), JARVIS mesure les images par seconde : si ça rame 2 secondes de suite,
il descend d'un niveau ; il ne remonte qu'après un long moment fluide (et attend plus s'il hésite).
« ouvre les réglages » → Effets → Qualité de la sphère : Auto, Légère ou Pleine.
Avec « réduire les animations » dans Windows, la sphère reste immobile.

## Modèles de visuels et Galerie

- 16 modèles (anneau de jauges, demi-cadran, courbe en filament, barres 3D, radar, réseau en grappes,
  organigramme, schéma assemblable, ville de nuit, galaxie à orbites, tête filaire, calendrier de chaleur,
  frise d'étapes, flux de rangement), un fichier chacun dans `js/modeles/`.
- Les mêmes gestes partout : glisser pour tourner, molette pour zoomer, clic pour la fiche ;
  en bas : Filtre, Temps, Éclater / Assembler, Réinitialiser.
- **Galerie** : commande `galerie`. Cliquer une tuile ouvre le modèle en grand.
- `hologramme : n'importe quoi` : JARVIS lit les mots et choisit le modèle (moins de 100 ms).
  S'il ne connaît aucun mot, il prend le plus proche et ajoute « Modèle manquant : … » à l'Atelier.
- **Ajouter un modèle** et le format d'une description d'hologramme : voir `docs/MODELES.md`.

## Mettre en ligne sur Vercel

Le projet Vercel existe déjà. Réglages à vérifier dans **Settings** :

1. **Build and Deployment** → **Root Directory** : `prototype`. **Framework Preset** : **Other**. Save.
2. **Environments** → **Production** → **Branch Tracking** : `main`. Save.
   (Ancienne interface : **Settings → Git → Production Branch**.)
3. Chaque PR a son **aperçu** (Preview) : lien dans la PR, sous « Vercel ».
4. Après la fusion dans `main`, le site principal se met à jour seul en une minute environ.

Le fichier `vercel.json` règle déjà la sécurité (rien d'externe ne peut être chargé).
Le dossier `tests/` n'est pas publié (`.vercelignore`).

## Changer une couleur

1. Ouvre `css/jarvis.css`.
2. Tout en haut, dans la section **RÉGLAGES**, change la valeur voulue.
   Par exemple `--bleu: #4CC9FF;` devient `--bleu: #7CF2FF;`.
3. Enregistre. Toute l'interface suit.

Autres réglages au même endroit : tailles, largeur des colonnes, `--etiquette-casse`
(`uppercase` = petites capitales, `none` = casse normale).

## Tests

- `node prototype/tests/v5.js` : tout, en une minute environ (phrases, widgets, textes coupés, Mémoire, sécurité, inventaire, vitesse).
- `node prototype/tests/v5.js phrases` : une seule partie.
- `node prototype/tests/mesures.js prototype v5` : les temps de dessin de la sphère.
- `node prototype/tests/rapport-v5.js` : les captures et le rapport PDF.

## Fichiers

| Fichier | Rôle |
|---------|------|
| `index.html` | La page, et la liste des scripts. |
| `css/jarvis.css`, `css/v5.css` | Le style : réglages communs, puis tout ce qui est propre à la V5. |
| `js/accueil.js` | L'accueil : la grille de widgets, le résumé, les pages. |
| `js/appli.js` | Une mini-app : ouverture, onglets, fermeture. |
| `js/fiches.js`, `js/sources.js`, `js/briques.js`, `js/dessins.js` | Les fiches, leurs données, leurs briques, les dessins particuliers. |
| `js/entretien.js` | L'agent d'entretien : phrases, aperçu, accord, annuler. |
| `js/conversation.js`, `js/commandes.js`, `js/saisie.js`, `js/espace.js` | La barre, les commandes, les propositions, la réponse et l'aide. |
| `js/noyau.js`, `js/demo.js` | Les données, la navigation, la sauvegarde ; les données inventées. |
| `js/sphere.js`, `js/activite.js`, `js/proj3d.js` | La sphère et ce qui la fait réagir. |
| `js/memoire.js`, `js/reseau.js`, `js/galaxie.js`, `js/silhouette.js` | Les vues en 3D de la Mémoire. |
| `js/modeles.js`, `js/modeles/`, `js/assembleur.js`, `js/holo.js`, `js/hologrammes.js` | Les hologrammes. |
| `js/scenarios.js`, `js/scenarios/` | Les scénarios d'agents. |
| `js/reglages.js`, `js/initiatives.js` | Les réglages ; 3 petites idées en plus (`INITIATIVES.md`). |
| `widgets/*.js` | Les pages des mini-apps (`cahier.js` = les notes, `corps.js` = Forme, `sources.js` = Veille, `nuit.js`, `connexions.js`…). |
| `fonts/` | Polices Rajdhani et JetBrains Mono (licence SIL OFL). |
| `docs/` | Fiches, inventaires, modèles, scénarios, rapports PDF. |
| `ETAT.md` | Où en est le travail. |
| `../AMELIORATIONS_0.2.md` | Ce qu'il faudra reporter dans l'application. |
