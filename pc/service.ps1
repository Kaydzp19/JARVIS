# JARVIS · SERVICE permanent + VEILLEUR + MISES À JOUR (avec retour arrière automatique).
#
#   powershell -ExecutionPolicy Bypass -File pc\service.ps1 -DryRun
#   ... -Retirer   retire les tâches (rien d'autre n'est touché)
#
# - « JARVIS - service »      : à l'ouverture de session, python jarvis.py service --reel (relancé s'il s'arrête) ;
# - « JARVIS - veilleur »     : toutes les 5 min, vérifie le battement de cœur, relance au plus 3 fois par heure, sinon alerte ;
# - « JARVIS - mise à jour »  : chaque jour, avance sur main (ce que vous avez fusionné), tests, retour arrière si rouge.

param([switch]$DryRun, [switch]$Retirer)
$Global:JarvisDryRun = [bool]$DryRun
. (Join-Path $PSScriptRoot "commun.ps1")

$Noms = @("JARVIS - service", "JARVIS - veilleur", "JARVIS - mise à jour")
if ($Retirer) {
    foreach ($n in $Noms) { Invoke-Etape "retirer « $n »" { Unregister-ScheduledTask -TaskName $n -Confirm:$false -ErrorAction SilentlyContinue } }
    return
}
$Jarvis = Join-Path $Global:JarvisDepot "jarvis.py"
Register-JarvisTache -Nom "JARVIS - service" -Declencheur (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) -Arguments @($Jarvis, "service", "--reel")

$Cinq = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 5)
$Relancer = 'schtasks /Run /TN "JARVIS - service"'
Register-JarvisTache -Nom "JARVIS - veilleur" -Declencheur $Cinq -Arguments @((Join-Path $Global:JarvisDepot "outils\veilleur.py"), "--relancer", $Relancer)

$Jour = New-ScheduledTaskTrigger -Daily -At "12:47"
Register-JarvisTache -Nom "JARVIS - mise à jour" -Declencheur $Jour -Arguments @((Join-Path $Global:JarvisDepot "outils\mise_a_jour.py"), "--branche", "main")
Write-Jarvis "service, veilleur et mises à jour en place." "Green"
