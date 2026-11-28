# Conseils pour le PC de JARVIS

## Lumières (RGB) la nuit

Le PC travaille de 00:00 à 05:45 : inutile qu'il éclaire la pièce.
- **Dans le BIOS** : cherche « LED » / « RGB » / « Aura » / « Mystic Light » et règle les lumières sur
  **éteintes en veille et à l'arrêt** (« LED in sleep state : Off »).
- **Dans Windows** : le logiciel de la marque (ou OpenRGB, gratuit) peut créer un profil « nuit » sans
  lumière. Une lumière fixe et faible le jour suffit.

## Température de la carte graphique (RTX 5070)

| Situation | Valeur habituelle |
|---|---|
| Au repos | 30 à 45 °C |
| Modèle local qui tourne | 60 à 80 °C |
| Alerte de JARVIS | 83 °C et plus |
| La carte ralentit d'elle-même | vers 88-90 °C |

- Surveiller : `scripts\windows\temperatures_gpu.ps1`.
- Trop chaud ? Nettoie la poussière (filtres, ventilateurs), laisse 10 cm d'air derrière le boîtier,
  et vérifie que les ventilateurs du boîtier soufflent bien (avant : entrée, arrière et haut : sortie).
- La nuit, le gros modèle (~30 B) occupe presque toute la VRAM (12 Go) : c'est normal.

## Veille et réveil

- `powercfg /a` (rapport d'installation) dit quelles veilles marchent sur ce PC.
- Le **démarrage rapide** de Windows peut empêcher le réveil par minuterie : Panneau de configuration
  > Options d'alimentation > « Choisir l'action des boutons d'alimentation » > décocher
  « Activer le démarrage rapide » si le réveil de 23:55 échoue.
- Si rien ne marche : `PLAN_B_BIOS.md`.
