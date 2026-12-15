# Inventaire V4 bis : « l'entreprise d'agents en action »

Ce document liste ce qui existe déjà (V3 + V4), ce que la V4 bis ajoute, et ce qui est écarté volontairement.
Tout est en données fictives. Rien n'est réellement exécuté : c'est une démo rejouable qui dit toujours qu'elle est fictive.

## 1. Ce qui existe (base V4, ne pas refaire)

| Élément | Fichier | Ce qu'il fait déjà |
|---|---|---|
| Sphère, connexions orange | `js/sphere.js`, `js/activite.js` | Bus d'activité (17 types), chemin d'activation sur le vrai graphe |
| Commandes | `js/commandes.js`, `js/conversation.js`, `js/saisie.js` | Une seule liste : puces, saisie assistée, aide |
| Scènes à côté du fil | `js/espace.js`, `js/noyau.js` | Sphère en haut, fil à gauche, scène à droite |
| Modèles de visuels | `js/modeles.js`, `js/modeles/*.js` (14) | Galerie, minis des cartes, chargement à la demande |
| Assembleur | `js/assembleur.js` | « hologramme : texte libre », « Modèle manquant » |
| Équipe | `widgets/equipe.js` | 9 services, 16 agents, fiche agent, Auto / Demander / Jamais, 4 verrous |
| À valider | `widgets/avalider.js` | Demandes des agents, irréversible = deux clics |
| Journal, J'ai appris, Idée du matin | `widgets/journal.js`, `appris.js`, `idee.js` | Lignes du journal, leçons, idées |
| Brief, Carnet, Réflexion | `widgets/brief.js`, `carnet.js`, `reflexion.js` | Résumé du jour, bilans matin et soir, pensées |
| Radar des objectifs (maxxing) | `widgets/objectifs.js` | Domaines, compétences départ → actuel → cible, projets |
| Machine, Sport, Trading, X, Révisions | `widgets/machine.js`, `sport.js`, `trading.js`, `x.js`, `revisions.js` | Versions V3 / V4, à compléter |
| Atelier du Développeur | `widgets/developpeur.js` | 4 étapes, demandes « Modèle manquant » |
| Mails | `widgets/mails.js` | 14 mails fictifs, lecture seule |
| Données d'exemple | `js/demo.js` | Graine fixe, 181 notes, 353 liens |

Il n'existait **pas** de mécanisme de dossiers sur l'accueil : la V4 bis l'ajoute (dossiers repliables dans `js/noyau.js`).

## 2. Ce que la V4 bis ajoute

| Idée du projet | Où la voir dans la démo | Statut (décision de Kayd) |
|---|---|---|
| Moteur de scénarios (un seul pour tout) | `js/scenarios.js`, chargé à la demande | décidé |
| Salle de contrôle « Entreprise » | carte Entreprise (accueil), scène `#w-entreprise`, « ouvre l'entreprise » | décidé |
| A. Un lien YouTube arrive | scénario A ; un mail fictif contient le lien | décidé (téléchargement du son : proposé) |
| B. L'orchestrateur choisit | scénario B, curseur « part consommée », mini « Model Ladder » | décidé (Model Ladder : proposé) |
| C. L'Évaluateur et « J'ai appris » | scénario C, widget J'ai appris | décidé |
| D. La nuit et le Rêveur | scénario D, Idée du matin, Brief du matin | décidé |
| E. Garde d'écriture et journal | scénario E, À valider, bouton Annuler | décidé |
| F. Les contrôles de Kayd | scénario F, Pause / Stop d'un agent ou d'un service, retour arrière | décidé |
| G. Le Développeur construit un widget | scénario G, Atelier, dossier « Mes widgets » | décidé (circuit : proposé) |
| H. Les régions du cerveau | scénario H, vue « Régions » de la Mémoire (coupée par défaut) | décidé comme module de démo |
| I. La digestion du contexte | scénario I, graphique avant / après, score sur 15 questions | décidé |
| J. Le service Business | scénario J, jauge « quota Grok partagé », bandeau jaune | à vérifier |
| K. Le service Trading | scénario K, widget Trading (papier) | décidé |
| L. Journal de vie et Réflexion | scénario L, Carnet | décidé |
| X au niveau prévu | widget X complété + scénario « Plume X » | décidé |
| Révisions au niveau prévu | widget Révisions complété + scénario « Le Réviseur en action » | décidé |
| Maxxing et radar global | Radar des objectifs complété (point orange, jalons, ajustements à valider) | décidé |
| Briefing du matin enrichi | Brief du matin + bouton « Je me réveille » | décidé |
| Veille automatique | widget Veille (dossier Entreprise) | décidé |
| Fichier de contexte | widget Contexte (dossier Cerveau et vie) | décidé |
| Laboratoire | widget Laboratoire (dossier Cerveau et vie) | décidé |
| Profils du PC | widget Machine : Nuit / Jeu / Mixte | décidé |
| Sauvegarde et restauration | widget Sauvegarde (dossier Entreprise) | décidé |
| Assistant de premier lancement | widget Premier lancement (dossier Entreprise) | décidé |
| Sport : analyse par code | widget Sport complété | décidé |
| Mails reliés au scénario A | widget Mails | décidé |
| 2 nouveaux modèles d’hologramme | galerie : « Cycle de nuit », « Répartition empilée » (16 modèles) | proposé |
| Dossiers sur l'accueil | « Entreprise » et « Cerveau et vie », repliés par défaut | décidé |
| Visite de la démo | bouton « Visite de la démo » dans la salle de contrôle, commande « visite de la démo » (6 écrans, 90 s) | proposé |
| Mode d’emploi | `docs/ENTREPRISE.md` (Comprendre l’entreprise d’agents), `docs/SCENARIOS.md` (Rejouer les scénarios) | décidé |

## 3. Ce qui est écarté volontairement

| Écarté | Raison |
|---|---|
| Voix et clonage de voix | Rien de vocal dans le prototype : pas de son, pas de micro. |
| Remplacement de Siri | Demande un téléphone et un accès système, hors du prototype web. |
| Contrôle réel du PC | Le prototype ne fait que montrer ; rien n'est exécuté. |
| Reconnaissance faciale, caméra | Questions encore ouvertes sur « Mon dossier » ; aucune caméra dans un dépôt public. |
| Gestes par webcam | Demande la caméra : exclu. |
| Verrou par PIN ou visage | Le choix n'est pas fait. |
| Vrais ordres de trading, marchés de prédiction | Papier seulement ; les marchés de prédiction sont bloqués en France. |
| Version mobile | En pause depuis le 13/12. |
| Tunnel d'accès à distance | Demande un réseau et un serveur : exclu. |
| Appels réseau de toute sorte | Site statique, zéro requête externe. |
| Vraies données de Kayd, clés | Dépôt public : tout est fictif. |
