# JARVIS · Prototype HUD (V4 bis)

L'interface JARVIS, façon hologramme : sombre, sobre, bleue.
C'est un site simple : du HTML, du CSS et du JavaScript, sans outil à installer.
**PC seulement** pour l'instant (1440 × 900 et 1920 × 1080 soignés ; utilisable en 1280 × 720).
Le téléphone et la tablette sont en pause depuis le 14/12.

## Ce que fait le prototype

- Une grande **sphère** fixe au centre, faite de tes notes (181 notes, 353 liens en exemple). Rien ne la recouvre jamais.
- Elle **réagit** à ce que tu fais : elle écoute quand tu tapes, s'allume en orange sur les notes liées à ta question.
- Les **widgets** défilent sur les côtés et s'effacent en profondeur. Chaque carte : un grand chiffre et un mini-visuel.
- Ta **mémoire** en 4 vues : Sphère, Réseau, Galaxie, Silhouette.
- 34 modules : tâches, forme, objectifs, mails, équipe d'agents, trading papier, carnet, sport, machine, mon dossier,
  X, révisions, veille, contexte, laboratoire, sauvegarde, et d'autres.
- **16 modèles de visuels** en hologramme, à voir dans la **Galerie** ; « hologramme : » suivi de n'importe quel sujet.
- **Pas d'intelligence artificielle**, pas de son. JARVIS comprend quelques commandes simples.
- Tes données restent **dans ton navigateur**. Rien n'est envoyé sur internet. Aucune caméra, aucune photo.

## Nouveau en V4 bis : l'entreprise d'agents en action

- La carte **Entreprise** (ou `ouvre l'entreprise`) ouvre la **salle de contrôle** : 14 scénarios d'agents à rejouer,
  un organigramme vivant, un tableau des tâches, et tes contrôles (pause, stop, retour arrière). Tout est simulé.
- **Visite de la démo** : 6 scénarios à la suite, 90 secondes (bouton dans la salle, ou `visite de la démo`).
- Deux pages pour comprendre : [Comprendre l'entreprise d'agents](docs/ENTREPRISE.md) et
  [Rejouer les scénarios](docs/SCENARIOS.md).
- **X** et **Révisions** au niveau prévu (tendances, nuage de thèmes ; contrôles, séances, quiz, fiche, carte mentale).
- Dans les dossiers **Entreprise** et **Cerveau et vie** : Veille, Sauvegarde, Premier lancement, Contexte, Laboratoire.
- Autres commandes : `je me réveille` (le brief du matin), `profil jeu` (ou nuit, mixte).
- En mode réel (sans données d'exemple), tout cela affiche « Arrive avec le PC. » : rien d'inventé.

## Données d'exemple

Au premier lancement, JARVIS montre des **données d'exemple** inventées (aucun nom réel).
Pour voir tes vraies données : **Personnaliser → Données d'exemple → Non**.
Les deux sont rangées à part : basculer ne touche jamais à tes vraies données.

## Comment s'en servir

| Action | Comment |
|--------|---------|
| Voir tous les modules | Faire défiler l'accueil vers le bas |
| Ajouter ou ranger des widgets | « Personnaliser », puis « Ajouter », ↑ ou ↓ |
| Mettre un module sur l'accueil | Sur sa page, bouton « Épingler » |
| Écrire une note | `note : ton texte` (ou `note sport : ton texte` pour la branche Sport) |
| Relier deux notes | Écrire le titre de l'autre note entre `[[ ]]` |
| Ajouter une tâche | `tâche : appeler le garage à 18h` |
| Minuteur, rappel | `minuteur 10 min`, `rappel 18h30 : ton texte` |
| Chercher dans tes notes | `cherche un mot` |
| Ouvrir un module | `ouvre trading`, ou cliquer sur sa carte |
| Changer la vue de la mémoire | `mémoire galaxie` (ou `silhouette`, `réseau`, `sphère`) |
| Voir un hologramme | `hologramme : carte graphique` (ou `mémoire`, `forme`, `trading`…) |
| Un hologramme sur n'importe quel sujet | `hologramme : mes dépenses` : JARVIS choisit le modèle le plus proche |
| Voir les 16 modèles de visuels | `galerie` (ou Personnaliser → Galerie des modèles) |
| Lire tes mails (exemples) | `mes mails` ou `ouvre mails` |
| Voir ton dossier | `hologramme : mon dossier` |
| Choisir une commande sans tout taper | Taper 2 lettres : 3 propositions ; flèches, puis Entrée (Tab complète) |
| Utiliser une suggestion | Cliquer une **puce** sous le champ |
| Retaper ton dernier message | Champ vide, flèche haut |
| Aide rapide | Bouton **?** en bas à droite (gestes et commandes) |
| Noter une séance de sport | `séance : course 30 min` (réponse en 3 lignes) |
| Faire ton bilan | `bilan du matin` ou `bilan du soir` |
| Voir JARVIS agir | `démo action` (rien n'est exécuté) |
| Faire tourner la sphère | La glisser avec la souris ou le doigt |
| Revenir à l'accueil | Bouton « ◂ Accueil », touche Échap (un pas à la fois), ou bouton précédent |
| Rouvrir la page qu'on vient de fermer | Bouton « Reprendre : … » dans l’en-tête (20 secondes) |
| Aller dans la barre d'écriture | Touche `/` |
| Voir toutes les commandes | Taper `aide` |
| Effets (balayage, qualité, capitales) | Personnaliser → Effets |
| Couper une initiative | Personnaliser → Initiatives |
| Sauvegarder tes données | Personnaliser → Mes données → Exporter |

## Les 3 états de la sphère

| État | Quand | La sphère |
|------|-------|-----------|
| **Accueil** | Au démarrage, en revenant | Grande, au centre ; les cartes sur les côtés ; texte d'état dessous |
| **Conversation** | Dès que tu envoies un message | Petite, en haut ; le fil de la conversation prend la place |
| **Scène** | Un widget, un hologramme, une page | Petite, en haut ; le panneau de la scène dessous, le fil à gauche s'il existe |

La **Mémoire** garde la grande sphère (on y voit les connexions orange en grand).
La pastille en haut dit ce que fait JARVIS : Veille, Écoute, Réponse, Analyse, Action.
**Échap** revient d'un pas : d'abord la liste des propositions, puis la scène, puis la conversation.
Les compteurs (« 181 notes · 353 liens ») vont toujours **sous** la sphère, jamais dessus.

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
Personnaliser → Effets → Qualité de la sphère : Auto, Légère ou Pleine.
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

## Ajouter une commande

1. Ouvre `js/commandes.js` et ajoute **une ligne** dans la liste, par exemple :
   `{ id: 'eau', texte: 'verre d’eau', aide: 'Compter un verre d’eau', exemple: true, ligne: 'verre d’eau' }`
   (`puce: true` pour la proposer en puce sous le champ, 4 au plus).
2. Ouvre `js/conversation.js`, fonction `comprendre`, et ajoute ce que JARVIS fait :
   `if (n === 'verre d eau') { … ; return { texte: 'Un verre de plus.' }; }`
   (`n` est ton message en minuscules, sans accents).
3. La puce, la saisie assistée, la réponse à « aide » et les exemples du champ suivent tout seuls.

## Initiatives

3 petites idées ajoutées en plus : survol des cartes (la zone de la sphère s'allume),
rappel du dernier message (flèche haut), bouton « Reprendre ». Chacune se coupe dans
Personnaliser → Initiatives. Détails (quoi, où, pourquoi, comment l'enlever) : `INITIATIVES.md`.

## Mesures (V4, sur un PC sans carte graphique)

- Sphère : environ 1 ms de dessin par image en Pleine (V3 : 1,15 à 1,19 ms), avec 1,5 fois plus de points et 7,7 fois plus de filaments.
- Processeur 4 fois plus lent, qualité Légère : 30 dessins par seconde au repos (le plafond), plus pendant une réponse.
- Premier affichage : 0,1 s environ en local ; aucun décalage de la page (CLS 0) ; Lighthouse PC 98/100.
- Poids au démarrage : environ 675 Ko (V3 : 497 Ko). Les modèles et les vues de la Mémoire arrivent après.
- Pour refaire les mesures : `node prototype/tests/mesures.js prototype v4`.
- Le détail et l'historique des mesures sont dans `ETAT.md`.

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

## Modifier un fichier depuis github.com

1. Ouvre le dépôt sur github.com et choisis la branche **main** (ou `prototype-hud-v4` avant la fusion).
2. Va dans le dossier `prototype`, clique sur le fichier à modifier.
3. Clique sur le crayon (**Edit this file**).
4. Fais ta modification, puis **Commit changes…** en bas, avec une phrase qui dit ce que tu as changé.
5. Vercel remet le site à jour tout seul en une minute environ.

## Ajouter un widget

Un widget = **un seul fichier** dans `widgets/`, plus **une ligne** dans `index.html`.
Le modèle le plus complet et commenté est `widgets/taches.js`.

### Exemple complet : « Eau bue »

1. Crée le fichier `widgets/eau.js` :

```js
/* WIDGET « Eau bue » : compte les verres d'eau du jour */
(function () {
  'use strict';

  function verres(api) { return api.d.eau && api.d.eau[api.auj()] || 0; }

  JARVIS.widget({
    id: 'eau',
    titre: 'Eau bue',
    aide: 'Tes verres d’eau du jour.',

    info: function (api) { return "aujourd'hui"; },

    carte: function (api) {
      var n = verres(api);
      if (!n) return { vide: { texte: 'Aucun verre.', action: 'Ajouter' } };
      return { valeur: n, unite: n > 1 ? 'verres' : 'verre', ligne: 'Objectif : 8 verres', attention: n < 4 };
    },

    page: function (el, api) {
      var n = verres(api);
      api.page(el, {
        cote: [
          api.panneau('Chiffres clés', null, api.chiffres([["Aujourd'hui", n], ['Objectif', 8]])),
          api.h('button', { class: 'btn plein', type: 'button', text: '+ 1 verre', onclick: function () {
            api.d.eau = api.d.eau || {};
            api.d.eau[api.auj()] = n + 1;
            api.journal('widget', 'Verre d’eau ajouté');
            api.rafraichir();
          } }),
          api.analyse(n >= 8 ? 'Objectif atteint.' : 'Encore ' + api.pluriel(8 - n, 'verre', 'verres') + '.', n >= 8 ? 'ok' : 'attention')
        ]
      });
    }
  });
})();
```

2. Dans `index.html`, sous les autres widgets, ajoute :

```html
<script src="widgets/eau.js" defer></script>
```

3. Ouvre le site, va dans **Personnaliser** et clique sur **Ajouter** à côté de « Eau bue ».

### Règles d'un bon widget

- Titre de 3 mots maximum, aide de 8 mots maximum, phrases de 10 mots maximum.
- État vide honnête : « Aucune valeur. Ajouter ».
- En vraies données, n'affiche que ce que tu as saisi.
- Données d'exemple : inventées, sans nom réel, dans `js/demo.js`.
- Aucune ressource externe (ni police, ni image, ni bibliothèque en ligne).

### Ce que donne `api`

**Base**

| Outil | À quoi il sert |
|-------|----------------|
| `api.d` | Toutes les données (notes, tâches, forme…). Tu peux y ajouter les tiennes. |
| `api.rafraichir()` | Sauvegarde et réaffiche tout, après une modification. |
| `api.journal(motcle, texte)` | Ajoute une ligne au journal (jamais de contenu privé). |
| `api.h(balise, attributs, enfants…)` | Crée un élément HTML. Ex. `api.h('p', { text: 'Bonjour' })` |
| `api.page(el, { scene, cote, bas })` | Met en page : scène à gauche, panneaux à droite, le reste dessous. |
| `api.panneau(etiquette, info, contenu…)` | Un panneau hologramme au style commun. |
| `api.champ(nom, controle)` | Champ de formulaire avec son étiquette. |
| `api.boutonConfirme(texte, texteConfirmer, action)` | Bouton à confirmer en deux temps. |
| `api.enDemo()` | Vrai si les données d'exemple sont actives. |
| `api.vueDemandee(id)` | Vue demandée par un hologramme (ex. `'pieton'`), sinon `null`. |
| `api.auj()`, `api.uid()`, `api.pluriel(n, un, plusieurs)` | Date du jour, identifiant unique, « 1 note » / « 3 notes ». |
| `api.ouvrir(id)`, `api.accueil()`, `api.memoire()` | Ouvre un widget, l'accueil, la mémoire. |
| `api.creerNote(o)`, `api.creerTache(o)` | Ajoute une note, une tâche. |
| `api.ajouterWidget(id)`, `api.retirerWidget(id)` | Met ou retire un widget de l'accueil. |

**Visuels simples (SVG)**

| Outil | À quoi il sert |
|-------|----------------|
| `api.chiffres([[nom, valeur, attention?, unité?]…])` | Grille de chiffres clés. |
| `api.jauges([[nom, pourcentage, texte]…])` | Jauges horizontales fines. |
| `api.courbe(valeurs)`, `api.onde(valeurs)` | Courbe ; petite onde pour une carte. |
| `api.barres(valeurs, etiquettes)` | Graphique en barres. |
| `api.radar(items)` | Mini-radar (`items` = `[{ nom, pct }]`). |
| `api.scene(visuelSvg, etiquettes)` | Grand visuel avec étiquettes reliées par des traits fins. |
| `api.viseur(x, y, { texte })` | Réticule de visée (texte SVG). |
| `api.analyse(texte, niveau)` | Encart « Analyse » : `ok`, `attention` ou `alerte`. |

**Hologrammes (`js/holo.js`)**

| Outil | À quoi il sert |
|-------|----------------|
| `api.holo(sujet, contenu, { vue })` | Cadre de scène « JARVIS · SUJET », avec l'heure et la vue. |
| `api.anneauJauges(liste)` | Jauges en arcs concentriques. |
| `api.cadran(valeur, max, { nom, unite })` | Cadran à aiguille. |
| `api.filaire({ modele, etiquettes })` | Objet 3D en fil de fer qui tourne (`'carte-graphique'`, `'machine'`). |
| `api.carte3d({ lieux, vue })` | Ville imaginaire en 3D : vue du dessus ou piéton. |
| `api.fluxCarres({ graine })` | Image qui se construit en 300 carrés. |
| `api.vignette(graine)` | Petite image abstraite. |
| `api.choixVue(options, actuel, rappel)` | Boutons pour changer de vue. |

## Fichiers

| Fichier | Rôle |
|---------|------|
| `index.html` | La page. Liste des scripts chargés en bas. |
| `css/jarvis.css` | Tout le style. Réglages en haut. |
| `js/demo.js` | Les données d'exemple inventées. |
| `js/noyau.js` | Données, widgets, navigation, sauvegarde. |
| `js/sphere.js` | La sphère (canvas 2D). |
| `js/defilement.js` | Les widgets qui s'effacent en profondeur. |
| `js/reseau.js`, `js/galaxie.js`, `js/silhouette.js` | Les autres vues de la mémoire (chargées après le démarrage). |
| `js/proj3d.js` | La projection 3D partagée (sphère, vues, modèles). |
| `js/activite.js` | Le bus d'activité et les connexions orange. |
| `js/espace.js` | Les 3 états : accueil, conversation, scène. |
| `js/commandes.js` | La liste unique des commandes (puces, aide, saisie assistée). |
| `js/saisie.js` | Puces, saisie assistée, bouton « ? », astuce. |
| `js/modeles.js`, `js/modeles/*.js` | Le registre et les 16 modèles de visuels ; la Galerie. |
| `js/assembleur.js` | Choisit un modèle pour « hologramme : sujet ». |
| `js/initiatives.js` | Les 3 initiatives (voir `INITIATIVES.md`). |
| `js/memoire.js` | Le mode Mémoire. |
| `js/holo.js` | Les outils hologramme. |
| `js/hologrammes.js` | Hologrammes à la demande et « JARVIS en action ». |
| `js/conversation.js` | Les commandes et l'historique. |
| `js/reglages.js` | Personnaliser et Demander un widget. |
| `widgets/*.js` | Un fichier par widget. |
| `fonts/` | Polices Rajdhani et JetBrains Mono (licence SIL OFL). |
| `tests/` | Tests automatiques (`tests.js`), captures de revue (`captures.js`), mesures V3 / V4 (`mesures.js`) et rapport PDF (`rapport.js`). |
| `ETAT.md` | Où en est le travail. |
| `docs/` | `MODELES.md` (les modèles), `ANALYSE_VIDEOS_V4.md`, le rapport `RAPPORT_V4.pdf`. |

## Plus tard

- Le **téléphone** et la **tablette** (en pause depuis le 14/12 ; le code reste prêt).

- L'**IA** pour vraiment discuter avec JARVIS (Claude ou modèle local, avec plafond de dépense).
- La **voix** : parler à JARVIS et l'entendre répondre.
- L'**application Windows** : vraies mesures de la machine, et les agents qui agissent pour de vrai.
- Les synchros (sport, Pronote) une fois le PC branché.
