@echo off
chcp 65001 >nul
title StokShizu sunucusu
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. Once https://nodejs.org adresinden LTS surumunu kurun.
  pause
  exit /b 1
)
if not exist "sunucu-veri\sertifika.pem" node sunucu\sertifika.js
node sunucu\sunucu.js --sertifika sunucu-veri\sertifika.pem --anahtar sunucu-veri\anahtar.pem %*
pause
