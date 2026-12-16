# Panduan Deployment & Hosting Produksi — DosbrosShoes

Dokumen ini adalah panduan lengkap langkah demi langkah untuk menaikkan aplikasi **DosbrosShoes** ke server online (VPS Linux seperti Ubuntu 22.04/24.04) dengan standar keamanan produksi: **Docker (multi-stage, non-root)**, **Nginx Reverse Proxy**, **HTTPS gratis (SSL Certbot)**, dan **Backup Database Otomatis (WAL-safe)**.

---

## 1. Daftar File Infrastruktur yang Disiapkan

| File | Fungsi |
|---|---|
| [Dockerfile](file:///C:/KULIAH/SKRIPSI/aplikasi/Dockerfile) | Resep container Node.js 20 multi-stage (ringan, berjalan sebagai user non-root `node`, lengkap dengan `HEALTHCHECK`). |
| [.dockerignore](file:///C:/KULIAH/SKRIPSI/aplikasi/.dockerignore) | Mencegah `node_modules`, database lokal, dan file sensitif ikut masuk ke image Docker. |
| [docker-compose.yml](file:///C:/KULIAH/SKRIPSI/docker-compose.yml) | Orkestrasi container aplikasi `dosbros-app` (dengan volume persisten database & uploads) serta profil `proxy` untuk Nginx HTTPS. |
| [.env.example](file:///C:/KULIAH/SKRIPSI/.env.example) | Template variabel rahasia (password awal admin, domain CORS, Midtrans Server Key). |
| [nginx.conf](file:///C:/KULIAH/SKRIPSI/deploy/nginx.conf) | Konfigurasi Reverse Proxy Nginx dengan redirect HTTP → HTTPS, SSL Certbot, dan dukungan real-time SSE (`/api/events`). |
| [backup-cron.sh](file:///C:/KULIAH/SKRIPSI/deploy/backup-cron.sh) | Skrip backup harian database SQLite secara WAL-safe (`VACUUM INTO` + kompresi `.gz` + rotasi otomatis 14 hari). |

---

## 2. Persiapan Awal di Server (VPS Ubuntu)

1. **Install Docker & Docker Compose:**
   ```bash
   sudo apt update && sudo apt install -y ca-certificates curl git
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER
   ```
   *(Keluar lalu login ulang SSH agar grup `docker` aktif.)*

2. **Clone Repositori dari GitHub:**
   ```bash
   sudo mkdir -p /opt/dosbrosshoes
   sudo chown -R $USER:$USER /opt/dosbrosshoes
   git clone https://github.com/jordanrochi10-alt/DosbrosShoes.git /opt/dosbrosshoes
   cd /opt/dosbrosshoes
   ```

3. **Buat File `.env` Produksi:**
   ```bash
   cp .env.example .env
   nano .env
   ```
   Isi dengan nilai asli:
   - `NODE_ENV=production` *(wajib agar cookie admin memakai flag `Secure` khusus HTTPS)*
   - `ADMIN_INIT_PASSWORD=` *(ganti dengan password kuat, bukan `dosbros2024`)*
   - `ALLOWED_ORIGINS=https://domainkamu.com`
   - `MIDTRANS_SERVER_KEY=` *(isi dengan Server Key dari dashboard Midtrans)*

4. **Pastikan Izin Folder Persisten untuk User `node` (UID 1000):**
   ```bash
   mkdir -p aplikasi/database/backups/daily aplikasi/uploads
   sudo chown -R 1000:1000 aplikasi/database aplikasi/uploads
   ```

---

## 3. Menjalankan Aplikasi dengan Docker Compose

### A. Jalankan Container Aplikasi
```bash
cd /opt/dosbrosshoes
docker compose up -d --build
```

Verifikasi bahwa container sehat (*healthy*) dan merespons:
```bash
docker compose ps
curl -s http://127.0.0.1:3000/api/layanan | head -c 200
```

> **Catatan Keamanan:** Port `3000` hanya dibuka di `127.0.0.1` (lokal server) sehingga pengunjung internet tidak bisa mem-bypass Nginx HTTPS.

---

## 4. Mengaktifkan Domain & HTTPS Gratis (Nginx + SSL Certbot)

1. **Arahkan DNS Domain:**
   Di panel domain kamu (Niagahoster/Cloudflare/Namecheap), buat `A Record` untuk `@` dan `www` yang mengarah ke alamat IP publik VPS.

2. **Ganti Nama Domain di `deploy/nginx.conf`:**
   Buka `deploy/nginx.conf` dan ganti semua `dosbrosshoes.com` dengan domain aslimu.

3. **Terbitkan Sertifikat SSL Gratis (Let's Encrypt Certbot):**
   ```bash
   sudo apt install -y certbot
   sudo mkdir -p /var/www/certbot
   sudo certbot certonly --standalone -d domainkamu.com -d www.domainkamu.com
   ```

4. **Jalankan Aplikasi + Nginx Reverse Proxy HTTPS:**
   ```bash
   cd /opt/dosbrosshoes
   docker compose --profile proxy up -d
   ```

5. **Perpanjangan SSL Otomatis:**
   Certbot di Ubuntu otomatis memasang systemd timer. Uji simulasi perpanjangan dengan:
   ```bash
   sudo certbot renew --dry-run
   ```

---

## 5. Backup & Restore Database (Anti Hilang Data)

Aplikasi sudah memiliki **2 lapis backup**:
1. **Lapis 1 (Real-Time di Aplikasi):** `backup.js` otomatis membuat snapshot WAL-safe (`VACUUM INTO`) saat server menyala, tiap 30 menit, dan tiap ada pesanan baru (rotasi 10 file terbaru di `aplikasi/database/backups/`).
2. **Lapis 2 (Arsip Harian Terkompresi via Cron):** Simpan arsip `.sqlite.gz` selama 14 hari.

### Mengaktifkan Cron Backup Harian (Pukul 02:00 WIB)
```bash
chmod +x /opt/dosbrosshoes/deploy/backup-cron.sh
crontab -e
```
Tambahkan baris berikut:
```cron
0 2 * * * /opt/dosbrosshoes/deploy/backup-cron.sh >> /var/log/dosbros-backup.log 2>&1
```

### Cara Restore Database Jika Terjadi Masalah
```bash
cd /opt/dosbrosshoes
docker compose stop dosbros-app
gunzip -c aplikasi/database/backups/daily/dosbros_daily_YYYYMMDD_HHMMSS.sqlite.gz > aplikasi/database/dosbros.sqlite
rm -f aplikasi/database/dosbros.sqlite-wal aplikasi/database/dosbros.sqlite-shm
sudo chown 1000:1000 aplikasi/database/dosbros.sqlite
docker compose start dosbros-app
```

---

## 6. Prosedur Update Kode & Rollback Aman

Saat ada pembaruan kode di GitHub:
```bash
cd /opt/dosbrosshoes
# 1. Buat backup sebelum update
./deploy/backup-cron.sh
# 2. Tarik kode terbaru & rebuild container
git pull origin main
docker compose --profile proxy up -d --build
# 3. Cek log untuk memastikan tidak ada error
docker compose logs -f --tail=50 dosbros-app
```

> **Catatan Migrasi Database:** Skema SQLite di `aplikasi/db.js` menggunakan `CREATE TABLE IF NOT EXISTS` dan auto-migrasi aman saat startup, sehingga seluruh data pelanggan pada volume `aplikasi/database/` tetap utuh setiap kali container di-rebuild.
