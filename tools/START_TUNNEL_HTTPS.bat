@echo off
title DosbrosShoes HTTPS Tunnel (Cloudflare)
echo ======================================================
echo   DOSBROS SHOES - SERVER + CLOUDFLARE TUNNEL (HTTPS)
echo ======================================================
echo.

:: 1. Jalankan server Node.js di background (jika belum jalan)
cd /d "%~dp0..\aplikasi"
start /min cmd /c "node server.js"
timeout /t 2 /nobreak > nul

:: 2. Cari executable cloudflared
set "CF=cloudflared"
if exist "C:\Program Files (x86)\cloudflared\cloudflared.exe" set "CF=C:\Program Files (x86)\cloudflared\cloudflared.exe"
if exist "C:\Program Files\cloudflared\cloudflared.exe" set "CF=C:\Program Files\cloudflared\cloudflared.exe"

echo Menjalankan Cloudflare Tunnel HTTPS untuk http://localhost:3000 ...
echo Salin URL https://....trycloudflare.com yang muncul di bawah ini.
echo (Biarkan jendela ini tetap terbuka selama website diakses)
echo.
"%CF%" tunnel --url http://localhost:3000 --protocol http2
pause
