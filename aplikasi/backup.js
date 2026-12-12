// backup.js — Layanan Pencadangan Real-Time & Snapshot Database DosbrosShoes
// Menjamin keamanan data skripsi dari kehilangan atau kerusakan data.

const fs = require('fs');
const path = require('path');

const dbFile = path.resolve(__dirname, 'database', 'dosbros.sqlite');
const backupDir = path.resolve(__dirname, 'database', 'backups');

// Buat direktori backup jika belum ada
if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
}

// Maksimal arsip backup yang disimpan (rotasi agar harddisk tidak penuh)
const MAX_BACKUP_FILES = 10;

/**
 * Melakukan backup snapshot database SQLite
 * Menggunakan copy berkala dengan timestamp
 */
function triggerBackup(reason = 'MANUAL') {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(dbFile)) {
            console.warn('[BACKUP WARN] File database sumber belum terbentuk.');
            return resolve(false);
        }

        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
        const targetFilename = `dosbros_backup_${timestamp}_${reason}.sqlite`;
        const targetPath = path.join(backupDir, targetFilename);

        fs.copyFile(dbFile, targetPath, (err) => {
            if (err) {
                console.error(`[BACKUP ERROR] Gagal mencadangkan database:`, err.message);
                return reject(err);
            }
            console.log(`[BACKUP OK] Database aman dicadangkan ke: ${targetFilename} (${reason})`);
            rotateBackups();
            resolve(targetPath);
        });
    });
}

/**
 * Rotasi file cadangan lama agar kapasitas penyimpanan tetap hemat & efisien
 */
function rotateBackups() {
    try {
        const files = fs.readdirSync(backupDir)
            .filter(f => f.startsWith('dosbros_backup_') && f.endsWith('.sqlite'))
            .map(f => ({
                name: f,
                time: fs.statSync(path.join(backupDir, f)).mtime.getTime()
            }))
            .sort((a, b) => b.time - a.time); // Urutkan dari yang paling baru

        if (files.length > MAX_BACKUP_FILES) {
            const filesToDelete = files.slice(MAX_BACKUP_FILES);
            filesToDelete.forEach(file => {
                const p = path.join(backupDir, file.name);
                fs.unlinkSync(p);
                console.log(`[BACKUP ROTATE] Menghapus backup lama: ${file.name}`);
            });
        }
    } catch (e) {
        console.error('[BACKUP ROTATE ERROR]', e.message);
    }
}

/**
 * Inisialisasi scheduler backup otomatis (setiap 30 menit)
 */
function initAutoBackup(intervalMinutes = 30) {
    const ms = intervalMinutes * 60 * 1000;
    // Cadangkan saat pertama kali server start
    triggerBackup('SERVER_START').catch(() => {});

    setInterval(() => {
        triggerBackup('AUTO_TIMER').catch(() => {});
    }, ms);

    console.log(`[BACKUP] Layanan otomatis aktif. Interval: ${intervalMinutes} menit.`);
}

module.exports = {
    triggerBackup,
    initAutoBackup
};
