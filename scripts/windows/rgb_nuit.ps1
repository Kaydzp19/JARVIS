# JARVIS · lumières RGB éteintes la nuit (OpenRGB, gratuit). PAR DÉFAUT : montre seulement ce qui serait fait.
#   1. Installer OpenRGB (openrgb.org), créer deux profils dans OpenRGB : « nuit » (tout éteint) et « jour ».
#   2. powershell -ExecutionPolicy Bypass -File scripts\windows\rgb_nuit.ps1 -Appliquer
# Crée deux tâches : 23:50 profil « nuit », 06:05 profil « jour ». Sans OpenRGB : voir CONSEILS.md (réglage BIOS).

param([switch]$Appliquer, [string]$OpenRGB = "$env:ProgramFiles\OpenRGB\OpenRGB.exe")

if (-not (Test-Path $OpenRGB)) { Write-Host "OpenRGB introuvable ($OpenRGB). Plan B : BIOS, « LED in sleep state : Off » (CONSEILS.md)." -ForegroundColor Yellow; exit 1 }
foreach ($t in @(@{ Nom = "JARVIS - RGB nuit (23h50)"; Heure = "23:50"; Profil = "nuit" }, @{ Nom = "JARVIS - RGB jour (06h05)"; Heure = "06:05"; Profil = "jour" })) {
    Write-Host "Tâche « $($t.Nom) » : $OpenRGB --profile $($t.Profil)"
    if ($Appliquer) {
        Register-ScheduledTask -TaskName $t.Nom -Force -Trigger (New-ScheduledTaskTrigger -Daily -At $t.Heure) `
            -Action (New-ScheduledTaskAction -Execute $OpenRGB -Argument "--profile $($t.Profil)") | Out-Null
    }
}
if (-not $Appliquer) { Write-Host "Rien n'a été fait. Relance avec -Appliquer." -ForegroundColor Yellow }
