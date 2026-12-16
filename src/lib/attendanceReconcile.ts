import type { Activity, AttendanceRecord, AttendanceSession, SimahadDataset } from '../types/simahad.ts';
import { findOngoingActivityWindow, witaDateYmd } from './activityWindow.ts';
import { reconcileUnmarkedStudentStatus } from './domainLogic.ts';

/** Batas pengajuan izin/sakit manual oleh Mudabbir/Mudabbirah setelah presensi ditutup. */
export const MANUAL_EXCUSE_GRACE_MS = 60 * 60 * 1000;

export interface PresenceOccurrence {
  /** Jam mulai kegiatan pada hari pelaksanaan (ms). */
  startMs: number;
  /** Jam penutupan presensi (ms). */
  endMs: number;
  /** Tanggal pelaksanaan (WITA, YYYY-MM-DD). */
  date: string;
}

/** Jendela presensi satu sesi: jam mulai kegiatan pada hari itu s.d. jam penutupan presensi. */
export function getSessionPresenceOccurrence(
  session: Pick<AttendanceSession, 'openedAt' | 'closesAt'>,
  activity?: Pick<Activity, 'date' | 'recurrence' | 'recurrenceDays' | 'startTime' | 'endTime' | 'status'>
): PresenceOccurrence {
  const openedMs = Date.parse(session.openedAt);
  const win = activity ? findOngoingActivityWindow({ ...activity, status: 'TERJADWAL' }, openedMs) : null;
  const startMs = win ? Math.min(win.startMs, openedMs) : openedMs;
  const closesMs = Date.parse(session.closesAt);
  return { startMs, endMs: Number.isFinite(closesMs) ? closesMs : startMs, date: witaDateYmd(win ? win.startMs : openedMs) };
}

/** Batas akhir penutupan presensi yang sebenarnya (ditutup lebih awal oleh petugas, atau jam penutupan terjadwal). */
export function getSessionClosedAtMs(session: Pick<AttendanceSession, 'closesAt' | 'closedAt'>): number {
  const closedMs = session.closedAt ? Date.parse(session.closedAt) : NaN;
  const closesMs = Date.parse(session.closesAt);
  return Number.isFinite(closedMs) ? Math.min(closedMs, closesMs) : closesMs;
}

/** Semua sesi untuk kegiatan yang sama pada hari pelaksanaan yang sama. */
export function getSameOccurrenceSessionIds(dataset: Pick<SimahadDataset, 'attendanceSessions' | 'activities'>, session: AttendanceSession): Set<string> {
  const activity = dataset.activities.find((a) => a.id === session.activityId);
  const date = getSessionPresenceOccurrence(session, activity).date;
  const ids = new Set<string>([session.id]);
  for (const s of dataset.attendanceSessions) {
    if (s.activityId === session.activityId && getSessionPresenceOccurrence(s, activity).date === date) ids.add(s.id);
  }
  return ids;
}

/** Catatan kehadiran mahasantri untuk kegiatan yang sama pada hari pelaksanaan yang sama (bila ada). */
export function findOccurrenceAttendance(
  dataset: Pick<SimahadDataset, 'attendanceSessions' | 'activities' | 'attendances'>,
  session: AttendanceSession,
  studentId: string
): AttendanceRecord | undefined {
  const ids = getSameOccurrenceSessionIds(dataset, session);
  return dataset.attendances.find((a) => a.studentId === studentId && ids.has(a.sessionId) && a.status !== 'BELUM_TERCATAT');
}

/**
 * Menutup sesi dan merekap otomatis mahasantri yang belum tercatat:
 * izin disetujui yang menutup seluruh waktu presensi -> IZIN/SAKIT, selain itu -> ALPA.
 * Mahasantri yang sudah tercatat pada sesi lain untuk kegiatan & hari yang sama tidak dicatat ulang.
 */
export function reconcileSessionAttendance(
  dataset: SimahadDataset,
  session: AttendanceSession,
  actorId: string,
  nowMs = Date.now()
): { izinCount: number; alpaCount: number } {
  const activity = dataset.activities.find((a) => a.id === session.activityId);
  const presence = getSessionPresenceOccurrence(session, activity);
  const occurrenceIds = getSameOccurrenceSessionIds(dataset, session);
  const occurrenceRecords = (dataset.attendances ?? []).filter((a) => occurrenceIds.has(a.sessionId));
  const scopedStudents = (dataset.students ?? []).filter(
    (s) =>
      s.coachingStatus === 'AKTIF' &&
      (session.scopeFloorId === 'ALL'
        ? !session.scopeDormitoryId || session.scopeDormitoryId === 'ALL' || s.dormitoryId === session.scopeDormitoryId
        : s.floorId === session.scopeFloorId)
  );

  let alpaCount = 0;
  let izinCount = 0;
  const recordedAt = new Date(nowMs).toISOString();
  for (const stu of scopedStudents) {
    const recon = reconcileUnmarkedStudentStatus(stu.id, session.activityId, presence, occurrenceRecords, dataset.permissionRequests ?? []);
    if (recon.alreadyMarked || !recon.reconciledStatus || !recon.method) continue;
    const record: AttendanceRecord = {
      id: `att_${session.id}_${stu.id}`,
      sessionId: session.id,
      activityId: session.activityId,
      studentId: stu.id,
      userId: stu.userId,
      studentName: stu.fullName,
      nim: stu.nim,
      floorId: stu.floorId,
      status: recon.reconciledStatus,
      method: recon.method,
      recordedAt,
      recordedBy: actorId,
      note: recon.method === 'REKONSILIASI_IZIN' ? 'Terintegrasi dari izin yang disetujui.' : 'Tidak tercatat hadir hingga presensi ditutup.',
    };
    dataset.attendances.unshift(record);
    occurrenceRecords.push(record);
    if (recon.reconciledStatus === 'ALPA') alpaCount += 1;
    else izinCount += 1;
  }

  session.status = 'RECONCILED';
  session.activeToken = '';
  if (!session.closedAt) session.closedAt = recordedAt;
  return { izinCount, alpaCount };
}
