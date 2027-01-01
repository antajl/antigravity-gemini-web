param(
    [switch]$SkipStartup,
    [switch]$SkipHook,
    [switch]$SkipStart
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot

# 1. Verify Node.js >= 22 (required for built-in global WebSocket and fetch)
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    throw "Node.js 22+ is required. Install from https://nodejs.org/"
}
$nodeVerRaw = (& node -v).Trim().TrimStart('v')
$nodeMajor = [int]($nodeVerRaw.Split('.')[0])
if ($nodeMajor -lt 22) {
    throw "Node.js 22+ is required (found v$nodeVerRaw)."
}
Write-Host "Node.js check passed: v$nodeVerRaw"

# 2. Verify Antigravity executable and Chrome/Edge/Brave
$agyExe = Join-Path $env:LOCALAPPDATA 'Programs\antigravity\Antigravity.exe'
if (-not (Test-Path $agyExe)) {
    Write-Warning "Antigravity.exe was not found at $agyExe (shortcut will still be created)."
}

$chromeFound = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chromeFound) {
    Write-Warning "Chrome/Edge/Brave not found in standard paths. Set GWA_CHROME_PATH before launching."
} else {
    Write-Host "Browser found: $chromeFound"
}

# 3. Create Desktop shortcut: Antigravity (Gemini Web).lnk
$wsh = New-Object -ComObject WScript.Shell
$desktopLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Antigravity (Gemini Web).lnk'
$sc = $wsh.CreateShortcut($desktopLnk)
$sc.TargetPath = 'wscript.exe'
$sc.Arguments = "`"$(Join-Path $Root 'launch-app.vbs')`""
$sc.WorkingDirectory = $Root
if (Test-Path $agyExe) { $sc.IconLocation = "$agyExe,0" }
$sc.Description = 'Launch Google Antigravity with Gemini Web addon'
$sc.Save()
Write-Host "Created Desktop shortcut: $desktopLnk"

# 3b. Optional Desktop shortcut: Devin (Gemini Web).lnk
$devinExe = Join-Path $env:LOCALAPPDATA 'Programs\devin\Devin.exe'
if (Test-Path $devinExe) {
    $devinLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Devin (Gemini Web).lnk'
    $ds = $wsh.CreateShortcut($devinLnk)
    $ds.TargetPath = 'wscript.exe'
    $ds.Arguments = "`"$(Join-Path $Root 'launch-devin.vbs')`""
    $ds.WorkingDirectory = $Root
    $ds.IconLocation = "$devinExe,0"
    $ds.Description = 'Launch Devin Desktop with Gemini Web addon'
    $ds.Save()
    Write-Host "Created Desktop shortcut: $devinLnk"
}

# 4. Create optional Startup shortcut: GeminiWebAddon.lnk
if (-not $SkipStartup) {
    $startupLnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'GeminiWebAddon.lnk'
    $st = $wsh.CreateShortcut($startupLnk)
    $st.TargetPath = 'wscript.exe'
    $st.Arguments = "`"$(Join-Path $Root 'start-silent.vbs')`""
    $st.WorkingDirectory = $Root
    $st.Description = 'Background Gemini Web bridge and CDP watcher'
    $st.Save()
    Write-Host "Created Startup shortcut: $startupLnk"
}

# 5. Register PreInvocation hook in %USERPROFILE%\.gemini\config\hooks.json (preserving existing hooks)
if (-not $SkipHook) {
    $configDir = Join-Path $env:USERPROFILE '.gemini\config'
    $hooksFile = Join-Path $configDir 'hooks.json'
    $hookScript = Join-Path $Root 'context-hook.mjs'
    $hooksObj = [ordered]@{}

    if (Test-Path $hooksFile) {
        $raw = Get-Content -Path $hooksFile -Raw -Encoding UTF8
        if ($raw -and $raw.Trim()) {
            $parsed = $raw | ConvertFrom-Json
            foreach ($prop in $parsed.PSObject.Properties) {
                $hooksObj[$prop.Name] = $prop.Value
            }
        }
    }

    $hooksObj['gemini-web-context-sync'] = [ordered]@{
        PreInvocation = @(
            [ordered]@{
                type    = 'command'
                command = "node `"$hookScript`""
                timeout = 5
            }
        )
    }

    if (-not (Test-Path $configDir)) {
        New-Item -ItemType Directory -Path $configDir -Force | Out-Null
    }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($hooksFile, ($hooksObj | ConvertTo-Json -Depth 10) + "`n", $utf8NoBom)
    Write-Host "Registered PreInvocation hook in: $hooksFile"
}

# 6. Start hidden background bridge + CDP watcher
if (-not $SkipStart) {
    $silentVbs = Join-Path $Root 'start-silent.vbs'
    Start-Process -FilePath 'wscript.exe' -ArgumentList "`"$silentVbs`""
    Write-Host "Started background bridge and CDP watcher."
}

Write-Host ""
Write-Host "Install complete. Open 'Antigravity (Gemini Web)' from Desktop, toggle 'Gemini web', press Alt+G once to sign in to Google."
