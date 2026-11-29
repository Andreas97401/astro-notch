@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0diagnostic.ps1" %*
pause
