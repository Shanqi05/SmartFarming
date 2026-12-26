@echo off
setlocal
node "%~dp0integration\check-port.js"
if errorlevel 2 goto failed
if errorlevel 1 (
  echo Dashboard already running. Open http://127.0.0.1:1881/
  pause
  exit /b 0
)
cd /d "%~dp0Irrigation Dashboard and Control Interface" || exit /b 1
if not exist node_modules\node-red\red.js (
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto failed
)
set "member4=%CD%"
cd /d "%~dp0Automated Irrigation Control" || goto failed
if not exist "%member4%\runtime\controller\irrigation_controller.exe" (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1
  if errorlevel 1 goto failed
)
node ..\integration\prepare-demo.js || goto failed
echo Node-RED editor http://127.0.0.1:1881/red/
echo Open http://127.0.0.1:1881/ after the flows start. Press Ctrl+C to stop.
node "%member4%\node_modules\node-red\red.js" --userDir "%member4%\runtime\demo" --settings "%CD%\..\integration\demo-settings.js"
if not errorlevel 1 exit /b 0
:failed
pause
exit /b 1
