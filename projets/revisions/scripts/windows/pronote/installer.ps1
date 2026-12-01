# JARVIS · Pronote, jour 1 : installe pronotepy dans un environnement ISOLÉ (n'affecte ni JARVIS ni le reste du PC).
# Lancement (PowerShell, dans le dossier JARVIS) :  powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\installer.ps1
# Crée %USERPROFILE%\.jarvis\venv-pronote ; rien d'autre n'est modifié. Rapport : %USERPROFILE%\.jarvis\pronote\rapport-installation.txt

$ErrorActionPreference = "Continue"
$Donnees = Join-Path $env:USERPROFILE ".jarvis"
$Venv = Join-Path $Donnees "venv-pronote"
$Rapport = Join-Path $Donnees "pronote\rapport-installation.txt"
New-Item -ItemType Directory -Force -Path (Split-Path $Rapport) | Out-Null
"Installation de pronotepy - $(Get-Date)" | Set-Content -Path $Rapport -Encoding UTF8

$Python = Get-Command python -ErrorAction SilentlyContinue
if (-not $Python) { $Python = Get-Command py -ErrorAction SilentlyContinue }
if (-not $Python) {
    $m = "Python est introuvable : lance d'abord scripts\windows\installer_outils.ps1 -Appliquer (ou installe Python 3.12 depuis python.org)."
    Write-Host $m -ForegroundColor Yellow; $m | Add-Content $Rapport; exit 1
}
if (-not (Test-Path $Venv)) {
    Write-Host "Création de l'environnement isolé : $Venv" -ForegroundColor Cyan
    & $Python.Source -m venv $Venv
}
$Py = Join-Path $Venv "Scripts\python.exe"
if (-not (Test-Path $Py)) { "Environnement isolé introuvable après création." | Add-Content $Rapport; Write-Host "Échec : voir $Rapport" -ForegroundColor Yellow; exit 1 }
& $Py -m pip install --upgrade pip 2>&1 | Out-Null
# Version fixée (celle dont JARVIS a lu le code) : pour essayer une version plus récente, change le numéro ici.
$sortie = & $Py -m pip install "pronotepy==2.15.7" 2>&1
$sortie | Add-Content $Rapport
if ($LASTEXITCODE -ne 0) { Write-Host "pip n'a pas pu installer pronotepy (Internet ? proxy ?). Détails : $Rapport" -ForegroundColor Yellow; exit 1 }
& $Py -c "import pronotepy; print('pronotepy', getattr(pronotepy, '__version__', '?'), 'installé')" 2>&1 | Tee-Object -FilePath $Rapport -Append
Write-Host "`nÉtape suivante : la connexion par QR code (projets\revisions\scripts\pronote\connexion_qr.md), puis :" -ForegroundColor Cyan
Write-Host "  powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\tester.ps1" -ForegroundColor Cyan
