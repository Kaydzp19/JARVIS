# Mettre JARVIS en ligne (version web vide)

Ce guide est pour un débutant. Il faut environ 10 minutes. Tu n'as rien à installer.

Ce qui sera publié : **seulement le dossier `generique/interface/`** (la page, son style, son code, les langues).
Les tests, les documents, le noyau Python et les connecteurs ne sont **jamais** publiés.
La version en ligne ne contient **aucune donnée** : chaque personne part d'un JARVIS vide, et tout ce qu'elle crée
reste dans **son** navigateur (rien n'est envoyé, aucun compte, aucun serveur).

## Étapes

1. Va sur **vercel.com** et connecte-toi avec ton compte GitHub.
2. Clique sur **Add New…**, puis **Project**.
3. Dans la liste des dépôts, trouve **le dépôt de JARVIS** (celui qui contient le dossier `generique`) et clique sur **Import**.
   C'est un **nouveau** projet Vercel : ne modifie pas un projet qui existe déjà.
4. Donne-lui un nom, par exemple `jarvis-web`.
5. **Framework Preset** : choisis **Other**.
6. **Root Directory** : clique sur **Edit**, choisis le dossier **`generique`**, puis **Continue**.
7. Laisse **Build Command**, **Output Directory** et **Install Command** tels quels :
   le fichier `generique/vercel.json` les règle déjà (une simple copie : `interface` à la racine du site, et la démo
   à données fictives dans `/demo/` si le dossier `generique-demo` est dans le dépôt).
8. Clique sur **Deploy** et attends la fin (moins d'une minute).
9. Ouvre **Settings**, puis **Git**. Dans **Production Branch**, écris **`generique-web`** et clique sur **Save**.
10. Retourne dans **Deployments**, ouvre le dernier déploiement de la branche `generique-web`,
    clique sur les **trois points**, puis **Redeploy**.

## Où trouver l'adresse

Dans l'onglet **Overview** du projet, sous **Domains**, l'adresse ressemble à `jarvis-web.vercel.app`.
Clique dessus : JARVIS s'ouvre, vide, avec la sphère et trois actions guidées.

## Vérifier que tout va bien

- La page s'ouvre sans compte ni mot de passe.
- Il n'y a ni projet, ni widget, ni note au départ.
- Après une première visite, la page s'ouvre aussi **sans internet**.
- Dans **Réglages**, puis **Sauvegarder et effacer** : « Exporter tout » télécharge un fichier de sauvegarde.

## Bon à savoir

- Chaque navigateur a son propre JARVIS : ce que tu fais sur ton téléphone n'apparaît pas sur ton ordinateur.
  Pour passer de l'un à l'autre : « Exporter tout » sur le premier, « Importer » sur le second.
- Vider les données du navigateur efface JARVIS. Exporte régulièrement.
- Chaque modification poussée sur la branche `generique-web` met le site à jour tout seul.
