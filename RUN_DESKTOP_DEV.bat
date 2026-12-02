@echo off
rem Starts the desktop app from source with the test debug port open (used so Claude can drive and test the real app window).
cd /d "%~dp0"
set MI_DEBUG_PORT=9333
python desktop\main.py --windowed --data-dir "%TEMP%\mi_gui_test"
