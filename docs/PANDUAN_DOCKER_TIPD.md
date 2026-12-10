# Panduan Deployment & Operasional Docker SIMA’HAD
## UPT. Ma’had Al-Jami’ah — TIPD Universitas Islam Negeri Kendari

Dokumen ini merupakan panduan teknis resmi untuk tim **TIPD UIN Kendari** dalam membangun, menjalankan, mengamankan, mencadangkan, memperbarui, memulihkan, dan menguji penerimaan aplikasi **SIMA’HAD (Sistem Informasi Ma’had Al-Jami’ah UIN Kendari)** menggunakan **Docker** dan **Docker Compose** pada infrastruktur server kampus.

---

## Ringkasan Arsitektur Produksi

- **Frontend**: React 19 + Vite + Tailwind CSS, dikompilasi saat build menjadi aset statis di dalam `/app/dist` (tidak menggunakan Vite development server di produksi).
- **Backend**: Express.js (`server.ts`) berjalan langsung pada **Node.js 24 LTS** (dukungan eksekusi TypeScript native) melayani API `/api/*` sekaligus aset statis produksi.
- **Mode Penyimpanan Resmi Server Kampus**: State aktif di memori (RAM) yang ditulis secara atomik (*write-temp-then-rename*, izin `0600`) ke **JSON Flat-File** (`simahad-store.json`) beserta salinan cermin (`simahad-store.backup.json`) dan snapshot harian 14 hari (`backups/simahad-YYYY-MM-DD.json`) pada persistent volume di luar container.
- **Aturan Arsitektur Wajib**: **Hanya 1 (satu) instance/container backend SIMA’HAD yang boleh aktif secara bersamaan.** Dilarang menjalankan *clustering*, *load balancing multi-replica*, atau dua server (mis. server TIPD + Google AI Studio) yang menulis ke data yang sama.
- **Kemandirian dari Google AI Studio**: Aplikasi berjalan 100% mandiri di server Linux TIPD tanpa `FIREBASE_SERVICE_ACCOUNT` dan tanpa ketergantungan pada runtime Google AI Studio. Cloud Firestore dan Google Drive bersifat lapisan tambahan opsional.

> **PERINGATAN KERAS — LARANGAN PENGHAPUSAN VOLUME DATA PRODUKSI:**
> **JANGAN PERNAH** menjalankan perintah berikut pada server produksi SIMA’HAD:
> - `docker compose down -v` / `docker compose --env-file .env.docker down -v`
> - `docker volume rm simahad_uin_kendari_data`
> - `docker system prune --volumes`
>
> Opsi `-v` / `--volumes` akan **menghapus seluruh database operasional, akun pengguna, hash kata sandi, presensi, nilai evaluasi, surat resmi, dan media lembaga** secara permanen! Selalu gunakan `docker compose --env-file .env.docker down` (TANPA `-v`) atau `docker compose --env-file .env.docker stop`.

---

## 1. Persyaratan Infrastruktur

| Komponen | Spesifikasi Minimum | Rekomendasi Produksi TIPD |
|---|---|---|
| Sistem Operasi Host | Linux 64-bit (Ubuntu 22.04/24.04 LTS, Debian 12, Rocky/RHEL 9) | Ubuntu Server 24.04 LTS |
| Docker Engine | Docker Engine `>= 24.0` | Docker Engine `27.x` atau terbaru |
| Docker Compose | Docker Compose Plugin `v2.20+` (`docker compose`) | Versi terbaru (`v2.29+`) |
| CPU | 2 vCPU | 2–4 vCPU |
| RAM | 2 GB | 4 GB (container dibatasi default `1536M`) |
| Disk Aplikasi & Data | 20 GB SSD | 40 GB SSD + **disk fisik terpisah / mount NAS kampus** untuk backup |
| Reverse Proxy & TLS | Nginx + sertifikat SSL/TLS valid (HTTPS) | Nginx TIPD dengan TLS 1.2/1.3 & HTTP/2 |
| Jaringan & Waktu | Sinkronisasi NTP (`Asia/Makassar` / WITA) | NTP aktif agar validasi QR presensi & Nightly Backup akurat |

> **Catatan Penting HTTPS untuk Pemindai QR Code:** Browser modern (Chrome, Safari, Firefox) **mewajibkan HTTPS** agar API kamera (`navigator.mediaDevices.getUserMedia`) pada fitur Presensi QR Code dapat diakses dari ponsel mahasantri. Akses via HTTP biasa akan memblokir kamera.

---

## 2. Struktur File Docker

```text
simahad/
├── Dockerfile                 # Multi-stage build (frontend-builder -> prod-deps -> runtime Node 24 LTS)
├── compose.yaml               # Orkestrasi 1 instance produksi, volume/NAS persisten, hardening & healthcheck
├── .dockerignore              # Mengecualikan data/, backup, .env*, private key, test, dan artefak dev
├── .env.docker.example        # Template konfigurasi environment produksi (tanpa kredensial asli)
├── .env.docker                # File konfigurasi aktif di server TIPD (chmod 600, TIDAK masuk Git/Image)
├── docs/
│   ├── PANDUAN_DOCKER_TIPD.md # Panduan Docker ini
│   └── PANDUAN_SERVER_KAMPUS.md
├── server.ts                  # Entrypoint backend Express + static serving produksi + graceful shutdown
├── server/                    # Modul store, storageProfile, gracefulShutdown, nightlyBackup, cloudSnapshot, dll.
├── src/                       # Source code frontend & modul domain bersama (src/lib, src/types)
└── package.json
```

**Struktur Persistent Volume di Dalam Container (Container Root Filesystem = `read_only: true`):**
```text
/var/lib/simahad/data/                    # Mounted dari SIMAHAD_DATA_SOURCE (writable, UID 1000:1000)
├── simahad-store.json                    # Database operasional utama (mode 0600)
├── simahad-store.backup.json             # Salinan cermin otomatis setiap penyimpanan
├── nightly-backup-status.json            # Riwayat eksekusi Nightly Backup
└── backups/
    └── simahad-YYYY-MM-DD.json           # Snapshot harian otomatis (disimpan 14 hari terakhir)

/var/lib/simahad/backups/                 # Mounted dari SIMAHAD_BACKUP_SOURCE (disk terpisah / NAS kampus)
└── SIMAHAD_Nightly_YYYY-MM-DD_0100WITA.json.gz  # Cadangan malam terkompresi gzip (30 terakhir)

/tmp                                      # tmpfs sementara (64m, noexec, nosuid)
```

---

## 3. Cara Build Docker Image

Pastikan berada di direktori root source code SIMA’HAD.

> **Catatan Lockfile Deterministik:** Repositori bawaan menyertakan `package.json` dan `bun.lock` (tanpa `package-lock.json`). `Dockerfile` otomatis menggunakan `npm ci` bila `package-lock.json` tersedia, atau fallback ke `npm install`. Jika TIPD menginginkan build npm yang sepenuhnya deterministik (*reproducible*), jalankan `npm install --package-lock-only` terlebih dahulu pada mesin build sebelum `docker build`.

```bash
# 1. Build image dengan tag versi eksplisit (mis. v1.0.0) sekaligus tag latest
docker build --pull -t simahad-uin-kendari:v1.0.0 -t simahad-uin-kendari:latest .

# 2. Verifikasi image berhasil terbentuk dan periksa ukurannya
docker images simahad-uin-kendari

# 3. Verifikasi keamanan & kebersihan image (non-root UID 1000, tanpa data/ atau .env)
docker run --rm --entrypoint sh simahad-uin-kendari:v1.0.0 -c \
  "id && ls -la /app && ls -la /var/lib/simahad/data"
```

Hasil pemeriksaan yang benar:
- `id` menampilkan `uid=1000(node) gid=1000(node)` (non-root).
- Di `/app` tidak ada file `.env`, `.env.docker`, private key, maupun folder `data/` berisi database atau data demo.
- Di `/var/lib/simahad/data` kondisi awal kosong (data selalu berasal dari persistent volume saat runtime).

---

## 4. Cara Menjalankan Docker Compose

> **WAJIB MENGGUNAKAN `--env-file .env.docker`:** Docker Compose secara default hanya membaca interpolasi `${VAR}` (untuk `SIMAHAD_IMAGE_TAG`, `SIMAHAD_HOST_PORT`, `SIMAHAD_BIND_IP`, `SIMAHAD_DATA_SOURCE`, `SIMAHAD_BACKUP_SOURCE`) dari file bernama `.env`. Karena konfigurasi produksi kita berada di `.env.docker`, **selalu sertakan flag `--env-file .env.docker`** pada setiap perintah `docker compose`.

```bash
# 1. Siapkan file environment produksi dari template (cukup sekali saat pemasangan awal)
cp .env.docker.example .env.docker
chmod 600 .env.docker

# 2. Edit .env.docker (lihat Bagian 5 untuk pengisian kunci rahasia, port, dan volume/NAS)
nano .env.docker

# 3. Validasi hasil interpolasi compose.yaml sebelum menyalakan container
docker compose --env-file .env.docker config

# 4. Jalankan container di background (mode detached)
#    Jika memakai image dari `docker load` (tanpa build ulang), tambahkan `--no-build`.
docker compose --env-file .env.docker up -d

# 5. Pastikan status container `Up (healthy)`
docker compose --env-file .env.docker ps

# 6. Verifikasi endpoint health check secara lokal pada host
curl -fsS http://127.0.0.1:${SIMAHAD_HOST_PORT:-3000}/api/health
```

Contoh respons sehat dari `/api/health`:
```json
{"ok":true,"status":"UP","storageMode":"LOCAL_ONLY","bootHydrated":true}
```
*(Saat server sedang dalam proses shutdown aman, `/api/health` menjawab HTTP `503` dengan `"status":"SHUTTING_DOWN"`.)*

---

## 5. Cara Konfigurasi Environment Variable

Salin `.env.docker.example` menjadi `.env.docker` dan atur izin akses berkas menjadi `600` (`chmod 600 .env.docker`). Jangan pernah memasukkan `.env.docker` ke Git atau Docker Image.

### Variabel Wajib Produksi

| Variabel | Contoh Nilai Produksi | Keterangan |
|---|---|---|
| `NODE_ENV` | `production` | Mengaktifkan penyajian static `dist/`, menonaktifkan Vite dev server dan data demonstrasi. |
| `TZ` | `Asia/Makassar` | Zona waktu WITA untuk jadwal kegiatan, presensi QR, dan Nightly Backup. |
| `SIMAHAD_IMAGE_TAG` | `v1.0.0` | Tag image yang dipakai oleh `compose.yaml`. |
| `SIMAHAD_BIND_IP` | `127.0.0.1` | Ikat hanya ke loopback agar trafik wajib melewati Nginx Reverse Proxy TIPD. |
| `SIMAHAD_HOST_PORT` | `3000` | Port di host server TIPD. Ubah (mis. `3080`) jika port `3000` dipakai layanan lain. |
| `PORT` | `3000` | Port internal Express di dalam container. |
| `APP_URL` | `https://simahad.uinkendari.ac.id` | Domain resmi HTTPS kampus. |
| `SIMAHAD_STORAGE_MODE` | `CAMPUS_PERSISTENT` | Deklarasi resmi infrastruktur bahwa penyimpanan server kampus memakai volume/disk persisten. |
| `SIMAHAD_PERSISTENCE_VERIFIED_AT` | *(kosong sampai diuji)* | Isi timestamp ISO-8601 (mis. `2026-12-10T10:30:00+08:00`) **hanya setelah** TIPD lulus uji persistensi pasca-recreate container. |
| `SIMAHAD_DATA_SOURCE` | `/var/lib/simahad/data` *(atau `simahad_data`)* | Sumber volume/bind mount database utama di host. |
| `SIMAHAD_BACKUP_SOURCE` | `/mnt/nas-simahad-backups` *(atau `simahad_backups`)* | Sumber volume/bind mount cadangan malam (sangat dianjurkan **disk terpisah / NAS**). |
| `SIMAHAD_BACKUP_TARGET_TYPE` | `SEPARATE_DISK_OR_NAS` *(atau `LOCAL_VOLUME`)* | Menandai jenis media cadangan malam pada panel Super Admin. |
| `SIMAHAD_DATA_DIR` | `/var/lib/simahad/data` | Lokasi penyimpanan database JSON persisten di dalam container. |
| `BACKUP_COPY_DIR` | `/var/lib/simahad/backups` | Lokasi tujuan Nightly Backup otomatis di dalam container. |
| `SIMAHAD_DEMO_DATA` | `0` | Menjamin akun & data demo tidak pernah diaktifkan otomatis di produksi. |
| `SIMAHAD_SHUTDOWN_TIMEOUT_MS` | `25000` | Batas waktu internal graceful shutdown (harus `< stop_grace_period` 30s). |
| `QR_TOKEN_SECRET` | *(hasil `openssl rand -hex 32`)* | Kunci HMAC-SHA256 penandatangan token QR Presensi dinamis (64 karakter hex). |
| `SESSION_TOKEN_SECRET` | *(hasil `openssl rand -hex 32`)* | Kunci HMAC-SHA256 penandatangan token sesi login (64 karakter hex). |

Perintah cepat membuat kunci kriptografi kuat:
```bash
openssl rand -hex 32   # salin untuk QR_TOKEN_SECRET
openssl rand -hex 32   # salin untuk SESSION_TOKEN_SECRET
```

### Variabel Opsional

| Variabel | Default | Keterangan |
|---|---|---|
| `SUPER_ADMIN_BOOTSTRAP_PASSCODE` | *(kosong)* | Kata sandi awal Super Admin Utama (min. 8 karakter). Bila dikosongkan pada instalasi baru, formulir *First-Run Bootstrap* muncul sekali di halaman Login. |
| `NIGHTLY_BACKUP_HOUR_WITA` | `1` | Jam pelaksanaan Nightly Backup (WITA, `0–23`). Default `1` = pukul 01.00 WITA. |
| `BACKUP_KEEP` | `30` | Jumlah file arsip Nightly Backup terbaru yang dipertahankan per tujuan (minimal `3`). |
| `ATTENDANCE_STATE_DAYS` | `60` | Jumlah hari presensi terbaru yang dimuat langsung ke browser (arsip lama tetap utuh). |
| `CLOUD_SNAPSHOT_DISABLED` | `1` | Set `1` untuk mode mandiri penuh pada server kampus tanpa Cloud Firestore. Set `0` bila menggunakan `FIREBASE_SERVICE_ACCOUNT`. |
| `FIREBASE_SERVICE_ACCOUNT` | *(kosong)* | Opsional. JSON kunci Service Account Firebase (teks atau `base64 -w0`) bila ingin replikasi otomatis tambahan ke Cloud Firestore. |
| `DRIVE_BACKUP_FOLDER_ID` | *(kosong)* | Opsional. ID folder Google Drive untuk menyalin Nightly Backup ke luar kampus (lengkapi dengan OAuth atau Service Account Shared Drive). |

### Pengelolaan Secret Lebih Ketat

Apabila TIPD menyimpan rahasia di `/etc/simahad/simahad.env` (`chown root:root`, `chmod 600`), jalankan Compose dengan menunjuk langsung file tersebut:
```bash
docker compose --env-file /etc/simahad/simahad.env up -d
```
*(Atau sesuaikan jalur `env_file:` di `compose.yaml` ke `/etc/simahad/simahad.env`.)*

---

## 6. Cara Konfigurasi Persistent Volume & Disk/NAS Terpisah

SIMA’HAD mendukung dua skenario mount yang keduanya dapat diatur langsung dari `.env.docker` tanpa mengedit `compose.yaml`:

### Opsi A — Host Bind Mount + Disk/NAS Terpisah Kampus (DIREKOMENDASIKAN UNTUK PRODUKSI TIPD)

> **Mengapa Backup Harus di Disk/NAS Terpisah?** Menggunakan volume Docker kedua (`simahad_backups`) pada disk fisik yang sama dengan `simahad_data` hanya melindungi dari salah hapus atau korupsi file, **tidak melindungi apabila disk fisik server rusak**. Untuk produksi kampus, arahkan `SIMAHAD_BACKUP_SOURCE` ke partisi disk terpisah atau mount NFS/SMB NAS TIPD.

```bash
# 1. Buat direktori data di disk server dan pastikan NAS/disk cadangan sudah ter-mount
sudo mkdir -p /var/lib/simahad/data /mnt/nas-simahad-backups

# 2. Verifikasi bahwa /mnt/nas-simahad-backups berada pada mount/disk terpisah
df -h /var/lib/simahad/data /mnt/nas-simahad-backups

# 3. Atur kepemilikan ke UID:GID 1000:1000 (sesuai user non-root `node` di dalam container)
sudo chown -R 1000:1000 /var/lib/simahad/data /mnt/nas-simahad-backups
sudo chmod 700 /var/lib/simahad/data
sudo chmod 750 /mnt/nas-simahad-backups
```

Lalu atur di `.env.docker`:
```dotenv
SIMAHAD_DATA_SOURCE=/var/lib/simahad/data
SIMAHAD_BACKUP_SOURCE=/mnt/nas-simahad-backups
SIMAHAD_BACKUP_TARGET_TYPE=SEPARATE_DISK_OR_NAS
```

### Opsi B — Docker Named Volumes (Default Bawaan untuk Staging/Uji Awal)

Jika `SIMAHAD_DATA_SOURCE=simahad_data` dan `SIMAHAD_BACKUP_SOURCE=simahad_backups`, Docker otomatis mengelola volume `simahad_uin_kendari_data` dan `simahad_uin_kendari_backups` dengan kepemilikan UID `1000:1000`.

### Prosedur Wajib Verifikasi Persistensi Pasca-Recreate Container

Dashboard Super Admin **tidak** otomatis menandai penyimpanan sebagai *Terverifikasi* hanya karena direktori bisa ditulis. Lakukan pengujian nyata berikut:
1. Nyalakan container (`docker compose --env-file .env.docker up -d`), login sebagai Super Admin, dan buat satu data uji (mis. pengumuman uji).
2. Hentikan dan hapus container **TANPA `-v`**:
   ```bash
   docker compose --env-file .env.docker down
   ```
3. Bangun/nyalakan kembali container baru:
   ```bash
   docker compose --env-file .env.docker up -d
   ```
4. Login kembali dan pastikan akun, kata sandi, dan data uji tetap utuh.
5. Setelah lulus, catat waktu verifikasi di `.env.docker` lalu terapkan ulang:
   ```dotenv
   SIMAHAD_PERSISTENCE_VERIFIED_AT=2026-12-10T10:30:00+08:00
   ```
   ```bash
   docker compose --env-file .env.docker up -d
   ```

---

## 7. Cara Konfigurasi Domain dan Reverse Proxy (Nginx TIPD)

Express di dalam SIMA’HAD sudah mengaktifkan `app.set('trust proxy', 1)` sehingga kompatibel langsung dengan reverse proxy Nginx (rate limiting dan protokol diteruskan secara akurat).

Contoh konfigurasi `/etc/nginx/sites-available/simahad.uinkendari.ac.id.conf`:

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name simahad.uinkendari.ac.id;

    # Paksa seluruh akses ke HTTPS (wajib untuk keamanan sesi & izin kamera pemindai QR)
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name simahad.uinkendari.ac.id;

    # Ganti dengan path sertifikat SSL resmi UIN Kendari / Certbot Let's Encrypt
    ssl_certificate     /etc/ssl/uinkendari/simahad.uinkendari.ac.id.fullchain.pem;
    ssl_certificate_key /etc/ssl/uinkendari/simahad.uinkendari.ac.id.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers on;

    # Ukuran unggahan maksimal (mendukung Restore Backup JSON hingga 64 MB + lampiran izin/foto)
    client_max_body_size 70m;

    # Header keamanan produksi (izinkan kamera hanya untuk origin sendiri agar pemindai QR berfungsi)
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(self), microphone=(), geolocation=()" always;

    location / {
        # Sesuaikan port 3000 dengan nilai SIMAHAD_HOST_PORT pada .env.docker
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_connect_timeout 30s;
        proxy_send_timeout    120s;
        proxy_read_timeout    120s;
    }
}
```

Aktifkan konfigurasi Nginx:
```bash
sudo ln -sf /etc/nginx/sites-available/simahad.uinkendari.ac.id.conf \
            /etc/nginx/sites-enabled/simahad.uinkendari.ac.id.conf
sudo nginx -t && sudo systemctl reload nginx
```

> **Catatan Login Google (Opsional):** Apabila Ma’had tetap ingin menggunakan tombol **"Masuk dengan Google"** (Firebase Authentication) pada domain resmi `simahad.uinkendari.ac.id`, pemilik proyek Firebase perlu menambahkan `simahad.uinkendari.ac.id` ke daftar *Authorized Domains* pada Firebase Console → Authentication → Settings. Login manual menggunakan NIM/NIP/NIK/Email + kata sandi **tidak memerlukan** pengaturan ini dan langsung berfungsi.

---

## 8. Cara Mengaktifkan Backup Otomatis

SIMA’HAD memiliki 3 lapis pencadangan otomatis:

1. **Mirror & Snapshot Harian Lokal (Otomatis di `SIMAHAD_DATA_DIR`)**:
   - `simahad-store.backup.json` diperbarui setiap kali ada penyimpanan.
   - `backups/simahad-YYYY-MM-DD.json` dibuat otomatis 1× per hari (menyimpan 14 hari terakhir).
2. **Nightly Backup Server Pukul 01.00 WITA (`BACKUP_COPY_DIR`)**:
   - Aktif secara bawaan pada `compose.yaml` (`BACKUP_COPY_DIR=/var/lib/simahad/backups`, `NIGHTLY_BACKUP_HOUR_WITA=1`, `BACKUP_KEEP=30`).
   - Menghasilkan berkas `SIMAHAD_Nightly_YYYY-MM-DD_0100WITA.json.gz` berisi seluruh dataset **beserta hash kata sandi (`scrypt`)**.
   - **Wajib untuk produksi:** Arahkan `SIMAHAD_BACKUP_SOURCE` ke disk fisik terpisah atau mount NAS kampus dan atur `SIMAHAD_BACKUP_TARGET_TYPE=SEPARATE_DISK_OR_NAS`.
   - Super Admin dapat menguji langsung melalui menu **Pengaturan Sistem → Data & Sistem → Cadangkan Sekarang**.
3. **Cadangan Off-site Opsional (Google Drive / Cloud Firestore / Cron Host)**:
   - Untuk salinan ke Google Drive otomatis malam hari: isi `DRIVE_BACKUP_FOLDER_ID` beserta kredensial OAuth atau Service Account Shared Drive di `.env.docker`.
   - Untuk salinan tambahan level host (mis. `rsync` ke server backup TIPD terpisah): jadwalkan cron di host yang menyalin `/mnt/nas-simahad-backups` setiap pukul 02.00 WITA.

---

## 9. Cara Memulihkan Database dari Backup JSON

### Cara 1 — Melalui Antarmuka Super Admin (Direkomendasikan)

1. Login sebagai **Super Admin**.
2. Buka menu **Pengaturan Sistem → Tab Data & Sistem**.
3. Klik **Pulihkan dari Backup (.json / .json.gz)**.
4. Pilih berkas hasil unduhan manual (`SIMAHAD_Backup_*.json`) atau arsip Nightly Backup (`SIMAHAD_Nightly_*.json.gz`).
5. Tunggu konfirmasi sukses. Seluruh akun, hash kata sandi, data mahasantri, presensi, media, dan kunci proteksi langsung dipulihkan dan disimpan ke volume persisten.

### Cara 2 — Pemulihan Langsung di Level Server Docker (Jika Aplikasi Tidak Bisa Diakses)

```bash
# 1. Hentikan container dengan aman
docker compose --env-file .env.docker stop simahad

# 2. Cadangkan isi data saat ini sebelum ditimpa (contoh memakai named volume;
#    jika memakai bind mount /var/lib/simahad/data, cukup salin folder host langsung)
mkdir -p /tmp/simahad-rescue
docker run --rm \
  -v simahad_uin_kendari_data:/data \
  -v /tmp/simahad-rescue:/out \
  alpine sh -c "cp -a /data /out/data-before-restore-$(date +%Y%m%d-%H%M)"

# 3. Salin file snapshot harian (.json) menjadi simahad-store.json dengan hak akses benar
docker run --rm -v simahad_uin_kendari_data:/data alpine sh -c \
  "cp /data/backups/simahad-2026-12-01.json /data/simahad-store.json && chown 1000:1000 /data/simahad-store.json && chmod 600 /data/simahad-store.json"

# 4. Jalankan kembali container & periksa log
docker compose --env-file .env.docker start simahad
docker compose --env-file .env.docker logs -n 40 simahad
```

> **Perhatian:** Jika `CLOUD_SNAPSHOT_DISABLED=0` (Cloud Firestore aktif) dan data cloud lebih baru daripada file lokal yang dipulihkan, gunakan **Cara 1** (melalui UI Super Admin) agar salinan cloud ikut diperbarui.

---

## 10. Cara Memperbarui Aplikasi Tanpa Kehilangan Data

```bash
# 1. Cadangan pra-pembaruan (WAJIB): buat arsip dari volume/direktori data
mkdir -p /var/backups/simahad-upgrades
# Jika memakai bind mount (/var/lib/simahad/data):
sudo tar czf /var/backups/simahad-upgrades/simahad-data-pre-upgrade-$(date +%Y%m%d-%H%M).tar.gz -C /var/lib/simahad/data .
# ATAU jika memakai named volume (simahad_uin_kendari_data):
# docker run --rm -v simahad_uin_kendari_data:/data:ro -v /var/backups/simahad-upgrades:/out \
#   alpine tar czf /out/simahad-data-pre-upgrade-$(date +%Y%m%d-%H%M).tar.gz -C /data .

# 2. Ambil source code versi baru ATAU muat image .tar baru dari tim pengembang
git pull origin main
# — ATAU jika menerima arsip .tar offline:
# gunzip -c simahad-uin-kendari-v1.1.0.tar.gz | docker load

# 3. (Jika build dari source) Build image baru dengan tag versi baru (mis. v1.1.0)
docker build --pull -t simahad-uin-kendari:v1.1.0 -t simahad-uin-kendari:latest .

# 4. Perbarui nilai SIMAHAD_IMAGE_TAG=v1.1.0 pada .env.docker
sed -i 's/^SIMAHAD_IMAGE_TAG=.*/SIMAHAD_IMAGE_TAG=v1.1.0/' .env.docker

# 5. Recreate container (volume data TIDAK dihapus; server menjalankan graceful shutdown)
docker compose --env-file .env.docker up -d --no-build

# 6. Verifikasi kesehatan & keutuhan data
docker compose --env-file .env.docker ps
docker compose --env-file .env.docker logs -n 40 simahad
curl -fsS http://127.0.0.1:${SIMAHAD_HOST_PORT:-3000}/api/health
```

---

## 11. Cara Melihat Log Aplikasi

```bash
# Log real-time (ikuti terus)
docker compose --env-file .env.docker logs -f --tail=100 simahad

# Log sejak 1 jam terakhir dengan timestamp
docker compose --env-file .env.docker logs --since 1h -t simahad

# Saring log penyimpanan, graceful shutdown, & Nightly Backup
docker compose --env-file .env.docker logs simahad | grep -E "SIMA’HAD|Shutdown|Backup|Cadangan|server aktif"
```

---

## 12. Cara Restart dan Shutdown Aplikasi Secara Aman

Backend SIMA’HAD dilengkapi mekanisme **Graceful Shutdown** (`server/gracefulShutdown.ts`) pada sinyal `SIGTERM` dan `SIGINT`:
1. Mencegah eksekusi shutdown ganda bila sinyal diterima berulang.
2. Menghentikan scheduler latar belakang (pemangkasan notifikasi, retry cloud, jadwal Nightly Backup).
3. Menutup port server terhadap koneksi baru, memutus koneksi keep-alive idle, dan menunggu permintaan HTTP aktif selesai dengan aman.
4. Menunggu pekerjaan Nightly Backup yang sedang berjalan hingga selesai dalam batas waktu aman.
5. Menyimpan seluruh perubahan data terakhir ke `simahad-store.json` **setelah** permintaan aktif selesai.
6. Melakukan flush Cloud Snapshot jika diaktifkan.
7. Selesai dalam batas `SIMAHAD_SHUTDOWN_TIMEOUT_MS` (default `25000` ms, lebih kecil dari `stop_grace_period: 30s` Docker) atau mencatat kegagalan eksplisit pada stderr.

```bash
# Restart aman (SIGTERM -> drain HTTP -> flush data -> nyala kembali)
docker compose --env-file .env.docker restart simahad

# Shutdown aman (container berhenti, volume data tetap utuh)
docker compose --env-file .env.docker stop simahad

# Menghapus container tanpa menyentuh volume data (WAJIB TANPA flag -v!)
docker compose --env-file .env.docker down
```

> **LARANGAN KERAS:**
> - **JANGAN** gunakan `docker compose --env-file .env.docker down -v` (menghapus volume database!).
> - **JANGAN** gunakan `docker kill -9` (SIGKILL) kecuali darurat ekstrem karena memutus proses sebelum penyimpanan final sempat ditulis.

---

## 13. Cara Mengekspor Docker Image Menjadi File `.tar` (Distribusi Offline ke TIPD)

Apabila server TIPD tidak mengakses Git/registry eksternal:

```bash
# 1. Di mesin build: ekspor image menjadi file .tar.gz beserta checksum SHA-256
docker save simahad-uin-kendari:v1.0.0 | gzip > simahad-uin-kendari-v1.0.0.tar.gz
sha256sum simahad-uin-kendari-v1.0.0.tar.gz > simahad-uin-kendari-v1.0.0.tar.gz.sha256

# (Atau format .tar polos sesuai kebutuhan TIPD:)
docker save -o simahad-uin-kendari-v1.0.0.tar simahad-uin-kendari:v1.0.0
sha256sum simahad-uin-kendari-v1.0.0.tar > simahad-uin-kendari-v1.0.0.tar.sha256

# 2. Berkas yang diserahkan ke TIPD:
#    - simahad-uin-kendari-v1.0.0.tar (atau .tar.gz) + file .sha256
#    - compose.yaml
#    - .env.docker.example
#    - docs/PANDUAN_DOCKER_TIPD.md

# 3. Di server TIPD: verifikasi checksum, muat image, dan jalankan TANPA rebuild
sha256sum -c simahad-uin-kendari-v1.0.0.tar.gz.sha256
gunzip -c simahad-uin-kendari-v1.0.0.tar.gz | docker load
# Pastikan SIMAHAD_IMAGE_TAG=v1.0.0 pada .env.docker, lalu:
docker compose --env-file .env.docker up -d --no-build
```

---

## 14. Prosedur Rollback Apabila Pembaruan Gagal

Jika setelah pembaruan ke `v1.1.0` terjadi kegagalan startup, healthcheck `unhealthy`, atau anomali operasional:

```bash
# 1. Hentikan container versi baru
docker compose --env-file .env.docker stop simahad

# 2. Kembalikan tag image di .env.docker ke versi stabil sebelumnya (mis. v1.0.0)
sed -i 's/^SIMAHAD_IMAGE_TAG=.*/SIMAHAD_IMAGE_TAG=v1.0.0/' .env.docker

# 3. (Hanya jika database ikut terdampak) Pulihkan data dari arsip pra-pembaruan Bagian 10:
# Bind mount (/var/lib/simahad/data):
#   sudo rm -rf /var/lib/simahad/data/*
#   sudo tar xzf /var/backups/simahad-upgrades/simahad-data-pre-upgrade-YYYYMMDD-HHMM.tar.gz -C /var/lib/simahad/data
#   sudo chown -R 1000:1000 /var/lib/simahad/data
# Named volume (simahad_uin_kendari_data):
#   docker run --rm -v simahad_uin_kendari_data:/data -v /var/backups/simahad-upgrades:/in:ro alpine sh -c \
#     "rm -rf /data/* && tar xzf /in/simahad-data-pre-upgrade-YYYYMMDD-HHMM.tar.gz -C /data && chown -R 1000:1000 /data"

# 4. Jalankan ulang container versi sebelumnya tanpa rebuild
docker compose --env-file .env.docker up -d --no-build

# 5. Verifikasi kesehatan, log, & login
docker compose --env-file .env.docker ps
docker compose --env-file .env.docker logs -n 40 simahad
curl -fsS http://127.0.0.1:${SIMAHAD_HOST_PORT:-3000}/api/health
```

---

## 15. Checklist Penerimaan Aplikasi (UAT Infrastruktur TIPD Sebelum Produksi)

Centang seluruh butir berikut pada server staging/Docker TIPD sebelum membuka akses publik:

- [ ] **Build / Load Image**: `docker build` (atau `docker load`) selesai tanpa error; inspeksi image memastikan UID `1000` (`node`), tanpa folder `data/`, tanpa `.env`, dan tanpa private key.
- [ ] **Interpolasi Konfigurasi**: `docker compose --env-file .env.docker config` menampilkan `image`, `ports`, `volumes`, dan `environment` sesuai `.env.docker`.
- [ ] **Single-Instance**: Hanya 1 container `simahad-app` aktif (`replicas: 1`), tidak ada instance lain yang mengakses data sama.
- [ ] **Health Check & Mode Produksi**: `docker compose --env-file .env.docker ps` berstatus `healthy`; `/api/health` menjawab `200 OK`; akun & tombol simulasi demo tidak muncul di halaman Login.
- [ ] **Nginx + HTTPS + Kamera QR**: Domain resmi terbuka via HTTPS tanpa peringatan sertifikat; `client_max_body_size 70m` aktif; kamera pemindai QR Code berfungsi di ponsel Android/iOS.
- [ ] **Persistensi Restart & Recreate**: Buat data uji → `docker compose --env-file .env.docker restart` → data utuh → `docker compose --env-file .env.docker down` (TANPA `-v`) → `up -d --no-build` → data tetap utuh → catat `SIMAHAD_PERSISTENCE_VERIFIED_AT`.
- [ ] **Graceful Shutdown**: Log saat `docker compose --env-file .env.docker stop` menampilkan proses penghentian aman selesai dengan `exit code 0` di bawah 30 detik.
- [ ] **Backup & Restore**: Uji tombol *Unduh Backup JSON Lengkap*, tombol *Cadangkan Sekarang* (verifikasi file `.json.gz` tertulis di disk/NAS terpisah `SIMAHAD_BACKUP_SOURCE`), dan uji *Pulihkan dari Backup* pada lingkungan staging.
- [ ] **Keamanan Secret**: `.env.docker` berizin `600`, `QR_TOKEN_SECRET` & `SESSION_TOKEN_SECRET` unik 64-hex, tidak ter-commit di Git.

---

## Catatan Layanan Firebase & Kemandirian Server Kampus

SIMA’HAD dirancang agar **seluruh operasional inti berjalan mandiri di server TIPD tanpa `FIREBASE_SERVICE_ACCOUNT`**:
- **Berfungsi 100% Mandiri (Tanpa Firebase)**: Login manual (NIM/NIP/NIK/Email + sandi `scrypt`), Pendaftaran Akun & Verifikasi, Lupa Sandi, seluruh modul Asrama & Mutasi Kamar, Jadwal Kegiatan, Presensi QR Dinamis, Pembinaan Keagamaan (Tahfidz, Halaqah, Bahasa), Perizinan & Persuratan A4 ber-QR Verifikasi, Jurnal Pengasuhan, Kedisiplinan & Prestasi, Ujian Akhir & Wisuda beserta Kartu Hasil Evaluasi Akhir bertanda tangan Mudir, Database & Alumni, Monitoring & Laporan, Audit Log, Backup/Restore JSON, dan Nightly Backup ke disk/NAS kampus (`BACKUP_COPY_DIR`).
- **Memerlukan Layanan Firebase / Google Eksternal (Opsional)**:
  1. **Tombol "Masuk dengan Google"** (`LoginPage`) → memerlukan Firebase Authentication dan domain resmi kampus terdaftar di *Authorized Domains* proyek Firebase.
  2. **Pencadangan Otomatis #1: Firebase Cloud Firestore** (`FIREBASE_SERVICE_ACCOUNT` untuk server snapshot & sesi Google untuk sinkronisasi per-rekaman) → memerlukan koneksi internet ke Google Cloud Firestore.
  3. **Pencadangan Otomatis #2: Google Drive** (sesi browser Super Admin & Nightly Backup `DRIVE_BACKUP_FOLDER_ID`) → memerlukan akses internet keluar ke Google OAuth/Drive API dan kredensial Google Drive.

---

## 16. Kebijakan Kriptografi Produksi & Prosedur Rotasi Kunci Aman

### 16.1 Kewajiban Membuat Kunci Produksi Unik di Server TIPD

TIPD **wajib** menghasilkan kunci baru yang **berbeda satu sama lain** dan **khusus untuk lingkungan produksi** pada berkas `.env.docker` (jangan pernah memakai ulang kunci dari lingkungan pengembangan, contoh templat, atau folder `data/` lokal):

```bash
# Hasilkan dua kunci 256-bit (64 karakter hex) yang berbeda:
echo "QR_TOKEN_SECRET=$(openssl rand -hex 32)"
echo "SESSION_TOKEN_SECRET=$(openssl rand -hex 32)"
```

Pastikan:
- Nilai `QR_TOKEN_SECRET` **berbeda** dari `SESSION_TOKEN_SECRET`.
- Berkas `.env.docker` hanya dapat dibaca pemilik (`chmod 600 .env.docker`) dan tidak pernah masuk ke Git maupun Docker Image.

### 16.2 Prosedur Rotasi Kunci Aman Apabila Arsip Sebelumnya Pernah Memuat Kunci Aktif

Apabila sebuah arsip source code sebelumnya diduga pernah menyertakan `data/simahad-store*.json` (yang menyimpan `serverSecrets.qrToken` & `serverSecrets.sessionToken`), lakukan rotasi aman berikut **tanpa menghapus data operasional**:

1. **Cadangkan terlebih dahulu** melalui tombol *Unduh Backup JSON Lengkap* atau salinan volume host sebelum rotasi.
2. **Buat pasangan kunci baru** di server produksi:
   ```bash
   openssl rand -hex 32   # untuk QR_TOKEN_SECRET baru
   openssl rand -hex 32   # untuk SESSION_TOKEN_SECRET baru
   ```
3. **Perbarui `.env.docker`** dengan kedua nilai baru tersebut, lalu pastikan hak akses tetap `chmod 600 .env.docker`.
4. **Recreate container** agar variabel lingkungan baru dimuat (TANPA `-v` agar database tetap utuh):
   ```bash
   docker compose --env-file .env.docker up -d --force-recreate --no-build
   ```
5. **Dampak yang diharapkan & verifikasi pasca-rotasi:**
   - **Database tetap 100% utuh** (seluruh akun, mahasantri, presensi, surat, dan audit log tidak terpengaruh).
   - **Seluruh sesi login lama otomatis dibatalkan** (pengguna cukup login ulang untuk menerima token baru yang ditandatangani dengan `SESSION_TOKEN_SECRET` baru).
   - **Seluruh kode QR dinamis lama otomatis tidak berlaku** (sesi presensi aktif langsung menghasilkan kode QR baru berbasis `QR_TOKEN_SECRET` baru).
   - Verifikasi health check: `curl -fsS http://127.0.0.1:${SIMAHAD_HOST_PORT:-3000}/api/health`.
6. **Jika layanan eksternal (opsional) ikut terpapar:**
   - Putar ulang *Service Account Key* pada Google Cloud IAM apabila `FIREBASE_SERVICE_ACCOUNT` / `DRIVE_SERVICE_ACCOUNT` pernah bocor, lalu cabut kunci lama.
   - Cabut *OAuth Refresh Token* lama dan buat ulang apabila `GOOGLE_DRIVE_CLIENT_SECRET` / `GOOGLE_DRIVE_REFRESH_TOKEN` pernah terpapar.

---

## 17. Pembuatan Paket Distribusi Bersih (`SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.zip`)

Proyek ini menyediakan skrip rilis lintas-platform tanpa dependensi eksternal (`scripts/build-clean-release.mjs`) yang memakai **daftar putih eksplisit (allowlist)**, membangun paket dari direktori staging terpisah, menjalankan *secret scanning* otomatis, serta membuat berkas manifest dan checksum SHA-256.

### Menjalankan di Linux / macOS:
```bash
node scripts/build-clean-release.mjs
# Hasil tersimpan di folder release/:
# - release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.zip
# - release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.manifest.txt
# - release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.sha256
```

### Menjalankan di Windows (PowerShell / Command Prompt):
Pastikan Node.js 20+ atau 24 LTS telah terpasang, buka folder proyek hasil ekstrak di PowerShell, lalu jalankan:
```powershell
node .\scripts\build-clean-release.mjs
Get-FileHash .\release\SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.zip -Algorithm SHA256
```

### Memverifikasi Isi Paket Sebelum Diserahkan ke TIPD:
```bash
# Linux / macOS
unzip -t release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.zip
unzip -l release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.zip
sha256sum -c release/SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.sha256
```
```powershell
# Windows PowerShell
Expand-Archive -Path .\release\SIMAHAD_DOCKER_TIPD_v1.0.0_CLEAN.zip -DestinationPath .\verifikasi_tipd -Force
Get-ChildItem -Path .\verifikasi_tipd -Force -Recurse | Select-Object FullName
```
Pastikan tidak ada folder `data/`, `.aistudio/`, `.playwright-cli/`, `.git/`, `node_modules/`, `dist/`, berkas `.env` produksi, maupun tangkapan layar pribadi di dalam arsip final.

