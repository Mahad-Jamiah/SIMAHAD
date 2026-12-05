import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { Download } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { formatDateTimeWita } from '../lib/domainLogic';
import type { AttendanceRecord } from '../types/simahad';

function witaDate(offsetDays = 0): string {
  return new Date(Date.now() + 8 * 3600 * 1000 + offsetDays * 24 * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * Unduh rincian presensi per rentang tanggal, termasuk periode lama yang tidak lagi ikut
 * dimuat di aplikasi (aplikasi hanya memuat presensi periode aktif agar tetap ringan).
 */
export function AttendanceHistoryExport({ studentFilter }: { studentFilter?: (studentId: string) => boolean }) {
  const { dataset, apiFetch, pushToast } = useSimahad();
  const [from, setFrom] = useState(() => witaDate(-30));
  const [to, setTo] = useState(() => witaDate());
  const [busy, setBusy] = useState(false);
  const stats = dataset?.attendanceStats;

  async function download() {
    setBusy(true);
    try {
      const res = await apiFetch<{ attendances: AttendanceRecord[] }>(
        `/api/attendances?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      );
      const activities = new Map((dataset?.activities ?? []).map((a) => [a.id, a.title]));
      const floors = new Map((dataset?.floors ?? []).map((f) => [f.id, f.name]));
      const rows = res.attendances
        .filter((a) => !studentFilter || studentFilter(a.studentId))
        .map((a) => ({
          Waktu: formatDateTimeWita(a.recordedAt),
          NIM: a.nim,
          Nama: a.studentName,
          Lantai: floors.get(a.floorId) ?? a.floorId,
          Kegiatan: activities.get(a.activityId) ?? a.activityId,
          Status: a.status,
          Metode: a.method,
          Catatan: a.note ?? '',
        }));
      if (!rows.length) {
        pushToast('info', 'Tidak ada presensi pada rentang tanggal tersebut.');
        return;
      }
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Presensi');
      XLSX.writeFile(wb, `Presensi_SIMAHAD_${from}_sd_${to}.xlsx`);
      void apiFetch('/api/audit/export', {
        method: 'POST',
        body: JSON.stringify({ reportName: `Riwayat Presensi ${from} s.d. ${to}`, format: 'XLSX' }),
      }).catch(() => {});
      pushToast('success', `${rows.length} rekaman presensi diunduh.`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Gagal mengambil riwayat presensi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 no-print">
      <div>
        <p className="text-sm font-semibold text-[#093F69]">Riwayat Presensi per Rentang Tanggal</p>
        <p className="text-xs text-[#64748B]">
          Angka rekap di halaman ini mencakup seluruh periode.
          {stats
            ? ` Aplikasi memuat rincian ${stats.windowDays} hari terakhir; rincian yang lebih lama (${stats.olderCount.toLocaleString('id-ID')} rekaman) tetap tersimpan dan dapat diunduh di sini.`
            : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-2 text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-[#64748B]">Dari</span>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[#64748B]">Sampai</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg" />
        </label>
        <button
          type="button"
          disabled={busy || !from || !to}
          onClick={() => void download()}
          className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-white bg-[#005F99] rounded-lg hover:bg-[#0075BA] disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5" /> {busy ? 'Mengambil…' : 'Unduh Excel'}
        </button>
      </div>
    </div>
  );
}
