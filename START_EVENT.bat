@echo off
setlocal
cd /d "%~dp0"
title Mission Impossible - Kids Edition
echo.
echo  Mission Impossible - Kids Edition  (offline, local only)
echo  ---------------------------------------------------------

where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js was not found. Install Node.js 24 or newer, then run this file again.
  pause
  exit /b 1
)

rem Start the local server (loopback only) unless it is already running.
powershell -NoProfile -Command "try{(Invoke-WebRequest -UseBasicParsing http://127.0.0.1:4173/api/health -TimeoutSec 2).StatusCode}catch{exit 1}" >nul 2>nul
if errorlevel 1 (
  echo  Starting the local server...
  start "MI-Server" /min cmd /c "node backend\server.js >> data\server.log 2>&1"
  timeout /t 3 /nobreak >nul
)

rem Show the volunteer PIN (stored only on this computer).
if exist "data\VOLUNTEER_PIN.txt" (
  set /p PIN=<"data\VOLUNTEER_PIN.txt"
  echo.
  echo  Volunteer PIN: %PIN%
  echo  (keep it away from the children)
)
echo.
echo  Address: http://localhost:4173

rem Open as a standalone app window (Chrome first, then Edge), fullscreen kiosk style.
set "BROWSER="
for %%P in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do (
  if not defined BROWSER if exist %%P set "BROWSER=%%~P"
)
if not defined BROWSER (
  echo  No Chrome or Edge found. Open http://localhost:4173 in any browser.
  start "" http://localhost:4173
  pause
  exit /b 0
)
start "" "%BROWSER%" --app=http://localhost:4173 --start-fullscreen --user-data-dir="%~dp0data\browser-profile" --no-first-run --disable-features=Translate --autoplay-policy=no-user-gesture-required
echo.
echo  The game window is open. Close this window only when the event is over.
echo  (Press F11 inside the game to leave fullscreen.)
endlocal
