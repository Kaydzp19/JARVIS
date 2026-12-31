# Construire mon JARVIS, pas à pas

Au premier lancement, JARVIS est vide. C'est normal : c'est toi qui choisis tout.
Rien ne s'installe, ne se branche et ne s'allume sans ton clic. Aucun code à écrire.

**Pour aller vite** : touche `/`, écris ce que tu veux (par exemple « ouvre modèles »), puis Entrée. `Échap` ferme la page.

## 1. Brancher une IA (5 à 20 minutes, selon ton internet)
1. Clique **Modèles**, puis **Ajouter un modèle**.
2. Si Ollama n'est pas sur ton PC, clique **Installer Ollama**. C'est le programme gratuit qui fait tourner les IA chez toi. Windows te demande ton accord.
3. Choisis un modèle sur le site d'Ollama (**Voir la liste sur ollama.com**), écris son nom, puis **Télécharger**. S'il est déjà sur ton PC, il est dans la liste : clique **Ajouter**.
4. Regarde « tient sur ma carte ? ». Si c'est non, il marchera, mais lentement.
5. Clique **Tester**. JARVIS affiche sa réponse et sa vitesse. C'est lent ? **Diagnostic vitesse** dit pourquoi, et **Corriger et mesurer à nouveau** règle le reste.
6. Dans **Mon équipe**, clique **Orchestrateur** et choisis son modèle. Les images, la recherche, les travaux de fond et la relecture se remplissent tout seuls ; tu peux changer.

Tu hésites entre deux modèles ? Va dans **Examen**, écris tes propres questions avec la réponse attendue, puis **Lancer l'examen**.

Tu veux Claude, ChatGPT, Gemini ou Grok ? Va dans **Connexions** : chaque service a son guide, puis un bouton **Tester**.
Santé, cours, mots de passe et notes sensibles restent toujours sur ton PC, même avec une IA en ligne.

## 2. Allumer des briques
1. Clique **Atelier**, puis **Catalogue**.
2. Chaque brique dit ce qu'elle fait et ce qu'il lui faut. Allume seulement ce qui te sert.
3. Son widget arrive sur l'accueil. Éteinte, une brique ne fait plus rien, mais garde ses données. « Effacer ses données » les enlève.

Pour commencer : **Mémoire et notes**, puis **Sauvegarde**.

## 3. Mon équipe
L'**Orchestrateur** est ton deuxième patron : il lit chaque message, répond, ou confie le travail à un agent. Tu n'as pas besoin de l'appeler.
Un agent est une aide qui a un seul métier.
1. Écris « ouvre Mon équipe », puis **Nouvel agent**.
2. Son nom, son métier en une phrase, et tes consignes, comme si tu parlais à quelqu'un.
3. *Avec quoi il travaille* : son modèle, son profil (Rapide, Équilibré, Approfondi), ses outils, les notes qu'il voit.
4. *Quand, et jusqu'où* : ce qui le met au travail, ses droits, ses limites.
5. **Garder**, puis écris-lui une phrase et clique **Essayer**. **Réglage d'origine** remet sa première fiche.

L'Orchestrateur s'est trompé d'agent ? Clique **Pas pour lui** sous la tâche : il s'en souviendra.
Il peut te proposer un agent, ou un changement : une carte montre l'avant et l'après. Rien ne change sans ton clic.
Effacer pour toujours, envoyer, payer ou changer Windows demande **toujours** ton accord, dans une fenêtre de Windows.

## 4. Créer un projet
Un projet est un espace fermé : ses notes et ses agents ne sortent pas de lui.
1. **Atelier**, **Projets** : écris son nom et à quoi il sert, puis **Créer ce projet**.
2. Ajoute une note, ou **Créer un agent pour ce projet**.
3. Pour parler de lui à JARVIS, choisis-le sous le champ de la conversation. Sans ça, JARVIS ne voit pas ses notes : il dit qu'il ne trouve rien.
4. **Poser sur l'accueil** ajoute son widget. **Ouvrir sa page** montre sa mini-app.

Tu veux des fiches qui se remplissent toutes seules à partir de tes documents ? Dans **Entreprise**, **Projets**, choisis **Par entretien** : réponds aux 5 questions, corrige la proposition, puis **Créer ce projet**. Mets ensuite un document dans son dossier « Dépôt ». Un nombre ou un mot absent du document est marqué ⚠.

## 5. Fabriquer un widget
1. **Atelier**, **Widgets**, **Nouveau widget**.
2. Choisis une donnée, un dessin (chiffre, jauge, barres, courbe…) et une taille. L'aperçu change tout de suite.
3. Clique **Garder**.

La donnée n'existe pas ? Si Claude est connecté et la brique **Développeur** allumée, décris ce que tu veux : il l'écrit à part, tu l'essaies, et tu décides de le garder.

## 6. Faire une routine
« Quand ceci, faire cela ».
1. **Atelier**, **Routines**, **Nouvelle routine**.
2. *Quand* : une heure, un fichier déposé dans un dossier, ou une phrase que tu dis.
3. *Faire* : un ou plusieurs gestes (créer un dossier, déplacer un fichier, demander à un agent…).
4. **Garder cette routine**, puis **Essayer**. **Journal** dit ce qu'elle a fait. L'interrupteur l'arrête.

## 7. Brancher un outil extérieur (pour plus tard)
**Atelier**, **Outils extérieurs** : un programme « MCP » ajoute des outils à tes agents.
N'ajoute que des programmes de confiance : ils tournent sur ton PC. Windows te montre la commande exacte avant de l'allumer.

## 8. Mettre ton système à l'abri
**Atelier**, **Mon système**, **Exporter** : tout ce que tu as construit tient dans un fichier. Il ne contient ni mot de passe ni clé.
Sur un autre PC : **Choisir un fichier**, regarde ce qu'il apporte, puis **Ajouter à mon JARVIS**. Tout arrive éteint.
Tu avais la 0.1 ? Au même endroit : **Reprendre la 0.1**. Ce sont des copies, l'ancien reste intact.

## 9. Essayer les nouveautés
Une fiche par nouveauté : fais, puis regarde. Si tu ne vois pas ce qui est écrit, note-le et dis-le à Claude Code.

### Nouveau dans la 0.4
**L'ordre de mes réglages** (une fois ; après, plus rien à faire)
1. Installe la 0.4 par-dessus. Regarde « Tes données sont gardées ».
2. **Mon équipe**, **Orchestrateur** : vérifie son modèle. Rien d'autre n'est obligatoire.
3. **Catalogue** : allume **Rangement et idées**, **Ce qu'il apprend**, puis **Entraînement**.
4. **Mon équipe**, **Évaluateur**, puis **Entraîneur** : choisis leur modèle local. Prends deux modèles différents : celui qui note ne doit pas être celui qui répond.
5. **Pendant ton absence**, onglet **Progression**, **Installer l'atelier**, puis **Télécharger** les poids d'origine d'un modèle. C'est gros (17 à 24 Go chacun) : JARVIS affiche les tailles et la place libre. Commence par un seul.
6. **Progression**, **Essai d'entraînement** : il dit en une phrase si ta carte y arrive.
7. **Connexions**, **Gemini** : **Essayer la recherche**, si tu veux que le Chercheur passe par là.
8. Vis avec JARVIS. Corrige-le quand il se trompe, dis **C'est bon** quand c'est juste : c'est tout ce dont il a besoin.

**Les chefs de service**
Fais : demande une chose longue à plusieurs agents, par exemple « prépare un dossier sur trois modèles de vélo, avec leurs défauts ».
Tu dois voir : dans **Entreprise**, un chef partage le travail, puis rend un seul résultat. Une demande simple va droit à l'agent.

**La fiche de poste**
Fais : **Mon équipe**, un agent.
Tu dois voir : son type, sa qualité, ses règles, ce qu'il fait s'il doute, ses exemples. Change une règle, **Garder** : elle sert dès la demande suivante. « Santé et Sport » et « Coach maxxing » ne font plus qu'un : **Coach**.

**Corriger partout**
Fais : sous une réponse, une tâche, une fiche ou une idée, clique **Corriger** et écris ce qui ne va pas. Pose une question proche.
Tu dois voir : la réponse en tient compte tout de suite. **Pendant ton absence**, onglet **J'ai appris**, montre ta correction : tu peux la changer ou l'effacer.

**Les niveaux**
Fais : valide dix fois de suite le même genre de tâche d'un agent.
Tu dois voir : il passe d'*Essai* à *Confirmé* et ne te demande plus. Une seule erreur : il redescend. « Demander » ou « Jamais », choisis par toi, gagnent toujours, et les 4 verrous aussi.

**L'Entraîneur s'exerce**
Fais : laisse le PC allumé, sans y toucher, 10 minutes ou plus.
Tu dois voir : dans **Progression**, les « exemples vérifiés » montent. Chaque semaine, un résumé dit ce qui a marché ou non. Un exercice douteux va dans **À vérifier** : tu peux l'ignorer.

**Un vrai entraînement**
Fais : rien. Il part seul à 200 exemples vérifiés et 30 cas d'examen, quand le PC est libre. Ou clique **Entraîner maintenant**.
Sur ta carte de 12 Go : Qwen3-VL 8B passe sans doute, Gemma 4 12B de justesse, Qwen 3.5 9B ne peut pas (il faudrait environ 22 Go). **Essai d'entraînement** te le dira.
Tu dois voir : l'avancée, puis « adoptée » ou « rejetée », avec la raison et les notes avant / après. **Revenir à la version d'avant** remet l'ancienne en un clic. Lance un jeu pendant l'entraînement : il se met en pause, puis reprend.

**Un mot mal lu**
Fais : donne une photo de ton écriture. Dans la fiche, clique un mot marqué ⚠ et corrige-le.
Tu dois voir : la fiche et la note changent. La fois d'après, JARVIS lit mieux ce mot. Un mot deviné reste marqué ≈.

**Révisions à part**
Fais : allume **Révisions**, puis cherche un mot d'un de tes cours dans **Mémoire**.
Tu dois voir : rien. Il se trouve seulement dans **Révisions**. Le résumé du matin ne dit que les contrôles, les devoirs, les changements d'emploi du temps et les séances.

**Le jeu libère la carte**
Fais : lance un jeu en plein écran. Regarde ensuite **Pendant ton absence**.
Tu dois voir : « Jeu », et le modèle retiré de la carte. « Mets un minuteur » marche encore. À la fin du jeu, tout reprend. Ce n'était pas un jeu ? Un bouton le dit.

**Plus de réveil la nuit**
Fais : rien. Le tri, les contradictions et l'idée se font quand tu es absent.
Tu dois voir : l'idée t'attend quand tu allumes le PC. Pour laisser un entraînement finir en journée : **Pendant ton absence**, **Régler**, **Rester éveillé pour un entraînement**.

**Le Chercheur par Gemini**
Fais : **Connexions**, **Gemini**, lis les conditions, puis **Essayer la recherche**.
Tu dois voir : « ça marche », ou la raison du refus. Google peut la refuser à une clé neuve. Tu choisis alors : attendre, ou passer par Claude.

### Venu avec la 0.3
**Mes données sont gardées**
Fais : installe la 0.3 par-dessus la 0.2, puis ouvre JARVIS.
Tu dois voir : « Tes données sont gardées, et une sauvegarde a été faite avant. » Tes modèles, agents, notes et réglages sont là.

**Réponse rapide**
Fais : demande « Pourquoi le ciel est bleu ? ». Puis **Modèles**, **Diagnostic vitesse**.
Tu dois voir : les premiers mots en 2 secondes environ, la réponse entière en moins de 10. Le diagnostic dit combien du modèle tient sur ta carte : vise 100 %.

**Connexion à Claude**
Fais : **Connexions**, **Claude**, **Se connecter**, puis **Tester**.
Tu dois voir : ton navigateur s'ouvre chez Claude, puis « Claude a répondu en … s ». Si ça rate, le message dit pourquoi.

**L'Orchestrateur confie tout seul**
Fais : crée un agent (par exemple « Comparateur : compare deux objets »), puis écris « compare deux vélos » sans le nommer.
Tu dois voir : une carte au nom de l'agent. **Lancer** si tu as choisi « Me demander avant de commencer ». Tu peux continuer à parler pendant qu'il travaille.

**Il apprend**
Fais : sous la tâche, clique **Pas pour lui**, choisis un autre agent, puis écris la même phrase.
Tu dois voir : elle part tout de suite chez le bon agent. La liste est dans **Mon équipe**, **Orchestrateur**, « Ce qu'il a appris de toi ».

**Il se sert de JARVIS**
Fais : « rappelle-moi d'appeler le garage à 18 h ».
Tu dois voir : la tâche apparaît dans ta liste.

**Le renfort de Claude**
Fais : pose une question difficile et sans rien de privé, avec le modèle sur **Auto**.
Tu dois voir : la ligne au-dessus de la réponse dit si Claude a répondu, et pourquoi. Avec un mot de santé dans la question, la réponse vient toujours de ton PC.

**Un fichier, une fiche**
Fais : allume la brique **Documents**, puis glisse dans la fenêtre un PDF, un Excel, une photo d'iPhone ou une vidéo.
Tu dois voir : dans **Mémoire**, **Documents**, l'élément passe à « Voir la fiche » : résumé, idées, chiffres, dates, tâches. Clique « p. 3 » ou « 02:14 » : tu arrives au bon endroit. Les passages douteux sont dans « À vérifier ».
Pour une vidéo, JARVIS demande **FFmpeg** : le bouton est à côté du fichier. Plus de 15 minutes : lue quand tu es absent, ou tout de suite avec **Maintenant**.

**Une vidéo YouTube**
Fais : colle son lien dans **Mémoire**, **Documents**, **Vidéo YouTube**, puis **Lire**.
Tu dois voir : une fiche avec les minutes. Avec une clé Gemini gratuite (**Connexions**, **Gemini**), une vidéo publique est regardée en ligne ; sinon, ton PC lit les sous-titres ou écoute le son.

**Les images et vidéos de mes posts X**
Fais : relie X (**Veille**, **X**) et laisse JARVIS lire tes posts enregistrés.
Tu dois voir : après un moment, « Voir la fiche » sous un post avec image ou vidéo. C'est lent exprès : une chose toutes les 15 minutes.

**Comparer Gemini et Grok** (payant, éteint)
Fais : seulement si tu veux payer, colle une clé dans **Connexions**, **Clé xAI, payante**, règle le plafond, allume-la. Puis **Veille**, **Comparer**.
Tu dois voir : le prix annoncé avant de lancer, puis les deux réponses côte à côte, le prix réel, et si le son a été compris.

**Une note comme dans Obsidian**
Fais : ouvre une note qui a un encadré, un tableau ou une formule. Clique dedans et écris.
Tu dois voir : tout est dessiné ; seule la ligne où tu écris montre ses signes. En haut : **Lecture**, **Aperçu en direct**, **Source**.

**Coller une capture**
Fais : `Windows + Maj + S`, prends un bout d'écran, puis `Ctrl + V` dans la note.
Tu dois voir : l'image dans la note, et le fichier dans le dossier de pièces jointes d'Obsidian. Plus tard, cherche un mot écrit sur l'image : la note sort.

**Les deux en même temps**
Fais : ouvre la même note dans Obsidian et dans JARVIS. Écris dans l'un.
Tu dois voir : le texte arrive dans l'autre en quelques secondes. Si vous changez la même ligne, les deux versions sont gardées et JARVIS te le dit.

**Renommer sans casser les liens**
Fais : change le titre d'une note citée par une autre.
Tu dois voir : le lien suit, et JARVIS dit combien de notes ont changé. « annule » remet tout.

**Mes anciens chats**
Fais : allume la brique **Import de conversations**, ouvre **Mémoire**, **Anciens chats**, et suis le guide de Claude, ChatGPT, Gemini ou Grok. Laisse le fichier dans **Téléchargements**.
Tu dois voir : l'import se fait tout seul. Cherche un mot : tes anciennes conversations sortent. Quand Claude aide, JARVIS lui joint les passages utiles, jamais les privés ; la ligne au-dessus de la réponse le dit.

### Venu avec la 0.2
**« Stop » coupe la voix** : fais lire une réponse à voix haute, puis dis « stop ». La voix se tait aussitôt.
**Dictée partout** : allume la brique **Voix** et choisis la touche dans sa page. Tiens-la dans n'importe quel programme, parle, relâche : ton texte s'écrit.
**« Annule »** : écris « ajoute une tâche essai », puis « annule ». La tâche disparaît.
**« Fais le point »** : écris-le. JARVIS résume tes tâches, tes rappels et ce qui t'attend.
**« ? » dans chaque page** : ouvre une page, clique « ? ». Elle dit à quoi elle sert et par quoi commencer.
**Suivis** : allume la brique, ajoute un rappel pour dans deux minutes. Une notification arrive.

## Si ça coince
| Ce que tu vois | Quoi faire |
|---|---|
| « Aucun modèle » dans la conversation | Partie 1 |
| JARVIS fait quelque chose que tu ne veux pas | Bouton **Stop**, ou `Ctrl+Alt+J` depuis n'importe où |
| Tu regrettes une action | Écris « annule » |
| Une connexion est rouge | Ouvre-la : la phrase dit pourquoi, puis **Tester** |
| Tu ne sais plus où tu en es | Écris « fais le point » |
| Tu ne comprends pas une page | Le bouton **?**, en haut de la page |
