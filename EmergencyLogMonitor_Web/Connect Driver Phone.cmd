@echo off
setlocal
powershell.exe -NoProfile -File "%~dp0Connect-PracticePhone.ps1" -Driver
pause
