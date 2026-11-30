# JARVIS · PREMIER LANCEMENT : les autorisations UNIQUES, dans l'ordre (demo\donnees\autorisations.json,
# docs\AUTORISATIONS_UNIQUES.md). Pour chacune : ce qu'il faut faire, puis le test automatique.
# L'assistant graphique est la page « Ma journée › Premier lancement » ; ce script en est la version console.
#
#   powershell -ExecutionPolicy Bypass -File pc\premier_lancement.ps1 -DryRun

param([switch]$DryRun)
$Global:JarvisDryRun = [bool]$DryRun
. (Join-Path $PSScriptRoot "commun.ps1")

$Liste = (Get-Content (Join-Path $Global:JarvisDepot "demo\donnees\autorisations.json") -Raw -Encoding UTF8 | ConvertFrom-Json).autorisations
$Fait = Join-Path $Global:JarvisDonnees "autorisations.json"
$Etat = @{}
if (Test-Path $Fait) { (Get-Content $Fait -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $Etat[$_.Name] = $_.Value } }

foreach ($a in ($Liste | Sort-Object ordre)) {
    if ($Etat[$a.id] -eq "ok") { Write-Host ("  ✅ {0}. {1}" -f $a.ordre, $a.titre) -ForegroundColor DarkGreen; continue }
    Write-Jarvis ("{0}. {1}  ({2})" -f $a.ordre, $a.titre, $a.ou)
    Write-Host "     $($a.comment)"
    if ($DryRun) { Write-Host "  [essai] test automatique : $($a.test)" -ForegroundColor DarkGray; continue }
    Read-Host "     Appuyez sur Entrée une fois l'étape faite (ou Ctrl+C pour reprendre plus tard)" | Out-Null
    Push-Location $Global:JarvisDepot
    try {
        if ($a.test -like "python *") {
            $morceaux = ($a.test -replace "^python ", "").Split(" ")
            & (Get-JarvisPython) @morceaux
        } else {
            Invoke-Expression $a.test                        # ex. pwsh pc/nuit.ps1 -Verifier (commande de la liste publique)
        }
    } finally { Pop-Location }
    if ($LASTEXITCODE -eq 0) { $Etat[$a.id] = "ok"; Write-Host "     ✅ $($a.attendu)" -ForegroundColor Green }
    else { Write-Host "     ⚠ le test ne passe pas encore : refaites l'étape puis relancez ce script." -ForegroundColor Yellow; break }
    $Etat | ConvertTo-Json | Set-Content -Path $Fait -Encoding UTF8
}
