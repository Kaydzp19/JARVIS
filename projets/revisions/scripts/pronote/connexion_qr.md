# Connecter JARVIS à Pronote par QR code (lecture seule)

> Tout se passe sur **ton** PC. Claude Code (sur le web) n'a **aucun accès** à ton compte Pronote, à ton coffre
> ni à ton calendrier : c'est toi qui lances ces étapes. JARVIS ne fait que **lire** Pronote : il ne peut ni
> cocher un devoir, ni envoyer un message, ni rien modifier.

## 1. Installer pronotepy à part (une fois)

```
powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\installer.ps1
```

Il crée un environnement isolé dans `%USERPROFILE%\.jarvis\venv-pronote` (rien d'autre n'est touché).

## 2. Afficher le QR code dans Pronote

1. Ouvre Pronote **dans le navigateur** de ton ordinateur (comme d'habitude, avec ton ENT s'il y en a un).
2. Cherche l'option qui affiche un **QR code pour l'application mobile** (souvent une petite icône de QR code
   en haut de la page). Le libellé exact dépend de la version de Pronote de ton lycée : si tu ne la trouves pas,
   ne devine pas, demande (ou regarde la page d'aide de Pronote de ton établissement).
3. Pronote te demande de **choisir un code à 4 chiffres** : retiens-le, il sert juste après.
4. Le QR code s'affiche. **Il expire vite** (quelques minutes) : enchaîne les étapes 3 et 4.

## 3. Lire le contenu du QR code

Le QR code contient un petit texte du genre `{"jeton": "…", "login": "…", "url": "https://…/pronote/…"}`.

- Avec l'appareil photo du téléphone (ou une appli de lecture de QR code) : vise le QR code, choisis
  « afficher le texte » / « copier » (surtout **pas** « ouvrir le lien »), envoie-toi ce texte par un moyen
  privé (AirDrop, note locale…).
- Sur le PC, colle ce texte dans un fichier **`qr.json`** en dehors du dossier JARVIS (par ex. sur le Bureau).

## 4. Se connecter

Dans PowerShell, dans le dossier JARVIS :

```
$env:PYTHONPATH = (Get-Location).Path
& "$env:USERPROFILE\.jarvis\venv-pronote\Scripts\python.exe" -m projets.revisions.pronote.connexion_qr "$env:USERPROFILE\Desktop\qr.json"
```

Il te demande le code à 4 chiffres (rien ne s'affiche quand tu tapes, c'est normal). Si tout va bien :
« Connecté. Identifiants enregistrés dans ~/.jarvis/secrets/pronote.json (droits restreints). »

**Supprime ensuite `qr.json`** (il ne resservira pas).

## 5. Ce qui est enregistré, et où

- `%USERPROFILE%\.jarvis\secrets\pronote.json` : l'adresse de Pronote, ton identifiant et un **jeton** de
  connexion. Pronote donne un nouveau jeton à **chaque** connexion : JARVIS le ré-enregistre à chaque fois.
- Jamais dans le dépôt, jamais dans iCloud, jamais dans un journal ni dans un message d'erreur.
- Pour tout couper : supprime ce fichier (et, dans Pronote, l'appareil « JARVIS » s'il apparaît dans tes appareils).

## Si ça ne marche pas

| Message | Que faire |
| --- | --- |
| « Ce fichier ne ressemble pas à un QR code Pronote » | le texte copié n'est pas le bon : recommence l'étape 3 (texte du QR, pas un lien). |
| « Connexion refusée » | le QR code a expiré ou le code à 4 chiffres est faux : recommence depuis l'étape 2. |
| « pronotepy n'est pas installé » | lance l'étape 1, puis utilise bien le `python.exe` de `venv-pronote`. |
| autre chose | garde le message tel quel (il ne contient aucun secret) et demande de l'aide. |

Ensuite : `projets/revisions/docs/JOUR1_PRONOTE.md`.
