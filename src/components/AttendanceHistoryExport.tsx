import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useSimahad } from '../context/SimahadContext';
import { formatDateTimeWita } from '../lib/domainLogic';
import { exportStyledExcelWorkbook, type ExcelColumnSpec } from '../lib/excelExport';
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
      const filtered = res.attendances.filter((a) => !studentFilter || studentFilter(a.studentId));
      if (!filtered.length) {
        pushToast('info', 'Tidak ada presensi pada rentang tanggal tersebut.');
        return;
      }
      const columns: ExcelColumnSpec[] = [
        { header: 'No.', key: 'no', width: 6, align: 'center' },
        { header: 'Waktu Presensi (WITA)', key: 'waktu', width: 22, align: 'center' },
        { header: 'NIM', key: 'nim', width: 15, align: 'center' },
        { header: 'Nama Mahasantri', key: 'nama', minWidth: 24, maxWidth: 34 },
        { header: 'Lantai / Wilayah', key: 'lantai', width: 20 },
        { header: 'Kegiatan Pembinaan', key: 'kegiatan', minWidth: 28, maxWidth: 42 },
        { header: 'Status', key: 'status', width: 14, align: 'center' },
        { header: 'Metode', key: 'metode', width: 16, align: 'center' },
        { header: 'Catatan', key: 'catatan', minWidth: 20, maxWidth: 38 },
      ];
      const rows = filtered.map((a, idx) => ({
        no: idx + 1,
        waktu: formatDateTimeWita(a.recordedAt),
        nim: a.nim,
        nama: a.studentName,
        lantai: floors.get(a.floorId) ?? a.floorId,
        kegiatan: activities.get(a.activityId) ?? a.activityId,
        status: a.status,
        metode: a.method,
        catatan: a.note || '-',
      }));
      await exportStyledExcelWorkbook({
        fileName: `Presensi_SIMAHAD_${from}_sd_${to}.xlsx`,
        sheets: [
          {
            name: 'Riwayat Presensi',
            title: 'REKAPITULASI RIWAYAT PRESENSI KEGIATAN MAHASANTRI',
            subtitle: `Rentang Tanggal: ${from} s.d. ${to} · Total Rekaman: ${rows.length}`,
            columns,
            rows,
          },
        ],
      });
      void apiFetch('/api/audit/export', {
        method: 'POST',
        body: JSON.stringify({ reportName: `Riwayat Presensi ${from} s.d. ${to}`, format: 'XLSX' }),
      }).catch(() => {});
      pushToast('success', `${rows.length} rekaman presensi berhasil diunduh (Excel rapi .xlsx).`);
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
