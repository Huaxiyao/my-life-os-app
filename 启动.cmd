@echo off
setlocal
cd /d "%~dp0"
set "URL=http://127.0.0.1:3001"

rem Already running: just open the browser, do not start a second server
curl -s -o nul --max-time 2 "%URL%/api/state"
if not errorlevel 1 (
  echo   my-life-os is already running, opening it now.
  start "" "%URL%"
  exit /b
)

echo.
echo   my-life-os
echo   ----------------------------------------
echo   Building the latest version...
call npm run build
if errorlevel 1 (
  echo.
  echo   Build failed. Fix the errors above, then run this again.
  echo.
  pause
  exit /b 1
)

echo   Server:  %URL%
echo   Keep this window open while you use it.
echo   Close this window to stop the server.
echo.
start "" "%URL%"
call npm start
