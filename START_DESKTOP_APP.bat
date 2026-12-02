@echo off
rem EVENT LAUNCHER: starts the desktop app fullscreen with the real event data (%LOCALAPPDATA%\MissionImpossible).
rem No test port is opened. Exit/leave fullscreen needs the volunteer PIN.
cd /d "%~dp0"
python desktop\main.py
if errorlevel 1 pause
