/**
 * Logika domain Pembinaan Keagamaan (Tahfidz, Halaqah Tahsin/Kitab, Program Bahasa, Mutaba'ah Yaumiyah).
 * Fungsi murni tanpa efek samping agar dapat dipakai server, antarmuka, dan uji otomatis.
 */
import type {
  HalaqahGroup,
  HalaqahMeeting,
  LanguageRecord,
  MutabaahEntry,
  MutabaahPrayerKey,
  MutabaahPrayerStatus,
  ReligiousProgramSettings,
  SimahadDataset,
  TahfidzRecord,
  UserAccount,
} from '../types/simahad.ts';
import { computeMemorizationProgress, type MemorizationProgress } from './quranCatalog.ts';

export const PRAYER_KEYS: MutabaahPrayerKey[] = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];

export const PRAYER_LABELS: Record<MutabaahPrayerKey, string> = {
  subuh: 'Subuh',
  dzuhur: 'Dzuhur',
  ashar: 'Ashar',
  maghrib: 'Maghrib',
  isya: 'Isya',
};

export const PRAYER_STATUS_LABELS: Record<MutabaahPrayerStatus, string> = {
  JAMAAH: 'Berjamaah',
  MUNFARID: 'Sendiri',
  TIDAK: 'Terlewat',
  UDZUR: 'Udzur',
};

export const LANGUAGE_LEVEL_LABELS = {
  MUBTADI: 'Mubtadi’ (Pemula)',
  MUTAWASSITH: 'Mutawassith (Menengah)',
  MUTAQADDIM: 'Mutaqaddim (Mahir)',
} as const;

export const LANGUAGE_LABELS = { ARAB: 'Bahasa Arab', INGGRIS: 'Bahasa Inggris' } as const;

export const HALAQAH_PROGRAM_LABELS = { TAHSIN: 'Tahsin Al-Qur’an', KAJIAN_KITAB: 'Kajian Kitab' } as const;

/** Jumlah hari ke belakang yang masih boleh diisi/diubah mahasantri pada mutaba'ah (hari ini + 2 hari sebelumnya). */
export const MUTABAAH_EDIT_WINDOW_DAYS = 3;

export function buildDefaultReligiousSettings(nowIso = new Date().toISOString()): ReligiousProgramSettings {
  return {
    tahfidzTargetJuz: 2,
    tilawahTargetPages: 2,
    mufradatWeeklyTarget: 35,
    updatedAt: nowIso,
    updatedBy: 'Sistem',
  };
}

/** Memastikan koleksi Pembinaan Keagamaan selalu ada (dataset lama, cadangan lama, atau hasil sinkronisasi). */
export function ensureReligiousCollections(dataset: SimahadDataset, nowIso = new Date().toISOString()): SimahadDataset {
  if (!Array.isArray(dataset.tahfidzRecords)) dataset.tahfidzRecords = [];
  if (!Array.isArray(dataset.halaqahGroups)) dataset.halaqahGroups = [];
  if (!Array.isArray(dataset.halaqahMeetings)) dataset.halaqahMeetings = [];
  if (!Array.isArray(dataset.languageRecords)) dataset.languageRecords = [];
  if (!Array.isArray(dataset.languageLevels)) dataset.languageLevels = [];
  if (!Array.isArray(dataset.mutabaahEntries)) dataset.mutabaahEntries = [];
  if (!dataset.religiousSettings || typeof dataset.religiousSettings !== 'object') {
    dataset.religiousSettings = buildDefaultReligiousSettings(nowIso);
  }
  return dataset;
}

/** Tanggal hari ini (YYYY-MM-DD) menurut zona waktu WITA (Asia/Makassar, UTC+8). */
export function todayWitaDate(now: Date = new Date()): string {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isValidIsoDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

// ---------------------------------------------------------------------------
// TAHFIDZ
// ---------------------------------------------------------------------------

export function clampScore(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n);
}

/** Predikat setoran hafalan berdasarkan nilai akhir 0..100. Nilai di bawah 60 = Rasib (wajib mengulang). */
export function gradeTahfidzScore(score: number): { grade: string; passed: boolean } {
  if (score >= 90) return { grade: 'Mumtaz', passed: true };
  if (score >= 80) return { grade: 'Jayyid Jiddan', passed: true };
  if (score >= 70) return { grade: 'Jayyid', passed: true };
  if (score >= 60) return { grade: 'Maqbul', passed: true };
  return { grade: 'Rasib (Mengulang)', passed: false };
}

export function computeTahfidzFinalScore(fluencyScore: number, tajwidScore: number): number {
  return Math.round(fluencyScore * 0.6 + tajwidScore * 0.4);
}

/** Progres hafalan seorang mahasantri: hanya setoran ZIYADAH yang lulus yang dihitung. */
export function computeStudentTahfidzProgress(records: TahfidzRecord[], studentId: string): MemorizationProgress {
  return computeMemorizationProgress(
    records
      .filter((r) => r.studentId === studentId && r.depositType === 'ZIYADAH' && r.passed)
      .map((r) => ({ surahNumber: r.surahNumber, ayahFrom: r.ayahFrom, ayahTo: r.ayahTo }))
  );
}

// ---------------------------------------------------------------------------
// MUTABA'AH YAUMIYAH
// ---------------------------------------------------------------------------

const PRAYER_STATUSES: MutabaahPrayerStatus[] = ['JAMAAH', 'MUNFARID', 'TIDAK', 'UDZUR'];

export function normalizePrayerStatus(value: unknown): MutabaahPrayerStatus {
  return PRAYER_STATUSES.includes(value as MutabaahPrayerStatus) ? (value as MutabaahPrayerStatus) : 'TIDAK';
}

/**
 * Skor mutaba'ah harian (0..100):
 * - Salat wajib: berjamaah 2 poin, sendiri 1 poin, terlewat 0; udzur tidak dihitung.
 * - Tilawah: 2 poin bila mencapai target halaman, 1 poin bila ada tilawah.
 * - Qiyamul lail, dhuha, puasa sunnah, dzikir pagi, dzikir petang: masing-masing 1 poin.
 *   Puasa sunnah hanya menambah poin (bonus), tidak mengurangi bila tidak dilakukan.
 */
export function computeMutabaahScore(
  entry: Pick<MutabaahEntry, 'prayers' | 'tilawahPages' | 'qiyamulLail' | 'dhuha' | 'puasaSunnah' | 'dzikirPagi' | 'dzikirPetang'>,
  tilawahTargetPages: number
): number {
  let earned = 0;
  let possible = 0;
  for (const key of PRAYER_KEYS) {
    const status = entry.prayers[key];
    if (status === 'UDZUR') continue;
    possible += 2;
    if (status === 'JAMAAH') earned += 2;
    else if (status === 'MUNFARID') earned += 1;
  }
  possible += 2;
  if (entry.tilawahPages >= Math.max(1, tilawahTargetPages)) earned += 2;
  else if (entry.tilawahPages > 0) earned += 1;

  for (const flag of [entry.qiyamulLail, entry.dhuha, entry.dzikirPagi, entry.dzikirPetang]) {
    possible += 1;
    if (flag) earned += 1;
  }
  if (entry.puasaSunnah) earned += 1;

  if (possible === 0) return 0;
  return Math.min(100, Math.round((earned / possible) * 100));
}

export function isMutabaahDateEditable(date: string, today: string): boolean {
  if (!isValidIsoDate(date)) return false;
  const earliest = shiftDate(today, -(MUTABAAH_EDIT_WINDOW_DAYS - 1));
  return date >= earliest && date <= today;
}

export interface MutabaahRecap {
  daysFilled: number;
  averageScore: number | null;
  jamaahRate: number | null; // % salat berjamaah dari salat yang wajib dihitung
  totalTilawahPages: number;
}

export function summarizeMutabaah(entries: MutabaahEntry[]): MutabaahRecap {
  if (entries.length === 0) {
    return { daysFilled: 0, averageScore: null, jamaahRate: null, totalTilawahPages: 0 };
  }
  let jamaah = 0;
  let counted = 0;
  for (const e of entries) {
    for (const key of PRAYER_KEYS) {
      if (e.prayers[key] === 'UDZUR') continue;
      counted += 1;
      if (e.prayers[key] === 'JAMAAH') jamaah += 1;
    }
  }
  return {
    daysFilled: entries.length,
    averageScore: Math.round(entries.reduce((sum, e) => sum + e.scorePercent, 0) / entries.length),
    jamaahRate: counted > 0 ? Math.round((jamaah / counted) * 100) : null,
    totalTilawahPages: entries.reduce((sum, e) => sum + e.tilawahPages, 0),
  };
}

// ---------------------------------------------------------------------------
// HALAQAH
// ---------------------------------------------------------------------------

/** Pengampu halaqah, Admin, atau Pengasuh asrama terkait boleh mencatat pertemuan. */
export function canRecordHalaqahMeeting(user: UserAccount, group: HalaqahGroup): boolean {
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR') return true;
  if (group.teacherId === user.id) return true;
  return user.role === 'PENGASUH' && (!user.scopeDormitoryId || user.scopeDormitoryId === group.dormitoryId);
}

export function canManageHalaqahGroup(user: UserAccount, dormitoryId: string): boolean {
  if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN_OPERATOR') return true;
  return user.role === 'PENGASUH' && (!user.scopeDormitoryId || user.scopeDormitoryId === dormitoryId);
}

export interface HalaqahStudentRecap {
  meetings: number;
  present: number;
  attendanceRate: number | null;
  averageScore: number | null;
}

export function summarizeHalaqahForStudent(meetings: HalaqahMeeting[], studentId: string): HalaqahStudentRecap {
  let count = 0;
  let present = 0;
  const scores: number[] = [];
  for (const m of meetings) {
    const entry = m.entries.find((e) => e.studentId === studentId);
    if (!entry) continue;
    count += 1;
    if (entry.attendance === 'HADIR') present += 1;
    if (typeof entry.score === 'number') scores.push(entry.score);
  }
  return {
    meetings: count,
    present,
    attendanceRate: count > 0 ? Math.round((present / count) * 100) : null,
    averageScore: scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
  };
}

// ---------------------------------------------------------------------------
// PROGRAM BAHASA
// ---------------------------------------------------------------------------

/** Total kosakata yang disetor dalam rentang 7 hari yang berakhir pada `endDate`. */
export function countWeeklyMufradat(records: LanguageRecord[], studentId: string, endDate: string, language?: string): number {
  const start = shiftDate(endDate, -6);
  return records
    .filter(
      (r) =>
        r.studentId === studentId &&
        r.recordType === 'SETORAN_MUFRADAT' &&
        (!language || r.language === language) &&
        r.date >= start &&
        r.date <= endDate
    )
    .reduce((sum, r) => sum + r.wordCount, 0);
}

/** Ringkasan capaian keagamaan satu mahasantri — dipakai Dashboard dan referensi penilaian LHPM. */
export interface ReligiousStudentSummary {
  tahfidz: MemorizationProgress;
  tahfidzTargetJuz: number;
  tahfidzLastDeposit?: TahfidzRecord;
  halaqah: HalaqahStudentRecap;
  mufradatThisWeek: number;
  mufradatWeeklyTarget: number;
  languageViolations30d: number;
  mutabaah7d: MutabaahRecap;
}

export function buildReligiousStudentSummary(
  dataset: Pick<
    SimahadDataset,
    'tahfidzRecords' | 'halaqahMeetings' | 'languageRecords' | 'mutabaahEntries' | 'religiousSettings'
  >,
  studentId: string,
  today: string
): ReligiousStudentSummary {
  const tahfidzRecords = dataset.tahfidzRecords ?? [];
  const settings = dataset.religiousSettings ?? buildDefaultReligiousSettings();
  const weekStart = shiftDate(today, -6);
  const monthStart = shiftDate(today, -29);
  const ownDeposits = tahfidzRecords
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
  return {
    tahfidz: computeStudentTahfidzProgress(tahfidzRecords, studentId),
    tahfidzTargetJuz: settings.tahfidzTargetJuz,
    tahfidzLastDeposit: ownDeposits[0],
    halaqah: summarizeHalaqahForStudent(dataset.halaqahMeetings ?? [], studentId),
    mufradatThisWeek: countWeeklyMufradat(dataset.languageRecords ?? [], studentId, today),
    mufradatWeeklyTarget: settings.mufradatWeeklyTarget,
    languageViolations30d: (dataset.languageRecords ?? []).filter(
      (r) => r.studentId === studentId && r.recordType === 'PELANGGARAN_ZONA' && r.date >= monthStart && r.date <= today
    ).length,
    mutabaah7d: summarizeMutabaah(
      (dataset.mutabaahEntries ?? []).filter((e) => e.studentId === studentId && e.date >= weekStart && e.date <= today)
    ),
  };
}
