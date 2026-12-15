# Initiatives (V4)

Petites idées ajoutées en plus de la demande. Il y en a **3** (5 au plus).
Aucune n'ajoute de bloc permanent à l'accueil.
Chacune se coupe dans **Personnaliser → Initiatives** (Oui / Non).
Le choix est rangé dans tes données (`initiatives`), il suit l'export.

Tout le code est dans un seul fichier : `js/initiatives.js`.
Pour tout enlever : retirer la ligne `<script src="js/initiatives.js">` de `index.html`
(Personnaliser cache alors la section toute seule).

## 1. Survol des cartes

- **Quoi** : quand la souris passe sur une carte de l'accueil, la zone de la sphère liée s'allume 0,6 s
  (Sport → zone Sport, Trading → zone Argent…). Une carte sans zone (Météo, Système) ne fait rien.
- **Où** : accueil, souris seulement (pas au toucher).
- **Pourquoi** : on comprend tout de suite que la sphère et les cartes parlent de la même chose.
- **Comment** : un événement `module` sur le bus d'activité, avec `survol: true`.
  Pas de répétition si on fait des allers-retours (1,5 s entre deux).
- **L'enlever** : Personnaliser → Initiatives → Survol des cartes → Non.

## 2. Rappel du message

- **Quoi** : dans le champ vide, la flèche haut remet ton dernier message.
- **Où** : le champ « Écrire à JARVIS ».
- **Pourquoi** : corriger ou renvoyer une commande sans la retaper (comme un terminal).
- **Comment** : seulement si le champ est vide et la liste des propositions fermée ;
  sinon les flèches gardent leur rôle (choisir une proposition).
- **L'enlever** : Personnaliser → Initiatives → Rappel du message → Non.

## 3. Reprendre

- **Quoi** : au retour à l'accueil, un bouton « Reprendre : Météo » apparaît
  pendant 20 secondes. Un clic rouvre la page qu'on vient de fermer.
- **Où** : dans l'en-tête, à gauche, là où se trouve « ◂ Accueil » quand la sphère est en haut.
  Il reste visible même si l'accueil revient sur la conversation, et ne recouvre jamais la sphère.
- **Pourquoi** : on ferme souvent une page par erreur ou pour jeter un œil à l'accueil.
- **Comment** : il disparaît seul après 20 s, dès qu'on ouvre autre chose ou qu'on pose une question.
- **L'enlever** : Personnaliser → Initiatives → Reprendre → Non.
