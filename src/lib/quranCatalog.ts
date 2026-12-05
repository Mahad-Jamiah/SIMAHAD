/**
 * Katalog mushaf standar (rasm Utsmani, 6.236 ayat) untuk fitur Tahfidz.
 * Dipakai bersama oleh server (validasi setoran) dan antarmuka (pilihan surah, progres juz).
 */

export interface SurahInfo {
  number: number;
  name: string;
  ayahCount: number;
}

const SURAH_DATA: Array<[string, number]> = [
  ['Al-Fatihah', 7], ['Al-Baqarah', 286], ['Ali ‘Imran', 200], ['An-Nisa’', 176], ['Al-Ma’idah', 120],
  ['Al-An’am', 165], ['Al-A’raf', 206], ['Al-Anfal', 75], ['At-Taubah', 129], ['Yunus', 109],
  ['Hud', 123], ['Yusuf', 111], ['Ar-Ra’d', 43], ['Ibrahim', 52], ['Al-Hijr', 99],
  ['An-Nahl', 128], ['Al-Isra’', 111], ['Al-Kahf', 110], ['Maryam', 98], ['Taha', 135],
  ['Al-Anbiya’', 112], ['Al-Hajj', 78], ['Al-Mu’minun', 118], ['An-Nur', 64], ['Al-Furqan', 77],
  ['Asy-Syu’ara’', 227], ['An-Naml', 93], ['Al-Qasas', 88], ['Al-‘Ankabut', 69], ['Ar-Rum', 60],
  ['Luqman', 34], ['As-Sajdah', 30], ['Al-Ahzab', 73], ['Saba’', 54], ['Fatir', 45],
  ['Yasin', 83], ['As-Saffat', 182], ['Sad', 88], ['Az-Zumar', 75], ['Gafir', 85],
  ['Fussilat', 54], ['Asy-Syura', 53], ['Az-Zukhruf', 89], ['Ad-Dukhan', 59], ['Al-Jasiyah', 37],
  ['Al-Ahqaf', 35], ['Muhammad', 38], ['Al-Fath', 29], ['Al-Hujurat', 18], ['Qaf', 45],
  ['Az-Zariyat', 60], ['At-Tur', 49], ['An-Najm', 62], ['Al-Qamar', 55], ['Ar-Rahman', 78],
  ['Al-Waqi’ah', 96], ['Al-Hadid', 29], ['Al-Mujadilah', 22], ['Al-Hasyr', 24], ['Al-Mumtahanah', 13],
  ['As-Saff', 14], ['Al-Jumu’ah', 11], ['Al-Munafiqun', 11], ['At-Tagabun', 18], ['At-Talaq', 12],
  ['At-Tahrim', 12], ['Al-Mulk', 30], ['Al-Qalam', 52], ['Al-Haqqah', 52], ['Al-Ma’arij', 44],
  ['Nuh', 28], ['Al-Jinn', 28], ['Al-Muzzammil', 20], ['Al-Muddassir', 56], ['Al-Qiyamah', 40],
  ['Al-Insan', 31], ['Al-Mursalat', 50], ['An-Naba’', 40], ['An-Nazi’at', 46], ['‘Abasa', 42],
  ['At-Takwir', 29], ['Al-Infitar', 19], ['Al-Mutaffifin', 36], ['Al-Insyiqaq', 25], ['Al-Buruj', 22],
  ['At-Tariq', 17], ['Al-A’la', 19], ['Al-Gasyiyah', 26], ['Al-Fajr', 30], ['Al-Balad', 20],
  ['Asy-Syams', 15], ['Al-Lail', 21], ['Ad-Duha', 11], ['Asy-Syarh', 8], ['At-Tin', 8],
  ['Al-‘Alaq', 19], ['Al-Qadr', 5], ['Al-Bayyinah', 8], ['Az-Zalzalah', 8], ['Al-‘Adiyat', 11],
  ['Al-Qari’ah', 11], ['At-Takasur', 8], ['Al-‘Asr', 3], ['Al-Humazah', 9], ['Al-Fil', 5],
  ['Quraisy', 4], ['Al-Ma’un', 7], ['Al-Kausar', 3], ['Al-Kafirun', 6], ['An-Nasr', 3],
  ['Al-Lahab', 5], ['Al-Ikhlas', 4], ['Al-Falaq', 5], ['An-Nas', 6],
];

export const SURAHS: SurahInfo[] = SURAH_DATA.map(([name, ayahCount], idx) => ({
  number: idx + 1,
  name,
  ayahCount,
}));

/** Awal setiap juz dalam bentuk [nomor surah, nomor ayat]. */
const JUZ_STARTS: Array<[number, number]> = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];

const SURAH_OFFSETS: number[] = (() => {
  const offsets: number[] = [];
  let running = 0;
  for (const s of SURAHS) {
    offsets.push(running);
    running += s.ayahCount;
  }
  return offsets;
})();

export const TOTAL_AYAH = SURAHS.reduce((sum, s) => sum + s.ayahCount, 0);

/** Indeks global 0-based sebuah ayat dalam mushaf. */
export function globalAyahIndex(surahNumber: number, ayahNumber: number): number {
  return SURAH_OFFSETS[surahNumber - 1] + (ayahNumber - 1);
}

const JUZ_START_INDEXES = JUZ_STARTS.map(([s, a]) => globalAyahIndex(s, a));

export function juzOfAyah(surahNumber: number, ayahNumber: number): number {
  const idx = globalAyahIndex(surahNumber, ayahNumber);
  let juz = 1;
  for (let i = 0; i < JUZ_START_INDEXES.length; i += 1) {
    if (idx >= JUZ_START_INDEXES[i]) juz = i + 1;
  }
  return juz;
}

/** Jumlah ayat dalam setiap juz (indeks 0 = juz 1). */
export const JUZ_AYAH_COUNTS: number[] = JUZ_START_INDEXES.map((start, i) => {
  const end = i + 1 < JUZ_START_INDEXES.length ? JUZ_START_INDEXES[i + 1] : TOTAL_AYAH;
  return end - start;
});

export function getSurah(surahNumber: number): SurahInfo | undefined {
  return SURAHS[surahNumber - 1];
}

export function validateAyahRange(surahNumber: number, ayahFrom: number, ayahTo: number): string | null {
  const surah = getSurah(surahNumber);
  if (!surah || !Number.isInteger(surahNumber)) return 'Surah tidak valid (pilih surah 1–114).';
  if (!Number.isInteger(ayahFrom) || !Number.isInteger(ayahTo)) return 'Nomor ayat harus berupa bilangan bulat.';
  if (ayahFrom < 1 || ayahTo < 1) return 'Nomor ayat dimulai dari 1.';
  if (ayahFrom > ayahTo) return 'Ayat awal tidak boleh lebih besar dari ayat akhir.';
  if (ayahTo > surah.ayahCount) return `Surah ${surah.name} hanya memiliki ${surah.ayahCount} ayat.`;
  return null;
}

export interface AyahRange {
  surahNumber: number;
  ayahFrom: number;
  ayahTo: number;
}

export interface MemorizationProgress {
  memorizedAyah: number;
  /** Ekuivalen juz (jumlah pecahan per juz), mis. 1,5 = satu setengah juz. */
  juzEquivalent: number;
  completedJuz: number[];
  /** Persentase hafalan per juz (indeks 0 = juz 1), 0..100. */
  perJuzPercent: number[];
  completedSurahs: number[];
}

/**
 * Menggabungkan seluruh rentang ayat yang telah lulus disetor (tanpa menghitung ayat ganda)
 * lalu menghitung progres per juz.
 */
export function computeMemorizationProgress(ranges: AyahRange[]): MemorizationProgress {
  const memorized = new Uint8Array(TOTAL_AYAH);
  for (const r of ranges) {
    if (validateAyahRange(r.surahNumber, r.ayahFrom, r.ayahTo)) continue;
    const start = globalAyahIndex(r.surahNumber, r.ayahFrom);
    const end = globalAyahIndex(r.surahNumber, r.ayahTo);
    for (let i = start; i <= end; i += 1) memorized[i] = 1;
  }

  let memorizedAyah = 0;
  const perJuzCount = new Array<number>(30).fill(0);
  let juzCursor = 0;
  for (let i = 0; i < TOTAL_AYAH; i += 1) {
    while (juzCursor + 1 < JUZ_START_INDEXES.length && i >= JUZ_START_INDEXES[juzCursor + 1]) juzCursor += 1;
    if (memorized[i]) {
      memorizedAyah += 1;
      perJuzCount[juzCursor] += 1;
    }
  }

  const perJuzPercent = perJuzCount.map((count, i) => Math.round((count / JUZ_AYAH_COUNTS[i]) * 1000) / 10);
  const juzEquivalent = Math.round(perJuzCount.reduce((sum, c, i) => sum + c / JUZ_AYAH_COUNTS[i], 0) * 100) / 100;
  const completedJuz = perJuzCount
    .map((count, i) => (count === JUZ_AYAH_COUNTS[i] ? i + 1 : 0))
    .filter((j) => j > 0);
  const completedSurahs = SURAHS.filter((s) => {
    const start = SURAH_OFFSETS[s.number - 1];
    for (let i = start; i < start + s.ayahCount; i += 1) if (!memorized[i]) return false;
    return true;
  }).map((s) => s.number);

  return { memorizedAyah, juzEquivalent, completedJuz, perJuzPercent, completedSurahs };
}
