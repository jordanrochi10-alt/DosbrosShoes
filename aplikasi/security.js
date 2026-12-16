// security.js — Modul Keamanan, Autentikasi, Hashing, & Proteksi Overload DosbrosShoes
// Menggunakan modul bawaan Node.js (crypto) tanpa dependensi eksternal berat.

const crypto = require('crypto');

// ── 1. PASSWORD HASHING (scrypt + random salt) ────────────────────────────────
const SCRYPT_KEYLEN = 64;

function hashPassword(plainPassword) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(plainPassword), salt, SCRYPT_KEYLEN).toString('hex');
    return `scrypt$${salt}$${derived}`;
}

function isHashedPassword(stored) {
    return typeof stored === 'string' && stored.startsWith('scrypt$');
}

function verifyPassword(plainPassword, storedPassword) {
    if (typeof plainPassword !== 'string' || typeof storedPassword !== 'string') return false;
    if (isHashedPassword(storedPassword)) {
        const parts = storedPassword.split('$');
        if (parts.length !== 3) return false;
        const [, salt, originalHex] = parts;
        const derivedBuf = crypto.scryptSync(plainPassword, salt, SCRYPT_KEYLEN);
        const originalBuf = Buffer.from(originalHex, 'hex');
        if (derivedBuf.length !== originalBuf.length) return false;
        return crypto.timingSafeEqual(derivedBuf, originalBuf);
    }
    // Fallback sementara untuk migrasi password lama
    const a = Buffer.from(plainPassword);
    const b = Buffer.from(storedPassword);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

// ── 2. ADMIN SESSION STORE (Token Acak 256-bit + HttpOnly Cookie) ─────────────
const SESSION_COOKIE_NAME = 'dosbros_admin_token';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
const activeSessions = new Map();

function createAdminSession(admin) {
    const token = crypto.randomBytes(32).toString('hex');
    const session = {
        id_admin: admin.id_admin,
        username: admin.username,
        nama_admin: admin.nama_admin,
        createdAt: Date.now(),
        expiresAt: Date.now() + SESSION_TTL_MS
    };
    activeSessions.set(token, session);
    return { token, session };
}

function parseCookies(cookieHeader) {
    const cookies = {};
    if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
    cookieHeader.split(';').forEach(pair => {
        const idx = pair.indexOf('=');
        if (idx === -1) return;
        const key = pair.slice(0, idx).trim();
        const val = pair.slice(idx + 1).trim();
        if (key) cookies[key] = decodeURIComponent(val);
    });
    return cookies;
}

function extractTokenFromRequest(req) {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
        return authHeader.slice(7).trim();
    }
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
        return cookies[SESSION_COOKIE_NAME];
    }
    return null;
}

function getValidSession(token) {
    if (!token) return null;
    const session = activeSessions.get(token);
    if (!session) return null;
    if (Date.now() > session.expiresAt) {
        activeSessions.delete(token);
        return null;
    }
    return session;
}

function destroyAdminSession(token) {
    if (token) activeSessions.delete(token);
}

function setSessionCookie(res, token) {
    const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
    const isProd = process.env.NODE_ENV === 'production';
    const parts = [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        `Max-Age=${maxAgeSec}`
    ];
    if (isProd) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function requireAdminAuth(req, res, next) {
    const token = extractTokenFromRequest(req);
    const session = getValidSession(token);
    if (!session) {
        return res.status(401).json({ error: 'Akses ditolak. Silakan login sebagai admin terlebih dahulu.' });
    }
    req.admin = session;
    req.adminToken = token;
    next();
}

// Bersihkan sesi kedaluwarsa tiap 15 menit
const sessionCleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [token, session] of activeSessions.entries()) {
        if (now > session.expiresAt) activeSessions.delete(token);
    }
}, 15 * 60 * 1000);
if (sessionCleanupTimer.unref) sessionCleanupTimer.unref();

// ── 3. RATE LIMITER (Anti-Overload & Anti Brute-Force) ────────────────────────
function createRateLimiter(options = {}) {
    const windowMs = options.windowMs || 60 * 1000;
    const max = options.max || 100;
    const message = options.message || { error: 'Terlalu banyak permintaan. Silakan coba lagi beberapa saat.' };
    const rateLimitMap = new Map();

    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [ip, record] of rateLimitMap.entries()) {
            if (now - record.startTime > windowMs * 2) {
                rateLimitMap.delete(ip);
            }
        }
    }, Math.max(windowMs * 2, 60 * 1000));
    if (cleanupTimer.unref) cleanupTimer.unref();

    return (req, res, next) => {
        const ip = req.ip || (req.connection && req.connection.remoteAddress) || 'unknown-ip';
        const now = Date.now();

        let clientRecord = rateLimitMap.get(ip);
        if (!clientRecord || now - clientRecord.startTime > windowMs) {
            clientRecord = { count: 1, startTime: now };
            rateLimitMap.set(ip, clientRecord);
            return next();
        }

        clientRecord.count++;
        if (clientRecord.count > max) {
            return res.status(429).json(message);
        }

        next();
    };
}

// ── 4. SECURITY HEADERS & SANITASI INPUT ──────────────────────────────────────
function securityHeaders(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
}

function sanitizeString(str, maxLength = 500) {
    if (typeof str !== 'string') return '';
    return str
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .trim()
        .slice(0, maxLength);
}

// ── 5. MIDTRANS SIGNATURE VERIFICATION (SHA-512) ──────────────────────────────
function verifyMidtransSignature({ order_id, status_code, gross_amount, signature_key }, serverKey) {
    if (!order_id || !status_code || !gross_amount || !signature_key || !serverKey) {
        return false;
    }
    const raw = `${order_id}${status_code}${gross_amount}${serverKey}`;
    const expected = crypto.createHash('sha512').update(raw).digest('hex');
    const a = Buffer.from(String(signature_key).toLowerCase());
    const b = Buffer.from(expected.toLowerCase());
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

module.exports = {
    hashPassword,
    isHashedPassword,
    verifyPassword,
    createAdminSession,
    extractTokenFromRequest,
    getValidSession,
    destroyAdminSession,
    setSessionCookie,
    clearSessionCookie,
    requireAdminAuth,
    createRateLimiter,
    securityHeaders,
    sanitizeString,
    verifyMidtransSignature,
    SESSION_COOKIE_NAME
};
