Dim sh, fso, root, nodeBin, devinExe
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
nodeBin = sh.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe")
If Not fso.FileExists(nodeBin) Then nodeBin = "node.exe"

' 1. Start shared background bridge + multi-host CDP watcher silently (self-deduped)
sh.Run """" & nodeBin & """ """ & root & "\bridge\server.mjs""", 0, False
sh.Run """" & nodeBin & """ """ & root & "\inject.mjs"" --watch", 0, False

' 2. Launch Devin Desktop with CDP enabled (standalone, no edits to app.asar)
devinExe = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\devin\Devin.exe")
If fso.FileExists(devinExe) Then
    sh.Run """" & devinExe & """ --remote-debugging-port=0", 1, False
End If
