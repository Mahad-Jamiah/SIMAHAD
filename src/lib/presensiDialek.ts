/**
 * Pesan teknis halaman Presensi dalam dialek Kendari (disusun bersama pengelola Ma'had).
 * Halaman dan dokumen resmi tetap memakai bahasa Indonesia resmi; pesan di sini khusus
 * untuk petunjuk dan umpan balik presensi sehari-hari. Catatan audit di server tetap resmi.
 */
export const PRESENSI_DIALEK = {
  // Layar Mudabbir/Mudabbirah
  belumCeklok: 'Ceklok pi dulu di lokasi kegiatan, baru bisa terbit QR-nya.',
  luarRadius: (jarakM: number) => `Masih jauh ki dari lokasi kegiatan (${jarakM} m). Mendekat dulu ke lokasi pis...`,
  ceklokBerhasil: 'Aman mi ceklok ta. Terbitkan mi QR-nya.',
  qrTampil: 'Suruh mi mahasantri lantai ta scan QR ini. Masalahnya, QR-nya terganti setiap 20 menit.',
  // Layar mahasantri
  berhasilAbsen: 'Tercatat mi kehadiran ta. Jazakallahu Khairan.',
  qrLantaiLain: 'Bukan QR lantai ta ini kune. Cari Mudabbir lantai ta....',
  waktuLewat: 'Huuu, lewat mi waktu absennya. Kalau ada halangan ta, ajukanmi izin.',
  sudahAbsen: 'Tercatatmi kehadiran ta di kegiatan ini kasian..',
  kameraBelumAktif: 'Kamera belum aktif. Izinkan pi dulu akses kamera di HP ta.',
  qrKedaluwarsa: 'Tergantimi QR-nya de ela. Scan ulangmi saja QR yang baru.',
} as const;

/** Error dari apiFetch membawa `code` dan `details` (isi respons server). */
export function errorCode(err: unknown): string | undefined {
  return err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code ?? '') || undefined : undefined;
}

export function errorDetails(err: unknown): Record<string, unknown> | undefined {
  return err && typeof err === 'object' && 'details' in err ? ((err as { details?: Record<string, unknown> }).details ?? undefined) : undefined;
}

/** Pesan pemindaian QR mahasantri berdasarkan kode hasil validasi server. */
export function scanErrorMessage(err: unknown, fallback: string): string {
  switch (errorCode(err)) {
    case 'SCOPE_MISMATCH':
      return PRESENSI_DIALEK.qrLantaiLain;
    case 'SESSION_CLOSED':
      return PRESENSI_DIALEK.waktuLewat;
    case 'DUPLICATE_ATTENDANCE':
      return PRESENSI_DIALEK.sudahAbsen;
    case 'TOKEN_EXPIRED':
    case 'TOKEN_SUPERSEDED':
      return PRESENSI_DIALEK.qrKedaluwarsa;
    default:
      return fallback;
  }
}
