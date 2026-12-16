#!/usr/bin/env bash
# ==============================================================================
# Skrip Backup Otomatis Database SQLite (WAL-Safe) — DosbrosShoes
# Jalankan via Cron di server Linux/VPS (misal setiap hari pukul 02:00 WIB):
#   0 2 * * * /opt/dosbrosshoes/deploy/backup-cron.sh >> /var/log/dosbros-backup.log 2>&1
# ==============================================================================

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/dosbrosshoes}"
BACKUP_OUT_DIR="${BACKUP_OUT_DIR:-$APP_DIR/aplikasi/database/backups/daily}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TMP_SQLITE="$BACKUP_OUT_DIR/dosbros_daily_${TIMESTAMP}.sqlite"
FINAL_ARCHIVE="${TMP_SQLITE}.gz"

mkdir -p "$BACKUP_OUT_DIR"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Memulai backup WAL-safe database DosbrosShoes..."

# Buat snapshot konsisten langsung dari container yang sedang berjalan menggunakan VACUUM INTO
docker exec dosbros-app node -e "
const sqlite3 = require('sqlite3');
const db = new sqlite3.Database('/app/database/dosbros.sqlite');
db.run(\"VACUUM INTO '/app/database/backups/daily/dosbros_daily_${TIMESTAMP}.sqlite'\", (err) => {
  if (err) { console.error(err.message); process.exit(1); }
  db.close();
});
"

# Kompres hasil backup agar hemat ruang disk
gzip -f "$TMP_SQLITE"
echo "[$(date '+%Y-%m-%d %H:%M:%S')] Backup selesai: $FINAL_ARCHIVE"

# Hapus arsip backup harian yang lebih tua dari RETENTION_DAYS hari
find "$BACKUP_OUT_DIR" -name "dosbros_daily_*.sqlite.gz" -type f -mtime +"$RETENTION_DAYS" -delete
echo "[$(date '+%Y-%m-%d %H:%M:%S')] Rotasi backup selesai (retensi: ${RETENTION_DAYS} hari)."
