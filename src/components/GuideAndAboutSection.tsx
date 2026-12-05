import React, { useState } from 'react';
import {
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GraduationCap,
  KeyRound,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';

export interface GuideStep {
  number: string;
  title: string;
  menuPath: string;
  summary: string;
  details: string[];
  note?: string;
}

export interface RoleGuideGroup {
  id: 'UMUM' | 'MAHASANTRI' | 'MUDABBIR' | 'PENGASUH_PIMPINAN' | 'ADMIN';
  label: string;
  shortLabel: string;
  audience: string;
  scope: string;
  intro: string;
  icon: React.ComponentType<{ className?: string }>;
  steps: GuideStep[];
}

export interface AppDeveloper {
  index: string;
  initials: string;
  name: string;
  role: string;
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
    label: 'Akses Akun & Alur Umum',
    shortLabel: 'Akses Akun',
    audience: 'Seluruh Civitas UPT. Ma’had Al-Jami’ah',
    scope: 'Portal Login Terpadu · Deteksi Peran Otomatis',
    intro:
      'SIMA’HAD menerapkan satu pintu autentikasi terpadu. Peran dan tampilan dashboard pengguna ditentukan secara otomatis berdasarkan data resmi yang terdaftar di database lembaga.',
    icon: KeyRound,
    steps: [
      {
        number: '01.',
        title: 'Masuk ke Portal SIMA’HAD (Login Terpadu)',
        menuPath: 'Halaman Beranda → Tombol Login',
        summary: 'Gunakan NIP, NIK/Nomor Identitas, NIM, alamat email terdaftar, atau akun Google resmi untuk masuk ke portal sesuai peran Anda.',
        details: [
          'Klik tombol Login di sudut kanan atas beranda atau pada bagian utama halaman.',
          'Mudir, Sekretaris, dan Pengasuh (ASN) dapat langsung masuk menggunakan NIP terdaftar beserta kata sandi.',
          'Pengasuh (Non-ASN), Musyrif, Musyrifah, serta Mudabbir/Mudabbirah dapat masuk menggunakan NIP, NIK, NIDN, ID Pengurus, atau alamat email terdaftar.',
          'Mahasantri masuk menggunakan NIM atau alamat email terdaftar; Administrator & Super Admin juga dapat menggunakan tombol Masuk dengan Google.',
          'Setelah verifikasi berhasil, sistem secara otomatis mengarahkan Anda ke dashboard sesuai hak akses masing-masing.',
        ],
        note: 'Pastikan Anda selalu keluar (Keluar) dari sistem apabila menggunakan perangkat bersama.',
      },
      {
        number: '02.',
        title: 'Pendaftaran Akun Baru bagi Pengguna Belum Terdaftar',
        menuPath: 'Halaman Login → Tab Daftar Akun',
        summary: 'Pengguna baru dapat mengajukan pembuatan akun secara mandiri yang otomatis diteruskan ke antrean verifikasi Admin.',
        details: [
          'Buka halaman Login lalu pilih tab Daftar Akun.',
          'Pilih peran yang diajukan (Mahasantri, Mudabbir/ah, Pengasuh, atau Staf), lalu lengkapi identitas diri, NIM/NIP, nomor HP/WhatsApp aktif, email, gedung asrama (Ma’had Putra atau Ma’had Putri), dan kata sandi baru.',
          'Kirim formulir pendaftaran dan simpan Kode Tiket yang ditampilkan sistem sebagai bukti pengajuan.',
          'Pengajuan otomatis masuk ke menu Verifikasi Akun Administrator. Setelah disetujui, akun langsung aktif dan Admin dapat mengirim konfirmasi melalui WhatsApp.',
        ],
      },
      {
        number: '03.',
        title: 'Pemulihan Kata Sandi (Lupa Sandi)',
        menuPath: 'Halaman Login → Tab Lupa Sandi',
        summary: 'Ajukan permintaan atur ulang kata sandi resmi apabila lupa kredensial masuk.',
        details: [
          'Pada halaman Login, pilih tab Lupa Sandi.',
          'Masukkan NIP, Nomor Identitas, NIM, atau email terdaftar beserta nomor WhatsApp aktif dan alasan singkat permintaan pemulihan.',
          'Tiket permintaan otomatis diterima Administrator UPT. Ma’had untuk diverifikasi dan diberikan kata sandi sementara resmi melalui WhatsApp.',
        ],
      },
    ],
  },
  {
    id: 'MAHASANTRI',
    label: 'Panduan Mahasantri',
    shortLabel: 'Mahasantri',
    audience: 'Mahasantri Ma’had Putra & Ma’had Putri',
    scope: 'Data Pribadi, Presensi QR, Perizinan, Persuratan & LHPM',
    intro:
      'Portal Mahasantri dirancang ringkas untuk kebutuhan harian di asrama, mulai dari pembaruan biodata, pemindaian QR presensi kegiatan, pengajuan izin, hingga mengunduh surat resmi dan nilai pembinaan.',
    icon: GraduationCap,
    steps: [
      {
        number: '01.',
        title: 'Melengkapi & Memperbarui Profil Mahasantri',
        menuPath: 'Menu Profil Saya (Sidebar Kiri Bawah / Pojok Kanan Atas)',
        summary: 'Periksa dan perbarui identitas lengkap pada empat tab terstruktur serta ubah foto profil akun.',
        details: [
          'Buka halaman Profil Saya untuk melihat 4 kelompok data: Informasi Umum, Domisili, Orang Tua, dan Wali.',
          'Gunakan tab Edit apabila terdapat perubahan data seperti nomor HP, alamat domisili, atau kontak orang tua/wali, lalu klik Simpan Perubahan.',
          'Klik ikon kamera pada foto profil untuk mengganti pas foto akun Anda, atau klik Kartu Mahasantri & QR untuk mencetak maupun mengunduh kartu identitas resmi.',
        ],
      },
      {
        number: '02.',
        title: 'Melakukan Presensi Digital via QR Code Dinamis',
        menuPath: 'Menu Presensi QR Digital',
        summary: 'Pindai QR kegiatan yang ditampilkan Mudabbir/Mudabbirah atau Pengasuh pada saat kegiatan berlangsung.',
        details: [
          'Saat kegiatan pembinaan dibuka, masuk ke menu Presensi QR Digital atau klik tombol Pindai QR Presensi di dashboard.',
          'Arahkan kamera perangkat ke QR Code yang ditampilkan oleh pembina lantai/pengasuh, atau masukkan token presensi apabila kamera terkendala.',
          'Status kehadiran (Hadir atau Terlambat) tercatat otomatis dengan stempel waktu WITA (Asia/Makassar).',
          'Jika terjadi kendala teknis saat pemindaian, ajukan Koreksi Presensi disertai keterangan agar dapat diverifikasi pembina.',
        ],
        note: 'QR Code presensi diperbarui otomatis setiap 20 menit dan hanya berlaku pada sesi kegiatan yang sedang aktif.',
      },
      {
        number: '03.',
        title: 'Mengajukan Perizinan & Lampiran Bukti Pendukung',
        menuPath: 'Menu Perizinan',
        summary: 'Ajukan izin secara digital, pilih Pengasuh/Musyrif(ah) tujuan untuk izin lebih dari 24 jam, dan terima Surat Izin elektronik bertanda tangan.',
        details: [
          'Klik tombol Ajukan Izin Digital, pilih jenis izin (Izin Keluar, Izin Menginap, Izin Pulang, Izin Sakit, atau Izin Kepentingan Akademik).',
          'Isi tujuan, alasan, kontak aktif, rentang waktu, serta unggah lampiran bukti pendukung (foto surat sakit/surat tugas/PDF, opsional maks. 1 MB).',
          'Untuk izin lebih dari 24 jam atau menginap, pilih Pengasuh/Musyrif(ah) sesuai asrama Anda pada kolom Ditujukan kepada. Beliau dapat menyetujui, menolak, atau merekomendasikannya kepada Mudir/Sekretaris.',
          'Setelah disetujui, Surat Izin elektronik bernomor Ma’had langsung muncul pada detail izin (tombol Lihat Surat Izin) dan dapat diunduh dalam format PDF.',
        ],
        note: 'Pengajuan izin wajib dikirim maksimal 3 jam sebelum waktu keberangkatan agar pembina sempat melakukan verifikasi.',
      },
      {
        number: '04.',
        title: 'Permohonan Surat Resmi & Pemantauan Nilai LHPM',
        menuPath: 'Menu Administrasi Surat & Menu Evaluasi / LHPM',
        summary: 'Ajukan surat keterangan tinggal asrama dan unduh dokumen PDF resmi berkop UPT. Ma’had serta arsip nilai lintas semester.',
        details: [
          'Pada menu Administrasi Surat, klik Ajukan Surat Keterangan, pilih jenis surat keterangan yang dibutuhkan, dan isi keperluannya. Surat peringatan yang ditujukan kepada Anda juga tampil di menu ini.',
          'Setelah surat berstatus Diterbitkan oleh Admin/Pimpinan, klik Pratinjau untuk melihat dokumen A4 resmi atau Unduh PDF untuk mencetak.',
          'Pada menu Evaluasi & LHPM, gunakan filter periode untuk melihat rincian skor pembinaan serta riwayat lintas semester yang telah dipublikasikan lembaga.',
        ],
      },
      {
        number: '05.',
        title: 'Mengisi Mutaba’ah Yaumiyah & Memantau Capaian Keagamaan',
        menuPath: 'Menu Pembinaan & Presensi → Pembinaan Keagamaan (tab Mutaba’ah, Tahfidz, Halaqah, Program Bahasa)',
        summary: 'Catat amalan harian secara mandiri dan pantau progres hafalan, halaqah, serta setoran mufradat Anda.',
        details: [
          'Buka menu Pembinaan Keagamaan (tab Mutaba’ah Yaumiyah terbuka otomatis), tandai setiap salat wajib (Berjamaah, Sendiri, Terlewat, atau Udzur), isi jumlah halaman tilawah, lalu centang amalan sunnah yang dikerjakan dan klik Simpan.',
          'Lembar mutaba’ah dapat diisi atau diperbaiki untuk hari ini dan dua hari sebelumnya. Menyimpan ulang akan meminta peninjauan ulang dari pembina.',
          'Tab Tahfidz Al-Qur’an menampilkan peta 30 juz, total hafalan, capaian target periode, dan riwayat setoran yang disimak musyrif/mudabbir.',
          'Tab Halaqah dan Program Bahasa menampilkan kehadiran, nilai pertemuan, level bahasa, serta jumlah kosakata yang telah disetor pekan ini.',
        ],
        note: 'Isi mutaba’ah dengan jujur — lembar ini adalah sarana muhasabah dan menjadi acuan pembina saat menyusun LHPM.',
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
      'Mudabbir dan Mudabbirah berperan sebagai ujung tombak pendampingan harian di tiap lantai asrama dengan hak akses yang terkunci otomatis pada wilayah lantai binaannya.',
    icon: Users,
    steps: [
      {
        number: '01.',
        title: 'Membuka Sesi & Menampilkan QR Presensi Lantai Binaan',
        menuPath: 'Menu Presensi QR Digital',
        summary: 'Buka sesi presensi kegiatan khusus untuk mahasantri pada lantai penugasan Anda.',
        details: [
          'Masuk ke menu Presensi QR Digital dan pilih kegiatan pembinaan yang akan dilaksanakan.',
          'Sistem secara otomatis mengunci cakupan QR pada lantai asrama tempat Anda bertugas.',
          'Tampilkan QR Code di layar agar mahasantri binaan dapat memindai. Token akan berotasi otomatis setiap 20 menit untuk menjaga validitas kehadiran.',
          'Setelah kegiatan berakhir, klik Tutup Sesi agar sistem merekap otomatis status kehadiran mahasantri binaan.',
        ],
      },
      {
        number: '02.',
        title: 'Pemantauan Perizinan & Pengisian Jurnal Pengasuhan',
        menuPath: 'Menu Perizinan & Menu Jurnal Pengasuhan',
        summary: 'Pantau izin mahasantri di lantai Anda, konfirmasi kepulangan, serta catat perkembangan harian.',
        details: [
          'Izin tidak lagi diverifikasi Mudabbir/Mudabbirah. Anda menerima pemberitahuan setiap kali izin mahasantri di lantai Anda disetujui; setelah mahasantri kembali, buka menu Perizinan lalu klik Konfirmasi Sudah Kembali.',
          'Gunakan menu Jurnal Pengasuhan untuk mencatat agenda pembinaan, kehadiran halaqah, kondisi kamar, dan catatan khusus mahasantri.',
        ],
      },
      {
        number: '03.',
        title: 'Pencatatan Kedisiplinan, Prestasi & Laporan Fasilitas Kamar',
        menuPath: 'Menu Kedisiplinan & Prestasi · Menu Manajemen Asrama',
        summary: 'Laporkan pelanggaran tata tertib, prestasi mahasantri, serta kerusakan inventaris kamar secara tertib.',
        details: [
          'Catat pelanggaran beserta poin tata tertib atau prestasi keagamaan/akademik mahasantri pada menu Kedisiplinan & Prestasi.',
          'Apabila terdapat fasilitas kamar yang rusak (lampu, kran air, kunci, kipas, dsb.), masuk ke Manajemen Asrama lalu klik Lapor Fasilitas agar segera ditindaklanjuti pengelola.',
        ],
      },
      {
        number: '04.',
        title: 'Menyimak Setoran Hafalan, Mufradat & Meninjau Mutaba’ah',
        menuPath: 'Menu Pembinaan Keagamaan → tab Tahfidz · Program Bahasa · Mutaba’ah',
        summary: 'Catat setoran hafalan dan kosakata mahasantri binaan, lalu beri paraf pada lembar mutaba’ah harian mereka.',
        details: [
          'Buka menu Pembinaan Keagamaan, pada tab Tahfidz Al-Qur’an klik Catat Setoran, pilih mahasantri, jenis setoran (ziyadah/murajaah), surah dan rentang ayat, lalu isi nilai kelancaran dan tajwid. Predikat dihitung otomatis.',
          'Pada tab Program Bahasa, catat setoran mufradat/vocabulary harian atau pelanggaran zona wajib berbahasa.',
          'Pada tab Mutaba’ah Yaumiyah, pilih tanggal untuk melihat siapa yang belum mengisi, lalu klik Tinjau untuk memberi paraf dan catatan yang dikirim sebagai notifikasi kepada mahasantri.',
          'Catatan yang keliru dapat dibatalkan oleh pencatatnya dalam 24 jam; setelah itu hanya Admin yang dapat membatalkan.',
        ],
      },
    ],
  },
  {
    id: 'PENGASUH_PIMPINAN',
    label: 'Panduan Pengasuh (Musyrif/ah) & Pimpinan',
    shortLabel: 'Pengasuh & Pimpinan',
    audience: 'Musyrif/Musyrifah, Pengasuh, Kepala & Sekretaris UPT. Ma’had',
    scope: 'Pengawasan Pembinaan Menyeluruh & Executive Dashboard',
    intro:
      'Musyrif/Musyrifah dan Pengasuh mengelola pembinaan lintas lantai pada Ma’had Putra dan Ma’had Putri, sedangkan Pimpinan memantau capaian kelembagaan, persetujuan strategis, dan laporan eksekutif.',
    icon: UserCheck,
    steps: [
      {
        number: '01.',
        title: 'Penyediaan QR Presensi Cakupan Menyeluruh (Khusus Pengasuh & Musyrif/ah)',
        menuPath: 'Menu Presensi QR Digital',
        summary: 'Pengasuh dan Musyrif/Musyrifah dapat membuka sesi QR Presensi yang berlaku untuk seluruh mahasantri.',
        details: [
          'Pada menu Presensi QR Digital, pilih cakupan Seluruh Mahasantri (Ma’had Putra & Ma’had Putri) atau lantai tertentu saat menyelenggarakan kegiatan gabungan seperti kajian kitab atau apel bersama.',
          'Akun Pimpinan difokuskan pada pemantauan eksekutif, evaluasi, dan laporan sehingga menu pembuatan QR Presensi tidak ditampilkan pada portal Pimpinan.',
        ],
      },
      {
        number: '02.',
        title: 'Persetujuan Perizinan, Surat Resmi & Evaluasi LHPM',
        menuPath: 'Menu Perizinan · Administrasi Surat · Evaluasi & LHPM',
        summary: 'Berikan persetujuan final pada alur izin, terbitkan surat resmi, dan finalisasi penilaian pembinaan.',
        details: [
          'Pengasuh/Musyrif(ah) yang dipilih mahasantri dapat menyetujui, menolak, atau merekomendasikan izin lebih dari 24 jam kepada Mudir/Sekretaris; cukup salah satu Pimpinan yang memutuskan. Saat menyetujui, pilih tanda tangan QR Code atau tanda tangan asli (unggah di menu Profil).',
          'Pada menu Evaluasi & LHPM, isi nilai berdasarkan rubrik indikator berbobot 100%, verifikasi hasilnya, kemudian publikasikan agar mahasantri dapat mengunduh LHPM.',
          'Pada menu Administrasi Surat, buat surat resmi pembinaan (SP-1/SP-2/SP-3, permohonan evaluasi KIP Kuliah, keterangan, dan lainnya) lengkap dengan tujuan surat. Isi nomor surat dari Kampus secara manual saat menerbitkan. Format nomor Surat Izin Ma’had diatur pada tab Surat Izin Ma’had.',
        ],
      },
      {
        number: '03.',
        title: 'Monitoring Capaian & Ekspor Laporan Eksekutif',
        menuPath: 'Menu Dashboard · Monitoring & Laporan · Audit Log',
        summary: 'Pantau grafik okupansi asrama, persentase kehadiran per lantai, serta unduh laporan PDF dan Excel.',
        details: [
          'Gunakan Dashboard utama untuk melihat ringkasan jumlah mahasantri aktif, hunian Ma’had Putra dan Ma’had Putri, serta distribusi kehadiran.',
          'Buka menu Monitoring & Laporan untuk menyaring data per gedung/lantai dan mengekspor laporan rekap resmi ke format PDF atau Excel.',
        ],
      },
      {
        number: '04.',
        title: 'Membentuk Halaqah Tahsin/Kitab & Menetapkan Level Bahasa',
        menuPath: 'Menu Pembinaan Keagamaan → tab Halaqah · Program Bahasa · Menu Evaluasi & LHPM',
        summary: 'Kelola kelompok halaqah beserta pengampunya, tetapkan level bahasa mahasantri, dan gunakan rekap keagamaan saat menilai LHPM.',
        details: [
          'Buka menu Pembinaan Keagamaan, pada tab Halaqah Tahsin & Kitab klik Bentuk Halaqah, pilih program (Tahsin atau Kajian Kitab), materi/kitab, pengampu, jadwal, dan anggota dari asrama yang sama.',
          'Pengampu atau Pengasuh asrama terkait mencatat setiap pertemuan: materi, kehadiran, dan nilai per anggota. Rekap kehadiran dan rata-rata nilai tersusun otomatis.',
          'Pada tab Program Bahasa, klik Atur Level untuk menetapkan level Mubtadi’, Mutawassith, atau Mutaqaddim bagi Bahasa Arab maupun Inggris.',
          'Saat mengisi nilai di Evaluasi & LHPM, panel Acuan capaian pembinaan keagamaan menampilkan hafalan, halaqah, mutaba’ah, dan mufradat mahasantri tersebut sebagai dasar penilaian.',
        ],
        note: 'Akun Pimpinan dapat melihat seluruh rekap Pembinaan Keagamaan tanpa mengubah data.',
      },
    ],
  },
  {
    id: 'ADMIN',
    label: 'Panduan Administrator & Super Admin',
    shortLabel: 'Admin & Super Admin',
    audience: 'Administrator Operator & Super Admin UPT. Ma’had',
    scope: 'Kendali Penuh Sistem, Master Data, Verifikasi Akun & Pengaturan Media',
    intro:
      'Administrator bertugas menjaga validitas master data mahasantri, tata kelola gedung asrama, verifikasi akun baru, dan kelancaran administrasi. Super Admin memiliki kewenangan tambahan untuk pengaturan inti sistem dan gambar website.',
    icon: ShieldCheck,
    steps: [
      {
        number: '01.',
        title: 'Verifikasi Antrean Daftar Akun, Lupa Sandi & Pembuatan Akun Pengurus',
        menuPath: 'Menu Verifikasi Akun · Pengaturan Sistem → Akun & RBAC',
        summary: 'Kelola akun pengurus (Mudir, Sekretaris, Pengasuh, Musyrif/ah, Mudabbir/ah) serta kirim info aktivasi/reset sandi langsung via WhatsApp.',
        details: [
          'Buka menu Verifikasi Akun untuk memeriksa pengajuan akun baru dan permohonan Lupa Sandi, lalu gunakan tombol Kirim Info via WhatsApp setelah menyetujui atau menetapkan sandi sementara.',
          'Untuk membuat akun pengurus secara langsung, buka Pengaturan Sistem → Akun & RBAC → Tambah Akun Pengelola Baru, lalu isi Nama Lengkap, Jabatan, Status Kepegawaian (ASN/Non-ASN), dan NIP/NIM/NIK.',
        ],
      },
      {
        number: '02.',
        title: 'Pengelolaan Data Mahasantri, Kartu QR, Asrama & Fasilitas',
        menuPath: 'Menu Data Mahasantri & Menu Manajemen Asrama',
        summary: 'Kelola biodata mahasantri, cetak Kartu Mahasantri & QR, impor Excel, mutasi kamar, serta laporan kerusakan.',
        details: [
          'Tambahkan mahasantri satu per satu atau gunakan Impor Excel untuk angkatan baru, serta klik Kartu QR pada daftar mahasantri untuk mencetak atau mengunduh Kartu Identitas resmi.',
          'Kelola struktur lantai dan kamar pada dua gedung resmi (Ma’had Putra dan Ma’had Putri), termasuk Mutasi Kamar dan tindak lanjut laporan fasilitas kamar.',
        ],
      },
      {
        number: '03.',
        title: 'Perlindungan Data Permanen, Backup JSON, Sinkronisasi Cloud & Gambar Website',
        menuPath: 'Menu Pengaturan Sistem → Gambar Website & Database / Backup',
        summary: 'Kunci akun dan data pembinaan, unduh/pulihkan cadangan JSON, sinkronkan ke Firebase Cloud, serta kelola aset visual lembaga (Super Admin).',
        details: [
          'Khusus Super Admin: tab Database & Backup menyediakan Kunci Proteksi Data Permanen (melindungi Super Admin, seluruh akun, data pembinaan, serta logo/gambar), Unduh & Pulihkan Backup JSON penuh, serta Sinkronisasi Firebase Firestore.',
          'Tab Gambar Website memungkinkan Super Admin mengganti Banner Beranda, Logo Institusi, Foto Ma’had Putra, dan Foto Ma’had Putri secara aman.',
        ],
      },
    ],
  },
];

export function ApplicationGuideContent({ compact = false }: { compact?: boolean }) {
  const [activeRoleId, setActiveRoleId] = useState<RoleGuideGroup['id']>('UMUM');
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({
    'UMUM-01.': true,
    'MAHASANTRI-01.': true,
    'MUDABBIR-01.': true,
    'PENGASUH_PIMPINAN-01.': true,
    'ADMIN-01.': true,
  });

  const activeGuide = ROLE_GUIDES.find((g) => g.id === activeRoleId) ?? ROLE_GUIDES[0];

  const isStepOpen = (stepNumber: string) => Boolean(expandedSteps[`${activeGuide.id}-${stepNumber}`]);

  const toggleStep = (stepNumber: string) => {
    const key = `${activeGuide.id}-${stepNumber}`;
    setExpandedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allExpanded = activeGuide.steps.every((s) => isStepOpen(s.number));

  const toggleAllSteps = () => {
    const nextValue = !allExpanded;
    setExpandedSteps((prev) => {
      const updated = { ...prev };
      for (const step of activeGuide.steps) {
        updated[`${activeGuide.id}-${step.number}`] = nextValue;
      }
      return updated;
    });
  };

  return (
    <div className="space-y-6">
      {/* Interactive Role Selector */}
      <div
        role="tablist"
        aria-label="Pilih peran panduan penggunaan aplikasi"
        className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-xl"
      >
        {ROLE_GUIDES.map((group) => {
          const Icon = group.icon;
          const isActive = group.id === activeGuide.id;
          return (
            <button
              key={group.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveRoleId(group.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#005F99] text-white shadow-sm'
                  : 'text-[#475569] hover:text-[#093F69] hover:bg-white/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{compact ? group.shortLabel : group.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Role Overview + Expand/Collapse Control */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B]">
              <span className="font-semibold text-[#0075BA]">{activeGuide.audience}</span>
              <span aria-hidden="true">·</span>
              <span>{activeGuide.scope}</span>
            </div>
            <h3 className="text-base sm:text-lg font-bold text-[#093F69]">{activeGuide.label}</h3>
            <p className="text-sm text-[#475569] leading-relaxed max-w-3xl">{activeGuide.intro}</p>
          </div>
          <button
            type="button"
            onClick={toggleAllSteps}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {allExpanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Tutup Semua Langkah</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Buka Semua Langkah</span>
              </>
            )}
          </button>
        </div>

        {/* Step-by-Step Accordion List */}
        <div className="divide-y divide-slate-200">
          {activeGuide.steps.map((step) => {
            const open = isStepOpen(step.number);
            return (
              <div key={step.number} className="bg-white">
                <button
                  type="button"
                  onClick={() => toggleStep(step.number)}
                  aria-expanded={open}
                  className="w-full px-6 py-4 text-left flex items-start justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <span className="text-sm font-mono font-bold text-[#005F99] tabular-nums pt-0.5 shrink-0">
                      {step.number}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm sm:text-base font-semibold text-[#1E293B]">{step.title}</p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                        <span className="font-medium text-[#0075BA]">{step.menuPath}</span>
                        <span aria-hidden="true">·</span>
                        <span>{step.summary}</span>
                      </div>
                    </div>
                  </div>
                  <span className="mt-1 text-slate-400 shrink-0" aria-hidden="true">
                    {open ? <ChevronUp className="w-4 h-4 text-[#005F99]" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>

                {open && (
                  <div className="px-6 pb-5 pt-1 pl-14 sm:pl-16 space-y-3">
                    <ol className="space-y-2 text-sm text-[#334155] leading-relaxed list-decimal pl-5">
                      {step.details.map((line, idx) => (
                        <li key={idx} className="pl-1">
                          {line}
                        </li>
                      ))}
                    </ol>
                    {step.note && (
                      <p className="text-xs text-[#475569] bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                        <strong className="text-[#093F69]">Catatan Penting:</strong> {step.note}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function AboutApplicationContent({
  appName = 'SIMA’HAD',
  fullName = 'Sistem Informasi Ma’had Al-Jami’ah UIN Kendari',
  unitName = 'UPT. Ma’had Al-Jami’ah',
  parentInstitution = 'Universitas Islam Negeri Kendari',
  website = 'mahad.uinkendari.ac.id',
  activeCoachingYear = '2025/2026',
}: {
  appName?: string;
  fullName?: string;
  unitName?: string;
  parentInstitution?: string;
  website?: string;
  activeCoachingYear?: string;
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Institutional Description & Scope */}
      <div className="lg:col-span-7 space-y-6">
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[#0075BA]">Profil &amp; Tujuan Sistem</p>
          <h3 className="text-xl sm:text-2xl font-bold text-[#093F69] tracking-tight">
            {fullName} ({appName})
          </h3>
          <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
            <strong>{appName}</strong> adalah aplikasi web terintegrasi yang dirancang khusus untuk mendukung tata kelola pembinaan nonakademik, keagamaan, pengasuhan berasrama, dan layanan administrasi mahasantri pada <strong>{unitName} {parentInstitution}</strong>.
          </p>
          <p className="text-sm text-[#475569] leading-relaxed">
            Melalui satu portal berbasis hak akses (RBAC), aplikasi ini menghubungkan Mahasantri, Mudabbir/Mudabbirah, Musyrif/Musyrifah, Pengasuh, Pimpinan, dan Administrator dalam mengelola hunian <strong>Ma’had Putra</strong> dan <strong>Ma’had Putri</strong>, presensi QR Code dinamis, perizinan berjenjang, catatan kedisiplinan dan prestasi, penerbitan surat resmi A4, hingga publikasi Laporan Hasil Pembinaan Mahasantri (LHPM).
          </p>
          <p className="text-sm text-[#475569] leading-relaxed">
            Sistem ini dibangun sebagai instrumen pendukung resmi kehidupan berasrama (bukan pengganti SIAKAD akademik) dengan mengutamakan ketertiban dokumentasi, transparansi layanan, jejak audit permanen, serta perlindungan privasi data civitas Ma’had.
          </p>
        </div>

        {/* Structured Institutional Specification Grid (Zero Pills, Hairline Dividers) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-5 border-t border-slate-200 text-sm">
          <div className="space-y-0.5">
            <p className="text-xs text-[#64748B]">Unit Penyelenggara</p>
            <p className="font-semibold text-[#093F69]">{unitName}</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-[#64748B]">Perguruan Tinggi</p>
            <p className="font-semibold text-[#093F69]">{parentInstitution}</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-[#64748B]">Cakupan Asrama</p>
            <p className="font-semibold text-[#093F69]">Ma’had Putra &amp; Ma’had Putri</p>
          </div>
          <div className="space-y-0.5">
            <p className="text-xs text-[#64748B]">Periode &amp; Zona Waktu</p>
            <p className="font-semibold text-[#093F69] tabular-nums">
              TA {activeCoachingYear} · WITA (Asia/Makassar)
            </p>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-[#0075BA]" />
            <span>Terintegrasi dengan portal kelembagaan</span>
          </span>
          <a
            href={`https://${website}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#005F99] hover:text-[#0075BA] hover:underline"
          >
            <span>{website}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Right: Official Creators & Developers Card */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 bg-gradient-to-r from-[#093F69] to-[#005F99] text-white space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#EDC72A]">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Kredit &amp; Tim Pengembangan</span>
          </div>
          <h3 className="text-base font-bold">Pembuat &amp; Pengembang Aplikasi</h3>
          <p className="text-xs text-sky-100/85">
            Tim perancang dan pengembang {appName} {unitName} UIN Kendari.
          </p>
        </div>

        <ol className="divide-y divide-slate-200">
          {APP_DEVELOPERS.map((dev) => (
            <li key={dev.index} className="px-6 py-4 flex items-center gap-4">
              <div
                aria-hidden="true"
                className="w-10 h-10 rounded-lg bg-[#093F69]/5 border border-slate-200 text-[#093F69] font-bold text-xs flex items-center justify-center shrink-0"
              >
                {dev.initials}
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-mono font-bold text-[#0075BA] tabular-nums shrink-0">
                    {dev.index}
                  </span>
                  <p className="text-sm font-semibold text-[#1E293B]">{dev.name}</p>
                </div>
                <p className="text-xs font-medium text-[#64748B] pl-6">{dev.role}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200">
          <p className="text-xs text-[#64748B] leading-relaxed">
            Dikembangkan untuk mendukung transformasi digital layanan pembinaan, pengasuhan, dan administrasi {unitName} {parentInstitution}.
          </p>
        </div>
      </div>
    </div>
  );
}
