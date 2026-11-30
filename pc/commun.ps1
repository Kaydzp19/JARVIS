# JARVIS · fonctions communes des scripts pc\ (chargées par « . $PSScriptRoot\commun.ps1 »).
# Règle : toute action qui change la machine passe par Invoke-Etape ; avec -DryRun, elle est seulement AFFICHÉE.

$ErrorActionPreference = "Stop"
$Global:JarvisDepot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Global:JarvisDonnees = Join-Path $env:USERPROFILE ".jarvis"
$Global:JarvisJournal = Join-Path $Global:JarvisDonnees "pc.log"

function Write-Jarvis([string]$Texte, [string]$Couleur = "Cyan") {
    Write-Host "JARVIS · $Texte" -ForegroundColor $Couleur
    if (-not $Global:JarvisDryRun) {
        if (-not (Test-Path $Global:JarvisDonnees)) { New-Item -ItemType Directory -Path $Global:JarvisDonnees | Out-Null }
        Add-Content -Path $Global:JarvisJournal -Value ("{0} {1}" -f (Get-Date -Format s), $Texte) -Encoding UTF8
    }
}

function Invoke-Etape([string]$Quoi, [scriptblock]$Action) {
    if ($Global:JarvisDryRun) {
        Write-Host "  [essai] $Quoi" -ForegroundColor DarkGray
        return $null
    }
    Write-Jarvis $Quoi "Gray"
    return & $Action
}

function Get-JarvisPython {
    $p = Get-Command python -ErrorAction SilentlyContinue
    if (-not $p) { $p = Get-Command py -ErrorAction SilentlyContinue }
    if ($p) { return $p.Source }
    return "python"
}

function Invoke-Jarvis([string[]]$Arguments) {
    $py = Get-JarvisPython
    & $py (Join-Path $Global:JarvisDepot "jarvis.py") @Arguments
}

function Register-JarvisTache([string]$Nom, $Declencheur, [string[]]$Arguments, [switch]$Reveiller) {
    $py = Get-JarvisPython
    $action = New-ScheduledTaskAction -Execute $py -Argument (($Arguments | ForEach-Object { '"' + $_ + '"' }) -join " ") -WorkingDirectory $Global:JarvisDepot
    $reglages = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -WakeToRun:$Reveiller `
        -ExecutionTimeLimit (New-TimeSpan -Hours 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
    Invoke-Etape "tâche planifiée « $Nom »" {
        Register-ScheduledTask -TaskName $Nom -Action $action -Trigger $Declencheur -Settings $reglages -Force | Out-Null
    }
}
