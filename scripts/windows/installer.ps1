# JARVIS · jour 1 sur le PC Windows : vérifications et rapport d'installation.
# Lancement (PowerShell, dans le dossier JARVIS) :  powershell -ExecutionPolicy Bypass -File scripts\windows\installer.ps1
# Ne change rien sur la machine, sauf créer le dossier de données %USERPROFILE%\.jarvis (hors du dépôt).

$ErrorActionPreference = "Stop"
$Depot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Donnees = Join-Path $env:USERPROFILE ".jarvis"

Write-Host "JARVIS · installation (dossier : $Depot)" -ForegroundColor Cyan

# 1. Python
$Python = Get-Command python -ErrorAction SilentlyContinue
if (-not $Python) { $Python = Get-Command py -ErrorAction SilentlyContinue }
if (-not $Python) {
    Write-Host "Python est introuvable. Installe-le depuis https://www.python.org (coche « Add python.exe to PATH »)." -ForegroundColor Yellow
    exit 1
}
& $Python.Source --version

# 2. Dossier de données, hors du dépôt
if (-not (Test-Path $Donnees)) { New-Item -ItemType Directory -Path $Donnees | Out-Null }
Write-Host "Données de JARVIS : $Donnees"

# 3. Rapport (lecture seule) : Python, RAM, GPU, Ollama, disque, veille
& $Python.Source (Join-Path $PSScriptRoot "verifier_pc.py")

# 4. Tests de JARVIS (aucune donnée réelle n'est touchée)
Write-Host "`nTests automatiques…" -ForegroundColor Cyan
Push-Location $Depot
try { & $Python.Source jarvis.py tests } finally { Pop-Location }

Write-Host "`nÉtapes suivantes : JOUR1.md (13 points). Réveil de nuit : scripts\windows\tache_reveil.ps1" -ForegroundColor Cyan
