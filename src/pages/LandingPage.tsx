import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Clock,
  ExternalLink,
  LogIn,
  Mail,
  MapPin,
  Menu,
  Phone,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { InstitutionLogo } from '../components/UiPrimitives';
import { AboutApplicationContent, ApplicationGuideContent } from '../components/GuideAndAboutSection';
import { MahadProfileSection } from '../components/MahadProfileSection';
import { buildPublicGovernanceDirectory } from '../lib/mahadProfile';
import { formatDateWita } from '../lib/domainLogic';
import {
  computeAutomaticAcademicTerm,
  getDefaultPublicDormitoryShowcase,
} from '../lib/landingShowcase';
import type { Announcement } from '../types/simahad';

type LandingViewMode = 'BERANDA' | 'PROFIL' | 'PANDUAN' | 'TENTANG';

const SECTION_NAV_LINKS = [
  { id: 'layanan', label: 'Layanan' },
  { id: 'pengumuman', label: 'Pengumuman' },
] as const;

const SERVICE_ITEMS = [
  {
    index: '01.',
    title: 'Presensi QR Code Dinamis',
    desc: 'Token acak bertanda tangan kriptografis pada server dengan rotasi otomatis 20 menit dan penguncian wilayah lantai penugasan.',
  },
  {
    index: '02.',
    title: 'Tata Kelola Asrama Putra & Putri',
    desc: 'Pemetaan terstruktur gedung, lantai, kamar, kapasitas hunian, riwayat mutasi kamar, serta pelaporan kondisi inventaris fasilitas.',
  },
  {
    index: '03.',
    title: 'Perizinan & Persuratan Resmi Ber-QR',
    desc: 'Alur verifikasi berjenjang dari Mudabbir/Mudabbirah hingga Pengasuh dan Pimpinan, lengkap dengan penerbitan surat resmi A4 ber-QR verifikasi.',
  },
  {
    index: '04.',
    title: 'Evaluasi Akhir & Pengesahan Mudir',
    desc: 'Penilaian komponen evaluasi akhir pembinaan, standar kelulusan terukur, serta penerbitan Kartu Hasil Evaluasi Akhir bertanda tangan resmi Mudir.',
  },
] as const;

export default function LandingPage() {
  const { publicOverview, user } = useSimahad();
  // Tombol unduh APK disembunyikan bila halaman sudah dibuka dari dalam aplikasi (mode standalone)
  const [isStandaloneApp] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches
  );
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<LandingViewMode>('BERANDA');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<Announcement | null>(null);

  const autoAcademicTerm = useMemo(() => computeAutomaticAcademicTerm(), []);

  const inst = publicOverview?.institution || {
    appName: 'SIMA’HAD',
    fullName: 'Sistem Informasi Ma’had Al-Jami’ah UIN Kendari',
    unitName: 'UPT. Ma’had Al-Jami’ah',
    parentInstitution: 'Universitas Islam Negeri Kendari',
    tagline: 'Integrasi Digital Pembinaan dan Pengasuhan Mahasantri',
    leaderName: 'Dr. H. Muh. Ikhsan, M.Ag.',
    leaderTitle: 'Kepala UPT. Ma’had Al-Jami’ah',
    address: 'Jl. Sultan Qaimuddin No. 17, Baruga, Kota Kendari, Sulawesi Tenggara 93116',
    phone: '(0401) 3193710',
    email: 'mahad@iainkendari.ac.id',
    website: 'mahad.uinkendari.ac.id',
    logoDataUrl: null,
    heroBannerDataUrl: null,
    activeCoachingYear: autoAcademicTerm.coachingYear,
    activePeriod: autoAcademicTerm.periodLabel,
  };

  const governance = useMemo(
    () =>
      publicOverview?.publicGovernance ??
      buildPublicGovernanceDirectory({
        leaderName: inst.leaderName || 'Dr. H. Muh. Ikhsan, M.Ag.',
        leaderTitle: inst.leaderTitle || 'Kepala UPT. Ma’had Al-Jami’ah',
        unitName: inst.unitName,
      }),
    [publicOverview?.publicGovernance, inst.leaderName, inst.leaderTitle, inst.unitName]
  );

  const announcements = publicOverview?.publicAnnouncements ?? [];
  const leadAnnouncement = announcements[0] ?? null;
  const archiveAnnouncements = announcements.slice(1);

  const dormitories = useMemo(
    () =>
      publicOverview?.publicDormitories && publicOverview.publicDormitories.length > 0
        ? publicOverview.publicDormitories
        : getDefaultPublicDormitoryShowcase(),
    [publicOverview?.publicDormitories]
  );

  const totalFloors = useMemo(
    () => dormitories.reduce((sum, d) => sum + d.floorCount, 0),
    [dormitories]
  );
  const totalRooms = useMemo(
    () => dormitories.reduce((sum, d) => sum + d.roomCount, 0),
    [dormitories]
  );
  const totalCapacity = useMemo(
    () => dormitories.reduce((sum, d) => sum + d.totalCapacity, 0),
    [dormitories]
  );

  const customHeroSrc = useMemo(() => {
    const raw = (inst.heroBannerDataUrl || '').trim();
    return raw.length > 0 ? raw : null;
  }, [inst.heroBannerDataUrl]);

  useEffect(() => {
    setHeroImageFailed(false);
  }, [customHeroSrc]);

  useEffect(() => {
    if (!selectedAnnouncement) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedAnnouncement(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedAnnouncement]);

  function openSectionOnHome(sectionId: string) {
    setMobileMenuOpen(false);
    if (viewMode !== 'BERANDA') {
      setViewMode('BERANDA');
      window.setTimeout(() => {
        const target = document.getElementById(sectionId);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }
    const target = document.getElementById(sectionId);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openTabView(nextMode: LandingViewMode) {
    setMobileMenuOpen(false);
    setViewMode(nextMode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col">
      {/* Top Bar Contract: Exactly 3 zones (single-line wordmark, 5 nav items, 1 primary action) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b-2 border-[#EDC72A]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => openTabView('BERANDA')}
            className="flex items-center gap-3 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-md text-left"
          >
            <InstitutionLogo logoDataUrl={inst.logoDataUrl} size="sm" />
            <span className="font-display text-lg font-bold tracking-tight text-[#093F69] whitespace-nowrap shrink-0">
              {inst.appName}
            </span>
          </button>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#334155]"
            aria-label="Navigasi Utama"
          >
            <button
              type="button"
              onClick={() => openTabView('PROFIL')}
              aria-current={viewMode === 'PROFIL' ? 'page' : undefined}
              className={`py-1 border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs ${
                viewMode === 'PROFIL'
                  ? 'border-[#005F99] text-[#093F69] font-semibold'
                  : 'border-transparent hover:border-[#005F99] hover:text-[#093F69]'
              }`}
            >
              Profil
            </button>
            {SECTION_NAV_LINKS.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => openSectionOnHome(link.id)}
                className="py-1 border-b-2 border-transparent hover:border-[#005F99] hover:text-[#093F69] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs"
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => openTabView('PANDUAN')}
              aria-current={viewMode === 'PANDUAN' ? 'page' : undefined}
              className={`py-1 border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs ${
                viewMode === 'PANDUAN'
                  ? 'border-[#005F99] text-[#093F69] font-semibold'
                  : 'border-transparent hover:border-[#005F99] hover:text-[#093F69]'
              }`}
            >
              Panduan
            </button>
            <button
              type="button"
              onClick={() => openTabView('TENTANG')}
              aria-current={viewMode === 'TENTANG' ? 'page' : undefined}
              className={`py-1 border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs ${
                viewMode === 'TENTANG'
                  ? 'border-[#005F99] text-[#093F69] font-semibold'
                  : 'border-transparent hover:border-[#005F99] hover:text-[#093F69]'
              }`}
            >
              Tentang
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {!isStandaloneApp && (
              <a
                href="/unduh/android"
                aria-label="Unduh Aplikasi Android"
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-semibold text-[#005F99] bg-white border border-[#005F99] rounded-lg hover:bg-sky-50 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#005F99]"
              >
                <Smartphone className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Unduh Aplikasi Android</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => navigate(user ? '/app' : '/login')}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#093F69] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#005F99]"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>{user ? 'Buka Dashboard' : 'Masuk Sistem'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-landing-nav"
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 text-[#093F69] hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99]"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Compact Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-landing-nav"
            aria-label="Navigasi Mobile"
            className="md:hidden bg-white border-t border-slate-200 px-6 py-4"
          >
            <ul className="divide-y divide-slate-100">
              <li>
                <button
                  type="button"
                  onClick={() => openTabView('PROFIL')}
                  className={`w-full flex items-center justify-between py-3 min-h-[44px] text-sm font-semibold transition-colors ${
                    viewMode === 'PROFIL' ? 'text-[#005F99]' : 'text-[#093F69] hover:text-[#005F99]'
                  }`}
                >
                  <span>Profil</span>
                  <ArrowRight className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                </button>
              </li>
              {SECTION_NAV_LINKS.map((link) => (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => openSectionOnHome(link.id)}
                    className="w-full flex items-center justify-between py-3 min-h-[44px] text-sm font-semibold text-[#093F69] hover:text-[#005F99] transition-colors"
                  >
                    <span>{link.label}</span>
                    <ArrowRight className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => openTabView('PANDUAN')}
                  className={`w-full flex items-center justify-between py-3 min-h-[44px] text-sm font-semibold transition-colors ${
                    viewMode === 'PANDUAN' ? 'text-[#005F99]' : 'text-[#093F69] hover:text-[#005F99]'
                  }`}
                >
                  <span>Panduan</span>
                  <ArrowRight className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => openTabView('TENTANG')}
                  className={`w-full flex items-center justify-between py-3 min-h-[44px] text-sm font-semibold transition-colors ${
                    viewMode === 'TENTANG' ? 'text-[#005F99]' : 'text-[#093F69] hover:text-[#005F99]'
                  }`}
                >
                  <span>Tentang</span>
                  <ArrowRight className="w-4 h-4 text-[#64748B]" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </nav>
        )}
      </header>

      <main className="flex-1">
        {viewMode === 'BERANDA' && (
          <>
            {/* Hero Section: Single Dominant Homepage Photograph + Editorial Institutional Introduction */}
            <section className="bg-gradient-to-br from-[#093F69] via-[#074E82] to-[#005F99] text-white border-b border-[#093F69]">
              <div className="max-w-7xl mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                {/* Editorial Narrative & Primary Action */}
                <div className="lg:col-span-6 flex flex-col justify-between gap-8">
                  <div className="space-y-5">
                    <p className="inline-flex items-center gap-2.5 text-[13px] font-semibold text-[#F4D654] tracking-wide">
                      <span className="h-[2px] w-6 bg-[#EDC72A] shrink-0" aria-hidden="true" />
                      <span>
                        {inst.unitName} · {inst.parentInstitution}
                      </span>
                    </p>
                    <h1 className="font-display text-[clamp(2.15rem,3.6vw,3.3rem)] font-bold tracking-tight text-white leading-[1.12] max-w-2xl">
                      {inst.tagline}
                    </h1>
                    <p className="text-base text-sky-100/90 leading-relaxed max-w-xl">
                      {inst.fullName} ({inst.appName}) adalah portal resmi pembinaan nonakademik, keagamaan, pengasuhan berasrama, presensi QR dinamis, perizinan, dan evaluasi akhir mahasantri di lingkungan {inst.parentInstitution}.
                    </p>
                  </div>

                  <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3.5">
                      <button
                        type="button"
                        onClick={() => navigate(user ? '/app' : '/login')}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-[#093F69] bg-white rounded-lg hover:bg-sky-50 transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDC72A]"
                      >
                        <span>{user ? 'Buka Dashboard' : 'Masuk ke Portal SIMA’HAD'}</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openSectionOnHome('informasi')}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-white bg-transparent border border-white/55 rounded-lg hover:bg-white/10 transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDC72A]"
                      >
                        <span>Informasi Umum</span>
                      </button>
                    </div>

                    {/* Quiet Automatic Academic Year Line (No Time Format) */}
                    <div className="pt-5 border-t border-white/20 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-sky-100/90">
                      <span className="font-semibold text-white tabular-nums">
                        Tahun Pembinaan {autoAcademicTerm.coachingYear}
                      </span>
                      <span className="hidden sm:inline text-white/40" aria-hidden="true">·</span>
                      <span>{autoAcademicTerm.periodLabel}</span>
                    </div>
                  </div>
                </div>

                {/* Single Dominant Homepage Visual Anchor — Strictly Single Uploaded Image, Zero Secondary Background Image */}
                <div className="lg:col-span-6">
                  <figure className="relative h-full min-h-[290px] sm:min-h-[360px] lg:min-h-[420px] rounded-xl overflow-hidden border border-white/20 bg-[#073355] shadow-2xl shadow-[#041A2E]/35">
                    {!publicOverview ? (
                      <div
                        aria-label="Memuat tampilan beranda lembaga"
                        className="w-full h-full bg-gradient-to-br from-[#073355] via-[#093F69] to-[#005F99] flex flex-col items-center justify-center p-8 text-center"
                      >
                        <Building2 className="w-10 h-10 text-[#EDC72A]/80 mb-3" aria-hidden="true" />
                        <p className="font-display text-lg font-bold text-white/90">{inst.unitName}</p>
                      </div>
                    ) : customHeroSrc && !heroImageFailed ? (
                      <img
                        key={customHeroSrc.slice(0, 64)}
                        src={customHeroSrc}
                        alt="Dokumentasi Resmi UPT. Ma’had Al-Jami’ah UIN Kendari"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImageFailed(true)}
                        className="w-full h-full object-cover block"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#073355] via-[#093F69] to-[#005F99] flex flex-col items-center justify-center p-8 text-center">
                        <Building2 className="w-12 h-12 text-[#EDC72A] mb-3" aria-hidden="true" />
                        <p className="font-display text-xl font-bold text-white">{inst.unitName}</p>
                        <p className="text-xs text-sky-100/80 mt-1">{inst.parentInstitution}</p>
                      </div>
                    )}

                    <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#041D33]/92 via-[#062947]/65 to-transparent p-6 pt-20">
                      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-white">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#F4D654]">
                            {customHeroSrc
                              ? 'Dokumentasi Resmi Lembaga'
                              : 'Lingkungan Pembinaan Berasrama'}
                          </p>
                          <p className="text-sm font-semibold leading-snug text-white">
                            Sistem Pendukung Pembinaan Karakter &amp; Kehidupan Berasrama
                          </p>
                        </div>
                        <span className="text-xs font-mono text-sky-100/90 tabular-nums whitespace-nowrap shrink-0">
                          {inst.appName} · UIN Kendari
                        </span>
                      </div>
                    </figcaption>
                  </figure>
                </div>
              </div>
            </section>

            {/* General Institutional Information Section (Clean Typographic Overview — Zero Extra Images) */}
            <section id="informasi" className="scroll-mt-16 bg-[#F8FAFC]">
              <div className="max-w-7xl mx-auto w-full px-6 py-16 lg:py-20 space-y-12">
                {/* Section Heading */}
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                  <div className="max-w-2xl space-y-2.5">
                    <p className="text-xs font-semibold text-[#0075BA] tracking-wide">
                      Informasi Umum Kelembagaan
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
                      Ringkasan Operasional &amp; Fasilitas Ma’had
                    </h2>
                    <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
                      <span className="h-0.5 w-10 bg-[#093F69]" />
                      <span className="h-0.5 w-10 bg-[#EDC72A]" />
                    </div>
                  </div>
                  <p className="text-sm text-[#475569] max-w-md lg:text-right leading-relaxed">
                    Gambaran umum penyelenggaraan pembinaan berasrama, kapasitas hunian, serta jadwal layanan administrasi {inst.unitName}.
                  </p>
                </div>

                {/* 3-Column Focused Institutional Key Facts Strip (Hairline Divided, Tabular Figures) */}
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-0 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 sm:divide-x sm:divide-slate-200">
                  <div className="space-y-1.5 sm:pr-6">
                    <dt className="text-xs font-medium text-[#64748B]">Tahun Pembinaan Aktif</dt>
                    <dd className="font-mono text-xl font-bold text-[#093F69] tabular-nums">
                      {autoAcademicTerm.coachingYear}
                    </dd>
                    <p className="text-xs text-[#475569]">{autoAcademicTerm.periodLabel}</p>
                  </div>
                  <div className="space-y-1.5 sm:px-6">
                    <dt className="text-xs font-medium text-[#64748B]">Kompleks Asrama</dt>
                    <dd className="font-mono text-xl font-bold text-[#093F69] tabular-nums">
                      {dormitories.length} Gedung Utama
                    </dd>
                    <p className="text-xs text-[#475569]">Ma’had Putra &amp; Ma’had Putri</p>
                  </div>
                  <div className="space-y-1.5 sm:pl-6">
                    <dt className="text-xs font-medium text-[#64748B]">Kapasitas Hunian</dt>
                    <dd className="font-mono text-xl font-bold text-[#093F69] tabular-nums">
                      {totalRooms} Kamar Aktif
                    </dd>
                    <p className="text-xs text-[#475569] tabular-nums">
                      {totalFloors} Lantai · Daya Tampung {totalCapacity} Mahasantri
                    </p>
                  </div>
                </dl>

                {/* 2-Column General Information Ledger: Dormitory Summary + Secretariat & Access Info */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                  {/* Left Column: Structured Dormitory Specifications (Pure Text, Zero Images) */}
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#0075BA]">
                        Struktur Hunian Berasrama
                      </p>
                      <h3 className="font-display text-xl font-bold text-[#093F69]">
                        Data Ringkas Gedung Ma’had Putra &amp; Putri
                      </h3>
                      <p className="text-sm text-[#475569] leading-relaxed">
                        Lingkungan hunian terpisah yang dikelola secara terstruktur oleh Pengasuh, Musyrif/Musyrifah, dan Mudabbir/Mudabbirah pada masing-masing lantai.
                      </p>
                    </div>

                    <div className="divide-y divide-slate-200 border-t border-slate-200">
                      {dormitories.map((dorm, idx) => (
                        <div
                          key={dorm.id}
                          className="py-5 first:pt-5 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                              <span className="font-mono font-semibold text-[#005F99] tabular-nums">
                                {String(idx + 1).padStart(2, '0')}.
                              </span>
                              <span className="font-semibold text-[#093F69]">
                                {dorm.category === 'PUTRA'
                                  ? 'Asrama Mahasantri Putra'
                                  : 'Asrama Mahasantri Putri'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">Kode {dorm.code}</span>
                            </div>
                            <p className="font-display text-lg font-bold text-[#093F69]">
                              {dorm.name}
                            </p>
                            <p className="text-xs text-[#475569] leading-relaxed">
                              {dorm.addressNote ||
                                `Kompleks Ma’had Al-Jami’ah UIN Kendari — ${dorm.name}`}
                            </p>
                          </div>

                          <dl className="grid grid-cols-3 gap-4 sm:gap-5 shrink-0 sm:text-right pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                            <div>
                              <dt className="text-[11px] text-[#64748B]">Lantai</dt>
                              <dd className="font-mono text-base font-semibold text-[#093F69] tabular-nums">
                                {dorm.floorCount}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[11px] text-[#64748B]">Kamar</dt>
                              <dd className="font-mono text-base font-semibold text-[#093F69] tabular-nums">
                                {dorm.roomCount}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[11px] text-[#64748B]">Kapasitas</dt>
                              <dd className="font-mono text-base font-semibold text-[#093F69] tabular-nums">
                                {dorm.totalCapacity}
                              </dd>
                            </div>
                          </dl>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right Column: Secretariat Information & Official Institutional Contact */}
                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-5">
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#0075BA]">
                          Sekretariat &amp; Layanan Informasi
                        </p>
                        <h3 className="font-display text-xl font-bold text-[#093F69]">
                          Kontak &amp; Jam Operasional
                        </h3>
                      </div>

                      <dl className="divide-y divide-slate-200 border-t border-slate-200 text-sm">
                        <div className="py-3.5 flex items-start gap-3">
                          <MapPin className="w-4 h-4 text-[#005F99] mt-0.5 shrink-0" aria-hidden="true" />
                          <div className="space-y-0.5">
                            <dt className="text-xs font-semibold text-[#093F69]">Alamat Sekretariat</dt>
                            <dd className="text-xs text-[#475569] leading-relaxed">{inst.address}</dd>
                          </div>
                        </div>

                        <div className="py-3.5 flex items-start gap-3">
                          <Clock className="w-4 h-4 text-[#005F99] mt-0.5 shrink-0" aria-hidden="true" />
                          <div className="space-y-0.5">
                            <dt className="text-xs font-semibold text-[#093F69]">Jam Layanan Sekretariat</dt>
                            <dd className="text-xs text-[#475569] leading-relaxed tabular-nums">
                              Senin – Kamis: 08:00 – 16:00
                              <br />
                              Jumat: 08:00 – 16:30
                            </dd>
                          </div>
                        </div>

                        <div className="py-3.5 flex items-start gap-3">
                          <Phone className="w-4 h-4 text-[#005F99] mt-0.5 shrink-0" aria-hidden="true" />
                          <div className="space-y-0.5">
                            <dt className="text-xs font-semibold text-[#093F69]">Telepon &amp; Surel Resmi</dt>
                            <dd className="text-xs text-[#475569] leading-relaxed tabular-nums">
                              {inst.phone} · {inst.email}
                            </dd>
                          </div>
                        </div>
                      </dl>
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <a
                        href={`https://${inst.website || 'mahad.uinkendari.ac.id'}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005F99] hover:text-[#093F69] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{inst.website || 'mahad.uinkendari.ac.id'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => openTabView('PANDUAN')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#093F69] hover:text-[#005F99] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs"
                      >
                        <span>Lihat Panduan Pengguna</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Services Section (Alternating White Surface, Numbered Editorial Pillars — No Privacy Banner) */}
            <section id="layanan" className="scroll-mt-16 bg-white border-y border-slate-200">
              <div className="max-w-7xl mx-auto w-full px-6 py-16 lg:py-20">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
                  <div className="max-w-2xl space-y-2.5">
                    <p className="text-xs font-semibold text-[#0075BA] tracking-wide">
                      Layanan Digital Terpadu
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
                      Ruang Lingkup Pengelolaan Pembinaan
                    </h2>
                    <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
                      <span className="h-0.5 w-10 bg-[#093F69]" />
                      <span className="h-0.5 w-10 bg-[#EDC72A]" />
                    </div>
                  </div>
                  <p className="text-sm text-[#64748B] max-w-md lg:text-right leading-relaxed">
                    Dirancang khusus untuk ketertiban dokumentasi pengasuhan, presensi kegiatan, administrasi perizinan, dan evaluasi kelulusan Ma’had.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                  {SERVICE_ITEMS.map((item) => (
                    <div key={item.index} className="space-y-3 pt-5 border-t border-slate-200">
                      <p className="text-xs font-mono font-semibold text-[#0075BA] tabular-nums">
                        {item.index}
                      </p>
                      <h3 className="font-display text-lg font-bold text-[#093F69] leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-sm text-[#475569] leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Public Announcements: 3-Tier Editorial Front-Page Salience */}
            <section id="pengumuman" className="scroll-mt-16 bg-[#F8FAFC]">
              <div className="max-w-7xl mx-auto w-full px-6 py-16 lg:py-20">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#0075BA] tracking-wide">
                      Informasi Resmi Lembaga
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
                      Pengumuman Publik
                    </h2>
                    <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
                      <span className="h-0.5 w-10 bg-[#093F69]" />
                      <span className="h-0.5 w-10 bg-[#EDC72A]" />
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-[#64748B]">
                    Pembaruan informasi umum {inst.unitName}
                  </p>
                </div>

                {!leadAnnouncement ? (
                  <div className="border border-slate-200 rounded-xl p-10 text-center text-sm text-[#64748B] bg-white">
                    Belum ada pengumuman publik yang diterbitkan saat ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
                    {/* Tier 1: Lead Story */}
                    <article className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
                        <span className="font-semibold text-[#005F99]">Pengumuman Terbaru</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#0075BA]">{leadAnnouncement.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatDateWita(leadAnnouncement.createdAt)}</span>
                      </div>

                      <h3 className="font-display text-xl sm:text-2xl font-bold text-[#093F69] leading-snug">
                        {leadAnnouncement.title}
                      </h3>

                      <p className="text-sm sm:text-base text-[#334155] leading-relaxed max-w-2xl">
                        {leadAnnouncement.content}
                      </p>

                      <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-[#64748B]">
                          Diterbitkan oleh{' '}
                          <strong className="font-semibold text-[#1E293B]">
                            {leadAnnouncement.createdByName}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedAnnouncement(leadAnnouncement)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005F99] hover:text-[#093F69] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs py-1"
                        >
                          <span>Baca Selengkapnya</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </article>

                    {/* Tier 2: Editorial Archive List */}
                    <div className="lg:col-span-5">
                      <div className="pb-3 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-[#093F69] tracking-wide">
                          Arsip Pengumuman Lainnya
                        </h3>
                        <span className="text-xs font-mono text-[#64748B] tabular-nums">
                          {announcements.length} publikasi
                        </span>
                      </div>

                      {archiveAnnouncements.length === 0 ? (
                        <p className="py-6 text-sm text-[#64748B]">
                          Tidak ada pengumuman tambahan lainnya saat ini.
                        </p>
                      ) : (
                        <ul className="divide-y divide-slate-200">
                          {archiveAnnouncements.map((ann) => (
                            <li key={ann.id}>
                              <button
                                type="button"
                                onClick={() => setSelectedAnnouncement(ann)}
                                className="w-full text-left py-4 px-2 -mx-2 rounded-lg hover:bg-white transition-colors duration-150 space-y-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99]"
                              >
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                                  <span className="font-semibold text-[#0075BA]">{ann.category}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{formatDateWita(ann.createdAt)}</span>
                                </div>
                                <p className="font-display text-base font-bold text-[#1E293B] leading-snug">
                                  {ann.title}
                                </p>
                                <p className="text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                                  {ann.content}
                                </p>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* Dedicated Profil UPT. Ma'had Tab View */}
        {viewMode === 'PROFIL' && (
          <section className="bg-[#F8FAFC] py-12 lg:py-16">
            <div className="max-w-7xl mx-auto w-full px-6 space-y-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
                <div className="space-y-3 max-w-2xl">
                  <button
                    type="button"
                    onClick={() => openTabView('BERANDA')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005F99] hover:text-[#093F69] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kembali ke Beranda</span>
                  </button>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#0075BA] tracking-wide">
                      Profil Kelembagaan Resmi
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
                      Profil {inst.unitName} {inst.parentInstitution}
                    </h1>
                    <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
                      <span className="h-0.5 w-10 bg-[#093F69]" />
                      <span className="h-0.5 w-10 bg-[#EDC72A]" />
                    </div>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-[#64748B] max-w-sm sm:text-right leading-relaxed">
                  Profil kelembagaan, struktur kepengurusan, serta informasi umum fasilitas dan pembinaan {inst.unitName}.
                </p>
              </div>

              <MahadProfileSection
                institution={inst}
                governance={governance}
                dormitories={dormitories}
              />
            </div>
          </section>
        )}

        {/* Dedicated Panduan Tab View (Only shown when user clicks "Panduan" tab) */}
        {viewMode === 'PANDUAN' && (
          <section className="bg-[#F8FAFC] py-12 lg:py-16">
            <div className="max-w-7xl mx-auto w-full px-6 space-y-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
                <div className="space-y-3 max-w-2xl">
                  <button
                    type="button"
                    onClick={() => openTabView('BERANDA')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005F99] hover:text-[#093F69] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kembali ke Beranda</span>
                  </button>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#0075BA] tracking-wide">
                      Petunjuk Operasional Sistem
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
                      Panduan Penggunaan Aplikasi
                    </h1>
                    <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
                      <span className="h-0.5 w-10 bg-[#093F69]" />
                      <span className="h-0.5 w-10 bg-[#EDC72A]" />
                    </div>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-[#64748B] max-w-sm sm:text-right leading-relaxed">
                  Pilih kategori peran di bawah untuk membaca langkah penggunaan setiap fitur SIMA’HAD secara rinci.
                </p>
              </div>

              <ApplicationGuideContent />
            </div>
          </section>
        )}

        {/* Dedicated Tentang Tab View (Only shown when user clicks "Tentang" tab) */}
        {viewMode === 'TENTANG' && (
          <section className="bg-[#F8FAFC] py-12 lg:py-16">
            <div className="max-w-7xl mx-auto w-full px-6 space-y-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
                <div className="space-y-3 max-w-2xl">
                  <button
                    type="button"
                    onClick={() => openTabView('BERANDA')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005F99] hover:text-[#093F69] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] rounded-xs"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kembali ke Beranda</span>
                  </button>
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#0075BA] tracking-wide">
                      Tentang Aplikasi
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#093F69] tracking-tight">
                      Tentang SIMA’HAD &amp; Tim Pengembang
                    </h1>
                    <div className="flex items-center gap-0.5 pt-1" aria-hidden="true">
                      <span className="h-0.5 w-10 bg-[#093F69]" />
                      <span className="h-0.5 w-10 bg-[#EDC72A]" />
                    </div>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-[#64748B] max-w-sm sm:text-right leading-relaxed">
                  Profil kelembagaan sistem, cakupan pengelolaan asrama, serta tim pengembang SIMA’HAD UIN Kendari.
                </p>
              </div>

              <AboutApplicationContent
                appName={inst.appName}
                fullName={inst.fullName}
                unitName={inst.unitName}
                parentInstitution={inst.parentInstitution}
                website={inst.website || 'mahad.uinkendari.ac.id'}
                activeCoachingYear={autoAcademicTerm.coachingYear}
              />
            </div>
          </section>
        )}
      </main>

      {/* Institutional Contact & Quiet Footer (No Time Format) */}
      <footer id="bantuan" className="mt-auto bg-[#093F69] text-slate-300 border-t-2 border-[#EDC72A]/80">
        <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <InstitutionLogo logoDataUrl={inst.logoDataUrl} size="md" />
              <div>
                <p className="font-display text-base font-bold text-white">{inst.appName}</p>
                <p className="text-xs text-sky-200/80">
                  {inst.unitName} · {inst.parentInstitution}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">
              Platform terpadu untuk digitalisasi administrasi, pengasuhan berasrama, presensi kegiatan, serta evaluasi pembinaan mahasantri.
            </p>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Kontak Bantuan Administrasi</h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#EDC72A] mt-0.5 shrink-0" aria-hidden="true" />
                <span>{inst.address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#EDC72A] shrink-0" aria-hidden="true" />
                <span className="tabular-nums">{inst.phone}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#EDC72A] shrink-0" aria-hidden="true" />
                <span>{inst.email}</span>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-white">Jam Layanan Sekretariat</h3>
            <p className="text-sm text-slate-300 leading-relaxed tabular-nums">
              Senin – Kamis: 08:00 – 16:00
              <br />
              Jumat: 08:00 – 16:30
            </p>
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => navigate(user ? '/app' : '/login')}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#EDC72A] hover:underline w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDC72A] rounded-xs"
              >
                <Users className="w-4 h-4" aria-hidden="true" />
                <span>{user ? 'Buka Dashboard' : 'Masuk ke Sistem'}</span>
              </button>
              <a
                href={`https://${inst.website || 'mahad.uinkendari.ac.id'}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-sky-200 hover:text-white hover:underline w-fit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDC72A] rounded-xs"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Web Resmi: {inst.website || 'mahad.uinkendari.ac.id'}</span>
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              © {new Date().getFullYear()} {inst.unitName} — {inst.parentInstitution}.
            </span>
            <span className="tabular-nums">Tahun Akademik {autoAcademicTerm.coachingYear}</span>
          </div>
        </div>
      </footer>

      {/* Accessible Announcement Reader Modal */}
      {selectedAnnouncement && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="announcement-reader-title"
          className="fixed inset-0 z-50 bg-[#093F69]/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          onClick={() => setSelectedAnnouncement(null)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                  <span className="font-semibold text-[#0075BA]">{selectedAnnouncement.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatDateWita(selectedAnnouncement.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedAnnouncement.createdByName}</span>
                </div>
                <h3
                  id="announcement-reader-title"
                  className="font-display text-xl font-bold text-[#093F69] leading-snug"
                >
                  {selectedAnnouncement.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                aria-label="Tutup jendela pengumuman"
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-[#475569] hover:text-[#093F69] hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99] shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="px-6 py-6 max-h-[65vh] overflow-y-auto">
              <p className="text-sm sm:text-base text-[#334155] leading-relaxed whitespace-pre-line">
                {selectedAnnouncement.content}
              </p>
            </div>

            <div className="px-6 py-4 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between gap-4">
              <span className="text-xs text-[#64748B]">
                Informasi Resmi {inst.unitName}
              </span>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                className="px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-[#093F69] rounded-lg hover:bg-[#005F99] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005F99]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
