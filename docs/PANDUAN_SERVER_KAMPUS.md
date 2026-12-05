# Panduan Pemasangan SIMA’HAD di Server Kampus UIN Kendari

Panduan ini untuk petugas TI yang memasang dan merawat SIMA’HAD di server kampus. Tujuan utamanya: **data mahasantri tidak pernah hilang**, baik saat aplikasi diperbarui, server dirawat (maintenance), maupun saat server rusak.

---

## 1. Prinsip utama

1. **Kode aplikasi dan data dipisah.** Kode boleh diganti kapan saja. Data disimpan di folder tersendiri yang **tidak boleh dihapus atau ditimpa**.
2. **Data selalu punya beberapa salinan di tempat berbeda** (lihat bagian 6). Bila satu hilang, data dipulihkan dari salinan lain.
3. **Setiap selesai pemasangan atau perawatan, periksa kartu "Penyimpanan Permanen"** di aplikasi (bagian 8).

> ⚠️ **Aturan paling penting:** folder data (`/var/lib/simahad/data`) **jangan pernah dihapus, dikosongkan, atau ditimpa** saat memperbarui aplikasi, memindahkan server, atau membersihkan disk.

---

## 2. Kebutuhan server

| Kebutuhan | Rekomendasi |
|---|---|
| Sistem operasi | Ubuntu Server 22.04 / 24.04 LTS (atau Linux lain) |
| Node.js | versi **22.18 atau lebih baru** (atau 24 LTS) |
| CPU / RAM | 2 vCPU, RAM 4 GB (cukup untuk ±350 mahasantri × 4 presensi/hari selama beberapa tahun) |
| Disk | 20 GB untuk aplikasi + data + cadangan lokal (pantau penggunaannya setiap semester) |
| Jaringan | Domain kampus dengan HTTPS (wajib untuk kamera pemindai QR di ponsel) |
| Lainnya | Git, Nginx (reverse proxy), disk/NAS cadangan terpisah bila ada |

Aplikasi hanya boleh berjalan **satu proses** (data dipegang di memori). Jangan menjalankan beberapa salinan/cluster sekaligus.

---

## 3. Susunan folder

```
/opt/simahad/app             ← kode aplikasi (boleh diganti saat pembaruan)
/opt/simahad/app/data        ← tautan (symlink) ke folder data di bawah
/var/lib/simahad/data        ← DATA (jangan dihapus/ditimpa)
    simahad-store.json           data utama
    simahad-store.backup.json    salinan cermin (diperbarui setiap penyimpanan)
    backups/simahad-YYYY-MM-DD.json   cadangan harian 14 hari terakhir
    nightly-backup-status.json   riwayat cadangan otomatis malam
/etc/simahad/simahad.env     ← pengaturan & kunci rahasia (hak akses 600)
/mnt/cadangan-simahad        ← (disarankan) disk/NAS cadangan terpisah
```

Dengan data berada di luar folder kode, memperbarui atau memasang ulang aplikasi tidak menyentuh data.

---

## 4. Pemasangan pertama

```bash
# 1) Pengguna sistem & folder
sudo useradd --system --home /opt/simahad --shell /usr/sbin/nologin simahad
sudo mkdir -p /opt/simahad /var/lib/simahad/data /etc/simahad
sudo chown -R simahad:simahad /opt/simahad /var/lib/simahad
sudo chmod 700 /var/lib/simahad/data

# 2) Kode aplikasi
# Repositori bersifat privat: gunakan akun/token GitHub yang diberi akses oleh Ma’had.
sudo -u simahad git clone https://github.com/Mahad-Jamiah/SIMAHAD.git /opt/simahad/app
cd /opt/simahad/app
sudo -u simahad npm install
sudo -u simahad npm run build
sudo -u simahad ln -s /var/lib/simahad/data /opt/simahad/app/data
```

**Pengaturan** — buat `/etc/simahad/simahad.env` (contoh lengkap di `.env.example`):

```ini
NODE_ENV=production
PORT=3000
APP_URL=https://simahad.uinkendari.ac.id

# Salinan data ke Cloud Firestore (lapisan cadangan di luar server; sangat disarankan).
# Isi dengan JSON kunci akun layanan dalam satu baris base64: base64 -w0 kunci.json
FIREBASE_SERVICE_ACCOUNT=

# Cadangan otomatis setiap malam ke disk/NAS terpisah (dan/atau Google Drive, bagian 7).
BACKUP_COPY_DIR=/mnt/cadangan-simahad
NIGHTLY_BACKUP_HOUR_WITA=1
BACKUP_KEEP=30
```

```bash
sudo chown root:simahad /etc/simahad/simahad.env
sudo chmod 640 /etc/simahad/simahad.env
```

**Layanan systemd** — `/etc/systemd/system/simahad.service`:

```ini
[Unit]
Description=SIMA'HAD Ma'had Al-Jami'ah UIN Kendari
After=network-online.target

[Service]
User=simahad
WorkingDirectory=/opt/simahad/app
EnvironmentFile=/etc/simahad/simahad.env
ExecStart=/usr/bin/node server.ts
Restart=always
RestartSec=5
# Beri waktu menyimpan data sebelum dimatikan.
KillSignal=SIGTERM
TimeoutStopSec=30

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now simahad
sudo journalctl -u simahad -n 30     # periksa catatan awal
```

**Nginx (HTTPS)** — potongan penting:

```nginx
server {
    server_name simahad.uinkendari.ac.id;
    client_max_body_size 70m;          # pemulihan berkas cadangan bisa besar
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
    # listen 443 ssl; sertifikat SSL kampus / Let's Encrypt
}
```

**Memindahkan data dari AI Studio ke server kampus:**
- Cara termudah: isi `FIREBASE_SERVICE_ACCOUNT` dengan akun layanan proyek Firebase yang sama dengan yang dipakai di AI Studio. Saat pertama menyala, server kampus otomatis membaca seluruh data dari cloud.
- Cara lain: di aplikasi lama, Super Admin menekan **Unduh Backup JSON Lengkap**. Di server kampus, Super Admin login lalu memilih **Pulihkan dari Backup**.
- Setelah server kampus aktif, **matikan deploy AI Studio** agar tidak ada dua server yang menulis data yang sama.

---

## 5. Memperbarui aplikasi (aman untuk data)

```bash
# 1) Cadangan sebelum memperbarui (wajib)
sudo cp -a /var/lib/simahad/data /var/lib/simahad/data-sebelum-update-$(date +%F)

# 2) Ambil kode terbaru & bangun ulang
cd /opt/simahad/app
sudo -u simahad git pull
sudo -u simahad npm install
sudo -u simahad npm run build

# 3) Jalankan ulang (data disimpan otomatis sebelum berhenti)
sudo systemctl restart simahad
sudo journalctl -u simahad -n 30
```

Jangan pernah memakai `git clean -fdx`, `rm -rf /opt/simahad/app` tanpa memeriksa tautan `data`, atau perintah lain yang menghapus folder data. Bila memasang ulang folder kode dari awal, buat kembali tautan: `ln -s /var/lib/simahad/data /opt/simahad/app/data`.

Data lama selalu tetap utuh saat fitur baru ditambahkan. Aplikasi hanya **menambahkan** bagian data baru yang belum ada; data yang sudah ada tidak ditimpa.

---

## 6. Lapisan cadangan

| Lapisan | Tempat | Otomatis? | Melindungi dari |
|---|---|---|---|
| 1. Data utama | `data/simahad-store.json` | Ya (±2 detik setelah perubahan) | Server dinyalakan ulang, aplikasi diperbarui |
| 2. Salinan cermin + cadangan harian 14 hari | `data/simahad-store.backup.json`, `data/backups/` | Ya | Berkas utama rusak; perlu kembali ke kondisi beberapa hari lalu |
| 3. Salinan cloud | Cloud Firestore (`FIREBASE_SERVICE_ACCOUNT`) | Ya (±8 detik setelah perubahan) | Server rusak total, disk hilang, pindah server |
| 4. Cadangan setiap malam | Disk/NAS (`BACKUP_COPY_DIR`) dan/atau Google Drive | Ya (pukul 01.00 WITA, 30 terakhir) | Semua di atas, termasuk kesalahan yang baru disadari beberapa hari kemudian |
| 5. Unduhan manual Super Admin | Laptop + Google Drive Ma’had | Manual (bulanan) | Bila seluruh sistem kampus bermasalah |
| 6. Snapshot mesin virtual | Sistem virtualisasi kampus | Diatur TI | Kerusakan sistem operasi |

Minimal aktifkan lapisan 1–4. Lapisan 1–2 berada di disk yang sama dengan server, sehingga **wajib ada lapisan di luar server** (3 dan/atau 4).

---

## 7. Cadangan otomatis ke Google Drive (opsional)

Isi `DRIVE_BACKUP_FOLDER_ID` dengan ID folder Drive, yaitu bagian terakhir alamat folder `https://drive.google.com/drive/folders/<ID>`. Lalu pilih **salah satu** cara masuk:

**A. Akun layanan + Shared Drive** (bila kampus memakai Google Workspace):
1. Buat Shared Drive (mis. "Cadangan SIMA’HAD"), lalu buat folder di dalamnya.
2. Tambahkan email akun layanan (`...@...iam.gserviceaccount.com`) sebagai anggota Shared Drive dengan peran **Content manager**.
3. Aktifkan **Google Drive API** di proyek Google Cloud akun layanan tersebut.
4. Isi `DRIVE_SERVICE_ACCOUNT` (base64 JSON kunci). Bila dikosongkan, server memakai `FIREBASE_SERVICE_ACCOUNT`.

> Akun layanan tidak punya kuota penyimpanan sendiri. Karena itu, folder **harus** berada di Shared Drive, bukan di "Drive Saya".

**B. Akun Google Ma’had biasa (OAuth refresh token):**
1. Di Google Cloud Console, aktifkan Google Drive API. Lalu buat OAuth Client ID jenis *Web application* dengan redirect `https://developers.google.com/oauthplayground`.
2. Di OAuth Playground (ikon roda gigi → *Use your own OAuth credentials*), pilih cakupan `https://www.googleapis.com/auth/drive`. Login dengan akun Google Ma’had, lalu tukarkan kode menjadi **refresh token**.
3. Isi `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, dan `GOOGLE_DRIVE_REFRESH_TOKEN`.
4. Ubah status aplikasi OAuth menjadi *In production* agar refresh token tidak kedaluwarsa setelah 7 hari.

Setelah `systemctl restart simahad`, buka kartu Penyimpanan Permanen lalu tekan **Cadangkan Sekarang** untuk mencoba.

---

## 8. Pemeriksaan setelah pemasangan / perawatan

Login sebagai Super Admin → **Pengaturan → Data & Sistem** → kartu **Penyimpanan Permanen**:

- [ ] Status **AKTIF (Cloud Firestore)**, bila lapisan 3 dipakai.
- [ ] "Tersimpan terakhir" berubah setelah ada perubahan data.
- [ ] Jumlah akun, mahasantri, dan presensi sama seperti sebelum perawatan.
- [ ] Bagian **Cadangan Otomatis Setiap Malam** berstatus AKTIF dan "Berhasil terakhir" terisi. Tekan **Cadangkan Sekarang** bila baru dipasang.
- [ ] Tidak ada tulisan merah (kesalahan) atau peringatan "lebih dari satu server aktif".

---

## 9. Cara memulihkan data

**a. Server dinyalakan ulang / aplikasi diperbarui.** Tidak perlu tindakan: data dibaca otomatis dari folder data (dan dari cloud bila lebih baru).

**b. Berkas data utama rusak.** Server otomatis memakai salinan cermin, lalu cadangan harian terbaru. Periksa catatan `journalctl -u simahad`.

**c. Kembali ke kondisi hari tertentu** (mis. ada data terhapus karena kesalahan):
- Lewat aplikasi (disarankan): Super Admin → **Pulihkan dari Backup**, lalu pilih berkas `SIMAHAD_Nightly_<tanggal>....json.gz` dari disk/NAS atau Google Drive.
- Lewat server:
  ```bash
  sudo systemctl stop simahad
  sudo cp -a /var/lib/simahad/data /var/lib/simahad/data-sebelum-pulih-$(date +%F)
  sudo -u simahad cp /var/lib/simahad/data/backups/simahad-2026-12-01.json /var/lib/simahad/data/simahad-store.json
  sudo systemctl start simahad
  ```
  Bila salinan cloud (Firestore) aktif dan lebih baru, server memakai salinan cloud. Dalam keadaan ini, pulihkan lewat aplikasi (cara pertama).

**d. Server rusak total / pindah ke server baru.** Pasang ulang sesuai bagian 4 dengan `FIREBASE_SERVICE_ACCOUNT` yang sama: data dibaca otomatis dari cloud. Tanpa cloud: salin folder data dari cadangan disk/NAS/snapshot ke `/var/lib/simahad/data`, atau pulihkan berkas `.json.gz` lewat aplikasi.

---

## 10. Jadwal rutin yang disarankan

| Kapan | Siapa | Kegiatan |
|---|---|---|
| Setiap bulan | Super Admin | Unduh Backup JSON Lengkap; simpan di 2 tempat (laptop + Google Drive Ma’had) |
| Setiap bulan | TI | Periksa sisa disk server dan disk/NAS cadangan |
| Sebelum perawatan besar | TI + Super Admin | Unduh Backup JSON Lengkap; salin folder data (bagian 5 langkah 1) |
| Setiap semester | TI | **Uji pemulihan**: pulihkan cadangan terbaru di server uji dan pastikan data lengkap |
| Setiap tahun | TI | Perbarui Node.js/sistem operasi; periksa masa berlaku kunci akun layanan & sertifikat HTTPS |

---

## 11. Catatan kapasitas (±350 mahasantri × 4 presensi/hari)

- Presensi bertambah ±1.400 catatan per hari (±100 MB per semester sebelum dikompresi). Aplikasi hanya memuat rincian **60 hari terakhir** ke browser (`ATTENDANCE_STATE_DAYS`); rekap seluruh periode tetap dihitung. Riwayat lama diunduh lewat **Monitoring & Pelaporan → Riwayat Presensi per Rentang Tanggal**.
- Salinan cloud disimpan per hari, sehingga data hari-hari lama tidak ditulis ulang. Pemakaian kuota Firestore harian tetap kecil walau data terus bertambah.
- Notifikasi lebih dari 90 hari dihapus otomatis. Data pembinaan **tidak pernah** dihapus otomatis.
- Untuk pemakaian penuh, sebaiknya proyek Firebase memakai paket berbayar *Blaze* (biaya untuk ukuran data ini umumnya sangat kecil) agar tidak terkena batas kuota gratis harian.
