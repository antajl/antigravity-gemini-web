Dim sh, fso, root, nodeBin, agyExe
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
nodeBin = sh.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe")
If Not fso.FileExists(nodeBin) Then nodeBin = "node.exe"

' 1. Start background bridge + CDP watcher silently (both self-dedupe if already running)
sh.Run """" & nodeBin & """ """ & root & "\bridge\server.mjs""", 0, False
sh.Run """" & nodeBin & """ """ & root & "\inject.mjs"" --watch", 0, False

' 2. Launch Antigravity with CDP enabled (standalone, no dependency on any theme)
agyExe = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe")
If fso.FileExists(agyExe) Then
    sh.Run """" & agyExe & """ --remote-debugging-port=0", 1, False
End If
