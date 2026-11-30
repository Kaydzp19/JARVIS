# JARVIS · la NUIT : le PC se réveille à 23:55, JARVIS attend minuit, rêve jusqu'à 05:45 (arrêt
# strict), puis repasse en veille à 06:00.
#
#   powershell -ExecutionPolicy Bypass -File scripts\windows\tache_reveil.ps1            (montre ce qui sera fait)
#   powershell -ExecutionPolicy Bypass -File scripts\windows\tache_reveil.ps1 -Appliquer (crée les tâches)
#   ... -Appliquer -MiseEnVeille   (ajoute la mise en veille à 06:00 ; facultatif)
#   ... -Retirer                   (supprime les tâches JARVIS)
#
# Les tâches tournent sous TON compte (pas besoin d'administrateur). Pour que le réveil marche,
# les « minuteurs de réveil » doivent être autorisés : scripts\windows\minuteurs_reveil.ps1.
# Si le PC ne se réveille toujours pas : PLAN_B_BIOS.md (réveil par le BIOS).

param([switch]$Appliquer, [switch]$MiseEnVeille, [switch]$Retirer)

$Depot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Python = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $Python) { $Python = (Get-Command py -ErrorAction SilentlyContinue).Source }
$NomNuit = "JARVIS - nuit (23h55)"
$NomVeille = "JARVIS - veille (06h00)"

if ($Retirer) {
    foreach ($n in @($NomNuit, $NomVeille)) {
        if (Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue) {
            Unregister-ScheduledTask -TaskName $n -Confirm:$false
            Write-Host "Tâche retirée : $n"
        }
    }
    exit 0
}

Write-Host "Tâche « $NomNuit » : chaque jour à 23:55, réveille le PC et lance :"
Write-Host "    $Python jarvis.py dormir --attendre   (dans $Depot)"
if ($MiseEnVeille) { Write-Host "Tâche « $NomVeille » : chaque jour à 06:00, remet le PC en veille." }
if (-not $Appliquer) { Write-Host "`nRien n'a été fait. Relance avec -Appliquer pour créer la tâche." -ForegroundColor Yellow; exit 0 }
if (-not $Python) { Write-Host "Python introuvable : lance d'abord installer.ps1." -ForegroundColor Yellow; exit 1 }

$Action = New-ScheduledTaskAction -Execute $Python -Argument "jarvis.py dormir --attendre" -WorkingDirectory $Depot
$Declencheur = New-ScheduledTaskTrigger -Daily -At "23:55"
$Options = New-ScheduledTaskSettingsSet -WakeToRun -StartWhenAvailable -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 6 -Minutes 15)
Register-ScheduledTask -TaskName $NomNuit -Action $Action -Trigger $Declencheur -Settings $Options `
    -Description "JARVIS : nuit complète 00:00-05:45 (sauvegarde, tri, analyse, rêve, réveil)." -Force | Out-Null
Write-Host "Tâche créée : $NomNuit" -ForegroundColor Green

if ($MiseEnVeille) {
    # Mise en veille (S3) à 06:00. Si la veille prolongée est active, Windows pourrait hiberner :
    # vérifie avec « powercfg /a » (rapport d'installation).
    $Veille = New-ScheduledTaskAction -Execute "rundll32.exe" -Argument "powrprof.dll,SetSuspendState 0,1,0"
    Register-ScheduledTask -TaskName $NomVeille -Action $Veille -Trigger (New-ScheduledTaskTrigger -Daily -At "06:00") `
        -Description "JARVIS : retour en veille après la nuit." -Force | Out-Null
    Write-Host "Tâche créée : $NomVeille" -ForegroundColor Green
}
Write-Host "Vérifie dans le Planificateur de tâches (Win + R, taskschd.msc), dossier « Bibliothèque »."
