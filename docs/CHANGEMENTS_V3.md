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

## Captures
Avant / après, sur ordinateur et iPhone : `docs/captures/v3/` (`avant-*.jpg`, `apres-*.jpg`).
