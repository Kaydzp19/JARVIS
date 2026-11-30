# JARVIS · IA LOCALES : télécharge les modèles candidats (config\modeles_candidats.json), lance le banc d'essai
# qui choisit le meilleur pour les niveaux 2 à 4 (carte graphique 12 Go), et programme le banc chaque mois.
#
#   powershell -ExecutionPolicy Bypass -File pc\modeles.ps1 -DryRun

param([switch]$DryRun)
$Global:JarvisDryRun = [bool]$DryRun
. (Join-Path $PSScriptRoot "commun.ps1")

$Config = Get-Content (Join-Path $Global:JarvisDepot "config\modeles_candidats.json") -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($m in $Config.candidats) {
    $nom = if ($m.nom) { $m.nom } else { $m }
    Invoke-Etape "ollama pull $nom" { ollama pull $nom }
}
Invoke-Etape "banc d'essai des modèles (30 scénarios, environ 30 min)" { Invoke-Jarvis @("modeles", "benchmark") }
$Mois = New-ScheduledTaskTrigger -Weekly -WeeksInterval 4 -DaysOfWeek Sunday -At "14:10"
Register-JarvisTache -Nom "JARVIS - banc des modèles" -Declencheur $Mois -Arguments @((Join-Path $Global:JarvisDepot "jarvis.py"), "modeles", "benchmark")
