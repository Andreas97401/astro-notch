@echo off
rem Copie le desinstalleur hors du dossier d'Astro, pour pouvoir le supprimer en entier
copy /y "%~dp0uninstall.ps1" "%TEMP%\astro-uninstall.ps1" >nul
cd /d "%TEMP%"
powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\astro-uninstall.ps1" %*
pause
