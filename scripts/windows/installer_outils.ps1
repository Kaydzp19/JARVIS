# JARVIS · installation des outils du PC (une seule fois). PAR DÉFAUT : montre seulement ce qui serait fait.
#   powershell -ExecutionPolicy Bypass -File scripts\windows\installer_outils.ps1            (liste, rien n'est installé)
#   powershell -ExecutionPolicy Bypass -File scripts\windows\installer_outils.ps1 -Appliquer (installe)
# Utilise winget (inclus dans Windows 11). Chaque étape est indépendante : un échec n'arrête pas les autres.
# Rapport lisible : %USERPROFILE%\.jarvis\rapport-outils.txt
# Taille à prévoir : ~15 Go (modèles compris). Rien n'envoie tes données sur Internet.

param([switch]$Appliquer)

$Rapport = Join-Path $env:USERPROFILE ".jarvis\rapport-outils.txt"
New-Item -ItemType Directory -Force -Path (Split-Path $Rapport) | Out-Null
"Rapport d'installation des outils JARVIS - $(Get-Date)" | Set-Content -Path $Rapport -Encoding UTF8

$Etapes = @(
    @{ Nom = "Python 3.12";                 Cmd = "winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements" },
    @{ Nom = "Git";                         Cmd = "winget install -e --id Git.Git --accept-package-agreements --accept-source-agreements" },
    @{ Nom = "Application NVIDIA (pilote)"; Cmd = "winget install -e --id Nvidia.GeForceExperience --accept-package-agreements --accept-source-agreements" },
    @{ Nom = "Ollama (modèles locaux)";     Cmd = "winget install -e --id Ollama.Ollama --accept-package-agreements --accept-source-agreements" },
    @{ Nom = "Tesseract OCR";               Cmd = "winget install -e --id UB-Mannheim.TesseractOCR --accept-package-agreements --accept-source-agreements" },
    @{ Nom = "Tesseract : langue française"; Cmd = "Invoke-WebRequest -Uri https://github.com/tesseract-ocr/tessdata/raw/main/fra.traineddata -OutFile `"$env:ProgramFiles\Tesseract-OCR\tessdata\fra.traineddata`"" },
    @{ Nom = "Bibliothèques Python (PDF, OCR, audio, mesures)"; Cmd = "python -m pip install --upgrade pymupdf pytesseract pillow faster-whisper psutil nvidia-ml-py" },
    @{ Nom = "Modèle de test (7-8 B)";      Cmd = "ollama pull qwen2.5:7b" },
    @{ Nom = "Modèle 14 B";                 Cmd = "ollama pull qwen2.5:14b" },
    @{ Nom = "Modèle du sens des notes";    Cmd = "ollama pull nomic-embed-text" },
    @{ Nom = "Modèle de vision (manuscrit)"; Cmd = "ollama pull qwen2.5vl:7b" }
)

$Echecs = 0
foreach ($e in $Etapes) {
    if (-not $Appliquer) { Write-Host "[à faire] $($e.Nom)  ->  $($e.Cmd)"; continue }
    Write-Host "== $($e.Nom) ==" -ForegroundColor Cyan
    try {
        Invoke-Expression $e.Cmd
        if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "code de sortie $LASTEXITCODE" }
        "OK      $($e.Nom)" | Add-Content -Path $Rapport -Encoding UTF8
    } catch {
        $Echecs++
        "ÉCHEC   $($e.Nom) : $($_.Exception.Message)" | Add-Content -Path $Rapport -Encoding UTF8
        "        À refaire à la main : $($e.Cmd)" | Add-Content -Path $Rapport -Encoding UTF8
        Write-Host "Échec : $($e.Nom) (détail dans le rapport)" -ForegroundColor Yellow
    }
}
if (-not $Appliquer) { Write-Host "`nRien n'a été installé. Relance avec -Appliquer." -ForegroundColor Yellow; exit 0 }
Write-Host "`n$Echecs échec(s). Rapport : $Rapport" -ForegroundColor Cyan
Write-Host "Ferme et rouvre PowerShell (pour que Python et Git soient trouvés), puis : scripts\windows\installer.ps1"
