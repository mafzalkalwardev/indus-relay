@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 or later is required. Install it from nodejs.org.
  pause
  exit /b 1
)
echo INDUS RELAY - visible local collaboration server
echo Open http://127.0.0.1:8787 in your browser.
echo Close this console or press Ctrl+C to stop the server.
node server/index.mjs
pause
