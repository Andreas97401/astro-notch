# Astro for Windows: tells the app which chat is on screen, so a request from that chat is not repeated in the bar.
# Every 2 s while the Claude, ChatGPT or Codex app is in front, prints one JSON line {app, url, titre}; once with app "" when it leaves.
# url: address of the page shown by the app, read through UI Automation (Document element, Value pattern) when Windows gives it;
# titre: the window title, the server's fallback when the address cannot be read. Started and stopped by main.js.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8 # titles with accents reach Node intact
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class AstroDevant {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
}
'@
$uia = $true
try { Add-Type -AssemblyName UIAutomationClient; Add-Type -AssemblyName UIAutomationTypes } catch { $uia = $false }
$apps = @('claude', 'chatgpt', 'codex')
$dedans = $false; $cle = ''; $url = ''; $lu = [DateTime]::MinValue

function Lire-Adresse([IntPtr]$h) {
  if (-not $script:uia) { return '' }
  try {
    $el = [System.Windows.Automation.AutomationElement]::FromHandle($h)
    $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Document)
    $doc = $el.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond)
    $vp = $null
    if ($doc -and $doc.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) { return [string]$vp.Current.Value }
  } catch {}
  return ''
}

while ($true) {
  try {
    $h = [AstroDevant]::GetForegroundWindow()
    $p = [uint32]0; [void][AstroDevant]::GetWindowThreadProcessId($h, [ref]$p)
    $nom = ''; try { $nom = (Get-Process -Id $p).ProcessName.ToLower() } catch {}
    if ($apps -contains $nom) {
      $sb = New-Object System.Text.StringBuilder 512; [void][AstroDevant]::GetWindowText($h, $sb, 512); $titre = $sb.ToString()
      # the UI Automation tree is read again when the window or its title changes, otherwise every 10 s at most (costly)
      $k = "$h|$titre"
      if ($k -ne $cle -or ((Get-Date) - $lu).TotalSeconds -ge 10) { $url = Lire-Adresse $h; $cle = $k; $lu = Get-Date }
      [Console]::Out.WriteLine((@{ app = $nom; url = $url; titre = $titre } | ConvertTo-Json -Compress)); [Console]::Out.Flush(); $dedans = $true
    } elseif ($dedans) {
      [Console]::Out.WriteLine('{"app":"","url":"","titre":""}'); [Console]::Out.Flush(); $dedans = $false; $cle = ''; $url = ''
    }
  } catch {}
  Start-Sleep -Milliseconds 2000
}
