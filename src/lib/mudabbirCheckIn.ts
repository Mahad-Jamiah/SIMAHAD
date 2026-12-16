import type {
  Activity,
  Floor,
  MudabbirCheckIn,
  MudabbirLeaveReason,
  MudabbirLeaveRequest,
  SimahadDataset,
  UserAccount,
} from '../types/simahad.ts';
import { computeActivityWindowWitaMs, doesActivityOccurOnDate, witaDateYmd } from './activityWindow.ts';

/**
 * Ceklok Mudabbir/Mudabbirah di lokasi kegiatan: dipakai bersama oleh server dan tampilan.
 */

export const DEFAULT_CHECK_IN_RADIUS_M = 75;
export const MIN_CHECK_IN_RADIUS_M = 20;
export const MAX_CHECK_IN_RADIUS_M = 1000;
/** Ceklok sudah dapat dilakukan 30 menit sebelum kegiatan dimulai. */
export const CHECK_IN_EARLY_MS = 30 * 60 * 1000;
/** Ceklok lebih dari 10 menit setelah kegiatan dimulai tercatat Terlambat. */
export const CHECK_IN_LATE_TOLERANCE_MS = 10 * 60 * 1000;
/** Rentang maksimal laporan keaktifan (hari). */
export const MAX_REPORT_RANGE_DAYS = 62;

export const LEAVE_REASON_LABELS: Record<MudabbirLeaveReason, string> = {
  SAKIT: 'Sakit',
  IZIN_KEGIATAN: 'Izin kegiatan lain',
  LAINNYA: 'Lainnya',
};

export function ensureMudabbirCollections(dataset: Partial<SimahadDataset>): void {
  if (!Array.isArray(dataset.mudabbirCheckIns)) dataset.mudabbirCheckIns = [];
  if (!Array.isArray(dataset.mudabbirLeaveRequests)) dataset.mudabbirLeaveRequests = [];
}

export function isValidLatitude(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= -90 && v <= 90;
}

export function isValidLongitude(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= -180 && v <= 180;
}

export function normalizeCheckInRadius(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_CHECK_IN_RADIUS_M;
  return Math.min(MAX_CHECK_IN_RADIUS_M, Math.max(MIN_CHECK_IN_RADIUS_M, n));
}

/**
 * Membaca koordinat dari teks: "-3.98, 122.51", tautan Google Maps (…/@-3.98,122.51,17z
 * atau …?q=-3.98,122.51). Null bila tidak dikenali atau di luar rentang.
 */
export function parseCoordinateText(text: string): { lat: number; lng: number } | null {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const patterns = [/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/];
  for (const re of patterns) {
    const m = raw.match(re);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (isValidLatitude(lat) && isValidLongitude(lng)) return { lat, lng };
  }
  return null;
}

/** Jarak dua titik (meter) dengan rumus haversine. */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function activityRequiresCheckIn(
  act: Pick<Activity, 'checkInLat' | 'checkInLng'>
): act is Pick<Activity, 'checkInLat' | 'checkInLng'> & { checkInLat: number; checkInLng: number } {
  return isValidLatitude(act.checkInLat) && isValidLongitude(act.checkInLng);
}

export function googleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export interface CheckInWindow {
  occurrenceDate: string;
  startMs: number;
  endMs: number;
}

/** Jendela pertemuan pada tanggal tertentu (null bila kegiatan tidak berlangsung pada tanggal itu). */
export function occurrenceWindow(act: Activity, occurrenceDate: string): CheckInWindow | null {
  if (act.status === 'DIBATALKAN') return null;
  if (!doesActivityOccurOnDate(act, occurrenceDate)) return null;
  const win = computeActivityWindowWitaMs(occurrenceDate, act.startTime, act.endTime);
  return win ? { occurrenceDate, ...win } : null;
}

/**
 * Pertemuan yang saat ini terbuka untuk ceklok: mulai 30 menit sebelum jam mulai s.d. jam selesai
 * (termasuk kegiatan semalam yang dimulai kemarin).
 */
export function findCheckInWindow(act: Activity, nowMs = Date.now()): CheckInWindow | null {
  for (const ymd of [witaDateYmd(nowMs), witaDateYmd(nowMs - 24 * 3600 * 1000), witaDateYmd(nowMs + 24 * 3600 * 1000)]) {
    const win = occurrenceWindow(act, ymd);
    if (win && nowMs >= win.startMs - CHECK_IN_EARLY_MS && nowMs < win.endMs) return win;
  }
  return null;
}

/** Apakah kegiatan menyasar Mudabbir/Mudabbirah ini (berdasarkan sasaran peserta dan lantai tugasnya). */
export function isActivityForMudabbir(
  act: Pick<Activity, 'targetScope' | 'targetFloorId'>,
  user: Pick<UserAccount, 'gender' | 'scopeFloorId'>,
  floors: Pick<Floor, 'id' | 'dormitoryId'>[]
): boolean {
  if (act.targetScope === 'SEMUA') return true;
  if (act.targetScope === 'PUTRA') return user.gender === 'PUTRA';
  if (act.targetScope === 'PUTRI') return user.gender === 'PUTRI';
  if (act.targetScope === 'LANTAI') {
    if (!act.targetFloorId) return true;
    return Boolean(user.scopeFloorId) && user.scopeFloorId === act.targetFloorId && floors.some((f) => f.id === act.targetFloorId);
  }
  return false;
}

export function findCheckIn(
  checkIns: MudabbirCheckIn[],
  userId: string,
  activityId: string,
  occurrenceDate: string
): MudabbirCheckIn | undefined {
  return checkIns.find((c) => c.userId === userId && c.activityId === activityId && c.occurrenceDate === occurrenceDate);
}

export function findActiveLeave(
  leaves: MudabbirLeaveRequest[],
  userId: string,
  activityId: string,
  occurrenceDate: string
): MudabbirLeaveRequest | undefined {
  return leaves.find(
    (l) => l.userId === userId && l.activityId === activityId && l.occurrenceDate === occurrenceDate && l.status !== 'DITOLAK'
  );
}

/** Persetujuan izin Mudabbir: Musyrif untuk Mudabbir putra, Musyrifah untuk Mudabbirah putri. */
export function leaveApproverCategory(gender: UserAccount['gender']): 'MUSYRIF' | 'MUSYRIFAH' {
  return gender === 'PUTRI' ? 'MUSYRIFAH' : 'MUSYRIF';
}

export type MudabbirActivityStatus = 'HADIR' | 'TERLAMBAT' | 'IZIN' | 'SAKIT' | 'IZIN_MENUNGGU' | 'TIDAK_HADIR' | 'BERLANGSUNG';

export const MUDABBIR_STATUS_LABELS: Record<MudabbirActivityStatus, string> = {
  HADIR: 'Hadir',
  TERLAMBAT: 'Terlambat',
  IZIN: 'Izin',
  SAKIT: 'Sakit',
  IZIN_MENUNGGU: 'Izin (menunggu)',
  TIDAK_HADIR: 'Tidak hadir',
  BERLANGSUNG: 'Belum ceklok (berlangsung)',
};

export interface MudabbirActivityRow {
  userId: string;
  userName: string;
  gender: UserAccount['gender'];
  floorId?: string;
  activityId: string;
  activityTitle: string;
  occurrenceDate: string;
  startTime: string;
  endTime: string;
  location: string;
  status: MudabbirActivityStatus;
  checkIn?: MudabbirCheckIn;
  leave?: MudabbirLeaveRequest;
}

function addDaysYmd(ymd: string, days: number): string {
  const t = Date.parse(`${ymd}T00:00:00Z`) + days * 24 * 3600 * 1000;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Laporan keaktifan Mudabbir/Mudabbirah per pertemuan kegiatan yang mewajibkan ceklok,
 * dalam rentang tanggal (WITA). Pertemuan yang belum dimulai tidak dimasukkan.
 */
export function buildMudabbirActivityReport(
  data: Pick<SimahadDataset, 'activities' | 'users' | 'floors' | 'mudabbirCheckIns' | 'mudabbirLeaveRequests'>,
  fromYmd: string,
  toYmd: string,
  nowMs = Date.now()
): MudabbirActivityRow[] {
  const rows: MudabbirActivityRow[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromYmd) || !/^\d{4}-\d{2}-\d{2}$/.test(toYmd) || fromYmd > toYmd) return rows;
  const mudabbirs = data.users.filter((u) => u.role === 'MUDABBIR' && u.status === 'ACTIVE');
  const checkIns = data.mudabbirCheckIns ?? [];
  const leaves = data.mudabbirLeaveRequests ?? [];
  const activities = data.activities.filter((a) => activityRequiresCheckIn(a) && a.status !== 'DIBATALKAN');

  let day = fromYmd;
  for (let i = 0; i < MAX_REPORT_RANGE_DAYS && day <= toYmd; i += 1, day = addDaysYmd(day, 1)) {
    for (const act of activities) {
      const win = occurrenceWindow(act, day);
      if (!win || nowMs < win.startMs) continue;
      const enabledMs = act.checkInEnabledAt ? Date.parse(act.checkInEnabledAt) : NaN;
      if (Number.isFinite(enabledMs) && win.endMs <= enabledMs) continue;
      for (const u of mudabbirs) {
        if (!isActivityForMudabbir(act, u, data.floors)) continue;
        const createdMs = Date.parse(u.createdAt);
        if (Number.isFinite(createdMs) && win.endMs <= createdMs) continue;
        const checkIn = findCheckIn(checkIns, u.id, act.id, day);
        const leave = findActiveLeave(leaves, u.id, act.id, day);
        let status: MudabbirActivityStatus;
        if (checkIn) status = checkIn.late ? 'TERLAMBAT' : 'HADIR';
        else if (leave?.status === 'DISETUJUI') status = leave.reasonType === 'SAKIT' ? 'SAKIT' : 'IZIN';
        else if (leave?.status === 'MENUNGGU') status = 'IZIN_MENUNGGU';
        else status = nowMs < win.endMs ? 'BERLANGSUNG' : 'TIDAK_HADIR';
        rows.push({
          userId: u.id,
          userName: u.fullName,
          gender: u.gender,
          floorId: u.scopeFloorId,
          activityId: act.id,
          activityTitle: act.title,
          occurrenceDate: day,
          startTime: act.startTime,
          endTime: act.endTime,
          location: act.location,
          status,
          checkIn,
          leave,
        });
      }
    }
  }
  return rows.sort(
    (a, b) => b.occurrenceDate.localeCompare(a.occurrenceDate) || b.startTime.localeCompare(a.startTime) || a.userName.localeCompare(b.userName)
  );
}

export interface MudabbirActivitySummary {
  userId: string;
  userName: string;
  gender: UserAccount['gender'];
  floorId?: string;
  total: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  /** Izin yang masih menunggu keputusan Musyrif/Musyrifah. */
  menunggu: number;
  tidakHadir: number;
  /** Persentase hadir (termasuk terlambat) dari pertemuan yang sudah selesai dan tidak diizinkan. */
  attendanceRate: number;
}

export function summarizeMudabbirActivity(rows: MudabbirActivityRow[]): MudabbirActivitySummary[] {
  const map = new Map<string, MudabbirActivitySummary>();
  for (const r of rows) {
    if (r.status === 'BERLANGSUNG') continue;
    let s = map.get(r.userId);
    if (!s) {
      s = { userId: r.userId, userName: r.userName, gender: r.gender, floorId: r.floorId, total: 0, hadir: 0, terlambat: 0, izin: 0, sakit: 0, menunggu: 0, tidakHadir: 0, attendanceRate: 0 };
      map.set(r.userId, s);
    }
    s.total += 1;
    if (r.status === 'HADIR') s.hadir += 1;
    else if (r.status === 'TERLAMBAT') s.terlambat += 1;
    else if (r.status === 'IZIN') s.izin += 1;
    else if (r.status === 'SAKIT') s.sakit += 1;
    else if (r.status === 'IZIN_MENUNGGU') s.menunggu += 1;
    else s.tidakHadir += 1;
  }
  for (const s of map.values()) {
    const base = s.total - s.izin - s.sakit - s.menunggu;
    s.attendanceRate = base > 0 ? Math.round(((s.hadir + s.terlambat) / base) * 100) : 100;
  }
  return Array.from(map.values()).sort((a, b) => a.attendanceRate - b.attendanceRate || a.userName.localeCompare(b.userName));
}
