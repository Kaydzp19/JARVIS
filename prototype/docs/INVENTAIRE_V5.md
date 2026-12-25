# Inventaire : où est passée chaque fonction de la V4 bis

Liste dressée avant le travail (`docs/INVENTAIRE_V4BIS.md` et les cartes de la V4 bis), vérifiée après par
`node prototype/tests/v5.js inventaire` : **34 modules sur 34** s'ouvrent. Les anciennes adresses (`#w-sport`…) marchent encore.

## Les cartes de la V4 bis

| V4 bis | V5 : mini-app, onglet |
|---|---|
| Tâches, Minuteurs, Météo, Carte | Journée : Tâches, Minuteurs, Météo, Carte |
| Brief du matin, « Je me réveille » | Journée : Réveil |
| Sport, Forme du jour | Forme : Aujourd'hui, Corps, Progrès, Séances |
| À valider, Journal | Contrôle : À valider, Journal |
| Idée du matin | Nuit : Ce matin, Mes idées |
| J'ai appris | Nuit : J'ai appris |
| Mémoire | Mémoire : Notes (trois colonnes) |
| Sphère, Réseau, Galaxie, Silhouette, Régions | Mémoire : Sphère et vues |
| Contexte | Mémoire : Contexte |
| Mon dossier | Mémoire : Mon dossier |
| Révisions, le Réviseur | Révisions : Prochain contrôle, Réviser, Planning |
| Objectifs et radar (Maxxing) | Maxxing : Radar, Objectifs |
| Carnet, Réflexion | Carnet : Bilans, Réflexion |
| Mails | Mails |
| X | Veille : Mes posts X |
| Veille | Veille : Articles |
| Trading papier | Trading |
| Entreprise (salle de contrôle, 14 scénarios, visite) | Entreprise : En direct |
| Équipe (10 services, 27 agents) | Entreprise : Équipe |
| Développeur, Atelier | Entreprise : Développeur |
| Images | Entreprise : Images |
| Dépense IA | Entreprise : Budget |
| Machine, profils Nuit / Jeu / Mixte | Machine : État |
| Système, Écrans, Énergie | Machine : Détails |
| Premier lancement | Machine : Connexions, Autorisations |
| Sauvegarde | Machine : Entretien, Sauvegarde |
| Laboratoire | Machine : Laboratoire |
| Widgets qui suivent un nombre | Créés par une phrase : « fais-moi un widget Pas du jour » |

## Les fonctions générales

| V4 bis | V5 |
|---|---|
| Barre, saisie assistée, aide « ? », flèche haut | Pareil, visible partout |
| Hologrammes à la demande, 16 modèles, Galerie | « hologramme : sujet », « galerie » |
| JARVIS en action | « démo action » |
| Noms, effets, qualité de la sphère, sauvegarde, import, effacement | « ouvre les réglages » |
| Pause et Stop d'un agent, d'un service, retour arrière | Entreprise : En direct |
| Stop général | En haut à droite, plus discret |
| 4 actions irréversibles verrouillées | Pareil : « Demander » et deux clics |

## Ajouté depuis l'application Windows (branche `app-windows`, en lecture seule)

Documents, Nuit, Connecteurs, Voix, Diagnostic, Business, Projets, YouTube : en démo, sans aucune connexion.

## Retiré, comme demandé

| Retiré | À la place |
|---|---|
| Le viseur « Visé » | Le point choisi s'allume avec son nom |
| Le bouton Personnaliser, le rangement à la souris | Une phrase |
| Les dossiers « Entreprise » et « Cerveau et vie » | Les 13 mini-apps |
| Mémoire : « Ouvrir » sur chaque ligne, « Chiffres clés », formulaire ouvert, champ « Branche », explications | Trois colonnes |
| Les cartes qui s'effacent en défilant | Deux pages de widgets, sans défilement |
