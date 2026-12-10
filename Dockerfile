# syntax=docker/dockerfile:1

# ==============================================================================
# Dockerfile — SIMA'HAD (Sistem Informasi Ma'had Al-Jami'ah UIN Kendari)
# Arsitektur : Multi-stage production build (React SPA + Express API)
# Runtime    : Node.js 24 LTS (native TypeScript execution via `node server.ts`)
# Keamanan   : Non-root user (`node`), tanpa devDependencies, native healthcheck
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Build Frontend Production Bundle (Vite + React + Tailwind)
# ------------------------------------------------------------------------------
FROM node:24-bookworm-slim AS frontend-builder

WORKDIR /app

# Instal dependensi build secara terpisah untuk memaksimalkan layer cache.
# Mendukung `npm ci` deterministik apabila TIPD menyertakan `package-lock.json`.
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      npm ci --no-audit --no-fund; \
    else \
      npm install --no-audit --no-fund; \
    fi

# Salin aset dan konfigurasi frontend yang dibutuhkan untuk proses build produksi
COPY index.html vite.config.ts tsconfig.json firebase-applet-config.json ./
COPY public ./public
COPY src ./src

ENV NODE_ENV=production
RUN npm run build


# ------------------------------------------------------------------------------
# Stage 2: Instalasi Dependensi Runtime Produksi Saja (Tanpa devDependencies)
# ------------------------------------------------------------------------------
FROM node:24-bookworm-slim AS prod-deps

WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      npm ci --omit=dev --no-audit --no-fund; \
    else \
      npm install --omit=dev --no-audit --no-fund; \
    fi \
    && npm cache clean --force


# ------------------------------------------------------------------------------
# Stage 3: Production Runtime Image (Hardened, Non-Root, Single-Instance)
# ------------------------------------------------------------------------------
FROM node:24-bookworm-slim AS runtime

LABEL org.opencontainers.image.title="SIMA'HAD UIN Kendari" \
      org.opencontainers.image.description="Sistem Informasi Ma'had Al-Jami'ah UIN Kendari — Production Container" \
      org.opencontainers.image.vendor="UPT. Ma'had Al-Jami'ah & TIPD UIN Kendari"

# Pasang ca-certificates (verifikasi HTTPS keluar) dan tzdata (WITA / Asia/Makassar)
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tzdata \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Konfigurasi default mode produksi (dapat ditimpa lewat env_file / environment)
ENV NODE_ENV=production \
    PORT=3000 \
    TZ=Asia/Makassar \
    SIMAHAD_DATA_DIR=/var/lib/simahad/data \
    SIMAHAD_DEMO_DATA=0 \
    SIMAHAD_SHUTDOWN_TIMEOUT_MS=25000

# Siapkan direktori mount data permanen & backup untuk user non-root `node` (UID 1000)
RUN mkdir -p /var/lib/simahad/data /var/lib/simahad/backups \
    && chown -R node:node /app /var/lib/simahad \
    && chmod 700 /var/lib/simahad/data \
    && chmod 750 /var/lib/simahad/backups

# Salin dependensi produksi dan hasil build frontend statis (dist/)
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=frontend-builder --chown=node:node /app/dist ./dist

# Salin hanya source code backend runtime & modul domain yang diimpor oleh server.ts
# Catatan: folder data/, backup, rahasia, dan *.test.ts dikecualikan melalui .dockerignore
COPY --chown=node:node package.json server.ts firebase-applet-config.json ./
COPY --chown=node:node server ./server
COPY --chown=node:node src/lib ./src/lib
COPY --chown=node:node src/types ./src/types

# Jalankan seluruh proses sebagai user non-root bawaan Node (UID 1000, GID 1000)
USER node

EXPOSE 3000

# Pastikan sinyal penghentian memicu graceful shutdown handler pada server.ts
STOPSIGNAL SIGTERM

# Health check native Node.js ke endpoint /api/health (tanpa perlu curl/wget tambahan)
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1))"]

# Jalankan server Express produksi secara langsung (bukan Vite dev server)
CMD ["node", "server.ts"]
