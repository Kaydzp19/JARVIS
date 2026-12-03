# Mettre la démo en ligne avec Vercel

> **V7 (branche `prototype-v7`)** : je ne peux pas publier moi-même. Une fois la branche poussée, l'aperçu attendu est
> `https://jarvis-git-prototype-v7-<ton-compte>.vercel.app` (avec ton compte actuel : `jarvis-git-prototype-v7-kayd2.vercel.app`).
> Réglage Vercel inchangé : Root Directory = `demo`. Une seule page (`/`) : chaque widget ouvre sa page à l'adresse
> `/#/nom` (exemples : `/#/systeme`, `/#/memoire`, `/#/reglages`) ; la conversation est tout en bas.
> Les anciennes adresses (`/conversation`, `/projets`, `/memoire`, `/reve`, `/journal`) n'existent plus.
>
> **V6 (branche `prototype-v6`)** : je ne peux pas publier moi-même. Une fois la branche poussée, l'aperçu attendu est
> `https://jarvis-git-prototype-v6-<ton-compte>.vercel.app` (avec ton compte actuel : `jarvis-git-prototype-v6-kayd2.vercel.app`).
> Réglage Vercel inchangé : Root Directory = `demo`. Pages : accueil, conversation, projets, mémoire, journal, réglages.
>
> **V5 (branche `prototype-v5`)** : je ne peux pas publier moi-même. Une fois la branche poussée, l'aperçu attendu est
> `https://jarvis-git-prototype-v5-<ton-compte>.vercel.app` (avec ton compte actuel : `jarvis-git-prototype-v5-kayd2.vercel.app`).
> Le projet Révisions s'ouvre depuis « Projets » ; sa page seule : `/projets/revisions/index.html`.

La démo est un **site statique** : le dossier `demo/` tel quel, sans construction, sans serveur.

## Si le projet Vercel existe déjà (relié au dépôt Kaydzp19/JARVIS)

Chaque `git push` sur une branche crée un **aperçu** automatique. Pour la branche `prototype-max` :

1. Ouvre **vercel.com** → ton projet **jarvis**.
2. **Settings** → **Build and Deployment** (ou « General » selon l'interface) :
   - **Framework Preset** : `Other` ;
   - **Root Directory** : `demo` (bouton **Edit**, choisis le dossier `demo`, **Save**) ;
   - **Build Command** : laisser vide (interrupteur **Override** désactivé) ;
   - **Output Directory** : laisser vide ;
   - **Install Command** : laisser vide.
3. Onglet **Deployments** : la ligne de la branche `prototype-max` (dernier commit). Si elle a été
   construite avant le changement du point 2 : menu **⋯** → **Redeploy**.
4. Clique sur la ligne → bouton **Visit**. L'adresse d'aperçu ressemble à :
   `https://jarvis-git-prototype-max-<ton-compte>.vercel.app`
   (`<ton-compte>` = le nom de ton équipe Vercel ; il est aussi affiché sous **Domains** de l'aperçu).

> Le Root Directory vaut pour TOUTES les branches. L'ancienne démo (`main`, `vercel-demo`) était dans
> un autre dossier : si tu veux garder les deux, crée plutôt un **second projet** (ci-dessous).

## Créer un projet neuf

1. **vercel.com** → **Add New…** → **Project**.
2. **Import Git Repository** → `Kaydzp19/JARVIS` → **Import**.
3. **Root Directory** → **Edit** → `demo` → **Continue**.
4. **Framework Preset** : `Other` ; **Build and Output Settings** : ne rien toucher.
5. **Deploy**. Puis **Settings** → **Git** → **Production Branch** : `main` (la production ne change
   qu'après ta validation de la fusion) ; la branche `prototype-max` aura son adresse d'aperçu
   (point 4 ci-dessus).

## Vérifier

- La page s'ouvre avec le badge **DÉMO · DONNÉES FICTIVES** et le bouton **MODE · DÉMO**.
- **LABORATOIRE** → carte « Banc d'essai » → **Lancer le calcul** : `30 / 30 scénarios réussis`.
- Hors ligne : recharge la page une fois, coupe le Wi-Fi, recharge : elle s'ouvre encore.
- Sur iPhone : Safari → l'adresse → **Partager** → **Sur l'écran d'accueil**.

`demo/vercel.json` (lu quand le Root Directory est `demo`) et `vercel.json` à la racine (lu sinon :
il publie `demo/`) ajoutent seulement des en-têtes de sécurité et `cleanUrls`.
