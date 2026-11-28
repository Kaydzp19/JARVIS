# JARVIS · minuteurs de réveil : sans eux, la tâche de 23:55 ne réveille pas le PC.
#
#   powershell -ExecutionPolicy Bypass -File scripts\windows\minuteurs_reveil.ps1             (état, lecture seule)
#   powershell -ExecutionPolicy Bypass -File scripts\windows\minuteurs_reveil.ps1 -Appliquer  (autorise les minuteurs, sur secteur)
#
# Montre : les états de veille possibles (powercfg /a), les minuteurs actifs (powercfg /waketimers)
# et le réglage « Autoriser les minuteurs de réveil » du mode d'alimentation actuel.

param([switch]$Appliquer)

Write-Host "== États de veille disponibles (powercfg /a) ==" -ForegroundColor Cyan
powercfg /a
Write-Host "`n== Minuteurs de réveil actifs (powercfg /waketimers) ==" -ForegroundColor Cyan
powercfg /waketimers
Write-Host "`n== Réglage « Autoriser les minuteurs de réveil » (0 = non, 1 = oui, 2 = importants seulement) ==" -ForegroundColor Cyan
powercfg /query SCHEME_CURRENT SUB_SLEEP RTCWAKE

if ($Appliquer) {
    powercfg /setacvalueindex SCHEME_CURRENT SUB_SLEEP RTCWAKE 1
    powercfg /setactive SCHEME_CURRENT
    Write-Host "`nMinuteurs de réveil autorisés (sur secteur) pour le mode d'alimentation actuel." -ForegroundColor Green
} else {
    Write-Host "`nRien n'a été changé. Relance avec -Appliquer pour autoriser les minuteurs de réveil." -ForegroundColor Yellow
}
Write-Host "Astuce : « Démarrage rapide » (Panneau de configuration > Options d'alimentation) peut gêner le réveil ; voir CONSEILS.md."
