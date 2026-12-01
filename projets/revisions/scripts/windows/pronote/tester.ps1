# JARVIS · Pronote, jour 1 : vrai test de LECTURE (rien n'est écrit sur Pronote), rapport lisible.
#   powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\tester.ps1               (lecture + rapport)
#   powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\tester.ps1 -Synchro      (+ première synchro dans ~/.jarvis/pronote)
#   powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\pronote\tester.ps1 -Enregistrer  (+ une lecture enregistrée, rejouable, dans ~/.jarvis)
# Le rapport n'affiche que des NOMBRES (combien de devoirs, de notes…), jamais une note, une appréciation ni un secret.
param([switch]$Synchro, [switch]$Enregistrer)
$Depot = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..\..\..")).Path
$Py = Join-Path $env:USERPROFILE ".jarvis\venv-pronote\Scripts\python.exe"
if (-not (Test-Path $Py)) { Write-Host "Lance d'abord projets\revisions\scripts\windows\pronote\installer.ps1" -ForegroundColor Yellow; exit 1 }
$env:PYTHONPATH = $Depot
$args2 = @()
if ($Synchro) { $args2 += "--synchro" }
if ($Enregistrer) { $args2 += "--enregistrer" }
Push-Location $Depot
try { & $Py (Join-Path $PSScriptRoot "test_lecture.py") @args2 } finally { Pop-Location }
