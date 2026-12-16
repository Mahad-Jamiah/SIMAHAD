import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Megaphone,
  Clock,
  LogIn,
  Mail,
  MapPin,
  Menu,
  Phone,
  X,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { InstitutionLogo } from '../components/UiPrimitives';
import { AboutApplicationContent, ApplicationGuideContent } from '../components/GuideAndAboutSection';
import { MahadProfileSection } from '../components/MahadProfileSection';
import HadithOfTheDay from '../components/HadithOfTheDay';
import { buildPublicGovernanceDirectory } from '../lib/mahadProfile';
import { formatDateWita } from '../lib/domainLogic';
import {
  computeAutomaticAcademicTerm,
  getDefaultPublicDormitoryShowcase,
} from '../lib/landingShowcase';
import type { Announcement } from '../types/simahad';

type LandingViewMode = 'BERANDA' | 'PROFIL' | 'PANDUAN' | 'TENTANG';

export default function LandingPage() {
  const { publicOverview, user } = useSimahad();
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

  const dormitories = useMemo(
    () =>
      publicOverview?.publicDormitories && publicOverview.publicDormitories.length > 0
        ? publicOverview.publicDormitories
        : getDefaultPublicDormitoryShowcase(),
    [publicOverview?.publicDormitories]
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
            {/* Beranda ringkas: foto lembaga sebagai latar penuh, satu tombol masuk, pengumuman terbaru */}
            <section className="relative overflow-hidden bg-[#093F69] text-white">
              {publicOverview && customHeroSrc && !heroImageFailed && (
                <img
                  key={customHeroSrc.slice(0, 64)}
                  src={customHeroSrc}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImageFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-[#093F69]/75" aria-hidden="true" />
              <div className="relative max-w-7xl mx-auto px-6 min-h-[440px] sm:min-h-[520px] flex items-end pb-12 pt-24">
                <div className="w-full min-w-0 max-w-xl space-y-4">
                  <p className="text-xs sm:text-sm font-semibold text-[#F4D654]">
                    {inst.unitName} · {inst.parentInstitution}
                  </p>
                  <h1 className="font-display text-[clamp(1.9rem,3.4vw,2.9rem)] font-bold leading-[1.15] text-white">
                    {inst.fullName}
                  </h1>
                  <p className="text-sm sm:text-base text-sky-100/90 leading-relaxed">
                    Presensi, perizinan, dan pembinaan mahasantri dalam satu aplikasi.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(user ? '/app' : '/login')}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] text-sm font-semibold text-[#093F69] bg-[#EDC72A] rounded-lg hover:bg-[#F4D654] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <span>{user ? 'Buka Dashboard' : `Masuk ke ${inst.appName}`}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  {leadAnnouncement && (
                    <button
                      type="button"
                      onClick={() => setSelectedAnnouncement(leadAnnouncement)}
                      className="w-full flex items-center gap-2.5 text-left px-3 py-2.5 rounded-lg bg-white/10 border border-white/25 hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EDC72A]"
                    >
                      <Megaphone className="w-4 h-4 text-[#F4D654] shrink-0" aria-hidden="true" />
                      <span className="hidden sm:inline text-xs font-semibold text-[#F4D654] whitespace-nowrap">
                        Pengumuman · {formatDateWita(leadAnnouncement.createdAt)}
                      </span>
                      <span className="text-xs text-white truncate min-w-0">{leadAnnouncement.title}</span>
                      <ChevronRight className="w-4 h-4 text-white/70 ml-auto shrink-0" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </section>

            <HadithOfTheDay />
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

      {/* Kaki halaman ringkas: alamat, jam layanan, dan kontak */}
      <footer id="bantuan" className="mt-auto bg-[#F8FAFC] border-t border-slate-200 text-[#64748B]">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-x-6 gap-y-2 text-xs">
          <span className="flex items-start gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#005F99] mt-0.5 shrink-0" aria-hidden="true" />
            {inst.address}
          </span>
          <span className="flex items-center gap-2 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#005F99] shrink-0" aria-hidden="true" />
            Senin–Kamis 08.00–16.00 · Jumat 08.00–16.30
          </span>
          <span className="flex items-center gap-2 tabular-nums">
            <Phone className="w-3.5 h-3.5 text-[#005F99] shrink-0" aria-hidden="true" />
            {inst.phone}
          </span>
          <span className="flex items-center gap-2">
            <Mail className="w-3.5 h-3.5 text-[#005F99] shrink-0" aria-hidden="true" />
            {inst.email}
          </span>
        </div>
        <div className="border-t border-slate-200">
          <p className="max-w-7xl mx-auto px-6 py-3 text-[11px] text-[#94A3B8]">
            © {new Date().getFullYear()} {inst.unitName} — {inst.parentInstitution}
          </p>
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
