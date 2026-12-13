# JARVIS · Prototype HUD

Premier prototype de l'interface JARVIS, façon écran d'Iron Man.
C'est un site simple : du HTML, du CSS et du JavaScript, sans outil à installer.

## Ce que fait le prototype

- Un accueil avec une grande sphère qui vit, l'heure, et une barre pour écrire à JARVIS.
- Ta **mémoire** : des notes rangées en branches. Chaque note est un point lumineux dans la sphère.
- Des **widgets** que tu ajoutes si tu veux : tâches, forme, objectifs, minuteurs, journal…
- **Pas d'intelligence artificielle** dans cette version. JARVIS comprend quelques commandes simples.
- Tes données restent **dans ton navigateur** (sur ton appareil). Rien n'est envoyé sur internet.
- Au départ, tout est vide : aucune donnée d'exemple.

## Comment s'en servir

| Action | Comment |
|--------|---------|
| Ajouter des widgets | Bouton « Personnaliser » en bas à gauche, puis « Ajouter » |
| Écrire une note | Taper `note : ton texte` dans la barre, ou ouvrir le widget Mémoire |
| Ranger une note dans une branche | `note sport : ton texte` (la branche Sport est créée si besoin) |
| Relier deux notes | Écrire le titre de l'autre note entre `[[ ]]` |
| Ajouter une tâche | `tâche : appeler le garage à 18h` |
| Lancer un minuteur | `minuteur 10 min` |
| Prévoir un rappel | `rappel 18h30 : ton texte` |
| Chercher dans tes notes | `cherche un mot` |
| Ouvrir un widget | `ouvre forme`, ou cliquer sur sa carte |
| Explorer la mémoire | Cliquer sur la sphère, ou `ouvre la mémoire` |
| Faire tourner la sphère | La glisser avec la souris ou le doigt |
| Revenir à l'accueil | Bouton « Retour », touche Échap, ou bouton précédent du navigateur |
| Aller dans la barre d'écriture | Touche `/` |
| Voir toutes les commandes | Taper `aide` |
| Sauvegarder tes données | Personnaliser → Mes données → Exporter |

## Mettre en ligne sur Vercel (pas à pas)

Attention : tant que la PR n'est pas fusionnée, le dossier `prototype` n'existe que sur la
branche `prototype-hud`, pas sur `main`. Vercel regarde `main` au départ : on le règle après.

1. Va sur [vercel.com](https://vercel.com) et clique sur **Sign Up** (ou **Log In**), puis **Continue with GitHub**.
2. Clique sur **Add New…** puis **Project**.
3. Dans la liste, à côté de **JARVIS**, clique sur **Import**.
   Si JARVIS n'apparaît pas : clique sur **Adjust GitHub App Permissions**, coche le dépôt JARVIS, enregistre.
4. Ne touche à rien d'autre (Framework : **Other**) et clique sur **Deploy**.
   Le site sera vide : c'est normal, `main` ne contient pas encore le prototype.
5. Clique sur **Continue to Dashboard**, puis sur **Settings** (en haut).
6. Menu de gauche **Build and Deployment** : à **Root Directory**, écris **`prototype`**, puis **Save**.
7. Menu de gauche **Environments**, puis **Production** : à **Branch Tracking**, écris **`prototype-hud`**, puis **Save**.
   (Sur une ancienne interface : **Settings → Git → Production Branch**.)
8. Onglet **Deployments** en haut : sur la ligne du haut, clique sur **⋯** puis **Redeploy**, puis **Redeploy**.
   Si la nouvelle version ne prend pas la branche `prototype-hud`, fais une petite modification
   sur cette branche (par exemple dans ce fichier) : Vercel republie tout seul.
9. Attends que l'état passe à **Ready**, puis clique sur **Visit** : c'est ton adresse JARVIS.

Le fichier `vercel.json` règle déjà la sécurité (rien d'externe ne peut être chargé).

## Changer une couleur

1. Ouvre `css/jarvis.css`.
2. Tout en haut, dans la section **RÉGLAGES**, change la valeur voulue.
   Par exemple `--bleu: #4CC9FF;` devient `--bleu: #7CF2FF;`.
3. Enregistre. Toute l'interface suit.

Autres réglages au même endroit : tailles, largeur des colonnes, `--etiquette-casse`
(`uppercase` = petites capitales, `none` = casse normale).

## Modifier un fichier depuis github.com

1. Ouvre le dépôt sur github.com et choisis la branche **prototype-hud** (menu en haut à gauche).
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

- Titre de 3 mots maximum, aide de 8 mots maximum, phrases courtes.
- État vide honnête : « Aucune valeur. Ajouter ». Jamais de donnée d'exemple.
- Rien d'inventé : n'affiche que ce que tu as saisi.
- Aucune ressource externe (ni police, ni image, ni bibliothèque en ligne).

### Ce que donne `api`

| Outil | À quoi il sert |
|-------|----------------|
| `api.d` | Toutes les données (notes, tâches, forme…). Tu peux y ajouter les tiennes. |
| `api.rafraichir()` | Sauvegarde et réaffiche tout, après une modification. |
| `api.journal(motcle, texte)` | Ajoute une ligne au journal (jamais de contenu privé). |
| `api.h(balise, attributs, enfants…)` | Crée un élément HTML. Ex. `api.h('p', { text: 'Bonjour' })` |
| `api.panneau(etiquette, info, contenu…)` | Un panneau au style commun. |
| `api.page(el, { scene, cote, bas })` | Met en page : scène à gauche, panneaux à droite, le reste dessous. |
| `api.chiffres([[nom, valeur, attention?, unité?]…])` | Grille de chiffres clés. |
| `api.jauges([[nom, pourcentage, texte]…])` | Jauges horizontales fines. |
| `api.courbe(valeurs)` | Graphique en courbe. |
| `api.onde(valeurs)` | Petite courbe en onde (pour une carte). |
| `api.barres(valeurs, etiquettes)` | Graphique en barres. |
| `api.radar(items)` | Mini-radar (`items` = `[{ nom, pct }]`). |
| `api.scene(visuelSvg, etiquettes)` | Grand visuel avec des étiquettes reliées par des traits fins. |
| `api.analyse(texte, niveau)` | Encart « Analyse » : niveau `ok`, `attention` ou `alerte`. |
| `api.champ(nom, controle)` | Champ de formulaire avec son étiquette. |
| `api.boutonConfirme(texte, texteConfirmer, action)` | Bouton à confirmer en deux temps. |
| `api.auj()` | Date du jour (`AAAA-MM-JJ`). |
| `api.uid()` | Un identifiant unique. |
| `api.ouvrir(id)` | Ouvre la page d'un widget. |
| `api.accueil()` | Revient à l'accueil. |
| `api.memoire()` | Ouvre la mémoire. |
| `api.pluriel(n, un, plusieurs)` | « 1 note », « 3 notes ». |

## Plus tard

- L'**IA** pour vraiment discuter avec JARVIS (avec la vraie dépense et un plafond).
- La **voix** : parler à JARVIS et l'entendre répondre.
- Des **hologrammes à la demande** (grands visuels 3D d'un sujet).
- D'autres vues de la mémoire, comme **l'anneau**.
- L'**application Windows** : processeur, carte graphique, températures, et l'agent Développeur.

## Fichiers

| Fichier | Rôle |
|---------|------|
| `index.html` | La page. Liste des widgets chargés en bas. |
| `css/jarvis.css` | Tout le style. Réglages en haut. |
| `js/noyau.js` | Données, widgets, navigation. |
| `js/sphere.js` | La sphère. |
| `js/reseau.js` | La vue Réseau de la mémoire. |
| `js/memoire.js` | Le mode Mémoire. |
| `js/conversation.js` | Les commandes et l'historique. |
| `js/reglages.js` | Personnaliser et Demander un widget. |
| `widgets/*.js` | Un fichier par widget. |
| `fonts/` | Polices Rajdhani et JetBrains Mono (licence SIL OFL). |
| `tests/` | Tests automatiques (avec Playwright), pas publiés sur le site (`.vercelignore`). |
