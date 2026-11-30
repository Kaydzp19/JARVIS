# pc\ — JARVIS sur le PC Windows

Tout se lance avec **une seule commande** (PowerShell, dans le dossier JARVIS) :

```powershell
powershell -ExecutionPolicy Bypass -File pc\installer.ps1 -DryRun   # montre tout, ne change rien
powershell -ExecutionPolicy Bypass -File pc\installer.ps1           # installe (relançable sans risque)
```

| Script | Rôle |
|---|---|
| `installer.ps1` | logiciels (winget), bibliothèques Python, dossier `~/.jarvis`, puis tous les scripts ci-dessous |
| `modeles.ps1` | télécharge les IA locales candidates, lance le banc d'essai, le reprogramme chaque mois |
| `service.ps1` | service permanent (`jarvis service --reel`), veilleur (toutes les 5 min), mise à jour quotidienne avec retour arrière |
| `nuit.ps1` | réveil programmé du PC pour le rêve (fenêtre recalculée chaque soir), lumières OpenRGB ; `-Verifier` : BIOS + essai de réveil |
| `sauvegarde.ps1` | sauvegarde locale chaque matin, test de restauration chaque dimanche |
| `jetons.ps1` | rotation hebdomadaire des jetons du MCP distant |
| `premier_lancement.ps1` | les autorisations uniques, dans l'ordre, avec leur test automatique |

Chaque script accepte `-DryRun` (essai : rien ne change). Le contrôle de syntaxe et l'essai `-DryRun` de chaque script
tournent sur un vrai Windows dans l'intégration continue (`.github/workflows/ci.yml`, tâche `windows`).
Les anciens scripts `scripts\windows\` (jour 1) restent disponibles ; `pc\` les remplace.
