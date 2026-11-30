# Ce qui change dans JARVIS V3 (en français simple)

## 1. Plus beau, plus grand, plus lisible
- **Nouveau style « HUD holographique »** : fond bleu nuit avec des halos de lumière (fini le noir terne), néons cyan et or,
  cartes en verre avec des coins lumineux, petites animations douces (coupées si votre appareil demande moins d'animations).
- **Tout le texte fait au moins 16 px** (les titres au moins 20 px), avec un bon contraste, même sur les effets de verre.
- **Tous les boutons font au moins 44 px** : faciles à toucher sur iPhone.
- **Moins de choses à la fois** : au plus 7 blocs principaux par écran ; le reste est dans des volets qu'on ouvre d'un clic.
- **Un menu simple** sur toutes les pages : Accueil, Réviser, Cours, Progrès, Plus (barre en bas sur iPhone, à gauche sur ordinateur).
- Le **badge « Données fictives »** et la **bascule DÉMO / RÉEL** sont toujours en haut.
- Ces règles sont **vérifiées automatiquement** sur chaque page, sur ordinateur et sur iPhone (`interface.test_v3_page`).

## 2. Un nouvel accueil : « Aujourd'hui »
Quatre blocs seulement : **Parler à JARVIS**, **la séance du jour**, **le briefing** (3 points, le reste dans un volet) et
**la forme du jour**. Le cerveau en 3D existe toujours (menu Plus › Le cerveau de JARVIS), en plus lumineux.

## 3. Des mots simples partout
Les mots techniques sont remplacés partout dans l'interface et dans ce que dit JARVIS :

| Avant | Maintenant |
|---|---|
| quarantaine | à vérifier |
| synapse | lien entre notes |
| neurone | note |
| thalamus | tri d'entrée |
| garde d'écriture | protection des notes |
| autonomie | liberté d'action |
| MCP, jeton | connecteur, clé d'accès |

La liste complète (avec une explication d'une phrase pour chaque mot) est dans `demo/donnees/vocabulaire.json`.
Les noms techniques restent dans le code et dans un **mode Expert**, caché dans le Laboratoire.
Un test échoue si un mot technique réapparaît dans un texte visible.

## 4. Réviser : votre calendrier, rempli intelligemment
- JARVIS utilise **le calendrier de révisions que vous avez déjà** (vous le choisissez au premier lancement).
- Il remplit **chaque créneau** avec une matière, un chapitre et le lien vers la séance, **sans changer l'heure** ;
  il ne crée ni ne supprime rien, et ne touche **jamais** vos autres calendriers. Titre neutre « Révision : <Matière> »,
  aucune note dedans. Le titre d'origine est gardé : **tout s'annule en un clic**.
- Ce qui compte : vos notes (une matière faible a plus de temps), les dates des contrôles (on monte en puissance avant,
  on se repose le jour J et le lendemain), votre emploi du temps, votre sommeil et votre forme. Toujours 1 h max en
  semaine, 3 h le week-end.
- Si un contrôle est avancé, qu'une mauvaise note tombe ou qu'un créneau saute : JARVIS réorganise **seul** et vous
  prévient en **une ligne** (« J'ai décalé la séance de physique-chimie à mercredi 14 h, car le contrôle est avancé »),
  avec un bouton **Annuler**.
- Chaque séance : un objectif clair, 3 parties au plus (explication simple, questions de rappel, exercices), une durée
  réaliste. Après : un seul geste (facile / correct / difficile) ou la photo de votre copie.

## 5. Cours : pensés pour une personne visuelle
Pour chaque cours : **explication simple** (avec un exemple du cours et une analogie marquée « à vérifier »),
**fiche d'une page** imprimable, **code couleur** identique partout (avec la légende), **schémas** (étapes,
comparaisons, frise, arbre des notions), **carte mentale** où chaque bulle ouvre le passage du cours, **questions** avec
la correction cachée. Rien n'est inventé : chaque ligne cite les passages du cours ; ⚠ quand un passage est incertain.
Dans Obsidian : les mêmes couleurs avec `gabarits/obsidian/jarvis-couleurs.css`.

## 6. Ma progression
Trois vues ensemble : la **maîtrise** par matière et par chapitre (à revoir / en cours / maîtrisé), les **courbes de
notes** avec moyenne et tendance, et **« prêt à X % »** avant chaque contrôle, avec ce qui reste à faire et les séances
prévues qui y contribuent. C'est une estimation (la méthode est écrite en une phrase). Vos notes ne partent jamais dans
une notification ni dans l'agenda.

## 7. Démo : un élève fictif complet
« Sacha Exemple » (inventé) : 8 matières, des notes de septembre à novembre, 5 contrôles à venir, un agenda chargé avec
un calendrier « Révisions » déjà plein de créneaux, 3 cours restructurés (SVT, Français, Espagnol). Scénarios rejouables
(Plus › Ma journée › Scénarios) : « un contrôle est avancé » et « un cours déposé devient fiche + carte + questions ».

## Captures
Avant / après, sur ordinateur et iPhone : `docs/captures/v3/` (`avant-*.jpg`, `apres-*.jpg`).
