@echo off
title DosbrosShoes Server
echo Menjalankan Server DosbrosShoes...
echo.
cd /d "%~dp0..\aplikasi"
node server.js
echo.
echo Server terhenti. Periksa apakah Node.js sudah terinstal.
pause
