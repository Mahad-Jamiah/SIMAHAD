import type { SystemRole } from '../types/simahad';

export type RoleGuideId =
  | 'UMUM'
  | 'MAHASANTRI'
  | 'MUDABBIR'
  | 'PENGASUH'
  | 'PIMPINAN'
  | 'ADMIN';

export interface GuideStep {
  number: string;
  title: string;
  menuPath: string;
  summary: string;
  details: string[];
  note?: string;
  /** Langkah yang hanya relevan bagi Super Admin (disembunyikan dari Admin Operator). */
  superAdminOnly?: boolean;
}

export interface RoleGuideGroup {
  id: RoleGuideId;
  label: string;
  shortLabel: string;
  audience: string;
  scope: string;
  intro: string;
  steps: GuideStep[];
}

export interface AppDeveloper {
  index: string;
  initials: string;
  name: string;
  role: string;
}

export interface GuideSearchMatch {
  groupId: RoleGuideId;
  groupLabel: string;
  groupShortLabel: string;
  audience: string;
  step: GuideStep;
}

export const APP_DEVELOPERS: AppDeveloper[] = [
  {
    index: '01.',
    initials: 'MS',
    name: 'Muhammad Susen Latujajuli, S.Pd.',
    role: 'Pembuat & Pengembang',
  },
  {
    index: '02.',
    initials: 'RR',
    name: 'Rafli Rahman, S.Ag.',
    role: 'Pengembang',
  },
  {
    index: '03.',
    initials: 'AM',
    name: 'Abid Muhaimin, M.Ag.',
    role: 'Pengembang',
  },
];

export const ROLE_GUIDES: RoleGuideGroup[] = [
  {
    id: 'UMUM',
    label: 'Akses Akun, Navigasi & Verifikasi',
    shortLabel: 'Akses & Umum',
    audience: 'Seluruh Civitas UPT. Ma’had Al-Jami’ah',
    scope: 'Portal Login Terpadu · Navigasi · Verifikasi Dokumen QR',
    intro:
      'SIMA’HAD menerapkan satu pintu masuk dengan hak akses sesuai peran. Menu, data, dan tampilan dashboard pengguna disesuaikan secara otomatis dengan identitas resmi yang terdaftar pada database UPT. Ma’had Al-Jami’ah UIN Kendari.',
    steps: [
      {
        number: '01.',
        title: 'Masuk ke Portal SIMA’HAD (Login Terpadu)',
        menuPath: 'Halaman Beranda → Tombol Login',
        summary:
          'Gunakan NIP, NIK/Nomor Identitas, NIM, alamat email terdaftar, atau akun Google resmi untuk masuk ke portal sesuai peran Anda.',
        details: [
          'Klik tombol Login di sudut kanan atas halaman beranda atau pada bagian banner utama.',
          'Mudir, Sekretaris, dan Pengasuh berstatus ASN dapat langsung masuk menggunakan NIP terdaftar beserta kata sandi.',
          'Pengasuh Non-ASN dan Musyrif/Musyrifah dapat masuk menggunakan NIP, NIK, NIDN, ID Pengurus, atau alamat email terdaftar; sedangkan Mudabbir/Mudabbirah masuk menggunakan NIM atau alamat email terdaftar.',
          'Mahasantri dan Alumni masuk menggunakan NIM atau alamat email terdaftar. NIM berfungsi sebagai username login; apabila NIM Anda pernah dikoreksi Admin, gunakan NIM yang baru dengan kata sandi yang sama.',
          'Tombol Masuk dengan Google dapat digunakan oleh seluruh pengguna yang akunnya sudah aktif, selama akun Google yang dipilih sama dengan alamat email yang didaftarkan (Gmail atau email kampus berbasis Google). Selama pendaftaran masih menunggu verifikasi, login Google belum dapat digunakan.',
          'Gunakan ikon mata (lihat kata sandi) di sisi kanan kolom sandi apabila perlu memeriksa ketepatan karakter sebelum menekan Masuk.',
          'Setelah verifikasi berhasil, sistem secara otomatis mengarahkan Anda ke dashboard sesuai hak akses masing-masing.',
          'Apabila website atau aplikasi Android hanya menampilkan halaman "SIMA’HAD Sedang Diperbarui", sistem sedang dalam pemeliharaan: login, pendaftaran akun, dan lupa sandi ditutup sementara. Halaman tersebut otomatis kembali normal setelah pembaruan selesai (tekan Periksa Lagi untuk memeriksa lebih cepat; pengguna yang sedang masuk tidak perlu login ulang).',
        ],
        note: 'Selalu klik Keluar dari sistem setelah selesai bekerja apabila menggunakan komputer atau perangkat bersama.',
      },
      {
        number: '02.',
        title: 'Pendaftaran Akun Baru Mandiri',
        menuPath: 'Halaman Login → Tab Daftar Akun',
        summary:
          'Pengguna yang belum memiliki akun dapat mengajukan pendaftaran mandiri yang langsung diteruskan ke antrean verifikasi Administrator.',
        details: [
          'Buka halaman Login lalu pilih tab Daftar Akun.',
          'Pilih peran yang diajukan (Mahasantri, Mudabbir/Mudabbirah, Pengasuh, atau Pimpinan), lalu isi nama lengkap, nomor identitas (NIM bagi Mahasantri dan Mudabbir/Mudabbirah; NIP/ID bagi Pengasuh dan Pimpinan), nomor HP/WhatsApp aktif, alamat email, gedung asrama (Ma’had Putra atau Ma’had Putri), serta kata sandi baru minimal 8 karakter.',
          'Kirim formulir pendaftaran dan catat Kode Tiket yang ditampilkan sistem sebagai bukti pengajuan.',
          'Pengajuan otomatis masuk ke menu Verifikasi Akun Administrator. Setelah disetujui, akun langsung aktif dan Admin dapat mengirimkan informasi aktivasi melalui WhatsApp.',
          'Periksa kembali NIM dan email sebelum mengirim, karena NIM menjadi username login dan email dipakai untuk Masuk dengan Google. Apabila terlanjur salah ketik, hubungi Admin: Admin dapat mengoreksi NIM/email sebelum maupun sesudah pendaftaran disetujui.',
        ],
      },
      {
        number: '03.',
        title: 'Pemulihan Kata Sandi (Lupa Sandi) & Ubah Sandi Mandiri',
        menuPath: 'Halaman Login → Tab Lupa Sandi · Bilah Atas → Menu Profil → Ubah Kata Sandi',
        summary:
          'Ajukan pengaturan ulang sandi resmi saat lupa kredensial, atau perbarui kata sandi secara mandiri kapan saja setelah masuk.',
        details: [
          'Apabila lupa kata sandi, buka halaman Login lalu pilih tab Lupa Sandi.',
          'Masukkan NIP, Nomor Identitas, NIM, atau email terdaftar beserta nomor WhatsApp aktif dan alasan singkat permintaan pemulihan.',
          'Permohonan otomatis diterima Administrator pada menu Verifikasi Akun untuk diverifikasi dan diberikan kata sandi sementara resmi melalui WhatsApp.',
          'Untuk mengubah kata sandi secara mandiri setelah masuk, klik kartu profil di pojok kanan atas bilah atas, pilih Ubah Kata Sandi, masukkan kata sandi baru minimal 8 karakter (tersedia ikon mata untuk melihat sandi), lalu klik Simpan Sandi.',
        ],
        note: 'Kata sandi disimpan dengan aman di server sehingga tidak dapat dibaca siapa pun, termasuk Admin.',
      },
      {
        number: '04.',
        title: 'Navigasi Portal, Pencarian Global & Pusat Notifikasi',
        menuPath: 'Sidebar Kiri · Bilah Atas Portal (Pencarian & Ikon Lonceng)',
        summary:
          'Pahami struktur menu, pencarian cepat lintas fitur sesuai hak akses, serta pusat pemberitahuan internal.',
        details: [
          'Gunakan Sidebar Kiri untuk berpindah antar modul. Pada layar komputer, sidebar dapat diciutkan/diperluas menggunakan tombol panah di sudut kiri atas; pada HP, klik tombol garis tiga untuk membuka menu.',
          'Khusus Mahasantri pada layar HP, tersedia bilah navigasi cepat di bagian bawah layar untuk mengakses Beranda, Jadwal, Presensi, Izin & Surat, dan Ujian Akhir dalam satu ketukan.',
          'Ketik nama mahasantri, NIM, nama kegiatan, atau judul pengumuman pada kotak Pencarian di bilah atas untuk langsung menuju halaman terkait sesuai cakupan hak akses Anda.',
          'Klik ikon Lonceng di pojok kanan atas untuk membaca notifikasi persetujuan izin, pengumuman terbaru, status surat, dan pengesahan Kartu Hasil Evaluasi Akhir. Klik salah satu notifikasi untuk menandainya sudah dibaca.',
        ],
      },
      {
        number: '05.',
        title: 'Verifikasi Keaslian Surat Resmi & Surat Izin via QR Code Publik',
        menuPath: 'Pemindaian QR Code pada Surat Cetak/PDF → Halaman Verifikasi Dokumen',
        summary:
          'Periksa keaslian dokumen Surat Izin Ma’had maupun Surat Resmi lembaga secara langsung tanpa perlu login.',
        details: [
          'Setiap Surat Izin elektronik maupun Surat Resmi yang diterbitkan menggunakan tanda tangan QR dilengkapi QR Code verifikasi pada bagian pengesahan.',
          'Pindai QR Code tersebut menggunakan kamera HP atau aplikasi pemindai QR untuk membuka tautan resmi Verifikasi Dokumen SIMA’HAD.',
          'Halaman verifikasi akan menampilkan status keaslian dokumen langsung dari server lembaga, mencakup Nomor Surat, Jenis Surat, Nama & NIM/ID subjek, Masa Izin (khusus Surat Izin), Tanggal Terbit, serta Nama & Jabatan Penandatangan.',
          'Apabila kode verifikasi tidak terdaftar atau telah diubah, sistem secara otomatis menampilkan peringatan bahwa surat tidak terverifikasi.',
        ],
      },
      {
        number: '06.',
        title: 'Menjelajahi Beranda Publik: Menu Profil, Panduan & Hadits Pilihan',
        menuPath: 'Halaman Beranda (Sebelum Login) → Menu Profil · Panduan · Tentang',
        summary:
          'Baca profil lembaga, struktur kepengurusan, dan panduan penggunaan aplikasi tanpa perlu login, serta simak hadits pilihan yang berganti otomatis.',
        details: [
          'Klik menu Profil di bilah atas beranda (pada HP, buka tombol garis tiga terlebih dahulu), lalu pilih Profil UPT. Ma’had, Struktur Kepengurusan, atau Informasi Umum. Halaman langsung menampilkan isi bagian yang dipilih saja.',
          'Klik menu Panduan lalu pilih peran yang ingin dibaca (Akses & Umum, Mahasantri, Mudabbir/ah, Pengasuh, Pimpinan, atau Admin). Kolom pencarian di atas panduan hanya mencari pada panduan peran yang sedang dibuka; untuk membaca panduan peran lain, pilih kembali dari menu Panduan.',
          'Hadits Pilihan di beranda berganti otomatis setiap 20 detik. Klik tombol Jeda untuk menahan hadits yang sedang tampil agar dapat dibaca sampai selesai, lalu klik Lanjutkan untuk kembali berganti otomatis.',
          'Klik Kembali ke Beranda untuk menutup halaman Profil atau Panduan.',
        ],
      },
    ],
  },
  {
    id: 'MAHASANTRI',
    label: 'Panduan Mahasantri',
    shortLabel: 'Mahasantri',
    audience: 'Mahasantri Ma’had Putra & Ma’had Putri',
    scope: 'Onboarding, Profil & Kartu QR, Presensi, Pembinaan Keagamaan, Perizinan, Disiplin, Surat, Ujian Akhir & Kelulusan',
    intro:
      'Portal Mahasantri dirancang ringkas dan ramah perangkat seluler untuk mendampingi seluruh aktivitas harian di asrama, mulai dari pelengkapan biodata awal, pemindaian QR presensi, pemantauan pembinaan keagamaan (Tahfidz, Halaqah, Program Bahasa), pengajuan izin digital, hingga pengunduhan surat resmi, Kartu Hasil Evaluasi Akhir bertanda tangan resmi Mudir, dan informasi kelulusan/wisuda.',
    steps: [
      {
        number: '01.',
        title: 'Melengkapi Profil Wajib & Penempatan Asrama (Login Pertama)',
        menuPath: 'Halaman Lengkapi Profil & Penempatan Asrama (Otomatis Saat Masuk Pertama)',
        summary:
          'Mahasantri baru wajib melengkapi biodata lengkap serta memilih gedung, lantai, dan kamar asrama sebelum mengakses menu utama.',
        details: [
          'Saat pertama kali masuk setelah akun diaktifkan, sistem akan mengarahkan Anda ke formulir Lengkapi Profil & Penempatan Asrama.',
          'Pilih gedung asrama sesuai ketentuan (Ma’had Putra atau Ma’had Putri), pilih lantai, lalu pilih nomor kamar yang masih memiliki kapasitas tersedia.',
          'Lengkapi data akademik (Fakultas & Program Studi), pas foto resmi, informasi umum (NIK, tempat/tanggal lahir, golongan darah, nomor HP aktif), alamat domisili asal, data kedua orang tua, serta data wali dan kontak darurat.',
          'Periksa kembali seluruh isian lalu klik Simpan & Masuk ke Portal untuk membuka seluruh menu SIMA’HAD.',
        ],
        note: 'Pastikan nomor HP/WhatsApp aktif dan akurat agar pembina serta sistem dapat menghubungi Anda saat verifikasi izin atau darurat.',
      },
      {
        number: '02.',
        title: 'Memperbarui Profil Pribadi, Pas Foto & Mencetak Kartu Mahasantri QR',
        menuPath: 'Menu Profil Saya (Sidebar Kiri Bawah / Pojok Kanan Atas)',
        summary:
          'Kelola empat tab biodata terstruktur, perbarui foto akun, dan unduh Kartu Identitas Mahasantri resmi ber-QR.',
        details: [
          'Buka halaman Profil Saya untuk meninjau empat tab informasi: Informasi Umum, Domisili, Orang Tua, dan Wali, beserta ringkasan kehadiran, prestasi, dan nilai evaluasi terbaru.',
          'Pilih tab Edit untuk memperbarui data yang berubah seperti nomor HP, alamat domisili, atau kontak orang tua/wali, lalu klik Simpan Perubahan.',
          'Klik ikon kamera pada foto profil untuk mengganti pas foto akun Anda.',
          'Klik tombol Kartu Mahasantri & QR untuk melihat pratinjau, mencetak, atau mengunduh Kartu Identitas Mahasantri resmi UPT. Ma’had Al-Jami’ah.',
          'NIM, nama lengkap, email, dan fakultas/prodi hanya dapat diubah oleh Admin. Apabila terdapat salah ketik, laporkan ke Admin; Anda akan menerima notifikasi bila NIM diperbarui, dan sejak itu login menggunakan NIM baru dengan kata sandi yang sama.',
        ],
      },
      {
        number: '03.',
        title: 'Memantau Jadwal Kegiatan Pembinaan & Pengumuman Resmi',
        menuPath: 'Menu Jadwal Kegiatan · Menu Pengumuman',
        summary:
          'Cek agenda pembinaan harian, mingguan, dan bulanan serta ikuti seluruh informasi resmi lembaga.',
        details: [
          'Buka menu Jadwal Kegiatan lalu pilih tampilan Harian, Mingguan, atau Bulanan untuk melihat jadwal pembinaan nonakademik, keagamaan, bahasa, dan keasramaan.',
          'Gunakan penyaring Kategori Kegiatan untuk menampilkan program tertentu beserta lokasi, jam pelaksanaan (WITA), sifat kegiatan (Wajib/Pilihan), dan statusnya.',
          'Buka menu Pengumuman secara berkala untuk membaca pemberitahuan publik maupun pengumuman internal asrama yang diterbitkan Pimpinan, Pengasuh, atau Mudabbir/ah.',
        ],
      },
      {
        number: '04.',
        title: 'Melakukan Presensi Digital melalui QR Code Dinamis',
        menuPath: 'Menu Presensi QR Digital → Tab Pindai QR Presensi',
        summary:
          'Pindai QR dinamis yang ditampilkan Mudabbir/Mudabbirah atau Pengasuh dengan validasi server otomatis berbasis waktu WITA.',
        details: [
          'Saat kegiatan pembinaan berlangsung, buka menu Presensi QR Digital (atau ketuk menu Presensi di bilah bawah HP) lalu pilih tab Pindai QR Presensi.',
          'Klik Aktifkan Kamera Pemindai untuk membuka kamera belakang HP dan arahkan ke QR Code yang ditampilkan petugas. Apabila perangkat tidak mendukung kamera, tempelkan kode cadangan presensi pada kolom yang tersedia lalu kirim.',
          'Sistem langsung memeriksa kode QR di server: menolak QR palsu/lama/kedaluwarsa, menolak lintas lantai penugasan, dan mencegah presensi ganda.',
          'Status kehadiran (Hadir atau Terlambat) ditetapkan otomatis mengikuti jam server WITA (Asia/Makassar) dibandingkan jam mulai kegiatan dan batas toleransi keterlambatan.',
          'Jika HP atau jaringan sedang bermasalah saat kegiatan, segera melapor kepada petugas pembuka sesi agar kehadiran Anda dicatat melalui fitur Manual Terbatas dengan alasan resmi.',
          'Setelah kegiatan selesai dan petugas menutup sesi, mahasantri yang belum tercatat hadir otomatis direkonsiliasi menjadi Izin/Sakit (jika memiliki pengajuan izin yang disetujui) atau Alpa.',
        ],
        note: 'QR Code presensi berlaku dinamis 20 menit dan dapat diperbarui petugas kapan saja; QR lama langsung hangus dan tidak bisa dipindai ulang.',
      },
      {
        number: '05.',
        title: 'Memantau Capaian Pembinaan Keagamaan (Tahfidz, Halaqah & Program Bahasa)',
        menuPath: 'Menu Pembinaan Keagamaan → Tab Tahfidz · Halaqah · Program Bahasa',
        summary:
          'Pantau perkembangan hafalan Al-Qur’an, kehadiran serta nilai pertemuan halaqah, dan capaian setoran bahasa Anda secara transparan.',
        details: [
          'Tab Tahfidz Al-Qur’an menampilkan peta hafalan 30 juz, persentase tiap juz, total hafalan, capaian target periode, serta riwayat setoran ziyadah dan murajaah (nilai kelancaran, tajwid, dan predikat).',
          'Tab Halaqah Tahsin & Kitab menampilkan kelompok halaqah Anda, nama pengampu, jadwal rutin, rekap kehadiran (Hadir/Izin/Sakit/Alpa), dan rincian nilai tiap pertemuan.',
          'Tab Program Bahasa menampilkan level Bahasa Arab dan Bahasa Inggris Anda (Mubtadi’, Mutawassith, atau Mutaqaddim), jumlah kosakata/mufradat yang disetor pekan ini, serta riwayat catatan zona wajib berbahasa.',
        ],
        note: 'Pastikan setoran hafalan, kehadiran halaqah, dan mufradat selalu dicatat oleh pembina/pengampu agar seluruh rekam jejak pembinaan keagamaan Anda terdokumentasi rapi.',
      },
      {
        number: '06.',
        title: 'Mengajukan Perizinan Digital, Kirim WhatsApp & Unduh Surat Izin PDF',
        menuPath: 'Menu Administrasi Persuratan → Tab Perizinan Mahasantri',
        summary:
          'Ajukan izin secara resmi dengan bukti pendukung, pantau persetujuan berjenjang, dan unduh Surat Izin elektronik ber-QR.',
        details: [
          'Buka menu Administrasi Persuratan pada tab Perizinan Mahasantri, lalu klik Ajukan Izin Digital dan pilih jenis izin (Izin Keluar Asrama, Menginap di Luar Asrama, Pulang, Tidak Mengikuti Kegiatan, Sakit, Kepentingan Akademik, Keluarga, atau Lainnya).',
          'Isi alasan, tujuan, nomor kontak aktif selama izin, waktu mulai hingga selesai, kegiatan yang terdampak, serta unggah berkas bukti pendukung bila ada (foto surat dokter/surat tugas/PDF, maks. 1 MB).',
          'Untuk izin berdurasi lebih dari 24 jam atau menginap, wajib memilih Pengasuh/Musyrif(ah) sesuai asrama Anda pada kolom Ditujukan kepada.',
          'Setelah mengirim pengajuan, gunakan jendela Kirim Pemberitahuan WhatsApp (bila muncul) agar Pengasuh/pembina segera mengetahui permohonan Anda.',
          'Setelah izin berstatus Disetujui, klik detail izin lalu tekan Lihat Surat Izin untuk meninjau dokumen atau mengunduh Surat Izin PDF bernomor Ma’had dan bertanda tangan resmi.',
          'Setibanya kembali di asrama, segera melapor kepada Mudabbir/Mudabbirah lantai Anda untuk proses Konfirmasi Sudah Kembali.',
        ],
        note: 'Pengajuan izin wajib dikirim maksimal 3 jam sebelum waktu keberangkatan agar pembina memiliki waktu memverifikasi.',
      },
      {
        number: '07.',
        title: 'Memantau Catatan Kedisiplinan, Prestasi & Master Tata Tertib',
        menuPath: 'Menu Kedisiplinan & Prestasi',
        summary:
          'Akses buku tata tertib resmi Ma’had, pantau penghargaan prestasi, dan lihat keputusan pembinaan kedisiplinan secara transparan.',
        details: [
          'Buka tab Master Tata Tertib untuk mempelajari daftar aturan kehidupan berasrama beserta kategori dan bobot poinnya.',
          'Buka tab Prestasi & Penghargaan untuk melihat rekam jejak prestasi keagamaan, bahasa, maupun akademik yang tercatat oleh pembina.',
          'Buka tab Catatan Kedisiplinan untuk memantau kronologi kejadian, hasil klarifikasi, dan keputusan pembinaan edukatif dari petugas berwenang.',
        ],
      },
      {
        number: '08.',
        title: 'Arsip Surat Resmi, Ujian Akhir & Pengesahan Kartu Hasil Evaluasi Akhir',
        menuPath: 'Menu Administrasi Persuratan · Ujian Akhir & Wisuda · Kelulusan & Output',
        summary:
          'Unduh surat pembinaan resmi PDF, pantau nilai evaluasi akhir beserta status kelulusan, dan ajukan tanda tangan resmi Mudir untuk Kartu Hasil Evaluasi Akhir.',
        details: [
          'Pada menu Administrasi Persuratan, pengajuan mandiri mahasantri difokuskan pada tab Perizinan Mahasantri. Surat Resmi & Pembinaan yang diterbitkan oleh Ma’had atas persetujuan Pimpinan tampil pada tab Surat Resmi & Pembinaan dan dapat dilihat atau diunduh dalam format PDF A4 berkop resmi.',
          'Pada menu Ujian Akhir & Wisuda, pantau nilai tiap komponen evaluasi akhir, status kelulusan otomatis (batas lulus ≥ 69,5), nilai rata-rata evaluasi akhir, serta predikat kelulusan Anda.',
          'Klik tombol Ajukan Tanda Tangan Mudir untuk memohon pengesahan resmi Kartu Hasil Evaluasi Akhir (tersedia tombol kirim pesan WhatsApp ke Mudir). Setelah disahkan oleh Mudir, pratinjau dan tombol Unduh PDF Kartu Hasil Evaluasi Akhir resmi langsung tersedia.',
        ],
      },
      {
        number: '09.',
        title: 'Mengisi Formulir Output Pembinaan & Kelulusan (Menuju Alumni)',
        menuPath: 'Menu Kelulusan & Output',
        summary:
          'Isi capaian akhir masa pembinaan setelah akses dibuka Admin; akun baru berubah menjadi Alumni setelah formulir diverifikasi Admin.',
        details: [
          'Selama masa pembinaan, formulir masih terkunci. Formulir hanya dapat diisi setelah Admin / Super Admin membuka akses pada masa akhir pembinaan (1–2 tahun); Anda akan menerima notifikasi saat akses dibuka.',
          'Isi tahun lulus, masa pembinaan, capaian akhir hafalan Al-Qur’an, hafalan Hadits, bahasa asing, minat olahraga/bakat, prestasi, kontak pasca-lulus, dan refleksi. Pratinjau perbandingan kondisi saat masuk dan saat lulus tampil otomatis.',
          'Klik Kirim Formulir untuk Diverifikasi Admin. Status formulir menjadi Menunggu Verifikasi; selama menunggu Anda TETAP mahasantri aktif, tetap menempati kamar, dan seluruh menu kemahasantrian tetap dapat digunakan.',
          'Masih ada yang perlu diperbaiki? Selama menunggu verifikasi dan akses masih terbuka, ubah isian lalu klik Simpan Perubahan Formulir.',
          'Apabila disetujui, akun Anda resmi berubah menjadi Akun Alumni (arsip baca-saja), kamar asrama dilepas, dan aktivitas kemahasantrian (presensi QR, perizinan, dll.) ditutup. Apabila ditolak, isian dibatalkan, akses formulir dikunci kembali, dan alasan penolakan dikirim melalui notifikasi.',
        ],
        note: 'Jangan mengisi formulir ini apabila Anda masih dalam masa pembinaan. Bila terlanjur terkirim, segera hubungi Admin agar formulir ditolak.',
      },
    ],
  },
  {
    id: 'MUDABBIR',
    label: 'Panduan Mudabbir & Mudabbirah',
    shortLabel: 'Mudabbir/ah',
    audience: 'Pendamping Lantai Ma’had Putra & Ma’had Putri',
    scope: 'Khusus Mahasantri Binaan pada Lantai Penugasan',
    intro:
      'Mudabbir dan Mudabbirah berperan sebagai ujung tombak pendampingan harian di tiap lantai asrama. Seluruh akses data, presensi, pembinaan keagamaan, dan pencatatan harian terkunci otomatis pada wilayah lantai penugasan masing-masing.',
    steps: [
      {
        number: '01.',
        title: 'Memantau Data Mahasantri Binaan & Okupansi Kamar Lantai',
        menuPath: 'Menu Data Mahasantri · Menu Manajemen Asrama',
        summary:
          'Akses biodata lengkap, cetak Kartu QR mahasantri binaan, serta pantau keterisian tiap kamar pada lantai tugas Anda.',
        details: [
          'Buka menu Data Mahasantri untuk melihat daftar mahasantri di lantai penugasan, mencari berdasarkan nama atau NIM, menyaring status pembinaan, serta melihat detail biodata dan kontak darurat orang tua/wali.',
          'Klik tombol Kartu QR pada baris mahasantri bila perlu membantu mencetak atau mengunduh Kartu Identitas Mahasantri.',
          'Buka menu Manajemen Asrama untuk memantau kapasitas, jumlah penghuni, dan ketersediaan tempat tidur di setiap kamar lantai Anda.',
          'Nomor kamar dikelola oleh Admin. Apabila nomor kamar di sistem tidak sesuai dengan kondisi di asrama, atau ada data mahasantri yang salah ketik (NIM, nama, email, prodi), laporkan ke Admin untuk dikoreksi.',
        ],
      },
      {
        number: '02.',
        title: 'Membuka Sesi QR Presensi, Manual Terbatas, Koreksi & Tutup Sesi',
        menuPath: 'Menu Presensi QR Digital',
        summary:
          'Kelola presensi kegiatan lantai secara penuh mulai dari menampilkan QR dinamis hingga rekonsiliasi otomatis akhir sesi.',
        details: [
          'Buka menu Presensi QR Digital, pilih kegiatan yang akan dilaksanakan, lalu klik Buka Sesi QR. Cakupan QR secara otomatis terkunci pada lantai penugasan Anda.',
          'Tampilkan QR Code di layar agar mahasantri memindai. QR berotasi setiap 20 menit; Anda juga dapat menekan Perbarui QR kapan saja untuk menerbitkan kode baru dan menghanguskan QR lama.',
          'Apabila HP atau jaringan mahasantri bermasalah saat sesi aktif, klik Manual Terbatas, pilih mahasantri dan status (Hadir, Terlambat, Izin, atau Sakit), lalu isi alasan wajib (minimal 5 karakter) yang tercatat di jejak audit.',
          'Setelah kegiatan selesai, klik Tutup Sesi & Rekonsiliasi agar QR dinonaktifkan permanen dan mahasantri yang belum memindai otomatis direkonsiliasi menjadi Izin/Sakit (berdasarkan izin disetujui) atau Alpa.',
          'Jika ditemukan kekeliruan status setelah terekam, buka tab Rekap Kehadiran lalu klik Ajukan Koreksi disertai alasan agar diverifikasi oleh Pengasuh atau Administrator.',
        ],
      },
      {
        number: '03.',
        title: 'Menyimak Tahfidz, Program Bahasa & Halaqah',
        menuPath: 'Menu Pembinaan Keagamaan → Tab Tahfidz · Program Bahasa · Halaqah',
        summary:
          'Catat setoran hafalan dan mufradat harian serta kelola pertemuan halaqah (bila ditugaskan sebagai pengampu) bagi mahasantri binaan.',
        details: [
          'Tab Tahfidz Al-Qur’an: klik Catat Setoran, pilih mahasantri lantai binaan, tentukan jenis setoran (Ziyadah atau Murajaah), pilih surah dan rentang ayat, lalu masukkan nilai kelancaran dan tajwid. Nilai akhir serta predikat dihitung otomatis.',
          'Tab Program Bahasa: catat setoran mufradat/vocabulary harian (Bahasa Arab atau Bahasa Inggris) serta rekam pelanggaran zona wajib berbahasa bila terjadi.',
          'Tab Halaqah Tahsin & Kitab: apabila Anda ditetapkan sebagai pengampu kelompok halaqah, buka detail kelompok lalu catat tiap pertemuan (tanggal, materi, kehadiran Hadir/Izin/Sakit/Alpa, dan nilai per anggota).',
          'Catatan tahfidz atau bahasa yang keliru dapat ditarik/dibatalkan sendiri oleh pencatat dalam batas waktu 24 jam; melewati 24 jam hanya Administrator yang berwenang membatalkan.',
        ],
      },
      {
        number: '04.',
        title: 'Pemantauan Perizinan, Konfirmasi Kepulangan & Jurnal Pengasuhan',
        menuPath: 'Menu Administrasi Persuratan → Perizinan · Menu Jurnal Pengasuhan',
        summary:
          'Pantau izin aktif mahasantri lantai Anda, konfirmasi kedatangan kembali ke asrama, dan dokumentasikan perkembangan pembinaan harian.',
        details: [
          'Persetujuan izin dilakukan oleh Pengasuh/Musyrif(ah) dan Pimpinan. Mudabbir/Mudabbirah menerima notifikasi otomatis setiap kali izin mahasantri di lantainya disetujui.',
          'Saat mahasantri tiba kembali di asrama, buka menu Administrasi Persuratan (tab Perizinan Mahasantri), pilih izin terkait, lalu klik Konfirmasi Sudah Kembali agar status kepulangan tercatat tertib.',
          'Buka menu Jurnal Pengasuhan lalu klik Tulis Jurnal untuk mencatat Jurnal Umum Kegiatan (agenda pembinaan, kondisi kamar/lantai) atau Catatan Pengasuhan Individual (bersifat rahasia) berisi hasil pengamatan, perkembangan, kendala, dan rekomendasi.',
        ],
      },
      {
        number: '05.',
        title: 'Kedisiplinan, Prestasi, Laporan Fasilitas Kamar (Foto Bukti) & Pengumuman',
        menuPath: 'Menu Kedisiplinan & Prestasi · Manajemen Asrama · Pengumuman',
        summary:
          'Laporkan kejadian tata tertib dan prestasi secara objektif, laporkan kerusakan kamar disertai foto, serta bagikan pengumuman lantai.',
        details: [
          'Di menu Kedisiplinan & Prestasi, klik Catat Kejadian untuk merekam kronologi pelanggaran sesuai Master Tata Tertib (tindak lanjut pembinaan ditetapkan Pengasuh/Pimpinan setelah klarifikasi), atau klik Catat Prestasi untuk penghargaan mahasantri.',
          'Di menu Manajemen Asrama → Lapor Fasilitas, pilih kamar, tuliskan nama barang rusak (lampu, kran air, kunci, kipas, dsb.), tingkat keparahan (Ringan/Sedang/Berat), dan unggah foto bukti kerusakan pada tab Foto (JPG/PNG/WEBP, dikompresi otomatis).',
          'Di menu Pengumuman, klik Buat Pengumuman untuk menyampaikan informasi internal kepada mahasantri lantai binaan Anda.',
        ],
      },
    ],
  },
  {
    id: 'PENGASUH',
    label: 'Panduan Pengasuh, Musyrif & Musyrifah',
    shortLabel: 'Pengasuh / Musyrif(ah)',
    audience: 'Pengasuh, Musyrif Ma’had Putra & Musyrifah Ma’had Putri',
    scope: 'Pembinaan Menyeluruh Lintas Lantai · Persetujuan Izin · Halaqah · Ujian Akhir & Laporan',
    intro:
      'Pengasuh dan Musyrif/Musyrifah bertanggung jawab atas pengasuhan dan pembinaan lintas lantai pada asrama binaannya, meliputi penjadwalan kegiatan, presensi menyeluruh, pengelolaan halaqah dan keagamaan, persetujuan perizinan, tindak lanjut kedisiplinan, serta pemantauan evaluasi akhir dan laporan kehadiran.',
    steps: [
      {
        number: '01.',
        title: 'Melengkapi Profil & Mengunggah Tanda Tangan Digital Resmi',
        menuPath: 'Menu Profil Saya → Kartu Tanda Tangan Digital',
        summary:
          'Siapkan gambar tanda tangan asli pada profil agar tersedia pilihan Tanda Tangan Asli selain Tanda Tangan QR saat mengesahkan Surat Izin.',
        details: [
          'Buka menu Profil Saya melalui pojok kanan atas atau bagian bawah sidebar kiri.',
          'Perbarui biodata jabatan, NIP/nomor identitas, nomor WhatsApp aktif, dan foto profil Anda bila diperlukan.',
          'Pada bagian Tanda Tangan Digital, unggah gambar tanda tangan asli (disarankan PNG berlatar transparan atau latar putih bersih) agar Anda dapat memilih mode Tanda Tangan QR Code maupun Tanda Tangan Asli saat menyetujui Surat Izin.',
        ],
      },
      {
        number: '02.',
        title: 'Menjadwalkan Kegiatan, Membuka QR Menyeluruh & Menyetujui Koreksi Presensi',
        menuPath: 'Menu Jadwal Kegiatan · Menu Presensi QR Digital',
        summary:
          'Susun agenda pembinaan, buka sesi QR lintas lantai atau seluruh mahasantri, serta putuskan pengajuan koreksi presensi.',
        details: [
          'Buka menu Jadwal Kegiatan lalu klik Jadwalkan Kegiatan untuk menambahkan kegiatan pembinaan baru (judul, kategori, tanggal, jam mulai-selesai, lokasi, sifat wajib/pilihan, pengulangan harian/mingguan/tunggal, dan metode presensi).',
          'Perbarui status kegiatan secara langsung (Berlangsung, Selesai, atau Dibatalkan) sesuai pelaksanaan di lapangan.',
          'Pada menu Presensi QR Digital, Anda dapat membuka sesi QR dengan cakupan Seluruh Mahasantri (Ma’had Putra & Ma’had Putri) maupun lantai tertentu untuk kegiatan gabungan seperti kajian kitab atau apel bersama.',
          'Gunakan Manual Terbatas (alasan wajib minimal 5 karakter) bila ada mahasantri terkendala perangkat, lalu klik Tutup Sesi & Rekonsiliasi saat kegiatan berakhir.',
          'Buka tab Koreksi Presensi untuk menyetujui atau menolak usulan koreksi kehadiran yang diajukan oleh Mudabbir/Mudabbirah.',
        ],
      },
      {
        number: '03.',
        title: 'Mengelola Halaqah Tahsin/Kitab, Target Tahfidz & Level Program Bahasa',
        menuPath: 'Menu Pembinaan Keagamaan → Tab Halaqah · Tahfidz · Program Bahasa',
        summary:
          'Bentuk kelompok halaqah beserta pengampunya, tetapkan level bahasa mahasantri, dan simak setoran lintas lantai asrama binaan.',
        details: [
          'Tab Halaqah Tahsin & Kitab: klik Bentuk Halaqah untuk membuat kelompok baru, tentukan program (Tahsin atau Kajian Kitab), materi/kitab, pengampu, jadwal, dan pilih anggota dari asrama yang sama. Catat kehadiran (Hadir/Izin/Sakit/Alpa) dan nilai per anggota pada tiap pertemuan.',
          'Tab Tahfidz Al-Qur’an: catat setoran ziyadah/murajaah, pantau peta 30 juz, serta monitor pencapaian target hafalan periode seluruh mahasantri binaan.',
          'Tab Program Bahasa: klik Atur Level untuk menetapkan tingkat kemampuan Bahasa Arab dan Bahasa Inggris mahasantri (Mubtadi’, Mutawassith, atau Mutaqaddim), serta mencatat setoran mufradat dan kedisiplinan zona bahasa.',
        ],
      },
      {
        number: '04.',
        title: 'Memproses Perizinan, Merekomendasikan ke Pimpinan & Mengirim WhatsApp',
        menuPath: 'Menu Administrasi Persuratan → Tab Perizinan Mahasantri',
        summary:
          'Verifikasi izin mahasantri sesuai asrama, terbitkan Surat Izin elektronik bertanda tangan, atau teruskan rekomendasi kepada Mudir/Sekretaris.',
        details: [
          'Buka menu Administrasi Persuratan → Tab Perizinan Mahasantri lalu saring status Menunggu Verifikasi untuk memeriksa detail pengajuan dan lampiran bukti pendukung (surat sakit/tugas).',
          'Untuk izin singkat (≤ 24 jam), Musyrif/Musyrifah maupun Pengasuh asrama terkait berwenang menyetujui atau menolak. Untuk izin > 24 jam atau menginap, Musyrif/Musyrifah memberikan Rekomendasi ke Pimpinan atau Menolak, sementara Pengasuh/Pimpinan (Mudir & Sekretaris) berwenang memutus final.',
          'Saat menyetujui, pilih mode Tanda Tangan QR Code atau Tanda Tangan Asli agar Surat Izin elektronik bernomor resmi Ma’had langsung diterbitkan.',
          'Gunakan jendela Kirim WhatsApp yang muncul (atau tombol WhatsApp pada detail izin) untuk langsung mengabarkan keputusan atau rekomendasi kepada mahasantri maupun Pimpinan, serta kirim laporan pembinaan ke WhatsApp Orang Tua bila diperlukan.',
        ],
      },
      {
        number: '05.',
        title: 'Verifikasi Jurnal Pengasuhan, Tindak Lanjut Disiplin & Administrasi Persuratan',
        menuPath: 'Menu Jurnal Pengasuhan · Kedisiplinan & Prestasi · Administrasi Persuratan',
        summary:
          'Verifikasi laporan harian pendamping lantai (khusus Pengasuh Senior), tetapkan pembinaan kedisiplinan edukatif, serta susun draf surat pembinaan.',
        details: [
          'Pada menu Jurnal Pengasuhan, klik Tulis Jurnal untuk mencatat pengamatan maupun pengasuhan individual rahasia. Pengasuh Senior juga berwenang menekan Verifikasi Jurnal atas laporan harian Mudabbir/Musyrif.',
          'Pada menu Kedisiplinan & Prestasi, catat prestasi/pelanggaran dan bagi Pengasuh Senior lakukan klarifikasi serta isi Keputusan Tindak Lanjut Pembinaan resmi.',
          'Pada menu Administrasi Persuratan, buat draf surat resmi pembinaan (seperti SP-1/SP-2/SP-3, evaluasi KIP Kuliah, pemanggilan orang tua, dsb.) untuk dinomori Admin dan disetujui/ditandatangani Pimpinan atau Pengasuh Senior. Setelah surat pembinaan mahasantri terbit, gunakan tab Kirim WhatsApp Orang Tua untuk menyampaikannya ke nomor WA Ayah/Ibu.',
        ],
      },
      {
        number: '06.',
        title: 'Memantau Ujian Akhir & Wisuda serta Mengunduh Laporan Kehadiran',
        menuPath: 'Menu Ujian Akhir & Wisuda · Monitoring & Laporan',
        summary:
          'Pantau capaian nilai evaluasi akhir mahasantri binaan, grafik statistik pembinaan, dan ekspor riwayat presensi ke Excel.',
        details: [
          'Buka menu Ujian Akhir & Wisuda untuk memantau capaian nilai tiap komponen evaluasi akhir, nilai rata-rata, status kelulusan otomatis (≥ 69,5), serta progres pengajuan tanda tangan resmi Mudir bagi mahasantri binaan.',
          'Gunakan penyaring gedung asrama, lantai, atau pencarian nama/NIM untuk mengidentifikasi mahasantri yang memerlukan pendampingan remedial sebelum pelaksanaan wisuda.',
          'Buka menu Monitoring & Laporan untuk memantau grafik statistik kehadiran dan distribusi fakultas, serta mengunduh Riwayat Presensi per Rentang Tanggal (termasuk arsip di luar jendela aktif 60 hari) ke format Excel.',
        ],
      },
    ],
  },
  {
    id: 'PIMPINAN',
    label: 'Panduan Pimpinan (Mudir & Sekretaris)',
    shortLabel: 'Pimpinan',
    audience: 'Kepala (Mudir) & Sekretaris UPT. Ma’had Al-Jami’ah',
    scope: 'Executive Dashboard · Persetujuan Strategis · Pengesahan Evaluasi Akhir · Laporan & Audit',
    intro:
      'Portal Pimpinan difokuskan pada pengambilan keputusan strategis, persetujuan akhir perizinan berdurasi panjang, penerbitan surat resmi kelembagaan, pengesahan Kartu Hasil Evaluasi Akhir (Mudir) & kelulusan wisuda, serta pengawasan menyeluruh melalui dashboard eksekutif, Database & Alumni, laporan, dan jejak audit.',
    steps: [
      {
        number: '01.',
        title: 'Memantau Executive Dashboard & Menyiapkan Tanda Tangan Resmi',
        menuPath: 'Menu Dashboard · Menu Profil Saya',
        summary:
          'Pantau seluruh indikator kunci Ma’had Putra & Putri dalam satu layar serta unggah tanda tangan resmi pada profil.',
        details: [
          'Buka Dashboard utama untuk memantau jumlah mahasantri aktif Ma’had Putra dan Ma’had Putri, grafik hunian per lantai, persentase kehadiran seluruh periode, jumlah kegiatan berlangsung, serta antrean izin menunggu keputusan.',
          'Buka Profil Saya → Tanda Tangan Digital untuk mengunggah gambar tanda tangan asli (PNG transparan/JPG) apabila ingin menandatangani Surat Izin atau Surat Dinas menggunakan tanda tangan asli selain QR Code.',
          'Portal Pimpinan dirancang khusus untuk pengawasan strategis sehingga menu pembuatan QR Presensi lapangan tidak ditampilkan.',
        ],
      },
      {
        number: '02.',
        title: 'Keputusan Rekomendasi Perizinan (> 24 Jam / Menginap)',
        menuPath: 'Menu Administrasi Persuratan → Tab Perizinan Mahasantri',
        summary:
          'Berikan keputusan final atas izin berdurasi panjang atau menginap yang direkomendasikan Pengasuh/Musyrif(ah). Mudir dan Sekretaris memiliki kewenangan identik.',
        details: [
          'Buka menu Administrasi Persuratan → Tab Perizinan Mahasantri untuk meninjau permohonan berstatus Menunggu Persetujuan yang telah direkomendasikan oleh Pengasuh/Musyrif(ah), lengkap dengan alasan, lampiran bukti, dan catatan rekomendasi.',
          'Mudir dan Sekretaris memiliki hak keputusan yang sama: cukup salah satu Pimpinan yang menekan Setujui atau Tolak agar alur cepat dan tidak menghambat mahasantri.',
          'Saat menyetujui, pilih mode Tanda Tangan QR Code atau Tanda Tangan Asli. Surat Izin elektronik bernomor Ma’had langsung diterbitkan (menggunakan format nomor yang dikelola Admin) dan notifikasi WhatsApp siap dikirimkan kepada mahasantri.',
        ],
      },
      {
        number: '03.',
        title: 'Persetujuan, Penandatanganan & Kirim WA Orang Tua Surat Resmi A4',
        menuPath: 'Menu Administrasi Persuratan → Tab Surat Resmi & Pembinaan · Arsip Surat Izin',
        summary:
          'Setujui, tandatangani, dan terbitkan surat dinas/pembinaan berkop resmi lalu teruskan ke WhatsApp Orang Tua mahasantri.',
        details: [
          'Pada tab Surat Resmi & Pembinaan, Pimpinan meninjau draf surat yang diajukan/dinomori oleh Admin, menekan Setujui, lalu memilih mode tanda tangan (QR Code atau Tanda Tangan Asli) untuk menerbitkan dokumen PDF A4 berkop UPT. Ma’had.',
          'Khusus surat yang berkaitan dengan pembinaan mahasantri, begitu surat diterbitkan tersedia tab Kirim WhatsApp Orang Tua (dan tombol WA Orang Tua pada tabel) yang langsung memuat nomor WA Ayah/Ibu dari formulir profil awal mahasantri beserta nomor surat dan tautan verifikasi.',
          'Pengaturan penomoran surat resmi dan Format Penomoran Surat Izin dikelola sepenuhnya oleh Admin Operator / Super Admin; Pimpinan berfokus pada persetujuan substansi dan pengesahan dokumen.',
        ],
      },
      {
        number: '04.',
        title: 'Pengawasan Pembinaan Keagamaan, Disiplin, Jurnal & Pengesahan Kartu Hasil Evaluasi Akhir',
        menuPath: 'Menu Pembinaan Keagamaan · Kedisiplinan · Jurnal Pengasuhan · Ujian Akhir & Wisuda',
        summary:
          'Awasi capaian seluruh program keagamaan, putuskan tindak lanjut disiplin berat, verifikasi jurnal, dan sahkan Kartu Hasil Evaluasi Akhir secara serentak.',
        details: [
          'Menu Pembinaan Keagamaan (Tahfidz Al-Qur’an, Halaqah Tahsin & Kitab, dan Program Bahasa) dapat dipantau menyeluruh dalam mode baca-saja untuk melihat performa pembinaan tanpa mengganggu operasional harian pengampu.',
          'Pada menu Jurnal Pengasuhan, baca catatan pengasuhan rahasia lintas asrama dan klik Verifikasi Jurnal bila diperlukan.',
          'Pada menu Kedisiplinan & Prestasi, tinjau kronologi kasus dan tetapkan keputusan tindak lanjut pembinaan resmi.',
          'Pada menu Ujian Akhir & Wisuda, Mudir berwenang meninjau permohonan tanda tangan resmi dari mahasantri lalu mencentang satu atau banyak permohonan sekaligus untuk membubuhkan tanda tangan resmi secara serentak agar dokumen PDF Kartu Hasil Evaluasi Akhir langsung tersedia di akun mahasantri.',
        ],
      },
      {
        number: '05.',
        title: 'Pengumuman Publik, Monitoring Laporan & Database Alumni',
        menuPath: 'Menu Pengumuman · Monitoring & Laporan · Database & Alumni',
        summary:
          'Terbitkan pengumuman beranda utama, pantau grafik statistik eksekutif, serta akses pusat unduhan Excel Database & Alumni.',
        details: [
          'Pada menu Pengumuman, Pimpinan berwenang menerbitkan pengumuman bertarget Publik (otomatis tampil di halaman beranda utama SIMA’HAD) maupun pengumuman internal bagi seluruh civitas.',
          'Pada menu Monitoring & Laporan, pantau grafik statistik kehadiran lintas gedung/lantai dan distribusi fakultas, serta gunakan fitur Riwayat Presensi per Rentang Tanggal untuk mengunduh data presensi lengkap ke Excel.',
          'Pada menu Database & Alumni, unduh data terpadu mahasantri aktif, daftar alumni, dan rekap wisuda dalam format Excel sebagai pusat arsip kelembagaan.',
          'Unduhan Excel Database Minat & Bakat berisi sheet Rekap (jumlah mahasantri per cabang, terpisah Putra/Putri) serta satu sheet untuk setiap cabang yang dipilih mahasantri (mis. Futsal, Bulu Tangkis, Bahasa Arab, Quran 5 Juz), sehingga penjaringan potensi mahasantri per bidang lebih mudah.',
        ],
      },
    ],
  },
  {
    id: 'ADMIN',
    label: 'Panduan Administrator & Super Admin',
    shortLabel: 'Admin & Super Admin',
    audience: 'Administrator Operator & Super Admin UPT. Ma’had',
    scope: 'Verifikasi Akun & Alumni · Master Data · Asrama · Pengaturan Media · Backup Otomatis Ganda · Mode Pemeliharaan',
    intro:
      'Administrator Operator mengelola validitas master data, antrean verifikasi akun, penempatan asrama, kegiatan, dan administrasi surat. Super Admin memiliki kewenangan penuh tambahan untuk pengelolaan media website, kunci proteksi data permanen, penyimpanan cloud, serta pencadangan otomatis ganda.',
    steps: [
      {
        number: '01.',
        title: 'Verifikasi Antrean Daftar Akun (Satuan & Kolektif), Lupa Sandi & Manajemen Akun',
        menuPath: 'Menu Verifikasi Akun → Tab Verifikasi Pendaftaran & Tab Verifikasi Lupa Sandi · Pengaturan Sistem → Manajemen Akun & Hak Akses',
        summary:
          'Proses pengajuan akun baru satu per satu maupun sekaligus, koreksi NIM/email yang salah ketik, tangani reset sandi dengan kirim info WhatsApp, serta kelola seluruh akun pengurus.',
        details: [
          'Menu Verifikasi Akun memiliki tiga tab: Verifikasi Pendaftaran (akun baru), Verifikasi Lupa Sandi (permohonan reset kata sandi), dan Verifikasi Alumni (dibahas pada langkah 05). Angka kuning pada tiap tab menunjukkan jumlah yang menunggu; saring antrean dengan Menunggu / Diproses.',
          'Sebelum menyetujui, periksa NIM dan email pendaftar. Apabila salah ketik, klik Koreksi pada baris pendaftar, perbaiki NIM (username login) dan/atau email (dipakai untuk Masuk dengan Google), lalu klik Simpan Koreksi. NIM/email yang sudah dipakai akun lain akan ditolak sistem.',
          'Klik Setujui atau Tolak pada pendaftaran satuan. Untuk verifikasi kolektif, centang beberapa pendaftar (atau centang kotak di judul tabel untuk memilih semua yang menunggu), lalu klik Setujui Terpilih atau Tolak Terpilih dan konfirmasi. Pendaftar yang gagal diproses (mis. NIM bentrok) ditampilkan beserta alasannya, sedangkan pendaftar lainnya tetap diproses.',
          'Pada tab Verifikasi Lupa Sandi, periksa kecocokan akun pemohon, klik Atur Sandi Baru, masukkan kata sandi sementara minimal 8 karakter beserta catatan, lalu gunakan tombol Kirim Info via WhatsApp agar pesan resmi otomatis siap dikirim ke pengguna. Klik Tolak bila permohonan tidak valid.',
          'Untuk membuat akun pengurus secara langsung, buka Pengaturan Sistem → Manajemen Akun & Hak Akses → Tambah Akun Pengelola Baru, lalu isi Nama Lengkap, Jabatan/Peran (Mudir, Sekretaris, Pengasuh, Musyrif/ah, Mudabbir/ah, Admin Operator), Status Kepegawaian (ASN/Non-ASN), NIP/NIK/NIM, serta cakupan gedung atau lantai tugas.',
          'Gunakan tab Pengurus & Pimpinan, Mahasantri, atau Semua untuk menyaring, mengedit, maupun memeriksa status seluruh akun terdaftar.',
        ],
      },
      {
        number: '02.',
        title: 'Master Data Mahasantri, Edit Data (Koreksi NIM), Impor/Ekspor Excel-PDF & Kartu QR',
        menuPath: 'Menu Data Mahasantri',
        summary:
          'Tambah data satuan atau impor massal Excel dengan validasi otomatis, koreksi identitas mahasantri yang salah ketik, ekspor laporan biodata terpisah Putra/Putri, dan cetak Kartu QR.',
        details: [
          'Tambahkan mahasantri baru secara satuan melalui tombol Tambah Mahasantri, atau klik Impor Excel untuk mengunggah data angkatan baru secara massal (sistem menampilkan pratinjau validasi baris sebelum disimpan ke database).',
          'Gunakan tab Ma’had Putra / Ma’had Putri serta penyaring lantai, fakultas, status pembinaan, dan pencarian NIM/nama untuk menelusuri data dengan cepat.',
          'Klik tombol Ekspor Data untuk mengunduh biodata lengkap ke Excel atau PDF dengan pilihan Ma’had Putra, Ma’had Putri, atau Keduanya Terpisah per berkas/lembar serta filter lantai.',
          'Klik tombol Kartu QR pada baris mahasantri untuk mencetak atau mengunduh Kartu Identitas Mahasantri resmi ber-QR.',
          'Untuk memperbaiki data yang salah ketik, klik Detail pada baris mahasantri lalu klik Edit Data. NIM, nama lengkap, email, nomor HP, serta fakultas/prodi dapat diubah, lalu klik Simpan Perubahan.',
          'Apabila NIM diubah, NIM baru langsung menjadi username login (kata sandi tidak berubah) dan NIM lama tidak dapat dipakai lagi. Salinan NIM pada presensi, perizinan, dan catatan lain ikut diperbarui, mahasantri menerima notifikasi, dan perubahan tercatat pada Audit Log. Email baru juga langsung berlaku untuk Masuk dengan Google.',
        ],
        note: 'Edit Data hanya tersedia bagi Admin & Super Admin. Jenis kelamin dan kamar tidak diubah dari sini; gunakan Mutasi Kamar untuk memindahkan kamar.',
      },
      {
        number: '03.',
        title: 'Manajemen Asrama, Edit Sebaran Kamar, Inventaris Kamar, Mutasi Kamar, Laporan Fasilitas & Master Kegiatan Otomatis',
        menuPath: 'Menu Manajemen Asrama · Menu Jadwal Kegiatan',
        summary:
          'Kelola hunian Ma’had Putra & Putri, sesuaikan nomor kamar per lantai, proses mutasi kamar aman, tindak lanjuti kerusakan kamar, serta kelola 16+ kategori kegiatan dan jadwal presensi otomatis.',
        details: [
          'Pada menu Manajemen Asrama, pantau okupansi kamar pada tab Okupansi. Gunakan tombol Mutasi Kamar untuk memindahkan mahasantri ke kamar lain yang masih tersedia pada gedung sejenis kelamin (riwayat penempatan lama tetap tersimpan utuh).',
          'Untuk menyesuaikan nomor kamar dengan kondisi asrama, klik Edit Kamar pada judul lantai di Peta Okupansi Kamar. Ubah nomor kamar, klik Tambah Kamar untuk kamar baru (kapasitas 4), atau hapus kamar yang kosong, lalu klik Simpan Perubahan. Kamar otomatis diurutkan dari nomor kecil ke besar.',
          'Mengganti nomor kamar tidak memindahkan penghuni: mahasantri tetap di kamarnya dan nomor baru langsung tampil di profil, kartu, serta pilihan kamar formulir pendaftaran. Kamar berpenghuni tidak dapat dihapus, dan nomor kamar tidak boleh kembar dalam satu gedung.',
          'Setiap kartu kamar menampilkan inventarisnya (barang rusak diberi tanda kuning/merah). Klik Edit pada bagian Inventaris untuk menambah, mengubah jumlah atau kondisi (Baik, Rusak Ringan, Rusak Berat), dan menghapus barang. Centang Terapkan ke semua kamar di lantai ini bila isinya sama. Data inventaris dapat diunduh lewat tombol Unduh Inventaris (Excel) di tab Inventaris & Kerusakan atau di Pusat Unduhan Database: berisi Rekap, rincian Putra/Putri, dan daftar Perlu Perbaikan.',
          'Buka tab Laporan Fasilitas untuk memeriksa keluhan kerusakan inventaris kamar, melihat pratinjau foto bukti kerusakan, dan memperbarui status penanganannya.',
          'Pada menu Jadwal Kegiatan, tersedia 16 kategori kegiatan baku Ma’had dan Anda dapat menambah kategori baru. Ketika kegiatan dijadwalkan dengan tanggal & jam (WITA), sistem mengaktifkan status Berlangsung dan membuka sesi QR presensi secara otomatis saat waktu pelaksanaan tiba.',
        ],
      },
      {
        number: '04.',
        title: 'Tata Usaha Persuratan, Ujian Akhir & Wisuda, Database Alumni & Laporan',
        menuPath: 'Menu Administrasi Persuratan · Ujian Akhir & Wisuda · Database & Alumni · Monitoring & Laporan',
        summary:
          'Kelola tata usaha surat, nilai evaluasi akhir & data sertifikat wisuda, pusat unduhan Database & Alumni, pengumuman, dan laporan kehadiran.',
        details: [
          'Di menu Administrasi Persuratan, catat surat masuk, susun draf surat resmi & pembinaan atas persetujuan Pimpinan, isi/perbarui Nomor Surat Resmi melalui tombol Input Nomor, kirim surat pembinaan terbit ke WA Orang Tua, serta atur Format Penomoran Surat Izin Ma’had. (Keputusan persetujuan izin tetap berada pada Pengasuh & Pimpinan).',
          'Di menu Ujian Akhir & Wisuda, kelola daftar Komponen Evaluasi Akhir, isi nilai mahasantri secara langsung maupun melalui ekspor/impor template Excel (dengan penetapan status lulus otomatis ≥ 69,5, nilai rata-rata, dan predikat), serta ekspor berkas Excel landasan penerbitan sertifikat wisuda.',
          'Di menu Database & Alumni, gunakan pusat unduhan Excel terpadu untuk mengekspor master data mahasantri aktif, daftar alumni, dan rekap wisuda secara terstruktur. Unduhan Excel Minat & Bakat berisi sheet Rekap jumlah per cabang (Putra/Putri) ditambah satu sheet untuk setiap cabang yang dipilih (mis. Futsal, Bahasa Arab, Quran 5 Juz, Olahraga Lainnya) agar penjaringan minat & bakat mudah dilakukan.',
          'Di menu Pengumuman, terbitkan pengumuman Publik (tampil di halaman beranda) maupun internal, gunakan Monitoring & Laporan untuk grafik statistik kehadiran dan unduhan Riwayat Presensi per Rentang Tanggal ke Excel, serta pantau menu Audit Log (khusus Admin & Super Admin) untuk menelusuri seluruh jejak aktivitas dan perubahan data sistem.',
        ],
      },
      {
        number: '05.',
        title: 'Kontrol Akses Formulir Kelulusan & Verifikasi Alumni (Satuan & Kolektif)',
        menuPath: 'Menu Database & Alumni → Tab Kontrol Akses Kelulusan · Menu Verifikasi Akun → Tab Verifikasi Alumni',
        summary:
          'Buka/kunci akses Formulir Output Pembinaan, verifikasi kiriman mahasantri sebelum menjadi alumni, dan kembalikan mahasantri yang terlanjur menjadi alumni.',
        details: [
          'Buka Database & Alumni → tab Kontrol Akses Kelulusan. Buka akses per angkatan (Buka 1 Angkatan), per mahasantri terpilih (Buka Terpilih), atau per baris (Buka Akses Form). Setiap pembukaan akses meminta konfirmasi terlebih dahulu agar tidak terbuka karena salah klik.',
          'Untuk menutup kembali, gunakan Kunci Kembali (per baris), Kunci Terpilih, Kunci 1 Angkatan, atau Kunci Semua yang Terbuka untuk mengunci seluruh akses yang sedang terbuka sekaligus. Kolom status menandai mahasantri yang formulirnya sedang Menunggu Verifikasi.',
          'Formulir yang dikirim mahasantri masuk ke menu Verifikasi Akun → tab Verifikasi Alumni. Selama menunggu, mahasantri tetap aktif, tetap menempati kamar, dan masih dapat mengubah isian. Klik Lihat untuk memeriksa isi formulir (perbandingan capaian masuk vs lulus, prestasi, kontak).',
          'Klik Setujui untuk meresmikan kelulusan: akun berubah menjadi Alumni, kamar dilepas, dan data masuk ke Database Alumni. Klik Tolak (dapat disertai alasan) bila formulir terisi tidak sengaja atau mahasantri masih masa pembinaan: isian dibatalkan dan akses formulir dikunci kembali. Untuk verifikasi kolektif, centang beberapa formulir lalu klik Setujui Terpilih atau Tolak Terpilih.',
          'Apabila ada mahasantri yang terlanjur berstatus alumni padahal masih masa pembinaan, buka Database & Alumni → tab Database Alumni, klik Detail pada alumni tersebut, lalu klik Kembalikan ke Mahasantri Aktif. Mahasantri ditempatkan kembali di kamar lamanya bila masih tersedia; bila kamar sudah penuh, tempatkan melalui Mutasi Kamar.',
        ],
        note: 'Mahasantri hanya berubah menjadi alumni setelah formulirnya disetujui pada tab Verifikasi Alumni.',
      },
      {
        number: '06.',
        title: 'Identitas Resmi Lembaga & Pengelolaan Gambar Website (Khusus Super Admin)',
        superAdminOnly: true,
        menuPath: 'Menu Pengaturan Sistem → Tab Identitas & Logo Resmi · Tab Gambar Website',
        summary:
          'Perbarui profil lembaga, logo resmi, foto utama beranda, serta foto gedung Ma’had Putra dan Ma’had Putri.',
        details: [
          'Pada tab Identitas & Logo Resmi, perbarui Nama Aplikasi, Nama Unit, Perguruan Tinggi, Tagline, Alamat, Telepon, Email, Website, serta unggah Logo Resmi lembaga. (Tahun pembinaan pada halaman publik menyesuaikan otomatis mengikuti kalender akademik kampus).',
          'Khusus Super Admin: buka tab Gambar Website untuk mengganti Foto Banner Beranda Utama, Logo Institusi, serta Foto Gedung Ma’had Putra dan Ma’had Putri yang ditampilkan pada menu Manajemen Asrama.',
          'Perubahan identitas dan logo langsung tampil pada halaman beranda publik, sidebar portal, Kartu Mahasantri QR, kop Surat Izin & Surat Resmi A4, serta Kartu Hasil Evaluasi Akhir.',
        ],
      },
      {
        number: '07.',
        title: 'Penyimpanan Permanen, Kunci Proteksi & Pencadangan Otomatis Ganda (Khusus Super Admin)',
        superAdminOnly: true,
        menuPath: 'Menu Pengaturan Sistem → Tab Data Demonstrasi & Backup',
        summary:
          'Pastikan seluruh akun, foto profil, data pembinaan, dan media website tersimpan permanen di Cloud Firestore serta dicadangkan otomatis ke Google Drive.',
        details: [
          'Kartu Penyimpanan Permanen (Cloud Firestore): menampilkan status sinkronisasi otomatis server ke Cloud Firestore setiap ada perubahan data agar seluruh akun dan data tetap utuh meskipun aplikasi di-deploy ulang atau dikembangkan. Tersedia tombol Simpan ke Cloud Sekarang serta status Cadangan Otomatis Malam (Nightly Backup) ke folder server/Google Drive lembaga.',
          'Kartu Kunci Proteksi Akun, Data Pembinaan & Media Website: pastikan status tetap TERKUNCI AMAN agar akun Super Admin, seluruh akun pengguna, data pembinaan, logo, dan foto gedung terlindungi dari reset. Gunakan Unduh Backup JSON Lengkap atau Pulihkan dari Backup (.json / .json.gz) untuk arsip luring.',
          'Pencadangan Otomatis #1 (Firebase Cloud Firestore): menyalin perubahan data secara langsung saat masuk dengan akun Google, dilengkapi tombol Sinkronkan Penuh Sekarang.',
          'Pencadangan Otomatis #2 (Google Drive): klik Hubungkan Google Drive (dapat memilih akun Google lembaga maupun akun pengelola) untuk menyimpan salinan JSON lengkap otomatis ke folder SIMAHAD_Backup_Otomatis setiap ada perubahan data. Anda juga dapat menjeda/mengaktifkan cadangan otomatis, melihat riwayat berkas, memulihkan data dari berkas Drive, atau menghapus cadangan lama.',
          'Pembersihan Akun & Data Demonstrasi: apabila masih terdapat akun contoh bawaan, klik Hapus Semua Akun & Data Demo untuk membersihkan data contoh saja tanpa menyentuh akun resmi, data pembinaan, identitas lembaga, logo, maupun foto gedung.',
        ],
        note: 'Jangan menonaktifkan Kunci Proteksi Data kecuali saat benar-benar diperlukan oleh Super Admin, dan pastikan minimal salah satu cadangan cloud/Google Drive selalu aktif.',
      },
      {
        number: '08.',
        title: 'Mode Pemeliharaan saat Redeploy / Pembaruan Fitur (Khusus Super Admin)',
        superAdminOnly: true,
        menuPath: 'Menu Pengaturan Sistem → Tab Data Demonstrasi & Backup → Kartu Mode Pemeliharaan',
        summary:
          'Tutup sementara akses seluruh pengguna selain Super Admin agar tidak ada data yang diisi lalu hilang selama server berganti versi.',
        details: [
          'Umumkan jadwal pembaruan sebelumnya melalui menu Pengumuman (target Publik) agar mahasantri dan pengurus mengetahui waktunya.',
          'Buka Pengaturan Sistem → Data Demonstrasi & Backup, isi Pesan untuk pengguna (mis. "Sistem sedang diperbarui, silakan kembali pukul 22.00 WITA"), klik Aktifkan Mode Pemeliharaan lalu konfirmasi.',
          'Selama aktif, siapa pun yang membuka atau memuat ulang halaman mana pun (termasuk halaman login) di website atau aplikasi Android diarahkan ke beranda dan hanya melihat halaman "SIMA’HAD Sedang Diperbarui" (kecuali halaman cek keaslian surat lewat QR). Pengguna yang sedang masuk dialihkan ke halaman tersebut dalam ±1 menit; login, pendaftaran akun, dan lupa sandi ditutup. Hanya Super Admin yang dapat masuk dan menyimpan data.',
          'Untuk masuk sebagai Super Admin selama pemeliharaan, ketuk logo Ma’had di halaman pemberitahuan 5 kali berturut-turut, lalu masuk seperti biasa. Membuka alamat /login secara langsung atau memuat ulang halaman login akan kembali ke halaman pemberitahuan. Cara ini tidak ditampilkan di layar, jadi jangan dibagikan kepada pengguna lain.',
          'Tunggu 1–2 menit, klik Unduh Backup JSON Lengkap dan Simpan ke Cloud Sekarang, lalu lakukan redeploy. Status Mode Pemeliharaan tetap berlaku setelah redeploy, sehingga pengguna tidak dapat masuk sebelum Anda selesai memeriksa.',
          'Setelah fitur baru diperiksa, klik Selesai — Nonaktifkan Mode Pemeliharaan. Pengguna yang masih membuka aplikasi otomatis kembali ke portal dalam ±30 detik tanpa login ulang. Setiap pengaktifan/penonaktifan tercatat di Audit Log.',
        ],
        note: 'Selama bilah kuning "Mode Pemeliharaan AKTIF" tampil di portal Super Admin, pengguna lain belum dapat masuk. Jangan lupa menonaktifkannya setelah pemeriksaan selesai.',
      },
    ],
  },
];

export function getDefaultRoleGuideId(role?: SystemRole | null): RoleGuideId {
  switch (role) {
    case 'MAHASANTRI':
      return 'MAHASANTRI';
    case 'MUDABBIR':
      return 'MUDABBIR';
    case 'PENGASUH':
      return 'PENGASUH';
    case 'PIMPINAN':
      return 'PIMPINAN';
    case 'ADMIN_OPERATOR':
    case 'SUPER_ADMIN':
      return 'ADMIN';
    default:
      return 'UMUM';
  }
}

/** Panduan yang tampil di menu Panduan beranda publik (tanpa panduan Admin & Super Admin). */
export const PUBLIC_GUIDE_IDS: readonly RoleGuideId[] = ['UMUM', 'MAHASANTRI', 'MUDABBIR', 'PENGASUH', 'PIMPINAN'];

export function getPublicRoleGuides(groups: RoleGuideGroup[] = ROLE_GUIDES): RoleGuideGroup[] {
  return groups.filter((g) => PUBLIC_GUIDE_IDS.includes(g.id));
}

/**
 * Langkah "Akses & Umum" yang masih berguna setelah login (ubah sandi, navigasi & notifikasi,
 * verifikasi surat QR). Langkah login, pendaftaran, dan beranda publik hanya untuk sebelum login.
 */
export const ACCOUNT_GENERAL_STEP_NUMBERS: readonly string[] = ['03.', '04.', '05.'];

export interface PersonalGuideCategory {
  id: string;
  title: string;
  description: string;
  steps: GuideStep[];
}

export interface PersonalGuide {
  label: string;
  audience: string;
  intro: string;
  categories: PersonalGuideCategory[];
}

function renumberSteps(steps: GuideStep[]): GuideStep[] {
  return steps.map((step, idx) => ({ ...step, number: `${String(idx + 1).padStart(2, '0')}.` }));
}

/**
 * Panduan di dalam akun: hanya panduan peran pengguna, dengan kategori "Umum" di awal.
 * Admin Operator tidak melihat langkah khusus Super Admin; Alumni hanya melihat kategori Umum.
 */
export function buildPersonalGuide(
  role: SystemRole | null | undefined,
  groups: RoleGuideGroup[] = ROLE_GUIDES
): PersonalGuide {
  const umum = groups.find((g) => g.id === 'UMUM');
  const generalSteps = renumberSteps(
    (umum?.steps ?? []).filter((s) => ACCOUNT_GENERAL_STEP_NUMBERS.includes(s.number))
  );
  const categories: PersonalGuideCategory[] = [
    {
      id: 'UMUM',
      title: 'Umum',
      description: 'Kata sandi, navigasi portal & notifikasi, serta verifikasi keaslian surat — berlaku untuk semua pengguna.',
      steps: generalSteps,
    },
  ];

  const roleGuideId = getDefaultRoleGuideId(role);
  const roleGroup = roleGuideId === 'UMUM' ? null : groups.find((g) => g.id === roleGuideId) ?? null;
  if (roleGroup) {
    const roleSteps = roleGroup.steps.filter((s) => role === 'SUPER_ADMIN' || !s.superAdminOnly);
    categories.push({
      id: roleGroup.id,
      title: role === 'ADMIN_OPERATOR' ? 'Panduan Administrator' : role === 'SUPER_ADMIN' ? 'Panduan Super Admin' : roleGroup.label,
      description: roleGroup.scope,
      steps: renumberSteps(roleSteps),
    });
  }

  const label =
    role === 'ADMIN_OPERATOR'
      ? 'Panduan Administrator'
      : role === 'SUPER_ADMIN'
        ? 'Panduan Super Admin'
        : roleGroup?.label ?? 'Panduan Alumni & Pengguna Umum';

  return {
    label,
    audience: roleGroup?.audience ?? 'Alumni & Pengguna SIMA’HAD',
    intro: roleGroup?.intro ?? umum?.intro ?? '',
    categories,
  };
}

export function countTotalGuideSteps(groups: RoleGuideGroup[] = ROLE_GUIDES): number {
  return groups.reduce((sum, group) => sum + group.steps.length, 0);
}

export function filterRoleGuideSteps(
  groups: RoleGuideGroup[],
  rawQuery: string
): GuideSearchMatch[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const tokens = query.split(/\s+/).filter(Boolean);
  const matches: GuideSearchMatch[] = [];

  for (const group of groups) {
    for (const step of group.steps) {
      const searchable = [
        group.label,
        group.shortLabel,
        group.audience,
        group.scope,
        step.number,
        step.title,
        step.menuPath,
        step.summary,
        ...step.details,
        step.note ?? '',
      ]
        .join(' ')
        .toLowerCase();

      if (tokens.every((token) => searchable.includes(token))) {
        matches.push({
          groupId: group.id,
          groupLabel: group.label,
          groupShortLabel: group.shortLabel,
          audience: group.audience,
          step,
        });
      }
    }
  }

  return matches;
}
