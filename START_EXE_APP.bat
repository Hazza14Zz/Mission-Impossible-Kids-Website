@echo off
rem EVENT LAUNCHER (built app): fullscreen, real event data in %LOCALAPPDATA%\MissionImpossible.
cd /d "%~dp0"
if exist "dist\MissionImpossible\MissionImpossible.exe" ( start "" "dist\MissionImpossible\MissionImpossible.exe" ) else ( python desktop\main.py )
