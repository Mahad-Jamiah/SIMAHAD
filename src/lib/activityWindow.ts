import type { Activity } from '../types/simahad.ts';

/**
 * Perhitungan jendela waktu kegiatan (WITA, UTC+8) tanpa dependensi Node,
 * sehingga dapat dipakai bersama oleh server maupun tampilan.
 */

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
 * Jendela waktu kegiatan yang sedang berlangsung pada `nowMs` (jam mulai s.d. jam selesai),
 * termasuk kegiatan semalam yang dimulai kemarin. Null bila kegiatan dibatalkan,
 * belum dimulai, atau sudah selesai.
 */
export function findOngoingActivityWindow(
  act: Pick<Activity, 'date' | 'recurrence' | 'startTime' | 'endTime' | 'status'>,
  nowMs = Date.now()
): { startMs: number; endMs: number } | null {
  if (act.status === 'DIBATALKAN') return null;
  const today = witaDateYmd(nowMs);
  const yesterday = witaDateYmd(nowMs - 24 * 3600 * 1000);
  for (const ymd of [today, yesterday]) {
    if (!doesActivityOccurOnDate(act, ymd)) continue;
    const win = computeActivityWindowWitaMs(ymd, act.startTime, act.endTime);
    if (win && nowMs >= win.startMs && nowMs < win.endMs) return win;
  }
  return null;
}
