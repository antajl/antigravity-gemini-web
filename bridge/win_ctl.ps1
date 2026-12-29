param(
    [Parameter(Mandatory=$true)][ValidateSet("find","show","hide")][string]$Action,
    [string]$ProfileDir = ""
)

Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class GwaWin32 {
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int W, int H, bool repaint);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
}
"@

function Get-ChromeHwnd([string]$dir) {
    $norm = [Regex]::Escape($dir.TrimEnd('\'))
    $procs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '--type=' -and $_.CommandLine -match $norm }
    foreach ($p in $procs) {
        $gp = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
        if ($gp -and $gp.MainWindowHandle -ne [IntPtr]::Zero) {
            return $gp.MainWindowHandle
        }
    }
    return [IntPtr]::Zero
}

$hwnd = Get-ChromeHwnd $ProfileDir
if ($hwnd -eq [IntPtr]::Zero) {
    Write-Output "NOT_FOUND"
    exit 0
}

switch ($Action) {
    "find" {
        $vis = [GwaWin32]::IsWindowVisible($hwnd)
        Write-Output "OK:$($hwnd.ToInt64()):$vis"
    }
    "show" {
        [void][GwaWin32]::MoveWindow($hwnd, 120, 80, 1140, 820, $true)
        [void][GwaWin32]::ShowWindow($hwnd, 9)
        [void][GwaWin32]::SetForegroundWindow($hwnd)
        Write-Output "SHOWN"
    }
    "hide" {
        [void][GwaWin32]::ShowWindow($hwnd, 0)
        Write-Output "HIDDEN"
    }
}
