import React, { useMemo, useState } from 'react';
import {
  Award,
  Building2,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  Search,
  Sparkles,
  TrendingUp,
  Unlock,
  Users,
} from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { ConfirmDialog, LoadingSkeleton, Modal, StatusText } from '../components/UiPrimitives';
import { isGraduationPending } from '../lib/graduationVerification';
import { buildInterestBreakdown } from '../lib/interestBreakdown';
import { buildInventorySheets } from '../lib/roomInventory';
import {
  FOREIGN_LANGUAGE_OPTIONS,
  QURAN_MEMORIZATION_OPTIONS,
  formatForeignLanguages,
  formatHadithMemorization,
  formatQuranMemorization,
} from '../lib/studentCoachingHelpers';
import { formatCoachingDuration, isAlumniStudent } from '../lib/alumniOutput';
import {
  exportCleanCsvFile,
  exportStyledExcelWorkbook,
  type ExcelColumnSpec,
  type ExcelSheetSpec,
} from '../lib/excelExport';
import { formatDateTimeWita } from '../lib/domainLogic';
import type { Student } from '../types/simahad';

type HubTab = 'AKSES' | 'ALUMNI' | 'MINAT_BAKAT' | 'UNDUHAN';

export default function DatabaseAlumniPage() {
  const { user, dataset, loading, apiFetch, refreshState, pushToast } = useSimahad();

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN_OPERATOR';
  const [tab, setTab] = useState<HubTab>(isAdmin ? 'AKSES' : 'ALUMNI');

  // Kontrol Akses Kelulusan states
  const [accessSearch, setAccessSearch] = useState('');
  const [accessCohort, setAccessCohort] = useState('ALL');
  const [accessDorm, setAccessDorm] = useState('ALL');
  const [accessLockFilter, setAccessLockFilter] = useState<'ALL' | 'UNLOCKED' | 'LOCKED'>('ALL');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCohort, setBulkCohort] = useState('');
  const [savingAccess, setSavingAccess] = useState(false);
  const [unlockConfirm, setUnlockConfirm] = useState<{
    payload: { studentIds?: string[]; cohort?: string; unlocked: boolean };
    label: string;
  } | null>(null);
  const [revertTarget, setRevertTarget] = useState<Student | null>(null);

  // Database Alumni states
  const [alumniSearch, setAlumniSearch] = useState('');
  const [alumniYear, setAlumniYear] = useState('ALL');
  const [alumniCohort, setAlumniCohort] = useState('ALL');
  const [alumniDorm, setAlumniDorm] = useState('ALL');
  const [detailAlumni, setDetailAlumni] = useState<Student | null>(null);

  // Database Minat & Bakat states
  const [interestSearch, setInterestSearch] = useState('');
  const [interestStatus, setInterestStatus] = useState<'ALL' | 'AKTIF' | 'ALUMNI'>('ALL');
  const [interestDorm, setInterestDorm] = useState('ALL');
  const [interestCohort, setInterestCohort] = useState('ALL');
  const [interestQuran, setInterestQuran] = useState('ALL');
  const [interestLang, setInterestLang] = useState('ALL');

  // Pusat Unduhan states
  const [downloadAlumniYear, setDownloadAlumniYear] = useState('ALL');
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  const students = dataset?.students ?? [];
  const activeStudents = useMemo(
    () => students.filter((s) => !isAlumniStudent(s)),
    [students]
  );
  const unlockedActiveIds = activeStudents.filter((s) => s.graduationFormUnlocked).map((s) => s.id);
  const alumniStudents = useMemo(
    () =>
      students
        .filter((s) => isAlumniStudent(s))
        .sort((a, b) => (b.graduatedAt || b.updatedAt).localeCompare(a.graduatedAt || a.updatedAt)),
    [students]
  );

  const allCohorts = useMemo(
    () => Array.from(new Set(students.map((s) => s.cohort).filter(Boolean))).sort().reverse(),
    [students]
  );
  const activeCohorts = useMemo(
    () => Array.from(new Set(activeStudents.map((s) => s.cohort).filter(Boolean))).sort().reverse(),
    [activeStudents]
  );
  const graduationYears = useMemo(
    () =>
      Array.from(
        new Set(
          alumniStudents
            .map((s) => s.graduationOutput?.graduationYear || s.graduationYear || '')
            .filter(Boolean)
        )
      )
        .sort()
        .reverse(),
    [alumniStudents]
  );

  if (loading || !dataset || !user) return <LoadingSkeleton rows={6} />;

  const dormName = (id?: string) => dataset.dormitories.find((d) => d.id === id)?.name || '-';
  const floorName = (id?: string) => dataset.floors.find((f) => f.id === id)?.name || '-';
  const roomNumber = (id?: string) => dataset.rooms.find((r) => r.id === id)?.roomNumber || '-';
  const facultyName = (id?: string) => dataset.faculties.find((f) => f.id === id)?.name || '-';
  const prodiName = (id?: string) => dataset.studyPrograms.find((p) => p.id === id)?.name || '-';

  const dateStamp = new Date().toISOString().slice(0, 10);

  const tabs: { id: HubTab; label: string }[] = isAdmin
    ? [
        { id: 'AKSES', label: `Kontrol Akses Kelulusan (${activeStudents.filter((s) => s.graduationFormUnlocked).length} Terbuka)` },
        { id: 'ALUMNI', label: `Database Alumni (${alumniStudents.length})` },
        { id: 'MINAT_BAKAT', label: `Database Minat & Bakat (${students.length})` },
        { id: 'UNDUHAN', label: 'Pusat Unduhan Database' },
      ]
    : [
        { id: 'ALUMNI', label: `Database Alumni (${alumniStudents.length})` },
        { id: 'MINAT_BAKAT', label: `Database Minat & Bakat (${students.length})` },
      ];

  const activeTab: HubTab = isAdmin ? tab : tab === 'AKSES' || tab === 'UNDUHAN' ? 'ALUMNI' : tab;

  // --- Filtered lists ---
  const filteredAccessStudents = activeStudents.filter((s) => {
    if (accessCohort !== 'ALL' && s.cohort !== accessCohort) return false;
    if (accessDorm !== 'ALL' && s.dormitoryId !== accessDorm) return false;
    if (accessLockFilter === 'UNLOCKED' && !s.graduationFormUnlocked) return false;
    if (accessLockFilter === 'LOCKED' && s.graduationFormUnlocked) return false;
    if (accessSearch.trim()) {
      const q = accessSearch.trim().toLowerCase();
      if (!s.fullName.toLowerCase().includes(q) && !s.nim.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const filteredAlumni = alumniStudents.filter((s) => {
    const yr = s.graduationOutput?.graduationYear || s.graduationYear || '';
    if (alumniYear !== 'ALL' && yr !== alumniYear) return false;
    if (alumniCohort !== 'ALL' && s.cohort !== alumniCohort) return false;
    if (alumniDorm !== 'ALL' && s.dormitoryId !== alumniDorm) return false;
    if (alumniSearch.trim()) {
      const q = alumniSearch.trim().toLowerCase();
      if (!s.fullName.toLowerCase().includes(q) && !s.nim.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const filteredInterests = students.filter((s) => {
    const isAlum = isAlumniStudent(s);
    if (interestStatus === 'AKTIF' && isAlum) return false;
    if (interestStatus === 'ALUMNI' && !isAlum) return false;
    if (interestDorm !== 'ALL' && s.dormitoryId !== interestDorm) return false;
    if (interestCohort !== 'ALL' && s.cohort !== interestCohort) return false;
    if (interestQuran !== 'ALL' && (s.quranMemorizationCategory || '') !== interestQuran) return false;
    if (interestLang !== 'ALL' && !(s.foreignLanguages || []).includes(interestLang)) return false;
    if (interestSearch.trim()) {
      const q = interestSearch.trim().toLowerCase();
      if (
        !s.fullName.toLowerCase().includes(q) &&
        !s.nim.toLowerCase().includes(q) &&
        !(s.sportsInterest || '').toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  // --- Access toggle handlers ---
  /** Membuka akses selalu lewat konfirmasi (mencegah salah klik); mengunci langsung dijalankan. */
  function requestGraduationAccess(payload: { studentIds?: string[]; cohort?: string; unlocked: boolean }) {
    if (!payload.unlocked) {
      void updateGraduationAccess(payload);
      return;
    }
    const count = payload.cohort
      ? activeStudents.filter((s) => s.cohort === payload.cohort).length
      : payload.studentIds?.length ?? 0;
    setUnlockConfirm({
      payload,
      label: payload.cohort ? `seluruh Angkatan ${payload.cohort} (${count} mahasantri)` : `${count} mahasantri`,
    });
  }

  async function handleRevertAlumni(stu: Student) {
    setSavingAccess(true);
    try {
      const res = await apiFetch<{ roomRestored: boolean; roomLabel?: string }>(`/api/admin/students/${stu.id}/revert-alumni`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await refreshState();
      setRevertTarget(null);
      setDetailAlumni(null);
      pushToast(
        'success',
        res.roomRestored
          ? `${stu.fullName} kembali menjadi mahasantri aktif di ${res.roomLabel}.`
          : `${stu.fullName} kembali menjadi mahasantri aktif. Kamar lama tidak tersedia — tempatkan lewat Mutasi Kamar.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengembalikan status mahasantri.');
    } finally {
      setSavingAccess(false);
    }
  }

  async function updateGraduationAccess(payload: { studentIds?: string[]; cohort?: string; unlocked: boolean }) {
    setSavingAccess(true);
    try {
      const res = await apiFetch<{ updatedCount: number; unlocked: boolean }>('/api/admin/graduation-access', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshState();
      setSelectedIds([]);
      pushToast(
        'success',
        `Akses Formulir Kelulusan ${res.unlocked ? 'dibuka' : 'dikunci kembali'} untuk ${res.updatedCount} mahasantri.`
      );
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui akses kelulusan.');
    } finally {
      setSavingAccess(false);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleSelectAllFiltered() {
    const allIds = filteredAccessStudents.map((s) => s.id);
    const allChecked = allIds.length > 0 && allIds.every((id) => selectedIds.includes(id));
    setSelectedIds(allChecked ? [] : allIds);
  }

  // --- Excel / CSV Sheet Builders ---
  function buildAlumniSheetSpec(list: Student[], filterLabel: string): ExcelSheetSpec {
    const columns: ExcelColumnSpec[] = [
      { header: 'No.', key: 'no', width: 6, align: 'center' },
      { header: 'NIM', key: 'nim', width: 15, align: 'center' },
      { header: 'Nama Lengkap Alumni', key: 'fullName', minWidth: 24, maxWidth: 34 },
      { header: 'L/P', key: 'gender', width: 9, align: 'center' },
      { header: 'Angkatan Masuk', key: 'cohort', width: 14, align: 'center' },
      { header: 'Tahun Lulus', key: 'gradYear', width: 13, align: 'center' },
      { header: 'Masa Pembinaan', key: 'duration', width: 20, align: 'center' },
      { header: 'Fakultas / Prodi', key: 'academic', minWidth: 26, maxWidth: 38 },
      { header: 'Riwayat Asrama & Kamar', key: 'dormArchive', minWidth: 24, maxWidth: 34 },
      { header: 'Al-Qur’an (Masuk)', key: 'qIn', width: 18, align: 'center' },
      { header: 'Al-Qur’an (Lulus)', key: 'qOut', width: 18, align: 'center' },
      { header: 'Peningkatan Al-Qur’an', key: 'qDelta', width: 22, align: 'center', highlightImprovement: true },
      { header: 'Hadits (Masuk)', key: 'hIn', width: 16, align: 'center' },
      { header: 'Hadits (Lulus)', key: 'hOut', width: 16, align: 'center' },
      { header: 'Peningkatan Hadits', key: 'hDelta', width: 22, align: 'center', highlightImprovement: true },
      { header: 'Bahasa Asing (Masuk)', key: 'lIn', minWidth: 20, maxWidth: 30 },
      { header: 'Bahasa Asing (Lulus)', key: 'lOut', minWidth: 20, maxWidth: 30 },
      { header: 'Peningkatan Bahasa', key: 'lDelta', width: 22, align: 'center', highlightImprovement: true },
      { header: 'Minat & Bakat (Masuk)', key: 'sIn', minWidth: 20, maxWidth: 32 },
      { header: 'Minat & Bakat (Lulus)', key: 'sOut', minWidth: 20, maxWidth: 32 },
      { header: 'Prestasi Selama Pembinaan', key: 'achievements', minWidth: 22, maxWidth: 38 },
      { header: 'No. WA Pasca-Lulus', key: 'phone', width: 18, align: 'center' },
      { header: 'Email Alumni', key: 'email', minWidth: 22, maxWidth: 32 },
      { header: 'Refleksi Pembinaan', key: 'reflection', minWidth: 24, maxWidth: 42 },
    ];

    const rows = list.map((s, idx) => {
      const o = s.graduationOutput;
      return {
        no: idx + 1,
        nim: s.nim,
        fullName: s.fullName,
        gender: s.gender,
        cohort: s.cohort,
        gradYear: o?.graduationYear || s.graduationYear || '-',
        duration: formatCoachingDuration(o?.coachingDuration),
        academic: `${facultyName(s.facultyId)} / ${prodiName(s.studyProgramId)}`,
        dormArchive: o?.releasedDormitoryName
          ? `${o.releasedDormitoryName}${o.releasedFloorName ? ` · ${o.releasedFloorName}` : ''}${o.releasedRoomNumber ? ` · Kamar ${o.releasedRoomNumber}` : ''}`
          : dormName(s.dormitoryId),
        qIn: formatQuranMemorization(o?.entryQuranCategory ?? s.quranMemorizationCategory, o?.entryQuranCustom ?? s.quranMemorizationCustom),
        qOut: formatQuranMemorization(o?.exitQuranCategory, o?.exitQuranCustom),
        qDelta: o?.quranDeltaLabel || '-',
        hIn: formatHadithMemorization(o?.entryHadithCategory ?? s.hadithMemorizationCategory, o?.entryHadithCustom ?? s.hadithMemorizationCustom),
        hOut: formatHadithMemorization(o?.exitHadithCategory, o?.exitHadithCustom),
        hDelta: o?.hadithDeltaLabel || '-',
        lIn: formatForeignLanguages(o?.entryForeignLanguages ?? s.foreignLanguages, o?.entryForeignLanguageCustom ?? s.foreignLanguageCustom),
        lOut: formatForeignLanguages(o?.exitForeignLanguages, o?.exitForeignLanguageCustom),
        lDelta: o?.languageDeltaLabel || '-',
        sIn: o?.entrySportsInterest || s.sportsInterest || '-',
        sOut: o?.exitSportsInterest || '-',
        achievements: o?.achievementsSummary || '-',
        phone: o?.postGradPhone || s.phone || '-',
        email: o?.postGradEmail || s.email || '-',
        reflection: o?.reflectionNote || '-',
      };
    });

    const improvedQuran = list.filter((s) => /meningkat|\+/i.test(s.graduationOutput?.quranDeltaLabel || '')).length;
    return {
      name: 'Database Alumni',
      title: 'DATABASE ALUMNI & OUTPUT PEMBINAAN MAHASANTRI',
      subtitle: `Filter: ${filterLabel} · Total Alumni: ${list.length} · Meningkat Hafalan Al-Qur’an: ${improvedQuran} Alumni`,
      columns,
      rows,
      summaryRow: {
        no: '',
        nim: 'TOTAL',
        fullName: `${list.length} Alumni Tercatat`,
        qDelta: `${improvedQuran} Meningkat`,
      },
    };
  }

  /** Excel minat & bakat: sheet "Rekap" + satu sheet per cabang (mis. Futsal, Bahasa Arab, Quran 5 Juz). */
  function buildInterestBreakdownSheets(list: Student[], filterLabel: string): ExcelSheetSpec[] {
    const { branches, recap } = buildInterestBreakdown(list);
    const recapSheet: ExcelSheetSpec = {
      name: 'Rekap',
      title: 'REKAP MINAT & BAKAT MAHASANTRI PER CABANG',
      subtitle: `Filter: ${filterLabel} · Total ${list.length} mahasantri · Satu mahasantri dapat terhitung di beberapa cabang bahasa/olahraga.`,
      columns: [
        { header: 'No.', key: 'no', width: 6, align: 'center' },
        { header: 'Kategori', key: 'category', width: 20 },
        { header: 'Cabang', key: 'branch', minWidth: 22, maxWidth: 32 },
        { header: 'Jumlah', key: 'total', width: 10, align: 'center' },
        { header: 'Putra', key: 'putra', width: 9, align: 'center' },
        { header: 'Putri', key: 'putri', width: 9, align: 'center' },
        { header: 'Lihat Sheet', key: 'sheet', minWidth: 18, maxWidth: 26 },
      ],
      rows: recap.map((r, idx) => ({
        no: idx + 1,
        category: r.category,
        branch: r.branch,
        total: r.total,
        putra: r.putra,
        putri: r.putri,
        sheet: r.sheetName || '-',
      })),
    };

    const branchSheets: ExcelSheetSpec[] = branches.map((b) => ({
      name: b.sheetName,
      title: `${b.category.toUpperCase()} — ${b.branch.toUpperCase()}`,
      subtitle: `Filter: ${filterLabel} · ${b.members.length} mahasantri`,
      columns: [
        { header: 'No.', key: 'no', width: 6, align: 'center' },
        { header: 'NIM', key: 'nim', width: 15, align: 'center' },
        { header: 'Nama Lengkap', key: 'fullName', minWidth: 24, maxWidth: 34 },
        { header: 'L/P', key: 'gender', width: 9, align: 'center' },
        { header: 'Status', key: 'status', width: 13, align: 'center' },
        { header: 'Angkatan', key: 'cohort', width: 11, align: 'center' },
        { header: 'Asrama / Kamar', key: 'dorm', minWidth: 22, maxWidth: 32 },
        { header: 'Fakultas / Prodi', key: 'academic', minWidth: 26, maxWidth: 38 },
        ...(b.members.some((m) => m.detail) ? [{ header: 'Keterangan', key: 'detail', minWidth: 20, maxWidth: 34 }] : []),
        { header: 'No. HP / WhatsApp', key: 'phone', width: 18, align: 'center' },
      ] as ExcelColumnSpec[],
      rows: b.members
        .slice()
        .sort((x, y) => x.student.fullName.localeCompare(y.student.fullName, 'id'))
        .map((m, idx) => {
          const s = m.student;
          return {
            no: idx + 1,
            nim: s.nim,
            fullName: s.fullName,
            gender: s.gender,
            status: isAlumniStudent(s) ? `ALUMNI ${s.graduationYear || ''}`.trim() : s.coachingStatus,
            cohort: s.cohort,
            dorm: s.roomId ? `${dormName(s.dormitoryId)} · ${floorName(s.floorId)} · Kamar ${roomNumber(s.roomId)}` : dormName(s.dormitoryId),
            academic: `${facultyName(s.facultyId)} / ${prodiName(s.studyProgramId)}`,
            detail: m.detail || '-',
            phone: s.phone || '-',
          };
        }),
    }));

    return [recapSheet, ...branchSheets];
  }

  function buildInterestsSheetSpec(list: Student[], filterLabel: string): ExcelSheetSpec {
    const columns: ExcelColumnSpec[] = [
      { header: 'No.', key: 'no', width: 6, align: 'center' },
      { header: 'NIM', key: 'nim', width: 15, align: 'center' },
      { header: 'Nama Lengkap', key: 'fullName', minWidth: 24, maxWidth: 34 },
      { header: 'Status', key: 'status', width: 13, align: 'center' },
      { header: 'L/P', key: 'gender', width: 9, align: 'center' },
      { header: 'Angkatan', key: 'cohort', width: 11, align: 'center' },
      { header: 'Asrama', key: 'dorm', width: 20 },
      { header: 'Fakultas / Prodi', key: 'academic', minWidth: 26, maxWidth: 38 },
      { header: 'Hafalan Al-Qur’an (Awal)', key: 'quran', width: 22, align: 'center' },
      { header: 'Hafalan Hadits (Awal)', key: 'hadith', width: 22, align: 'center' },
      { header: 'Penguasaan Bahasa Asing (Awal)', key: 'langs', minWidth: 24, maxWidth: 34 },
      { header: 'Minat Olahraga & Bakat', key: 'sports', minWidth: 24, maxWidth: 38 },
      { header: 'No. HP / WhatsApp', key: 'phone', width: 18, align: 'center' },
      { header: 'No. WA Ayah', key: 'fatherPhone', width: 18, align: 'center' },
      { header: 'No. WA Ibu', key: 'motherPhone', width: 18, align: 'center' },
    ];

    const rows = list.map((s, idx) => ({
      no: idx + 1,
      nim: s.nim,
      fullName: s.fullName,
      status: isAlumniStudent(s) ? `ALUMNI ${s.graduationYear || ''}`.trim() : s.coachingStatus,
      gender: s.gender,
      cohort: s.cohort,
      dorm: dormName(s.dormitoryId),
      academic: `${facultyName(s.facultyId)} / ${prodiName(s.studyProgramId)}`,
      quran: formatQuranMemorization(s.quranMemorizationCategory, s.quranMemorizationCustom),
      hadith: formatHadithMemorization(s.hadithMemorizationCategory, s.hadithMemorizationCustom),
      langs: formatForeignLanguages(s.foreignLanguages, s.foreignLanguageCustom),
      sports: s.sportsInterest || '-',
      phone: s.phone || '-',
      fatherPhone: s.fatherPhone || '-',
      motherPhone: s.motherPhone || '-',
    }));

    return {
      name: 'Minat & Bakat',
      title: 'DATABASE MINAT, BAKAT & POTENSI AWAL MAHASANTRI',
      subtitle: `Filter: ${filterLabel} · Total Data: ${list.length} Mahasantri (Sumber: Formulir Profil Awal Login)`,
      columns,
      rows,
    };
  }

  function buildActiveStudentsSheetSpec(): ExcelSheetSpec {
    const columns: ExcelColumnSpec[] = [
      { header: 'No.', key: 'no', width: 6, align: 'center' },
      { header: 'NIM', key: 'nim', width: 15, align: 'center' },
      { header: 'Nama Lengkap', key: 'fullName', minWidth: 24, maxWidth: 34 },
      { header: 'L/P', key: 'gender', width: 9, align: 'center' },
      { header: 'Angkatan', key: 'cohort', width: 11, align: 'center' },
      { header: 'Status KIP', key: 'kip', width: 14, align: 'center' },
      { header: 'Fakultas', key: 'faculty', minWidth: 22, maxWidth: 34 },
      { header: 'Program Studi', key: 'prodi', minWidth: 22, maxWidth: 34 },
      { header: 'Asrama', key: 'dorm', width: 18 },
      { header: 'Lantai', key: 'floor', width: 18 },
      { header: 'Kamar', key: 'room', width: 10, align: 'center' },
      { header: 'No. HP Mahasantri', key: 'phone', width: 17, align: 'center' },
      { header: 'Email', key: 'email', minWidth: 24, maxWidth: 34 },
      { header: 'Nama Ayah', key: 'fatherName', minWidth: 18, maxWidth: 28 },
      { header: 'WA Ayah', key: 'fatherPhone', width: 17, align: 'center' },
      { header: 'Nama Ibu', key: 'motherName', minWidth: 18, maxWidth: 28 },
      { header: 'WA Ibu', key: 'motherPhone', width: 17, align: 'center' },
      { header: 'Domisili Asal', key: 'address', minWidth: 24, maxWidth: 40 },
    ];

    const rows = activeStudents.map((s, idx) => ({
      no: idx + 1,
      nim: s.nim,
      fullName: s.fullName,
      gender: s.gender,
      cohort: s.cohort,
      kip: s.kipStatus,
      faculty: facultyName(s.facultyId),
      prodi: prodiName(s.studyProgramId),
      dorm: dormName(s.dormitoryId),
      floor: floorName(s.floorId),
      room: roomNumber(s.roomId),
      phone: s.phone || '-',
      email: s.email || '-',
      fatherName: s.fatherName || '-',
      fatherPhone: s.fatherPhone || '-',
      motherName: s.motherName || '-',
      motherPhone: s.motherPhone || '-',
      address: [s.address, s.village, s.district, s.city, s.province].filter(Boolean).join(', ') || '-',
    }));

    return {
      name: 'Mahasantri Aktif',
      title: 'DATABASE MASTER MAHASANTRI AKTIF UPT. MA’HAD AL-JAMI’AH',
      subtitle: `Total Mahasantri Aktif: ${activeStudents.length} · Putra: ${activeStudents.filter((s) => s.gender === 'PUTRA').length} · Putri: ${activeStudents.filter((s) => s.gender === 'PUTRI').length}`,
      columns,
      rows,
    };
  }

  function buildDormRoomsSheetSpec(): ExcelSheetSpec {
    const columns: ExcelColumnSpec[] = [
      { header: 'No.', key: 'no', width: 6, align: 'center' },
      { header: 'Asrama / Gedung', key: 'dorm', width: 22 },
      { header: 'Lantai', key: 'floor', width: 20 },
      { header: 'No. Kamar', key: 'room', width: 12, align: 'center' },
      { header: 'Status Kamar', key: 'status', width: 14, align: 'center' },
      { header: 'Kapasitas', key: 'cap', width: 12, align: 'center' },
      { header: 'Terisi', key: 'occ', width: 10, align: 'center' },
      { header: 'Sisa Kuota', key: 'avail', width: 12, align: 'center' },
      { header: 'Daftar Penghuni Aktif', key: 'occupants', minWidth: 28, maxWidth: 46 },
    ];

    const rooms = dataset?.rooms ?? [];
    const rows = rooms.map((r, idx) => {
      const occList = activeStudents.filter((s) => s.roomId === r.id);
      return {
        no: idx + 1,
        dorm: dormName(r.dormitoryId),
        floor: floorName(r.floorId),
        room: r.roomNumber,
        status: r.status,
        cap: r.capacity,
        occ: occList.length,
        avail: Math.max(0, r.capacity - occList.length),
        occupants: occList.length > 0 ? occList.map((s) => `${s.fullName} (${s.nim})`).join(', ') : '-',
      };
    });

    const totalCap = rooms.reduce((a, r) => a + r.capacity, 0);
    const totalOcc = rows.reduce((a, r) => a + r.occ, 0);
    return {
      name: 'Asrama & Kamar',
      title: 'DATABASE ASRAMA, LANTAI & OKUPANSI KAMAR',
      subtitle: `Total Kamar: ${rooms.length} · Total Kapasitas: ${totalCap} · Terisi: ${totalOcc} · Sisa Kuota: ${Math.max(0, totalCap - totalOcc)}`,
      columns,
      rows,
      summaryRow: {
        no: '',
        dorm: 'TOTAL KESELURUHAN',
        room: `${rooms.length} Kamar`,
        cap: totalCap,
        occ: totalOcc,
        avail: Math.max(0, totalCap - totalOcc),
      },
    };
  }

  function buildYearSummarySheetSpec(): ExcelSheetSpec {
    const years = graduationYears.length > 0 ? graduationYears : [new Date().getFullYear().toString()];
    const columns: ExcelColumnSpec[] = [
      { header: 'Tahun Lulus', key: 'year', width: 15, align: 'center' },
      { header: 'Total Alumni', key: 'total', width: 14, align: 'center' },
      { header: 'Putra', key: 'putra', width: 11, align: 'center' },
      { header: 'Putri', key: 'putri', width: 11, align: 'center' },
      { header: 'Masa 1 Tahun', key: 'd1', width: 14, align: 'center' },
      { header: 'Masa 1,5 Tahun', key: 'd15', width: 15, align: 'center' },
      { header: 'Masa 2 Tahun', key: 'd2', width: 14, align: 'center' },
      { header: 'Meningkat Al-Qur’an', key: 'impQ', width: 20, align: 'center', highlightImprovement: true },
      { header: 'Meningkat Hadits', key: 'impH', width: 18, align: 'center', highlightImprovement: true },
      { header: 'Meningkat Bahasa', key: 'impL', width: 18, align: 'center', highlightImprovement: true },
    ];

    const rows = years.map((yr) => {
      const group = alumniStudents.filter((s) => (s.graduationOutput?.graduationYear || s.graduationYear) === yr);
      return {
        year: yr,
        total: group.length,
        putra: group.filter((s) => s.gender === 'PUTRA').length,
        putri: group.filter((s) => s.gender === 'PUTRI').length,
        d1: group.filter((s) => s.graduationOutput?.coachingDuration === '1_TAHUN').length,
        d15: group.filter((s) => s.graduationOutput?.coachingDuration === '1_5_TAHUN').length,
        d2: group.filter((s) => s.graduationOutput?.coachingDuration === '2_TAHUN').length,
        impQ: `${group.filter((s) => /meningkat|\+/i.test(s.graduationOutput?.quranDeltaLabel || '')).length} Alumni`,
        impH: `${group.filter((s) => /meningkat|\+/i.test(s.graduationOutput?.hadithDeltaLabel || '')).length} Alumni`,
        impL: `${group.filter((s) => /meningkat|\+/i.test(s.graduationOutput?.languageDeltaLabel || '')).length} Alumni`,
      };
    });

    return {
      name: 'Rekap Output Tahunan',
      title: 'REKAPITULASI OUTPUT PENINGKATAN PEMBINAAN PER TAHUN LULUS',
      subtitle: `Rentang Tahun Lulus: ${years.join(', ')} · Total Alumni: ${alumniStudents.length}`,
      columns,
      rows,
    };
  }

  async function runExcelDownload(key: string, fileName: string, sheets: ExcelSheetSpec[], auditName: string) {
    setExportingKey(key);
    try {
      await exportStyledExcelWorkbook({ fileName, sheets });
      void apiFetch('/api/audit/export', {
        method: 'POST',
        body: JSON.stringify({ reportName: auditName, format: 'XLSX' }),
      }).catch(() => {});
      pushToast('success', `Berhasil mengunduh ${auditName} (Excel rapi .xlsx).`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal membuat file Excel.');
    } finally {
      setExportingKey(null);
    }
  }

  function runCsvDownload(fileName: string, spec: ExcelSheetSpec, auditName: string) {
    exportCleanCsvFile(fileName, spec.columns, spec.rows);
    void apiFetch('/api/audit/export', {
      method: 'POST',
      body: JSON.stringify({ reportName: auditName, format: 'CSV' }),
    }).catch(() => {});
    pushToast('success', `Berhasil mengunduh ${auditName} (CSV).`);
  }

  // Stats for Alumni KPI strip
  const alumniQuranImproved = alumniStudents.filter((s) =>
    /meningkat|\+/i.test(s.graduationOutput?.quranDeltaLabel || '')
  ).length;
  const alumni1Year = alumniStudents.filter((s) => s.graduationOutput?.coachingDuration === '1_TAHUN').length;
  const alumni2Year = alumniStudents.filter((s) => s.graduationOutput?.coachingDuration === '2_TAHUN').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#093F69]">Database &amp; Alumni Ma’had</h1>
          <p className="text-xs text-[#64748B]">
            Akses formulir kelulusan, data alumni dan hasil pembinaannya, minat & bakat mahasantri, serta unduhan data.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            disabled={exportingKey === 'bundle'}
            onClick={() =>
              void runExcelDownload(
                'bundle',
                `SIMAHAD_Database_Lengkap_Mahad_${dateStamp}.xlsx`,
                [
                  buildAlumniSheetSpec(alumniStudents, 'Semua Tahun Lulus'),
                  buildYearSummarySheetSpec(),
                  buildInterestsSheetSpec(students, 'Seluruh Mahasantri & Alumni'),
                  buildActiveStudentsSheetSpec(),
                  buildDormRoomsSheetSpec(),
                ],
                'Paket Database Lengkap Ma’had (5 Sheet)'
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {exportingKey === 'bundle' ? 'Menyiapkan Excel...' : 'Unduh Paket Database Lengkap (.xlsx)'}
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Klasifikasi Database dan Alumni Ma’had"
        className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit"
      >
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                isActive ? 'bg-white text-[#005F99] shadow-sm' : 'text-[#64748B] hover:text-[#093F69]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: KONTROL AKSES KELULUSAN */}
      {activeTab === 'AKSES' && isAdmin && (
        <div className="space-y-4">
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-[#093F69]">Kontrol Pembukaan Formulir Kelulusan per Angkatan</p>
              <p className="text-[#475569]">
                Mahasantri tidak dapat mengisi Formulir Output Pembinaan selama aksesnya terkunci. Buka akses untuk mahasantri/angkatan yang telah menyelesaikan 1–2 tahun pembinaan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={bulkCohort}
                onChange={(e) => setBulkCohort(e.target.value)}
                aria-label="Pilih angkatan untuk buka/kunci akses massal"
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">-- Pilih Angkatan --</option>
                {activeCohorts.map((c) => (
                  <option key={c} value={c}>
                    Angkatan {c} ({activeStudents.filter((s) => s.cohort === c).length} aktif)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!bulkCohort || savingAccess}
                onClick={() => requestGraduationAccess({ cohort: bulkCohort, unlocked: true })}
                className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-50"
              >
                <Unlock className="w-3.5 h-3.5" /> Buka 1 Angkatan
              </button>
              <button
                type="button"
                disabled={!bulkCohort || savingAccess}
                onClick={() => void updateGraduationAccess({ cohort: bulkCohort, unlocked: false })}
                className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-[#475569] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" /> Kunci 1 Angkatan
              </button>
              <button
                type="button"
                disabled={savingAccess || unlockedActiveIds.length === 0}
                onClick={() => void updateGraduationAccess({ studentIds: unlockedActiveIds, unlocked: false })}
                className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-white bg-[#DC2626] rounded-lg hover:bg-red-700 disabled:opacity-50"
                title="Kunci kembali semua akses formulir kelulusan yang sedang terbuka"
              >
                <Lock className="w-3.5 h-3.5" /> Kunci Semua yang Terbuka ({unlockedActiveIds.length})
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[220px] flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={accessSearch}
                    onChange={(e) => setAccessSearch(e.target.value)}
                    placeholder="Cari Nama atau NIM..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={accessCohort}
                  onChange={(e) => setAccessCohort(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Angkatan</option>
                  {activeCohorts.map((c) => (
                    <option key={c} value={c}>Angkatan {c}</option>
                  ))}
                </select>
                <select
                  value={accessDorm}
                  onChange={(e) => setAccessDorm(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Asrama</option>
                  {dataset.dormitories.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                <select
                  value={accessLockFilter}
                  onChange={(e) => setAccessLockFilter(e.target.value as 'ALL' | 'UNLOCKED' | 'LOCKED')}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Status Akses</option>
                  <option value="UNLOCKED">Akses Terbuka</option>
                  <option value="LOCKED">Terkunci</option>
                </select>
              </div>

              {selectedIds.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingAccess}
                    onClick={() => requestGraduationAccess({ studentIds: selectedIds, unlocked: true })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700"
                  >
                    <Unlock className="w-3.5 h-3.5" /> Buka Terpilih ({selectedIds.length})
                  </button>
                  <button
                    type="button"
                    disabled={savingAccess}
                    onClick={() => void updateGraduationAccess({ studentIds: selectedIds, unlocked: false })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#DC2626] border border-red-200 rounded-lg hover:bg-red-50"
                  >
                    <Lock className="w-3.5 h-3.5" /> Kunci Terpilih ({selectedIds.length})
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#64748B]">
                    <th className="py-2.5 px-3 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredAccessStudents.length > 0 &&
                          filteredAccessStudents.every((s) => selectedIds.includes(s.id))
                        }
                        onChange={toggleSelectAllFiltered}
                        aria-label="Pilih semua mahasantri terfilter"
                      />
                    </th>
                    <th className="py-2.5 px-3">Mahasantri / NIM</th>
                    <th className="py-2.5 px-3">Angkatan &amp; Asrama</th>
                    <th className="py-2.5 px-3">Baseline Masuk (Al-Qur’an / Hadits)</th>
                    <th className="py-2.5 px-3">Status Formulir Kelulusan</th>
                    <th className="py-2.5 px-3 text-right">Kontrol Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAccessStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#64748B]">
                        Tidak ada mahasantri aktif pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    filteredAccessStudents.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            onChange={() => toggleSelect(s.id)}
                            aria-label={`Pilih ${s.fullName}`}
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-[#1E293B]">{s.fullName}</p>
                          <p className="font-mono text-[11px] text-[#64748B]">{s.nim}</p>
                        </td>
                        <td className="py-2.5 px-3 text-[#475569]">
                          <p>Angkatan {s.cohort} · {dormName(s.dormitoryId)}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {floorName(s.floorId)} · Kamar {roomNumber(s.roomId)}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-[#475569]">
                          <p>Qur’an: {formatQuranMemorization(s.quranMemorizationCategory, s.quranMemorizationCustom)}</p>
                          <p className="text-[11px] text-[#64748B]">
                            Hadits: {formatHadithMemorization(s.hadithMemorizationCategory, s.hadithMemorizationCustom)}
                          </p>
                        </td>
                        <td className="py-2.5 px-3">
                          {isGraduationPending(s) && (
                            <span className="block mb-1 text-[11px] font-semibold text-amber-700">
                              Formulir terkirim · Menunggu Verifikasi
                            </span>
                          )}
                          {s.graduationFormUnlocked ? (
                            <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
                              <Unlock className="w-3.5 h-3.5" /> Terbuka (Siap Diisi)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#64748B]">
                              <Lock className="w-3.5 h-3.5" /> Terkunci (Masa Pembinaan)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {s.graduationFormUnlocked ? (
                            <button
                              type="button"
                              disabled={savingAccess}
                              onClick={() => void updateGraduationAccess({ studentIds: [s.id], unlocked: false })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#DC2626] border border-red-200 rounded-lg hover:bg-red-50"
                            >
                              <Lock className="w-3 h-3" /> Kunci Kembali
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={savingAccess}
                              onClick={() => requestGraduationAccess({ studentIds: [s.id], unlocked: true })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
                            >
                              <Unlock className="w-3 h-3" /> Buka Akses Form
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DATABASE ALUMNI (TAHUN KE TAHUN) */}
      {activeTab === 'ALUMNI' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[#64748B]">Total Alumni Tercatat</p>
              <p className="text-2xl font-bold text-[#093F69] mt-1 tabular-nums">{alumniStudents.length}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[#64748B]">Meningkat Hafalan Al-Qur’an</p>
              <p className="text-2xl font-bold text-[#1A9343] mt-1 tabular-nums">{alumniQuranImproved}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[#64748B]">Masa Pembinaan 1 vs 2 Tahun</p>
              <p className="text-lg font-bold text-[#093F69] mt-1 tabular-nums">
                {alumni1Year} <span className="text-xs font-normal text-[#64748B]">(1 th)</span> · {alumni2Year}{' '}
                <span className="text-xs font-normal text-[#64748B]">(2 th)</span>
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[#64748B]">Sebaran Tahun Lulus</p>
              <p className="text-sm font-bold text-[#093F69] mt-1.5">
                {graduationYears.length > 0 ? graduationYears.join(', ') : 'Belum ada alumni'}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[200px] flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={alumniSearch}
                    onChange={(e) => setAlumniSearch(e.target.value)}
                    placeholder="Cari Nama atau NIM Alumni..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={alumniYear}
                  onChange={(e) => setAlumniYear(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Tahun Lulus</option>
                  {graduationYears.map((y) => (
                    <option key={y} value={y}>Lulus {y}</option>
                  ))}
                </select>
                <select
                  value={alumniCohort}
                  onChange={(e) => setAlumniCohort(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Angkatan</option>
                  {allCohorts.map((c) => (
                    <option key={c} value={c}>Angkatan {c}</option>
                  ))}
                </select>
                <select
                  value={alumniDorm}
                  onChange={(e) => setAlumniDorm(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Asrama</option>
                  {dataset.dormitories.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={exportingKey === 'alumni_xlsx'}
                  onClick={() => {
                    const label = alumniYear === 'ALL' ? 'Semua Tahun Lulus' : `Tahun Lulus ${alumniYear}`;
                    void runExcelDownload(
                      'alumni_xlsx',
                      `SIMAHAD_Database_Alumni_${alumniYear}_${dateStamp}.xlsx`,
                      [buildAlumniSheetSpec(filteredAlumni, label), buildYearSummarySheetSpec()],
                      `Database Alumni (${label})`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const label = alumniYear === 'ALL' ? 'Semua Tahun Lulus' : `Tahun Lulus ${alumniYear}`;
                    runCsvDownload(
                      `SIMAHAD_Database_Alumni_${alumniYear}_${dateStamp}.csv`,
                      buildAlumniSheetSpec(filteredAlumni, label),
                      `Database Alumni (${label})`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E293B] bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px] text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[#64748B]">
                    <th className="py-2.5 px-3">Alumni &amp; NIM</th>
                    <th className="py-2.5 px-3">Tahun Lulus &amp; Masa</th>
                    <th className="py-2.5 px-3">Hafalan Al-Qur’an (Masuk → Lulus)</th>
                    <th className="py-2.5 px-3">Hafalan Hadits (Masuk → Lulus)</th>
                    <th className="py-2.5 px-3">Bahasa Asing (Masuk → Lulus)</th>
                    <th className="py-2.5 px-3 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAlumni.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#64748B]">
                        Belum ada data alumni pada filter ini. Buka akses formulir kelulusan pada tab Kontrol Akses agar mahasantri yang lulus tercatat otomatis di sini.
                      </td>
                    </tr>
                  ) : (
                    filteredAlumni.map((s) => {
                      const o = s.graduationOutput;
                      const qIn = formatQuranMemorization(o?.entryQuranCategory ?? s.quranMemorizationCategory, o?.entryQuranCustom ?? s.quranMemorizationCustom);
                      const qOut = formatQuranMemorization(o?.exitQuranCategory, o?.exitQuranCustom);
                      const hIn = formatHadithMemorization(o?.entryHadithCategory ?? s.hadithMemorizationCategory, o?.entryHadithCustom ?? s.hadithMemorizationCustom);
                      const hOut = formatHadithMemorization(o?.exitHadithCategory, o?.exitHadithCustom);
                      const lIn = formatForeignLanguages(o?.entryForeignLanguages ?? s.foreignLanguages, o?.entryForeignLanguageCustom ?? s.foreignLanguageCustom);
                      const lOut = formatForeignLanguages(o?.exitForeignLanguages, o?.exitForeignLanguageCustom);
                      return (
                        <tr key={s.id}>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[#1E293B]">{s.fullName}</p>
                            <p className="font-mono text-[11px] text-[#64748B]">
                              {s.nim} · Angkatan {s.cohort}
                            </p>
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[#093F69]">
                              Lulus {o?.graduationYear || s.graduationYear || '-'}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {formatCoachingDuration(o?.coachingDuration)}
                            </p>
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="text-[#1E293B]">
                              {qIn} → <strong>{qOut}</strong>
                            </p>
                            {o?.quranDeltaLabel && (
                              <p className={`text-[11px] font-semibold ${/meningkat|\+/i.test(o.quranDeltaLabel) ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
                                {o.quranDeltaLabel}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="text-[#1E293B]">
                              {hIn} → <strong>{hOut}</strong>
                            </p>
                            {o?.hadithDeltaLabel && (
                              <p className={`text-[11px] font-semibold ${/meningkat|\+/i.test(o.hadithDeltaLabel) ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
                                {o.hadithDeltaLabel}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="text-[#1E293B]">
                              {lIn} → <strong>{lOut}</strong>
                            </p>
                            {o?.languageDeltaLabel && (
                              <p className={`text-[11px] font-semibold ${/meningkat|\+/i.test(o.languageDeltaLabel) ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
                                {o.languageDeltaLabel}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => setDetailAlumni(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#005F99] border border-slate-200 rounded-lg hover:bg-slate-50"
                            >
                              <Eye className="w-3.5 h-3.5" /> Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DATABASE MINAT & BAKAT */}
      {activeTab === 'MINAT_BAKAT' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={interestSearch}
                  onChange={(e) => setInterestSearch(e.target.value)}
                  placeholder="Cari Nama, NIM, atau Minat Olahraga..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <select
                value={interestStatus}
                onChange={(e) => setInterestStatus(e.target.value as 'ALL' | 'AKTIF' | 'ALUMNI')}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">Aktif &amp; Alumni</option>
                <option value="AKTIF">Mahasantri Aktif</option>
                <option value="ALUMNI">Alumni</option>
              </select>
              <select
                value={interestDorm}
                onChange={(e) => setInterestDorm(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">Semua Asrama</option>
                {dataset.dormitories.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <select
                value={interestCohort}
                onChange={(e) => setInterestCohort(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">Semua Angkatan</option>
                {allCohorts.map((c) => (
                  <option key={c} value={c}>Angkatan {c}</option>
                ))}
              </select>
              <select
                value={interestQuran}
                onChange={(e) => setInterestQuran(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">Semua Hafalan Qur’an</option>
                {QURAN_MEMORIZATION_OPTIONS.map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
              <select
                value={interestLang}
                onChange={(e) => setInterestLang(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">Semua Bahasa Asing</option>
                {FOREIGN_LANGUAGE_OPTIONS.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={exportingKey === 'interests_xlsx'}
                onClick={() =>
                  void runExcelDownload(
                    'interests_xlsx',
                    `SIMAHAD_Database_Minat_Bakat_${dateStamp}.xlsx`,
                    buildInterestBreakdownSheets(filteredInterests, `Status: ${interestStatus} · ${filteredInterests.length} data`),
                    'Database Minat & Bakat Mahasantri'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() =>
                  runCsvDownload(
                    `SIMAHAD_Database_Minat_Bakat_${dateStamp}.csv`,
                    buildInterestsSheetSpec(filteredInterests, `Status: ${interestStatus}`),
                    'Database Minat & Bakat Mahasantri'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1E293B] bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[860px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[#64748B]">
                  <th className="py-2.5 px-3">Mahasantri / NIM</th>
                  <th className="py-2.5 px-3">Status &amp; Asrama</th>
                  <th className="py-2.5 px-3">Hafalan Al-Qur’an</th>
                  <th className="py-2.5 px-3">Hafalan Hadits</th>
                  <th className="py-2.5 px-3">Bahasa Asing</th>
                  <th className="py-2.5 px-3">Minat Olahraga &amp; Bakat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInterests.slice(0, 80).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#1E293B]">{s.fullName}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {s.nim} · Angkatan {s.cohort}
                      </p>
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusText status={isAlumniStudent(s) ? 'SELESAI' : s.coachingStatus} />
                      <p className="text-[11px] text-[#64748B] mt-0.5">{dormName(s.dormitoryId)}</p>
                    </td>
                    <td className="py-2.5 px-3 text-[#1E293B]">
                      {formatQuranMemorization(s.quranMemorizationCategory, s.quranMemorizationCustom)}
                    </td>
                    <td className="py-2.5 px-3 text-[#1E293B]">
                      {formatHadithMemorization(s.hadithMemorizationCategory, s.hadithMemorizationCustom)}
                    </td>
                    <td className="py-2.5 px-3 text-[#1E293B]">
                      {formatForeignLanguages(s.foreignLanguages, s.foreignLanguageCustom)}
                    </td>
                    <td className="py-2.5 px-3 text-[#475569]">{s.sportsInterest || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PUSAT UNDUHAN DATABASE MA'HAD */}
      {activeTab === 'UNDUHAN' && isAdmin && (
        <div className="space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start gap-3 text-xs text-emerald-950">
            <CheckCircle2 className="w-4 h-4 text-[#1A9343] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Format Excel Siap Cetak &amp; Rapi Otomatis:</strong> Seluruh file Excel (<code>.xlsx</code>) yang diunduh dari halaman ini otomatis dilengkapi kop resmi UPT. Ma’had Al-Jami’ah UIN Kendari, header tabel berwarna navy yang terkunci saat gulir (<em>Freeze Panes</em>), AutoFilter aktif, lebar kolom otomatis tanpa terpotong, border rapi, highlight hijau pada peningkatan output pembinaan, serta tata letak cetak A4 Landscape.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Card 1: Paket Lengkap Multi-Sheet */}
            <div className="bg-gradient-to-br from-[#093F69] to-[#005F99] text-white rounded-xl p-5 flex flex-col justify-between gap-4 md:col-span-2">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-200 flex items-center gap-1.5">
                    <Database className="w-4 h-4" /> Bundel Database Terpadu (5 Sheet Sekaligus)
                  </p>
                  <h2 className="text-base font-bold">Paket Lengkap Database UPT. Ma’had Al-Jami’ah (.xlsx)</h2>
                  <p className="text-sky-100 leading-relaxed max-w-2xl">
                    Menggabungkan 5 lembar kerja rapi dalam satu file Excel: <strong>Database Alumni &amp; Output</strong>, <strong>Rekap Tahunan Peningkatan</strong>, <strong>Database Minat &amp; Bakat</strong>, <strong>Master Mahasantri Aktif</strong>, dan <strong>Okupansi Asrama &amp; Kamar</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={exportingKey === 'hub_bundle'}
                  onClick={() =>
                    void runExcelDownload(
                      'hub_bundle',
                      `SIMAHAD_Paket_Database_Lengkap_${dateStamp}.xlsx`,
                      [
                        buildAlumniSheetSpec(alumniStudents, 'Semua Tahun Lulus'),
                        buildYearSummarySheetSpec(),
                        buildInterestsSheetSpec(students, 'Seluruh Mahasantri & Alumni'),
                        buildActiveStudentsSheetSpec(),
                        buildDormRoomsSheetSpec(),
                      ],
                      'Paket Database Lengkap Ma’had (5 Sheet)'
                    )
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 font-semibold text-[#093F69] bg-white rounded-lg hover:bg-sky-50 shrink-0"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#1A9343]" />
                  {exportingKey === 'hub_bundle' ? 'Memproses...' : 'Unduh Paket Lengkap (.xlsx)'}
                </button>
              </div>
            </div>

            {/* Card 2: Database Alumni Tahun ke Tahun */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#093F69] flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 text-[#005F99]" /> Database Alumni &amp; Output Pembinaan
                  </span>
                  <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                    {alumniStudents.length} alumni
                  </span>
                </div>
                <p className="text-[#475569] leading-relaxed">
                  Berisi identitas alumni, tahun lulus, lama pembinaan 1–2 tahun, perbandingan Al-Qur’an, Hadits, Bahasa Asing, Minat &amp; Bakat (Masuk vs Lulus), prestasi, dan kontak pasca-lulus.
                </p>
                <div className="pt-1">
                  <select
                    value={downloadAlumniYear}
                    onChange={(e) => setDownloadAlumniYear(e.target.value)}
                    aria-label="Filter tahun lulus untuk unduhan alumni"
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="ALL">Semua Tahun Lulus ({alumniStudents.length})</option>
                    {graduationYears.map((yr) => (
                      <option key={yr} value={yr}>
                        Khusus Tahun Lulus {yr} ({alumniStudents.filter((s) => (s.graduationOutput?.graduationYear || s.graduationYear) === yr).length})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportingKey === 'dl_alumni'}
                  onClick={() => {
                    const list =
                      downloadAlumniYear === 'ALL'
                        ? alumniStudents
                        : alumniStudents.filter((s) => (s.graduationOutput?.graduationYear || s.graduationYear) === downloadAlumniYear);
                    const lbl = downloadAlumniYear === 'ALL' ? 'Semua Tahun Lulus' : `Tahun Lulus ${downloadAlumniYear}`;
                    void runExcelDownload(
                      'dl_alumni',
                      `SIMAHAD_Database_Alumni_${downloadAlumniYear}_${dateStamp}.xlsx`,
                      [buildAlumniSheetSpec(list, lbl), buildYearSummarySheetSpec()],
                      `Database Alumni (${lbl})`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const list =
                      downloadAlumniYear === 'ALL'
                        ? alumniStudents
                        : alumniStudents.filter((s) => (s.graduationOutput?.graduationYear || s.graduationYear) === downloadAlumniYear);
                    runCsvDownload(
                      `SIMAHAD_Database_Alumni_${downloadAlumniYear}_${dateStamp}.csv`,
                      buildAlumniSheetSpec(list, downloadAlumniYear),
                      `Database Alumni (${downloadAlumniYear})`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            {/* Card 3: Database Minat & Bakat */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#093F69] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#005F99]" /> Database Minat, Bakat &amp; Potensi Awal
                  </span>
                  <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                    {students.length} data
                  </span>
                </div>
                <p className="text-[#475569] leading-relaxed">
                  Seluruh data minat &amp; bakat dari formulir pengisian login pertama mahasantri: hafalan Al-Qur’an awal, hafalan Hadits awal, penguasaan bahasa asing, dan minat olahraga/bakat.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportingKey === 'dl_minat'}
                  onClick={() =>
                    void runExcelDownload(
                      'dl_minat',
                      `SIMAHAD_Database_Minat_Bakat_${dateStamp}.xlsx`,
                      buildInterestBreakdownSheets(students, 'Seluruh Mahasantri & Alumni'),
                      'Database Minat & Bakat Mahasantri'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#1A9343] rounded-lg hover:bg-emerald-700"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runCsvDownload(
                      `SIMAHAD_Database_Minat_Bakat_${dateStamp}.csv`,
                      buildInterestsSheetSpec(students, 'Seluruh Mahasantri & Alumni'),
                      'Database Minat & Bakat Mahasantri'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            {/* Card 4: Master Mahasantri Aktif */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#093F69] flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#005F99]" /> Database Master Mahasantri Aktif
                  </span>
                  <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                    {activeStudents.length} aktif
                  </span>
                </div>
                <p className="text-[#475569] leading-relaxed">
                  Data identitas mahasantri aktif, fakultas/prodi, penempatan asrama-lantai-kamar, domisili asal, serta kontak WhatsApp Ayah dan Ibu Kandung.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportingKey === 'dl_aktif'}
                  onClick={() =>
                    void runExcelDownload(
                      'dl_aktif',
                      `SIMAHAD_Master_Mahasantri_Aktif_${dateStamp}.xlsx`,
                      [buildActiveStudentsSheetSpec()],
                      'Database Master Mahasantri Aktif'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runCsvDownload(
                      `SIMAHAD_Master_Mahasantri_Aktif_${dateStamp}.csv`,
                      buildActiveStudentsSheetSpec(),
                      'Database Master Mahasantri Aktif'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            {/* Card 5: Asrama & Okupansi Kamar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#093F69] flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#005F99]" /> Database Asrama &amp; Okupansi Kamar
                  </span>
                  <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                    {dataset.rooms.length} kamar
                  </span>
                </div>
                <p className="text-[#475569] leading-relaxed">
                  Rekap lengkap seluruh kamar Ma’had Putra &amp; Putri, kapasitas, jumlah penghuni aktif, sisa kuota, serta daftar nama penghuni setiap kamar.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportingKey === 'dl_rooms'}
                  onClick={() =>
                    void runExcelDownload(
                      'dl_rooms',
                      `SIMAHAD_Database_Asrama_Kamar_${dateStamp}.xlsx`,
                      [buildDormRoomsSheetSpec()],
                      'Database Asrama & Okupansi Kamar'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runCsvDownload(
                      `SIMAHAD_Database_Asrama_Kamar_${dateStamp}.csv`,
                      buildDormRoomsSheetSpec(),
                      'Database Asrama & Okupansi Kamar'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-[#1E293B] border border-slate-200 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
            </div>

            {/* Card 6: Inventaris Kamar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#093F69] flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#005F99]" /> Inventaris Kamar Asrama
                  </span>
                  <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                    {dataset.rooms.length} kamar
                  </span>
                </div>
                <p className="text-[#475569] leading-relaxed">
                  Daftar barang setiap kamar beserta jumlah dan kondisinya: rekap per gedung, rincian Putra &amp; Putri, dan barang yang perlu diperbaiki.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportingKey === 'dl_inventory'}
                  onClick={() =>
                    void runExcelDownload(
                      'dl_inventory',
                      `SIMAHAD_Inventaris_Kamar_${dateStamp}.xlsx`,
                      buildInventorySheets(
                        dataset,
                        new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' })
                      ),
                      'Inventaris Kamar Asrama'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA]"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Unduh Excel (.xlsx)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Alumni */}
      <Modal
        open={Boolean(detailAlumni)}
        title={detailAlumni ? `Detail Alumni · ${detailAlumni.fullName}` : 'Detail Alumni'}
        subtitle={
          detailAlumni
            ? `NIM ${detailAlumni.nim} · Angkatan ${detailAlumni.cohort} · Lulus ${detailAlumni.graduationOutput?.graduationYear || detailAlumni.graduationYear || '-'}`
            : undefined
        }
        onClose={() => setDetailAlumni(null)}
        maxWidth="max-w-2xl"
      >
        {detailAlumni && (() => {
          const o = detailAlumni.graduationOutput;
          return (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <p className="text-[#64748B]">Masa Pembinaan</p>
                  <p className="font-semibold text-[#1E293B]">{formatCoachingDuration(o?.coachingDuration)}</p>
                </div>
                <div>
                  <p className="text-[#64748B]">Fakultas / Prodi</p>
                  <p className="font-semibold text-[#1E293B]">{prodiName(detailAlumni.studyProgramId)}</p>
                </div>
                <div>
                  <p className="text-[#64748B]">Riwayat Asrama</p>
                  <p className="font-semibold text-[#1E293B]">
                    {o?.releasedDormitoryName || dormName(detailAlumni.dormitoryId)}
                    {o?.releasedRoomNumber ? ` · Kamar ${o.releasedRoomNumber}` : ''}
                  </p>
                </div>
              </div>

              {o && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 font-semibold text-[#093F69] flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#1A9343]" /> Output Pembinaan (Masuk vs Lulus)
                  </div>
                  <div className="divide-y divide-slate-100">
                    <div className="px-4 py-2.5 grid grid-cols-3 gap-2">
                      <span className="font-medium text-[#475569]">Hafalan Al-Qur’an</span>
                      <span>
                        {formatQuranMemorization(o.entryQuranCategory, o.entryQuranCustom)} →{' '}
                        <strong>{formatQuranMemorization(o.exitQuranCategory, o.exitQuranCustom)}</strong>
                      </span>
                      <span className="font-semibold text-[#15803D] text-right">{o.quranDeltaLabel}</span>
                    </div>
                    <div className="px-4 py-2.5 grid grid-cols-3 gap-2">
                      <span className="font-medium text-[#475569]">Hafalan Hadits</span>
                      <span>
                        {formatHadithMemorization(o.entryHadithCategory, o.entryHadithCustom)} →{' '}
                        <strong>{formatHadithMemorization(o.exitHadithCategory, o.exitHadithCustom)}</strong>
                      </span>
                      <span className="font-semibold text-[#15803D] text-right">{o.hadithDeltaLabel}</span>
                    </div>
                    <div className="px-4 py-2.5 grid grid-cols-3 gap-2">
                      <span className="font-medium text-[#475569]">Bahasa Asing</span>
                      <span>
                        {formatForeignLanguages(o.entryForeignLanguages, o.entryForeignLanguageCustom)} →{' '}
                        <strong>{formatForeignLanguages(o.exitForeignLanguages, o.exitForeignLanguageCustom)}</strong>
                      </span>
                      <span className="font-semibold text-[#15803D] text-right">{o.languageDeltaLabel}</span>
                    </div>
                    <div className="px-4 py-2.5 grid grid-cols-3 gap-2">
                      <span className="font-medium text-[#475569]">Minat &amp; Olahraga</span>
                      <span className="col-span-2">
                        {o.entrySportsInterest || '-'} → <strong>{o.exitSportsInterest || '-'}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 border border-slate-200 rounded-lg space-y-1">
                  <p className="font-semibold text-[#093F69] flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-[#1A9343]" /> Prestasi &amp; Refleksi
                  </p>
                  <p className="text-[#334155]">{o?.achievementsSummary || '-'}</p>
                  {o?.reflectionNote && <p className="text-[#64748B] italic">&ldquo;{o.reflectionNote}&rdquo;</p>}
                </div>
                <div className="p-3 border border-slate-200 rounded-lg space-y-1">
                  <p className="font-semibold text-[#093F69]">Kontak Alumni</p>
                  <p className="text-[#334155]">WA: {o?.postGradPhone || detailAlumni.phone || '-'}</p>
                  <p className="text-[#334155]">Email: {o?.postGradEmail || detailAlumni.email || '-'}</p>
                  {o?.submittedAt && (
                    <p className="text-[11px] text-[#64748B]">Tercatat: {formatDateTimeWita(o.submittedAt)}</p>
                  )}
                </div>
              </div>

              {isAdmin && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <p className="text-amber-950 leading-relaxed">
                    Terlanjur menjadi alumni padahal masih masa pembinaan? Kembalikan statusnya menjadi mahasantri aktif.
                  </p>
                  <button
                    type="button"
                    disabled={savingAccess}
                    onClick={() => setRevertTarget(detailAlumni)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap"
                  >
                    Kembalikan ke Mahasantri Aktif
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(unlockConfirm)}
        title="Buka Akses Formulir Kelulusan?"
        message={`Akses Formulir Output Pembinaan & Kelulusan akan dibuka untuk ${unlockConfirm?.label ?? ''}. Formulir yang mereka kirim tetap harus diverifikasi Admin di menu Verifikasi Akun → Verifikasi Alumni sebelum akunnya menjadi alumni.`}
        confirmLabel={savingAccess ? 'Memproses...' : 'Ya, Buka Akses'}
        onConfirm={() => {
          const payload = unlockConfirm?.payload;
          setUnlockConfirm(null);
          if (payload) void updateGraduationAccess(payload);
        }}
        onCancel={() => setUnlockConfirm(null)}
      />

      <ConfirmDialog
        open={Boolean(revertTarget)}
        title="Kembalikan ke Mahasantri Aktif?"
        message={
          revertTarget
            ? `Status alumni ${revertTarget.fullName} (${revertTarget.nim}) akan dibatalkan. Akunnya kembali menjadi mahasantri aktif dan ditempatkan lagi di kamar lamanya bila kamar itu masih tersedia; bila tidak, tempatkan lewat Mutasi Kamar. Data output kelulusan yang terlanjur terisi akan dihapus.`
            : ''
        }
        confirmLabel={savingAccess ? 'Memproses...' : 'Ya, Kembalikan'}
        danger
        onConfirm={() => {
          if (revertTarget) void handleRevertAlumni(revertTarget);
        }}
        onCancel={() => {
          if (!savingAccess) setRevertTarget(null);
        }}
      />
    </div>
  );
}
