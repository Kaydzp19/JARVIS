# JARVIS ne répond plus : garder les piles d'appels de tous ses fils (sans sa mémoire), pour savoir qui attend qui.
# powershell -File figer.ps1 <numéro du programme> <fichier .dmp>
param([int]$Programme, [string]$Fichier)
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
