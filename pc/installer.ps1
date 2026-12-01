# JARVIS · INSTALLATION COMPLÈTE sur le PC Windows (une seule commande, relançable sans risque).
#
#   powershell -ExecutionPolicy Bypass -File pc\installer.ps1 -DryRun     montre tout ce qui serait fait, ne change rien
#   powershell -ExecutionPolicy Bypass -File pc\installer.ps1             installe
#
# Fait, dans l'ordre : logiciels (winget), bibliothèques Python, dossier ~/.jarvis, IA locales + banc d'essai,
# service + veilleur + mises à jour, nuit (réveil programmé, lumières), sauvegarde, puis ouvre le premier lancement.
# N'écrit jamais de secret sur le disque : les autorisations se font dans l'assistant (gestionnaire d'identifiants).

param([switch]$DryRun, [switch]$SansModeles)
$Global:JarvisDryRun = [bool]$DryRun
. (Join-Path $PSScriptRoot "commun.ps1")

Write-Jarvis "installation (dépôt : $Global:JarvisDepot)$(if ($DryRun) { ' — ESSAI, rien ne change' })"

# 1. Logiciels (winget, sans question)
$Logiciels = @("Python.Python.3.12", "Git.Git", "OpenJS.NodeJS.LTS", "Ollama.Ollama", "UB-Mannheim.TesseractOCR",
               "Cloudflare.cloudflared", "CalcProgrammer1.OpenRGB")
foreach ($id in $Logiciels) {
    Invoke-Etape "winget : $id" {
        winget install --id $id --exact --silent --accept-package-agreements --accept-source-agreements --disable-interactivity | Out-Null
    }
}

# 2. Bibliothèques Python (dont les dépendances LOURDES : voix et transcription, sur la carte graphique)
$Paquets = @("keyring", "psutil", "pynvml", "faster-whisper", "openwakeword", "piper-tts", "playwright")
Invoke-Etape "pip : $($Paquets -join ', ')" { & (Get-JarvisPython) -m pip install --upgrade --quiet @Paquets }
Invoke-Etape "pont Pronote (plan B, Node)" { Push-Location (Join-Path $Global:JarvisDepot "projets\revisions\scripts\pronote"); try { npm install --silent pawnote } finally { Pop-Location } }

# 3. Dossier de données, hors du dépôt et hors d'iCloud
Invoke-Etape "dossier de données $Global:JarvisDonnees" { New-Item -ItemType Directory -Force -Path $Global:JarvisDonnees | Out-Null }

# 4. IA locales + banc d'essai
if (-not $SansModeles) { & (Join-Path $PSScriptRoot "modeles.ps1") -DryRun:$DryRun }

# 5. Service, veilleur, mises à jour ; 6. nuit ; 7. sauvegarde ; 8. rotation des jetons
& (Join-Path $PSScriptRoot "service.ps1") -DryRun:$DryRun
& (Join-Path $PSScriptRoot "nuit.ps1") -DryRun:$DryRun
& (Join-Path $PSScriptRoot "sauvegarde.ps1") -DryRun:$DryRun
& (Join-Path $PSScriptRoot "jetons.ps1") -DryRun:$DryRun

# 9. Tests, puis le premier lancement (autorisations uniques, dans l'ordre)
Invoke-Etape "tests automatiques" { Push-Location $Global:JarvisDepot; try { Invoke-Jarvis @("tests") } finally { Pop-Location } }
& (Join-Path $PSScriptRoot "premier_lancement.ps1") -DryRun:$DryRun
Write-Jarvis "installation terminée. Suite : docs\AUTORISATIONS_UNIQUES.md (une seule fois)." "Green"
