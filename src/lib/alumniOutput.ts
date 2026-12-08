import type {
  CoachingDurationOption,
  GraduationOutputRecord,
  Student,
} from '../types/simahad.ts';
import {
  formatForeignLanguages,
  formatHadithMemorization,
  formatQuranMemorization,
  validateStudentInterests,
} from './studentCoachingHelpers.ts';

export const COACHING_DURATION_OPTIONS: { value: CoachingDurationOption; label: string }[] = [
  { value: '1_TAHUN', label: '1 Tahun (2 Semester)' },
  { value: '1_5_TAHUN', label: '1,5 Tahun (3 Semester)' },
  { value: '2_TAHUN', label: '2 Tahun (4 Semester)' },
];

export function formatCoachingDuration(duration?: CoachingDurationOption | string): string {
  const found = COACHING_DURATION_OPTIONS.find((d) => d.value === duration);
  return found ? found.label : duration || '-';
}

function cleanText(val: unknown, maxLen: number): string {
  return String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Mengekstrak estimasi jumlah Juz Al-Qur'an dari kategori atau teks isian manual
 * (contoh: "20 Juz" -> 20, "Lainnya" + "3,5 juz" -> 3.5, "Belum ada" -> 0).
 */
export function parseQuranJuzEstimate(category?: string, custom?: string): number | null {
  const source = category === 'Lainnya' ? (custom || '') : (category || '');
  const trimmed = source.trim();
  if (!trimmed) return null;
  if (/^(belum|0\b|tidak ada|nol)/i.test(trimmed)) return 0;
  const match = trimmed.match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const num = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(num) || num < 0 || num > 30) return null;
  return num;
}

/**
 * Mengekstrak estimasi jumlah Hadits dari kategori atau teks isian manual.
 */
export function parseHadithCountEstimate(category?: string, custom?: string): number | null {
  const source = category === 'Lainnya' ? (custom || '') : (category || '');
  const trimmed = source.trim();
  if (!trimmed) return null;
  if (/^(belum|0\b|tidak ada|nol)/i.test(trimmed)) return 0;
  const match = trimmed.match(/(\d+)/);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < 0 || num > 10000) return null;
  return num;
}

function countLanguages(langs?: string[], custom?: string): number {
  if (!Array.isArray(langs) || langs.length === 0) return 0;
  let total = 0;
  for (const l of langs) {
    if (l === 'Lainnya') {
      const parts = String(custom || '')
        .split(/[,;/]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      total += Math.max(1, parts.length);
    } else if (l.trim()) {
      total += 1;
    }
  }
  return total;
}

export interface GraduationComparisonResult {
  quranDelta: number | null;
  hadithDelta: number | null;
  languageDelta: number;
  quranDeltaLabel: string;
  hadithDeltaLabel: string;
  languageDeltaLabel: string;
  improvedCount: number;
}

export function computeGraduationComparison(
  entry: {
    quranCategory?: string;
    quranCustom?: string;
    hadithCategory?: string;
    hadithCustom?: string;
    foreignLanguages?: string[];
    foreignLanguageCustom?: string;
  },
  exit: {
    quranCategory?: string;
    quranCustom?: string;
    hadithCategory?: string;
    hadithCustom?: string;
    foreignLanguages?: string[];
    foreignLanguageCustom?: string;
  }
): GraduationComparisonResult {
  const qIn = parseQuranJuzEstimate(entry.quranCategory, entry.quranCustom);
  const qOut = parseQuranJuzEstimate(exit.quranCategory, exit.quranCustom);
  let quranDelta: number | null = null;
  let quranDeltaLabel = 'Tercatat';
  if (qIn !== null && qOut !== null) {
    quranDelta = Number((qOut - qIn).toFixed(1));
    if (quranDelta > 0) {
      quranDeltaLabel = `+${quranDelta} Juz (Meningkat)`;
    } else if (quranDelta === 0) {
      quranDeltaLabel = `Tetap (${qOut} Juz)`;
    } else {
      quranDeltaLabel = `${quranDelta} Juz`;
    }
  } else {
    const inFmt = formatQuranMemorization(entry.quranCategory, entry.quranCustom);
    const outFmt = formatQuranMemorization(exit.quranCategory, exit.quranCustom);
    quranDeltaLabel = inFmt === outFmt ? `Tetap (${outFmt})` : `${inFmt} → ${outFmt}`;
  }

  const hIn = parseHadithCountEstimate(entry.hadithCategory, entry.hadithCustom);
  const hOut = parseHadithCountEstimate(exit.hadithCategory, exit.hadithCustom);
  let hadithDelta: number | null = null;
  let hadithDeltaLabel = 'Tercatat';
  if (hIn !== null && hOut !== null) {
    hadithDelta = hOut - hIn;
    if (hadithDelta > 0) {
      hadithDeltaLabel = `+${hadithDelta} Hadits (Meningkat)`;
    } else if (hadithDelta === 0) {
      hadithDeltaLabel = `Tetap (${hOut} Hadits)`;
    } else {
      hadithDeltaLabel = `${hadithDelta} Hadits`;
    }
  } else {
    const inFmt = formatHadithMemorization(entry.hadithCategory, entry.hadithCustom);
    const outFmt = formatHadithMemorization(exit.hadithCategory, exit.hadithCustom);
    hadithDeltaLabel = inFmt === outFmt ? `Tetap (${outFmt})` : `${inFmt} → ${outFmt}`;
  }

  const lIn = countLanguages(entry.foreignLanguages, entry.foreignLanguageCustom);
  const lOut = countLanguages(exit.foreignLanguages, exit.foreignLanguageCustom);
  const languageDelta = lOut - lIn;
  let languageDeltaLabel: string;
  if (languageDelta > 0) {
    languageDeltaLabel = `+${languageDelta} Bahasa (Meningkat)`;
  } else if (languageDelta === 0) {
    const outFmt = formatForeignLanguages(exit.foreignLanguages, exit.foreignLanguageCustom);
    languageDeltaLabel = lOut > 0 ? `Tetap (${lOut} Bahasa)` : outFmt === '-' ? 'Belum diisi' : outFmt;
  } else {
    languageDeltaLabel = `${languageDelta} Bahasa`;
  }

  let improvedCount = 0;
  if (quranDelta !== null && quranDelta > 0) improvedCount += 1;
  if (hadithDelta !== null && hadithDelta > 0) improvedCount += 1;
  if (languageDelta > 0) improvedCount += 1;

  return {
    quranDelta,
    hadithDelta,
    languageDelta,
    quranDeltaLabel,
    hadithDeltaLabel,
    languageDeltaLabel,
    improvedCount,
  };
}

export interface GraduationOutputInput {
  graduationYear?: string;
  coachingDuration?: string;
  exitQuranCategory?: string;
  exitQuranCustom?: string;
  exitHadithCategory?: string;
  exitHadithCustom?: string;
  exitForeignLanguages?: string[];
  exitForeignLanguageCustom?: string;
  exitSportsInterest?: string;
  achievementsSummary?: string;
  postGradPhone?: string;
  postGradEmail?: string;
  reflectionNote?: string;
}

export function validateGraduationOutputInput(
  input: GraduationOutputInput
):
  | {
      ok: true;
      data: {
        graduationYear: string;
        coachingDuration: CoachingDurationOption;
        exitQuranCategory: string;
        exitQuranCustom: string;
        exitHadithCategory: string;
        exitHadithCustom: string;
        exitForeignLanguages: string[];
        exitForeignLanguageCustom: string;
        exitSportsInterest: string;
        achievementsSummary: string;
        postGradPhone: string;
        postGradEmail: string;
        reflectionNote: string;
      };
    }
  | { ok: false; error: string } {
  const graduationYear = cleanText(input.graduationYear, 10);
  if (!/^\d{4}$/.test(graduationYear)) {
    return { ok: false, error: 'Tahun kelulusan wajib diisi 4 digit (contoh: 2026).' };
  }

  const duration = cleanText(input.coachingDuration, 20) as CoachingDurationOption;
  if (!['1_TAHUN', '1_5_TAHUN', '2_TAHUN'].includes(duration)) {
    return { ok: false, error: 'Silakan pilih lama masa pembinaan di Ma’had (1 Tahun, 1,5 Tahun, atau 2 Tahun).' };
  }

  const interestsCheck = validateStudentInterests(
    {
      quranMemorizationCategory: input.exitQuranCategory,
      quranMemorizationCustom: input.exitQuranCustom,
      hadithMemorizationCategory: input.exitHadithCategory,
      hadithMemorizationCustom: input.exitHadithCustom,
      foreignLanguages: input.exitForeignLanguages,
      foreignLanguageCustom: input.exitForeignLanguageCustom,
      sportsInterest: input.exitSportsInterest,
    },
    { requireReligiousSelection: true }
  );
  if (!interestsCheck.ok) {
    return interestsCheck;
  }

  return {
    ok: true,
    data: {
      graduationYear,
      coachingDuration: duration,
      exitQuranCategory: interestsCheck.data.quranMemorizationCategory,
      exitQuranCustom: interestsCheck.data.quranMemorizationCustom,
      exitHadithCategory: interestsCheck.data.hadithMemorizationCategory,
      exitHadithCustom: interestsCheck.data.hadithMemorizationCustom,
      exitForeignLanguages: interestsCheck.data.foreignLanguages,
      exitForeignLanguageCustom: interestsCheck.data.foreignLanguageCustom,
      exitSportsInterest: interestsCheck.data.sportsInterest,
      achievementsSummary: cleanText(input.achievementsSummary, 400),
      postGradPhone: cleanText(input.postGradPhone, 30),
      postGradEmail: cleanText(input.postGradEmail, 120),
      reflectionNote: cleanText(input.reflectionNote, 600),
    },
  };
}

export function buildGraduationOutputRecord(
  student: Student,
  validated: Extract<ReturnType<typeof validateGraduationOutputInput>, { ok: true }>['data'],
  releasedPlacement: {
    dormitoryName?: string;
    floorName?: string;
    roomNumber?: string;
  },
  submittedAt = new Date().toISOString()
): GraduationOutputRecord {
  const comparison = computeGraduationComparison(
    {
      quranCategory: student.quranMemorizationCategory,
      quranCustom: student.quranMemorizationCustom,
      hadithCategory: student.hadithMemorizationCategory,
      hadithCustom: student.hadithMemorizationCustom,
      foreignLanguages: student.foreignLanguages,
      foreignLanguageCustom: student.foreignLanguageCustom,
    },
    {
      quranCategory: validated.exitQuranCategory,
      quranCustom: validated.exitQuranCustom,
      hadithCategory: validated.exitHadithCategory,
      hadithCustom: validated.exitHadithCustom,
      foreignLanguages: validated.exitForeignLanguages,
      foreignLanguageCustom: validated.exitForeignLanguageCustom,
    }
  );

  return {
    submittedAt,
    graduationYear: validated.graduationYear,
    coachingDuration: validated.coachingDuration,
    entryQuranCategory: student.quranMemorizationCategory || '',
    entryQuranCustom: student.quranMemorizationCustom || '',
    entryHadithCategory: student.hadithMemorizationCategory || '',
    entryHadithCustom: student.hadithMemorizationCustom || '',
    entryForeignLanguages: student.foreignLanguages ? [...student.foreignLanguages] : [],
    entryForeignLanguageCustom: student.foreignLanguageCustom || '',
    entrySportsInterest: student.sportsInterest || '',
    exitQuranCategory: validated.exitQuranCategory,
    exitQuranCustom: validated.exitQuranCustom,
    exitHadithCategory: validated.exitHadithCategory,
    exitHadithCustom: validated.exitHadithCustom,
    exitForeignLanguages: [...validated.exitForeignLanguages],
    exitForeignLanguageCustom: validated.exitForeignLanguageCustom,
    exitSportsInterest: validated.exitSportsInterest,
    quranDeltaLabel: comparison.quranDeltaLabel,
    hadithDeltaLabel: comparison.hadithDeltaLabel,
    languageDeltaLabel: comparison.languageDeltaLabel,
    achievementsSummary: validated.achievementsSummary,
    postGradPhone: validated.postGradPhone || student.phone,
    postGradEmail: validated.postGradEmail || student.email,
    reflectionNote: validated.reflectionNote,
    releasedDormitoryName: releasedPlacement.dormitoryName,
    releasedFloorName: releasedPlacement.floorName,
    releasedRoomNumber: releasedPlacement.roomNumber,
  };
}

export function isAlumniStudent(student: Pick<Student, 'coachingStatus' | 'graduationOutput'>): boolean {
  return student.coachingStatus === 'SELESAI' || Boolean(student.graduationOutput);
}
