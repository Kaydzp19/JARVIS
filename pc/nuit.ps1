# JARVIS · la NUIT : le PC ne s'éteint jamais ; il dort, se réveille seul (horloge du BIOS / minuteur de réveil)
# pour le rêve, s'arrête strictement à 05:45 au plus tard, puis se rendort. Lumières RGB éteintes la nuit (OpenRGB).
#
#   powershell -ExecutionPolicy Bypass -File pc\nuit.ps1 -DryRun
#   ... -Verifier   liste de vérification du BIOS + essai de réveil (veille de 2 minutes, avec votre accord à l'écran)
#
# L'heure du réveil vient de la fenêtre du rêve calculée chaque jour à partir de vos marqueurs de sommeil (bus iCloud) :
# python jarvis.py bus fenetre. La tâche est recalée chaque soir à 21:13.

param([switch]$DryRun, [switch]$Verifier)
$Global:JarvisDryRun = [bool]$DryRun
. (Join-Path $PSScriptRoot "commun.ps1")

if ($Verifier) {
    Write-Jarvis "BIOS (une seule fois, touche Suppr au démarrage) :"
    Write-Host "  1. « Resume by RTC Alarm » / « Wake on RTC » : Activé (l'heure est laissée à Windows)."
    Write-Host "  2. « Restore on AC Power Loss » : Power On (le PC repart après une coupure)."
    Write-Host "  3. « ErP Ready » : Désactivé (sinon le réveil programmé ne marche pas)."
    Write-Host "  4. Windows : powercfg /a doit lister S3 ou « veille moderne » ; minuteurs de réveil autorisés."
    Invoke-Etape "autoriser les minuteurs de réveil (alimentation actuelle)" {
        powercfg /SETACVALUEINDEX SCHEME_CURRENT SUB_SLEEP RTCWAKE 1
        powercfg /SETACTIVE SCHEME_CURRENT
    }
    Invoke-Etape "essai : réveil dans 2 minutes, puis mise en veille" {
        $essai = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2)
        Register-JarvisTache -Nom "JARVIS - essai de réveil" -Declencheur $essai -Arguments @((Join-Path $Global:JarvisDepot "jarvis.py"), "diagnostic") -Reveiller
        Add-Type -AssemblyName System.Windows.Forms
        [System.Windows.Forms.Application]::SetSuspendState("Suspend", $false, $false) | Out-Null
    }
    return
}

$Jarvis = Join-Path $Global:JarvisDepot "jarvis.py"
$Fenetre = $null
if (-not $DryRun) { $Fenetre = (Invoke-Jarvis @("bus", "fenetre")) | Out-String }
$Reveil = "23:55"
if ($Fenetre -match "'reveil_pc': '(\d\d:\d\d)'") { $Reveil = $Matches[1] }

# La nuit : réveil du PC, rêve (arrêt strict 05:45), puis retour en veille
Register-JarvisTache -Nom "JARVIS - nuit" -Declencheur (New-ScheduledTaskTrigger -Daily -At $Reveil) -Arguments @($Jarvis, "dormir", "--attendre") -Reveiller
$Recaler = New-ScheduledTaskAction -Execute "powershell.exe" -Argument ('-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $PSScriptRoot "nuit.ps1") + '"')
Invoke-Etape "tâche planifiée « JARVIS - recaler la nuit » (21:13)" {
    Register-ScheduledTask -TaskName "JARVIS - recaler la nuit" -Action $Recaler -Trigger (New-ScheduledTaskTrigger -Daily -At "21:13") -Force | Out-Null
}

# Lumières : OpenRGB en profil « nuit » (tout éteint) pendant la fenêtre du rêve, « jour » le matin
$OpenRGB = Join-Path $env:ProgramFiles "OpenRGB\OpenRGB.exe"
foreach ($p in @(@{ Nom = "JARVIS - lumières nuit"; Heure = $Reveil; Profil = "nuit" }, @{ Nom = "JARVIS - lumières jour"; Heure = "06:05"; Profil = "jour" })) {
    $a = New-ScheduledTaskAction -Execute $OpenRGB -Argument "--profile $($p.Profil)"
    Invoke-Etape "lumières : profil « $($p.Profil) » à $($p.Heure)" {
        Register-ScheduledTask -TaskName $p.Nom -Action $a -Trigger (New-ScheduledTaskTrigger -Daily -At $p.Heure) -Force | Out-Null
    }
}
Write-Jarvis "nuit programmée : réveil du PC à $Reveil, fin du rêve au plus tard à 05:45." "Green"
