import crypto from 'node:crypto';
import type { Activity, ActivityCategory, AttendanceSession, SimahadDataset } from '../types/simahad.ts';
import { generateDynamicQrToken, QR_ROTATION_TTL_MS } from './qrTokenEngine.ts';

export const DEFAULT_MAHAD_ACTIVITY_CATEGORIES: ActivityCategory[] = [
  { id: 'cat_salat', name: 'Salat Berjamaah & Qiyamul Lail', mandatoryDefault: true, active: true },
  { id: 'cat_tahsin', name: 'Tahsin & Tilawah Al-Qur’an', mandatoryDefault: true, active: true },
  { id: 'cat_tahfiz', name: 'Tahfidz & Muroja’ah Al-Qur’an', mandatoryDefault: true, active: true },
  { id: 'cat_halaqah', name: 'Halaqah & Kajian Kitab Kuning', mandatoryDefault: true, active: true },
  { id: 'cat_kajian', name: 'Kajian Keislaman & Ta’lim', mandatoryDefault: true, active: true },
  { id: 'cat_arab', name: 'Pembinaan Bahasa Arab', mandatoryDefault: true, active: true },
  { id: 'cat_inggris', name: 'Pembinaan Bahasa Inggris', mandatoryDefault: true, active: true },
  { id: 'cat_muhadhoroh', name: 'Muhadhoroh / Khitobah & Pengembangan Bakat', mandatoryDefault: true, active: true },
  { id: 'cat_akhlak', name: 'Pembinaan Akhlak, Adab & Karakter', mandatoryDefault: true, active: true },
  { id: 'cat_asrama', name: 'Apel & Kegiatan Keasramaan', mandatoryDefault: true, active: true },
  { id: 'cat_absensi_malam', name: 'Absensi Malam & Cek Kehadiran Asrama', mandatoryDefault: true, active: true },
  { id: 'cat_bakti', name: 'Kerja Bakti & Kebersihan Asrama', mandatoryDefault: true, active: true },
  { id: 'cat_olahraga', name: 'Olahraga & Kebugaran Jasmani', mandatoryDefault: false, active: true },
  { id: 'cat_disiplin', name: 'Pembinaan Kedisiplinan & Tata Tertib', mandatoryDefault: true, active: true },
  { id: 'cat_skill', name: 'Pengembangan Keterampilan & Minat Bakat', mandatoryDefault: false, active: true },
  { id: 'cat_sosial', name: 'Kegiatan Sosial & Kemahasantrian', mandatoryDefault: false, active: true },
  { id: 'cat_lain', name: 'Kegiatan Lainnya', mandatoryDefault: false, active: true },
];

export function mergeDefaultActivityCategories(existing: ActivityCategory[] | undefined): ActivityCategory[] {
  const list = Array.isArray(existing)
    ? existing.map((c) =>
        c.id === 'cat_lain' ? { ...c, name: 'Kegiatan Lainnya' } : { ...c }
      )
    : [];
  const existingIds = new Set(list.map((c) => c.id));
  const existingNames = new Set(list.map((c) => c.name.trim().toLowerCase()));
  for (const def of DEFAULT_MAHAD_ACTIVITY_CATEGORIES) {
    if (!existingIds.has(def.id) && !existingNames.has(def.name.trim().toLowerCase())) {
      list.push({ ...def });
    }
  }
  // Selalu tempatkan 'Kegiatan Lainnya' (cat_lain) di posisi terakhir agar mudah ditemukan saat memilih isian manual
  const otherIndex = list.findIndex((c) => c.id === 'cat_lain');
  if (otherIndex >= 0 && otherIndex < list.length - 1) {
    const [otherItem] = list.splice(otherIndex, 1);
    list.push(otherItem);
  }
  return list;
}

export function witaDateYmd(nowMs = Date.now()): string {
  const wita = new Date(nowMs + 8 * 3600 * 1000);
  const y = wita.getUTCFullYear();
  const m = String(wita.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wita.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeActivityWindowWitaMs(
  dateYmd: string,
  startTime: string,
  endTime: string
): { startMs: number; endMs: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) return null;
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) return null;
  const startMs = Date.parse(`${dateYmd}T${startTime}:00+08:00`);
  let endMs = Date.parse(`${dateYmd}T${endTime}:00+08:00`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  if (endMs <= startMs) {
    endMs += 24 * 3600 * 1000;
  }
  return { startMs, endMs };
}

export function doesActivityOccurOnDate(
  act: Pick<Activity, 'date' | 'recurrence'>,
  targetDateYmd: string
): boolean {
  if (!act.date || !/^\d{4}-\d{2}-\d{2}$/.test(act.date)) return false;
  if (act.recurrence === 'HARIAN') {
    return targetDateYmd >= act.date;
  }
  if (act.recurrence === 'MINGGUAN') {
    if (targetDateYmd < act.date) return false;
    const baseDow = new Date(`${act.date}T00:00:00Z`).getUTCDay();
    const targetDow = new Date(`${targetDateYmd}T00:00:00Z`).getUTCDay();
    return baseDow === targetDow;
  }
  return act.date === targetDateYmd;
}

/**
 * Automatically activates attendance sessions when a scheduled activity reaches its WITA date & time window,
 * keeps auto-scheduled dynamic QR tokens valid within the activity window, and closes expired auto sessions.
 */
export function syncScheduledActivitiesAndSessions(
  dataset: SimahadDataset,
  qrSecret: string,
  nowMs = Date.now()
): boolean {
  let changed = false;
  const todayYmd = witaDateYmd(nowMs);

  // 1. Maintain existing OPEN sessions (auto-close expired scheduled ones & auto-rotate scheduler tokens)
  for (const sess of dataset.attendanceSessions) {
    if (sess.status !== 'OPEN') continue;
    const closesAtMs = Date.parse(sess.closesAt);
    if (Number.isFinite(closesAtMs) && nowMs >= closesAtMs) {
      if (sess.openedBy === 'system_scheduler') {
        sess.status = 'CLOSED';
        changed = true;
      }
      continue;
    }
    const expiresAtMs = Date.parse(sess.tokenExpiresAt);
    if (sess.openedBy === 'system_scheduler' && Number.isFinite(expiresAtMs) && nowMs >= expiresAtMs) {
      const rotated = generateDynamicQrToken({
        sessionId: sess.id,
        activityId: sess.activityId,
        scopeFloorId: sess.scopeFloorId,
        sessionClosesAtMs: closesAtMs,
        nowMs,
        rotationTtlMs: QR_ROTATION_TTL_MS,
        secret: qrSecret,
      });
      sess.activeTokenId = rotated.tokenId;
      sess.activeToken = rotated.token;
      sess.tokenIssuedAt = rotated.issuedAt;
      sess.tokenExpiresAt = rotated.expiresAt;
      sess.rotationCount += 1;
      changed = true;
    }
  }

  // 2. Activate scheduled activities matching today's WITA date & active time window
  for (const act of dataset.activities) {
    if (act.status === 'DIBATALKAN') continue;
    if (!doesActivityOccurOnDate(act, todayYmd)) {
      // Single-occurrence activity in the past that stayed TERJADWAL/BERLANGSUNG should become SELESAI
      if (act.recurrence === 'TUNGGAL' && act.date < todayYmd && act.status !== 'SELESAI') {
        act.status = 'SELESAI';
        changed = true;
      }
      continue;
    }

    const win = computeActivityWindowWitaMs(todayYmd, act.startTime, act.endTime);
    if (!win) continue;

    if (nowMs >= win.endMs) {
      if (act.recurrence === 'TUNGGAL' && act.status !== 'SELESAI') {
        act.status = 'SELESAI';
        changed = true;
      }
      continue;
    }

    if (nowMs >= win.startMs && nowMs < win.endMs) {
      if (act.status === 'TERJADWAL') {
        act.status = 'BERLANGSUNG';
        changed = true;
      }
      if (act.attendanceMethod === 'QR_DINAMIS') {
        const alreadyHandledInWindow = dataset.attendanceSessions.some((s) => {
          if (s.activityId !== act.id) return false;
          if (s.status === 'OPEN') return true;
          const openedMs = Date.parse(s.openedAt);
          return Number.isFinite(openedMs) && openedMs >= win.startMs && openedMs <= win.endMs;
        });

        if (!alreadyHandledInWindow) {
          let scopeDormitoryId = 'ALL';
          let scopeFloorId = 'ALL';
          let scopeFloorName = 'Seluruh Mahasantri (Ma’had Putra & Ma’had Putri)';

          if (act.targetScope === 'PUTRA') {
            scopeDormitoryId = 'dorm_putra';
            scopeFloorName = 'Seluruh Ma’had Putra';
          } else if (act.targetScope === 'PUTRI') {
            scopeDormitoryId = 'dorm_putri';
            scopeFloorName = 'Seluruh Ma’had Putri';
          } else if (act.targetScope === 'LANTAI' && act.targetFloorId) {
            const fl = dataset.floors.find((f) => f.id === act.targetFloorId);
            if (fl) {
              scopeDormitoryId = fl.dormitoryId;
              scopeFloorId = fl.id;
              scopeFloorName = fl.name;
            }
          }

          const sessionId = `sess_auto_${crypto.randomBytes(5).toString('hex')}`;
          const generated = generateDynamicQrToken({
            sessionId,
            activityId: act.id,
            scopeFloorId,
            sessionClosesAtMs: win.endMs,
            nowMs,
            rotationTtlMs: QR_ROTATION_TTL_MS,
            secret: qrSecret,
          });

          const session: AttendanceSession = {
            id: sessionId,
            activityId: act.id,
            activityTitle: act.title,
            scopeDormitoryId,
            scopeFloorId,
            scopeFloorName,
            openedBy: 'system_scheduler',
            openedByName: 'Aktivasi Jadwal Otomatis',
            openedAt: new Date(nowMs).toISOString(),
            closesAt: new Date(win.endMs).toISOString(),
            status: 'OPEN',
            activeTokenId: generated.tokenId,
            activeToken: generated.token,
            tokenIssuedAt: generated.issuedAt,
            tokenExpiresAt: generated.expiresAt,
            rotationCount: 0,
          };

          dataset.attendanceSessions.unshift(session);
          changed = true;
        }
      }
    }
  }

  return changed;
}
