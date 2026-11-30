# Astro for Windows: tells the app when a full-screen app (game, video, presentation) is in front, so the bar can hide.
# Prints the SHQueryUserNotificationState value each time it changes. Started and stopped by main.js.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class AstroQuns {
  [DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);
}
'@
$last = -1
while ($true) {
  $s = 0
  [void][AstroQuns]::SHQueryUserNotificationState([ref]$s)
  if ($s -ne $last) { [Console]::Out.WriteLine($s); [Console]::Out.Flush(); $last = $s }
  Start-Sleep -Milliseconds 1500
}
