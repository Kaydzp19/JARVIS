# Ce qui change avec la V6 (interface lisible, sphère fixe, vue d'ensemble)

Seule l'**interface** change (HTML, CSS, JavaScript d'affichage, textes affichés). Le moteur, les calculs, la mémoire,
la garde d'écriture, le budget et le projet Révisions gardent exactement la même logique : tous les tests existants
passent sans modification de leur contenu métier.

## En bref

- **Un seul style** : une seule feuille `demo/css/interface.css` (couleurs et polices inchangées), casse normale
  (plus de MAJUSCULES forcées), lettres non espacées, 4 tailles de texte, jamais moins de 16 px. Les anciennes feuilles
  (`jarvis.css`, `lisible.css`, `sobre.css`, `laboratoire.css`, `journee.css`) sont supprimées.
- **Accueil** : la sphère est grande, au centre, **fixe** ; les compteurs sont discrets dessous et la légende est
  derrière l'icône « i ». Le champ « Écrire à JARVIS » est juste sous la sphère. Les widgets importants (Système,
  Santé, Dépense IA sur 10 €, À valider, Planification, Idée du matin) sont dans les colonnes sur PC et en une colonne
  sur iPhone. En descendant, ils s'effacent et laissent place à une section par projet (fournie par chaque projet ;
  Révisions peut être caché dans Réglages) et au journal récent (3 lignes).
- **Écrire ou parler** : les widgets s'effacent, le chat s'ouvre sous la sphère (bouton Fermer) ; une réponse fait
  2 phrases, puis « Voir plus ».
- **Navigation** : une fine barre d'icônes à gauche sur PC, une barre en bas sur iPhone (zones de sécurité gérées).
  Six pages : Accueil, Conversation, Projets, Mémoire, Journal, Réglages. L'en-tête ne garde que « JARVIS », un point
  d'état, l'heure et « Démo ». Mode démo/réel, vue régions et voix passent dans Réglages.
- **Conversation** : chat complet, scénarios et suggestions. **Journal** : filtres (Tout, Nuit, Questions, Écritures,
  Alertes), regroupé par jour, une ligne courte par événement, détail au clic, 8 par jour puis « Voir tout », doublons
  regroupés (×2), plus de « (s) ». **Projets** : des cartes. **Mémoire** : un disque par projet, 3 chiffres, recherche.
  **Réglages** : sections repliables.
- **Performance** : la sphère a deux fois moins de points sur téléphone et ne dessine plus rien quand la page est
  cachée. Le mode hors ligne (service worker) est gardé.

## Avant / après (mesures de `outils/mesure_interface.py`, écran portable 1440 × 900)

| Page | Mots avant → après | Cliquables | Textes coupés | MAJUSCULES forcées | Lettres espacées | « (s) », emoji… |
|---|---|---|---|---|---|---|
| Accueil | 512 → 227 | 53 → 27 | 3 → 0 | 26 → 0 | 71 → 0 | 1 → 0 |
| Conversation | (n'existait pas) → 322 | → 41 | → 0 | → 0 | → 0 | → 0 |
| Projets | (n'existait pas) → 44 | → 10 | → 0 | → 0 | → 0 | → 0 |
| Mémoire | 172 → 34 | 11 → 7 | 0 → 0 | 0 → 0 | 1 → 0 | 0 → 0 |
| Rêve | 117 → 87 | 11 → 6 | 0 → 0 | 0 → 0 | 1 → 0 | 2 → 0 |
| Journal | 390 → 188 | 11 → 29 | 0 → 0 | 0 → 0 | 1 → 0 | 7 → 0 |
| Réglages | 291 → 110 | 21 → 28 | 0 → 0 | 12 → 0 | 15 → 0 | 2 → 0 |
| Laboratoire (Expert) | 1219 → 1211 | 63 → 57 | 0 → 0 | 21 → 0 | 77 → 0 | 1 → 0 |
| Catalogue (Expert) | 307 → 176 | 42 → 33 | 3 → 0 | 18 → 0 | 66 → 0 | 0 → 0 |
| Révisions | 237 → 236 | 11 → 10 | 0 → 0 | 9 → 0 | 17 → 0 | 0 → 0 |

La plus longue phrase de l'accueil passe de 31 à 7 mots. Le journal a plus de boutons (les filtres et « Voir tout »)
mais deux fois moins de mots. Aucun débordement horizontal, aucun texte sous 16 px, sur les trois tailles d'écran
(390, 1440 et 1920 px). Tableau complet par écran : `ETAT_V6.md`.

Captures : `docs/captures/v6/avant/` et `docs/captures/v6/apres/` (même nom de fichier = même page, même écran).

## Ce qui n'a pas pu être mesuré

- **Lighthouse** (accueil, serveur local compressé comme Vercel) : ordinateur 95 en performance, mobile simulé 80
  (construction de la sphère 3D) ; accessibilité 100, bonnes pratiques 96. Non mesuré sur l'aperçu Vercel lui-même.
- **Aperçu Vercel** : je ne peux pas publier. L'aperçu attendu, une fois la branche construite par Vercel :
  `https://jarvis-git-prototype-v6-kayd2.vercel.app`.
- La sphère reste aussi sur la page **Conversation** : c'est l'accueil en mode chat, et la recherche s'y voit sur la
  sphère. Les autres pages n'ont pas de 3D.

## Vérifié automatiquement

`interface.test_v6_page` (3 écrans × 9 pages + comportement de l'accueil : sphère immobile au défilement, widgets qui
s'effacent, chat qui efface les widgets puis les ramène) et `outils/mesure_interface.py --verifier` (aucun texte
coupé, aucune majuscule forcée, aucun « (s) », « undefined », emoji ou doublon consécutif). Plus tous les tests
existants (Python, JavaScript, croisés, navigateur, acceptation), sur Linux et Windows en intégration continue.
