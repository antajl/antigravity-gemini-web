Dim sh, fso, root, nodeBin
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
root = fso.GetParentFolderName(WScript.ScriptFullName)
nodeBin = sh.ExpandEnvironmentStrings("%ProgramFiles%\nodejs\node.exe")
If Not fso.FileExists(nodeBin) Then nodeBin = "node.exe"
sh.Run """" & nodeBin & """ """ & root & "\bridge\server.mjs""", 0, False
sh.Run """" & nodeBin & """ """ & root & "\inject.mjs"" --watch", 0, False
