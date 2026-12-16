# ── Stage 1: Dependency Builder ───────────────────────────────────────────────
FROM node:20-bookworm-slim AS builder

WORKDIR /app

# Install build tools minimal jika sqlite3 perlu fallback kompilasi native
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ── Stage 2: Production Runtime (Non-Root & Minimal) ──────────────────────────
FROM node:20-bookworm-slim AS runner

ENV NODE_ENV=production
ENV PORT=3000

WORKDIR /app

# Salin node_modules bersih dari tahap builder
COPY --from=builder /app/node_modules ./node_modules

# Salin kode aplikasi (hanya file yang dibutuhkan runtime)
COPY package.json server.js db.js security.js backup.js ./
COPY public ./public

# Siapkan folder persisten untuk database SQLite & unggahan gambar, lalu ubah kepemilikan ke user non-root 'node'
RUN mkdir -p /app/database/backups /app/uploads \
    && chown -R node:node /app

# Jalankan container dengan user non-root (standar keamanan produksi)
USER node

EXPOSE 3000

# Healthcheck otomatis agar Docker bisa mendeteksi jika server hang
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/api/layanan').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
