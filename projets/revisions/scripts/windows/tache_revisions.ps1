# JARVIS · RÉVISIONS : toutes les 15 minutes, relit le calendrier « Révisions », synchronise Pronote à son rythme
# (3 h, ou avant une séance), replanifie, puis prépare les notes de séance qui approchent (veille 19 h / 30 min avant).
#
#   powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\tache_revisions.ps1            (montre ce qui sera fait)
#   powershell -ExecutionPolicy Bypass -File projets\revisions\scripts\windows\tache_revisions.ps1 -Appliquer (crée la tâche)
#   ... -Retirer                                                                            (supprime la tâche)
#
# À ne faire qu'après JOUR1_COFFRE, JOUR1_PRONOTE, JOUR1_AGENDA et JOUR1_SEANCES (tout vérifié à la main d'abord).
# La tâche tourne sous TON compte, seulement sur la machine d'écriture.

param([switch]$Appliquer, [switch]$Retirer)

$Depot = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..\..")).Path
$Python = Join-Path $env:USERPROFILE ".jarvis\venv-pronote\Scripts\python.exe"   # celui qui a pronotepy
if (-not (Test-Path $Python)) { $Python = (Get-Command python -ErrorAction SilentlyContinue).Source }
$Nom = "JARVIS - révisions (15 min)"

if ($Retirer) {
    if (Get-ScheduledTask -TaskName $Nom -ErrorAction SilentlyContinue) { Unregister-ScheduledTask -TaskName $Nom -Confirm:$false; Write-Host "Tâche retirée : $Nom" }
    exit 0
}
$Commande = "-c `"import subprocess,sys; subprocess.run([sys.executable,'jarvis.py','revisions','cycle','--raison','rythme']); subprocess.run([sys.executable,'jarvis.py','revisions','preparer'])`""
Write-Host "Tâche « $Nom » : toutes les 15 min, dans $Depot :"
Write-Host "    $Python jarvis.py revisions cycle --raison rythme"
Write-Host "    $Python jarvis.py revisions preparer"
if (-not $Appliquer) { Write-Host "`nRien n'a été fait. Relance avec -Appliquer pour créer la tâche." -ForegroundColor Yellow; exit 0 }
if (-not $Python) { Write-Host "Python introuvable : lance d'abord scripts\windows\installer.ps1." -ForegroundColor Yellow; exit 1 }

$Action = New-ScheduledTaskAction -Execute $Python -Argument $Commande -WorkingDirectory $Depot
$Declencheur = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15)
$Options = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName $Nom -Action $Action -Trigger $Declencheur -Settings $Options `
    -Description "JARVIS : calendrier relu, Pronote (lecture seule) à son rythme, planning, notes de séance." -Force | Out-Null
Write-Host "Tâche créée : $Nom (Planificateur de tâches : Win + R, taskschd.msc)" -ForegroundColor Green
