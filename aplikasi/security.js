// security.js — Modul Keamanan, Proteksi Overload & Anti-Spam DosbrosShoes
// Mencegah DoS / Brute-force & serangan input tanpa dependensi eksternal berat.

// Penyimpanan rate limit in-memory
const rateLimitMap = new Map();

/**
 * Middleware Rate Limiter sederhana & efisien
 * Membatasi jumlah request per IP dalam kurun waktu tertentu
 */
function createRateLimiter(options = {}) {
    const windowMs = options.windowMs || 60 * 1000; // default 1 menit
    const max = options.max || 100; // maksimal 100 request per menit
    const message = options.message || { error: 'Terlalu banyak permintaan. Silakan coba lagi beberapa saat.' };

    return (req, res, next) => {
        const ip = req.ip || req.connection.remoteAddress || 'unknown-ip';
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

// Bersihkan data lama tiap 5 menit agar RAM tidak membengkak
setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of rateLimitMap.entries()) {
        if (now - record.startTime > 5 * 60 * 1000) {
            rateLimitMap.delete(ip);
        }
    }
}, 5 * 60 * 1000);

/**
 * Middleware Security Headers (Proteksi XSS & Clickjacking)
 */
function securityHeaders(req, res, next) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
}

/**
 * Sanitasi string sederhana untuk membersihkan karakter berpotensi XSS
 */
function sanitizeString(str) {
    if (typeof str !== 'string') return str;
    return str
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .trim();
}

module.exports = {
    createRateLimiter,
    securityHeaders,
    sanitizeString
};
