// backup.js — Layanan Pencadangan Real-Time & Snapshot Database DosbrosShoes (WAL-Safe)
// Menggunakan SQLite VACUUM INTO agar snapshot selalu utuh & konsisten pada mode WAL.

const fs   = require('fs');
const path = require('path');

const dbFile    = path.resolve(__dirname, 'database', 'dosbros.sqlite');
const backupDir = path.resolve(__dirname, 'database', 'backups');

if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
}

const MAX_BACKUP_FILES = 10;
let dbInstance = null;
let backupInProgress = false;

function setDatabaseInstance(db) {
    dbInstance = db;
}

/**
 * Melakukan backup snapshot database SQLite yang aman untuk mode WAL.
 * Menggunakan perintah SQLite `VACUUM INTO` sehingga seluruh transaksi WAL ikut tersimpan utuh.
 */
function triggerBackup(reason = 'MANUAL') {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(dbFile)) {
            console.warn('[BACKUP WARN] File database sumber belum terbentuk.');
            return resolve(false);
        }
        if (backupInProgress) {
            return resolve(false);
        }
        backupInProgress = true;

        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const timestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
        const safeReason = String(reason).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'MANUAL';
        const targetFilename = `dosbros_backup_${timestamp}_${safeReason}.sqlite`;
        const targetPath = path.join(backupDir, targetFilename);

        const finishSuccess = () => {
            backupInProgress = false;
            console.log(`[BACKUP OK] Database aman dicadangkan (WAL-safe) ke: ${targetFilename} (${safeReason})`);
            rotateBackups();
            resolve(targetPath);
        };

        const finishError = (err) => {
            backupInProgress = false;
            console.error('[BACKUP ERROR] Gagal mencadangkan database:', err.message);
            reject(err);
        };

        if (dbInstance) {
            // VACUUM INTO membuat salinan database tunggal yang 100% konsisten tanpa perlu menghentikan server
            const escapedPath = targetPath.replace(/'/g, "''");
            dbInstance.run(`VACUUM INTO '${escapedPath}'`, (err) => {
                if (!err) return finishSuccess();
                // Fallback: WAL checkpoint dulu baru copyFile jika versi SQLite lama tidak mendukung VACUUM INTO
                dbInstance.run('PRAGMA wal_checkpoint(TRUNCATE)', () => {
                    fs.copyFile(dbFile, targetPath, (copyErr) => {
                        if (copyErr) return finishError(copyErr);
                        finishSuccess();
                    });
                });
            });
        } else {
            fs.copyFile(dbFile, targetPath, (copyErr) => {
                if (copyErr) return finishError(copyErr);
                finishSuccess();
            });
        }
    });
}

function rotateBackups() {
    try {
        const files = fs.readdirSync(backupDir)
            .filter(f => f.startsWith('dosbros_backup_') && f.endsWith('.sqlite'))
            .map(f => ({
                name: f,
                time: fs.statSync(path.join(backupDir, f)).mtime.getTime()
            }))
            .sort((a, b) => b.time - a.time);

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

function initAutoBackup(intervalMinutes = 30, db = null) {
    if (db) setDatabaseInstance(db);
    const ms = intervalMinutes * 60 * 1000;
    triggerBackup('SERVER_START').catch(() => {});

    const timer = setInterval(() => {
        triggerBackup('AUTO_TIMER').catch(() => {});
    }, ms);
    if (timer.unref) timer.unref();

    console.log(`[BACKUP] Layanan otomatis WAL-safe aktif. Interval: ${intervalMinutes} menit.`);
}

module.exports = {
    setDatabaseInstance,
    triggerBackup,
    initAutoBackup
};
