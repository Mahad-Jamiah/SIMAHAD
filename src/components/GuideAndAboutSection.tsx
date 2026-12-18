import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GraduationCap,
  KeyRound,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  APP_DEVELOPERS,
  ROLE_GUIDES,
  buildPersonalGuide,
  countTotalGuideSteps,
  filterRoleGuideSteps,
  type AppDeveloper,
  type GuideStep,
  type RoleGuideGroup,
  type RoleGuideId,
} from '../lib/guideContent';
import { computeAutomaticAcademicTerm } from '../lib/landingShowcase';
import type { SystemRole } from '../types/simahad';

export { APP_DEVELOPERS, ROLE_GUIDES };
export type { AppDeveloper, GuideStep, RoleGuideGroup, RoleGuideId };

const ROLE_ICONS: Record<RoleGuideId, React.ComponentType<{ className?: string }>> = {
  UMUM: KeyRound,
  MAHASANTRI: GraduationCap,
  MUDABBIR: Users,
  PENGASUH: UserCheck,
  PIMPINAN: Award,
  ADMIN: ShieldCheck,
};

export function ApplicationGuideContent({
  compact = false,
  defaultRoleId = 'UMUM',
  hideRoleTabs = false,
}: {
  compact?: boolean;
  defaultRoleId?: RoleGuideId;
  /** Beranda publik: tampilkan hanya panduan peran yang dipilih dari menu, tanpa deretan tab peran. */
  hideRoleTabs?: boolean;
}) {
  const [activeRoleId, setActiveRoleId] = useState<RoleGuideId>(defaultRoleId);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({
    'UMUM-01.': true,
    'MAHASANTRI-01.': true,
    'MUDABBIR-01.': true,
    'PENGASUH-01.': true,
    'PIMPINAN-01.': true,
    'ADMIN-01.': true,
  });

  useEffect(() => {
    setActiveRoleId(defaultRoleId);
  }, [defaultRoleId]);

  const activeGuide = ROLE_GUIDES.find((g) => g.id === activeRoleId) ?? ROLE_GUIDES[0];
  const totalStepCount = useMemo(() => countTotalGuideSteps(ROLE_GUIDES), []);
  const trimmedQuery = searchQuery.trim();
  const searchableGuides = hideRoleTabs ? [activeGuide] : ROLE_GUIDES;
  const searchMatches = useMemo(
    () => (trimmedQuery ? filterRoleGuideSteps(searchableGuides, trimmedQuery) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trimmedQuery, hideRoleTabs, activeGuide.id]
  );

  const isStepOpen = (groupId: RoleGuideId, stepNumber: string) =>
    Boolean(expandedSteps[`${groupId}-${stepNumber}`]);

  const toggleStep = (groupId: RoleGuideId, stepNumber: string) => {
    const key = `${groupId}-${stepNumber}`;
    setExpandedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allExpanded = activeGuide.steps.every((s) => isStepOpen(activeGuide.id, s.number));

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
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Search Bar & Guide Coverage Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xl">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            role="searchbox"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari topik panduan (mis. presensi QR, izin, tahfidz, evaluasi akhir, wisuda, Google Drive)..."
            aria-label="Cari topik panduan penggunaan aplikasi"
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-[#1E293B] placeholder:text-slate-400 focus:outline-none focus:border-[#005F99] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian panduan"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-[#093F69] hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <p className="text-xs text-[#64748B] tabular-nums shrink-0">
          {trimmedQuery ? (
            <>
              Ditemukan <strong className="text-[#093F69]">{searchMatches.length}</strong> topik panduan untuk “
              {trimmedQuery}”
            </>
          ) : hideRoleTabs ? (
            <>
              {activeGuide.steps.length} panduan langkah untuk {activeGuide.shortLabel}
            </>
          ) : (
            <>
              {ROLE_GUIDES.length} kategori peran <span aria-hidden="true">·</span> {totalStepCount} panduan langkah
              lengkap
            </>
          )}
        </p>
      </div>

      {/* Interactive Role Selector (Hidden when showing cross-role search results) */}
      {!trimmedQuery && !hideRoleTabs && (
        <div
          role="tablist"
          aria-label="Pilih peran panduan penggunaan aplikasi"
          className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-xl"
        >
          {ROLE_GUIDES.map((group) => {
            const Icon = ROLE_ICONS[group.id];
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
                <span>{group.shortLabel}</span>
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    isActive ? 'text-sky-100' : 'text-slate-400'
                  }`}
                >
                  ({group.steps.length})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Search Results View OR Active Role Step-by-Step Accordion */}
      {trimmedQuery ? (
        searchMatches.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl px-6 py-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[#093F69]">
              Topik “{trimmedQuery}” belum ditemukan pada panduan.
            </p>
            <p className="text-xs text-[#64748B] max-w-md mx-auto leading-relaxed">
              Coba kata kunci yang lebih umum seperti “presensi”, “izin”, “tahfidz”, “halaqah”, “surat”, “evaluasi
              akhir”, “wisuda”, “mutasi”, atau “backup”.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#005F99] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Hapus Pencarian
            </button>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {searchMatches.map(({ groupId, groupLabel, step }) => (
              <article key={`${groupId}-${step.number}`} className="px-6 py-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                    <span className="font-semibold text-[#005F99]">{groupLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#0075BA]">{step.menuPath}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoleId(groupId);
                      setExpandedSteps((prev) => ({ ...prev, [`${groupId}-${step.number}`]: true }));
                      setSearchQuery('');
                    }}
                    className="text-xs font-semibold text-[#005F99] hover:text-[#0075BA] hover:underline whitespace-nowrap shrink-0"
                  >
                    {hideRoleTabs ? 'Lihat di panduan' : `Lihat di tab ${ROLE_GUIDES.find((g) => g.id === groupId)?.shortLabel}`}
                  </button>
                </div>
                <div className="flex items-start gap-3">
                  <span className="text-sm font-mono font-bold text-[#005F99] tabular-nums pt-0.5 shrink-0">
                    {step.number}
                  </span>
                  <div className="space-y-2.5 min-w-0 flex-1">
                    <div>
                      <h3 className="text-sm sm:text-base font-semibold text-[#1E293B]">{step.title}</h3>
                      <p className="text-xs text-[#64748B] mt-0.5">{step.summary}</p>
                    </div>
                    <ol className="space-y-1.5 text-sm text-[#334155] leading-relaxed list-decimal pl-5">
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
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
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
              const open = isStepOpen(activeGuide.id, step.number);
              return (
                <div key={step.number} className="bg-white">
                  <button
                    type="button"
                    onClick={() => toggleStep(activeGuide.id, step.number)}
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
      )}
    </div>
  );
}

function GuideStepDetails({ step }: { step: GuideStep }) {
  return (
    <>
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
    </>
  );
}

function stepMatchesQuery(step: GuideStep, tokens: string[]): boolean {
  const text = [step.title, step.menuPath, step.summary, ...step.details, step.note ?? ''].join(' ').toLowerCase();
  return tokens.every((t) => text.includes(t));
}

/**
 * Panduan di dalam akun: hanya panduan sesuai peran pengguna, dikelompokkan per kategori
 * (Umum lalu panduan peran). Pencarian hanya mencakup panduan milik pengguna ini.
 */
export function PersonalGuideContent({ role }: { role: SystemRole | null | undefined }) {
  const guide = useMemo(() => buildPersonalGuide(role), [role]);
  const [searchQuery, setSearchQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const roleCategory = guide.categories[guide.categories.length - 1];
    const first = roleCategory?.steps[0];
    return first ? { [`${roleCategory.id}-${first.number}`]: true } : {};
  });

  const tokens = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const visibleCategories = guide.categories
    .map((c) => ({ ...c, steps: tokens.length ? c.steps.filter((s) => stepMatchesQuery(s, tokens)) : c.steps }))
    .filter((c) => c.steps.length > 0);
  const totalSteps = guide.categories.reduce((n, c) => n + c.steps.length, 0);
  const matchCount = visibleCategories.reduce((n, c) => n + c.steps.length, 0);

  const allKeys = guide.categories.flatMap((c) => c.steps.map((s) => `${c.id}-${s.number}`));
  const allExpanded = allKeys.length > 0 && allKeys.every((k) => expanded[k]);
  const toggleAll = () => {
    const next = !allExpanded;
    setExpanded(Object.fromEntries(allKeys.map((k) => [k, next])));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xl">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            role="searchbox"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Cari topik di ${guide.label}...`}
            aria-label="Cari topik panduan"
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-[#1E293B] placeholder:text-slate-400 focus:outline-none focus:border-[#005F99] transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian panduan"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-[#093F69] hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <p className="text-xs text-[#64748B] tabular-nums shrink-0">
          {tokens.length ? (
            <>
              Ditemukan <strong className="text-[#093F69]">{matchCount}</strong> topik untuk “{searchQuery.trim()}”
            </>
          ) : (
            <>
              {guide.categories.length} kategori <span aria-hidden="true">·</span> {totalSteps} panduan langkah
            </>
          )}
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#0075BA]">{guide.audience}</p>
            <h3 className="text-base sm:text-lg font-bold text-[#093F69]">{guide.label}</h3>
            <p className="text-sm text-[#475569] leading-relaxed max-w-3xl">{guide.intro}</p>
          </div>
          {!tokens.length && (
            <button
              type="button"
              onClick={toggleAll}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {allExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{allExpanded ? 'Tutup Semua Langkah' : 'Buka Semua Langkah'}</span>
            </button>
          )}
        </div>

        {visibleCategories.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[#093F69]">Topik “{searchQuery.trim()}” belum ditemukan pada panduan Anda.</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#005F99] bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Hapus Pencarian
            </button>
          </div>
        ) : (
          visibleCategories.map((category) => (
            <section key={category.id} aria-label={`Kategori ${category.title}`}>
              <div className="px-6 py-3 bg-[#005F99]/5 border-b border-slate-200">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[#005F99]">Kategori: {category.title}</h4>
                <p className="text-xs text-[#64748B] mt-0.5">{category.description}</p>
              </div>
              <div className="divide-y divide-slate-200 border-b border-slate-200 last:border-b-0">
                {category.steps.map((step) => {
                  const key = `${category.id}-${step.number}`;
                  const open = tokens.length > 0 || Boolean(expanded[key]);
                  return (
                    <div key={key} className="bg-white">
                      <button
                        type="button"
                        onClick={() => setExpanded((prev) => ({ ...prev, [key]: !prev[key] }))}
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
                          <GuideStepDetails step={step} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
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
  activeCoachingYear,
}: {
  appName?: string;
  fullName?: string;
  unitName?: string;
  parentInstitution?: string;
  website?: string;
  activeCoachingYear?: string;
}) {
  const autoAcademicTerm = computeAutomaticAcademicTerm();
  const displayCoachingYear = activeCoachingYear || autoAcademicTerm.coachingYear;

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
            <strong>{appName}</strong> adalah aplikasi web terintegrasi yang dirancang khusus untuk mendukung tata
            kelola pembinaan nonakademik, keagamaan, pengasuhan berasrama, dan layanan administrasi mahasantri pada{' '}
            <strong>
              {unitName} {parentInstitution}
            </strong>
            .
          </p>
          <p className="text-sm text-[#475569] leading-relaxed">
            Melalui satu portal berbasis hak akses (RBAC), aplikasi ini menghubungkan Mahasantri, Alumni,
            Mudabbir/Mudabbirah, Musyrif/Musyrifah, Pengasuh, Pimpinan (Mudir &amp; Sekretaris), dan Administrator dalam
            mengelola hunian <strong>Ma’had Putra</strong> dan <strong>Ma’had Putri</strong>, jadwal kegiatan, presensi
            QR Code dinamis, jurnal pengasuhan, pembinaan keagamaan (Tahfidz Al-Qur’an, Halaqah Tahsin &amp; Kitab,
            serta Program Bahasa), perizinan berjenjang, catatan kedisiplinan dan prestasi, penerbitan surat resmi A4
            ber-QR verifikasi, hingga <strong>Evaluasi Akhir Pembinaan (Ujian Akhir &amp; Wisuda)</strong> beserta
            Kartu Hasil Evaluasi Akhir bertanda tangan resmi Mudir dan pusat <strong>Database &amp; Alumni</strong>.
          </p>
          <p className="text-sm text-[#475569] leading-relaxed">
            Sistem ini dibangun sebagai instrumen pendukung resmi kehidupan berasrama (bukan pengganti SIAKAD akademik)
            dengan mengutamakan ketertiban dokumentasi, transparansi layanan, jejak audit permanen, cadangan data
            terstruktur, serta perlindungan privasi data civitas Ma’had.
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
            <p className="text-xs text-[#64748B]">Tahun Akademik Pembinaan</p>
            <p className="font-semibold text-[#093F69] tabular-nums">
              TA {displayCoachingYear} · {autoAcademicTerm.semester}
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
            Dikembangkan untuk mendukung transformasi digital layanan pembinaan, pengasuhan, dan administrasi{' '}
            {unitName} {parentInstitution}.
          </p>
        </div>
      </div>
    </div>
  );
}
