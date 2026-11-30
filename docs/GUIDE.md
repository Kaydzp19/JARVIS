# JARVIS — le guide

JARVIS est un assistant personnel qui vit sur votre PC (Windows, Ryzen 7 5700X, RTX 5070 12 Go, 32 Go de RAM). Il se
souvient de vos projets, prépare vos révisions, suit votre forme, lit vos mails sans jamais rien envoyer, rêve la nuit
pour relier vos idées, et vous fait un briefing chaque matin. Il vous parle comme dans Iron Man : « Monsieur », sobre,
un peu pince-sans-rire (réglable en tutoiement).

## Ce que vous voyez (V3)

Un menu simple, en bas sur iPhone, à gauche sur ordinateur :

- **Accueil (Aujourd'hui)** : la séance du jour, le briefing, votre forme, et un grand bouton « Parler à JARVIS ».
- **Réviser** : JARVIS remplit les créneaux de **votre** calendrier de révisions (celui que vous avez déjà) avec ce qui
  rapporte le plus ; l'heure ne change jamais, vos autres calendriers ne sont jamais touchés ; quand un contrôle bouge,
  il réorganise seul et vous le dit en une ligne, avec un bouton **Annuler**.
- **Cours** : chaque cours devient une explication simple, une fiche d'une page (imprimable), des schémas, une carte
  mentale cliquable et des questions ; mêmes couleurs partout (définition, formule, exemple, méthode, erreur, à retenir).
- **Progrès** : votre maîtrise par matière, vos notes dans le temps, et « prêt à X % » avant chaque contrôle
  (une estimation, jamais une promesse).
- **Plus** : santé, sommeil, notifications, protection des notes, premier lancement, le cerveau en 3D, le Laboratoire.

Des mots simples partout (« à vérifier », « lien entre notes », « protection des notes »…) ; les noms techniques ne
se voient que dans le mode Expert du Laboratoire.

## La journée

- **Au réveil** : quand votre iPhone sort du mode Sommeil, JARVIS envoie d'abord un seul résumé de ce qui est arrivé
  pendant la nuit, puis le **briefing** : agenda, séances de révision, points d'attention (contrôles proches, conflits,
  propositions à valider), idées de la nuit, forme du jour, veille. La notification ne contient que des nombres.
- **Révisions** : 1 h en semaine, 3 h le week-end, dans vos blocs « travail » de l'agenda d'abord, jamais pendant votre
  sommeil. Moins si votre forme est basse. Chaque séance a sa note prête (objectif, quiz, fiche, cours, exercices,
  auto-évaluation, suites) dans votre coffre.
- **Santé** : forme du jour (sommeil, fréquence cardiaque au repos, variabilité cardiaque), récupération estimée par
  groupe musculaire, séance proposée. **Ceci n'est pas un avis médical.**
- **Mails** : lus en lecture seule, triés en local (important / à voir / le reste).
- **Veille** : crypto et vie privée, IA, entrepreneuriat — trois articles par thème.

## La nuit

Le PC ne s'éteint jamais : il dort, se réveille seul vers minuit, **rêve** (tri des souvenirs, rapprochements d'idées
à l'intérieur de chaque projet — les projets sont étanches), prépare les notes du lendemain, puis s'arrête au plus tard
à **05 h 45** et se rendort. Pendant votre sommeil, **aucune notification** n'est envoyée, même urgente.

## Vos notes et la garde d'écriture

JARVIS écrit dans votre coffre (autonomie maximale par défaut), mais toujours avec : sauvegarde vérifiée, version
précédente gardée, journal, bouton **annuler**, revue du matin, et jamais de suppression (archivage).
`jarvis: ne-pas-toucher` dans l'en-tête d'une note ou d'un dossier le protège complètement. Niveaux 1 à 4 disponibles
dans le Laboratoire si vous préférez qu'il propose au lieu d'écrire.

## Vos IA (Claude, Gemini)

JARVIS est leur mémoire commune : Claude Desktop et Claude Code y sont branchés (serveur MCP local) ; claude.ai et
l'application Gemini peuvent l'appeler à distance (MCP distant, jetons séparés, lecture et propositions seulement,
jamais de note sensible). Tout ce qui entre passe par la quarantaine.

## Les commandes utiles

```
python jarvis.py diagnostic --reel     état de chaque brique
python jarvis.py sante --reel          forme du jour
python jarvis.py bus fenetre           fenêtre du rêve et réveil du PC
python jarvis.py revisions cycle       Pronote → plan → calendrier
python jarvis.py notifier "essai"      notification d'essai
python jarvis.py modeles choix         IA locale choisie
```

## Installation et premier lancement

1. `powershell -ExecutionPolicy Bypass -File pc\installer.ps1 -DryRun` (voir), puis sans `-DryRun` (installer).
2. Les **autorisations uniques**, dans l'ordre (chapitre suivant) : l'assistant vérifie chacune automatiquement.
3. Le jour 1 : `JOUR1_CHECKLIST.md` ; les risques connus : `JOUR1_RISQUES.md`.

## Démo

La démo en ligne (données fictives) montre tout : interface, « Ma journée », Révisions, Laboratoire, et trois scénarios
rejouables (une journée, une nuit de rêve, un document déposé). Elle s'installe sur l'iPhone comme une application.
