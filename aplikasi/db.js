// db.js — DosbrosShoes Database Layer (SQLite)
// Schema terpadu: satu sumber kebenaran untuk seluruh aplikasi.

const sqlite3 = require('sqlite3').verbose();
const path    = require('path');

const dbPath = path.resolve(__dirname, 'database', 'dosbros.sqlite');

const db = new sqlite3.Database(dbPath, err => {
    if (err) {
        console.error('[DB] Koneksi gagal:', err.message);
        process.exit(1);
    }
    console.log('[DB] Terhubung ke SQLite: dosbros.sqlite');
});

// Aktifkan foreign keys & WAL mode untuk performa
db.run('PRAGMA foreign_keys = ON');
db.run('PRAGMA journal_mode = WAL');

db.serialize(() => {

    // ── 1. TABEL ADMIN ──────────────────────────────────────────────────
    db.run(`CREATE TABLE IF NOT EXISTS tbl_admin (
        id_admin    INTEGER PRIMARY KEY AUTOINCREMENT,
        username    TEXT    UNIQUE NOT NULL,
        password    TEXT    NOT NULL,
        nama_admin  TEXT    NOT NULL,
        created_at  TEXT    DEFAULT (datetime('now','localtime'))
    )`);

    // ── 2. TABEL LAYANAN (Katalog Harga & Jenis Layanan) ─────────────────
    db.run(`CREATE TABLE IF NOT EXISTS tbl_layanan (
        id_layanan   INTEGER PRIMARY KEY AUTOINCREMENT,
        nama_layanan TEXT    NOT NULL,
        harga        INTEGER NOT NULL DEFAULT 0,
        kategori     TEXT    DEFAULT 'Cuci',
        estimasi     TEXT    DEFAULT '1-3 Hari',
        deskripsi    TEXT    DEFAULT '',
        aktif        INTEGER DEFAULT 1,
        created_at   TEXT    DEFAULT (datetime('now','localtime'))
    )`);

    // ── 3. TABEL PESANAN UTAMA ────────────────────────────────────────────
    db.run(`CREATE TABLE IF NOT EXISTS orders (
        id                TEXT    PRIMARY KEY,
        timestamp         INTEGER NOT NULL,
        dateStr           TEXT    NOT NULL,
        name              TEXT    NOT NULL,
        email             TEXT    DEFAULT '',
        phone             TEXT    NOT NULL,
        service           TEXT    NOT NULL,
        address           TEXT    DEFAULT '',
        courier           TEXT    DEFAULT 'Self Pickup',
        shipping_cost     INTEGER DEFAULT 0,
        midtrans_order_id TEXT    DEFAULT NULL,
        payment_type      TEXT    DEFAULT 'Manual',
        payment_status    TEXT    DEFAULT 'UNPAID',
        tracking_token    TEXT    DEFAULT NULL,
        bahan_sepatu      TEXT    DEFAULT 'Canvas',
        status            TEXT    DEFAULT 'PENDING',
        notes             TEXT    DEFAULT '',
        lat               REAL    DEFAULT NULL,
        lng               REAL    DEFAULT NULL,
        maps_link         TEXT    DEFAULT NULL,
        pickup_date       TEXT    DEFAULT NULL,
        created_at        TEXT    DEFAULT (datetime('now','localtime'))
    )`);

    // Indeks untuk optimasi query & performa pencarian
    db.run(`CREATE INDEX IF NOT EXISTS idx_orders_token ON orders(tracking_token)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone)`);
    db.run(`CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`);
    // Migrasi kolom email untuk database lama jika belum ada
    db.run(`ALTER TABLE orders ADD COLUMN email TEXT DEFAULT ''`, () => {});

    // ── 3b. TABEL DRAFT FORMULIR PEMESANAN (Auto-save jika tertutup/pindah tab)
    db.run(`CREATE TABLE IF NOT EXISTS order_drafts (
        draft_key      TEXT PRIMARY KEY,
        name           TEXT DEFAULT '',
        email          TEXT DEFAULT '',
        phone          TEXT DEFAULT '',
        service        TEXT DEFAULT '',
        bahan_sepatu   TEXT DEFAULT 'Canvas',
        address_area   TEXT DEFAULT '',
        address_detail TEXT DEFAULT '',
        lat            REAL DEFAULT NULL,
        lng            REAL DEFAULT NULL,
        maps_link      TEXT DEFAULT NULL,
        updated_at     TEXT DEFAULT (datetime('now','localtime'))
    )`);

    // ── 4. TABEL ULASAN PELANGGAN ─────────────────────────────────────────
    db.run(`CREATE TABLE IF NOT EXISTS reviews (
        id        TEXT    PRIMARY KEY,
        timestamp INTEGER NOT NULL,
        name      TEXT    NOT NULL,
        text      TEXT    NOT NULL,
        rating    INTEGER DEFAULT 5,
        status    TEXT    DEFAULT 'APPROVED',
        created_at TEXT   DEFAULT (datetime('now','localtime'))
    )`);

    // ── 5. TABEL KONTEN WEBSITE (CMS) ─────────────────────────────────────
    db.run(`CREATE TABLE IF NOT EXISTS site_content (
        key       TEXT PRIMARY KEY,
        value     TEXT NOT NULL DEFAULT '',
        updated_at TEXT DEFAULT (datetime('now','localtime'))
    )`);

    // ── 6. TABEL ATURAN REKOMENDASI (Rule-Based Engine) ───────────────────
    db.run(`CREATE TABLE IF NOT EXISTS tbl_rekomendasi_rule (
        id_rule      INTEGER PRIMARY KEY AUTOINCREMENT,
        bahan_sepatu TEXT NOT NULL,
        tingkat_noda TEXT NOT NULL,
        layanan_saran TEXT NOT NULL,
        deskripsi    TEXT NOT NULL,
        estimasi_harga INTEGER DEFAULT 50000,
        created_at   TEXT DEFAULT (datetime('now','localtime'))
    )`);

    // ── 7. TABEL TERMS & CONDITIONS ───────────────────────────────────────
    db.run(`CREATE TABLE IF NOT EXISTS tbl_tnc (
        id_tnc         INTEGER PRIMARY KEY AUTOINCREMENT,
        max_hari       INTEGER DEFAULT 14,
        denda_per_hari INTEGER DEFAULT 5000,
        klausul        TEXT    NOT NULL,
        updated_at     TEXT    DEFAULT (datetime('now','localtime'))
    )`);

    // ── 8. TABEL PREDICTIVE MAINTENANCE REMINDER ──────────────────────────
    // Menyimpan riwayat perawatan sepatu per pelanggan untuk sistem pengingat
    db.run(`CREATE TABLE IF NOT EXISTS tbl_shoe_maintenance (
        id               INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id         TEXT    NOT NULL,
        customer_name    TEXT    NOT NULL,
        customer_phone   TEXT    NOT NULL,
        bahan_sepatu     TEXT    NOT NULL DEFAULT 'Canvas',
        treatment_done   TEXT    NOT NULL,
        tanggal_selesai  TEXT    NOT NULL,
        next_reminder_date TEXT  NOT NULL,
        interval_hari    INTEGER NOT NULL DEFAULT 28,
        is_reminded      INTEGER DEFAULT 0,
        notes            TEXT    DEFAULT '',
        created_at       TEXT    DEFAULT (datetime('now','localtime'))
    )`);

    // ── SEED DATA: Admin Default ──────────────────────────────────────────
    db.get('SELECT COUNT(*) as c FROM tbl_admin', (err, row) => {
        if (!err && row.c === 0) {
            db.run(`INSERT INTO tbl_admin (username, password, nama_admin)
                    VALUES ('admin', 'dosbros2024', 'Administrator Dosbros')`);
            console.log('[DB] Seed: Admin default dibuat (admin / dosbros2024)');
        }
    });

    // ── SEED DATA: Layanan Default (11 Layanan sesuai Price List Resmi) ───
    db.get('SELECT COUNT(*) as c FROM tbl_layanan', (err, row) => {
        if (!err && row.c === 0) {
            const stmt = db.prepare(`INSERT INTO tbl_layanan
                (nama_layanan, harga, kategori, estimasi, deskripsi) VALUES (?,?,?,?,?)`);
            const layanan = [
                ['DEEPCLEAN',                  55000, 'SEPATU',       '2-3 Hari', 'Perawatan Deepclean Sepatu'],
                ['REPAINT',                   150000, 'SEPATU',       '5-7 Hari', 'Perawatan Repaint Sepatu'],
                ['REPAIR',                     45000, 'SEPATU',       '1-2 Hari', 'Perawatan Repair Sepatu'],
                ['PAKET 5 (FREE 1)',          300000, 'PAKET',        '3-5 Hari', '5 Pairs Paket Cuci'],
                ['PAKET FAMILY',              500000, 'PAKET',        '3-5 Hari', '10 Pairs Paket Family'],
                ['SAMEDAY',                    85000, 'EXPRESS',      '< 12 Jam','Express Sameday'],
                ['NEXTDAY',                    65000, 'EXPRESS',      '24 Jam',   'Express Nextday'],
                ['Kids / Flat Shoes / Heels',  45000, 'ITEM LAINNYA', '2-3 Hari', 'Deepclean Kids / Flat / Heels'],
                ['RANSEL',                     50000, 'ITEM LAINNYA', '2-3 Hari', 'Deepclean Ransel'],
                ['TAS GUNUNG / CARRIER',       65000, 'ITEM LAINNYA', '3-5 Hari', 'Deepclean Tas Gunung / Carrier'],
                ['TAS WANITA',                 70000, 'ITEM LAINNYA', '3-5 Hari', 'Deepclean Tas Wanita'],
            ];
            layanan.forEach(l => stmt.run(l));
            stmt.finalize();
            console.log('[DB] Seed: 11 layanan default dibuat.');
        }
    });

    // ── SEED DATA: Rekomendasi Rules ──────────────────────────────────────
    db.get('SELECT COUNT(*) as c FROM tbl_rekomendasi_rule', (err, row) => {
        if (!err && row.c === 0) {
            const stmt = db.prepare(`INSERT INTO tbl_rekomendasi_rule
                (bahan_sepatu, tingkat_noda, layanan_saran, deskripsi, estimasi_harga) VALUES (?,?,?,?,?)`);
            const rules = [
                ['Canvas', 'Ringan',    'Fast Cleaning',              'Pembersihan cepat cocok untuk perawatan ringan bahan canvas.',                          35000],
                ['Canvas', 'Bandel',    'Deep Cleaning',              'Pembersihan menyeluruh luar-dalam untuk noda membandel pada bahan canvas.',             55000],
                ['Canvas', 'Yellowing', 'Unyellowing + Treatment',    'Treatment khusus menghilangkan noda kuning oksidasi pada sol canvas.',                  85000],
                ['Suede',  'Ringan',    'Special Suede Treatment',    'Formula cair khusus suede untuk pembersihan ringan tanpa merusak bulu.',               75000],
                ['Suede',  'Bandel',    'Special Suede Treatment',    'Pembersihan intensif dengan formula suede premium untuk noda membandel.',              75000],
                ['Suede',  'Yellowing', 'Special Suede Treatment',    'Treatment menyeluruh suede dengan penanganan yellowing khusus bahan sensitive.',        75000],
                ['Leather','Ringan',    'Fast Cleaning',              'Lap bersih cepat cocok untuk kulit tanpa noda signifikan.',                            35000],
                ['Leather','Bandel',    'Deep Cleaning',              'Deep clean bahan kulit dengan conditioning untuk menjaga kilap natural.',               55000],
                ['Leather','Yellowing', 'Unyellowing + Treatment',    'Treatment unyellowing khusus leather/kulit agar sol kembali putih bersih.',             85000],
                ['Mesh',   'Ringan',    'Fast Cleaning',              'Sikat lembut mesh dengan sabun ringan. Cepat & efektif untuk mesh berserat halus.',    35000],
                ['Mesh',   'Bandel',    'Deep Cleaning',              'Pembersihan intensif mesh dengan deterjen khusus dan sikat micro-fiber.',               55000],
                ['Mesh',   'Yellowing', 'Unyellowing + Treatment',    'Unyellowing untuk mesh + pembersihan pori-pori agar kembali cerah.',                   85000],
            ];
            rules.forEach(r => stmt.run(r));
            stmt.finalize();
            console.log('[DB] Seed: 12 rekomendasi rules dibuat.');
        }
    });

    // ── SEED DATA: TnC ────────────────────────────────────────────────────
    db.get('SELECT COUNT(*) as c FROM tbl_tnc', (err, row) => {
        if (!err && row.c === 0) {
            db.run(`INSERT INTO tbl_tnc (max_hari, denda_per_hari, klausul) VALUES (14, 5000,
                'Sepatu yang telah selesai dikerjakan wajib diambil dalam waktu maksimal 14 hari sejak notifikasi selesai dikirimkan. Apabila melebihi batas waktu tersebut, pelanggan dikenakan biaya penitipan sebesar Rp 5.000/hari. Sepatu yang tidak diambil lebih dari 30 hari sejak notifikasi tidak lagi menjadi tanggung jawab pihak DosbrosShoes.')`);
            console.log('[DB] Seed: TnC default dibuat.');
        }
    });

    // ── SEED DATA: Konten CMS Default ────────────────────────────────────
    db.get('SELECT COUNT(*) as c FROM site_content', (err, row) => {
        if (!err && row.c === 0) {
            const stmt = db.prepare(`INSERT OR IGNORE INTO site_content (key, value) VALUES (?, ?)`);
            const defaults = [
                ['hero_title',       'Bangkitkan Kembali\nPesona Sepatumu'],
                ['hero_desc',        'Layanan cuci sepatu premium dengan teknologi perawatan modern. Dipercaya oleh ribuan pelanggan sejak 2020.'],
                ['contact_wa',       '6287809078359'],
                ['contact_address',  'Jl. Dosbros Raya No. 1\nTangerang Selatan, Banten 15314'],
                ['price_deepclean',  'Rp 55.000,-'],
                ['price_repair',     'start from Rp 45.000,-'],
                ['price_repaint',    'start from Rp 150.000,-'],
                ['testi_name_1',     'Budi Santoso'],
                ['testi_text_1',     'Sepatu saya kembali seperti baru! Pelayanan cepat dan hasil memuaskan.'],
                ['testi_name_2',     'Santi Rahayu'],
                ['testi_text_2',     'Suede kesayangan saya akhirnya bersih tanpa merusak bahan. Recommended banget!'],
                ['testi_name_3',     'Dodi Kurniawan'],
                ['testi_text_3',     'Harga terjangkau, hasil premium. Dosbros adalah pilihan utama saya untuk perawatan sneakers.'],
                ['quote_1',          'Seperti baru lagi!'],
            ];
            defaults.forEach(([k, v]) => stmt.run([k, v]));
            stmt.finalize();
            console.log('[DB] Seed: Konten CMS default dibuat.');
        }
    });
});

module.exports = db;
