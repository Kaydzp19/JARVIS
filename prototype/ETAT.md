# État du prototype JARVIS · HUD V5.5

Ce fichier sert à reprendre le travail après une coupure.
Branche `prototype-hud-v5-5` (créée depuis `prototype-hud-v5`). Démo web seulement, aucune fusion dans `main`.

| Étape | État |
|---|---|
| Fluidité : aucune limite d'images, qualité automatique, « fps » | fait, à confirmer sur un vrai PC |
| Tous les écrans d'ordinateur, de 900 × 600 à 3840 × 2160 | fait |
| Petite sphère cliquable, accueil en une page, touche « / » | fait |
| Page de conversation : modèles, effort, projet, historique, règle du local | fait |
| Tests adaptés (`tests/v5.js`) et nouveaux (`tests/v55.js`), captures, rapport | fait |

## Choix faits (V5.5)

- La conversation est la fin de la page d'accueil : on y arrive en défilant, ou d'un coup avec « / ».
- Une lettre tapée au hasard n'ouvre plus la conversation : seule « / » le fait. « fps » se tape donc partout, hors d'un champ.
- Auto : images → Iris, code → Rouage, question courte → Claude Haiku, comparer ou planifier → Claude Opus, effort maximum → Claude Fable, le reste → Claude Sonnet. Sensible → local, toujours.
- Avec un modèle cloud, une note sensible n'est jamais utilisée, même si la question ne l'est pas : JARVIS dit combien sont restées ici.
- Un seul mot de la question retrouvé sur deux ne suffit pas : JARVIS dit « aucune de tes notes n'en parle ».
- Les boutons « Annuler » des pages agissent sur place, sans ouvrir la conversation.
- Au-dessus de 90 images par seconde, la qualité ne descend pas plus bas que « Normale ».
- Sur les très grands écrans, les mini-apps sont agrandies plutôt qu'étirées.

# Historique : HUD V5 (terminée)

Ce fichier sert à reprendre le travail après une coupure.
Branche `prototype-hud-v5` (créée depuis `prototype-hud-v4bis`), PR en brouillon vers `prototype-hud-v4bis`. Démo web seulement.

| Étape | État |
|---|---|
| Accueil : sphère, widgets en 3 tailles, barre toujours visible | fait |
| 13 mini-apps, dont la Mémoire en trois colonnes, Forme et Veille | fait |
| Agent d'entretien et projets | fait |
| Tests, 3 passes de critique, inventaire | fait |
| Aperçu Vercel, rapport PDF, `AMELIORATIONS_0.2.md` | fait |

## Choix faits (le plus simple pour Kayd)

- Regroupement du prompt gardé, avec quatre précisions : le réveil va dans Journée (c'est le début de la journée), le contexte
  dans Mémoire (c'est ce que JARVIS sait), les images et le budget dans Entreprise, les changements et la corbeille dans Contrôle.
- Machine : 5 onglets au lieu de 10. Les pages rares sont derrière un petit choix.
- Deux pages de widgets (points, molette, flèches) plutôt qu'un accueil qui défile.
- Un widget sans données devient petit tout seul.
- Couleurs du corps : bleu = récupéré, bleu foncé = en cours, orange = fatigué, avec la légende et les pourcentages.
- Score de Forme : du code, à partir du sommeil, de l'énergie et de la charge ; la phrase dit ce qui le fait baisser.
- « enlève la météo » vise le bloc météo de Journée, puisqu'il n'y a plus de widget Météo.
- Étanche : une note d'un projet ne peut pas être liée ni proposée dans un autre projet.
- Les agents ne travaillent pas au repos : la page « En direct » le dit, et propose de les voir en simulation.
- Matières inventées : Astronomie, Botanique, Navigation, Robotique.
- Les tests de la V4 bis (`tests.js`, captures, anciens rapports) visaient des écrans qui n'existent plus : remplacés par `tests/v5.js`.
  Ils restent dans la branche `prototype-hud-v4bis`.

# Historique : HUD V4 bis (terminée)

Ce fichier sert à reprendre le travail après une coupure.
Branche : `prototype-hud-v4bis` (créée depuis `prototype-hud-v4`). On ne travaille que dans `prototype/`.
PR vers `main` en brouillon (elle contient la V3, la V4 et la V4 bis). PC seulement (mobile en pause depuis le 14/12).
À chaque reprise : lire ce fichier et continuer au premier lot « à faire ». Le lot 8 se fait toujours en dernier.
Inventaire (ce qui existe, ce qui est ajouté, ce qui est écarté) : `docs/INVENTAIRE_V4BIS.md`.

## Lots V4 bis

| Lot | Sujet | État |
|-----|-------|------|
| 0 | État des lieux, inventaire, mesures de référence | fait |
| 1 | Moteur de scénarios et salle de contrôle « Entreprise » | fait |
| 2 | Les 12 scénarios d'agents (A à L) | fait |
| 3 | X au niveau prévu | fait |
| 4 | Révisions au niveau prévu + le Réviseur en action | fait |
| 5 | Le reste des idées, en démo | fait |
| 6 | Intégration, simplicité, performance | fait |
| 7 | Tests et revue visuelle sévère | fait |
| 8 | Lien d'aperçu et rapport PDF (toujours en dernier) | fait |

## Choix V4 bis (cas ambigus, le plus simple)

- Lot 0 : la commande de test du dépôt est `node prototype/tests/tests.js` (pas de `npm`). Base V4 saine : 335 réussis,
  0 échoué, 3 passés (mobile en pause).
- Lot 1 : moteur `js/scenarios.js` (chargé à l'ouverture de la salle seulement, une seule minuterie, rien quand c'est
  fermé) ; salle de contrôle `widgets/entreprise.js` ; scénarios dans `js/scenarios/agents.js`.
- Lot 1 : X aura sa propre carte de scénario (« Plume X ») : 14 cartes au total (12 + X + le Réviseur).
- Lot 1 : la carte Entreprise est la seule nouvelle carte hors dossier ; elle se place juste avant l'Équipe.
- Lot 1 : deux dossiers sur l'accueil, repliés : « Entreprise » et « Cerveau et vie ». Un 3e, « Mes widgets », n'apparaît
  que quand le scénario G met un widget en ligne.
- Lot 1 : l'organigramme vivant est en HTML et reprend les données de l'Équipe (10 services, 27 agents : 11 agents
  ajoutés pour les scénarios, et le service Business marqué « à vérifier »).
- Lot 1 : nouveau type d'événement `scenario` sur le bus d'activité (la sphère montre le chemin en orange).
- Lot 1 : les passages douteux sont marqués « Doute : » (le signe d'alerte demandé est un emoji, interdit par les règles).
- Lot 1 : le badge de statut fait 16 px (règle « texte de 16 px au moins »).
- Lot 1 : le budget de poids des tests suit la règle V4 bis (fin V4 675 Ko, +15 % au plus).
- Lot 2 : les 12 scénarios sont dans `js/scenarios/agents.js` ; chacun a ses tests (forme, traces, déterminisme, et ce
  qu'il montre). La liste suit l'ordre des lettres, quel que soit l'ordre d'écriture.
- Lot 2 : K passe ses idées par le vrai mur de risque du widget Trading (fonction exposée) ; les idées refusées vont au
  journal des essais. L : la corrélation sommeil / humeur est un calcul de Pearson sur 7 jours (le code, pas l'IA).
- Lot 2 : la vue « Régions » (H) est la sphère avec une table de teintes par branche (aucun nouveau dessin). Elle
  n'apparaît qu'après le scénario H. La correspondance branche → région est une métaphore de démonstration.
- Lot 2 : D garde une idée par projet notée 0,70 ou plus (2 le matin de la démo) ; le Brief montre « Idée du rêve ».
- Lot 2 : « Quand… alors… » s'écrit « Quand X, alors Y » (le signe « … » est interdit par les règles d'affichage).
- Lot 2 : la carte Entreprise n'est plus rafraîchie chaque seconde ; le moteur la met à jour à chaque étape.
- Lot 2 : mesures (même jour, mêmes conditions) : Pleine 1,1 ms (avant 1,25) ; ×4 au repos 3,2 à 3,5 ms (avant 3,0) ;
  poids au chargement 735 Ko (+9 %).
- Lot 3 : X garde sa page et ajoute tendances (vues des 30 derniers jours contre les 30 d'avant, seuil ±10 %), nuage
  de thèmes (canvas 2D, dessiné seulement au survol ou au clic, jamais en boucle), session (exemple), capture simulée
  (12 posts, une nouvelle capture remplace la précédente), analyse calculée et exemple d'IA étiqueté fictif.
- Lot 3 : écrire un brouillon de post crée une note X et une demande verrouillée dans « À valider ».
- Lot 3 : 14e carte de scénario « La Plume X » (Statisticien, Plume X, Relecteur, ton tap).
- Lot 4 : les données scolaires d'exemple (`controles`, `notes_scolaires`, `seancesRevision`) sont créées par
  `widgets/revisions.js` à la première ouverture, en démo seulement ; le mode réel reste vide. Le noyau n'en sait rien
  (test de non-fuite sur « contrôle », « matière », « Pronote »).
- Lot 4 : le scénario « Le Réviseur en action » vit dans `widgets/revisions-reviseur.js`, chargé avec la salle de contrôle.
- Lot 4 : l'atelier « Je veux réviser » a 3 chapitres d'exemple (fonctions affines, forces, cellule), 8 questions
  chacun ; la carte mentale est un petit SVG avec des boutons (pas besoin d'un modèle V4 de plus).
- Lot 4 : « Replanifier » met la séance au prochain jour libre avant son contrôle ; « Annuler le déplacement » la remet.

- Lot 5 : 5 nouveaux modules en cartes rangées dans les dossiers (Veille, Sauvegarde, Premier lancement dans
  « Entreprise » ; Contexte, Laboratoire dans « Cerveau et vie »). Les cartes sont dans `widgets/modules.js` ; leurs
  pages (`widgets/modules-pages.js`, `widgets/laboratoire.js`) arrivent à la première ouverture. En mode réel : carte
  vide et « Arrive avec le PC. ».
- Lot 5 : Objectifs « maxxing » : point orange sur le radar pour un domaine mis à jour depuis moins de 7 jours ;
  jalons calculés (court : +5 points en 2 semaines, moyen : mi-chemin en 2 mois, long : la cible en 6 mois) ;
  « Proposer des ajustements » envoie des demandes dans « À valider » (règle : récupération faible 3 nuits de suite →
  alléger le sport pour libérer du temps de révision, jamais l'inverse). Aucune question sur le physique.
- Lot 5 : la démo a 3 nuits courtes de suite (6 h, 6 h, 6,5 h) pour montrer la règle ; version des données d'exemple 6.
- Lot 5 : Brief : agenda inventé (démo), séance de révision du jour ou la prochaine, veille (2 titres), et
  « Je me réveille » (démo) : les lignes s'allument une à une et JARVIS lit le début du brief. L'ancienne ligne
  « Révision » ne s'affiche que s'il n'y a pas de séance planifiée (pas de doublon).
- Lot 5 : Machine : profils Nuit / Jeu / Mixte (démo), un clic, barres qui glissent (transition CSS, pas de boucle).
- Lot 5 : Sport : analyse par le code (charge = minutes × effort par semaine sur 4 semaines, récupération = sommeil
  des 3 dernières nuits, régularité = semaines avec 2 séances ou plus) ; ligne grise « La synchro Motra arrive avec le PC. ».
- Lot 5 : Mails : le mail « Vidéo à regarder » montre « L'Archiviste a repéré un lien de vidéo » et un bouton qui lance
  le scénario A dans la salle de contrôle.
- Lot 5 : 2 nouveaux modèles : « Cycle de nuit » (`nuit`) et « Répartition empilée » (`repartition`) : 16 modèles.
  Le mot « répartition » passe du modèle Barres au nouveau modèle.
- Lot 5 : Machine, Objectifs, Brief, Sport et Mails passent à la règle V4 bis (textes de 16 px, boutons de 46 px).
- Lot 5 : poids : le code des pages X et Révisions arrive à la première ouverture (`widgets/x-page.js`,
  `widgets/revisions-page.js`) ; poids au démarrage 745 Ko (budget 776 Ko).
- Lot 5 : le prototype n'a pas de « mode Sommeil » : le brief se déclenche avec le bouton de démo « Je me réveille ».
- Lot 6 : accueil à 1440 × 900 : 10 cartes entières sur le premier écran ; les nouveaux widgets sont dans les deux
  dossiers repliés ; seule « Entreprise » est hors dossier. « ouvre l'entreprise » : une puce sous le champ, ou un clic
  sur la carte.
- Lot 6 : « Visite de la démo » (`widgets/visite.js`, chargé au premier clic) : A, B, D, G, E, H, 15 s chacun (11 s de
  lecture à ×1, puis le bilan). Bandeau en bas à droite (il ne couvre ni la sphère ni le champ). Quitter la salle de
  contrôle arrête la visite : le noyau envoie un petit événement `jarvis-vue` à chaque changement de vue.
- Lot 6 : nouvelles commandes dans `js/commandes.js` : `visite de la démo`, `je me réveille`, `profil nuit|jeu|mixte`.
- Lot 6 : minuteries : sur l'accueil, il ne reste que l'horloge (1 s), les exemples du champ (6 s) et les minis « en
  direct » (100 ms, seulement sur l'accueil, arrêtée ailleurs). Supprimées : l'historique inutilisé de Machine (2 s),
  la mesure d'espace de Système (15 s, maintenant à la demande), et l'heure des hologrammes qui restait après la page.
- Lot 6 : mode d'emploi : `docs/ENTREPRISE.md` (Comprendre l'entreprise d'agents, avec le schéma) et
  `docs/SCENARIOS.md` (Rejouer les scénarios), liés depuis LISEZMOI.
- Lot 6 : mesures : poids au démarrage 749 Ko (budget 776 Ko) ; ouverture de la salle de contrôle 38 ms (budget 150).
- Lot 7 : nouvelle section de tests « V4 bis · 7 » : génération des données avec graine fixe (deux générations
  identiques), texte ≥ 16 px, zones ≥ 44 px, contraste 4,5 (calculé sur le vrai fond, en remontant jusqu'au premier fond
  opaque), aucun emoji, décalage de mise en page < 0,01 sur 13 pages nouvelles ou complétées.
- Lot 7 : revue visuelle : `tests/captures-v4bis.js` (22 scènes + 14 scénarios × début, milieu, fin, à 1440 et 1920 :
  128 captures, non publiées). Corrigé : la phrase de JARVIS sous la sphère compacte chevauchait la sphère (2 lignes au
  plus, à droite) ; message du réveil raccourci ; X « Vues » sur deux lignes (en milliers, « 1 054 k ») ; zone de texte
  du Contexte étroite et pâle (pleine largeur, 17 px) ; « Développeur » coupé dans l'organigramme (colonnes de 108 px au
  moins) ; « » » seul sur une ligne dans le titre C (espaces insécables) ; légendes sous 16 px.
- Lot 7 : restes acceptés : à 1920, le bandeau de la visite couvre le bas de la liste des scénarios (elle défile ; 90 s) ;
  les pages d'hologrammes gardent de l'espace vide à 1920 (scène de taille fixe, comme en V4).
- Lot 7 : `tests/mesures.js` mesure aussi l'ouverture de la salle de contrôle et la sphère pendant le scénario A à ×1.
- Lot 7 : `JARVIS.vierge` est exposé pour le test de génération des données.
- Lot 7 : suite complète : 494 réussis, 1 échoué, 3 passés (mobile). L'échec est le test V4 « Pleine 1920 » (valeur fixe
  de la V3, 1,19 ms) : 1,31 ms pendant la suite chargée ; mesuré seul juste après : 1,06 ms (avant V4 bis : 1,28 ms).
- Lot 7 : mesures après (même script, même jour) : Pleine 1,06 ms (avant 1,28) ; compacte 0,73 (avant 0,91) ; poids
  749 Ko (avant 675, budget 776) ; salle de contrôle ouverte en 10 ms ; sphère pendant le scénario A à ×1 : 0,83 ms.
- Lot 8 : `docs/RAPPORT_V4BIS.pdf` (45 pages, 11 Mo, A4 paysage, polices incluses), fabriqué par
  `tests/rapport-v4bis.js`. Lien d'aperçu : https://jarvisprototype-git-prototype-hud-v4bis-kayd2.vercel.app
  (protégé par une connexion Vercel : un robot reçoit une redirection 302).

## Mesures « avant V4 bis » (référence, commit fb85a4f, `tests/mesures.js`, résultat dans `tests/resultats/mesures-avant-v4bis.json`)

- Dessin de la sphère par image, accueil 1920 × 1080 : Pleine 1,28 ms (médiane 1,2), Normale 0,95, Légère 0,85,
  Minimale 0,72. Sphère compacte : Pleine 0,91 ms, Légère 0,82. Ce jour, la machine mesure plus lent qu'au lot 7 de la V4
  (0,97 ms en Pleine) : la comparaison avant / après se fait donc avec ce même script, le même jour, dans les mêmes conditions.
- Processeur ×4, Légère : 26 dessins/s au repos (plafond 30), 40 pendant une réponse.
- Poids chargé au démarrage : 675 Ko (65 fichiers), 777 Ko après 3 s. Premier affichage : 76 ms (médiane locale). 0 requête externe.
- Accueil (données d'exemple) : 13 widgets ; à 1440 × 900, 10 cartes entières sur le premier écran.
- Code : 11 542 lignes (JavaScript et CSS, hors tests).

## Historique : HUD V4 (terminée)


Ce fichier sert à reprendre le travail après une coupure.
Branche : `prototype-hud-v4` (créée depuis `prototype-hud-v3`). On ne travaille que dans `prototype/`.
PR vers `main` en brouillon (elle contient la V3 et la V4). PC seulement (mobile en pause depuis le 14/12).
À chaque reprise : lire ce fichier et continuer au premier lot « à faire ». Le lot 8 se fait toujours en dernier.

## Lots V4

| Lot | Sujet | État |
|-----|-------|------|
| 0 | Analyse des vidéos (docs/ANALYSE_VIDEOS_V4.md) ; initiatives après le lot 4 | analyse faite |
| 1 | Sphère optimisée, interactive, bus d'activité, connexions orange | fait |
| 2 | États de la sphère et espace de conversation | fait |
| 3 | Intuitif et simple | fait |
| 4 | Modèles, galerie, assembleur, mini-visuels, Mails, données fictives, initiatives | fait |
| 5 | Mon dossier | fait |
| 6 | Mode d'emploi (LISEZMOI.md) | fait |
| 7 | Tests et revue visuelle | fait |
| 8 | Lien d'aperçu et rapport PDF (toujours en dernier) | fait |

## Choix V4 (cas ambigus, le plus simple)

- Lot 0 : les deux vidéos sont arrivées après le début ; analysées en planches (4 s et 15 s). Pas de transcription (aucun outil).
- Lot 1 : pas de Worker (OffscreenCanvas) : la sphère reste sur le fil principal, plus simple et plus sûr.
- Lot 1 : les lueurs (halo, lueur interne, bord) sont sur un petit canvas à part, derrière la sphère, refait seulement
  quand la taille change d'un palier ; à chaque image il est seulement déplacé (transform) et son opacité réglée.
- Lot 1 : mélange normal (« source-over ») pour les points et les filaments, additif (« lighter ») seulement pour
  les lueurs des neurones, les impulsions et les effets : sans carte graphique, l'additif coûtait 2 fois plus.
- Lot 1 : en Légère et Minimale, les filaments du dos (très pâles) ne sont pas tracés (Pleine : tous).
- Lot 1 : les compteurs de la Mémoire vont dans la ligne d'état sous la sphère (`#mem-etat`) ; le grand compteur
  qui recouvrait la sphère est supprimé.
- Lot 1 : le bus d'activité reçoit les actions par le journal (une table : tâche faite, validé, bilan, séance,
  trade, démo action) ; les notes, les modules, les alertes et la conversation l'appellent directement.
- Lot 1 : poids d'un lien : 1 si les deux notes se citent, 0,8 sinon.
- Lot 1 : données d'exemple : 181 notes et 353 liens (55 notes écrites à la main + 126 notes générées
  avec une graine fixe). La fluidité tient avec ce nombre (mesures ci-dessous).
- Lot 1 : réponse mot par mot : chaque mot (lettres ou chiffres) = une pulsation ; la ponctuation seule ne pulse pas.
- Lot 1 : le défilement de l'accueil n'a plus de boucle permanente : un défilement demande une image.
- Lot 1 : l'onde en segments sous le champ bouge par `transform` (plus de changement de hauteur).
- Lot 2 : les états sont des classes sur `<body>` : `mode-accueil`, `mode-conversation` et `mode-page` (avec `compact`,
  la sphère en haut), `mode-memoire`. Adresses : `#conversation` = l'état conversation ; l'Historique passe à `#historique`.
- Lot 2 : le champ « Écrire à JARVIS » sort du panneau de conversation (`#barre`) : un seul élément, posé au même endroit
  sur l'accueil et en conversation (il ne bouge pas, garde le curseur) ; en scène il glisse (transform) en bas du fil.
- Lot 2 : bouton « ◂ Accueil » : 40 px à l'œil, 44 px de zone de clic (règle des 44 px).
- Lot 2 : sphère en haut : la pastille passe à droite de l'en-tête (au centre, elle recouvrirait la sphère) ; la ligne
  d'état (« 12 neurones · 8 connexions ») s'écrit sous elle.
- Lot 2 : le fil montre les 40 derniers messages. « Fil vide » = pas encore parlé depuis l'ouverture de la page :
  un widget ouvert depuis l'accueil s'affiche alors en pleine largeur avec l'onglet « Conversation ».
- Lot 2 : la Mémoire garde la grande sphère et reçoit aussi le champ : la réponse s'écrit sous la sphère (on y voit
  les connexions orange en grand).
- Lot 2 : les commandes qui ouvrent un visuel l'ouvrent tout de suite (plus d'attente de 0,5 s) ; une petite carte
  « Rouvrir » le rappelle dans le fil. Une commande connue n'affiche pas « Aucune note ne correspond. ».
- Lot 2 : aucun décalage de mise en page : pastille de largeur fixe (texte calé à gauche), en-tête montré une fois
  placé, et la réponse mot par mot prend dès le début la place de tout son texte (la fin est transparente).
- Lot 2 : « démo action » depuis une scène ne revient plus à l'accueil (seulement depuis la Mémoire).
- Lot 3 : une seule liste `js/commandes.js` nourrit les puces, la saisie assistée, la réponse à « aide » et les exemples
  du champ. Une commande « à compléter » (finit par « : » ou une espace) va dans le champ ; les autres partent tout de suite.
- Lot 3 : la saisie assistée apparaît dès 2 lettres (début de commande, ou suite : les widgets après « ouvre », les sujets
  après « hologramme : ») ; 3 lignes, 2 dans la Mémoire pour ne pas toucher la sphère. Échap ferme d'abord la liste.
- Lot 3 : les puces et l'onde partagent la même place sous le champ : quand JARVIS écoute ou répond, l'onde remplace les puces.
  L'onde ne tourne plus au repos (aucune image dessinée pour rien).
- Lot 3 : dans la Mémoire, la puce et l'exemple « ouvre la mémoire » sont cachés (on y est déjà).
- Lot 3 : l'astuce « Appuie sur / ou tape pour parler à JARVIS » est retenue dans `jarvis.astuce` (réglage d'écran,
  hors des données) ; elle disparaît au premier message, à la première puce ou au premier raccourci.
- Lot 3 : premier écran : la première carte commence sous l'en-tête (plus au tiers de la hauteur) : 10 widgets entiers
  à 1440 × 900, 12 à 1920 × 1080. Le fondu au défilement part du centre de la plus haute carte ; espace du bas : 110 %.
- Lot 3 : le « grand chiffre » de chaque carte existait déjà (`.valeur`, 32 px) ; les mini-visuels arrivent au lot 4.
- Lot 3 : cartes en `content-visibility: auto` avec une hauteur réservée de 137 px = hauteur minimale d'une carte
  (sinon la page grandissait quand une carte arrivait à l'écran, et le retour à l'accueil tombait à côté).
- Lot 3 : une seule bande de balayage animée (par transform), sur la scène ouverte ; les lignes fixes des panneaux restent.
- Lot 3 : l'en-tête et le nom s'affichent une fois les polices chargées (1 s au plus) : aucun décalage au démarrage.
- Lot 3 : chargement des scènes lourdes à la demande : traité au lot 4 (modèles chargés seulement quand on les ouvre).
- Lot 4 : 14 modèles, un fichier chacun dans `js/modeles/`, gestes communs dans `js/modeles/commun.js`. Ils ne sont pas
  chargés au démarrage : tous arrivent après la fin du chargement, quand le navigateur est libre ; une scène ouverte
  avant les charge tout de suite (« Chargement du modèle. »). Les minis des cartes gardent leur place et se dessinent
  à l'arrivée de leur modèle (aucun décalage).
- Lot 4 : une seule scène animée à la fois : celle qu'on touche prend la main, l'autre se fige. Une scène hors de l'écran
  ou retirée de la page s'arrête.
- Lot 4 : « hologramme : texte libre » : les sujets déjà connus (mémoire, carte graphique…) gardent leur page ; les autres
  passent par `js/assembleur.js` (mots-clés, 2 points pour un mot exact, 1 pour les 5 mêmes premières lettres ; à égalité,
  le mot qui vient en premier). Aucun mot connu : Réseau en grappes, et une demande « Modèle manquant : … » à l'Atelier.
- Lot 4 : format d'une description d'hologramme `{ modele, titre, donnees, options }` lu par `JARVIS.afficherDescription`.
- Lot 4 : titres de modèles en 3 mots au plus : « Flux vers des dossiers » devient « Flux de rangement ».
- Lot 4 : cartes : chaque carte a son grand chiffre et un mini-visuel (canvas 112 × 56). La carte Dépense perd son trio
  (3 chiffres) pour un seul chiffre héros. Sport : « 109 min », la semaine passe dans la ligne grise.
- Lot 4 : Mails (données d'exemple seulement) : sur l'accueil, juste après Objectifs. L'adresse (inventée, en
  « exemple.test ») est dans les données mais pas affichée : le mot « test » ne doit apparaître nulle part.
- Lot 4 : un mail privé reste masqué tant qu'on n'a pas appuyé dessus dans la liste ; ouvert automatiquement (premier
  de la liste), il montre seulement « contenu privé, N caractères ».
- Lot 4 : Atelier : les demandes sont listées par étape (Demande, Préparation, Vérification, Validation) sur la page
  de l'Atelier du Développeur et sur « Demander un widget », avec « Cette page montre à quoi ressemblera l'atelier. Rien n'est actif. »
- Lot 4 : données d'exemple refaites si leur version change (`demo.version`), pour que les anciennes données du jour
  (sans mails) ne restent pas.
- Lot 4 : 3 initiatives (INITIATIVES.md), coupables dans Personnaliser : survol des cartes, rappel du message, Reprendre.
- Lot 4 : pour garder le démarrage léger, les vues Réseau, Galaxie et Silhouette de la Mémoire arrivent aussi après
  le chargement (ou tout de suite si on ouvre la Mémoire). Le test du poids ne compte que ce qui est chargé avant la fin
  du chargement.
- Lot 5 : « Mon dossier » est un widget facultatif (`widgets/dossier.js`, pas sur l'accueil par défaut ; on l'ajoute
  dans Personnaliser). La tête reprend le nuage de points du modèle 11 (2 560 points calculés) : les 3 vues sont
  projetées une fois, seule la ligne de balayage bouge (rien n'est recalculé à chaque image).
- Lot 5 : les 3 blocs Empreinte, Signature vocale, Modèle 3D sont des dessins calculés (SVG), avec « Aucun capteur lu »,
  « Aucun micro utilisé ». Le profil privé d'exemple (ville, anniversaire, taille) est inventé et masqué par défaut ;
  il est de nouveau masqué à chaque ouverture. En vraies données : ton prénom, aucun élément privé inventé.
- Lot 5 : une capture d'écran oubliée de la V3 (`reg.png`, interface seulement) est retirée du dépôt ; un test vérifie
  qu'aucune image n'est dans `prototype/` (hors captures d'écran des tests, non publiées).
- Lot 5 : puces sous le champ : celles qui ne tiennent pas en entier sont cachées (avant : coupées dans la colonne
  de conversation à 1440 et 1280).
- Lot 7 : « Reprendre » passe dans l'en-tête, à la place de « ◂ Accueil » : sous la sphère, il s'effaçait avec le défilement
  (l'accueil revient souvent en bas, sur la conversation) et on ne le voyait jamais.
- Lot 7 : feuille d'aide à fond plein (on voyait le micro à travers) ; chiffre de la carte Mails aligné sur les autres cartes.
- Lot 7 : un seul placement des noms dans les modèles (`etiquettes` dans `js/modeles/commun.js`) : essaie plusieurs places
  et garde la première libre. Utilisé par Réseau en grappes et Barres 3D (les noms se chevauchaient).
- Lot 7 : organigramme de l'Équipe refait en lignes (un service par ligne, ses agents à droite), texte de 15 px au moins ;
  largeur limitée à 660 px à 1920. Avant : texte de 6 px environ, illisible.
- Lot 7 : Atelier : titre au-dessus, date dessous ; espace insécable avant « : » (plus de « : mer » en début de ligne).
- Lot 7 : aucun « … » dans l'interface (« Modèle : … », « Sujets : … », titres longs du Réseau sur 2 lignes,
  « Nouvelle branche ») ; le test du texte propre le vérifie partout.
- Lot 7 : noms des branches du Réseau sous leur grappe, sur un fond sombre ; étiquettes de canvas à 13 px au moins
  (sphère, galaxie, silhouette, scènes).
- Lot 7 : sur l'accueil, une carte s'efface entièrement avant d'arriver sous la date de l'en-tête.
- Lot 7 : chargement paresseux réel : au repos, seuls les modèles des minis de l'accueil (8 sur 14) arrivent ; les autres
  à l'ouverture de leur scène ou de la galerie. Les titres restent connus avant (`J.titreModele`).
- Lot 7 : plafond de 30 images/s calculé par échéance : avec un rythme irrégulier (processeur ralenti), il tombait à 24.
- Lot 7 : tests ajoutés : ×4 en Légère, mémoire sur 10 s, interactions réelles des modèles (rotation, temps, pièce puis
  Réinitialiser), 5 types du bus de plus, orange en compact, survol et clic d'un neurone, 6e phrase de l'assembleur,
  nouvelles pages (sphère libre, texte ≥ 13 px, puces entières) à 1440, 1920 et 1280.
- Lot 7 : accès pour les tests : `JARVIS.modeleCommun.scenes()` (scènes ouvertes et leur état), `S.centres` (pièces du
  schéma assemblable), `survol` et `choisi` dans `etatInterne()`.
- Lot 7 : défauts trouvés par la suite complète et corrigés : rayon négatif d'un mini (carte trop basse en données vides),
  « Nouvelle branche… ».
- Lot 7 : revue visuelle en 3 tours (41 captures par taille, `tests/captures.js`) ; chaque défaut ci-dessus vient d'un tour.
- Lot 8 : aperçu Vercel lu par l'API GitHub (statut du commit et commentaire du robot vercel[bot]) : « Ready »
  (« Deployment has completed »). L'adresse demande d'être connecté à Vercel (protection des aperçus) : depuis ici,
  on reçoit une redirection 302 vers la connexion, donc le code 200 n'est pas vérifiable sans compte.
- Lot 8 : rapport fabriqué par `tests/rapport.js` (page HTML imprimée par Playwright, A4 paysage, 40 pages, captures
  JPEG qualité 80). Il lit `tests/resultats/` (tests, mesures, Lighthouse) et `tests/captures/` (non publiés).
  Le PDF est dans `docs/`, servi par l'aperçu.

## Mesures V4

- Référence V3 (commit 9e284e6), temps de dessin de la sphère par image (`performance.now()` autour de `dessiner()`),
  Chromium sans écran, moyenne sur 5 s : Pleine 1920 × 1080 accueil 1,19 ms ; Légère 0,99 ms ;
  Pleine petite sphère (page) 0,87 ms ; Pleine 1440 × 900 1,06 ms. Avec 55 notes, 14 liens, 2 920 points environ.
  Mesurée à nouveau le 14/12 (même machine) : 1,17 et 1,44 ms (la mesure varie d'environ 15 %).
- V4 (lot 1), même mesure, même machine : Pleine 1920 × 1080 accueil 0,97 à 1,15 ms ; Légère 0,85 à 0,90 ms ;
  Pleine 1440 × 900 1,0 à 1,1 ms. Avec 181 notes, 353 liens, 4 500 points (1,54 fois) et 534 filaments (7,7 fois).
- Mesure plus complète (dessin + rendu réel du canvas, forcé par une lecture d'un pixel), sans carte graphique :
  V3 Pleine 12,0 ms, Légère 6,8 ms ; V4 Pleine 6,3 ms, Légère 4,3 ms.
- Processeur 4 fois plus lent, Légère, 1920 × 1080 : V4 28 à 35 images/s au repos, 28 à 33 pendant une réponse
  (V3 dans le même test : 27 au repos, 22 à 26 en réponse). Chiffres variables d'un essai à l'autre.
- Chemin d'activation (connexions orange) : 1 ms environ sur 181 notes (mots des notes préparés au chargement).
- Lot 2 : passage accueil → conversation : 58 à 61 images/s en 1440 × 900, 55 à 60 en 1920 × 1080 (Chromium sans
  carte graphique). Décalage de mise en page (CLS) : 0 sur tout le parcours (lettre, Entrée, scène, Agrandir, Échap ×3).
- Lot 3 : Lighthouse PC (performance, local, sans compression) : V4 98/100, premier affichage 0,4 s, plus grand
  affichage 1,0 s, blocage 0 ms, CLS 0. V3 : 99/100, 0,4 s, 0,8 s, 0 ms, CLS 0,022.
- Lot 3 : poids chargé au démarrage : V4 644 Ko, V3 497 Ko (+30 %, sous la limite de +40 %). Premier affichage
  mesuré dans les tests : 80 à 105 ms (Chromium local).
- Lot 4 : choix du modèle (assembleur) : 0,2 ms au plus. Mini en direct (Système) : 2 dessins/s sur l'accueil, aucun ailleurs.
- Lot 4 : données d'exemple : 9 branches, 181 notes, 353 liens, 30 jours de forme et d'énergie, 14 mails, 10 rendez-vous,
  9 services et 16 agents, 6 leçons, 8 demandes à l'atelier.
- Lot 4 : poids chargé au démarrage : 657 Ko (V3 497 Ko, +32 %). Premier affichage : 52 ms (tests, local).
- Lot 5 : poids au démarrage : 671 Ko (V3 497 Ko, +35 %). Premier affichage : 64 ms (tests, local).
- Lot 7, mesures finales (`tests/mesures.js`, même script pour la V3 au commit 9e284e6 et la V4, Chromium sans carte
  graphique, 1920 × 1080, moyenne sur 5 s) :
  - dessin par image, accueil : Pleine V4 0,97 ms (V3 1,15) ; Normale 0,81 ; Légère 0,67 (V3 0,76) ; Minimale 0,64.
    Normale et Minimale n'existent pas en V3.
  - dessin, sphère compacte : Pleine 0,72 à 0,80 ms, Légère 0,63 ms ; V3, petite sphère d'une page : 0,76 et 0,58 ms.
    À peu près égal (écart dans la marge de mesure d'environ 15 %), et sous la référence V3 du lot 1 (1,19 et 0,99 ms).
  - normal : 61 images/s de page ; V4 30 dessins/s au repos (plafond voulu) et 59 pendant une réponse ; V3 60 et 60.
  - processeur ×4, Légère : V4 28 à 31 dessins/s au repos (plafond 30), 36 à 50 pendant une réponse, 2,7 à 3,1 ms
    par dessin ; V3 26 au repos, 24 en réponse, 5,0 ms.
  - mémoire (tas) au repos : 2 437 Ko puis 2 462 Ko après 10 s (stable).
  - premier affichage (local) : V4 84 à 92 ms, V3 120 ms. Poids jusqu'à la fin du chargement : V4 675 Ko, V3 497 Ko
    (+36 %, sous la limite de 40 %) ; après 3 s (modèles des minis, vues de la Mémoire) : V4 777 Ko.
  - Lighthouse PC (local, sans compression) : V4 98/100, premier affichage 0,4 s, plus grand affichage 1,1 s,
    blocage 0 ms, CLS 0 ; V3 99/100, 0,4 s, 0,8 s, 0 ms, CLS 0,022.
- Tests finaux (code du commit 4e11bd0, suite lancée seule) : 335 réussis, 0 échoué, 3 passés (mobile en pause).
  Dans cette suite, Pleine 1920 × 1080 : 1,09 ms (V3 : 1,19 ms) ; un essai lancé pendant une autre tâche lourde
  avait donné 1,20 ms : la marge est réelle mais faible d'un essai à l'autre.
- Tests après le lot 5 : 302 réussis, 0 échoué, 3 passés (mobile en pause).
- Tests après le lot 4 : 291 réussis, 0 échoué, 3 passés (mobile en pause).
- Tests après le lot 3 : 240 réussis, 0 échoué, 3 passés (mobile en pause).
- Tests après le lot 2 : 177 réussis, 0 échoué, 3 passés (mobile en pause).
- Tests après le lot 1 : 112 réussis, 0 échoué, 3 passés (mobile en pause). Les 2 échecs du premier passage
  (clic sur un titre orange, message « Aucune note ne correspond. » effacé) sont corrigés.


## Historique : HUD V3 (terminée)

Ce fichier sert à reprendre le travail après une coupure.
Branche : `prototype-hud-v3` (créée depuis `main`). On ne travaille que dans `prototype/`.
À chaque reprise : lire ce fichier et continuer au premier lot « à faire ».

### Lots

| Lot | Sujet | État |
|-----|-------|------|
| 1 | Style sombre, sobre, hologramme (couleurs, .holo, viseur, textes sans « … ») | fait |
| 2 | La sphère plus détaillée, sans anneau, onde pleine largeur | fait |
| 3 | Défilement (js/defilement.js) et conversation en bas | fait |
| 4 | Mode démo (js/demo.js, clé `jarvis.demo.v1`) | fait |
| 5 | Widgets et modules (un fichier chacun) | fait |
| 6 | Hologrammes à la demande et « JARVIS agit sur l'écran » | fait |
| 7 | Chat et Personnaliser | fait |
| 8 | Mode d'emploi (LISEZMOI.md) | fait |
| 9 | Tests Playwright et revue visuelle | fait |

### Choix faits (cas ambigus, le plus simple)

- Lot 1 : la grille de fond, la ligne d'horizon, les coins d'écran et la ligne sous l'en-tête sont supprimés.
- Lot 1 : les équerres sont dessinées en fond (dégradés) ; le pseudo-élément `::before` porte les lignes
  de balayage. Tous les panneaux ont la classe `holo` (ajoutée par `api.panneau`).
- Lot 1 : `couper()` coupe à la fin d'un mot, sans « … ». Les lignes grises des cartes tiennent sur deux lignes.
- Lot 2 : la sphère n'utilise aucun dessin d'arc ni de cercle : les lueurs sont de petites images floues
  préparées une fois (plus rapide), les points sont de petits carrés.
- Lot 2 : la trame (méridiens, parallèles) s'efface près du bord pour ne jamais tracer de cercle net.
- Lot 2 : le sélecteur des 4 vues et « État des branches » (actif / en attente) sont faits au lot 5,
  avec les vues Galaxie et Silhouette.
- Lot 3 : la sphère est un canvas plein écran, fixe ; les cartes défilent par-dessus.
- Lot 3 : espace vide en bas = 95 % de la hauteur sur PC, 72 % sur téléphone (assez pour tout effacer).
- Lot 3 : l'espace de conversation fait au moins 232 px de haut sur PC.
- Lot 3 : sur PC, « Personnaliser » est dans l'en-tête ; sur téléphone, sous les cartes.
- Lot 3 : les alertes s'affichent sous la sphère et, en bas, dans la conversation.
- Lot 3 : une carte qui s'efface ne joue pas son apparition en projection.
- Lot 4 : le mode est rangé dans la clé `jarvis.mode` (« demo » ou « reel ») ; sans cette clé, les exemples sont actifs,
  même si de vraies données existent déjà (elles restent à part, intactes).
- Lot 4 : les exemples sont refaits chaque jour (dates relatives justes) ; ce qu'on y ajoute dure donc une journée.
- Lot 4 : basculer ne sauvegarde rien : les vraies données ne sont jamais réécrites.
- Lot 4 : « Tout effacer » en mode exemples remet des exemples neufs.
- Lot 4 : le nouveau modèle de données (sport, carnet, trading, X, équipe…) est décrit dans `vierge()` du noyau.
- Lot 4 : le Radar des objectifs passe au format « maxxing » (domaines, compétences départ → actuel → cible, projets) ;
  l'ancien format ({ nom, pct }) est converti au chargement.
- Lot 5 : outils hologramme communs dans `js/holo.js` (holo, anneauJauges, cadran, filaire, carte3d, fluxCarres,
  vignette, choixVue). Les animations s'arrêtent seules quand la page est quittée ; mouvement réduit = image fixe.
- Lot 5 : « Ce que j'ai appris » s'appelle « J'ai appris » (titre de 3 mots maximum).
- Lot 5 : Machine, Météo, Énergie : valeurs inventées seulement en mode exemples ; sinon « Arrive avec le PC ».
  Machine affiche « simulé » (pas de badge).
- Lot 5 : Équipe : 9 services, 13 agents ; les 4 outils irréversibles (supprimer, envoyer, publier, dépenser)
  sont verrouillés sur « Demander » (les autres boutons sont désactivés).
- Lot 5 : Trading papier : un trade hors du mur de risque est refusé ET noté (statut « refusé »).
  Paliers : 0, 5, 15, 30, 60 trades clos.
- Lot 5 : X : écrire un post crée une note de la branche X (rien n'est publié).
- Lot 5 : Mémoire : 4 vues (js/galaxie.js, js/silhouette.js), même interface que la vue Réseau, plus `compte()`.
  État des branches : « actif » ou « en attente » (orange, aucune note depuis 7 jours).
  Région du corps : choisie en vue Silhouette, rangée dans la branche (`region`).
- Lot 5 : correction de la sphère quand des branches disparaissent (index de couleur borné).
- Lot 6 : un hologramme à la demande ouvre la page du widget, avec sa scène (`JARVIS.hologramme(sujet)`).
  Un sujet inconnu donne une réponse courte avec la liste des sujets.
- Lot 6 : chaque page de widget a « Épingler » (ou « Sur l'accueil » s'il y est déjà).
- Lot 6 : « JARVIS en action » dure environ 8 secondes, 4 étapes, bouton « Arrêter ».
  La sphère devient petite en haut ; rien n'est exécuté.
- Lot 7 : « séance : … » enregistre la séance et répond en 3 lignes, sans changer de page.
- Lot 7 : « bilan du matin / du soir » ouvre le Carnet et place le curseur sur le premier champ.
- Lot 7 : « démo action » revient d'abord à l'accueil.
- Lot 7 : Personnaliser : la colonne de gauche a 1 et 2, celle de droite 3 à 6 (sur téléphone : 1 à 6 dans l'ordre).
  « Densité de la sphère » est remplacée par « Qualité » (Auto, Légère, Pleine) dans « Effets ».
- Lot 9 : la sphère prépare ses 5 grandes lueurs une seule fois dans une image (plus rapide).
- Lot 9 : qualité légère = moins de pixels (85 % puis 75 %), en plus de moins de points.
- Lot 9 : boutons et segments : au moins 44 px de large aussi.
- Lot 9 : Galaxie sur téléphone : étiquettes courtes (l'état se lit à la couleur), placées sans chevauchement.
- Lot 9 : l'onde sous la barre ne bouge plus pendant la recherche (seulement écoute et réponse).
- Lot 9 : les commandes des tests passent par JARVIS.envoyer (la barre n'est visible qu'en bas de l'accueil).
- Lot 1 : dans une scène, le viseur se place sur la première étiquette ; un clic sur une étiquette le déplace.

### Mesures

Mesures du 13/12/2026, `node prototype/tests/tests.js` (Chromium sans écran, 1440 × 900) :

- Tests automatiques : 80 réussis, 0 échoué.
- Fluidité normale : 60 images/s, sphère en qualité pleine.
- Processeur divisé par 4 : 45 images/s, la qualité Auto passe en légère (avant correction : 22 images/s).
- Défilement : sphère identique à ±1 px aux 11 positions, en 390, 768, 1440 et 1920 de large.
- Aucune requête vers internet, aucune erreur dans la console.
- Revue visuelle : 18 captures par taille (390 × 844, 768 × 1024, 1440 × 900, 1920 × 1080),
  2 tours ; corrigé : étiquettes de la Galaxie sur téléphone, cartes Machine et Météo.
- Non vérifié : un vrai iPhone, le glissement au doigt sur un vrai écran.

### Reste à faire

Rien pour la V3. Prochaine étape : relire la PR et tester l'aperçu Vercel.
