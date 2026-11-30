# JARVIS · SAUVEGARDE locale de ~/.jarvis chaque nuit (06:15) + TEST DE RESTAURATION chaque dimanche.
#
#   powershell -ExecutionPolicy Bypass -File pc\sauvegarde.ps1 -DryRun
#   ... -Cible "D:\JARVIS-sauvegardes"   (par défaut : réglage sauvegarde_dossier, sinon %USERPROFILE%\JARVIS-sauvegardes)
#
# Les anciennes sauvegardes sont rangées dans _anciennes\ (jamais supprimées par JARVIS). Les secrets restent dans le
# gestionnaire d'identifiants de Windows : ils ne sont pas copiés.

param([switch]$DryRun, [string]$Cible = "")
$Global:JarvisDryRun = [bool]$DryRun
. (Join-Path $PSScriptRoot "commun.ps1")

if (-not $Cible) { $Cible = Join-Path $env:USERPROFILE "JARVIS-sauvegardes" }
$Outil = Join-Path $Global:JarvisDepot "outils\sauvegarde.py"
Invoke-Etape "dossier de sauvegarde $Cible" { New-Item -ItemType Directory -Force -Path $Cible | Out-Null }
Register-JarvisTache -Nom "JARVIS - sauvegarde" -Declencheur (New-ScheduledTaskTrigger -Daily -At "06:15") `
    -Arguments @($Outil, "sauver", "--source", $Global:JarvisDonnees, "--cible", $Cible, "--garder", "14")
Register-JarvisTache -Nom "JARVIS - test de restauration" -Declencheur (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At "06:40") `
    -Arguments @($Outil, "tester", "--cible", $Cible)
Write-Jarvis "sauvegarde chaque matin et test de restauration chaque dimanche vers $Cible." "Green"
