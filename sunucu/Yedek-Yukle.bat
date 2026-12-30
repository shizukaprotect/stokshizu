@echo off
chcp 65001 >nul
cd /d "%~dp0.."
if "%~1"=="" (
  echo Yedek dosyasini bu dosyanin uzerine surukleyip birakin.
  pause
  exit /b 1
)
node sunucu\sunucu.js --yedek-yukle "%~1"
pause
