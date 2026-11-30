# JARVIS · températures et mémoire de la carte graphique, en direct (lecture seule).
#   powershell -ExecutionPolicy Bypass -File scripts\windows\temperatures_gpu.ps1 [-Minutes 10] [-Seuil 83]
# Utilise nvidia-smi (installé avec le pilote NVIDIA). Ctrl + C pour arrêter.

param([int]$Minutes = 10, [int]$Seuil = 83)

if (-not (Get-Command nvidia-smi -ErrorAction SilentlyContinue)) {
    Write-Host "nvidia-smi introuvable : installe le pilote NVIDIA (GeForce Experience ou nvidia.com)." -ForegroundColor Yellow
    exit 1
}
$Fin = (Get-Date).AddMinutes($Minutes)
Write-Host "heure     temp.  charge  VRAM utilisée / totale  ventilateur"
while ((Get-Date) -lt $Fin) {
    $l = nvidia-smi --query-gpu=temperature.gpu,utilization.gpu,memory.used,memory.total,fan.speed --format=csv,noheader,nounits
    $t, $u, $mu, $mt, $f = ($l -split ",") | ForEach-Object { $_.Trim() }
    $ligne = "{0}  {1,3} °C  {2,4} %  {3,6} / {4} Mo        {5} %" -f (Get-Date -Format "HH:mm:ss"), $t, $u, $mu, $mt, $f
    if ([int]$t -ge $Seuil) { Write-Host "$ligne   ⚠ CHAUD" -ForegroundColor Yellow } else { Write-Host $ligne }
    Start-Sleep -Seconds 5
}
