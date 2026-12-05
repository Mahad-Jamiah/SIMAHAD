/**
 * Masa simpan data yang hanya bersifat sementara, agar data tidak membengkak tanpa batas.
 * Hanya notifikasi (pemberitahuan) yang dipangkas; data pembinaan (presensi, izin,
 * pelanggaran, evaluasi, dll.) TIDAK pernah dihapus otomatis.
 */
export const NOTIFICATION_RETENTION_DAYS = 90;

export function pruneOldNotifications<T extends { createdAt: string }>(
  notifications: T[],
  nowMs: number,
  days = NOTIFICATION_RETENTION_DAYS
): { kept: T[]; removed: number } {
  const cutoff = new Date(nowMs - days * 24 * 3600 * 1000).toISOString();
  // Tanggal tidak valid/kosong dipertahankan (tidak pernah menghapus yang tidak pasti).
  const kept = notifications.filter((n) => !(typeof n.createdAt === 'string' && /^\d{4}-/.test(n.createdAt) && n.createdAt < cutoff));
  return { kept, removed: notifications.length - kept.length };
}
