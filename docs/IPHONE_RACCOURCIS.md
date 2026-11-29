# iPhone : les automatisations Raccourcis (à faire une seule fois)

Ces automatisations font de l'iPhone le « capteur » de JARVIS, **sans serveur et sans port ouvert** :
l'iPhone dépose de petits fichiers dans **iCloud Drive › JARVIS › bus**, et le PC les lit (même s'il dormait).
Une fois créées, **plus aucun geste** : tout part tout seul.

> Dans chaque automatisation, choisissez **« Exécuter immédiatement »** et désactivez **« M'avertir lors de l'exécution »**.
> Sinon l'iPhone vous demanderait une confirmation à chaque fois.

## 0. Créer le dossier (une fois)

Application **Fichiers › iCloud Drive** : créez le dossier `JARVIS`, puis dedans le dossier `bus`, puis dans `bus` le dossier `sante`.

## 1. « Coucher » : quand le mode Sommeil s'active

Raccourcis › **Automatisation** › **+** › **Concentration** › **Sommeil** › **Quand activé** › Exécuter immédiatement.

Actions :

1. **Date actuelle**.
2. **Formater la date** : format personnalisé `yyyy-MM-dd'T'HH:mm`.
3. **Texte** : `{"type": "coucher", "quand": "` + *Date formatée* + `"}`
4. **Enregistrer le fichier** : dans `iCloud Drive/JARVIS/bus/`, nom `coucher-` + *Date formatée* + `.json`, **sans demander où enregistrer**, remplacer si existe.

## 2. « Sortie du mode Sommeil » : déclenche le briefing

Même chose avec **Sommeil › Quand désactivé**, et le type `sortie_sommeil` (nom de fichier `sortie-…json`).
Le PC voit le fichier, envoie d'abord **un seul résumé** des notifications gardées pendant la nuit, puis **le briefing**.

## 3. (Facultatif) « Réveil » : l'alarme est arrêtée

Raccourcis › Automatisation › **Alarme** › **Est arrêtée** (l'alarme du réveil) : même chose avec le type `reveil`.

## 4. Santé : export automatique (appli « Health Auto Export »)

1. Installez **Health Auto Export – JSON+CSV** et donnez-lui l'autorisation Santé (**une fois** : sommeil, fréquence cardiaque au repos, variabilité de la fréquence cardiaque, pas, entraînements).
2. Dans l'appli : **Automations › New** › type **iCloud Drive** › format **JSON** › dossier `JARVIS/bus/sante` › période **Since last sync**, cadence **quotidienne**.
3. L'option « REST API » de l'appli reste **désactivée** (rien ne sort de chez vous) ; elle n'est utile que si vous la voulez un jour (réglage `sante_source = rest`).

Les données de santé restent **sur vos appareils** (iCloud privé, puis votre PC) : jamais vers un service d'IA en ligne, jamais dans le dépôt, jamais dans un journal. **Ceci n'est pas un avis médical.**

## 5. Notifications (ntfy) et application JARVIS (PWA)

- **ntfy** : installez l'appli **ntfy**, abonnez-vous au sujet affiché par l'assistant de premier lancement (le sujet est un **secret** : il est rangé dans le gestionnaire d'identifiants du PC).
- **PWA** : ouvrez l'adresse de JARVIS (affichée par l'assistant) dans Safari › **Partager › Sur l'écran d'accueil**, puis acceptez les notifications.
- Pendant le **mode Sommeil**, JARVIS n'envoie **rien**, même « urgent » : tout attend votre réveil.

## 6. Vérifier que tout marche (automatique)

Sur le PC : `python jarvis.py bus diagnostic`. Il répond « ok » dès qu'un premier marqueur est arrivé, et lève une alerte si
**plus rien n'arrive depuis 36 h** (automatisation désactivée, iCloud déconnecté…). L'assistant de premier lancement fait le même test.

## Format des fichiers (pour référence)

```json
{"type": "coucher", "quand": "2026-11-29T23:10"}
```

Types : `coucher`, `sortie_sommeil`, `reveil`. Un fichier illisible est rangé dans `bus/rejetes/` ; un fichier lu va dans `bus/traites/`. Rien n'est supprimé.
