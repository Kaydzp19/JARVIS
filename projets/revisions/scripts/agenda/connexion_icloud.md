# Brancher le calendrier iCloud (CalDAV) — et le plan B

> Sur **ton** PC (Claude Code sur le web n'a aucun accès à ton compte Apple). JARVIS **lit** tous tes calendriers
> (pour savoir quand tu es occupé) et **écrit seulement** dans le calendrier dédié « Révisions » (réglage
> `agenda_dedie`), et seulement **ses propres** séances. Il ne touche jamais à un événement que tu as créé.

## 1. Créer le calendrier dédié

Dans l'app Calendrier (iPhone ou Mac) : nouveau calendrier **iCloud** nommé **exactement** `Révisions`.
Pour le tout premier essai d'écriture, crée aussi un calendrier `JARVIS-Test`.

## 2. Créer un mot de passe d'application Apple

1. Va sur **appleid.apple.com** → Connexion et sécurité → **Mots de passe pour les apps**.
2. Génère un mot de passe nommé `JARVIS` (format `xxxx-xxxx-xxxx-xxxx`). Il faut l'identification à deux facteurs.
3. Ce n'est **pas** ton mot de passe Apple : JARVIS ne doit jamais connaître celui-là. Tu peux révoquer ce
   mot de passe d'application à tout moment depuis la même page.

## 3. L'enregistrer (il ne s'affiche jamais)

```
python -m modules.agenda.connexion_icloud enregistrer
```

Il est rangé dans `%USERPROFILE%\.jarvis\secrets\icloud.json` (droits restreints, hors iCloud, hors dépôt).
La commande enchaîne sur une **lecture seule** : la liste de tes calendriers et le nombre d'événements sur 7 jours
(sans les titres).

## 4. Tester l'écriture, une seule fois, dans le calendrier de test

Dans `%USERPROFILE%\.jarvis\reglages.local`, mets `agenda_dedie=JARVIS-Test`, puis :

```
python -m modules.agenda.connexion_icloud test-ecriture
```

Il crée **un** événement « Test JARVIS (à supprimer) » dans `JARVIS-Test`, le relit, le supprime, et vérifie que
tes autres calendriers sont **identiques** avant/après (empreinte). Trois ✓ attendus. Remets ensuite
`agenda_dedie=Révisions` et `agenda_mode=caldav`.

## Si CalDAV échoue : le plan B (sans deviner)

| Symptôme | Que faire |
| --- | --- |
| identifiant ou mot de passe refusé | regénère un mot de passe d'application (étape 2) ; vérifie l'adresse e-mail du compte Apple. |
| iCloud injoignable | vérifie Internet ; essaie un autre réseau (certains réseaux d'établissement bloquent CalDAV). |
| calendrier dédié introuvable | le nom doit être identique, accents compris (`Révisions`). |
| autre erreur | garde le message (aucun secret dedans) et demande : on ne devine pas. |

En attendant, JARVIS **continue sans calendrier** (mode dégradé) : le plan est dans la page Révisions et dans
`jarvis revisions cycle`. Deux solutions de repli :

1. **Export à importer à la main** (aucune synchro, aucune écriture automatique) :
   ```
   python -m modules.agenda.connexion_icloud exporter
   ```
   puis double-clique `%USERPROFILE%\.jarvis\revisions\revisions.ics` et choisis le calendrier `Révisions`.
   À refaire quand le plan change (les anciens événements importés ne sont pas mis à jour : supprime-les avant).
2. **Un Mac comme machine d'écriture** : `agenda_mode=mac` (app Calendrier, AppleScript) et
   `machine_ecriture=` le nom du Mac ; le PC reste en lecture seule.

Ensuite : `projets/revisions/docs/JOUR1_AGENDA.md`.
