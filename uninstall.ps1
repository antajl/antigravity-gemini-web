param(
    [switch]$PurgeData
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot

# 1. Remove UI from any open Antigravity window
try {
    & node (Join-Path $Root 'inject.mjs') --remove | Out-Null
} catch {}

# 2. Stop background bridge and watcher processes belonging to this folder
$escRoot = [Regex]::Escape($Root)
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine -match $escRoot }
foreach ($p in $procs) {
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    Write-Host "Stopped node.exe PID=$($p.ProcessId)"
}

# 3. Stop dedicated Chrome profile started by this addon
$profDir = Join-Path $Root 'data\chrome-profile'
$escProf = [Regex]::Escape($profDir)
$chromes = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -and $_.CommandLine -match $escProf }
foreach ($c in $chromes) {
    Stop-Process -Id $c.ProcessId -Force -ErrorAction SilentlyContinue
}

# 4. Remove shortcuts
$desktopLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Antigravity (Gemini Web).lnk'
if (Test-Path $desktopLnk) { Remove-Item $desktopLnk -Force; Write-Host "Removed $desktopLnk" }

$devinLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Devin (Gemini Web).lnk'
if (Test-Path $devinLnk) { Remove-Item $devinLnk -Force; Write-Host "Removed $devinLnk" }

$startupLnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'GeminiWebAddon.lnk'
if (Test-Path $startupLnk) { Remove-Item $startupLnk -Force; Write-Host "Removed $startupLnk" }

# 5. Remove PreInvocation hook entry (preserving all other hooks)
$hooksFile = Join-Path $env:USERPROFILE '.gemini\config\hooks.json'
if (Test-Path $hooksFile) {
    $raw = Get-Content -Path $hooksFile -Raw -Encoding UTF8
    if ($raw -and $raw.Trim()) {
        $parsed = $raw | ConvertFrom-Json
        $next = [ordered]@{}
        foreach ($prop in $parsed.PSObject.Properties) {
            if ($prop.Name -ne 'gemini-web-context-sync') {
                $next[$prop.Name] = $prop.Value
            }
        }
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        [System.IO.File]::WriteAllText($hooksFile, ($next | ConvertTo-Json -Depth 10) + "`n", $utf8NoBom)
        Write-Host "Removed gemini-web-context-sync from $hooksFile"
    }
}

# 6. Optionally wipe local session data (profile, history, uploads, media)
if ($PurgeData) {
    $dataDir = Join-Path $Root 'data'
    if (Test-Path $dataDir) {
        Remove-Item $dataDir -Recurse -Force
        Write-Host "Purged local data directory: $dataDir"
    }
}

Write-Host "Uninstall complete."
