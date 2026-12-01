# Jour 1 — brancher ton coffre de révisions (iCloud) en sécurité

> À faire **en premier**, sur le PC. Claude Code (web) n'a aucun accès à ton coffre : c'est toi qui lances tout.
> Rien de ton coffre ne va dans le dépôt GitHub. La base, les sauvegardes, le journal et les secrets vivent dans
> `%USERPROFILE%\.jarvis` (jamais dans iCloud).

## 1. Garder le coffre entier sur le PC

Dans l'Explorateur, clic droit sur le dossier du coffre (dans iCloud Drive) → **« Toujours conserver sur cet appareil »**.
Sinon, certains fichiers ne sont que des « marqueurs » : JARVIS ne les lit jamais comme une note vide, il les
saute avec un ⚠, mais il lui manquera ces cours.

## 2. Dire à JARVIS où est le coffre (lecture seule au début)

Dans `%USERPROFILE%\.jarvis\reglages.local` :

```
coffre_revisions_chemin=C:\Users\<toi>\iCloudDrive\iCloud~md~obsidian\Révisions
```

(le chemin exact : clic droit sur le dossier du coffre → « Copier en tant que chemin d'accès »). Puis :

```
python jarvis.py revisions etat
```

Tu vois : le nom de cette machine, « peut écrire : non » (normal : aucune machine d'écriture choisie), et les
⚠ éventuels (fichiers pas encore téléchargés, copies en conflit iCloud — JARVIS ne les fusionne ni ne les supprime jamais).

## 3. Choisir LA machine d'écriture

Une seule machine écrit dans le coffre et le calendrier ; les autres lisent seulement. Sur le PC :

```
machine_ecriture=<le nom affiché par « revisions etat »>
coffre_revisions_laboratoire=true
coffre_revisions_debut=<date d'aujourd'hui, AAAA-MM-JJ>
```

- `laboratoire=true` : les premières notes vont dans `<Matière>/_jarvis/` pour que tu les relises ; passe-le à
  `false` quand elles te plaisent (elles iront alors dans `<Matière>/`, nommées comme tes notes : `JJ │ MM - Titre.md`).
- `debut` : les 7 premiers jours, JARVIS **propose** et attend ta validation.

## 4. Vérifier la sauvegarde (obligatoire)

Avant **chaque** écriture, JARVIS fait un zip de toutes tes notes dans `%USERPROFILE%\.jarvis\sauvegardes\`,
le **relit** et compare chaque fichier. Si ça échoue, **rien** n'est écrit. Vérifie une fois qu'un zip apparaît
après la première note (`projets/revisions/docs/JOUR1_SEANCES.md`), et ouvre-le.

## 5. Tes protections

- Jamais d'écrasement : une note régénérée devient `… · proposition JJ-MM.md` **à côté** de l'ancienne.
- Une note que tu as modifiée n'est jamais réécrite ; tes modifications gagnent toujours.
- Pour interdire un dossier entier : un fichier `_dossier.md` dedans avec
  ```
  ---
  jarvis: ne-pas-toucher
  ---
  ```
  (ou la même ligne dans l'en-tête d'une seule note).
- Chaque action est dans le journal ; la revue du matin (`python jarvis.py revisions revue`) liste ce qui a été
  fait, les copies en conflit, et ce que tu peux **annuler** (le fichier part dans `~/.jarvis/corbeille`, rien n'est effacé).
- La réécriture d'une note brute « sur place » est **désactivée** (`coffre_revisions_reecriture=false`).
