import type { Activity, Student } from '../types/simahad.ts';
import { todayWitaDate } from './religiousCoaching.ts';
import { doesActivityOccurOnDate } from './activityWindow.ts';
import { normalizeWhatsappNumber } from './whatsapp.ts';

export const QURAN_MEMORIZATION_OPTIONS = [
  '5 Juz',
  '10 Juz',
  '15 Juz',
  '20 Juz',
  '25 Juz',
  '30 Juz',
  'Lainnya',
] as const;

export const HADITH_MEMORIZATION_OPTIONS = [
  '5 Hadits',
  '10 Hadits',
  '25 Hadits',
  '50 Hadits',
  '100 Hadits',
  'Lainnya',
] as const;

/** Pilihan "Tidak Ada" untuk hafalan pada formulir minat & bakat login pertama mahasantri. */
export const MEMORIZATION_NONE = 'Tidak Ada';
export const ENTRY_QURAN_MEMORIZATION_OPTIONS = [MEMORIZATION_NONE, ...QURAN_MEMORIZATION_OPTIONS] as const;
export const ENTRY_HADITH_MEMORIZATION_OPTIONS = [MEMORIZATION_NONE, ...HADITH_MEMORIZATION_OPTIONS] as const;

/** Pilihan cabang olahraga pada formulir minat & bakat login pertama mahasantri. */
export const SPORTS_OPTIONS = [
  'Sepak Bola',
  'Futsal',
  'Bola Voli',
  'Bola Basket',
  'Bulu Tangkis',
  'Tenis Meja',
  'Atletik / Lari',
  'Renang',
  'Pencak Silat',
  'Panahan',
  'Catur',
  'Lainnya',
] as const;

/** Menyusun isian bidang olahraga dari pilihan, mis. "Futsal, Bulu Tangkis, Lainnya (Sepak Takraw)". */
export function composeSportsInterest(selected: string[], custom: string): string {
  const valid = new Set<string>(SPORTS_OPTIONS as readonly string[]);
  return SPORTS_OPTIONS.filter((o) => valid.has(o) && selected.includes(o))
    .map((o) => (o === 'Lainnya' ? (custom.trim() ? `Lainnya (${custom.trim()})` : 'Lainnya') : o))
    .join(', ');
}

/** Membaca kembali isian bidang olahraga menjadi pilihan; teks di luar daftar dianggap "Lainnya". */
export function parseSportsInterest(value?: string): { selected: string[]; custom: string } {
  let rest = String(value ?? '').trim();
  const customParts: string[] = [];
  const lainnya = rest.match(/Lainnya\s*\((.*)\)/);
  let hasLainnya = /(^|,\s*)Lainnya(\s*\(|\s*,|\s*$)/.test(rest);
  if (lainnya) {
    customParts.push(lainnya[1].trim());
    rest = rest.replace(lainnya[0], '');
  }
  const selected = new Set<string>();
  for (const part of rest.split(',').map((p) => p.trim()).filter(Boolean)) {
    const known = (SPORTS_OPTIONS as readonly string[]).find((o) => o.toLowerCase() === part.toLowerCase());
    if (known && known !== 'Lainnya') selected.add(known);
    else if (part !== 'Lainnya') customParts.push(part);
  }
  if (customParts.length > 0) hasLainnya = true;
  if (hasLainnya) selected.add('Lainnya');
  return { selected: SPORTS_OPTIONS.filter((o) => selected.has(o)), custom: customParts.filter(Boolean).join(', ') };
}

export const FOREIGN_LANGUAGE_OPTIONS = [
  'Bahasa Inggris',
  'Bahasa Arab',
  'Bahasa Mandarin',
  'Bahasa Jerman',
  'Lainnya',
] as const;

export interface StudentInterestsInput {
  quranMemorizationCategory?: string;
  quranMemorizationCustom?: string;
  hadithMemorizationCategory?: string;
  hadithMemorizationCustom?: string;
  foreignLanguages?: string[];
  foreignLanguageCustom?: string;
  sportsInterest?: string;
}

export interface NormalizedStudentInterests {
  quranMemorizationCategory: string;
  quranMemorizationCustom: string;
  hadithMemorizationCategory: string;
  hadithMemorizationCustom: string;
  foreignLanguages: string[];
  foreignLanguageCustom: string;
  sportsInterest: string;
}

function cleanText(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeStudentInterestsInput(input: StudentInterestsInput): NormalizedStudentInterests {
  const rawQuranCat = cleanText(input.quranMemorizationCategory, 40);
  const quranMemorizationCategory = (ENTRY_QURAN_MEMORIZATION_OPTIONS as readonly string[]).includes(rawQuranCat)
    ? rawQuranCat
    : '';
  const quranMemorizationCustom =
    quranMemorizationCategory === 'Lainnya' ? cleanText(input.quranMemorizationCustom, 120) : '';

  const rawHadithCat = cleanText(input.hadithMemorizationCategory, 40);
  const hadithMemorizationCategory = (ENTRY_HADITH_MEMORIZATION_OPTIONS as readonly string[]).includes(rawHadithCat)
    ? rawHadithCat
    : '';
  const hadithMemorizationCustom =
    hadithMemorizationCategory === 'Lainnya' ? cleanText(input.hadithMemorizationCustom, 120) : '';

  const validLangs = new Set<string>(FOREIGN_LANGUAGE_OPTIONS as readonly string[]);
  const foreignLanguages = Array.isArray(input.foreignLanguages)
    ? Array.from(new Set(input.foreignLanguages.map((l) => cleanText(l, 40)).filter((l) => validLangs.has(l))))
    : [];
  const foreignLanguageCustom = foreignLanguages.includes('Lainnya')
    ? cleanText(input.foreignLanguageCustom, 160)
    : '';

  const sportsInterest = cleanText(input.sportsInterest, 200);

  return {
    quranMemorizationCategory,
    quranMemorizationCustom,
    hadithMemorizationCategory,
    hadithMemorizationCustom,
    foreignLanguages,
    foreignLanguageCustom,
    sportsInterest,
  };
}

export function validateStudentInterests(
  input: StudentInterestsInput,
  options: { requireReligiousSelection?: boolean } = {}
): { ok: true; data: NormalizedStudentInterests } | { ok: false; error: string } {
  const data = normalizeStudentInterestsInput(input);
  if (options.requireReligiousSelection !== false) {
    if (!data.quranMemorizationCategory) {
      return { ok: false, error: 'Silakan pilih kategori hafalan Al-Qur’an (atau pilih Lainnya untuk mengisi manual).' };
    }
    if (!data.hadithMemorizationCategory) {
      return { ok: false, error: 'Silakan pilih kategori hafalan Hadits (atau pilih Lainnya untuk mengisi manual).' };
    }
  }
  if (data.quranMemorizationCategory === 'Lainnya' && !data.quranMemorizationCustom) {
    return { ok: false, error: 'Mohon isi jumlah/keterangan hafalan Al-Qur’an pada kolom pengisian manual.' };
  }
  if (data.hadithMemorizationCategory === 'Lainnya' && !data.hadithMemorizationCustom) {
    return { ok: false, error: 'Mohon isi jumlah/keterangan hafalan Hadits pada kolom pengisian manual.' };
  }
  if (data.foreignLanguages.includes('Lainnya') && !data.foreignLanguageCustom) {
    return { ok: false, error: 'Mohon isi penguasaan bahasa asing lainnya pada kolom pengisian manual.' };
  }
  return { ok: true, data };
}

export function formatQuranMemorization(category?: string, custom?: string): string {
  if (!category) return '-';
  if (category === 'Lainnya') {
    return custom?.trim() ? `Lainnya: ${custom.trim()}` : 'Lainnya';
  }
  return category;
}

export function formatHadithMemorization(category?: string, custom?: string): string {
  if (!category) return '-';
  if (category === 'Lainnya') {
    return custom?.trim() ? `Lainnya: ${custom.trim()}` : 'Lainnya';
  }
  return category;
}

export function formatForeignLanguages(langs?: string[], custom?: string): string {
  if (!langs || langs.length === 0) return '-';
  return langs
    .map((l) => (l === 'Lainnya' && custom?.trim() ? `Lainnya (${custom.trim()})` : l))
    .join(', ');
}

/**
 * Validasi nomor HP/WhatsApp Ayah & Ibu wajib diisi dan TIDAK BOLEH sama dengan nomor HP Mahasantri.
 * Perbandingan memakai bentuk ternormalisasi (628...) agar 0812... dan +62812... terdeteksi sama.
 */
export function validateParentWhatsappNumbers(params: {
  studentPhone?: string | null;
  fatherPhone?: string | null;
  motherPhone?: string | null;
}):
  | { ok: true; studentNorm: string | null; fatherNorm: string; motherNorm: string }
  | { ok: false; error: string } {
  const rawFather = String(params.fatherPhone ?? '').trim();
  const rawMother = String(params.motherPhone ?? '').trim();
  if (!rawFather) {
    return { ok: false, error: 'Nomor HP / WhatsApp Ayah wajib diisi.' };
  }
  if (!rawMother) {
    return { ok: false, error: 'Nomor HP / WhatsApp Ibu wajib diisi.' };
  }

  const fatherNorm = normalizeWhatsappNumber(rawFather);
  if (!fatherNorm) {
    return {
      ok: false,
      error: 'Format Nomor HP / WhatsApp Ayah tidak valid. Gunakan nomor seluler Indonesia (contoh: 0812xxxxxxxx).',
    };
  }

  const motherNorm = normalizeWhatsappNumber(rawMother);
  if (!motherNorm) {
    return {
      ok: false,
      error: 'Format Nomor HP / WhatsApp Ibu tidak valid. Gunakan nomor seluler Indonesia (contoh: 0853xxxxxxxx).',
    };
  }

  const studentNorm = normalizeWhatsappNumber(params.studentPhone);
  const studentDigits = String(params.studentPhone ?? '').replace(/\D/g, '');
  const fatherDigits = rawFather.replace(/\D/g, '');
  const motherDigits = rawMother.replace(/\D/g, '');

  if (
    (studentNorm && studentNorm === fatherNorm) ||
    (studentDigits.length >= 9 && studentDigits === fatherDigits)
  ) {
    return {
      ok: false,
      error: 'Nomor HP / WhatsApp Ayah tidak boleh sama dengan Nomor HP Mahasantri.',
    };
  }
  if (
    (studentNorm && studentNorm === motherNorm) ||
    (studentDigits.length >= 9 && studentDigits === motherDigits)
  ) {
    return {
      ok: false,
      error: 'Nomor HP / WhatsApp Ibu tidak boleh sama dengan Nomor HP Mahasantri.',
    };
  }

  return { ok: true, studentNorm, fatherNorm, motherNorm };
}

export function isActivityVisibleToStudent(
  activity: Pick<Activity, 'targetScope' | 'targetFloorId' | 'status'>,
  student: Pick<Student, 'gender' | 'floorId'> | null | undefined,
  options: { includeCancelled?: boolean } = {}
): boolean {
  if (!options.includeCancelled && activity.status === 'DIBATALKAN') return false;
  if (!student) return !activity.targetScope || activity.targetScope === 'SEMUA';
  const scope = activity.targetScope || 'SEMUA';
  if (scope === 'SEMUA') return true;
  if (scope === 'PUTRA') return student.gender === 'PUTRA';
  if (scope === 'PUTRI') return student.gender === 'PUTRI';
  if (scope === 'LANTAI') {
    return !activity.targetFloorId || activity.targetFloorId === student.floorId;
  }
  return true;
}

export function filterActivitiesForView<
  T extends Pick<Activity, 'date' | 'recurrence' | 'recurrenceDays' | 'status' | 'targetScope' | 'targetFloorId'>
>(
  activities: T[],
  viewMode: 'SEMUA' | 'HARIAN' | 'MINGGUAN' | 'BULANAN',
  student?: Pick<Student, 'gender' | 'floorId'> | null,
  today: string = todayWitaDate()
): T[] {
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  return activities.filter((a) => {
    if (student && !isActivityVisibleToStudent(a, student, { includeCancelled: true })) {
      return false;
    }
    if (viewMode === 'SEMUA' || viewMode === 'BULANAN') return true;
    if (viewMode === 'HARIAN') {
      return (
        a.recurrence === 'HARIAN' ||
        (a.recurrence === 'HARI_TERTENTU' && doesActivityOccurOnDate(a, today)) ||
        a.date === today ||
        a.status === 'BERLANGSUNG'
      );
    }
    if (
      a.recurrence === 'HARIAN' ||
      a.recurrence === 'MINGGUAN' ||
      a.recurrence === 'HARI_TERTENTU' ||
      a.status === 'BERLANGSUNG'
    )
      return true;
    const actMs = Date.parse(`${a.date}T00:00:00Z`);
    if (!Number.isFinite(actMs) || !Number.isFinite(todayMs)) return true;
    const diffDays = Math.abs((actMs - todayMs) / (1000 * 60 * 60 * 24));
    return diffDays <= 7;
  });
}

export function getAttendanceBasisActivitiesForStudent<
  T extends Pick<Activity, 'id' | 'date' | 'startTime' | 'status' | 'targetScope' | 'targetFloorId'>
>(activities: T[], student: Pick<Student, 'gender' | 'floorId'> | null | undefined): T[] {
  return activities
    .filter(
      (a) =>
        a.status !== 'DIBATALKAN' &&
        a.status !== 'SELESAI' &&
        isActivityVisibleToStudent(a, student)
    )
    .slice()
    .sort((a, b) => {
      if (a.status === 'BERLANGSUNG' && b.status !== 'BERLANGSUNG') return -1;
      if (b.status === 'BERLANGSUNG' && a.status !== 'BERLANGSUNG') return 1;
      return b.date.localeCompare(a.date) || a.startTime.localeCompare(b.startTime);
    });
}
