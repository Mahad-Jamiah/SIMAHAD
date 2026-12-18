import React, { useState } from 'react';
import { CheckCircle2, Clock, LocateFixed, MapPin } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { formatDateTimeWita, formatClockRange } from '../lib/domainLogic';
import {
  CHECK_IN_EARLY_MS,
  DEFAULT_CHECK_IN_RADIUS_M,
  activityRequiresCheckIn,
  findActiveLeave,
  findCheckIn,
  findCheckInWindow,
  googleMapsUrl,
  isActivityForMudabbir,
} from '../lib/mudabbirCheckIn';
import { PRESENSI_DIALEK, errorDetails } from '../lib/presensiDialek';

/** Membaca posisi perangkat (GPS) sekali dengan akurasi tinggi. */
function readDevicePosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Perangkat ini tidak mendukung pembacaan lokasi.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, (err) => {
      reject(
        new Error(
          err.code === err.PERMISSION_DENIED
            ? 'Akses lokasi ditolak. Izinkan lokasi untuk SIMA’HAD di pengaturan HP/browser, lalu coba lagi.'
            : err.code === err.TIMEOUT
              ? 'Lokasi terlalu lama terbaca. Pastikan GPS aktif dan coba di area terbuka.'
              : 'Lokasi tidak dapat dibaca. Pastikan GPS aktif lalu coba lagi.'
        )
      );
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}

/**
 * Ceklok Mudabbir/Mudabbirah di lokasi kegiatan yang sedang (atau sebentar lagi) berlangsung.
 * QR presensi baru dapat diterbitkan/ditampilkan setelah ceklok berhasil.
 */
export default function MudabbirCheckInPanel({ nowMs }: { nowMs: number }) {
  const { user, dataset, apiFetch, refreshState, pushToast } = useSimahad();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lastError, setLastError] = useState<{ activityId: string; message: string } | null>(null);

  if (!user || !dataset || user.role !== 'MUDABBIR') return null;
  const checkIns = dataset.mudabbirCheckIns ?? [];
  const leaves = dataset.mudabbirLeaveRequests ?? [];

  const items = dataset.activities
    .filter((a) => activityRequiresCheckIn(a) && isActivityForMudabbir(a, user, dataset.floors))
    .map((a) => ({ activity: a, window: findCheckInWindow(a, nowMs) }))
    .filter((x): x is { activity: typeof x.activity; window: NonNullable<typeof x.window> } => x.window !== null)
    .sort((a, b) => a.window.startMs - b.window.startMs);

  if (items.length === 0) return null;

  async function handleCheckIn(activityId: string) {
    setBusyId(activityId);
    setLastError(null);
    try {
      const pos = await readDevicePosition();
      const res = await apiFetch<{ checkIn: { distanceM: number; late: boolean }; alreadyCheckedIn?: boolean }>('/api/mudabbir/check-ins', {
        method: 'POST',
        body: JSON.stringify({
          activityId,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      });
      await refreshState();
      pushToast(
        'success',
        res.alreadyCheckedIn
          ? 'Anda sudah ceklok pada kegiatan ini.'
          : `${PRESENSI_DIALEK.ceklokBerhasil} (${res.checkIn.distanceM} m dari lokasi${res.checkIn.late ? ', tercatat terlambat' : ''})`
      );
    } catch (err) {
      const distance = errorDetails(err)?.distanceM;
      const message = typeof distance === 'number' ? PRESENSI_DIALEK.luarRadius(distance) : err instanceof Error ? err.message : 'Ceklok gagal.';
      setLastError({ activityId, message });
      pushToast('error', message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section aria-label="Ceklok kehadiran Mudabbir" className="bg-white border border-[#0075BA]/30 rounded-xl p-4 space-y-3">
      <div>
        <h2 className="text-sm font-bold text-[#1E293B] flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-[#0075BA]" />
          Ceklok Kehadiran di Lokasi Kegiatan
        </h2>
        <p className="text-[11px] text-[#64748B]">
          Ceklok dapat dilakukan mulai {Math.round(CHECK_IN_EARLY_MS / 60000)} menit sebelum kegiatan. QR presensi baru dapat diterbitkan
          setelah ceklok berhasil. Pastikan GPS HP aktif.
        </p>
      </div>
      <ul className="divide-y divide-slate-100">
        {items.map(({ activity, window }) => {
          const done = findCheckIn(checkIns, user.id, activity.id, window.occurrenceDate);
          const leave = findActiveLeave(leaves, user.id, activity.id, window.occurrenceDate);
          const notStarted = nowMs < window.startMs;
          const err = lastError?.activityId === activity.id ? lastError.message : null;
          return (
            <li key={activity.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold text-[#1E293B]">{activity.title}</p>
                <p className="text-[11px] text-[#64748B] tabular-nums flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatClockRange(activity.startTime, activity.endTime)} WITA · {activity.location} · radius{' '}
                  {activity.checkInRadiusM ?? DEFAULT_CHECK_IN_RADIUS_M} m ·{' '}
                  <a
                    href={googleMapsUrl(activity.checkInLat as number, activity.checkInLng as number)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#0075BA] underline"
                  >
                    peta
                  </a>
                </p>
                {err && (
                  <p role="alert" className="text-[11px] text-red-700">
                    {err}
                  </p>
                )}
              </div>
              {done ? (
                <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1 whitespace-nowrap">
                  <CheckCircle2 className="w-4 h-4" />
                  {done.late ? 'Ceklok (terlambat)' : 'Sudah ceklok'} · {formatDateTimeWita(done.checkedInAt)} · {done.distanceM} m
                </p>
              ) : leave?.status === 'DISETUJUI' ? (
                <p className="text-xs font-semibold text-[#92400E] whitespace-nowrap">Izin disetujui</p>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleCheckIn(activity.id)}
                  disabled={busyId !== null}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-60 whitespace-nowrap"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  {busyId === activity.id ? 'Membaca lokasi…' : notStarted ? 'Ceklok (sebelum mulai)' : 'Ceklok Sekarang'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
