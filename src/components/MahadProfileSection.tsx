import React, { useState } from 'react';
import {
  Building2,
  CalendarClock,
  Clock,
  ExternalLink,
  Landmark,
  Mail,
  MapPin,
  Network,
  Pencil,
  Phone,
} from 'lucide-react';
import { InstitutionLogo } from './UiPrimitives';
import { DynamicOrgChart } from './DynamicOrgChart';
import type { MahadProfileEditorTab } from './MahadProfileEditorModal';
import {
  resolveMahadProfileContent,
  resolveOrgChartNodes,
  type PublicGovernanceDirectory,
} from '../lib/mahadProfile';
import {
  computeAutomaticAcademicTerm,
  type PublicDormitoryShowcase,
} from '../lib/landingShowcase';
import type { InstitutionSettings } from '../types/simahad';

export type ProfileSectionFilter = 'SEMUA' | 'PROFIL' | 'STRUKTUR' | 'INFORMASI';

interface MahadProfileSectionProps {
  institution: Pick<
    InstitutionSettings,
    | 'appName'
    | 'fullName'
    | 'unitName'
    | 'parentInstitution'
    | 'tagline'
    | 'leaderName'
    | 'leaderTitle'
    | 'address'
    | 'phone'
    | 'email'
    | 'website'
    | 'logoDataUrl'
    | 'mahadProfile'
  >;
  governance: PublicGovernanceDirectory;
  dormitories: PublicDormitoryShowcase[];
  activeSection?: ProfileSectionFilter;
  onSectionChange?: (section: ProfileSectionFilter) => void;
  onEditSection?: (tab: MahadProfileEditorTab) => void;
  onManageStructure?: () => void;
  onManageDormitories?: () => void;
  /** Sembunyikan deretan tab bagian (dipakai beranda publik: cukup tampilkan bagian yang dipilih dari menu). */
  hideSectionTabs?: boolean;
}

export function MahadProfileSection({
  institution,
  governance,
  dormitories,
  activeSection,
  onSectionChange,
  onEditSection,
  onManageStructure,
  onManageDormitories,
  hideSectionTabs = false,
}: MahadProfileSectionProps) {
  const [internalFilter, setInternalFilter] = useState<ProfileSectionFilter>('SEMUA');
  const sectionFilter = activeSection ?? internalFilter;

  function selectSection(next: ProfileSectionFilter) {
    setInternalFilter(next);
    onSectionChange?.(next);
  }

  const handleEditProfil = onEditSection ? () => onEditSection('PROFIL') : undefined;
  const handleEditStruktur = onEditSection
    ? () => onEditSection('STRUKTUR')
    : onManageStructure;
  const handleEditKontak = onEditSection ? () => onEditSection('KONTAK') : undefined;
  const handleEditJadwal = onEditSection ? () => onEditSection('JADWAL') : undefined;

  const profileContent = resolveMahadProfileContent(institution);
  const { nodes: orgChartNodes, isCustomTree } = resolveOrgChartNodes(institution, governance);
  const autoAcademicTerm = computeAutomaticAcademicTerm();
  const totalFloors = dormitories.reduce((sum, d) => sum + d.floorCount, 0);
  const totalRooms = dormitories.reduce((sum, d) => sum + d.roomCount, 0);
  const totalCapacity = dormitories.reduce((sum, d) => sum + d.totalCapacity, 0);

  const showProfil = sectionFilter === 'SEMUA' || sectionFilter === 'PROFIL';
  const showStruktur = sectionFilter === 'SEMUA' || sectionFilter === 'STRUKTUR';
  const showInformasi = sectionFilter === 'SEMUA' || sectionFilter === 'INFORMASI';

  const filterTabs: { id: ProfileSectionFilter; label: string }[] = [
    { id: 'SEMUA', label: 'Semua Bagian' },
    { id: 'PROFIL', label: 'Profil UPT. Ma’had' },
    { id: 'STRUKTUR', label: 'Struktur Kepengurusan' },
    { id: 'INFORMASI', label: 'Informasi Umum' },
  ];

  return (
    <div className="space-y-8">
      {/* Interactive Section Switcher */}
      {!hideSectionTabs && (
      <div
        role="tablist"
        aria-label="Navigasi bagian profil UPT. Ma’had Al-Jami’ah"
        className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit"
      >
        {filterTabs.map((tab) => {
          const active = sectionFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectSection(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-[#005F99] shadow-sm'
                  : 'text-[#64748B] hover:text-[#1E293B]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      )}

      {/* SECTION 01: PROFIL UPT. MA'HAD AL-JAMI'AH UIN KENDARI */}
      {showProfil && (
        <section aria-labelledby="profil-upt-heading" className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {/* Institutional Header Banner */}
            <div className="bg-gradient-to-r from-[#093F69] via-[#074E82] to-[#005F99] px-6 py-7 sm:px-8 text-white">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
                  <div className="bg-white/95 p-2 rounded-xl w-fit shrink-0">
                    <InstitutionLogo logoDataUrl={institution.logoDataUrl} size="md" />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-xs font-semibold text-[#F4D654]">
                      Unit Pelaksana Teknis · {institution.parentInstitution}
                    </p>
                    <h2
                      id="profil-upt-heading"
                      className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white"
                    >
                      {institution.unitName} {institution.parentInstitution}
                    </h2>
                    <p className="text-sm text-sky-100/90 max-w-2xl leading-relaxed">
                      {institution.tagline ||
                        'Pusat pembinaan keagamaan, penguatan bahasa asing, dan kehidupan berasrama mahasantri.'}
                    </p>
                  </div>
                </div>
                {handleEditProfil && (
                  <button
                    type="button"
                    onClick={handleEditProfil}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#093F69] bg-white rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center shadow-sm"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Profil, Visi &amp; Misi</span>
                  </button>
                )}
              </div>
            </div>

            {/* Institutional Overview & Vision / Mission */}
            <div className="p-6 sm:p-8 space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7 space-y-3.5">
                  <p className="text-xs font-semibold text-[#0075BA]">Tentang Lembaga</p>
                  <h3 className="text-lg font-bold text-[#093F69]">
                    {profileContent.overviewHeading}
                  </h3>
                  {profileContent.overviewParagraphs.map((paragraph, idx) => (
                    <p key={idx} className="text-sm text-[#475569] leading-relaxed">
                      {paragraph}
                    </p>
                  ))}
                </div>

                {/* Vision & Key Mission Card */}
                <div className="lg:col-span-5 bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#005F99]">Visi</p>
                    <p className="text-sm font-medium text-[#093F69] leading-relaxed">
                      “{profileContent.vision}”
                    </p>
                  </div>
                  <div className="pt-4 border-t border-slate-200 space-y-2.5">
                    <p className="text-xs font-semibold text-[#005F99]">Misi Utama</p>
                    <ol className="space-y-2">
                      {profileContent.missions.map((mission, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-xs text-[#475569] leading-relaxed">
                          <span className="font-mono font-bold text-[#005F99] shrink-0 mt-0.5 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          <span>{mission}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>

              {/* Core Coaching Pillars */}
              <div className="pt-6 border-t border-slate-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#0075BA]">Ruang Lingkup Pembinaan</p>
                    <h3 className="text-base font-bold text-[#093F69]">
                      Pilar Program Pembinaan Mahasantri
                    </h3>
                  </div>
                  {handleEditProfil && (
                    <button
                      type="button"
                      onClick={handleEditProfil}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 w-fit"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit Pilar Pembinaan</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
                  {profileContent.coachingPillars.map((pillar, idx) => (
                    <div key={`${pillar.index}_${idx}`} className="pt-3.5 border-t border-slate-200 space-y-1.5">
                      <span className="font-mono text-xs font-semibold text-[#005F99] tabular-nums">
                        {pillar.index || `${String(idx + 1).padStart(2, '0')}.`}
                      </span>
                      <h4 className="text-sm font-bold text-[#093F69]">{pillar.title}</h4>
                      <p className="text-xs text-[#475569] leading-relaxed">{pillar.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 02: STRUKTUR KEPENGURUSAN */}
      {showStruktur && (
        <section aria-labelledby="struktur-kepengurusan-heading" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#0075BA]">Tata Kelola Organisasi</p>
              <h2
                id="struktur-kepengurusan-heading"
                className="font-display text-xl font-bold text-[#093F69]"
              >
                Struktur Kepengurusan {institution.unitName}
              </h2>
              <p className="text-xs text-[#64748B] max-w-2xl leading-relaxed">
                {isCustomTree
                  ? 'Susunan hierarki organisasi yang dapat diperbarui langsung oleh Administrator dan Super Admin.'
                  : 'Susunan hierarki organisasi UPT. Ma’had Al-Jami’ah UIN Kendari mulai dari pimpinan hingga objek pembinaan mahasantri.'}
              </p>
            </div>
            {handleEditStruktur && (
              <button
                type="button"
                onClick={handleEditStruktur}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/35 rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Network className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Struktur Kepengurusan</span>
              </button>
            )}
          </div>

          <DynamicOrgChart
            nodes={orgChartNodes}
            ariaLabel={`Struktur Kepengurusan ${institution.unitName}`}
          />
        </section>
      )}

      {/* SECTION 03: INFORMASI UMUM UPT. MA'HAD AL-JAMI'AH UIN KENDARI */}
      {showInformasi && (
        <section aria-labelledby="informasi-umum-mahad-heading" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#0075BA]">Informasi Umum Kelembagaan</p>
              <h2
                id="informasi-umum-mahad-heading"
                className="font-display text-xl font-bold text-[#093F69]"
              >
                Informasi Umum {institution.unitName} {institution.parentInstitution}
              </h2>
            </div>
            {(handleEditKontak || handleEditJadwal) && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {handleEditKontak && (
                  <button
                    type="button"
                    onClick={handleEditKontak}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/35 rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Informasi &amp; Kontak</span>
                  </button>
                )}
                {handleEditJadwal && (
                  <button
                    type="button"
                    onClick={handleEditJadwal}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/35 rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap"
                  >
                    <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Jadwal Harian</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 3-Column Institutional Key Facts Strip */}
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-0 bg-white border border-slate-200 rounded-xl p-6 sm:divide-x sm:divide-slate-200">
            <div className="space-y-1 sm:pr-6">
              <dt className="text-xs font-medium text-[#64748B]">Tahun Pembinaan Aktif</dt>
              <dd className="font-mono text-lg font-bold text-[#093F69] tabular-nums">
                {autoAcademicTerm.coachingYear}
              </dd>
              <p className="text-xs text-[#475569]">{autoAcademicTerm.periodLabel}</p>
            </div>
            <div className="space-y-1 sm:px-6">
              <dt className="text-xs font-medium text-[#64748B]">Kompleks Asrama</dt>
              <dd className="font-mono text-lg font-bold text-[#093F69] tabular-nums">
                {dormitories.length} Gedung Utama
              </dd>
              <p className="text-xs text-[#475569]">Ma’had Putra &amp; Ma’had Putri</p>
            </div>
            <div className="space-y-1 sm:pl-6">
              <dt className="text-xs font-medium text-[#64748B]">Kapasitas Hunian</dt>
              <dd className="font-mono text-lg font-bold text-[#093F69] tabular-nums">
                {totalRooms} Kamar Aktif
              </dd>
              <p className="text-xs text-[#475569] tabular-nums">
                {totalFloors} Lantai · Daya Tampung {totalCapacity} Mahasantri
              </p>
            </div>
          </dl>

          {/* Two-Column General Information & Official Contact */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Dormitory Facilities Summary */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#0075BA]">Fasilitas Asrama</p>
                  <h3 className="text-base font-bold text-[#093F69]">
                    Lingkungan Hunian Ma’had Putra &amp; Putri
                  </h3>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Kompleks asrama terpisah yang dirancang untuk mendukung keteraturan ibadah, pembelajaran bahasa, serta keamanan lingkungan tempat tinggal mahasantri.
                  </p>
                </div>
                {onManageDormitories && (
                  <button
                    type="button"
                    onClick={onManageDormitories}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 w-fit"
                  >
                    <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kelola Asrama</span>
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {dormitories.map((dorm) => (
                  <div
                    key={dorm.id}
                    className="py-4 first:pt-4 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1 max-w-md">
                      <div className="flex items-center gap-2.5">
                        <Building2 className="w-4 h-4 text-[#005F99] shrink-0" aria-hidden="true" />
                        <h4 className="text-sm font-bold text-[#093F69]">{dorm.name}</h4>
                        <span className="font-mono text-xs text-[#64748B]">{dorm.code}</span>
                      </div>
                      <p className="text-xs text-[#475569] leading-relaxed">{dorm.addressNote}</p>
                    </div>
                    <div className="sm:text-right shrink-0 space-y-0.5">
                      <p className="font-mono text-sm font-bold text-[#093F69] tabular-nums">
                        {dorm.floorCount} Lantai · {dorm.roomCount} Kamar
                      </p>
                      <p className="text-xs text-[#64748B] tabular-nums">
                        Kapasitas {dorm.totalCapacity} mahasantri ({dorm.capacityPerRoom}/kamar)
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Official Secretariat & Contact Information */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#0075BA]">Sekretariat &amp; Layanan</p>
                  <h3 className="text-base font-bold text-[#093F69]">
                    Kontak Resmi &amp; Jam Operasional
                  </h3>
                </div>
                {handleEditKontak && (
                  <button
                    type="button"
                    onClick={handleEditKontak}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Edit Kontak</span>
                  </button>
                )}
              </div>

              <ul className="divide-y divide-slate-200 border-t border-slate-200 text-xs">
                <li className="py-3 flex items-start gap-3">
                  <Landmark className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#093F69]">{institution.leaderTitle || 'Pimpinan Unit'}</p>
                    <p className="text-[#475569]">{institution.leaderName}</p>
                  </div>
                </li>
                <li className="py-3 flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#093F69]">Alamat Sekretariat</p>
                    <p className="text-[#475569] leading-relaxed">{institution.address}</p>
                  </div>
                </li>
                <li className="py-3 flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#093F69]">Jam Layanan Administrasi</p>
                    <p className="text-[#475569]">{profileContent.serviceHours}</p>
                    <p className="text-[#64748B]">{profileContent.serviceHoursNote}</p>
                  </div>
                </li>
                <li className="py-3 flex items-start gap-3">
                  <Phone className="w-4 h-4 text-[#005F99] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#093F69]">Kontak &amp; Email Resmi</p>
                    <p className="text-[#475569] tabular-nums">{institution.phone}</p>
                    <p className="text-[#475569] inline-flex items-center gap-1.5 break-all">
                      <Mail className="w-3.5 h-3.5 text-[#005F99] shrink-0" aria-hidden="true" />
                      <span>{institution.email}</span>
                    </p>
                  </div>
                </li>
              </ul>

              {institution.website && (
                <a
                  href={`https://${institution.website.replace(/^https?:\/\//, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-between gap-2 px-4 py-2.5 text-xs font-semibold text-[#093F69] bg-[#F8FAFC] border border-slate-200 rounded-lg hover:border-[#005F99] hover:text-[#005F99] transition-colors"
                >
                  <span className="truncate">Portal Resmi {institution.website}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {/* Daily Boarding Routine Ledger */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#0075BA]">Kedisiplinan Berasrama</p>
                <h3 className="text-base font-bold text-[#093F69]">
                  Gambaran Jadwal Pembinaan Harian Mahasantri (WITA)
                </h3>
              </div>
              {handleEditJadwal && (
                <button
                  type="button"
                  onClick={handleEditJadwal}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#005F99] bg-white border border-[#005F99]/30 rounded-lg hover:bg-sky-50 transition-colors whitespace-nowrap shrink-0 w-fit"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Jadwal</span>
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#64748B]">
                    <th className="py-2.5 pr-4 font-semibold whitespace-nowrap">Waktu</th>
                    <th className="py-2.5 pr-4 font-semibold">Agenda Pembinaan</th>
                    <th className="py-2.5 font-semibold whitespace-nowrap">Lokasi / Cakupan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {profileContent.dailySchedule.map((row, idx) => (
                    <tr key={`${row.timeWita}_${idx}`}>
                      <td className="py-3 pr-4 font-mono font-semibold text-[#005F99] whitespace-nowrap tabular-nums">
                        {row.timeWita}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#1E293B]">{row.activity}</td>
                      <td className="py-3 text-[#64748B] whitespace-nowrap">{row.location}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
