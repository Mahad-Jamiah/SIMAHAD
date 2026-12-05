import type { AttendanceRecord, AttendanceStats, AttendanceStatusCounts } from '../types/simahad';

export const DEFAULT_ATTENDANCE_WINDOW_DAYS = 60;

export function emptyCounts(): AttendanceStatusCounts {
  return { total: 0, HADIR: 0, TERLAMBAT: 0, IZIN: 0, SAKIT: 0, ALPA: 0 };
}

function add(counts: AttendanceStatusCounts, status: string): void {
  counts.total += 1;
  if (status in counts && status !== 'total') counts[status as keyof Omit<AttendanceStatusCounts, 'total'>] += 1;
}

/**
 * Rekap seluruh presensi + daftar presensi periode aktif (windowDays terakhir, ditambah
 * presensi dari sesi yang masih terbuka). Dipakai server untuk respons state.
 */
export function splitAttendanceForState(
  records: AttendanceRecord[],
  nowMs: number,
  windowDays: number,
  openSessionIds: Set<string> = new Set()
): { recent: AttendanceRecord[]; stats: AttendanceStats } {
  const windowStartMs = nowMs - windowDays * 24 * 3600 * 1000;
  const windowStart = new Date(windowStartMs).toISOString();
  const all = emptyCounts();
  const byFloor: Record<string, AttendanceStatusCounts> = {};
  const byStudent: Record<string, AttendanceStatusCounts> = {};
  const recent: AttendanceRecord[] = [];
  for (const rec of records) {
    add(all, rec.status);
    add((byFloor[rec.floorId] ??= emptyCounts()), rec.status);
    add((byStudent[rec.studentId] ??= emptyCounts()), rec.status);
    if (rec.recordedAt >= windowStart || openSessionIds.has(rec.sessionId)) recent.push(rec);
  }
  return {
    recent,
    stats: { windowDays, windowStart, olderCount: records.length - recent.length, all, byFloor, byStudent },
  };
}

/** Rekap dari daftar presensi (bila server lama belum mengirim attendanceStats). */
export function countAttendances(records: AttendanceRecord[]): AttendanceStatusCounts {
  const counts = emptyCounts();
  for (const r of records) add(counts, r.status);
  return counts;
}

export function presentRate(c: AttendanceStatusCounts): number {
  return c.total > 0 ? Math.round(((c.HADIR + c.TERLAMBAT) / c.total) * 1000) / 10 : 0;
}

/** Jumlahkan rekap beberapa mahasantri (mis. hasil filter asrama/fakultas). */
export function sumCounts(list: Array<AttendanceStatusCounts | undefined>): AttendanceStatusCounts {
  const out = emptyCounts();
  for (const c of list) {
    if (!c) continue;
    out.total += c.total;
    out.HADIR += c.HADIR;
    out.TERLAMBAT += c.TERLAMBAT;
    out.IZIN += c.IZIN;
    out.SAKIT += c.SAKIT;
    out.ALPA += c.ALPA;
  }
  return out;
}
