# JARVIS · ROTATION des jetons du MCP distant (Claude, Gemini) : chaque semaine, un jeton de plus de 30 jours est
# remplacé ; le nouveau est rangé dans le gestionnaire d'identifiants de Windows (jamais affiché, jamais dans un fichier)
# et une notification « à voir » vous rappelle de le recoller dans le connecteur.
#
#   powershell -ExecutionPolicy Bypass -File pc\jetons.ps1 -DryRun
#   ... -Maintenant   fait la rotation tout de suite (au lieu de programmer la tâche)

param([switch]$DryRun, [switch]$Maintenant)
$Global:JarvisDryRun = [bool]$DryRun
. (Join-Path $PSScriptRoot "commun.ps1")

$Outil = Join-Path $Global:JarvisDepot "outils\rotation_jetons.py"
if ($Maintenant) {
    Invoke-Etape "rotation des jetons de plus de 30 jours" { & (Get-JarvisPython) $Outil }
    return
}
Register-JarvisTache -Nom "JARVIS - rotation des jetons" -Declencheur (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At "19:23") -Arguments @($Outil)
