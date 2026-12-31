# JARVIS ne répond plus : garder les piles d'appels de tous ses fils (sans sa mémoire), pour savoir qui attend qui.
# D'abord qui occupe le processeur, tous programmes confondus. Sans fichier : seulement ça.
# powershell -File figer.ps1 <numéro du programme> [fichier .dmp]
param([int]$Programme, [string]$Fichier)
(Get-Process -Id $PID).PriorityClass = 'High'
function Calcul { $h = @{}; Get-Process | Where-Object Id -gt 4 | ForEach-Object { $h[$_.Id] = @($_.Name, $_.TotalProcessorTime.TotalMilliseconds) }; $h }
$a = Calcul; $d0 = Get-Date; Start-Sleep 3; $b = Calcul; $ms = ((Get-Date) - $d0).TotalMilliseconds
"Processeur sur $([int]$ms) ms ($([Environment]::ProcessorCount) coeurs) : " + (($b.Keys | Where-Object { $a[$_] } | ForEach-Object { [pscustomobject]@{ n = "$($b[$_][0]) $_"; c = ($b[$_][1] - $a[$_][1]) / $ms } } | Where-Object c -gt 0.02 | Sort-Object c -Descending | Select-Object -First 8 | ForEach-Object { "$($_.n) $([math]::Round($_.c, 2))" }) -join ', ')
if (-not $Fichier) { exit }
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Piles { [DllImport("dbghelp.dll", SetLastError = true)] public static extern bool MiniDumpWriteDump(IntPtr p, uint id, IntPtr f, uint genre, IntPtr a, IntPtr b, IntPtr c); }
'@
$p = Get-Process -Id $Programme
$f = [IO.File]::Create($Fichier)
# 0x1000 : l'heure et le temps de calcul de chaque fil ; 0x20 : les modules déchargés.
$ok = [Piles]::MiniDumpWriteDump($p.Handle, $p.Id, $f.SafeFileHandle.DangerousGetHandle(), 0x1020, 0, 0, 0)
$f.Close()
"Piles gardées : $ok, $((Get-Item $Fichier).Length) octets, $($p.Threads.Count) fils"
$t = @{}; $p.Threads | ForEach-Object { $t[$_.Id] = $_.TotalProcessorTime.TotalMilliseconds }
Start-Sleep 3; $p.Refresh()
"Fils qui calculent : " + (($p.Threads | ForEach-Object { $d = $_.TotalProcessorTime.TotalMilliseconds - $t[$_.Id]; if ($d -gt 100) { "$($_.Id) ($([int]($d / 30)) %)" } }) -join ', ')
