Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = WshShell.ExpandEnvironmentStrings("%~dp0") & "\..\aplikasi"
WshShell.Run "cmd.exe /c cd /d """ & WshShell.CurrentDirectory & """ && node server.js", 0, false
