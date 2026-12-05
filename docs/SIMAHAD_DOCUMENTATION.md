# Dokumentasi Teknis & Panduan SIMA’HAD V1.0
**Sistem Informasi Ma’had Al-Jami’ah — Universitas Islam Negeri Kendari**

## 1. Arsitektur Sistem
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, React Router DOM, Recharts, Lucide Icons, `qrcode`, `html5-qrcode`, `xlsx`, `jspdf` + `jspdf-autotable`.
- **Backend**: Node.js + Express (`server.ts`) dengan REST API modular, validasi sisi server, otorisasi berbasis peran (RBAC) dan cakupan wilayah (*scope-based authorization*), rate limiting, dan penandatanganan HMAC-SHA256 untuk Dynamic QR Code.
- **Database & Autentikasi**: Firebase Authentication (Google Auth & dukungan Email/Password) + Cloud Firestore (`firebase-blueprint.json`, `firestore.rules`) + Development Server Store yang dapat di-seed dan di-reset secara aman.
- **Zona Waktu & Format**: `Asia/Makassar` (WITA), tanggal `DD MMMM YYYY`, waktu 24 jam.

## 2. Conceptual Entity Relationship Diagram (ERD)
```text
InstitutionSettings (1)
CoachingYears (1) ───< CoachingPeriods (N)
Faculties (1) ───────< StudyPrograms (N) ───< Students (N)
Dormitories (1) ─────< Floors (N) ──────────< Rooms (N) ───< RoomAssignments (N) >─── Students (1)
                                              └── RoomTransfers (History)
Users (1) ───────────< UserAssignments (Scope: Dormitory / Floor / Group)
Activities (1) ──────< AttendanceSessions (N) ──< AttendanceTokens (HMAC 20m TTL)
                       └── Attendances (Unique: sessionId + studentId)
                       └── AttendanceCorrections (Audit Trail)
Students (1) ────────< PermissionRequests (N) ──< ApprovalHistories (N)
Students (1) ────────< ViolationRecords (N) ────< DisciplinaryActions (N)
Students (1) ────────< Achievements (N)
Students (1) ────────< EvaluationRecords (N) ──> LHPM (Laporan Hasil Pembinaan Mahasantri A4/PDF)
CoachingGroups (1) ──< CoachingJournals (N) (Jurnal Umum vs Catatan Pengasuhan Individual Rahasia)
Letters (N) ─────────> LetterTemplates (1)
Announcements (N) ───> Notifications (N)
AuditLogs (Append-Only Global Ledger)
```

## 3. Data Dictionary & Indeks Komposit Firestore
Indeks komposit yang direkomendasikan untuk produksi:
1. `students`: `(dormitoryId ASC, floorId ASC, coachingStatus ASC)`
2. `attendances`: `(sessionId ASC, status ASC)` dan `(studentId ASC, createdAt DESC)`
3. `permissionRequests`: `(floorId ASC, status ASC, createdAt DESC)` dan `(studentId ASC, createdAt DESC)`
4. `evaluationRecords`: `(periodId ASC, status ASC)` dan `(userId ASC, status ASC)`
5. `announcements`: `(isPublic ASC, createdAt DESC)`
6. `auditLogs`: `(entity ASC, createdAt DESC)`

## 4. Dokumentasi REST API Utama
Semua endpoint terproteksi mewajibkan header `Authorization: Bearer <token>`.
- `GET /api/public/overview` — Identitas lembaga & pengumuman publik (tanpa PII/statistik sensitif).
- `GET /api/auth/bootstrap-status` & `POST /api/auth/bootstrap` — Inisialisasi aman Super Admin pertama (satu kali pakai, hash `scrypt`).
- `POST /api/auth/login` — Login dengan Email atau NIM + Password (rate-limited, audit-logged).
- `GET /api/state` — Mengambil data terfilter sesuai Role dan cakupan wilayah pengguna.
- `POST /api/students`, `PUT /api/students/:id`, `POST /api/students/import` — Manajemen dan impor massal Mahasantri dengan validasi duplikasi NIM.
- `POST /api/dormitories/transfer` — Mutasi kamar dengan validasi kapasitas & kesesuaian kategori Putra/Putri serta pencatatan riwayat.
- `POST /api/qr/sessions`, `POST /api/qr/rotate`, `POST /api/qr/validate`, `POST /api/qr/close`, `POST /api/qr/correction` — Siklus penuh presensi QR dinamis 20 menit.
- `POST /api/permissions`, `POST /api/permissions/:id/action` — Perizinan (terintegrasi dengan presensi). Izin > 24 jam/menginap/pulang wajib memilih Pengasuh/Musyrif(ah) sejenis kelamin (`reviewerId`); pengasuh tujuan dapat `DISETUJUI`, `DITOLAK` (alasan wajib), atau `REKOMENDASI` ke Mudir/Sekretaris; salah satu Pimpinan memutuskan. Persetujuan menerbitkan Surat Izin bernomor Ma’had dengan `signatureMode` `QR` atau `TTD`. Izin ≤ 24 jam diputuskan Pengasuh/Musyrif(ah) asrama tanpa surat. Mudabbir/Mudabbirah hanya menerima pemberitahuan dan mengonfirmasi kepulangan (`SELESAI`).
- `GET /api/permissions/:id/whatsapp` — Tombol "Kirim via WhatsApp" (tautan wa.me, dikirim dari WA pribadi pengguna). Respons `POST /api/permissions` dan `/action` juga memuat `whatsapp` berisi penerima dan nomor WA ternormalisasi (62…), hanya untuk pelaku langkah terakhir. Penerima: pengajuan → pengasuh tujuan; keputusan pengasuh → mahasantri; rekomendasi → Mudir & Sekretaris; keputusan pimpinan → mahasantri & pengasuh perekomendasi. Pengurus lain cukup pemberitahuan aplikasi. Nomor diambil dari kolom telepon profil.
- `PUT /api/permit-numbering` — Format nomor Surat Izin (`{NOMOR}` wajib, `{BULAN_ROMAWI}`, `{BULAN}`, `{TAHUN}`), nomor urut berikutnya, jumlah digit, dan reset tahunan (Super Admin, Admin, Pimpinan).
- `PUT /api/profile/signature` — Unggah/hapus gambar tanda tangan PNG/JPG (Pimpinan & Pengasuh/Musyrif(ah)); gambar hanya dikirim ke pemiliknya.
- `GET /api/public/verify-letter/:code` — Verifikasi publik keaslian surat dari QR Code (data minimal, NIM disamarkan); halaman `/verifikasi/:code`.
- `POST /api/discipline/violations`, `POST /api/discipline/achievements` — Kedisiplinan edukatif & penghargaan.
- `POST /api/journals` — Jurnal umum kegiatan & catatan pengasuhan individual.
- `POST /api/evaluations/save`, `POST /api/evaluations/:id/transition` — Alur `DRAFT → TERVERIFIKASI → FINAL → DIPUBLIKASIKAN → ARSIP`.
- `POST /api/tahfidz`, `DELETE /api/tahfidz/:id` — Setoran hafalan (ziyadah/murajaah) dengan validasi surah & ayat (114 surah, 6.236 ayat), nilai akhir 60% kelancaran + 40% tajwid, dan progres per juz.
- `POST /api/halaqah/groups`, `PUT /api/halaqah/groups/:id`, `POST /api/halaqah/groups/:id/meetings` — Kelompok halaqah tahsin & kajian kitab serta pencatatan pertemuan (materi, kehadiran, nilai per anggota).
- `POST /api/language/records`, `DELETE /api/language/records/:id`, `POST /api/language/levels` — Setoran mufradat/vocabulary, pelanggaran zona berbahasa, dan level Bahasa Arab/Inggris.
- `PUT /api/mutabaah`, `POST /api/mutabaah/:id/review` — Mutaba’ah yaumiyah (diisi mandiri oleh mahasantri untuk hari ini s.d. 2 hari sebelumnya) dan paraf pembina.
- `PUT /api/religious/settings` — Target hafalan per periode, tilawah harian, dan mufradat mingguan (Super Admin & Admin).
- `POST /api/letters`, `POST /api/letters/:id/status` — Surat resmi pembinaan (SP-1/2/3, permohonan evaluasi & tindak lanjut penerima KIP Kuliah, pemanggilan orang tua/wali, keterangan, dan lainnya) dengan tujuan surat (`recipient`). Nomor surat dari Kampus diisi manual dan wajib sebelum `DITERBITKAN`; penerbit (Pimpinan/Pengasuh) memilih tanda tangan `QR` atau `TTD`. Surat Peringatan tampil di akun mahasantri ybs. dan diberitahukan ke semua pengurus.
- `POST /api/announcements` — Publikasi pengumuman bertarget & notifikasi internal.
- `PUT /api/institution` — Pembaruan identitas lembaga & unggah logo resmi UIN Kendari.
- `POST /api/admin/seed-demo` & `POST /api/admin/reset-demo` — Seed dan reset data demonstrasi sintetis (2 Gedung, 6 Lantai, 24 Kamar, 120 Mahasantri, 6 Mudabbir/ah, 4 Pengasuh, 2 Pimpinan, 1 Admin, 1 Super Admin).

## 5. Panduan Instalasi & Deployment
1. Konfigurasi variabel lingkungan sesuai `.env.example`.
2. Pastikan `firebase-applet-config.json` terhubung ke proyek Firebase dan deploy `firestore.rules`.
3. Untuk mengaktifkan login Email/Password pada Firebase Authentication secara langsung di produksi, aktifkan provider **Email/Password** di Firebase Console → Authentication → Sign-in method.
4. Jalankan `npm run build` dan `npm start` (Node.js 22.18 atau lebih baru).
5. Untuk server kampus (folder data terpisah, layanan systemd, cadangan otomatis, dan cara pemulihan) ikuti `docs/PANDUAN_SERVER_KAMPUS.md`.


## Penyimpanan Permanen (Cloud Firestore)

Server menyimpan seluruh data (dataset, hash kata sandi, gambar) ke koleksi Firestore `simahadServerStore` dengan hemat kuota (format `part-v4`, `server/cloudSnapshot.ts`). Data dipecah per rekaman (`server/snapshotEntries.ts`) lalu dikelompokkan ke **partisi**: presensi, sesi presensi, notifikasi, audit log, mutaba’ah, pertemuan halaqah, setoran tahfidz, dan catatan bahasa per **hari**; data bertanggal lainnya per bulan; sisanya per koleksi. Setiap penyimpanan hanya menulis catatan perubahan kecil (`d_*`, biasanya ±1 KB per tindakan) dan memperbarui dokumen `pointer`. Sesekali catatan perubahan dipadatkan dengan menulis ulang **hanya partisi yang berubah** (`p_*`, daftar partisi di `m_*`), sehingga data hari-hari lama tidak pernah ditulis ulang walau data terus bertambah (uji: 30 hari × 1.400 presensi, satu hari baru hanya menulis ±3% dari ukuran seluruh data). Gambar disimpan sekali sebagai blob (`x_*`). Format lama (v2 dan v3) dibaca dan dimigrasikan otomatis. Saat menyala, server membaca salinan cloud dan berkas lokal `data/simahad-store.json`, lalu memakai yang paling baru. Berkas lokal ditulis paling lambat ±2 detik setelah perubahan (perubahan berdekatan digabung), salinan cloud ±8 detik; keduanya disimpan segera saat server menerima SIGTERM.

Kuota: database Firestore buatan AI Studio berbagi kuota harian (sekitar 40.000 unit tulis dan 50.000 unit baca, reset tengah malam waktu Pasifik). Bila kuota habis (HTTP 429), penyimpanan otomatis menunggu sampai reset (tombol "Simpan ke Cloud Sekarang" tetap dapat mencoba). Bila data cloud tidak dapat dibaca saat server menyala, server masuk mode `UNAVAILABLE`: semua pengguna melihat pemberitahuan, perubahan data ditolak (503) agar cloud tidak tertimpa data kosong, dan pembacaan dicoba ulang otomatis (atau lewat `POST /api/admin/storage-status/retry`). Sinkronisasi lama per-data ke Firestore dimatikan selama Penyimpanan Permanen aktif.

Kredensial server (dicoba berurutan):
1. `FIRESTORE_EMULATOR_HOST` — pengujian.
2. `FIREBASE_SERVICE_ACCOUNT` — isi JSON kunci akun layanan (teks atau base64), dipasang sebagai Secret. Dipakai untuk hosting di luar Google Cloud (mis. server kampus).
3. Server metadata Cloud Run — otomatis pada deploy Google AI Studio.

Bila cloud tidak dapat dibaca dengan pasti saat server menyala, penyimpanan ke cloud tidak dijalankan agar salinan lama tidak tertimpa. `CLOUD_SNAPSHOT_DISABLED=1` mematikan fitur ini.

- `GET /api/admin/storage-status` — status penyimpanan permanen dan cadangan otomatis (Super Admin).
- `POST /api/admin/storage-status/save` — simpan salinan lengkap sekarang (Super Admin).
- `POST /api/admin/restore-backup` menerima berkas hingga 64 MB.

Catatan:
- Kunci penandatangan sesi dan QR (`SESSION_TOKEN_SECRET`, `QR_TOKEN_SECRET`) diambil dari env bila dipasang; bila tidak, kunci acak dibuat sekali lalu disimpan bersama data, sehingga login dan sesi presensi tetap berlaku setelah deploy ulang.
- Data dipegang di memori server; jalankan Cloud Run dengan maksimal 1 instance. Bila server lain terdeteksi menulis salinan cloud, kartu Penyimpanan Permanen menampilkan peringatan.
- Backup JSON (unduhan dan Google Drive) memuat hash kata sandi (`credentials`) dan dipulihkan bersama dataset.

## Presensi Periode Aktif & Masa Simpan

- `GET /api/state` hanya memuat rincian presensi **60 hari terakhir** (`ATTENDANCE_STATE_DAYS`) ditambah presensi sesi yang masih terbuka, agar aplikasi tetap ringan untuk ±350 mahasantri × 4 presensi/hari. Rekap seluruh periode dikirim di `attendanceStats` (total, per status, per lantai, per mahasantri) dan dipakai Dasbor serta Monitoring & Pelaporan, sehingga angka rekap tetap mencakup semua periode.
- `GET /api/attendances?from=YYYY-MM-DD&to=YYYY-MM-DD` — rincian presensi per rentang tanggal (WITA) sesuai hak akses; dipakai tombol "Riwayat Presensi per Rentang Tanggal" di Monitoring & Pelaporan (unduh Excel).
- Notifikasi lebih dari 90 hari dipangkas otomatis (saat server menyala dan setiap 6 jam). Audit log dibatasi 500 catatan terbaru (sudah ada sebelumnya). Data pembinaan (presensi, izin, pelanggaran, evaluasi, jurnal, dll.) **tidak pernah dihapus otomatis**.

## Cadangan Otomatis Setiap Malam

`server/nightlyBackup.ts` membuat cadangan lengkap (format sama dengan Unduh Backup JSON Lengkap, termasuk hash kata sandi) setiap malam pukul `NIGHTLY_BACKUP_HOUR_WITA` (default 01.00 WITA), dikompresi menjadi `SIMAHAD_Nightly_<tanggal>_<jam>WITA.json.gz`, tanpa perlu ada yang login. Tujuan: `BACKUP_COPY_DIR` (folder/NAS) dan/atau Google Drive (`DRIVE_BACKUP_FOLDER_ID` + kredensial OAuth akun Ma’had atau akun layanan di Shared Drive). `BACKUP_KEEP` cadangan terbaru disimpan per tujuan (default 30); berkas lain di folder tujuan tidak pernah disentuh. Cadangan tidak dijalankan saat data cloud belum terbaca (agar tidak mencadangkan data kosong); bila gagal, dicoba lagi setiap jam. Status tampil di kartu Penyimpanan Permanen (Pengaturan → Data & Sistem) beserta tombol "Cadangkan Sekarang". Berkas `.json.gz` dapat dipulihkan langsung lewat "Pulihkan dari Backup".

- `POST /api/admin/nightly-backup/run` — jalankan cadangan sekarang (Super Admin).
- Panduan pemasangan di server kampus: `docs/PANDUAN_SERVER_KAMPUS.md`.

## Akun & Data Demonstrasi

Server tidak lagi membuat akun atau data contoh: pemakaian pertama dimulai dari data kosong (hanya Super Admin Utama dan data acuan: gedung, lantai, kamar, fakultas, prodi). Setiap server menyala, akun dan data demo yang masih ada (dikenali dari data contoh bawaan `createSyntheticDemoDataset`) dihapus otomatis beserta data miliknya; akun terdaftar, data nyata, identitas lembaga, logo, foto gedung, kategori kegiatan, aturan disiplin, dan indikator evaluasi tetap utuh. Login simulasi otomatis nonaktif.

- `POST /api/admin/reset-demo` — hapus akun & data demo sekarang (Super Admin; aman walau Kunci Proteksi aktif).
- `SIMAHAD_DEMO_DATA=1` — aktifkan kembali data demo khusus untuk pengujian lokal (data demo, login simulasi, dan `POST /api/admin/seed-demo`).
