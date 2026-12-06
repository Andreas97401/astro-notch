# Astro for Windows: diagnostic. Double-click diagnostic.cmd. Writes astro-diagnostic.txt on the Desktop (send it back),
# then opens it. Reads only: changes nothing on the PC.
$ErrorActionPreference = 'Continue'
$dest = Join-Path $env:LOCALAPPDATA 'Astro'
$shell = Join-Path $dest 'app\astro\duet\windows'
$etat = Join-Path $env:USERPROFILE '.local\state\duet'
$L = New-Object System.Collections.Generic.List[string]
function Ligne($t) { $L.Add([string]$t) }
function Bloc($titre, $code) { Ligne ''; Ligne "== $titre =="; try { & $code } catch { Ligne "ERREUR / ERROR: $($_.Exception.Message)" } }

Ligne "Astro diagnostic  $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"

Bloc 'Windows' {
  $os = Get-CimInstance Win32_OperatingSystem
  Ligne "$($os.Caption) $($os.Version) $($env:PROCESSOR_ARCHITECTURE)"
  Ligne "PowerShell $($PSVersionTable.PSVersion)"
  Ligne "Profil / profile: $env:USERPROFILE  (espaces / spaces: $($env:USERPROFILE -match ' '), non-ASCII: $($env:USERPROFILE -match '[^\x00-\x7F]'))"
  Ligne "Bureau / Desktop: $([Environment]::GetFolderPath('Desktop'))"
}

Bloc 'Node.js' {
  $c = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($c) { Ligne "PATH: $($c.Source)  $(& $c.Source -v)" } else { Ligne 'PATH: node.exe ABSENT' }
  $cfg = Join-Path $dest 'config.json'
  if (Test-Path -LiteralPath $cfg) { $n = (Get-Content -LiteralPath $cfg -Raw | ConvertFrom-Json).node; Ligne "config.json: $n  existe / exists: $(Test-Path -LiteralPath $n)" } else { Ligne 'config.json: absent' }
}

Bloc 'Installation' {
  Ligne "Dossier / folder: $dest  existe / exists: $(Test-Path -LiteralPath $dest)"
  foreach ($e in @((Join-Path $shell 'electron\electron.exe'), (Join-Path $shell 'node_modules\electron\dist\electron.exe'))) { Ligne "$e : $(Test-Path -LiteralPath $e)" }
  foreach ($l in @((Join-Path ([Environment]::GetFolderPath('Programs')) 'Astro.lnk'), (Join-Path ([Environment]::GetFolderPath('Startup')) 'Astro.lnk'))) { Ligne "$l : $(Test-Path -LiteralPath $l)" }
  $p = Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($dest, [StringComparison]::OrdinalIgnoreCase) }
  Ligne "Astro lance / running: $(@($p).Count) process"
}

Bloc 'Serveur / server' {
  $pf = Join-Path $etat 'port'
  $port = 4318; if (Test-Path -LiteralPath $pf) { $port = [int](Get-Content -LiteralPath $pf -Raw); Ligne "Fichier port / port file: $port" } else { Ligne 'Fichier port / port file: absent (4318 par defaut / by default)' }
  try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri "http://127.0.0.1:$port/api/etat"; Ligne "http://127.0.0.1:$port/api/etat -> $($r.StatusCode), $($r.Content.Length) octets / bytes" }
  catch { Ligne "http://127.0.0.1:$port/api/etat -> PAS DE REPONSE / NO ANSWER ($($_.Exception.Message))" }
  try { Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -ge 4318 -and $_.LocalPort -le 4327 } | ForEach-Object { Ligne "Ecoute / listening: $($_.LocalAddress):$($_.LocalPort) pid $($_.OwningProcess) $((Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName)" } } catch { Ligne 'Get-NetTCPConnection indisponible / unavailable' }
}

Bloc 'Claude Code' {
  $s = Join-Path $env:USERPROFILE '.claude\settings.json'
  if (-not (Test-Path -LiteralPath $s)) { Ligne "settings.json: ABSENT ($s)"; return }
  $octets = [IO.File]::ReadAllBytes($s)
  Ligne "settings.json: $($octets.Length) octets / bytes, BOM: $($octets.Length -ge 3 -and $octets[0] -eq 0xEF -and $octets[1] -eq 0xBB)"
  $j = $null; try { $j = Get-Content -LiteralPath $s -Raw -Encoding UTF8 | ConvertFrom-Json } catch { Ligne 'settings.json: JSON ILLISIBLE / INVALID' }
  if ($j -and $j.hooks) {
    foreach ($ev in @('PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'PermissionDenied', 'Stop', 'UserPromptSubmit')) {
      $cmds = @($j.hooks.$ev | ForEach-Object { $_.hooks } | Where-Object { "$($_.command)" -like '*hook-accord.mjs*' } | ForEach-Object { $_.command })
      Ligne "$ev : $(if ($cmds.Count) { $cmds[0] } else { 'ABSENT' })"
    }
    $premiere = @($j.hooks.PermissionRequest | ForEach-Object { $_.hooks } | Where-Object { "$($_.command)" -like '*hook-accord.mjs*' } | ForEach-Object { $_.command })[0]
    if ($premiere -match '^"([^"]+)"') { Ligne "node du crochet / hook node: $($Matches[1]) existe / exists: $(Test-Path -LiteralPath $Matches[1])" }
  } elseif ($j) { Ligne 'Crochets / hooks: AUCUN / NONE (Astro les ajoute au demarrage / adds them on start)' }
  # Commande Claude Code (onglet Tasks seulement), dans l'ordre ou Astro la cherche
  $cands = @()
  if ($env:CLAUDE_BIN) { $cands += "CLAUDE_BIN=$env:CLAUDE_BIN" }
  $natif = Join-Path $env:USERPROFILE '.local\bin\claude.exe'; $cands += "natif / native: $natif = $(Test-Path -LiteralPath $natif)"
  $ou = @(Get-Command claude.exe, claude.cmd -ErrorAction SilentlyContinue | ForEach-Object { $_.Source }); $cands += "PATH: $(if ($ou.Count) { $ou -join ' ; ' } else { 'absent' })"
  $npm = Join-Path $env:APPDATA 'npm\claude.cmd'; $cands += "npm: $npm = $(Test-Path -LiteralPath $npm)"
  foreach ($x in $cands) { Ligne "Claude Code $x" }
  # Copie de Claude Code embarquee par l'app Claude : meme recherche qu'Astro (dossiers de l'app, profondeur bornee)
  $bases = @((Join-Path $env:LOCALAPPDATA 'AnthropicClaude'), (Join-Path $env:LOCALAPPDATA 'Programs\Claude'), (Join-Path $env:APPDATA 'Claude'), (Join-Path $env:LOCALAPPDATA 'Claude'))
  foreach ($b in $bases) {
    if (-not (Test-Path -LiteralPath $b)) { Ligne "App Claude, dossier absent : $b"; continue }
    Ligne "App Claude, dossier : $b"
    Get-ChildItem -LiteralPath $b -Recurse -Depth 5 -Filter '*.exe' -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'claude*.exe' } | Select-Object -First 20 | ForEach-Object { $cc = if ($_.FullName -match '\\claude-code\\') { ' (sous claude-code : Astro la prend)' } else { '' }; Ligne "  exe : $($_.FullName)$cc" }
  }
  if (-not ((Test-Path -LiteralPath $natif) -or $ou.Count -or (Test-Path -LiteralPath $npm) -or $env:CLAUDE_BIN)) { Ligne 'Claude Code: ABSENT (Tasks ne marche pas / Tasks will not run). Installer / install: irm https://claude.ai/install.ps1 | iex' }
  Ligne "Lien claude:// (app Claude) / link: $(Test-Path 'Registry::HKEY_CLASSES_ROOT\claude')"
}

Bloc 'Ecrans / screens' {
  Add-Type -AssemblyName System.Windows.Forms
  foreach ($e in [System.Windows.Forms.Screen]::AllScreens) { Ligne "$($e.DeviceName) principal / primary: $($e.Primary)  ecran / bounds: $($e.Bounds)  travail / work area: $($e.WorkingArea)" }
}

Bloc 'Journal / log (60 dernieres lignes / last lines)' {
  $log = Join-Path $env:APPDATA 'Astro\astro.log'
  if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Tail 60 | ForEach-Object { Ligne $_ } } else { Ligne "absent ($log)" }
}

Bloc 'Bande ou voile en haut de l ecran / band or veil' {
  Ligne 'Test : clic droit sur l icone Astro (zone de notification) > Test: red background for 10 seconds.'
  Ligne 'La bande est dans le rouge = fenetre Astro. Elle reste hors du rouge = autre programme. Relancer ce diagnostic apres le test : tailles dans le journal ci-dessus.'
  Ligne 'Test: right-click the Astro tray icon > Test: red background for 10 seconds. Band inside the red = Astro window. Band outside = another program.'
  $c = Join-Path $dest 'config.json'; $g = $null; try { $g = (Get-Content -LiteralPath $c -Raw | ConvertFrom-Json).sansGpu } catch {}
  Ligne "Acceleration materielle coupee / GPU off: $([bool]$g)"
}

$sortie = Join-Path ([Environment]::GetFolderPath('Desktop')) 'astro-diagnostic.txt'
try { $L | Set-Content -LiteralPath $sortie -Encoding UTF8 } catch { $sortie = Join-Path $env:TEMP 'astro-diagnostic.txt'; $L | Set-Content -LiteralPath $sortie -Encoding UTF8 }
Write-Host "Rapport ecrit / report written: $sortie" -ForegroundColor Green
Write-Host 'Envoyez ce fichier a la personne qui vous a donne Astro. / Send this file to whoever gave you Astro.'
Start-Process notepad.exe -ArgumentList "`"$sortie`""
