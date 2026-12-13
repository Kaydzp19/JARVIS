# JARVIS · Prototype HUD (V3)

L'interface JARVIS, façon hologramme d'Iron Man : sombre, sobre, bleue.
C'est un site simple : du HTML, du CSS et du JavaScript, sans outil à installer.

## Ce que fait le prototype

- Une grande **sphère** fixe au centre, faite de tes notes. Elle n'a aucun anneau.
- Les **widgets** défilent par-dessus et s'effacent en profondeur. La conversation est tout en bas.
- Ta **mémoire** en 4 vues : Sphère, Réseau, Galaxie, Silhouette.
- 27 modules : tâches, forme, objectifs, équipe d'agents, trading papier, carnet, sport, machine…
- Des **hologrammes à la demande** et une démonstration « JARVIS en action ».
- **Pas d'intelligence artificielle**, pas de son. JARVIS comprend quelques commandes simples.
- Tes données restent **dans ton navigateur**. Rien n'est envoyé sur internet.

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
| Noter une séance de sport | `séance : course 30 min` (réponse en 3 lignes) |
| Faire ton bilan | `bilan du matin` ou `bilan du soir` |
| Voir JARVIS agir | `démo action` (rien n'est exécuté) |
| Faire tourner la sphère | La glisser avec la souris ou le doigt |
| Revenir à l'accueil | Bouton « Retour », touche Échap, ou bouton précédent |
| Aller dans la barre d'écriture | Touche `/` |
| Voir toutes les commandes | Taper `aide` |
| Effets (balayage, qualité, capitales) | Personnaliser → Effets |
| Sauvegarder tes données | Personnaliser → Mes données → Exporter |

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

1. Ouvre le dépôt sur github.com et choisis la branche **main** (ou `prototype-hud-v3` avant la fusion).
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
| `js/reseau.js`, `js/galaxie.js`, `js/silhouette.js` | Les autres vues de la mémoire. |
| `js/memoire.js` | Le mode Mémoire. |
| `js/holo.js` | Les outils hologramme. |
| `js/hologrammes.js` | Hologrammes à la demande et « JARVIS en action ». |
| `js/conversation.js` | Les commandes et l'historique. |
| `js/reglages.js` | Personnaliser et Demander un widget. |
| `widgets/*.js` | Un fichier par widget. |
| `fonts/` | Polices Rajdhani et JetBrains Mono (licence SIL OFL). |
| `tests/` | Tests automatiques (Playwright), pas publiés sur le site. |
| `ETAT.md` | Où en est le travail. |

## Plus tard

- L'**IA** pour vraiment discuter avec JARVIS (Claude ou modèle local, avec plafond de dépense).
- La **voix** : parler à JARVIS et l'entendre répondre.
- L'**application Windows** : vraies mesures de la machine, et les agents qui agissent pour de vrai.
- Les synchros (sport, Pronote) une fois le PC branché.
