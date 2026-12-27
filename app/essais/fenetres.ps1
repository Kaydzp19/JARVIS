# Essais seulement : agit comme Kayd sur les vraies fenêtres Windows (clic sur Oui/Non, Ctrl+Alt+J, photo de l'écran).
param([string]$Quoi, [string]$Titre = '', [string]$Bouton = '', [string]$Fichier = '')
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class W {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowW(string c, string t);
  [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr h, int id);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder b, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowExW(IntPtr p, IntPtr a, string c, string t);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessageW(IntPtr h, uint m, IntPtr w, StringBuilder l);
  [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
}
'@
if ($Quoi -eq 'repondre') {
  $f = [IntPtr]::Zero
  for ($i = 0; $i -lt 2000 -and $f -eq [IntPtr]::Zero; $i++) { $f = [W]::FindWindowW('#32770', $Titre); Start-Sleep -Milliseconds 100 }
  if ($f -eq [IntPtr]::Zero) { Write-Output 'ABSENTE'; exit 1 }
  Start-Sleep -Milliseconds 300
  $b = New-Object Text.StringBuilder 2000
  [void][W]::GetWindowTextW([W]::GetDlgItem($f, 0xFFFF), $b, 2000)
  if ($Fichier) { & $PSCommandPath -Quoi photo -Fichier $Fichier }
  [Console]::OutputEncoding = [Text.Encoding]::UTF8
  Write-Output $b.ToString()
  $id = @{ oui = 6; non = 7; plus_tard = 2 }[$Bouton]
  [void][W]::PostMessageW([W]::GetDlgItem($f, $id), 0xF5, [IntPtr]::Zero, [IntPtr]::Zero)
}
if ($Quoi -eq 'attendre') {
  for ($i = 0; $i -lt 100; $i++) { if ([W]::FindWindowW('#32770', $Titre) -ne [IntPtr]::Zero) { Write-Output 'LA'; exit 0 }; Start-Sleep -Milliseconds 100 }
  Write-Output 'ABSENTE'
}
# Une fenêtre quelconque, par son titre exact ; « fermer » la ferme comme la croix.
if ($Quoi -eq 'fenetre') {
  $f = [IntPtr]::Zero
  for ($i = 0; $i -lt 200 -and $f -eq [IntPtr]::Zero; $i++) { $f = [W]::FindWindowW([NullString]::Value, $Titre); Start-Sleep -Milliseconds 100 }
  if ($f -eq [IntPtr]::Zero) { Write-Output 'ABSENTE'; exit 0 }
  Start-Sleep 8; if ($Fichier) { & $PSCommandPath -Quoi photo -Fichier $Fichier }
  if ($Bouton -eq 'fermer') { [void][W]::PostMessageW($f, 0x10, [IntPtr]::Zero, [IntPtr]::Zero) }
  Write-Output 'LA'
}
if ($Quoi -eq 'presente') { Write-Output $(if ([W]::FindWindowW('#32770', $Titre) -eq [IntPtr]::Zero) { 'ABSENTE' } else { 'LA' }) }
if ($Quoi -eq 'stop') { foreach ($k in 0x11, 0x12, 0x4A) { [W]::keybd_event($k, 0, 0, [UIntPtr]::Zero) }; Start-Sleep -Milliseconds 80; foreach ($k in 0x4A, 0x12, 0x11) { [W]::keybd_event($k, 0, 2, [UIntPtr]::Zero) } }
if ($Quoi -eq 'photo') {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $r = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $r.Width, $r.Height
  [Drawing.Graphics]::FromImage($i).CopyFromScreen(0, 0, 0, 0, $r.Size); $i.Save($Fichier)
}
# Le texte écrit dans le Bloc-notes, lu sans passer par JARVIS. ($null deviendrait un titre vide.)
if ($Quoi -eq 'blocnotes') {
  [Console]::OutputEncoding = [Text.Encoding]::UTF8
  $f = [W]::FindWindowW('Notepad', [NullString]::Value); $e = [W]::FindWindowExW($f, [IntPtr]::Zero, 'Edit', [NullString]::Value)
  if ($e -eq [IntPtr]::Zero) { $e = [W]::FindWindowExW([W]::FindWindowExW($f, [IntPtr]::Zero, 'NotepadTextBox', [NullString]::Value), [IntPtr]::Zero, 'RichEditD2DPT', [NullString]::Value) }
  $b = New-Object Text.StringBuilder 5000; [void][W]::SendMessageW($e, 0x0D, [IntPtr]4000, $b); Write-Output $b.ToString()
}
# Quelqu'un est devant le PC : une vraie touche Maj, sans effet.
if ($Quoi -eq 'present') { [W]::keybd_event(0x10, 0, 0, [UIntPtr]::Zero); [W]::keybd_event(0x10, 0, 2, [UIntPtr]::Zero) }
# Réduire la fenêtre de JARVIS, comme avec le bouton de Windows.
if ($Quoi -eq 'reduire') { [void][W]::PostMessageW([W]::FindWindowW('Tauri Window', 'JARVIS'), 0x112, [IntPtr]0xF020, [IntPtr]::Zero) }
