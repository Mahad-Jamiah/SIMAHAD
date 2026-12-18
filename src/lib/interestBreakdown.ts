/**
 * Pengelompokan minat & bakat mahasantri per cabang, untuk unduhan Excel
 * (satu sheet per cabang + sheet Rekap) agar UPT. Ma’had mudah menjaring potensi mahasantri.
 */
import type { Student } from '../types/simahad';
import {
  FOREIGN_LANGUAGE_OPTIONS,
  HADITH_MEMORIZATION_OPTIONS,
  MEMORIZATION_NONE,
  QURAN_MEMORIZATION_OPTIONS,
  SPORTS_OPTIONS,
  parseSportsInterest,
} from './studentCoachingHelpers';

export type InterestCategory = 'Hafalan Al-Qur’an' | 'Hafalan Hadits' | 'Bahasa Asing' | 'Olahraga';

export interface InterestBranchMember {
  student: Student;
  /** Keterangan tambahan, mis. isian manual pada pilihan "Lainnya". */
  detail: string;
}

export interface InterestBranch {
  category: InterestCategory;
  /** Nama cabang yang tampil di Rekap, mis. "5 Juz", "Bahasa Inggris", "Futsal". */
  branch: string;
  /** Nama sheet Excel (maks. 31 karakter, tanpa karakter terlarang). */
  sheetName: string;
  members: InterestBranchMember[];
}

export interface InterestRecapRow {
  category: InterestCategory;
  branch: string;
  total: number;
  putra: number;
  putri: number;
  /** Nama sheet berisi daftar mahasantri; kosong bila cabang tidak dibuatkan sheet (mis. "Tidak Ada"). */
  sheetName: string;
}

export interface InterestBreakdown {
  branches: InterestBranch[];
  recap: InterestRecapRow[];
}

function safeSheetName(raw: string): string {
  return raw.replace(/[\\/*?:[\]]/g, '-').replace(/\s{2,}/g, ' ').trim().slice(0, 31);
}

export function buildInterestBreakdown(students: Student[]): InterestBreakdown {
  const branches: InterestBranch[] = [];
  const recap: InterestRecapRow[] = [];

  function addCategory(
    category: InterestCategory,
    options: readonly string[],
    sheetPrefix: string,
    pick: (s: Student) => { branch: string; detail: string }[],
    extraRecapBranches: string[] = []
  ) {
    const buckets = new Map<string, InterestBranchMember[]>();
    for (const s of students) {
      for (const { branch, detail } of pick(s)) {
        if (!buckets.has(branch)) buckets.set(branch, []);
        buckets.get(branch)!.push({ student: s, detail });
      }
    }
    // Urutan mengikuti daftar pilihan formulir; pilihan "tanpa sheet" (Tidak Ada / Belum Diisi) hanya masuk Rekap.
    for (const branch of [...options, ...extraRecapBranches]) {
      const members = buckets.get(branch) ?? [];
      const hasSheet = !extraRecapBranches.includes(branch) && members.length > 0;
      const label = branch === 'Lainnya' ? `${category} Lainnya` : branch;
      const sheetName = hasSheet ? safeSheetName(`${sheetPrefix}${branch === 'Lainnya' ? 'Lainnya' : branch}`) : '';
      if (hasSheet) branches.push({ category, branch: label, sheetName, members });
      if (members.length > 0 || !extraRecapBranches.includes(branch)) {
        recap.push({
          category,
          branch: label,
          total: members.length,
          putra: members.filter((m) => m.student.gender === 'PUTRA').length,
          putri: members.filter((m) => m.student.gender === 'PUTRI').length,
          sheetName,
        });
      }
    }
  }

  const NOT_FILLED = 'Belum Diisi';

  addCategory(
    'Hafalan Al-Qur’an',
    QURAN_MEMORIZATION_OPTIONS,
    'Quran ',
    (s) => {
      const cat = s.quranMemorizationCategory || NOT_FILLED;
      return [{ branch: cat, detail: cat === 'Lainnya' ? s.quranMemorizationCustom || '' : '' }];
    },
    [MEMORIZATION_NONE, NOT_FILLED]
  );

  addCategory(
    'Hafalan Hadits',
    HADITH_MEMORIZATION_OPTIONS,
    'Hadits ',
    (s) => {
      const cat = s.hadithMemorizationCategory || NOT_FILLED;
      return [{ branch: cat, detail: cat === 'Lainnya' ? s.hadithMemorizationCustom || '' : '' }];
    },
    [MEMORIZATION_NONE, NOT_FILLED]
  );

  addCategory(
    'Bahasa Asing',
    FOREIGN_LANGUAGE_OPTIONS,
    '',
    (s) => {
      const langs = (s.foreignLanguages || []).filter((l) => (FOREIGN_LANGUAGE_OPTIONS as readonly string[]).includes(l));
      if (langs.length === 0) return [{ branch: NOT_FILLED, detail: '' }];
      return langs.map((l) => ({ branch: l, detail: l === 'Lainnya' ? s.foreignLanguageCustom || '' : '' }));
    },
    [NOT_FILLED]
  );

  addCategory(
    'Olahraga',
    SPORTS_OPTIONS,
    '',
    (s) => {
      const parsed = parseSportsInterest(s.sportsInterest);
      if (parsed.selected.length === 0) return [{ branch: NOT_FILLED, detail: '' }];
      return parsed.selected.map((o) => ({ branch: o, detail: o === 'Lainnya' ? parsed.custom : '' }));
    },
    [NOT_FILLED]
  );

  // Nama sheet "Lainnya" per kategori dibuat jelas.
  for (const b of branches) {
    if (b.branch === 'Bahasa Asing Lainnya') b.sheetName = 'Bahasa Lainnya';
    if (b.branch === 'Olahraga Lainnya') b.sheetName = 'Olahraga Lainnya';
  }
  for (const r of recap) {
    if (r.branch === 'Bahasa Asing Lainnya' && r.sheetName) r.sheetName = 'Bahasa Lainnya';
    if (r.branch === 'Olahraga Lainnya' && r.sheetName) r.sheetName = 'Olahraga Lainnya';
  }

  return { branches, recap };
}
