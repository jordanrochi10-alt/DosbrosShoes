// tests/security-and-api.test.js
// Automated QA & Security Test Suite untuk DosbrosShoes (Node.js native test runner)

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http   = require('node:http');
const fs     = require('node:fs');
const os     = require('node:os');
const path   = require('node:path');
const crypto = require('node:crypto');

// Gunakan database sementara terisolasi agar database produksi tidak tersentuh
const tmpDbPath = path.join(os.tmpdir(), `dosbros_test_${Date.now()}.sqlite`);
process.env.DB_PATH = tmpDbPath;
process.env.MIDTRANS_SERVER_KEY = 'TEST-SERVER-KEY-123';

const app = require('../server');
const db  = require('../db');

let server;
let baseUrl;
let adminToken;

before(async () => {
    // Tunggu seed DB selesai
    await new Promise(resolve => setTimeout(resolve, 400));
    await new Promise(resolve => {
        server = http.createServer(app).listen(0, '127.0.0.1', () => {
            const addr = server.address();
            baseUrl = `http://127.0.0.1:${addr.port}`;
            resolve();
        });
    });
});

after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => db.close(() => resolve()));
    [tmpDbPath, `${tmpDbPath}-wal`, `${tmpDbPath}-shm`].forEach(f => {
        if (fs.existsSync(f)) {
            try { fs.unlinkSync(f); } catch (_) {}
        }
    });
});

describe('DosbrosShoes Security & QA Verification', () => {

    it('memblokir akses publik ke file backend dan database (CRITICAL #2)', async () => {
        const resServer = await fetch(`${baseUrl}/server.js`);
        assert.equal(resServer.status, 404);

        const resDb = await fetch(`${baseUrl}/database/dosbros.sqlite`);
        assert.equal(resDb.status, 404);
    });

    it('menolak akses ke seluruh endpoint admin tanpa token login (CRITICAL #1)', async () => {
        const endpoints = [
            ['GET',  '/api/orders'],
            ['GET',  '/api/stats'],
            ['GET',  '/api/maintenance/due'],
            ['POST', '/api/layanan'],
            ['POST', '/api/content'],
            ['GET',  '/api/recommendation/rules'],
        ];
        for (const [method, ep] of endpoints) {
            const res = await fetch(`${baseUrl}${ep}`, { method });
            assert.equal(res.status, 401, `${method} ${ep} harus mengembalikan 401`);
        }
    });

    it('memvalidasi panjang username/password dan mengautentikasi admin dengan password ter-hash (CRITICAL #3 & MEDIUM #12)', async () => {
        // Password terlalu panjang (> 32 karakter) ditolak
        const resLong = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'a'.repeat(50) })
        });
        assert.equal(resLong.status, 400);

        // Password salah ditolak
        const resWrong = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'salahpassword' })
        });
        assert.equal(resWrong.status, 401);

        // Login benar berhasil & set HttpOnly cookie
        const resOk = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'dosbros2024' })
        });
        assert.equal(resOk.status, 200);
        const setCookie = resOk.headers.get('set-cookie') || '';
        assert.ok(setCookie.includes('HttpOnly'), 'Cookie sesi wajib memiliki flag HttpOnly');

        const body = await resOk.json();
        assert.equal(body.success, true);
        assert.ok(body.token);
        adminToken = body.token;

        // Pastikan di DB password sudah ter-hash scrypt (bukan plaintext)
        const adminRow = await new Promise((resolve, reject) => {
            db.get(`SELECT password FROM tbl_admin WHERE username = 'admin'`, (err, row) => err ? reject(err) : resolve(row));
        });
        assert.ok(adminRow.password.startsWith('scrypt$'), 'Password admin di DB harus ter-hash scrypt');
    });

    it('toggle status layanan via PATCH tidak merusak kolom nama atau harga (HIGH #5)', async () => {
        const listRes = await fetch(`${baseUrl}/api/layanan?all=1`, {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(listRes.status, 200);
        const list = await listRes.json();
        assert.ok(list.length > 0);
        const target = list[0];

        const patchRes = await fetch(`${baseUrl}/api/layanan/${target.id_layanan}/status`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${adminToken}`
            },
            body: JSON.stringify({ aktif: 0 })
        });
        assert.equal(patchRes.status, 200);

        const afterRes = await fetch(`${baseUrl}/api/layanan?all=1`, {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        const afterList = await afterRes.json();
        const updated = afterList.find(l => l.id_layanan === target.id_layanan);
        assert.equal(updated.aktif, 0);
        assert.equal(updated.nama_layanan, target.nama_layanan);
        assert.equal(updated.harga, target.harga);
    });

    it('menolak notifikasi Midtrans dengan signature palsu dan menerima signature valid (HIGH #6)', async () => {
        const fakeRes = await fetch(`${baseUrl}/api/payment/notification`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                order_id: 'ORD-TEST-1',
                status_code: '200',
                gross_amount: '55000.00',
                transaction_status: 'settlement',
                signature_key: 'palsu123'
            })
        });
        assert.equal(fakeRes.status, 403);

        const validSig = crypto
            .createHash('sha512')
            .update('ORD-TEST-120055000.00TEST-SERVER-KEY-123')
            .digest('hex');

        const validRes = await fetch(`${baseUrl}/api/payment/notification`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                order_id: 'ORD-TEST-1',
                status_code: '200',
                gross_amount: '55000.00',
                transaction_status: 'settlement',
                signature_key: validSig
            })
        });
        assert.equal(validRes.status, 200);
    });

    it('mencegah kebocoran daftar pelanggan pada pencarian nomor HP pendek (HIGH #8)', async () => {
        const res = await fetch(`${baseUrl}/api/maintenance/customer/08`);
        assert.equal(res.status, 400);
    });

    it('mensanitasi input ulasan untuk mencegah Stored XSS (CRITICAL #4)', async () => {
        const res = await fetch(`${baseUrl}/api/reviews`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Budi <script>alert(1)</script>',
                text: 'Bagus sekali <img src=x onerror=alert(1)>',
                rating: 5
            })
        });
        assert.equal(res.status, 200);

        const listRes = await fetch(`${baseUrl}/api/reviews`);
        const reviews = await listRes.json();
        assert.ok(reviews.length > 0);
        assert.ok(!reviews[0].name.includes('<script>'));
        assert.ok(!reviews[0].text.includes('<img'));
    });

    it('menghancurkan sesi admin saat logout', async () => {
        const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(logoutRes.status, 200);

        const meRes = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(meRes.status, 401);
    });
});
