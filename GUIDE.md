# Construire mon JARVIS, pas à pas

Au premier lancement, JARVIS est vide. C'est normal : c'est toi qui choisis tout.
Rien ne s'installe, ne se branche et ne s'allume sans ton clic. Aucun code à écrire.

**Pour aller vite** : touche `/`, écris ce que tu veux (par exemple « ouvre modèles »), puis Entrée. `Échap` ferme la page.

## 1. Brancher une IA (5 à 20 minutes, selon ton internet)
1. Clique **Modèles**, puis **Ajouter un modèle**.
2. Si Ollama n'est pas sur ton PC, clique **Installer Ollama**. C'est le programme gratuit qui fait tourner les IA chez toi. Windows te demande ton accord.
3. Choisis un modèle sur le site d'Ollama (**Voir la liste sur ollama.com**), écris son nom, puis **Télécharger**. S'il est déjà sur ton PC, il est dans la liste : clique **Ajouter**.
4. Regarde « tient sur ma carte ? ». Si c'est non, il marchera, mais lentement.
5. Clique **Tester**. JARVIS affiche sa réponse et sa vitesse.
6. Dans **Qui fait quoi**, choisis le modèle de la conversation, des images et de la recherche dans tes notes.

Tu hésites entre deux modèles ? Va dans **Examen**, écris tes propres questions avec la réponse attendue, puis **Lancer l'examen**.

Tu veux Claude, ChatGPT, Gemini ou Grok ? Va dans **Connexions** : chaque service a son guide, puis un bouton **Tester**.
Santé, cours, mots de passe et notes sensibles restent toujours sur ton PC, même avec une IA en ligne.

## 2. Allumer des briques
1. Clique **Atelier**, puis **Catalogue**.
2. Chaque brique dit ce qu'elle fait et ce qu'il lui faut. Allume seulement ce qui te sert.
3. Son widget arrive sur l'accueil. Éteinte, une brique ne fait plus rien, mais garde ses données. « Effacer ses données » les enlève.

Pour commencer : **Mémoire et notes**, puis **Sauvegarde**.

## 3. Créer un agent
Un agent est une aide qui a un seul travail.
1. **Atelier**, **Agents**, **Nouvel agent**.
2. *Qui* : son nom, son rôle et tes consignes, comme si tu parlais à quelqu'un.
3. *Avec quoi* : son modèle, ce qu'il sait faire, les dossiers de notes qu'il peut lire.
4. *Quand* : quand tu l'appelles, à une heure, ou quand un fichier arrive.
5. *Ses limites* : ses droits, et combien de fois par jour.
6. Écris-lui une phrase, puis **Essayer**.

Ensuite, appelle-le par son nom dans la conversation : « Rangeur, crée le dossier Factures ».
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

## Si ça coince
| Ce que tu vois | Quoi faire |
|---|---|
| « Aucun modèle » dans la conversation | Partie 1 |
| JARVIS fait quelque chose que tu ne veux pas | Bouton **Stop**, ou `Ctrl+Alt+J` depuis n'importe où |
| Tu regrettes une action | Écris « annule » |
| Une connexion est rouge | Ouvre-la : la phrase dit pourquoi, puis **Tester** |
| Tu ne sais plus où tu en es | Écris « fais le point » |
| Tu ne comprends pas une page | Le bouton **?**, en haut de la page |
