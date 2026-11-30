# Astro for Windows: uninstaller. Double-click %LOCALAPPDATA%\Astro\uninstall.cmd, or run:
#   powershell -NoProfile -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\Astro\uninstall.ps1"
# Removes Astro's hooks from %USERPROFILE%\.claude\settings.json (backup kept next to it, nothing else touched),
# the Start menu and startup shortcuts, the app, and Astro's data (%USERPROFILE%\.local\state\duet) unless -KeepData.
param([switch]$KeepData)
$ErrorActionPreference = 'Continue'
$dest = Join-Path $env:LOCALAPPDATA 'Astro'
$shell = Join-Path $dest 'app\astro\duet\windows'
$retirer = Join-Path $shell 'desinstaller.mjs'
function Dire($fr, $en, $couleur = 'Gray') { Write-Host $fr -ForegroundColor $couleur; Write-Host $en -ForegroundColor $couleur }

Dire 'Desinstallation d''Astro...' 'Removing Astro...' 'Cyan'
Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($dest, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 800

# 1. Crochets : avec node.exe, sinon avec l'Electron d'Astro en mode Node (marche meme si Node a ete desinstalle)
$fait = $false
if (Test-Path -LiteralPath $retirer) {
  $node = $null
  try { $node = (Get-Content -LiteralPath (Join-Path $dest 'config.json') -Raw | ConvertFrom-Json).node } catch {}
  if (-not $node -or -not (Test-Path -LiteralPath $node)) { $c = Get-Command node.exe -ErrorAction SilentlyContinue; if ($c) { $node = $c.Source } }
  if ($node) { & $node $retirer; $fait = ($LASTEXITCODE -eq 0) }
  if (-not $fait) {
    foreach ($e in @((Join-Path $shell 'electron\electron.exe'), (Join-Path $shell 'node_modules\electron\dist\electron.exe'))) {
      if (-not $fait -and (Test-Path -LiteralPath $e)) { $env:ELECTRON_RUN_AS_NODE = '1'; & $e $retirer; $fait = ($LASTEXITCODE -eq 0); Remove-Item Env:ELECTRON_RUN_AS_NODE }
    }
  }
}
if (-not $fait) { Dire 'Crochets non retires : supprimez dans %USERPROFILE%\.claude\settings.json les entrees qui citent hook-accord.mjs.' 'Hooks not removed: delete the entries that mention hook-accord.mjs in %USERPROFILE%\.claude\settings.json.' 'Yellow' }

# 2. Raccourcis (menu Demarrer, demarrage de Windows) et ancienne cle Run eventuelle
foreach ($l in @((Join-Path ([Environment]::GetFolderPath('Programs')) 'Astro.lnk'), (Join-Path ([Environment]::GetFolderPath('Startup')) 'Astro.lnk'))) { Remove-Item -LiteralPath $l -Force -ErrorAction SilentlyContinue }
Remove-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'Astro' -ErrorAction SilentlyContinue

# 3. Donnees, cache Electron (astro.log), puis l'app
if (-not $KeepData) { Remove-Item -LiteralPath (Join-Path $env:USERPROFILE '.local\state\duet') -Recurse -Force -ErrorAction SilentlyContinue }
Remove-Item -LiteralPath (Join-Path $env:APPDATA 'Astro') -Recurse -Force -ErrorAction SilentlyContinue
Set-Location -LiteralPath $env:TEMP
Remove-Item -LiteralPath $dest -Recurse -Force -ErrorAction SilentlyContinue
if (Test-Path -LiteralPath $dest) { Dire "Il reste $dest (fichier ouvert) : supprimez-le apres un redemarrage." "$dest is still there (file in use): delete it after a restart." 'Yellow' }
else { Dire 'Astro est desinstalle.' 'Astro is removed.' 'Green' }
