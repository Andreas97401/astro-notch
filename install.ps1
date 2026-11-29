# Astro for Windows: installer. Double-click install.cmd, or run:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
# Installs to %LOCALAPPDATA%\Astro, adds Astro to the Start menu and to startup, then starts it.
# Electron ships inside the zip (app\astro\duet\windows\electron); if it is missing, it is downloaded with npm.
# -Update -Silent : lance par Astro pour une mise a jour (aucune question, journal dans %LOCALAPPDATA%\Astro\update.log).
param([switch]$NoStart, [switch]$Update, [switch]$Silent)
$ErrorActionPreference = 'Stop'
$src = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:LOCALAPPDATA 'Astro'
$shell = Join-Path $dest 'app\astro\duet\windows'
function Dire($fr, $en, $couleur = 'Gray') { Write-Host $fr -ForegroundColor $couleur; Write-Host $en -ForegroundColor $couleur }
if ($Silent) { New-Item -ItemType Directory -Force -Path $dest | Out-Null; try { Start-Transcript -LiteralPath (Join-Path $dest 'update.log') -Append | Out-Null } catch {} }
function Arret($fr, $en) { Write-Host ''; Dire $fr $en 'Red'; Write-Host ''; exit 1 }

Dire 'Installation d''Astro...' 'Installing Astro...' 'Cyan'

# 0. Fichiers venus d'Internet (zip telecharge) : on retire la marque, sinon Windows bloque les scripts et electron.exe
Get-ChildItem -LiteralPath $src -Recurse -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue

# 1. Node.js 20+ : les crochets de Claude Code lancent le script d'Astro avec node.exe
function Trouver-Node {
  $c = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($p in @("$env:ProgramFiles\nodejs\node.exe", "${env:ProgramFiles(x86)}\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe")) { if ($p -and (Test-Path -LiteralPath $p)) { return $p } }
  return $null
}
$node = Trouver-Node
if (-not $node) {
  Dire 'Node.js est absent. Astro en a besoin (version 20 ou plus) : https://nodejs.org' 'Node.js is missing. Astro needs version 20 or later: https://nodejs.org' 'Yellow'
  if (-not $Silent -and (Get-Command winget -ErrorAction SilentlyContinue)) {
    $r = Read-Host 'Installer Node.js LTS maintenant avec winget ? / Install Node.js LTS now with winget? (o/y = oui/yes)'
    if ($r -match '^[oOyY]') { & winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements; $node = Trouver-Node }
  }
  if (-not $node) { Arret 'Installez Node.js LTS depuis https://nodejs.org (ou : winget install OpenJS.NodeJS.LTS), puis relancez install.cmd.' 'Install Node.js LTS from https://nodejs.org (or: winget install OpenJS.NodeJS.LTS), then run install.cmd again.' }
}
$major = 0; try { $major = [int](& $node -p "process.versions.node.split('.')[0]") } catch {}
if ($major -lt 20) { Arret "Node.js $major trouve ($node) : Astro a besoin de la version 20 ou plus. Mettez-le a jour depuis https://nodejs.org." "Node.js $major found ($node): Astro needs version 20 or later. Update it from https://nodejs.org." }
Dire "Node.js ${major} : $node" "Node.js ${major}: $node"

# 2. Claude Code : settings.json est cree s'il manque, mais sans Claude Code les crochets ne servent a rien
$settings = Join-Path $env:USERPROFILE '.claude\settings.json'
if (-not (Test-Path -LiteralPath $settings)) { Dire 'Claude Code ne semble pas encore ouvert sur ce PC : ouvrez-le une fois (ou l''app Claude, onglet Code).' 'Claude Code does not seem to have been opened on this PC yet: open it once (or the Claude app, Code tab).' 'Yellow' }

# 3. Arreter un Astro qui tourne, copier les fichiers
Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($dest, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 700
New-Item -ItemType Directory -Force -Path $dest | Out-Null
# Copie dans app-neuf, puis echange : une copie interrompue ne laisse jamais une installation a moitie remplacee
$app = Join-Path $dest 'app'; $neuf = Join-Path $dest 'app-neuf'; $ancien = Join-Path $dest 'app-ancien'
Remove-Item -LiteralPath $neuf, $ancien -Recurse -Force -ErrorAction SilentlyContinue
if (Test-Path -LiteralPath (Join-Path $app 'astro\duet\windows\node_modules')) { & robocopy (Join-Path $app 'astro\duet\windows\node_modules') (Join-Path $neuf 'astro\duet\windows\node_modules') /E /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null }
& robocopy (Join-Path $src 'app') $neuf /E /XD node_modules /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { Remove-Item -LiteralPath $neuf -Recurse -Force -ErrorAction SilentlyContinue; Arret "La copie a echoue (robocopy $LASTEXITCODE). L'ancienne version est intacte." "Copy failed (robocopy $LASTEXITCODE). The previous version is untouched." }
try {
  if (Test-Path -LiteralPath $app) { Rename-Item -LiteralPath $app -NewName 'app-ancien' }
  Rename-Item -LiteralPath $neuf -NewName 'app'
} catch {
  if ((-not (Test-Path -LiteralPath $app)) -and (Test-Path -LiteralPath $ancien)) { Rename-Item -LiteralPath $ancien -NewName 'app' }
  Arret 'Remplacement impossible (fichier ouvert). L''ancienne version est intacte : fermez Astro et relancez.' 'Could not replace the files (file in use). The previous version is untouched: close Astro and try again.'
}
Remove-Item -LiteralPath $ancien -Recurse -Force -ErrorAction SilentlyContinue
foreach ($f in @('uninstall.ps1', 'uninstall.cmd', 'diagnostic.ps1', 'diagnostic.cmd')) { Copy-Item -LiteralPath (Join-Path $src $f) -Destination $dest -Force }

# 4. Electron : embarque dans le zip, sinon telecharge (3 essais)
$electron = Join-Path $shell 'electron\electron.exe'
if (-not (Test-Path -LiteralPath $electron)) {
  $electron = Join-Path $shell 'node_modules\electron\dist\electron.exe'
  $npm = Join-Path (Split-Path -Parent $node) 'npm.cmd'
  if (-not (Test-Path -LiteralPath $npm)) { $npm = 'npm.cmd' }
  for ($i = 1; $i -le 3 -and -not (Test-Path -LiteralPath $electron); $i++) {
    Dire "Telechargement d'Electron (environ 100 Mo), essai $i sur 3..." "Downloading Electron (about 100 MB), attempt $i of 3..."
    Push-Location -LiteralPath $shell
    try { & $npm install --omit=dev --no-audit --no-fund --loglevel=error } catch {} finally { Pop-Location }
  }
  if (-not (Test-Path -LiteralPath $electron)) { Arret 'Electron n''a pas pu etre telecharge (reseau, proxy ou antivirus). Reessayez, ou demandez le zip complet (Electron inclus).' 'Electron could not be downloaded (network, proxy or antivirus). Try again, or ask for the full zip (Electron included).' }
}

# 5. Chemin de node.exe pour les crochets (Claude Code n'a pas toujours node dans son PATH)
$cfgPath = Join-Path $dest 'config.json'; $cfg = @{ node = $node }
try { $old = Get-Content -LiteralPath $cfgPath -Raw | ConvertFrom-Json; if ($old.sansGpu) { $cfg.sansGpu = $true } } catch {}   # garde le choix "sans GPU" d'une installation precedente
$cfg | ConvertTo-Json | Set-Content -LiteralPath $cfgPath -Encoding UTF8

# 6. Raccourcis : menu Demarrer et demarrage de Windows
$ws = New-Object -ComObject WScript.Shell
foreach ($l in @((Join-Path ([Environment]::GetFolderPath('Programs')) 'Astro.lnk'), (Join-Path ([Environment]::GetFolderPath('Startup')) 'Astro.lnk'))) {
  $s = $ws.CreateShortcut($l); $s.TargetPath = $electron; $s.Arguments = "`"$shell`""; $s.WorkingDirectory = $shell
  $s.IconLocation = (Join-Path $shell 'icone.ico'); $s.Description = 'Astro'; $s.Save()
}

# 7. Lancer
if (-not $NoStart) { $args2 = "`"$shell`""; if ($Update) { $args2 += ' --updated' }; Start-Process -FilePath $electron -ArgumentList $args2 -WorkingDirectory $shell }
if ($Silent) { try { Stop-Transcript | Out-Null } catch {}; exit 0 }
Write-Host ''
Dire 'Astro est installe : une petite barre apparait en haut de l''ecran (Ctrl+Alt+D pour l''ouvrir).' 'Astro is installed: a small bar appears at the top of your screen (Ctrl+Alt+D opens it).' 'Green'
Dire 'Redemarrez les sessions Claude Code deja ouvertes. Un souci ? Lancez diagnostic.cmd et envoyez le rapport.' 'Restart any Claude Code session that was already open. A problem? Run diagnostic.cmd and send the report.'
