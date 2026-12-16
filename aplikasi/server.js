// server.js — DosbrosShoes Backend API Server
// Express.js + SQLite | Port 3000
// ─────────────────────────────────────────────────────────────────────────────

const express    = require('express');
const cors       = require('cors');
const bodyParser = require('body-parser');
const db         = require('./db');
const path       = require('path');
const multer     = require('multer');
const fs         = require('fs');
const backup     = require('./backup');
const security   = require('./security');

const app  = express();
const PORT = process.env.PORT || 3000;
const MIDTRANS_SERVER_KEY = process.env.MIDTRANS_SERVER_KEY || 'SB-Mid-server-DOSBROS-SANDBOX-KEY';

// Jalankan otomatisasi backup snapshot realtime (WAL-safe, hanya saat server dijalankan langsung)
backup.setDatabaseInstance(db);
if (require.main === module) {
    backup.initAutoBackup(30, db);
}

// ── Security & Anti-Overload Middleware ────────────────────────────────────────
app.use(security.securityHeaders);
app.use('/api/', security.createRateLimiter({
    windowMs: 60 * 1000, // 1 menit
    max: 120, // maksimal 120 request per menit per IP (mencegah DoS / spam)
    message: { error: 'Terlalu banyak permintaan ke server. Silakan tunggu sebentar.' }
}));

const loginRateLimiter = security.createRateLimiter({
    windowMs: 15 * 60 * 1000, // 15 menit
    max: 10, // maksimal 10 percobaan login per 15 menit per IP (anti brute-force)
    message: { success: false, message: 'Terlalu banyak percobaan login. Silakan coba lagi 15 menit lagi.' }
});

// ── Upload Folder Setup ───────────────────────────────────────────────────────
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename:    (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
    }
});
const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|webp/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (extname && mimetype) {
            return cb(null, true);
        }
        cb(new Error('Format file tidak didukung! Hanya gambar JPG, PNG, atau WebP yang diperbolehkan.'));
    }
});

// ── Middleware ────────────────────────────────────────────────────────────────
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({
    origin: (origin, cb) => {
        // Izinkan same-origin (tanpa Origin header), localhost dev, atau origin terdaftar
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
            return cb(null, true);
        }
        return cb(new Error('Origin tidak diizinkan oleh kebijakan CORS.'));
    },
    credentials: true
}));
app.use(bodyParser.json({ limit: '1mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(uploadDir));

// Helper respons error server (tidak membocorkan detail SQLite internal ke publik)
function sendServerError(res, label, err) {
    console.error(`[${label}]`, err ? err.message : 'Unknown error');
    return res.status(500).json({ error: 'Terjadi kesalahan internal pada server.' });
}

// ── SSE: Real-time push ke semua dashboard admin (terproteksi auth) ───────────
const sseClients = new Set();

app.get('/api/events', security.requireAdminAuth, (req, res) => {
    res.setHeader('Content-Type',  'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection',    'keep-alive');
    res.flushHeaders();

    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25000);
    if (heartbeat.unref) heartbeat.unref();
    sseClients.add(res);
    console.log(`[SSE] Client terhubung. Total: ${sseClients.size}`);

    req.on('close', () => {
        clearInterval(heartbeat);
        sseClients.delete(res);
        console.log(`[SSE] Client putus. Total: ${sseClients.size}`);
    });
});

function broadcast(eventName, data) {
    const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
    sseClients.forEach(client => {
        try { client.write(payload); } catch (e) { sseClients.delete(client); }
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// ── AUTH API ──────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

app.post('/api/auth/login', loginRateLimiter, (req, res) => {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Username dan password wajib diisi.' });
    }
    if (username.length < 3 || username.length > 30 || password.length < 4 || password.length > 32) {
        return res.status(400).json({ success: false, message: 'Panjang username (3-30 karakter) atau password (4-32 karakter) tidak sesuai standar.' });
    }

    db.get(`SELECT id_admin, username, password, nama_admin FROM tbl_admin WHERE username = ?`, [username], (err, row) => {
        if (err) {
            console.error('[AUTH ERROR]', err.message);
            return res.status(500).json({ success: false, message: 'Server error.' });
        }
        if (!row || !security.verifyPassword(password, row.password)) {
            return res.status(401).json({ success: false, message: 'Username atau password salah.' });
        }

        // Auto-upgrade jika masih tersimpan plaintext
        if (!security.isHashedPassword(row.password)) {
            const hashed = security.hashPassword(password);
            db.run(`UPDATE tbl_admin SET password = ? WHERE id_admin = ?`, [hashed, row.id_admin]);
        }

        const { token, session } = security.createAdminSession(row);
        security.setSessionCookie(res, token);
        res.json({
            success: true,
            nama_admin: session.nama_admin,
            id_admin: session.id_admin,
            token
        });
    });
});

app.get('/api/auth/me', security.requireAdminAuth, (req, res) => {
    res.json({
        authenticated: true,
        id_admin: req.admin.id_admin,
        username: req.admin.username,
        nama_admin: req.admin.nama_admin
    });
});

app.post('/api/auth/logout', (req, res) => {
    const token = security.extractTokenFromRequest(req);
    security.destroyAdminSession(token);
    security.clearSessionCookie(res);
    res.json({ success: true, message: 'Logout berhasil.' });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── LAYANAN API ───────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

// GET semua layanan aktif (opsi ?all=1 khusus admin terautentikasi)
app.get('/api/layanan', (req, res) => {
    const wantsAll = req.query.all === '1';
    const isAdmin = wantsAll && !!security.getValidSession(security.extractTokenFromRequest(req));
    const sql = isAdmin
        ? 'SELECT * FROM tbl_layanan ORDER BY kategori, nama_layanan'
        : 'SELECT * FROM tbl_layanan WHERE aktif = 1 ORDER BY kategori, nama_layanan';
    db.all(sql, [], (err, rows) => {
        if (err) return sendServerError(res, 'LAYANAN GET', err);
        res.json(rows);
    });
});

// POST tambah layanan baru (admin)
app.post('/api/layanan', security.requireAdminAuth, (req, res) => {
    const { nama_layanan, harga, kategori, estimasi, deskripsi } = req.body;
    const cleanNama = typeof nama_layanan === 'string' ? nama_layanan.trim().slice(0, 80) : '';
    const parsedHarga = parseInt(harga, 10);
    if (!cleanNama || Number.isNaN(parsedHarga) || parsedHarga < 0) {
        return res.status(400).json({ error: 'Nama layanan dan harga valid wajib diisi.' });
    }
    const sql = `INSERT INTO tbl_layanan (nama_layanan, harga, kategori, estimasi, deskripsi)
                 VALUES (?, ?, ?, ?, ?)`;
    db.run(sql, [
        cleanNama,
        parsedHarga,
        String(kategori || 'SEPATU').trim().slice(0, 30),
        String(estimasi || '1-3 Hari').trim().slice(0, 30),
        String(deskripsi || '').trim().slice(0, 250)
    ], function(err) {
        if (err) return sendServerError(res, 'LAYANAN POST', err);
        res.json({ message: 'Layanan ditambahkan.', id: this.lastID });
        broadcast('layanan_updated', { action: 'add' });
    });
});

// PUT update layanan (admin, aman untuk partial update via COALESCE)
app.put('/api/layanan/:id', security.requireAdminAuth, (req, res) => {
    const { nama_layanan, harga, kategori, estimasi, deskripsi, aktif } = req.body;
    const cleanNama = nama_layanan !== undefined ? String(nama_layanan).trim().slice(0, 80) : null;
    const parsedHarga = harga !== undefined ? parseInt(harga, 10) : null;
    if (parsedHarga !== null && (Number.isNaN(parsedHarga) || parsedHarga < 0)) {
        return res.status(400).json({ error: 'Harga layanan tidak valid.' });
    }
    const cleanKat  = kategori  !== undefined ? String(kategori).trim().slice(0, 30) : null;
    const cleanEst  = estimasi  !== undefined ? String(estimasi).trim().slice(0, 30) : null;
    const cleanDesc = deskripsi !== undefined ? String(deskripsi).trim().slice(0, 250) : null;
    const cleanAktif = aktif !== undefined ? (Number(aktif) ? 1 : 0) : null;

    const sql = `UPDATE tbl_layanan SET
                    nama_layanan = COALESCE(?, nama_layanan),
                    harga        = COALESCE(?, harga),
                    kategori     = COALESCE(?, kategori),
                    estimasi     = COALESCE(?, estimasi),
                    deskripsi    = COALESCE(?, deskripsi),
                    aktif        = COALESCE(?, aktif)
                 WHERE id_layanan = ?`;
    db.run(sql, [cleanNama, parsedHarga, cleanKat, cleanEst, cleanDesc, cleanAktif, req.params.id], function(err) {
        if (err) return sendServerError(res, 'LAYANAN PUT', err);
        if (this.changes === 0) return res.status(404).json({ error: 'Layanan tidak ditemukan.' });
        res.json({ message: 'Layanan diperbarui.' });
        broadcast('layanan_updated', { action: 'update', id: req.params.id });
    });
});

// PATCH toggle status aktif/nonaktif layanan (admin)
app.patch('/api/layanan/:id/status', security.requireAdminAuth, (req, res) => {
    const { aktif } = req.body;
    if (aktif !== 0 && aktif !== 1 && aktif !== true && aktif !== false) {
        return res.status(400).json({ error: 'Nilai status aktif harus 0 atau 1.' });
    }
    const val = aktif ? 1 : 0;
    db.run(`UPDATE tbl_layanan SET aktif = ? WHERE id_layanan = ?`, [val, req.params.id], function(err) {
        if (err) return sendServerError(res, 'LAYANAN PATCH', err);
        if (this.changes === 0) return res.status(404).json({ error: 'Layanan tidak ditemukan.' });
        res.json({ message: val ? 'Layanan diaktifkan.' : 'Layanan dinonaktifkan.', aktif: val });
        broadcast('layanan_updated', { action: 'toggle', id: req.params.id, aktif: val });
    });
});

// DELETE layanan (soft delete: aktif = 0, admin)
app.delete('/api/layanan/:id', security.requireAdminAuth, (req, res) => {
    db.run(`UPDATE tbl_layanan SET aktif = 0 WHERE id_layanan = ?`, req.params.id, function(err) {
        if (err) return sendServerError(res, 'LAYANAN DELETE', err);
        res.json({ message: 'Layanan dinonaktifkan.' });
        broadcast('layanan_updated', { action: 'delete', id: req.params.id });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── ORDERS API ────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

// GET semua pesanan (admin)
app.get('/api/orders', security.requireAdminAuth, (req, res) => {
    db.all('SELECT * FROM orders ORDER BY timestamp DESC', [], (err, rows) => {
        if (err) return sendServerError(res, 'ORDERS GET', err);
        res.json(rows);
    });
});

// ── VALIDASI DATA PELANGGAN (Backend Guard) ──────────────────────────────────
function validateIndonesianPhone(rawPhone) {
    const clean = String(rawPhone || '').replace(/[\s\-().]/g, '');
    // Normalisasi ke format 08...
    let normalized = clean;
    if (normalized.startsWith('+62')) normalized = '0' + normalized.slice(3);
    else if (normalized.startsWith('62')) normalized = '0' + normalized.slice(2);

    // Panjang standar seluler Indonesia 10–13 digit & prefix operator resmi
    const operatorRegex = /^08(1[1-9]|2[1-3]|3[1-38]|5[1-35-9]|7[7-8]|8[1-9]|9[5-9])[0-9]{6,9}$/;
    if (!operatorRegex.test(normalized) || normalized.length < 10 || normalized.length > 13) {
        return { valid: false, reason: 'Nomor WhatsApp harus memakai prefix operator seluler Indonesia yang aktif (contoh: 0812/0857/0878/0896) dengan panjang 10–13 digit.' };
    }
    const tail = normalized.slice(2);
    if (/^(\d)\1+$/.test(tail) || '0123456789012'.includes(tail) || '9876543210987'.includes(tail)) {
        return { valid: false, reason: 'Nomor WhatsApp terdeteksi tidak valid (angka berulang atau berurutan).' };
    }
    return { valid: true, normalized };
}

function validateOrderPayload(body) {
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const service = String(body.service || '').trim();
    const address = String(body.address || '').trim();
    const notes = String(body.notes || '').trim();

    if (!name || name.length < 3 || name.length > 60 || !/^[a-zA-Z\s'.-]+$/.test(name) || /(.)\1{3,}/i.test(name)) {
        return 'Nama lengkap harus 3–60 huruf dan tidak boleh berisi angka/karakter asal.';
    }
    if (!email || email.length > 100 || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
        return 'Format email tidak valid atau terlalu panjang (maks. 100 karakter).';
    }
    const phoneCheck = validateIndonesianPhone(body.phone);
    if (!phoneCheck.valid) return phoneCheck.reason;
    if (!service || service.length > 80) return 'Silakan pilih paket layanan yang valid.';
    if (!address || address.length < 10 || address.length > 250) {
        return 'Alamat penjemputan harus 10–250 karakter. Lengkapi wilayah dan detail patokan rumah.';
    }
    if (notes.length > 300) {
        return 'Catatan tambahan maksimal 300 karakter.';
    }
    return null;
}

// ── ORDER DRAFTS API (Auto-Save Form Pemesanan) ──────────────────────────────
app.get('/api/order-draft/:key', (req, res) => {
    db.get(`SELECT * FROM order_drafts WHERE draft_key = ?`, [req.params.key], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(row || {});
    });
});

app.post('/api/order-draft', (req, res) => {
    const { draft_key, name, email, phone, service, bahan_sepatu, address_area, address_detail, lat, lng, maps_link } = req.body;
    if (!draft_key) return res.status(400).json({ error: 'draft_key wajib diisi.' });
    const sql = `INSERT INTO order_drafts
        (draft_key, name, email, phone, service, bahan_sepatu, address_area, address_detail, lat, lng, maps_link, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now','localtime'))
        ON CONFLICT(draft_key) DO UPDATE SET
            name=excluded.name,
            email=excluded.email,
            phone=excluded.phone,
            service=excluded.service,
            bahan_sepatu=excluded.bahan_sepatu,
            address_area=excluded.address_area,
            address_detail=excluded.address_detail,
            lat=excluded.lat,
            lng=excluded.lng,
            maps_link=excluded.maps_link,
            updated_at=datetime('now','localtime')`;
    db.run(sql, [
        draft_key,
        name || '', email || '', phone || '', service || '',
        bahan_sepatu || 'Canvas', address_area || '', address_detail || '',
        lat || null, lng || null, maps_link || null
    ], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ saved: true });
    });
});

app.delete('/api/order-draft/:key', (req, res) => {
    db.run(`DELETE FROM order_drafts WHERE draft_key = ?`, [req.params.key], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ deleted: true });
    });
});

// POST pesanan baru
app.post('/api/orders', (req, res) => {
    const { id, timestamp, dateStr, name, email, phone, service, address, courier, shipping_cost, notes, bahan_sepatu, lat, lng, maps_link, pickup_date } = req.body;
    if (!id) return res.status(400).json({ error: 'ID pesanan tidak valid.' });
    const validationError = validateOrderPayload(req.body);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }
    const trackingToken = `TRK-${id}`;
    const safeMapsLink = (typeof maps_link === 'string' && /^https?:\/\//i.test(maps_link.trim()))
        ? maps_link.trim().slice(0, 300)
        : (lat && lng ? `https://maps.google.com/?q=${Number(lat)},${Number(lng)}` : null);
    const cleanNotes = security.sanitizeString(notes || '', 300);
    const sql = `INSERT INTO orders
        (id, timestamp, dateStr, name, email, phone, service, address, courier, shipping_cost, tracking_token, bahan_sepatu, status, notes, lat, lng, maps_link, pickup_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?)`;
    db.run(sql, [
        id, timestamp || Date.now(), dateStr || new Date().toLocaleDateString('id-ID'),
        name.trim(), email.trim(), phone.trim(), service, address.trim(), courier || 'Self Pickup',
        parseInt(shipping_cost) || 0, trackingToken, bahan_sepatu || 'Canvas', cleanNotes,
        lat || null, lng || null, safeMapsLink, pickup_date || null
    ], function(err) {
        if (err) return sendServerError(res, 'ORDERS POST', err);
        console.log(`[DB] Pesanan tersimpan: ${id} | Email: ${email} | GPS: ${lat},${lng}`);
        const newOrder = { id, timestamp, dateStr, name: name.trim(), email: email.trim(), phone: phone.trim(), service, address: address.trim(), courier, tracking_token: trackingToken, bahan_sepatu: bahan_sepatu || 'Canvas', status: 'PENDING', lat, lng, maps_link: safeMapsLink, notes: cleanNotes, pickup_date: pickup_date || null };
        res.json({ message: 'Pesanan disimpan.', id, tracking_token: trackingToken, maps_link: safeMapsLink });
        broadcast('new_order', newOrder);
        // Pencadangan otomatis realtime setiap ada transaksi pesanan baru
        backup.triggerBackup('TRANSACTION_NEW').catch(() => {});
    });
});

// PUT update pesanan lengkap (admin)
app.put('/api/orders/:id', security.requireAdminAuth, (req, res) => {
    const { name, phone, service, address, status, notes, courier, shipping_cost } = req.body;
    const sql = `UPDATE orders SET name=?, phone=?, service=?, address=?, status=?, notes=?, courier=?, shipping_cost=? WHERE id=?`;
    db.run(sql, [name, phone, service, address, status, security.sanitizeString(notes || '', 300), courier || 'Self Pickup', shipping_cost || 0, req.params.id], function(err) {
        if (err) return sendServerError(res, 'ORDERS PUT', err);
        if (this.changes === 0) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        res.json({ message: 'Pesanan diperbarui.' });
        broadcast('order_updated', { id: req.params.id, status });
    });
});

// ── Interval rekomendasi perawatan per bahan sepatu (Predictive Maintenance)
const MAINTENANCE_INTERVALS = {
    Canvas:  28, // 4 minggu
    Leather: 56, // 8 minggu
    Suede:   42, // 6 minggu
    Mesh:    21, // 3 minggu
};

// Fungsi helper: buat maintenance record otomatis saat pesanan DONE
function createMaintenanceRecord(orderId) {
    db.get(`SELECT * FROM orders WHERE id = ?`, [orderId], (err, order) => {
        if (err || !order) return;
        const bahan    = order.bahan_sepatu || 'Canvas';
        const interval = MAINTENANCE_INTERVALS[bahan] || 28;
        const today    = new Date();
        const nextDate = new Date(today);
        nextDate.setDate(today.getDate() + interval);
        const tanggalSelesai = today.toLocaleDateString('id-ID');
        const nextReminder   = nextDate.toLocaleDateString('id-ID');

        // Hapus record lama untuk order ini agar tidak duplikat
        db.run(`DELETE FROM tbl_shoe_maintenance WHERE order_id = ?`, [orderId], () => {
            db.run(`INSERT INTO tbl_shoe_maintenance
                (order_id, customer_name, customer_phone, bahan_sepatu, treatment_done, tanggal_selesai, next_reminder_date, interval_hari)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [orderId, order.name, order.phone, bahan, order.service, tanggalSelesai, nextReminder, interval],
                (e) => {
                    if (!e) console.log(`[Maintenance] Record dibuat: ${order.name} - ${bahan} - next: ${nextReminder}`);
                }
            );
        });
    });
}

// PUT update status saja (ringkas untuk toggle di dashboard, admin)
app.put('/api/orders/:id/status', security.requireAdminAuth, (req, res) => {
    const { status } = req.body;
    const validStatuses = ['PENDING', 'PROCESS', 'DONE', 'CANCELLED'];
    if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: `Status tidak valid. Pilihan: ${validStatuses.join(', ')}` });
    }
    db.run(`UPDATE orders SET status = ? WHERE id = ?`, [status, req.params.id], function(err) {
        if (err) return sendServerError(res, 'ORDERS STATUS', err);
        if (this.changes === 0) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        res.json({ message: `Status pesanan diubah ke ${status}.` });
        broadcast('order_updated', { id: req.params.id, status });
        // Auto-create maintenance record saat pesanan SELESAI
        if (status === 'DONE') createMaintenanceRecord(req.params.id);
    });
});

// DELETE pesanan (admin)
app.delete('/api/orders/:id', security.requireAdminAuth, (req, res) => {
    db.run('DELETE FROM orders WHERE id = ?', req.params.id, function(err) {
        if (err) return sendServerError(res, 'ORDERS DELETE', err);
        if (this.changes === 0) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
        res.json({ message: 'Pesanan dihapus.' });
        broadcast('order_deleted', { id: req.params.id });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── ULASAN (REVIEWS) API ──────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/reviews', (req, res) => {
    db.all('SELECT * FROM reviews ORDER BY timestamp DESC', [], (err, rows) => {
        if (err) return sendServerError(res, 'REVIEWS GET', err);
        res.json(rows);
    });
});

app.post('/api/reviews', (req, res) => {
    const { id, timestamp, name, text, rating } = req.body;
    const cleanName = security.sanitizeString(String(name || ''), 60);
    const cleanText = security.sanitizeString(String(text || ''), 500);
    const parsedRating = Math.min(5, Math.max(1, parseInt(rating, 10) || 5));
    if (!cleanName || cleanName.length < 2 || !cleanText || cleanText.length < 5) {
        return res.status(400).json({ error: 'Nama (min. 2 karakter) dan teks ulasan (min. 5 karakter) wajib diisi.' });
    }
    const reviewId = id || `rev-${Date.now()}`;
    db.run(`INSERT INTO reviews (id, timestamp, name, text, rating, status) VALUES (?,?,?,?,?,'APPROVED')`,
        [reviewId, timestamp || Date.now(), cleanName, cleanText, parsedRating], function(err) {
            if (err) return sendServerError(res, 'REVIEWS POST', err);
            res.json({ message: 'Ulasan disimpan.' });
            broadcast('new_review', { id: reviewId, name: cleanName, text: cleanText, rating: parsedRating, timestamp: timestamp || Date.now() });
        }
    );
});

app.delete('/api/reviews/:id', security.requireAdminAuth, (req, res) => {
    db.run('DELETE FROM reviews WHERE id = ?', req.params.id, function(err) {
        if (err) return sendServerError(res, 'REVIEWS DELETE', err);
        if (this.changes === 0) return res.status(404).json({ error: 'Ulasan tidak ditemukan.' });
        res.json({ message: 'Ulasan dihapus.' });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── KONTEN CMS API ────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/content', (req, res) => {
    db.all('SELECT key, value FROM site_content', [], (err, rows) => {
        if (err) return sendServerError(res, 'CONTENT GET', err);
        const content = {};
        rows.forEach(r => content[r.key] = r.value);
        res.json(content);
    });
});

app.post('/api/content', security.requireAdminAuth, (req, res) => {
    const data = req.body;
    if (!data || typeof data !== 'object' || Object.keys(data).length === 0) {
        return res.status(400).json({ error: 'Data konten tidak boleh kosong.' });
    }
    db.serialize(() => {
        db.run('BEGIN TRANSACTION');
        const stmt = db.prepare(`INSERT OR REPLACE INTO site_content (key, value, updated_at)
                                 VALUES (?, ?, datetime('now','localtime'))`);
        for (const [key, value] of Object.entries(data)) stmt.run([key, String(value)]);
        stmt.finalize();
        db.run('COMMIT', err => {
            if (err) return sendServerError(res, 'CONTENT POST', err);
            res.json({ message: 'Konten berhasil diperbarui.' });
            broadcast('content_updated', { keys: Object.keys(data) });
        });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── UPLOAD GAMBAR API (admin) ─────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

app.post('/api/upload', security.requireAdminAuth, upload.single('image'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Tidak ada file yang diunggah.' });
    const url = `${req.protocol}://${req.headers.host}/uploads/${req.file.filename}`;
    res.json({ message: 'File berhasil diunggah.', url });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── STATISTIK API (admin) ─────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/stats', security.requireAdminAuth, (req, res) => {
    const today = new Date().toLocaleDateString('id-ID');
    db.all(`
        SELECT
            COUNT(*) as total_orders,
            SUM(CASE WHEN dateStr = ? THEN 1 ELSE 0 END) as today_orders,
            SUM(CASE WHEN status = 'DONE' THEN 1 ELSE 0 END) as done_orders,
            SUM(CASE WHEN status = 'PROCESS' THEN 1 ELSE 0 END) as process_orders,
            SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending_orders,
            SUM(CASE WHEN payment_status = 'PAID' THEN 1 ELSE 0 END) as paid_orders
        FROM orders
    `, [today], (err, statsRows) => {
        if (err) return res.status(500).json({ error: err.message });
        db.all(`SELECT COUNT(*) as total_reviews FROM reviews`, [], (err2, revRows) => {
            if (err2) return res.status(500).json({ error: err2.message });
            db.all(`SELECT COUNT(*) as total_layanan FROM tbl_layanan WHERE aktif = 1`, [], (err3, layRows) => {
                if (err3) return res.status(500).json({ error: err3.message });
                // Ambil 5 layanan terpopuler
                db.all(`
                    SELECT service, COUNT(*) as count
                    FROM orders GROUP BY service ORDER BY count DESC LIMIT 5
                `, [], (err4, topRows) => {
                    res.json({
                        ...statsRows[0],
                        total_reviews: revRows[0].total_reviews,
                        total_layanan: layRows[0].total_layanan,
                        top_services: topRows || []
                    });
                });
            });
        });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── REKOMENDASI RULES API ─────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

// GET engine recommendation (untuk pelanggan)
app.post('/api/recommendation', (req, res) => {
    const { bahan, noda } = req.body;
    if (!bahan || !noda) return res.status(400).json({ error: 'Bahan dan tingkat noda wajib diisi.' });

    db.get(`SELECT * FROM tbl_rekomendasi_rule WHERE bahan_sepatu = ? AND tingkat_noda = ?`, [bahan, noda], (err, row) => {
        if (err || !row) {
            return res.json({
                layanan_saran: 'DEEPCLEAN',
                deskripsi: 'Pembersihan menyeluruh untuk semua jenis bahan dan noda.',
                estimasi_harga: 55000
            });
        }
        res.json(row);
    });
});

// GET semua rules (untuk CMS admin)
app.get('/api/recommendation/rules', security.requireAdminAuth, (req, res) => {
    db.all('SELECT * FROM tbl_rekomendasi_rule ORDER BY bahan_sepatu, tingkat_noda', [], (err, rows) => {
        if (err) return sendServerError(res, 'RULES GET', err);
        res.json(rows);
    });
});

// POST tambah rule baru (admin)
app.post('/api/recommendation/rules', security.requireAdminAuth, (req, res) => {
    const { bahan_sepatu, tingkat_noda, layanan_saran, deskripsi, estimasi_harga } = req.body;
    if (!bahan_sepatu || !tingkat_noda || !layanan_saran) {
        return res.status(400).json({ error: 'Bahan, tingkat noda, dan layanan saran wajib diisi.' });
    }
    db.run(`INSERT INTO tbl_rekomendasi_rule (bahan_sepatu, tingkat_noda, layanan_saran, deskripsi, estimasi_harga)
            VALUES (?, ?, ?, ?, ?)`,
        [bahan_sepatu, tingkat_noda, layanan_saran, deskripsi || '', parseInt(estimasi_harga) || 55000],
        function(err) {
            if (err) return sendServerError(res, 'RULES POST', err);
            res.json({ message: 'Rule ditambahkan.', id: this.lastID });
        }
    );
});

// PUT update rule (admin)
app.put('/api/recommendation/rules/:id', security.requireAdminAuth, (req, res) => {
    const { bahan_sepatu, tingkat_noda, layanan_saran, deskripsi, estimasi_harga } = req.body;
    db.run(`UPDATE tbl_rekomendasi_rule SET bahan_sepatu=?, tingkat_noda=?, layanan_saran=?, deskripsi=?, estimasi_harga=?
            WHERE id_rule=?`,
        [bahan_sepatu, tingkat_noda, layanan_saran, deskripsi, parseInt(estimasi_harga) || 55000, req.params.id],
        function(err) {
            if (err) return sendServerError(res, 'RULES PUT', err);
            if (this.changes === 0) return res.status(404).json({ error: 'Rule tidak ditemukan.' });
            res.json({ message: 'Rule diperbarui.' });
        }
    );
});

// DELETE rule (admin)
app.delete('/api/recommendation/rules/:id', security.requireAdminAuth, (req, res) => {
    db.run('DELETE FROM tbl_rekomendasi_rule WHERE id_rule = ?', req.params.id, function(err) {
        if (err) return sendServerError(res, 'RULES DELETE', err);
        if (this.changes === 0) return res.status(404).json({ error: 'Rule tidak ditemukan.' });
        res.json({ message: 'Rule dihapus.' });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── REAL-TIME TRACKING API ────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/tracking/:token', (req, res) => {
    const token = req.params.token;
    db.get(`SELECT * FROM orders WHERE tracking_token = ? OR id = ?`, [token, token], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: 'Data pengerjaan tidak ditemukan untuk token ini.' });

        const isPaid    = row.payment_status === 'PAID';
        const isProcess = row.status === 'PROCESS' || row.status === 'DONE';
        const isDone    = row.status === 'DONE';

        const timeline = [
            { step: 'Pesanan Diterima & Terdaftar',  status: 'DONE',        time: row.dateStr },
            { step: 'Pembayaran Terverifikasi',        status: isPaid ? 'DONE' : 'PENDING', time: null },
            { step: 'Pembersihan & Treatment',         status: isProcess ? (isDone ? 'DONE' : 'IN_PROGRESS') : 'PENDING', time: null },
            { step: 'Drying & Quality Check',          status: isDone ? 'DONE' : 'PENDING', time: null },
            { step: 'Siap Diambil / Antar-Jemput',    status: isDone ? 'DONE' : 'PENDING', time: null },
        ];

        // Sertakan data maintenance record jika pesanan DONE
        db.get(`SELECT * FROM tbl_shoe_maintenance WHERE order_id = ?`, [row.id], (mErr, mRow) => {
            let maintenance = null;
            if (mRow) {
                // Hitung hari tersisa sampai next reminder
                const today    = new Date();
                const nextDate = parseDateID(mRow.next_reminder_date);
                const diffMs   = nextDate - today;
                const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
                maintenance = {
                    bahan_sepatu:       mRow.bahan_sepatu,
                    treatment_done:     mRow.treatment_done,
                    tanggal_selesai:    mRow.tanggal_selesai,
                    next_reminder_date: mRow.next_reminder_date,
                    interval_hari:      mRow.interval_hari,
                    days_remaining:     diffDays,
                    status_reminder:    diffDays <= 0 ? 'OVERDUE' : diffDays <= 7 ? 'DUE_SOON' : 'ON_TRACK',
                };
            }

            res.json({
                order_id:       row.id,
                customer_name:  row.name,
                phone:          row.phone,
                service:        row.service,
                address:        row.address,
                courier:        row.courier,
                shipping_cost:  row.shipping_cost,
                bahan_sepatu:   row.bahan_sepatu || 'Canvas',
                payment_status: row.payment_status || 'UNPAID',
                current_status: row.status,
                tracking_token: row.tracking_token,
                timeline,
                maintenance  // null jika belum DONE, ada data jika sudah DONE
            });
        });
    });
});

// Helper: parse tanggal format 'DD/MM/YYYY' (lokal Indonesia) ke Date object
function parseDateID(str) {
    if (!str) return new Date();
    const parts = str.split('/');
    if (parts.length === 3) return new Date(parts[2], parts[1]-1, parts[0]);
    return new Date(str);
}

// ─────────────────────────────────────────────────────────────────────────────
// ── MIDTRANS PAYMENT GATEWAY API ──────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

app.post('/api/payment/create-token', (req, res) => {
    const { orderId, amount, customerName, customerPhone } = req.body;
    if (!orderId) return res.status(400).json({ error: 'orderId wajib diisi.' });

    // Simulasi Midtrans Snap token (sandbox mode)
    const snapToken  = `SNAP-DOSBROS-${Date.now()}`;
    const redirectUrl = `https://app.sandbox.midtrans.com/snap/v2/vtweb/${snapToken}`;

    db.run(`UPDATE orders SET midtrans_order_id = ?, payment_type = 'Midtrans Snap' WHERE id = ?`,
        [snapToken, orderId], err => {
            if (err) console.error('[Midtrans] Update error:', err.message);
        }
    );

    res.json({
        status: 'success',
        snap_token: snapToken,
        redirect_url: redirectUrl,
        amount,
        message: 'Token Midtrans Sandbox berhasil dibuat.'
    });
});

app.post('/api/payment/notification', (req, res) => {
    const { order_id, status_code, gross_amount, signature_key, transaction_status } = req.body;

    // Wajib verifikasi tanda tangan SHA-512 Midtrans (mencegah pemalsuan status lunas)
    const isValidSig = security.verifyMidtransSignature(
        { order_id, status_code, gross_amount, signature_key },
        MIDTRANS_SERVER_KEY
    );
    if (!isValidSig) {
        return res.status(403).json({ error: 'Signature Midtrans tidak valid.' });
    }

    let paymentStatus = 'UNPAID';

    if (['settlement', 'capture'].includes(transaction_status)) {
        paymentStatus = 'PAID';
    } else if (['cancel', 'deny', 'expire'].includes(transaction_status)) {
        paymentStatus = 'FAILED';
    } else if (transaction_status === 'pending') {
        paymentStatus = 'PENDING';
    }

    const newOrderStatus = paymentStatus === 'PAID' ? 'PROCESS' : 'PENDING';

    db.run(`UPDATE orders SET payment_status = ?, status = ? WHERE id = ? OR midtrans_order_id = ?`,
        [paymentStatus, newOrderStatus, order_id, order_id], function(err) {
            if (err) return sendServerError(res, 'PAYMENT NOTIF', err);
            broadcast('order_updated', { id: order_id, payment_status: paymentStatus, status: newOrderStatus });
            res.json({ status: 'success', payment_status: paymentStatus });
        }
    );
});

// ─────────────────────────────────────────────────────────────────────────────
// ── RAJAONGKIR SHIPPING ESTIMATOR API ────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

// ── RAJAONGKIR SHIPPING ESTIMATOR API (Mesin Tarif Geografis Presisi) ───────
app.post('/api/shipping/cost', (req, res) => {
    const { destination_city, courier } = req.body;
    const dest = (destination_city || 'Tangerang').toLowerCase();
    const cour = (courier || 'paxel').toLowerCase();

    let cost = 15000;
    let etd  = '1-2 Hari';

    // Zone 1: Jabodetabek Luar Coverage (Bekasi, Cikarang, Bogor Kab, Tangerang Kab)
    if (dest.includes('bekasi') || dest.includes('cikarang') || dest.includes('cibinong') || dest.includes('tigaraksa')) {
        if (cour === 'paxel')      { cost = 15000; etd = 'Sameday (1 Hari)'; }
        else if (cour === 'jne')  { cost = 12000; etd = '1-2 Hari'; }
        else if (cour === 'tiki') { cost = 11000; etd = '1-2 Hari'; }
        else                      { cost = 9000;  etd = '1-2 Hari'; }
    }
    // Zone 2: Jawa Barat & Banten (Bandung, Cirebon, Serang, Sukabumi, Karawang, Purwakarta, Garut, Subang)
    else if (dest.includes('bandung') || dest.includes('serang') || dest.includes('cirebon') || dest.includes('sukabumi') || dest.includes('karawang') || dest.includes('purwakarta') || dest.includes('garut') || dest.includes('tasik')) {
        if (cour === 'paxel')      { cost = 20000; etd = '1 Hari'; }
        else if (cour === 'jne')  { cost = 16000; etd = '1-2 Hari'; }
        else if (cour === 'tiki') { cost = 15000; etd = '1-2 Hari'; }
        else                      { cost = 13000; etd = '2-3 Hari'; }
    }
    // Zone 3: Jawa Tengah & DIY (Semarang, Solo, Surakarta, Yogyakarta, Purwokerto, Magelang, Pekalongan, Tegal, Kudus)
    else if (dest.includes('semarang') || dest.includes('solo') || dest.includes('surakarta') || dest.includes('yogyakarta') || dest.includes('jogja') || dest.includes('purwokerto') || dest.includes('magelang') || dest.includes('tegal') || dest.includes('kudus')) {
        if (cour === 'paxel')      { cost = 25000; etd = '1-2 Hari'; }
        else if (cour === 'jne')  { cost = 21000; etd = '2-3 Hari'; }
        else if (cour === 'tiki') { cost = 20000; etd = '2-3 Hari'; }
        else                      { cost = 18000; etd = '2-3 Hari'; }
    }
    // Zone 4: Jawa Timur (Surabaya, Malang, Sidoarjo, Kediri, Madiun, Pasuruan, Probolinggo, Banyuwangi, Jember)
    else if (dest.includes('surabaya') || dest.includes('malang') || dest.includes('sidoarjo') || dest.includes('kediri') || dest.includes('madiun') || dest.includes('banyuwangi') || dest.includes('jember')) {
        if (cour === 'paxel')      { cost = 30000; etd = '1-2 Hari'; }
        else if (cour === 'jne')  { cost = 24000; etd = '2-3 Hari'; }
        else if (cour === 'tiki') { cost = 23000; etd = '2-3 Hari'; }
        else                      { cost = 20000; etd = '3-4 Hari'; }
    }
    // Zone 5: Sumatra (Medan, Palembang, Lampung, Batam, Pekanbaru, Padang, Jambi, Aceh, Bengkulu)
    else if (dest.includes('medan') || dest.includes('palembang') || dest.includes('lampung') || dest.includes('batam') || dest.includes('pekanbaru') || dest.includes('padang') || dest.includes('aceh') || dest.includes('jambi')) {
        if (cour === 'jne')       { cost = 35000; etd = '3-4 Hari'; }
        else if (cour === 'tiki') { cost = 36000; etd = '3-4 Hari'; }
        else                      { cost = 28000; etd = '4-5 Hari'; }
    }
    // Zone 6: Bali, NTB, NTT (Denpasar, Bali, Mataram, Lombok, Kupang)
    else if (dest.includes('bali') || dest.includes('denpasar') || dest.includes('mataram') || dest.includes('lombok') || dest.includes('kupang')) {
        if (cour === 'jne')       { cost = 38000; etd = '3-4 Hari'; }
        else if (cour === 'tiki') { cost = 37000; etd = '3-4 Hari'; }
        else                      { cost = 30000; etd = '4-5 Hari'; }
    }
    // Zone 7: Kalimantan (Balikpapan, Samarinda, Pontianak, Banjarmasin, Palangkaraya, Tarakan)
    else if (dest.includes('balikpapan') || dest.includes('samarinda') || dest.includes('pontianak') || dest.includes('banjarmasin') || dest.includes('tarakan')) {
        if (cour === 'jne')       { cost = 45000; etd = '3-4 Hari'; }
        else if (cour === 'tiki') { cost = 44000; etd = '3-4 Hari'; }
        else                      { cost = 36000; etd = '4-5 Hari'; }
    }
    // Zone 8: Sulawesi (Makassar, Manado, Palu, Kendari, Gorontalo)
    else if (dest.includes('makassar') || dest.includes('manado') || dest.includes('palu') || dest.includes('kendari') || dest.includes('gorontalo')) {
        if (cour === 'jne')       { cost = 48000; etd = '3-5 Hari'; }
        else if (cour === 'tiki') { cost = 47000; etd = '3-5 Hari'; }
        else                      { cost = 39000; etd = '4-6 Hari'; }
    }
    // Zone 9: Maluku & Papua (Jayapura, Ambon, Ternate, Sorong, Manokwari)
    else if (dest.includes('jayapura') || dest.includes('ambon') || dest.includes('ternate') || dest.includes('sorong') || dest.includes('manokwari')) {
        if (cour === 'jne')       { cost = 85000; etd = '5-7 Hari'; }
        else if (cour === 'tiki') { cost = 82000; etd = '5-7 Hari'; }
        else                      { cost = 75000; etd = '6-8 Hari'; }
    }

    res.json({
        status:      'success',
        origin:      'Tangerang Selatan (DosbrosStore Workshop)',
        destination: destination_city,
        courier:     cour.toUpperCase(),
        cost:        cost,
        etd:         etd
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── TERMS & CONDITIONS API ────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

app.get('/api/tnc', (req, res) => {
    db.get('SELECT * FROM tbl_tnc ORDER BY id_tnc DESC LIMIT 1', [], (err, row) => {
        if (err || !row) {
            return res.json({
                max_hari: 14, denda_per_hari: 5000,
                klausul: 'Sepatu wajib diambil maksimal 14 hari. Lebih dari 30 hari tidak menjadi tanggung jawab DosbrosShoes.'
            });
        }
        res.json(row);
    });
});

app.put('/api/tnc', security.requireAdminAuth, (req, res) => {
    const { max_hari, denda_per_hari, klausul } = req.body;
    db.get('SELECT id_tnc FROM tbl_tnc LIMIT 1', [], (err, row) => {
        if (row) {
            db.run(`UPDATE tbl_tnc SET max_hari=?, denda_per_hari=?, klausul=?, updated_at=datetime('now','localtime') WHERE id_tnc=?`,
                [max_hari, denda_per_hari, klausul, row.id_tnc], err2 => {
                    if (err2) return sendServerError(res, 'TNC PUT', err2);
                    res.json({ message: 'TnC berhasil diperbarui.' });
                });
        } else {
            db.run(`INSERT INTO tbl_tnc (max_hari, denda_per_hari, klausul) VALUES (?,?,?)`,
                [max_hari, denda_per_hari, klausul], err2 => {
                    if (err2) return sendServerError(res, 'TNC POST', err2);
                    res.json({ message: 'TnC berhasil dibuat.' });
                });
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── PREDICTIVE MAINTENANCE API ────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

// GET semua riwayat maintenance (untuk admin dashboard)
app.get('/api/maintenance', security.requireAdminAuth, (req, res) => {
    db.all(`SELECT * FROM tbl_shoe_maintenance ORDER BY created_at DESC`, [], (err, rows) => {
        if (err) return sendServerError(res, 'MAINTENANCE GET', err);
        res.json(rows);
    });
});

// GET daftar pelanggan yang DUE SOON atau OVERDUE dan belum diingatkan (untuk admin reminder panel)
app.get('/api/maintenance/due', security.requireAdminAuth, (req, res) => {
    db.all(`SELECT * FROM tbl_shoe_maintenance WHERE is_reminded = 0 ORDER BY id DESC`, [], (err, rows) => {
        if (err) return sendServerError(res, 'MAINTENANCE DUE', err);
        const today = new Date();
        const enriched = rows.map(r => {
            const nextDate  = parseDateID(r.next_reminder_date);
            const diffDays  = Math.ceil((nextDate - today) / (1000 * 60 * 60 * 24));
            return {
                ...r,
                days_remaining:  diffDays,
                status_reminder: diffDays <= 0 ? 'OVERDUE' : diffDays <= 7 ? 'DUE_SOON' : 'ON_TRACK',
            };
        })
        .filter(r => r.status_reminder !== 'ON_TRACK')
        .sort((a, b) => a.days_remaining - b.days_remaining);
        res.json(enriched);
    });
});

// GET riwayat maintenance berdasarkan nomor HP pelanggan (exact match setelah normalisasi)
app.get('/api/maintenance/customer/:phone', (req, res) => {
    const check = validateIndonesianPhone(req.params.phone);
    if (!check.valid) {
        return res.status(400).json({ error: 'Masukkan nomor WhatsApp lengkap (10–13 digit) untuk melihat riwayat perawatan.' });
    }
    const normalized = check.normalized;
    const alt62 = '62' + normalized.slice(1);
    db.all(
        `SELECT order_id, bahan_sepatu, treatment_done, tanggal_selesai, next_reminder_date, interval_hari
         FROM tbl_shoe_maintenance
         WHERE replace(replace(replace(customer_phone,'-',''),' ',''),'+','') IN (?, ?)
         ORDER BY created_at DESC`,
        [normalized, alt62],
        (err, rows) => {
            if (err) return sendServerError(res, 'MAINTENANCE CUSTOMER', err);
            res.json(rows);
        }
    );
});

// PUT tandai maintenance sudah diingatkan (is_reminded = 1, admin)
app.put('/api/maintenance/:id/remind', security.requireAdminAuth, (req, res) => {
    db.run(`UPDATE tbl_shoe_maintenance SET is_reminded = 1 WHERE id = ?`, [req.params.id], function(err) {
        if (err) return sendServerError(res, 'MAINTENANCE REMIND', err);
        if (this.changes === 0) return res.status(404).json({ error: 'Data maintenance tidak ditemukan.' });
        res.json({ message: 'Maintenance ditandai sudah diingatkan.' });
    });
});

// ── Global Error Handling Middleware ─────────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('[SERVER ERROR]', err.stack || err.message);
    if (err instanceof multer.MulterError) {
        return res.status(400).json({ error: `Upload error: ${err.message}` });
    }
    const status = err.status || 500;
    res.status(status).json({
        error: status < 500 ? err.message : 'Terjadi kesalahan internal pada server.'
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// ── START SERVER ──────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

if (require.main === module) {
    app.listen(PORT, () => {
        console.log('=========================================');
        console.log('   DOSBROS SHOES SERVER AKTIF!');
        console.log(`   Web   : http://localhost:${PORT}`);
        console.log(`   Admin : http://localhost:${PORT}/admin.html`);
        console.log('=========================================');
    }).on('error', err => {
        if (err.code === 'EADDRINUSE') {
            console.error(`[ERR] Port ${PORT} sudah digunakan. Tutup proses lain lalu coba lagi.`);
        } else {
            console.error('[ERR]', err.message);
        }
        process.exit(1);
    });
}

module.exports = app;
