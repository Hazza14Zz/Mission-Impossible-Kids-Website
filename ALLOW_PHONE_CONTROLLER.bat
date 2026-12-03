@echo off
rem Run ONCE. Lets phones on the same local network reach the phone controller (TCP 4180) through Windows Firewall.
net session >nul 2>&1
if %errorlevel% neq 0 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
netsh advfirewall firewall delete rule name="MissionImpossible Phone Controller" >nul 2>&1
netsh advfirewall firewall add rule name="MissionImpossible Phone Controller" dir=in action=allow protocol=TCP localport=4180 profile=any remoteip=localsubnet
echo.
echo Done. Phones on the same network can now open the controller page.
echo To remove later: netsh advfirewall firewall delete rule name="MissionImpossible Phone Controller"
pause
