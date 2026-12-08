import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Building2,
  ClipboardCheck,
  ExternalLink,
  FileCheck2,
  LogIn,
  Mail,
  MapPin,
  Phone,
  QrCode,
  Users,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { InstitutionLogo } from '../components/UiPrimitives';
import { AboutApplicationContent, ApplicationGuideContent } from '../components/GuideAndAboutSection';
import { formatDateWita } from '../lib/domainLogic';
import { DEFAULT_HERO_BANNER_URL } from '../lib/mahadDormitoryCatalog';

const SERVICE_ITEMS = [
  {
    index: '01.',
    title: 'Presensi QR Code Dinamis',
    desc: 'Token acak bertanda tangan kriptografis pada server dengan rotasi otomatis 20 menit dan penguncian wilayah lantai penugasan.',
    icon: QrCode,
  },
  {
    index: '02.',
    title: 'Tata Kelola Asrama Hierarkis',
    desc: 'Pemetaan terstruktur gedung, lantai, kamar, kapasitas hunian, riwayat mutasi kamar, serta pelaporan kondisi inventaris.',
    icon: Building2,
  },
  {
    index: '03.',
    title: 'Perizinan & Persuratan Digital',
    desc: 'Alur verifikasi berjenjang dari Mudabbir/Mudabbirah hingga Pengasuh dan Pimpinan, terintegrasi dengan status presensi kegiatan.',
    icon: FileCheck2,
  },
  {
    index: '04.',
    title: 'Evaluasi & LHPM Terukur',
    desc: 'Penilaian indikator pembinaan nonakademik berbasis rubrik berbobot 100% dengan dokumen cetak A4 dan ekspor PDF resmi.',
    icon: ClipboardCheck,
  },
];

export default function LandingPage() {
  const { publicOverview, user } = useSimahad();
  const navigate = useNavigate();

  const inst = publicOverview?.institution || {
    appName: 'SIMA’HAD',
    fullName: 'Sistem Informasi Ma’had Al-Jami’ah UIN Kendari',
    unitName: 'UPT. Ma’had Al-Jami’ah',
    parentInstitution: 'Universitas Islam Negeri Kendari',
    tagline: 'Integrasi Digital Pembinaan dan Pengasuhan Mahasantri',
    address: 'Jl. Sultan Qaimuddin No. 17, Baruga, Kota Kendari, Sulawesi Tenggara 93116',
    phone: '(0401) 3193710',
    email: 'mahad@iainkendari.ac.id',
    website: 'mahad.uinkendari.ac.id',
    logoDataUrl: null,
    heroBannerDataUrl: null,
    activeCoachingYear: '2025/2026',
    activePeriod: 'Semester Ganjil 2025/2026',
  };

  const announcements = publicOverview?.publicAnnouncements ?? [];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col">
      {/* Top Bar Contract: 3 exact zones with official mahad.uinkendari.ac.id gold bottom line */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b-2 border-[#EDC72A]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <InstitutionLogo logoDataUrl={inst.logoDataUrl} size="sm" />
            <span className="font-display text-lg font-bold tracking-tight text-[#005F99] whitespace-nowrap shrink-0">
              {inst.appName}
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#1E293B]" aria-label="Navigasi Utama">
            <a href="#layanan" className="hover:text-[#005F99] transition-colors whitespace-nowrap shrink-0">
              Layanan
            </a>
            <a href="#panduan" className="hover:text-[#005F99] transition-colors whitespace-nowrap shrink-0">
              Panduan
            </a>
            <a href="#pengumuman" className="hover:text-[#005F99] transition-colors whitespace-nowrap shrink-0">
              Pengumuman
            </a>
            <a href="#tentang" className="hover:text-[#005F99] transition-colors whitespace-nowrap shrink-0">
              Tentang
            </a>
            <a
              href={`https://${inst.website || 'mahad.uinkendari.ac.id'}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#005F99] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Web Resmi Ma’had</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigate(user ? '/app' : '/login')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>{user ? 'Buka Dashboard' : 'Login'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section: Official mahad.uinkendari.ac.id Deep-to-Ocean Blue Gradient Banner */}
      <section className="bg-gradient-to-br from-[#093F69] via-[#055A92] to-[#0075BA] text-white">
        <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <p className="text-xs font-semibold text-[#EDC72A] tracking-wide">
                {inst.unitName} · {inst.parentInstitution}
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-white leading-[1.15]">
                {inst.tagline}
              </h1>
              <p className="text-base text-sky-100/90 leading-relaxed max-w-xl">
                {inst.fullName} ({inst.appName}) adalah sistem informasi pendukung pembinaan nonakademik, keagamaan, pengasuhan berasrama, presensi digital, kedisiplinan, dan evaluasi karakter bagi mahasantri penerima Beasiswa KIP Kuliah di lingkungan {inst.parentInstitution}.
              </p>
            </div>

            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate(user ? '/app' : '/login')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#005F99] bg-white rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap"
                >
                  <span>{user ? 'Masuk ke Dashboard' : 'Login'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="#panduan"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-transparent border border-white/70 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Panduan Penggunaan
                </a>
              </div>

              <div className="pt-5 border-t border-white/20 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-4 gap-y-1.5 text-xs text-sky-100/85">
                <span>Tahun Pembinaan {inst.activeCoachingYear}</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span>{inst.activePeriod}</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span>Zona Waktu WITA (Asia/Makassar)</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] lg:min-h-[400px] rounded-xl overflow-hidden border border-white/20 bg-[#093F69]">
              <img
                src={inst.heroBannerDataUrl || DEFAULT_HERO_BANNER_URL}
                alt="Kompleks Asrama UPT. Ma’had Al-Jami’ah UIN Kendari"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#093F69]/90 via-[#093F69]/25 to-transparent flex items-end p-6">
                <div className="text-white space-y-1">
                  <p className="text-xs font-medium text-[#EDC72A]">Portal Terintegrasi Kelembagaan</p>
                  <p className="text-sm font-semibold">
                    Sistem Pendukung Pembinaan Karakter &amp; Kehidupan Berasrama
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section id="layanan" className="max-w-7xl mx-auto w-full px-6 py-16">
        <div className="max-w-2xl space-y-2 mb-10">
          <p className="text-xs font-semibold text-[#0075BA]">Layanan Digital Terpadu</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
            Ruang Lingkup Pengelolaan Pembinaan
          </h2>
          <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
            <span className="h-1 w-8 rounded-full bg-[#1A9343]" />
            <span className="h-1 w-8 rounded-full bg-[#EDC72A]" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {SERVICE_ITEMS.map((item) => (
            <div key={item.index} className="space-y-3 pt-4 border-t border-slate-200">
              <p className="text-xs font-mono font-bold text-[#005F99]">{item.index}</p>
              <h3 className="text-base font-semibold text-[#005F99]">{item.title}</h3>
              <p className="text-sm text-[#64748B] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* Institutional Scope & Privacy Note */}
        <div className="mt-12 bg-gradient-to-r from-[#093F69] via-[#055A92] to-[#0075BA] text-white rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4 max-w-3xl">
            <div className="w-10 h-10 rounded-lg bg-white/10 text-[#EDC72A] flex items-center justify-center shrink-0 mt-0.5">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold">Catatan Akademik &amp; Perlindungan Privasi</h3>
              <p className="text-sm text-sky-100/90 leading-relaxed">
                SIMA’HAD bukan pengganti SIAKAD UIN Kendari. Seluruh data pribadi mahasantri, perizinan, dan catatan pengasuhan dilindungi dengan prinsip akses minimal sesuai peran pada database lembaga.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate(user ? '/app' : '/login')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#093F69] bg-[#EDC72A] rounded-lg hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{user ? 'Buka Dashboard' : 'Login Sistem'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Detailed Application Usage Guide Section */}
      <section id="panduan" className="scroll-mt-16 bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto w-full px-6 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#0075BA]">Petunjuk Operasional Sistem</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
                Panduan Penggunaan Aplikasi
              </h2>
              <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
                <span className="h-1 w-8 rounded-full bg-[#1A9343]" />
                <span className="h-1 w-8 rounded-full bg-[#EDC72A]" />
              </div>
            </div>
            <p className="text-xs text-[#64748B] max-w-sm sm:text-right">
              Pilih kategori peran di bawah untuk membaca langkah penggunaan setiap fitur SIMA’HAD secara rinci.
            </p>
          </div>

          <ApplicationGuideContent />
        </div>
      </section>

      {/* Public Announcements */}
      <section id="pengumuman" className="max-w-7xl mx-auto w-full px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#0075BA]">Informasi Resmi Lembaga</p>
            <h2 className="text-2xl font-bold text-[#093F69] tracking-tight">Pengumuman Publik</h2>
            <div className="flex items-center gap-0.5 pt-0.5" aria-hidden="true">
              <span className="h-1 w-8 rounded-full bg-[#1A9343]" />
              <span className="h-1 w-8 rounded-full bg-[#EDC72A]" />
            </div>
          </div>
          <p className="text-xs text-[#64748B]">Pembaruan informasi umum UPT. Ma’had Al-Jami’ah</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {announcements.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#64748B]">
              Belum ada pengumuman publik yang diterbitkan saat ini.
            </div>
          ) : (
            announcements.map((ann) => (
              <article key={ann.id} className="p-6 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <span className="font-semibold text-[#0075BA]">{ann.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDateWita(ann.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ann.createdByName}</span>
                </div>
                <h3 className="text-base font-semibold text-[#1E293B]">{ann.title}</h3>
                <p className="text-sm text-[#64748B] leading-relaxed max-w-4xl">{ann.content}</p>
              </article>
            ))
          )}
        </div>
      </section>

      {/* About Application & Creators Section */}
      <section id="tentang" className="bg-white border-t border-slate-200">
        <div className="max-w-7xl mx-auto w-full px-6 py-16">
          <div className="max-w-2xl space-y-2 mb-10">
            <p className="text-xs font-semibold text-[#0075BA]">Tentang Aplikasi</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
              Tentang SIMA’HAD &amp; Tim Pengembang
            </h2>
            <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
              <span className="h-1 w-8 rounded-full bg-[#1A9343]" />
              <span className="h-1 w-8 rounded-full bg-[#EDC72A]" />
            </div>
          </div>

          <AboutApplicationContent
            appName={inst.appName}
            fullName={inst.fullName}
            unitName={inst.unitName}
            parentInstitution={inst.parentInstitution}
            website={inst.website || 'mahad.uinkendari.ac.id'}
            activeCoachingYear={inst.activeCoachingYear}
          />
        </div>
      </section>

      {/* Help & Institutional Contact + Footer */}
      <footer id="bantuan" className="mt-auto bg-[#093F69] text-slate-300 border-t border-[#005F99]">
        <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <InstitutionLogo logoDataUrl={inst.logoDataUrl} size="md" />
              <div>
                <p className="font-display text-base font-bold text-white">{inst.appName}</p>
                <p className="text-xs text-slate-400">{inst.unitName} · {inst.parentInstitution}</p>
              </div>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">
              Platform terpadu untuk digitalisasi administrasi, pengasuhan berasrama, presensi kegiatan, serta evaluasi karakter mahasantri.
            </p>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Kontak Bantuan Administrasi</h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#EDC72A] mt-0.5 shrink-0" />
                <span>{inst.address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#EDC72A] shrink-0" />
                <span className="tabular-nums">{inst.phone}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#EDC72A] shrink-0" />
                <span>{inst.email}</span>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-white">Jam Layanan Sekretariat</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Senin – Kamis: 08:00 – 16:00 WITA
              <br />
              Jumat: 08:00 – 16:30 WITA
            </p>
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#EDC72A] hover:underline w-fit"
              >
                <Users className="w-4 h-4" />
                Masuk ke Sistem
              </button>
              <a
                href={`https://${inst.website || 'mahad.uinkendari.ac.id'}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-sky-200 hover:text-white hover:underline w-fit"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {inst.website || 'mahad.uinkendari.ac.id'}
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span>© {new Date().getFullYear()} {inst.unitName} — {inst.parentInstitution}.</span>
            <span>Format Waktu: 24 Jam · Asia/Makassar (WITA)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
