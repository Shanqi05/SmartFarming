@echo off
cd /d "%~dp0Automated Irrigation Control" || exit /b 1
if not exist build\irrigation_controller.exe (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1
  if errorlevel 1 goto failed
)
node ..\integration\prepare-demo.js || goto failed
echo Open http://127.0.0.1:1881/ after the flows start. Press Ctrl+C to stop.
call node-red.cmd --userDir "%CD%\build\demo" --settings "%CD%\..\integration\demo-settings.js" flows.json
:failed
pause
