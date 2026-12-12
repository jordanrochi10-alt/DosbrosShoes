@echo off
echo Menyiapkan DosbrosShoes...
echo.

:: Pindah ke folder aplikasi dan jalankan server di latar belakang
cd /d "%~dp0..\aplikasi"
start /min cmd /c "node server.js"

:: Tunggu 3 detik agar server benar-benar siap
timeout /t 3 /nobreak > nul

:: Membuka website utama
start http://localhost:3000

:: Membuka dashboard admin di tab baru
start http://localhost:3000/admin.html

echo Berhasil! Server sekarang berjalan di latar belakang.
echo Website sudah dibuka di browser Anda.
echo.
timeout /t 5
exit
