param(
    [Parameter(Mandatory=$true)][ValidateSet("find","show","hide")][string]$Action,
    [string]$ProfileDir = ""
)

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class GwaWin32 {
    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int W, int H, bool repaint);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);

    public static IntPtr FindBrowserWindow(uint targetPid) {
        IntPtr found = IntPtr.Zero;
        IntPtr fallback = IntPtr.Zero;
        EnumWindows((hWnd, lParam) => {
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            if (pid != targetPid) return true;
            if (GetWindow(hWnd, 4) != IntPtr.Zero) return true; // skip owned windows
            var cls = new StringBuilder(64);
            GetClassName(hWnd, cls, cls.Capacity);
            if (!cls.ToString().Equals("Chrome_WidgetWin_1", StringComparison.Ordinal)) return true;
            var title = new StringBuilder(256);
            GetWindowText(hWnd, title, title.Capacity);
            if (title.Length > 0) {
                found = hWnd;
                return false;
            }
            if (fallback == IntPtr.Zero) fallback = hWnd;
            return true;
        }, IntPtr.Zero);
        return found != IntPtr.Zero ? found : fallback;
    }
}
"@

function Get-ChromeHwnd([string]$dir) {
    $norm = [Regex]::Escape($dir.TrimEnd('\'))
    $procs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe' OR Name='brave.exe' OR Name='msedge.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '--type=' -and $_.CommandLine -match $norm }
    foreach ($p in $procs) {
        $hwnd = [GwaWin32]::FindBrowserWindow([uint32]$p.ProcessId)
        if ($hwnd -ne [IntPtr]::Zero) {
            return $hwnd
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
